package com.kintaewnee.customer.store

import android.content.Context
import android.content.SharedPreferences
import android.net.ConnectivityManager
import android.net.Network
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.kintaewnee.customer.api.Api
import com.kintaewnee.customer.api.ApiError
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.builtins.MapSerializer
import kotlinx.serialization.builtins.serializer
import kotlinx.serialization.json.Json
import java.util.UUID
import kotlin.math.min
import kotlin.math.pow
import kotlin.random.Random

/** คิวข้อความแชทที่รอส่ง ใช้ร่วมกันทุกห้อง · กติกาเดียวกับเว็บ (src/lib/outbox-core.ts) และ iOS (Outbox.swift) · ดู docs/CHAT-REALTIME.md "ส่งแล้วไม่ซ้ำ ไม่หาย"
 *  - ส่งทีละข้อความตามลำดับที่กด · เน็ตหลุดหรือเซิร์ฟเวอร์สะดุด = ลองใหม่เอง นานสุด 10 นาที แล้วค่อยให้คนกดส่งใหม่
 *  - ลองใหม่ด้วยรหัสเดิม (X-Send-Id) เซิร์ฟเวอร์จึงไม่บันทึกซ้ำ · ออกจากห้องหรือปิดแอปก็ยังส่งต่อ (รูปส่งต่อเฉพาะตอนแอปยังเปิดอยู่)
 *  - ออกจากระบบหรือเปลี่ยนบัญชี = ทิ้งทั้งข้อความรอส่งและร่าง
 *  เรียกจาก main thread อย่างเดียว */
object Outbox {
    enum class State { Sending, Queued, Failed, Sent }

    @Serializable
    data class Item(
        /** รหัสที่แอปตั้ง ใช้ตัวเดิมทุกครั้งที่ลองใหม่ */
        val id: String,
        val path: String,
        val body: String,
        val at: Long,
        val state: State,
        val tries: Int = 0,
        /** หัวข้อเคส (ห้องทีมงาน) */
        val topic: String? = null,
        /** รหัสข้อความที่ตอบ */
        val replyTo: String? = null,
        /** รหัสสติกเกอร์ */
        val sticker: String? = null,
        /** เซิร์ฟเวอร์ไม่รับ: เหตุผล */
        val error: String? = null,
        /** ส่งถึงแล้ว: รหัสในห้อง (รอให้รายการที่โหลดมีข้อความนี้แล้วค่อยเอาออก ข้อความจึงไม่กระพริบ) */
        val serverId: String? = null,
    )

    @Serializable
    private data class Draft(val text: String, val at: Long)

    /** รูปที่รอส่ง · preview = ของที่ Coil เปิดได้ (Uri หรือ Bitmap) */
    class Photo(val preview: Any, val encode: suspend () -> ChatPhoto)

    private const val GIVE_UP = 600L
    private const val DRAFT_SEC = 86_400L
    private val json = Json { ignoreUnknownKeys = true }
    private val itemsOf = ListSerializer(Item.serializer())
    private val draftsOf = MapSerializer(String.serializer(), Draft.serializer())

    private lateinit var prefs: SharedPreferences
    private lateinit var scope: CoroutineScope
    private val photos = mutableMapOf<String, Photo>()
    private val running = mutableSetOf<String>()
    private val rooms = mutableMapOf<String, Any>()
    private var owner: String? = null

    var items by mutableStateOf<List<Item>>(emptyList())
        private set
    var online by mutableStateOf(true)
        private set

    /** เพิ่มทุกครั้งที่ได้เครือข่ายใหม่ (เน็ตกลับมา หรือสลับ Wi-Fi กับเน็ตมือถือ): สายสดต่อใหม่ทันที */
    var network by mutableIntStateOf(0)
        private set

    /** ส่งถึงแล้ว: ห้องที่เปิดอยู่โหลดใหม่ทันที (ค่า = path ของห้อง) */
    val sent = MutableSharedFlow<String>(extraBufferCapacity = 32)

    fun init(context: Context, scope: CoroutineScope) {
        this.scope = scope
        prefs = context.getSharedPreferences("ktn.outbox", Context.MODE_PRIVATE)
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        online = cm.activeNetwork != null
        runCatching {
            cm.registerDefaultNetworkCallback(object : ConnectivityManager.NetworkCallback() {
                override fun onAvailable(network: Network) {
                    scope.launch {
                        online = true
                        this@Outbox.network++
                        resume()
                    }
                }

                override fun onLost(network: Network) {
                    scope.launch { online = cm.activeNetwork != null }
                }
            })
        }
    }

    // ---------- ใช้จากห้องแชท ----------

    fun pending(path: String): List<Item> = items.filter { it.path == path }
    fun photo(id: String): Photo? = photos[id]

    fun send(path: String, body: String, topic: String? = null, photo: Photo? = null, replyTo: String? = null, sticker: String? = null) {
        val text = body.trim()
        if (text.isEmpty()) return
        val item = Item(UUID.randomUUID().toString(), path, text, now(), if (online) State.Sending else State.Queued, topic = topic, replyTo = replyTo, sticker = sticker)
        if (photo != null) photos[item.id] = photo
        items = items + item
        save()
        run(path)
    }

    fun retry(id: String) {
        val item = items.firstOrNull { it.id == id } ?: return
        patch(id) { it.copy(state = State.Queued, error = null, at = now()) }
        run(item.path)
    }

