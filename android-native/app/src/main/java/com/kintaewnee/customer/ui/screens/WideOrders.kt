package com.kintaewnee.customer.ui.screens

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.Chat
import androidx.compose.material.icons.outlined.Directions
import androidx.compose.material.icons.outlined.Phone
import androidx.compose.material.icons.outlined.ShoppingBag
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kintaewnee.customer.api.Api
import com.kintaewnee.customer.api.OrderDetail
import com.kintaewnee.customer.api.OrderRow
import com.kintaewnee.customer.api.OrdersResponse
import com.kintaewnee.customer.api.oneLine
import com.kintaewnee.customer.store.LiveOrders
import com.kintaewnee.customer.store.Push
import com.kintaewnee.customer.store.Sounds
import com.kintaewnee.customer.ui.Labels
import com.kintaewnee.customer.ui.LocalNav
import com.kintaewnee.customer.ui.Routes
import com.kintaewnee.customer.ui.baht
import com.kintaewnee.customer.ui.components.ChipTone
import com.kintaewnee.customer.ui.components.EDGE
import com.kintaewnee.customer.ui.components.EmptyState
import com.kintaewnee.customer.ui.components.ErrorBanner
import com.kintaewnee.customer.ui.components.GAP
import com.kintaewnee.customer.ui.components.Hair
import com.kintaewnee.customer.ui.components.Kind
import com.kintaewnee.customer.ui.components.Loading
import com.kintaewnee.customer.ui.components.LocalInPane
import com.kintaewnee.customer.ui.components.LocalScreen
import com.kintaewnee.customer.ui.components.MapPoint
import com.kintaewnee.customer.ui.components.Mark
import com.kintaewnee.customer.ui.components.PageHeader
import com.kintaewnee.customer.ui.components.PressLabel
import com.kintaewnee.customer.ui.components.T
import com.kintaewnee.customer.ui.components.TwoPinMap
import com.kintaewnee.customer.ui.components.W5
import com.kintaewnee.customer.ui.components.W6
import com.kintaewnee.customer.ui.components.W7
import com.kintaewnee.customer.ui.components.WideButton
import com.kintaewnee.customer.ui.components.b
import com.kintaewnee.customer.ui.components.box
import com.kintaewnee.customer.ui.components.hair
import com.kintaewnee.customer.ui.components.panel
import com.kintaewnee.customer.ui.components.rememberPress
import com.kintaewnee.customer.ui.nowSec
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.timeText
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

// ออเดอร์บนจอกว้าง: แท็บออเดอร์ (รายการ | สถานะ | แผนที่หรือแชท) หน้าจ่ายเงินเต็มจอ และแถบออเดอร์ที่กำลังทำบนหน้าแรก
// แบบ: C2-Ready · C2-Delivering · C2-Pay (WidePay.kt) · คู่กับ ios/KinTaewNee/Views/WideOrders.swift

/** ออเดอร์ 1 ใบ: ขึ้นทันทีผ่านสายสด ไม่มีสายโหลดซ้ำทุก 6 วินาทีจนจบ (เท่าหน้าออเดอร์บนมือถือ) */
class OrderWatch {
    var detail by mutableStateOf<OrderDetail?>(null)
        private set
    var error by mutableStateOf<String?>(null)
        private set

    @Composable
    fun Follow(id: String?) {
        LaunchedEffect(id) { if (detail?.order?.id != id) { detail = null; error = null } }
        // เพิ่งอนุญาตแจ้งเตือน: ขึ้นแจ้งเตือนสดให้เลย
        val allowed by Push.allowed.collectAsState()
        LaunchedEffect(allowed) { detail?.let(LiveOrders::apply) }
        val done = detail?.let { it.order.id == id && it.isSettled } == true
        rememberLiveRoom(if (id == null || done) null else "/orders/$id/ws", every = 6000) { if (id != null) load(id) }
    }

