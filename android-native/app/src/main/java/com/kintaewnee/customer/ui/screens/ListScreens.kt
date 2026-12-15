package com.kintaewnee.customer.ui.screens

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
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.Chat
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.NotificationsNone
import androidx.compose.material.icons.outlined.ShoppingBag
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.kintaewnee.customer.AppState
import com.kintaewnee.customer.api.Api
import com.kintaewnee.customer.api.AppNotification
import com.kintaewnee.customer.api.ChatRow
import com.kintaewnee.customer.api.ChatsResponse
import com.kintaewnee.customer.api.NotificationsResponse
import com.kintaewnee.customer.api.OrderRow
import com.kintaewnee.customer.api.OrdersResponse
import com.kintaewnee.customer.ui.Labels
import com.kintaewnee.customer.ui.LocalNav
import com.kintaewnee.customer.ui.Routes
import com.kintaewnee.customer.ui.baht
import com.kintaewnee.customer.ui.components.EmptyState
import com.kintaewnee.customer.ui.components.ErrorBanner
import com.kintaewnee.customer.ui.components.Loading
import com.kintaewnee.customer.ui.components.LoginRequired
import com.kintaewnee.customer.ui.components.TopBar
import com.kintaewnee.customer.ui.components.backAction
import com.kintaewnee.customer.ui.routeForUrl
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType
import com.kintaewnee.customer.ui.theme.bold
import com.kintaewnee.customer.ui.theme.medium
import com.kintaewnee.customer.ui.theme.semibold
import com.kintaewnee.customer.ui.timeText
import kotlinx.coroutines.launch

private val doneStatuses = setOf("completed", "cancelled", "rejected")

/** แท็บออเดอร์ของฉัน: กำลังดำเนินการ / ทั้งหมด */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun OrdersListScreen() {
    val c = K.colors
    val nav = LocalNav.current
    val haptic = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()
    val me by AppState.session.me.collectAsState()
    val userId = me?.user?.id
    var orders by remember { mutableStateOf<List<OrderRow>?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var showAll by remember { mutableStateOf(false) }
    var refreshing by remember { mutableStateOf(false) }

    suspend fun load() {
        if (userId == null) { orders = null; return }
        try { orders = Api.get<OrdersResponse>("/orders").orders; error = null } catch (e: Exception) { error = e.message }
    }
    LaunchedEffect(userId) { load() }

    Column(Modifier.fillMaxSize().background(c.bgSoft)) {
        TopBar("ออเดอร์ของฉัน", large = true)
        val list = orders
        when {
            userId == null -> LoginRequired("ยังไม่ได้เข้าสู่ระบบ", "เข้าสู่ระบบเพื่อดูออเดอร์ของคุณ")
            list != null && list.isEmpty() -> EmptyState("ยังไม่มีออเดอร์", "สั่งอาหารจากหน้าแรกได้เลย", Icons.Outlined.ShoppingBag)
            list != null -> {
                val activeCount = list.count { it.status !in doneStatuses }
                val shown = if (showAll) list else list.filter { it.status !in doneStatuses }
                SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp)) {
                    SegmentedButton(selected = !showAll, onClick = { showAll = false; haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove) }, shape = SegmentedButtonDefaults.itemShape(0, 2)) {
                        Text("กำลังดำเนินการ ($activeCount)", style = KType.footnote)
                    }
                    SegmentedButton(selected = showAll, onClick = { showAll = true; haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove) }, shape = SegmentedButtonDefaults.itemShape(1, 2)) {
                        Text("ทั้งหมด", style = KType.footnote)
                    }
                }
                PullToRefreshBox(isRefreshing = refreshing, onRefresh = { scope.launch { refreshing = true; load(); refreshing = false } }, modifier = Modifier.weight(1f)) {
                    if (shown.isEmpty()) {
                        LazyColumn(Modifier.fillMaxSize()) {
                            item { EmptyState("ไม่มีออเดอร์ที่กำลังดำเนินการ", "ดูออเดอร์ที่จบแล้วได้ที่ ทั้งหมด", Icons.Outlined.CheckCircle) }
                        }
                    } else {
                        LazyColumn(Modifier.fillMaxSize()) {
                            items(shown, key = { it.id }) { o ->
                                OrderRowView(o) { nav.navigate(Routes.order(o.id)) }
                            }
                        }
                    }
                }
            }
            error != null -> ErrorBanner(error, Modifier.padding(16.dp))
            else -> Loading()
        }
    }
}

