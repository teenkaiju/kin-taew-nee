package com.kintaewnee.customer.ui.screens

import androidx.compose.foundation.lazy.LazyListScope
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
import androidx.compose.animation.core.animateFloatAsState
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
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.isImeVisible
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
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.outlined.AddCircleOutline
import androidx.compose.material.icons.outlined.CameraAlt
import androidx.compose.material.icons.outlined.Image
import androidx.compose.material.icons.outlined.LocationOn
import androidx.compose.material.icons.outlined.Phone
import androidx.compose.material.icons.outlined.RadioButtonUnchecked
import androidx.compose.material.icons.outlined.ReportProblem
import androidx.compose.material.icons.outlined.ShoppingBag
import androidx.compose.material.icons.outlined.SwapHoriz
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
import com.kintaewnee.customer.api.ChatEvent
import com.kintaewnee.customer.api.ChatMessage
import com.kintaewnee.customer.api.ChatResponse
import com.kintaewnee.customer.api.ChatSocket
import com.kintaewnee.customer.api.MenuItem
import com.kintaewnee.customer.api.OrderDetail
import com.kintaewnee.customer.api.OrderExtra
import com.kintaewnee.customer.api.ShareableOrder
import com.kintaewnee.customer.api.ShareableResponse
import com.kintaewnee.customer.api.ShopDetail
import com.kintaewnee.customer.store.ImageEncoder
import com.kintaewnee.customer.store.OrderWords
import com.kintaewnee.customer.store.QrImage
import com.kintaewnee.customer.store.Safety
import com.kintaewnee.customer.store.Sounds
import com.kintaewnee.customer.ui.Labels
import com.kintaewnee.customer.ui.LocalNav
import com.kintaewnee.customer.ui.Routes
import com.kintaewnee.customer.ui.baht
import com.kintaewnee.customer.ui.components.BackRound
import com.kintaewnee.customer.ui.components.ConfirmDialog
import com.kintaewnee.customer.ui.components.ErrorBanner
import com.kintaewnee.customer.ui.components.Field
import com.kintaewnee.customer.ui.components.Hair
import com.kintaewnee.customer.ui.components.ListToggle
import com.kintaewnee.customer.ui.components.Loading
import com.kintaewnee.customer.ui.components.LocalScreen
import com.kintaewnee.customer.ui.components.NoteBox
import com.kintaewnee.customer.ui.components.P
import com.kintaewnee.customer.ui.components.PrimaryButton
import com.kintaewnee.customer.ui.components.RoundButton
import com.kintaewnee.customer.ui.components.SecondaryButton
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

/** ข้อความด่วนตามวิธีรับ (ชุดเดียวกับ ChatPanel.tsx) · ร้านส่ง: ลูกค้ารออยู่ที่ห้อง ไม่ได้มาหน้าร้าน */
private fun quickReplies(method: String?) = when (method) {
    "delivery" -> listOf("ลงไปรับแล้ว", "วางหน้าห้องได้เลย", "รอแป๊บนึง", "ขอบคุณ", "ขอช้อนส้อม")
    "dinein" -> listOf("ขอน้ำเปล่า", "ขอช้อนส้อม", "ขอไม่ใส่ผัก", "ขอบคุณ")
    else -> listOf("ถึงหน้าร้านแล้ว", "ขอบคุณ", "อีก 5 นาทีถึง", "ขอไม่ใส่ผัก", "ขอช้อนส้อม")
}

/** ข้อความที่ส่งไม่ถึง (เน็ตหลุด = รอส่งเอง · อื่น ๆ = แตะส่งใหม่) */
private data class FailedText(val key: Long, val body: String, val at: Long, val waiting: Boolean)

/** ข้อความ + บรรทัดสถานะ เรียงตามเวลา */
private sealed interface ChatItem {
    val at: Long
    val key: String
    data class Msg(val m: ChatMessage) : ChatItem { override val at get() = m.createdAt; override val key get() = m.id }
    data class Event(val e: ChatEvent) : ChatItem { override val at get() = e.at; override val key get() = "e${e.at}${e.text}" }
}

private sealed interface ChatSheet {
    data object PickOrder : ChatSheet
    data object AddMenu : ChatSheet
    data object PickupPoint : ChatSheet
    data object Media : ChatSheet
    data class PayExtra(val extra: OrderExtra) : ChatSheet
}

/** กันโหลดซ้อน (หน้าแชทเรียกจาก main thread อย่างเดียว) */
private class LoadGate { var busy = false; var again = false }