    suspend fun load(id: String) {
        try {
            val next = Api.get<OrderDetail>("/orders/$id")
            // เสียงเดียวกับหน้าออเดอร์บนมือถือ · สลับไปดูใบอื่นไม่นับว่าสถานะเปลี่ยน
            detail?.order?.let { if (it.id == next.order.id) Sounds.status(it.status, next.order.status) }
            detail = next
            LiveOrders.apply(next)
            error = null
        } catch (e: CancellationException) { throw e } catch (e: Exception) { if (detail == null) error = e.message }
    }
}

val OrderDetail.paying get() = order.status == "pending_payment" || order.status == "awaiting_slip"
val OrderDetail.shopPoint: MapPoint? get() { return MapPoint(shop.lat ?: return null, shop.lng ?: return null) }
val OrderDetail.homePoint: MapPoint? get() { return if (order.method != "delivery") null else MapPoint(order.deliveryLat ?: return null, order.deliveryLng ?: return null) }

private val UNPAID = setOf("pending_payment", "awaiting_slip")
private val DONE = setOf("completed", "cancelled", "rejected")

@Composable
private fun StatusMark(s: String) = when (s) {
    "pending_payment", "awaiting_slip" -> Mark("รอจ่าย", ChipTone.Warn)
    "slip_review" -> Mark("รอตรวจสลิป", ChipTone.Warn)
    "preparing" -> Mark("กำลังทำ", ChipTone.Brand)
    "delivering" -> Mark("กำลังส่ง", ChipTone.Brand)
    "ready" -> Mark("พร้อมรับ", ChipTone.Ok)
    "delivered" -> Mark("ส่งถึงแล้ว", ChipTone.Ok)
    "served" -> Mark("เสิร์ฟแล้ว", ChipTone.Ok)
    "cancelled" -> Mark("ยกเลิก", bad = true)
    "rejected" -> Mark("ร้านไม่รับ", bad = true)
    else -> Mark("เสร็จแล้ว")
}

/** รายการอาหารและยอดรวม */
@Composable
fun OrderLines(d: OrderDetail, prices: Boolean = true) {
    val c = K.colors
    val o = d.order
    Column(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp)) {
        d.items.forEach { i ->
            Row(Modifier.semantics(mergeDescendants = true) {}, Arrangement.spacedBy(8.dp)) {
                T("${i.qty}×", b(15, W7), c.brandDark, Modifier.widthIn(min = 26.dp))
                Column(Modifier.weight(1f)) {
                    T(i.name, b(15, W6))
                    if (!i.optionsText.isNullOrBlank()) T(i.optionsText, b(13), c.muted)
                    i.noted?.let { T(it, b(13, W6), c.brandDark) }
                }
                T(baht(i.price * i.qty), b(15, W5))
            }
        }
        d.shopNotes.oneLine?.let { T(it, b(13, W6), c.brandDark) }
        if (prices) Row(Modifier.semantics(mergeDescendants = true) {}, Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
            val off = (o.discount ?: 0) + (o.promoDiscount ?: 0)
            T("รวม" + (if ((o.deliveryFee ?: 0) > 0) "ค่าส่ง" else "") + (if (off > 0) " ลดแล้ว ${baht(off)}" else "") + if ((d.extrasTotal ?: 0) > 0) " รวมที่ขอเพิ่มในแชท" else "", b(14), c.muted, Modifier.weight(1f))
            T(baht(o.total + (d.extrasTotal ?: 0)), b(20, W7))
        }
    }
}

