package com.kintaewnee.shop.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.ChatBubbleOutline
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.MoreHoriz
import androidx.compose.material.icons.filled.Storefront
import androidx.compose.material.icons.filled.Wallet
import androidx.compose.material.icons.filled.WarningAmber
import androidx.compose.material.icons.filled.WifiOff
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import com.kintaewnee.shop.App
import com.kintaewnee.shop.api.Api
import com.kintaewnee.shop.api.ShopOrder
import com.kintaewnee.shop.api.Walkin
import com.kintaewnee.shop.launchApp
import com.kintaewnee.shop.store.Chime
import com.kintaewnee.shop.store.Feedback
import com.kintaewnee.shop.store.Toast
import com.kintaewnee.shop.ui.BKK
import com.kintaewnee.shop.ui.Labels
import com.kintaewnee.shop.ui.Lane
import com.kintaewnee.shop.ui.Motion
import com.kintaewnee.shop.ui.Route
import com.kintaewnee.shop.ui.baht
import com.kintaewnee.shop.ui.components.ActButton
import com.kintaewnee.shop.ui.components.Ask
import com.kintaewnee.shop.ui.components.AskDialog
import com.kintaewnee.shop.ui.components.Beat
import com.kintaewnee.shop.ui.components.Chip
import com.kintaewnee.shop.ui.components.CircleButton
import com.kintaewnee.shop.ui.components.Flow
import com.kintaewnee.shop.ui.components.Ic
import com.kintaewnee.shop.ui.components.Item
import com.kintaewnee.shop.ui.components.Line
import com.kintaewnee.shop.ui.components.LoadingOrError
import com.kintaewnee.shop.ui.components.Look
import com.kintaewnee.shop.ui.components.Num
import com.kintaewnee.shop.ui.components.PhoneButton
import com.kintaewnee.shop.ui.components.PhoneHeadFill
import com.kintaewnee.shop.ui.components.PhoneIcon
import com.kintaewnee.shop.ui.components.PhoneLine
import com.kintaewnee.shop.ui.components.PhonePull
import com.kintaewnee.shop.ui.components.PhoneRoot
import com.kintaewnee.shop.ui.components.PhoneRows
import com.kintaewnee.shop.ui.components.PhoneSegs
import com.kintaewnee.shop.ui.components.PhoneSheet
import com.kintaewnee.shop.ui.components.PintoEmpty
import com.kintaewnee.shop.ui.components.PlainInput
import com.kintaewnee.shop.ui.components.PopMenu
import com.kintaewnee.shop.ui.components.RadioRow
import com.kintaewnee.shop.ui.components.RemoteImage
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.box
import com.kintaewnee.shop.ui.components.colors
import com.kintaewnee.shop.ui.components.phoneSide
import com.kintaewnee.shop.ui.imageUrl
import com.kintaewnee.shop.ui.num
import com.kintaewnee.shop.ui.queueLabel
import com.kintaewnee.shop.ui.slotText
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.W5
import com.kintaewnee.shop.ui.theme.W6
import com.kintaewnee.shop.ui.theme.W7
import com.kintaewnee.shop.ui.theme.b
import com.kintaewnee.shop.ui.thumb
import kotlinx.coroutines.CancellationException
import kotlinx.serialization.json.JsonNull

// หน้าออเดอร์บนมือถือ: ใหม่ กำลังทำ พร้อม เสร็จ · การ์ด 3 โซน ปุ่มหลักปุ่มเดียว
// แบบ: MS-Orders MS-Cooking MS-Ready MS-Done · หน้าร้าน/ครัวใช้การ์ดเดียวกันแต่ไม่เห็นยอดขาย · คู่กับ ios-shop/.../PhoneOrders.swift

/** คำบนปุ่มหลักของการ์ดมือถือ */
val ShopOrder.phoneNext: String? get() = if (status == "slip_review") (if (payshop) "เงินเข้าแล้ว เริ่มทำ" else "รับ เริ่มทำ") else boardNext
val ShopOrder.mustCheckSlip: Boolean get() = status == "slip_review" && !slipOK && !payshop

/** แผ่นที่เปิดจากหน้าออเดอร์มือถือ */
sealed interface PhoneAsk {
    data class Problem(val o: ShopOrder) : PhoneAsk
    data class Assign(val o: ShopOrder) : PhoneAsk
    data class Closed(val o: ShopOrder) : PhoneAsk
    data class Unpaid(val o: ShopOrder) : PhoneAsk
    data class Detail(val id: String) : PhoneAsk
}

