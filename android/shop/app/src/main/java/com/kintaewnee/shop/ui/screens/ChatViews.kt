package com.kintaewnee.shop.ui.screens

import android.content.Context
import android.content.Intent
import android.net.ConnectivityManager
import android.net.Network
import android.net.Uri
import android.os.SystemClock
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.HelpOutline
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.automirrored.filled.PlaylistAdd
import androidx.compose.material.icons.filled.ArrowDownward
import androidx.compose.material.icons.filled.ArrowUpward
import androidx.compose.material.icons.filled.Call
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.NotificationsNone
import androidx.compose.material.icons.filled.NotificationsOff
import androidx.compose.material.icons.filled.Share
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.core.content.FileProvider
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import coil.compose.AsyncImage
import com.kintaewnee.shop.App
import com.kintaewnee.shop.api.Api
import com.kintaewnee.shop.api.Badges
import com.kintaewnee.shop.api.ChatMessage
import com.kintaewnee.shop.api.ChatResponse
import com.kintaewnee.shop.api.ChatSettings
import com.kintaewnee.shop.api.ChatSocket
import com.kintaewnee.shop.api.OrderExtra
import com.kintaewnee.shop.api.Role
import com.kintaewnee.shop.api.ShopOrder
import com.kintaewnee.shop.api.SupportMessage
import com.kintaewnee.shop.api.SupportPeek
import com.kintaewnee.shop.api.SupportResponse
import com.kintaewnee.shop.auth.quiet
import com.kintaewnee.shop.launchApp
import com.kintaewnee.shop.store.Feedback
import com.kintaewnee.shop.store.ImageEncoder
import com.kintaewnee.shop.store.ShopStore.Watch
import com.kintaewnee.shop.store.Toast
import com.kintaewnee.shop.ui.BKK
import com.kintaewnee.shop.ui.Labels
import com.kintaewnee.shop.ui.Route
import com.kintaewnee.shop.ui.baht
import com.kintaewnee.shop.ui.components.AuthImage
import com.kintaewnee.shop.ui.components.Badge
import com.kintaewnee.shop.ui.components.Card
import com.kintaewnee.shop.ui.components.ErrorBanner
import com.kintaewnee.shop.ui.components.Expand
import com.kintaewnee.shop.ui.components.Field
import com.kintaewnee.shop.ui.components.Hint
import com.kintaewnee.shop.ui.components.Ic
import com.kintaewnee.shop.ui.components.IconBtn
import com.kintaewnee.shop.ui.components.LazyPage
import com.kintaewnee.shop.ui.components.Line
import com.kintaewnee.shop.ui.components.LoadingOrError
import com.kintaewnee.shop.ui.components.LocalListPane
import com.kintaewnee.shop.ui.components.LocalScreen
import com.kintaewnee.shop.ui.components.OutlineButton
import com.kintaewnee.shop.ui.components.PAGE_WIDTH
import com.kintaewnee.shop.ui.components.Page
import com.kintaewnee.shop.ui.components.PaneLine
import com.kintaewnee.shop.ui.components.PhoneTop
import com.kintaewnee.shop.ui.components.Pill
import com.kintaewnee.shop.ui.components.PrimaryButton
import com.kintaewnee.shop.ui.components.SecondaryButton
import com.kintaewnee.shop.ui.components.Section
import com.kintaewnee.shop.ui.components.Segments
import com.kintaewnee.shop.ui.components.SegsFill
import com.kintaewnee.shop.ui.components.Sheet
import com.kintaewnee.shop.ui.components.SwitchRow
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.TextBtn
import com.kintaewnee.shop.ui.components.Tone
import com.kintaewnee.shop.ui.components.TopBar
import com.kintaewnee.shop.ui.components.ZoomImage
import com.kintaewnee.shop.ui.components.colors
import com.kintaewnee.shop.ui.components.orderTone
import com.kintaewnee.shop.ui.components.rememberLoader
import com.kintaewnee.shop.ui.components.rememberOpen
import com.kintaewnee.shop.ui.components.rememberPhotoPicker
import com.kintaewnee.shop.ui.components.routerBack
import com.kintaewnee.shop.ui.nowSec
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.KType
import com.kintaewnee.shop.ui.theme.W6
import com.kintaewnee.shop.ui.theme.b
import com.kintaewnee.shop.ui.theme.bold
import com.kintaewnee.shop.ui.theme.semibold
import com.kintaewnee.shop.userMessage
import java.io.File
import kotlin.math.max
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonNull

/** แท็บแชท: ลูกค้าทุกออเดอร์ + ทีมงาน · ยังไม่อ่านขึ้นก่อน · รอเกิน 3 นาทีขึ้นป้ายแดง */
@Composable
fun ChatsView() {
    val store = App.store
    var tab by rememberSaveable { mutableStateOf("all") }
    val peek = if (store.isOwner) rememberLoader<SupportPeek>("/shop/support?peek=1") else null
    val now = rememberNow()
    DisposableEffect(Unit) {
        store.updateWatch(Watch.Chats)
        onDispose { if (store.watch == Watch.Chats) store.updateWatch(Watch.Badges) }
    }
    val list = remember(store.orders, store.chats) { store.chatOrders.orEmpty().sortedWith(compareByDescending<ShopOrder> { it.unread }.thenByDescending { it.lastChatAt }) }
    val reply = list.filter { it.needsReply }
    val shown = if (tab == "reply") reply else list

    val open = rememberOpen()
    val selected = LocalListPane.current?.selected
    LazyPage("แชท", refresh = { store.loadOrders(); peek?.load() }, gap = 0.dp, actions = {
        if (store.isOwner) IconBtn(Icons.AutoMirrored.Filled.PlaylistAdd, "ตั้งค่าข้อความด่วน") { open(Route.ChatSettings) }
    }) {
        if (store.isOwner) item("pill") { Box(Modifier.padding(bottom = 8.dp)) { AdminChatPill(store.supportUnread) { open(Route.Support) } } }
        item("tabs") {
            Segments(buildList {
                add("reply" to if (reply.isEmpty()) "ต้องตอบ" else "ต้องตอบ · ${reply.size}")
                add("all" to "ทั้งหมด")
            }, tab) { tab = it }
        }
        if (store.isOwner && tab != "reply") item("support") {
            val last = peek?.data?.last
            ChatRow(null, "แอดมินกินแถวนี้", last?.let { BKK.relative(it.createdAt) }.orEmpty(), last?.body ?: "ถามทีมงานได้ตลอด", store.supportUnread, selected = selected == Route.Support) { open(Route.Support) }
        }
        if (store.orders == null) item("load") { LoadingOrError(store.error) { store.loadOrders() } }
        else if (shown.isEmpty()) item("empty") { Box(Modifier.padding(vertical = 12.dp)) { Hint(if (tab == "reply") "ตอบลูกค้าครบแล้ว" else "ยังไม่มีแชทจากลูกค้า") } }
        items(shown, key = { it.id }) { o ->
            val last = o.chatLast
            // ลูกค้าทักแล้วยังไม่ตอบกี่นาที (ไม่ถึง 3 นาที = 0)
            val wait = o.awaitingReply?.takeIf { now - it >= 180 }?.let { (now - it) / 60 } ?: 0
            ChatRow(
                o.customer.take(1), "#${o.code} · ${o.customer}", BKK.relative(o.lastChatAt), last?.let { (if (it.mine) "คุณ: " else "") + it.body } ?: "ยังไม่มีข้อความ",
                o.unread, o.status, wait, selected == Route.Chat(o.id), Modifier.animateItem(),
            ) { open(Route.Chat(o.id)) }
        }
        item("note") { Box(Modifier.padding(top = 12.dp)) { Hint(if (store.isOwner) "แชทลูกค้าลบเอง 24 ชม. หลังออเดอร์จบ · แชทแอดมินเก็บไว้" else "แชทลูกค้าลบเองหลังออเดอร์จบ 24 ชม.") } }
    }
}

