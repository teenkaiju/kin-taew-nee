package com.kintaewnee.customer.ui.screens

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.outlined.EditNote
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kintaewnee.customer.api.ChatMessage
import com.kintaewnee.customer.api.ChatResponse
import com.kintaewnee.customer.api.OrderExtra
import com.kintaewnee.customer.api.oneLine
import com.kintaewnee.customer.ui.Labels
import com.kintaewnee.customer.ui.baht
import com.kintaewnee.customer.ui.components.LocalScreen
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType
import com.kintaewnee.customer.ui.theme.semibold
import kotlinx.coroutines.delay

// การ์ดในแชท: ชื่อกับสถานะบรรทัดบน · เนื้อหา · ปุ่ม · จบเรื่องแล้วย่อเหลือ DoneCard (docs/CHAT-UI.md ข้อ 6 · คู่กับ iOS ChatCards.swift)
// กติกา: ไม่พูดซ้ำสิ่งที่หัวห้องหรือปุ่มบอกแล้ว · มีปุ่มให้กดอยู่แล้วไม่ต้องมีสถานะ

/** มือถือพื้นห้องเทาอยู่แล้ว การ์ดไม่ต้องมีเส้น */
@Composable
private fun Modifier.cardBack(): Modifier {
    val shape = RoundedCornerShape(18.dp)
    return clip(shape).background(K.colors.surface).then(if (LocalScreen.current.wide) Modifier.border(1.dp, K.colors.line, shape) else Modifier)
}

@Composable
@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
internal fun ChatCard(title: String, status: Pair<String, Color>? = null, content: @Composable ColumnScope.() -> Unit) = Column(
    Modifier.width(280.dp).cardBack().padding(horizontal = 16.dp, vertical = 14.dp), Arrangement.spacedBy(10.dp),
) {
    // ชื่อกับสถานะยาวเกินบรรทัด: สถานะตกลงมาบรรทัดล่างเอง
    FlowRow(Modifier.fillMaxWidth(), Arrangement.SpaceBetween) {
        Text(title, style = KType.callout.semibold(), color = K.colors.ink, modifier = Modifier.padding(end = 12.dp))
        if (status != null) Text(status.first, style = KType.footnote.semibold(), color = status.second, modifier = Modifier.align(Alignment.CenterVertically))
    }
    content()
}

/** จบเรื่องแล้ว: แถบเดียว · link = ลิงก์ท้ายแถบ (เช่น ดูใบเสร็จ) ไม่พอบรรทัดก็ลงบรรทัดใหม่ */
@Composable
@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
internal fun DoneCard(title: String, ok: Boolean = true, time: String? = null, link: Pair<String, () -> Unit>? = null) {
    if (link == null) return DoneHead(title, ok, time, Modifier.cardBack().padding(start = 14.dp, end = 16.dp, top = 10.dp, bottom = 10.dp))
    FlowRow(Modifier.cardBack().padding(start = 14.dp, end = 6.dp)) {
        DoneHead(title, ok, time, Modifier.heightIn(min = 44.dp).padding(end = 4.dp))
        Box(Modifier.heightIn(min = 44.dp).clip(RoundedCornerShape(12.dp)).clickable(role = Role.Button, onClick = link.second).padding(horizontal = 10.dp), Alignment.Center) {
            Text(link.first, style = KType.subheadline.semibold(), color = if (K.colors.dark) K.colors.brandDark else K.colors.brand)
        }
    }
}

@Composable
private fun DoneHead(title: String, ok: Boolean, time: String?, modifier: Modifier) = Row(modifier.semantics(mergeDescendants = true) {}, Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
    Icon(if (ok) Icons.Filled.Check else Icons.Filled.Close, null, Modifier.size(16.dp), tint = if (ok) K.colors.ok else K.colors.muted)
    Text(title, style = KType.subheadline.semibold(), color = K.colors.ink, modifier = Modifier.weight(1f, fill = false))
    if (time != null) Text(time, style = KType.footnote, color = K.colors.muted)
}

