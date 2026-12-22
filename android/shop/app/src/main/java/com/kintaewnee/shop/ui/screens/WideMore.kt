package com.kintaewnee.shop.ui.screens

import android.app.Activity
import android.net.Uri
import androidx.compose.foundation.background
import androidx.compose.foundation.draganddrop.dragAndDropTarget
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ChatBubbleOutline
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draganddrop.DragAndDropEvent
import androidx.compose.ui.draganddrop.DragAndDropTarget
import androidx.compose.ui.draganddrop.mimeTypes
import androidx.compose.ui.draganddrop.toAndroidDragEvent
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import com.kintaewnee.shop.App
import com.kintaewnee.shop.api.Api
import com.kintaewnee.shop.api.CodesResponse
import com.kintaewnee.shop.api.ProblemsResponse
import com.kintaewnee.shop.api.PromosResponse
import com.kintaewnee.shop.api.RefundsResponse
import com.kintaewnee.shop.api.ReviewsResponse
import com.kintaewnee.shop.api.ShopOrder
import com.kintaewnee.shop.api.ShopRefund
import com.kintaewnee.shop.api.StaffResponse
import com.kintaewnee.shop.api.TokensResponse
import com.kintaewnee.shop.auth.quiet
import com.kintaewnee.shop.launchApp
import com.kintaewnee.shop.store.Feedback
import com.kintaewnee.shop.store.ImageEncoder
import com.kintaewnee.shop.store.Toast
import com.kintaewnee.shop.ui.BKK
import com.kintaewnee.shop.ui.Route
import com.kintaewnee.shop.ui.baht
import com.kintaewnee.shop.ui.components.BoardButton
import com.kintaewnee.shop.ui.components.Capsule
import com.kintaewnee.shop.ui.components.EmptyNote
import com.kintaewnee.shop.ui.components.ErrorBanner
import com.kintaewnee.shop.ui.components.GAP
import com.kintaewnee.shop.ui.components.Ic
import com.kintaewnee.shop.ui.components.KV
import com.kintaewnee.shop.ui.components.Line
import com.kintaewnee.shop.ui.components.Loader
import com.kintaewnee.shop.ui.components.LoadingOrError
import com.kintaewnee.shop.ui.components.LocalListPane
import com.kintaewnee.shop.ui.components.LocalScreen
import com.kintaewnee.shop.ui.components.NoteBox
import com.kintaewnee.shop.ui.components.Page
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.Tone
import com.kintaewnee.shop.ui.components.ZoneTitle
import com.kintaewnee.shop.ui.components.box
import com.kintaewnee.shop.ui.components.colors
import com.kintaewnee.shop.ui.components.panel
import com.kintaewnee.shop.ui.components.rememberLoader
import com.kintaewnee.shop.ui.components.rememberOpen
import com.kintaewnee.shop.ui.components.rememberPhotoPicker
import com.kintaewnee.shop.ui.nowSec
import com.kintaewnee.shop.ui.num
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.W5
import com.kintaewnee.shop.ui.theme.W6
import com.kintaewnee.shop.ui.theme.W7
import com.kintaewnee.shop.ui.theme.b
import java.util.Locale
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.tasks.await

// เพิ่มเติมบนจอกว้าง: รายการซ้ายบอกตัวเลขของแต่ละเรื่อง งานที่ต้องทำขึ้นก่อน · คืนเงินทีละใบ · บัญชี · แบบ: S2-More

/** ตัวเลขข้างชื่อในรายการ · เรื่องที่ต้องทำโหลดทุกครั้งที่เปิด ที่เหลือไม่เกินทุก 5 นาที */
@Stable
class MoreDesk {
    var refunds by mutableStateOf<List<ShopRefund>>(emptyList())
        private set
    var problems by mutableStateOf<List<ProblemsResponse.Problem>>(emptyList())
        private set
    var promos by mutableStateOf<Int?>(null)
        private set
    var codes by mutableStateOf<Int?>(null)
        private set
    var tokens by mutableStateOf<Int?>(null)
        private set
    var rating by mutableStateOf<Double?>(null)
        private set
    var staff by mutableStateOf<Int?>(null)
        private set

    /** หน้าที่เปิดไว้ให้ตอนยังไม่ได้เลือก: เรื่องคืนเงินที่ค้างใบแรก (เลือกครั้งเดียวต่อการเปิดแท็บ หน้าจะได้ไม่เปลี่ยนเอง) */
    var first by mutableStateOf<Route?>(null)
        private set

