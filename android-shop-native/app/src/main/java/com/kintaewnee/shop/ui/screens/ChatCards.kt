package com.kintaewnee.shop.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.outlined.EditNote
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kintaewnee.shop.App
import com.kintaewnee.shop.api.ChatMessage
import com.kintaewnee.shop.api.ChatResponse
import com.kintaewnee.shop.api.OrderExtra
import com.kintaewnee.shop.api.SupportMessage
import com.kintaewnee.shop.api.oneLine
import com.kintaewnee.shop.ui.BKK
import com.kintaewnee.shop.ui.Labels
import com.kintaewnee.shop.ui.Route
import com.kintaewnee.shop.ui.baht
import com.kintaewnee.shop.ui.components.Ic
import com.kintaewnee.shop.ui.components.LocalScreen
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.TextBtn
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.KType
import com.kintaewnee.shop.ui.theme.semibold

// การ์ดในแชท: ชื่อกับสถานะบรรทัดบน · เนื้อหา · ปุ่ม · จบเรื่องแล้วย่อเหลือ DoneCard (docs/CHAT-UI.md ข้อ 6 · คู่กับ iOS ChatCards.swift)
// กติกา: ไม่พูดซ้ำสิ่งที่หัวห้องหรือปุ่มบอกแล้ว · มีปุ่มให้กดอยู่แล้วไม่ต้องมีสถานะ