/** ปุ่มในการ์ด: ปุ่มหลักสีส้ม ปุ่มรองพื้นเทา */
@Composable
internal fun CardButton(text: String, modifier: Modifier = Modifier.fillMaxWidth(), main: Boolean = false, enabled: Boolean = true, onClick: () -> Unit) = Box(
    modifier.heightIn(min = 44.dp).alpha(if (enabled) 1f else 0.5f).clip(RoundedCornerShape(12.dp)).background(if (main) K.colors.brand else K.colors.fill)
        .clickable(enabled, role = Role.Button, onClick = onClick).padding(horizontal = 8.dp),
    Alignment.Center,
) { Text(text, style = KType.subheadline.semibold(), color = if (main) Color.White else K.colors.ink, textAlign = TextAlign.Center) }

private class CardLine(val name: String, val qty: Int, val note: String? = null)

/** หมายเหตุใต้เมนูในการ์ด: แถบเหลืองอ่อน */
@Composable
private fun NoteStrip(text: String) = Row(
    Modifier.fillMaxWidth().clip(RoundedCornerShape(8.dp)).background(K.colors.warnBg).padding(horizontal = 12.dp, vertical = 6.dp), Arrangement.spacedBy(8.dp),
) {
    Icon(Icons.Outlined.EditNote, null, Modifier.size(18.dp), K.colors.warn)
    Text(text, style = KType.subheadline.semibold(), color = K.colors.warn, modifier = Modifier.weight(1f))
}

/** whole = หมายเหตุทั้งออเดอร์ */
@Composable
private fun CardLines(items: List<CardLine>, whole: String? = null) = Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
    items.forEach { i ->
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Row(Modifier.semantics(mergeDescendants = true) {}) {
                Text(i.name, style = KType.subheadline, color = K.colors.ink, modifier = Modifier.weight(1f).padding(end = 12.dp))
                Text("×${i.qty}", style = KType.subheadline, color = K.colors.muted)
            }
            if (!i.note.isNullOrEmpty()) NoteStrip(i.note)
        }
    }
    if (whole != null) NoteStrip(whole)
}

@Composable
internal fun CardAmount(label: String, value: Int) = CardRow(label, baht(value))

@Composable
private fun CardCode(code: String) = CardRow("รหัสรับ", code, spaced = true)

@Composable
private fun CardRow(label: String, value: String, spaced: Boolean = false) = Row(Modifier.fillMaxWidth().semantics(mergeDescendants = true) {}, Arrangement.SpaceBetween) {
    Text(label, style = KType.subheadline, color = K.colors.muted, modifier = Modifier.alignByBaseline())
    Text(value, style = if (spaced) KType.title3.copy(letterSpacing = 2.sp) else KType.title3, color = K.colors.ink, modifier = Modifier.alignByBaseline())
}

@Composable
private fun statusColor(s: String): Color = when (s) {
    "ready", "delivered", "served", "completed" -> K.colors.ok
    "cancelled", "rejected" -> K.colors.bad
    else -> K.colors.warn
}

/** ออเดอร์ขึ้นเองเมื่อจ่ายแล้ว และเปลี่ยนตามสถานะ · แตะแล้วเปิดหน้าออเดอร์ · จบแล้วและมีใบเสร็จ = ลิงก์ "ดูใบเสร็จ" */
@Composable
internal fun PlacedCard(o: ChatResponse.OrderInfo, onReceipt: () -> Unit, onOpen: () -> Unit) = Column(Modifier.clickable(onClickLabel = "ดูออเดอร์", onClick = onOpen), Arrangement.spacedBy(4.dp)) {
    val link = if (o.receipt == true) "ดูใบเสร็จ" to onReceipt else null
    if (o.status == "completed") return@Column DoneCard("ออเดอร์ #${o.code} ${Labels.status(o.status)}", link = link)
    if (o.status == "cancelled" || o.status == "rejected") {
        DoneCard("ออเดอร์ #${o.code} ${Labels.status(o.status)}", ok = false, link = link)
        if (!o.reason.isNullOrEmpty()) Text(o.reason, style = KType.caption, color = K.colors.muted)
        return@Column
    }
    val steps = when (o.method) {
        "delivery" -> listOf("slip_review", "preparing", "delivering", "delivered")
        "dinein" -> listOf("slip_review", "preparing", "served")
        else -> listOf("slip_review", "preparing", "ready", "completed")
    }
    val at = steps.indexOf(o.status).coerceAtLeast(0)
    val queue = if (o.status == "preparing" && (o.ahead ?: 0) > 0) " · อีก ${o.ahead} คิว" else ""
    ChatCard("ออเดอร์ #${o.code}", Labels.status(o.status) + queue to statusColor(o.status)) {
        Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            steps.indices.forEach { i -> Box(Modifier.weight(1f).height(4.dp).clip(CircleShape).background(if (i <= at) K.colors.brand else K.colors.line)) }
        }
        CardLines(o.items.orEmpty().map { CardLine(it.name, it.qty, it.noted) }, o.shopNotes.oneLine)
        CardAmount("รวม", o.newTotal)
        if (o.status == "ready" && o.pickupCode != null) CardCode(o.pickupCode)
    }
}

