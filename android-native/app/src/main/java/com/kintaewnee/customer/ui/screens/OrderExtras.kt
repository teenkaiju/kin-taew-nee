package com.kintaewnee.customer.ui.screens

import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Paint
import android.graphics.Typeface
import android.net.Uri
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
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Checkbox
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.kintaewnee.customer.AppState
import com.kintaewnee.customer.api.Api
import com.kintaewnee.customer.api.DisputeResponse
import com.kintaewnee.customer.api.OrderDetail
import com.kintaewnee.customer.api.SavedRefundAccount
import com.kintaewnee.customer.api.SavedRefundResponse
import com.kintaewnee.customer.ui.Labels
import com.kintaewnee.customer.ui.LocalNav
import com.kintaewnee.customer.ui.Routes
import com.kintaewnee.customer.ui.baht
import com.kintaewnee.customer.ui.components.Card
import com.kintaewnee.customer.ui.components.ConfirmDialog
import com.kintaewnee.customer.ui.components.ErrorBanner
import com.kintaewnee.customer.ui.components.Field
import com.kintaewnee.customer.ui.components.Loading
import com.kintaewnee.customer.ui.components.NoteBox
import com.kintaewnee.customer.ui.components.PrimaryButton
import com.kintaewnee.customer.ui.components.SecondaryButton
import com.kintaewnee.customer.ui.components.Tone
import com.kintaewnee.customer.ui.components.TopBar
import com.kintaewnee.customer.ui.components.backAction
import com.kintaewnee.customer.ui.nowSec
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType
import com.kintaewnee.customer.ui.theme.semibold
import com.kintaewnee.customer.ui.timeText
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.max
import kotlin.math.roundToInt
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.size
import androidx.compose.ui.text.style.TextAlign
import com.kintaewnee.customer.api.RestQr
import com.kintaewnee.customer.store.QrImage
import com.kintaewnee.customer.store.SlipAsk

// ส่วนเสริมของหน้าออเดอร์ให้ตรงกับเว็บ (FEATURES.md): คืนเงิน · ข้อพิพาท · คิว · สลิปช้า · โทร/แชท · สั่งซ้ำ · โต๊ะ · ใบเสร็จ

/** สลิปค้างตรวจนานเท่านี้ (นาที) แสดงทางเลือกให้ลูกค้า */
private const val SLIP_SLOW_MIN = 15

val BANKS = listOf("กสิกรไทย", "ไทยพาณิชย์", "กรุงเทพ", "กรุงไทย", "กรุงศรี", "ทหารไทยธนชาต", "ออมสิน", "ธ.ก.ส.", "อื่น ๆ")

fun queueLabel(no: Int): String = no.toString().padStart(2, '0')

