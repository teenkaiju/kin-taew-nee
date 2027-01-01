package com.kintaewnee.shop.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.DirectionsBike
import androidx.compose.material.icons.filled.AccountBalanceWallet
import androidx.compose.material.icons.filled.Block
import androidx.compose.material.icons.filled.ChatBubbleOutline
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Restaurant
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material.icons.filled.ShoppingBag
import androidx.compose.material.icons.filled.Storefront
import androidx.compose.material.icons.filled.WarningAmber
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInParent
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.kintaewnee.shop.App
import com.kintaewnee.shop.api.Api
import com.kintaewnee.shop.api.ShopOrder
import com.kintaewnee.shop.api.Walkin
import com.kintaewnee.shop.api.km
import com.kintaewnee.shop.api.oneLine
import com.kintaewnee.shop.launchApp
import com.kintaewnee.shop.store.Feedback
import com.kintaewnee.shop.store.Toast
import com.kintaewnee.shop.ui.BKK
import com.kintaewnee.shop.ui.baht
import com.kintaewnee.shop.ui.components.Ask
import com.kintaewnee.shop.ui.components.AskDialog
import com.kintaewnee.shop.ui.components.BoardButton
import com.kintaewnee.shop.ui.components.Capsule
import com.kintaewnee.shop.ui.components.CardColumns
import com.kintaewnee.shop.ui.components.EDGE
import com.kintaewnee.shop.ui.components.EmptyNote
import com.kintaewnee.shop.ui.components.GAP
import com.kintaewnee.shop.ui.components.Hint
import com.kintaewnee.shop.ui.components.Ic
import com.kintaewnee.shop.ui.components.Item
import com.kintaewnee.shop.ui.components.LoadingOrError
import com.kintaewnee.shop.ui.components.LocalScreen
import com.kintaewnee.shop.ui.components.PopBadge
import com.kintaewnee.shop.ui.components.PopMenu
import com.kintaewnee.shop.ui.components.Sheet
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.Tone
import com.kintaewnee.shop.ui.components.ZoneTitle
import com.kintaewnee.shop.ui.components.box
import com.kintaewnee.shop.ui.components.colors
import com.kintaewnee.shop.ui.components.columnItem
import com.kintaewnee.shop.ui.components.panel
import com.kintaewnee.shop.ui.openWords
import com.kintaewnee.shop.ui.queueLabel
import com.kintaewnee.shop.ui.slotText
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.W6
import com.kintaewnee.shop.ui.theme.W7
import com.kintaewnee.shop.ui.theme.b
import com.kintaewnee.shop.ui.waitText
import kotlin.math.abs
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonNull

// หน้าออเดอร์บนจอกว้าง: สามขั้นพร้อมกัน แต่ละช่องเลื่อนแยก การ์ดบอกครบในตัว ปุ่มหลักปุ่มเดียว
// แบบ: S2-Orders / S2-OrdersP ในแคนวาสแอปชุดสมบูรณ์ · คู่กับ ios-shop/.../Views/WideBoard.swift

val ShopOrder.methodIcon: ImageVector get() = when (method) { "delivery" -> Icons.AutoMirrored.Filled.DirectionsBike; "dinein" -> Icons.Filled.Restaurant; else -> Icons.Filled.ShoppingBag }
val ShopOrder.kmText: String? get() = distanceM?.let { "${km(it)} กม." }

private fun table(label: String?): String? = label?.ifEmpty { null }?.let { if (it.startsWith("โต๊ะ") || it.lowercase().startsWith("table")) it else "โต๊ะ $it" }

/** ใต้รหัส: โต๊ะ 3 · มินท์ รับเอง · ฟ้า 0.6 กม. */
val ShopOrder.boardSub: String get() = when (method) {
    "dinein" -> table(tableLabel) ?: "$customer กินที่ร้าน"
    "delivery" -> listOfNotNull(customer, kmText).joinToString(" ")
    else -> "$customer รับเอง"
}

