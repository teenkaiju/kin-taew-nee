package com.kintaewnee.customer.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.shrinkVertically
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsTopHeight
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.automirrored.outlined.Chat
import androidx.compose.material.icons.automirrored.outlined.HelpOutline
import androidx.compose.material.icons.automirrored.outlined.Logout
import androidx.compose.material.icons.automirrored.outlined.Undo
import androidx.compose.material.icons.automirrored.outlined.VolumeUp
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kintaewnee.customer.AppState
import com.kintaewnee.customer.R
import com.kintaewnee.customer.api.*
import com.kintaewnee.customer.api.oneLine
import com.kintaewnee.customer.store.*
import com.kintaewnee.customer.ui.*
import com.kintaewnee.customer.ui.components.*
import com.kintaewnee.customer.ui.theme.*
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

// หน้าออเดอร์บนมือถือ: จ่ายเงิน (M-Pay) · ติดตาม (M-Track) · พร้อมรับ (M-Ready) · ให้คะแนน (M-Review)
// การโหลดและสายสดอยู่ใน OrderScreen · เหมือน iOS Views/PhoneOrder.swift

@Composable
fun PhoneOrder(d: OrderDetail?, id: String, now: Long, error: String?, reload: suspend () -> Unit, onCancel: () -> Unit) {
    val c = K.colors
    val nav = LocalNav.current
    val scope = rememberCoroutineScope()
    val back = { nav.popBackStack(); Unit }
    val done: () -> Unit = { scope.launch { reload() } }
    Column(Modifier.fillMaxSize().background(c.bgSoft)) {
        if (d == null) {
            PhoneBar("ออเดอร์", back)
            if (error != null) ErrorBanner(error, Modifier.padding(16.dp)) else Loading(Modifier.padding(top = 100.dp))
            return@Column
        }
        val o = d.order
        val unpaid = o.status in OrdersStore.UNPAID
        val chat: @Composable RowScope.() -> Unit = {
            if (!d.isTerminal) {
                val n = d.chatUnread ?: 0
                IconRound(Icons.AutoMirrored.Outlined.Chat, if (n > 0) "แชทกับร้าน มีข้อความใหม่ $n" else "แชทกับร้าน", { nav.navigate(Routes.chat(id)) }, badge = n > 0)
            }
        }
        when {
            unpaid && o.payMethod == "payshop" -> { PhoneBar("จ่ายในเป๋าตัง", back, d.shop.name, actions = chat); PhonePayShop(d, onCancel, done) }
            unpaid -> {
                val left = maxOf(0L, (o.qrExpiresAt ?: 0L) - now)
                val live = (o.qrActive ?: true) && o.status == "pending_payment" && left > 0
                PhoneBar("จ่ายเงิน", back, if (live) "QR ใช้ได้อีก %02d:%02d".format(left / 60, left % 60) else "QR หมดอายุแล้ว", actions = chat)
                PhonePay(d, live, onCancel, done)
            }
            else -> { PhoneBar(d.shop.name, back, "#${o.code} ${Labels.method(o.method)}", actions = chat); Track(d, id, now, error, reload, onCancel) }
        }
    }
}

// ---------------- ติดตาม ----------------

private val HERE = setOf("ready", "delivered", "served")