@Composable
fun PhoneAsks(ask: PhoneAsk?, set: (PhoneAsk?) -> Unit) {
    val close = { set(null) }
    when (ask) {
        null -> Unit
        is PhoneAsk.Problem -> PhoneProblem(ask.o, close)
        is PhoneAsk.Assign -> PhoneAssign(ask.o, close)
        is PhoneAsk.Closed -> PhoneClosed(ask.o, close) { set(PhoneAsk.Unpaid(ask.o)) }
        is PhoneAsk.Unpaid -> OrderSheets(OrderSheet.ReportUnpaid(ask.o), close)
        is PhoneAsk.Detail -> OrderDetailSheet(ask.id, close)
    }
}

private sealed interface Slot {
    val id: String
    val at: Long
    data class Order(val o: ShopOrder) : Slot { override val id get() = o.id; override val at get() = o.clockStart }
    data class Queue(val w: Walkin) : Slot { override val id get() = "w${w.id}"; override val at get() = (if (w.status == "ready") w.updatedAt else w.createdAt) ?: 0L }
}

@Composable
fun PhoneOrders(now: Long) {
    val store = App.store
    val router = App.router
    var ask by remember { mutableStateOf<PhoneAsk?>(null) }
    val all = store.orders.orEmpty()
    fun slots(walkin: String?, keep: (ShopOrder) -> Boolean): List<Slot> =
        (all.filter(keep).map { Slot.Order(it) } + store.walkins.filter { it.status == walkin }.map { Slot.Queue(it) }).sortedBy { it.at }
    val new = slots(null) { it.status == "slip_review" }
    val cook = slots("waiting") { it.status == "preparing" }
    val ready = slots("ready") { it.isLater }
    PhoneRoot {
        Head(now)
        PhoneSegs(
            listOf(Lane.New to "ใหม่ ${new.size}", Lane.Cooking to "กำลังทำ ${cook.size}", Lane.Ready to "พร้อม ${ready.size}", Lane.Done to "เสร็จ"), router.lane,
            Modifier.padding(start = phoneSide(), end = phoneSide(), top = 6.dp, bottom = 10.dp),
        ) { router.lane = it }
        PhonePull({ store.load(); store.loadOrders(); if (router.lane == Lane.Done) store.loadDone(); store.loadCouriers() }, Modifier.weight(1f)) {
            val list = when (router.lane) { Lane.New -> new; Lane.Cooking -> cook; Lane.Ready -> ready; Lane.Done -> emptyList() }
            LazyColumn(Modifier.fillMaxSize(), key(router.lane) { rememberLazyListState() }, PaddingValues(start = phoneSide(), end = phoneSide(), top = 2.dp, bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                store.offlineSince?.let { since -> item("offline") { PhoneOffline(since) } }
                item("notices") { Column(verticalArrangement = Arrangement.spacedBy(12.dp)) { WideNotices(now) } }
                if (store.orders == null) item("load") { LoadingOrError(store.error) { store.loadOrders() } }
                else if (router.lane == Lane.Done) item("done") { Done { ask = it } }
                else {
                    if (list.isEmpty()) item("empty") {
                        PintoEmpty("ไม่มีออเดอร์ในช่องนี้", when (router.lane) { Lane.New -> "ออเดอร์ใหม่เข้าจะดังและเด้งขึ้นมา"; Lane.Cooking -> "กดรับออเดอร์แล้วจะย้ายมาที่นี่"; else -> "ทำเสร็จแล้วจะย้ายมาที่นี่" })
                    }
                    items(list, key = { it.id }, contentType = { it is Slot.Order }) { s ->
                        Box(Modifier.animateItem(Motion.quick(), Motion.move(), Beat.swap())) {
                            when (s) {
                                is Slot.Order -> PhoneOrderCard(s.o, now, store.shop?.prepMinutes ?: 15, s.o.id in store.fresh) { ask = it }
                                is Slot.Queue -> PhoneWalkinCard(s.w, now)
                            }
                        }
                    }
                }
            }
        }
    }
    PhoneAsks(ask) { ask = it }
}

// ---------- หัว ----------

@Composable
private fun Head(now: Long) = Row(Modifier.fillMaxWidth().height(52.dp).padding(horizontal = phoneSide()), Arrangement.spacedBy(10.dp), Alignment.CenterVertically) {
    val store = App.store
    // จอเล็กมาก: เว้นรูปร้านไว้ ให้ยอดวันนี้พอดีบรรทัด
    if (LocalConfiguration.current.screenWidthDp >= 360) RemoteImage(thumb(store.shop?.imageUrl), Modifier.size(42.dp).clip(RoundedCornerShape(13.dp)), Icons.Filled.Storefront)
    val s = store.stats
    val sub = if (!store.isOwner) "${personName()} หน้าร้าน/ครัว" else if (s == null) " " else "วันนี้ ${num(s.today)} ออเดอร์ ${baht(s.salesToday ?: 0)}"
    Column(Modifier.weight(1f).semantics(mergeDescendants = true) {}) {
        T(store.shop?.name.orEmpty(), b(17, W7), maxLines = 1)
        Num(sub, b(13), K.colors.muted)
    }
    PhoneStatus(now)
    CircleButton(Icons.Filled.Add, "ขายหน้าร้าน ออกคิว") { App.router.push(Route.Walkin) }
}

@Composable
private fun Done(ask: (PhoneAsk) -> Unit) {
    val store = App.store
    LaunchedEffect(store.doneKey) { store.loadDone() }
    val list = store.closedOrders
    if (list.isEmpty()) return PintoEmpty("ไม่มีออเดอร์ในช่องนี้", "ออเดอร์ที่ปิดแล้ววันนี้จะอยู่ที่นี่")
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        PhoneRows(list, { it.id }) { o ->
            val off = o.status == "rejected"
            Row(Modifier.fillMaxWidth().heightIn(min = 62.dp).tap(scale = 0.99f) { ask(PhoneAsk.Closed(o)) }, Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
                T("#${o.code}", b(16, W7), modifier = Modifier.widthIn(min = 62.dp), maxLines = 1)
                Column(Modifier.weight(1f)) {
                    T(if (o.method == "delivery") "${o.customer} ร้านส่ง" else o.boardSub, b(15, W5), maxLines = 1)
                    T(closedTime(o) + if (off) " ร้านยกเลิก" else "", b(13), if (off) K.colors.bad else K.colors.muted)
                }
                if (App.store.isOwner) T(baht(o.total), b(16, W7).copy(textDecoration = if (off) TextDecoration.LineThrough else null), maxLines = 1)
            }
        }
        T(store.doneNote, b(13), K.colors.muted, Modifier.padding(horizontal = 4.dp))
    }
}

