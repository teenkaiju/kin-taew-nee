package com.kintaewnee.shop.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.DirectionsBike
import androidx.compose.material.icons.filled.Call
import androidx.compose.material.icons.filled.Forum
import androidx.compose.material.icons.filled.NotificationsActive
import androidx.compose.material.icons.filled.NotificationsOff
import androidx.compose.material.icons.filled.OpenInFull
import androidx.compose.material.icons.filled.Storefront
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.kintaewnee.shop.App
import com.kintaewnee.shop.api.Courier
import com.kintaewnee.shop.api.MyShop
import com.kintaewnee.shop.api.ShopOrder
import com.kintaewnee.shop.api.SlipCheck
import com.kintaewnee.shop.launchApp
import com.kintaewnee.shop.store.Chime
import com.kintaewnee.shop.store.Feedback
import com.kintaewnee.shop.store.ShopStore.Watch
import com.kintaewnee.shop.ui.BKK
import com.kintaewnee.shop.ui.Labels
import com.kintaewnee.shop.ui.Motion
import com.kintaewnee.shop.ui.Route
import com.kintaewnee.shop.ui.baht
import com.kintaewnee.shop.ui.components.Ask
import com.kintaewnee.shop.ui.components.AskDialog
import com.kintaewnee.shop.ui.components.AuthImage
import com.kintaewnee.shop.ui.components.Badge
import com.kintaewnee.shop.ui.components.Card
import com.kintaewnee.shop.ui.components.Chip
import com.kintaewnee.shop.ui.components.ChipRow
import com.kintaewnee.shop.ui.components.EmptyNote
import com.kintaewnee.shop.ui.components.ErrorBanner
import com.kintaewnee.shop.ui.components.Flow
import com.kintaewnee.shop.ui.components.Hint
import com.kintaewnee.shop.ui.components.Ic
import com.kintaewnee.shop.ui.components.IconBtn
import com.kintaewnee.shop.ui.components.Item
import com.kintaewnee.shop.ui.components.LazyPage
import com.kintaewnee.shop.ui.components.Line
import com.kintaewnee.shop.ui.components.LoadingOrError
import com.kintaewnee.shop.ui.components.LocalScreen
import com.kintaewnee.shop.ui.components.NoteBox
import com.kintaewnee.shop.ui.components.PickButton
import com.kintaewnee.shop.ui.components.Pill
import com.kintaewnee.shop.ui.components.PopMenu
import com.kintaewnee.shop.ui.components.PrimaryButton
import com.kintaewnee.shop.ui.components.RemoteImage
import com.kintaewnee.shop.ui.components.SecondaryButton
import com.kintaewnee.shop.ui.components.Section
import com.kintaewnee.shop.ui.components.Segments
import com.kintaewnee.shop.ui.components.StatBox
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.TextBtn
import com.kintaewnee.shop.ui.components.Tone
import com.kintaewnee.shop.ui.components.card
import com.kintaewnee.shop.ui.components.colors
import com.kintaewnee.shop.ui.hhmm
import com.kintaewnee.shop.ui.queueLabel
import com.kintaewnee.shop.ui.slotText
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.KType
import com.kintaewnee.shop.ui.theme.bold
import com.kintaewnee.shop.ui.theme.medium
import com.kintaewnee.shop.ui.theme.semibold
import kotlinx.serialization.json.JsonNull

private enum class Stage(val title: String, val empty: String) {
    New("ใหม่ · รอตรวจสลิป", "ออเดอร์ใหม่จะขึ้นที่นี่พร้อมเสียงเตือน"),
    Cooking("กำลังทำ", "กด \"รับออเดอร์ · เริ่มทำ\" แล้วออเดอร์จะย้ายมาที่นี่"),
    Ready("พร้อม / กำลังส่ง", "ยังไม่มีออเดอร์ที่ทำเสร็จ"),
    Done("เสร็จแล้ว", ""),
}