@Composable
private fun ColumnScope.Track(d: OrderDetail, id: String, now: Long, error: String?, reload: suspend () -> Unit, onCancel: () -> Unit) {
    val c = K.colors
    val nav = LocalNav.current
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val o = d.order
    val refunding = d.refund != null
    var busy by remember { mutableStateOf(false) }
    var reviewing by remember { mutableStateOf(false) }
    var problem by remember { mutableStateOf<String?>(null) }
    PintoPull(reload, Modifier.weight(1f).fillMaxWidth()) {
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 24.dp), Arrangement.spacedBy(14.dp), Alignment.CenterHorizontally) {
            if (refunding) RefundBlock(d) { scope.launch { reload() } } else Hero(d, now)
            o.deliveredPhoto?.let { DeliveredPhoto(id, it) }
            SlipNotices(d, onCancel)
            if (!refunding && o.status != "cancelled" && o.status != "rejected") OrderSteps(o)
            if (o.status == "completed") ReviewRow(id, d.shop.name, reviewing) { reviewing = true }
            if (!d.isTerminal) PushPromptCard("เปิดแจ้งเตือนเพื่อรู้ทันทีเมื่ออาหารพร้อม หรือร้านตอบแชท")
            Items(d)
            TableRoundsCard(d)
            DisputeCard(id, d.refund?.status)
            if (d.isTerminal) PillButton("สั่งอีกครั้ง", { reorder(d) { nav.navigate(it) } }, kind = Kind.Line, height = 50.dp, size = 16)
            // แถวอื่น ๆ ของออเดอร์: แชท ใบเสร็จ โทร นำทาง แจ้งปัญหา
            RowGroup {
                if (d.isTerminal) { InfoRow("แชทกับร้าน", icon = Icons.AutoMirrored.Outlined.Chat, onClick = { nav.navigate(Routes.chat(id)) }) { RowNext() }; RowLine() }
                if (d.receipt != null) { InfoRow("ดูใบเสร็จ", icon = Icons.Outlined.ReceiptLong, onClick = { nav.navigate(Routes.receipt(id)) }) { RowNext() }; RowLine() }
                d.shop.phone?.takeIf { it.isNotBlank() }?.let { p ->
                    InfoRow("โทรหาร้าน", icon = Icons.Outlined.Phone, onClick = { dial(ctx, p) }) { RowNext(p) }
                    RowLine()
                }
                if (o.status != "ready" && o.method != "delivery" && d.shop.lat != null && d.shop.lng != null) {
                    InfoRow("นำทางไปร้าน", icon = Icons.Outlined.Directions, onClick = { wayTo(ctx, d) }) { RowNext() }
                    RowLine()
                }
                InfoRow("แจ้งปัญหาออเดอร์นี้", icon = Icons.Outlined.ReportProblem, tint = c.bad, onClick = { nav.navigate(Routes.problem(id)) }) { RowNext() }
            }
            if (o.status == "slip_review" && o.payMethod != "payshop" && !refunding) TextLink(if (o.free) "ยกเลิกออเดอร์" else "ยกเลิกและขอเงินคืน", onCancel, color = c.bad)
            ErrorBanner(problem ?: error)
        }
    }
    if (o.status in HERE && !refunding) Footer {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            if (o.status == "ready" && o.method == "pickup" && d.shop.lat != null && d.shop.lng != null) {
                PillButton("นำทางไปร้าน", { wayTo(ctx, d) }, Modifier.weight(1f), Kind.Line, 52.dp, 16, icon = Icons.Outlined.Directions, pad = 8.dp)
            }
            PillButton(if (busy) "กำลังบันทึก…" else "ได้รับแล้ว", {
                scope.launch {
                    busy = true
                    try { Api.postUnit("/orders/$id/received"); reload(); reviewing = true; problem = null } catch (e: Exception) { problem = e.message }
                    busy = false
                }
            }, Modifier.weight(1f), height = 52.dp, size = 16, enabled = !busy)
        }
    }
    if (reviewing) PhoneSheet({ reviewing = false }) { close -> ReviewSheet(id, d.shop.name, close) }
}

fun dial(ctx: android.content.Context, phone: String) {
    runCatching { ctx.startActivity(android.content.Intent(android.content.Intent.ACTION_DIAL, android.net.Uri.parse("tel:" + phone.filter { it.isDigit() || it == '+' }))) }
}

fun wayTo(ctx: android.content.Context, d: OrderDetail) = wayTo(ctx, d.shop.name, d.shop.lat, d.shop.lng)

/** เปิดแอปแผนที่ของเครื่องที่ตำแหน่งร้าน */
fun wayTo(ctx: android.content.Context, name: String, lat: Double?, lng: Double?) {
    val at = "$lat,$lng"
    fun open(u: String) = runCatching { ctx.startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(u))) }
    open("geo:$at?q=$at(${android.net.Uri.encode(name)})").onFailure { open("https://www.google.com/maps/dir/?api=1&destination=$at") }
}

