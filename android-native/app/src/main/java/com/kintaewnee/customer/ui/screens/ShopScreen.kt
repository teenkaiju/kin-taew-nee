package com.kintaewnee.customer.ui.screens

import com.kintaewnee.customer.ui.components.PhoneSheet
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
import androidx.compose.foundation.layout.fillMaxHeight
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
import androidx.compose.material3.HorizontalDivider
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
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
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
import com.kintaewnee.customer.ui.components.ErrorBanner
import com.kintaewnee.customer.ui.components.Field
import com.kintaewnee.customer.ui.components.InfoChip
import com.kintaewnee.customer.ui.components.Loading
import com.kintaewnee.customer.ui.components.LocalScreen
import com.kintaewnee.customer.ui.components.NoteBox
import com.kintaewnee.customer.ui.components.PaneLine
import com.kintaewnee.customer.ui.components.PrimaryButton
import com.kintaewnee.customer.ui.components.RemoteImage
import com.kintaewnee.customer.ui.components.Tag
import com.kintaewnee.customer.ui.components.Tone
import com.kintaewnee.customer.ui.components.TopBar
import com.kintaewnee.customer.ui.components.grid
import com.kintaewnee.customer.ui.components.rememberColumns
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType
import com.kintaewnee.customer.ui.theme.bold
import com.kintaewnee.customer.ui.theme.semibold
import kotlinx.coroutines.launch
import java.util.Locale