/** แผ่นที่เปิดจากการ์ดออเดอร์ */
sealed interface OrderSheet {
    data class Slip(val o: ShopOrder) : OrderSheet
    data class NotPaid(val o: ShopOrder) : OrderSheet
    data class Refund(val o: ShopOrder) : OrderSheet
    data class ReportUnpaid(val o: ShopOrder) : OrderSheet
    data object NewWalkin : OrderSheet
}

/** หน้าออเดอร์ (แท็บแรก): สรุปตัวเลข · แท็บ ใหม่ กำลังทำ พร้อม/ส่ง เสร็จ · โหมดยุ่ง · คิวหน้าร้าน · ของหมดกดเร็ว
 *  จอกว้าง (แท็บเล็ต): ทุกขั้นขึ้นพร้อมกันเป็นบอร์ด 2–4 คอลัมน์ ไม่ต้องสลับแท็บ */
@Composable
fun OrdersView() {
    val store = App.store
    var stage by rememberSaveable { mutableStateOf(Stage.New) }
    var method by rememberSaveable { mutableStateOf("all") }
    var showBusy by remember { mutableStateOf(false) }
    var sheet by remember { mutableStateOf<OrderSheet?>(null) }
    val now = rememberNow()

    DisposableEffect(Unit) {
        store.updateWatch(Watch.Orders)
        onDispose { if (store.watch == Watch.Orders) store.updateWatch(Watch.Badges) }
    }
    val view = LocalView.current
    DisposableEffect(view, Feedback.awake) {
        view.keepScreenOn = Feedback.awake
        onDispose { view.keepScreenOn = false }
    }
    LaunchedEffect(Unit) { store.loadCouriers() }

    val all = store.orders.orEmpty()
    val lists = remember(all, method) {
        val list = all.filter { method == "all" || it.method == method }.sortedBy { it.clockStart }
        mapOf(
            Stage.New to list.filter { it.status == "slip_review" },
            Stage.Cooking to list.filter { it.status == "preparing" },
            Stage.Ready to list.filter { it.isLater },
            Stage.Done to all.filter { it.isClosed }.sortedByDescending { it.updatedAt ?: 0 },
        )
    }
    fun count(s: Stage) = lists.getValue(s).size

    val screen = LocalScreen.current
    val due = if (store.isOwner) maxOf(store.refundsPending, store.stats?.refundsPending ?: 0) else 0
    LazyPage(
        "ออเดอร์", refresh = { store.load(); store.loadOrders(); store.loadCouriers() },
        header = { OrdersBar { showBusy = true } },
    ) {
        val shop = store.shop ?: return@LazyPage
        item("notices") {
            Column(Modifier.fillMaxWidth(), Arrangement.spacedBy(12.dp)) {
                Notices(shop, all, now, showBusy, { showBusy = false }) { method = "all"; stage = Stage.New }
                Stats(all, now)
            }
        }
        item("method") {
            ChipRow { listOf("all" to "ทั้งหมด", "pickup" to "รับที่ร้าน", "delivery" to "ร้านส่ง", "dinein" to "กินที่ร้าน").forEach { (k, v) -> Chip(v, method == k) { method = k } } }
        }
        if (screen.wide) {
            if (store.orders == null) item("load") { LoadingOrError(store.error) { store.loadOrders() } }
            else item("board") { Board(lists, screen.pane, now, due) { sheet = it } }
            return@LazyPage
        }
        item("stage") {
            Segments(
                listOf(Stage.New to "ใหม่ ${count(Stage.New)}", Stage.Cooking to "กำลังทำ ${count(Stage.Cooking)}", Stage.Ready to "พร้อม/ส่ง ${count(Stage.Ready)}", Stage.Done to "เสร็จ"),
                stage,
            ) { stage = it }
        }
        if (store.orders == null) item("load") { LoadingOrError(store.error) { store.loadOrders() } }
        else if (stage == Stage.Done) item("done") { DoneList(lists.getValue(Stage.Done)) { sheet = it } }
        else cards(lists.getValue(stage), now, stage.empty) { sheet = it }
        item("walkin") { WalkinCard { sheet = OrderSheet.NewWalkin } }
        if (store.isOwner) item("soldout") { SoldOutCard() }
        if (due > 0) item("refunds") { RefundDue(due) }
    }
    sheet?.let { s -> OrderSheets(s) { sheet = null } }
}