/** เรื่องคืนเงิน: กรอกบัญชีรับเงินคืน → รอร้านโอน → ร้านแจ้งโอนแล้ว (ดูสลิป กดได้รับ/ยังไม่ได้รับ) → เสร็จ/แอดมินตรวจ */
@Composable
fun RefundBlock(d: OrderDetail, onChange: () -> Unit) {
    val r = d.refund ?: return
    val c = K.colors
    val nav = LocalNav.current
    val scope = rememberCoroutineScope()
    val me by AppState.session.me.collectAsState()
    val canSave = me?.user != null && me?.user?.isDemo != true
    var channel by remember { mutableStateOf("promptpay") }
    var accountNo by remember { mutableStateOf("") }
    var accountName by remember { mutableStateOf("") }
    var bank by remember { mutableStateOf(BANKS[0]) }
    var bankMenu by remember { mutableStateOf(false) }
    var save by remember { mutableStateOf(false) }
    var saved by remember { mutableStateOf<SavedRefundAccount?>(null) }
    var useSaved by remember { mutableStateOf(false) }
    var disputeNote by remember { mutableStateOf("") }
    var askDispute by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val orderId = d.order.id

    LaunchedEffect(r.status, canSave) {
        if (r.status != "awaiting_info" || !canSave) return@LaunchedEffect
        val s = runCatching { Api.get<SavedRefundResponse>("/account/refund-account") }.getOrNull()?.saved ?: return@LaunchedEffect
        saved = s
        useSaved = true
        // เปลี่ยนไปกรอกบัญชีอื่น: เติมช่องทาง ธนาคาร ชื่อบัญชีไว้ให้ (เลขบัญชีกรอกใหม่)
        channel = s.channel
        s.bank?.let { bank = it }
        accountName = s.accountName
    }

    fun run(block: suspend () -> Unit) {
        scope.launch {
            busy = true; error = null
            try { block(); onChange() } catch (e: Exception) { error = e.message }
            busy = false
        }
    }
    val channelText = { ch: String? -> if (ch == "bank") "บัญชีธนาคาร" else "พร้อมเพย์" }

    @Composable
    fun Header() {
        Box(Modifier.fillMaxWidth().clip(RoundedCornerShape(K.radius)).background(c.badBg).padding(14.dp)) {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(r.reason, style = KType.callout, color = c.bad)
                Text("คืน ${baht(r.amount)}", style = KType.title.semibold(), color = c.bad)
                if (r.status == "awaiting_transfer") {
                    val h = r.deadlineAt?.let { max(0.0, (it - nowSec()) / 3600.0).roundToInt() }
                    if (h != null) Text("ร้านต้องโอนคืนภายใน $h ชม.", style = KType.footnote, color = c.bad)
                }
            }
        }
    }

    when (r.status) {
        "awaiting_info" -> Card {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(r.reason, style = KType.title3.semibold(), color = c.ink)
                Text("คุณจะได้เงินคืน ${baht(r.amount)}", style = KType.callout, color = c.muted)
                Text("ร้านต้องโอนคืนภายใน 24 ชม. หลังได้ข้อมูล", style = KType.footnote, color = c.muted)
                Text("รับเงินคืนทางไหน", style = KType.headline, color = c.ink)
                val sv = saved
                if (useSaved && sv != null) {
                    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).border(1.5.dp, c.ink, RoundedCornerShape(12.dp)).padding(12.dp)) {
                        Text(
                            (if (sv.channel == "bank") "บัญชีธนาคาร · ${sv.bank.orEmpty()}" else "พร้อมเพย์") + " " + sv.accountHint.orEmpty(),
                            style = KType.callout, color = c.ink,
                        )
                        Text(sv.accountName, style = KType.footnote, color = c.muted)
                        Text("บัญชีที่บันทึกไว้", style = KType.footnote, color = c.muted)
                    }
                    TextButton(onClick = { useSaved = false }) { Text("ใช้บัญชีอื่น", color = c.brand, style = KType.callout) }
                } else {
                    listOf("promptpay" to "พร้อมเพย์", "bank" to "บัญชีธนาคาร").forEach { (k, label) ->
                        Row(
                            Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp))
                                .border(if (channel == k) 1.5.dp else 1.dp, if (channel == k) c.ink else c.line, RoundedCornerShape(12.dp))
                                .clickable { channel = k }.padding(horizontal = 6.dp, vertical = 2.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            RadioButton(selected = channel == k, onClick = { channel = k })
                            Column {
                                Text(label, style = KType.callout, color = c.ink)
                                if (k == "promptpay") Text("เบอร์โทรหรือเลขบัตรประชาชน", style = KType.footnote, color = c.muted)
                            }
                        }
                    }
                    if (channel == "bank") {
                        Box {
                            SecondaryButton("ธนาคาร: $bank", onClick = { bankMenu = true })
                            DropdownMenu(expanded = bankMenu, onDismissRequest = { bankMenu = false }) {
                                BANKS.forEach { b -> DropdownMenuItem(text = { Text(b) }, onClick = { bank = b; bankMenu = false }) }
                            }
                        }
                    }
                    Field(
                        accountNo, { accountNo = it.filter { ch -> ch.isDigit() || ch == '-' } },
                        label = if (channel == "promptpay") "เบอร์โทรหรือเลขบัตรที่ผูกพร้อมเพย์" else "เลขบัญชี",
                        keyboard = KeyboardType.Number,
                    )
                    Text("เข้ารหัสไว้ และลบเมื่อได้รับเงินแล้ว", style = KType.footnote, color = c.muted)
                    Field(accountName, { accountName = it }, label = "ชื่อบัญชี (ชื่อ-นามสกุล ตามบัญชี)")
                    if (canSave) {
                        Row(Modifier.clickable { save = !save }, verticalAlignment = Alignment.CenterVertically) {
                            Checkbox(checked = save, onCheckedChange = { save = it })
                            Text(if (sv != null) "บันทึกไว้ใช้ครั้งหน้า (แทนบัญชีเดิม)" else "บันทึกไว้ใช้ครั้งหน้า", style = KType.callout, color = c.ink)
                        }
                        if (save) Text("เก็บแบบเข้ารหัสในบัญชีของคุณ ลบได้ที่หน้าบัญชี", style = KType.footnote, color = c.muted)
                    }
                    if (sv != null) TextButton(onClick = { useSaved = true }) { Text("ใช้บัญชีที่บันทึกไว้ ${sv.accountHint.orEmpty()}", color = c.brand, style = KType.callout) }
                }
                NoteBox("ร้านเห็นข้อมูลนี้เฉพาะตอนโอนคืนออเดอร์นี้ และระบบลบทิ้งเมื่อปิดเรื่อง", Tone.Info)
                ErrorBanner(error)
                val ready = (useSaved && saved != null) || (accountNo.isNotBlank() && accountName.isNotBlank())
                PrimaryButton("ส่งให้ร้านโอนคืน", orange = true, enabled = ready && !busy, onClick = {
                    run {
                        val body: Map<String, Any?> = if (useSaved && saved != null) mapOf("use_saved" to true)
                        else mapOf("channel" to channel, "account_no" to accountNo, "account_name" to accountName, "bank" to bank, "save" to (canSave && save))
                        Api.postUnit("/orders/$orderId/refund-info", body)
                    }
                })
                TextButton(onClick = { nav.navigate(Routes.shop(d.shop.id)) }) { Text("เลือกเมนูอื่นจากร้านนี้", color = c.brand, style = KType.callout) }
            }
        }
        "awaiting_transfer" -> Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Header()
            NoteBox("ส่งข้อมูลแล้ว: ${channelText(r.channel)} ${r.accountHint.orEmpty()} · รอร้านโอนและแนบสลิป", Tone.Info)
        }
        "sent" -> Card {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("ร้านแจ้งว่าโอนคืนแล้ว", style = KType.subheadline, color = c.muted)
                Text(baht(r.amount), style = KType.largeTitle, color = c.ink)
                r.accountHint?.let { Text("เข้า${channelText(r.channel)} $it", style = KType.footnote, color = c.muted) }
                if (r.hasSlip == true) RefundSlip(orderId)
                NoteBox("ถ้าไม่กดภายใน 3 วัน ระบบจะถือว่าได้รับแล้ว แล้วลบเลขบัญชีของคุณออกจากระบบ", Tone.Info)
                Text("ยังไม่ได้รับเงิน?", style = KType.headline, color = c.ink)
                Field(disputeNote, { if (it.length <= 500) disputeNote = it }, label = "เล่าให้ทีมงานฟัง เช่น เช็กแอปธนาคารแล้วไม่มีเงินเข้า", singleLine = false, minLines = 3)
                ErrorBanner(error)
                PrimaryButton("ได้รับเงินคืนแล้ว", enabled = !busy, onClick = { run { Api.postUnit("/orders/$orderId/refund-received") } })
                SecondaryButton("ยังไม่ได้รับ ส่งให้ทีมงาน", enabled = !busy, onClick = { askDispute = true })
            }
        }
        else -> Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Header()
            NoteBox(if (r.status == "done") "คืนเงินเรียบร้อย" else "แอดมินกำลังตรวจสอบเรื่องคืนเงิน", if (r.status == "done") Tone.Ok else Tone.Warn)
        }
    }
    if (askDispute) {
        ConfirmDialog(
            title = "แจ้งแอดมินว่ายังไม่ได้รับเงินคืน?", confirm = "ส่งให้ทีมงาน", danger = false,
            onConfirm = { run { Api.postUnit("/orders/$orderId/refund-not-received", mapOf("note" to disputeNote)) } },
            onDismiss = { askDispute = false },
        )
    }
}

