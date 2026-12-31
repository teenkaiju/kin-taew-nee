package com.kintaewnee.customer.ui.screens

import android.content.Intent
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.Chat
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.LocalOffer
import androidx.compose.material.icons.outlined.AccessTime
import androidx.compose.material.icons.outlined.DeliveryDining
import androidx.compose.material.icons.outlined.FavoriteBorder
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import com.kintaewnee.customer.AppState
import com.kintaewnee.customer.Config
import com.kintaewnee.customer.api.Deal
import com.kintaewnee.customer.api.MenuItem
import com.kintaewnee.customer.api.ShopDetail
import com.kintaewnee.customer.ui.LocalNav
import com.kintaewnee.customer.ui.Routes
import com.kintaewnee.customer.ui.baht
import com.kintaewnee.customer.ui.components.Chip
import com.kintaewnee.customer.ui.components.ChipTone
import com.kintaewnee.customer.ui.components.EDGE
import com.kintaewnee.customer.ui.components.ErrorBanner
import com.kintaewnee.customer.ui.components.GAP
import com.kintaewnee.customer.ui.components.LocalScreen
import com.kintaewnee.customer.ui.components.MapPoint
import com.kintaewnee.customer.ui.components.Mark
import com.kintaewnee.customer.ui.components.NoteBox
import com.kintaewnee.customer.ui.components.PageHeader
import com.kintaewnee.customer.ui.components.PlaceMap
import com.kintaewnee.customer.ui.components.RemoteImage
import com.kintaewnee.customer.ui.components.RoundButton
import com.kintaewnee.customer.ui.components.SearchInput
import com.kintaewnee.customer.ui.components.SecondaryButton
import com.kintaewnee.customer.ui.components.T
import com.kintaewnee.customer.ui.components.Tag
import com.kintaewnee.customer.ui.components.Tone
import com.kintaewnee.customer.ui.components.W5
import com.kintaewnee.customer.ui.components.W6
import com.kintaewnee.customer.ui.components.W7
import com.kintaewnee.customer.ui.components.b
import com.kintaewnee.customer.ui.components.box
import com.kintaewnee.customer.ui.components.hair
import com.kintaewnee.customer.ui.components.panel
import com.kintaewnee.customer.ui.nowSec
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType
import java.util.Locale
import com.kintaewnee.customer.api.Queue

// หน้าร้านบนจอกว้าง (แบบ C2-Shop / C2-ShopP): หมวด | เมนู | ตะกร้าและการสั่ง · คู่กับ ios/KinTaewNee/Views/ShopView.swift