@Composable
private fun OrderRowView(o: OrderRow, onClick: () -> Unit) {
    val c = K.colors
    Column(
        Modifier.fillMaxWidth().clickable(onClick = onClick).background(c.surface).padding(horizontal = 16.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(o.shopName, style = KType.headline, color = c.ink, modifier = Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(baht(o.total), style = KType.subheadline.bold(), color = c.ink)
        }
        o.itemSummary?.let { Text(it, style = KType.subheadline, color = c.muted, maxLines = 1, overflow = TextOverflow.Ellipsis) }
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(
                Labels.status(o.status), style = KType.caption.bold(), color = c.ink,
                modifier = Modifier.clip(CircleShape).background(c.fill).padding(horizontal = 8.dp, vertical = 3.dp),
            )
            Text("${Labels.method(o.method)} · #${o.code} · ${timeText(o.createdAt)}", style = KType.caption, color = c.muted, maxLines = 1)
        }
    }
    Box(Modifier.fillMaxWidth().height(1.dp).background(c.line))
}

/** แท็บแชท: แชทกับร้านของแต่ละออเดอร์ */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ChatsListScreen() {
    val c = K.colors
    val nav = LocalNav.current
    val scope = rememberCoroutineScope()
    val me by AppState.session.me.collectAsState()
    val userId = me?.user?.id
    var chats by remember { mutableStateOf<List<ChatRow>?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var refreshing by remember { mutableStateOf(false) }

    suspend fun load() {
        if (userId == null) { chats = null; return }
        try { chats = Api.get<ChatsResponse>("/chats").chats; error = null } catch (e: Exception) { error = e.message }
    }
    // โหลดใหม่ทุกครั้งที่กลับมาหน้านี้ (unread เปลี่ยน)
    LaunchedEffect(userId, me?.unread) { load() }

    Column(Modifier.fillMaxSize().background(c.bgSoft)) {
        TopBar("แชท", large = true)
        val list = chats
        when {
            userId == null -> LoginRequired("ยังไม่ได้เข้าสู่ระบบ", "เข้าสู่ระบบเพื่อคุยกับร้านเรื่องออเดอร์")
            list != null && list.isEmpty() -> EmptyState("ยังไม่มีแชท", "สั่งอาหารแล้วคุยกับร้านได้ที่นี่\nเช่น ขอไม่ใส่ผัก หรือบอกว่าใกล้ถึงแล้ว", Icons.AutoMirrored.Outlined.Chat)
            list != null -> PullToRefreshBox(isRefreshing = refreshing, onRefresh = { scope.launch { refreshing = true; load(); refreshing = false } }, modifier = Modifier.weight(1f)) {
                val live = list.filter { it.open }
                val done = list.filter { !it.open }
                LazyColumn(Modifier.fillMaxSize()) {
                    if (live.isNotEmpty()) {
                        item(key = "h-live") { SectionHeader("กำลังคุย · ${live.size} ออเดอร์") }
                        items(live, key = { it.orderId }) { row -> ChatRowView(row) { nav.navigate(Routes.chat(row.orderId)) } }
                    }
                    if (done.isNotEmpty()) {
                        item(key = "h-done") { SectionHeader("ออเดอร์จบแล้ว · ลบเองใน 24 ชม.") }
                        items(done, key = { it.orderId }) { row -> ChatRowView(row) { nav.navigate(Routes.chat(row.orderId)) } }
                    }
                    item {
                        Text(
                            "แชทผูกกับออเดอร์ และจะถูกลบอัตโนมัติ 24 ชั่วโมงหลังออเดอร์จบ",
                            style = KType.footnote, color = c.muted, textAlign = TextAlign.Center,
                            modifier = Modifier.fillMaxWidth().padding(16.dp),
                        )
                    }
                }
            }
            error != null -> ErrorBanner(error, Modifier.padding(16.dp))
            else -> Loading()
        }
    }
}

@Composable
private fun ChatRowView(r: ChatRow, onClick: () -> Unit) {
    val c = K.colors
    Row(
        Modifier.fillMaxWidth().clickable(onClick = onClick).background(c.surface).padding(horizontal = 16.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Box(Modifier.size(48.dp).clip(CircleShape).background(c.fill), contentAlignment = Alignment.Center) {
            Text(r.shopName.take(1), style = KType.headline, color = c.ink)
        }
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(r.shopName, style = KType.headline, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                Spacer(Modifier.width(8.dp))
                Text(timeText(r.lastAt ?: r.createdAt), style = KType.caption, color = c.muted)
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                val preview = r.lastBody?.let { if (r.lastMine) "คุณ: $it" else it } ?: "ยังไม่มีข้อความ แตะเพื่อทักร้าน"
                Text(
                    preview, style = if (r.unread > 0) KType.subheadline.semibold() else KType.subheadline,
                    color = if (r.unread > 0) c.ink else c.muted, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f),
                )
                if (r.unread > 0) {
                    Spacer(Modifier.width(8.dp))
                    Text(
                        "${r.unread}", style = KType.caption2.bold(), color = Color.White,
                        modifier = Modifier.clip(CircleShape).background(c.brand).padding(horizontal = 7.dp, vertical = 2.dp),
                    )
                }
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                ChatStatusPill(r.status, "#${r.code}")
                Spacer(Modifier.weight(1f))
                val at = r.deletesAt
                if (r.unread == 0 && at != null) {
                    val h = maxOf(1L, (at - System.currentTimeMillis() / 1000 + 3599) / 3600)
                    Text("ลบใน $h ชม.", style = KType.caption, color = c.muted)
                }
            }
        }
    }
    Box(Modifier.fillMaxWidth().padding(start = 76.dp).height(1.dp).background(c.line))
}

