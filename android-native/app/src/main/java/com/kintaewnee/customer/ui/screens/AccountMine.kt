package com.kintaewnee.customer.ui.screens

import com.kintaewnee.customer.ui.components.PlaceSearch
import com.kintaewnee.customer.ui.components.MapPoint
import com.kintaewnee.customer.ui.components.PlaceThumb
import com.kintaewnee.customer.ui.components.PinPicker
import com.kintaewnee.customer.ui.components.FoldRows
import com.kintaewnee.customer.ui.components.Motion
import com.kintaewnee.customer.ui.components.StarPicker
import androidx.compose.animation.core.tween
import androidx.compose.runtime.key
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.outlined.FavoriteBorder
import androidx.compose.material.icons.outlined.LocalOffer
import androidx.compose.material.icons.outlined.Place
import androidx.compose.material.icons.outlined.ReceiptLong
import androidx.compose.material.icons.outlined.StarBorder
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.kintaewnee.customer.AppState
import com.kintaewnee.customer.api.Address
import com.kintaewnee.customer.api.AddressesResponse
import com.kintaewnee.customer.api.Api
import com.kintaewnee.customer.api.EatSummary
import com.kintaewnee.customer.api.FavoriteMenu
import com.kintaewnee.customer.api.FavoriteShop
import com.kintaewnee.customer.api.AccountFavorites
import com.kintaewnee.customer.api.MyCode
import com.kintaewnee.customer.api.MyCodes
import com.kintaewnee.customer.api.MyReviews
import com.kintaewnee.customer.api.OrderRow
import com.kintaewnee.customer.api.OrdersResponse
import com.kintaewnee.customer.api.ShopsResponse
import com.kintaewnee.customer.api.notReady
import com.kintaewnee.customer.api.patchJson
import com.kintaewnee.customer.ui.LocalNav
import com.kintaewnee.customer.ui.Labels
import com.kintaewnee.customer.ui.Routes
import com.kintaewnee.customer.ui.baht
import com.kintaewnee.customer.ui.components.Card
import com.kintaewnee.customer.ui.components.Chip
import com.kintaewnee.customer.ui.components.ConfirmDialog
import com.kintaewnee.customer.ui.components.EmptyState
import com.kintaewnee.customer.ui.components.ErrorBanner
import com.kintaewnee.customer.ui.components.Field
import com.kintaewnee.customer.ui.components.ListButton
import com.kintaewnee.customer.ui.components.ListRow
import com.kintaewnee.customer.ui.components.ListSection
import com.kintaewnee.customer.ui.components.ListToggle
import com.kintaewnee.customer.ui.components.Loading
import com.kintaewnee.customer.ui.components.RemoteImage
import com.kintaewnee.customer.ui.components.SecondaryButton
import com.kintaewnee.customer.ui.components.Tag
import com.kintaewnee.customer.ui.components.TopBar
import com.kintaewnee.customer.ui.components.rememberLocationRequest
import com.kintaewnee.customer.ui.components.backAction
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType
import com.kintaewnee.customer.ui.theme.semibold
import kotlinx.coroutines.launch

/** แถบเลือกแบบชิป เลื่อนแนวนอน */
@Composable
internal fun ChipRow(options: List<Pair<String, String>>, selected: String, onSelect: (String) -> Unit) {
    Row(
        Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 6.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) { options.forEach { (k, label) -> Chip(label, selected == k) { onSelect(k) } } }
}

@Composable
private fun Screen(title: String, content: @Composable () -> Unit) {
    Column(Modifier.fillMaxSize().background(K.colors.bgSoft)) {
        TopBar(title, onBack = backAction())
        content()
    }
}

// ---------------- สรุปการกิน ----------------