@Composable
fun WideShop(
    d: ShopDetail, error: String?, category: String, setCategory: (String) -> Unit, fav: Boolean, favMenus: Set<String>,
    onFav: () -> Unit, onAdd: (MenuItem) -> Unit, onOpen: (MenuItem) -> Unit, onBlock: (() -> Unit)?,
) {
    val c = K.colors
    val ctx = LocalContext.current
    val screen = LocalScreen.current
    val shop = d.shop
    var find by remember { mutableStateOf("") }
    var finding by remember { mutableStateOf(false) }
    var info by remember { mutableStateOf(false) }
    Column(Modifier.fillMaxSize().background(c.bgSoft)) {
        PageHeader(shop.name, chips = {
            if (shop.rating != null) Mark(
                String.format(Locale.US, "%.1f", shop.rating) + if ((shop.ratingCount ?: 0) > 0) " จาก ${shop.ratingCount} รีวิว" else "",
                ChipTone.Warn, 14, modifier = Modifier.clickable(onClickLabel = "ข้อมูลร้านและรีวิว") { info = true },
            )
            Mark(
                if (!shop.isOpen) "ปิดอยู่" else Queue.text(shop.queueCount),
                ChipTone.Ok, 14, Icons.Outlined.AccessTime, bad = !shop.isOpen,
            )
            val slot = shop.hours?.takeIf { it.auto && shop.isOpen }?.let { currentSlot(it, nowSec()) }
            if (screen.roomy && slot != null) Mark("เปิดถึง ${fmtMinute(slot[1] % 1440)}", size = 14)
        }) {
            if (finding) {
                val focus = remember { FocusRequester() }
                LaunchedEffect(Unit) { runCatching { focus.requestFocus() } }
                Row(Modifier.size(230.dp, 48.dp).box(c.surface, 24.dp, hair).padding(start = 16.dp, end = 2.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
                    Icon(Icons.Outlined.Search, null, tint = c.muted, modifier = Modifier.size(20.dp))
                    SearchInput(find, { find = it }, "ค้นหาในร้าน", Modifier.weight(1f).focusRequester(focus))
                    Box(Modifier.size(44.dp).clip(CircleShape).clickable { find = ""; finding = false }, Alignment.Center) { Icon(Icons.Filled.Close, "ปิดการค้นหา", tint = c.muted, modifier = Modifier.size(20.dp)) }
                }
            } else RoundButton(Icons.Outlined.Search, "ค้นหาในร้าน") { finding = true }
            val nav = LocalNav.current
            RoundButton(Icons.AutoMirrored.Outlined.Chat, "ถามร้าน") { nav.navigate(Routes.ask(shop.id)) }
            RoundButton(Icons.Outlined.Share, "แชร์ร้าน") {
                val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, "${Config.SITE_ORIGIN}/s/${shop.id}")
                runCatching { ctx.startActivity(Intent.createChooser(send, shop.name)) }
            }
            RoundButton(if (fav) Icons.Filled.Favorite else Icons.Outlined.FavoriteBorder, if (fav) "เอาออกจากร้านโปรด" else "เก็บเป็นร้านโปรด", tint = if (fav) c.brand else c.ink, onClick = onFav)
        }
        Row(Modifier.weight(1f).padding(horizontal = EDGE).imePadding().navigationBarsPadding(), Arrangement.spacedBy(GAP)) {
            if (screen.roomy) Side(d, category, setCategory, Modifier.width(168.dp).fillMaxHeight()) { info = true }
            Menu(d, error, category, setCategory, find, favMenus, onAdd, onOpen, Modifier.weight(1f).fillMaxHeight()) { info = true }
            Box(Modifier.width(if (screen.roomy) 370.dp else minOf(364.dp, screen.pane * 0.46f)).fillMaxHeight().panel()) { CheckoutScreen(shop.id, panel = true) }
        }
    }
    if (info) InfoSheet(d, onBlock) { info = false }
}

/** ซ้าย: รูปร้าน หมวด ข้อมูลร้าน */
@Composable
private fun Side(d: ShopDetail, category: String, setCategory: (String) -> Unit, modifier: Modifier, onInfo: () -> Unit) {
    val c = K.colors
    val m = d.shop.methods
    Column(modifier.padding(bottom = 12.dp), Arrangement.spacedBy(10.dp)) {
        RemoteImage(d.shop.imageUrl, Modifier.fillMaxWidth().height(126.dp).clip(RoundedCornerShape(18.dp)), full = true)
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()), Arrangement.spacedBy(4.dp)) {
            CategoryRow("ทั้งหมด", d.items.size, category == "all") { setCategory("all") }
            d.categories.forEach { x -> CategoryRow(x.name, d.items.count { it.categoryId == x.id }, category == x.id) { setCategory(x.id) } }
        }
        Column(Modifier.fillMaxWidth().box(c.surface, 16.dp, hair).clickable(onClick = onInfo).padding(12.dp), Arrangement.spacedBy(4.dp)) {
            val t = d.shop.delivery?.text
            if (m.delivery && !t.isNullOrEmpty()) T(t, b(14, W6))
            val ways = listOfNotNull("รับที่ร้าน".takeIf { m.pickup }, "กินที่ร้าน".takeIf { m.dinein })
            if (ways.isNotEmpty()) T(ways.joinToString(" และ ") + "ได้", b(13), c.muted)
            T("ดูข้อมูลร้านและรีวิว", b(13, W6), c.brandDark)
        }
    }
}