    fun drop(id: String) {
        items = items.filterNot { it.id == id }
        photos.remove(id)
        save()
    }

    /** ห้องโหลดรายการล่าสุดแล้ว: ข้อความที่ส่งถึงและอยู่ในรายการแล้ว ไม่ต้องโชว์ซ้ำ */
    fun settle(path: String, loaded: Collection<String>) {
        val done = items.filter { it.path == path && it.state == State.Sent && (it.serverId == null || it.serverId in loaded) }
        if (done.isEmpty()) return
        done.forEach { photos.remove(it.id) }
        items = items - done.toSet()
    }

    /** ห้องที่เพิ่งเปิด: เปิดซ้ำเห็นข้อความเดิมทันที แล้วของใหม่มาแทน */
    fun recall(path: String): Any? = rooms[path]
    fun remember(path: String, response: Any) {
        if (rooms.size >= 30) rooms.clear()
        rooms[path] = response
    }

    // ---------- ร่าง (ออกจากห้องแล้วกลับมายังอยู่ 24 ชม.) ----------

    private fun drafts(): Map<String, Draft> = runCatching { json.decodeFromString(draftsOf, prefs.getString("drafts", null) ?: "{}") }.getOrDefault(emptyMap()).filterValues { now() - it.at < DRAFT_SEC }
    fun draft(path: String): String = drafts()[path]?.text.orEmpty()
    fun keepDraft(path: String, text: String) {
        val all = drafts()
        val next = if (text.isBlank()) all - path else all + (path to Draft(text, now()))
        if (next != all) prefs.edit().putString("drafts", json.encodeToString(draftsOf, next)).apply()
    }

    // ---------- บัญชี ----------

    /** รู้แล้วว่าใครเข้าสู่ระบบอยู่ (Session โหลด /me เสร็จ หรือออกจากระบบ) */
    fun bind(userId: String?) {
        if (owner == userId && owner != null) return
        owner = userId
        rooms.clear()
        if (prefs.getString("owner", null) != userId) {
            items = emptyList()
            photos.clear()
            prefs.edit().clear().putString("owner", userId).apply()
        } else if (userId != null && items.isEmpty()) {
            items = runCatching { json.decodeFromString(itemsOf, prefs.getString("items", null) ?: "[]") }.getOrDefault(emptyList())
                .map { it.copy(state = if (it.state == State.Failed || now() - it.at > GIVE_UP) State.Failed else State.Queued) }
        }
        resume()
    }

    /** ส่งทุกห้องที่ค้างอยู่ (เปิดแอป เน็ตกลับมา) */
    fun resume() {
        if (owner != null) items.map { it.path }.toSet().forEach { run(it) }
    }

    // ---------- ส่ง ----------

    private fun now() = System.currentTimeMillis() / 1000

    private fun save() {
        val keep = items.filter { it.state != State.Sent && it.id !in photos }
        prefs.edit().putString("items", json.encodeToString(itemsOf, keep)).apply()
    }

    private fun patch(id: String, change: (Item) -> Item) {
        items = items.map { if (it.id == id) change(it) else it }
        save()
    }

    private fun next(path: String) = items.firstOrNull { it.path == path && (it.state == State.Sending || it.state == State.Queued) }

    private fun run(path: String) {
        if (!running.add(path)) return
        // ใช้ scope ของแอป: ออกจากห้องแล้วยังส่งต่อจนจบ
        scope.launch {
            try { drain(path) } finally { running.remove(path) }
        }
    }

    private suspend fun drain(path: String) {
        while (true) {
            val item = next(path) ?: return
            if (!online) return patch(item.id) { it.copy(state = State.Queued) }
            val attempt = item.tries + 1
            patch(item.id) { it.copy(state = State.Sending, tries = attempt) }
            try {
                val said = post(item, attempt)
                patch(item.id) { it.copy(state = State.Sent, serverId = said.id) }
                sent.emit(path)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                // เซิร์ฟเวอร์ไม่รับข้อความนี้ = ลองซ้ำก็ไม่ผ่าน · นอกนั้น (เน็ต รอนาน เซิร์ฟเวอร์สะดุด) ลองใหม่
                val refused = e is ApiError && e.status in 400..499 && e.status != 429
                if (refused || now() - item.at > GIVE_UP) {
                    patch(item.id) { it.copy(state = State.Failed, error = if (refused) e.message else null) }
                    continue
                }
                patch(item.id) { it.copy(state = State.Queued) }
                if (!online) return
                delay((min(500.0 * 2.0.pow(attempt - 1), 30_000.0) * Random.nextDouble(0.8, 1.2)).toLong())
            }
        }
    }

    private suspend fun post(item: Item, attempt: Int): Api.Said {
        val photo = photos[item.id] ?: return Api.say(item.path, mapOf("body" to item.body, "topic" to item.topic, "reply_to" to item.replyTo, "kind" to item.sticker?.let { "sticker" }, "sticker" to item.sticker), item.id, attempt)
        val at = if (item.path.startsWith("/orders/")) item.path + "/photo" else item.path.removeSuffix("/messages") + "/photo"
        val image = photo.encode()
        val said = Api.sayPhoto(at + item.topic?.let { "?topic=$it" }.orEmpty(), image, item.id, attempt)
        ChatPhotoStore.keep(image.thumb, if (item.path.startsWith("/orders/")) "${item.path}/${said.id}/photo" else "${at}s/${said.id}")
        return said
    }
}