@Composable
private fun ChatRow(letter: String?, title: String, time: String, body: String, unread: Int, status: String? = null, wait: Long = 0, selected: Boolean = false, modifier: Modifier = Modifier, onClick: () -> Unit) {
    val shape = RoundedCornerShape(14.dp)
    Column(modifier) {
    Row(
        Modifier.fillMaxWidth().tap(onClick = onClick).clip(shape).background(K.colors.surface)
            .then(if (selected) Modifier.border(2.dp, K.colors.brand, shape) else Modifier).padding(horizontal = 8.dp, vertical = 12.dp),
        Arrangement.spacedBy(12.dp),
    ) {
        Box(Modifier.size(44.dp).clip(CircleShape).background(if (letter == null) K.colors.brandTint else K.colors.fill), Alignment.Center) {
            if (letter == null) Ic(Icons.AutoMirrored.Filled.HelpOutline, 24.dp, K.colors.brandDark) else T(letter, KType.headline)
        }
        Column(Modifier.weight(1f), Arrangement.spacedBy(3.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                T(title, KType.subheadline.semibold(), modifier = Modifier.weight(1f), maxLines = 1)
                T(time, KType.caption, K.colors.muted)
            }
            T(body, if (unread > 0) KType.subheadline.semibold() else KType.subheadline, if (unread > 0) K.colors.ink else K.colors.muted, maxLines = 1)
            if (status != null) Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Pill(Labels.status(status), orderTone(status))
                if (wait > 0) Pill("รอตอบ $wait นาที", Tone.Bad)
            }
        }
        Badge(unread)
    }
    Box(Modifier.padding(start = 64.dp).fillMaxWidth().height(1.dp).background(K.colors.hair))
    }
}

/** เน็ตของเครื่อง (ข้อความที่พิมพ์ตอนเน็ตหลุดจะส่งเองเมื่อกลับมา) */
@Composable
private fun rememberOnline(): Boolean {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var online by remember { mutableStateOf(true) }
    DisposableEffect(context) {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        online = cm.activeNetwork != null
        val cb = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) { scope.launch { online = true } }
            override fun onLost(network: Network) { scope.launch { online = cm.activeNetwork != null } }
        }
        cm.registerDefaultNetworkCallback(cb)
        onDispose { cm.unregisterNetworkCallback(cb) }
    }
    return online
}

private enum class SendState { Sending, Waiting, Failed }

@Stable
private class Pending(val id: Long, val body: String, val photo: Uri?) {
    var state by mutableStateOf(SendState.Sending)
}

/** สถานะของห้องแชท 1 ห้อง */
@Stable
private class RoomState(val orderId: String, val scope: CoroutineScope) {
    val live = ChatSocket(scope)
    var data by mutableStateOf<ChatResponse?>(null)
    val pending = mutableStateListOf<Pending>()
    var error by mutableStateOf<String?>(null)
    var peerTyping by mutableStateOf(false)
    var busy by mutableStateOf(false)
    var online = true
    private var typingUntil = 0L
    private var typingSentAt = 0L
    private var loading: Job? = null
    private var again = false
    private var nextId = 0L

    /** หน้าจอเปิดอยู่: ต่อสายเรียลไทม์ + ดึงสำรอง (มีสาย ทุก 20 วินาที · ไม่มีสาย ทุก 3 วินาที) */
    suspend fun watch() {
        live.onSignal = { s ->
            when (s) {
                ChatSocket.Signal.Typing -> {
                    typingUntil = SystemClock.elapsedRealtime() + 6000
                    peerTyping = true
                    scope.launch {
                        delay(6100)
                        if (SystemClock.elapsedRealtime() >= typingUntil) peerTyping = false
                    }
                }
                ChatSocket.Signal.Changed -> {
                    typingUntil = 0
                    peerTyping = false
                    scope.launch { load() }
                }
                ChatSocket.Signal.Seen -> scope.launch { load() }
            }
        }
        live.start(orderId)
        try {
            if (App.store.orders == null) App.store.loadOrders()
            var last = -100_000L
            while (true) {
                if (!live.connected || SystemClock.elapsedRealtime() - last >= 20_000) {
                    load()
                    last = SystemClock.elapsedRealtime()
                }
                delay(3000)
            }
        } finally {
            live.stop()
        }
    }

    /** หลายสัญญาณติดกัน = โหลดรอบเดียว */
    suspend fun load() {
        loading?.takeIf { it.isActive }?.let {
            again = true
            it.join()
            return
        }
        val job = scope.launch {
            do {
                again = false
                loadOnce()
            } while (again)
        }
        loading = job
        job.join()
    }

    private suspend fun loadOnce() = try {
        val r: ChatResponse = Api.get("/orders/$orderId/messages")
        data = r
        peerTyping = r.peerTyping || SystemClock.elapsedRealtime() < typingUntil
        if (pending.isEmpty()) error = null
        App.store.markRead(orderId)
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        if (online) error = userMessage(e)
        Unit
    }

    fun enqueue(body: String, photo: Uri? = null) {
        val p = Pending(nextId++, body, photo)
        pending.add(p)
        error = null
        deliver(p)
    }

