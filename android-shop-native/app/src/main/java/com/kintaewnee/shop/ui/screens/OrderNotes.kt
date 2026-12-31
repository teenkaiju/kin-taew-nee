package com.kintaewnee.shop.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.EditNote
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.kintaewnee.shop.api.Api
import com.kintaewnee.shop.api.ChatQuote
import com.kintaewnee.shop.api.OrderNotes
import com.kintaewnee.shop.store.Feedback
import com.kintaewnee.shop.store.Toast
import com.kintaewnee.shop.ui.BKK
import com.kintaewnee.shop.ui.components.Field
import com.kintaewnee.shop.ui.components.Hint
import com.kintaewnee.shop.ui.components.Ic
import com.kintaewnee.shop.ui.components.PrimaryButton
import com.kintaewnee.shop.ui.components.RadioRow
import com.kintaewnee.shop.ui.components.SecondaryButton
import com.kintaewnee.shop.ui.components.Sheet
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.KType
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

// ใส่ข้อความของลูกค้าเป็นหมายเหตุในออเดอร์ (docs/CHAT-UI.md ข้อ 11) · คู่กับ OrderNotes.swift และ OrderNoteSheet.tsx · คนส่งใส่ไม่ได้

/** said = ข้อความของลูกค้าที่จะใส่ · note = รหัสหมายเหตุที่ใส่ไว้แล้ว */
class NoteStart(val said: ChatQuote? = null, val note: String? = null)

/** บรรทัดในแชท: ใส่อะไรไว้ในออเดอร์แล้ว · แตะเพื่อแก้หรือลบ */
@Composable
internal fun NoteEventRow(text: String, at: Long, onEdit: (() -> Unit)?) = Box(Modifier.fillMaxWidth(), Alignment.Center) {
    Row(
        if (onEdit != null) Modifier.tap(label = "แก้หรือลบหมายเหตุ", onClick = onEdit).heightIn(min = 44.dp) else Modifier,
        Arrangement.spacedBy(6.dp), Alignment.CenterVertically,
    ) {
        Ic(Icons.Outlined.EditNote, 16.dp)
        T("$text · ${BKK.time(at)}", KType.caption, K.colors.muted, Modifier.weight(1f, fill = false), TextAlign.Center)
    }
}

/** ตรงกับเซิร์ฟเวอร์ (NOTE_MAX) */
private const val NOTE_MAX = 140
private val SPACES = Regex("\\s+")

