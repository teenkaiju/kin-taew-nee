package com.kintaewnee.customer.ui.screens

import android.content.Context
import android.graphics.Bitmap
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.kintaewnee.customer.AppState
import com.kintaewnee.customer.api.Api
import com.kintaewnee.customer.api.OrderExtra
import com.kintaewnee.customer.store.ImageEncoder
import com.kintaewnee.customer.store.QrImage
import com.kintaewnee.customer.store.SlipReader
import com.kintaewnee.customer.ui.baht
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType
import com.kintaewnee.customer.ui.timeText
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable

// ร้านขอเก็บเงินเพิ่มในแชท (docs/CHAT-UI.md ข้อ 12): QR อยู่ในการ์ด แนบสลิป หรือไม่จ่าย · จบแล้วเหลือบรรทัดเดียว
// คู่กับ ChargeCard.swift และ ChargeCard.tsx · การจ่ายส่วนเพิ่ม (QR และแนบสลิป) ใช้ร่วมกับแผ่นจ่ายของการ์ดขอเพิ่มเมนู

@Serializable internal data class ExtraQr(val payload: String, val amount: Int, val promptpayName: String? = null)

/** QR พร้อมเพย์ปัจจุบันของร้าน ยอดส่วนเพิ่มเท่านั้น · คืนรูปกับชื่อบัญชี */
internal suspend fun loadExtraQr(orderId: String, extraId: String): Pair<Bitmap, String?> {
    SlipReader.warm(AppState.context)
    val r = Api.get<ExtraQr>("/orders/$orderId/extras/$extraId/qr")
    return withContext(Dispatchers.Default) { QrImage.bitmap(r.payload) } to r.promptpayName
}

/** แนบสลิปส่วนเพิ่ม · step = บอกว่าถึงขั้นไหน · อ่าน QR บนสลิปไม่ได้ = ผิดพลาดพร้อมวิธีแก้ */
internal suspend fun sendExtraSlip(ctx: Context, orderId: String, extraId: String, uri: Uri, step: (String) -> Unit) {
    step("กำลังอ่านสลิป…")
    val bmp = ImageEncoder.load(ctx, uri, 2400)
    val code = ImageEncoder.readQr(bmp)
    if (code.isEmpty()) throw IllegalStateException("อ่าน QR บนสลิปไม่ได้ ใช้รูปสลิปเต็มที่บันทึกจากแอปธนาคาร (ไม่ครอป ไม่ถ่ายจากจอ)")
    val words = SlipReader.read(ctx, bmp)
    step("กำลังส่งสลิป…")
    Api.uploadSlip("/orders/$orderId/extras/$extraId/slip", ImageEncoder.encode(bmp, 1080, 65, gray = true), code, words)
}