/** เวลาที่ออเดอร์ปิด: วันนี้ = "11:52" · ข้ามคืน = "22 ธ.ค. 22:10" */
fun closedTime(o: ShopOrder): String = (o.updatedAt ?: o.createdAt).let { if (BKK.isToday(it)) BKK.time(it) else BKK.dayTime(it) }

/** ต่อเน็ตไม่ได้ */
@Composable
fun PhoneOffline(since: Long) = Column(Modifier.fillMaxWidth().box(K.colors.bad, 20.dp).padding(16.dp), Arrangement.spacedBy(10.dp)) {
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
        Ic(Icons.Filled.WifiOff, 21.dp, Color.White)
        T("เน็ตหลุดตั้งแต่ ${BKK.time(since)}", b(17, W7), Color.White)
    }
    T("ออเดอร์ใหม่ยังไม่เข้าเครื่องนี้ ลองเปิดเน็ตมือถือ หรือใช้เครื่องอื่นรับแทน", b(14), Color.White)
    ActButton("ลองต่อใหม่", look = Look.Line, height = 46.dp) {
        App.store.loadOrders()
        App.store.offlineSince == null
    }
}

/** เปิดรับอยู่ / ปิดอยู่ / โหมดยุ่ง ในปุ่มเดียว · หน้าร้านกดได้เฉพาะโหมดยุ่ง */
@Composable
private fun PhoneStatus(now: Long) {
    val store = App.store
    val shop = store.shop ?: return
    var open by remember { mutableStateOf(false) }
    var ask by remember { mutableStateOf<Ask?>(null) }
    val send: (Map<String, Any?>) -> Unit = { body -> launchApp { store.busy(body) } }
    val busy = shop.busy(now)
    val items = buildList {
        if (store.isOwner) add(
            if (shop.isOpen) Item("ปิดรับออเดอร์") { ask = Ask("ปิดรับออเดอร์ชั่วคราว?", "ลูกค้าเห็นร้านแต่สั่งไม่ได้ ออเดอร์ที่รับไว้แล้วยังทำต่อได้", "ปิดรับออเดอร์") { launchApp { store.toggleOpen() } } }
            else Item("เปิดรับออเดอร์") { launchApp { store.toggleOpen() } },
        )
        if (busy) add(Item("กลับเป็นปกติ") { send(mapOf("action" to "clear")) })
        else if (shop.isOpen) {
            listOf(10, 20).forEach { m -> add(Item("ร้านยุ่ง บวกเวลา $m นาที") { send(mapOf("action" to "extra", "minutes" to m)) }) }
            if (shop.acceptDelivery) listOf(15, 30).forEach { m -> add(Item("พักส่ง $m นาที") { send(mapOf("action" to "pause_delivery", "minutes" to m)) }) }
        }
    }
    Box {
        Row(
            Modifier.height(42.dp).tap(items.isNotEmpty()) { open = true }.semantics(mergeDescendants = true) { contentDescription = if (shop.isOpen) "ร้านเปิดรับออเดอร์อยู่ แตะเพื่อปิดหรือบอกว่าร้านยุ่ง" else "ร้านปิดรับออเดอร์อยู่" }
                .background(K.colors.surface, CircleShape).padding(horizontal = 14.dp),
            Arrangement.spacedBy(7.dp), Alignment.CenterVertically,
        ) {
            if (store.isOwner || busy || !shop.isOpen) Box(Modifier.size(9.dp).background(if (!shop.isOpen) K.colors.muted else if (busy) Color(0xFFF59E0B) else K.colors.online, CircleShape))
            T(if (!shop.isOpen) "ปิดอยู่" else if (busy) "ยุ่งอยู่" else if (store.isOwner) "เปิดรับ" else "ร้านยุ่ง", b(14, W6), maxLines = 1)
        }
        PopMenu(open, { open = false }, items)
    }
    AskDialog(ask) { ask = null }
}