@Serializable private data class ExtraQr(val payload: String, val amount: Int, val promptpayName: String? = null)

/** แชทกับร้านในออเดอร์ (เหมือน ChatView ใน iOS) · order = ฝังในหน้าออเดอร์จอกว้าง: หัวสั้น มีปุ่มโทร และรายการอาหารเหนือช่องพิมพ์ */
@OptIn(ExperimentalMaterial3Api::class, androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
fun ChatScreen(id: String, order: OrderDetail? = null) {
    val c = K.colors
    val ctx = LocalContext.current
    val nav = LocalNav.current
    val haptic = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()
    val listState = rememberLazyListState()
    val photoLoader = remember { ImageLoader.Builder(ctx).okHttpClient(Api.authedHttp).build() }

    var shopId by remember { mutableStateOf("") }
    var shopName by remember { mutableStateOf("") }
    var shopPhone by remember { mutableStateOf<String?>(null) }
    val phone = !LocalScreen.current.wide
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
    var confirmDelete by remember { mutableStateOf(false) }
    var reporting by remember { mutableStateOf<ChatMessage?>(null) }
    var reportAll by remember { mutableStateOf(false) }
    var viewing by remember { mutableStateOf<String?>(null) }
    var paidCount by remember { mutableStateOf<Int?>(null) }
    var peerSeen by remember { mutableStateOf(0L) }
    var peerTyping by remember { mutableStateOf(false) }
    var muted by remember { mutableStateOf(false) }
    var events by remember { mutableStateOf<List<ChatEvent>>(emptyList()) }
    var deletesAt by remember { mutableStateOf<Long?>(null) }
    var failed by remember { mutableStateOf<List<FailedText>>(emptyList()) }
    var typingSentAt by remember { mutableStateOf(0L) }
    var typingUntil by remember { mutableStateOf(0L) }
    val online by rememberOnline()
    // สายเรียลไทม์ (docs/CHAT-REALTIME.md) · ต่อไม่ได้ = ดึงแบบเดิม
    val live = remember { ChatSocket(scope) }
    val gate = remember { LoadGate() }

    suspend fun load() {
        // open=1 เฉพาะรอบแรก: เปิดห้องแล้ว แจ้งเตือนของห้องนี้ถือว่าอ่าน
        val r = runCatching { Api.get<ChatResponse>("/orders/$id/messages" + if (info == null) "?open=1" else "") }.getOrNull() ?: return
        // ร้านตอบระหว่างเปิดห้องอยู่ = เสียงแชท (ครั้งแรกที่โหลดและแชทที่ปิดเสียงไว้ ไม่ดัง)
        val peer = r.messages.lastOrNull { !it.mine }
        if (info != null && r.muted != true && peer != null && messages.none { it.id == peer.id }) Sounds.play(Sounds.Name.Chat)
        if (r.messages != messages) messages = r.messages
        extras = r.extras.orEmpty()
        val paid = extras.count { it.status == "paid" }
        paidCount?.let { if (paid > it) haptic.performHapticFeedback(HapticFeedbackType.LongPress) }
        paidCount = paid
        info = r.order
        open = r.open
        note = r.closesNote
        blocked = r.blocked ?: blocked
        peerSeen = r.peerSeenAt ?: 0
        peerTyping = (r.peerTyping ?: false) || System.currentTimeMillis() < typingUntil
        muted = r.muted ?: false
        events = r.events.orEmpty()
        deletesAt = r.deletesAt
    }

    /** โหลดทีละรอบ · สัญญาณมาระหว่างโหลด = จำไว้แล้วโหลดอีกรอบเดียวหลังเสร็จ */
    suspend fun loadSoon() {
        if (gate.busy) { gate.again = true; return }
        gate.busy = true
        try {
            do { gate.again = false; load() } while (gate.again)
        } finally { gate.busy = false }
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

    /** ส่งข้อความพิมพ์/ข้อความด่วน · ไม่สำเร็จ = เก็บไว้ให้แตะส่งใหม่ (เน็ตหลุด = รอส่งเองเมื่อกลับมาออนไลน์) */
    suspend fun sendText(raw: String) {
        val body = raw.trim()
        if (body.isEmpty()) return
        val t = System.currentTimeMillis()
        if (!online) { failed = failed + FailedText(t, body, t / 1000, true); return }
        if (!send(mapOf("body" to body))) {
            failed = failed + FailedText(t, body, t / 1000, !online)
            if (!online) error = null
        }
    }

    fun pingTyping(v: String) {
        val t = System.currentTimeMillis()
        if (v.isBlank() || t - typingSentAt < 3000) return
        typingSentAt = t
        if (!live.sendTyping()) scope.launch { runCatching { Api.postUnit("/orders/$id/typing") } }
    }

    fun setMuted(on: Boolean) {
        scope.launch {
            try { Api.postUnit("/orders/$id/chat/mute", mapOf("muted" to on)); muted = on; error = null } catch (e: Exception) { error = e.message }
        }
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
        runCatching { Api.get<OrderDetail>("/orders/$id") }.getOrNull()?.let { shopId = it.shop.id; shopName = it.shop.name; shopPhone = it.shop.phone?.takeIf { p -> p.isNotBlank() } }
        live.onSignal = { sig ->
            when (sig) {
                ChatSocket.Signal.Typing -> {
                    typingUntil = System.currentTimeMillis() + 6000
                    peerTyping = true
                    scope.launch {
                        delay(6100)
                        if (System.currentTimeMillis() >= typingUntil) peerTyping = false
                    }
                }
                ChatSocket.Signal.Changed -> { typingUntil = 0; scope.launch { loadSoon() } }
                ChatSocket.Signal.Seen -> scope.launch { loadSoon() }
            }
        }
        live.start("/orders/$id/ws")
        // สายต่ออยู่: ดึงสำรองทุก 20 วินาที · ไม่มีสาย: ทุก 2.5 วินาทีเหมือนเดิม
        var last = 0L
        while (true) {
            val t = System.currentTimeMillis()
            if (!live.connected || t - last >= 20_000) { loadSoon(); last = t }
            delay(2500)
        }
    }
    // ออกจากแอป = ปิดสาย · กลับมา = ต่อใหม่ + โหลด 1 รอบ
    val lifecycle = androidx.lifecycle.compose.LocalLifecycleOwner.current.lifecycle
    androidx.compose.runtime.DisposableEffect(lifecycle) {
        val obs = androidx.lifecycle.LifecycleEventObserver { _, e ->
            when (e) {
                androidx.lifecycle.Lifecycle.Event.ON_START -> { live.start("/orders/$id/ws"); scope.launch { loadSoon() } }
                androidx.lifecycle.Lifecycle.Event.ON_STOP -> live.stop()
                else -> Unit
            }
        }
        lifecycle.addObserver(obs)
        onDispose { lifecycle.removeObserver(obs); live.stop() }
    }
    // เน็ตกลับมา: ส่งที่รอไว้
    LaunchedEffect(online) {
        if (online) {
            live.reconnectNow()
            val waiting = failed.filter { it.waiting }
            failed = failed.filterNot { it.waiting }
            for (f in waiting) sendText(f.body)
        }
    }
    LaunchedEffect(messages.size, events.size) {
        if (messages.isNotEmpty()) listState.animateScrollToItem(listState.layoutInfo.totalItemsCount.coerceAtLeast(1) - 1)
    }
    // ออกจากแชทแล้วให้ตัวเลขยังไม่อ่านในแท็บอัปเดต
    androidx.compose.runtime.DisposableEffect(Unit) { onDispose { AppState.scope.launch { AppState.session.reload() } } }

    Column(Modifier.fillMaxSize().background(if (order == null) c.bgSoft else c.surface).imePadding()) {
        // หัว: ปุ่มกลับ ชื่อร้าน ออเดอร์ และเมนู ⋯
        Row(Modifier.fillMaxWidth().background(if (order == null) c.bgSoft else c.surface).then(if (order == null) Modifier.statusBarsPadding() else Modifier).height(56.dp).padding(horizontal = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            if (order != null) Text("แชทกับร้าน", style = KType.headline.bold(), color = c.ink, modifier = Modifier.weight(1f).padding(start = 12.dp))
            else if (nav.atRoot) Spacer(Modifier.width(48.dp)) else if (phone) BackRound(backAction(), bg = Color.Transparent) else IconButton(onClick = backAction()) { Icon(Icons.Filled.Close, "ปิด", tint = c.ink) }
            if (order == null) Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                Text(shopName.ifEmpty { "แชท" }, style = KType.headline, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                if (!phone) info?.let { Text("ออเดอร์ #${it.code}", style = KType.caption, color = c.muted, maxLines = 1) }
            }
            val tel = shopPhone
            if (phone && tel != null) IconButton(onClick = { dial(ctx, tel) }) { Icon(Icons.Outlined.Phone, "โทรหาร้าน", tint = c.ink) }
            Box {
                IconButton(onClick = { menuOpen = true }) { Icon(Icons.Filled.MoreVert, "ตัวเลือกแชท", tint = c.ink) }
                DropdownMenu(menuOpen, { menuOpen = false }) {
                    DropdownMenuItem(text = { Text("รูปและออเดอร์ในแชทนี้") }, onClick = { menuOpen = false; sheet = ChatSheet.Media })
                    if (open) DropdownMenuItem(text = { Text(if (muted) "เปิดเสียงแจ้งเตือนแชทนี้" else "ปิดเสียงแจ้งเตือนแชทนี้") }, onClick = { menuOpen = false; setMuted(!muted) })
                    DropdownMenuItem(text = { Text("แจ้งข้อความไม่เหมาะสม") }, onClick = { menuOpen = false; reportAll = true })
                    DropdownMenuItem(text = { Text("ลบแชท", color = c.bad) }, onClick = { menuOpen = false; confirmDelete = true })
                    if (blocked) {
                        DropdownMenuItem(text = { Text("เลิกบล็อกร้านนี้") }, onClick = { menuOpen = false; setBlocked(false) })
                    } else {
                        DropdownMenuItem(text = { Text("บล็อกร้านนี้", color = c.bad) }, onClick = { menuOpen = false; confirmBlock = true }, enabled = shopId.isNotEmpty())
                    }
                }
            }
            order?.shop?.phone?.takeIf { it.isNotBlank() }?.let { p ->
                Box(Modifier.padding(end = 8.dp)) { com.kintaewnee.customer.ui.components.RoundButton(Icons.Outlined.Phone, "โทรหาร้าน", 44.dp, c.fill) { dial(ctx, p) } }
            }
        }
        if (order != null) com.kintaewnee.customer.ui.components.Hair()

        LazyColumn(Modifier.weight(1f).fillMaxWidth(), state = listState, contentPadding = androidx.compose.foundation.layout.PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            info?.takeIf { order == null }?.let { o ->
                if (phone) gap("header") {
                    Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
                        Box(
                            Modifier.heightIn(min = 40.dp).clickable(onClickLabel = "ดูออเดอร์") {
                                if (nav.previousBackStackEntry?.destination?.route == "order/{id}") nav.popBackStack() else nav.navigate(Routes.order(id))
                            }, contentAlignment = Alignment.Center,
                        ) {
                            Text("ออเดอร์ #${o.code} ${OrderWords.title(o.status, o.method)}", style = KType.footnote.semibold(), color = c.muted, modifier = Modifier.clip(CircleShape).background(P.track).padding(horizontal = 12.dp, vertical = 5.dp))
                        }
                    }
                } else gap("header") {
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
                        ChatStatusPill(o.status)
                        TextButton(onClick = {
                            if (nav.previousBackStackEntry?.destination?.route == "order/{id}") nav.popBackStack() else nav.navigate(Routes.order(id))
                        }) { Text("ดูออเดอร์", style = KType.subheadline.semibold(), color = c.ink) }
                    }
                }
            }
            if (!online) gap("offline") { NoteBox("ไม่มีอินเทอร์เน็ต · ข้อความจะส่งเมื่อกลับมาออนไลน์", Tone.Info) }
            if (blocked) gap("blocked") { NoteBox("คุณบล็อกร้านนี้แล้ว ร้านส่งข้อความหาคุณไม่ได้ และข้อความเดิมจากร้านถูกซ่อน", Tone.Info) }
            if (messages.isEmpty() && events.isEmpty()) gap("empty") {
                Text("ยังไม่มีข้อความ · แชทนี้ลบเองหลังออเดอร์จบ 24 ชม.", style = KType.footnote, color = c.muted, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth().padding(top = 24.dp))
            }
            val marks = receiptMarks(messages, { it.id }, { it.mine }) { peerSeen > it.createdAt }
            val list = (events.map { ChatItem.Event(it) } + messages.map { ChatItem.Msg(it) }).withIndex()
                .sortedWith(compareBy({ it.value.at }, { it.index })).map { it.value }
            list.forEachIndexed { i, it ->
                if (i == 0 || !sameDay(list[i - 1].at, it.at)) gap("d-${it.key}") { DayDivider(it.at) }
                when (it) {
                    is ChatItem.Event -> gap(it.key) {
                        Text("${timeText(it.e.at)} · ${it.e.text}", style = KType.caption, color = c.muted, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
                    }
                    is ChatItem.Msg -> gap(it.key, isJoined(list, i, marks)) {
                        val m = it.m
                        MessageRow(
                            m, id, extras, info, photoLoader, marks[m.id], isJoined(list, i, marks),
                    onReport = { reporting = m },
                    onView = { viewing = m.id },
                    onPayExtra = { sheet = ChatSheet.PayExtra(it) },
                    onCancelExtra = { ex -> scope.launch { try { Api.postUnit("/orders/$id/extras/${ex.id}/cancel"); load() } catch (e: Exception) { error = e.message } } },
                            onOpenOrder = { oid -> nav.navigate(Routes.order(oid)) },
                            onSwap = { yes ->
                                scope.launch {
                                    try { Api.postUnit("/orders/$id/swaps/${m.id}/answer", mapOf("accept" to yes)); load() } catch (e: Exception) { error = e.message; load() }
                                }
                            },
                        )
                    }
                }
            }
            failed.forEach { f ->
                gap("f${f.key}") {
                    Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.End) {
                        Text(
                            f.body, style = KType.body, color = if (phone) Color.White else c.onInk,
                            modifier = Modifier.clip(RoundedCornerShape(18.dp)).background((if (phone) c.brand else c.ink).copy(alpha = if (f.waiting) 0.6f else 1f)).padding(horizontal = 14.dp, vertical = 10.dp),
                        )
                        if (f.waiting) {
                            Text("รอส่ง", style = KType.caption, color = c.muted, modifier = Modifier.padding(top = 4.dp))
                        } else {
                            Text(
                                "ส่งไม่สำเร็จ · แตะเพื่อส่งใหม่", style = KType.caption.semibold(), color = c.bad,
                                modifier = Modifier.padding(top = 4.dp).clickable { failed = failed.filterNot { x -> x.key == f.key }; scope.launch { sendText(f.body) } },
                            )
                        }
                    }
                }
            }
            if (open && peerTyping) gap("typing") {
                TypingBubble(shopName.ifEmpty { "ร้าน" })
            }
            if (sendingPhoto) gap("sending") {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End, verticalAlignment = Alignment.CenterVertically) {
                    CircularProgressIndicator(Modifier.size(16.dp), color = c.brand, strokeWidth = 2.dp)
                    Text("  กำลังส่งรูป…", style = KType.footnote, color = c.muted)
                }
            }
            note?.let { n -> gap("note") { Text(n, style = KType.footnote, color = c.muted) } }
        }

        // หน้าออเดอร์จอกว้าง: รายการที่สั่งอยู่เหนือช่องพิมพ์ (ซ่อนตอนแป้นพิมพ์เปิด)
        if (order != null && !androidx.compose.foundation.layout.WindowInsets.isImeVisible) {
            com.kintaewnee.customer.ui.components.Hair()
            Column(Modifier.heightIn(max = 180.dp).verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 12.dp)) { OrderLines(order) }
        }
        // ออเดอร์จบแล้วยังคุยต่อได้: บอกว่าเหลือกี่ชั่วโมง
        val until = deletesAt
        if (open && until != null) Text(
            "ออเดอร์จบแล้ว คุยต่อได้อีก ${maxOf(1L, (until - System.currentTimeMillis() / 1000 + 3599) / 3600)} ชม. แล้วแชทนี้ลบเอง", style = KType.footnote, color = c.muted, textAlign = TextAlign.Center,
            modifier = Modifier.fillMaxWidth().background(c.surface).padding(start = 16.dp, end = 16.dp, top = 8.dp),
        )
        // แชทปิดแล้ว: บอกว่าลบเองเมื่อไร · รีวิวร้าน · ติดต่อทีมงาน
        if (!open && info != null) {
            val o = info!!
            val left = deletesAt?.let { it - System.currentTimeMillis() / 1000 }
            val closedText = if (left != null && left > 0) "ออเดอร์จบแล้ว ส่งข้อความเพิ่มไม่ได้ · แชทนี้ลบเองใน ${left / 3600 + 1} ชม." else note ?: "ส่งข้อความในแชทนี้ไม่ได้"
            Column(Modifier.fillMaxWidth().background(c.surface).navigationBarsPadding().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(closedText, style = KType.footnote, color = c.muted, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    if (o.status == "completed") PrimaryButton("รีวิวร้าน", { nav.navigate(Routes.order(id)) }, Modifier.weight(1f), orange = true)
                    com.kintaewnee.customer.ui.components.SecondaryButton("มีปัญหา? ติดต่อทีมงาน", {
                        nav.navigate(Routes.team(o.code))
                    }, Modifier.weight(1f))
                }
            }
        } else
        // ช่องพิมพ์
        Column(Modifier.fillMaxWidth().background(c.surface).navigationBarsPadding().padding(vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            ErrorBanner(error, Modifier.padding(horizontal = 16.dp))
            if (open && !blocked) {
                Row(Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    quickReplies(info?.method).forEach { q ->
                        Text(
                            q, style = KType.subheadline, color = c.ink,
                            modifier = Modifier.clip(CircleShape).border(1.dp, c.line, CircleShape).background(c.surface)
                                .clickable(enabled = !sending) { scope.launch { sendText(q) } }
                                .padding(horizontal = 16.dp, vertical = 9.dp),
                        )
                    }
                }
            }
            Row(Modifier.padding(horizontal = 16.dp), verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                val rot by androidx.compose.animation.core.animateFloatAsState(if (showAttach) 45f else 0f, label = "plus")
                Box(
                    Modifier.size(48.dp).clip(CircleShape).background(if (showAttach) c.ink else c.fill).clickable(enabled = open) { showAttach = !showAttach; haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove) },
                    contentAlignment = Alignment.Center,
                ) { Icon(Icons.Filled.Add, if (showAttach) "ปิดแผงส่งของ" else "ส่งรูป ออเดอร์ และอื่นๆ", tint = if (showAttach) c.onInk else c.ink, modifier = Modifier.rotate(rot)) }
                BasicTextField(
                    value = text, onValueChange = { text = it; if (showAttach) showAttach = false; pingTyping(it) }, enabled = open,
                    textStyle = KType.body.copy(color = c.ink), maxLines = 4, cursorBrush = SolidColor(c.brand),
                    modifier = Modifier.weight(1f).heightIn(min = 48.dp).clip(RoundedCornerShape(24.dp)).background(c.fill).padding(horizontal = 16.dp, vertical = 12.dp),
                    decorationBox = { inner ->
                        if (text.isEmpty()) Text(if (open) "พิมพ์ข้อความถึงร้าน" else "แชทปิดแล้ว", style = KType.body, color = c.muted)
                        inner()
                    },
                )
                val canSend = open && !sending && text.isNotBlank()
                Box(
                    Modifier.size(48.dp).clip(CircleShape).background(if (canSend) c.brand else c.muted.copy(alpha = 0.5f))
                        .clickable(enabled = canSend) { val body = text; text = ""; scope.launch { sendText(body) } },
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
                    Text("ส่งจุดรับของใช้ได้เฉพาะออเดอร์ที่ร้านส่ง · ขอเพิ่มเมนูได้หลังจ่ายเงิน", style = KType.caption, color = c.muted)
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
    if (confirmDelete) DeleteChatDialog("/orders/$id/chat", shopName, { confirmDelete = false }) {
        messages = emptyList()
        events = emptyList()
        if (order == null) nav.popBackStack()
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

/** แถวในห้องแชท · joined = ข้อความถัดไปเป็นของคนเดียวกันในนาทีเดียวกัน (ชิดกัน) */
private fun LazyListScope.gap(key: Any, joined: Boolean = false, content: @Composable () -> Unit) = item(key = key) { Box(Modifier.fillMaxWidth().padding(bottom = if (joined) 0.dp else 8.dp)) { content() } }

private fun isJoined(list: List<ChatItem>, i: Int, marks: Map<String, Boolean>): Boolean {
    val a = (list[i] as? ChatItem.Msg)?.m ?: return false
    val b = (list.getOrNull(i + 1) as? ChatItem.Msg)?.m ?: return false
    return a.kind != "extra_update" && b.kind != "extra_update" && marks[a.id] == null && sameGroup(a.mine, a.createdAt, b.mine, b.createdAt) && a.who == b.who
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun MessageRow(
    m: ChatMessage, orderId: String, extras: List<OrderExtra>, info: ChatResponse.OrderInfo?, loader: ImageLoader, read: Boolean?, joined: Boolean,
    onReport: () -> Unit, onView: () -> Unit, onPayExtra: (OrderExtra) -> Unit, onCancelExtra: (OrderExtra) -> Unit, onOpenOrder: (String) -> Unit,
    onSwap: (Boolean) -> Unit,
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
                    "image" -> ChatThumb(Api.url("/orders/$orderId/messages/${m.id}/photo"), loader, if (m.mine) "รูปที่คุณส่ง" else "รูปจาก${m.who}")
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
                    "problem" -> ProblemCard(m)
                    "swap" -> SwapCard(m.meta, info?.status.orEmpty(), onSwap)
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
            if (!joined) Row(Modifier.padding(top = 4.dp), Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
                Text((if (m.mine || (!LocalScreen.current.wide && m.by?.role != "courier")) "" else "${m.who} · ") + timeText(m.createdAt), style = KType.caption, color = c.muted)
                if (read != null) Receipt(read)
            }
        }
    }
}

@Composable
private fun TextBubble(m: ChatMessage) {
    val c = K.colors
    // ข้อความเราสีเข้ม มุมล่างขวาแหลม · ของร้านพื้นขาวมีเส้นขอบ มุมล่างซ้ายแหลม
    // มือถือ: ข้อความเราสีส้ม
    val phone = !LocalScreen.current.wide
    val shape = RoundedCornerShape(topStart = 18.dp, topEnd = 18.dp, bottomStart = if (m.mine) 18.dp else 4.dp, bottomEnd = if (m.mine) 4.dp else 18.dp)
    Text(
        m.body, style = KType.body, color = if (!m.mine) c.ink else if (phone) Color.White else c.onInk,
        modifier = Modifier.clip(shape).background(if (!m.mine) c.surface else if (phone) c.brand else c.ink).then(if (m.mine || phone) Modifier else Modifier.border(1.dp, c.line, shape))
            .padding(horizontal = 14.dp, vertical = 10.dp),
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

/** เรื่องที่แจ้งไว้ ถึงขั้นไหนแล้ว (คู่กับ ProblemCard ใน ChatPanel.tsx) */
@Composable
private fun ProblemCard(m: ChatMessage) {
    val c = K.colors
    val lines = m.body.split("\n", limit = 2)
    val (label, color) = when (m.meta?.status ?: "open") {
        "closed" -> "จบแล้ว" to c.ok
        "escalated", "following" -> "แอดมินช่วยดูอยู่" to c.brand
        else -> if (m.meta?.replied == true) "ร้านตอบแล้ว" to c.brand else "รอร้านตอบ" to c.muted
    }
    CardShell("แจ้งปัญหา", Icons.Outlined.ReportProblem) {
        Text(m.meta?.title ?: lines[0].removePrefix("แจ้งปัญหา: "), style = KType.subheadline.semibold(), color = c.ink)
        val note = m.meta?.note ?: lines.getOrNull(1).orEmpty()
        if (note.isNotEmpty()) Text(note, style = KType.subheadline, color = c.ink)
        Text(label, style = KType.caption.bold(), color = color)
    }
}

/** ร้านเสนอเมนูราคาเท่ากันแทนของที่หมด ลูกค้าตอบเอง */
@Composable
private fun SwapCard(meta: ChatMessage.Meta?, orderStatus: String, answer: (Boolean) -> Unit) {
    val c = K.colors
    val state = meta?.status.orEmpty()
    val open = state == "pending" && orderStatus in setOf("slip_review", "preparing")
    var busy by remember(state) { mutableStateOf(false) }
    CardShell("เสนอเมนูแทน", Icons.Outlined.SwapHoriz) {
        Text("${meta?.from.orEmpty()} หมด เปลี่ยนเป็น ${meta?.to.orEmpty()} ×${meta?.qty ?: 1}", style = KType.subheadline, color = c.ink)
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("ราคาเท่าเดิม ${baht((meta?.price ?: 0) * (meta?.qty ?: 1))}", style = KType.subheadline.semibold(), color = c.ink, modifier = Modifier.weight(1f))
            when {
                state == "accepted" -> Text("ตกลงแล้ว", style = KType.caption.bold(), color = c.ok)
                state == "rejected" -> Text("ไม่เปลี่ยน", style = KType.caption.bold(), color = c.muted)
                open -> Text("รอคุณตอบ", style = KType.caption.bold(), color = c.brand)
                else -> Text("หมดเวลาตอบ", style = KType.caption.bold(), color = c.muted)
            }
        }
        if (open) {
            PrimaryButton("ตกลงเปลี่ยน", { busy = true; answer(true) }, orange = true, enabled = !busy)
            TextButton(onClick = { busy = true; answer(false) }, enabled = !busy, modifier = Modifier.fillMaxWidth()) { Text("ไม่เปลี่ยน", style = KType.subheadline.semibold(), color = c.ink) }
        }
        // ส่งไม่ผ่าน (เน็ตหลุด): ปุ่มกลับมากดได้เอง
        LaunchedEffect(busy) {
            if (busy) {
                delay(6000)
                busy = false
            }
        }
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
        if (ex.ended == true) Text("ออเดอร์จบก่อนตกลงกัน ไม่ต้องจ่ายเพิ่ม", style = KType.caption, color = c.muted)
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
                RoundIcon(Icons.Filled.Remove, "ลด", c.fill, c.ink, n > 0) { qty[it.id] = (n - 1).coerceAtLeast(0) }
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
    val cards = messages.filter { it.kind in setOf("order", "arrived", "pickup", "extra", "swap", "problem") }.reversed()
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
internal fun PhotoViewer(url: String, loader: ImageLoader, note: String = "รูปในแชทลบพร้อมแชท 24 ชม. หลังออเดอร์จบ · บันทึกเก็บไว้ได้", onClose: () -> Unit) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var saved by remember { mutableStateOf(false) }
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
            Column(
                Modifier.align(Alignment.BottomCenter).fillMaxWidth().navigationBarsPadding().padding(16.dp),
                horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Text(
                    if (saved) "บันทึกรูปแล้ว" else note,
                    style = KType.caption, color = Color.White.copy(alpha = 0.8f), textAlign = TextAlign.Center,
                )
                PrimaryButton(if (saved) "บันทึกแล้ว" else "บันทึกรูปลงเครื่อง", {
                    scope.launch {
                        val bmp = runCatching {
                            val r = loader.execute(coil.request.ImageRequest.Builder(ctx).data(url).allowHardware(false).build())
                            (r.drawable as? android.graphics.drawable.BitmapDrawable)?.bitmap
                        }.getOrNull()
                        if (bmp != null) saved = saveToGallery(ctx, bmp, "kintaewnee-chat-${System.currentTimeMillis()}")
                    }
                }, orange = true, enabled = !saved)
            }
            IconButton(onClick = onClose, modifier = Modifier.align(Alignment.TopEnd).statusBarsPadding().padding(8.dp)) {
                Icon(Icons.Filled.Close, "ปิด", tint = Color.White)
            }
        }
    }
}

internal fun sameDay(a: Long, b: Long): Boolean {
    val f = java.text.SimpleDateFormat("yyyyMMdd", java.util.Locale.US)
    return f.format(java.util.Date(a * 1000)) == f.format(java.util.Date(b * 1000))
}

/** ป้ายวันคั่นข้อความ: วันนี้ · เมื่อวาน · วันที่ */
@Composable
internal fun DayDivider(sec: Long) {
    val c = K.colors
    val now = System.currentTimeMillis() / 1000
    val label = when {
        sameDay(sec, now) -> "วันนี้"
        sameDay(sec, now - 86400) -> "เมื่อวาน"
        else -> java.text.SimpleDateFormat("d MMM", java.util.Locale("th", "TH")).format(java.util.Date(sec * 1000))
    }
    Box(Modifier.fillMaxWidth().padding(vertical = 4.dp), contentAlignment = Alignment.Center) {
        Text(label, style = KType.caption, color = c.muted, modifier = Modifier.clip(CircleShape).background(c.fill).padding(horizontal = 12.dp, vertical = 4.dp))
    }
}

/** ดูว่าเครื่องต่อเน็ตอยู่ไหม (แถบ "ไม่มีอินเทอร์เน็ต" · เน็ตกลับมาแล้วส่งข้อความที่รอ) */
@Composable
private fun rememberOnline(): androidx.compose.runtime.State<Boolean> {
    val ctx = LocalContext.current
    val state = remember { mutableStateOf(true) }
    androidx.compose.runtime.DisposableEffect(Unit) {
        val cm = ctx.getSystemService(Context.CONNECTIVITY_SERVICE) as android.net.ConnectivityManager
        fun check() = cm.getNetworkCapabilities(cm.activeNetwork)?.hasCapability(android.net.NetworkCapabilities.NET_CAPABILITY_INTERNET) == true
        state.value = check()
        val cb = object : android.net.ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: android.net.Network) { state.value = true }
            override fun onLost(network: android.net.Network) { state.value = check() }
        }
        runCatching { cm.registerDefaultNetworkCallback(cb) }
        onDispose { runCatching { cm.unregisterNetworkCallback(cb) } }
    }
    return state
}
