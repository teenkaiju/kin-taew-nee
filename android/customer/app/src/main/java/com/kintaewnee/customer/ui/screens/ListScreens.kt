package com.kintaewnee.customer.ui.screens

import com.kintaewnee.customer.ui.components.LocalScreen
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.shape.RoundedCornerShape
import com.kintaewnee.customer.api.OrderDetail
import com.kintaewnee.customer.ui.components.SecondaryButton
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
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
import com.kintaewnee.customer.api.TeamChatRow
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

/** แท็บออเดอร์ของฉัน (ดีไซน์ Orders แบบ A): การ์ดใหญ่ของออเดอร์ที่กำลังทำ · รอจ่ายเงิน · ก่อนหน้า */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun OrdersListScreen() {
    if (!LocalScreen.current.wide) return PhoneOrders()
    val c = K.colors
    val nav = LocalNav.current
    val scope = rememberCoroutineScope()
    val me by AppState.session.me.collectAsState()
    val userId = me?.user?.id
    // สลับแท็บกลับมา = เห็นรายการล่าสุดทันที แล้วโหลดของใหม่มาแทน
    var orders by remember { mutableStateOf(Api.last<OrdersResponse>("/orders")?.orders) }
    var details by remember { mutableStateOf<Map<String, OrderDetail>>(emptyMap()) }
    var error by remember { mutableStateOf<String?>(null) }
    var refreshing by remember { mutableStateOf(false) }

    suspend fun load() {
        if (userId == null) { orders = null; return }
        try {
            val list = Api.fetch<OrdersResponse>("/orders").orders
            orders = list; error = null
            // ออเดอร์ที่กำลังทำ: โหลดรายละเอียด (รายการอาหาร คิว) มาแสดงในการ์ดใหญ่
            val live = list.filter { it.status !in doneStatuses && it.status != "pending_payment" }.take(3)
            details = coroutineScope { live.map { o -> async { runCatching { o.id to Api.get<OrderDetail>("/orders/${o.id}") }.getOrNull() } }.awaitAll() }.filterNotNull().toMap()
        } catch (e: Exception) { error = e.message }
    }
    LaunchedEffect(userId) {
        while (true) { load(); delay(20_000) }
    }

    Column(Modifier.fillMaxSize().background(c.bgSoft)) {
        TopBar("ออเดอร์ของฉัน", large = true)
        val list = orders
        when {
            userId == null -> LoginRequired("ยังไม่ได้เข้าสู่ระบบ", "เข้าสู่ระบบเพื่อดูออเดอร์ของคุณ")
            list != null && list.isEmpty() -> EmptyState("ยังไม่มีออเดอร์", "สั่งอาหารจากหน้าแรกได้เลย", Icons.Outlined.ShoppingBag)
            list != null -> {
                val pending = list.filter { it.status == "pending_payment" }
                val live = list.filter { it.status !in doneStatuses && it.status != "pending_payment" }
                val past = list.filter { it.status in doneStatuses }.take(3)
                PullToRefreshBox(isRefreshing = refreshing, onRefresh = { scope.launch { refreshing = true; load(); refreshing = false } }, modifier = Modifier.weight(1f)) {
                    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = 24.dp)) {
                        item(key = "sub") {
                            Text(
                                if (live.size + pending.size > 0) "กำลังดำเนินการ · ${live.size + pending.size}" else "ไม่มีออเดอร์ที่กำลังดำเนินการ",
                                style = KType.subheadline, color = c.muted, modifier = Modifier.padding(horizontal = 16.dp, vertical = 4.dp),
                            )
                        }
                        items(live, key = { "l" + it.id }) { o -> ActiveOrderCard(o, details[o.id]) }
                        items(pending, key = { "p" + it.id }) { o ->
                            Row(
                                Modifier.padding(horizontal = 16.dp, vertical = 6.dp).fillMaxWidth().clip(RoundedCornerShape(K.radius)).background(c.surface)
                                    .clickable { nav.navigate(Routes.order(o.id)) }.padding(14.dp),
                                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp),
                            ) {
                                Column(Modifier.weight(1f)) {
                                    Text("${o.shopName} · ${baht(o.total)}", style = KType.headline, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Text(listOfNotNull("รอชำระเงิน", o.itemSummary).joinToString(" · "), style = KType.footnote, color = c.warn, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                }
                                Text(
                                    "จ่ายเงิน", style = KType.subheadline.semibold(), color = Color.White,
                                    modifier = Modifier.clip(CircleShape).background(c.brand).clickable { nav.navigate(Routes.order(o.id)) }.padding(horizontal = 14.dp, vertical = 8.dp),
                                )
                            }
                        }
                        if (past.isNotEmpty()) {
                            item(key = "h-past") {
                                Row(Modifier.fillMaxWidth().padding(start = 20.dp, end = 12.dp, top = 16.dp), verticalAlignment = Alignment.CenterVertically) {
                                    Text("ก่อนหน้า", style = KType.headline, color = c.ink, modifier = Modifier.weight(1f))
                                    TextButton(onClick = { nav.navigate(Routes.ACCT_HISTORY) }) { Text("ดูทั้งหมด", color = c.brand, style = KType.subheadline.semibold()) }
                                }
                            }
                            items(past, key = { "d" + it.id }) { o -> PastOrderRow(o) }
                        }
                    }
                }
            }
            error != null -> ErrorBanner(error, Modifier.padding(16.dp))
            else -> Loading()
        }
    }
}

