package com.kintaewnee.shop.store

import android.os.SystemClock
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.kintaewnee.shop.App
import com.kintaewnee.shop.api.Api
import com.kintaewnee.shop.api.ApiError
import com.kintaewnee.shop.api.Badges
import com.kintaewnee.shop.api.ChatSocket
import com.kintaewnee.shop.api.Courier
import com.kintaewnee.shop.api.CouriersResponse
import com.kintaewnee.shop.api.DeliveryJob
import com.kintaewnee.shop.api.DoneResponse
import com.kintaewnee.shop.api.DutySaved
import com.kintaewnee.shop.api.MyShop
import com.kintaewnee.shop.api.OrderStats
import com.kintaewnee.shop.api.OrdersResponse
import com.kintaewnee.shop.api.Role
import com.kintaewnee.shop.api.ShopAsk
import com.kintaewnee.shop.api.ShopOrder
import com.kintaewnee.shop.api.ShopResponse
import com.kintaewnee.shop.api.ShopSaved
import com.kintaewnee.shop.api.Walkin
import com.kintaewnee.shop.auth.quiet
import com.kintaewnee.shop.launchApp
import com.kintaewnee.shop.ui.BKK
import com.kintaewnee.shop.ui.nowSec
import com.kintaewnee.shop.ui.openWords
import com.kintaewnee.shop.ui.screens.NotePrefs
import com.kintaewnee.shop.ui.theme.b
import com.kintaewnee.shop.userMessage
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

/** ข้อมูลร้านและออเดอร์ที่ใช้ร่วมกันทั้งแอป (เหมือน ios-shop/KinTaewNeeShop/Store/ShopStore.swift)
 *  - หน้าออเดอร์เปิดอยู่: ดึงทุก 5 วินาที · หน้าแชท: ทุก 8 วินาที · หน้าอื่น: ถามแค่ตัวเลขทุก 15 วินาที (เท่าเว็บร้าน)
 *  - ค่าเท่าเดิม = Compose ไม่วาดใหม่ รายการจึงไม่กระตุก */
class ShopStore {
    sealed interface Phase {
        data object Loading : Phase
        data object None : Phase
        data object Ready : Phase
        data class Failed(val message: String) : Phase
    }

    /** หน้าที่ต้องการข้อมูลออเดอร์สด */
    enum class Watch { Orders, Chats, Badges }

    var phase by mutableStateOf<Phase>(Phase.Loading)
        private set
    var shop by mutableStateOf<MyShop?>(null)
        private set
    var role by mutableStateOf(Role.Owner)
        private set
    var orders by mutableStateOf<List<ShopOrder>?>(null)
        private set
    /** มีแชทแต่ไม่อยู่หน้าออเดอร์ (ยังไม่จ่าย ยกเลิก หรือจบเกิน 6 ชม.) · ขึ้นเฉพาะเมนูแชท */
    var chats by mutableStateOf<List<ShopOrder>>(emptyList())
        private set
    /** ลูกค้าถามก่อนสั่ง */
    var asks by mutableStateOf<List<ShopAsk>>(emptyList())
        private set
    /** ทุกแชทในเมนูแชท (null = ยังโหลดไม่เสร็จ) */
    val chatOrders: List<ShopOrder>? get() = orders?.plus(chats)
    var stats by mutableStateOf<OrderStats?>(null)
        private set
    /** ออเดอร์ที่ปิดแล้วทั้งวัน · ดึงเฉพาะตอนเปิดดู (null = ยังไม่ได้ดึง ใช้ 6 ชม. ล่าสุดจาก orders ไปก่อน) */
    var doneDay by mutableStateOf<DoneResponse?>(null)
        private set
    var walkins by mutableStateOf<List<Walkin>>(emptyList())
        private set
    var couriers by mutableStateOf<List<Courier>>(emptyList())
        private set
    var newOrders by mutableStateOf(0)
        private set
    var chatUnread by mutableStateOf(0)
        private set
    /** พนักงานเปิดรับงานอยู่ไหม (เจ้าของ = เปิดเสมอ) */
    var onDuty by mutableStateOf(true)
        private set
    /** เพิ่มทุกครั้งที่กดสวิตช์ · ค่าจากการรีเฟรชที่ถามไว้ก่อนกดจะไม่ทับ */
    var dutyStamp = 0
        private set
    var supportUnread by mutableStateOf(0)
        private set
    var refundsPending by mutableStateOf(0)
        private set
    /** แจ้งเตือนของร้านที่ยังไม่อ่าน (null = ยังไม่รู้ ใช้ค่าจาก /me) */
    var alertsUnread by mutableStateOf<Int?>(null)
        private set
    var error by mutableStateOf<String?>(null)
        private set

