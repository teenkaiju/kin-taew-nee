package com.kintaewnee.customer.api

import android.content.Context
import android.content.SharedPreferences
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import com.kintaewnee.customer.Config
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.Serializable
import kotlinx.serialization.decodeFromString
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNamingStrategy
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import okhttp3.Interceptor
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import java.io.File
import java.io.IOException
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit

/** ข้อผิดพลาดจาก API: { "error": "ข้อความไทย", "code": "..." } */
class ApiError(val status: Int, override val message: String, val code: String? = null, val needs: Boolean = false) : Exception(message)

/** รูปที่บีบแล้ว พร้อมส่ง (WebP หรือ JPEG) */
class Encoded(val data: ByteArray, val mime: String) {
    val ext: String get() = if (mime == "image/webp") "webp" else "jpg"
}

/** ถือ token และต่ออายุทีละครั้ง (กันต่ออายุซ้อนกันจนโดนนับว่า refresh token ถูกใช้ซ้ำ)
 *  refresh token เก็บใน EncryptedSharedPreferences (กุญแจอยู่ใน Android Keystore) · access token อยู่ในหน่วยความจำ */
class TokenManager(context: Context) {
    // เปิดเมื่อใช้ครั้งแรก (อยู่นอก main thread): สร้างกุญแจใน Keystore ช้า เดิมทำตอนเปิดแอปจนหน้าแรกมาช้า
    private val prefs: SharedPreferences by lazy { open(context.applicationContext) }

    private fun open(context: Context): SharedPreferences = try {
        val key = MasterKey.Builder(context).setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build()
        EncryptedSharedPreferences.create(
            context, "ktn.secure", key,
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM,
        )
    } catch (e: Exception) {
        // Keystore เสีย (เกิดได้บางเครื่องหลังกู้ข้อมูล): ล้างแล้วเริ่มใหม่ ผู้ใช้ต้องล็อกอินอีกครั้ง
        context.deleteSharedPreferences("ktn.secure")
        val key = MasterKey.Builder(context).setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build()
        EncryptedSharedPreferences.create(
            context, "ktn.secure", key,
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM,
        )
    }
    @Volatile private var access: String? = null
    @Volatile private var accessUntil = 0L
    private val mutex = Mutex()

    val hasRefreshToken: Boolean get() = prefs.getString("refresh_token", null) != null

    fun store(pair: TokenPair) {
        access = pair.accessToken
        accessUntil = System.currentTimeMillis() + pair.expiresIn * 1000L
        prefs.edit().putString("refresh_token", pair.refreshToken).apply()
    }

    fun clear() {
        access = null
        accessUntil = 0
        prefs.edit().remove("refresh_token").apply()
    }

    private fun fresh(): String? = access?.takeIf { accessUntil - System.currentTimeMillis() > 300_000 }

    /** access token ที่ยังใช้ได้ (เหลือไม่ถึง 5 นาที = ต่ออายุก่อน) · null = ยังไม่ล็อกอิน */
    suspend fun validAccessToken(): String? {
        fresh()?.let { return it }
        if (!withContext(Dispatchers.IO) { hasRefreshToken }) return null
        return refresh()
    }

    /** ต่ออายุครั้งเดียวต่อช่วง ถ้ามีคนต่ออยู่แล้วให้รอแล้วใช้ผลเดียวกัน */
    suspend fun refresh(force: Boolean = false): String? {
        val before = access
        return mutex.withLock {
            if (access != null && access != before) return@withLock access
            if (!force) fresh()?.let { return@withLock it }
            doRefresh()
        }
    }

    private suspend fun doRefresh(): String? = withContext(Dispatchers.IO) {
        val token = prefs.getString("refresh_token", null) ?: return@withContext null
        val body = JsonObject(mapOf("refresh_token" to JsonPrimitive(token))).toString()
            .toRequestBody("application/json".toMediaType())
        val req = Request.Builder().url("${Config.API_BASE}/auth/app/refresh").post(body).build()
        val res = try {
            Api.http.newCall(req).execute()
        } catch (e: IOException) {
            return@withContext access // เน็ตสะดุด: ใช้ตัวเดิมไปก่อน
        }
        res.use {
            val text = it.body?.string().orEmpty()
            if (it.code == 200) {
                val pair = runCatching { Api.json.decodeFromString<TokenPair>(text) }.getOrNull()
                if (pair != null) {
                    store(pair)
                    return@withContext pair.accessToken
                }
            }
            if (it.code == 409) return@withContext access // refresh_in_progress → ใช้ token ล่าสุด
            if (it.code in 500..599) return@withContext access
            clear() // invalid_grant / reused / suspended → ต้องล็อกอินใหม่
            null
        }
    }
}