    companion object { private var slowAt = 0L; private val cache = arrayOfNulls<Any>(5) }

    suspend fun load(pick: Boolean = false) = coroutineScope {
        val r = async { quiet { Api.get<RefundsResponse>("/shop/refunds") } }
        val p = async { quiet { Api.get<ProblemsResponse>("/shop/problems") } }
        r.await()?.let { x -> refunds = x.refunds.filter { it.status == "awaiting_transfer" }.sortedBy { it.deadlineAt ?: Long.MAX_VALUE } }
        p.await()?.let { x -> problems = x.problems.filter { it.status == "open" && it.shopRepliedAt == null }.sortedBy { it.createdAt } }
        if (pick) first = refunds.firstOrNull()?.let { Route.Refund(it.id) }
        val now = nowSec()
        if (now - slowAt > 300) {
            slowAt = now
            val a = async { quiet { Api.get<PromosResponse>("/shop/promotions") } }
            val b = async { quiet { Api.get<CodesResponse>("/shop/discount-codes") } }
            val c = async { quiet { Api.get<TokensResponse>("/shop/tokens") } }
            val d = async { quiet { Api.get<ReviewsResponse>("/shop/reviews") } }
            val e = async { quiet { Api.get<StaffResponse>("/shop/staff") } }
            cache[0] = a.await()?.promotions?.count { it.active && (it.endsAt ?: Long.MAX_VALUE) > now }
            cache[1] = b.await()?.codes?.count { it.active && !it.expired && it.adminSuspendedAt == null }
            cache[2] = c.await()?.balance
            cache[3] = d.await()?.rating
            cache[4] = e.await()?.let { it.staff.size + 1 }
        }
        promos = cache[0] as Int?
        codes = cache[1] as Int?
        tokens = cache[2] as Int?
        rating = cache[3] as Double?
        staff = cache[4] as Int?
    }
}

/** 5 ชม. 20 นาที · เลยกำหนด */
fun timeLeft(until: Long?, now: Long): String {
    val s = (until ?: return "") - now
    if (s <= 0) return "เลยกำหนด"
    val m = (s + 59) / 60
    return if (m >= 60) "${m / 60} ชม." + (if (m % 60 > 0) " ${m % 60} นาที" else "") else "$m นาที"
}

@Composable
fun WideMore(desk: MoreDesk) {
    val store = App.store
    val session = App.session
    val now = rememberNow()
    LaunchedEffect(Unit) {
        session.refreshUnread()
        if (store.isOwner) desk.load(pick = true)
    }
    LaunchedEffect(store.refundsPending) { if (store.isOwner && desk.first != null) desk.load() }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(start = 10.dp, end = 10.dp, top = 10.dp, bottom = 32.dp)) {
        val unread = if (session.unread > 0) "${session.unread} ใหม่" else null
        if (!store.isOwner) {
            Head(store.shop?.name ?: "ร้าน")
            MoreLine(Route.Account, "บัญชี เสียง และหน้าจอ")
            MoreLine(Route.Notifications, "แจ้งเตือน", unread, hot = unread != null)
            return@Column
        }
        if (desk.refunds.isNotEmpty() || desk.problems.isNotEmpty()) {
            Head("ต้องทำ")
            desk.refunds.forEach { r -> MoreLine(Route.Refund(r.id), "คืนเงิน #${r.code}", timeLeft(r.deadlineAt, now), hot = true) }
            desk.problems.firstOrNull()?.let { p ->
                MoreLine(Route.Problems, if (desk.problems.size == 1) "ปัญหา #${p.code}" else "ลูกค้าแจ้งปัญหา ${desk.problems.size}", timeLeft(p.createdAt + 86400, now), hot = p.createdAt + 86400 - now < 3 * 3600)
            }
        }
        Head("การขาย")
        MoreLine(Route.Report, "รายงานยอดขาย", store.stats?.let { baht(it.salesToday ?: 0) })
        MoreLine(Route.Promos, "ส่งเสริมการขาย", desk.promos?.let { num(it) })
        MoreLine(Route.Codes, "โค้ดส่วนลด", desk.codes?.let { num(it) })
        MoreLine(Route.Tokens, "Token และโฆษณา", desk.tokens?.let { num(it) })
        MoreLine(Route.Payback, "ยอดโอนคืนจากแอป", "11:00")
        MoreLine(Route.Refunds, "คืนเงินลูกค้าทั้งหมด")
        Head("ร้าน")
        MoreLine(Route.Notifications, "แจ้งเตือน", unread, hot = unread != null)
        MoreLine(Route.Reviews, "รีวิว", desk.rating?.let { String.format(Locale.US, "%.1f", it) })
        if (desk.problems.isEmpty()) MoreLine(Route.Problems, "ลูกค้าแจ้งปัญหา")
        MoreLine(Route.Settings, "ตั้งค่าร้าน")
        MoreLine(Route.Holidays, "วันหยุดร้าน")
        MoreLine(Route.Staff, "พนักงาน", desk.staff?.let { "$it คน" })
        MoreLine(Route.Tables, "พิมพ์ QR โต๊ะ")
        MoreLine(Route.Support, "ติดต่อทีมงาน", if (store.supportUnread > 0) "${store.supportUnread} ใหม่" else null, hot = store.supportUnread > 0)
        MoreLine(Route.Account, "บัญชี เสียง และหน้าจอ")
    }
}