/** มือถือพื้นห้องเทาอยู่แล้ว การ์ดไม่ต้องมีเส้น */
@Composable
private fun Modifier.cardBack(): Modifier {
    val shape = RoundedCornerShape(18.dp)
    return clip(shape).background(K.colors.surface).then(if (LocalScreen.current.wide) Modifier.border(1.dp, K.colors.line, shape) else Modifier)
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun ChatCard(title: String, status: Pair<String, Color>? = null, content: @Composable ColumnScope.() -> Unit) = Column(
    Modifier.width(290.dp).cardBack().padding(horizontal = 16.dp, vertical = 14.dp), Arrangement.spacedBy(10.dp),
) {
    // ชื่อกับสถานะยาวเกินบรรทัด: สถานะตกลงมาบรรทัดล่างเอง
    FlowRow(Modifier.fillMaxWidth(), Arrangement.SpaceBetween) {
        T(title, KType.callout.semibold(), modifier = Modifier.padding(end = 12.dp))
        if (status != null) T(status.first, KType.footnote.semibold(), status.second, Modifier.align(Alignment.CenterVertically))
    }
    content()
}

/** จบเรื่องแล้ว: แถบเดียว */
@Composable
internal fun DoneCard(title: String, ok: Boolean = true, time: String? = null) = Row(
    Modifier.cardBack().semantics(mergeDescendants = true) {}.padding(start = 14.dp, end = 16.dp, top = 10.dp, bottom = 10.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically,
) {
    Ic(if (ok) Icons.Filled.Check else Icons.Filled.Close, 16.dp, if (ok) K.colors.ok else K.colors.muted)
    T(title, KType.subheadline.semibold(), modifier = Modifier.weight(1f, fill = false))
    if (time != null) T(time, KType.footnote, K.colors.muted)
}

/** ปุ่มในการ์ด: ปุ่มหลักสีส้ม ปุ่มรองพื้นเทา */
@Composable
internal fun CardButton(text: String, modifier: Modifier = Modifier.fillMaxWidth(), main: Boolean = false, enabled: Boolean = true, onClick: () -> Unit) = Box(
    modifier.heightIn(min = 44.dp).alpha(if (enabled) 1f else 0.5f).tap(enabled, onClick = onClick).clip(RoundedCornerShape(12.dp)).background(if (main) K.colors.brand else K.colors.fill).padding(horizontal = 8.dp),
    Alignment.Center,
) { T(text, KType.subheadline.semibold(), if (main) Color.White else K.colors.ink, align = TextAlign.Center) }

/** หมายเหตุใต้เมนูในการ์ด: แถบเหลืองอ่อน */
@Composable
private fun NoteStrip(text: String) = Row(
    Modifier.fillMaxWidth().clip(RoundedCornerShape(8.dp)).background(K.colors.warnBg).padding(horizontal = 12.dp, vertical = 6.dp), Arrangement.spacedBy(8.dp),
) {
    Ic(Icons.Outlined.EditNote, 18.dp, K.colors.warn)
    T(text, KType.subheadline.semibold(), K.colors.warn, Modifier.weight(1f))
}

/** whole = หมายเหตุทั้งออเดอร์ */
@Composable
private fun CardLines(items: List<ChatMessage.Line>, whole: String? = null) = Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
    items.forEach { i ->
        Column(Modifier.semantics(mergeDescendants = true) {}, Arrangement.spacedBy(4.dp)) {
            Row {
                T(i.name, KType.subheadline, modifier = Modifier.weight(1f).padding(end = 12.dp))
                T("×${i.qty}", KType.subheadline, K.colors.muted)
            }
            i.noted?.let { NoteStrip(it) }
        }
    }
    if (whole != null) NoteStrip(whole)
}

@Composable
internal fun CardRow(label: String, value: String, spaced: Boolean = false) = Row(Modifier.fillMaxWidth().semantics(mergeDescendants = true) {}, Arrangement.SpaceBetween) {
    T(label, KType.subheadline, K.colors.muted, Modifier.alignByBaseline())
    T(value, if (spaced) KType.title3.copy(letterSpacing = 2.sp) else KType.title3, modifier = Modifier.alignByBaseline())
}

@Composable
private fun statusColor(s: String): Color = when (s) {
    "ready", "delivered", "served", "completed" -> K.colors.ok
    "cancelled", "rejected" -> K.colors.bad
    else -> K.colors.warn
}

/** ออเดอร์ขึ้นเองเมื่อลูกค้าจ่าย และเปลี่ยนตามสถานะ
 *  รับออเดอร์ต้องผ่านหน้าตรวจสลิปเสมอ (มีคำเตือนเรื่องสลิป) การ์ดจึงมีแต่ปุ่มพาไปตรวจ
 *  @param onOpen แตะการ์ดเพื่อดูออเดอร์และทำขั้นต่อไป (มือถือ) */
@Composable
internal fun PlacedCard(o: ChatResponse.Info, onReview: (() -> Unit)? = null, onOpen: (() -> Unit)? = null) = Column(
    if (onOpen != null) Modifier.tap(scale = 0.99f, label = "ดูออเดอร์และทำขั้นต่อไป", onClick = onOpen) else Modifier, Arrangement.spacedBy(4.dp),
) {
    if (o.status in setOf("completed", "cancelled", "rejected")) {
        DoneCard("ออเดอร์ #${o.code} ${Labels.status(o.status)}", ok = o.status == "completed")
        if (o.status != "completed" && !o.reason.isNullOrEmpty()) T(o.reason, KType.caption, K.colors.muted)
        return@Column
    }
    val steps = when (o.method) {
        "delivery" -> listOf("slip_review", "preparing", "delivering", "delivered")
        "dinein" -> listOf("slip_review", "preparing", "served")
        else -> listOf("slip_review", "preparing", "ready", "completed")
    }
    val at = steps.indexOf(o.status).coerceAtLeast(0)
    val review = onReview.takeIf { o.status == "slip_review" }
    ChatCard("ออเดอร์ #${o.code}", if (review != null) null else Labels.status(o.status) to statusColor(o.status)) {
        Row(Modifier.clearAndSetSemantics {}, Arrangement.spacedBy(4.dp)) {
            steps.indices.forEach { i -> Box(Modifier.weight(1f).height(4.dp).clip(CircleShape).background(if (i <= at) K.colors.brand else K.colors.line)) }
        }
        CardLines(o.items.orEmpty(), o.shopNotes.oneLine)
        CardRow("รวม", baht(o.newTotal ?: o.total))
        if (review != null) CardButton("ตรวจสลิป", main = true, onClick = review)
    }
}

/** เรื่องคืนเงินของออเดอร์นี้ */
@Composable
internal fun RefundCard(r: ChatResponse.Refund) {
    val title = "คืนเงินลูกค้า ${baht(r.amount)}"
    val go = { App.router.push(Route.Refunds) }
    when (r.status) {
        "done" -> DoneCard("คืนเงินลูกค้าแล้ว ${baht(r.amount)}")
        "awaiting_transfer" -> ChatCard(title) { CardButton("โอนคืนและแนบสลิป", main = true, onClick = go) }
        "sent" -> ChatCard(title, "รอลูกค้ายืนยัน" to K.colors.warn) {}
        "disputed" -> ChatCard(title, "ลูกค้ายังไม่ได้เงิน" to K.colors.bad) { CardButton("ดูเรื่องคืนเงิน", main = true, onClick = go) }
        else -> ChatCard(title, "รอบัญชีลูกค้า" to K.colors.warn) {}
    }
}

/** ออเดอร์ที่ลูกค้าส่งเข้าห้องเอง (ห้องที่ไม่มีการ์ดขึ้นเอง) */
@Composable
internal fun OrderSentCard(m: ChatMessage.Meta?) {
    val s = m?.status.orEmpty()
    ChatCard("ออเดอร์ #${m?.code.orEmpty()}", Labels.status(s) to statusColor(s)) {
        CardLines(m?.items.orEmpty())
        CardRow("รวม", baht(m?.total ?: 0))
        if (!m?.pickupCode.isNullOrEmpty()) CardRow("รหัสรับ", m?.pickupCode.orEmpty(), spaced = true)
    }
}

@Composable
internal fun PickupCard(m: ChatMessage.Meta?, onMap: (String) -> Unit) = ChatCard("จุดรับของ") {
    if (!m?.note.isNullOrEmpty()) T(m?.note.orEmpty(), KType.subheadline)
    if (m?.lat != null && m.lng != null) CardButton("เปิดแผนที่") { onMap("https://www.google.com/maps?q=${m.lat},${m.lng}") }
}

@Composable
internal fun ArrivedCard(m: ChatMessage.Meta?) = ChatCard("ลูกค้าถึงร้านแล้ว") {
    if (!m?.pickupCode.isNullOrEmpty()) CardRow("รหัสรับ", m?.pickupCode.orEmpty(), spaced = true)
}

@Composable
internal fun ProblemCard(m: ChatMessage) {
    val state = m.meta?.status ?: "open"
    if (state == "closed") return DoneCard("จบเรื่องที่แจ้งแล้ว")
    val lines = m.body.split("\n", limit = 2)
    // ไม่ตอบทันแอดมินจะเข้ามา จึงต้องบอกเวลา
    val label = if (state == "escalated" || state == "following") "แอดมินช่วยดูอยู่" else if (m.meta?.replied == true) "ร้านตอบแล้ว" else "ตอบใน 24 ชม."
    ChatCard(m.meta?.title ?: lines[0].removePrefix("แจ้งปัญหา: "), label to K.colors.warn) {
        val note = m.meta?.note ?: lines.getOrNull(1).orEmpty()
        if (note.isNotEmpty()) T(note, KType.subheadline)
    }
}

/** @param open ออเดอร์ยังเปลี่ยนเมนูได้ (ตรงกับ SWAP_OK ของเซิร์ฟเวอร์) */
@Composable
internal fun SwapCard(m: ChatMessage.Meta?, open: Boolean) {
    when {
        m?.status == "accepted" -> DoneCard("เปลี่ยนเป็น${m?.to.orEmpty()}แล้ว")
        m?.status == "rejected" -> DoneCard("ลูกค้าขอไม่เปลี่ยนเมนู", ok = false)
        !open -> DoneCard("หมดเวลาตอบเมนูแทน", ok = false)
        else -> ChatCard("เสนอเมนูแทน", "รอลูกค้าตอบ" to K.colors.warn) {
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                T(m?.from.orEmpty(), KType.subheadline.copy(textDecoration = TextDecoration.LineThrough), K.colors.muted, Modifier.semantics { contentDescription = "เดิม ${m?.from.orEmpty()}" })
                T("${m?.to.orEmpty()} ×${m?.qty ?: 1}", KType.subheadline)
            }
        }
    }
}