// ---------- การ์ด 3 โซน ----------

@Composable
private fun PhoneZone(hot: Boolean = false, fresh: Boolean = false, onHead: (() -> Unit)? = null, head: @Composable RowScope.(Color) -> Unit, lines: @Composable ColumnScope.() -> Unit, foot: @Composable ColumnScope.() -> Unit) =
    Column(Modifier.fillMaxWidth().box(K.colors.surface, 20.dp, if (fresh) K.colors.brand else null, 2.dp)) {
        Row(
            Modifier.fillMaxWidth().background(if (hot) K.colors.brand else PhoneHeadFill).then(if (onHead != null) Modifier.tap(scale = 1f, label = "ดูรายละเอียด", onClick = onHead) else Modifier)
                .semantics(mergeDescendants = true) {}.padding(horizontal = 16.dp, vertical = 9.dp),
            Arrangement.spacedBy(8.dp), Alignment.CenterVertically,
        ) { head(if (hot) Color.White else K.colors.ink) }
        Column(Modifier.fillMaxWidth().padding(start = 16.dp, end = 16.dp, top = 13.dp), Arrangement.spacedBy(9.dp), content = lines)
        Column(Modifier.fillMaxWidth().padding(16.dp), Arrangement.spacedBy(10.dp), content = foot)
    }

@Composable
private fun RowScope.HeadText(title: String, queue: String?, icon: ImageVector, sub: String, clock: String, fg: Color) {
    Column(Modifier.weight(1f)) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            T(title, b(21, W7), fg, Modifier.alignByBaseline(), maxLines = 1)
            if (queue != null) T(queue, b(14, W6), fg, Modifier.alignByBaseline(), maxLines = 1)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(7.dp), verticalAlignment = Alignment.CenterVertically) {
            Ic(icon, 18.dp, fg)
            T(sub, b(15, W6), fg, maxLines = 1)
        }
    }
    T(clock, b(17, W7), fg, maxLines = 1)
}

/** คำเตือนสีแดงเหนือปุ่ม */
@Composable
fun PhoneAlert(text: String, soft: Boolean = false, modifier: Modifier = Modifier) = Row(modifier.semantics(mergeDescendants = true) {}, Arrangement.spacedBy(7.dp)) {
    val fg = if (soft) K.colors.brandDark else K.colors.bad
    Ic(if (soft) Icons.Filled.Wallet else Icons.Filled.WarningAmber, 19.dp, fg, modifier = Modifier.padding(top = 1.dp))
    T(text, b(15, W7), fg)
}

