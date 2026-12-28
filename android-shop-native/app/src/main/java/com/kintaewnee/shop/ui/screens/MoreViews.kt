package com.kintaewnee.shop.ui.screens

import android.net.Uri
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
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
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import com.kintaewnee.shop.App
import com.kintaewnee.shop.api.Api
import com.kintaewnee.shop.api.DeliveriesResponse
import com.kintaewnee.shop.api.DisputeResponse
import com.kintaewnee.shop.api.NotificationsResponse
import com.kintaewnee.shop.api.PaybackResponse
import com.kintaewnee.shop.api.ProblemsResponse
import com.kintaewnee.shop.api.RefundsResponse
import com.kintaewnee.shop.api.ReportResponse
import com.kintaewnee.shop.api.ReviewsResponse
import com.kintaewnee.shop.api.ShopRefund
import com.kintaewnee.shop.auth.quiet
import com.kintaewnee.shop.launchApp
import com.kintaewnee.shop.store.Chime
import com.kintaewnee.shop.store.Feedback
import com.kintaewnee.shop.store.ImageEncoder
import com.kintaewnee.shop.store.Toast
import com.kintaewnee.shop.ui.BKK
import com.kintaewnee.shop.ui.Labels
import com.kintaewnee.shop.ui.Route
import com.kintaewnee.shop.ui.baht
import com.kintaewnee.shop.ui.components.Ask
import com.kintaewnee.shop.ui.components.AskDialog
import com.kintaewnee.shop.ui.components.Card
import com.kintaewnee.shop.ui.components.EmptyNote
import com.kintaewnee.shop.ui.components.ErrorBanner
import com.kintaewnee.shop.ui.components.Hint
import com.kintaewnee.shop.ui.components.Input
import com.kintaewnee.shop.ui.components.KV
import com.kintaewnee.shop.ui.components.LazyPage
import com.kintaewnee.shop.ui.components.Line
import com.kintaewnee.shop.ui.components.LoadingOrError
import com.kintaewnee.shop.ui.components.LocalScreen
import com.kintaewnee.shop.ui.components.NoteBox
import com.kintaewnee.shop.ui.components.Page
import com.kintaewnee.shop.ui.components.PhoneTitle
import com.kintaewnee.shop.ui.components.Pill
import com.kintaewnee.shop.ui.components.PrimaryButton
import com.kintaewnee.shop.ui.components.SecondaryButton
import com.kintaewnee.shop.ui.components.Section
import com.kintaewnee.shop.ui.components.Segments
import com.kintaewnee.shop.ui.components.Stars
import com.kintaewnee.shop.ui.components.StatBox
import com.kintaewnee.shop.ui.components.SwitchRow
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.Tone
import com.kintaewnee.shop.ui.components.card
import com.kintaewnee.shop.ui.components.colors
import com.kintaewnee.shop.ui.components.grid
import com.kintaewnee.shop.ui.components.rememberColumns
import com.kintaewnee.shop.ui.components.rememberLoader
import com.kintaewnee.shop.ui.components.rememberPhotoPicker
import com.kintaewnee.shop.ui.dayShort
import com.kintaewnee.shop.ui.nowSec
import com.kintaewnee.shop.ui.num
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.KType
import com.kintaewnee.shop.ui.theme.semibold
import java.util.Locale
import kotlinx.coroutines.delay

// แท็บเพิ่มเติม และหน้าอ่านข้อมูล: แจ้งเตือน คืนเงิน ปัญหา รีวิว ยอดโอนคืน รายงาน งานส่ง

/** เสียงเตือนและหน้าจอของเครื่องนี้ */
@Composable
fun SoundCard() = Section("เสียงและหน้าจอ") {
    SwitchRow("เสียงเตือน", Feedback.sound, "ออเดอร์ใหม่ ออเดอร์รอเกิน 5 นาที แชทใหม่ และเสียงสั้นตอนกดปุ่ม (ต้องเปิดแอปอยู่)") { Feedback.updateSound(it) }
    SecondaryButton("ลองฟังเสียง", full = false, height = 38.dp) { Chime.play(Chime.Name.NewOrder, force = true) }
    Line()
    SwitchRow("ไม่ให้หน้าจอดับ", Feedback.awake, "ใช้ตอนวางเครื่องไว้หน้าร้าน") { Feedback.updateAwake(it) }
}