/** กินที่ร้าน โต๊ะ 3 · ร้านส่ง 0.6 กม. · รับที่ร้าน */
val ShopOrder.placeText: String get() = when (method) {
    "delivery" -> listOfNotNull("ร้านส่ง", kmText).joinToString(" ")
    "dinein" -> listOfNotNull("กินที่ร้าน", table(tableLabel)).joinToString(" ")
    else -> "รับที่ร้าน"
}

fun ShopOrder.boardClock(now: Long): String {
    val m = minutes(now)
    return when (status) {
        "ready" -> if (m < 1) "เพิ่งพร้อม" else "รอ ${waitText(m)}"
        "delivering" -> if (m < 1) "เพิ่งออก" else "ออกไป ${waitText(m)}"
        else -> if (m < 1) "เมื่อกี้" else waitText(m)
    }
}

/** สลิปผ่านครบ: กดรับได้เลยจากการ์ด · ไม่ผ่านหรืออ่านไม่ได้ต้องเปิดดูสลิปก่อน */
val ShopOrder.slipOK: Boolean get() = autoPassed || slipCheck?.let { it.amountMatch == true && it.duplicate != true && it.verdict == "pass" } == true

/** "โอน 22:55" ของสลิปที่ผ่าน (เวลาใกล้กับตอนสั่ง) */
val ShopOrder.paidTime: String? get() = if (slipOK) slipCheck?.timeLine?.takeIf { it.second == Tone.Ok }?.first else null

/** ยอดขาด (บวก) หรือเกิน (ลบ) จากที่อ่านได้ในสลิป */
val ShopOrder.slipGap: Int? get() {
    val c = slipCheck ?: return null
    if (c.amountMatch != false || c.amountRead == null || c.amountExpected == null) return null
    return c.amountExpected - c.amountRead
}

/** บรรทัดเตือนเหนือปุ่มของออเดอร์ใหม่ */
val ShopOrder.slipIssue: String? get() {
    if (status != "slip_review" || slipOK) return null
    if (payshop) return "จ่ายผ่านเป๋าตัง เช็กในแอปถุงเงิน"
    if (slipCheck?.duplicate == true) return "สลิปซ้ำ"
    slipCheck?.bankLine?.takeIf { it.second != Tone.Ok }?.let { return it.first }
    slipGap?.let { return "สลิป ${baht(slipCheck?.amountRead ?: 0)} ${if (it > 0) "ขาด" else "เกิน"} ${baht(abs(it))}" }
    val c = slipCheck
    if (c?.amountMatch == null) return "อ่านยอดในสลิปไม่ได้"
    val odd = c.crossLines
    if (odd.isNotEmpty()) return "ตรวจเพิ่ม: " + odd.joinToString(" · ")
    return c.timeLine?.takeIf { it.second == Tone.Warn }?.first ?: "สลิปต้องเช็กเพิ่ม"
}

/** หัวการ์ดส้ม: รอนานเกินที่ตั้งไว้ หรือสลิปมีปัญหา */
fun ShopOrder.hot(now: Long, prep: Int): Boolean = isLate(now, prep) || (status == "slip_review" && (slipGap != null || slipCheck?.duplicate == true || slipCheck?.crossLines?.isNotEmpty() == true))

/** ปุ่มหลักบนการ์ด (คำสั้น) · ขั้นถัดไปตัวเดียวกับ Labels.next */
val ShopOrder.boardNext: String? get() = when ("$method/$status") {
    "dinein/preparing" -> "เสิร์ฟแล้ว"
    "pickup/preparing" -> "เรียกลูกค้า"
    "delivery/preparing" -> "ออกไปส่ง"
    "pickup/ready" -> "รับแล้ว"
    "delivery/delivering" -> "ส่งถึงแล้ว"
    else -> if (next == null) null else "ปิดออเดอร์"
}

/** ชื่อพร้อมตัวเลือกในบรรทัดเดียว: ข้าวมันไก่ผสม พิเศษ */
val ShopOrder.Item.line: String get() = listOf(name, optionsText.orEmpty()).filter { it.isNotEmpty() }.joinToString(" ")