@Composable
fun PhoneOrderCard(o: ShopOrder, now: Long, prep: Int, fresh: Boolean, ask: (PhoneAsk) -> Unit) {
    val store = App.store
    val online = store.offlineSince == null
    PhoneZone(o.hot(now, prep), fresh, { ask(PhoneAsk.Detail(o.id)) }, head = { fg ->
        HeadText("#${o.code}", o.queueNo?.let { "คิว ${queueLabel(it)}" }, o.methodIcon, o.boardSub, o.boardClock(now), fg)
    }, lines = {
        o.items.forEach { ItemLine(it.qty, it.line, it.note, boxSize = 32.dp) }
        if (!o.dietNote.isNullOrEmpty()) NoteTag(o.dietNote, bad = true)
        if (o.method != "delivery" && !o.deliveryNote.isNullOrEmpty()) NoteTag(o.deliveryNote)
        if (o.pickupAt != null && (o.status == "slip_review" || o.status == "preparing")) NoteTag("นัดรับ ${slotText(o.pickupAt)}")
    }) {
        if (o.customerFlagged && o.status == "slip_review") PhoneAlert("ลูกค้าเคยมีปัญหาเรื่องเงิน")
        o.slipIssue?.let { PhoneAlert(it, soft = o.payshop) }
        if (o.method == "delivery" && (o.status == "preparing" || o.status == "delivering")) CourierRow(o, online, ask)
        if (o.status == "ready" && !o.pickupCode.isNullOrEmpty()) Row(Modifier.fillMaxWidth().semantics(mergeDescendants = true) {}, Arrangement.SpaceBetween, Alignment.CenterVertically) {
            T("รหัสรับอาหาร", b(14), K.colors.muted)
            T(o.pickupCode, b(28, W7))
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            val next = o.phoneNext
            if (!online) PhoneButton("ต่อเน็ตก่อน", Modifier.weight(1f), enabled = false) {}
            else if (o.mustCheckSlip) PhoneButton("ตรวจสลิป", Modifier.weight(1f), Look.Dark) { App.router.pushSlip(o.id) }
            else if (next != null) key(o.status) {
                ActButton(next, Modifier.weight(1f), if (o.status == "slip_review" && o.payshop) Look.Dark else Look.Brand, label = "$next #${o.code}", then = { store.resync() }) {
                    store.post(o, if (o.status == "slip_review") "confirm-payment" else "advance")
                }
            } else Spacer(Modifier.weight(1f))
            PhoneIcon(Icons.Filled.ChatBubbleOutline, "แชทกับ${o.customer}", o.unread) { App.router.openChat(o.id) }
            PhoneIcon(Icons.Filled.MoreHoriz, "ตัวเลือกอื่นของ #${o.code}") {
                ask(if (online && o.status in setOf("slip_review", "preparing", "ready")) PhoneAsk.Problem(o) else PhoneAsk.Detail(o.id))
            }
        }
    }
}

@Composable
private fun CourierRow(o: ShopOrder, online: Boolean, ask: (PhoneAsk) -> Unit) = Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
    val couriers = App.store.couriers
    val name = o.courierId?.let { id -> couriers.firstOrNull { it.id == id }?.name ?: o.courierName ?: "พนักงานส่ง" }
    T(name?.let { "$it เป็นคนส่ง" } ?: "ร้านส่งเอง", b(15, W6), modifier = Modifier.weight(1f), maxLines = 1)
    if (couriers.isNotEmpty() && online) Box(Modifier.heightIn(min = 36.dp).tap { ask(PhoneAsk.Assign(o)) }, Alignment.Center) { T(if (name == null) "เลือกคนส่ง" else "เปลี่ยน", b(15, W7), K.colors.brandDark) }
}