/** ขั้นสั้นของการ์ดใหญ่ตามวิธีรับ */
private fun shortSteps(method: String) = when (method) {
    "delivery" -> listOf("จ่ายแล้ว", "กำลังทำ", "กำลังส่ง", "ส่งถึง")
    "dinein" -> listOf("จ่ายแล้ว", "กำลังทำ", "เสิร์ฟแล้ว")
    else -> listOf("จ่ายแล้ว", "กำลังทำ", "พร้อมรับ")
}

private fun stepIndex(status: String) = when (status) {
    "preparing" -> 1
    "ready", "delivering", "served" -> 2
    "delivered" -> 3
    else -> 0
}

@Composable
private fun ActiveOrderCard(o: OrderRow, d: OrderDetail?) {
    val c = K.colors
    val nav = LocalNav.current
    val steps = shortSteps(o.method)
    val at = stepIndex(o.status)
    Column(
        Modifier.padding(horizontal = 16.dp, vertical = 6.dp).fillMaxWidth().clip(RoundedCornerShape(K.radius)).background(c.surface)
            .clickable { nav.navigate(Routes.order(o.id)) }.padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Row(verticalAlignment = Alignment.Top) {
            Column(Modifier.weight(1f)) {
                Text(o.shopName, style = KType.title3, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text("${Labels.method(o.method)} · #${o.code} · สั่ง ${timeText(o.createdAt)}", style = KType.footnote, color = c.muted)
            }
            o.pickupCode?.let { code ->
                Column(horizontalAlignment = Alignment.End) {
                    Text("รหัสรับ", style = KType.caption, color = c.muted)
                    Text(code, style = KType.title2.bold(), color = c.brand)
                }
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            steps.forEachIndexed { i, label ->
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Box(Modifier.fillMaxWidth().height(5.dp).clip(CircleShape).background(if (i <= at) c.brand else c.fill))
                    Text(label, style = KType.caption2, color = if (i == at) c.ink else c.muted, maxLines = 1)
                }
            }
        }
        Text(Labels.status(o.status), style = KType.subheadline.semibold(), color = c.ink)
        d?.queue?.let { q ->
            val parts = listOfNotNull(q.no?.let { "คิวที่ $it" }, q.ahead?.takeIf { it > 0 }?.let { "รออีก $it คิว" }, q.waitMin?.let { "~$it นาที" })
            if (parts.isNotEmpty() && o.status == "preparing") {
                Text(parts.joinToString(" · "), style = KType.footnote.semibold(), color = c.brand,
                    modifier = Modifier.clip(RoundedCornerShape(8.dp)).background(c.brandTint).padding(horizontal = 10.dp, vertical = 6.dp))
            }
        }
        if (d != null && d.items.isNotEmpty()) {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                d.items.take(4).forEach { it2 ->
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("${it2.qty}×", style = KType.subheadline.semibold(), color = c.ink)
                        Column(Modifier.weight(1f)) {
                            Text(it2.name, style = KType.subheadline, color = c.ink)
                            val opt = listOfNotNull(it2.optionsText?.takeIf { s -> s.isNotBlank() }, it2.note?.takeIf { s -> s.isNotBlank() }).joinToString(" · ")
                            if (opt.isNotEmpty()) Text(opt, style = KType.caption, color = c.muted)
                        }
                        Text(baht(it2.price * it2.qty), style = KType.subheadline, color = c.ink)
                    }
                }
                if (d.items.size > 4) Text("และอีก ${d.items.size - 4} รายการ", style = KType.caption, color = c.muted)
            }
            Row {
                Text("รวม", style = KType.subheadline, color = c.muted, modifier = Modifier.weight(1f))
                Text(baht(o.total), style = KType.headline, color = c.ink)
            }
        } else if (!o.itemSummary.isNullOrBlank()) {
            Text(o.itemSummary, style = KType.subheadline, color = c.muted, maxLines = 2, overflow = TextOverflow.Ellipsis)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            val unread = d?.chatUnread ?: 0
            SecondaryButton(if (unread > 0) "แชทกับร้าน ($unread)" else "แชทกับร้าน", { nav.navigate(Routes.chat(o.id)) }, Modifier.weight(1f))
            SecondaryButton("ดูรายละเอียด", { nav.navigate(Routes.order(o.id)) }, Modifier.weight(1f))
        }
    }
}

