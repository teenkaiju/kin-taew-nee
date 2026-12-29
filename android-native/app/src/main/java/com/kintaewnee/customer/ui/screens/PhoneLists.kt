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
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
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
import androidx.compose.runtime.key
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
import com.kintaewnee.customer.store.*
import com.kintaewnee.customer.ui.*
import com.kintaewnee.customer.ui.components.*
import com.kintaewnee.customer.ui.theme.*
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.combinedClickable

// หน้ารายการบนมือถือ: ออเดอร์ (M-Orders, M-Past) · แชท (M-Chats) · แจ้งเตือน (M-Noti) · เหมือน iOS Views/PhoneLists.swift

/** โครงหน้าแรกของแท็บ: ชื่อใหญ่ พื้นเทาอ่อน ดึงลงเพื่อโหลดใหม่ */
@Composable
fun TabPage(title: String, reload: (suspend () -> Unit)?, trailing: @Composable RowScope.() -> Unit = {}, content: @Composable ColumnScope.() -> Unit) {
    PintoPull(reload, Modifier.fillMaxSize().background(K.colors.bgSoft)) {
        Column(
            Modifier.fillMaxSize().verticalScroll(rememberScrollState()).statusBarsPadding().padding(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 24.dp + LocalBarRoom.current),
            Arrangement.spacedBy(14.dp), Alignment.CenterHorizontally,
        ) {
            BigTitle(title, trailing = trailing)
            content()
        }
    }
}

/** ยังไม่ได้เข้าระบบ: บอกว่าได้อะไร แล้วปุ่มเดียว */
@Composable
fun PhoneGate(text: String) {
    val nav = LocalNav.current
    EmptyPinto("ยังไม่ได้เข้าสู่ระบบ", text) { PillButton("เข้าสู่ระบบ", { nav.navigate(Routes.LOGIN) }, kind = Kind.Ink, height = 50.dp, size = 16, full = false, pad = 28.dp) }
}

/** วันนี้ = เวลา · ก่อนหน้านั้น = วัน */
internal fun whenText(sec: Long): String = if (isToday(sec)) timeText(sec) else shortDay(sec)
private fun isToday(sec: Long) = android.text.format.DateUtils.isToday(sec * 1000)
/** วันนี้ · เมื่อวาน · 18 ธ.ค. */
internal fun shortDay(sec: Long): String = when {
    isToday(sec) -> "วันนี้"
    isToday(sec + 86400) -> "เมื่อวาน"
    else -> java.text.SimpleDateFormat("d MMM", java.util.Locale("th", "TH")).format(java.util.Date(sec * 1000))
}

// ---------------- ออเดอร์ ----------------

@Composable
fun PhoneOrders() {
    val nav = LocalNav.current
    val toTab = LocalTab.current
    val scope = rememberCoroutineScope()
    val me by AppState.session.me.collectAsState()
    val st by OrdersStore.state.collectAsState()
    val user = me?.user?.id
    // null = ยังไม่ได้เลือกเอง: มีของกำลังทำ = เปิดช่องนั้น ไม่มี = ที่ผ่านมา
    var chosen by rememberSaveable { mutableStateOf<Int?>(null) }
    var pending by remember { mutableStateOf(setOf<String>()) }
    var rating by remember { mutableStateOf<OrderRow?>(null) }
    var filling by remember { mutableStateOf<String?>(null) }
    var problem by remember { mutableStateOf<String?>(null) }
    val active = remember(st) { st.active }
    val past = remember(st) { st.past }
    val tab = chosen ?: if (active.isEmpty() && past.isNotEmpty()) 1 else 0

    suspend fun loadPending() {
        if (user != null) runCatching { Api.get<MyReviews>("/account/reviews") }.getOrNull()?.let { r -> pending = r.pending.map { it.orderId }.toSet() }
    }
    LaunchedEffect(Unit) { OrdersStore.poke() }
    LaunchedEffect(user, st.rows?.firstOrNull()?.id, rating) { if (rating == null) loadPending() }

    TabPage("ออเดอร์", if (user == null) null else ({ OrdersStore.refresh(); loadPending() })) {
        val e = st.error
        when {
            user == null -> PhoneGate("เข้าระบบแล้วดูออเดอร์ของคุณได้ที่นี่")
            st.rows == null && e != null -> ErrorBanner(e)
            st.rows == null -> Loading(Modifier.padding(top = 80.dp))
            else -> {
                Segments(listOf(0 to if (active.isEmpty()) "กำลังทำ" else "กำลังทำ ${active.size}", 1 to "ที่ผ่านมา"), tab, { chosen = it })
                if (tab == 0) {
                    if (active.isEmpty()) EmptyPinto("ยังไม่มีออเดอร์ที่กำลังทำ", "สั่งแล้วดูได้ที่นี่ว่าร้านทำถึงไหน") {
                        PillButton("เลือกร้าน", { toTab(0) }, kind = Kind.Ink, height = 50.dp, size = 16, full = false, pad = 28.dp)
                    }
                    active.forEach { o -> key(o.id) { ActiveCard(o, st.details[o.id]) { nav.navigate(Routes.order(o.id)) } } }
                } else if (past.isEmpty()) EmptyPinto("ยังไม่มีออเดอร์ที่ผ่านมา", "ออเดอร์ที่รับแล้วจะมาอยู่ตรงนี้")
                else {
                    RowGroup {
                        past.forEachIndexed { i, o ->
                            if (i > 0) RowLine()
                            PastRow(o, o.id in pending, filling, { nav.navigate(Routes.order(o.id)) }, { rating = o }) {
                                filling = o.id
                                scope.launch {
                                    try { reorder(Api.get<OrderDetail>("/orders/${o.id}")) { nav.navigate(it) }; problem = null } catch (x: Exception) { problem = x.message ?: "สั่งอีกไม่สำเร็จ" }
                                    filling = null
                                }
                            }
                        }
                    }
                    TextLink("ค้นหาในประวัติทั้งหมด", { nav.navigate(Routes.ACCT_HISTORY) })
                }
                ErrorBanner(problem ?: e)
            }
        }
    }
    rating?.let { o -> PhoneSheet({ rating = null }) { close -> ReviewSheet(o.id, o.shopName, close) } }
}