/** คิวลูกค้าหน้าร้าน อยู่ช่องเดียวกับออเดอร์ออนไลน์ */
@Composable
private fun PhoneWalkinCard(w: Walkin, now: Long) {
    val store = App.store
    var asking by remember { mutableStateOf<Ask?>(null) }
    val act: suspend (String) -> Boolean = { action ->
        try {
            Api.run("POST", "/shop/walkins/${w.id}/$action")
            Feedback.success()
            if (action == "advance") Chime.play(Chime.Name.Done)
            true
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Feedback.error()
            Chime.play(Chime.Name.Error)
            Toast.show(e)
            store.resync()
            false
        }
    }
    val at = if (w.status == "ready") w.updatedAt else w.createdAt
    val on = store.offlineSince == null
    PhoneZone(head = { fg ->
        HeadText("คิว ${queueLabel(w.queueNo)}", null, Icons.Filled.Storefront, if (w.dineIn) "หน้าร้าน กินที่ร้าน" else "หน้าร้าน กลับบ้าน", at?.let { if (now - it < 60) "เมื่อกี้" else "${(now - it) / 60} นาที" }.orEmpty(), fg)
    }, lines = {
        w.items.forEach { ItemLine(it.qty, it.name, boxSize = 32.dp) }
        if (!w.note.isNullOrEmpty()) NoteTag(w.note)
    }) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            key(w.status) { ActButton(if (w.status == "waiting") "เรียกคิว" else "รับแล้ว", Modifier.weight(1f), enabled = on, label = (if (w.status == "waiting") "เรียกคิว " else "รับแล้ว คิว ") + queueLabel(w.queueNo), then = { store.resync() }) { act("advance") } }
            PhoneIcon(Icons.Filled.Close, "ยกเลิกคิว ${queueLabel(w.queueNo)}", enabled = on) {
                asking = Ask("ยกเลิกคิว ${queueLabel(w.queueNo)}?", null, "ยกเลิกคิว", cancel = "ไม่ยกเลิก") { launchApp { if (act("cancel")) store.resync() } }
            }
        }
    }
    AskDialog(asking) { asking = null }
}

// ---------- แผ่น ----------

private enum class Why { Unpaid, SoldOut, Slow, Silent, Other }

/** มีปัญหาอะไร: เหตุผลเดียว แล้วยกเลิก · แบบ: MS-Problem */
@Composable
private fun PhoneProblem(o: ShopOrder, onClose: () -> Unit) {
    val store = App.store
    var why by remember { mutableStateOf(if (o.status == "slip_review" && (o.slipGap ?: 0) > 0) Why.Unpaid else null) }
    var out by remember { mutableStateOf(emptySet<String>()) }
    var other by remember { mutableStateOf("") }
    val items = remember(o) { o.items.mapNotNull { i -> i.menuItemId?.let { it to i.name } }.distinctBy { it.first } }
    // บอกว่าเงินไม่เข้าได้เฉพาะตอนยังไม่มีคนยืนยันเงิน (ตรงกับเซิร์ฟเวอร์)
    val canUnpaid = o.status == "slip_review" || (o.status == "preparing" && o.autoPassed)
    PhoneSheet("มีปัญหาอะไร", "ลูกค้าจะเห็นเหตุผลที่เลือก", onClose) { close ->
        Spacer(Modifier.height(8.dp))
        if (canUnpaid) RadioRow("เงินไม่เข้า หรือไม่ครบ", why == Why.Unpaid, "เช็ก${if (o.payshop) "แอปถุงเงิน" else "แอปธนาคาร"}แล้ว ระบบแจ้งทีมงานให้") { why = Why.Unpaid }
        RadioRow("ของหมด", why == Why.SoldOut, if (items.isEmpty()) null else "ปิดเมนูให้ด้วย") {
            why = Why.SoldOut
            if (items.size == 1) out = setOf(items[0].first)
        }
        AnimatedVisibility(why == Why.SoldOut && items.size > 1, enter = Motion.open, exit = Motion.close) {
            Box(Modifier.padding(vertical = 10.dp)) { Flow { items.forEach { (id, name) -> Chip(name, id in out) { out = if (id in out) out - id else out + id } } } }
        }
        RadioRow("ทำไม่ทัน", why == Why.Slow) { why = Why.Slow }
        RadioRow("ติดต่อลูกค้าไม่ได้", why == Why.Silent) { why = Why.Silent }
        RadioRow("อื่นๆ", why == Why.Other) { why = Why.Other }
        AnimatedVisibility(why == Why.Other, enter = Motion.open, exit = Motion.close) { PlainInput(other, { other = it.take(200) }, "บอกลูกค้าสั้น ๆ", Modifier.padding(top = 10.dp), lines = 3) }
        why?.let { w ->
            T(
                if (w != Why.Unpaid) "ลูกค้าจ่ายแล้ว ร้านต้องโอนคืน ${baht(o.total)} ภายใน 24 ชม. หลังลูกค้าส่งบัญชีมา"
                else if ((o.slipGap ?: 0) > 0) "ถ้ามีเงินเข้ามาบางส่วน ตกลงคืนกับลูกค้าในแชท ระบบไม่เปิดเรื่องคืนเงินให้"
                else "ใช้เมื่อไม่พบเงินเข้า ${baht(o.total)} ร้านไม่ต้องโอนคืน",
                b(14), K.colors.muted, Modifier.padding(top = 12.dp),
            )
        }
        ActButton("ยกเลิกออเดอร์", Modifier.padding(top = 14.dp), Look.Red, height = 54.dp, size = 17, radius = 27.dp, enabled = why != null && (why != Why.Other || other.isNotBlank()), then = {
            close()
            Toast.show("ยกเลิก #${o.code} แล้ว" + if (why == Why.Unpaid) "" else " เรื่องคืนเงินอยู่ในเพิ่มเติม", good = true)
            store.resync()
        }) {
            val body: Map<String, Any?> = when (why) {
                Why.Unpaid -> mapOf("not_paid" to true)
                Why.SoldOut -> mapOf("reason" to "ของหมด", "sold_out" to out.toList().ifEmpty { null })
                Why.Slow -> mapOf("reason" to "ทำไม่ทัน")
                Why.Silent -> mapOf("reason" to "ติดต่อลูกค้าไม่ได้")
                else -> mapOf("reason" to other.trim())
            }
            store.post(o, "reject", body)
        }
        Box(Modifier.fillMaxWidth().height(50.dp).tap(onClick = close), Alignment.Center) { T("กลับไปทำต่อ", b(16, W5), K.colors.muted) }
    }
}

