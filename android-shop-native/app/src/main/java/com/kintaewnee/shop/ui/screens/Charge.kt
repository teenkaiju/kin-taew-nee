package com.kintaewnee.shop.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.isImeVisible
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.Backspace
import androidx.compose.material.icons.outlined.Description
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.kintaewnee.shop.api.Api
import com.kintaewnee.shop.api.OrderExtra
import com.kintaewnee.shop.store.Feedback
import com.kintaewnee.shop.ui.BKK
import com.kintaewnee.shop.ui.baht
import com.kintaewnee.shop.ui.components.Field
import com.kintaewnee.shop.ui.components.Ic
import com.kintaewnee.shop.ui.components.PrimaryButton
import com.kintaewnee.shop.ui.components.Sheet
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.KType
import com.kintaewnee.shop.ui.theme.W6
import com.kintaewnee.shop.ui.theme.W7
import com.kintaewnee.shop.ui.theme.b
import com.kintaewnee.shop.ui.theme.medium
import com.kintaewnee.shop.ui.theme.semibold
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

// ร้านเก็บเงินเพิ่มด้วย QR ในแชท (docs/CHAT-UI.md ข้อ 12) · คู่กับ ChargeViews.swift และ ChargeCard.tsx, chat/ChargeSheet.tsx · คนส่งเก็บเงินและเช็กสลิปไม่ได้

/** แป้นจำนวนเงิน · ตรงกับ src/lib/money-pad.ts · คิดสตางค์จากตัวหนังสือ ไม่คูณทศนิยม */
internal object MoneyPad {
    const val BACK = "back"
    val rows = listOf(listOf("1", "2", "3"), listOf("4", "5", "6"), listOf("7", "8", "9"), listOf(".", "0", BACK))

    /** ทศนิยมไม่เกิน 2 ตำแหน่ง บาทไม่เกิน 4 หลัก */
    fun press(text: String, key: String): String {
        if (key == BACK) return text.dropLast(1)
        val whole = text.substringBefore(".")
        val part = if ("." in text) text.substringAfter(".") else null
        return when {
            key == "." -> if (part == null) whole.ifEmpty { "0" } + "." else text
            part != null -> if (part.length < 2) text + key else text
            whole == "0" -> key
            else -> if (whole.length < 4) text + key else text
        }
    }

    fun satang(text: String): Int = (text.substringBefore(".").toIntOrNull() ?: 0) * 100 + (text.substringAfter(".", "").padEnd(2, '0').toIntOrNull() ?: 0)
}

/** ตรงกับเซิร์ฟเวอร์ (CHARGE_MIN CHARGE_MAX) */
private const val LEAST = 100
private const val MOST = 50_000

/** ใส่จำนวนเงินแล้วส่ง QR ให้ลูกค้าจ่ายในแชท · start = ข้อความของลูกค้าที่ขอเพิ่ม */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ChargeSheet(orderId: String, who: String, code: String, start: String, onSent: suspend () -> Unit, onDismiss: () -> Unit) {
    val scope = rememberCoroutineScope()
    var text by remember { mutableStateOf("") }
    var note by remember { mutableStateOf(start) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val amount = MoneyPad.satang(text)
    val over = amount > MOST
    val ok = amount in LEAST..MOST
    val shown = text.ifEmpty { "0" }
    Sheet(onDismiss, "เก็บเงินเพิ่ม", locked = busy, footer = { close ->
        PrimaryButton(if (ok) "ส่ง QR ${baht(amount)} ในแชท" else "ส่ง QR ในแชท", enabled = ok && !busy, height = 52.dp) {
            busy = true
            error = null
            scope.launch {
                try {
                    Api.run("POST", "/orders/$orderId/charges", mapOf("amount" to amount, "note" to note.trim()))
                    Feedback.success()
                    onSent()
                    busy = false
                    close()
                } catch (e: CancellationException) { throw e } catch (e: Exception) {
                    busy = false
                    error = e.message
                }
            }
        }
    }) {
        Column(Modifier.align(Alignment.CenterHorizontally).widthIn(max = 460.dp).fillMaxWidth(), Arrangement.spacedBy(14.dp)) {
            Column(Modifier.fillMaxWidth().heightIn(min = 124.dp), Arrangement.spacedBy(4.dp, Alignment.CenterVertically), Alignment.CenterHorizontally) {
                T("$who · ออเดอร์ #$code", KType.subheadline, K.colors.muted, align = TextAlign.Center)
                T("$shown฿", b(56, W7), modifier = Modifier.semantics { contentDescription = "จำนวนเงิน $shown บาท" }, maxLines = 1)
                (if (over) "เก็บได้ไม่เกิน ${baht(MOST)} ต่อครั้ง" else error)?.let { T(it, KType.subheadline, K.colors.bad, align = TextAlign.Center) }
            }
            Field("หมายเหตุ (ไม่ใส่ก็ได้)", note, { note = it.take(140) }, placeholder = "เช่น ค่าส่งเพิ่ม")
            // กำลังพิมพ์หมายเหตุ: แป้นพิมพ์ของเครื่องขึ้นแทนแป้นตัวเลข
            if (!WindowInsets.isImeVisible) Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                MoneyPad.rows.forEach { row ->
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        row.forEach { k ->
                            Box(
                                Modifier.weight(1f).heightIn(min = 54.dp).tap { Feedback.tap(); error = null; text = MoneyPad.press(text, k) }.clip(RoundedCornerShape(12.dp)).background(K.colors.surface)
                                    .semantics { if (k == MoneyPad.BACK) contentDescription = "ลบตัวท้าย" else if (k == ".") contentDescription = "จุดทศนิยม" },
                                Alignment.Center,
                            ) { if (k == MoneyPad.BACK) Ic(Icons.AutoMirrored.Outlined.Backspace, 24.dp, K.colors.ink) else T(k, b(24, W6)) }
                        }
                    }
                }
            }
        }
    }
}

