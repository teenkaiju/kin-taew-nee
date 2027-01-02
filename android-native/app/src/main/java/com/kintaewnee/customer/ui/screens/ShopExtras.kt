package com.kintaewnee.customer.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.outlined.StarOutline
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.kintaewnee.customer.api.Api
import com.kintaewnee.customer.api.ClosureNotice
import com.kintaewnee.customer.api.Hours
import com.kintaewnee.customer.api.Review
import com.kintaewnee.customer.api.ReviewsResponse
import com.kintaewnee.customer.api.ShopDetail
import com.kintaewnee.customer.ui.components.Card
import com.kintaewnee.customer.ui.components.Loading
import com.kintaewnee.customer.ui.components.NoteBox
import com.kintaewnee.customer.ui.components.P
import com.kintaewnee.customer.ui.components.Tone
import com.kintaewnee.customer.ui.components.tuck
import com.kintaewnee.customer.ui.nowSec
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType
import com.kintaewnee.customer.ui.theme.semibold
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.heightIn
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.TextButton
import androidx.compose.runtime.rememberCoroutineScope
import com.kintaewnee.customer.AppState
import com.kintaewnee.customer.api.PartClosure
import com.kintaewnee.customer.ui.LocalNav
import com.kintaewnee.customer.ui.Routes

// เวลาเปิดร้าน วันหยุด โหมดยุ่ง รีวิว (เหมือน ShopPage บนเว็บ + shared/hours.ts, shared/closures.ts)

val DAY_TH = listOf("อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์")
private val TH = Locale("th", "TH")

fun fmtMinute(m: Int): String = String.format(Locale.US, "%02d:%02d", m / 60, m % 60)
fun slotsText(slots: List<List<Int>>): String = slots.filter { it.size == 2 }.joinToString(", ") { "${fmtMinute(it[0])}–${fmtMinute(it[1])}" }

/** วันในสัปดาห์ (0 = อาทิตย์) และนาทีของวัน ตามเวลาไทย */
fun bkkClock(sec: Long): Pair<Int, Int> {
    val s = sec + 7 * 3600
    val day = ((Math.floorDiv(s, 86400L) + 4) % 7).toInt() // 1970-01-01 = พฤหัสบดี
    val minute = ((s % 86400) / 60).toInt()
    return day to minute
}

fun currentSlot(h: Hours, sec: Long): List<Int>? {
    val (day, minute) = bkkClock(sec)
    return h.days.getOrNull(day)?.firstOrNull { it.size == 2 && minute >= it[0] && minute < it[1] }
}

/** "24–26 ธ.ค." / "1 ม.ค." */
fun closureText(from: String, to: String): String {
    val parse = SimpleDateFormat("yyyy-MM-dd", Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC") }
    fun d(s: String, month: Boolean): String {
        val date = runCatching { parse.parse(s) }.getOrNull() ?: return s
        return SimpleDateFormat(if (month) "d MMM" else "d", TH).apply { timeZone = TimeZone.getTimeZone("UTC") }.format(date)
    }
    if (from == to) return d(from, true)
    return "${d(from, from.take(7) != to.take(7))}–${d(to, true)}"
}

/** บรรทัดสถานะร้าน: "เปิดอยู่ · ปิด 20:00" หรือ "ปิดอยู่ · วันนี้ 10:00–14:00" */
fun openLine(shop: ShopDetail.Shop): String {
    val h = shop.hours
    if (shop.isOpen) {
        val slot = if (h?.auto == true) currentSlot(h, nowSec()) else null
        return if (slot != null) "เปิดอยู่ · ปิด ${fmtMinute(slot[1] % 1440)}" else "เปิดอยู่"
    }
    if (h?.auto != true) return "ปิดอยู่ · สั่งไม่ได้ตอนนี้"
    val today = slotsText(h.days.getOrNull(bkkClock(nowSec()).first).orEmpty())
    return "ปิดอยู่ · " + if (today.isNotEmpty()) "วันนี้ $today" else "วันนี้ร้านหยุด"
}

/** สถานะร้านบนหน้าร้าน: วันหยุด · เปิด/ปิด · พักการส่ง · ร้านยุ่ง */
@Composable
fun ShopStatusExtras(shop: ShopDetail.Shop) {
    val c = K.colors
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        shop.closure?.let { ClosureBox(it) }
        if (shop.closure?.now != true) shop.closurePart?.let { PartClosureBox(it) }
        Text(openLine(shop), style = KType.subheadline, color = if (shop.isOpen) c.ok else c.bad)
        val busy = shop.busy
        if (shop.isOpen && busy?.deliveryOffered == true && busy.deliveryPausedUntil != null) {
            NoteBox("ร้านพักการส่งชั่วคราวถึง ${fmtMinute(bkkClock(busy.deliveryPausedUntil).second)} · รับที่ร้านหรือกินที่ร้านได้ตามปกติ", Tone.Warn)
        }
        if (shop.isOpen && (busy?.extraMin ?: 0) > 0) {
            Text("ร้านยุ่งอยู่ อาจช้ากว่าปกติ", style = KType.footnote, color = c.muted)
        }
    }
}

