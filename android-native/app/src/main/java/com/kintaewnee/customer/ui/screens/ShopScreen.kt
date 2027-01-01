package com.kintaewnee.customer.ui.screens

import com.kintaewnee.customer.ui.components.rememberRise
import com.kintaewnee.customer.ui.components.MapPoint
import com.kintaewnee.customer.ui.components.PlaceMap
import com.kintaewnee.customer.ui.components.HeartIcon
import com.kintaewnee.customer.ui.components.SoftPrice
import com.kintaewnee.customer.ui.components.Motion
import androidx.compose.animation.core.tween
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.CheckBox
import androidx.compose.material.icons.filled.CheckBoxOutlineBlank
import androidx.compose.material.icons.filled.LocalOffer
import androidx.compose.material.icons.filled.RadioButtonChecked
import androidx.compose.material.icons.filled.RadioButtonUnchecked
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.outlined.AccessTime
import androidx.compose.material.icons.outlined.DeliveryDining
import androidx.compose.material.icons.outlined.Inventory2
import androidx.compose.material.icons.outlined.MoreVert
import androidx.compose.material.icons.outlined.PanTool
import androidx.compose.material.icons.outlined.Restaurant
import androidx.compose.material.icons.outlined.ShoppingBag
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.kintaewnee.customer.AppState
import com.kintaewnee.customer.api.Api
import com.kintaewnee.customer.api.Deal
import com.kintaewnee.customer.api.MenuItem
import com.kintaewnee.customer.api.OptGroup
import com.kintaewnee.customer.api.ShopDetail
import com.kintaewnee.customer.api.ShopsResponse
import com.kintaewnee.customer.store.Funnel
import com.kintaewnee.customer.store.Safety
import com.kintaewnee.customer.ui.LocalNav
import com.kintaewnee.customer.ui.Routes
import com.kintaewnee.customer.ui.baht
import com.kintaewnee.customer.ui.components.Card
import com.kintaewnee.customer.ui.components.Chip
import com.kintaewnee.customer.ui.components.ChipTone
import com.kintaewnee.customer.ui.components.ConfirmDialog
import com.kintaewnee.customer.ui.components.LoadError
import com.kintaewnee.customer.ui.components.Field
import com.kintaewnee.customer.ui.components.InfoChip
import com.kintaewnee.customer.ui.components.Loading
import com.kintaewnee.customer.ui.components.LocalInPane
import com.kintaewnee.customer.ui.components.LocalScreen
import com.kintaewnee.customer.ui.components.NoteBox
import com.kintaewnee.customer.ui.components.PrimaryButton
import com.kintaewnee.customer.ui.components.RemoteImage
import com.kintaewnee.customer.ui.components.Tag
import com.kintaewnee.customer.ui.components.Tone
import com.kintaewnee.customer.ui.components.TopBar
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType
import com.kintaewnee.customer.ui.theme.bold
import com.kintaewnee.customer.ui.theme.semibold
import kotlinx.coroutines.launch
import java.util.Locale
import com.kintaewnee.customer.api.Queue