    fun deliver(p: Pending) {
        if (!online) {
            p.state = SendState.Waiting
            return
        }
        p.state = SendState.Sending
        // ส่งให้จบแม้ออกจากห้องไปแล้ว
        launchApp(onError = {
            p.state = if (online) SendState.Failed else SendState.Waiting
            if (online) error = userMessage(it)
        }) {
            if (p.photo != null) Api.upload("/orders/$orderId/messages/photo", ImageEncoder.chatPhoto(App.context, p.photo))
            else Api.run("POST", "/orders/$orderId/messages", mapOf("body" to p.body))
            Feedback.tap()
            load()
            pending.remove(p)
        }
    }

    fun typed(v: String) {
        val now = SystemClock.elapsedRealtime()
        if (v.isBlank() || now - typingSentAt < 3000) return
        typingSentAt = now
        if (!live.sendTyping()) scope.launch { quiet { Api.run("POST", "/orders/$orderId/typing") } }
    }

    fun act(path: String, body: Map<String, Any?>, done: () -> Unit = {}) {
        if (busy) return
        busy = true
        launchApp(onError = { busy = false; Toast.show(it) }) {
            Api.run("POST", "/orders/$orderId/$path", body)
            Feedback.success()
            done()
            load()
            busy = false
        }
    }
}

private sealed interface RowItem {
    val key: String

    data class Day(val sec: Long) : RowItem { override val key get() = "d${BKK.ymd(sec)}" }
    data class Event(val at: Long, val text: String) : RowItem { override val key get() = "e$at$text" }
    data class Msg(val m: ChatMessage) : RowItem { override val key get() = m.id }
}

private fun rows(d: ChatResponse): List<RowItem> {
    val all = d.events.orEmpty().map { Triple(it.at, 0, RowItem.Event(it.at, it.text) as RowItem) } + d.messages.map { Triple(it.createdAt, 1, RowItem.Msg(it) as RowItem) }
    val out = mutableListOf<RowItem>()
    var last = ""
    all.sortedWith(compareBy({ it.first }, { it.second })).forEach { (at, _, row) ->
        val day = BKK.ymd(at)
        if (day != last) out += RowItem.Day(at)
        last = day
        out += row
    }
    return out.distinctBy { it.key }
}

private val quickDefaults = listOf("รอสักครู่นะ", "อาหารพร้อมแล้ว", "ของหมด ขอเปลี่ยนได้ไหม", "ขอบคุณ")

/** quick = อยู่ในช่องของหน้าอื่นที่บอกออเดอร์ให้แล้ว (งานส่งบนจอกว้าง): ไม่ต้องมีหัวซ้ำ ข้อความด่วนเรียงลงมา
 *  ห้องแชทของออเดอร์ (ฝั่งร้าน): แผงเมนู ＋ (ChatPanel.kt) การ์ดขอเพิ่มเมนู ปุ่มขั้นถัดไปของออเดอร์ · เรียลไทม์ผ่าน WebSocket */
@Composable
fun ChatRoom(orderId: String, quick: List<String>? = null) {
    val scope = rememberCoroutineScope()
    val room = remember(orderId) { RoomState(orderId, scope) }
    val owner = LocalLifecycleOwner.current
    val online = rememberOnline()
    var viewing by remember { mutableStateOf<ChatMessage?>(null) }
    var slip by remember { mutableStateOf<String?>(null) }
    val order = App.store.chatOrders?.firstOrNull { it.id == orderId }
    val data = room.data

    LaunchedEffect(room, owner) { owner.repeatOnLifecycle(Lifecycle.State.STARTED) { room.watch() } }
    LaunchedEffect(online) {
        val back = online && !room.online
        room.online = online
        if (back) {
            room.pending.filter { it.state == SendState.Waiting }.forEach { room.deliver(it) }
            room.live.reconnectNow()
            room.load()
        }
    }

    // มือถือ: หัวเหลือชื่อกับเลขออเดอร์ รายการอยู่ในป้ายที่แตะดูได้ บอลลูนส้ม
    val phone = quick == null && !LocalScreen.current.wide
    val context = LocalContext.current
    // ห้องกว้างพอ: การ์ดออเดอร์เต็มอยู่ข้างแชท ทำต่อได้โดยไม่ต้องกลับหน้าออเดอร์
    val side = order?.takeIf { LocalScreen.current.pane >= 720.dp && App.store.role != Role.Delivery && it.active }
    var sheet by remember { mutableStateOf<OrderSheet?>(null) }
    Row(Modifier.fillMaxSize().background(K.colors.bgSoft)) {
        Column(Modifier.weight(1f).fillMaxHeight()) {
            if (phone) PhoneTop(order?.customer ?: data?.order?.let { "#${it.code}" } ?: "แชท", order?.let { "#${it.code} ${Labels.method(it.method)}" + if (it.unpaid) " · ${Labels.status(it.status)}" else "" } ?: data?.order?.let { Labels.method(it.method) }) {
                val tel = if (App.store.role == Role.Delivery) null else order?.phone?.filter { it.isDigit() || it == '+' }?.ifEmpty { null }
                if (tel != null) IconBtn(Icons.Filled.Call, "โทรหา${order?.customer.orEmpty()}") { context.openUrl("tel:$tel") }
                Mute(room, data)
            } else if (quick == null) TopBar(order?.let { "#${it.code} · ${it.customer}" } ?: data?.order?.let { "#${it.code}" } ?: "แชท", routerBack) {
                Mute(room, data)
            }
            if (!online || !(phone || quick != null)) RoomHeader(room, order, online, action = side == null, info = quick == null && !phone)

            val list = rememberLazyListState()
            val rows = remember(data) { data?.let { rows(it) }.orEmpty() }
            LaunchedEffect(rows.lastOrNull()?.key, room.pending.size) { if (rows.isNotEmpty()) list.animateScrollToItem(0) }
            // เรียงจากล่างขึ้นบน: เปิดมาเห็นข้อความล่าสุดเสมอ และแป้นพิมพ์ดันรายการขึ้นเอง
            LazyColumn(Modifier.weight(1f).fillMaxWidth(), list, PaddingValues(16.dp), reverseLayout = true, verticalArrangement = Arrangement.spacedBy(10.dp, Alignment.Bottom), horizontalAlignment = Alignment.CenterHorizontally) {
                if (room.peerTyping && data?.open == true) item("typing") {
                    Row(Modifier.widthIn(max = PAGE_WIDTH).fillMaxWidth()) { T("กำลังพิมพ์…", KType.subheadline, K.colors.muted, Modifier.clip(RoundedCornerShape(18.dp)).background(K.colors.surface).padding(horizontal = 14.dp, vertical = 10.dp)) }
                }
                items(room.pending.reversed(), key = { "p${it.id}" }) { p -> PendingRow(p) { room.deliver(p) } }
                items(rows.asReversed(), key = { it.key }) { r -> RowView(r, data, room, { viewing = it }, { slip = it }) }
                if (phone && order != null) item("order") { OrderChip(order) { sheet = OrderSheet.Detail(order.id) } }
                if (data == null) item("load") { LoadingOrError(room.error) { room.load() } }
                else if (rows.isEmpty() && room.pending.isEmpty()) item("empty") { Hint("ยังไม่มีข้อความ\nแชทนี้ลบเองหลังออเดอร์จบ 24 ชม.", Modifier.padding(bottom = 40.dp), TextAlign.Center) }
            }
            // พนักงานส่ง: ข้อความด่วนเรียงลงมา แตะแล้วส่งเลย
            if (data != null) Composer(room, data, quick ?: courierQuick.takeIf { phone && App.store.role == Role.Delivery })
        }
        if (side != null) {
            PaneLine()
            Column(Modifier.width(332.dp).fillMaxHeight().verticalScroll(rememberScrollState()).statusBarsPadding().padding(14.dp)) {
                OrderCard(side, rememberNow(), App.store.shop?.prepMinutes ?: 15, App.store.couriers, false, Modifier, inChat = true) { sheet = it }
            }
        }
    }
    sheet?.let { s -> OrderSheets(s) { sheet = null } }
    viewing?.let { m -> PhotoViewer("/orders/$orderId/messages/${m.id}/photo", "${if (m.mine) "คุณ" else "ลูกค้า"} · ${BKK.dayTime(m.createdAt)}") { viewing = null } }
    slip?.let { path -> Sheet({ slip = null }, "สลิปส่วนเพิ่ม") { ZoomImage(path) } }
}