/** สลิปโอนคืนจากร้าน (ต้องแนบ token) · แตะเพื่อดูเต็ม */
@Composable
private fun RefundSlip(orderId: String) {
    val ctx = LocalContext.current
    var bmp by remember { mutableStateOf<Bitmap?>(null) }
    var full by remember { mutableStateOf(false) }
    LaunchedEffect(orderId) {
        bmp = runCatching { Api.raw("/orders/$orderId/refund-slip").let { BitmapFactory.decodeByteArray(it, 0, it.size) } }.getOrNull()
    }
    val b = bmp ?: return
    Image(
        b.asImageBitmap(), "สลิปโอนคืนจากร้าน (แตะเพื่อขยาย)",
        Modifier.fillMaxWidth().heightIn(max = if (full) 900.dp else 260.dp).clip(RoundedCornerShape(12.dp)).clickable { full = !full },
        contentScale = if (full) ContentScale.FillWidth else ContentScale.Crop,
    )
    if (full) {
        val scope = rememberCoroutineScope()
        var saved by remember { mutableStateOf(false) }
        TextButton(onClick = { scope.launch { saved = saveToGallery(ctx, b, "refund-$orderId") } }) {
            Text(if (saved) "บันทึกรูปแล้ว" else "บันทึกรูปสลิป", color = K.colors.brand, style = KType.callout)
        }
    }
}