/** แผ่นใหญ่บนสุด: ปิ่นโตเติมตามขั้น · พร้อมแล้ว = แผ่นส้มกับรหัสรับ */
@Composable
private fun Hero(d: OrderDetail, now: Long) {
    val c = K.colors
    val o = d.order
    val shape = RoundedCornerShape(24.dp)
    if (o.status in HERE) {
        Column(Modifier.fillMaxWidth().clip(shape).background(Color(0xFFC2410C)).padding(24.dp), Arrangement.spacedBy(4.dp), Alignment.CenterHorizontally) {
            Pinto(128.dp, Modifier.padding(bottom = 12.dp), ink = Color.White, fill = Color.White)
            Text(if (o.status == "ready") "อาหารพร้อมแล้ว" else OrderWords.title(o.status, o.method), style = KType.title2.copy(fontSize = 24.sp, lineHeight = 32.sp), color = Color.White, modifier = Modifier.semantics { heading() })
            val code = o.pickupCode
            if (o.method == "pickup" && code != null) {
                Text("บอกรหัสนี้ที่หน้าร้าน", style = KType.callout, color = Color.White)
                Text(code, style = KType.title.copy(fontSize = 72.sp, lineHeight = 84.sp, letterSpacing = 3.sp, fontWeight = FontWeight.ExtraBold), color = Color.White, maxLines = 1, modifier = Modifier.semantics { contentDescription = "รหัสรับอาหาร $code" })
            } else Text(if (o.status == "served") "ทานให้อร่อยนะ" else "ได้รับครบแล้วกดปุ่มด้านล่าง", style = KType.callout, color = Color.White)
            OrderWords.queue(d.queue?.no)?.let { Text(it, style = KType.footnote, color = Color.White) }
        }
        return
    }
    val bad = o.status == "cancelled" || o.status == "rejected"
    Column(Modifier.fillMaxWidth().clip(shape).background(c.surface).padding(start = 20.dp, end = 20.dp, top = 26.dp, bottom = 22.dp), Arrangement.spacedBy(6.dp), Alignment.CenterHorizontally) {
        Pinto(if (bad) 120.dp else 210.dp, Modifier.padding(bottom = 12.dp), pintoTiers(o.status), ink = if (bad) c.muted else c.ink)
        Text(if (o.status == "delivering" && o.arrivedAt != null) "คนส่งมาถึงแล้ว" else OrderWords.title(o.status, o.method), style = KType.title.copy(fontSize = 26.sp, lineHeight = 34.sp), color = if (bad) c.bad else c.ink, textAlign = TextAlign.Center, modifier = Modifier.semantics { heading() })
        heroLines(d, now).forEach { Text(it, style = KType.body, color = c.muted, textAlign = TextAlign.Center) }
        if (o.pickupCode != null && (o.status == "preparing" || o.status == "slip_review")) Text("รหัสรับ ${o.pickupCode}", style = KType.headline, color = c.ink)
        o.rejectReason?.takeIf { it.isNotBlank() }?.let { NoteBox("เหตุผลจากร้าน: $it", Tone.Warn) }
        o.cancelReason?.takeIf { it.isNotBlank() }?.let { NoteBox("เหตุผลที่ยกเลิก: $it", Tone.Warn) }
    }
}

/** เวลาและคิวใต้ชื่อสถานะ */
private fun heroLines(d: OrderDetail, now: Long): List<String> {
    val o = d.order
    val q = d.queue
    return buildList {
        when (o.status) {
            "slip_review" -> if (o.free) add("ออเดอร์ฟรี ไม่ต้องจ่าย") else if (o.payMethod != "payshop") {
                val m = q?.slipWaitMin ?: 0
                add((if (o.slipCheck?.autoPassed == true) "สลิปผ่านแล้ว" else "ส่งสลิปแล้ว") + if (m > 0) " $m นาทีก่อน" else "")
            }
            "preparing", "delivering" -> {
                if (o.status == "delivering" && o.arrivedAt != null) add("ออกมารับได้เลย")
                else if (o.pickupAt != null) add("นัดรับ ${timeText(o.pickupAt)} น.")
                else if (o.status == "delivering") o.readyAt?.let { add("ออกจากร้าน ${timeText(it)} น.") }
                else if (q != null) add(q.aheadText)
            }
            "completed" -> add("ขอบคุณที่สั่งกับเรา")
        }
        val no = OrderWords.queue(q?.no)
        if (!d.isTerminal && no != null) add(no + (q?.ahead?.takeIf { it > 0 && o.status != "preparing" }?.let { " ก่อนหน้าคุณอีก $it คิว" } ?: "") + (q?.calling?.let { " ร้านเรียกถึง $it" } ?: ""))
    }
}