@Composable
private fun Mute(room: RoomState, d: ChatResponse?) {
    if (d != null && d.open) IconBtn(
        if (d.muted) Icons.Filled.NotificationsOff else Icons.Filled.NotificationsNone, if (d.muted) "เปิดเสียงแจ้งเตือนแชทนี้" else "ปิดเสียงแจ้งเตือนแชทนี้",
    ) { room.act("chat/mute", mapOf("muted" to !d.muted)) }
}

/** ป้ายออเดอร์บนสุดของห้อง: แตะเพื่อดูออเดอร์และทำขั้นต่อไป */
@Composable
private fun OrderChip(o: ShopOrder, onOpen: () -> Unit) = Row(
    Modifier.heightIn(min = 32.dp).tap(o.active, label = "ดูออเดอร์และทำขั้นต่อไป", onClick = onOpen).clip(CircleShape).background(SegsFill).padding(horizontal = 14.dp),
    Arrangement.spacedBy(4.dp), Alignment.CenterVertically,
) {
    T("#${o.code} " + o.items.joinToString(", ") { "${it.name} ${it.qty}" }, b(13, W6), K.colors.muted, Modifier.weight(1f, fill = false), maxLines = 1)
    if (o.active) Ic(Icons.AutoMirrored.Filled.KeyboardArrowRight, 16.dp)
}

@Composable
private fun RoomHeader(room: RoomState, order: ShopOrder?, online: Boolean, action: Boolean, info: Boolean) = Column(Modifier.background(K.colors.surface)) {
    if (info) room.data?.order?.let { o ->
        Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 10.dp), Arrangement.spacedBy(10.dp), Alignment.CenterVertically) {
            Column(Modifier.weight(1f), Arrangement.spacedBy(4.dp)) {
                T("${Labels.method(o.method)} · ${baht(o.newTotal ?: o.total)}" + if (o.pickupCode.isNullOrEmpty()) "" else " · รหัส ${o.pickupCode}", KType.subheadline.semibold())
                Pill(Labels.status(o.status), orderTone(o.status))
            }
            val next = order?.next
            if (action && order != null && next != null && App.store.role != Role.Delivery) PrimaryButton(next, full = false, height = 40.dp, enabled = !room.busy) {
                room.busy = true
                launchApp(onError = { room.busy = false }) {
                    App.store.act(order, "advance")
                    room.load()
                    room.busy = false
                }
            }
        }
    }
    if (!online) T("ไม่มีอินเทอร์เน็ต · ข้อความจะส่งเมื่อกลับมาออนไลน์", KType.caption, K.colors.warn, Modifier.fillMaxWidth().background(K.colors.warnBg).padding(6.dp), TextAlign.Center)
    if (info) Line()
}

@Composable
private fun RowView(r: RowItem, d: ChatResponse?, room: RoomState, onPhoto: (ChatMessage) -> Unit, onSlip: (String) -> Unit) {
    when (r) {
        is RowItem.Day -> T(if (BKK.isToday(r.sec)) "วันนี้" else BKK.day(r.sec), KType.caption, K.colors.muted, Modifier.clip(CircleShape).background(K.colors.fill).padding(horizontal = 12.dp, vertical = 4.dp))
        is RowItem.Event -> T("${BKK.time(r.at)} · ${r.text}", KType.caption, K.colors.muted, align = TextAlign.Center)
        is RowItem.Msg -> {
            val m = r.m
            if (m.kind == "extra_update") return T(m.body, KType.caption, K.colors.muted, align = TextAlign.Center)
            Side(m.mine) {
                Bubble(m, d, room, onPhoto, onSlip)
                T(BKK.time(m.createdAt) + if (m.mine && (d?.peerSeenAt ?: 0) > m.createdAt) " · อ่านแล้ว" else "", KType.caption2, K.colors.muted)
            }
        }
    }
}

/** ข้อความชิดขวา (ของเรา) หรือชิดซ้าย */
@Composable
private fun Side(mine: Boolean, content: @Composable ColumnScope.() -> Unit) = Box(Modifier.widthIn(max = PAGE_WIDTH).fillMaxWidth(), if (mine) Alignment.CenterEnd else Alignment.CenterStart) {
    Column(
        Modifier.padding(start = if (mine) 48.dp else 0.dp, end = if (mine) 0.dp else 48.dp), Arrangement.spacedBy(4.dp),
        if (mine) Alignment.End else Alignment.Start, content,
    )
}