/** เรื่องล่าสุดที่ต้องเห็นท้ายแชท · เรื่องก่อนหน้าเป็นบรรทัดบาง ๆ */
internal fun chatNews(key: String?): String? = when (key) {
    "ready" -> "อาหารพร้อมรับแล้ว"
    "out" -> "คนส่งออกจากร้านแล้ว"
    "arrived" -> "คนส่งมาถึงแล้ว"
    "served" -> "เสิร์ฟอาหารแล้ว"
    else -> null
}

/** เรื่องคืนเงิน: บอกสถานะ แล้วพาไปหน้าออเดอร์ที่ทำต่อได้ */
@Composable
internal fun RefundCard(r: ChatResponse.Refund, onOpen: () -> Unit) {
    val money = baht(r.amount)
    when (r.status) {
        "done" -> DoneCard("ได้รับเงินคืนแล้ว $money")
        "sent" -> ChatCard("ร้านโอนคืนแล้ว $money") { CardButton("เช็กเงินแล้วยืนยัน", main = true, onClick = onOpen) }
        "awaiting_transfer" -> ChatCard("รอรับเงินคืน $money", "รอร้านโอน" to K.colors.warn) {}
        "disputed" -> ChatCard("รอรับเงินคืน $money", "แอดมินช่วยดูอยู่" to K.colors.warn) {}
        else -> ChatCard("รอรับเงินคืน $money") { CardButton("ใส่บัญชีรับเงินคืน", main = true, onClick = onOpen) }
    }
}

@Composable
internal fun OrderCard(meta: ChatMessage.Meta?, onOpen: (String) -> Unit) {
    val s = meta?.status.orEmpty()
    ChatCard("ออเดอร์ #${meta?.code.orEmpty()}", Labels.status(s) to statusColor(s)) {
        CardLines(meta?.items.orEmpty().map { CardLine(it.name, it.qty) })
        CardAmount("รวม", meta?.total ?: 0)
        meta?.pickupCode?.let { CardCode(it) }
        meta?.orderId?.let { id -> CardButton("ดูออเดอร์") { onOpen(id) } }
    }
}

@Composable
internal fun PickupCard(meta: ChatMessage.Meta?) = ChatCard("จุดรับของ") {
    val ctx = LocalContext.current
    if (!meta?.note.isNullOrEmpty()) Text(meta?.note.orEmpty(), style = KType.subheadline, color = K.colors.ink)
    val lat = meta?.lat
    val lng = meta?.lng
    if (lat != null && lng != null) CardButton("เปิดแผนที่") { runCatching { ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("geo:$lat,$lng?q=$lat,$lng(จุดรับของ)"))) } }
}

/** แจ้งปัญหา: เรื่องอะไร และตอนนี้ถึงขั้นไหน */
@Composable
internal fun ProblemCard(m: ChatMessage) {
    val state = m.meta?.status ?: "open"
    if (state == "closed") return DoneCard("จบเรื่องที่แจ้งแล้ว")
    val lines = m.body.split("\n", limit = 2)
    val label = if (state == "escalated" || state == "following") "แอดมินช่วยดูอยู่" else if (m.meta?.replied == true) "ร้านตอบแล้ว" else "รอร้านตอบ"
    ChatCard(m.meta?.title ?: lines[0].removePrefix("แจ้งปัญหา: "), label to K.colors.warn) {
        val note = m.meta?.note ?: lines.getOrNull(1).orEmpty()
        if (note.isNotEmpty()) Text(note, style = KType.subheadline, color = K.colors.ink)
    }
}

