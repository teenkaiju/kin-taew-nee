package com.kintaewnee.shop.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowLeft
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.kintaewnee.shop.App
import com.kintaewnee.shop.api.Closure
import com.kintaewnee.shop.launchApp
import com.kintaewnee.shop.store.Feedback
import com.kintaewnee.shop.store.Toast
import com.kintaewnee.shop.ui.BKK
import com.kintaewnee.shop.ui.components.Ask
import com.kintaewnee.shop.ui.components.AskDialog
import com.kintaewnee.shop.ui.components.Card
import com.kintaewnee.shop.ui.components.Chip
import com.kintaewnee.shop.ui.components.Field
import com.kintaewnee.shop.ui.components.Flow
import com.kintaewnee.shop.ui.components.Hint
import com.kintaewnee.shop.ui.components.IconBtn
import com.kintaewnee.shop.ui.components.Page
import com.kintaewnee.shop.ui.components.PrimaryButton
import com.kintaewnee.shop.ui.components.SecondaryButton
import com.kintaewnee.shop.ui.components.Section
import com.kintaewnee.shop.ui.components.SwitchRow
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.TextBtn
import com.kintaewnee.shop.ui.components.box
import com.kintaewnee.shop.ui.dayShort
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.KType
import com.kintaewnee.shop.ui.theme.W7
import com.kintaewnee.shop.ui.theme.b
import com.kintaewnee.shop.ui.theme.medium
import com.kintaewnee.shop.ui.theme.semibold

// วันหยุดร้านแบบปฏิทิน (คู่กับ ios-shop/.../HolidayViews.swift · เว็บ ClosuresPage.tsx MonthGrid.tsx · กฎ shared/closures.ts)

private enum class Off { Day, Time, Method }

private const val LIMIT = 40
private val reasons = listOf("ธุระส่วนตัว", "ไม่สบาย", "วัตถุดิบหมด", "กลับบ้าน", "ปรับปรุงร้าน", "วันหยุดนักขัตฤกษ์")

private class Shortcut(val label: String, val from: String, val to: String)

/** วันนี้ พรุ่งนี้ เสาร์อาทิตย์นี้ และเทศกาลที่ใกล้เข้ามา (ไม่เกิน 60 วัน) */
private fun shortcuts(today: String): List<Shortcut> {
    val dow = BKK.sec(today)?.let { BKK.clock(it).first } ?: 0
    val sat = if (dow == 0) today else BKK.addDays(today, 6 - dow)
    val out = mutableListOf(
        Shortcut("วันนี้", today, today),
        BKK.addDays(today, 1).let { Shortcut("พรุ่งนี้", it, it) },
        Shortcut("เสาร์–อาทิตย์นี้", sat, if (dow == 0) today else BKK.addDays(sat, 1)),
    )
    val year = today.take(4).toIntOrNull() ?: 0
    // cross = จบในปีถัดไป (ปีใหม่)
    for ((label, a, z, cross) in listOf(Festival("ปีใหม่", "12-31", "01-01", 1), Festival("สงกรานต์", "04-13", "04-15", 0))) {
        val y = if ("${year + cross}-$z" >= today) year else year + 1
        val first = "$y-$a"
        if (first <= BKK.addDays(today, 60)) out += Shortcut(label, maxOf(first, today), "${y + cross}-$z")
    }
    return out
}

private data class Festival(val label: String, val from: String, val to: String, val cross: Int)