private fun LazyListScope.cards(list: List<ShopOrder>, now: Long, empty: String, onSheet: (OrderSheet) -> Unit) {
    if (list.isEmpty()) item("empty") { EmptyNote(empty) }
    items(list, key = { it.id }, contentType = { "order" }) { o ->
        OrderCard(o, now, App.store.shop?.prepMinutes ?: 15, App.store.couriers, o.id in App.store.fresh, Modifier.animateItem(Motion.move(), Motion.move(), Motion.quick()), onSheet = onSheet)
    }
}

@Composable
private fun RefundDue(due: Int) = Section("ต้องโอนเงินคืน", "โอนคืนภายใน 24 ชม. หลังลูกค้าส่งบัญชีรับเงินคืน แล้วแนบสลิปโอนคืน") {
    PrimaryButton("ไปหน้าคืนเงิน · $due รายการ") { App.router.open("/shop/refunds") }
}

// ---------- บอร์ด (จอกว้าง) ----------

/** กว้าง ≥1160dp: ใหม่ | กำลังทำ | พร้อม/ส่ง | หน้าร้าน+เสร็จ · ≥880dp: 3 ขั้น แล้วหน้าร้าน+เสร็จอยู่แถวล่าง · แคบกว่านั้น: 2 คอลัมน์ */
@Composable
private fun Board(lists: Map<Stage, List<ShopOrder>>, width: Dp, now: Long, due: Int, onSheet: (OrderSheet) -> Unit) {
    val column: @Composable (Stage, Modifier) -> Unit = { s, m -> StageColumn(s, lists.getValue(s), now, m, onSheet) }
    val side: @Composable () -> Unit = {
        if (due > 0) RefundDue(due)
        WalkinCard { onSheet(OrderSheet.NewWalkin) }
        if (App.store.isOwner) SoldOutCard()
    }
    val done: @Composable () -> Unit = {
        T(Stage.Done.title, KType.headline, modifier = Modifier.padding(horizontal = 4.dp).semantics { heading() })
        DoneList(lists.getValue(Stage.Done), onSheet)
    }
    val gap = Arrangement.spacedBy(12.dp)
    if (width >= 1160.dp) return Row(Modifier.fillMaxWidth(), gap) {
        column(Stage.New, Modifier.weight(1f))
        column(Stage.Cooking, Modifier.weight(1f))
        column(Stage.Ready, Modifier.weight(1f))
        Column(Modifier.weight(1f), gap) { side(); done() }
    }
    Column(verticalArrangement = gap) {
        if (width >= 880.dp) Row(Modifier.fillMaxWidth(), gap) {
            column(Stage.New, Modifier.weight(1f))
            column(Stage.Cooking, Modifier.weight(1f))
            column(Stage.Ready, Modifier.weight(1f))
        } else Row(Modifier.fillMaxWidth(), gap) {
            Column(Modifier.weight(1f), gap) { column(Stage.New, Modifier); column(Stage.Ready, Modifier) }
            column(Stage.Cooking, Modifier.weight(1f))
        }
        Row(Modifier.fillMaxWidth(), gap) {
            Column(Modifier.weight(1f), gap) { side() }
            Column(Modifier.weight(1f), gap) { done() }
        }
    }
}