// ---------- แท็บออเดอร์ ----------

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun WideOrders() {
    val screen = LocalScreen.current
    val nav = LocalNav.current
    val scope = rememberCoroutineScope()
    val haptic = LocalHapticFeedback.current
    var orders by remember { mutableStateOf(Api.last<OrdersResponse>("/orders")?.orders) }
    var error by remember { mutableStateOf<String?>(null) }
    var picked by rememberSaveable { mutableStateOf<String?>(null) }
    var refreshing by remember { mutableStateOf(false) }
    val watch = remember { OrderWatch() }

    suspend fun load() {
        try {
            val next = Api.fetch<OrdersResponse>("/orders").orders
            orders = next
            LiveOrders.settle(next)
            error = null
            // เปิดมาเจอออเดอร์ที่ใกล้ได้ของที่สุดก่อน
            if (next.none { it.id == picked }) {
                val rank = listOf("ready", "delivered", "served", "delivering", "preparing", "slip_review")
                picked = (rank.firstNotNullOfOrNull { s -> next.firstOrNull { it.status == s } } ?: next.firstOrNull { it.status !in UNPAID })?.id
            }
        } catch (e: CancellationException) { throw e } catch (e: Exception) { error = e.message }
    }
    LaunchedEffect(Unit) { while (true) { load(); delay(15_000) } }
    watch.Follow(picked)
    LaunchedEffect(watch.detail?.order?.status) { if (watch.detail != null) load() }

    val list = orders
    if (list == null) return if (error != null) ErrorBanner(error, Modifier.padding(EDGE)) else Loading()
    if (list.isEmpty()) return EmptyState("ยังไม่มีออเดอร์", "สั่งอาหารจากหน้าแรกได้เลย", Icons.Outlined.ShoppingBag)
    val side = if (screen.roomy) 262.dp else 230.dp
    Row(Modifier.fillMaxSize().padding(horizontal = EDGE), Arrangement.spacedBy(GAP)) {
        PullToRefreshBox(refreshing, { scope.launch { refreshing = true; load(); refreshing = false } }, Modifier.width(side).fillMaxHeight()) {
            val now = list.filter { it.status !in DONE }
            val past = list.filter { it.status in DONE }
            val tap: (OrderRow) -> Unit = { o ->
                // ยังไม่จ่าย = ไปหน้าจ่ายเงินเต็มจอ
                if (o.status in UNPAID) nav.navigate(Routes.order(o.id)) else { haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove); picked = o.id }
            }
            LazyColumn(Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(8.dp), contentPadding = androidx.compose.foundation.layout.PaddingValues(bottom = 32.dp)) {
                if (now.isNotEmpty()) item("now") { Head("ตอนนี้") }
                items(now, key = { it.id }) { o -> OrderCell(o, "#${o.code} ${baht(o.total)} ${Labels.method(o.method)}", picked == o.id) { tap(o) } }
                if (past.isNotEmpty()) item("past") { Head("ก่อนหน้านี้") }
                items(past, key = { it.id }) { o -> OrderCell(o, "${SimpleDateFormat("d MMM", Locale("th", "TH")).format(Date(o.createdAt * 1000))} ${baht(o.total)}", picked == o.id) { tap(o) } }
            }
        }
        Box(Modifier.weight(1f).fillMaxHeight()) {
            val d = watch.detail
            when {
                d != null && d.order.id == picked -> key(d.order.id) { OrderStage(d, screen.pane - side - GAP) { scope.launch { watch.load(d.order.id) } } }
                watch.error != null -> Box(Modifier.fillMaxSize().panel().padding(16.dp)) { ErrorBanner(watch.error) }
                picked != null -> Box(Modifier.fillMaxSize().panel()) { Loading() }
            }
        }
    }
}

@Composable
private fun Head(text: String) = T(text, b(14, W7), K.colors.muted, Modifier.padding(horizontal = 4.dp).semantics { heading() })

@Composable
private fun OrderCell(o: OrderRow, sub: String, on: Boolean, onClick: () -> Unit) {
    val c = K.colors
    Column(
        Modifier.fillMaxWidth().box(if (on) c.brandTint else c.surface, 16.dp, if (on) c.brand else hair, if (on) 2.dp else 1.dp).selectable(on, onClick = onClick).padding(horizontal = 14.dp, vertical = 11.dp),
        Arrangement.spacedBy(4.dp),
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
            T(o.shopName, b(15, W7), modifier = Modifier.weight(1f), lines = 1)
            StatusMark(o.status)
        }
        T(sub, b(13), c.muted, lines = 1)
    }
}