    /** ออเดอร์ที่เพิ่งเข้า (ไฮไลต์การ์ด) */
    var fresh by mutableStateOf<Set<String>>(emptySet())
        private set

    /** จอกว้าง: ออเดอร์ใหม่ขึ้นเต็มจอจนกว่าจะกดรับหรือกดหยุดเสียง (ว่าง = ไม่ขึ้น) */
    var incoming by mutableStateOf<Set<String>>(emptySet())
        private set

    /** จอกว้างใช้หน้าออเดอร์ใหม่เต็มจอ (จอแคบเตือนด้วยข้อความสั้นแบบเดิม) */
    var takeover = false
        set(v) { field = v; if (!v) incoming = emptySet() }

    /** ต่อเซิร์ฟเวอร์ไม่ได้ตั้งแต่กี่โมง (null = ต่อได้) · นับเมื่อพลาดติดกัน 2 ครั้ง กันขึ้นเพราะสัญญาณสะดุดแวบเดียว */
    var offlineSince by mutableStateOf<Long?>(null)
        private set
    private var misses = 0
    private var lastContact = nowSec()

    /** พนักงานส่ง: งานที่ยังส่งไม่เสร็จ และข้อความจากลูกค้าที่ยังไม่อ่าน */
    var activeJobs by mutableStateOf(0)
        private set
    var jobsUnread by mutableStateOf(0)
        private set
    private var jobsSeen = false

    /** หน้างานส่งและแท็บแชทของคนส่งเป็นคนบอก */
    fun show(jobs: List<DeliveryJob>) {
        JobsLive.apply(jobs)
        activeJobs = jobs.count { it.active }
        val unread = jobs.sumOf { it.chatUnread }
        // เปิดแอปมาเจอของค้างไม่ต้องดัง ดังเฉพาะข้อความที่เพิ่งเข้า
        if (jobsSeen && unread > jobsUnread) Chime.play(Chime.Name.Chat)
        jobsSeen = true
        jobsUnread = unread
    }

    /** สายสดของร้าน (docs/CHAT-REALTIME.md) · เปลี่ยนทุกครั้งที่ร้านมีของใหม่ หน้าที่โหลดเองใช้ OnShopLive */
    var liveTick by mutableStateOf(0)
        private set
    private val live = ChatSocket(App.scope)
    private var gather: Job? = null

    /** ใช้ถ่ายภาพหน้าจออัตโนมัติ (debug เท่านั้น) */
    var testNewOrder = false
    var testOffline = false

    var watch: Watch = Watch.Badges
        private set

    private var seenNew: Set<String>? = null
    private var seenUnread: Int? = null
    /** เวลาที่เตือนออเดอร์รอนานครั้งล่าสุด (ต่อออเดอร์) */
    private var remindedAt: Map<String, Long> = emptyMap()
    private var loadingOrders = false

    val isOwner: Boolean get() = role == Role.Owner || role == Role.Help

    fun updateWatch(w: Watch) {
        if (watch == w) return
        watch = w
        if (w != Watch.Badges) launchApp { loadOrders() }
        // เห็นออเดอร์แล้ว แจ้งเตือนหมวดออเดอร์ถือว่าอ่าน
        if (w == Watch.Orders) launchApp { quiet { Api.run("POST", "/notifications/read", mapOf("category" to "order")) } }
    }

    // MARK: ร้าน

    suspend fun load() {
        try {
            val stamp = dutyStamp
            val r: ShopResponse = Api.get("/shop")
            role = Role.of(r.role)
            duty(r.onDuty ?: true, stamp)
            shop = r.shop
            phase = if (r.shop == null) Phase.None else Phase.Ready
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            if (shop == null) phase = Phase.Failed(userMessage(e))
        }
    }