@Composable
private fun StageColumn(stage: Stage, list: List<ShopOrder>, now: Long, modifier: Modifier, onSheet: (OrderSheet) -> Unit) =
    Column(modifier.clip(RoundedCornerShape(20.dp)).background(K.colors.fill).animateContentSize(Motion.move()).padding(10.dp), Arrangement.spacedBy(10.dp)) {
        val hot = stage == Stage.New && list.isNotEmpty()
        Row(Modifier.fillMaxWidth().padding(horizontal = 4.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
            T(stage.title, KType.headline, modifier = Modifier.weight(1f).semantics { heading() }, maxLines = 1)
            Box(Modifier.height(28.dp).widthIn(min = 28.dp).clip(CircleShape).background(if (hot) K.colors.brand else K.colors.surface).padding(horizontal = 9.dp), Alignment.Center) {
                T("${list.size}", KType.subheadline.bold(), if (hot) Color.White else K.colors.ink)
            }
        }
        if (list.isEmpty()) EmptyNote(stage.empty)
        list.forEach { o -> key(o.id) { OrderCard(o, now, App.store.shop?.prepMinutes ?: 15, App.store.couriers, o.id in App.store.fresh, Modifier, onSheet = onSheet) } }
    }

/** หัวหน้าออเดอร์: รูปและชื่อร้าน ปุ่มเปิด/ปิดร้าน ตัวเลือกเสียง */
@Composable
private fun OrdersBar(onBusy: () -> Unit) {
    val store = App.store
    var menu by remember { mutableStateOf(false) }
    Column(Modifier.background(K.colors.surface)) {
        Row(Modifier.statusBarsPadding().fillMaxWidth().height(54.dp).padding(start = 16.dp, end = 6.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
            if (!LocalScreen.current.wide) RemoteImage(store.shop?.imageUrl, Modifier.size(32.dp).clip(RoundedCornerShape(8.dp)), Icons.Filled.Storefront)
            T(store.shop?.name.orEmpty(), KType.headline, modifier = Modifier.weight(1f), maxLines = 1)
            if (store.isOwner) store.shop?.let { s -> OpenButton(s.isOpen) { launchApp { store.toggleOpen() } } }
            Box {
                IconBtn(if (Feedback.sound) Icons.Filled.NotificationsActive else Icons.Filled.NotificationsOff, "เสียงเตือนและตัวเลือกหน้าออเดอร์") { menu = true }
                PopMenu(menu, { menu = false }, buildList {
                    add(Item("เสียงเตือนออเดอร์ใหม่", Feedback.sound) { Feedback.updateSound(!Feedback.sound) })
                    add(Item("เปิดหน้าจอค้างไว้", Feedback.awake) { Feedback.updateAwake(!Feedback.awake) })
                    add(Item("ลองเสียงเตือน") { Chime.play(Chime.Name.NewOrder, force = true) })
                    if (store.shop?.isOpen == true) add(Item("ร้านยุ่ง", action = onBusy))
                })
            }
        }
        Line()
    }
}

/** ปุ่มเปิด/ปิดรับออเดอร์บนหัว */
@Composable
private fun OpenButton(open: Boolean, action: () -> Unit) {
    var ask by remember { mutableStateOf<Ask?>(null) }
    Row(
        Modifier.tap {
            if (open) ask = Ask("ปิดรับออเดอร์ชั่วคราว?", "ลูกค้าเห็นร้านแต่สั่งไม่ได้ ออเดอร์ที่รับไว้แล้วยังทำต่อได้", "ปิดรับออเดอร์", action = action) else action()
        }.semantics { contentDescription = if (open) "ร้านเปิดรับออเดอร์อยู่ แตะเพื่อปิด" else "ร้านปิดอยู่ แตะเพื่อเปิดรับออเดอร์" }
            .clip(CircleShape).background(K.colors.fill).height(34.dp).padding(horizontal = 12.dp),
        Arrangement.spacedBy(6.dp), Alignment.CenterVertically,
    ) {
        Box(Modifier.size(8.dp).clip(CircleShape).background(if (open) Color(0xFF22C55E) else K.colors.muted))
        T(if (open) "เปิดรับ" else "ปิดอยู่", KType.subheadline.semibold())
    }
    AskDialog(ask) { ask = null }
}

@Composable
private fun Notices(shop: MyShop, all: List<ShopOrder>, now: Long, showBusy: Boolean, onCloseBusy: () -> Unit, onStale: () -> Unit) {
    val store = App.store
    shop.hold?.let { h ->
        NoteBox((if (h.kind == "suspended") "ร้านถูกระงับชั่วคราว" else "ร้านถูกซ่อนจากลูกค้า") + (h.until?.let { " ถึง ${BKK.dayTime(it)}" } ?: "") + (h.reason?.let { " · $it" } ?: ""), Tone.Bad)
    }
    val slot = if (shop.hours?.auto == true) shop.hours.currentSlot(now) else null
    if (!shop.isOpen) Card {
        T("ร้านปิดรับออเดอร์อยู่ ลูกค้าเห็นร้านแต่สั่งไม่ได้ ออเดอร์ที่รับไว้แล้วยังทำต่อได้ตามปกติ", KType.subheadline)
        if (store.isOwner) PrimaryButton("เปิดรับออเดอร์", height = 44.dp) { launchApp { store.toggleOpen() } }
    } else if (slot != null) Hint("รับออเดอร์ใหม่ได้จนถึง ${hhmm(slot[1] % 1440)} แล้วปิดอัตโนมัติ")
    BusyBar(shop, now, showBusy, onCloseBusy)
    if (store.orders != null) ErrorBanner(store.error)
    val stale = all.filter { it.status == "slip_review" && now - it.clockStart >= ShopOrder.STALE_SLIP }
    if (stale.isNotEmpty()) Row(
        Modifier.fillMaxWidth().tap(onClick = onStale).clip(RoundedCornerShape(14.dp)).background(K.colors.brand).padding(14.dp), Arrangement.spacedBy(10.dp), Alignment.CenterVertically,
    ) {
        T("สลิปค้างตรวจ ${stale.size} ออเดอร์ · นานสุด ${(now - stale.minOf { it.clockStart }) / 60} นาที ลูกค้ากำลังรอ", KType.subheadline.semibold(), Color.White, Modifier.weight(1f))
        T("ตรวจเลย", KType.subheadline.bold(), Color.White)
    }
}

/** โหมดยุ่ง: บวกเวลารอ 1 ชม. หรือพักร้านส่งชั่วคราว แล้วกลับปกติเอง */
@Composable
private fun BusyBar(shop: MyShop, now: Long, open: Boolean, onClose: () -> Unit) {
    val send: (Map<String, Any?>) -> Unit = { body -> launchApp { App.store.busy(body); onClose() } }
    if (shop.busy(now)) {
        val extra = shop.extraMinutes(now)
        Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(K.colors.warnBg).padding(14.dp), Arrangement.spacedBy(10.dp)) {
            T(
                listOfNotNull(
                    "โหมดยุ่ง", if (extra > 0) "ลูกค้าเห็นเวลารอ +$extra นาที ถึง ${BKK.time(shop.busyUntil ?: now)}" else null,
                    if (shop.deliveryPaused(now)) "พักร้านส่งถึง ${BKK.time(shop.deliveryPauseUntil ?: now)}" else null,
                ).joinToString(" · "), KType.subheadline.semibold(), K.colors.warn,
            )
            SecondaryButton("กลับเป็นปกติ") { send(mapOf("action" to "clear")) }
        }
        return
    }
    AnimatedVisibility(open && shop.isOpen, enter = Motion.open, exit = Motion.close) {
        Card {
            Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                T("ร้านยุ่ง", KType.headline)
                TextBtn("ปิด", onClick = onClose)
            }
            Hint("บวกเวลารอให้ลูกค้าเห็น 1 ชม. หรือพักร้านส่งชั่วคราว แล้วกลับปกติเอง")
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf(10, 20).forEach { m -> SecondaryButton("+$m นาที", Modifier.weight(1f)) { send(mapOf("action" to "extra", "minutes" to m)) } }
            }
            if (shop.acceptDelivery) Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf(15, 30).forEach { m -> SecondaryButton("พักส่ง $m นาที", Modifier.weight(1f)) { send(mapOf("action" to "pause_delivery", "minutes" to m)) } }
            }
        }
    }
}

