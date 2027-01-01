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
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.geometry.Offset
import androidx.compose.foundation.layout.defaultMinSize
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
    /** ดาวที่แตะในหน้า (เปิดแผ่นให้คะแนนต่อ) · null = ยังไม่เปิด */
    var reviewing by remember { mutableStateOf<Int?>(null) }
    val pics = rememberMenuPics(d.shop.id)
    var problem by remember { mutableStateOf<String?>(null) }
    PintoPull(reload, Modifier.weight(1f).fillMaxWidth()) {
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 24.dp), Arrangement.spacedBy(12.dp), Alignment.CenterHorizontally) {
            if (refunding) RefundBlock(d) { scope.launch { reload() } } else Hero(d, now)
            o.deliveredPhoto?.let { DeliveredPhoto(id, it) }
            SlipNotices(d, onCancel)
            if (!refunding && !d.isTerminal) OrderSteps(o)
            if (o.status == "completed") ReviewRow(id, d.shop.name, reviewing != null) { reviewing = it }
            if (!d.isTerminal) WhereAndPush(o)
            Items(d, pics)
            TableRoundsCard(d)
            DisputeCard(id, d.refund?.status)
            // แถวอื่น ๆ ของออเดอร์: ใบเสร็จ แชท โทร นำทาง แจ้งปัญหา
            RowGroup {
                if (d.receipt != null) { InfoRow("ดูใบเสร็จ", icon = Icons.Outlined.ReceiptLong, onClick = { nav.navigate(Routes.receipt(id)) }) { RowNext() }; RowLine() }
                if (d.isTerminal) { InfoRow("แชทกับร้าน", icon = Icons.AutoMirrored.Outlined.Chat, onClick = { nav.navigate(Routes.chat(id)) }) { RowNext() }; RowLine() }
                d.shop.phone?.takeIf { it.isNotBlank() }?.let { p ->
                    InfoRow("โทรหาร้าน", icon = Icons.Outlined.Phone, onClick = { dial(ctx, p) }) { RowNext(p) }
                    RowLine()
                }
                if (o.status != "ready" && o.method != "delivery" && d.shop.lat != null && d.shop.lng != null) {
                    InfoRow("นำทางไปร้าน", icon = Icons.Outlined.Directions, onClick = { wayTo(ctx, d.shop.name, d.shop.lat, d.shop.lng) }) { RowNext() }
                    RowLine()
                }
                InfoRow("มีปัญหากับออเดอร์นี้", icon = Icons.Outlined.ReportProblem, sub = "แจ้งร้านหรือทีมงานให้ช่วยดู", onClick = { nav.navigate(Routes.problem(id)) }) { RowNext() }
            }
            if (o.status == "slip_review" && o.payMethod != "payshop" && !refunding) TextLink(if (o.free) "ยกเลิกออเดอร์" else "ยกเลิกและขอเงินคืน", onCancel, color = c.bad)
            ErrorBanner(problem ?: error)
        }
    }
    if (o.status in HERE && !refunding) Footer {
        val way = o.status == "ready" && o.method == "pickup" && d.shop.lat != null && d.shop.lng != null
        val go: @Composable (Modifier) -> Unit = { m -> PillButton("นำทางไปร้าน", { wayTo(ctx, d.shop.name, d.shop.lat, d.shop.lng) }, m, Kind.Soft, 54.dp, 16, icon = Icons.Outlined.Directions, pad = 8.dp) }
        val got: @Composable (Modifier) -> Unit = { m ->
            PillButton(if (busy) "กำลังบันทึก…" else "ได้รับแล้ว", {
                scope.launch {
                    busy = true
                    try { Api.postUnit("/orders/$id/received"); reload(); problem = null } catch (e: Exception) { problem = e.message }
                    busy = false
                }
            }, m, enabled = !busy)
        }
        // ตัวหนังสือใหญ่: สองปุ่มซ้อนกัน คำไม่ถูกตัด
        if (way && LocalDensity.current.fontScale > 1.4f) { got(Modifier); go(Modifier) }
        else Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) { if (way) go(Modifier.weight(1f)); got(Modifier.weight(1f)) }
    }
    if (d.isTerminal) Footer { PillButton("สั่งเหมือนเดิม", { reorder(d) { nav.navigate(it) } }) }
    reviewing?.let { stars -> PhoneSheet({ reviewing = null }) { close -> ReviewSheet(id, d.shop.name, close, stars) } }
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