/** หน้าร้าน: รูป ชื่อ คะแนน คิว วิธีรับ โปร · หมวดเมนู · เมนู (+ ตัวเลือก) · แถบตะกร้าด้านล่าง */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ShopScreen(shopId: String) {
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
    var confirmBlock by remember { mutableStateOf(false) }
    val count = carts[shopId].orEmpty().sumOf { it.qty }
    val total = carts[shopId].orEmpty().sumOf { it.qty * it.unitPrice }
    val fav = shopId in favIds
    // จอกว้าง: ตะกร้าอยู่ข้างเมนูตลอด แทนแถบด้านล่าง
    val screen = LocalScreen.current
    val beside = screen.wide && screen.pane >= 700.dp
    val cartWidth = if (screen.pane < 900.dp) 280.dp else 340.dp

    LaunchedEffect(shopId) {
        Funnel.track("view_shop")
        try { data = Api.fetch<ShopDetail>("/shops/$shopId") } catch (e: Exception) { error = e.message }
    }
    LaunchedEffect(me?.user?.id) { if (me?.user != null) AppState.favorites.loadMenus() }

    fun favItem(item: MenuItem) {
        if (me?.user != null) { haptic.performHapticFeedback(HapticFeedbackType.LongPress); AppState.favorites.toggleMenu(item.id) } else nav.navigate(Routes.LOGIN)
    }
    val phone = !screen.wide
    val shown = data
    if (phone && shown != null) PhoneShop(
        shown, shopId, category, { category = it; haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove) },
        carts[shopId].orEmpty().let { lines -> { id: String -> lines.filter { it.itemId == id }.sumOf { it.qty } } }, count, total, fav, me?.user != null,
        onFav = { if (me?.user != null) { haptic.performHapticFeedback(HapticFeedbackType.LongPress); AppState.favorites.toggle(shopId) } else nav.navigate(Routes.LOGIN) },
        onOpen = { picking = it }, onAdd = { cart.add(shopId, it); haptic.performHapticFeedback(HapticFeedbackType.LongPress) }, onBlock = { confirmBlock = true },
    ) else Column(Modifier.fillMaxSize().background(c.bgSoft)) {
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
        Row(Modifier.weight(1f)) {
            Box(Modifier.weight(1f)) {
                val d = data
                when {
                    d != null -> ShopContent(d, if (beside) screen.pane - cartWidth else screen.pane, category, { category = it; haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove) }, carts[shopId].orEmpty().let { lines -> { id: String -> lines.filter { it.itemId == id }.sumOf { it.qty } } }, onAdd = { item ->
                        if (item.hasOptions) picking = item else { cart.add(shopId, item); haptic.performHapticFeedback(HapticFeedbackType.LongPress) }
                    }, onRemove = { item -> cart.removeOne(shopId, item.id); haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove) },
                        isFav = { it in favMenus },
                        onFav = { item ->
                            if (me?.user != null) { haptic.performHapticFeedback(HapticFeedbackType.LongPress); AppState.favorites.toggleMenu(item.id) } else nav.navigate(Routes.LOGIN)
                        })
                    error != null -> ErrorBanner(error, Modifier.padding(16.dp))
                    else -> Opening(shopId)
                }
                BottomSlide(count > 0 && !beside, Modifier.align(Alignment.BottomCenter)) {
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
            val shop = data?.shop
            if (beside && shop != null) {
                PaneLine()
                CartPanel(shopId, shop.isOpen, Modifier.width(cartWidth).fillMaxHeight())
            }
        }
    }

    if (phone) picking?.let { item ->
        PhoneSheet({ picking = null }) { close ->
            PhoneItemSheet(item, data?.shop?.cuisine, data?.shop?.isOpen == true, item.id in favMenus, { favItem(item) }, close) { choices, note, qty ->
                cart.add(shopId, item, choices, note, qty)
                haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                close()
            }
        }
    } else picking?.let { item ->
        val sheet = rememberModalBottomSheetState(skipPartiallyExpanded = true)
        ModalBottomSheet({ picking = null }, sheetState = sheet, containerColor = c.bgSoft) {
            ItemSheet(item) { choices, note, qty ->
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
private fun Opening(shopId: String) {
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
    width: Dp,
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
    val columns = rememberColumns(min = 300.dp, width = width)
    val sideHero = LocalScreen.current.wide && LocalScreen.current.pane >= 900.dp
    val items = remember(d, category) { d.items.filter { category == "all" || it.categoryId == category } }
    LazyColumn(
        Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 100.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        if (sideHero) item {
            Row(horizontalArrangement = Arrangement.spacedBy(20.dp)) {
                RemoteImage(shop.imageUrl, Modifier.width(minOf(380.dp, width * 0.45f)).height(210.dp).clip(RoundedCornerShape(24.dp)), full = true)
                Box(Modifier.weight(1f)) { ShopInfo(d) }
            }
        } else {
            item { RemoteImage(shop.imageUrl, Modifier.fillMaxWidth().height(210.dp).clip(RoundedCornerShape(24.dp)), full = true) }
            item { ShopInfo(d) }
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
        grid(items, columns, { it.id }, "menu", gap = 14.dp) { item ->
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

/** ชื่อร้าน คำอธิบาย คะแนน คิว วิธีรับ */
@Composable
private fun ShopInfo(d: ShopDetail) {
    val c = K.colors
    val shop = d.shop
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
                    if (!shop.isOpen) "ปิดอยู่" else if (shop.queueCount > 0) "${shop.queueCount} คิว · ~${shop.waitMinutes} นาที" else "${shop.prepMinutes} นาที",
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

/** ตะกร้าข้างเมนูบนจอกว้าง: แก้จำนวนได้เลย ปุ่มไปจ่ายอยู่ด้านล่าง */
@Composable
private fun CartPanel(shopId: String, open: Boolean, modifier: Modifier) {
    val c = K.colors
    val nav = LocalNav.current
    val cart = AppState.cart
    val carts by cart.carts.collectAsState()
    val lines = carts[shopId].orEmpty()
    Column(modifier.background(c.surface)) {
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            Text("ตะกร้า", style = KType.title3, color = c.ink)
            if (lines.isEmpty()) Column(
                Modifier.fillMaxWidth().padding(vertical = 40.dp), Arrangement.spacedBy(10.dp), Alignment.CenterHorizontally,
            ) {
                Icon(Icons.Outlined.ShoppingBag, null, tint = c.muted, modifier = Modifier.size(30.dp))
                Text(if (open) "แตะ + ที่เมนูเพื่อใส่ตะกร้า" else "ร้านปิดอยู่ ยังสั่งไม่ได้", style = KType.subheadline, color = c.muted, textAlign = TextAlign.Center)
            }
            lines.forEach { l ->
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(l.name, style = KType.headline, color = c.ink)
                    if (l.choiceText.isNotEmpty()) Text(l.choiceText, style = KType.footnote, color = c.muted)
                    if (l.note.isNotEmpty()) Text("หมายเหตุ: ${l.note}", style = KType.footnote, color = c.muted)
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        Box(Modifier.weight(1f)) { SoftPrice(l.unitPrice * l.qty, KType.headline, c.ink) }
                        RoundIcon(Icons.Filled.Remove, "ลด ${l.name}", c.fill, c.ink, true) { cart.setQty(shopId, l.key, l.qty - 1) }
                        Text("${l.qty}", style = KType.headline, color = c.ink)
                        RoundIcon(Icons.Filled.Add, "เพิ่ม ${l.name}", c.fill, c.ink, l.qty < 50) { cart.setQty(shopId, l.key, l.qty + 1) }
                    }
                    HorizontalDivider(Modifier.padding(top = 8.dp), color = c.line)
                }
            }
        }
        if (lines.isNotEmpty()) PrimaryButton(
            "ไปจ่ายเงิน", { nav.navigate(Routes.checkout(shopId)) }, Modifier.navigationBarsPadding().padding(16.dp),
            orange = true, price = lines.sumOf { it.qty * it.unitPrice },
        )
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

/** เลือกตัวเลือกเมนู (บังคับ/สูงสุด) + หมายเหตุ + จำนวน */
@Composable
private fun ItemSheet(item: MenuItem, onAdd: (List<String>, String, Int) -> Unit) {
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
                Column {
                    Text(item.name, style = KType.headline, color = c.ink)
                    Text(baht(item.price), style = KType.body, color = c.ink)
                }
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