/** ขั้นของออเดอร์พร้อมเวลาเท่าที่ระบบเก็บไว้ */
@Composable
private fun OrderSteps(o: OrderDetail.Order) {
    val c = K.colors
    val steps = buildList<Pair<String, Long?>> {
        add((if (o.free) "สั่งแล้ว" else if (o.payMethod == "payshop") "แจ้งจ่ายแล้ว" else "จ่ายแล้ว") to (o.slipUploadedAt ?: o.paidClaimedAt))
        add("ร้านรับออเดอร์" to o.paidAt)
        add("กำลังทำ" to null)
        when (o.method) {
            "delivery" -> { add("กำลังไปส่ง" to o.readyAt); add("ส่งถึงแล้ว" to null) }
            "dinein" -> add("เสิร์ฟแล้ว" to o.readyAt)
            else -> add("พร้อมรับ" to o.readyAt)
        }
    }
    val at = when (o.status) { "slip_review" -> 0; "preparing" -> 2; "ready", "delivering", "served" -> 3; "delivered" -> 4; else -> steps.size }
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(c.surface).padding(horizontal = 16.dp, vertical = 8.dp)) {
        steps.forEachIndexed { i, (title, time) ->
            Row(
                Modifier.fillMaxWidth().heightIn(min = 40.dp).clearAndSetSemantics { contentDescription = title + (if (i <= at && time != null) " ${timeText(time)}" else "") + if (i < at) " ผ่านแล้ว" else if (i == at) " ตอนนี้" else " ยังไม่ถึง" },
                Arrangement.spacedBy(12.dp), Alignment.CenterVertically,
            ) {
                Box(Modifier.size(24.dp).clip(CircleShape).background(if (i == at) c.brand else if (i < at) c.ink else P.empty), Alignment.Center) {
                    Icon(Icons.Filled.Check, null, Modifier.size(15.dp), tint = if (i < at) c.onInk else Color.White)
                }
                Text(title, style = KType.body.semibold(), color = if (i <= at) c.ink else c.muted, modifier = Modifier.weight(1f))
                if (i <= at && time != null) Text(timeText(time), style = KType.callout, color = c.muted)
            }
        }
    }
}

@Composable
private fun Items(d: OrderDetail) {
    val c = K.colors
    val o = d.order
    Sheet18(spacing = 10.dp) {
        d.items.forEach { i ->
            Row(Modifier.semantics(mergeDescendants = true) {}) {
                Text("${i.qty}×", style = KType.headline, color = c.brandDark, modifier = Modifier.width(34.dp))
                Column(Modifier.weight(1f)) {
                    Text(i.name, style = KType.body.medium(), color = c.ink)
                    i.optionsText?.takeIf { it.isNotBlank() }?.let { Text(it, style = KType.footnote, color = c.muted) }
                    i.noted?.let { Text(it, style = KType.footnote.semibold(), color = c.brandDark) }
                }
                Text(baht(i.price * i.qty), style = KType.body, color = c.ink)
            }
        }
        d.shopNotes.oneLine?.let { Text(it, style = KType.footnote.semibold(), color = c.brandDark) }
        RowLine(inset = 0.dp)
        val extra = d.extrasTotal ?: 0
        if (extra > 0) Row {
            Text("ขอเพิ่มเมนูในแชท", style = KType.callout, color = c.muted, modifier = Modifier.weight(1f))
            Text("+${baht(extra)}", style = KType.callout, color = c.muted)
        }
        Row(verticalAlignment = Alignment.CenterVertically) {
            val off = (o.promoDiscount ?: 0) + (o.discount ?: 0)
            Text("รวม" + (o.deliveryFee?.takeIf { it > 0 }?.let { " ค่าส่ง ${baht(it)}" } ?: "") + if (off > 0) " ลดแล้ว ${baht(off)}" else "", style = KType.callout, color = c.muted, modifier = Modifier.weight(1f))
            Text(baht(o.total + extra), style = KType.headline.bold().copy(fontSize = 18.sp), color = c.ink)
        }
        o.deliveryNote?.takeIf { it.isNotBlank() }?.let { Text("ที่ส่ง $it", style = KType.footnote, color = c.muted) }
        o.tableLabel?.takeIf { it.isNotBlank() }?.let { Text("โต๊ะ $it", style = KType.footnote, color = c.muted) }
        Text(if (android.text.format.DateUtils.isToday(o.createdAt * 1000)) "สั่งเมื่อ ${timeText(o.createdAt)} น." else "สั่ง ${shortDay(o.createdAt)} ${timeText(o.createdAt)} น.", style = KType.footnote, color = c.muted)
    }
}