// ---------- หน้าออเดอร์เต็มจอ (จ่ายเงิน หรือเปิดจากหน้าอื่น) ----------

@Composable
fun WideOrderPage(id: String) {
    val c = K.colors
    val screen = LocalScreen.current
    val scope = rememberCoroutineScope()
    val haptic = LocalHapticFeedback.current
    val watch = remember { OrderWatch() }
    var cancelling by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    watch.Follow(id)
    val d = watch.detail
    var was by remember { mutableStateOf(false) }
    LaunchedEffect(d?.paying) { if (was && d?.paying == false) haptic.performHapticFeedback(HapticFeedbackType.LongPress); was = d?.paying == true }
    Column(Modifier.fillMaxSize().background(c.bgSoft)) {
        PageHeader(d?.let { (if (it.paying) "จ่ายเงิน #" else "ออเดอร์ #") + it.order.code } ?: "ออเดอร์", chips = {
            if (d != null && d.paying && d.order.payMethod != "payshop") QRClock(d.order.qrExpiresAt ?: 0)
            if (d != null && !d.paying) Mark(Labels.status(d.order.status), ChipTone.Brand, 14, bad = d.order.status == "cancelled" || d.order.status == "rejected")
        }) {
            if (d?.paying == true) Box(Modifier.height(48.dp).box(c.surface, 24.dp, c.line).clickable { cancelling = true }.padding(horizontal = 16.dp), Alignment.Center) { T("ยกเลิก", b(15, W6), c.bad) }
        }
        Column(Modifier.weight(1f).padding(horizontal = EDGE).navigationBarsPadding(), Arrangement.spacedBy(10.dp)) {
            ErrorBanner(error)
            Box(Modifier.weight(1f)) {
                if (d == null) { if (watch.error != null) ErrorBanner(watch.error) else Loading() }
                else if (d.paying) WidePay(d) { scope.launch { watch.load(id) } }
                else OrderStage(d, screen.pane) { scope.launch { watch.load(id) } }
            }
        }
    }
    if (cancelling) Cancel(id, { cancelling = false }, { error = it }) { scope.launch { watch.load(id) } }
}

@Composable
private fun Cancel(id: String, onClose: () -> Unit, onError: (String?) -> Unit, onDone: () -> Unit) {
    val scope = rememberCoroutineScope()
    CancelDialog(onClose) { reason ->
        scope.launch {
            try { Api.postUnit("/orders/$id/cancel", mapOf("reason" to reason)); onError(null); onDone() } catch (e: Exception) { onError(e.message) }
            onClose()
        }
    }
}

// ---------- ออเดอร์ที่กำลังทำ: สถานะตรงกลาง แผนที่หรือแชททางขวา ----------

/** width = ความกว้างที่ได้จริง */
@Composable
fun OrderStage(d: OrderDetail, width: Dp, reload: () -> Unit) {
    val o = d.order
    var cancelling by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val live = !d.isTerminal && d.refund == null && !d.paying
    // จบแล้ว คืนเงิน หรือยังไม่จ่าย: หน้าการ์ดเดิม (รีวิว สั่งซ้ำ ใบเสร็จ)
    if (!live) return Box(Modifier.fillMaxSize().panel(K.colors.bgSoft), Alignment.TopCenter) {
        key(o.id, o.status) { Box(Modifier.widthIn(max = 720.dp)) { OrderScreen(o.id, plain = true) } }
    }
    val center: @Composable (Modifier) -> Unit = { m ->
        Box(m) {
            if (o.status == "delivering" && (d.homePoint != null || d.shopPoint != null)) OnTheWay(d)
            else if (o.status in setOf("ready", "delivered", "served")) Ready(d, error, { error = it }, reload)
            else Cooking(d, error) { cancelling = true }
        }
    }
    val side: @Composable (Modifier) -> Unit = { m -> if (o.status == "delivering") Box(m.panel()) { ChatScreen(o.id, d) } else Place(d, m) }
    if (width >= 720.dp) Row(Modifier.fillMaxSize(), Arrangement.spacedBy(GAP)) {
        center(Modifier.weight(1f).fillMaxHeight())
        side(Modifier.width(330.dp).fillMaxHeight())
    } else Column(Modifier.fillMaxSize(), Arrangement.spacedBy(GAP)) {
        center(Modifier.weight(1f).fillMaxWidth())
        side(Modifier.weight(1f).fillMaxWidth())
    }
    if (cancelling) Cancel(o.id, { cancelling = false }, { error = it }, reload)
}

