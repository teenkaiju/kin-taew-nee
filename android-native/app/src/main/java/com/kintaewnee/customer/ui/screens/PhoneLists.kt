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
import androidx.compose.ui.platform.LocalDensity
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
            Modifier.fillMaxSize().verticalScroll(rememberScrollState()).statusBarsPadding().padding(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 24.dp),
            Arrangement.spacedBy(12.dp), Alignment.CenterHorizontally,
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
/** หัวกลุ่มตามเดือน: เดือนนี้ · ธันวาคม · ธันวาคม 2568 (คนละปี) */
private fun monthName(sec: Long): String {
    val at = java.util.Calendar.getInstance().apply { timeInMillis = sec * 1000 }
    val now = java.util.Calendar.getInstance()
    val same = at.get(java.util.Calendar.YEAR) == now.get(java.util.Calendar.YEAR)
    if (same && at.get(java.util.Calendar.MONTH) == now.get(java.util.Calendar.MONTH)) return "เดือนนี้"
    val name = java.text.SimpleDateFormat("LLLL", java.util.Locale("th", "TH")).format(at.time)
    // ข้ามปีไม่ถึงปี (ธันวาคมที่แล้ว) ไม่ต้องบอกปี
    val months = (now.get(java.util.Calendar.YEAR) - at.get(java.util.Calendar.YEAR)) * 12 + now.get(java.util.Calendar.MONTH) - at.get(java.util.Calendar.MONTH)
    return if (months < 12) name else "$name ${at.get(java.util.Calendar.YEAR) + 543}"
}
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
    /** ดาวที่เคยให้ ตามรหัสออเดอร์ */
    var stars by remember { mutableStateOf(mapOf<String, Int>()) }
    var rating by remember { mutableStateOf<OrderRow?>(null) }
    var filling by remember { mutableStateOf<String?>(null) }
    var problem by remember { mutableStateOf<String?>(null) }
    val active = remember(st) { st.active }
    val past = remember(st) { st.past }
    val tab = chosen ?: if (active.isEmpty() && past.isNotEmpty()) 1 else 0

    suspend fun loadPending() {
        if (user != null) runCatching { Api.get<MyReviews>("/account/reviews") }.getOrNull()?.let { r -> pending = r.pending.map { it.orderId }.toSet(); stars = r.written.associate { it.orderId to it.rating } }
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
                    val row = @Composable { o: OrderRow ->
                        PastRow(o, o.id in pending, stars[o.id], filling, { nav.navigate(Routes.order(o.id)) }, { rating = o }) {
                            filling = o.id
                            scope.launch {
                                try { reorder(Api.get<OrderDetail>("/orders/${o.id}")) { nav.navigate(it) }; problem = null } catch (x: Exception) { problem = x.message ?: "สั่งอีกไม่สำเร็จ" }
                                filling = null
                            }
                        }
                    }
                    // เรื่องที่รอลูกค้าทำอยู่บนสุด ที่เหลือแบ่งตามเดือน
                    val (todo, rest) = past.partition { it.refundStatus == "awaiting_info" || it.refundStatus == "sent" }
                    todo.forEach { o -> key(o.id) { row(o) } }
                    rest.groupBy { monthName(it.createdAt) }.forEach { (month, list) ->
                        Box(Modifier.fillMaxWidth()) { GroupLabel(month) }
                        list.forEach { o -> key(o.id) { row(o) } }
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
private fun PastRow(o: OrderRow, canRate: Boolean, stars: Int?, filling: String?, onOpen: () -> Unit, onRate: () -> Unit, onAgain: () -> Unit) {
    val c = K.colors
    val refund = when (o.refundStatus) {
        "awaiting_info" -> "รอเลขบัญชีของคุณ"
        "awaiting_transfer" -> "รอร้านคืนเงิน"
        "sent" -> "ร้านแจ้งว่าคืนแล้ว"
        "done" -> "คืนเงินแล้ว"
        "disputed" -> "ทีมงานกำลังตรวจเรื่องคืนเงิน"
        else -> null
    }
    Column(Modifier.fillMaxWidth().pressable(label = "เปิดออเดอร์", onClick = onOpen).clip(RoundedCornerShape(18.dp)).background(c.surface).padding(horizontal = 16.dp, vertical = 14.dp), Arrangement.spacedBy(10.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
            Thumb(shopImage(o.shopId), 60.dp, radius = 14.dp)
            Column(Modifier.weight(1f)) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(o.shopName, style = KType.headline, color = c.ink, maxLines = if (LocalDensity.current.fontScale > 1.4f) 2 else 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                    Text(baht(o.total), style = KType.headline, color = c.ink)
                }
                if (o.items.isNotEmpty()) Text(o.items, style = KType.subheadline, color = c.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text("${shortDay(o.createdAt)} · ${if (o.status == "completed") Labels.method(o.method) else Labels.status(o.status)}", style = KType.footnote, color = c.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
        val left = @Composable {
            if (refund != null) Text(refund, style = KType.callout.semibold(), color = if (o.refundStatus == "done") c.ok else c.brandDark)
            else if (o.status == "completed" && canRate) TextLink("ให้คะแนน", onRate, Modifier.offset(x = (-8).dp))
            else if (stars != null && stars > 0) Row(Modifier.clearAndSetSemantics { contentDescription = "ให้ไป $stars ดาว" }) { repeat(5) { Icon(if (it < stars) Icons.Filled.Star else Icons.Outlined.StarBorder, null, Modifier.size(17.dp), tint = P.star) } }
        }
        val right = @Composable {
            when (o.refundStatus) {
                "awaiting_info" -> PillButton("รับเงินคืน", onOpen, height = 48.dp, size = 15, full = false, pad = 18.dp)
                "sent" -> PillButton("ยืนยัน", onOpen, height = 48.dp, size = 15, full = false, pad = 18.dp)
                else -> PillButton(if (filling == o.id) "กำลังใส่…" else "สั่งเหมือนเดิม", onAgain, kind = Kind.Soft, height = 48.dp, size = 15, full = false, pad = 18.dp, enabled = filling == null)
            }
        }
        if (LocalDensity.current.fontScale > 1.4f) { left(); right() }
        else Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) { Box(Modifier.weight(1f)) { left() }; right() }
    }
}

/** การ์ดออเดอร์ที่ยังไม่จบ */
@Composable
private fun ActiveCard(o: OrderRow, d: OrderDetail?, onClick: () -> Unit) {
    val c = K.colors
    Column(
        Modifier.fillMaxWidth().pressable(label = "เปิดออเดอร์", onClick = onClick).semantics(mergeDescendants = true) {}.clip(RoundedCornerShape(18.dp)).background(c.surface).padding(horizontal = 16.dp, vertical = 14.dp), Arrangement.spacedBy(12.dp),
    ) {
        // ตัวหนังสือใหญ่: ของทางขวาลงมาอยู่ใต้ชื่อ
        val big = LocalDensity.current.fontScale > 1.4f
        val ahead = d?.queue?.ahead ?: 0
        val side: (@Composable () -> Unit)? = when {
            o.unpaid -> ({ Box(Modifier.heightIn(min = 44.dp).clip(CircleShape).background(c.brand).padding(horizontal = 18.dp), Alignment.Center) { Text("จ่ายเงิน", style = KType.callout.semibold(), color = Color.White) } })
            o.status == "slip_review" -> ({ StatePill(if (d?.order?.payMethod == "payshop") "แจ้งจ่ายแล้ว" else "จ่ายแล้ว") })
            o.status == "ready" && o.method == "pickup" && o.pickupCode != null -> ({
                Column(horizontalAlignment = if (big) Alignment.Start else Alignment.End) {
                    Text("รหัสรับ", style = KType.caption, color = c.muted)
                    Text(o.pickupCode, style = KType.title2.bold().copy(fontSize = 24.sp, lineHeight = 30.sp), color = c.brandDark)
                }
            })
            o.status == "preparing" && d?.queue != null -> ({ StatePill(if (ahead > 0) "รออีก $ahead คิว" else "คิวถัดไปคือคุณ", PillTone.Warn) })
            else -> null
        }
        Row(horizontalArrangement = Arrangement.spacedBy(14.dp), verticalAlignment = Alignment.CenterVertically) {
            Pinto(57.dp, tiers = pintoTiers(o.status))
            Column(Modifier.weight(1f)) {
                Text(OrderWords.title(o.status, o.method), style = KType.title3.bold().copy(fontSize = 18.sp), color = c.ink)
                Text(listOfNotNull(o.shopName, OrderWords.queue(d?.queue?.no ?: o.queueNo)).joinToString(" · "), style = KType.subheadline, color = c.muted, maxLines = if (big) 2 else 1, overflow = TextOverflow.Ellipsis)
                if (big) side?.invoke()
            }
            if (!big) side?.invoke()
        }
        RowLine(inset = 0.dp)
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(o.items.ifEmpty { "#${o.code}" }, style = KType.subheadline, color = c.muted, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
            Text(baht(o.total), style = KType.headline, color = c.ink)
        }
    }
}

// ---------------- แชท ----------------

@Composable
fun PhoneChats(loggedIn: Boolean, list: List<ChatEntry>?, error: String?, reload: suspend () -> Unit) {
    val c = K.colors
    val nav = LocalNav.current
    val toTab = LocalTab.current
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
                if (empty) Column(Modifier.fillMaxWidth().padding(start = 24.dp, end = 24.dp, top = 56.dp, bottom = 40.dp), Arrangement.spacedBy(6.dp), Alignment.CenterHorizontally) {
                    Box(Modifier.size(96.dp).background(c.surface, CircleShape), Alignment.Center) { Icon(Icons.AutoMirrored.Outlined.Chat, null, Modifier.size(42.dp), tint = P.brandText) }
                    Text("ยังไม่มีแชท", style = KType.title3.copy(fontSize = 20.sp), color = c.ink, textAlign = TextAlign.Center, modifier = Modifier.padding(top = 14.dp).semantics { heading() })
                    Text("ทักถามร้านก่อนสั่ง\nหรือสั่งแล้วคุยกับร้านได้ที่นี่", style = KType.callout, color = c.muted, textAlign = TextAlign.Center)
                    PillButton("ดูร้านแถวนี้", { toTab(0) }, Modifier.padding(top = 18.dp))
                }
                // ทุกชนิดปนกัน ข้อความล่าสุดอยู่บน
                RowGroup {
                    list.forEachIndexed { i, e ->
                        if (i > 0) RowLine()
                        ChatLine(e, { nav.navigate(e.route) }) { if (e.path != null) asking = e }
                    }
                }
                if (!empty) Text("ออเดอร์จบแล้วคุยต่อได้ 24 ชั่วโมง แล้วแชทลบเอง\nแตะค้างที่แชทเพื่อลบเองได้", style = KType.footnote, color = c.muted, textAlign = TextAlign.Center)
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
        Thumb(shopImage(e.shopId), 52.dp, radius = 26.dp)
        Column(Modifier.weight(1f), Arrangement.spacedBy(1.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(e.name, style = KType.headline, color = c.ink, maxLines = if (LocalDensity.current.fontScale > 1.4f) 2 else 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                if (e.at > 0) Text(whenText(e.at), style = if (unread > 0) KType.footnote.semibold() else KType.footnote, color = if (unread > 0) c.brandDark else c.muted)
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                LastLine(e, if (unread > 0) KType.subheadline.semibold() else KType.subheadline, if (unread > 0) c.ink else c.muted, Modifier.weight(1f))
                if (unread > 0) Box(Modifier.heightIn(min = 20.dp).widthIn(min = 20.dp).background(c.brand, CircleShape).padding(horizontal = 5.dp).semantics { contentDescription = "ยังไม่อ่าน $unread" }, Alignment.Center) {
                    Text("$unread", style = KType.caption.bold(), color = Color.White, modifier = Modifier.clearAndSetSemantics {})
                }
            }
            e.about?.let { Text(it, style = KType.caption, color = c.muted, maxLines = 1, overflow = TextOverflow.Ellipsis) }
        }
    }
}

// ---------------- แจ้งเตือน ----------------

@Composable
fun PhoneNotifications(loggedIn: Boolean, items: List<AppNotification>?, days: Int?, error: String?, reload: suspend () -> Unit, read: (List<String>?) -> Unit) {
    val c = K.colors
    val nav = LocalNav.current
    val orders by OrdersStore.state.collectAsState()
    LaunchedEffect(loggedIn) { if (loggedIn) OrdersStore.poke() }
    // เรื่องที่รอลูกค้าทำ มาจากออเดอร์ตอนนี้ ไม่ใช่จากข้อความแจ้งเตือน (ทำแล้วหายเอง)
    val waiting = if (loggedIn) orders.rows.orEmpty().filter { it.status == "ready" || it.refundStatus == "sent" || it.refundStatus == "awaiting_info" } else emptyList()
    Column(Modifier.fillMaxSize().background(c.bgSoft)) {
        PhoneBar("แจ้งเตือน", { nav.popBackStack() }) { if (loggedIn) IconRound(Icons.Outlined.Settings, "ตั้งค่าแจ้งเตือน", { nav.navigate(Routes.ACCT_NOTIFY) }) }
        PintoPull(if (loggedIn) reload else null, Modifier.weight(1f)) {
            Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 24.dp).navigationBarsPadding(), Arrangement.spacedBy(12.dp)) {
                if (waiting.isNotEmpty()) {
                    NotiHead("รอคุณอยู่")
                    waiting.forEach { o -> key(o.id) { if (o.status == "ready") ReadyCard(o, orders.details[o.id]) else RefundCard(o) } }
                }
                when {
                    !loggedIn -> PhoneGate("เข้าระบบแล้วออเดอร์ขยับเมื่อไร จะบอกที่นี่")
                    items == null && error != null -> ErrorBanner(error)
                    items == null -> Loading(Modifier.padding(top = 80.dp))
                    items.isEmpty() -> if (waiting.isEmpty()) EmptyPinto("ยังไม่มีแจ้งเตือน", "ออเดอร์ขยับเมื่อไร จะบอกที่นี่")
                    else -> {
                        val (today, before) = items.partition { isToday(it.createdAt) }
                        listOf("วันนี้" to today, "ก่อนหน้านี้" to before).filter { it.second.isNotEmpty() }.forEachIndexed { at, (title, list) ->
                            NotiHead(title) { if (at == 0 && items.any { !it.read }) TextLink("อ่านทั้งหมด", { read(null) }, Modifier.offset(x = 8.dp)) }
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
private fun NotiHead(title: String, trailing: @Composable () -> Unit = {}) = Row(Modifier.fillMaxWidth().heightIn(min = 32.dp).padding(start = 4.dp, end = 4.dp, top = 4.dp), verticalAlignment = Alignment.CenterVertically) {
    Text(title, style = KType.headline.copy(fontSize = 17.sp), color = K.colors.ink, modifier = Modifier.weight(1f).semantics { heading() })
    trailing()
}

/** อาหารพร้อมแล้ว: รหัสรับเห็นเลย ไม่ต้องเปิดออเดอร์ */
@Composable
private fun ReadyCard(o: OrderRow, d: OrderDetail?) {
    val nav = LocalNav.current
    val ctx = LocalContext.current
    val lat = d?.shop?.lat
    val lng = d?.shop?.lng
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(22.dp)).background(Color(0xFFC2410C)).padding(16.dp), Arrangement.spacedBy(14.dp)) {
        val big = LocalDensity.current.fontScale > 1.4f
        val code = @Composable { if (o.method == "pickup" && o.pickupCode != null) Column(horizontalAlignment = if (big) Alignment.Start else Alignment.End) {
            Text("รหัสรับ", style = KType.caption, color = Color.White)
            Text(o.pickupCode, style = KType.title.bold().copy(fontSize = 28.sp, lineHeight = 34.sp), color = Color.White)
        } }
        Row(horizontalArrangement = Arrangement.spacedBy(14.dp), verticalAlignment = Alignment.CenterVertically) {
            Pinto(59.dp, ink = Color.White, fill = Color.White)
            Column(Modifier.weight(1f)) {
                Text("อาหารพร้อมแล้ว", style = KType.title3.bold().copy(fontSize = 19.sp), color = Color.White)
                Text(listOfNotNull(o.shopName, d?.order?.readyAt?.let { timeText(it) }).joinToString(" · "), style = KType.subheadline, color = Color.White, maxLines = 2, overflow = TextOverflow.Ellipsis)
                if (big) code()
            }
            if (!big) code()
        }
        val open = @Composable { m: Modifier -> CardButton("ดูออเดอร์", true, m) { nav.navigate(Routes.order(o.id)) } }
        val way: (@Composable (Modifier) -> Unit)? = if (o.method != "delivery" && lat != null && lng != null) ({ m -> CardButton("นำทางไปร้าน", false, m) { wayTo(ctx, o.shopName, lat, lng) } }) else null
        if (big) { open(Modifier.fillMaxWidth()); way?.invoke(Modifier.fillMaxWidth()) }
        else Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) { open(Modifier.weight(1f)); way?.invoke(Modifier.weight(1f)) }
    }
}

/** ปุ่มบนการ์ดส้ม: ขาวทึบ หรือโปร่งมีขอบขาว */
@Composable
private fun CardButton(text: String, solid: Boolean, modifier: Modifier, onClick: () -> Unit) = Box(
    modifier.pressable(onClick = onClick).heightIn(min = 48.dp).clip(CircleShape).then(if (solid) Modifier.background(Color.White) else Modifier.border(1.5.dp, Color.White, CircleShape)).padding(horizontal = 10.dp), Alignment.Center,
) { Text(text, style = KType.callout.bold(), color = if (solid) Color(0xFF9A3412) else Color.White, maxLines = 1, overflow = TextOverflow.Ellipsis) }

@Composable
private fun RefundCard(o: OrderRow) {
    val c = K.colors
    val nav = LocalNav.current
    val sent = o.refundStatus == "sent"
    val big = LocalDensity.current.fontScale > 1.4f
    val go = @Composable { PillButton(if (sent) "ยืนยัน" else "ใส่บัญชี", { nav.navigate(Routes.order(o.id)) }, kind = Kind.Soft, height = 48.dp, size = 15, full = big, pad = 16.dp) }
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(c.surface).padding(horizontal = 16.dp, vertical = 14.dp), Arrangement.spacedBy(10.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(14.dp), verticalAlignment = Alignment.CenterVertically) {
            BadgePic(shopImage(o.shopId), Icons.AutoMirrored.Outlined.Undo, c.ok, c.onInk)
            Column(Modifier.weight(1f)) {
                Text(if (sent) "ร้านแจ้งว่าโอนคืนแล้ว ${baht(o.total)}" else "รับเงินคืน ${baht(o.total)}", style = KType.headline, color = c.ink)
                Text(if (sent) "เช็กบัญชีก่อนแล้วกดยืนยัน" else "บอกเลขบัญชีให้${o.shopName}โอนคืน", style = KType.subheadline, color = c.muted)
            }
            if (!big) go()
        }
        if (big) go()
    }
}

/** รูปร้านกับไอคอนเล็กมุมล่างบอกเรื่อง */
@Composable
private fun BadgePic(url: String?, icon: ImageVector?, bg: Color, fg: Color) = Box(Modifier.size(58.dp)) {
    Thumb(url, 52.dp, radius = 16.dp)
    Box(Modifier.align(Alignment.BottomEnd).size(26.dp).background(K.colors.surface, CircleShape).padding(2.dp).background(bg, CircleShape), Alignment.Center) {
        if (icon != null) Icon(icon, null, Modifier.size(13.dp), tint = fg) else Pinto(13.dp, ink = fg, fill = fg)
    }
}

/** ออเดอร์ที่แจ้งเตือนพูดถึง: /o/รหัส หรือ /orders/รหัส */
private val ORDER_URL = Regex("^/(?:o|orders|chat)/([^/?#]+)")

@Composable
private fun NotiRow(n: AppNotification, onClick: () -> Unit) {
    val c = K.colors
    val orders by OrdersStore.state.collectAsState()
    val shop = ORDER_URL.find(n.url)?.groupValues?.get(1)?.let { id -> orders.rows.orEmpty().firstOrNull { it.id == id }?.shopId } ?: Regex("^/shops?/([^/?#]+)").find(n.url)?.groupValues?.get(1)
    // ไอคอนตามเรื่อง · ไม่มีไอคอน = ปิ่นโต (เรื่องอาหารของออเดอร์)
    val (icon, bg) = when (n.kind) {
        "chat", "team_chat" -> Icons.AutoMirrored.Outlined.Chat to c.ink
        "order_completed", "slip_passed" -> Icons.Filled.Check to c.ok
        "refund_sent" -> Icons.AutoMirrored.Outlined.Undo to c.ok
        "order_cancelled", "order_rejected" -> Icons.Filled.Close to c.ink
        "review_ask" -> Icons.Outlined.StarBorder to c.warn
        "fav_open" -> Icons.Outlined.FavoriteBorder to c.ink
        "broadcast", "promo" -> Icons.Outlined.LocalOffer to c.brand
        else -> null to c.brand
    }
    Row(Modifier.fillMaxWidth().clickable(role = Role.Button, onClick = onClick).padding(horizontal = 16.dp, vertical = 12.dp), Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
        BadgePic(shopImage(shop), icon, bg, if (bg == c.brand) Color.White else c.onInk)
        Column(Modifier.weight(1f)) {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(n.title, style = if (n.read) KType.callout else KType.headline, color = c.ink, modifier = Modifier.weight(1f))
                Text(whenText(n.createdAt), style = if (n.read) KType.footnote else KType.footnote.semibold(), color = if (n.read) c.muted else c.brandDark)
            }
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(n.body, style = KType.subheadline, color = if (n.read) c.muted else c.ink, maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                Box(Modifier.size(9.dp).clip(CircleShape).background(if (n.read) Color.Transparent else c.brand).then(if (n.read) Modifier else Modifier.semantics { contentDescription = "ยังไม่อ่าน" }))
            }
        }
    }
}
