package com.kintaewnee.customer.ui.screens

import android.content.ClipData
import android.content.ClipboardManager
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.gestures.detectTransformGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.DirectionsWalk
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.ArrowUpward
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material.icons.outlined.AddCircleOutline
import androidx.compose.material.icons.outlined.CameraAlt
import androidx.compose.material.icons.outlined.Image
import androidx.compose.material.icons.outlined.LocationOn
import androidx.compose.material.icons.outlined.RadioButtonUnchecked
import androidx.compose.material.icons.outlined.ShoppingBag
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import coil.ImageLoader
import coil.compose.SubcomposeAsyncImage
import com.kintaewnee.customer.AppState
import com.kintaewnee.customer.api.Api
import com.kintaewnee.customer.api.ChatMessage
import com.kintaewnee.customer.api.ChatResponse
import com.kintaewnee.customer.api.MenuItem
import com.kintaewnee.customer.api.OrderDetail
import com.kintaewnee.customer.api.OrderExtra
import com.kintaewnee.customer.api.ShareableOrder
import com.kintaewnee.customer.api.ShareableResponse
import com.kintaewnee.customer.api.ShopDetail
import com.kintaewnee.customer.store.ImageEncoder
import com.kintaewnee.customer.store.QrImage
import com.kintaewnee.customer.store.Safety
import com.kintaewnee.customer.ui.Labels
import com.kintaewnee.customer.ui.LocalNav
import com.kintaewnee.customer.ui.Routes
import com.kintaewnee.customer.ui.baht
import com.kintaewnee.customer.ui.components.ConfirmDialog
import com.kintaewnee.customer.ui.components.ErrorBanner
import com.kintaewnee.customer.ui.components.Field
import com.kintaewnee.customer.ui.components.ListToggle
import com.kintaewnee.customer.ui.components.Loading
import com.kintaewnee.customer.ui.components.NoteBox
import com.kintaewnee.customer.ui.components.PrimaryButton
import com.kintaewnee.customer.ui.components.SettingsLinkButton
import com.kintaewnee.customer.ui.components.Tone
import com.kintaewnee.customer.ui.components.backAction
import com.kintaewnee.customer.ui.components.rememberLocationRequest
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType
import com.kintaewnee.customer.ui.theme.bold
import com.kintaewnee.customer.ui.theme.semibold
import com.kintaewnee.customer.ui.timeText
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable

private val quickReplies = listOf("อีก 5 นาทีถึง", "ขอไม่ใส่ผัก", "ขอช้อนส้อม")

private sealed interface ChatSheet {
    data object PickOrder : ChatSheet
    data object AddMenu : ChatSheet
    data object PickupPoint : ChatSheet
    data object Media : ChatSheet
    data class PayExtra(val extra: OrderExtra) : ChatSheet
}

@Serializable private data class ExtraQr(val payload: String, val amount: Int, val promptpayName: String? = null)