/** คำตอบ GET ล่าสุดตาม path (ใช้ผ่าน Api.last / Api.fetch) */
@PublishedApi
internal object Recent {
    private const val MAX = 60
    private const val MEMORY_MS = 30 * 60_000L
    private const val KEPT_MS = 24 * 3600_000L
    private val items = ConcurrentHashMap<String, Pair<Any, Long>>()
    private lateinit var dir: File

    fun init(context: Context) { dir = File(context.cacheDir, "ktn-recent") }

    fun get(path: String): Any? = items[path]?.takeIf { it.second > System.currentTimeMillis() }?.first

    fun set(path: String, value: Any, kept: Boolean) {
        if (items.size >= MAX) items.clear()
        items[path] = value to System.currentTimeMillis() + if (kept) KEPT_MS else MEMORY_MS
    }

    fun setIfAbsent(path: String, value: Any) {
        items.putIfAbsent(path, value to System.currentTimeMillis() + KEPT_MS)
    }

    private fun file(path: String) = File(dir, path.replace('/', '_') + ".json")

    fun write(path: String, text: String) { runCatching { dir.mkdirs(); file(path).writeText(text) } }

    fun read(path: String): String? = runCatching {
        file(path).takeIf { it.exists() && it.lastModified() > System.currentTimeMillis() - KEPT_MS }?.readText()
    }.getOrNull()

    fun clear() {
        items.clear()
        runCatching { dir.deleteRecursively() }
    }
}

/** ข้อความเมื่อต่อเน็ตไม่ได้ (LoadError ใช้แยกหน้าเน็ตหลุด) */
const val OFFLINE = "เชื่อมต่อไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่"

/** ตัวเรียก API กลาง (ตัวเดียวกับเว็บ) · แนบ Bearer ให้เอง · โดน 401 invalid_token = ต่ออายุแล้วลองใหม่ 1 ครั้ง */
object Api {
    lateinit var tokens: TokenManager
        private set

    fun init(context: Context) {
        tokens = TokenManager(context.applicationContext)
        Recent.init(context.applicationContext)
    }

    @OptIn(ExperimentalSerializationApi::class)
    val json = Json {
        ignoreUnknownKeys = true
        namingStrategy = JsonNamingStrategy.SnakeCase
        explicitNulls = false
        coerceInputValues = true
        isLenient = true
    }

    val http: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(30, TimeUnit.SECONDS)
        .writeTimeout(60, TimeUnit.SECONDS)
        .build()

    /** สำหรับโหลดรูปที่ต้องแนบ token (รูปในแชท) · ใช้กับ Coil */
    val authedHttp: OkHttpClient by lazy {
        http.newBuilder().addInterceptor(Interceptor { chain ->
            val r = chain.request()
            if (r.url.host == Config.API_BASE.toHttpHost() && r.url.encodedPath.startsWith("/api/orders/")) {
                val token = runBlocking { tokens.validAccessToken() }
                chain.proceed(if (token != null) r.newBuilder().header("Authorization", "Bearer $token").build() else r)
            } else {
                chain.proceed(r)
            }
        }).build()
    }

    private fun String.toHttpHost() = removePrefix("https://").substringBefore("/")

    /** เข้า/ออกจากระบบ ลบบัญชี: ลืมคำตอบทั้งหมด */
    fun forgetRecent() = Recent.clear()

    // MARK: เรียกใช้

    suspend inline fun <reified T> get(path: String): T = decodeAway(send(path, "GET", null))

    suspend inline fun <reified T> post(path: String, body: Map<String, Any?> = emptyMap()): T =
        decodeAway(send(path, "POST", toJson(body).toString()))

    // ---- คำตอบล่าสุด: เปิดหน้าเดิมซ้ำเห็นของทันที แล้วค่อยโหลดของใหม่มาแทน ----

    /** คำตอบล่าสุดของ GET นี้ที่โหลดผ่าน fetch (ไม่เกิน 30 นาที · ตัวที่ keep 24 ชม.) · ไม่มี = null */
    inline fun <reified T : Any> last(path: String): T? = Recent.get(path) as? T