@Composable
private fun OnTheWay(d: OrderDetail) {
    val c = K.colors
    Box(Modifier.fillMaxSize().panel(c.fill)) {
        TwoPinMap(d.shopPoint, d.homePoint, Modifier.fillMaxSize(), bottom = 130.dp, radius = 0.dp)
        Row(
            Modifier.align(Alignment.BottomCenter).padding(14.dp).fillMaxWidth().shadow(12.dp, RoundedCornerShape(20.dp)).background(c.surface).padding(horizontal = 20.dp, vertical = 16.dp).semantics(mergeDescendants = true) {},
            Arrangement.spacedBy(16.dp), Alignment.CenterVertically,
        ) {
            Pinto(3, c.ink, c.brand, Modifier.size(62.dp, 76.dp))
            Column(Modifier.weight(1f)) {
                T(if (d.order.arrivedAt != null) "คนส่งมาถึงแล้ว ออกมารับได้เลย" else "ร้านกำลังไปส่ง", b(24, W7), lines = 2)
                if (!d.order.deliveryNote.isNullOrBlank()) T(d.order.deliveryNote, b(15), c.muted, lines = 2)
            }
            d.order.readyAt?.let { timeText(it) }?.let { Column { T("ออกจากร้าน", b(14), c.muted); T(it, b(34, W7), c.brandDark, lines = 1) } }
        }
    }
}