@Composable
private fun Stats(all: List<ShopOrder>, now: Long) {
    val store = App.store
    val new = all.filter { it.status == "slip_review" }
    val cook = all.filter { it.status == "preparing" }
    val walk = store.walkins.count { it.status == "waiting" }
    val oldest = (new + cook).minByOrNull { it.clockStart }
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        if (store.isOwner) StatBox("ยอดวันนี้", baht(store.stats?.salesToday ?: 0), "${store.stats?.today ?: 0} ออเดอร์", modifier = Modifier.weight(1f))
        else StatBox("ออเดอร์วันนี้", "${store.stats?.today ?: 0}", "นับทุกวิธีรับ", modifier = Modifier.weight(1f))
        StatBox("กำลังรอ", "${new.size + cook.size + walk}", "ใหม่ ${new.size} · ครัว ${cook.size}" + if (walk > 0) " · ร้าน $walk" else "", modifier = Modifier.weight(1f))
        StatBox(
            "รอนานสุด", oldest?.let { "${it.minutes(now)} นาที" } ?: "–", oldest?.let { "#${it.code}" } ?: "ไม่มีออเดอร์ในครัว",
            oldest?.isLate(now, store.shop?.prepMinutes ?: 15) == true, Modifier.weight(1f),
        )
    }
}