@Composable
private fun PastOrderRow(o: OrderRow) {
    val c = K.colors
    val nav = LocalNav.current
    val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }
    Row(
        Modifier.padding(horizontal = 16.dp, vertical = 4.dp).fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(c.surface)
            .clickable { nav.navigate(Routes.order(o.id)) }.padding(horizontal = 14.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Column(Modifier.weight(1f)) {
            Text(o.shopName, style = KType.body.semibold(), color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
            o.itemSummary?.let { Text(it, style = KType.footnote, color = c.muted, maxLines = 1, overflow = TextOverflow.Ellipsis) }
            Text(
                if (o.status == "completed") "${dayText(o.createdAt)} · ${baht(o.total)}" else "${Labels.status(o.status)} · ${dayText(o.createdAt)}",
                style = KType.caption, color = if (o.status == "completed") c.muted else c.bad,
            )
        }
        if (o.status == "completed") {
            TextButton(enabled = !busy, onClick = {
                scope.launch {
                    busy = true
                    runCatching { Api.get<OrderDetail>("/orders/${o.id}") }.getOrNull()?.let { d -> reorder(d) { nav.navigate(it) } }
                    busy = false
                }
            }) { Text("สั่งอีกครั้ง", color = c.brand, style = KType.subheadline.semibold()) }
        }
    }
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
    var chats by remember { mutableStateOf(Api.last<ChatsResponse>("/chats")?.chats) }
    var team by remember { mutableStateOf(Api.last<ChatsResponse>("/chats")?.team) }
    var error by remember { mutableStateOf<String?>(null) }
    var refreshing by remember { mutableStateOf(false) }

    suspend fun load() {
        if (userId == null) { chats = null; team = null; return }
        try { Api.fetch<ChatsResponse>("/chats").let { chats = it.chats; team = it.team }; error = null } catch (e: Exception) { error = e.message }
    }
    // โหลดใหม่ทุกครั้งที่กลับมาหน้านี้ (unread เปลี่ยน)
    LaunchedEffect(userId, me?.unread) { load() }
    // จอกว้าง: รายการค้างอยู่ข้างแชทตลอด จึงต้องดึงข้อความล่าสุดเอง (เปิดห้องใหม่ = ตัวเลขยังไม่อ่านหายตาม)
    LaunchedEffect(nav.isList, nav.selected) {
        if (!nav.isList) return@LaunchedEffect
        delay(1500)
        while (true) { load(); delay(15_000) }
    }
    if (!LocalScreen.current.wide) return PhoneChats(userId != null, chats, team, error) { load() }

    Column(Modifier.fillMaxSize().background(c.bgSoft)) {
        TopBar("แชท", large = true)
        val list = chats
        when {
            userId == null -> LoginRequired("ยังไม่ได้เข้าสู่ระบบ", "เข้าสู่ระบบเพื่อคุยกับร้านเรื่องออเดอร์")
            list != null -> PullToRefreshBox(isRefreshing = refreshing, onRefresh = { scope.launch { refreshing = true; load(); refreshing = false } }, modifier = Modifier.weight(1f)) {
                val live = list.filter { it.open }
                val done = list.filter { !it.open }
                LazyColumn(Modifier.fillMaxSize()) {
                    if (list.isEmpty()) item(key = "empty") { EmptyState("ยังไม่มีแชท", "สั่งอาหารแล้วคุยกับร้านได้ที่นี่\nเช่น ขอไม่ใส่ผัก หรือบอกว่าใกล้ถึงแล้ว", Icons.AutoMirrored.Outlined.Chat) }
                    if (live.isNotEmpty()) {
                        item(key = "h-live") { SectionHeader("กำลังคุย · ${live.size} ออเดอร์") }
                        items(live, key = { it.orderId }) { row -> ChatRowView(row, nav.selected == Routes.chat(row.orderId)) { nav.navigate(Routes.chat(row.orderId)) } }
                    }
                    if (done.isNotEmpty()) {
                        item(key = "h-done") { SectionHeader("ออเดอร์จบแล้ว · ลบเองใน 24 ชม.") }
                        items(done, key = { it.orderId }) { row -> ChatRowView(row, nav.selected == Routes.chat(row.orderId)) { nav.navigate(Routes.chat(row.orderId)) } }
                    }
                    item(key = "h-team") { SectionHeader("ช่วยเหลือ") }
                    item(key = "team") { TeamRowView(team ?: TeamChatRow(), nav.selected == Routes.team()) { nav.navigate(Routes.team()) } }
                    if (list.isNotEmpty()) item {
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
private fun ChatRowView(r: ChatRow, selected: Boolean, onClick: () -> Unit) {
    val c = K.colors
    Row(
        Modifier.fillMaxWidth().clickable(onClick = onClick).background(if (selected) c.brandTint else c.surface).padding(horizontal = 16.dp, vertical = 10.dp),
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

/** แถวทีมงาน: อยู่ท้ายรายการเสมอบนจอกว้าง */
@Composable
private fun TeamRowView(t: TeamChatRow, selected: Boolean, onClick: () -> Unit) {
    val c = K.colors
    Row(
        Modifier.fillMaxWidth().clickable(onClick = onClick).background(if (selected) c.brandTint else c.surface).padding(horizontal = 16.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        com.kintaewnee.customer.ui.components.Thumb(null, 48.dp, radius = 24.dp)
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(TEAM_NAME, style = KType.headline, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                t.last?.let { Text(whenText(it.at), style = KType.caption, color = c.muted, modifier = Modifier.padding(start = 8.dp)) }
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    t.words, style = if (t.unread > 0) KType.subheadline.semibold() else KType.subheadline,
                    color = if (t.unread > 0) c.ink else c.muted, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f),
                )
                if (t.unread > 0) Text(
                    "${t.unread}", style = KType.caption2.bold(), color = Color.White,
                    modifier = Modifier.padding(start = 8.dp).clip(CircleShape).background(c.brand).padding(horizontal = 7.dp, vertical = 2.dp),
                )
            }
        }
    }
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
    if (!LocalScreen.current.wide) return PhoneNotifications(userId != null, items, days, error, { load() }) { markRead(it) }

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