/** อาหารพร้อม: รหัสรับตัวใหญ่ ยื่นจอให้ร้านดูได้ */
@Composable
private fun Ready(d: OrderDetail, error: String?, onError: (String?) -> Unit, reload: () -> Unit) {
    val c = K.colors
    val o = d.order
    val nav = LocalNav.current
    val scope = rememberCoroutineScope()
    val press = rememberPress()
    BoxWithConstraints(Modifier.fillMaxSize().panel(c.brand, border = false)) {
        val tall = maxHeight
        val code = o.pickupCode.takeIf { o.status == "ready" }
        // ตัวเลขใหญ่เท่าที่ช่องรับไหว (ไม่ขยายตามขนาดตัวอักษรของเครื่อง)
        val digits = minOf(188f, tall.value * 0.27f, (maxWidth.value - 48) / (0.66f * maxOf(4, code?.length ?: 4)))
        val scale = androidx.compose.ui.platform.LocalDensity.current.fontScale
        Column(Modifier.fillMaxSize().padding(start = 24.dp, end = 24.dp, top = 22.dp, bottom = 20.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Column(Modifier.weight(1f).fillMaxWidth(), Arrangement.Center, Alignment.CenterHorizontally) {
                val pinto = minOf(196.dp, tall - 200.dp - (if (code != null) (digits * 1.2f).dp + 170.dp else 130.dp))
                if (pinto > 60.dp) Pinto(3, Color.White, Color.White, Modifier.padding(bottom = 18.dp).size(pinto * 0.82f, pinto))
                T(if (o.status == "ready") "อาหารพร้อมแล้ว" else if (o.status == "served") "เสิร์ฟแล้ว" else "ส่งถึงแล้ว", b(if (tall < 420.dp) 28 else 38, W7), Color.White, lines = 1)
                if (code != null) {
                    T("บอกรหัสนี้ที่หน้าร้าน", b(19), Color.White)
                    T(code, b(16, W7).copy(fontSize = (digits / scale).sp, lineHeight = (digits * 1.15f / scale).sp, letterSpacing = (8 / scale).sp), Color.White, Modifier.semantics { contentDescription = "รหัสรับอาหาร " + code.toList().joinToString(" ") }, 1)
                } else T(if (o.status == "delivered") o.deliveryNote ?: "ลองดูที่จุดส่งได้เลย" else o.tableLabel?.let { "โต๊ะ $it" } ?: "ทานให้อร่อยนะ", b(19), Color.White, align = TextAlign.Center)
                (d.queue?.no ?: o.queueNo)?.let {
                    Box(Modifier.padding(top = 8.dp).height(44.dp).clip(CircleShape).background(c.brandDeep).padding(horizontal = 20.dp), Alignment.Center) {
                        T("คิว ${queueLabel(it)}" + if (o.status == "ready") " ถึงคิวคุณแล้ว" else "", b(18, W6), Color.White, lines = 1)
                    }
                }
            }
            if (error != null) T(error, b(14, W6), Color.White, Modifier.padding(vertical = 8.dp), align = TextAlign.Center)
            Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(10.dp)) {
                Box(
                    Modifier.weight(1f).heightIn(min = 60.dp).clip(CircleShape).background(Color.White).clickable(!press.busy) {
                        scope.launch {
                            onError(null)
                            try { press.run { Api.postUnit("/orders/${o.id}/received") } ?: return@launch; reload() } catch (e: Exception) { onError(e.message) }
                        }
                    },
                    Alignment.Center,
                ) {
                    androidx.compose.runtime.CompositionLocalProvider(androidx.compose.material3.LocalContentColor provides Color(0xFF111111)) {
                        PressLabel(press.phase, "ได้รับอาหารแล้ว", "กำลังบันทึก…") { T("ได้รับอาหารแล้ว", b(18, W6), Color(0xFF111111), lines = 1) }
                    }
                }
                Box(Modifier.heightIn(min = 60.dp).clip(CircleShape).background(Color.White.copy(alpha = 0.16f)).border(1.dp, Color.White.copy(alpha = 0.3f), CircleShape).clickable { nav.navigate(Routes.problem(o.id)) }.padding(horizontal = 30.dp), Alignment.Center) {
                    T("มีปัญหา", b(16, W6), Color.White, lines = 1)
                }
            }
        }
    }
}

/** รอร้านตรวจสลิป หรือกำลังทำ */
@Composable
private fun Cooking(d: OrderDetail, error: String?, onCancel: () -> Unit) {
    val c = K.colors
    val o = d.order
    val review = o.status == "slip_review"
    BoxWithConstraints(Modifier.fillMaxSize().panel()) {
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).heightIn(min = maxHeight).padding(24.dp), Arrangement.spacedBy(14.dp, Alignment.CenterVertically), Alignment.CenterHorizontally) {
            Pinto(if (review) 1 else 2, c.ink, c.brand, Modifier.size(112.dp, 138.dp))
            T(if (review) (if (o.free) "รอร้านรับออเดอร์" else "รอร้านตรวจสลิป") else "ร้านกำลังทำ", b(32, W7), align = TextAlign.Center)
            (d.queue?.no ?: o.queueNo)?.let {
                Column(Modifier.semantics(mergeDescendants = true) {}, horizontalAlignment = Alignment.CenterHorizontally) {
                    T("เลขคิวของคุณ", b(15), c.muted)
                    T(queueLabel(it), b(72, W7), c.brandDark, lines = 1)
                }
            }
            T(waitText(d), b(17, W6), align = TextAlign.Center)
            if (o.pickupCode != null && o.method == "pickup") T("รหัสรับอาหาร ${o.pickupCode}", b(17), c.muted)
            ErrorBanner(error)
            SlipNotices(d, onCancel)
            PushPromptCard("เปิดแจ้งเตือนเพื่อรู้ทันทีเมื่ออาหารพร้อม หรือร้านตอบแชท")
            TableRoundsCard(d)
            if (review && o.payMethod != "payshop") T(if (o.free) "ยกเลิกออเดอร์" else "ยกเลิกและขอเงินคืน", b(15, W6), c.bad, Modifier.clip(CircleShape).clickable(onClick = onCancel).padding(horizontal = 16.dp, vertical = 12.dp))
            else T("ถ้าอยากเปลี่ยนหรือยกเลิก คุยกับร้านในแชทได้", b(13), c.muted, align = TextAlign.Center)
        }
    }
}