/** หยุดบางช่วงหรือบางบริการ: "ตอนนี้ งดร้านส่ง 12:00–14:00" */
@Composable
fun PartClosureBox(cl: PartClosure) {
    val c = K.colors
    val time = cl.at?.takeIf { it.size == 2 }?.let { "${fmtMinute(it[0])}–${fmtMinute(it[1])}" }
    val names = cl.only?.let { only -> listOf("pickup" to "รับที่ร้าน", "delivery" to "ร้านส่ง", "dinein" to "กินที่ร้าน").filter { it.first in only }.joinToString(", ") { it.second } }
    val what = if (names == null) "ร้านหยุด ${time.orEmpty()}" else "งด$names ${time ?: "ทั้งวัน"}"
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(c.warnBg).padding(12.dp), Arrangement.spacedBy(2.dp)) {
        Text("${if (cl.now) "ตอนนี้" else closureText(cl.from, cl.to)} $what", style = KType.subheadline.semibold(), color = c.warn)
        if (!cl.note.isNullOrBlank()) Text(cl.note, style = KType.footnote, color = c.ink)
    }
}

@Composable
fun ClosureBox(cl: ClosureNotice) {
    val c = K.colors
    Column(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(c.warnBg).padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(2.dp),
    ) {
        Text(if (cl.now) "วันนี้ร้านหยุด" else "ร้านจะหยุด ${closureText(cl.from, cl.to)}", style = KType.subheadline.semibold(), color = c.warn)
        val parts = buildList {
            if (cl.now && cl.from != cl.to) add("หยุด ${closureText(cl.from, cl.to)}")
            if (!cl.note.isNullOrBlank()) add(cl.note)
            if (cl.reopen.isNotEmpty()) add("เปิดอีกครั้ง ${closureText(cl.reopen, cl.reopen)}")
        }
        if (parts.isNotEmpty()) Text(parts.joinToString(" · "), style = KType.footnote, color = c.ink)
    }
}

/** ตารางเวลาเปิดร้าน จันทร์ → อาทิตย์ */
@Composable
fun HoursTable(h: Hours) {
    val c = K.colors
    Card {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text("เวลาเปิดร้าน", style = KType.headline, color = c.ink)
            for (d in listOf(1, 2, 3, 4, 5, 6, 0)) {
                val txt = slotsText(h.days.getOrNull(d).orEmpty())
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text(DAY_TH[d], style = KType.subheadline, color = c.ink)
                    Text(txt.ifEmpty { "หยุด" }, style = KType.subheadline, color = if (txt.isEmpty()) c.muted else c.ink)
                }
            }
        }
    }
}

@Composable
fun Stars(value: Double, size: Int = 14) {
    Row(horizontalArrangement = Arrangement.spacedBy(1.dp)) {
        for (i in 1..5) Icon(
            if (i <= Math.round(value)) Icons.Filled.Star else Icons.Outlined.StarOutline, null,
            tint = Color(0xFFF59E0B), modifier = Modifier.size(size.dp),
        )
    }
}

private val REPORT_REASONS = listOf("ข้อความหยาบคายหรือคุกคาม", "สแปมหรือโฆษณา", "มีข้อมูลส่วนตัว", "อื่น ๆ")