    /** GET แล้วจำคำตอบไว้ให้ last · keep = เก็บลงเครื่องด้วย (เฉพาะข้อมูลสาธารณะ เช่น รายการร้าน) ให้เปิดแอปครั้งหน้าเห็นทันที */
    suspend inline fun <reified T : Any> fetch(path: String, keep: Boolean = false): T {
        val text = send(path, "GET", null)
        val value = decodeAway<T>(text)
        Recent.set(path, value, keep)
        if (keep) withContext(Dispatchers.IO) { Recent.write(path, text) }
        return value
    }

    /** อ่านคำตอบที่เก็บลงเครื่องไว้ขึ้นมารอ (เรียกตอนเปิดแอป นอก main thread) */
    inline fun <reified T : Any> warm(path: String) {
        val text = Recent.read(path) ?: return
        val value = runCatching { json.decodeFromString<T>(text) }.getOrNull() ?: return
        Recent.setIfAbsent(path, value)
    }

    /** ถอด JSON นอก main thread (รายการร้าน/เมนูยาว ๆ เคยทำให้เฟรมสะดุด) */
    @PublishedApi
    internal suspend inline fun <reified T> decodeAway(text: String): T = withContext(Dispatchers.Default) { decode<T>(text) }

    /** POST ที่ไม่สนคำตอบ */
    suspend fun postUnit(path: String, body: Map<String, Any?> = emptyMap()) {
        send(path, "POST", toJson(body).toString())
    }

    suspend fun delete(path: String) {
        send(path, "DELETE", null)
    }

    suspend fun put(path: String) {
        send(path, "PUT", "{}")
    }

    /** ข้อมูลดิบ (รูป QR ที่ต้องแนบ token) */
    suspend fun raw(path: String): ByteArray = perform { token ->
        Request.Builder().url(url(path)).apply { if (token != null) header("Authorization", "Bearer $token") }.build()
    }.away { res ->
        val bytes = res.body?.bytes() ?: ByteArray(0)
        if (!res.isSuccessful) throw error(res.code, String(bytes))
        bytes
    }

    /** ส่งสลิป: multipart field file (WebP หรือ JPEG) + qr (ข้อความ QR บนสลิป) · path เช่น /orders/:id/slip หรือ /orders/:id/extras/:eid/slip */
    suspend fun uploadSlip(path: String, image: Encoded, qr: String) = upload(path, image, "slip", mapOf("qr" to qr))

    /** ส่งรูป (เช่น รูปในแชท /orders/:id/messages/photo) */
    suspend fun uploadPhoto(path: String, image: Encoded) = upload(path, image, "photo", emptyMap())

    private suspend fun upload(path: String, file: Encoded, name: String, fields: Map<String, String>) {
        val body = MultipartBody.Builder().setType(MultipartBody.FORM).apply {
            fields.forEach { (k, v) -> addFormDataPart(k, v) }
            addFormDataPart("file", "$name.${file.ext}", file.data.toRequestBody(file.mime.toMediaType()))
        }.build()
        perform { token ->
            Request.Builder().url(url(path)).post(body).apply { if (token != null) header("Authorization", "Bearer $token") }.build()
        }.away { res ->
            val text = res.body?.string().orEmpty()
            if (!res.isSuccessful) throw error(res.code, text)
        }
    }

    // MARK: ส่งข้อความแชท

    @Serializable
    data class Said(val id: String = "", val createdAt: Long? = null)

    /** ข้อความแชทรอคำตอบไม่นาน แล้วลองใหม่ด้วยรหัสเดิม (ค่าปกติของแอปรอได้ถึง 30–60 วินาที) */
    private val chatHttp by lazy { http.newBuilder().callTimeout(15, TimeUnit.SECONDS).build() }
    private val photoHttp by lazy { http.newBuilder().callTimeout(60, TimeUnit.SECONDS).build() }

    /** key = รหัสที่แอปตั้งให้ข้อความ · attempt = ครั้งที่ลอง · เซิร์ฟเวอร์ใช้กันข้อความซ้ำ (worker/lib/send-once.ts) */
    suspend fun say(path: String, body: Map<String, Any?>, key: String, attempt: Int): Said =
        chat(chatHttp, path, toJson(body).toString().toRequestBody("application/json".toMediaType()), key, attempt)

    suspend fun sayPhoto(path: String, file: Encoded, key: String, attempt: Int): Said =
        chat(photoHttp, path, MultipartBody.Builder().setType(MultipartBody.FORM).addFormDataPart("file", "photo.${file.ext}", file.data.toRequestBody(file.mime.toMediaType())).build(), key, attempt)