/** พนักงาน: ร้านและบทบาทที่ใช้อยู่ + ออกจากร้าน */
@Composable
fun LeaveCard() {
    val store = App.store
    var ask by remember { mutableStateOf<Ask?>(null) }
    Card {
        T(store.shop?.name.orEmpty(), KType.headline)
        Hint("คุณเป็น${store.role.title} · เงิน พร้อมเพย์ Token รายงาน และการแก้เมนูเป็นของเจ้าของร้าน")
        SecondaryButton("ออกจากร้าน", danger = true) {
            ask = Ask("ออกจากร้าน ${store.shop?.name.orEmpty()}?", "ต้องขอรหัสเชิญใหม่จากเจ้าของร้านถ้าจะกลับมา", "ออกจากร้าน", cancel = "อยู่ต่อ") {
                launchApp {
                    Api.run("POST", "/staff/leave")
                    store.reset()
                    App.session.reload()
                    store.load()
                }
            }
        }
    }
    AskDialog(ask) { ask = null }
}

/** root = แท็บแจ้งเตือนบนมือถือ (หัวใหญ่แบบแท็บอื่น) */
@Composable
fun NotificationsPage(root: Boolean = false) {
    val list = rememberLoader<NotificationsResponse>("/notifications?lang=th")
    val d = list.data
    LaunchedEffect(d) {
        if (d?.notifications?.any { !it.read } == true) {
            quiet { Api.run("POST", "/notifications/read") }
            App.store.alertsSeen()
            App.session.refreshUnread()
        }
    }
    // มีเรื่องใหม่เข้ามาระหว่างเปิดหน้านี้ค้างไว้
    LaunchedEffect(App.store.alertsUnread) { if ((App.store.alertsUnread ?: 0) > 0 && d != null) list.load() }
    val columns = rememberColumns()
    LazyPage("แจ้งเตือนของร้าน", refresh = { list.load() }, gap = 8.dp, header = if (root) ({ PhoneTitle("แจ้งเตือน") }) else null) {
        if (d == null) return@LazyPage item { LoadingOrError(list.error) { list.load() } }
        if (d.notifications.isEmpty()) item { EmptyNote("ยังไม่มีแจ้งเตือน") }
        grid(d.notifications, columns, { it.id }, "noti", 8.dp) { n, m ->
            Row(m.tap(n.url != null) { n.url?.let { App.router.open(it) } }.card(), Arrangement.spacedBy(10.dp)) {
                Box(Modifier.padding(top = 8.dp).size(8.dp).clip(CircleShape).background(if (n.read) Color.Transparent else K.colors.brand))
                Column(Modifier.weight(1f), Arrangement.spacedBy(3.dp)) {
                    T(n.title, if (n.read) KType.body else KType.body.semibold())
                    if (!n.body.isNullOrEmpty()) T(n.body, KType.subheadline, K.colors.muted)
                    T(if (BKK.isToday(n.createdAt)) BKK.time(n.createdAt) else BKK.dayTime(n.createdAt), KType.caption, K.colors.muted)
                }
            }
        }
        item { Hint("เก็บย้อนหลัง ${d.days ?: 7} วัน") }
    }
}

// ---------- คืนเงิน ----------

private fun refundPill(s: String): Pair<String, Tone> = when (s) {
    "awaiting_info" -> "รอลูกค้าส่งข้อมูลบัญชี" to Tone.Gray
    "awaiting_transfer" -> "ต้องโอนคืน" to Tone.Brand
    "sent" -> "โอนแล้ว · รอลูกค้ายืนยัน" to Tone.Warn
    "done" -> "คืนเงินแล้ว" to Tone.Ok
    else -> "ลูกค้าแจ้งยังไม่ได้รับ · แอดมินตรวจ" to Tone.Bad
}