private sealed interface Ticket {
    val id: String
    val at: Long
    data class Order(val o: ShopOrder) : Ticket { override val id get() = o.id; override val at get() = o.clockStart }
    data class Queue(val w: Walkin) : Ticket { override val id get() = "w${w.id}"; override val at get() = (if (w.status == "ready") w.updatedAt else w.createdAt) ?: 0L }
}

@Composable
fun WideOrders(now: Long, onSheet: (OrderSheet) -> Unit) {
    val store = App.store
    val all = store.orders
    Column(Modifier.fillMaxSize().padding(horizontal = EDGE), Arrangement.spacedBy(10.dp)) {
        WideNotices(now)
        if (all?.none { it.status == "slip_review" } == true) SetupCard()
        if (all == null) return@Column LoadingOrError(store.error) { store.loadOrders() }
        LaunchedEffect(store.doneKey) { store.loadDone() }
        val done = store.closedOrders.size
        fun lane(walkin: String?, keep: (ShopOrder) -> Boolean): List<Ticket> =
            (all.filter(keep).map { Ticket.Order(it) } + store.walkins.filter { it.status == walkin }.map { Ticket.Queue(it) }).sortedBy { it.at }
        // แนวนอน ใหม่ 1 : กำลังทำ 1.97 : พร้อม 1 · แนวตั้งเท่ากันสามช่อง
        val roomy = LocalScreen.current.roomy
        Row(Modifier.weight(1f), Arrangement.spacedBy(GAP)) {
            Lane("ใหม่", lane(null) { it.status == "slip_review" }, K.colors.laneNew, Modifier.weight(1f), K.colors.brandDark, 1, "ออเดอร์ใหม่จะขึ้นที่นี่พร้อมเสียงเตือน", null, now, onSheet)
            Lane("กำลังทำ", lane("waiting") { it.status == "preparing" }, K.colors.laneCook, Modifier.weight(if (roomy) 1.97f else 1f), K.colors.ink, if (roomy) 2 else 1, "กดรับออเดอร์แล้วจะย้ายมาที่นี่", null, now, onSheet)
            Lane("พร้อมแล้ว", lane("ready") { it.isLater }, K.colors.laneReady, Modifier.weight(1f), K.colors.ink, 1, "ยังไม่มีออเดอร์ที่ทำเสร็จ", if (done > 0) "เสร็จแล้ว $done" else null, now, onSheet)
        }
    }
}