/** ข้อพิพาทเรื่องเงิน: ให้เจ้าของสลิปกดยินยอมให้แอดมินดูสลิปเฉพาะเรื่องนี้ */
@Composable
fun DisputeCard(orderId: String, refreshKey: Any?) {
    val c = K.colors
    val scope = rememberCoroutineScope()
    var dispute by remember { mutableStateOf<DisputeResponse.Dispute?>(null) }
    var ask by remember { mutableStateOf(false) }
    suspend fun load() { dispute = runCatching { Api.get<DisputeResponse>("/orders/$orderId/dispute") }.getOrNull()?.dispute }
    LaunchedEffect(orderId, refreshKey) { load() }
    val x = dispute ?: return
    Box(Modifier.fillMaxWidth().clip(RoundedCornerShape(K.radius)).background(c.warnBg).padding(14.dp)) {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(if (x.kind == "payment_not_received") "ร้านแจ้งว่าไม่ได้รับเงิน" else "ลูกค้าแจ้งว่ายังไม่ได้เงินคืน", style = KType.headline, color = c.warn)
            Text("แอดมินกำลังตรวจเรื่องนี้ แอดมินมองไม่เห็นข้อมูลเงินของคุณ เว้นแต่คุณยินยอมให้ดูสลิปของออเดอร์นี้เท่านั้น", style = KType.footnote, color = c.ink)
            when {
                x.slipShared -> Text("✓ ยินยอมให้แอดมินดูสลิปแล้ว (หมดสิทธิ์ดูเมื่อปิดเรื่อง)", style = KType.footnote, color = c.ok)
                x.canShare -> SecondaryButton("ยินยอมให้แอดมินดูสลิป", onClick = { ask = true })
            }
        }
    }
    if (ask) ConfirmDialog(
        title = "ให้แอดมินดูสลิปของออเดอร์นี้เพื่อตัดสินเรื่องนี้?", confirm = "ยินยอม", danger = false,
        onConfirm = { scope.launch { runCatching { Api.postUnit("/orders/$orderId/dispute/share-slip") }; load() } },
        onDismiss = { ask = false },
    )
}

/** เลขคิวตัวใหญ่ + ก่อนหน้าอีกกี่คิว/รอสลิปมากี่นาที + คิวที่ร้านเรียกล่าสุด */
@Composable
fun QueueHero(d: OrderDetail) {
    val c = K.colors
    val o = d.order
    val q = d.queue ?: return
    val no = q.no ?: return
    val slipWaiting = o.status == "slip_review" && q.slipWaitMin != null
    Box(Modifier.fillMaxWidth().clip(RoundedCornerShape(K.radius)).background(if (slipWaiting) c.warnBg else c.brandTint).padding(16.dp)) {
        Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text("เลขคิวของคุณ", style = KType.footnote, color = c.muted)
            Text(queueLabel(no), style = KType.largeTitle, color = c.ink)
            val line = when {
                o.status == "ready" || o.status == "served" -> "ถึงคิวคุณแล้ว"
                slipWaiting -> if (o.slipCheck?.autoPassed == true) "สลิปผ่านแล้ว · รอร้านรับออเดอร์ ${q.slipWaitMin} นาที" else "รอร้านตรวจสลิป · ส่งมาแล้ว ${q.slipWaitMin} นาที"
                else -> q.aheadText
            }
            Text(line, style = KType.callout.semibold(), color = c.ink)
            q.calling?.let { Text("ร้านเรียกคิวล่าสุด ${queueLabel(it)}", style = KType.footnote, color = c.muted) }
        }
    }
}