@Composable
private fun Bubble(m: ChatMessage, d: ChatResponse?, room: RoomState, onPhoto: (ChatMessage) -> Unit, onSlip: (String) -> Unit) {
    val context = LocalContext.current
    val meta = m.meta
    when (m.kind ?: "text") {
        "image" -> AuthImage(
            "/orders/${room.orderId}/messages/${m.id}/photo", Modifier.size(200.dp).tap { onPhoto(m) }.clip(RoundedCornerShape(16.dp)),
            label = if (m.mine) "รูปที่ร้านส่ง แตะเพื่อดูเต็มจอ" else "รูปจากลูกค้า แตะเพื่อดูเต็มจอ",
        )
        "order" -> ChatCard("ออเดอร์ #${meta?.code.orEmpty()}") {
            T(meta?.items.orEmpty().joinToString(" · ") { "${it.name} ×${it.qty}" }, KType.subheadline)
            Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                T(baht(meta?.total ?: 0), KType.headline)
                meta?.status?.let { Pill(Labels.status(it), orderTone(it)) }
            }
            if (!meta?.pickupCode.isNullOrEmpty()) Hint("รหัสรับ ${meta?.pickupCode}")
        }
        "pickup" -> ChatCard("จุดรับของ") {
            if (!meta?.note.isNullOrEmpty()) T(meta?.note.orEmpty(), KType.subheadline)
            if (meta?.lat != null && meta.lng != null) TextBtn("เปิดแผนที่") { context.openUrl("https://www.google.com/maps?q=${meta.lat},${meta.lng}") }
        }
        "arrived" -> ChatCard("ลูกค้าถึงร้านแล้ว", tint = true) {
            T("#${meta?.code ?: d?.order?.code.orEmpty()}" + if (meta?.pickupCode.isNullOrEmpty()) "" else " · รหัสรับ ${meta?.pickupCode}", KType.subheadline)
        }
        "extra" -> {
            val ex = d?.extras?.firstOrNull { it.id == meta?.extraId }
            if (ex != null) ExtraCard(ex, d, room, onSlip) else TextBubble(m.body, m.mine)
        }
        "swap" -> ChatCard("เสนอเมนูแทน") {
            T("${meta?.from.orEmpty()} หมด เปลี่ยนเป็น ${meta?.to.orEmpty()} ×${meta?.qty ?: 1}", KType.subheadline)
            Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                T("ราคาเท่าเดิม ${baht((meta?.price ?: 0) * (meta?.qty ?: 1))}", KType.subheadline.semibold())
                when {
                    meta?.status == "accepted" -> Pill("ตกลงแล้ว", Tone.Ok)
                    meta?.status == "rejected" -> Pill("ไม่เปลี่ยน", Tone.Bad)
                    d?.order?.status in swapOk -> Pill("รอลูกค้าตอบ", Tone.Warn)
                }
            }
        }
        else -> TextBubble(m.body, m.mine, onLong = { context.copyText(m.body) })
    }
}

@Composable
private fun TextBubble(body: String, mine: Boolean, onLong: (() -> Unit)? = null) {
    val phone = !LocalScreen.current.wide
    // มือถือ: หางบอลลูน = มุมล่างฝั่งคนพูด
    val shape = if (phone) RoundedCornerShape(20.dp, 20.dp, if (mine) 6.dp else 20.dp, if (mine) 20.dp else 6.dp) else RoundedCornerShape(18.dp)
    val base = if (onLong != null) Modifier.tap(scale = 0.99f, role = null, onLongClick = onLong) {} else Modifier
    T(
        body, KType.body, if (mine) Color.White else K.colors.ink,
        base.clip(shape).background(if (!mine) K.colors.surface else if (phone) K.colors.brand else K.colors.shop).border(1.dp, if (mine || phone) Color.Transparent else K.colors.line, shape).padding(horizontal = 14.dp, vertical = 10.dp),
    )
}

@Composable
private fun ChatCard(title: String, tint: Boolean = false, content: @Composable ColumnScope.() -> Unit) {
    val shape = RoundedCornerShape(16.dp)
    Column(Modifier.width(280.dp).clip(shape).background(if (tint) K.colors.brandTint else K.colors.surface).border(1.dp, K.colors.line, shape).padding(12.dp), Arrangement.spacedBy(8.dp)) {
        T(title, KType.subheadline.bold(), if (tint) K.colors.brandDark else K.colors.ink)
        content()
    }
}

/** ลูกค้าขอเพิ่มเมนู: ร้านรับ/ไม่รับ แล้วลูกค้าจ่ายส่วนเพิ่ม ร้านเช็กเงินแล้วยืนยัน */
@Composable
private fun ExtraCard(ex: OrderExtra, d: ChatResponse, room: RoomState, onSlip: (String) -> Unit) = ChatCard(if (ex.status == "paid_review") "ลูกค้าจ่ายส่วนเพิ่มแล้ว" else "ลูกค้าขอเพิ่มเมนู") {
    T(ex.items.joinToString(" · ") { "${it.name} ×${it.qty}" }, KType.subheadline)
    if (!ex.note.isNullOrEmpty()) Hint("หมายเหตุ: ${ex.note}")
    Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
        T("ส่วนเพิ่ม ${baht(ex.amount)}", KType.subheadline.semibold())
        Pill(ex.pill.first, ex.pill.second)
    }
    if (ex.status == "pending") {
        d.order?.let { Hint("ยอดใหม่ ${baht((it.newTotal ?: it.total) + ex.amount)} · ถ้ารับ ลูกค้าจะสแกนจ่ายส่วนเพิ่มในแชท") }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            PrimaryButton("รับคำขอ", Modifier.weight(1f), !room.busy, 42.dp) { room.act("extras/${ex.id}/answer", mapOf("accept" to true)) }
            SecondaryButton("ไม่รับ", Modifier.weight(1f), enabled = !room.busy, height = 42.dp) { room.act("extras/${ex.id}/answer", mapOf("accept" to false)) }
        }
    }
    if (ex.status == "paid_review") {
        Hint("เช็กยอดเงินเข้าในแอปธนาคารก่อนกด")
        SecondaryButton("ดูสลิป", height = 42.dp) { onSlip("/orders/${room.orderId}/extras/${ex.id}/slip") }
        PrimaryButton("ได้รับเงินแล้ว", enabled = !room.busy, height = 42.dp) { room.act("extras/${ex.id}/confirm", mapOf("ok" to true)) }
        SecondaryButton("ไม่พบเงินเข้า", danger = true, enabled = !room.busy, height = 42.dp) { room.act("extras/${ex.id}/confirm", mapOf("ok" to false)) }
    }
}