@Composable
private fun Head(text: String) = T(text, b(13, W7), K.colors.muted, Modifier.padding(start = 12.dp, end = 12.dp, top = 6.dp).semantics { heading() })

@Composable
private fun MoreLine(route: Route, title: String, value: String? = null, hot: Boolean = false) {
    val on = LocalListPane.current?.selected == route
    val open = rememberOpen()
    Row(
        Modifier.fillMaxWidth().heightIn(min = 48.dp).tap { open(route) }.semantics { selected = on }.box(if (on) K.colors.brandTint else Color.Transparent, 14.dp).padding(horizontal = 12.dp, vertical = 4.dp),
        Arrangement.spacedBy(10.dp), Alignment.CenterVertically,
    ) {
        T(title, b(15, if (on) W7 else W5), modifier = Modifier.weight(1f))
        if (value != null) T(value, b(13, if (hot) W7 else FontWeight.Normal), if (hot) K.colors.brandDark else K.colors.muted, maxLines = 1)
    }
}

/** บัญชี เสียง และหน้าจอ */
@Composable
fun AccountPage() = Page("บัญชีและเสียง") {
    if (!App.store.isOwner) LeaveCard()
    SoundCard()
    AccountCard()
}

// ---------- คืนเงินทีละใบ ----------

@Composable
fun RefundRoute(id: String) {
    val refunds = rememberLoader<RefundsResponse>("/shop/refunds")
    val store = App.store
    val screen = LocalScreen.current
    LaunchedEffect(Unit) { if (store.orders == null) store.loadOrders() }
    if (!screen.wide) return RefundsPage()
    val list = refunds.data?.refunds
    val r = list?.firstOrNull { it.id == id }
    if (r == null) return Box(Modifier.fillMaxSize().panel()) { if (list != null) Box(Modifier.padding(16.dp)) { EmptyNote("รายการนี้จบแล้ว") } else LoadingOrError(refunds.error) { refunds.load() } }
    val order = store.orders?.firstOrNull { it.id == r.orderId }
    if (screen.pane >= 700.dp) Row(Modifier.fillMaxSize(), Arrangement.spacedBy(GAP)) {
        Column(Modifier.weight(1f).fillMaxHeight().panel().padding(start = 22.dp, end = 22.dp, top = 22.dp, bottom = 24.dp), Arrangement.spacedBy(16.dp)) { Pay(r, order, refunds, Modifier.weight(1f)) }
        Column(Modifier.width(340.dp).fillMaxHeight().panel().verticalScroll(rememberScrollState()).padding(start = 16.dp, end = 16.dp, top = 16.dp, bottom = 32.dp), Arrangement.spacedBy(12.dp)) { Summary(r, order) }
    } else Column(Modifier.fillMaxSize().panel().verticalScroll(rememberScrollState()).padding(22.dp), Arrangement.spacedBy(16.dp)) {
        // ช่องเดียว: โอนก่อน แล้วค่อยเป็นรายละเอียดออเดอร์
        Pay(r, order, refunds, Modifier.height(260.dp))
        Line()
        Summary(r, order)
    }
}

