package com.kintaewnee.customer.ui.screens

import android.Manifest
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.net.Uri
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.Chat
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.outlined.Directions
import androidx.compose.material.icons.outlined.NotificationsNone
import androidx.compose.material.icons.outlined.RadioButtonUnchecked
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.caverock.androidsvg.SVG
import com.kintaewnee.customer.api.Api
import com.kintaewnee.customer.api.OrderDetail
import com.kintaewnee.customer.api.oneLine
import com.kintaewnee.customer.store.ImageEncoder
import com.kintaewnee.customer.store.LiveOrders
import com.kintaewnee.customer.store.OrdersStore
import com.kintaewnee.customer.store.Push
import com.kintaewnee.customer.store.SlipAsked
import com.kintaewnee.customer.store.SlipReader
import com.kintaewnee.customer.store.Sounds
import com.kintaewnee.customer.ui.Labels
import com.kintaewnee.customer.ui.LocalNav
import com.kintaewnee.customer.ui.Routes
import com.kintaewnee.customer.ui.baht
import com.kintaewnee.customer.ui.components.Card
import com.kintaewnee.customer.ui.components.ErrorBanner
import com.kintaewnee.customer.ui.components.Field
import com.kintaewnee.customer.ui.components.Loading
import com.kintaewnee.customer.ui.components.LocalScreen
import com.kintaewnee.customer.ui.components.NoteBox
import com.kintaewnee.customer.ui.components.Press
import com.kintaewnee.customer.ui.components.PrimaryButton
import com.kintaewnee.customer.ui.components.SecondaryButton
import com.kintaewnee.customer.ui.components.SettingsLinkButton
import com.kintaewnee.customer.ui.components.StarPicker
import com.kintaewnee.customer.ui.components.Tone
import com.kintaewnee.customer.ui.components.TopBar
import com.kintaewnee.customer.ui.components.backAction
import com.kintaewnee.customer.ui.components.rememberPress
import com.kintaewnee.customer.ui.nowSec
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType
import com.kintaewnee.customer.ui.theme.semibold
import com.kintaewnee.customer.ui.timeText
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable

private val flows = mapOf(
    "pickup" to listOf("slip_review", "preparing", "ready", "completed"),
    "delivery" to listOf("slip_review", "preparing", "delivering", "delivered", "completed"),
    "dinein" to listOf("slip_review", "preparing", "served", "completed"),
)

private val stepLabel = mapOf(
    "slip_review" to "จ่ายเงิน · ร้านตรวจสลิป",
    "preparing" to "ร้านกำลังทำ",
    "ready" to "อาหารพร้อม มารับได้เลย",
    "delivering" to "ร้านกำลังไปส่ง",
    "delivered" to "ส่งถึงแล้ว",
    "served" to "เสิร์ฟแล้ว",
    "completed" to "ได้รับอาหารแล้ว",
)

private val cancelReasons = listOf("สั่งผิด", "เปลี่ยนใจ", "รอนานเกินไป", "จ่ายเงินไม่ได้")

@Serializable private data class ReviewResponse(val review: Review? = null) {
    @Serializable data class Review(val rating: Int = 0, val body: String? = null, val tags: List<String>? = null)
}