@Composable
private fun PendingRow(p: Pending, retry: () -> Unit) = Side(mine = true) {
    Box(Modifier.alpha(0.6f)) {
        if (p.photo != null) AsyncImage(p.photo, "รูปที่กำลังส่ง", Modifier.size(200.dp).clip(RoundedCornerShape(16.dp)), contentScale = ContentScale.Crop) else TextBubble(p.body, true)
    }
    if (p.state == SendState.Failed) TextBtn("ส่งไม่สำเร็จ · แตะเพื่อส่งใหม่", color = K.colors.bad, onClick = retry)
    else T(if (p.state == SendState.Waiting) "รอส่ง" else "กำลังส่ง…", KType.caption2, K.colors.muted)
}

@Composable
private fun MessageField(value: String, onChange: (String) -> Unit, placeholder: String, modifier: Modifier) = BasicTextField(
    value, onChange, modifier.semantics { contentDescription = placeholder }, textStyle = KType.body.copy(color = K.colors.ink), maxLines = 4,
    keyboardOptions = KeyboardOptions(KeyboardCapitalization.Sentences), cursorBrush = SolidColor(K.colors.brand),
    decorationBox = { inner ->
        Box(Modifier.clip(RoundedCornerShape(22.dp)).background(K.colors.fill).padding(horizontal = 14.dp, vertical = 11.dp), Alignment.CenterStart) {
            if (value.isEmpty()) T(placeholder, KType.body, K.colors.muted, maxLines = 1)
            inner()
        }
    },
)

@Composable
private fun Composer(room: RoomState, d: ChatResponse, quick: List<String>?) = Column(Modifier.fillMaxWidth().background(K.colors.surface).padding(vertical = 10.dp), Arrangement.spacedBy(8.dp), Alignment.CenterHorizontally) {
    room.error?.let { T(it, KType.footnote, K.colors.bad, Modifier.padding(horizontal = 16.dp)) }
    if (!d.open) {
        val left = d.deletesAt?.minus(nowSec())
        Hint(if (left != null && left > 0) "ออเดอร์จบแล้ว ส่งข้อความเพิ่มไม่ได้ · แชทนี้ลบเองใน ${maxOf(1, (left + 3599) / 3600)} ชม." else d.closesNote ?: "ส่งข้อความในแชทนี้ไม่ได้", Modifier.padding(horizontal = 16.dp), TextAlign.Center)
        return@Column
    }
    val context = LocalContext.current
    var text by rememberSaveable { mutableStateOf("") }
    var shot by rememberSaveable { mutableStateOf<Uri?>(null) }
    var plus by remember { mutableStateOf(false) }
    val focus = LocalFocusManager.current
    // ส่งจากแผงเมนู แล้วพับแผง
    fun send(body: String, photo: Uri? = null) {
        plus = false
        room.enqueue(body, photo)
    }
    val pick = rememberPhotoPicker { send("รูปภาพ", it) }
    val camera = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { ok -> if (ok) shot?.let { send("รูปภาพ", it) } }
    BackHandler(plus) { plus = false }
    if (plus) ShopChatPanel(
        room.orderId, d, d.quick ?: quickDefaults, room.busy, onPhoto = pick,
        onCamera = {
            val uri = shareFile(context, "photo-${System.currentTimeMillis()}.jpg").second
            shot = uri
            try { camera.launch(uri) } catch (e: Exception) { Toast.show("เครื่องนี้เปิดกล้องไม่ได้") }
        },
        onText = { send(it) }, onCard = { path, body -> room.act(path, body) { plus = false } },
    ) else if (quick != null) Column(Modifier.fillMaxWidth().padding(horizontal = 12.dp), Arrangement.spacedBy(8.dp)) {
        T("แตะเพื่อส่งเลย", b(13, W6), K.colors.muted)
        quick.forEach { q -> OutlineButton(q, height = 46.dp) { room.enqueue(q) } }
    }
    Row(Modifier.widthIn(max = PAGE_WIDTH).fillMaxWidth().padding(horizontal = 12.dp), Arrangement.spacedBy(8.dp), Alignment.Bottom) {
        PlusButton(plus) {
            focus.clearFocus()
            plus = !plus
        }
        MessageField(text, { v -> text = v.take(500); room.typed(v) }, "พิมพ์ข้อความถึงลูกค้า", Modifier.weight(1f).heightIn(min = 46.dp).onFocusChanged { if (it.isFocused) plus = false })
        Box(
            Modifier.size(46.dp).tap(text.isNotBlank(), scale = 0.95f) {
                val body = text.trim()
                text = ""
                room.enqueue(body)
            }.semantics { contentDescription = "ส่งข้อความ" }.clip(CircleShape).background(if (text.isBlank()) K.colors.muted.copy(alpha = 0.5f) else K.colors.brand),
            Alignment.Center,
        ) { Ic(Icons.Filled.ArrowUpward, 22.dp, Color.White) }
    }
}

/** ไฟล์ชั่วคราวที่แอปอื่นเปิดได้ (ถ่ายรูป · ส่งต่อรูป) */
fun shareFile(context: Context, name: String): Pair<File, Uri> {
    val file = File(File(context.cacheDir, "share").apply { mkdirs() }, name)
    return file to FileProvider.getUriForFile(context, "${context.packageName}.files", file)
}

/** ดูรูปในแชทเต็มจอ + บันทึก/ส่งต่อ */
@Composable
internal fun PhotoViewer(path: String, title: String, note: String = "รูปในแชทลบพร้อมแชท 24 ชม. หลังออเดอร์จบ · บันทึกเก็บไว้ได้", onClose: () -> Unit) {
    val context = LocalContext.current
    Dialog(onClose, DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false)) {
        Column(Modifier.fillMaxSize().background(Color.Black).statusBarsPadding().navigationBarsPadding()) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                IconBtn(Icons.Filled.Close, "ปิด", color = Color.White, onClick = onClose)
                T(title, KType.subheadline.semibold(), Color.White, Modifier.weight(1f), TextAlign.Center, 1)
                IconBtn(Icons.Filled.Share, "บันทึกหรือส่งต่อ", color = Color.White) {
                    launchApp {
                        val bytes = Api.raw(path)
                        val (file, uri) = shareFile(context, "chat.jpg")
                        withContext(Dispatchers.IO) { file.writeBytes(bytes) }
                        context.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("image/*").putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION), null))
                    }
                }
            }
            Box(Modifier.weight(1f).fillMaxWidth(), Alignment.Center) { ZoomImage(path) }
            T(note, KType.caption, Color.White.copy(alpha = 0.7f), Modifier.fillMaxWidth().padding(16.dp), TextAlign.Center)
        }
    }
}