@Composable
private fun DoneList(list: List<ShopOrder>, onSheet: (OrderSheet) -> Unit) {
    if (list.isEmpty()) return EmptyNote("ยังไม่มีออเดอร์ที่ปิดใน 6 ชม. ล่าสุด")
    Card(gap = 0.dp) {
        list.forEachIndexed { i, o ->
            if (i > 0) Line()
            Row(Modifier.fillMaxWidth().padding(vertical = 10.dp)) {
                Column(Modifier.weight(1f)) {
                    T("#${o.code} · ${o.customer}", KType.subheadline.semibold())
                    Hint("${Labels.method(o.method)} · ${Labels.status(o.status)} ${BKK.time(o.updatedAt ?: o.createdAt)}")
                    if (App.store.isOwner && o.paidAt != null && o.status == "completed") TextBtn("แจ้งว่าไม่ได้รับเงิน", color = K.colors.bad) { onSheet(OrderSheet.ReportUnpaid(o)) }
                }
                T(baht(o.total), KType.subheadline.semibold())
            }
        }
    }
}

// ---------- การ์ดออเดอร์ ----------

/** inChat = อยู่ข้างห้องแชทของออเดอร์นี้แล้ว ไม่ต้องมีปุ่มแชท */
@Composable
fun OrderCard(o: ShopOrder, now: Long, prep: Int, couriers: List<Courier>, fresh: Boolean, modifier: Modifier, inChat: Boolean = false, onSheet: (OrderSheet) -> Unit) {
    var busy by remember(o.id) { mutableStateOf(false) }
    val late = o.isLate(now, prep)
    val go: (String, Map<String, Any?>) -> Unit = { action, body ->
        if (!busy) {
            busy = true
            launchApp(onError = { busy = false }) { App.store.act(o, action, body); busy = false }
        }
    }
    Column(
        modifier.alpha(if (busy) 0.6f else 1f).card(border = if (late || fresh) K.colors.brand else K.colors.line, width = if (late || fresh) 2.dp else 1.dp),
        Arrangement.spacedBy(10.dp),
    ) {
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp)) {
            Column(Modifier.weight(1f)) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    T("#${o.code}", KType.title3)
                    o.queueNo?.let { Pill("คิว ${queueLabel(it)}", Tone.Dark) }
                }
                Hint("${o.customer} · ${BKK.time(o.createdAt)}")
            }
            T(
                o.clockText(now), KType.subheadline.bold(), if (late) Color.White else K.colors.ink,
                Modifier.clip(CircleShape).background(if (late) K.colors.brand else K.colors.fill).padding(horizontal = 10.dp, vertical = 5.dp),
            )
        }
        Flow(6.dp) {
            Pill(o.whereText, if (o.method == "delivery") Tone.Brand else Tone.Gray)
            o.pickupAt?.let { Pill("นัด ${slotText(it)}", Tone.Warn) }
            payPill(o)?.let { (t, tone) -> Pill(t, tone) }
        }
        if (o.customerFlagged && o.status == "slip_review") NoteBox("ลูกค้าเคยมีปัญหาเรื่องเงิน ตรวจในแอปธนาคารให้แน่ใจ", Tone.Bad)
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            o.items.forEach { i ->
                Row(Modifier.semantics(mergeDescendants = true) {}, Arrangement.spacedBy(8.dp)) {
                    T("${i.qty}×", KType.headline, K.colors.brandDark, Modifier.widthIn(min = 28.dp))
                    Column {
                        T(i.name, KType.headline)
                        if (!i.optionsText.isNullOrEmpty()) T(i.optionsText, KType.subheadline, K.colors.muted)
                        if (!i.note.isNullOrEmpty()) T("↳ ${i.note}", KType.subheadline.semibold(), K.colors.brandDark)
                    }
                }
            }
        }
        if (!o.dietNote.isNullOrEmpty()) NoteBox("ข้อมูลการกิน: ${o.dietNote}")
        if (!o.deliveryNote.isNullOrEmpty()) NoteBox("โน้ตจากลูกค้า: ${o.deliveryNote}")
        if (o.method == "delivery") DeliveryRow(o, couriers) { id -> if (id != o.courierId) go("assign", mapOf("courier_id" to (id ?: JsonNull))) }
        Line()
        Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
            Hint("ยอดรวม")
            T(baht(o.total), KType.title3)
        }
        discountText(o)?.let { Hint(it) }
        Actions(o, !busy, go, inChat, onSheet)
    }
}