/** หน้าร้าน: รูป ชื่อ คะแนน คิว วิธีรับ โปร · หมวดเมนู · เมนู (+ ตัวเลือก) · แถบตะกร้าด้านล่าง */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ShopScreen(shopId: String, open: String? = null) {
    val nav = LocalNav.current
    val c = K.colors
    val cart = AppState.cart
    val scope = rememberCoroutineScope()
    val haptic = LocalHapticFeedback.current
    val me by AppState.session.me.collectAsState()
    val favIds by AppState.favorites.ids.collectAsState()
    val favMenus by AppState.favorites.menuIds.collectAsState()
    val carts by cart.carts.collectAsState()
    // เคยเปิดร้านนี้แล้ว = เห็นเมนูทันที แล้วโหลดของใหม่มาแทน
    var data by remember { mutableStateOf(Api.last<ShopDetail>("/shops/$shopId")) }
    var error by remember { mutableStateOf<String?>(null) }
    var category by remember { mutableStateOf("all") }
    var picking by remember { mutableStateOf<MenuItem?>(null) }
    var menuOpen by remember { mutableStateOf(false) }
    // เมนูที่แตะมาจากการ์ดร้าน: เปิดให้เลือกครั้งเดียวเมื่อเมนูมาแล้ว ถ้ายังสั่งได้
    var opens by rememberSaveable(shopId) { mutableStateOf(open) }
    var confirmBlock by remember { mutableStateOf(false) }
    val count = carts[shopId].orEmpty().sumOf { it.qty }
    val total = carts[shopId].orEmpty().sumOf { it.qty * it.unitPrice }
    val fav = shopId in favIds

    suspend fun load() { error = null; try {
        val d = Api.fetch<ShopDetail>("/shops/$shopId")
        data = d
        opens?.let { id -> opens = null; if (d.shop.isOpen) picking = d.items.firstOrNull { it.id == id && it.isAvailable } }
    } catch (e: kotlinx.coroutines.CancellationException) { throw e } catch (e: Exception) { error = e.message } }
    LaunchedEffect(shopId) {
        Funnel.track("view_shop")
        load()
    }
    LaunchedEffect(me?.user?.id) { if (me?.user != null) AppState.favorites.loadMenus() }

    fun favItem(item: MenuItem) {
        if (me?.user != null) { haptic.performHapticFeedback(HapticFeedbackType.LongPress); AppState.favorites.toggleMenu(item.id) } else nav.navigate(Routes.LOGIN)
    }
    val phone = !LocalScreen.current.wide
    // จอกว้าง: หมวด | เมนู | ตะกร้าและการสั่ง (WideShop.kt)
    val wide = LocalScreen.current.wide && !LocalInPane.current
    val shown = data
    // หน้าเลือกเมนูเปิดอยู่: โปรแกรมอ่านหน้าจออ่านแค่หน้านั้น
    if (phone && shown != null) Box(Modifier.fillMaxSize().then(if (picking != null) Modifier.clearAndSetSemantics {} else Modifier)) { PhoneShop(
        shown, shopId, category, { category = it; haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove) },
        carts[shopId].orEmpty().let { lines -> { id: String -> lines.filter { it.itemId == id }.sumOf { it.qty } } }, count, total, fav, me?.user != null,
        onFav = { if (me?.user != null) { haptic.performHapticFeedback(HapticFeedbackType.LongPress); AppState.favorites.toggle(shopId) } else nav.navigate(Routes.LOGIN) },
        onOpen = { picking = it }, onAdd = { cart.add(shopId, it); haptic.performHapticFeedback(HapticFeedbackType.LongPress) }, onBlock = { confirmBlock = true },
    ) } else if (wide && shown != null) WideShop(
        shown, error, category, { category = it }, fav, favMenus,
        onFav = { if (me?.user != null) { haptic.performHapticFeedback(HapticFeedbackType.LongPress); AppState.favorites.toggle(shopId) } else nav.navigate(Routes.LOGIN) },
        onAdd = { item -> if (item.hasOptions) picking = item else { cart.add(shopId, item); haptic.performHapticFeedback(HapticFeedbackType.LongPress) } },
        onOpen = { picking = it },
        onBlock = if (me?.user != null) ({ confirmBlock = true }) else null,
    ) else if (phone && error == null) PhoneShopLoading(shopId)
    else Column(Modifier.fillMaxSize().background(c.bgSoft)) {
        TopBar(data?.shop?.name ?: "ร้าน", onBack = { nav.popBackStack() }) {
            if (data != null) {
                IconButton(onClick = {
                    if (me?.user != null) { haptic.performHapticFeedback(HapticFeedbackType.LongPress); AppState.favorites.toggle(shopId) } else nav.navigate(Routes.LOGIN)
                }) {
                    HeartIcon(fav, if (fav) "เอาออกจากร้านโปรด" else "เก็บเป็นร้านโปรด", off = c.brand)
                }
                if (me?.user != null) Box {
                    IconButton(onClick = { menuOpen = true }) { Icon(Icons.Outlined.MoreVert, "ตัวเลือกร้าน", tint = c.ink) }
                    DropdownMenu(menuOpen, { menuOpen = false }, containerColor = c.surface) {
                        DropdownMenuItem(
                            text = { Text("บล็อกร้านนี้", color = c.bad, style = KType.body) },
                            leadingIcon = { Icon(Icons.Outlined.PanTool, null, tint = c.bad) },
                            onClick = { menuOpen = false; confirmBlock = true },
                        )
                    }
                }
            }
        }
        Box(Modifier.weight(1f)) {
            val d = data
            when {
                d != null -> ShopContent(d, category, { category = it; haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove) }, carts[shopId].orEmpty().let { lines -> { id: String -> lines.filter { it.itemId == id }.sumOf { it.qty } } }, onAdd = { item ->
                    if (item.hasOptions) picking = item else { cart.add(shopId, item); haptic.performHapticFeedback(HapticFeedbackType.LongPress) }
                }, onRemove = { item -> cart.removeOne(shopId, item.id); haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove) },
                    isFav = { it in favMenus },
                    onFav = { item ->
                        if (me?.user != null) { haptic.performHapticFeedback(HapticFeedbackType.LongPress); AppState.favorites.toggleMenu(item.id) } else nav.navigate(Routes.LOGIN)
                    })
                error != null -> LoadError(error!!, Modifier.align(Alignment.Center)) { load() }
                else -> ShopWaiting(shopId)
            }
            BottomSlide(count > 0, Modifier.align(Alignment.BottomCenter)) {
                Row(
                    Modifier.navigationBarsPadding().padding(horizontal = 16.dp, vertical = 6.dp).fillMaxWidth().height(58.dp)
                        .shadow(12.dp, CircleShape, spotColor = c.brand.copy(alpha = 0.4f)).clip(CircleShape).background(c.brand)
                        .clickable { nav.navigate(Routes.checkout(shopId)) }.padding(horizontal = 18.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Box(Modifier.defaultMinSize(30.dp, 30.dp).clip(CircleShape).background(Color.White.copy(alpha = 0.25f)), contentAlignment = Alignment.Center) {
                        Text("$count", style = KType.subheadline.bold(), color = Color.White, modifier = Modifier.padding(horizontal = 6.dp))
                    }
                    Text("ดูตะกร้า", style = KType.headline, color = Color.White, modifier = Modifier.weight(1f))
                    SoftPrice(total, KType.headline, Color.White)
                }
            }
        }
    }

    val rise = rememberRise()
    rise.onClosed = { picking = null }
    LaunchedEffect(picking?.id, phone) { if (phone && picking != null) rise.show(0f) }
    if (phone) picking?.let { item ->
        Box(Modifier.fillMaxSize()) {
            ItemPage(rise, item, data?.shop?.cuisine, data?.shop?.isOpen == true, item.id in favMenus, { favItem(item) }) { choices, note, qty ->
                cart.add(shopId, item, choices, note, qty)
                haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                rise.hide()
            }
        }
    } else picking?.let { item ->
        val sheet = rememberModalBottomSheetState(skipPartiallyExpanded = true)
        ModalBottomSheet({ picking = null }, sheetState = sheet, containerColor = c.bgSoft) {
            ItemSheet(item, if (wide) item.id in favMenus else null, { if (me?.user != null) AppState.favorites.toggleMenu(item.id) else nav.navigate(Routes.LOGIN) }) { choices, note, qty ->
                cart.add(shopId, item, choices, note, qty)
                haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                scope.launch { sheet.hide(); picking = null }
            }
        }
    }
    if (confirmBlock) ConfirmDialog(
        "บล็อกร้านนี้?",
        "ร้านจะไม่แสดงในหน้าแรกกับการสุ่ม ส่งข้อความหาคุณไม่ได้ และข้อความเดิมจากร้านจะถูกซ่อน เลิกบล็อกได้ที่ บัญชี",
        "บล็อกร้านนี้",
        onConfirm = { scope.launch { try { Safety.block(shopId); nav.popBackStack() } catch (e: Exception) { error = e.message } } },
        onDismiss = { confirmBlock = false },
    )
}