private fun waitText(d: OrderDetail): String {
    val o = d.order
    if (o.status == "slip_review") {
        if (o.free) return "ออเดอร์ฟรี ไม่ต้องจ่าย"
        val m = d.queue?.slipWaitMin ?: 0
        return (if (o.slipCheck?.autoPassed == true) "สลิปผ่านแล้ว รอร้านรับออเดอร์" else "ร้านกำลังเช็กยอดเงิน") + if (m > 0) " $m นาทีแล้ว" else ""
    }
    if (o.pickupAt != null) return "นัดรับ ${timeText(o.pickupAt)}"
    return d.queue?.aheadText.orEmpty()
}

/** ขวา: แผนที่ ร้าน ปุ่มติดต่อ และรายการ */
@Composable
private fun Place(d: OrderDetail, modifier: Modifier) {
    val c = K.colors
    val o = d.order
    val ctx = LocalContext.current
    val nav = LocalNav.current
    Column(modifier.panel().padding(16.dp), Arrangement.spacedBy(12.dp)) {
        TwoPinMap(d.shopPoint, d.homePoint, Modifier.fillMaxWidth().weight(1f))
        Column {
            T(d.shop.name, b(18, W7), lines = 2)
            val line = if (o.method == "delivery") listOfNotNull("ส่งที่ ${o.deliveryNote ?: "หมุดที่ปักไว้"}", o.distanceM?.let { String.format(Locale.US, "%.1f กม.", it / 1000) }).joinToString(" ") else o.tableLabel?.let { "กินที่ร้าน โต๊ะ $it" } ?: "รับที่ร้าน"
            T(line, b(14), c.muted, lines = 2)
        }
        val lat = d.shop.lat
        val lng = d.shop.lng
        if (o.method != "delivery" && lat != null && lng != null) WideButton("นำทางไปร้าน", icon = Icons.Outlined.Directions) {
            runCatching { ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("geo:$lat,$lng?q=$lat,$lng(${Uri.encode(d.shop.name)})"))) }.onFailure {
                runCatching { ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://www.google.com/maps/dir/?api=1&destination=$lat,$lng"))) }
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            val unread = d.chatUnread ?: 0
            WideButton(if (unread > 0) "แชท ($unread)" else "แชท", Modifier.weight(1f), Kind.Line, 48.dp, 15, icon = Icons.AutoMirrored.Outlined.Chat) { nav.navigate(Routes.chat(o.id)) }
            d.shop.phone?.takeIf { it.isNotBlank() }?.let { p -> WideButton("โทร", Modifier.weight(1f), Kind.Line, 48.dp, 15, icon = Icons.Outlined.Phone) { dial(ctx, p) } }
        }
        Hair()
        Column(Modifier.heightIn(max = 260.dp).verticalScroll(rememberScrollState())) { OrderLines(d) }
    }
}