// ---------------- จ่ายเงิน ----------------

@Composable
private fun PayCard(content: @Composable ColumnScope.() -> Unit) =
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(24.dp)).background(K.colors.surface).padding(16.dp), Arrangement.spacedBy(6.dp), Alignment.CenterHorizontally, content)

@Composable
private fun PaySum(total: Int) = Text(baht(total), style = KType.largeTitle.copy(fontSize = 40.sp, lineHeight = 52.sp), color = K.colors.ink, modifier = Modifier.semantics { contentDescription = "ยอดชำระ ${baht(total)}" })

@Composable
private fun PaySteps(vararg steps: String) = RowGroup {
    val c = K.colors
    steps.forEachIndexed { i, s ->
        if (i > 0) RowLine()
        Row(Modifier.fillMaxWidth().heightIn(min = 48.dp).padding(horizontal = 16.dp).semantics(mergeDescendants = true) {}, Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
            Box(Modifier.size(28.dp).clip(CircleShape).background(c.ink), Alignment.Center) { Text("${i + 1}", style = KType.callout.bold(), color = c.onInk) }
            Text(s, style = KType.callout, color = c.ink)
        }
    }
}

/** บันทึก QR กับ คัดลอกยอด */
@Composable
private fun QrTools(qr: android.graphics.Bitmap?, name: String, total: Int, onSaved: (Boolean) -> Unit) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    Row(Modifier.padding(top = 8.dp), Arrangement.spacedBy(8.dp)) {
        PillButton("บันทึก QR", { qr?.let { scope.launch { onSaved(saveToGallery(ctx, it, name)) } } }, kind = Kind.Soft, height = 42.dp, size = 15, full = false, enabled = qr != null, icon = Icons.Outlined.FileDownload)
        CopyPill(baht(total).filter { it.isDigit() || it == '.' }, "คัดลอกยอด", Kind.Soft)
    }
}

private const val NOT_SAVED = "บันทึกรูปไม่สำเร็จ แคปหน้าจอแทนได้"