@Composable
private fun PastRow(o: OrderRow, canRate: Boolean, filling: String?, onOpen: () -> Unit, onRate: () -> Unit, onAgain: () -> Unit) {
    val c = K.colors
    val words = when (o.refundStatus) {
        "awaiting_info" -> "ยกเลิก รอเลขบัญชีรับเงินคืน"
        "awaiting_transfer" -> "รอร้านคืนเงิน ${baht(o.total)}"
        "sent" -> "ร้านแจ้งว่าคืนแล้ว ${baht(o.total)}"
        "done" -> "คืนเงินแล้ว ${baht(o.total)}"
        "disputed" -> "ทีมงานกำลังตรวจเรื่องคืนเงิน"
        else -> if (o.status == "completed") baht(o.total) else "${Labels.status(o.status)} ${baht(o.total)}"
    }
    Row(Modifier.fillMaxWidth().clickable(role = Role.Button, onClick = onOpen).padding(horizontal = 16.dp, vertical = 12.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
        Thumb(shopImage(o.shopId), 52.dp)
        Column(Modifier.weight(1f)) {
            Text(o.shopName, style = KType.headline, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text("${shortDay(o.createdAt)} $words", style = KType.footnote, color = c.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        @Composable fun small(t: String, f: () -> Unit) = PillButton(t, f, kind = Kind.Soft, height = 40.dp, size = 14, full = false, pad = 15.dp, enabled = filling == null)
        if (o.refundStatus == "awaiting_info") small("รับเงินคืน", onOpen)
        else if (o.status == "completed" && canRate) small("ให้คะแนน", onRate)
        else small(if (filling == o.id) "กำลังใส่…" else "สั่งอีก", onAgain)
    }
}

/** การ์ดออเดอร์ที่ยังไม่จบ */
@Composable
private fun ActiveCard(o: OrderRow, d: OrderDetail?, onClick: () -> Unit) {
    val c = K.colors
    @Composable fun pair(a: String, b: String) = Column {
        Text(a, style = KType.caption, color = c.muted)
        Text(b, style = KType.title3.copy(fontSize = 20.sp), color = c.brandDark)
    }
    Column(
        Modifier.fillMaxWidth().pressable(label = "เปิดออเดอร์", onClick = onClick).semantics(mergeDescendants = true) {}.clip(RoundedCornerShape(20.dp)).background(c.surface).padding(16.dp), Arrangement.spacedBy(14.dp),
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(14.dp), verticalAlignment = Alignment.CenterVertically) {
            Pinto(70.dp, tiers = pintoTiers(o.status))
            Column(Modifier.weight(1f)) {
                Text(OrderWords.title(o.status, o.method), style = KType.title3.copy(fontSize = 20.sp), color = c.ink)
                Text(listOfNotNull(o.shopName, OrderWords.queue(d?.queue?.no ?: o.queueNo)).joinToString(" "), style = KType.subheadline, color = c.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            val ahead = d?.queue?.ahead ?: 0
            when {
                o.unpaid -> Box(Modifier.heightIn(min = 40.dp).clip(CircleShape).background(c.brand).padding(horizontal = 15.dp), Alignment.Center) { Text("จ่ายเงิน", style = KType.subheadline.semibold(), color = Color.White) }
                o.status == "slip_review" -> StatePill(if (d?.order?.payMethod == "payshop") "แจ้งจ่ายแล้ว" else "จ่ายแล้ว")
                o.status == "ready" && o.method == "pickup" && o.pickupCode != null -> pair("รหัสรับ", o.pickupCode)
                o.status == "preparing" && ahead > 0 -> pair("ก่อนหน้า", "$ahead คิว")
            }
        }
        RowLine(inset = 0.dp)
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(o.items.ifEmpty { "#${o.code}" }, style = KType.subheadline, color = c.muted, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
            Text(baht(o.total), style = KType.headline.bold(), color = c.ink)
        }
    }
}

// ---------------- แชท ----------------

@Composable
fun PhoneChats(loggedIn: Boolean, list: List<ChatEntry>?, error: String?, reload: suspend () -> Unit) {
    val c = K.colors
    val nav = LocalNav.current
    val scope = rememberCoroutineScope()
    var asking by remember { mutableStateOf<ChatEntry?>(null) }
    TabPage("แชท", if (loggedIn) reload else null) {
        when {
            !loggedIn -> PhoneGate("เข้าระบบแล้วคุยกับร้านเรื่องออเดอร์ได้ที่นี่")
            list == null && error != null -> ErrorBanner(error)
            list == null -> Loading(Modifier.padding(top = 80.dp))
            else -> {
                // มีแต่ห้องทีมงานที่ยังไม่เคยคุย = ยังไม่มีแชท
                val empty = list.all { it is ChatEntry.Team && it.last == null }
                if (empty) EmptyPinto("ยังไม่มีแชท", "ถามร้านก่อนสั่ง หรือคุยเรื่องออเดอร์ได้ที่นี่\nเช่น ขอไม่ใส่ผัก หรือบอกว่าใกล้ถึงแล้ว")
                // ทุกชนิดปนกัน ข้อความล่าสุดอยู่บน
                RowGroup {
                    list.forEachIndexed { i, e ->
                        if (i > 0) RowLine()
                        ChatLine(e, { nav.navigate(e.route) }) { if (e.path != null) asking = e }
                    }
                }
                if (!empty) Text("แตะค้างที่แชทเพื่อลบ · แชทออเดอร์ลบเอง 24 ชม. หลังออเดอร์จบ · ถามก่อนสั่งลบเมื่อเงียบ 3 วัน", style = KType.footnote, color = c.muted, textAlign = TextAlign.Center)
                ErrorBanner(error)
            }
        }
    }
    asking?.let { e -> DeleteChatDialog(e.path.orEmpty(), e.name, { asking = null }) { scope.launch { reload() } } }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun ChatLine(e: ChatEntry, onClick: () -> Unit, onLong: () -> Unit) {
    val c = K.colors
    val unread = e.unread
    Row(
        Modifier.fillMaxWidth().combinedClickable(onClickLabel = "เปิดแชทกับ${e.name}", role = Role.Button, onLongClickLabel = if (e.path != null) "ลบแชท" else null, onLongClick = onLong, onClick = onClick).padding(horizontal = 16.dp, vertical = 12.dp),
        Arrangement.spacedBy(12.dp), Alignment.CenterVertically,
    ) {
        Thumb(shopImage(e.shopId), 50.dp, radius = 25.dp)
        Column(Modifier.weight(1f)) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(e.name, style = KType.headline, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
                e.tag?.let { Text(it, style = KType.caption.semibold(), color = c.brandDark, maxLines = 1, modifier = Modifier.clip(CircleShape).background(c.brandTint).padding(horizontal = 8.dp, vertical = 1.dp)) }
                Spacer(Modifier.weight(0.01f))
                if (e.at > 0) Text(whenText(e.at), style = KType.footnote, color = c.muted)
            }
            LastLine(e, if (unread > 0) KType.subheadline.semibold() else KType.subheadline, if (unread > 0) c.ink else c.muted)
        }
        if (unread > 0) Box(Modifier.heightIn(min = 20.dp).widthIn(min = 20.dp).background(c.brand, CircleShape).padding(horizontal = 5.dp).semantics { contentDescription = "ยังไม่อ่าน $unread" }, Alignment.Center) {
            Text("$unread", style = KType.caption.bold(), color = Color.White, modifier = Modifier.clearAndSetSemantics {})
        }
    }
}

// ---------------- แจ้งเตือน ----------------

@Composable
fun PhoneNotifications(loggedIn: Boolean, items: List<AppNotification>?, days: Int?, error: String?, reload: suspend () -> Unit, read: (List<String>?) -> Unit) {
    val c = K.colors
    val nav = LocalNav.current
    Column(Modifier.fillMaxSize().background(c.bgSoft)) {
        PhoneBar("แจ้งเตือน", { nav.popBackStack() }) { if (items?.any { !it.read } == true) TextLink("อ่านหมด", { read(null) }) }
        PintoPull(if (loggedIn) reload else null, Modifier.weight(1f)) {
            Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 24.dp).navigationBarsPadding(), Arrangement.spacedBy(14.dp)) {
                when {
                    !loggedIn -> PhoneGate("เข้าระบบแล้วออเดอร์ขยับเมื่อไร จะบอกที่นี่")
                    items == null && error != null -> ErrorBanner(error)
                    items == null -> Loading(Modifier.padding(top = 80.dp))
                    items.isEmpty() -> EmptyPinto("ยังไม่มีแจ้งเตือน", "ออเดอร์ขยับเมื่อไร จะบอกที่นี่")
                    else -> {
                        val (today, before) = items.partition { isToday(it.createdAt) }
                        listOf("วันนี้" to today, "ก่อนหน้านี้" to before).filter { it.second.isNotEmpty() }.forEach { (title, list) ->
                            GroupLabel(title)
                            RowGroup {
                                list.forEachIndexed { i, n ->
                                    if (i > 0) RowLine()
                                    NotiRow(n) { read(listOf(n.id)); routeForUrl(n.url)?.let { nav.navigate(it) } }
                                }
                            }
                        }
                        if (days != null) Text("เก็บย้อนหลัง $days วัน", style = KType.footnote, color = c.muted, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
                    }
                }
            }
        }
    }
}

@Composable
private fun NotiRow(n: AppNotification, onClick: () -> Unit) {
    val c = K.colors
    // ไอคอนตามเรื่อง · ไม่มีไอคอน = ปิ่นโต (เรื่องอาหารของออเดอร์)
    val (icon, fg, bg) = when (n.kind) {
        "chat", "team_chat" -> Triple(Icons.AutoMirrored.Outlined.Chat, c.ink, c.fill)
        "order_completed", "slip_passed" -> Triple(Icons.Filled.Check, c.ok, c.okBg)
        "order_cancelled", "order_rejected", "refund_sent" -> Triple(Icons.AutoMirrored.Outlined.Undo, c.ink, c.fill)
        "review_ask" -> Triple(Icons.Outlined.StarBorder, c.warn, c.warnBg)
        "fav_open" -> Triple(Icons.Outlined.FavoriteBorder, P.brandText, c.brandTint)
        "broadcast", "promo" -> Triple(Icons.Outlined.LocalOffer, P.brandText, c.brandTint)
        else -> Triple(null, P.brandText, c.brandTint)
    }
    Row(Modifier.fillMaxWidth().clickable(role = Role.Button, onClick = onClick).padding(horizontal = 16.dp, vertical = 13.dp), Arrangement.spacedBy(12.dp)) {
        Box(Modifier.size(42.dp).clip(CircleShape).background(bg), Alignment.Center) { if (icon != null) Icon(icon, null, Modifier.size(21.dp), tint = fg) else Pinto(21.dp, ink = fg) }
        Column(Modifier.weight(1f)) {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(n.title, style = if (n.read) KType.body.medium() else KType.headline, color = c.ink, modifier = Modifier.weight(1f))
                Text(whenText(n.createdAt), style = KType.footnote, color = c.muted)
                Box(Modifier.size(9.dp).clip(CircleShape).background(if (n.read) Color.Transparent else c.brand).then(if (n.read) Modifier else Modifier.semantics { contentDescription = "ยังไม่อ่าน" }))
            }
            if (n.body.isNotBlank()) Text(n.body, style = KType.subheadline, color = c.muted, maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(end = 19.dp))
        }
    }
}