    fun update(s: MyShop) { shop = s }

    fun duty(on: Boolean, asked: Int) { if (asked == dutyStamp) onDuty = on }

    /** พนักงานเปิด/ปิดรับงานเอง · ค้างตามที่กดแม้ปิดแอป */
    suspend fun changeDuty(on: Boolean) {
        dutyStamp++
        try {
            onDuty = Api.post<DutySaved>("/shop/duty", mapOf("on" to on)).onDuty
            Feedback.success()
        } finally { dutyStamp++ }
    }

    fun reset() {
        shop = null
        orders = null
        chats = emptyList()
        asks = emptyList()
        jobsUnread = 0
        jobsSeen = false
        doneDay = null
        stats = null
        walkins = emptyList()
        couriers = emptyList()
        newOrders = 0
        chatUnread = 0
        supportUnread = 0
        refundsPending = 0
        alertsUnread = null
        activeJobs = 0
        incoming = emptySet()
        offlineSince = null
        misses = 0
        fresh = emptySet()
        error = null
        seenNew = null
        seenUnread = null
        phase = Phase.Loading
    }

    /** แก้ข้อมูลร้าน (PATCH /shop) แล้วใช้ค่าที่เซิร์ฟเวอร์ส่งกลับ */
    suspend fun patch(body: Map<String, Any?>) {
        shop = Api.call<ShopSaved>("PATCH", "/shop", body).shop
    }

    /** open · paused (ปิดรับชั่วคราว ต้องกดเปิดเอง) · closed (ปิดร้าน ตั้งเวลาไว้ = เปิดเองวันถัดไป) */
    suspend fun setOpen(state: String) {
        patch(mapOf("open_state" to state))
        Feedback.success()
        shop?.let { Toast.show(if (it.isOpen) "เปิดรับออเดอร์แล้ว" else openWords(it)) }
    }

    suspend fun busy(body: Map<String, Any?>) {
        shop = Api.post<ShopSaved>("/shop/busy", body).shop
        Toast.show(if (body["action"] == "clear") "กลับเป็นปกติแล้ว" else "ลูกค้าเห็นแล้ว")
    }

    // MARK: ออเดอร์

    /** วนดึงข้อมูลตลอดที่แอปเปิดอยู่หน้าจอ (หยุดเมื่อออกจากแอป) */
    suspend fun pollLoop() {
        var lastOrders = 0L
        var lastBadges = 0L
        live.onSignal = { if (it == ChatSocket.Signal.Changed) changed() }
        try { while (currentCoroutineContext().isActive) {
            if (shop?.approved == true) live.start("/shop/live/ws")
            if (shop?.approved == true && role != Role.Delivery) {
                val now = SystemClock.elapsedRealtime()
                // มีสายสด: ถามซ้ำแค่กันพลาด (ร้านเปิดแท็บเล็ตทิ้งไว้ทั้งวัน ประหยัดโควตา)
                val every = if (live.connected) 60_000 else if (watch == Watch.Orders) 5000 else 8000
                if (watch != Watch.Badges && now - lastOrders >= every - 300) {
                    lastOrders = now
                    loadOrders()
                }
                if (now - lastBadges >= if (live.connected) 60_000 else 15_000) {
                    lastBadges = now
                    loadBadges()
                }
            }
            delay(1000)
        } } finally { live.stop() }
    }

    /** สายสดบอกว่าร้านมีของใหม่ (ออเดอร์ แชท งานส่ง เมนู) · สัญญาณติดกันรวมเป็นรอบเดียว */
    private fun changed() {
        gather?.cancel()
        gather = App.scope.launch {
            delay(150)
            liveTick++
            if (role == Role.Delivery) return@launch
            // รอบที่วิ่งอยู่อาจเก่ากว่าสัญญาณนี้ รอให้จบแล้วดึงใหม่
            resync()
            loadBadges()
        }
    }

