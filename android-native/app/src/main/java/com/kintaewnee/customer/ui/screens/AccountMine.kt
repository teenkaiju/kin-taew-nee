package com.kintaewnee.customer.ui.screens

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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.outlined.Add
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
import com.kintaewnee.customer.api.AddCodeResponse
import com.kintaewnee.customer.api.Address
import com.kintaewnee.customer.api.AddressesResponse
import com.kintaewnee.customer.api.Api
import com.kintaewnee.customer.api.EatSummary
import com.kintaewnee.customer.api.FavoriteDetails
import com.kintaewnee.customer.api.FavoriteItem
import com.kintaewnee.customer.api.MyCode
import com.kintaewnee.customer.api.MyCodes
import com.kintaewnee.customer.api.MyReviews
import com.kintaewnee.customer.api.OrderRow
import com.kintaewnee.customer.api.OrdersResponse
import com.kintaewnee.customer.api.ShopSummary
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
import com.kintaewnee.customer.ui.components.PrimaryButton
import com.kintaewnee.customer.ui.components.RemoteImage
import com.kintaewnee.customer.ui.components.SecondaryButton
import com.kintaewnee.customer.ui.components.Tag
import com.kintaewnee.customer.ui.components.TopBar
import com.kintaewnee.customer.ui.components.backAction
import com.kintaewnee.customer.ui.nowSec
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
            if (sum.months.size > 1) ChipRow(sum.months.map { it to monthTitle(it) }, sum.month) { month = it }
            Text(monthTitle(sum.month), style = KType.title2, color = c.ink, modifier = Modifier.padding(horizontal = 20.dp, vertical = 8.dp))
            Row(Modifier.padding(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                StatBox("${sum.orders}", "ออเดอร์", Modifier.weight(1f))
                StatBox(baht(sum.spent), "ใช้ไป", Modifier.weight(1f))
                StatBox(baht(sum.avgPerOrder), "เฉลี่ยต่อมื้อ", Modifier.weight(1f))
            }
            if (sum.weeks.isNotEmpty()) {
                SectionHead("ใช้ไปรายสัปดาห์")
                Box(Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
                    Card {
                        val max = (sum.weeks.maxOfOrNull { it.spent } ?: 0).coerceAtLeast(1)
                        Row(Modifier.fillMaxWidth().height(150.dp), horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.Bottom) {
                            sum.weeks.forEach { w ->
                                Column(Modifier.weight(1f).fillMaxHeight(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Bottom) {
                                    Text(baht(w.spent), style = KType.caption2, color = c.muted, maxLines = 1)
                                    Spacer(Modifier.height(4.dp))
                                    Box(Modifier.fillMaxWidth().height((90f * w.spent / max).coerceAtLeast(3f).dp).clip(RoundedCornerShape(6.dp)).background(c.brand))
                                    Spacer(Modifier.height(4.dp))
                                    Text(w.label, style = KType.caption, color = c.muted, maxLines = 1)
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
                            Text("${sh.count} ครั้ง", style = KType.subheadline, color = c.muted)
                        }
                    }
                }
            }
            if (sum.topMenu != null || sum.usualHours != null) {
                ListSection {
                    sum.topMenu?.let { m ->
                        ListRow(divider = sum.usualHours != null) {
                            Text("เมนูที่สั่งบ่อย", style = KType.body, color = c.ink, modifier = Modifier.weight(1f))
                            Text("${m.name} · ${m.count} ครั้ง", style = KType.subheadline, color = c.muted)
                        }
                    }
                    sum.usualHours?.let { h ->
                        ListRow(divider = false) {
                            Text("ช่วงที่สั่งบ่อย", style = KType.body, color = c.ink, modifier = Modifier.weight(1f))
                            Text(h, style = KType.subheadline, color = c.muted)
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
    LaunchedEffect(Unit) {
        try { list = Api.get<OrdersResponse>("/orders").orders; error = null } catch (e: Exception) { error = e.message }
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
    var shops by remember { mutableStateOf<List<ShopSummary>?>(null) }
    var items by remember { mutableStateOf<List<FavoriteItem>?>(null) }
    var itemsReady by remember { mutableStateOf(true) }
    LaunchedEffect(Unit) {
        AppState.favorites.load()
        try {
            val d = Api.get<FavoriteDetails>("/favorites/details")
            shops = d.shops; items = d.items
        } catch (e: Exception) {
            itemsReady = !e.notReady
            shops = runCatching { Api.get<ShopsResponse>("/shops").shops }.getOrDefault(emptyList())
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
                        sh.forEachIndexed { i, s ->
                            ListRow(onClick = { nav.navigate(Routes.shop(s.id)) }, divider = i < sh.lastIndex) {
                                RemoteImage(s.imageUrl, Modifier.size(48.dp).clip(RoundedCornerShape(10.dp)))
                                Column(Modifier.weight(1f)) {
                                    Text(s.name, style = KType.body.semibold(), color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Text(
                                        listOfNotNull(s.rating?.let { "★ %.1f".format(it) }, s.cuisine, if (s.isOpen) "เปิดอยู่" else "ปิดอยู่").joinToString(" · "),
                                        style = KType.footnote, color = if (s.isOpen) c.muted else c.bad, maxLines = 1,
                                    )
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
                        list.forEachIndexed { i, m ->
                            ListRow(onClick = { nav.navigate(Routes.shop(m.shopId)) }, divider = i < list.lastIndex) {
                                RemoteImage(m.imageUrl, Modifier.size(48.dp).clip(RoundedCornerShape(10.dp)))
                                Column(Modifier.weight(1f)) {
                                    Text(m.name, style = KType.body.semibold(), color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Text("${m.shopName} · ${baht(m.price)}", style = KType.footnote, color = c.muted, maxLines = 1)
                                }
                                IconButton(onClick = {
                                    list = list - m
                                    scope.launch { runCatching { Api.delete("/favorites/items/${m.id}") }.onFailure { list = list + m } }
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

    suspend fun load() {
        try { list = Api.get<AddressesResponse>("/account/addresses").addresses; error = null } catch (e: Exception) {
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
            l.forEach { a ->
                Box(Modifier.padding(horizontal = 16.dp, vertical = 6.dp)) {
                    Card(Modifier.clickable { editing = a }) {
                        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Icon(Icons.Outlined.Place, null, tint = c.brand)
                                Text(a.label.ifBlank { "ที่อยู่" }, style = KType.headline, color = c.ink, modifier = Modifier.weight(1f))
                                if (a.isDefault) Tag("ที่ส่งประจำ")
                            }
                            Text(a.detail, style = KType.subheadline, color = c.ink)
                            if (!a.note.isNullOrBlank()) Text("ฝากถึงร้าน: ${a.note}", style = KType.footnote, color = c.muted)
                            Row {
                                TextButton(onClick = { editing = a }) { Text("แก้ไข", color = c.brand, style = KType.subheadline) }
                                TextButton(onClick = { removing = a }) { Text("ลบ", color = c.bad, style = KType.subheadline) }
                            }
                        }
                    }
                }
            }
            Box(Modifier.padding(16.dp)) {
                SecondaryButton("เพิ่มที่อยู่ใหม่", { editing = Address(id = "", isDefault = l.isEmpty()) })
            }
            Text("ร้านเห็นที่อยู่และข้อความฝากเฉพาะออเดอร์ที่ให้ร้านส่ง ไม่เห็นเบอร์โทรของคุณ", style = KType.footnote, color = c.muted, modifier = Modifier.padding(horizontal = 20.dp))
        }
    }
    editing?.let { a ->
        AddressDialog(a, onDismiss = { editing = null }) { label, detail, note, def ->
            scope.launch {
                try {
                    val body = mapOf("label" to label, "detail" to detail, "note" to note.ifBlank { null }, "isDefault" to def)
                    if (a.id.isEmpty()) Api.postUnit("/account/addresses", body) else Api.patchJson("/account/addresses/${a.id}", body)
                    editing = null; load()
                } catch (e: Exception) { error = e.message; editing = null }
            }
        }
    }
    removing?.let { a ->
        ConfirmDialog("ลบที่อยู่ ${a.label}?", null, "ลบที่อยู่", onConfirm = {
            scope.launch { try { Api.delete("/account/addresses/${a.id}"); load() } catch (e: Exception) { error = e.message } }
        }, onDismiss = { removing = null })
    }
}

@Composable
private fun AddressDialog(a: Address, onDismiss: () -> Unit, onSave: (String, String, String, Boolean) -> Unit) {
    val c = K.colors
    var label by remember { mutableStateOf(a.label) }
    var detail by remember { mutableStateOf(a.detail) }
    var note by remember { mutableStateOf(a.note.orEmpty()) }
    var def by remember { mutableStateOf(a.isDefault) }
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = c.surface,
        title = { Text(if (a.id.isEmpty()) "เพิ่มที่อยู่" else "แก้ไขที่อยู่", style = KType.headline, color = c.ink) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Field(label, { label = it.take(30) }, "ชื่อเรียก เช่น หอ, ตึกเรียน")
                Field(detail, { detail = it.take(200) }, "รายละเอียด เช่น หอใน ตึก 3 ห้อง 412", singleLine = false, minLines = 2)
                Field(note, { note = it.take(120) }, "ฝากถึงร้าน (ไม่ใส่ก็ได้)")
                ListToggle("ใช้เป็นที่ส่งประจำ", def, { def = it }, divider = false)
            }
        },
        confirmButton = { TextButton(onClick = { onSave(label.trim(), detail.trim(), note.trim(), def) }, enabled = detail.isNotBlank()) { Text("บันทึก", color = c.brand) } },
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
            Field(input, { input = it.uppercase().take(20) }, "ใส่โค้ดส่วนลด", Modifier.weight(1f))
            TextButton(enabled = input.isNotBlank() && !adding, onClick = {
                scope.launch {
                    adding = true; addMsg = null
                    try {
                        val r = Api.post<AddCodeResponse>("/account/codes", mapOf("code" to input.trim()))
                        addMsg = r.code?.let { "เพิ่มโค้ด ${it.code} แล้ว" } ?: "เพิ่มโค้ดแล้ว"
                        input = ""; load()
                    } catch (e: Exception) { addMsg = e.message ?: "เพิ่มโค้ดไม่สำเร็จ" } finally { adding = false }
                }
            }) { Text("เพิ่ม", color = c.brand, style = KType.callout.semibold()) }
        }
        if (addMsg != null) Text(addMsg!!, style = KType.footnote, color = c.muted, modifier = Modifier.padding(horizontal = 20.dp))
        ChipRow(listOf("available" to "ใช้ได้ (${cs.available.size})", "used" to "ใช้แล้ว", "expired" to "หมดอายุ"), tab) { tab = it }
        val list = when (tab) { "used" -> cs.used; "expired" -> cs.expired; else -> cs.available }
        if (list.isEmpty()) { EmptyState("ไม่มีโค้ดในหมวดนี้", null, Icons.Outlined.LocalOffer); return@Screen }
        LazyColumn(Modifier.fillMaxSize(), contentPadding = androidx.compose.foundation.layout.PaddingValues(bottom = 24.dp)) {
            items(list, key = { it.code + tab }) { code -> CodeCard(code, usable = tab == "available") { if (code.shopId != null) nav.navigate(Routes.shop(code.shopId)) else nav.popBackStack(Routes.MAIN, false) } }
        }
    }
}

@Composable
private fun CodeCard(m: MyCode, usable: Boolean, onUse: () -> Unit) {
    val c = K.colors
    Box(Modifier.padding(horizontal = 16.dp, vertical = 6.dp)) {
        Card {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("ลด ${m.valueText}", style = KType.title3.semibold(), color = if (usable) c.brand else c.muted)
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(m.code, style = KType.headline, color = c.ink)
                    Text(
                        when (m.source) { "invite" -> "โค้ดชวนเพื่อน · ใช้ได้ทุกร้าน"; "platform" -> "จากกินแถวนี้ · ใช้ได้ทุกร้าน"; else -> m.shopName ?: "ใช้ได้ทุกร้าน" },
                        style = KType.footnote, color = c.muted,
                    )
                    val cond = listOfNotNull(
                        m.minTotal?.takeIf { it > 0 }?.let { "ขั้นต่ำ ${baht(it)}" },
                        m.maxDiscount?.let { "ลดสูงสุด ${baht(it)}" },
                        m.expiresAt?.let { "ใช้ได้ถึง ${dayText(it)}" },
                    )
                    if (cond.isNotEmpty()) Text(cond.joinToString(" · "), style = KType.caption, color = c.muted)
                }
                if (usable) TextButton(onClick = onUse) { Text("ใช้เลย", color = c.brand, style = KType.subheadline.semibold()) }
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
                                Text("#${p.code} · ${dayText(p.completedAt)}", style = KType.footnote, color = c.muted)
                            }
                            Text("ให้คะแนน", style = KType.subheadline.semibold(), color = c.brand)
                        }
                    }
                }
            }
            if (d.written.isNotEmpty()) {
                ListSection("รีวิวที่เขียนแล้ว", footer = "รีวิวแสดงชื่อเล่นของคุณ แก้หรือลบได้ภายใน 7 วัน") {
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
                                if (nowSec() < w.editableUntil) Row {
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
internal fun Stars(rating: Int, size: Int = 16, onPick: ((Int) -> Unit)? = null) {
    val c = K.colors
    Row(horizontalArrangement = Arrangement.spacedBy(2.dp)) {
        (1..5).forEach { n ->
            Icon(
                if (n <= rating) Icons.Filled.Star else Icons.Outlined.StarBorder, "$n ดาว",
                tint = if (n <= rating) c.amber else c.muted,
                modifier = Modifier.size(size.dp).then(if (onPick != null) Modifier.clickable { onPick(n) } else Modifier),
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
                Stars(rating, 32) { rating = it }
                Field(body, { body = it.take(500) }, "เล่าเพิ่มเติม (ไม่ใส่ก็ได้)", singleLine = false, minLines = 3)
            }
        },
        confirmButton = { TextButton(onClick = { onSave(rating, body.trim()) }, enabled = rating in 1..5) { Text("บันทึก", color = c.brand) } },
        dismissButton = { TextButton(onClick = onDismiss) { Text("ยกเลิก", color = c.ink) } },
    )
}