/** แผ่นบนสุด: ปิ่นโตเติมตามขั้นคู่กับสถานะและคิว · พร้อมแล้ว = แผ่นส้มกับรหัสรับ */
@Composable
private fun Hero(d: OrderDetail, now: Long) {
    val c = K.colors
    val o = d.order
    if (o.status in HERE) {
        Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(22.dp)).background(Color(0xFFC2410C)).padding(horizontal = 16.dp, vertical = 22.dp), Arrangement.spacedBy(6.dp), Alignment.CenterHorizontally) {
            Pinto(72.dp, Modifier.padding(bottom = 8.dp), ink = Color.White, fill = Color.White)
            Text(if (o.status == "ready") "อาหารพร้อมแล้ว" else OrderWords.title(o.status, o.method), style = KType.title2.copy(fontSize = 24.sp, lineHeight = 32.sp), color = Color.White, textAlign = TextAlign.Center, modifier = Modifier.semantics { heading() })
            val code = o.pickupCode
            if (o.method == "pickup" && code != null) {
                Text("บอกรหัสนี้ที่หน้าร้าน", style = KType.callout, color = Color.White)
                // รหัสต้องอ่านได้ทั้งตัว: ตัวหนังสือเครื่องใหญ่ไม่ขยายรหัสจนล้นแผ่น
                val size = 72 / maxOf(1f, LocalDensity.current.fontScale * 0.9f)
                Text(code, style = KType.title.copy(fontSize = size.sp, lineHeight = (size * 1.15f).sp, letterSpacing = (size / 12).sp, fontWeight = FontWeight.Bold), color = Color.White, maxLines = 1, modifier = Modifier.padding(start = 6.dp).semantics { contentDescription = "รหัสรับอาหาร $code" })
            } else Text(if (o.status == "served") "ทานให้อร่อยนะ" else "ได้รับครบแล้วกดปุ่มด้านล่าง", style = KType.callout, color = Color.White, textAlign = TextAlign.Center)
            OrderWords.queue(d.queue?.no)?.let { Text(it, style = KType.callout, color = Color.White) }
        }
        return
    }
    val bad = o.status == "cancelled" || o.status == "rejected"
    val lines = heroLines(d, now)
    Sheet18(pad = 20.dp, spacing = 12.dp) {
        val words = @Composable { m: Modifier ->
            Column(m) {
                Text(
                    if (o.status == "delivering" && o.arrivedAt != null) "คนส่งมาถึงแล้ว" else if (o.status == "completed") "ได้รับอาหารแล้ว" else OrderWords.title(o.status, o.method),
                    style = KType.title.copy(fontSize = if (d.isTerminal) 22.sp else 26.sp, lineHeight = if (d.isTerminal) 31.sp else 36.sp), color = if (bad) c.bad else c.ink, modifier = Modifier.semantics { heading() },
                )
                lines.forEachIndexed { i, l -> Text(l, style = if (i == 0 && !d.isTerminal) KType.headline.copy(fontSize = 17.sp) else if (d.isTerminal) KType.callout else KType.subheadline, color = if (i == 0 && !d.isTerminal) c.brandDark else c.muted) }
                if (o.pickupCode != null && (o.status == "preparing" || o.status == "slip_review")) Text("รหัสรับ ${o.pickupCode}", style = KType.subheadline.semibold(), color = c.ink)
            }
        }
        val pinto = @Composable { Pinto(if (d.isTerminal) 93.dp else 119.dp, tiers = pintoTiers(o.status), ink = if (bad) c.muted else c.ink) }
        if (LocalDensity.current.fontScale > 1.4f) { pinto(); words(Modifier.fillMaxWidth()) }
        else Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(20.dp), Alignment.CenterVertically) { pinto(); words(Modifier.weight(1f)) }
        o.rejectReason?.takeIf { it.isNotBlank() }?.let { NoteBox("เหตุผลจากร้าน: $it", Tone.Warn) }
        o.cancelReason?.takeIf { it.isNotBlank() }?.let { NoteBox("เหตุผลที่ยกเลิก: $it", Tone.Warn) }
    }
}