/** ระหว่างรอเมนู: รูปและชื่อร้านที่รู้แล้วจากหน้าแรก (ไม่ต้องเห็นหน้าว่าง) */
@Composable
private fun ShopWaiting(shopId: String) {
    val c = K.colors
    val s = remember(shopId) { Api.last<ShopsResponse>("/shops")?.shops?.firstOrNull { it.id == shopId } }
    Column(Modifier.padding(start = 16.dp, end = 16.dp, top = 4.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        if (s != null) {
            RemoteImage(s.imageUrl, Modifier.fillMaxWidth().height(210.dp).clip(RoundedCornerShape(24.dp)), full = true)
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(s.name, style = KType.title2, color = c.ink)
                if (s.description.isNotEmpty()) Text(s.description, style = KType.subheadline, color = c.muted)
            }
        }
        Loading()
    }
}

@Composable
private fun ShopContent(
    d: ShopDetail,
    category: String,
    setCategory: (String) -> Unit,
    qtyOf: (String) -> Int,
    onAdd: (MenuItem) -> Unit,
    onRemove: (MenuItem) -> Unit,
    isFav: (String) -> Boolean,
    onFav: (MenuItem) -> Unit,
) {
    val c = K.colors
    val shop = d.shop
    val items = remember(d, category) { d.items.filter { category == "all" || it.categoryId == category } }
    LazyColumn(
        Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 100.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        item { RemoteImage(shop.imageUrl, Modifier.fillMaxWidth().height(210.dp).clip(RoundedCornerShape(24.dp)), full = true) }
        item {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(shop.name, style = KType.title2, color = c.ink)
                if (shop.description.isNotEmpty()) Text(shop.description, style = KType.subheadline, color = c.muted)
                LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (shop.rating != null) item {
                        InfoChip(Icons.Filled.Star, String.format(Locale.US, "%.1f", shop.rating) + if ((shop.ratingCount ?: 0) > 0) " (${shop.ratingCount})" else "", ChipTone.Warn)
                    }
                    item {
                        InfoChip(
                            Icons.Outlined.AccessTime,
                            if (!shop.isOpen) "ปิดอยู่" else Queue.text(shop.queueCount),
                            if (shop.isOpen) ChipTone.Ok else ChipTone.Neutral,
                        )
                    }
                    if (shop.methods.pickup) item { InfoChip(Icons.Outlined.ShoppingBag, "รับที่ร้าน") }
                    if (shop.methods.delivery) item { InfoChip(Icons.Outlined.DeliveryDining, "ร้านส่ง", ChipTone.Brand) }
                    if (shop.methods.dinein) item { InfoChip(Icons.Outlined.Restaurant, "กินที่ร้าน") }
                }
                ShopStatusExtras(shop)
                val t = shop.delivery?.text
                if (shop.methods.delivery && !t.isNullOrEmpty()) Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Outlined.Inventory2, null, tint = c.muted, modifier = Modifier.size(15.dp))
                    Text(t, style = KType.footnote, color = c.muted)
                }
            }
        }
        val promos = d.promos.orEmpty()
        if (promos.isNotEmpty()) item {
            LazyRow(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                items(promos, key = { it.id }) { p ->
                    Column(
                        Modifier.width(230.dp).clip(RoundedCornerShape(16.dp)).background(c.surface).padding(12.dp).alpha(if (p.available == false) 0.5f else 1f),
                        verticalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Filled.LocalOffer, null, tint = c.brand, modifier = Modifier.size(15.dp))
                            Text(p.name, style = KType.subheadline.semibold(), color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                        if (p.text != null) Text(p.text, style = KType.footnote, color = c.ink, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    }
                }
            }
        }
        if (!shop.isOpen && shop.closure?.now != true) item { NoteBox("ร้านปิดอยู่ ดูเมนูได้ แต่ยังสั่งไม่ได้", Tone.Warn) }
        item {
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                item { Chip("ทั้งหมด", category == "all") { setCategory("all") } }
                items(d.categories, key = { it.id }) { cat -> Chip(cat.name, category == cat.id) { setCategory(cat.id) } }
            }
        }
        items(items, key = { it.id }, contentType = { "menu" }) { item ->
            MenuRow(item, d.deals?.get(item.id), qtyOf(item.id), shop.isOpen && item.isAvailable, { onAdd(item) }, { onRemove(item) }, isFav(item.id), { onFav(item) })
        }
        shop.hours?.let { h -> if (h.auto) item(key = "hours") { HoursTable(h) } }
        if (shop.lat != null && shop.lng != null) item(key = "map") {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("ที่ตั้งร้าน", style = KType.headline, color = K.colors.ink)
                PlaceMap(MapPoint.of(shop.lat, shop.lng))
            }
        }
        if ((shop.ratingCount ?: 0) > 0) item(key = "reviews") { ReviewsSection(shop.id, shop.ratingCount ?: 0) }
    }
}