@Composable
private fun ColumnScope.PhonePay(d: OrderDetail, live: Boolean, onCancel: () -> Unit, onDone: () -> Unit) {
    val c = K.colors
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val o = d.order
    val name = d.shop.promptpayName?.takeIf { it.isNotBlank() }
    var qr by remember { mutableStateOf<android.graphics.Bitmap?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var toast by remember { mutableStateOf<String?>(null) }
    var step by remember { mutableStateOf("กำลังอ่านสลิป…") }
    val press = rememberPress()
    LaunchedEffect(o.id, live) { if (live && qr == null) qr = runCatching { svgBitmap(Api.raw("/orders/${o.id}/qr.svg")) }.getOrNull() }
    val picker = androidx.activity.compose.rememberLauncherForActivityResult(androidx.activity.result.contract.ActivityResultContracts.PickVisualMedia()) { uri ->
        if (uri == null) return@rememberLauncherForActivityResult
        scope.launch {
            error = null
            try { press.run { step = "กำลังอ่านสลิป…"; sendSlip(ctx, uri, o.id) { step = "กำลังส่งสลิป…" } } ?: return@launch; onDone() } catch (e: Exception) {
                error = e.message ?: "ส่งสลิปไม่สำเร็จ"
                if (e !is java.util.concurrent.CancellationException) Sounds.play(Sounds.Name.Error)
            }
        }
    }
    val pick = { picker.launch(androidx.activity.result.PickVisualMediaRequest(androidx.activity.result.contract.ActivityResultContracts.PickVisualMedia.ImageOnly)) }
    SlipAsked(o.id, pick)
    Box(Modifier.weight(1f)) {
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 16.dp), Arrangement.spacedBy(14.dp), Alignment.CenterHorizontally) {
            PayCard {
                PaySum(o.total)
                if (live) {
                    Box(Modifier.size(260.dp).clip(RoundedCornerShape(12.dp)).background(Color.White).padding(4.dp), Alignment.Center) {
                        qr?.let { Image(it.asImageBitmap(), "QR พร้อมเพย์ ยอด ${baht(o.total)}", Modifier.fillMaxSize()) } ?: Loading()
                    }
                    if (name != null) Text(name, style = KType.headline.copy(fontSize = 18.sp), color = c.ink, textAlign = TextAlign.Center, modifier = Modifier.padding(top = 4.dp))
                    d.promptpayHint?.let { Text("พร้อมเพย์ลงท้าย ${it.takeLast(4)}", style = KType.callout, color = c.muted) }
                    QrTools(qr, "qr-${o.code}", o.total) { ok -> if (ok) { error = null; toast = "บันทึก QR แล้ว" } else error = NOT_SAVED }
                } else {
                    Pinto(120.dp, Modifier.padding(vertical = 8.dp), listOf(Tier.Empty, Tier.Empty, Tier.Empty), ink = c.muted)
                    Text("QR หมดอายุแล้ว", style = KType.headline.copy(fontSize = 18.sp), color = c.ink)
                    Text("ถ้าโอนไปแล้วแนบสลิปได้เลย\nระบบดูจากเวลาโอนบนสลิป", style = KType.callout, color = c.muted, textAlign = TextAlign.Center)
                    NewQrButton(d) { onDone() }
                }
            }
            if (live) PaySteps("บันทึก QR แล้วเปิดแอปธนาคาร", if (name != null) "เช็กชื่อ $name แล้วโอน" else "เช็กชื่อร้านแล้วโอน", "กลับมาแนบสลิปตรงนี้")
            else PaySteps("โอนไปแล้ว ไม่ต้องโอนซ้ำ", "เปิดสลิปเต็มจากแอปธนาคาร", "กลับมาแนบสลิปตรงนี้")
            PushPromptCard("เปิดแจ้งเตือน แล้วกดกลับมาแนบสลิปจากแถบบนของจอได้เลย")
            TextLink("ยกเลิกออเดอร์", onCancel, color = c.bad)
        }
        Toast(toast, { toast = null })
    }
    Footer {
        ErrorBanner(error)
        PillButton("แนบสลิป", pick, icon = Icons.Filled.AttachFile, press = press, busyText = step)
    }
}

@Composable
private fun ColumnScope.PhonePayShop(d: OrderDetail, onCancel: () -> Unit, onDone: () -> Unit) {
    val c = K.colors
    val scope = rememberCoroutineScope()
    val o = d.order
    var qr by remember { mutableStateOf<android.graphics.Bitmap?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var toast by remember { mutableStateOf<String?>(null) }
    val press = rememberPress()
    LaunchedEffect(o.id) {
        // ร้านอัปโหลดเป็นรูป (ของทดลองเป็น SVG)
        qr = runCatching { Api.raw("/orders/${o.id}/payshop-qr") }.getOrNull()?.let { b -> android.graphics.BitmapFactory.decodeByteArray(b, 0, b.size) ?: runCatching { svgBitmap(b) }.getOrNull() }
    }
    Box(Modifier.weight(1f)) {
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 16.dp), Arrangement.spacedBy(14.dp), Alignment.CenterHorizontally) {
            PayCard {
                PaySum(o.total)
                qr?.let { Image(it.asImageBitmap(), "QR ถุงเงินของร้าน", Modifier.widthIn(max = 260.dp).heightIn(max = 300.dp).clip(RoundedCornerShape(12.dp))) } ?: Box(Modifier.height(200.dp), Alignment.Center) { Loading() }
                QrTools(qr, "paotang-${o.code}", o.total) { ok -> if (ok) { error = null; toast = "บันทึก QR แล้ว" } else error = NOT_SAVED }
            }
            PaySteps("บันทึก QR แล้วเปิดแอปเป๋าตัง", "สแกนจากรูปแล้วจ่าย ใช้สิทธิรัฐได้", "กลับมากดปุ่มด้านล่าง ร้านจะเช็กยอดก่อนทำ")
            TextLink("ยกเลิกออเดอร์", onCancel, color = c.bad)
        }
        Toast(toast, { toast = null })
    }
    Footer {
        ErrorBanner(error)
        PillButton("จ่ายในเป๋าตังแล้ว", {
            scope.launch {
                try { press.run { Api.postUnit("/orders/${o.id}/paid-at-shop") } ?: return@launch; onDone() } catch (e: Exception) {
                    error = e.message
                    if (e !is java.util.concurrent.CancellationException) Sounds.play(Sounds.Name.Error)
                }
            }
        }, enabled = o.paidClaimedAt == null, press = press, busyText = "กำลังแจ้งร้าน…")
    }
}