/** หนึ่งช่องของบอร์ด: หัวบอกจำนวนและที่ซ่อนอยู่ข้างล่าง · เลื่อนแยกจากช่องอื่น */
@Composable
private fun Lane(title: String, items: List<Ticket>, fill: Color, modifier: Modifier, count: Color, columns: Int, empty: String, done: String?, now: Long, onSheet: (OrderSheet) -> Unit) {
    val store = App.store
    val scroll = rememberScrollState()
    val tops = remember { mutableStateMapOf<String, Float>() }
    val peek = with(LocalDensity.current) { 48.dp.toPx() }
    val ids = items.map { it.id }
    val hidden by remember(ids) { derivedStateOf { ids.count { (tops[it] ?: 0f) + peek > scroll.value + scroll.viewportSize } } }
    Column(modifier.fillMaxHeight().panel(fill, 20.dp, false).padding(start = 8.dp, end = 8.dp, top = 6.dp).semantics { contentDescription = "$title ${items.size} ใบ" }, Arrangement.spacedBy(4.dp)) {
        Row(Modifier.fillMaxWidth().height(36.dp).padding(horizontal = 6.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
            ZoneTitle(title, 19)
            T("${items.size}", b(19, W7), count)
            Spacer(Modifier.weight(1f))
            if (done != null) Box(Modifier.heightIn(min = 36.dp).tap { onSheet(OrderSheet.Done) }, Alignment.Center) { T(done, b(14, W6), maxLines = 1) }
            else if (hidden > 0) T("เลื่อนดูอีก $hidden", b(14, W6), maxLines = 1)
        }
        val scope = rememberCoroutineScope()
        var loading by remember { mutableStateOf(false) }
        PullToRefreshBox(loading, {
            scope.launch {
                loading = true
                try { store.load(); store.loadOrders(); store.loadCouriers() } finally { loading = false }
            }
        }, Modifier.weight(1f)) {
            Column(Modifier.fillMaxSize().verticalScroll(scroll)) {
                if (items.isEmpty()) T(empty, b(15), K.colors.muted, Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 40.dp), TextAlign.Center)
                CardColumns(Modifier.fillMaxWidth().padding(bottom = 12.dp), gap = 8.dp, columns = columns) {
                    items.forEach { i ->
                        key(i.id) {
                            Box(Modifier.columnItem().onGloballyPositioned { tops[i.id] = it.positionInParent().y }) {
                                when (i) {
                                    is Ticket.Order -> BoardCard(i.o, now, store.shop?.prepMinutes ?: 15, i.o.id in store.fresh, onSheet)
                                    is Ticket.Queue -> WalkinTicket(i.w, now)
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

/** เรื่องที่ต้องรู้ก่อนดูบอร์ด (ขึ้นเฉพาะตอนมี): ร้านถูกระงับ ปิดรับอยู่ โหมดยุ่ง */
@Composable
fun WideNotices(now: Long) {
    val store = App.store
    val shop = store.shop ?: return
    shop.hold?.let { h ->
        Notice(Icons.Filled.Block, (if (h.kind == "suspended") "ร้านถูกระงับชั่วคราว" else "ร้านถูกซ่อนจากลูกค้า") + (h.until?.let { " ถึง ${BKK.dayTime(it)}" } ?: "") + (h.reason?.let { " $it" } ?: ""), K.colors.bad, K.colors.badBg)
    }
    if (!shop.isOpen) Notice(
        Icons.Filled.Lock, openWords(shop) + " ออเดอร์ที่รับไว้แล้วทำต่อได้", if (shop.isPaused || shop.billClosed) K.colors.bad else K.colors.ink, if (shop.isPaused || shop.billClosed) K.colors.badBg else K.colors.surface,
        if (store.isOwner && shop.canOpen(now)) "เปิดรับออเดอร์" else null,
    ) { store.setOpen("open") }
    if (shop.busy(now)) {
        val extra = shop.extraMinutes(now)
        val text = listOfNotNull(
            if (extra > 0) "ลูกค้าเห็นเวลารอ +$extra นาที ถึง ${BKK.time(shop.busyUntil ?: now)}" else null,
            if (shop.deliveryPaused(now)) "พักร้านส่งถึง ${BKK.time(shop.deliveryPauseUntil ?: now)}" else null,
        ).joinToString(" และ ")
        Notice(Icons.Filled.Schedule, text, K.colors.warn, K.colors.warnBg, "กลับเป็นปกติ") { store.busy(mapOf("action" to "clear")) }
    }
}

@Composable
private fun Notice(icon: ImageVector, text: String, ink: Color, fill: Color, button: String? = null, action: suspend () -> Unit = {}) = Row(
    Modifier.fillMaxWidth().heightIn(min = 48.dp).box(fill, 14.dp, K.colors.hair).padding(start = 14.dp, end = 8.dp, top = 6.dp, bottom = 6.dp), Arrangement.spacedBy(10.dp), Alignment.CenterVertically,
) {
    Ic(icon, 19.dp, ink)
    T(text, b(15, W6), ink, Modifier.weight(1f), maxLines = 3)
    if (button != null) Capsule(button, height = 36.dp) { launchApp { action() } }
}

// ---------- การ์ด 3 โซน ----------

/** โครงการ์ด: หัว · รายการ · ปุ่ม */
@Composable
private fun ZoneCard(hot: Boolean = false, fresh: Boolean = false, dim: Boolean = false, onHead: (() -> Unit)? = null, head: @Composable RowScope.(Color) -> Unit, lines: @Composable ColumnScope.() -> Unit, foot: @Composable ColumnScope.() -> Unit) =
    Column(Modifier.fillMaxWidth().alpha(if (dim) 0.6f else 1f).box(K.colors.surface, 16.dp, if (hot || fresh) K.colors.brand else K.colors.hair, if (fresh) 2.dp else 1.dp)) {
        Row(
            Modifier.fillMaxWidth().background(if (hot) K.colors.brand else K.colors.cardHead).then(if (onHead != null) Modifier.tap(scale = 1f, label = "ดูรายละเอียดและตัวเลือกอื่น", onClick = onHead) else Modifier)
                .semantics(mergeDescendants = true) {}.padding(start = 12.dp, end = 12.dp, top = 6.dp, bottom = 7.dp),
            Arrangement.spacedBy(8.dp), Alignment.CenterVertically,
        ) { head(if (hot) Color.White else K.colors.ink) }
        Column(Modifier.fillMaxWidth().padding(start = 12.dp, end = 12.dp, top = 9.dp, bottom = 2.dp), Arrangement.spacedBy(5.dp), content = lines)
        Column(Modifier.fillMaxWidth().padding(start = 12.dp, end = 12.dp, top = 7.dp, bottom = 10.dp), Arrangement.spacedBy(7.dp), content = foot)
    }

/** จำนวนในกล่อง + ชื่อ + โน้ตลูกค้าเป็นป้ายส้มใต้รายการ */
@Composable
fun ItemLine(qty: Int, name: String, note: String? = null, size: Int = 17, boxSize: Dp = 28.dp) = Row(Modifier.semantics(mergeDescendants = true) {}, Arrangement.spacedBy(if (size > 20) 12.dp else 9.dp)) {
    Box(Modifier.defaultMinSize(boxSize, boxSize).box(K.colors.fill, boxSize * 0.29f), Alignment.Center) { T("$qty", b(if (size > 20) 22 else 17, W7)) }
    Column(Modifier.padding(top = if (size > 20) 3.dp else 1.dp), Arrangement.spacedBy(3.dp)) {
        T(name, b(size, if (size > 20) W7 else W6))
        if (!note.isNullOrEmpty()) NoteTag(note, if (size > 20) 17 else 14)
    }
}

@Composable
fun NoteTag(text: String, size: Int = 14, bad: Boolean = false) =
    T(text, b(size, W7), if (bad) K.colors.bad else K.colors.brandDark, Modifier.box(if (bad) K.colors.badBg else K.colors.brandTint, if (size > 15) 8.dp else 6.dp).padding(horizontal = if (size > 15) 10.dp else 8.dp, vertical = 1.dp))

@Composable
private fun BoardCard(o: ShopOrder, now: Long, prep: Int, fresh: Boolean, onSheet: (OrderSheet) -> Unit) {
    val store = App.store
    var busy by remember(o.id) { mutableStateOf(false) }
    val hot = o.hot(now, prep)
    val offline = store.offlineSince != null
    val go: (String) -> Unit = { action ->
        if (!busy) {
            busy = true
            launchApp(onError = { busy = false }) { store.act(o, action); busy = false }
        }
    }
    ZoneCard(hot, fresh, busy, { onSheet(OrderSheet.Detail(o.id)) }, head = { fg ->
        Column(Modifier.weight(1f)) {
            T("#${o.code}", b(20, W7), fg, maxLines = 1)
            Row(horizontalArrangement = Arrangement.spacedBy(5.dp), verticalAlignment = Alignment.CenterVertically) {
                Ic(o.methodIcon, 16.dp, fg.copy(alpha = if (hot) 1f else 0.65f))
                T(o.boardSub, b(15, W6), fg, maxLines = 1)
            }
        }
        T(o.boardClock(now), b(16, W7), fg, maxLines = 1)
    }, lines = {
        o.items.forEach { ItemLine(it.qty, it.line, it.noted) }
        o.shopNotes.oneLine?.let { NoteTag(it) }
        if (!o.dietNote.isNullOrEmpty()) NoteTag(o.dietNote, bad = true)
        if (o.method != "delivery" && !o.deliveryNote.isNullOrEmpty()) NoteTag(o.deliveryNote)
        if (o.pickupAt != null && (o.status == "slip_review" || o.status == "preparing")) NoteTag("นัดรับ ${slotText(o.pickupAt)}")
    }) {
        if (o.customerFlagged && o.status == "slip_review") Warning("ลูกค้าเคยมีปัญหาเรื่องเงิน")
        if (o.slipIssue != null) Warning(o.slipIssue.orEmpty(), soft = o.payshop) else MoneyAsk(o.moneyAsk, o.bankOK)
        if (o.method == "delivery" && (o.status == "preparing" || o.status == "delivering")) CourierLine(o)
        if (o.status == "ready" && !o.pickupCode.isNullOrEmpty()) Row(Modifier.fillMaxWidth().semantics(mergeDescendants = true) {}, Arrangement.SpaceBetween, Alignment.CenterVertically) {
            T("รหัสรับอาหาร", b(14), K.colors.muted)
            T(o.pickupCode, b(22, W7))
        }
        if (offline) BoardButton("ต่อเน็ตก่อน", enabled = false) {}
        else Row(horizontalArrangement = Arrangement.spacedBy(7.dp)) {
            val m = Modifier.weight(1f)
            if (o.status == "slip_review" && !o.slipOK && !o.payshop) BoardButton("ตรวจสลิป", m, dark = true) { App.router.slip = o.id }
            else if (o.status == "slip_review") BoardButton(if (busy) "กำลังรับ…" else if (o.payshop) "เงินเข้าแล้ว เริ่มทำ" else "รับออเดอร์", m, dark = o.payshop, enabled = !busy) { go("confirm-payment") }
            else o.boardNext?.let { BoardButton(if (busy) "กำลังบันทึก…" else it, m, enabled = !busy) { go("advance") } } ?: Spacer(m)
            SquareButton(Icons.Filled.ChatBubbleOutline, "แชทกับลูกค้า" + if (o.unread > 0) " ยังไม่อ่าน ${o.unread}" else "", o.unread) { App.router.openChat(o.id) }
        }
    }
}

@Composable
private fun Warning(text: String, soft: Boolean = false) = Row(Modifier.semantics(mergeDescendants = true) {}, Arrangement.spacedBy(5.dp)) {
    val fg = if (soft) K.colors.brandDark else K.colors.bad
    Ic(if (soft) Icons.Filled.AccountBalanceWallet else Icons.Filled.WarningAmber, 17.dp, fg, modifier = Modifier.padding(top = 3.dp))
    T(text, b(15, W7), fg)
}

@Composable
private fun SquareButton(icon: ImageVector, label: String, badge: Int = 0, onClick: () -> Unit) = Box(Modifier.size(44.dp).tap(scale = 0.95f, onClick = onClick).semantics { contentDescription = label }) {
    Box(Modifier.size(44.dp).box(K.colors.fill, 12.dp), Alignment.Center) { Ic(icon, 20.dp, K.colors.ink) }
    PopBadge(badge, Modifier.align(Alignment.TopEnd).offset(6.dp, (-6).dp))
}

/** "เจ เป็นคนส่ง · เปลี่ยน" */
@Composable
private fun CourierLine(o: ShopOrder) {
    val store = App.store
    var open by remember { mutableStateOf(false) }
    val name = o.courierId?.let { id -> store.couriers.firstOrNull { it.id == id }?.name ?: o.courierName ?: "พนักงานส่ง" }
    val assign: (String?) -> Unit = { id -> if (id != o.courierId) launchApp { store.act(o, "assign", mapOf("courier_id" to (id ?: JsonNull))); store.loadCouriers() } }
    Row(Modifier.fillMaxWidth().heightIn(min = 24.dp), Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
        T(if (name != null) "$name เป็นคนส่ง" else "ร้านส่งเอง", b(14, W6), modifier = Modifier.weight(1f), maxLines = 1)
        if (store.couriers.isNotEmpty() && store.offlineSince == null) Box {
            Box(Modifier.heightIn(min = 32.dp).tap { open = true }, Alignment.Center) { T(if (name == null) "เลือกคนส่ง" else "เปลี่ยน", b(14, W6), K.colors.brandDark, maxLines = 1) }
            PopMenu(open, { open = false }, listOf(Item("ร้านส่งเอง", o.courierId == null) { assign(null) }) + store.couriers.map { c ->
                Item(c.name + if (c.off) " ปิดรับงาน" else if ((c.activeJobs ?: 0) > 0) " งานค้าง ${c.activeJobs}" else "", c.id == o.courierId) { if (c.off) Toast.show("${c.name} ปิดรับงานอยู่ เลือกคนอื่นหรือส่งเอง") else assign(c.id) }
            })
        }
    }
}

/** คิวลูกค้าหน้าร้านบนบอร์ดเดียวกับออนไลน์ */
@Composable
private fun WalkinTicket(w: Walkin, now: Long) {
    var busy by remember { mutableStateOf(false) }
    var ask by remember { mutableStateOf<Ask?>(null) }
    val act: (String) -> Unit = { action ->
        busy = true
        launchApp(onError = { busy = false; Toast.show(it) }) {
            Api.run("POST", "/shop/walkins/${w.id}/$action")
            Feedback.success()
            App.store.loadOrders()
            busy = false
        }
    }
    val enabled = !busy && App.store.offlineSince == null
    ZoneCard(dim = busy, head = { fg ->
        Column(Modifier.weight(1f)) {
            T("คิว ${queueLabel(w.queueNo)}", b(20, W7), fg, maxLines = 1)
            Row(horizontalArrangement = Arrangement.spacedBy(5.dp), verticalAlignment = Alignment.CenterVertically) {
                Ic(Icons.Filled.Storefront, 16.dp, fg.copy(alpha = 0.65f))
                T(if (w.dineIn) "หน้าร้าน กินที่ร้าน" else "หน้าร้าน กลับบ้าน", b(15, W6), fg, maxLines = 1)
            }
        }
        (if (w.status == "ready") w.updatedAt else w.createdAt)?.let { at -> T(if (now - at < 60) "เมื่อกี้" else waitText((now - at) / 60), b(16, W7), fg, maxLines = 1) }
    }, lines = {
        w.items.forEach { ItemLine(it.qty, it.name) }
        if (!w.note.isNullOrEmpty()) NoteTag(w.note)
    }) {
        Row(horizontalArrangement = Arrangement.spacedBy(7.dp)) {
            BoardButton(if (w.status == "waiting") "เรียกคิว" else "รับแล้ว", Modifier.weight(1f), enabled = enabled) { act("advance") }
            SquareButton(Icons.Filled.Close, "ยกเลิกคิว ${queueLabel(w.queueNo)}") { if (enabled) ask = Ask("ยกเลิกคิว ${queueLabel(w.queueNo)}?", null, "ยกเลิกคิว", cancel = "ไม่ยกเลิก") { act("cancel") } }
        }
    }
    AskDialog(ask) { ask = null }
}

// ---------- แผ่นที่เปิดจากบอร์ด ----------

/** รายละเอียดเต็มของออเดอร์ (การ์ดเดียวกับมือถือ): ยอดรวม โทร ปัญหา คืนเงิน */
@Composable
fun OrderDetailSheet(id: String, onClose: () -> Unit) {
    var sheet by remember { mutableStateOf<OrderSheet?>(null) }
    Sheet(onClose, "รายละเอียดออเดอร์") {
        val o = App.store.orders?.firstOrNull { it.id == id }
        if (o == null || o.isClosed) EmptyNote("ออเดอร์นี้จบแล้ว")
        else OrderCard(o, rememberNow(), App.store.shop?.prepMinutes ?: 15, App.store.couriers, false, Modifier) { sheet = it }
    }
    sheet?.let { s -> OrderSheets(s) { sheet = null } }
}

@Composable
fun DoneSheet(onClose: () -> Unit) {
    var sheet by remember { mutableStateOf<OrderSheet?>(null) }
    Sheet(onClose, "เสร็จแล้ววันนี้") {
        DoneList(App.store.closedOrders) { sheet = it }
        Hint(App.store.doneNote)
    }
    sheet?.let { s -> OrderSheets(s) { sheet = null } }
}