/** สลิปค้างตรวจนาน / ยอดในสลิปไม่ตรง / ร้านยืนยันรับเงิน (เป๋าตัง) */
@Composable
fun SlipNotices(d: OrderDetail, onCancel: () -> Unit) {
    val c = K.colors
    val o = d.order
    if (o.status != "slip_review") return
    val wait = d.queue?.slipWaitMin
    if (o.payMethod != "payshop" && wait != null && wait >= SLIP_SLOW_MIN) {
        Box(Modifier.fillMaxWidth().clip(RoundedCornerShape(K.radius)).background(c.warnBg).padding(14.dp)) {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("ร้านยังไม่ได้ตรวจสลิป", style = KType.headline, color = c.warn)
                Text("เราแจ้งเตือนร้านซ้ำให้แล้ว · ทักร้านในแชท หรือยกเลิกเพื่อขอเงินคืนได้", style = KType.footnote, color = c.ink)
                SecondaryButton("ยกเลิกและขอเงินคืน", onClick = onCancel)
            }
        }
    }
    val sc = o.slipCheck
    val rest = sc?.rest
    if (rest != null) {
        if (rest.done != true) PayRestCard(o.id, rest)
    } else if (sc?.amountMatch == false && sc.amountRead != null) {
        NoteBox(
            "ยอดในสลิปไม่ตรงกับยอดออเดอร์: สลิป ${baht(sc.amountRead)} · ต้องจ่าย ${baht(o.total)} ร้านจะเช็กแอปธนาคารแล้วตอบภายในไม่กี่นาที ถ้าโอนไม่ครบ โอนส่วนที่ขาดแล้วส่งรูปสลิปในแชท",
            Tone.Warn,
        )
    }
    if (o.payMethod == "payshop") NoteBox("รอร้านยืนยันรับเงิน · ร้านเช็กยอดในแอปถุงเงิน แล้วกดยืนยัน", Tone.Info)
}

/** โอนมาขาด: จ่ายเฉพาะส่วนที่เหลือแล้วแนบสลิปใบที่สอง · คู่กับ PayRestCard ใน OrderExtras.swift */
@Composable
fun PayRestCard(orderId: String, rest: OrderDetail.SlipCheck.Rest) {
    val c = K.colors
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var sentNow by remember(orderId) { mutableStateOf(false) }
    var qr by remember(orderId) { mutableStateOf<Bitmap?>(null) }
    var name by remember(orderId) { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf<String?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    val sent = sentNow || rest.sent == true
    LaunchedEffect(orderId, sent) {
        if (sent || qr != null) return@LaunchedEffect
        try {
            val r = Api.get<RestQr>("/orders/$orderId/rest-qr")
            name = r.promptpayName
            qr = QrImage.bitmap(r.payload)
        } catch (e: Exception) { error = e.message }
    }
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri: Uri? ->
        if (uri == null) return@rememberLauncherForActivityResult
        scope.launch {
            error = null
            busy = "กำลังอ่านสลิป…"
            try {
                sendSlip(ctx, uri, orderId, "rest-slip") { busy = "กำลังส่งสลิป…" }
                sentNow = true
            } catch (e: Exception) { error = e.message ?: "ส่งสลิปไม่สำเร็จ" }
            busy = null
        }
    }
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(K.radius)).background(c.warnBg).padding(14.dp), Arrangement.spacedBy(10.dp), Alignment.CenterHorizontally) {
        Text(if (sent) "ส่งสลิปส่วนที่ขาดแล้ว" else "โอนมา ${baht(rest.paid)} ยังขาดอีก ${baht(rest.due)}", style = KType.headline, color = c.warn)
        Text(if (sent) "ร้านกำลังเช็กยอดที่เหลือ ถ้าส่งผิดใบแนบใหม่ได้" else "จ่ายเฉพาะส่วนที่ขาด แล้วแนบสลิปใบใหม่", style = KType.footnote, color = c.ink, textAlign = TextAlign.Center)
        val image = qr
        if (!sent && image != null) {
            Image(image.asImageBitmap(), "QR พร้อมเพย์ ยอด ${baht(rest.due)}", Modifier.size(200.dp).clip(RoundedCornerShape(12.dp)))
            name?.let { Text("ชื่อในแอปธนาคารต้องเป็น $it ไม่ตรงอย่าโอน", style = KType.footnote, color = c.ink, textAlign = TextAlign.Center) }
            SaveQrButton(image, "qr-rest-$orderId")
        } else if (!sent && error == null) Box(Modifier.size(200.dp), Alignment.Center) { Loading() }
        PrimaryButton(busy ?: if (sent) "แนบสลิปใหม่" else "แนบสลิปส่วนที่ขาด", { picker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) }, Modifier.fillMaxWidth(), orange = true, enabled = busy == null)
        ErrorBanner(error)
    }
}