/** แจ้งเตือน */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun NotificationsScreen() {
    val c = K.colors
    val nav = LocalNav.current
    val haptic = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()
    val me by AppState.session.me.collectAsState()
    val userId = me?.user?.id
    var items by remember { mutableStateOf<List<AppNotification>?>(null) }
    var days by remember { mutableStateOf<Int?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var refreshing by remember { mutableStateOf(false) }

    suspend fun load() {
        if (userId == null) { items = null; return }
        try {
            val r = Api.get<NotificationsResponse>("/notifications?lang=th")
            items = r.notifications; days = r.days; error = null
        } catch (e: Exception) { error = e.message }
    }

    /** ids = null คืออ่านแล้วทั้งหมด */
    fun markRead(ids: List<String>?) {
        val list = items ?: return
        val targets = ids ?: list.filter { !it.read }.map { it.id }
        if (targets.isEmpty() || list.none { it.id in targets && !it.read }) return
        if (ids == null) haptic.performHapticFeedback(HapticFeedbackType.LongPress)
        items = list.map { if (it.id in targets) it.copy(read = true) else it }
        scope.launch {
            runCatching { Api.postUnit("/notifications/read", if (ids != null) mapOf("ids" to ids) else emptyMap()) }
            AppState.session.reload()
        }
    }
    LaunchedEffect(userId) { load() }

    Column(Modifier.fillMaxSize().background(c.bgSoft)) {
        TopBar("แจ้งเตือน", onBack = backAction()) {
            if (items?.any { !it.read } == true) {
                TextButton(onClick = { markRead(null) }) { Text("อ่านแล้วทั้งหมด", style = KType.subheadline.semibold(), color = c.brand) }
            }
        }
        val list = items
        when {
            userId == null -> LoginRequired("ยังไม่ได้เข้าสู่ระบบ", "เข้าสู่ระบบเพื่อรับแจ้งเตือนออเดอร์")
            list != null && list.isEmpty() -> EmptyState("ยังไม่มีแจ้งเตือน", null, Icons.Outlined.NotificationsNone)
            list != null -> PullToRefreshBox(isRefreshing = refreshing, onRefresh = { scope.launch { refreshing = true; load(); refreshing = false } }, modifier = Modifier.weight(1f)) {
                LazyColumn(Modifier.fillMaxSize()) {
                    items(list, key = { it.id }) { n ->
                        Row(
                            Modifier.fillMaxWidth().background(c.surface).clickable {
                                markRead(listOf(n.id))
                                routeForUrl(n.url)?.let { nav.navigate(it) }
                            }.padding(horizontal = 16.dp, vertical = 10.dp),
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            Box(Modifier.padding(top = 7.dp).size(8.dp).clip(CircleShape).background(if (n.read) Color.Transparent else c.brand))
                            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                Text(n.title, style = if (n.read) KType.subheadline else KType.subheadline.semibold(), color = c.ink)
                                if (n.body.isNotBlank()) Text(n.body, style = KType.subheadline, color = c.muted)
                                Text(timeText(n.createdAt), style = KType.caption, color = c.muted)
                            }
                        }
                        Box(Modifier.fillMaxWidth().height(1.dp).background(c.line))
                    }
                    days?.let { d -> item { Text("เก็บแจ้งเตือนย้อนหลัง $d วัน", style = KType.footnote, color = c.muted, modifier = Modifier.padding(16.dp)) } }
                }
            }
            error != null -> ErrorBanner(error, Modifier.padding(16.dp))
            else -> Loading()
        }
    }
}

@Composable
private fun SectionHeader(text: String) {
    Text(text, style = KType.footnote.semibold(), color = K.colors.muted, modifier = Modifier.fillMaxWidth().background(K.colors.bgSoft).padding(start = 16.dp, end = 16.dp, top = 14.dp, bottom = 6.dp))
}

/** ป้ายสถานะออเดอร์ในแชท: รอ/กำลังทำ = เหลือง · พร้อม/สำเร็จ = เขียว · ยกเลิก/ปฏิเสธ = แดง */
@Composable
fun ChatStatusPill(status: String, prefix: String? = null) {
    val c = K.colors
    val (fg, bg) = when (status) {
        "cancelled", "rejected" -> c.bad to c.badBg
        "ready", "delivered", "served", "completed" -> c.ok to c.okBg
        else -> c.warn to c.warnBg
    }
    Text(
        if (prefix != null) "$prefix · ${Labels.status(status)}" else Labels.status(status),
        style = KType.caption.medium(), color = fg, maxLines = 1, overflow = TextOverflow.Ellipsis,
        modifier = Modifier.clip(CircleShape).background(bg).padding(horizontal = 8.dp, vertical = 3.dp),
    )
}