@Composable
fun RefundsPage() {
    val refunds = rememberLoader<RefundsResponse>("/shop/refunds")
    val now = rememberNow()
    Page("คืนเงินลูกค้า", refresh = { refunds.load() }) {
        val list = refunds.data?.refunds ?: return@Page LoadingOrError(refunds.error) { refunds.load() }
        ErrorBanner(refunds.error)
        val active = list.filter { it.status == "awaiting_transfer" }
        val rest = list.filter { it.status != "awaiting_transfer" }
        active.forEach { r ->
            DueRefund(r, now, refunds.busy) { uri ->
                refunds.go(done = { Toast.show("ส่งสลิปแล้ว รอลูกค้ายืนยัน") }) { Api.upload("/shop/refunds/${r.id}/slip", ImageEncoder.slip(App.context, uri)) }
            }
        }
        if (active.isEmpty()) EmptyNote("ไม่มีรายการที่ต้องโอนคืนตอนนี้")
        rest.filter { it.status == "disputed" }.forEach { DisputeCard(it) }
        if (rest.isNotEmpty()) Section("รายการอื่น") {
            rest.forEachIndexed { i, r ->
                if (i > 0) Line()
                Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
                    T("#${r.code} · ${baht(r.amount)}", KType.subheadline.semibold(), modifier = Modifier.weight(1f))
                    refundPill(r.status).let { (t, tone) -> Pill(t, tone) }
                }
                if (!r.reason.isNullOrEmpty()) Hint(r.reason)
            }
        }
    }
}

@Composable
private fun DueRefund(r: ShopRefund, now: Long, busy: Boolean, onSlip: (android.net.Uri) -> Unit) = Card {
    val context = LocalContext.current
    val pick = rememberPhotoPicker(onSlip)
    val bank = r.channel == "bank"
    Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp)) {
        T("#${r.code} · ต้องโอนคืน ${baht(r.amount)}", KType.headline, modifier = Modifier.weight(1f))
        r.deadlineAt?.let { d ->
            val s = d - now
            T(if (s <= 0) "เลยกำหนดแล้ว" else "เหลือ ${s / 3600} ชม. ${(s % 3600) / 60} นาที", KType.footnote.semibold(), K.colors.bad)
        }
    }
    if (!r.reason.isNullOrEmpty()) T("เหตุผล: ${r.reason}", KType.subheadline)
    Column(Modifier.clip(RoundedCornerShape(12.dp)).background(K.colors.bgSoft).padding(12.dp), Arrangement.spacedBy(8.dp)) {
        KV("ช่องทาง", if (bank) "บัญชี ${r.bank.orEmpty()}" else "พร้อมเพย์")
        KV(if (bank) "เลขบัญชี" else "เบอร์/เลขพร้อมเพย์", r.accountNo ?: "-")
        KV("ชื่อบัญชี", r.accountName ?: "-")
    }
    Hint("ข้อมูลนี้จะถูกลบเมื่อลูกค้ายืนยันว่าได้รับเงินแล้ว")
    PrimaryButton(if (busy) "กำลังส่ง…" else "แนบสลิปโอนคืน", enabled = !busy, height = 48.dp, onClick = pick)
    SecondaryButton(if (bank) "คัดลอกเลขบัญชี" else "คัดลอกเบอร์พร้อมเพย์") { context.copyText(r.accountNo.orEmpty()) }
}

/** ข้อพิพาทเรื่องเงิน: เจ้าของสลิปกดยินยอมให้แอดมินดูสลิปเฉพาะเรื่องนี้ */
@Composable
fun DisputeCard(r: ShopRefund) {
    val info = rememberLoader<DisputeResponse>("/orders/${r.orderId}/dispute")
    var ask by remember { mutableStateOf<Ask?>(null) }
    val d = info.data?.dispute ?: return
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(K.colors.warnBg).padding(14.dp), Arrangement.spacedBy(8.dp)) {
        T("#${r.code} · ${if (d.kind == "payment_not_received") "ร้านแจ้งว่าไม่ได้รับเงิน" else "ลูกค้าแจ้งว่ายังไม่ได้เงินคืน"}", KType.subheadline.semibold(), K.colors.warn)
        T("แอดมินกำลังตรวจเรื่องนี้ แอดมินมองไม่เห็นข้อมูลเงินของคุณ เว้นแต่คุณยินยอมให้ดูสลิปของออเดอร์นี้เท่านั้น", KType.subheadline)
        if (d.slipShared) T("✓ ยินยอมให้แอดมินดูสลิปแล้ว (หมดสิทธิ์ดูเมื่อปิดเรื่อง)", KType.subheadline, K.colors.ok)
        else if (d.canShare) SecondaryButton("ยินยอมให้แอดมินดูสลิป", enabled = !info.busy) {
            ask = Ask("ให้แอดมินดูสลิปของออเดอร์นี้เพื่อตัดสินเรื่องนี้?", null, "ยินยอม", danger = false) { info.go { Api.run("POST", "/orders/${r.orderId}/dispute/share-slip") } }
        }
        ErrorBanner(info.error)
    }
    AskDialog(ask) { ask = null }
}