/** แชทกับร้านในออเดอร์ (เหมือน ChatView ใน iOS) */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ChatScreen(id: String) {
    val c = K.colors
    val ctx = LocalContext.current
    val nav = LocalNav.current
    val haptic = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()
    val listState = rememberLazyListState()
    val photoLoader = remember { ImageLoader.Builder(ctx).okHttpClient(Api.authedHttp).build() }

    var shopId by remember { mutableStateOf("") }
    var shopName by remember { mutableStateOf("") }
    var messages by remember { mutableStateOf<List<ChatMessage>>(emptyList()) }
    var extras by remember { mutableStateOf<List<OrderExtra>>(emptyList()) }
    var info by remember { mutableStateOf<ChatResponse.OrderInfo?>(null) }
    var open by remember { mutableStateOf(true) }
    var note by remember { mutableStateOf<String?>(null) }
    var blocked by remember { mutableStateOf(false) }
    var text by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    var sending by remember { mutableStateOf(false) }
    var sendingPhoto by remember { mutableStateOf(false) }
    var showAttach by remember { mutableStateOf(false) }
    var sheet by remember { mutableStateOf<ChatSheet?>(null) }
    var menuOpen by remember { mutableStateOf(false) }
    var confirmBlock by remember { mutableStateOf(false) }
    var reporting by remember { mutableStateOf<ChatMessage?>(null) }
    var reportAll by remember { mutableStateOf(false) }
    var viewing by remember { mutableStateOf<String?>(null) }
    var paidCount by remember { mutableStateOf<Int?>(null) }

    suspend fun load() {
        val r = runCatching { Api.get<ChatResponse>("/orders/$id/messages") }.getOrNull() ?: return
        if (r.messages != messages) messages = r.messages
        extras = r.extras.orEmpty()
        val paid = extras.count { it.status == "paid" }
        paidCount?.let { if (paid > it) haptic.performHapticFeedback(HapticFeedbackType.LongPress) }
        paidCount = paid
        info = r.order
        open = r.open
        note = r.closesNote
        blocked = r.blocked ?: blocked
    }

    suspend fun send(body: Map<String, Any?>): Boolean {
        sending = true
        return try {
            Api.postUnit("/orders/$id/messages", body)
            error = null; showAttach = false
            haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
            load(); true
        } catch (e: Exception) { error = e.message; false } finally { sending = false }
    }

    fun sendPhoto(encode: suspend () -> com.kintaewnee.customer.api.Encoded) {
        scope.launch {
            sendingPhoto = true; showAttach = false
            try {
                Api.uploadPhoto("/orders/$id/messages/photo", encode())
                error = null
                haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                load()
            } catch (e: Exception) { error = e.message ?: "ส่งรูปไม่สำเร็จ" }
            sendingPhoto = false
        }
    }

    fun setBlocked(on: Boolean) {
        scope.launch {
            try { if (on) Safety.block(shopId) else Safety.unblock(shopId); blocked = on; error = null } catch (e: Exception) { error = e.message }
        }
    }

    val pickPhoto = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri: Uri? ->
        if (uri != null) sendPhoto { ImageEncoder.chatPhoto(ctx, uri) }
    }
    val takePhoto = rememberLauncherForActivityResult(ActivityResultContracts.TakePicturePreview()) { bmp: Bitmap? ->
        if (bmp != null) sendPhoto { ImageEncoder.encode(bmp, 1280, 75) }
    }

    LaunchedEffect(id) {
        runCatching { Api.get<OrderDetail>("/orders/$id") }.getOrNull()?.let { shopId = it.shop.id; shopName = it.shop.name }
        while (true) { load(); delay(4000) }
    }
    LaunchedEffect(messages.size) {
        if (messages.isNotEmpty()) listState.animateScrollToItem(listState.layoutInfo.totalItemsCount.coerceAtLeast(1) - 1)
    }
    // ออกจากแชทแล้วให้ตัวเลขยังไม่อ่านในแท็บอัปเดต
    androidx.compose.runtime.DisposableEffect(Unit) { onDispose { AppState.scope.launch { AppState.session.reload() } } }

    Column(Modifier.fillMaxSize().background(c.bgSoft).imePadding()) {
        // หัว: ปุ่มกลับ ชื่อร้าน ออเดอร์ และเมนู ⋯
        Row(Modifier.fillMaxWidth().background(c.bgSoft).statusBarsPadding().height(56.dp).padding(horizontal = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = backAction()) { Icon(Icons.Filled.Close, "ปิด", tint = c.ink) }
            Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                Text(shopName.ifEmpty { "แชท" }, style = KType.headline, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                info?.let { Text("ออเดอร์ #${it.code} · ${Labels.status(it.status)}", style = KType.caption, color = c.muted, maxLines = 1) }
            }
            Box {
                IconButton(onClick = { menuOpen = true }) { Icon(Icons.Filled.MoreVert, "ตัวเลือกแชท", tint = c.ink) }
                DropdownMenu(menuOpen, { menuOpen = false }) {
                    DropdownMenuItem(text = { Text("รูปและออเดอร์ในแชทนี้") }, onClick = { menuOpen = false; sheet = ChatSheet.Media })
                    DropdownMenuItem(text = { Text("แจ้งข้อความไม่เหมาะสม") }, onClick = { menuOpen = false; reportAll = true })
                    if (blocked) {
                        DropdownMenuItem(text = { Text("เลิกบล็อกร้านนี้") }, onClick = { menuOpen = false; setBlocked(false) })
                    } else {
                        DropdownMenuItem(text = { Text("บล็อกร้านนี้", color = c.bad) }, onClick = { menuOpen = false; confirmBlock = true }, enabled = shopId.isNotEmpty())
                    }
                }
            }
        }

        LazyColumn(Modifier.weight(1f).fillMaxWidth(), state = listState, contentPadding = androidx.compose.foundation.layout.PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            info?.let { o ->
                item(key = "header") {
                    Row(
                        Modifier.fillMaxWidth().clip(RoundedCornerShape(K.radius)).background(c.surface).padding(12.dp),
                        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        Box(Modifier.size(40.dp).clip(RoundedCornerShape(12.dp)).background(c.brandTint), contentAlignment = Alignment.Center) {
                            Icon(Icons.Outlined.ShoppingBag, null, tint = c.brand)
                        }
                        Column(Modifier.weight(1f)) {
                            Text("ออเดอร์ #${o.code}", style = KType.subheadline.semibold(), color = c.ink)
                            Text("${Labels.method(o.method)} · ${baht(o.newTotal)}", style = KType.caption, color = c.muted)
                        }
                        TextButton(onClick = {
                            if (nav.previousBackStackEntry?.destination?.route == "order/{id}") nav.popBackStack() else nav.navigate(Routes.order(id))
                        }) { Text("ดูออเดอร์", style = KType.subheadline.semibold(), color = c.ink) }
                    }
                }
            }
            if (blocked) item(key = "blocked") { NoteBox("คุณบล็อกร้านนี้แล้ว ร้านส่งข้อความหาคุณไม่ได้ และข้อความเดิมจากร้านถูกซ่อน", Tone.Info) }
            if (messages.isEmpty()) item(key = "empty") {
                Text("ยังไม่มีข้อความ · แชทนี้ลบเองหลังออเดอร์จบ 24 ชม.", style = KType.footnote, color = c.muted, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth().padding(top = 24.dp))
            }
            items(messages, key = { it.id }) { m ->
                MessageRow(
                    m, id, extras, info, photoLoader,
                    onReport = { reporting = m },
                    onView = { viewing = m.id },
                    onPayExtra = { sheet = ChatSheet.PayExtra(it) },
                    onCancelExtra = { ex -> scope.launch { try { Api.postUnit("/orders/$id/extras/${ex.id}/cancel"); load() } catch (e: Exception) { error = e.message } } },
                    onOpenOrder = { oid -> nav.navigate(Routes.order(oid)) },
                )
            }
            if (sendingPhoto) item(key = "sending") {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End, verticalAlignment = Alignment.CenterVertically) {
                    CircularProgressIndicator(Modifier.size(16.dp), color = c.brand, strokeWidth = 2.dp)
                    Text("  กำลังส่งรูป…", style = KType.footnote, color = c.muted)
                }
            }
            note?.let { n -> item(key = "note") { Text(n, style = KType.footnote, color = c.muted) } }
        }

        // ช่องพิมพ์
        Column(Modifier.fillMaxWidth().background(c.surface).navigationBarsPadding().padding(vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            ErrorBanner(error, Modifier.padding(horizontal = 16.dp))
            if (open && !blocked) {
                Row(Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    quickReplies.forEach { q ->
                        Text(
                            q, style = KType.subheadline, color = c.ink,
                            modifier = Modifier.clip(CircleShape).border(1.dp, c.line, CircleShape).background(c.surface)
                                .clickable(enabled = !sending) { scope.launch { send(mapOf("body" to q)) } }
                                .padding(horizontal = 14.dp, vertical = 7.dp),
                        )
                    }
                }
            }
            Row(Modifier.padding(horizontal = 16.dp), verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                val rot by androidx.compose.animation.core.animateFloatAsState(if (showAttach) 45f else 0f, label = "plus")
                Box(
                    Modifier.size(40.dp).clip(CircleShape).background(c.fill).clickable(enabled = open) { showAttach = !showAttach; haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove) },
                    contentAlignment = Alignment.Center,
                ) { Icon(Icons.Filled.Add, if (showAttach) "ปิดแผงส่งของ" else "ส่งรูป ออเดอร์ และอื่นๆ", tint = c.ink, modifier = Modifier.rotate(rot)) }
                BasicTextField(
                    value = text, onValueChange = { text = it; if (showAttach) showAttach = false }, enabled = open,
                    textStyle = KType.body.copy(color = c.ink), maxLines = 4, cursorBrush = SolidColor(c.brand),
                    modifier = Modifier.weight(1f).heightIn(min = 40.dp).clip(RoundedCornerShape(20.dp)).background(c.fill).padding(horizontal = 14.dp, vertical = 9.dp),
                    decorationBox = { inner ->
                        if (text.isEmpty()) Text(if (open) "พิมพ์ข้อความถึงร้าน" else "แชทปิดแล้ว", style = KType.body, color = c.muted)
                        inner()
                    },
                )
                val canSend = open && !sending && text.isNotBlank()
                Box(
                    Modifier.size(40.dp).clip(CircleShape).background(if (canSend) c.brand else c.muted.copy(alpha = 0.5f))
                        .clickable(enabled = canSend) { scope.launch { if (send(mapOf("body" to text.trim()))) text = "" } },
                    contentAlignment = Alignment.Center,
                ) { Icon(Icons.Filled.ArrowUpward, "ส่ง", tint = Color.White) }
            }
            if (showAttach) {
                val method = info?.method
                Column(Modifier.padding(horizontal = 16.dp, vertical = 4.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Row(Modifier.fillMaxWidth()) {
                        AttachTile("รูปภาพ", Icons.Outlined.Image, !sendingPhoto) { pickPhoto.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) }
                        AttachTile("ถ่ายรูป", Icons.Outlined.CameraAlt, !sendingPhoto) {
                            runCatching { takePhoto.launch(null) }.onFailure { error = "เครื่องนี้ใช้กล้องไม่ได้ เลือกรูปจากคลังรูปแทน" }
                        }
                        AttachTile("ส่งออเดอร์", Icons.Outlined.ShoppingBag, true) { sheet = ChatSheet.PickOrder }
                    }
                    Row(Modifier.fillMaxWidth()) {
                        AttachTile("ขอเพิ่มเมนู", Icons.Outlined.AddCircleOutline, shopId.isNotEmpty()) { sheet = ChatSheet.AddMenu }
                        AttachTile("ถึงร้านแล้ว", Icons.AutoMirrored.Outlined.DirectionsWalk, method == "pickup") { scope.launch { send(mapOf("kind" to "arrived")) } }
                        AttachTile("ส่งจุดรับของ", Icons.Outlined.LocationOn, method == "delivery") { sheet = ChatSheet.PickupPoint }
                    }
                    Text("รูปถูกย่อก่อนส่ง และลบพร้อมแชท 24 ชม. หลังออเดอร์จบ", style = KType.caption, color = c.muted)
                }
            }
        }
    }

    // แผ่นล่างและหน้าต่าง
    sheet?.let { s ->
        ModalBottomSheet(onDismissRequest = { sheet = null }, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = c.bgSoft) {
            when (s) {
                ChatSheet.PickOrder -> OrderPickerSheet(id) { picked -> sheet = null; scope.launch { send(mapOf("kind" to "order", "order_id" to picked)) } }
                ChatSheet.AddMenu -> AddMenuSheet(id, shopId) { sheet = null; scope.launch { load() } }
                ChatSheet.PickupPoint -> PickupPointSheet { n, lat, lng -> sheet = null; scope.launch { send(mapOf("kind" to "pickup", "note" to n, "lat" to lat, "lng" to lng)) } }
                ChatSheet.Media -> MediaSheet(id, messages, photoLoader) { viewing = it }
                is ChatSheet.PayExtra -> PayExtraSheet(id, s.extra) { sheet = null; scope.launch { load() } }
            }
        }
    }
    if (confirmBlock) {
        ConfirmDialog(
            title = "บล็อก$shopName?",
            message = "ร้านจะส่งข้อความหาคุณไม่ได้ ข้อความเดิมจากร้านจะถูกซ่อน และร้านจะไม่แสดงในหน้าแรกกับการสุ่ม ออเดอร์นี้ยังดูได้ตามปกติ เลิกบล็อกได้ที่ บัญชี",
            confirm = "บล็อกร้านนี้", danger = true,
            onConfirm = { confirmBlock = false; setBlocked(true) }, onDismiss = { confirmBlock = false },
        )
    }
    reporting?.let { m -> ReportChatDialog(id, m.id, m.body, if (blocked) null else ({ setBlocked(true) })) { reporting = null } }
    if (reportAll) ReportChatDialog(id, null, null, if (blocked) null else ({ setBlocked(true) })) { reportAll = false }
    viewing?.let { mid -> PhotoViewer(Api.url("/orders/$id/messages/$mid/photo"), photoLoader) { viewing = null } }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun MessageRow(
    m: ChatMessage, orderId: String, extras: List<OrderExtra>, info: ChatResponse.OrderInfo?, loader: ImageLoader,
    onReport: () -> Unit, onView: () -> Unit, onPayExtra: (OrderExtra) -> Unit, onCancelExtra: (OrderExtra) -> Unit, onOpenOrder: (String) -> Unit,
) {
    val c = K.colors
    val ctx = LocalContext.current
    if (m.kind == "extra_update") {
        Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
            Text(m.body, style = KType.caption, color = c.muted, modifier = Modifier.clip(CircleShape).background(c.fill).padding(horizontal = 12.dp, vertical = 6.dp))
        }
        return
    }
    var menu by remember { mutableStateOf(false) }
    Row(Modifier.fillMaxWidth(), horizontalArrangement = if (m.mine) Arrangement.End else Arrangement.Start) {
        Column(horizontalAlignment = if (m.mine) Alignment.End else Alignment.Start, modifier = Modifier.widthIn(max = 300.dp)) {
            Box(Modifier.combinedClickable(onClick = { if (m.kind == "image") onView() }, onLongClick = { menu = true })) {
                when (m.kind ?: "text") {
                    "image" -> SubcomposeAsyncImage(
                        model = Api.url("/orders/$orderId/messages/${m.id}/photo"), imageLoader = loader, contentDescription = if (m.mine) "รูปที่คุณส่ง" else "รูปจากร้าน",
                        contentScale = ContentScale.Crop, modifier = Modifier.size(220.dp, 260.dp).clip(RoundedCornerShape(16.dp)).background(c.fill),
                        loading = { Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator(Modifier.size(20.dp), color = c.brand, strokeWidth = 2.dp) } },
                        error = { Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { Icon(Icons.Outlined.Image, null, tint = c.muted) } },
                    )
                    "order" -> CardShell("ออเดอร์ #${m.meta?.code.orEmpty()}", Icons.Outlined.ShoppingBag) {
                        m.meta?.items.orEmpty().take(4).forEach { Text("${it.name} ×${it.qty}", style = KType.subheadline, color = c.ink) }
                        Row {
                            Text(Labels.status(m.meta?.status.orEmpty()), style = KType.caption, color = c.muted, modifier = Modifier.weight(1f))
                            Text(baht(m.meta?.total ?: 0), style = KType.subheadline.bold(), color = c.ink)
                        }
                        m.meta?.pickupCode?.let { Text("รหัสรับ $it", style = KType.caption.bold(), color = c.brand) }
                        m.meta?.orderId?.let { oid -> TextButton(onClick = { onOpenOrder(oid) }) { Text("ดูออเดอร์", style = KType.subheadline.semibold(), color = c.ink) } }
                    }
                    "arrived" -> CardShell("ถึงร้านแล้ว", Icons.AutoMirrored.Outlined.DirectionsWalk) {
                        val pc = m.meta?.pickupCode
                        if (pc != null) {
                            Text("รหัสรับ", style = KType.caption, color = c.muted)
                            Text(pc, style = KType.title2, color = c.brand)
                        } else Text("ออเดอร์ #${m.meta?.code.orEmpty()}", style = KType.subheadline, color = c.ink)
                    }
                    "pickup" -> CardShell("จุดรับของ", Icons.Outlined.LocationOn) {
                        m.meta?.note?.takeIf { it.isNotEmpty() }?.let { Text(it, style = KType.subheadline, color = c.ink) }
                        val lat = m.meta?.lat
                        val lng = m.meta?.lng
                        if (lat != null && lng != null) TextButton(onClick = {
                            runCatching { ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("geo:$lat,$lng?q=$lat,$lng(จุดรับของ)"))) }
                        }) { Text("เปิดแผนที่", style = KType.subheadline.semibold(), color = c.ink) }
                    }
                    "extra" -> {
                        val ex = extras.firstOrNull { it.id == m.meta?.extraId }
                        if (ex != null) ExtraCard(ex, info?.code.orEmpty(), info?.newTotal, m.mine, onPayExtra, onCancelExtra) else TextBubble(m)
                    }
                    else -> TextBubble(m)
                }
                DropdownMenu(menu, { menu = false }) {
                    if (!m.mine) DropdownMenuItem(text = { Text("แจ้งข้อความนี้") }, onClick = { menu = false; onReport() })
                    if (m.kind == "image") {
                        DropdownMenuItem(text = { Text("ดูรูปเต็ม") }, onClick = { menu = false; onView() })
                    } else {
                        DropdownMenuItem(text = { Text("คัดลอก") }, onClick = {
                            menu = false
                            (ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("ข้อความ", m.body))
                        })
                    }
                }
            }
            Text(timeText(m.createdAt), style = KType.caption2, color = c.muted, modifier = Modifier.padding(top = 3.dp))
        }
    }
}