/** ใต้ชื่อสถานะ: บรรทัดแรกบอกว่ารออะไร บรรทัดถัดไปเลขคิว (บอกจำนวนคิว ไม่เดาเวลา) */
private fun heroLines(d: OrderDetail, now: Long): List<String> {
    val o = d.order
    val q = d.queue
    val ahead = q?.ahead ?: 0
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
                else if (q != null) add(if (ahead > 0) "รออีก $ahead คิว" else "คิวถัดไปคือคุณ")
            }
            "completed" -> add("ขอบคุณที่สั่งกับเรา")
        }
        if (!d.isTerminal && q?.no != null) add(listOfNotNull("คิวของคุณ ${q.no}", ahead.takeIf { it > 0 && o.status != "preparing" }?.let { "รออีก $it คิว" }, q.calling?.takeIf { o.status == "preparing" }?.let { "ร้านเรียกถึง $it" }).joinToString(" · "))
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
    val later = if (c.dark) Color(0xFF48484A) else Color(0xFFD1D1D6)
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(c.surface).padding(horizontal = 16.dp, vertical = 10.dp)) {
        steps.forEachIndexed { i, (title, time) ->
            Row(
                Modifier.fillMaxWidth().heightIn(min = 40.dp).drawBehind {
                    // เส้นเชื่อมวงกลม: ช่วงที่ผ่านแล้วเข้ม ช่วงที่ยังไม่ถึงจาง
                    val x = 13.dp.toPx(); val r = 13.dp.toPx(); val w = 2.dp.toPx(); val mid = size.height / 2
                    if (i > 0) drawLine(if (i <= at) c.ink else later, Offset(x, 0f), Offset(x, mid - r), w)
                    if (i < steps.lastIndex) drawLine(if (i < at) c.ink else later, Offset(x, mid + r), Offset(x, size.height), w)
                }.clearAndSetSemantics { contentDescription = title + (if (i <= at && time != null) " ${timeText(time)}" else "") + if (i < at) " ผ่านแล้ว" else if (i == at) " ตอนนี้" else " ยังไม่ถึง" },
                Arrangement.spacedBy(12.dp), Alignment.CenterVertically,
            ) {
                Box(Modifier.size(26.dp).clip(CircleShape).then(if (i > at) Modifier.border(2.dp, later, CircleShape) else Modifier.background(if (i == at) c.brand else c.ink)), Alignment.Center) {
                    if (i < at) Icon(Icons.Filled.Check, null, Modifier.size(16.dp), tint = c.onInk) else if (i == at) Box(Modifier.size(8.dp).background(Color.White, CircleShape))
                }
                Text(title, style = if (i == at) KType.headline else KType.body, color = if (i <= at) c.ink else c.muted, modifier = Modifier.weight(1f))
                if (i <= at && time != null) Text(timeText(time), style = KType.subheadline, color = c.muted)
            }
        }
    }
}

/** ส่งที่ไหน (หรือโต๊ะไหน) และชวนเปิดแจ้งเตือนถ้ายังปิดอยู่ */
@Composable
private fun WhereAndPush(o: OrderDetail.Order) {
    val ask = rememberPushAsk()
    val place = o.deliveryNote?.takeIf { it.isNotBlank() && o.method == "delivery" }
    val table = o.tableLabel?.takeIf { it.isNotBlank() }
    if (place == null && table == null && ask == null) return
    RowGroup {
        if (place != null) InfoRow("ส่งที่ ${place.substringBefore(" · ")}", icon = Icons.Outlined.Place, sub = place.substringAfter(" · ", ""))
        if (table != null) InfoRow("โต๊ะ $table", icon = Icons.Outlined.Restaurant)
        if (ask != null) {
            if (place != null || table != null) RowLine()
            InfoRow("เปิดแจ้งเตือนไว้", icon = Icons.Outlined.NotificationsNone, sub = if (o.method == "delivery") "รู้ทันทีเมื่อร้านออกไปส่ง" else "รู้ทันทีเมื่ออาหารพร้อม หรือร้านตอบแชท", onClick = ask) { Text("เปิด", style = KType.callout.semibold(), color = K.colors.brandDark) }
        }
    }
}