private fun payPill(o: ShopOrder): Pair<String, Tone>? = when {
    o.payshop -> "จ่ายที่ร้าน · เป๋าตัง" to Tone.Gray
    o.autoPassed -> "สลิปผ่านอัตโนมัติ" to Tone.Ok
    o.status == "slip_review" -> if (o.slipCheck?.amountMatch == false) "ยอดไม่ตรง" to Tone.Bad else "รอเช็กยอด" to Tone.Warn
    o.paidAt != null -> "ร้านยืนยันเงินเข้าแล้ว" to Tone.Gray
    else -> null
}

private fun discountText(o: ShopOrder): String? = listOfNotNull(
    o.promoDiscount?.takeIf { it > 0 }?.let { "โปร ${o.promoText.orEmpty()} −${baht(it)}" },
    o.discount?.takeIf { it > 0 }?.let { "โค้ด ${o.discountCode.orEmpty()} −${baht(it)}" },
    o.platformDiscount?.takeIf { it > 0 }?.let { "แอปออกส่วนลด โอนคืนร้านรอบ 11:00" },
).ifEmpty { null }?.joinToString(" · ")

@Composable
private fun DeliveryRow(o: ShopOrder, couriers: List<Courier>, assign: (String?) -> Unit) {
    val context = LocalContext.current
    if (o.status in setOf("preparing", "delivering") && (couriers.isNotEmpty() || o.courierId != null)) {
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
            Ic(Icons.AutoMirrored.Filled.DirectionsBike)
            T("คนส่ง", KType.subheadline, K.colors.muted, Modifier.weight(1f))
            val name = if (o.courierId == null) "ร้านส่งเอง" else couriers.firstOrNull { it.id == o.courierId }?.name ?: o.courierName ?: "พนักงานส่ง"
            PickButton(name, listOf(Item("ร้านส่งเอง", o.courierId == null) { assign(null) }) + couriers.map { c ->
                Item(c.name + if ((c.activeJobs ?: 0) > 0) " · งานค้าง ${c.activeJobs}" else "", c.id == o.courierId) { assign(c.id) }
            }, label = "คนส่ง")
        }
    }
    if (!o.phone.isNullOrEmpty()) SecondaryButton("โทร ${o.phone}", icon = Icons.Filled.Call) { context.openUrl("tel:" + o.phone.filter { it.isDigit() || it == '+' }) }
}