/** หน้าออเดอร์: สถานะ จ่ายเงิน แนบสลิป รีวิว (เหมือน OrderView ใน iOS) · plain = ฝังในหน้าจอกว้างที่มีหัวแล้ว */
@Composable
fun OrderScreen(id: String, plain: Boolean = false) {
    val c = K.colors
    val nav = LocalNav.current
    val scope = rememberCoroutineScope()
    var detail by remember { mutableStateOf<OrderDetail?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var now by remember { mutableLongStateOf(nowSec()) }
    var showCancel by remember { mutableStateOf(false) }
    val paid = rememberPress()
    var busy by remember { mutableStateOf(false) }

    suspend fun load() {
        try {
            val next = Api.get<OrderDetail>("/orders/$id")
            Sounds.status(detail?.order?.status, next.order.status)
            if (detail != null && detail?.order?.status != next.order.status) OrdersStore.poke()
            detail = next
            LiveOrders.apply(next)
            error = null
        } catch (e: CancellationException) { throw e } catch (e: Exception) { error = e.message }
    }

    // ร้านขยับสถานะ = ขึ้นทันทีผ่านสายสดของออเดอร์ · ไม่มีสาย = ดึงทุก 6 วินาที · จบแล้ว = หยุด
    rememberLiveRoom(if (detail?.isSettled == true) null else "/orders/$id/ws", every = 6000) { load() }
    LaunchedEffect(Unit) { while (true) { now = nowSec(); delay(1000) } }
    // เพิ่งอนุญาตแจ้งเตือน: ขึ้นแจ้งเตือนสดให้เลย
    val allowed by Push.allowed.collectAsState()
    LaunchedEffect(allowed) { detail?.let(LiveOrders::apply) }

    val d = detail
    if (!LocalScreen.current.wide) PhoneOrder(d, id, now, error, { load() }) { showCancel = true }
    else Column(Modifier.fillMaxSize().background(c.bgSoft)) {
        if (!plain) TopBar(title = d?.order?.let { "ออเดอร์ #${it.code}" } ?: "ออเดอร์", onBack = backAction()) {
            if (d != null && !d.isTerminal) {
                IconButton(onClick = { nav.navigate(Routes.chat(id)) }) {
                    BadgedBox(badge = { if ((d.chatUnread ?: 0) > 0) Badge { Text("${d.chatUnread}") } }) {
                        Icon(Icons.AutoMirrored.Outlined.Chat, "แชทกับร้าน", tint = c.ink)
                    }
                }
            }
        }
        if (d == null) {
            if (error != null) ErrorBanner(error, Modifier.padding(16.dp)) else Loading()
            return@Column
        }
        val o = d.order
        val paying = o.status == "pending_payment" || o.status == "awaiting_slip"
        val refund = d.refund != null && !paying
        Column(
            Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp).navigationBarsPadding(),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            ErrorBanner(error)
            if (refund) RefundBlock(d) { scope.launch { load() } } else HeaderCard(d)
            if (paying) {
                if (o.payMethod == "payshop") {
                    PayShopBlock(d, paid) {
                        scope.launch {
                            try { paid.run { Api.postUnit("/orders/$id/paid-at-shop") }; load() } catch (e: Exception) { error = e.message }
                        }
                    }
                } else {
                    PromptPayBlock(d, now, onUploaded = { scope.launch { load() } }, onError = { error = it })
                }
                SecondaryButton("ยกเลิกออเดอร์", onClick = { showCancel = true }, danger = true)
            }
            if (!d.isTerminal && !paying) PushPromptCard("เปิดแจ้งเตือนเพื่อรู้ทันทีเมื่ออาหารพร้อม หรือร้านตอบแชท")
            if (!paying && !refund && !d.isTerminal) QueueHero(d)
            o.deliveredPhoto?.let { DeliveredPhoto(id, it) }
            if (!refund) SlipNotices(d, onCancel = { showCancel = true })
            if (o.status !in setOf("cancelled", "rejected") && !refund) StepsCard(d)
            if (o.status in setOf("ready", "delivered", "served")) {
                PrimaryButton("ได้รับอาหารแล้ว", orange = true, enabled = !busy, onClick = {
                    scope.launch {
                        busy = true
                        try { Api.postUnit("/orders/$id/received"); load() } catch (e: Exception) { error = e.message }
                        busy = false
                    }
                })
            }
            if (o.status == "slip_review" && o.payMethod != "payshop" && !refund) {
                SecondaryButton(if (o.free) "ยกเลิกออเดอร์" else "ยกเลิกและขอเงินคืน", onClick = { showCancel = true }, danger = true)
            }
            if (o.status == "preparing") Text("ร้านเริ่มทำแล้ว ยกเลิกเองไม่ได้ ติดต่อร้านถ้าต้องการเปลี่ยน", style = KType.footnote, color = c.muted)
            ItemsCard(d)
            if (d.receipt != null) {
                TextButton(onClick = { nav.navigate(Routes.receipt(id)) }) { Text("ดูใบเสร็จ", color = c.brand, style = KType.callout) }
            }
            TableRoundsCard(d)
            DisputeCard(id, d.refund?.status)
            if (o.status == "completed") ReviewBlock(id)
            if (d.isTerminal) ReorderBlock(d)
            ContactRow(d)
            if (o.method != "delivery") NavigateLink(d)
            Spacer(Modifier.height(24.dp))
        }
    }

    if (showCancel) {
        CancelDialog(onDismiss = { showCancel = false }) { reason ->
            scope.launch {
                try { Api.postUnit("/orders/$id/cancel", mapOf("reason" to reason)); showCancel = false; load() } catch (e: Exception) { error = e.message; showCancel = false }
            }
        }
    }
}