/** แจ้งรีวิวหรือคำตอบของร้านที่ไม่เหมาะสม (POST /reviews/:id/report · ต้องเข้าสู่ระบบ) */
@Composable
private fun ReviewReport(id: String, hasReply: Boolean) {
    val c = K.colors
    val nav = LocalNav.current
    val me by AppState.session.me.collectAsState()
    var note by remember(id) { mutableStateOf<String?>(null) }
    // null = ปิด · "" = เลือกว่าแจ้งข้อความไหน · review/reply = เลือกเหตุผล
    var part by remember(id) { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    if (note != null) Text(note.orEmpty(), style = KType.footnote, color = c.muted, modifier = Modifier.padding(vertical = 12.dp))
    else Box(Modifier.tuck(6.dp).heightIn(min = 48.dp).clickable { if (me?.user == null) nav.navigate(Routes.LOGIN) else part = if (hasReply) "" else "review" }, Alignment.CenterStart) {
        Text("แจ้งรีวิวนี้", style = KType.footnote, color = c.muted)
    }
    val p = part ?: return
    AlertDialog(
        onDismissRequest = { part = null }, containerColor = c.surface,
        title = { Text(if (p.isEmpty()) "แจ้งข้อความไหน" else "แจ้งเพราะอะไร", style = KType.headline, color = c.ink) },
        text = {
            Column {
                if (p.isEmpty()) listOf("review" to "รีวิวของลูกค้า", "reply" to "คำตอบของร้าน").forEach { (k, t) -> ReportLine(t) { part = k } }
                else {
                    Text("ทีมงานตรวจก่อนซ่อน คนที่เขียนไม่รู้ว่าใครแจ้ง", style = KType.footnote, color = c.muted)
                    REPORT_REASONS.forEach { r ->
                        ReportLine(r) {
                            part = null
                            scope.launch {
                                note = try { Api.postUnit("/reviews/$id/report", mapOf("reason" to r, "part" to p)); "ส่งแล้ว ทีมงานจะตรวจ" } catch (e: Exception) { e.message ?: "ส่งไม่สำเร็จ" }
                            }
                        }
                    }
                }
            }
        },
        confirmButton = { TextButton({ part = null }) { Text("ยกเลิก", color = c.ink, style = KType.callout) } },
    )
}

@Composable
private fun ReportLine(text: String, onClick: () -> Unit) =
    Box(Modifier.fillMaxWidth().heightIn(min = 48.dp).clickable(onClick = onClick), Alignment.CenterStart) { Text(text, style = KType.body, color = K.colors.ink) }

/** วันที่รีวิว: เดือนนี้บอกวันที่ นอกนั้นบอกว่ากี่วัน กี่เดือน หรือกี่ปีที่แล้ว */
fun reviewDate(sec: Long, now: Long = nowSec()): String {
    val zone = java.time.ZoneId.of("Asia/Bangkok")
    fun day(s: Long) = java.time.Instant.ofEpochSecond(s).atZone(zone).toLocalDate()
    val d = day(sec)
    val today = day(now)
    if (d.year == today.year && d.month == today.month) return SimpleDateFormat("d MMM", TH).apply { timeZone = TimeZone.getTimeZone("Asia/Bangkok") }.format(Date(sec * 1000))
    val days = java.time.temporal.ChronoUnit.DAYS.between(d, today).coerceAtLeast(1)
    return if (days < 30) "$days วันที่แล้ว" else if (days < 365) "${days / 30} เดือนที่แล้ว" else "${days / 365} ปีที่แล้ว"
}

/** รีวิว 1 อัน: ดาว ชื่อ (เซิร์ฟเวอร์ย่อมาแล้ว) วันที่ ป้าย ข้อความ คำตอบ */
@Composable
fun ReviewItem(r: Review) {
    val c = K.colors
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
            Box(Modifier.semantics { contentDescription = "${r.rating} ดาว" }) { Stars(r.rating.toDouble(), 16) }
            Text("${r.name} · ${reviewDate(r.createdAt)}", style = KType.footnote, color = c.muted, textAlign = TextAlign.End, modifier = Modifier.weight(1f))
        }
        ReviewTagLine(r.tags)
        if (!r.body.isNullOrBlank()) Text(r.body, style = KType.callout, color = c.ink)
        listOf("ร้านตอบ" to r.reply, "ทีมงานกินแถวนี้ตอบ" to r.teamReply).forEach { (who, text) ->
            if (!text.isNullOrBlank()) Text("$who: $text", style = KType.footnote, color = c.ink, modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(P.tile).padding(horizontal = 12.dp, vertical = 8.dp))
        }
        r.id?.let { ReviewReport(it, !r.reply.isNullOrBlank()) }
    }
}