@Composable
fun AcctSummaryScreen() {
    val c = K.colors
    var month by remember { mutableStateOf<String?>(null) }
    var s by remember { mutableStateOf<EatSummary?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(month) {
        try { s = loadSummary(month); error = null } catch (e: Exception) { error = e.message }
    }
    Screen("สรุปการกิน") {
        val sum = s
        if (sum == null) { if (error != null) ErrorBanner(error, Modifier.padding(16.dp)) else Loading(); return@Screen }
        Column(Modifier.verticalScroll(rememberScrollState()).padding(bottom = 24.dp)) {
            ChipRow(recentMonths().map { it to monthTitle(it) }, sum.month) { month = it }
            Text(monthTitle(sum.month), style = KType.title2, color = c.ink, modifier = Modifier.padding(horizontal = 20.dp, vertical = 8.dp))
            Row(Modifier.padding(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                StatBox("${sum.orders}", "ออเดอร์", Modifier.weight(1f))
                StatBox(baht(sum.spent), "ใช้ไป", Modifier.weight(1f))
                StatBox(baht(sum.avg), "เฉลี่ยต่อมื้อ", Modifier.weight(1f))
            }
            if (sum.prevSpent > 0) {
                val diff = sum.spent - sum.prevSpent
                Text(
                    if (diff >= 0) "มากกว่าเดือนก่อน ${baht(diff)}" else "น้อยกว่าเดือนก่อน ${baht(-diff)}",
                    style = KType.footnote, color = c.muted, modifier = Modifier.padding(horizontal = 20.dp, vertical = 6.dp),
                )
            }
            if (sum.weekly.any { it > 0 }) {
                SectionHead("ใช้ไปรายสัปดาห์")
                Box(Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
                    Card {
                        val max = (sum.weekly.maxOrNull() ?: 0).coerceAtLeast(1)
                        val labels = weekLabels(sum.month, sum.weekly.size)
                        Row(Modifier.fillMaxWidth().height(150.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.Bottom) {
                            sum.weekly.forEachIndexed { i, spent ->
                                Column(Modifier.weight(1f).fillMaxHeight(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Bottom) {
                                    Text(baht(spent), style = KType.caption2, color = c.muted, maxLines = 1)
                                    Spacer(Modifier.height(4.dp))
                                    Box(Modifier.fillMaxWidth().height((90f * spent / max).coerceAtLeast(3f).dp).clip(RoundedCornerShape(6.dp)).background(c.brand))
                                    Spacer(Modifier.height(4.dp))
                                    Text(labels.getOrElse(i) { "" }, style = KType.caption, color = c.muted, maxLines = 1)
                                }
                            }
                        }
                    }
                }
            }
            if (sum.topShops.isNotEmpty()) {
                ListSection("ร้านที่สั่งบ่อย") {
                    sum.topShops.forEachIndexed { i, sh ->
                        ListRow(divider = i < sum.topShops.lastIndex) {
                            Text("${i + 1}", style = KType.headline, color = c.brand)
                            Text(sh.name, style = KType.body, color = c.ink, modifier = Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Text("${sh.orders} ครั้ง · ${baht(sh.spent)}", style = KType.subheadline, color = c.muted)
                        }
                    }
                }
            }
            if (sum.topMenu != null || sum.usualHour != null) {
                ListSection {
                    sum.topMenu?.let { m ->
                        ListRow(divider = sum.usualHour != null) {
                            Text("เมนูที่สั่งบ่อย", style = KType.body, color = c.ink, modifier = Modifier.weight(1f))
                            Text("${m.name} · ${m.qty} ครั้ง", style = KType.subheadline, color = c.muted)
                        }
                    }
                    sum.usualHour?.let { h ->
                        ListRow(divider = false) {
                            Text("ช่วงที่สั่งบ่อย", style = KType.body, color = c.ink, modifier = Modifier.weight(1f))
                            Text(hourRange(h), style = KType.subheadline, color = c.muted)
                        }
                    }
                }
            }
            Text("สรุปนี้เห็นแค่คุณ ร้านไม่เห็น", style = KType.footnote, color = c.muted, modifier = Modifier.padding(horizontal = 20.dp, vertical = 8.dp))
        }
    }
}

// ---------------- ประวัติการสั่ง ----------------

@Composable
fun AcctHistoryScreen() {
    val c = K.colors
    val nav = LocalNav.current
    var list by remember { mutableStateOf<List<OrderRow>?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var q by remember { mutableStateOf("") }
    var filter by remember { mutableStateOf("all") }
    var hasMore by remember { mutableStateOf(false) }
    var loadingMore by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    LaunchedEffect(Unit) {
        try { list = Api.get<OrdersResponse>("/orders").orders.also { hasMore = it.size >= 50 }; error = null } catch (e: Exception) { error = e.message }
    }
    // หน้าถัดไป: GET /orders?before=<created_at> (เซิร์ฟเวอร์รุ่นเก่าไม่รู้จัก before จะส่งชุดเดิมมา → ไม่มีอันใหม่ = หยุด)
    fun loadMore() {
        val cur = list ?: return
        val last = cur.minOfOrNull { it.createdAt } ?: return
        scope.launch {
            loadingMore = true
            try {
                val next = Api.get<OrdersResponse>("/orders?before=$last&limit=50").orders.filter { n -> cur.none { it.id == n.id } }
                list = cur + next
                hasMore = next.size >= 50
            } catch (e: Exception) { error = e.message } finally { loadingMore = false }
        }
    }
    Screen("ประวัติการสั่ง") {
        val all = list
        if (all == null) { if (error != null) ErrorBanner(error, Modifier.padding(16.dp)) else Loading(); return@Screen }
        val cancelled = setOf("cancelled", "rejected")
        val shown = all.filter { o ->
            (q.isBlank() || o.shopName.contains(q, true) || (o.itemSummary ?: "").contains(q, true) || o.code.contains(q, true)) &&
                when (filter) {
                    "cancel" -> o.status in cancelled
                    "all" -> true
                    else -> o.method == filter && o.status !in cancelled
                }
        }
        Field(q, { q = it }, "ค้นหาร้านหรือเมนู", Modifier.padding(horizontal = 16.dp))
        ChipRow(listOf("all" to "ทั้งหมด", "pickup" to "รับที่ร้าน", "delivery" to "ร้านส่ง", "dinein" to "กินที่ร้าน", "cancel" to "ยกเลิก"), filter) { filter = it }
        if (shown.isEmpty()) { EmptyState("ไม่พบออเดอร์", if (all.isEmpty()) "ยังไม่เคยสั่ง ลองเลือกร้านจากหน้าแรก" else "ลองเปลี่ยนคำค้นหรือตัวกรอง", Icons.Outlined.ReceiptLong); return@Screen }
        val groups = shown.groupBy { monthKey(it.createdAt) }
        LazyColumn(Modifier.fillMaxSize()) {
            groups.forEach { (m, rows) ->
                item(key = "h$m") {
                    val spent = rows.filter { it.status !in cancelled }.sumOf { it.total }
                    Text(
                        "${monthTitle(m)} · ${rows.size} ออเดอร์ · ${baht(spent)}",
                        style = KType.footnote.semibold(), color = c.muted,
                        modifier = Modifier.padding(start = 32.dp, end = 16.dp, top = 12.dp, bottom = 2.dp),
                    )
                }
                item(key = "g$m") {
                    ListSection {
                        rows.forEachIndexed { i, o ->
                            ListRow(onClick = { nav.navigate(Routes.order(o.id)) }, divider = i < rows.lastIndex) {
                                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                    Row {
                                        Text(o.shopName, style = KType.body.semibold(), color = c.ink, modifier = Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
                                        Text(baht(o.total), style = KType.body, color = c.ink)
                                    }
                                    if (!o.itemSummary.isNullOrBlank()) Text(o.itemSummary, style = KType.footnote, color = c.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Row {
                                        Text(Labels.status(o.status), style = KType.footnote, color = if (o.status in cancelled) c.bad else c.ok, modifier = Modifier.weight(1f))
                                        Text("${Labels.method(o.method)} · ${dayText(o.createdAt)}", style = KType.footnote, color = c.muted)
                                    }
                                }
                            }
                        }
                    }
                }
            }
            if (hasMore) item {
                Box(Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
                    SecondaryButton(if (loadingMore) "กำลังโหลด…" else "ดูออเดอร์ที่เก่ากว่า", { loadMore() }, enabled = !loadingMore)
                }
            }
            item { Text("แตะออเดอร์เพื่อดูรายละเอียด สั่งอีกครั้ง หรือแจ้งปัญหา", style = KType.footnote, color = c.muted, modifier = Modifier.padding(horizontal = 32.dp, vertical = 12.dp)) }
        }
    }
}

// ---------------- ร้านและเมนูโปรด ----------------

@Composable
fun AcctFavoritesScreen() {
    val c = K.colors
    val nav = LocalNav.current
    val scope = rememberCoroutineScope()
    val favIds by AppState.favorites.ids.collectAsState()
    var tab by remember { mutableStateOf("shops") }
    var shops by remember { mutableStateOf<List<FavoriteShop>?>(null) }
    var items by remember { mutableStateOf<List<FavoriteMenu>?>(null) }
    var itemsReady by remember { mutableStateOf(true) }
    LaunchedEffect(Unit) {
        AppState.favorites.load()
        try {
            val d = Api.get<AccountFavorites>("/account/favorites")
            shops = d.shops; items = d.menus
        } catch (e: Exception) {
            // หลังบ้านยังไม่มีหน้ารวม: ใช้รายชื่อร้านโปรดเดิม
            itemsReady = !e.notReady
            shops = runCatching { Api.get<ShopsResponse>("/shops").shops }.getOrDefault(emptyList())
                .map { FavoriteShop(it.id, it.name, it.imageUrl, it.rating) }
            items = emptyList()
        }
    }
    Screen("ร้านและเมนูโปรด") {
        val sh = shops?.filter { it.id in favIds }
        val it2 = items
        ChipRow(listOf("shops" to "ร้าน (${sh?.size ?: 0})", "items" to "เมนู (${it2?.size ?: 0})"), tab) { tab = it }
        if (sh == null || it2 == null) { Loading(); return@Screen }
        if (tab == "shops") {
            if (sh.isEmpty()) { EmptyState("ยังไม่มีร้านโปรด", "กดหัวใจที่หน้าร้านเพื่อเก็บไว้ที่นี่", Icons.Outlined.FavoriteBorder); return@Screen }
            LazyColumn {
                item {
                    ListSection {
                        FoldRows(sh, { it.id }) { s, last ->
                            ListRow(onClick = { nav.navigate(Routes.shop(s.id)) }, divider = !last) {
                                RemoteImage(s.imageUrl, Modifier.size(48.dp).clip(RoundedCornerShape(10.dp)))
                                Column(Modifier.weight(1f)) {
                                    Text(s.name, style = KType.body.semibold(), color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    s.rating?.let { Text("★ %.1f".format(it), style = KType.footnote, color = c.muted, maxLines = 1) }
                                }
                                IconButton(onClick = { AppState.favorites.toggle(s.id) }) { Icon(Icons.Filled.Star, "เอาออกจากร้านโปรด", tint = c.brand) }
                            }
                        }
                    }
                }
            }
        } else {
            if (!itemsReady) { EmptyState("เมนูโปรดยังเปิดใช้ไม่ได้", "ตอนนี้เก็บได้เฉพาะร้านโปรด", Icons.Outlined.FavoriteBorder); return@Screen }
            if (it2.isEmpty()) { EmptyState("ยังไม่มีเมนูโปรด", "กดหัวใจที่เมนูในหน้าร้านเพื่อเก็บไว้ที่นี่", Icons.Outlined.FavoriteBorder); return@Screen }
            var list by remember(it2) { mutableStateOf(it2) }
            LazyColumn {
                item {
                    ListSection {
                        FoldRows(list, { it.id }) { m, last ->
                            ListRow(onClick = { nav.navigate(Routes.shop(m.shopId)) }, divider = !last) {
                                RemoteImage(m.imageUrl, Modifier.size(48.dp).clip(RoundedCornerShape(10.dp)))
                                Column(Modifier.weight(1f)) {
                                    Text(m.name, style = KType.body.semibold(), color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Text("${m.shopName} · ${baht(m.price)}" + (if (m.available) "" else " · หมดชั่วคราว"), style = KType.footnote, color = if (m.available) c.muted else c.bad, maxLines = 1)
                                }
                                IconButton(onClick = {
                                    list = list - m
                                    scope.launch { runCatching { Api.delete("/account/favorite-menus/${m.id}") }.onFailure { list = list + m } }
                                }) { Icon(Icons.Filled.Star, "เอาออกจากเมนูโปรด", tint = c.brand) }
                            }
                        }
                    }
                }
            }
        }
    }
}

// ---------------- ที่อยู่ ----------------

@Composable
fun AcctAddressesScreen() {
    val c = K.colors
    val nav = LocalNav.current
    val scope = rememberCoroutineScope()
    val me by AppState.session.me.collectAsState()
    var list by remember { mutableStateOf<List<Address>?>(null) }
    var ready by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf<String?>(null) }
    var editing by remember { mutableStateOf<Address?>(null) }
    var removing by remember { mutableStateOf<Address?>(null) }
    var max by remember { mutableIntStateOf(10) }

    suspend fun load() {
        try { val r = Api.get<AddressesResponse>("/account/addresses"); list = r.addresses; max = r.max; error = null } catch (e: Exception) {
            if (e.notReady) { ready = false; list = emptyList() } else error = e.message
        }
    }
    LaunchedEffect(Unit) { load() }

    Screen("ที่อยู่ที่บันทึกไว้") {
        val l = list
        if (l == null) { if (error != null) ErrorBanner(error, Modifier.padding(16.dp)) else Loading(); return@Screen }
        Column(Modifier.verticalScroll(rememberScrollState()).padding(bottom = 24.dp)) {
            if (!ready) {
                // หลังบ้านยังไม่มีหลายที่อยู่: แสดงที่ส่งประจำจากโปรไฟล์แทน
                ListSection("ที่ส่งประจำ", footer = "บันทึกหลายที่อยู่ยังเปิดใช้ไม่ได้ แก้ที่ส่งประจำได้ที่แก้ไขโปรไฟล์") {
                    ListRow(divider = true) { Text(me?.user?.homeNote?.takeIf { it.isNotBlank() } ?: "ยังไม่ได้ตั้ง", style = KType.body, color = c.ink) }
                    ListButton("แก้ไขโปรไฟล์", { nav.navigate(Routes.PROFILE) }, divider = false)
                }
                return@Column
            }
            if (error != null) ErrorBanner(error, Modifier.padding(horizontal = 16.dp))
            if (l.isEmpty()) EmptyState("ยังไม่มีที่อยู่", "เพิ่มไว้ ตอนสั่งให้ร้านส่งจะเลือกได้เลย", Icons.Outlined.Place)
            FoldRows(l, { it.id }) { a, _ ->
                Box(Modifier.padding(horizontal = 16.dp, vertical = 6.dp)) {
                    Card(Modifier.clickable { editing = a }) {
                        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Icon(Icons.Outlined.Place, null, tint = c.brand)
                                Text(a.label.ifBlank { "ที่อยู่" }, style = KType.headline, color = c.ink, modifier = Modifier.weight(1f))
                                if (a.isDefault) Tag("ที่ส่งประจำ")
                            }
                            if (!a.note.isNullOrBlank()) Text(a.note, style = KType.subheadline, color = c.ink)
                            PlaceThumb(MapPoint.of(a.lat, a.lng), Modifier.padding(vertical = 4.dp))
                            Text(
                                listOfNotNull("ปักหมุดแล้ว", AppState.location.distanceText(a.lat, a.lng)?.let { "ห่างจากคุณ $it" }).joinToString(" · "),
                                style = KType.footnote, color = c.muted,
                            )
                            Row {
                                TextButton(onClick = { editing = a }) { Text("แก้ไข", color = c.brand, style = KType.subheadline) }
                                TextButton(onClick = { removing = a }) { Text("ลบ", color = c.bad, style = KType.subheadline) }
                            }
                        }
                    }
                }
            }
            if (l.size < max) Box(Modifier.padding(16.dp)) {
                SecondaryButton("เพิ่มที่อยู่ใหม่", { editing = Address(id = "", isDefault = l.isEmpty()) })
            } else Text("บันทึกได้สูงสุด $max ที่", style = KType.footnote, color = c.muted, modifier = Modifier.padding(20.dp))
            Text("ร้านเห็นที่อยู่และข้อความฝากเฉพาะออเดอร์ที่ให้ร้านส่ง ไม่เห็นเบอร์โทรของคุณ", style = KType.footnote, color = c.muted, modifier = Modifier.padding(horizontal = 20.dp))
        }
    }
    editing?.let { a ->
        AddressDialog(a, onDismiss = { editing = null }) { label, note, pin, def ->
            scope.launch {
                try {
                    val body = mapOf("label" to label, "note" to note.ifBlank { null }, "lat" to pin.first, "lng" to pin.second, "is_default" to def)
                    if (a.id.isEmpty()) Api.postUnit("/account/addresses", body) else Api.patchJson("/account/addresses/${a.id}", body)
                    editing = null; load()
                } catch (e: Exception) { error = e.message; editing = null }
            }
        }
    }
    removing?.let { a ->
        ConfirmDialog("ลบที่อยู่ ${a.label}?", null, "ลบที่อยู่", onConfirm = {
            scope.launch { try { Api.delete("/account/addresses/${a.id}"); list = list?.filter { it.id != a.id }; load() } catch (e: Exception) { error = e.message } }
        }, onDismiss = { removing = null })
    }
}

@Composable
private fun AddressDialog(a: Address, onDismiss: () -> Unit, onSave: (String, String, Pair<Double, Double>, Boolean) -> Unit) {
    val c = K.colors
    val scope = rememberCoroutineScope()
    var label by remember { mutableStateOf(a.label) }
    var note by remember { mutableStateOf(a.note.orEmpty()) }
    var def by remember { mutableStateOf(a.isDefault) }
    // หมุด: ที่อยู่เดิมใช้หมุดเดิม · ที่อยู่ใหม่ปักจากตำแหน่งปัจจุบัน (เหมือนหน้ายืนยันออเดอร์)
    var pin by remember { mutableStateOf(if (a.id.isEmpty()) null else a.lat to a.lng) }
    var locating by remember { mutableStateOf(false) }
    val locError by AppState.location.error.collectAsState()
    fun usePhone() {
        scope.launch {
            locating = true
            AppState.location.fetch()
            AppState.location.location.value?.let { pin = it.latitude to it.longitude }
            locating = false
        }
    }
    val askLocation = rememberLocationRequest { ok -> if (ok) usePhone() else AppState.location.onDenied() }
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = c.surface,
        title = { Text(if (a.id.isEmpty()) "เพิ่มที่อยู่" else "แก้ไขที่อยู่", style = KType.headline, color = c.ink) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Field(label, { label = it.take(40) }, "ชื่อเรียก เช่น หอ, ที่ทำงาน")
                Field(note, { note = it.take(160) }, "รายละเอียด เช่น ตึก 3 ห้อง 412 ฝากไว้ที่ป้อม", singleLine = false, minLines = 2)
                PlaceSearch({ pin = it.lat to it.lng })
                PinPicker(
                    pin?.let { MapPoint.of(it.first, it.second) }, { pin = it.lat to it.lng },
                    { if (AppState.location.hasPermission) usePhone() else askLocation() }, height = 200.dp,
                )
                Row(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(c.fill)
                        .clickable(enabled = !locating) { if (AppState.location.hasPermission) usePhone() else askLocation() }
                        .padding(12.dp),
                    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Icon(if (pin == null) Icons.Outlined.Place else Icons.Filled.CheckCircle, null, tint = if (pin == null) c.brand else c.ok)
                    Text(
                        when { locating -> "กำลังหาตำแหน่ง…"; pin == null -> "เลื่อนแผนที่ หรือใช้ตำแหน่งปัจจุบัน"; else -> "ปักหมุดแล้ว · ใช้ตำแหน่งปัจจุบัน" },
                        style = KType.subheadline, color = if (pin == null) c.brand else c.ink,
                    )
                }
                if (pin == null && locError != null) Text(locError!!, style = KType.caption, color = c.bad)
                ListToggle("ใช้เป็นที่ส่งประจำ", def, { def = it }, divider = false)
            }
        },
        confirmButton = {
            TextButton(onClick = { pin?.let { onSave(label.trim(), note.trim(), it, def) } }, enabled = label.isNotBlank() && pin != null) {
                Text("บันทึก", color = c.brand)
            }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("ยกเลิก", color = c.ink) } },
    )
}

// ---------------- โค้ดส่วนลด ----------------

@Composable
fun AcctCodesScreen() {
    val c = K.colors
    val nav = LocalNav.current
    val scope = rememberCoroutineScope()
    var codes by remember { mutableStateOf<MyCodes?>(null) }
    var ready by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf<String?>(null) }
    var input by remember { mutableStateOf("") }
    var adding by remember { mutableStateOf(false) }
    var addMsg by remember { mutableStateOf<String?>(null) }
    var tab by remember { mutableStateOf("available") }

    suspend fun load() {
        try { codes = Api.get<MyCodes>("/account/codes"); error = null } catch (e: Exception) {
            if (e.notReady) { ready = false; codes = MyCodes() } else error = e.message
        }
    }
    LaunchedEffect(Unit) { load() }

    Screen("โค้ดส่วนลดของฉัน") {
        val cs = codes
        if (cs == null) { if (error != null) ErrorBanner(error, Modifier.padding(16.dp)) else Loading(); return@Screen }
        if (!ready) { EmptyState("โค้ดของฉันยังเปิดใช้ไม่ได้", "ตอนนี้ใส่โค้ดได้ที่หน้ายืนยันออเดอร์", Icons.Outlined.LocalOffer); return@Screen }
        Row(Modifier.padding(horizontal = 16.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Field(input, { input = it.uppercase().filter { ch -> ch.isLetterOrDigit() }.take(16) }, "ใส่โค้ดร้านเพื่อเก็บไว้", Modifier.weight(1f))
            TextButton(enabled = input.isNotBlank() && !adding, onClick = {
                scope.launch {
                    adding = true; addMsg = null
                    try {
                        Api.postUnit("/account/codes", mapOf("code" to input.trim()))
                        addMsg = "เก็บโค้ด ${input.trim()} แล้ว"
                        input = ""; load()
                    } catch (e: Exception) { addMsg = e.message ?: "เพิ่มโค้ดไม่สำเร็จ" } finally { adding = false }
                }
            }) { Text("เก็บ", color = c.brand, style = KType.callout.semibold()) }
        }
        if (addMsg != null) Text(addMsg!!, style = KType.footnote, color = c.muted, modifier = Modifier.padding(horizontal = 20.dp))
        Text("รหัสชวนเพื่อนและโค้ดรางวัลใส่ตอนสั่งได้เลย ไม่ต้องเก็บ", style = KType.footnote, color = c.muted, modifier = Modifier.padding(horizontal = 20.dp, vertical = 4.dp))
        ChipRow(listOf("available" to "ใช้ได้ (${cs.codes.count { it.state == "available" }})", "used" to "ใช้แล้ว", "expired" to "หมดอายุ"), tab) { tab = it }
        val list = cs.codes.filter { it.state == tab }
        if (list.isEmpty()) { EmptyState("ไม่มีโค้ดในหมวดนี้", null, Icons.Outlined.LocalOffer); return@Screen }
        key(tab) { LazyColumn(Modifier.fillMaxSize(), contentPadding = androidx.compose.foundation.layout.PaddingValues(bottom = 24.dp)) {
            // ลบโค้ด: จางหายแล้วแถวล่างเลื่อนขึ้น
            items(list, key = { it.source + it.id }) { code -> Box(Modifier.animateItem(null, Motion.open(), tween(Motion.CLOSE))) { CodeCard(code, usable = tab == "available",
                onUse = { if (code.shopId != null) nav.navigate(Routes.shop(code.shopId)) else nav.popBackStack(Routes.MAIN, false) },
                onRemove = if (code.source == "shop") ({
                    scope.launch { try { Api.delete("/account/codes/${code.id}"); load() } catch (e: Exception) { addMsg = e.message } }
                }) else null,
            ) } }
        } }
    }
}

@Composable
private fun CodeCard(m: MyCode, usable: Boolean, onUse: () -> Unit, onRemove: (() -> Unit)?) {
    val c = K.colors
    Box(Modifier.padding(horizontal = 16.dp, vertical = 6.dp)) {
        Card {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                val d = m.discount?.takeIf { it.value > 0 }
                if (d != null) {
                    // ยอดลดตัวใหญ่จากช่อง discount เช่น 20฿ หรือ 15% (เหมือนเว็บ)
                    Text(
                        if (d.kind == "percent") "${d.value}%" else baht(d.value),
                        style = KType.title3.semibold(), color = if (usable) c.brand else c.muted,
                        modifier = Modifier.widthIn(min = 56.dp),
                    )
                } else {
                    Icon(Icons.Outlined.LocalOffer, null, tint = if (usable) c.brand else c.muted)
                }
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(m.code, style = KType.headline, color = if (usable) c.ink else c.muted)
                    val cond = if (d != null) listOfNotNull(
                        d.maxDiscount?.takeIf { d.kind == "percent" }?.let { "ลดสูงสุด ${baht(it)}" },
                        d.minOrder.takeIf { it > 0 }?.let { "เมื่อซื้อครบ ${baht(it)}" },
                    ).joinToString(" ") else m.description
                    if (cond.isNotBlank()) Text(cond, style = KType.subheadline, color = c.ink)
                    Text(
                        listOfNotNull(
                            when (m.source) { "invite" -> "รางวัลชวนเพื่อน"; "platform" -> "จากกินแถวนี้"; else -> m.shopName },
                            m.expiresAt?.let { "ใช้ได้ถึง ${dayText(it)}" },
                        ).joinToString(" · "),
                        style = KType.footnote, color = c.muted,
                    )
                }
                Column(horizontalAlignment = Alignment.End) {
                    if (usable) TextButton(onClick = onUse) { Text("ใช้เลย", color = c.brand, style = KType.subheadline.semibold()) }
                    if (onRemove != null) TextButton(onClick = onRemove) { Text("เอาออก", color = c.muted, style = KType.footnote) }
                }
            }
        }
    }
}

// ---------------- รีวิวของฉัน ----------------

@Composable
fun AcctReviewsScreen() {
    val c = K.colors
    val nav = LocalNav.current
    val scope = rememberCoroutineScope()
    var data by remember { mutableStateOf<MyReviews?>(null) }
    var ready by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf<String?>(null) }
    var editing by remember { mutableStateOf<MyReviews.Written?>(null) }
    var removing by remember { mutableStateOf<MyReviews.Written?>(null) }

    suspend fun load() {
        try { data = Api.get<MyReviews>("/account/reviews"); error = null } catch (e: Exception) {
            if (e.notReady) { ready = false; data = MyReviews() } else error = e.message
        }
    }
    LaunchedEffect(Unit) { load() }

    Screen("รีวิวของฉัน") {
        val d = data
        if (d == null) { if (error != null) ErrorBanner(error, Modifier.padding(16.dp)) else Loading(); return@Screen }
        if (!ready) { EmptyState("รีวิวของฉันยังเปิดใช้ไม่ได้", "ให้คะแนนร้านได้ที่หน้าออเดอร์ที่เสร็จแล้ว", Icons.Outlined.StarBorder); return@Screen }
        if (d.pending.isEmpty() && d.written.isEmpty()) { EmptyState("ยังไม่มีรีวิว", "กินเสร็จแล้วให้คะแนนร้านได้ที่นี่", Icons.Outlined.StarBorder); return@Screen }
        Column(Modifier.verticalScroll(rememberScrollState()).padding(bottom = 24.dp)) {
            if (error != null) ErrorBanner(error, Modifier.padding(horizontal = 16.dp))
            if (d.pending.isNotEmpty()) {
                ListSection("รอให้คะแนน (${d.pending.size})") {
                    d.pending.forEachIndexed { i, p ->
                        ListRow(onClick = { nav.navigate(Routes.order(p.orderId)) }, divider = i < d.pending.lastIndex) {
                            Column(Modifier.weight(1f)) {
                                Text(p.shopName, style = KType.body.semibold(), color = c.ink)
                                Text(listOfNotNull("#${p.code}", p.items, dayText(p.completedAt)).joinToString(" · "), style = KType.footnote, color = c.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            }
                            Text("ให้คะแนน", style = KType.subheadline.semibold(), color = c.brand)
                        }
                    }
                }
            }
            if (d.written.isNotEmpty()) {
                ListSection("รีวิวที่เขียนแล้ว", footer = d.shownAs?.let { "รีวิวแสดงชื่อแบบย่อ \"$it\" แก้หรือลบได้ภายใน 7 วันหลังรีวิว" } ?: "รีวิวแสดงชื่อแบบย่อของคุณ แก้หรือลบได้ภายใน 7 วันหลังรีวิว") {
                    d.written.forEachIndexed { i, w ->
                        ListRow(divider = i < d.written.lastIndex) {
                            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text(w.shopName, style = KType.body.semibold(), color = c.ink, modifier = Modifier.weight(1f))
                                    Text(dayText(w.createdAt), style = KType.footnote, color = c.muted)
                                }
                                Stars(w.rating)
                                if (!w.body.isNullOrBlank()) Text(w.body, style = KType.subheadline, color = c.ink)
                                if (!w.reply.isNullOrBlank()) {
                                    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(c.fill).padding(10.dp)) {
                                        Text("ร้านตอบ", style = KType.caption.semibold(), color = c.muted)
                                        Text(w.reply, style = KType.subheadline, color = c.ink)
                                    }
                                }
                                if (!w.items.isNullOrBlank()) Text(w.items, style = KType.footnote, color = c.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                if (w.editable) Row {
                                    TextButton(onClick = { editing = w }) { Text("แก้ไข", color = c.brand, style = KType.subheadline) }
                                    TextButton(onClick = { removing = w }) { Text("ลบ", color = c.bad, style = KType.subheadline) }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
    editing?.let { w ->
        ReviewEditDialog(w, onDismiss = { editing = null }) { rating, body ->
            scope.launch {
                try { Api.patchJson("/orders/${w.orderId}/review", mapOf("rating" to rating, "body" to body)); editing = null; load() } catch (e: Exception) { error = e.message; editing = null }
            }
        }
    }
    removing?.let { w ->
        ConfirmDialog("ลบรีวิวร้าน ${w.shopName}?", "ลบแล้วเขียนใหม่ไม่ได้", "ลบรีวิว", onConfirm = {
            scope.launch { try { Api.delete("/orders/${w.orderId}/review"); load() } catch (e: Exception) { error = e.message } }
        }, onDismiss = { removing = null })
    }
}

@Composable
internal fun Stars(rating: Int, size: Int = 16) {
    val c = K.colors
    Row(horizontalArrangement = Arrangement.spacedBy(2.dp)) {
        (1..5).forEach { n ->
            Icon(
                if (n <= rating) Icons.Filled.Star else Icons.Outlined.StarBorder, "$n ดาว",
                tint = if (n <= rating) c.amber else c.muted,
                modifier = Modifier.size(size.dp),
            )
        }
    }
}

@Composable
private fun ReviewEditDialog(w: MyReviews.Written, onDismiss: () -> Unit, onSave: (Int, String) -> Unit) {
    val c = K.colors
    var rating by remember { mutableIntStateOf(w.rating) }
    var body by remember { mutableStateOf(w.body.orEmpty()) }
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = c.surface,
        title = { Text("แก้รีวิว ${w.shopName}", style = KType.headline, color = c.ink) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                StarPicker(rating, 34.dp, { rating = it })
                Field(body, { body = it.take(300) }, "เล่าเพิ่มเติม (ไม่ใส่ก็ได้)", singleLine = false, minLines = 3)
            }
        },
        confirmButton = { TextButton(onClick = { onSave(rating, body.trim()) }, enabled = rating in 1..5) { Text("บันทึก", color = c.brand) } },
        dismissButton = { TextButton(onClick = onDismiss) { Text("ยกเลิก", color = c.ink) } },
    )
}