/** การ์ด "ขอเก็บเงินเพิ่ม" ฝั่งร้าน · courier = คนส่งเห็นการ์ดแต่ไม่มีปุ่มและไม่เห็นสลิป */
@Composable
internal fun ChargeCard(ex: OrderExtra, courier: Boolean, busy: Boolean, onSlip: () -> Unit, act: (String, Map<String, Any?>) -> Unit) {
    val checking = ex.status == "paid_review"
    var asking by remember { mutableStateOf(false) }
    when (ex.status) {
        "paid" -> return DoneCard("จ่ายเพิ่มแล้ว ${baht(ex.amount)}", time = ex.updatedAt?.let(BKK::time))
        "rejected" -> return DoneCard("ลูกค้าไม่จ่าย ${baht(ex.amount)}", ok = false)
        "cancelled" -> return DoneCard(if (ex.ended == true) "ปิดการเก็บเงินเพิ่มแล้ว" else "ร้านยกเลิกการเก็บเงินเพิ่ม", ok = false)
    }
    val status = if (checking) (if (courier) "หน้าร้านกำลังเช็ก" else "รอเช็กเงิน") else if (ex.hasSlip) "รอสลิปใหม่" else "รอลูกค้าจ่าย"
    ChatCard("ขอเก็บเงินเพิ่ม", status to K.colors.warn) {
        if (!ex.note.isNullOrEmpty()) T(ex.note, KType.body, modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(K.colors.fill).padding(horizontal = 12.dp, vertical = 8.dp))
        CardRow("ยอด", baht(ex.amount))
        if (courier) return@ChatCard
        if (checking) {
            Row(
                Modifier.fillMaxWidth().heightIn(min = 56.dp).tap(!busy, onClick = onSlip).clip(RoundedCornerShape(12.dp)).background(K.colors.fill).padding(start = 8.dp, end = 12.dp, top = 8.dp, bottom = 8.dp),
                Arrangement.spacedBy(10.dp), Alignment.CenterVertically,
            ) {
                Box(Modifier.size(38.dp, 40.dp).clip(RoundedCornerShape(8.dp)).background(K.colors.surface), Alignment.Center) { Ic(Icons.Outlined.Description, 18.dp, K.colors.ink) }
                Column(Modifier.weight(1f)) {
                    T("สลิปของลูกค้า", KType.subheadline.medium())
                    ex.slipUploadedAt?.let { T("แนบเมื่อ ${BKK.time(it)}", KType.footnote, K.colors.muted) }
                }
                T("ดูสลิป", KType.subheadline.semibold(), K.colors.brand)
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                CardButton("ไม่พบเงินเข้า", Modifier.weight(1f), enabled = !busy) { asking = true }
                CardButton("ได้รับเงินแล้ว", Modifier.weight(1f), main = true, enabled = !busy) { act("confirm", mapOf("ok" to true)) }
            }
        } else if (ex.hasSlip) Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            CardButton("ยกเลิก", Modifier.weight(1f), enabled = !busy) { act("cancel", emptyMap()) }
            CardButton("ได้รับเงินแล้ว", Modifier.weight(1f), enabled = !busy) { act("confirm", mapOf("ok" to true)) }
        } else CardButton("ยกเลิก", enabled = !busy) { act("cancel", emptyMap()) }
    }
    if (asking) ChatAskSheet("ไม่พบเงิน ${baht(ex.amount)} ใช่ไหม", "เช็กในแอปธนาคารก่อน ลูกค้าจะต้องแนบสลิปใหม่", "ไม่พบเงินเข้า", "กลับไปเช็ก", onClose = { asking = false }) { act("confirm", mapOf("ok" to false)) }
}