@Composable
private fun CategoryRow(name: String, count: Int, on: Boolean, onClick: () -> Unit) {
    val c = K.colors
    val fg = if (on) c.onInk else c.ink
    Row(
        Modifier.fillMaxWidth().heightIn(min = 52.dp).box(if (on) c.ink else Color.Transparent, 14.dp).selectable(on, role = Role.Tab, onClick = onClick).padding(horizontal = 14.dp, vertical = 6.dp),
        Arrangement.spacedBy(4.dp), Alignment.CenterVertically,
    ) {
        T(name, b(15, W6), fg, Modifier.weight(1f), 2)
        T("$count", b(14, W5), fg)
    }
}

/** กลาง: เมนู · แตะ + ใส่ตะกร้า แตะชื่อเลือกตัวเลือกและหมายเหตุ */
@Composable
private fun Menu(
    d: ShopDetail, error: String?, category: String, setCategory: (String) -> Unit, find: String, favMenus: Set<String>,
    onAdd: (MenuItem) -> Unit, onOpen: (MenuItem) -> Unit, modifier: Modifier, onInfo: () -> Unit,
) {
    val c = K.colors
    val screen = LocalScreen.current
    val shop = d.shop
    val carts by AppState.cart.carts.collectAsState()
    val lines = carts[shop.id].orEmpty()
    val word = find.trim().lowercase()
    val list = remember(d, category, word) {
        d.items.filter { if (word.isEmpty()) category == "all" || it.categoryId == category else it.name.lowercase().contains(word) || it.description.orEmpty().lowercase().contains(word) }
    }
    val full: androidx.compose.foundation.lazy.grid.LazyGridItemSpanScope.() -> GridItemSpan = { GridItemSpan(maxLineSpan) }
    LazyVerticalGrid(GridCells.Adaptive(250.dp), modifier, contentPadding = PaddingValues(bottom = 32.dp), verticalArrangement = Arrangement.spacedBy(8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        if (!screen.roomy) {
            item("photo", full) { RemoteImage(shop.imageUrl, Modifier.fillMaxWidth().height(150.dp).clip(RoundedCornerShape(18.dp)).clickable(onClickLabel = "ข้อมูลร้านและรีวิว", onClick = onInfo), full = true) }
            item("cats", full) {
                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    item { Chip("ทั้งหมด", category == "all") { setCategory("all") } }
                    items(d.categories, key = { it.id }) { x -> Chip(x.name, category == x.id) { setCategory(x.id) } }
                }
            }
        }
        shop.closure?.let { item("closure", full) { ClosureBox(it) } }
        if (shop.closure?.now != true) shop.closurePart?.let { item("closure-part", full) { PartClosureBox(it) } }
        if (!shop.isOpen && shop.closure?.now != true) item("closed", full) { NoteBox(openLine(shop) + " ดูเมนูได้ แต่ยังสั่งไม่ได้", Tone.Warn) }
        if (error != null) item("error", full) { ErrorBanner(error) }
        val promos = d.promos.orEmpty()
        if (promos.isNotEmpty()) item("promos", full) {
            LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                items(promos, key = { it.id }) { p -> Mark(listOfNotNull(p.name, p.text).joinToString(" "), ChipTone.Brand, 13, Icons.Filled.LocalOffer, modifier = Modifier.alpha(if (p.available == false) 0.5f else 1f)) }
            }
        }
        items(list, key = { it.id }, contentType = { "menu" }) { x ->
            MenuCell(x, d.deals?.get(x.id), lines.filter { it.itemId == x.id }.sumOf { it.qty }, shop.isOpen, x.id in favMenus, { onAdd(x) }) { onOpen(x) }
        }
        if (list.isEmpty()) item("none", full) { T("ไม่เจอเมนูนี้ในร้าน", KType.subheadline, c.muted, Modifier.fillMaxWidth().padding(vertical = 40.dp), align = TextAlign.Center) }
    }
}