/** ลูกค้าขอเพิ่มเมนู: ร้านรับ/ไม่รับ แล้วลูกค้าจ่ายส่วนเพิ่ม ร้านเช็กเงินแล้วยืนยัน
 *  @param counting คนส่งไม่เห็นสลิปและยืนยันเงินไม่ได้: เห็นแค่ว่าหน้าร้านกำลังเช็ก */
@Composable
internal fun ExtraCard(ex: OrderExtra, counting: Boolean, busy: Boolean, onSlip: () -> Unit, act: (String, Map<String, Any?>) -> Unit) {
    when {
        ex.status == "paid" -> return DoneCard("ได้รับเงินส่วนเพิ่มแล้ว ${baht(ex.amount)}")
        ex.status == "rejected" -> return DoneCard("ไม่รับคำขอเพิ่มเมนู", ok = false)
        ex.status == "cancelled" || ex.ended == true -> return DoneCard("ยกเลิกคำขอเพิ่มเมนูแล้ว", ok = false)
    }
    ChatCard("ลูกค้าขอเพิ่มเมนู", if (counting) "หน้าร้านกำลังเช็ก" to K.colors.warn else if (ex.status == "accepted") "รอลูกค้าจ่าย" to K.colors.warn else null) {
        CardLines(ex.items.mapIndexed { i, l -> if (i == ex.items.lastIndex) l.copy(note = ex.note) else l })
        CardRow("ส่วนเพิ่ม", baht(ex.amount))
        if (ex.status == "pending") Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            CardButton("ไม่รับ", Modifier.weight(1f), enabled = !busy) { act("answer", mapOf("accept" to false)) }
            CardButton("รับคำขอ", Modifier.weight(1f), main = true, enabled = !busy) { act("answer", mapOf("accept" to true)) }
        }
        if (ex.status == "paid_review" && !counting) {
            TextBtn("ดูสลิป", onClick = onSlip)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                CardButton("ไม่พบเงินเข้า", Modifier.weight(1f), enabled = !busy) { act("confirm", mapOf("ok" to false)) }
                CardButton("ได้รับเงินแล้ว", Modifier.weight(1f), main = true, enabled = !busy) { act("confirm", mapOf("ok" to true)) }
            }
        }
    }
}