@Composable
private fun HeaderCard(d: OrderDetail) {
    val c = K.colors
    val o = d.order
    val statusColor = when (o.status) {
        "cancelled", "rejected" -> c.bad
        "completed", "ready", "delivered", "served" -> c.ok
        else -> c.brandDark
    }
    Card {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(d.shop.name, style = KType.title3.semibold(), color = c.ink)
            Text(Labels.status(o.status), style = KType.headline, color = statusColor)
            Text("${Labels.method(o.method)} · สั่งเมื่อ ${timeText(o.createdAt)}", style = KType.subheadline, color = c.muted)
            val code = o.pickupCode
            if (code != null && o.status in setOf("preparing", "ready", "slip_review")) {
                Row(
                    Modifier.padding(top = 4.dp).clip(RoundedCornerShape(12.dp)).background(c.fill).padding(horizontal = 12.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text("รหัสรับอาหาร ", style = KType.subheadline, color = c.muted)
                    Text(code, style = KType.title2.semibold(), color = c.ink)
                }
            }
            o.rejectReason?.takeIf { it.isNotBlank() && o.status == "rejected" }?.let { NoteBox("เหตุผลจากร้าน: $it", Tone.Warn) }
            o.cancelReason?.takeIf { it.isNotBlank() && o.status == "cancelled" }?.let { NoteBox("เหตุผล: $it", Tone.Info) }
        }
    }
}

@Composable
fun PayShopBlock(d: OrderDetail, paid: Press, onClaim: () -> Unit) {
    val c = K.colors
    val o = d.order
    var qr by remember { mutableStateOf<Bitmap?>(null) }
    LaunchedEffect(o.id) { qr = runCatching { svgBitmap(Api.raw("/orders/${o.id}/payshop-qr")) }.getOrNull() }
    Card {
        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text("จ่ายตรงกับร้าน (เป๋าตัง)", style = KType.headline, color = c.ink)
            Text("ยอดชำระ ${baht(o.total)}", style = KType.title2.semibold(), color = c.ink)
            qr?.let {
                Image(it.asImageBitmap(), "QR ของร้าน", Modifier.size(220.dp))
                SaveQrButton(it, "paotang-${o.code}")
            }
            Text("เปิดแอปเป๋าตังแล้วสแกน QR ของร้าน จ่ายแล้วกดปุ่มด้านล่าง ร้านจะเช็กและเริ่มทำอาหาร", style = KType.footnote, color = c.muted, textAlign = TextAlign.Center)
            if (o.paidClaimedAt != null) NoteBox("แจ้งร้านแล้ว รอร้านเช็กยอด", Tone.Ok)
            PrimaryButton("จ่ายในเป๋าตังแล้ว", onClick = onClaim, enabled = o.paidClaimedAt == null, press = paid, busyText = "กำลังแจ้งร้าน…")
        }
    }
}

/** อ่าน QR บนสลิปแล้วส่งให้ร้าน (มือถือและจอกว้างใช้ร่วมกัน) */
suspend fun sendSlip(ctx: Context, uri: Uri, orderId: String, path: String = "slip", onRead: () -> Unit) {
    val bmp = ImageEncoder.load(ctx, uri, 2400)
    val qr = ImageEncoder.readQr(bmp)
    if (qr.isEmpty()) error("อ่าน QR บนสลิปไม่ได้ ใช้รูปสลิปเต็มที่บันทึกจากแอปธนาคาร (ไม่ครอป ไม่ถ่ายจากจอ)")
    // อ่านจากรูปต้นฉบับก่อนย่อ · อ่านไม่ได้ = ส่งแค่รูป
    val words = SlipReader.read(ctx, bmp)
    onRead()
    Api.uploadSlip("/orders/$orderId/$path", ImageEncoder.encode(bmp, 1080, 65, gray = true), qr, words)
}