    suspend fun loadOrders() {
        if (loadingOrders || shop?.approved != true || role == Role.Delivery) return
        loadingOrders = true
        try {
            val r: OrdersResponse = Api.get("/shop/orders")
            connected()
            val waiting = r.orders.filter { it.status == "slip_review" }.map { it.id }.toSet()
            val unread = (r.orders + r.chats).sumOf { it.unread } + r.asks.sumOf { it.unread }
            val late = dueReminders(r.orders)
            remindedAt = remindedAt.filterKeys { it in waiting } + late.associateWith { System.currentTimeMillis() / 1000 }
            // ออเดอร์ใหม่รอตรวจสลิป = ดัง 3 รอบ · รอนาน = เสียงเร่ง · ข้อความแชทใหม่ = ดังครั้งเดียว
            var rang = false
            val seen = seenNew
            if (seen != null) {
                val added = r.orders.filter { it.id in waiting && it.id !in seen }
                if (added.isNotEmpty()) {
                    rang = true
                    Chime.play(Chime.Name.NewOrder)
                    Feedback.warning()
                    if (!takeover) Toast.show(if (added.size == 1) "ออเดอร์ใหม่ #${added[0].code} · รอตรวจสลิป" else "ออเดอร์ใหม่ ${added.size} รายการ · รอตรวจสลิป")
                    fresh = added.map { it.id }.toSet()
                    if (takeover) incoming = waiting
                } else if (late.isEmpty() && unread > (seenUnread ?: unread) && !NotePrefs.muted("chat")) {
                    Chime.play(Chime.Name.Chat)
                }
            }
            if (late.isNotEmpty() && !rang) {
                Chime.play(Chime.Name.Waiting)
                Feedback.warning()
            }
            if (seen == null && takeover && testNewOrder) incoming = waiting
            seenNew = waiting
            seenUnread = unread
            incoming = incoming intersect waiting
            orders = r.orders
            chats = r.chats
            asks = r.asks
            stats = r.stats
            walkins = r.walkins.orEmpty()
            newOrders = waiting.size
            chatUnread = unread
            error = null
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            missed(e)
            error = userMessage(e)
        } finally {
            loadingOrders = false
        }
    }

    /** ออเดอร์ที่ปิดแล้ว ใหม่สุดก่อน: ทั้งวันจาก loadDone + ที่เพิ่งปิดจากหน้าออเดอร์ */
    val closedOrders: List<ShopOrder>
        get() = (orders.orEmpty().filter { it.isClosed } + doneDay?.orders.orEmpty()).distinctBy { it.id }.sortedByDescending { it.updatedAt ?: 0 }

    /** เปลี่ยนเมื่อมีออเดอร์ปิดเพิ่มหรือขึ้นวันใหม่ = ต้องดึงทั้งวันใหม่ (ไม่ดึงซ้ำทุก 5 วินาที) */
    val doneKey: String
        get() = "${BKK.today} ${orders.orEmpty().filter { it.isClosed }.maxOfOrNull { it.updatedAt ?: 0 } ?: 0}"

    /** "ตั้งแต่เที่ยงคืน" · ร้านที่ขายข้ามคืนเห็นย้อนหลังอย่างน้อย 6 ชม. */
    val doneNote: String
        get() {
            val since = doneDay?.since ?: return "ย้อนหลัง 6 ชม."
            return if (BKK.clock(since).second == 0 && BKK.isToday(since)) "ทั้งวันนี้ ตั้งแต่เที่ยงคืน" else "ตั้งแต่เมื่อวาน ${BKK.time(since)}"
        }

    suspend fun loadDone() {
        if (shop?.approved != true || (role != Role.Owner && role != Role.Front)) return
        try {
            doneDay = Api.get("/shop/orders/done")
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            // ยังเห็น 6 ชม. ล่าสุดจากหน้าออเดอร์ และป้ายท้ายรายการบอกตามนั้น
        }
    }

    /** กด "หยุดเสียง ดูทีหลัง" หรือไปตรวจสลิป */
    fun silence() {
        incoming = emptySet()
        Chime.stop()
    }

    fun connected() {
        misses = 0
        lastContact = nowSec()
        offlineSince = if (testOffline) offlineSince ?: nowSec() else null
    }

    fun missed(e: Exception) {
        if ((e as? ApiError)?.status != 0) return
        misses++
        if (misses >= 2 && offlineSince == null) offlineSince = lastContact
    }