/** ข้อความด่วน (สูงสุด 8) + ตอบอัตโนมัติเมื่อร้านปิด — เจ้าของร้านเท่านั้น */
@Composable
fun ChatSettingsPage() {
    val settings = rememberLoader<ChatSettings>("/shop/chat-settings")
    val first = settings.data
    Page("ข้อความด่วน", form = true) {
        if (first == null) LoadingOrError(settings.error) { settings.load() } else ChatSettingsForm(first)
    }
}

@Composable
private fun ChatSettingsForm(d: ChatSettings) {
    var quick by remember { mutableStateOf(d.quick) }
    var draft by remember { mutableStateOf("") }
    var auto by remember { mutableStateOf(d.autoReply != null) }
    var reply by remember { mutableStateOf(d.autoReply ?: "ร้านปิดแล้ว จะตอบพรุ่งนี้ 10:00 นะคะ") }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val max = d.max ?: 8
    fun swap(a: Int, b: Int) { quick = quick.toMutableList().also { val x = it[a]; it[a] = it[b]; it[b] = x } }

    Hint("ข้อความที่กดส่งได้ทันทีในห้องแชท เรียงตามที่จัดไว้ สูงสุด $max ข้อความ")
    Card(gap = 0.dp) {
        quick.forEachIndexed { i, q ->
            if (i > 0) Line()
            Row(verticalAlignment = Alignment.CenterVertically) {
                T(q, KType.body, modifier = Modifier.weight(1f))
                IconBtn(Icons.Filled.ArrowUpward, "เลื่อนขึ้น: $q", color = K.colors.muted, enabled = i > 0) { swap(i, i - 1) }
                IconBtn(Icons.Filled.ArrowDownward, "เลื่อนลง: $q", color = K.colors.muted, enabled = i < quick.size - 1) { swap(i, i + 1) }
                IconBtn(Icons.Filled.Close, "ลบ: $q", color = K.colors.muted, enabled = quick.size > 1) { quick = quick - q }
            }
        }
    }
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.Bottom) {
        Field("เพิ่มข้อความใหม่", draft, { draft = it }, Modifier.weight(1f), placeholder = if (quick.size >= max) "ครบ $max ข้อความแล้ว" else "")
        SecondaryButton("เพิ่ม", full = false, enabled = quick.size < max && draft.isNotBlank(), height = 46.dp) {
            val v = draft.trim().take(60)
            if (v !in quick) quick = quick + v
            draft = ""
        }
    }
    d.defaults?.let { TextBtn("ใช้ชุดเริ่มต้น") { quick = it } }
    Card(gap = 12.dp) {
        SwitchRow("ตอบอัตโนมัติเมื่อร้านปิด", auto, "ลูกค้าทักตอนร้านปิด ระบบตอบให้ ชั่วโมงละครั้งต่อออเดอร์") { auto = it }
        if (auto) Field("ข้อความตอบอัตโนมัติ", reply, { reply = it.take(200) }, multiline = true)
    }
    ErrorBanner(error)
    PrimaryButton(if (busy) "กำลังบันทึก…" else "บันทึก", enabled = !busy && quick.isNotEmpty() && (!auto || reply.isNotBlank())) {
        busy = true
        launchApp(onError = { error = userMessage(it); busy = false }) {
            Api.run("PUT", "/shop/chat-settings", mapOf("quick" to quick, "auto_reply" to if (auto) reply else JsonNull))
            Toast.show("บันทึกการตั้งค่าแชทแล้ว")
            busy = false
            App.router.back()
        }
    }
}

// ---------- ทีมงาน ----------

private val helpCan = listOf("เมนู ตัวเลือก วัตถุดิบ", "รูป", "เวลาเปิด-ปิด", "ค่าส่ง แผนที่")
private val helpCannot = listOf("พร้อมเพย์ สลิป ยอดเงิน", "Token", "ออเดอร์ของลูกค้า")
private val helpAreas = mapOf("menu" to "เมนู", "options" to "ตัวเลือก", "photo" to "รูป", "hours" to "เวลาเปิด", "delivery" to "ค่าส่ง", "ingredients" to "วัตถุดิบ", "info" to "ข้อมูลร้าน")