/** onReply = อาหารเสร็จแล้วใส่ไม่ได้: ตอบกลับข้อความนั้นแทน · onCharge = ไปหน้าส่ง QR พร้อมข้อความนี้ (null = ออเดอร์นี้เก็บเงินเพิ่มไม่ได้) */
@Composable
fun OrderNoteSheet(orderId: String, start: NoteStart, onSaved: suspend () -> Unit, onReply: (ChatQuote) -> Unit, onCharge: ((String) -> Unit)?, onDismiss: () -> Unit) {
    val path = "/orders/$orderId/notes"
    val scope = rememberCoroutineScope()
    var data by remember { mutableStateOf<OrderNotes?>(null) }
    var item by remember { mutableStateOf<String?>(null) }
    var text by remember { mutableStateOf("") }
    var editing by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val note = data?.notes?.firstOrNull { it.id == start.note }

    suspend fun load(first: Boolean = false) {
        try {
            val d = Api.get<OrderNotes>(path)
            if (first && start.said != null) {
                text = start.said.body.replace(SPACES, " ").trim().take(NOTE_MAX)
                // ลูกค้าพิมพ์ชื่อเมนูมาด้วย: เลือกให้เลย · ไม่มี = รายการแรก
                item = (d.items.firstOrNull { it.name in text } ?: d.items.firstOrNull())?.id
            }
            data = d
        } catch (e: CancellationException) { throw e } catch (e: Exception) { error = e.message }
    }
    LaunchedEffect(Unit) { load(first = true) }

    // ตอบกลับหลังแผ่นนี้ปิดสนิท แป้นพิมพ์จึงขึ้นได้
    var answer by remember { mutableStateOf<ChatQuote?>(null) }
    var charge by remember { mutableStateOf<String?>(null) }
    // ข้อความขอเพิ่มของ: ให้เลือกว่าใส่ฟรีหรือเก็บเงินเพิ่ม
    val asksMore = onCharge != null && start.said?.body?.contains("เพิ่ม") == true
    Sheet({ onDismiss(); answer?.let(onReply); charge?.let { onCharge?.invoke(it) } }, locked = busy) { close ->
        fun save(method: String, to: String, json: Map<String, Any?>, told: String) {
            busy = true; error = null
            scope.launch {
                try {
                    Api.run(method, to, json)
                    Feedback.success()
                    Toast.show(told)
                    onSaved()
                    busy = false
                    close()
                } catch (e: CancellationException) { throw e } catch (e: Exception) {
                    busy = false
                    error = e.message
                    // ครัวทำเสร็จไปแล้ว หรือมีคนในร้านลบไปก่อน: ให้เห็นของล่าสุด
                    load()
                }
            }
        }
        val d = data
        val said = text.trim()
        when {
            d == null -> if (error == null) Box(Modifier.fillMaxWidth().heightIn(min = 120.dp), Alignment.Center) { CircularProgressIndicator(color = K.colors.brand) }
            start.note != null && note == null -> {
                T("หมายเหตุนี้ถูกลบไปแล้ว", KType.title3)
                SecondaryButton("ปิด", height = 50.dp, onClick = close)
            }
            !d.open -> {
                T("ใส่ในออเดอร์ไม่ได้แล้ว", KType.title3)
                T("ตอบลูกค้าในแชทแทน", KType.body, K.colors.muted)
                if (start.said == null) SecondaryButton("ปิด", height = 50.dp, onClick = close)
                else SecondaryButton("ตอบกลับ", height = 50.dp) { answer = start.said; close() }
            }
            note != null && !editing -> {
                T(note.body, KType.title3)
                T(d.name(note.itemId), KType.body, K.colors.muted)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    SecondaryButton("แก้", Modifier.weight(1f), full = false, enabled = !busy, height = 50.dp) { text = note.body; editing = true }
                    SecondaryButton("ลบออก", Modifier.weight(1f), full = false, danger = true, enabled = !busy, height = 50.dp) { save("DELETE", "$path/${note.id}", emptyMap(), "ลบหมายเหตุแล้ว") }
                }
            }
            else -> {
                T(if (note == null) "ใส่ในออเดอร์ #${d.code}" else "แก้หมายเหตุ", KType.title3)
                if (note != null) T(d.name(note.itemId), KType.body, K.colors.muted)
                else Column {
                    d.items.forEach { i -> RadioRow("${i.line} ×${i.qty}", item == i.id) { item = i.id } }
                    RadioRow("ทั้งออเดอร์", item == null) { item = null }
                }
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Field("หมายเหตุถึงครัว", text, { text = it.take(NOTE_MAX) }, placeholder = "เช่น ไม่ใส่ผักชี")
                    Hint(if (asksMore) "หมายเหตุไม่เปลี่ยนราคา ของที่คิดเงินเพิ่ม ให้ส่ง QR เก็บเงินเพิ่มแทน" else "หมายเหตุไม่เปลี่ยนราคา")
                }
                if (asksMore) Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    SecondaryButton("ใส่ฟรี", Modifier.weight(1f), full = false, enabled = !busy && said.isNotEmpty(), height = 50.dp) { save("POST", path, mapOf("item_id" to item, "body" to said), "ใส่ในออเดอร์แล้ว") }
                    PrimaryButton("เก็บเงินเพิ่ม", Modifier.weight(1f), full = false, enabled = !busy) { charge = said; close() }
                } else PrimaryButton(if (note == null) "ใส่ในออเดอร์" else "บันทึก", enabled = !busy && said.isNotEmpty()) {
                    if (note != null) save("PATCH", "$path/${note.id}", mapOf("body" to said), "ใส่ในออเดอร์แล้ว")
                    else save("POST", path, mapOf("item_id" to item, "body" to said), "ใส่ในออเดอร์แล้ว")
                }
            }
        }
        error?.let { T(it, KType.subheadline, K.colors.bad) }
    }
}