@Composable
private fun PromptPayBlock(d: OrderDetail, now: Long, onUploaded: () -> Unit, onError: (String) -> Unit) {
    val c = K.colors
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val o = d.order
    var qr by remember { mutableStateOf<Bitmap?>(null) }
    val press = rememberPress()
    var busyText by remember { mutableStateOf("กำลังอ่านสลิป…") }
    val left = (o.qrExpiresAt ?: 0) - now
    val active = (o.qrActive ?: true) && o.status == "pending_payment" && left > 0

    LaunchedEffect(o.id, active) { if (active) qr = runCatching { svgBitmap(Api.raw("/orders/${o.id}/qr.svg")) }.getOrNull() }

    val picker = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri: Uri? ->
        if (uri == null) return@rememberLauncherForActivityResult
        scope.launch {
            try {
                press.run {
                    busyText = "กำลังอ่านสลิป…"
                    sendSlip(ctx, uri, o.id) { busyText = "กำลังส่งสลิป…" }
                } ?: return@launch
                onUploaded()
            } catch (e: Exception) {
                onError(e.message ?: "ส่งสลิปไม่สำเร็จ")
                if (e !is java.util.concurrent.CancellationException) Sounds.play(Sounds.Name.Error)
            }
        }
    }
    val pick = { picker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) }
    SlipAsked(o.id, pick)

    Card {
        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(10.dp)) {
            if (active) {
                NoteBox("QR หมดอายุใน %d:%02d".format(left / 60, left % 60), Tone.Warn)
                Text("ยอดชำระ", style = KType.subheadline, color = c.muted)
                Text(baht(o.total), style = KType.largeTitle, color = c.ink)
                Box(Modifier.clip(RoundedCornerShape(12.dp)).background(Color.White).padding(10.dp)) {
                    val b = qr
                    if (b != null) Image(b.asImageBitmap(), "QR พร้อมเพย์", Modifier.size(230.dp)) else Box(Modifier.size(230.dp)) { Loading() }
                }
                qr?.let { SaveQrButton(it, "qr-${o.code}") }
                d.shop.promptpayName?.let { Text("ชื่อในแอปธนาคารต้องเป็น $it ไม่ตรงอย่าโอน", style = KType.callout, color = c.ink) }
                d.promptpayHint?.let { Text("พร้อมเพย์ $it", style = KType.footnote, color = c.muted) }
                Text(
                    "แคปหน้าจอ QR หรือบันทึกรูป แล้วสแกนจ่ายในแอปธนาคาร จากนั้นแนบสลิปที่นี่",
                    style = KType.footnote, color = c.muted, textAlign = TextAlign.Center,
                )
            } else if (o.status != "slip_review") {
                NewQrButton(d) { onUploaded() }
                NoteBox("QR หมดอายุแล้ว ถ้าโอนไปแล้วแนบสลิปได้เลย ระบบดูจากเวลาโอนบนสลิป", Tone.Info)
            }
            PrimaryButton(
                "แนบสลิป",
                orange = true,
                press = press,
                busyText = busyText,
                onClick = pick,
            )
        }
    }
}

/** บันทึกรูป QR ลงคลังรูป (แอปธนาคาร/เป๋าตังสแกนจากรูปได้) */
@Composable
fun SaveQrButton(bmp: Bitmap, name: String) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var note by remember { mutableStateOf<String?>(null) }
    TextButton(onClick = {
        scope.launch { note = if (saveToGallery(ctx, bmp, name)) "บันทึกรูป QR แล้ว เปิดแอปธนาคารแล้วสแกนจากรูปได้เลย" else "บันทึกรูป QR ไม่สำเร็จ แคปหน้าจอแทนได้" }
    }) { Text("บันทึกรูป QR", color = K.colors.brand, style = KType.callout) }
    note?.let { Text(it, style = KType.footnote, color = K.colors.muted, textAlign = TextAlign.Center) }
}

/** ชวนเปิดแจ้งเตือน: null = เปิดอยู่แล้ว · กดครั้งแรกขอสิทธิ์ เคยขอแล้วหรือเครื่องรุ่นเก่าพาไปหน้าตั้งค่า */
@Composable
fun rememberPushAsk(): (() -> Unit)? {
    val ctx = LocalContext.current
    val allowed by Push.allowed.collectAsState()
    val scope = rememberCoroutineScope()
    var asked by remember { mutableStateOf(false) }
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { ok ->
        asked = true
        Push.refreshPermission()
        if (ok) scope.launch { Push.upload() }
    }
    if (allowed) return null
    return {
        if (asked || Build.VERSION.SDK_INT < 33) runCatching {
            ctx.startActivity(android.content.Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, android.net.Uri.fromParts("package", ctx.packageName, null)))
        } else launcher.launch(Manifest.permission.POST_NOTIFICATIONS)
    }
}