// ---------- ปัญหา รีวิว ยอดโอนคืน ----------

@Composable
fun ProblemsPage() {
    val list = rememberLoader<ProblemsResponse>("/shop/problems")
    Page("ลูกค้าแจ้งปัญหา", refresh = { list.load() }) {
        Hint("ตอบลูกค้าในแชทออเดอร์ภายใน 24 ชม. ถ้าร้านไม่ตอบ ทีมงานจะรับเรื่องต่อ")
        val ps = list.data?.problems ?: return@Page LoadingOrError(list.error) { list.load() }
        if (ps.isEmpty()) EmptyNote("ยังไม่มีลูกค้าแจ้งปัญหา")
        ps.forEach { p ->
            Card(gap = 8.dp) {
                Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp)) {
                    T("#${p.code} · ${p.categoryText.orEmpty()}", KType.headline, modifier = Modifier.weight(1f))
                    val (t, tone) = when (p.status) {
                        "open" -> "รอร้านตอบ" to Tone.Brand
                        "escalated" -> "ทีมงานรับเรื่องแล้ว" to Tone.Bad
                        "following" -> "ทีมงานกำลังติดตาม" to Tone.Warn
                        else -> "ปิดแล้ว" to Tone.Gray
                    }
                    Pill(t, tone)
                }
                if (!p.body.isNullOrEmpty()) T("\"${p.body}\"", KType.subheadline)
                val left = maxOf(0, (p.createdAt + 86400 - nowSec() + 3599) / 3600)
                Hint(BKK.dayTime(p.createdAt) + if (p.status == "open" && p.shopRepliedAt == null) " · เหลือ $left ชม. ก่อนทีมงานรับเรื่อง" else "")
                if (p.status != "closed") PrimaryButton("ตอบในแชท", height = 44.dp) { App.router.push(Route.Chat(p.orderId)) }
            }
        }
    }
}

@Composable
fun ReviewsPage() {
    val list = rememberLoader<ReviewsResponse>("/shop/reviews")
    val draft = remember { mutableStateMapOf<String, String>() }
    val d = list.data
    val columns = rememberColumns()
    LazyPage("รีวิวจากลูกค้า", refresh = { list.load() }) {
        if (d == null) return@LazyPage item { LoadingOrError(list.error) { list.load() } }
        if (d.rating != null) item("sum") {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                T(String.format(Locale.US, "%.1f", d.rating), KType.title)
                Stars(d.rating, 22.dp)
                Hint("${d.ratingCount ?: 0} รีวิว")
            }
        }
        if (list.error != null) item("error") { ErrorBanner(list.error) }
        if (d.reviews.isEmpty()) item("empty") { EmptyNote("ยังไม่มีรีวิว ลูกค้ารีวิวได้หลังได้รับอาหาร") }
        grid(d.reviews, columns, { it.orderId }, "review") { r, m ->
            Card(m, gap = 8.dp) {
                Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
                    Stars(r.rating.toDouble())
                    T("${r.name ?: "ลูกค้า"} · #${r.code.orEmpty()} · ${BKK.day(r.createdAt)}", KType.caption, K.colors.muted, Modifier.weight(1f), TextAlign.End, 1)
                }
                ReviewTags(r.tagLabels)
                if (!r.body.isNullOrEmpty()) T(r.body, KType.body) else if (r.tagLabels.isEmpty()) Hint("ไม่มีข้อความ")
                if (!r.reply.isNullOrEmpty()) NoteBox("ร้านตอบ: ${r.reply}")
                else if (d.canReply != false) Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.Bottom) {
                    val text = draft[r.orderId].orEmpty()
                    Input("ตอบลูกค้า", text, { draft[r.orderId] = it.take(300) }, Modifier.weight(1f), "ตอบลูกค้า (ทุกคนเห็น)", multiline = true)
                    SecondaryButton("ตอบ", full = false, enabled = !list.busy && text.isNotBlank()) {
                        list.go(done = { draft.remove(r.orderId) }) { Api.run("POST", "/shop/reviews/${r.orderId}/reply", mapOf("reply" to text.trim())) }
                    }
                }
                TeamReply(r.teamReply)
                ReviewFlag(r.orderId, r.name ?: "ลูกค้า")
            }
        }
        item("note") { Hint("ลูกค้ารีวิวได้หลังได้รับอาหาร ภายใน 7 วัน · 1 ออเดอร์ 1 รีวิว · ร้านตอบได้ 1 ครั้ง") }
    }
}