@Composable
private fun ColumnScope.Pay(r: ShopRefund, o: ShopOrder?, refunds: Loader<RefundsResponse>, drop: Modifier) {
    val name = o?.customer ?: "ลูกค้า"
    val due = r.status == "awaiting_transfer"
    Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp)) {
        Column(Modifier.weight(1f)) {
            T(if (due) "โอนคืนให้$name" else "คืนเงินให้$name", b(15), K.colors.muted)
            T(baht(r.amount), b(60, W7), maxLines = 1)
        }
        if (due && r.deadlineAt != null) Column(horizontalAlignment = Alignment.End) {
            T("เหลือเวลา", b(15), K.colors.muted)
            T(timeLeft(r.deadlineAt, rememberNow()), b(24, W7), K.colors.brandDark, maxLines = 1)
        }
    }
    if (due) return Transfer(r, refunds, drop)
    when (r.status) {
        "awaiting_info" -> NoteBox("รอลูกค้าส่งบัญชีรับเงินคืน ได้แล้วจะขึ้นให้โอนที่นี่", Tone.Warn)
        "sent" -> NoteBox("ส่งสลิปแล้ว รอลูกค้ายืนยันว่าได้รับเงิน", Tone.Warn)
        "done" -> NoteBox("คืนเงินแล้ว ลูกค้ายืนยันแล้ว", Tone.Ok)
        else -> {
            NoteBox("ลูกค้าแจ้งว่ายังไม่ได้รับเงิน แอดมินกำลังตรวจ", Tone.Bad)
            DisputeCard(r)
        }
    }
}

@Composable
private fun ColumnScope.Transfer(r: ShopRefund, refunds: Loader<RefundsResponse>, drop: Modifier) {
    val context = LocalContext.current
    var full by remember { mutableStateOf(false) }
    var slip by remember { mutableStateOf<Uri?>(null) }
    var over by remember { mutableStateOf(false) }
    val no = r.accountNo ?: "-"
    Row(Modifier.fillMaxWidth().box(K.colors.bgSoft, 16.dp).padding(horizontal = 16.dp, vertical = 14.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Row(Modifier.tap(label = if (full) "ซ่อนเลข" else "ดูเลขเต็ม") { full = !full }, Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
                T((if (r.channel == "bank") "บัญชี ${r.bank.orEmpty()}" else "พร้อมเพย์") + if (full) " $no" else "ลงท้าย ${no.takeLast(4)}", b(18, W7), modifier = Modifier.weight(1f, fill = false))
                Ic(if (full) Icons.Filled.VisibilityOff else Icons.Filled.Visibility, 18.dp)
            }
            if (!r.accountName.isNullOrEmpty()) T(r.accountName, b(14), K.colors.muted)
        }
        Capsule("คัดลอกเลข", height = 46.dp, dark = true) { context.copyText(r.accountNo.orEmpty()) }
    }
    Step(1, "โอนคืนในแอปธนาคาร ${baht(r.amount)}")
    Step(2, "แนบสลิปที่ช่องนี้")
    val pick = rememberPhotoPicker { slip = it }
    val target = remember {
        object : DragAndDropTarget {
            override fun onEntered(event: DragAndDropEvent) { over = true }
            override fun onExited(event: DragAndDropEvent) { over = false }
            override fun onEnded(event: DragAndDropEvent) { over = false }
            override fun onDrop(event: DragAndDropEvent): Boolean {
                val e = event.toAndroidDragEvent()
                val uri = e.clipData?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.uri ?: return false
                // รูปจากแอปอื่น: ขอสิทธิ์อ่านจากการลากครั้งนี้
                (context as? Activity)?.requestDragAndDropPermissions(e)
                slip = uri
                return true
            }
        }
    }
    val line = if (over) K.colors.brand else Color(0xFFC9C9CE)
    Box(
        drop.fillMaxWidth().heightIn(min = 160.dp).dragAndDropTarget({ e -> e.mimeTypes().any { it.startsWith("image/") } }, target).tap(scale = 0.99f, onClick = pick).box(if (over) K.colors.brandTint else K.colors.bgSoft, 20.dp)
            .drawBehind { drawRoundRect(line, cornerRadius = CornerRadius(20.dp.toPx()), style = Stroke(2.dp.toPx(), pathEffect = PathEffect.dashPathEffect(floatArrayOf(8.dp.toPx(), 6.dp.toPx())))) }.padding(12.dp),
        Alignment.Center,
    ) {
        if (slip != null) {
            AsyncImage(slip, "สลิปโอนคืน", Modifier.fillMaxSize(), contentScale = ContentScale.Fit)
            Capsule("เปลี่ยนรูป", Modifier.align(Alignment.BottomCenter), 40.dp, onClick = pick)
        } else Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(6.dp)) {
            T("แตะเพื่อเลือกสลิปโอนคืน", b(20, W7), align = TextAlign.Center)
            T("ลากรูปมาวางก็ได้", b(14), K.colors.muted)
        }
    }
    ErrorBanner(refunds.error)
    BoardButton(if (refunds.busy) "กำลังส่ง…" else "ส่งให้ลูกค้ายืนยัน", height = 52.dp, size = 16, enabled = slip != null && !refunds.busy) {
        val uri = slip
        if (uri != null) refunds.go({
            slip = null
            Feedback.success()
            Toast.show("ส่งสลิปแล้ว รอลูกค้ายืนยัน")
            launchApp { App.store.loadBadges() }
        }) { Api.upload("/shop/refunds/${r.id}/slip", ImageEncoder.slip(App.context, uri)) }
    }
}