/** การ์ดชวนเปิดแจ้งเตือน (ซ่อนเมื่อเปิดแล้ว) */
@Composable
fun PushPromptCard(text: String) {
    val c = K.colors
    val allowed by Push.allowed.collectAsState()
    val scope = rememberCoroutineScope()
    var asked by remember { mutableStateOf(false) }
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { ok ->
        asked = true
        Push.refreshPermission()
        if (ok) scope.launch { Push.upload() }
    }
    if (allowed) return
    Card {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Icon(Icons.Outlined.NotificationsNone, null, tint = c.brand)
            Text(text, style = KType.footnote, color = c.ink, modifier = Modifier.weight(1f))
            if (asked || Build.VERSION.SDK_INT < 33) {
                SettingsLinkButton("ตั้งค่า")
            } else {
                TextButton(onClick = { launcher.launch(Manifest.permission.POST_NOTIFICATIONS) }) { Text("เปิด", color = c.brand, style = KType.callout) }
            }
        }
    }
}

@Composable
private fun StepsCard(d: OrderDetail) {
    val c = K.colors
    val o = d.order
    val flow = flows[o.method] ?: flows.getValue("pickup")
    val current = when (o.status) {
        "pending_payment", "awaiting_slip" -> -1
        else -> flow.indexOf(o.status)
    }
    Card {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            flow.forEachIndexed { i, s ->
                val done = i <= current
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Icon(
                        if (done) Icons.Filled.CheckCircle else Icons.Outlined.RadioButtonUnchecked, null,
                        tint = if (i == current) c.brand else if (done) c.ok else c.line,
                        modifier = Modifier.size(22.dp),
                    )
                    Text(
                        stepLabel[s] ?: s,
                        style = if (i == current) KType.callout.semibold() else KType.callout,
                        color = if (done) c.ink else c.muted,
                    )
                }
            }
        }
    }
}

@Composable
private fun ReviewBlock(orderId: String) {
    val c = K.colors
    val scope = rememberCoroutineScope()
    var rating by remember { mutableStateOf(0) }
    var body by remember { mutableStateOf("") }
    var tags by remember { mutableStateOf(setOf<String>()) }
    var sent by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(orderId) {
        runCatching { Api.get<ReviewResponse>("/orders/$orderId/review") }.getOrNull()?.review?.let {
            rating = it.rating; body = it.body.orEmpty(); tags = it.tags.orEmpty().toSet(); sent = it.rating > 0
        }
    }
    Card {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(if (sent) "รีวิวของคุณ" else "ให้คะแนนร้านนี้", style = KType.headline, color = c.ink)
            StarPicker(rating, 34.dp, { rating = it })
            ReviewTagPicker(tags, { tags = it })
            Field(body, { body = it }, label = "เล่าให้ร้านฟังหน่อย (ไม่ใส่ก็ได้)", singleLine = false, minLines = 2)
            ErrorBanner(error)
            if (sent && !busy) Text("ส่งรีวิวแล้ว แก้แล้วกดส่งอีกครั้งได้", style = KType.footnote, color = c.muted)
            PrimaryButton("ส่งรีวิว", enabled = rating > 0 && !busy, onClick = {
                scope.launch {
                    busy = true
                    try { Api.postUnit("/orders/$orderId/review", mapOf("rating" to rating, "body" to body, "tags" to reviewTagCodes(tags))); sent = true; error = null } catch (e: Exception) { error = e.message }
                    busy = false
                }
            })
        }
    }
}