@Composable
fun PaybackPage() {
    val info = rememberLoader<PaybackResponse>("/shop/payback")
    Page("ยอดโอนคืนจากแอป", refresh = { info.load() }) {
        Hint("ลูกค้าใช้โค้ดของกินแถวนี้ (ชวนเพื่อน หรือโค้ดจากแอป) ร้านรับเงินน้อยลงเท่าส่วนลด เราโอนส่วนนี้คืนเข้าพร้อมเพย์ร้านทุกวัน 11:00")
        val d = info.data ?: return@Page LoadingOrError(info.error) { info.load() }
        Card {
            Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                T("รอบ ${BKK.day(d.nextRoundAt)} 11:00", KType.subheadline, K.colors.muted)
                T(baht(d.dueAmount), KType.title2)
            }
            if (d.todayAmount > 0) Hint("ของวันนี้ ${baht(d.todayAmount)} จะโอนในรอบถัดไป")
            if (d.orders.isEmpty()) Hint("ยังไม่มีออเดอร์ที่ใช้โค้ดของแอป")
            d.orders.forEach { o -> KV("#${o.code} · ${if (o.isInvite) "ชวนเพื่อน" else o.discountCode ?: "โค้ดจากแอป"} · ${BKK.dayTime(o.createdAt)}", baht(o.platformDiscount)) }
        }
        Hint("โค้ดที่ร้านสร้างเองไม่อยู่ในยอดนี้ ร้านออกส่วนลดเอง")
        Section("โอนแล้ว") {
            if (d.history.isEmpty()) Hint("ยังไม่มีการโอนคืน")
            d.history.forEach { h ->
                KV(BKK.dayTime(h.paidAt), "${baht(h.amount)} (${h.orderCount} ออเดอร์)")
                if (!h.slipRef.isNullOrEmpty()) Hint("เลขอ้างอิง ${h.slipRef}")
            }
        }
    }
}

// ---------- รายงาน ----------

private class SaleRow(val id: String, val orders: Int, val revenue: Int)

private fun saleLabel(d: String): String = BKK.sec(if (d.length == 7) "$d-01" else d)?.let { BKK.text(it, if (d.length == 7) "MMM yyyy" else "d MMM") } ?: d