/** ใครไปส่ง · แบบ: MS-Assign */
@Composable
private fun PhoneAssign(o: ShopOrder, onClose: () -> Unit) {
    val store = App.store
    var pick by remember { mutableStateOf(o.courierId) }
    LaunchedEffect(Unit) { store.loadCouriers() }
    PhoneSheet("ใครไปส่ง #${o.code}", o.deliveryNote, onClose) { close ->
        Spacer(Modifier.height(8.dp))
        store.couriers.forEach { c -> RadioRow(c.name, pick == c.id, if ((c.activeJobs ?: 0) > 0) "มีงานอยู่ ${c.activeJobs}" else "ว่าง") { pick = c.id } }
        RadioRow("ร้านส่งเอง", pick == null) { pick = null }
        ActButton(if (pick == null) "ร้านส่งเอง" else "มอบงาน", Modifier.padding(vertical = 14.dp), height = 54.dp, size = 17, radius = 27.dp, enabled = pick != o.courierId, then = {
            close()
            store.resync()
            store.loadCouriers()
        }) { store.post(o, "assign", mapOf("courier_id" to (pick ?: JsonNull))) }
    }
}

/** ออเดอร์ที่ปิดแล้ว: ดูรายการย้อนหลัง */
@Composable
private fun PhoneClosed(o: ShopOrder, onClose: () -> Unit, unpaid: () -> Unit) =
    PhoneSheet("#${o.code}", "${o.customer} ${o.placeText} ${Labels.status(o.status)} ${BKK.time(o.updatedAt ?: o.createdAt)}", onClose) { close ->
        Column(Modifier.padding(vertical = 16.dp), Arrangement.spacedBy(12.dp)) {
            o.items.forEach { ItemLine(it.qty, it.line, it.note, boxSize = 32.dp) }
            PhoneLine()
            Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                T("รวม", b(16, W7))
                T(baht(o.total), b(22, W7))
            }
            PhoneButton("แชทกับ${o.customer}", look = Look.Line, icon = Icons.Filled.ChatBubbleOutline, height = 48.dp, size = 15, radius = 24.dp) {
                close()
                App.router.openChat(o.id)
            }
            if (App.store.isOwner && o.paidAt != null && o.status == "completed")
                Box(Modifier.fillMaxWidth().height(44.dp).tap(onClick = unpaid), Alignment.Center) { T("แจ้งว่าไม่ได้รับเงิน", b(15, W6), K.colors.bad) }
        }
    }