/** ซัพพอร์ต: คุยกับทีมงาน · อนุญาตให้ช่วยตั้งค่า 1 ชม. · ดูทุกการแก้ของทีมงาน */
@Composable
fun SupportPage() {
    val support = rememberLoader<SupportResponse>("/shop/support")
    val owner = LocalLifecycleOwner.current
    var text by rememberSaveable { mutableStateOf("") }
    // เรื่องที่เลือกในเมนูช่วยเหลือ (ส่งไปกับข้อความแรก = หัวข้อเคส)
    var topic by rememberSaveable { mutableStateOf<String?>(null) }
    var plus by remember { mutableStateOf(false) }
    var form by remember { mutableStateOf<AdminForm?>(null) }
    var viewing by remember { mutableStateOf<SupportMessage?>(null) }
    LaunchedEffect(owner) {
        owner.repeatOnLifecycle(Lifecycle.State.STARTED) {
            while (true) {
                delay(8000)
                support.load()
            }
        }
    }
    val d = support.data
    LaunchedEffect(d) {
        if (d != null) App.store.supportSeen()
        if (d?.kase?.open == true) topic = null
    }
    // ยังไม่มีเคสเปิดอยู่: ต้องเลือกเรื่องก่อนถึงพิมพ์ได้
    val asking = d?.help != null && topic == null

    /** ข้อความหรือการ์ดจากแผงเมนู */
    fun post(body: Map<String, Any?>, done: () -> Unit = {}) = launchApp {
        if (support.run { Api.run("POST", "/shop/support/messages", if (body["topic"] == null) body + ("topic" to topic) else body) }) {
            plus = false
            done()
        } else Toast.show(support.error ?: "ส่งไม่สำเร็จ")
    }
    fun photo(uri: Uri) = launchApp {
        if (support.run { Api.upload("/shop/support/photo?topic=${topic.orEmpty()}", ImageEncoder.chatPhoto(App.context, uri)) }) plus = false else Toast.show(support.error ?: "ส่งรูปไม่สำเร็จ")
    }

    Column(Modifier.fillMaxSize().background(K.colors.bgSoft)) {
        TopBar("แอดมินกินแถวนี้", routerBack)
        val list = rememberLazyListState()
        LaunchedEffect(d?.messages?.size) { if (d != null) list.animateScrollToItem(0) }
        LazyColumn(Modifier.weight(1f).fillMaxWidth(), list, PaddingValues(16.dp), reverseLayout = true, verticalArrangement = Arrangement.spacedBy(12.dp, Alignment.Bottom), horizontalAlignment = Alignment.CenterHorizontally) {
            if (d == null) item("load") { LoadingOrError(support.error) { support.load() } }
            else {
                // รายการกลับหัว: ตัวแรกอยู่ล่างสุด
                val help = d.help
                if (asking && help != null) item("help") { HelpMenu(help) { topic = it } }
                val k = d.kase
                if (k != null && !k.open && (k.canRate || k.stars != null)) item("rate${k.no}") {
                    RateCase(k, support.busy) { stars, note ->
                        support.go { Api.run("POST", "/shop/support/cases/${k.no}/rate", mapOf("stars" to stars, "note" to note)) }
                    }
                }
                items(d.messages.asReversed(), key = { it.id }) { m -> SupportRow(m) { viewing = m } }
                if (k != null && k.open) item("case") { Hint("เคส #${k.no} · ${k.title}", align = TextAlign.Center) }
                if (d.messages.isEmpty() && !asking) item("empty") { Hint("ยังไม่มีข้อความ ทักทีมงานได้เลย") }
                item("top") {
                    Column(Modifier.widthIn(max = PAGE_WIDTH).fillMaxWidth(), Arrangement.spacedBy(12.dp)) {
                        Grant(d, support.busy) { path -> support.go { Api.run("POST", path) } }
                        Access()
                        val edits = d.edits.orEmpty()
                        if (edits.isNotEmpty()) Section("บันทึกการแก้ไขโดยแอดมิน") {
                            edits.forEach { e ->
                                Column {
                                    T("${helpAreas[e.area] ?: e.area}: ${e.summary}", KType.subheadline)
                                    Hint("${BKK.dayTime(e.createdAt)} · ${e.adminName ?: "ทีมงาน"}")
                                }
                            }
                        }
                    }
                }
            }
        }
        if (d != null && !asking) Column(Modifier.background(K.colors.surface)) {
            Line()
            if (plus) AdminPanel(support.busy, { photo(it) }) { form = it }
            Row(Modifier.fillMaxWidth().padding(12.dp), Arrangement.spacedBy(8.dp), Alignment.Bottom) {
                PlusButton(plus) { plus = !plus }
                MessageField(text, { text = it.take(1000) }, "ข้อความถึงทีมงาน", Modifier.weight(1f))
                PrimaryButton("ส่ง", full = false, height = 46.dp, enabled = !support.busy && text.isNotBlank()) {
                    post(mapOf("body" to text.trim())) { text = "" }
                }
            }
        }
    }
    form?.let { f -> AdminFormSheet(f, { form = null }) { post(it) } }
    viewing?.let { m -> PhotoViewer("/shop/support/photos/${m.id}", "${if (m.mine) "คุณ" else "แอดมิน"} · ${BKK.dayTime(m.createdAt)}", "รูปในห้องนี้ลบเองใน 90 วัน · บันทึกเก็บไว้ได้") { viewing = null } }
}

@Composable
private fun Access() {
    var open by remember { mutableStateOf(false) }
    Card {
        Expand(text = "ทีมงานช่วยตั้งค่าร้านได้แค่ไหน", open = open) { open = !open }
        if (open) {
            Hint("ครั้งละ 1 ชั่วโมง ยกเลิกได้ทุกเมื่อ ทุกการแก้ถูกบันทึกไว้ในหน้านี้ ทีมงานจะส่งคำขอมาในแชท คุณกดอนุญาตเองเท่านั้น")
            Scope()
        }
    }
}

@Composable
private fun Scope() = Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
    helpCan.forEach { T("✓ $it", KType.subheadline, K.colors.ok) }
    helpCannot.forEach { T("✗ $it", KType.subheadline, K.colors.bad) }
}

@Composable
private fun Grant(d: SupportResponse, busy: Boolean, act: (String) -> Unit) {
    val g = d.grant ?: return
    if (g.status == "granted") Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(K.colors.warnBg).padding(14.dp), Arrangement.spacedBy(10.dp)) {
        T("แอดมินกำลังช่วยตั้งค่าร้าน", KType.headline, K.colors.warn)
        g.expiresAt?.let { e -> T("เหลือเวลา ${maxOf(0, (e - (d.now ?: nowSec()) + 59) / 60)} นาที · หมดแล้วสิทธิ์ปิดเอง (ถึง ${BKK.time(e)})", KType.subheadline, K.colors.warn) }
        SecondaryButton("ยกเลิกสิทธิ์ตอนนี้", danger = true, enabled = !busy) { act("/shop/support/grants/revoke") }
    }
    if (g.status == "requested") Section("คำขอเข้าช่วยตั้งค่าร้าน", "ทีมกินแถวนี้ขอสิทธิ์แก้การตั้งค่าร้านของคุณ 1 ชั่วโมง") {
        Scope()
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            PrimaryButton("อนุญาต 1 ชั่วโมง", Modifier.weight(1f), !busy, 44.dp) { act("/shop/support/grants/${g.id}/accept") }
            SecondaryButton("ไม่อนุญาต", Modifier.weight(1f), enabled = !busy) { act("/shop/support/grants/${g.id}/decline") }
        }
    }
}

@Composable
private fun SupportRow(m: SupportMessage, onPhoto: () -> Unit) {
    val context = LocalContext.current
    if (m.sender == "system") return Hint("${m.body} · ${BKK.time(m.createdAt)}", align = TextAlign.Center)
    Side(m.mine) {
        if (!m.mine && m.authorName != null) T(m.authorName, KType.caption.semibold())
        when {
            m.kind == "image" -> AuthImage("/shop/support/photos/${m.id}", Modifier.size(200.dp).tap(onClick = onPhoto).clip(RoundedCornerShape(16.dp)), label = "รูปที่ร้านส่ง แตะเพื่อดูเต็มจอ")
            m.meta != null -> ChatCard(supportCardTitle(m.kind, m.meta)) { SupportCardBody(m.kind, m.meta) }
            else -> TextBubble(m.body, m.mine) { context.copyText(m.body) }
        }
        T(BKK.relative(m.createdAt), KType.caption2, K.colors.muted)
    }
}