/** QR หมดอายุและยังไม่ได้โอน: ขอใหม่ในออเดอร์เดิม ราคาเดิม (POST /orders/:id/new-qr) · โอนไปแล้วให้แนบสลิป ไม่ต้องขอใหม่ */
@Composable
fun NewQrButton(d: OrderDetail, onDone: suspend () -> Unit) {
    if (d.live?.renew != true) return
    val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val ask = {
        if (!busy) scope.launch {
            busy = true
            error = null
            try { Api.postUnit("/orders/${d.order.id}/new-qr"); onDone() } catch (e: Exception) { error = e.message }
            busy = false
        }
        Unit
    }
    // กด "ขอ QR ใหม่" จากแจ้งเตือนสด
    val asked by SlipAsk.renew.collectAsState()
    LaunchedEffect(asked) { if (asked == d.order.id) { SlipAsk.renew.value = null; ask() } }
    SecondaryButton(if (busy) "กำลังขอ QR…" else "ยังไม่ได้โอน ขอ QR ใหม่", onClick = ask)
    ErrorBanner(error)
}

/** ปุ่มโทรหาร้าน + แชทกับร้าน */
@Composable
fun ContactRow(d: OrderDetail) {
    val ctx = LocalContext.current
    val nav = LocalNav.current
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        d.shop.phone?.takeIf { it.isNotBlank() }?.let { phone ->
            SecondaryButton("โทรหาร้าน", modifier = Modifier.weight(1f), onClick = {
                runCatching { ctx.startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:$phone"))) }
            })
        }
        val unread = d.chatUnread ?: 0
        SecondaryButton(if (unread > 0) "แชทกับร้าน ($unread)" else "แชทกับร้าน", modifier = Modifier.weight(1f), onClick = { nav.navigate(Routes.chat(d.order.id)) })
    }
}

/** สั่งซ้ำ: ใส่เมนูเดิมพร้อมตัวเลือกเดิมลงตะกร้า แล้วไปหน้ายืนยัน */
fun reorder(d: OrderDetail, go: (String) -> Unit) {
    for (i in d.items) {
        if (i.menuItemId.isBlank()) continue
        AppState.cart.addLine(d.shop.id, i.menuItemId, i.name, i.price, i.choices.orEmpty(), i.optionsText.orEmpty(), i.note.orEmpty(), i.qty)
    }
    go(Routes.checkout(d.shop.id))
}

@Composable
fun ReorderBlock(d: OrderDetail) {
    val nav = LocalNav.current
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        SecondaryButton("สั่งซ้ำ", onClick = { reorder(d) { nav.navigate(it) } })
        Text("สั่งซ้ำ = ใส่เมนูเดิมพร้อมตัวเลือกเดิมลงตะกร้า ราคาคิดใหม่ตามเมนูปัจจุบัน", style = KType.footnote, color = K.colors.muted)
        SecondaryButton("แจ้งปัญหาออเดอร์นี้", onClick = { nav.navigate(Routes.problem(d.order.id)) })
    }
}

/** กินที่ร้านเป็นรอบ: ทุกรอบของโต๊ะนี้ แต่ละรอบจ่ายแยก + ยอดรวมทั้งโต๊ะ · สั่งเพิ่ม */
@Composable
fun TableRoundsCard(d: OrderDetail) {
    val c = K.colors
    val nav = LocalNav.current
    val rounds = d.rounds.orEmpty()
    if (d.order.method != "dinein" || rounds.isEmpty()) return
    val live = rounds.filter { it.status != "cancelled" && it.status != "rejected" }
    val idx = rounds.indexOfFirst { it.id == d.order.id }
    Card {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row {
                Text("ที่สั่งไปแล้วในโต๊ะนี้", style = KType.headline, color = c.ink, modifier = Modifier.weight(1f))
                Text("รอบที่ ${idx + 1} จาก ${rounds.size}", style = KType.footnote, color = c.muted)
            }
            rounds.forEachIndexed { i, r ->
                val current = r.id == d.order.id
                Row(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp))
                        .border(if (current) 1.5.dp else 1.dp, if (current) c.ink else c.line, RoundedCornerShape(12.dp))
                        .clickable(enabled = !current) { nav.navigate(Routes.order(r.id)) }.padding(12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(Modifier.weight(1f)) {
                        Text("รอบที่ ${i + 1} · #${r.code}", style = KType.callout.semibold(), color = c.ink)
                        Text(Labels.status(r.status), style = KType.footnote, color = c.muted)
                    }
                    Text(baht(r.total), style = KType.callout, color = c.ink)
                }
            }
            Row {
                Text("รวมทั้งโต๊ะ", style = KType.headline, color = c.ink, modifier = Modifier.weight(1f))
                Text(baht(live.sumOf { it.total }), style = KType.headline, color = c.ink)
            }
            NoteBox("สั่งเพิ่มแต่ละรอบจ่ายแยกกันด้วยพร้อมเพย์ ร้านเห็นทุกรอบในออเดอร์เดียวของโต๊ะนี้", Tone.Info)
            if (!d.isTerminal) PrimaryButton("สั่งเพิ่ม", onClick = { nav.navigate(Routes.shop(d.shop.id)) })
        }
    }
}