/** ร้านเสนอเมนูราคาเท่ากันแทนของที่หมด ลูกค้าตอบเอง */
@Composable
internal fun SwapCard(meta: ChatMessage.Meta?, orderStatus: String, answer: (Boolean) -> Unit) {
    val state = meta?.status.orEmpty()
    if (state == "accepted") return DoneCard("เปลี่ยนเป็น${meta?.to.orEmpty()}แล้ว")
    if (state == "rejected") return DoneCard("ไม่เปลี่ยนเมนู", ok = false)
    if (orderStatus != "slip_review" && orderStatus != "preparing") return DoneCard("หมดเวลาตอบเมนูแทน", ok = false)
    var busy by remember(state) { mutableStateOf(false) }
    // ส่งไม่ผ่าน (เน็ตหลุด): ปุ่มกลับมากดได้เอง
    LaunchedEffect(busy) {
        if (busy) {
            delay(6000)
            busy = false
        }
    }
    ChatCard("เสนอเมนูแทน") {
        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(meta?.from.orEmpty(), style = KType.subheadline.copy(textDecoration = TextDecoration.LineThrough), color = K.colors.muted, modifier = Modifier.clearAndSetSemantics { contentDescription = "เดิม ${meta?.from.orEmpty()}" })
            Text("${meta?.to.orEmpty()} ×${meta?.qty ?: 1}", style = KType.subheadline, color = K.colors.ink)
            Text("ราคาเท่าเดิม", style = KType.subheadline, color = K.colors.muted)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            CardButton("ไม่เปลี่ยน", Modifier.weight(1f), enabled = !busy) { busy = true; answer(false) }
            CardButton("ตกลงเปลี่ยน", Modifier.weight(1f), main = true, enabled = !busy) { busy = true; answer(true) }
        }
    }
}

/** ขอเพิ่มเมนู · ออเดอร์จบแล้วแต่โอนไปแล้ว: แนบสลิปได้ (ไม่มี QR ให้จ่ายใหม่) */
@Composable
internal fun ExtraCard(ex: OrderExtra, mine: Boolean, onPay: () -> Unit, onCancel: () -> Unit) {
    val late = mine && ex.canSlip == true
    if (ex.status == "paid") return DoneCard("เพิ่มเมนูแล้ว ${baht(ex.amount)}")
    if (ex.status == "rejected") return DoneCard("ร้านรับเพิ่มไม่ได้", ok = false)
    if ((ex.status == "cancelled" || ex.ended == true) && !late) return DoneCard("ยกเลิกคำขอเพิ่มเมนูแล้ว", ok = false)
    val status = if (late) "ปิดแล้ว" to K.colors.muted else when (ex.status) {
        "pending" -> "รอร้านตอบ" to K.colors.warn
        "paid_review" -> "ร้านกำลังเช็กเงิน" to K.colors.warn
        else -> null
    }
    ChatCard("ขอเพิ่มเมนู", status) {
        CardLines(ex.items.mapIndexed { i, l -> CardLine(l.name, l.qty, ex.note.takeIf { i == ex.items.lastIndex }) })
        CardAmount("ส่วนเพิ่ม", ex.amount)
        if (late) {
            Text("ถ้ายังไม่ได้โอน ไม่ต้องจ่าย", style = KType.subheadline, color = K.colors.muted)
            CardButton("โอนไปแล้ว แนบสลิป", onClick = onPay)
        } else if (mine && ex.status == "accepted") CardButton("สแกนจ่าย ${baht(ex.amount)}", main = true, onClick = onPay)
        if (mine && !late && (ex.status == "pending" || ex.status == "accepted")) Box(
            Modifier.fillMaxWidth().heightIn(min = 44.dp).clickable(role = Role.Button, onClick = onCancel), Alignment.Center,
        ) { Text("ยกเลิกคำขอ", style = KType.subheadline.semibold(), color = K.colors.muted) }
    }
}