@Composable
internal fun ChargeCard(orderId: String, ex: OrderExtra, shopName: String, reload: suspend () -> Unit) {
    val c = K.colors
    // ปิดไปแล้ว แต่โอนก่อนหน้านั้นยังแนบสลิปได้
    val late = ex.status == "cancelled" && ex.canSlip == true
    if (ex.status == "paid") return DoneCard("จ่ายเพิ่มแล้ว ${baht(ex.amount)}", time = ex.updatedAt?.let(::timeText))
    if (ex.status == "rejected") return DoneCard("คุณไม่จ่าย ${baht(ex.amount)}", ok = false)
    if (ex.status == "cancelled" && !late) return DoneCard(if (ex.ended == true) "ปิดการเก็บเงินเพิ่มแล้ว" else "ร้านยกเลิกการเก็บเงินเพิ่ม", ok = false)

    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val haptic = LocalHapticFeedback.current
    var qr by remember(ex.id, ex.amount) { mutableStateOf<Bitmap?>(null) }
    var asking by remember { mutableStateOf(false) }
    // เปิดดู QR อีกครั้งหลังร้านเช็กแล้วไม่พบเงิน
    var again by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf<String?>(null) }
    var saved by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    fun run(first: String, work: suspend () -> Unit) {
        if (busy != null) return
        error = null
        busy = first
        scope.launch {
            try { work() } catch (e: CancellationException) { throw e } catch (e: Exception) { error = e.message }
            reload()
            busy = null
        }
    }
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri: Uri? ->
        if (uri != null) run("กำลังอ่านสลิป…") { sendExtraSlip(ctx, orderId, ex.id, uri) { busy = it } }
    }
    val slip: @Composable (String, Boolean) -> Unit = { title, main ->
        CardButton(busy ?: title, main = main, enabled = busy == null) { picker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) }
    }
    val status = when {
        late -> "ปิดแล้ว" to c.muted
        ex.status == "paid_review" -> "กำลังตรวจ" to c.warn
        ex.hasSlip -> "ยังไม่ผ่าน" to c.bad
        else -> null
    }
    ChatCard("ขอเก็บเงินเพิ่ม", status) {
        when {
            late -> {
                CardAmount("ยอด", ex.amount)
                Text("ถ้ายังไม่ได้โอน ไม่ต้องจ่าย", style = KType.subheadline, color = c.muted)
                slip("โอนไปแล้ว แนบสลิป", false)
            }
            ex.status == "paid_review" -> CardAmount("ยอด", ex.amount)
            ex.hasSlip -> {
                if (again) PayBox(orderId, ex, shopName, qr) { qr = it } else CardAmount("ยอด", ex.amount)
                slip("แนบสลิปใหม่", true)
                CardButton(if (again) "ซ่อน QR" else "ดู QR อีกครั้ง") { again = !again }
            }
            else -> {
                if (ex.note.isNotEmpty()) Text(ex.note, style = KType.body, color = c.ink, modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(c.fill).padding(horizontal = 12.dp, vertical = 8.dp))
                PayBox(orderId, ex, shopName, qr) { qr = it }
                slip("แนบสลิป", true)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    CardButton("ไม่จ่าย", Modifier.weight(1f), enabled = busy == null) { asking = true }
                    CardButton("บันทึก QR", Modifier.weight(1f), enabled = busy == null && qr != null) {
                        val b = qr ?: return@CardButton
                        scope.launch {
                            saved = saveToGallery(ctx, b, "kintaewnee-qr-${ex.id}")
                            error = if (saved) null else "บันทึกรูปไม่สำเร็จ ลองแคปหน้าจอแทน"
                            if (saved) haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                        }
                    }
                }
            }
        }
        if (saved) Text("บันทึก QR ลงคลังรูปแล้ว", style = KType.footnote, color = c.ok)
        error?.let { Text(it, style = KType.footnote, color = c.bad) }
    }
    if (asking) ChatAskSheet(
        "ไม่จ่าย ${baht(ex.amount)} ใช่ไหม", "ร้านจะเห็นว่าคุณไม่จ่ายรายการนี้ ออเดอร์เดิมยังทำต่อตามปกติ", "ไม่จ่ายรายการนี้", "กลับไปหน้า QR", stack = true, onClose = { asking = false },
    ) { run("กำลังส่ง…") { Api.postUnit("/orders/$orderId/extras/${ex.id}/cancel") } }
}

/** QR อยู่บนพื้นขาวเสมอ แม้โหมดมืด (แอปธนาคารสแกนได้) */
@Composable
private fun PayBox(orderId: String, ex: OrderExtra, shopName: String, qr: Bitmap?, onQr: (Bitmap) -> Unit) {
    val shape = RoundedCornerShape(14.dp)
    var failed by remember { mutableStateOf(false) }
    var round by remember { mutableIntStateOf(0) }
    LaunchedEffect(ex.id, ex.amount, round) {
        if (qr != null) return@LaunchedEffect
        failed = false
        try { onQr(loadExtraQr(orderId, ex.id).first) } catch (e: CancellationException) { throw e } catch (e: Exception) { failed = true }
    }
    Column(
        Modifier.fillMaxWidth().clip(shape).background(Color.White).border(1.dp, K.colors.line, shape).padding(start = 12.dp, end = 12.dp, top = 12.dp, bottom = 14.dp),
        Arrangement.spacedBy(4.dp), Alignment.CenterHorizontally,
    ) {
        Box(Modifier.size(190.dp), Alignment.Center) {
            if (qr != null) Image(qr.asImageBitmap(), "QR พร้อมเพย์ของร้าน ยอด ${baht(ex.amount)}", Modifier.fillMaxSize(), filterQuality = FilterQuality.None)
            else if (failed) Box(Modifier.heightIn(min = 48.dp).clickable(role = Role.Button) { round++ }.padding(horizontal = 8.dp), Alignment.Center) { Text("โหลด QR ไม่ได้ ลองใหม่", style = KType.subheadline, color = Color.Black) }
            else CircularProgressIndicator(color = K.colors.brand)
        }
        Text(baht(ex.amount), style = KType.largeTitle, color = Color.Black)
        Text("พร้อมเพย์ของ$shopName", style = KType.footnote, color = Color.Black.copy(alpha = 0.65f), textAlign = TextAlign.Center)
    }
}