// ---------------- ให้คะแนน ----------------

@kotlinx.serialization.Serializable
private data class ReviewState(val review: R? = null) {
    @kotlinx.serialization.Serializable data class R(val rating: Int = 0, val body: String? = null, val tags: List<String>? = null)
}

/** แถวให้คะแนนในออเดอร์ที่จบแล้ว: ยังไม่ให้ = ปุ่ม · ให้แล้ว = ดาว ป้าย ข้อความ · open เปลี่ยน = โหลดใหม่ */
@Composable
private fun ReviewRow(orderId: String, shopName: String, open: Boolean, onOpen: () -> Unit) {
    val c = K.colors
    var state by remember { mutableStateOf<ReviewState?>(null) }
    LaunchedEffect(orderId, open) { if (!open) runCatching { Api.get<ReviewState>("/orders/$orderId/review") }.getOrNull()?.let { state = it } }
    val s = state ?: return
    val r = s.review
    if (r == null || r.rating == 0) PillButton("ให้คะแนนร้านนี้", onOpen, kind = Kind.Ink, height = 50.dp, size = 16, icon = Icons.Outlined.StarBorder)
    else Sheet18(spacing = 6.dp) {
        Row(Modifier.clearAndSetSemantics { contentDescription = "คุณให้$shopName ${r.rating} ดาว" }, verticalAlignment = Alignment.CenterVertically) {
            Text("คะแนนที่คุณให้", style = KType.body.medium(), color = c.ink, modifier = Modifier.weight(1f))
            for (i in 1..5) Icon(if (i <= r.rating) Icons.Filled.Star else Icons.Outlined.StarBorder, null, Modifier.size(18.dp), tint = P.star)
        }
        ReviewTagLine(r.tags)
        r.body?.takeIf { it.isNotBlank() }?.let { Text(it, style = KType.callout, color = c.muted) }
    }
}

/** แผ่นให้คะแนน: ดาว ป้าย ข้อความ (ป้ายกับข้อความไม่บังคับ) */
@Composable
fun ColumnScope.ReviewSheet(orderId: String, shopName: String, close: () -> Unit) {
    val c = K.colors
    val scope = rememberCoroutineScope()
    var rating by remember { mutableIntStateOf(0) }
    var tags by remember { mutableStateOf(setOf<String>()) }
    var text by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    val press = rememberPress()
    Column(Modifier.verticalScroll(rememberScrollState()).padding(horizontal = 16.dp).navigationBarsPadding().imePadding(), Arrangement.spacedBy(16.dp), Alignment.CenterHorizontally) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Text("อร่อยไหม", style = KType.title2, color = c.ink, modifier = Modifier.semantics { heading() })
            Text(shopName, style = KType.callout, color = c.muted, textAlign = TextAlign.Center)
        }
        StarPicker(rating, 44.dp, { if (!press.busy) rating = it }, gap = 6.dp)
        ReviewTagPicker(tags, { if (!press.busy) tags = it }, align = Alignment.CenterHorizontally)
        BareField(text, { text = it }, "เล่าเพิ่มได้ ไม่บังคับ", Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(c.bgSoft).padding(14.dp), style = KType.callout, minLines = 3)
        ErrorBanner(error)
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            PillButton("ส่งรีวิว", {
                scope.launch {
                    try { press.run { Api.postUnit("/orders/$orderId/review", mapOf("rating" to rating, "body" to text.trim(), "tags" to reviewTagCodes(tags))) } ?: return@launch; close() } catch (e: Exception) { error = e.message }
                }
            }, enabled = rating > 0, press = press, busyText = "กำลังส่งรีวิว…")
            TextLink("ไว้ทีหลัง", close, color = c.muted)
        }
    }
}