/** แตะวันเริ่มแล้ววันจบ · ทั้งวัน บางช่วงเวลา หรืองดบางบริการ · หยุดซ้ำทุกสัปดาห์ · เปิดก่อนกำหนด */
@Composable
fun ClosuresPage() {
    val store = App.store
    val shop = store.shop
    val today = BKK.today
    val list = shop?.closures.orEmpty()
    var from by remember { mutableStateOf<String?>(null) }
    var to by remember { mutableStateOf<String?>(null) }
    var month by remember { mutableStateOf(today.take(7)) }
    var kind by remember { mutableStateOf(Off.Day) }
    var start by remember { mutableIntStateOf(13 * 60) }
    var end by remember { mutableIntStateOf(15 * 60) }
    var allDay by remember { mutableStateOf(true) }
    var only by remember { mutableStateOf(setOf("delivery")) }
    var note by remember { mutableStateOf("") }
    var ahead by remember { mutableIntStateOf(7) }
    var weeks by remember { mutableIntStateOf(1) }
    var busy by remember { mutableStateOf(false) }
    var ask by remember { mutableStateOf<Ask?>(null) }

    val last = to ?: from
    val single = from != null && from == last
    val timed = kind == Off.Time || (kind == Off.Method && !allDay)
    val offered = Closure.methods.filter { (m, _) -> shop != null && when (m) { "pickup" -> shop.acceptPickup; "delivery" -> shop.acceptDelivery; else -> shop.acceptDinein } }
    val problem = when {
        from == null -> "แตะวันที่จะหยุดในปฏิทิน"
        timed && start >= end -> "เวลาจบต้องหลังเวลาเริ่ม"
        kind == Off.Method && only.isEmpty() -> "เลือกบริการที่งด"
        else -> null
    }
    val draft = from?.let { a ->
        Closure(
            a, last ?: a, note.trim().take(80).ifEmpty { null }, if (timed) listOf(start, end) else null,
            if (kind == Off.Method) Closure.methods.map { it.first }.filter { it in only } else null, ahead.takeIf { it != 7 },
        )
    }

    fun save(next: List<Closure>, message: String, done: () -> Unit = {}) {
        busy = true
        launchApp(onError = { Feedback.error(); Toast.show(it); busy = false }) {
            store.patch(mapOf("closures" to next.map { it.toMap() }))
            Feedback.success()
            Toast.show(message)
            done()
            busy = false
        }
    }

    /** เปิดก่อนกำหนด: ตัดวันนี้ออกจากช่วงที่หยุดทั้งวัน · rest = ยกเลิกวันที่เหลือด้วย */
    fun reopened(rest: Boolean) = list.flatMap { c ->
        if (!c.fullDay || !c.covers(today)) listOf(c)
        else listOfNotNull(
            if (c.from < today) c.copy(to = BKK.addDays(today, -1)) else null,
            if (!rest && c.to > today) c.copy(from = BKK.addDays(today, 1)) else null,
        )
    }

    fun commit(d: Closure) {
        val new = (0 until if (single) weeks else 1).map { d.copy(from = BKK.addDays(d.from, it * 7), to = BKK.addDays(d.to, it * 7)) }
            .filter { c -> list.none { it.from == c.from && it.to == c.to && it.at == c.at && it.only == c.only } }
        if (list.size + new.size > LIMIT) return Toast.show("ตั้งวันหยุดได้ไม่เกิน $LIMIT ช่วง ลบช่วงเก่าก่อน")
        save(list + new, "บันทึกวันหยุดแล้ว") {
            from = null
            to = null
            note = ""
            weeks = 1
        }
    }

    Page("วันหยุดร้าน", refresh = { store.load() }) {
        list.firstOrNull { it.fullDay && it.covers(today) }?.let { c ->
            Section("วันนี้ร้านหยุด (${c.text})", "เปิดก่อนกำหนดได้ ร้านกลับไปเปิดตามเวลาปกติ") {
                PrimaryButton(if (c.to > today) "เปิดตั้งแต่วันนี้" else "เปิดวันนี้", enabled = !busy) { save(reopened(rest = true), "ยกเลิกวันหยุดที่เหลือแล้ว") }
                if (c.to > today) SecondaryButton("เปิดเฉพาะวันนี้", enabled = !busy) { save(reopened(rest = false), "เปิดเฉพาะวันนี้แล้ว") }
            }
        }
        Card(gap = 12.dp) {
            Flow {
                shortcuts(today).forEach { s ->
                    Chip(s.label, from == s.from && last == s.to) {
                        from = s.from
                        to = s.to
                        weeks = 1
                        month = s.from.take(7)
                    }
                }
            }
            MonthGrid(
                month, { month = it }, from, last, today, BKK.addDays(today, 366),
                mark = { day -> list.filter { it.covers(day) }.takeIf { it.isNotEmpty() }?.any { it.fullDay } },
            ) { day ->
                val a = from
                if (a != null && to == null && day >= a) {
                    to = day
                    if (day != a) weeks = 1
                } else {
                    from = day
                    to = null
                }
            }
            Hint(if (from != null && to == null) "แตะวันสุดท้ายถ้าหยุดหลายวัน" else "แตะวันแรก แล้วแตะวันสุดท้าย")
        }
        Card(gap = 16.dp) {
            Pick("หยุดแบบไหน") {
                Chip("ทั้งวัน", kind == Off.Day) { kind = Off.Day }
                Chip("บางช่วงเวลา", kind == Off.Time) { kind = Off.Time }
                if (offered.size > 1) Chip("งดบางบริการ", kind == Off.Method) { kind = Off.Method }
            }
            if (kind == Off.Method) {
                Pick("งดอะไร") { offered.forEach { (m, name) -> Chip(name, m in only) { only = if (m in only) only - m else only + m } } }
                SwitchRow("งดทั้งวัน", allDay) { allDay = it }
            }
            if (timed) Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                MinutePicker("ตั้งแต่", start) { start = it }
                T("ถึง", KType.subheadline)
                MinutePicker("ถึง", end) { end = it }
            }
            Pick("บอกลูกค้า (ไม่บังคับ)") { reasons.forEach { r -> Chip(r, note == r) { note = if (note == r) "" else r } } }
            Field("ข้อความอื่น", note, { note = it.take(80) }, placeholder = "เช่น กลับบ้านช่วงปีใหม่")
            Pick("ให้ลูกค้าเห็นล่วงหน้า") { listOf(3, 7, 14).forEach { n -> Chip("$n วัน", ahead == n) { ahead = n } } }
            if (single) Pick("หยุดซ้ำทุกสัปดาห์") { listOf(1, 4, 8).forEach { n -> Chip(if (n == 1) "ไม่ซ้ำ" else "$n สัปดาห์", weeks == n) { weeks = n } } }
            if (draft != null && problem == null) Column(Modifier.fillMaxWidth().box(K.colors.brandTint, 14.dp).padding(12.dp).semantics(mergeDescendants = true) {}, Arrangement.spacedBy(2.dp)) {
                T("${draft.text} · ${draft.what}", KType.body.semibold())
                Hint(listOfNotNull(if (single && weeks > 1) "ซ้ำ $weeks สัปดาห์" else null, "ลูกค้าเห็นล่วงหน้า $ahead วัน", draft.note).joinToString(" · "))
            }
            PrimaryButton(problem ?: "บันทึกวันหยุด", enabled = !busy && problem == null) {
                if (draft == null) return@PrimaryButton
                val waiting = store.orders.orEmpty().count { it.status in setOf("slip_review", "preparing", "ready", "delivering") }
                if (draft.fullDay && draft.from <= today && waiting > 0) ask = Ask("ยังมีออเดอร์ค้าง $waiting ใบ", "หยุดแล้วร้านไม่รับออเดอร์ใหม่ แต่ใบที่รับไว้ยังต้องทำให้เสร็จ", "หยุดวันนี้", danger = false) { commit(draft) }
                else commit(draft)
            }
        }
        Section("วันหยุดที่ตั้งไว้") {
            if (list.isEmpty()) Hint("ยังไม่มีวันหยุด")
            list.forEach { c ->
                Row(Modifier.fillMaxWidth().heightIn(min = 44.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        T("${c.text} · ${c.what}", KType.body)
                        if (!c.note.isNullOrEmpty()) Hint(c.note)
                    }
                    TextBtn("ลบ", Modifier.semantics { contentDescription = "ลบวันหยุด ${c.text}" }, K.colors.bad, !busy) { save(list - c, "ลบวันหยุดแล้ว") }
                }
            }
        }
    }
    AskDialog(ask) { ask = null }
}