@Composable
private fun Step(n: Int, text: String) = Row(Modifier.semantics(mergeDescendants = true) {}, Arrangement.spacedBy(10.dp), Alignment.CenterVertically) {
    Box(Modifier.size(24.dp).box(K.colors.fill, 12.dp), Alignment.Center) { T("$n", b(13, W7)) }
    T(text, b(14, W6))
}

/** ออเดอร์และสิ่งที่เกิดขึ้น */
@Composable
private fun Summary(r: ShopRefund, o: ShopOrder?) {
    val name = o?.customer ?: "ลูกค้า"
    Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
        ZoneTitle("ออเดอร์ #${r.code}")
        Capsule("แชท", height = 44.dp, icon = Icons.Filled.ChatBubbleOutline) { App.router.openChat(r.orderId) }
    }
    if (o != null) {
        o.items.forEach { i ->
            Row(Modifier.semantics(mergeDescendants = true) {}, Arrangement.spacedBy(8.dp)) {
                T("${i.qty}×", b(16, W7), K.colors.brandDark, Modifier.widthIn(min = 26.dp))
                Column {
                    T(i.name, b(16, W6))
                    if (!i.optionsText.isNullOrEmpty()) T(i.optionsText, b(13), K.colors.muted)
                }
            }
        }
        Line()
        val off = (o.discount ?: 0) + (o.promoDiscount ?: 0)
        if ((o.deliveryFee ?: 0) > 0) KV("ค่าส่ง", baht(o.deliveryFee ?: 0))
        if (off > 0) KV("ส่วนลด", "−${baht(off)}")
        Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
            T("ลูกค้าจ่ายมา", b(16, W7))
            T(baht(o.total), b(20, W7))
        }
    }
    Line()
    T("ที่เกิดขึ้น", b(14, W7), K.colors.muted)
    if (o != null) Event(BKK.time(o.paidAt ?: o.slipUploadedAt ?: o.createdAt), "${name}สั่งและจ่ายแล้ว")
    Event("", if (o?.status == "rejected") "ร้านยกเลิก" else "ต้องคืนเงิน", r.reason)
    when (r.status) {
        "awaiting_info" -> Event("ตอนนี้", "รอ${name}ส่งบัญชีรับเงินคืน", now = true)
        "awaiting_transfer" -> {
            Event("", "${name}ส่งบัญชีรับเงินคืนแล้ว")
            Event("ตอนนี้", "รอร้านโอนคืน", "ลูกค้าเห็นเวลานับถอยหลังเหมือนกัน", now = true)
            Event("ถัดไป", "${name}ยืนยัน", "ระบบลบเลขบัญชีให้")
        }
        "sent" -> {
            Event("", "ร้านโอนคืนและส่งสลิปแล้ว")
            Event("ตอนนี้", "รอ${name}ยืนยัน", "ยืนยันแล้วระบบลบเลขบัญชีให้", now = true)
        }
        "done" -> Event("", "${name}ได้รับเงินคืนแล้ว")
        else -> Event("ตอนนี้", "แอดมินกำลังตรวจ", now = true)
    }
}

@Composable
private fun Event(at: String, title: String, sub: String? = null, now: Boolean = false) = Row(Modifier.semantics(mergeDescendants = true) {}, Arrangement.spacedBy(10.dp)) {
    T(at, b(14, W6), K.colors.muted, Modifier.width(46.dp), maxLines = 1)
    Box(Modifier.padding(top = 5.dp).size(12.dp).clip(CircleShape).background(if (now) K.colors.brand else Color(0xFFC9C9CE)))
    Column {
        T(title, b(15, W6))
        if (!sub.isNullOrEmpty()) T(sub, b(13), K.colors.muted)
    }
}