/** การ์ดที่ร้านส่งจากแผงเมนูห้องแอดมิน */
@Composable
internal fun SupportCard(kind: String?, m: SupportMessage.Meta) {
    when (kind) {
        "order" -> {
            val s = m.status.orEmpty()
            ChatCard("ออเดอร์ #${m.code.orEmpty()}", Labels.status(s) to statusColor(s)) { CardLines(m.items.orEmpty()) }
        }
        "callback" -> if (m.calledAt != null) DoneCard("แอดมินโทรกลับแล้ว ${BKK.time(m.calledAt)}") else ChatCard("ขอให้โทรกลับ", "รอโทร" to K.colors.warn) {
            T(listOf(m.phone, m.at).filterNot { it.isNullOrEmpty() }.joinToString(" · "), KType.subheadline)
            if (!m.note.isNullOrEmpty()) T(m.note, KType.subheadline)
        }
        "setup" -> ChatCard("ขอให้ทีมช่วยตั้งค่า", setupStep(m.state)) { if (!m.note.isNullOrEmpty()) T(m.note, KType.subheadline) }
        else -> ChatCard(m.title ?: "แจ้งปัญหา") { if (!m.note.isNullOrEmpty()) T(m.note, KType.subheadline) }
    }
}

/** คำขอช่วยตั้งค่าถึงขั้นไหน (คู่กับ SETUP_STATE ใน CaseHelp.tsx) */
@Composable
private fun setupStep(state: String?): Pair<String, Color>? = when (state) {
    "waiting" -> "รอแอดมิน" to K.colors.warn
    "asked" -> "รอร้านกดอนุญาต" to K.colors.warn
    "allowed" -> "แอดมินกำลังช่วยอยู่" to K.colors.muted
    "done" -> "ช่วยเสร็จแล้ว" to K.colors.ok
    "declined" -> "ร้านไม่อนุญาต" to K.colors.muted
    "closed" -> "ปิดเคสแล้ว" to K.colors.muted
    else -> null
}