@Composable
private fun Pick(title: String, chips: @Composable () -> Unit) = Column(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp)) {
    T(title, KType.subheadline.medium())
    Flow(content = chips)
}

/** ปฏิทินเดือน · วันที่เป็น "YYYY-MM-DD" · mark: true = หยุดทั้งวัน (จุดทึบ) false = หยุดบางส่วน (จุดโปร่ง) null = เปิด */
@Composable
private fun MonthGrid(month: String, onMonth: (String) -> Unit, from: String?, to: String?, min: String, max: String, mark: (String) -> Boolean?, pick: (String) -> Unit) {
    val first = "$month-01"
    val at = BKK.sec(first) ?: return
    val lead = BKK.clock(at).first
    val next = BKK.addDays(first, 31).take(7)
    val count = (28..31).last { BKK.addDays(first, it - 1).take(7) == month }
    val dark = Color.White
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
            IconBtn(Icons.AutoMirrored.Filled.KeyboardArrowLeft, "เดือนก่อน", enabled = month > min.take(7)) { onMonth(BKK.addDays(first, -1).take(7)) }
            T("${BKK.text(at, "LLLL")} ${(month.take(4).toIntOrNull() ?: 0) + 543}", KType.headline, modifier = Modifier.semantics { heading() })
            IconBtn(Icons.AutoMirrored.Filled.KeyboardArrowRight, "เดือนถัดไป", enabled = month < max.take(7)) { onMonth(next) }
        }
        Row(Modifier.fillMaxWidth().clearAndSetSemantics {}) { dayShort.forEach { T(it, KType.footnote, K.colors.muted, Modifier.weight(1f), TextAlign.Center) } }
        (0 until lead + count).chunked(7).forEach { week ->
            Row(Modifier.fillMaxWidth()) {
                week.forEach { i ->
                    if (i < lead) return@forEach Spacer(Modifier.weight(1f))
                    val day = BKK.addDays(first, i - lead)
                    val on = from != null && day >= from && day <= (to ?: from)
                    val edge = from != null && (day == from || day == to)
                    val off = day < min || day > max
                    val m = mark(day)
                    val fill = if (edge) K.colors.brand else if (on) K.colors.brandTint else Color.Transparent
                    Box(
                        Modifier.weight(1f).height(44.dp).selectable(on, remember { MutableInteractionSource() }, null, enabled = !off, role = Role.Button) { Feedback.tap(); pick(day) }
                            .semantics { contentDescription = listOfNotNull(BKK.sec(day)?.let(BKK::day), when (m) { true -> "หยุด"; false -> "หยุดบางส่วน"; null -> null }).joinToString(" ") }
                            .background(fill, RoundedCornerShape(if (edge) 12.dp else 0.dp)),
                        Alignment.Center,
                    ) {
                        T("${i - lead + 1}", if (edge) b(16, W7) else b(16, FontWeight.Normal), if (edge) dark else if (off) K.colors.muted.copy(alpha = 0.5f) else K.colors.ink, Modifier.clearAndSetSemantics {})
                        if (m != null) {
                            val dot = if (edge) dark else K.colors.bad
                            Box(Modifier.align(Alignment.BottomCenter).padding(bottom = 4.dp).size(7.dp).then(if (m) Modifier.background(dot, CircleShape) else Modifier.border(1.5.dp, dot, CircleShape)))
                        }
                    }
                }
                repeat(7 - week.size) { Spacer(Modifier.weight(1f)) }
            }
        }
    }
}