/** รีวิวของร้าน + คำตอบจากร้าน (จอกว้าง) */
@Composable
fun ReviewsSection(shopId: String, count: Int) {
    val c = K.colors
    var list by remember { mutableStateOf<List<Review>?>(null) }
    LaunchedEffect(shopId, count) {
        if (count > 0) list = runCatching { Api.get<ReviewsResponse>("/shops/$shopId/reviews").reviews }.getOrDefault(emptyList())
    }
    if (count <= 0) return
    Card {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text("รีวิว ($count)", style = KType.headline, color = c.ink)
            val l = list
            if (l == null) Loading() else l.forEachIndexed { i, r ->
                ReviewItem(r)
                if (i < l.lastIndex) HorizontalDivider(color = c.line, thickness = 0.5.dp)
            }
        }
    }
}

/** สั่งอีกครั้ง (หน้าแรก): ออเดอร์ล่าสุดที่สำเร็จ ร้านละ 1 · กดแล้วใส่เมนูเดิมลงตะกร้าแล้วไปหน้ายืนยัน · column = เรียงลงมาในช่องขวาของจอกว้าง */
@Composable
fun OrderAgainRow(userId: String, column: Boolean = false) {
    val c = K.colors
    val wide = com.kintaewnee.customer.ui.components.LocalScreen.current.wide
    val nav = com.kintaewnee.customer.ui.LocalNav.current
    val scope = androidx.compose.runtime.rememberCoroutineScope()
    var list by remember { mutableStateOf(Api.last<com.kintaewnee.customer.api.AgainResponse>("/orders/again")?.orders.orEmpty()) }
    var busy by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(userId) {
        Opening.part { list = runCatching { Api.fetch<com.kintaewnee.customer.api.AgainResponse>("/orders/again").orders }.getOrDefault(list) }
    }
    if (list.isEmpty()) return
    val card: @Composable (com.kintaewnee.customer.api.AgainOrder) -> Unit = { o ->
        Column(
            (if (column) Modifier.fillMaxWidth().height(150.dp) else Modifier.size(width = 220.dp, height = 150.dp)).clip(RoundedCornerShape(16.dp)).background(c.surface).padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Text(o.shop.name, style = KType.subheadline.semibold(), color = c.ink, maxLines = 1)
            Text(o.items.joinToString(" · ") { "${it.name} ×${it.qty}" } + " · " + com.kintaewnee.customer.ui.baht(o.total),
                style = KType.footnote, color = c.muted, maxLines = 2)
            Text(
                if (!o.shop.isOpen) "ปิดอยู่" else com.kintaewnee.customer.api.Queue.text(o.shop.queueCount),
                style = KType.caption, color = if (o.shop.isOpen) c.ok else c.muted,
            )
            androidx.compose.foundation.layout.Spacer(Modifier.weight(1f))
            androidx.compose.material3.TextButton(
                enabled = o.shop.isOpen && busy == null,
                onClick = {
                    busy = o.id
                    scope.launch {
                        // ราคาและตัวเลือกเดิมมาจากรายละเอียดออเดอร์ · เมนูที่หมดหน้ายืนยันจะแจ้งตอนคิดราคา
                        runCatching { Api.get<com.kintaewnee.customer.api.OrderDetail>("/orders/${o.id}") }
                            .onSuccess { d -> reorder(d) { nav.navigate(it) } }
                        busy = null
                    }
                },
            ) { Text(if (busy == o.id) "กำลังใส่ตะกร้า…" else "สั่งเหมือนเดิม", style = KType.subheadline.semibold(), color = if (o.shop.isOpen) c.brand else c.muted) }
        }
    }
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("สั่งอีกครั้ง", style = KType.title3, color = c.ink, modifier = Modifier.padding(horizontal = if (wide) 0.dp else 16.dp))
        if (column) list.take(4).forEach { card(it) } else androidx.compose.foundation.lazy.LazyRow(
            contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = if (wide) 0.dp else 16.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) { items(list.size, key = { list[it].id }) { i -> card(list[i]) } }
    }
}