@Composable
private fun Actions(o: ShopOrder, enabled: Boolean, go: (String, Map<String, Any?>) -> Unit, inChat: Boolean, onSheet: (OrderSheet) -> Unit) {
    if (o.status == "slip_review") {
        if (o.payshop) Hint("ลูกค้าแจ้งว่าจ่ายผ่านเป๋าตัง ${baht(o.total)} แล้ว เช็กยอดในแอปถุงเงินก่อนกดยืนยัน")
        else {
            SlipRow(o, onSheet)
            if (!o.autoPassed) Hint("เช็กในแอปธนาคารว่าเงิน ${baht(o.total)} เข้าจริงก่อนกดยืนยัน")
        }
        PrimaryButton(if (o.autoPassed) "รับออเดอร์ · เริ่มทำ" else "เงินเข้าแล้ว · เริ่มทำ", enabled = enabled) { go("confirm-payment", emptyMap()) }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            SecondaryButton(if (o.payshop) "ไม่พบเงินเข้า · ยกเลิก" else "เงินไม่เข้า · ยกเลิก", Modifier.weight(1f), danger = true, enabled = enabled) { onSheet(OrderSheet.NotPaid(o)) }
            if (!inChat) ChatButton(o)
        }
        if (!o.payshop) TextBtn("ทำให้ไม่ได้ · คืนเงิน", Modifier.fillMaxWidth(), K.colors.muted, enabled) { onSheet(OrderSheet.Refund(o)) }
        return
    }
    if (o.status == "preparing" && o.autoPassed) SlipRow(o, onSheet)
    o.next?.let { n -> PrimaryButton(n, enabled = enabled) { go("advance", emptyMap()) } }
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        if (o.status == "preparing" && o.autoPassed) SecondaryButton("เงินไม่เข้า", Modifier.weight(0.7f), danger = true, enabled = enabled) { onSheet(OrderSheet.NotPaid(o)) }
        if (o.status == "preparing" || o.status == "ready") SecondaryButton("ทำให้ไม่ได้ · คืนเงิน", Modifier.weight(1f), danger = true, enabled = enabled) { onSheet(OrderSheet.Refund(o)) }
        else Spacer(Modifier.weight(1f))
        if (!inChat) ChatButton(o)
    }
}

@Composable
private fun ChatButton(o: ShopOrder) = Box(
    Modifier.width(56.dp).height(44.dp).tap(scale = 0.95f) { App.router.push(Route.Chat(o.id)) }
        .semantics { contentDescription = "แชทกับลูกค้า" + if (o.unread > 0) " ยังไม่อ่าน ${o.unread}" else "" },
) {
    Box(Modifier.width(52.dp).height(44.dp).clip(RoundedCornerShape(12.dp)).background(K.colors.surface).border(1.dp, K.colors.line, RoundedCornerShape(12.dp)), Alignment.Center) {
        Ic(Icons.Filled.Forum, 22.dp, K.colors.ink)
    }
    Badge(o.unread, Modifier.align(Alignment.TopEnd).offset(x = 2.dp, y = (-6).dp))
}

@Composable
private fun SlipRow(o: ShopOrder, onSheet: (OrderSheet) -> Unit) = Row(
    Modifier.fillMaxWidth().tap(label = "ดูสลิปเต็ม") { onSheet(OrderSheet.Slip(o)) }.clip(RoundedCornerShape(12.dp)).background(K.colors.bgSoft).padding(10.dp), Arrangement.spacedBy(12.dp),
) {
    AuthImage("/orders/${o.id}/slip", Modifier.size(56.dp, 76.dp).clip(RoundedCornerShape(8.dp)), label = "สลิป")
    SlipText(o.slipCheck, Modifier.weight(1f))
    Ic(Icons.Filled.OpenInFull, 16.dp)
}

@Composable
fun SlipText(check: SlipCheck?, modifier: Modifier = Modifier) = Column(modifier, Arrangement.spacedBy(4.dp)) {
    check?.amountLine?.let { (t, tone) -> T(t, if (tone == Tone.Bad) KType.footnote.bold() else KType.footnote.medium(), tone.colors().first) }
    val (t, tone) = check?.checkLine ?: ("ยังไม่ได้ตรวจ" to Tone.Gray)
    T(t, KType.footnote, tone.colors().first)
    if (check?.autoPassed == true) Hint("เช็กยอดในแอปธนาคารได้ภายหลัง ถ้าไม่เข้ากดยกเลิกได้")
}