/** การ์ดเมนู: + ใส่ตะกร้า · อยู่ในตะกร้าแล้วขึ้นกรอบส้มและจำนวน */
@Composable
private fun MenuCell(x: MenuItem, deal: Deal?, qty: Int, open: Boolean, favorite: Boolean, onAdd: () -> Unit, onOpen: () -> Unit) {
    val c = K.colors
    val ok = x.isAvailable
    val fg = if (ok) c.ink else c.muted
    Row(Modifier.fillMaxWidth().heightIn(min = 80.dp).box(c.surface, 16.dp, if (qty > 0) c.brand else hair, if (qty > 0) 2.dp else 1.dp), verticalAlignment = Alignment.CenterVertically) {
        Row(
            Modifier.weight(1f).heightIn(min = 80.dp).clickable(ok && open, onClickLabel = "เลือกตัวเลือก หมายเหตุ และจำนวน", onClick = onOpen).padding(start = if (x.imageUrl == null) 14.dp else 8.dp, top = 6.dp, bottom = 6.dp),
            Arrangement.spacedBy(10.dp), Alignment.CenterVertically,
        ) {
            if (x.imageUrl != null) RemoteImage(x.imageUrl, Modifier.size(64.dp).clip(RoundedCornerShape(12.dp)))
            Column(Modifier.weight(1f)) {
                Row(horizontalArrangement = Arrangement.spacedBy(5.dp), verticalAlignment = Alignment.CenterVertically) {
                    T(x.name, b(16, W6), fg, Modifier.weight(1f, fill = false), 2)
                    if (favorite) Icon(Icons.Filled.Favorite, "เมนูโปรด", tint = c.brand, modifier = Modifier.size(13.dp))
                }
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                    if (deal != null && deal.kind == "item" && deal.saving > 0) {
                        T(baht(x.price - deal.saving), b(15, W7), fg)
                        T(baht(x.price), b(13).copy(textDecoration = TextDecoration.LineThrough), c.muted)
                    } else T(baht(x.price), b(15, W7), fg)
                    if (deal?.kind == "bogo") Tag("ซื้อ 1 แถม 1")
                }
            }
        }
        Box(Modifier.padding(horizontal = 10.dp)) {
            if (!ok) Mark("หมด", bad = true)
            else Box(
                Modifier.size(44.dp).clip(CircleShape).background(if (qty > 0) c.brand else if (open) c.ink else c.muted.copy(alpha = 0.5f)).clickable(open, onClick = onAdd)
                    .semantics { contentDescription = "เพิ่ม ${x.name}" + if (qty > 0) " มี $qty ในตะกร้า" else "" },
                Alignment.Center,
            ) { if (qty > 0) T("$qty", b(16, W7), Color.White) else Icon(Icons.Filled.Add, null, tint = c.onInk, modifier = Modifier.size(22.dp)) }
        }
    }
}

/** ข้อมูลร้าน: คำแนะนำร้าน เวลาเปิด ที่ตั้ง รีวิว */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun InfoSheet(d: ShopDetail, onBlock: (() -> Unit)?, onClose: () -> Unit) {
    val c = K.colors
    val shop = d.shop
    ModalBottomSheet(onClose, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = c.bgSoft) {
        Column(Modifier.verticalScroll(rememberScrollState()).padding(start = 16.dp, end = 16.dp, bottom = 32.dp), Arrangement.spacedBy(14.dp)) {
            T(shop.name, KType.title3)
            if (shop.description.isNotEmpty()) T(shop.description, KType.subheadline, c.muted)
            ShopStatusExtras(shop)
            val t = shop.delivery?.text
            if (shop.methods.delivery && !t.isNullOrEmpty()) Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Outlined.DeliveryDining, null, tint = c.ink, modifier = Modifier.size(20.dp))
                T(t, KType.subheadline)
            }
            if (shop.lat != null && shop.lng != null) PlaceMap(MapPoint.of(shop.lat, shop.lng))
            shop.hours?.let { if (it.auto) HoursTable(it) }
            if ((shop.ratingCount ?: 0) > 0) ReviewsSection(shop.id, shop.ratingCount ?: 0)
            if (onBlock != null) SecondaryButton("บล็อกร้านนี้", { onClose(); onBlock() }, danger = true)
        }
    }
}