@Composable
private fun TextBubble(m: ChatMessage) {
    val c = K.colors
    Text(
        m.body, style = KType.body, color = if (m.mine) c.onInk else c.ink,
        modifier = Modifier.clip(RoundedCornerShape(18.dp)).background(if (m.mine) c.ink else c.surface).padding(horizontal = 14.dp, vertical = 10.dp),
    )
}

@Composable
private fun CardShell(title: String, icon: androidx.compose.ui.graphics.vector.ImageVector, content: @Composable () -> Unit) {
    val c = K.colors
    Column(
        Modifier.width(260.dp).clip(RoundedCornerShape(18.dp)).background(c.surface).border(1.dp, c.line, RoundedCornerShape(18.dp)).padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            Icon(icon, null, tint = c.ink, modifier = Modifier.size(18.dp))
            Text(title, style = KType.subheadline.semibold(), color = c.ink)
        }
        content()
    }
}

@Composable
private fun ExtraCard(ex: OrderExtra, code: String, newTotal: Int?, mine: Boolean, onPay: (OrderExtra) -> Unit, onCancel: (OrderExtra) -> Unit) {
    val c = K.colors
    CardShell("ขอเพิ่มเมนู · #$code · ${ex.statusText}", Icons.Outlined.AddCircleOutline) {
        ex.items.forEach { l ->
            Row {
                Text("${l.name} ×${l.qty}", style = KType.subheadline, color = c.ink, modifier = Modifier.weight(1f))
                Text(baht(l.price * l.qty), style = KType.subheadline, color = c.ink)
            }
        }
        if (ex.note.isNotEmpty()) Text(ex.note, style = KType.caption, color = c.muted)
        Box(Modifier.fillMaxWidth().height(1.dp).background(c.line))
        Row {
            Text("ส่วนเพิ่ม", style = KType.caption, color = c.muted, modifier = Modifier.weight(1f))
            Text(baht(ex.amount), style = KType.subheadline.bold(), color = c.ink)
        }
        if (newTotal != null && ex.status in setOf("accepted", "paid_review", "paid")) {
            Row {
                Text("ยอดใหม่ของออเดอร์", style = KType.caption, color = c.muted, modifier = Modifier.weight(1f))
                Text(baht(newTotal), style = KType.subheadline.bold(), color = c.ink)
            }
        }
        if (mine && ex.status == "accepted") PrimaryButton("สแกนจ่ายเพิ่ม ${baht(ex.amount)}", { onPay(ex) }, orange = true)
        if (mine && (ex.status == "pending" || ex.status == "accepted")) {
            TextButton(onClick = { onCancel(ex) }) { Text("ยกเลิกคำขอ", style = KType.subheadline, color = c.bad) }
        }
        if (ex.status == "paid") {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Filled.CheckCircle, null, tint = c.ok, modifier = Modifier.size(16.dp))
                Text(" ร้านได้รับเงินส่วนเพิ่มแล้ว", style = KType.caption, color = c.ok)
            }
        }
    }
}