/** ใบเสร็จ: ดูในแอป · บันทึกเป็นรูป (วาดในเครื่อง) · แชร์ */
@Composable
fun ReceiptScreen(orderId: String) {
    val c = K.colors
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var d by remember { mutableStateOf<OrderDetail?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var note by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(orderId) { try { d = Api.get("/orders/$orderId") } catch (e: Exception) { error = e.message } }
    Column(Modifier.fillMaxSize().background(c.bgSoft)) {
        TopBar(title = d?.let { "ใบเสร็จ #${it.order.code}" } ?: "ใบเสร็จ", onBack = backAction())
        val x = d
        if (x == null) { if (error != null) ErrorBanner(error, Modifier.padding(16.dp)) else Loading(); return@Column }
        val o = x.order
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp).navigationBarsPadding(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            if (!o.hasReceipt) { NoteBox("ใบเสร็จออกได้หลังร้านยืนยันเงินเข้า", Tone.Info); return@Column }
            val lines = receiptLines(x)
            val meta = receiptMeta(x)
            Card {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(x.shop.name, style = KType.title3.semibold(), color = c.ink)
                    x.shop.phone?.let { Text(it, style = KType.footnote, color = c.muted) }
                    Box(Modifier.fillMaxWidth().padding(vertical = 4.dp).background(c.line).heightIn(min = 1.dp, max = 1.dp))
                    lines.forEach { (a, b) -> Row { Text(a, style = KType.callout, color = c.ink, modifier = Modifier.weight(1f)); Text(b, style = KType.callout, color = c.ink) } }
                    Box(Modifier.fillMaxWidth().padding(vertical = 4.dp).background(c.line).heightIn(min = 1.dp, max = 1.dp))
                    Row { Text("รวม", style = KType.headline, color = c.ink, modifier = Modifier.weight(1f)); Text(baht(o.total), style = KType.headline, color = c.ink) }
                    meta.forEach { Text(it, style = KType.footnote, color = c.muted) }
                    Text("สั่ง ${receiptWhen(o.createdAt)}", style = KType.footnote, color = c.muted)
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                PrimaryButton("บันทึกเป็นรูป", modifier = Modifier.weight(1f), onClick = {
                    scope.launch { note = if (saveToGallery(ctx, drawReceipt(x), "receipt-${o.code}")) "บันทึกรูปใบเสร็จแล้ว" else "บันทึกไม่สำเร็จ แคปหน้าจอแทนได้" }
                })
                SecondaryButton("แชร์", modifier = Modifier.weight(1f), onClick = { scope.launch { shareReceipt(ctx, drawReceipt(x), o.code) } })
            }
            note?.let { NoteBox(it, Tone.Ok) }
            Text("ใบเสร็จนี้ไม่ใช่ใบกำกับภาษี · ออกโดยแอปจากข้อมูลออเดอร์", style = KType.footnote, color = c.muted)
        }
    }
}

private fun receiptWhen(s: Long) = com.kintaewnee.customer.ui.withThaiYear(Date(s * 1000), "d MMM", java.util.TimeZone.getDefault()) + " " + SimpleDateFormat("HH:mm", Locale("th", "TH")).format(Date(s * 1000))

private fun receiptLines(d: OrderDetail): List<Pair<String, String>> {
    val o = d.order
    return buildList {
        d.items.forEach { add("${it.name}${it.optionsText?.takeIf { s -> s.isNotBlank() }?.let { s -> " ($s)" } ?: ""} ×${it.qty}" to baht(it.price * it.qty)) }
        o.deliveryFee?.takeIf { it > 0 }?.let { add("ค่าส่ง" to baht(it)) }
        o.discount?.takeIf { it > 0 }?.let { add("ส่วนลดโค้ด" to "−" + baht(it)) }
        o.promoDiscount?.takeIf { it > 0 }?.let { add("ส่วนลดโปรโมชัน" to "−" + baht(it)) }
    }
}