/** แถวเมนู: รูป ชื่อ ราคา ปุ่ม - จำนวน + */
@Composable
private fun MenuRow(item: MenuItem, deal: Deal?, qty: Int, enabled: Boolean, onAdd: () -> Unit, onRemove: () -> Unit, fav: Boolean, onFav: () -> Unit) {
    val c = K.colors
    Card(Modifier.alpha(if (item.isAvailable) 1f else 0.55f)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            if (item.imageUrl != null) RemoteImage(item.imageUrl, Modifier.size(84.dp).clip(RoundedCornerShape(14.dp)))
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Row(verticalAlignment = Alignment.Top, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(item.name, style = KType.headline, color = c.ink, maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                    HeartIcon(
                        fav, if (fav) "เอา ${item.name} ออกจากเมนูโปรด" else "เก็บ ${item.name} เป็นเมนูโปรด",
                        modifier = Modifier.size(32.dp).clip(CircleShape).clickable(onClick = onFav).padding(6.dp),
                    )
                }
                if (!item.description.isNullOrEmpty()) Text(item.description, style = KType.footnote, color = c.muted, maxLines = 2, overflow = TextOverflow.Ellipsis)
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                    if (deal != null && deal.kind == "item" && deal.saving > 0) {
                        Text(baht(item.price - deal.saving), style = KType.headline, color = c.ink)
                        Text(baht(item.price), style = KType.footnote.copy(textDecoration = TextDecoration.LineThrough), color = c.muted)
                    } else {
                        Text(baht(item.price), style = KType.headline, color = c.ink)
                    }
                    if (deal?.kind == "bogo") Tag("ซื้อ 1 แถม 1")
                    if (item.hasOptions) Text("มีตัวเลือก", style = KType.caption, color = c.muted)
                }
                if (!item.isAvailable) Text("หมดแล้ว", style = KType.footnote.semibold(), color = c.bad)
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                if (qty > 0 && !item.hasOptions) {
                    RoundIcon(Icons.Filled.Remove, "ลด ${item.name}", c.fill, c.ink, enabled, onRemove)
                    Text("$qty", style = KType.headline, color = c.ink)
                } else if (qty > 0) {
                    Text("$qty", style = KType.headline, color = c.ink)
                }
                RoundIcon(Icons.Filled.Add, "เพิ่ม ${item.name}", if (enabled) c.ink else c.muted.copy(alpha = 0.5f), if (enabled) c.onInk else Color.White, enabled, onAdd)
            }
        }
    }
}