@Composable
private fun androidx.compose.foundation.layout.RowScope.AttachTile(title: String, icon: androidx.compose.ui.graphics.vector.ImageVector, enabled: Boolean, onClick: () -> Unit) {
    val c = K.colors
    val haptic = LocalHapticFeedback.current
    Column(
        Modifier.weight(1f).graphicsLayer { alpha = if (enabled) 1f else 0.5f }.clip(RoundedCornerShape(12.dp))
            .clickable(enabled = enabled) { haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove); onClick() }.padding(vertical = 4.dp),
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Box(Modifier.size(52.dp).clip(RoundedCornerShape(16.dp)).background(c.fill), contentAlignment = Alignment.Center) {
            Icon(icon, null, tint = if (enabled) c.ink else c.muted)
        }
        Text(title, style = KType.caption, color = if (enabled) c.ink else c.muted)
    }
}

// MARK: แผ่นล่าง

@Composable
private fun SheetTitle(text: String) {
    Text(text, style = KType.headline, color = K.colors.ink, modifier = Modifier.fillMaxWidth().padding(bottom = 12.dp), textAlign = TextAlign.Center)
}

@Composable
private fun OrderPickerSheet(orderId: String, onPick: (String) -> Unit) {
    val c = K.colors
    var orders by remember { mutableStateOf<List<ShareableOrder>?>(null) }
    var picked by remember { mutableStateOf<String?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(orderId) {
        try {
            val r = Api.get<ShareableResponse>("/orders/$orderId/chat/shareable")
            orders = r.orders
            picked = r.orders.firstOrNull { it.id == orderId }?.id ?: r.orders.firstOrNull()?.id
        } catch (e: Exception) { error = e.message }
    }
    Column(Modifier.padding(horizontal = 16.dp).padding(bottom = 24.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        SheetTitle("ส่งออเดอร์")
        val list = orders
        if (list == null && error == null) Loading()
        list?.forEach { o ->
            Row(
                Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(c.surface).clickable { picked = o.id }.padding(12.dp),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Column(Modifier.weight(1f)) {
                    Text("#${o.code} · ${Labels.status(o.status)}", style = KType.subheadline.semibold(), color = c.ink)
                    o.itemSummary?.let { Text(it, style = KType.caption, color = c.muted, maxLines = 1, overflow = TextOverflow.Ellipsis) }
                }
                Text(baht(o.total), style = KType.subheadline, color = c.ink)
                Icon(if (picked == o.id) Icons.Filled.CheckCircle else Icons.Outlined.RadioButtonUnchecked, null, tint = if (picked == o.id) c.brand else c.line)
            }
        }
        Text("ร้านจะเห็นรายการ ยอดเงิน สถานะ และรหัสรับ ไม่เห็นเบอร์โทรหรือข้อมูลอื่นของคุณ", style = KType.footnote, color = c.muted)
        ErrorBanner(error)
        PrimaryButton("ส่งเข้าแชท", { picked?.let(onPick) }, orange = true, enabled = picked != null)
    }
}

@Composable
private fun AddMenuSheet(orderId: String, shopId: String, onSent: () -> Unit) {
    val c = K.colors
    val scope = rememberCoroutineScope()
    var items by remember { mutableStateOf<List<MenuItem>?>(null) }
    val qty = remember { mutableStateMapOf<String, Int>() }
    var note by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(shopId) { try { items = Api.get<ShopDetail>("/shops/$shopId").items } catch (e: Exception) { error = e.message } }
    val total = items.orEmpty().sumOf { it.price * (qty[it.id] ?: 0) }
    Column(Modifier.padding(horizontal = 16.dp).padding(bottom = 24.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        SheetTitle("ขอเพิ่มเมนู")
        if (items == null && error == null) Loading()
        items.orEmpty().filter { it.isAvailable }.forEach { it ->
            val n = qty[it.id] ?: 0
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(c.surface).padding(horizontal = 12.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(it.name, style = KType.subheadline, color = c.ink)
                    Text(baht(it.price), style = KType.caption, color = c.muted)
                }
                RoundIcon(androidx.compose.material.icons.Icons.Filled.Remove, "ลด", c.fill, c.ink, n > 0) { qty[it.id] = (n - 1).coerceAtLeast(0) }
                Text("$n", style = KType.subheadline, color = c.ink, modifier = Modifier.width(32.dp), textAlign = TextAlign.Center)
                RoundIcon(Icons.Filled.Add, "เพิ่ม", c.ink, c.onInk, n < 20) { qty[it.id] = (n + 1).coerceAtMost(20) }
            }
        }
        Text("ตัวเลือกพิเศษ เช่น ไม่ใส่ผัก พิมพ์ในหมายเหตุ ร้านจะตอบรับก่อน แล้วคุณค่อยสแกนจ่ายส่วนเพิ่มเข้าพร้อมเพย์ของร้าน", style = KType.footnote, color = c.muted)
        Field(note, { note = it }, label = "หมายเหตุถึงร้าน เช่น ไข่ดาวไม่สุก")
        ErrorBanner(error)
        PrimaryButton(if (busy) "กำลังส่ง…" else if (total > 0) "ส่งคำขอ · ${baht(total)}" else "เลือกเมนูก่อน", {
            scope.launch {
                busy = true
                try {
                    val lines = qty.filter { it.value > 0 }.map { mapOf("item_id" to it.key, "qty" to it.value) }
                    Api.postUnit("/orders/$orderId/extras", mapOf("items" to lines, "note" to note))
                    onSent()
                } catch (e: Exception) { error = e.message }
                busy = false
            }
        }, orange = true, enabled = total > 0 && !busy)
    }
}

@Composable
private fun PickupPointSheet(onSend: (String, Double?, Double?) -> Unit) {
    val c = K.colors
    val scope = rememberCoroutineScope()
    val loc = AppState.location
    val location by loc.location.collectAsState()
    val locError by loc.error.collectAsState()
    val place by loc.placeName.collectAsState()
    val denied by loc.denied.collectAsState()
    var note by remember { mutableStateOf("") }
    var withLocation by remember { mutableStateOf(false) }
    val ask = rememberLocationRequest { ok -> if (ok) scope.launch { loc.fetch() } else loc.onDenied() }
    Column(Modifier.padding(horizontal = 16.dp).padding(bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        SheetTitle("ส่งจุดรับของ")
        Field(note, { note = it }, label = "บอกจุดรับของ เช่น หน้าตึก 81 ประตูฝั่งลานจอด", singleLine = false, minLines = 2)
        Box(Modifier.clip(RoundedCornerShape(14.dp)).background(c.surface)) {
            ListToggle("แนบตำแหน่งปัจจุบัน", withLocation, { on -> withLocation = on; if (on) { if (loc.hasPermission) scope.launch { loc.fetch() } else ask() } }, divider = false)
        }
        if (withLocation) {
            when {
                locError != null -> { Text(locError.orEmpty(), style = KType.caption, color = c.warn); if (denied) SettingsLinkButton() }
                location == null -> Text("กำลังหาตำแหน่ง…", style = KType.caption, color = c.muted)
                else -> Text(place ?: "ได้ตำแหน่งแล้ว", style = KType.caption, color = c.muted)
            }
        }
        Text("ร้านจะเห็นตำแหน่งนี้ในแชทของออเดอร์นี้เท่านั้น และแชทจะถูกลบ 24 ชั่วโมงหลังออเดอร์จบ", style = KType.footnote, color = c.muted)
        val useLoc = withLocation && location != null
        PrimaryButton("ส่งเข้าแชท", {
            onSend(note.trim(), if (useLoc) location?.latitude else null, if (useLoc) location?.longitude else null)
        }, orange = true, enabled = note.isNotBlank() || useLoc)
    }
}

@Composable
private fun MediaSheet(orderId: String, messages: List<ChatMessage>, loader: ImageLoader, onView: (String) -> Unit) {
    val c = K.colors
    val photos = messages.filter { it.kind == "image" }.reversed()
    val cards = messages.filter { it.kind in setOf("order", "arrived", "pickup", "extra") }.reversed()
    Column(Modifier.padding(horizontal = 16.dp).padding(bottom = 24.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        SheetTitle("รูปและออเดอร์ในแชทนี้")
        Text("รูป", style = KType.subheadline.semibold(), color = c.ink)
        if (photos.isEmpty()) Text("ยังไม่มีรูปในแชทนี้", style = KType.subheadline, color = c.muted)
        photos.chunked(3).forEach { row ->
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                row.forEach { m ->
                    SubcomposeAsyncImage(
                        model = Api.url("/orders/$orderId/messages/${m.id}/photo"), imageLoader = loader, contentDescription = "รูปในแชท",
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.size(100.dp).clip(RoundedCornerShape(12.dp)).background(c.fill).clickable { onView(m.id) },
                    )
                }
            }
        }
        Spacer(Modifier.height(6.dp))
        Text("ออเดอร์และการ์ด", style = KType.subheadline.semibold(), color = c.ink)
        if (cards.isEmpty()) Text("ยังไม่มี", style = KType.subheadline, color = c.muted)
        cards.forEach { m ->
            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(c.surface).padding(10.dp)) {
                Text(m.body, style = KType.subheadline, color = c.ink)
                Text(timeText(m.createdAt), style = KType.caption, color = c.muted)
            }
        }
    }
}

@Composable
private fun PayExtraSheet(orderId: String, extra: OrderExtra, onDone: () -> Unit) {
    val c = K.colors
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var qr by remember { mutableStateOf<Bitmap?>(null) }
    var name by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf<String?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var saved by remember { mutableStateOf(false) }
    LaunchedEffect(extra.id) {
        try {
            val r = Api.get<ExtraQr>("/orders/$orderId/extras/${extra.id}/qr")
            name = r.promptpayName
            qr = withContext(Dispatchers.Default) { QrImage.bitmap(r.payload) }
        } catch (e: Exception) { error = e.message }
    }
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri: Uri? ->
        if (uri == null) return@rememberLauncherForActivityResult
        scope.launch {
            error = null
            try {
                busy = "กำลังอ่านสลิป…"
                val bmp = ImageEncoder.load(ctx, uri, 2400)
                val code = ImageEncoder.readQr(bmp)
                if (code.isEmpty()) {
                    error = "อ่าน QR บนสลิปไม่ได้ ใช้รูปสลิปเต็มที่บันทึกจากแอปธนาคาร (ไม่ครอป ไม่ถ่ายจากจอ)"
                } else {
                    busy = "กำลังส่งสลิป…"
                    Api.uploadSlip("/orders/$orderId/extras/${extra.id}/slip", ImageEncoder.encode(bmp, 1080, 65, gray = true), code)
                    onDone()
                }
            } catch (e: Exception) { error = e.message }
            busy = null
        }
    }
    Column(
        Modifier.padding(horizontal = 16.dp).padding(bottom = 24.dp).verticalScroll(rememberScrollState()),
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        SheetTitle("จ่ายส่วนเพิ่ม")
        Text("ยอดส่วนเพิ่ม", style = KType.subheadline, color = c.muted)
        Text(baht(extra.amount), style = KType.largeTitle, color = c.ink)
        Box(Modifier.size(250.dp).clip(RoundedCornerShape(K.radius)).background(Color.White).padding(16.dp), contentAlignment = Alignment.Center) {
            val b = qr
            if (b != null) Image(b.asImageBitmap(), "QR พร้อมเพย์ของร้าน", Modifier.fillMaxSize()) else if (error == null) CircularProgressIndicator(color = c.brand)
        }
        name?.let { Text("ชื่อบัญชี: $it", style = KType.subheadline, color = c.ink) }
        Text("พร้อมเพย์ของร้าน เงินเข้าร้านโดยตรง", style = KType.footnote, color = c.muted)
        Text("บันทึก QR แล้วสแกนจ่ายในแอปธนาคาร จากนั้นแนบสลิปที่นี่", style = KType.footnote, color = c.muted, textAlign = TextAlign.Center)
        if (saved) Text("บันทึก QR ลงคลังรูปแล้ว", style = KType.footnote, color = c.ok)
        ErrorBanner(error)
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            PrimaryButton("บันทึก QR", {
                val b = qr ?: return@PrimaryButton
                scope.launch {
                    val ok = saveToGallery(ctx, b, "kintaewnee-qr-${extra.id}")
                    if (ok) saved = true else error = "บันทึกรูปไม่สำเร็จ ลองแคปหน้าจอแทน"
                }
            }, Modifier.weight(1f), enabled = qr != null)
            PrimaryButton(busy ?: "แนบสลิป", { picker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) }, Modifier.weight(1f), orange = true, enabled = busy == null)
        }
    }
}