private fun receiptMeta(d: OrderDetail): List<String> {
    val o = d.order
    return buildList {
        add((if (o.payMethod == "payshop") "จ่ายผ่านเป๋าตัง" else "จ่ายด้วยพร้อมเพย์") + " · ร้านยืนยันเงินเข้า " + receiptWhen(o.paidAt ?: 0))
        add(Labels.method(o.method) + ((o.queueNo ?: d.queue?.no)?.let { " · คิว ${queueLabel(it)}" } ?: "") + " · " + Labels.status(o.status))
        d.refund?.let { add("คืนเงิน ${baht(it.amount)} · " + if (it.status == "done") "คืนแล้ว" else "กำลังดำเนินการ") }
    }
}

/** วาดใบเสร็จเป็นรูป (ไม่ส่งข้อมูลออกนอกเครื่อง) */
private fun drawReceipt(d: OrderDetail): Bitmap {
    val scale = 3f
    val w = 360
    val pad = 20f
    val lines = receiptLines(d)
    val meta = receiptMeta(d) + "ไม่ใช่ใบกำกับภาษี · ออกโดยแอปกินแถวนี้จากข้อมูลออเดอร์"
    val h = (pad * 2 + (7 + lines.size + meta.size) * 26 + 40).toInt()
    val bmp = Bitmap.createBitmap((w * scale).toInt(), (h * scale).toInt(), Bitmap.Config.ARGB_8888)
    val g = android.graphics.Canvas(bmp)
    g.scale(scale, scale)
    g.drawColor(android.graphics.Color.WHITE)
    val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFF111827.toInt() }
    var y = pad + 20
    fun center(s: String, px: Float, bold: Boolean = false) {
        paint.textSize = px; paint.typeface = if (bold) Typeface.DEFAULT_BOLD else Typeface.DEFAULT; paint.textAlign = Paint.Align.CENTER
        g.drawText(s, w / 2f, y, paint); y += px + 10
    }
    fun both(a: String, b: String, px: Float = 14f, bold: Boolean = false) {
        paint.textSize = px; paint.typeface = if (bold) Typeface.DEFAULT_BOLD else Typeface.DEFAULT
        val max = w - pad * 2 - paint.measureText(b) - 12
        var s = a
        while (s.length > 1 && paint.measureText(s) > max) s = s.dropLast(2) + "…"
        paint.textAlign = Paint.Align.LEFT; g.drawText(s, pad, y, paint)
        paint.textAlign = Paint.Align.RIGHT; g.drawText(b, w - pad, y, paint)
        y += px + 12
    }
    fun rule() {
        val p = Paint().apply { color = 0xFFD1D5DB.toInt(); strokeWidth = 1f; pathEffect = android.graphics.DashPathEffect(floatArrayOf(5f, 4f), 0f) }
        g.drawLine(pad, y - 8, w - pad, y - 8, p); y += 6
    }
    center(d.shop.name, 18f, true)
    center("ใบเสร็จ #${d.order.code}" + (d.shop.phone?.let { " · $it" } ?: ""), 12f)
    rule()
    lines.forEach { (a, b) -> both(a, b) }
    rule()
    both("รวม", baht(d.order.total), 16f, true)
    paint.color = 0xFF6B7280.toInt(); paint.textSize = 11f; paint.typeface = Typeface.DEFAULT; paint.textAlign = Paint.Align.LEFT
    meta.forEach { g.drawText(it, pad, y, paint); y += 20 }
    return bmp
}

private suspend fun shareReceipt(ctx: android.content.Context, bmp: Bitmap, code: String) {
    val uri = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
        val dir = java.io.File(ctx.cacheDir, "share").apply { mkdirs() }
        val f = java.io.File(dir, "receipt-$code.png")
        f.outputStream().use { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }
        androidx.core.content.FileProvider.getUriForFile(ctx, ctx.packageName + ".files", f)
    }
    val send = Intent(Intent.ACTION_SEND).apply {
        type = "image/png"; putExtra(Intent.EXTRA_STREAM, uri); addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    }
    runCatching { ctx.startActivity(Intent.createChooser(send, "แชร์ใบเสร็จ #$code")) }
}