/** ปิ่นโต 3 ชั้นแบบเส้น (ทรงเดียวกับโลโก้) · level = ชั้นที่เติมแล้ว */
@Composable
fun Pinto(level: Int, color: Color, mark: Color, modifier: Modifier) = Canvas(modifier) {
    val k = minOf(size.width / 110f, size.height / 136f)
    translate((size.width - 110 * k) / 2, (size.height - 136 * k) / 2) {
        scale(k, Offset.Zero) {
            val handle = Path().apply {
                moveTo(37f, 34f); lineTo(37f, 24f)
                arcTo(Rect(37f, 6f, 73f, 42f), 180f, 180f, false)
                lineTo(73f, 34f)
            }
            val frame = Path().apply {
                moveTo(5f, 131f); lineTo(5f, 42f); quadraticTo(5f, 34f, 13f, 34f)
                lineTo(97f, 34f); quadraticTo(105f, 34f, 105f, 42f); lineTo(105f, 131f)
            }
            val line = Stroke(10f, cap = StrokeCap.Round, join = StrokeJoin.Round)
            drawPath(handle, color, style = line)
            drawPath(frame, color, style = line)
            for (i in 0 until 3) drawRoundRect(if (i + 1 == level) mark else if (i < level) color else color.copy(alpha = 0.18f), Offset(16f, 108f - i * 30), Size(78f, 25f), CornerRadius(6f))
        }
    }
}

// ---------- แถบออเดอร์ที่กำลังทำบนหน้าแรก ----------

@Composable
fun LiveOrderBar(userId: String, modifier: Modifier = Modifier) {
    val nav = LocalNav.current
    var detail by remember { mutableStateOf<OrderDetail?>(null) }
    LaunchedEffect(userId) {
        while (true) {
            runCatching { Api.get<OrdersResponse>("/orders").orders }.getOrNull()?.let { rows ->
                LiveOrders.settle(rows)
                val rank = listOf("ready", "delivering", "delivered", "served", "pending_payment", "preparing", "slip_review", "awaiting_slip")
                val row = rank.firstNotNullOfOrNull { s -> rows.firstOrNull { it.status == s } }
                if (row == null) detail = null else runCatching { Api.get<OrderDetail>("/orders/${row.id}") }.getOrNull()?.let { detail = it; LiveOrders.apply(it) }
            }
            delay(15_000)
        }
    }
    val d = detail ?: return
    val o = d.order
    val shop = d.shop.name.replace(" [ตัวอย่าง]", "")
    val title = shop + " " + when (o.status) {
        "pending_payment", "awaiting_slip" -> "รอจ่ายเงิน"
        "slip_review" -> "กำลังตรวจสลิป"
        "preparing" -> "กำลังทำ"
        "delivering" -> "กำลังไปส่ง"
        "delivered" -> "ส่งถึงแล้ว"
        "served" -> "เสิร์ฟแล้ว"
        else -> "อาหารพร้อมแล้ว"
    }
    val sub = when {
        d.paying -> "ออเดอร์ #${o.code} ${baht(o.total)}"
        o.status == "ready" && o.pickupCode != null -> "รหัสรับ ${o.pickupCode}"
        else -> listOfNotNull((d.queue?.no ?: o.queueNo)?.let { "คิว ${queueLabel(it)}" } ?: "#${o.code}", d.queue?.aheadText?.takeIf { o.status == "preparing" }).joinToString(" ")
    }
    Row(
        modifier.heightIn(min = 60.dp).box(Color(0xFF1C1917), 30.dp, Color.White.copy(alpha = 0.12f)).clickable { nav.navigate(Routes.order(o.id)) }.padding(start = 14.dp, end = 18.dp),
        Arrangement.spacedBy(12.dp), Alignment.CenterVertically,
    ) {
        Pinto(if (o.status in setOf("ready", "delivering", "delivered", "served")) 3 else if (o.status == "preparing") 2 else 1, Color.White, Color(0xFFFB923C), Modifier.size(36.dp, 44.dp))
        Column(Modifier.weight(1f)) {
            T(title, b(15, W7), Color.White, lines = 1)
            T(sub, b(13), Color(0xFFE7E5E4), lines = 1)
        }
        T(if (d.paying) "จ่ายเงิน" else "ดู", b(15, W7), Color(0xFFFDBA74))
    }
}