/** บันทึกรูปลงคลังรูป (Android 10 ขึ้นไปไม่ต้องขอสิทธิ์) · เครื่องเก่ากว่านั้นให้แคปหน้าจอแทน */
suspend fun saveToGallery(ctx: Context, bmp: Bitmap, name: String): Boolean = withContext(Dispatchers.IO) {
    if (Build.VERSION.SDK_INT < 29) return@withContext false
    runCatching {
        val values = ContentValues().apply {
            put(MediaStore.Images.Media.DISPLAY_NAME, "$name.png")
            put(MediaStore.Images.Media.MIME_TYPE, "image/png")
            put(MediaStore.Images.Media.RELATIVE_PATH, "Pictures/กินแถวนี้")
        }
        val uri = ctx.contentResolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values) ?: return@runCatching false
        ctx.contentResolver.openOutputStream(uri)?.use { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) } ?: return@runCatching false
        true
    }.getOrDefault(false)
}

/** ดูรูปเต็มจอ: ซูมด้วยสองนิ้ว */
@Composable
private fun PhotoViewer(url: String, loader: ImageLoader, onClose: () -> Unit) {
    var zoom by remember { mutableStateOf(1f) }
    var offset by remember { mutableStateOf(androidx.compose.ui.geometry.Offset.Zero) }
    Dialog(onDismissRequest = onClose, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Box(Modifier.fillMaxSize().background(Color.Black)) {
            SubcomposeAsyncImage(
                model = url, imageLoader = loader, contentDescription = "รูปเต็ม", contentScale = ContentScale.Fit,
                modifier = Modifier.fillMaxSize()
                    .pointerInput(Unit) {
                        detectTransformGestures { _, pan, z, _ ->
                            zoom = (zoom * z).coerceIn(1f, 4f)
                            offset = if (zoom == 1f) androidx.compose.ui.geometry.Offset.Zero else offset + pan
                        }
                    }
                    .graphicsLayer { scaleX = zoom; scaleY = zoom; translationX = offset.x; translationY = offset.y },
                loading = { Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator(color = Color.White) } },
            )
            IconButton(onClick = onClose, modifier = Modifier.align(Alignment.TopEnd).statusBarsPadding().padding(8.dp)) {
                Icon(Icons.Filled.Close, "ปิด", tint = Color.White)
            }
        }
    }
}