/** รูปเมนูของร้าน (ออเดอร์ไม่ส่งรูปมา) · โหลดครั้งเดียวต่อร้าน ไม่ได้ก็ไม่เป็นไร */
private val menuPics = mutableMapOf<String, Map<String, String>>()

@Composable
private fun rememberMenuPics(shopId: String): Map<String, String> {
    var pics by remember(shopId) { mutableStateOf(menuPics[shopId].orEmpty()) }
    LaunchedEffect(shopId) {
        if (shopId !in menuPics) runCatching { Api.get<ShopDetail>("/shops/$shopId") }.getOrNull()?.let { s ->
            menuPics[shopId] = s.items.mapNotNull { m -> m.imageUrl?.let { m.id to it } }.toMap()
            pics = menuPics[shopId].orEmpty()
        }
    }
    return pics
}

@Composable
private fun Items(d: OrderDetail, pics: Map<String, String>) {
    val c = K.colors
    val o = d.order
    Sheet18(spacing = 12.dp) {
        d.items.forEach { i ->
            Row(Modifier.semantics(mergeDescendants = true) {}, Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
                if (pics.isNotEmpty()) MenuPic(pics[i.menuItemId], 48.dp, 12.dp)
                Column(Modifier.weight(1f)) {
                    Text("${i.name} ×${i.qty}", style = KType.headline, color = c.ink)
                    i.optionsText?.takeIf { it.isNotBlank() }?.let { Text(it, style = KType.footnote, color = c.muted) }
                    i.noted?.let { Text(it, style = KType.footnote, color = c.brandDark) }
                }
                Text(baht(i.price * i.qty), style = KType.headline, color = c.ink)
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
            Column(Modifier.weight(1f)) {
                Text("รวม", style = KType.headline.bold().copy(fontSize = 17.sp), color = c.ink)
                listOfNotNull(o.deliveryFee?.takeIf { it > 0 }?.let { "ค่าส่ง ${baht(it)}" }, off.takeIf { it > 0 }?.let { "ลดแล้ว ${baht(it)}" }).joinToString(" · ").takeIf { it.isNotEmpty() }?.let { Text(it, style = KType.footnote, color = c.muted) }
            }
            Text(baht(o.total + extra), style = KType.headline.bold().copy(fontSize = 17.sp), color = c.ink)
        }
        // ระหว่างทำอยู่ ที่ส่งกับโต๊ะมีแถวของตัวเองแล้ว
        if (d.isTerminal) o.deliveryNote?.takeIf { it.isNotBlank() }?.let { Text("ที่ส่ง $it", style = KType.footnote, color = c.muted) }
        if (d.isTerminal) o.tableLabel?.takeIf { it.isNotBlank() }?.let { Text("โต๊ะ $it", style = KType.footnote, color = c.muted) }
        Text(if (android.text.format.DateUtils.isToday(o.createdAt * 1000)) "สั่งเมื่อ ${timeText(o.createdAt)} น." else "สั่ง ${shortDay(o.createdAt)} ${timeText(o.createdAt)} น.", style = KType.footnote, color = c.muted)
    }
}

// ---------------- จ่ายเงิน ----------------

@Composable
private fun PayCard(content: @Composable ColumnScope.() -> Unit) =
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(K.colors.surface).padding(start = 16.dp, end = 16.dp, top = 18.dp, bottom = 16.dp), Arrangement.spacedBy(4.dp), Alignment.CenterHorizontally, content)

@Composable
private fun PaySum(total: Int) = Column(Modifier.clearAndSetSemantics { contentDescription = "ยอดที่ต้องโอน ${baht(total)}" }, horizontalAlignment = Alignment.CenterHorizontally) {
    Text("ยอดที่ต้องโอน", style = KType.subheadline, color = K.colors.muted)
    Text(baht(total), style = KType.largeTitle.copy(fontSize = 40.sp, lineHeight = 48.sp), color = K.colors.ink)
}