    /** ออเดอร์รอตรวจสลิปที่ถึงเวลาเตือน (ครบ 5 นาที แล้วทุก 10 นาที) */
    private fun dueReminders(list: List<ShopOrder>): List<String> {
        val now = System.currentTimeMillis() / 1000
        return list.filter {
            it.status == "slip_review" && now - it.clockStart >= ShopOrder.STALE_SLIP && now - (remindedAt[it.id] ?: 0L) >= ShopOrder.STALE_REPEAT
        }.map { it.id }
    }

    suspend fun loadBadges() {
        val b: Badges = try {
            Api.get("/shop/badges")
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            missed(e)
            return
        }
        connected()
        // อยู่หน้าอื่น: มีออเดอร์ใหม่เข้า → ไปดึงรายการมา (เสียงและข้อความดังจากที่เดียวกัน)
        // หรือมีออเดอร์ที่ถึงเวลาเตือนซ้ำ
        if (watch == Watch.Badges && (b.newOrders > newOrders || b.talk > chatUnread || (b.newOrders > 0 && dueReminders(orders.orEmpty()).isNotEmpty()))) loadOrders()
        if (watch == Watch.Badges) {
            newOrders = b.newOrders
            chatUnread = b.talk
        }
        supportUnread = b.supportUnread
        refundsPending = b.refundsPending
        alertsUnread = b.alertsUnread
    }

    suspend fun loadCouriers() {
        quiet { Api.get<CouriersResponse>("/shop/staff/couriers") }?.let { couriers = it.couriers }
    }

    /** ปุ่มบนการ์ดออเดอร์: confirm-payment · advance · reject · assign · not-paid */
    suspend fun act(order: ShopOrder, action: String, body: Map<String, Any?> = emptyMap()): Boolean {
        val ok = try {
            Api.run("POST", "/shop/orders/${order.id}/$action", body)
            Feedback.success()
            if (action == "confirm-payment" || action == "advance") Chime.play(Chime.Name.Done)
            true
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Feedback.error()
            Chime.play(Chime.Name.Error)
            Toast.show(e)
            false
        }
        resync()
        if (action == "not-paid") loadDone() // ออเดอร์ที่ปิดนานแล้วมาจากรายการทั้งวัน
        return ok
    }

    /** สั่งงานอย่างเดียว ยังไม่ดึงรายการใหม่ (มือถือ: ให้ปุ่มขึ้นเครื่องหมายถูกก่อนการ์ดหาย) */
    suspend fun post(order: ShopOrder, action: String, body: Map<String, Any?> = emptyMap(), quiet: Boolean = false): Boolean = try {
        Api.run("POST", "/shop/orders/${order.id}/$action", body)
        if (!quiet) {
            Feedback.success()
            Chime.play(Chime.Name.Done)
        }
        true
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        if (!quiet) {
            Feedback.error()
            Chime.play(Chime.Name.Error)
            Toast.show(e)
            resync()
        }
        false
    }

    /** ดึงออเดอร์ใหม่หลังกดปุ่ม: คำขอที่กำลังวิ่งอยู่อาจเก่ากว่าปุ่มที่เพิ่งกด รอให้จบก่อน */
    suspend fun resync() {
        while (loadingOrders) delay(80)
        loadOrders()
    }

    fun markRead(id: String) {
        if (chatOrders.orEmpty().none { it.id == id && it.unread > 0 }) return
        fun read(list: List<ShopOrder>) = list.map { if (it.id == id) it.copy(chatUnread = 0) else it }
        orders = orders?.let(::read)
        chats = read(chats)
        recount()
    }

    /** เปิดห้องถามก่อนสั่งแล้ว: ตัวเลขยังไม่อ่านหายทันที */
    fun askRead(id: String) {
        if (asks.none { it.id == id && it.unread > 0 }) return
        asks = asks.map { if (it.id == id) it.copy(unread = 0) else it }
        recount()
    }

    private fun recount() {
        val unread = chatOrders.orEmpty().sumOf { it.unread } + asks.sumOf { it.unread }
        chatUnread = unread
        seenUnread = unread
    }

    fun supportSeen() { supportUnread = 0 }

    fun alertsSeen() { alertsUnread = 0 }
}
