package com.kintaewnee.shop.api

import android.content.Context
import android.content.SharedPreferences
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import com.kintaewnee.shop.Config
import com.kintaewnee.shop.store.ChatPhoto
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.DeserializationStrategy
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
import kotlinx.serialization.serializer
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import java.io.IOException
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
    private val prefs: SharedPreferences = try {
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
        if (!hasRefreshToken) return null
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
        val req = Request.Builder().url("${Config.apiBase}/auth/app/refresh").post(body).build()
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

/** ตัวเรียก API กลาง (ตัวเดียวกับเว็บ) · แนบ Bearer ให้เอง · โดน 401 invalid_token = ต่ออายุแล้วลองใหม่ 1 ครั้ง */
object Api {
    lateinit var tokens: TokenManager
        private set

    fun init(context: Context) {
        tokens = TokenManager(context.applicationContext)
    }

    @OptIn(ExperimentalSerializationApi::class)
    val json = Json {
        ignoreUnknownKeys = true
        namingStrategy = JsonNamingStrategy.SnakeCase
        explicitNulls = false
        coerceInputValues = true
        encodeDefaults = true
        isLenient = true
    }

    val http: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(30, TimeUnit.SECONDS)
        .writeTimeout(60, TimeUnit.SECONDS)
        .build()

    // MARK: เรียกใช้

    suspend inline fun <reified T> get(path: String): T = decode(send(path, "GET", null))

    suspend inline fun <reified T> post(path: String, body: Map<String, Any?> = emptyMap()): T =
        decode(send(path, "POST", toJson(body).toString()))

    suspend inline fun <reified T> call(method: String, path: String, body: Map<String, Any?> = emptyMap()): T =
        decode(send(path, method, toJson(body).toString()))

    /** ส่งคำสั่งโดยไม่สนคำตอบ · ค่า null ชั้นบนสุดไม่ถูกส่ง ถ้าต้องการส่ง null จริงใช้ JsonNull */
    suspend fun run(method: String, path: String, body: Map<String, Any?> = emptyMap()) {
        send(path, method, toJson(body).toString())
    }

    suspend fun postUnit(path: String, body: Map<String, Any?> = emptyMap()) = run("POST", path, body)

    /** ข้อมูลดิบ (รูป QR ที่ต้องแนบ token) */
    suspend fun raw(path: String): ByteArray = perform({ token ->
        Request.Builder().url(url(path)).apply { if (token != null) header("Authorization", "Bearer $token") }.build()
    }) { res ->
        val bytes = res.body?.bytes() ?: ByteArray(0)
        if (!res.isSuccessful) throw error(res.code, String(bytes))
        bytes
    }

    /** ส่งรูป: multipart field file (+ thumb รูปเล็ก) · คืนข้อความคำตอบ */
    suspend fun upload(path: String, file: Encoded, thumb: Encoded? = null): String = upload(
        path,
        MultipartBody.Builder().setType(MultipartBody.FORM).apply {
            addFormDataPart("file", "file.${file.ext}", file.data.toRequestBody(file.mime.toMediaType()))
            if (thumb != null) addFormDataPart("thumb", "thumb.${thumb.ext}", thumb.data.toRequestBody(thumb.mime.toMediaType()))
        }.build(),
    )

    /** รูปแบบเดียวกับรูปในแชท (รูปตอนส่งถึง) */
    suspend fun uploadPhoto(path: String, photo: ChatPhoto): String = upload(path, photoForm(photo))

    private suspend fun upload(path: String, body: RequestBody): String {
        return perform({ token ->
            Request.Builder().url(url(path)).post(body).apply { if (token != null) header("Authorization", "Bearer $token") }.build()
        }) { res ->
            val text = res.body?.string().orEmpty()
            if (!res.isSuccessful) throw error(res.code, text)
            text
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

    suspend fun sayPhoto(path: String, photo: ChatPhoto, key: String, attempt: Int): Said = chat(photoHttp, path, photoForm(photo), key, attempt)

    /** รูปเต็ม รูปเล็ก และขนาดของรูปในแชท */
    private fun photoForm(p: ChatPhoto): RequestBody = MultipartBody.Builder().setType(MultipartBody.FORM).apply {
        p.fields.forEach { (k, v) -> addFormDataPart(k, v) }
        listOf("file" to p.file, "thumb" to p.thumb).forEach { (name, f) -> addFormDataPart(name, "$name.${f.ext}", f.data.toRequestBody(f.mime.toMediaType())) }
    }.build()

    private suspend fun chat(client: OkHttpClient, path: String, body: RequestBody, key: String, attempt: Int): Said {
        val build = { token: String? ->
            Request.Builder().url(url(path)).post(body).header("X-Send-Id", key).header("X-Send-Try", attempt.toString())
                .apply { if (token != null) header("Authorization", "Bearer $token") }.build()
        }
        return perform(build, client) { res ->
            val text = res.body?.string().orEmpty()
            if (!res.isSuccessful) throw error(res.code, text)
            json.decodeFromString(Said.serializer(), text)
        }
    }

    // MARK: ภายใน

    fun url(path: String) = Config.apiBase + path

    /** แปลงคำตอบนอกเธรดหลัก (รายการยาวไม่ทำให้จอสะดุด) */
    @PublishedApi
    internal suspend inline fun <reified T> decode(text: String): T {
        val de = json.serializersModule.serializer<T>()
        return decodeWith(de, text, T::class.simpleName)
    }

    @PublishedApi
    internal suspend fun <T> decodeWith(de: DeserializationStrategy<T>, text: String, name: String?): T = withContext(Dispatchers.Default) {
        try {
            json.decodeFromString(de, text.ifEmpty { "{}" })
        } catch (e: Exception) {
            android.util.Log.w("KTN", "KTN-DECODE $name: ${e.message}")
            throw ApiError(200, "อ่านข้อมูลจากเซิร์ฟเวอร์ไม่ได้", "decode")
        }
    }

    /** ส่งคำขอ JSON แล้วคืนข้อความคำตอบ (ไม่ใช่ 2xx = ApiError) */
    @PublishedApi
    internal suspend fun send(path: String, method: String, body: String?): String {
        val rb: RequestBody? = body?.toRequestBody("application/json".toMediaType())
        return perform({ token ->
            Request.Builder().url(url(path)).method(method, rb).header("Accept", "application/json")
                .apply { if (token != null) header("Authorization", "Bearer $token") }.build()
        }) { res ->
            val text = res.body?.string().orEmpty()
            if (!res.isSuccessful) throw error(res.code, text)
            text
        }
    }

    /** ส่งคำขอและอ่านคำตอบบน IO ทั้งคู่ · อ่าน body บนเธรดหลักจะพังเมื่อข้อมูลยังมาไม่ครบ (NetworkOnMainThread) และทำให้จอกระตุก */
    private suspend fun <R> perform(build: (String?) -> Request, client: OkHttpClient = http, read: (Response) -> R): R = withContext(Dispatchers.IO) {
        val token = tokens.validAccessToken()
        try {
            var res = client.newCall(build(token)).execute()
            if (res.code == 401 && token != null && codeOf(res.peekBody(4096).string()) == "invalid_token") {
                tokens.refresh(force = true)?.let { fresh ->
                    res.close()
                    res = client.newCall(build(fresh)).execute()
                }
            }
            res.use(read)
        } catch (e: IOException) {
            throw ApiError(0, "เชื่อมต่อไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่")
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