@Composable
private fun ItemsCard(d: OrderDetail) {
    val c = K.colors
    val o = d.order
    Card {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("รายการ", style = KType.headline, color = c.ink)
            for (it in d.items) {
                Row {
                    Text("${it.qty}×", style = KType.callout.semibold(), color = c.ink, modifier = Modifier.width(34.dp))
                    Column(Modifier.weight(1f)) {
                        Text(it.name, style = KType.callout, color = c.ink)
                        it.optionsText?.takeIf { s -> s.isNotBlank() }?.let { s -> Text(s, style = KType.footnote, color = c.muted) }
                        it.noted?.let { s -> Text("หมายเหตุ: $s", style = KType.footnote, color = c.muted) }
                    }
                    Text(baht(it.price * it.qty), style = KType.callout, color = c.ink)
                }
            }
            d.shopNotes.oneLine?.let { Text("หมายเหตุ: $it", style = KType.footnote, color = c.muted) }
            Box(Modifier.fillMaxWidth().height(1.dp).background(c.line))
            o.deliveryFee?.takeIf { it > 0 }?.let { Line("ค่าส่ง", baht(it)) }
            o.promoDiscount?.takeIf { it > 0 }?.let { Line(o.promoText ?: "โปรร้าน", "-" + baht(it), c.ok) }
            o.discount?.takeIf { it > 0 }?.let { Line("โค้ด ${o.discountCode.orEmpty()}".trim(), "-" + baht(it), c.ok) }
            Row {
                Text("รวม", style = KType.headline, color = c.ink, modifier = Modifier.weight(1f))
                Text(baht(o.total), style = KType.headline, color = c.ink)
            }
            d.extrasTotal?.takeIf { it > 0 }?.let {
                Line("ขอเพิ่มเมนูในแชท", baht(it))
                Line("ยอดใหม่ของออเดอร์", baht(o.total + it))
            }
            o.deliveryNote?.takeIf { it.isNotBlank() }?.let { Text("ที่ส่ง: $it", style = KType.footnote, color = c.muted) }
            o.tableLabel?.takeIf { it.isNotBlank() }?.let { Text("โต๊ะ $it", style = KType.footnote, color = c.muted) }
        }
    }
}

@Composable
private fun Line(label: String, value: String, color: Color = K.colors.muted) {
    Row {
        Text(label, style = KType.subheadline, color = color, modifier = Modifier.weight(1f))
        Text(value, style = KType.subheadline, color = color)
    }
}

@Composable
private fun NavigateLink(d: OrderDetail) {
    val c = K.colors
    val ctx = LocalContext.current
    val lat = d.shop.lat
    val lng = d.shop.lng
    if (lat == null || lng == null) return
    TextButton(onClick = {
        val uri = Uri.parse("geo:$lat,$lng?q=$lat,$lng(${Uri.encode(d.shop.name)})")
        runCatching { ctx.startActivity(Intent(Intent.ACTION_VIEW, uri)) }.onFailure {
            runCatching { ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://www.google.com/maps/dir/?api=1&destination=$lat,$lng"))) }
        }
    }) {
        Icon(Icons.Outlined.Directions, null, tint = c.brand)
        Spacer(Modifier.width(6.dp))
        Text("นำทางไปร้าน", color = c.brand, style = KType.callout)
    }
}

@Composable
fun CancelDialog(onDismiss: () -> Unit, onConfirm: (String) -> Unit) {
    val c = K.colors
    var pick by remember { mutableStateOf(cancelReasons[0]) }
    var other by remember { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("ยกเลิกออเดอร์?", style = KType.headline) },
        text = {
            Column {
                (cancelReasons + "อื่น ๆ").forEach { r ->
                    Row(Modifier.fillMaxWidth().clickable { pick = r }, verticalAlignment = Alignment.CenterVertically) {
                        RadioButton(selected = pick == r, onClick = { pick = r })
                        Text(r, style = KType.body, color = c.ink)
                    }
                }
                if (pick == "อื่น ๆ") Field(other, { other = it }, label = "เหตุผล")
            }
        },
        confirmButton = {
            TextButton(onClick = { onConfirm(if (pick == "อื่น ๆ") other.ifBlank { "อื่น ๆ" } else pick) }) { Text("ยกเลิกออเดอร์", color = c.bad) }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("ไม่ยกเลิก", color = c.ink) } },
    )
}

/** แปลง SVG (QR จากเซิร์ฟเวอร์) เป็นรูป */
fun svgBitmap(bytes: ByteArray, size: Int = 720): Bitmap {
    val svg = SVG.getFromString(String(bytes))
    svg.setDocumentWidth(size.toFloat())
    svg.setDocumentHeight(size.toFloat())
    val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bmp)
    canvas.drawColor(android.graphics.Color.WHITE)
    svg.renderToCanvas(canvas)
    return bmp
}