@Composable
private fun PaySteps(vararg steps: CharSequence) = Sheet18(pad = 0.dp) {
    val c = K.colors
    Column(Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
        steps.forEachIndexed { i, s ->
            Row(Modifier.fillMaxWidth().heightIn(min = 44.dp).padding(vertical = 4.dp).semantics(mergeDescendants = true) {}, Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
                Box(Modifier.defaultMinSize(26.dp, 26.dp).background(c.brandTint, CircleShape), Alignment.Center) { Text("${i + 1}", style = KType.subheadline.bold(), color = c.brandDark) }
                Text(s as? androidx.compose.ui.text.AnnotatedString ?: androidx.compose.ui.text.AnnotatedString(s.toString()), style = KType.callout, color = c.ink, modifier = Modifier.weight(1f))
            }
        }
    }
}

/** บันทึก QR กับ คัดลอกยอด */
@Composable
private fun QrTools(qr: android.graphics.Bitmap?, name: String, total: Int, onSaved: (Boolean) -> Unit) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val save: @Composable (Modifier) -> Unit = { m -> PillButton("บันทึก QR", { qr?.let { scope.launch { onSaved(saveToGallery(ctx, it, name)) } } }, m, kind = Kind.Soft, height = 48.dp, size = 15, pad = 8.dp, enabled = qr != null, icon = Icons.Outlined.FileDownload) }
    val copy: @Composable (Modifier) -> Unit = { m -> CopyPill(baht(total).filter { it.isDigit() || it == '.' }, "คัดลอกยอด", Kind.Soft, m, 48.dp) }
    if (LocalDensity.current.fontScale > 1.4f) Column(Modifier.padding(top = 10.dp), Arrangement.spacedBy(10.dp)) { save(Modifier); copy(Modifier.fillMaxWidth()) }
    else Row(Modifier.padding(top = 10.dp), Arrangement.spacedBy(10.dp)) { save(Modifier.weight(1f)); copy(Modifier.weight(1f)) }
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
            if (live) PaySteps(
                "บันทึก QR แล้วเปิดแอปธนาคาร",
                androidx.compose.ui.text.buildAnnotatedString { append("เช็กชื่อผู้รับว่าเป็น "); pushStyle(androidx.compose.ui.text.SpanStyle(fontWeight = FontWeight.SemiBold)); append(name ?: d.shop.name); pop(); append(" ถ้าไม่ตรงอย่าโอน") },
                "โอนแล้วกลับมาแนบสลิปที่นี่",
            )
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
private fun ReviewRow(orderId: String, shopName: String, open: Boolean, onStar: (Int) -> Unit) {
    val c = K.colors
    var state by remember { mutableStateOf<ReviewState?>(null) }
    LaunchedEffect(orderId, open) { if (!open) runCatching { Api.get<ReviewState>("/orders/$orderId/review") }.getOrNull()?.let { state = it } }
    val s = state ?: return
    val r = s.review
    if (r == null || r.rating == 0) Column(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(c.surface).padding(start = 16.dp, end = 16.dp, top = 18.dp, bottom = 12.dp), Arrangement.spacedBy(6.dp), Alignment.CenterHorizontally,
    ) {
        Text("มื้อนี้เป็นไงบ้าง", style = KType.headline.copy(fontSize = 18.sp), color = c.ink, modifier = Modifier.semantics { heading() })
        Text("แตะดาวเพื่อให้คะแนนร้าน", style = KType.subheadline, color = c.muted, textAlign = TextAlign.Center)
        StarPicker(0, 48.dp, onStar, glyph = 34.dp)
    }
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
fun ColumnScope.ReviewSheet(orderId: String, shopName: String, close: () -> Unit, stars: Int = 0) {
    val c = K.colors
    val scope = rememberCoroutineScope()
    var rating by remember { mutableIntStateOf(stars) }
    var tags by remember { mutableStateOf(setOf<String>()) }
    var text by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    val press = rememberPress()
    Column(Modifier.verticalScroll(rememberScrollState()).padding(horizontal = 16.dp).navigationBarsPadding().imePadding(), Arrangement.spacedBy(16.dp), Alignment.CenterHorizontally) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Text("อร่อยไหม", style = KType.title2, color = c.ink, modifier = Modifier.semantics { heading() })
            Text(shopName, style = KType.callout, color = c.muted, textAlign = TextAlign.Center)
        }
        StarPicker(rating, 48.dp, { if (!press.busy) rating = it }, gap = 4.dp)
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