@Composable
fun RoundIcon(icon: androidx.compose.ui.graphics.vector.ImageVector, label: String, bg: Color, fg: Color, enabled: Boolean, onClick: () -> Unit) {
    Box(
        Modifier.size(34.dp).clip(CircleShape).background(bg).clickable(enabled = enabled, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) { Icon(icon, label, tint = fg, modifier = Modifier.size(20.dp)) }
}

/** เลือกตัวเลือกเมนู (บังคับ/สูงสุด) + หมายเหตุ + จำนวน · favorite = เก็บเมนูโปรดจากแผ่นนี้ (จอกว้าง · มือถือมีหัวใจที่แถวเมนู) */
@Composable
private fun ItemSheet(item: MenuItem, favorite: Boolean?, onFavorite: () -> Unit, onAdd: (List<String>, String, Int) -> Unit) {
    val c = K.colors
    val haptic = LocalHapticFeedback.current
    var picked by remember { mutableStateOf(setOf<String>()) }
    var note by remember { mutableStateOf("") }
    var qty by remember { mutableIntStateOf(1) }
    val groups = item.options.orEmpty()
    val extra = groups.flatMap { g -> g.choices.filter { "${g.id}:${it.id}" in picked } }.sumOf { it.price }
    val missing = groups.firstOrNull { g -> g.choices.count { "${g.id}:${it.id}" in picked } < g.min }

    fun toggle(g: OptGroup, key: String) {
        haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
        if (key in picked) { picked = picked - key; return }
        val inGroup = picked.filter { it.startsWith("${g.id}:") }
        picked = when {
            g.max == 1 -> picked - inGroup.toSet() + key
            inGroup.size >= g.max -> picked
            else -> picked + key
        }
    }

    Column(Modifier.fillMaxWidth().imePadding()) {
        Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()).padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                RemoteImage(item.imageUrl, Modifier.size(72.dp).clip(RoundedCornerShape(10.dp)))
                Column(Modifier.weight(1f)) {
                    Text(item.name, style = KType.headline, color = c.ink)
                    Text(baht(item.price), style = KType.body, color = c.ink)
                }
                if (favorite != null) IconButton(onClick = onFavorite) { HeartIcon(favorite, if (favorite) "เอา ${item.name} ออกจากเมนูโปรด" else "เก็บ ${item.name} เป็นเมนูโปรด") }
            }
            groups.forEach { g ->
                Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(c.surface).padding(vertical = 6.dp)) {
                    Text(g.name, style = KType.headline, color = c.ink, modifier = Modifier.padding(horizontal = 14.dp, vertical = 6.dp))
                    g.choices.forEach { ch ->
                        val key = "${g.id}:${ch.id}"
                        val on = key in picked
                        val sold = ch.soldOut == true
                        Row(
                            Modifier.fillMaxWidth().clickable(enabled = !sold) { toggle(g, key) }.padding(horizontal = 14.dp, vertical = 10.dp).alpha(if (sold) 0.5f else 1f),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            Icon(
                                if (g.max == 1) (if (on) Icons.Filled.RadioButtonChecked else Icons.Filled.RadioButtonUnchecked) else (if (on) Icons.Filled.CheckBox else Icons.Filled.CheckBoxOutlineBlank),
                                null, tint = c.brand,
                            )
                            Text(ch.name, style = KType.body, color = c.ink, modifier = Modifier.weight(1f))
                            if (sold) Text("หมด", style = KType.body, color = c.bad) else if (ch.price > 0) Text("+${baht(ch.price)}", style = KType.body, color = c.muted)
                        }
                    }
                    Text(
                        if (g.min > 0) (if (g.max > 1) "เลือก ${g.min}–${g.max} อย่าง" else "บังคับเลือก 1 อย่าง") else "ไม่บังคับ · เลือกได้ถึง ${g.max} อย่าง",
                        style = KType.footnote, color = c.muted, modifier = Modifier.padding(horizontal = 14.dp, vertical = 4.dp),
                    )
                }
            }
            Field(note, { note = it }, "หมายเหตุถึงร้าน เช่น ไม่ใส่ผัก")
            Row(
                Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(c.surface).padding(horizontal = 14.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Text("จำนวน $qty", style = KType.body, color = c.ink, modifier = Modifier.weight(1f))
                RoundIcon(Icons.Filled.Remove, "ลดจำนวน", c.fill, c.ink, qty > 1) { qty--; haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove) }
                RoundIcon(Icons.Filled.Add, "เพิ่มจำนวน", c.fill, c.ink, qty < 50) { qty++; haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove) }
            }
            Spacer(Modifier.height(4.dp))
        }
        PrimaryButton(
            missing?.let { "เลือก${it.name}ก่อน" } ?: "ใส่ตะกร้า",
            { onAdd(picked.toList(), note, qty) },
            Modifier.padding(16.dp).navigationBarsPadding(),
            orange = true,
            enabled = missing == null && item.isAvailable,
            price = ((item.price + extra) * qty).takeIf { missing == null },
        )
    }
}

/** แถบที่เลื่อนขึ้นจากล่างเมื่อ visible */
@Composable
private fun BottomSlide(visible: Boolean, modifier: Modifier, content: @Composable () -> Unit) {
    AnimatedVisibility(
        visible = visible,
        modifier = modifier,
        enter = slideInVertically(tween(350, easing = Motion.Out)) { it } + fadeIn(tween(Motion.OPEN)),
        exit = slideOutVertically(tween(Motion.OPEN, easing = Motion.Out)) { it } + fadeOut(tween(Motion.OPEN)),
    ) { content() }
}