@Composable
fun ReportPage() {
    val report = rememberLoader<ReportResponse>("/shop/report")
    var period by rememberSaveable { mutableStateOf("today") }
    var list by rememberSaveable { mutableStateOf("day") }
    Page("รายงานยอดขาย", refresh = { report.load() }) {
        val r = report.data ?: return@Page LoadingOrError(report.error) { report.load() }
        // เติมวันที่ไม่มีออเดอร์ให้เป็น 0 (30 วันล่าสุด)
        val days = remember(r) {
            val hit = r.days.associateBy { it.d }
            (29 downTo 0).map { i -> BKK.addDays(r.today, -i).let { d -> SaleRow(d, hit[d]?.orders ?: 0, hit[d]?.revenue ?: 0) } }
        }
        val week = days.takeLast(7)
        val month = r.months.firstOrNull { it.m == r.month }
        val picked = if (period == "today") days.takeLast(1) else week
        val revenue = if (period == "month") month?.revenue ?: 0 else picked.sumOf { it.revenue }
        val orders = if (period == "month") month?.orders ?: 0 else picked.sumOf { it.orders }
        Segments(listOf("today" to "วันนี้", "week" to "7 วัน", "month" to "เดือนนี้"), period) { period = it }
        val stats = listOf<@Composable (Modifier) -> Unit>(
            { StatBox("ยอดขาย", baht(revenue), hot = true, modifier = it) },
            { StatBox("ออเดอร์", num(orders), modifier = it) },
            { StatBox("เฉลี่ยต่อออเดอร์", if (orders > 0) baht(revenue / orders) else "–", modifier = it) },
            { m -> if (period == "today" && r.rejectedToday != null) StatBox("ยกเลิก/ปฏิเสธ (วันนี้)", num(r.rejectedToday), modifier = m) else StatBox("ยกเลิก/ปฏิเสธ (เดือนนี้)", num(r.rejectedThisMonth), modifier = m) },
        )
        stats.chunked(if (LocalScreen.current.pane >= 660.dp) 4 else 2).forEach { row ->
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) { row.forEach { it(Modifier.weight(1f)) } }
        }
        if (period == "today" && r.hoursToday != null) Section("ยอดวันนี้รายชั่วโมง") {
            if (r.hours.isEmpty()) Hint("วันนี้ยังไม่มีออเดอร์สำเร็จ") else HourBars(r.hours)
        }
        Section("ยอดรายวัน 7 วันล่าสุด") {
            val top = maxOf(1, week.maxOf { it.revenue })
            Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Alignment.Bottom) {
                week.forEach { d ->
                    Column(Modifier.weight(1f).clearAndSetSemantics { contentDescription = "${saleLabel(d.id)} ${baht(d.revenue)} ${d.orders} ออเดอร์" }, Arrangement.spacedBy(4.dp), Alignment.CenterHorizontally) {
                        T(if (d.revenue > 0) num(d.revenue / 100) else " ", KType.caption2, K.colors.muted, maxLines = 1)
                        Box(Modifier.fillMaxWidth().height(maxOf(3f, 110f * d.revenue / top).dp).clip(RoundedCornerShape(6.dp)).background(if (d.id == r.today) K.colors.brand else K.colors.brand.copy(alpha = 0.35f)))
                        T(BKK.sec(d.id)?.let { dayShort[BKK.clock(it).first] }.orEmpty(), KType.caption, K.colors.muted)
                    }
                }
            }
            Hint("นับเฉพาะออเดอร์สำเร็จ · เวลาไทย")
        }
        val today = if (period == "today") r.topToday else null
        val topItems = today ?: r.topItems
        Section(if (today != null) "เมนูขายดีวันนี้" else "เมนูขายดีเดือนนี้") {
            if (topItems.isEmpty()) Hint(if (today != null) "วันนี้ยังไม่มีออเดอร์สำเร็จ" else "ยังไม่มีข้อมูล")
            topItems.forEachIndexed { i, t -> KV("${i + 1}. ${t.name}", "${num(t.qty)} จาน · ${baht(t.revenue)}") }
        }
        Section("วิธีรับอาหาร (เดือนนี้)") {
            if (r.methods.isEmpty()) Hint("ยังไม่มีข้อมูล")
            r.methods.forEach { KV(Labels.method(it.method), "${num(it.orders)} ออเดอร์") }
        }
        Section(if (list == "day") "ยอดขาย 30 วันล่าสุด" else "ยอดขายรายเดือน") {
            Segments(listOf("day" to "รายวัน", "month" to "รายเดือน"), list) { list = it }
            val rows = (if (list == "day") days else r.months.map { SaleRow(it.m, it.orders, it.revenue) }.sortedBy { it.id }).asReversed().filter { it.orders > 0 }
            if (rows.isEmpty()) Hint("ยังไม่มีออเดอร์สำเร็จ")
            rows.forEach { KV(saleLabel(it.id), "${num(it.orders)} ออเดอร์ · ${baht(it.revenue)}") }
        }
    }
}

// ---------- งานส่ง (พนักงานส่ง) ----------

@Composable
fun DeliveriesView() {
    val list = rememberLoader<DeliveriesResponse>("/shop/deliveries")
    val owner = LocalLifecycleOwner.current
    var seen by remember { mutableStateOf<Set<String>?>(null) }
    LaunchedEffect(owner) {
        owner.repeatOnLifecycle(Lifecycle.State.STARTED) {
            while (true) {
                delay(10_000)
                list.load()
                if (list.error == null) App.store.connected()
            }
        }
    }
    OnShopLive { list.load() }
    val jobs = list.data?.jobs
    LaunchedEffect(jobs) {
        val ids = jobs?.filter { it.active }?.map { it.id }?.toSet() ?: return@LaunchedEffect
        App.store.show(jobs)
        list.data?.onDuty?.let { App.store.duty(it, App.store.dutyStamp) }
        seen?.let { old ->
            if ((ids - old).isNotEmpty()) {
                Chime.play(Chime.Name.NewOrder)
                Feedback.warning()
                Toast.show("มีงานส่งใหม่")
            }
        }
        seen = ids
    }
    if (LocalScreen.current.wide) WideJobs(list) else PhoneJobs(list)
}