    private suspend fun chat(client: OkHttpClient, path: String, body: RequestBody, key: String, attempt: Int): Said {
        val build = { token: String? ->
            Request.Builder().url(url(path)).post(body).header("X-Send-Id", key).header("X-Send-Try", attempt.toString())
                .apply { if (token != null) header("Authorization", "Bearer $token") }.build()
        }
        val text = perform(client, build).away { res ->
            val t = res.body?.string().orEmpty()
            if (!res.isSuccessful) throw error(res.code, t)
            t
        }
        return json.decodeFromString(Said.serializer(), text)
    }

    // MARK: ภายใน

    fun url(path: String) = Config.API_BASE + path

    @PublishedApi
    internal inline fun <reified T> decode(text: String): T = try {
        json.decodeFromString<T>(text.ifEmpty { "{}" })
    } catch (e: Exception) {
        android.util.Log.w("Api", "decode ${T::class.simpleName}: ${e.message}")
        throw ApiError(200, "อ่านข้อมูลจากเซิร์ฟเวอร์ไม่ได้", "decode")
    }

    /** ส่งคำขอ JSON แล้วคืนข้อความคำตอบ (ไม่ใช่ 2xx = ApiError) */
    @PublishedApi
    internal suspend fun send(path: String, method: String, body: String?): String {
        val rb: RequestBody? = body?.toRequestBody("application/json".toMediaType())
        val res = perform { token ->
            Request.Builder().url(url(path)).method(method, rb).header("Accept", "application/json")
                .apply { if (token != null) header("Authorization", "Bearer $token") }.build()
        }
        return res.away {
            val text = it.body?.string().orEmpty()
            if (!it.isSuccessful) throw error(it.code, text)
            text
        }
    }

    /** อ่านเนื้อคำตอบจากเครือข่ายนอก main thread แล้วปิด (เดิมอ่านบน main thread หน้าจอค้างระหว่างรอ) */
    private suspend fun <R> Response.away(read: (Response) -> R): R = withContext(Dispatchers.IO) { use(read) }

    private suspend fun perform(client: OkHttpClient = http, build: (String?) -> Request): Response {
        val token = tokens.validAccessToken()
        val res = call(client, build(token))
        if (res.code == 401 && token != null) {
            val peek = withContext(Dispatchers.IO) { res.peekBody(4096).string() }
            if (codeOf(peek) == "invalid_token") {
                val fresh = tokens.refresh(force = true)
                if (fresh != null) {
                    res.close()
                    return call(client, build(fresh))
                }
            }
        }
        return res
    }

    private suspend fun call(client: OkHttpClient, req: Request): Response = withContext(Dispatchers.IO) {
        try {
            client.newCall(req).execute()
        } catch (e: IOException) {
            throw ApiError(0, OFFLINE)
        }
    }

    private fun codeOf(text: String): String? = runCatching {
        json.parseToJsonElement(text).jsonObject["code"]?.jsonPrimitive?.contentOrNull
    }.getOrNull()

    fun error(status: Int, text: String): ApiError {
        val obj = runCatching { json.parseToJsonElement(text).jsonObject }.getOrNull()
        var message = obj?.get("error")?.let { (it as? JsonPrimitive)?.contentOrNull } ?: "เกิดข้อผิดพลาด ($status)"
        obj?.get("ref")?.let { (it as? JsonPrimitive)?.contentOrNull }?.let { message += " · รหัสอ้างอิง $it" }
        val code = obj?.get("code")?.let { (it as? JsonPrimitive)?.contentOrNull }
        return ApiError(status, message, code, obj?.containsKey("needs") == true)
    }

    /** Map/List/ค่าพื้นฐาน → JSON (ค่า null ในชั้นบนสุดถูกตัดทิ้ง เหมือนแอป iOS) */
    fun toJson(v: Any?, top: Boolean = true): JsonElement = when (v) {
        null -> JsonNull
        is JsonElement -> v
        is String -> JsonPrimitive(v)
        is Number -> JsonPrimitive(v)
        is Boolean -> JsonPrimitive(v)
        is Map<*, *> -> JsonObject(
            v.entries.filter { !(top && it.value == null) }.associate { it.key.toString() to toJson(it.value, false) }
        )
        is Iterable<*> -> JsonArray(v.map { toJson(it, false) })
        is Array<*> -> JsonArray(v.map { toJson(it, false) })
        else -> JsonPrimitive(v.toString())
    }
}
