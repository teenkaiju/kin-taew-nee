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
import androidx.compose.material.icons.automirrored.outlined.ArrowBackIos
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
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.layout.onSizeChanged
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
import androidx.compose.ui.unit.coerceAtLeast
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

// หน้าร้านบนมือถือ (M-Shop) และแผ่นเลือกเมนู (M-Item) · เหมือน iOS Views/PhoneShop.swift

@Composable
fun PhoneShop(
    d: ShopDetail, shopId: String, category: String, setCategory: (String) -> Unit, qtyOf: (String) -> Int, count: Int, total: Int, fav: Boolean, canBlock: Boolean,
    onFav: () -> Unit, onOpen: (MenuItem) -> Unit, onAdd: (MenuItem) -> Unit, onBlock: () -> Unit,
) {
    val c = K.colors
    val nav = LocalNav.current
    val ctx = LocalContext.current
    val shop = d.shop
    var codes by remember { mutableStateOf<List<PublicCode>>(emptyList()) }
    LaunchedEffect(shopId) { codes = runCatching { Api.get<CodesResponse>("/shops/$shopId/codes").codes }.getOrDefault(emptyList()) }
    val list = rememberLazyListState()
    val items = remember(d, category) { d.items.filter { category == "all" || it.categoryId == category } }
    // เลื่อนพ้นรูปร้านแล้ว: ขึ้นแถบชื่อร้านใต้ปุ่มกลับ
    val scrolled by remember { derivedStateOf { list.firstVisibleItemIndex > 0 || list.firstVisibleItemScrollOffset > 330 } }
    val bar by animateFloatAsState(if (scrolled) 1f else 0f, tween(200), label = "bar")
    val share = {
        val send = android.content.Intent(android.content.Intent.ACTION_SEND).setType("text/plain").putExtra(android.content.Intent.EXTRA_TEXT, com.kintaewnee.customer.Config.SITE_ORIGIN + "/s/$shopId")
        runCatching { ctx.startActivity(android.content.Intent.createChooser(send, "แชร์${shop.name}")) }
        Unit
    }
    // รีวิวและรายละเอียดร้านซ้อนอยู่บนหน้านี้ · จำไว้ว่าเปิดค้างอยู่ไหม (หมุนจอ สลับแอป)
    var panel by rememberSaveable { mutableStateOf("") }
    val rise = rememberRise()
    val reviews = remember(shopId, shop.ratingCount) { ShopReviews(shopId, shop.ratingCount ?: 0, shop.rating) }
    rise.onFull = { panel = "info" }
    rise.onClosed = { panel = "" }
    LaunchedEffect(Unit) { if (panel.isNotEmpty()) rise.show(if (panel == "info") 0f else REVIEW_REST) }
    StatusIcons(white = !scrolled && !(rise.open && rise.rest == 0f))
    Box(Modifier.fillMaxSize().background(c.surface)) {
      // ชั้นบนเปิดอยู่: โปรแกรมอ่านหน้าจออ่านแค่ชั้นบน
      Box(Modifier.fillMaxSize().then(if (rise.open) Modifier.clearAndSetSemantics {} else Modifier)) {
        LazyColumn(Modifier.fillMaxSize(), list, PaddingValues(bottom = if (count > 0) 110.dp else 40.dp)) {
            item(key = "hero") {
                Box(Modifier.height(214.dp)) {
                    RemoteImage(shop.imageUrl, Modifier.fillMaxSize(), full = true)
                    Box(Modifier.fillMaxWidth().height(110.dp).background(Brush.verticalGradient(listOf(Color.Black.copy(alpha = 0.45f), Color.Transparent))))
                    Box(Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(27.dp).offset(y = 1.dp).clip(RoundedCornerShape(topStart = 26.dp, topEnd = 26.dp)).background(c.surface))
                }
            }
            item(key = "info") { ShopHead(d, codes, { panel = "reviews"; rise.show(REVIEW_REST) }) { panel = "info"; rise.show(0f) } }
            if (d.items.isEmpty()) item(key = "none") { EmptyPinto("ร้านยังไม่ได้ลงเมนู") }
            else {
                item(key = "tabs") { CategoryTabs(listOf("all" to "ทั้งหมด") + d.categories.map { it.id to it.name }, category, setCategory) }
                if (items.isEmpty()) item(key = "none") { Text("ยังไม่มีเมนูในหมวดนี้", style = KType.callout, color = c.muted, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth().padding(32.dp)) }
                items(items, key = { it.id }, contentType = { "menu" }) { item ->
                    PhoneMenuRow(item, d.deals?.get(item.id), qtyOf(item.id), shop.isOpen, { onOpen(item) }) { if (item.hasOptions) onOpen(item) else onAdd(item) }
                    RowLine()
                }
            }
            item(key = "nav") { Spacer(Modifier.navigationBarsPadding()) }
        }
        // แถบบน
        Row(
            Modifier.fillMaxWidth().drawBehind { drawRect(c.surface.copy(alpha = bar)) }.statusBarsPadding().padding(horizontal = 10.dp, vertical = 2.dp),
            Arrangement.spacedBy(4.dp), Alignment.CenterVertically,
        ) {
            val lift = 2.dp * (1f - bar)
            HeroButton(lift, { nav.popBackStack() }) { Icon(Icons.AutoMirrored.Outlined.ArrowBackIos, "กลับ", Modifier.size(19.dp), tint = c.ink) }
            Text(shop.name, style = KType.headline.copy(fontSize = 17.sp), color = c.ink, textAlign = TextAlign.Center, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f).graphicsLayer { alpha = bar }.clearAndSetSemantics {})
            HeroButton(lift, { nav.navigate(Routes.ask(shopId)) }) { Icon(Icons.AutoMirrored.Outlined.Chat, "ถามร้าน", Modifier.size(20.dp), tint = c.ink) }
            HeroButton(lift, onFav) { HeartIcon(fav, if (fav) "เอาออกจากร้านโปรด" else "เก็บเป็นร้านโปรด", off = c.ink) }
            HeroButton(lift, share) { Icon(Icons.Outlined.Share, "แชร์ร้าน", Modifier.size(20.dp), tint = c.ink) }
        }
        // แถบตะกร้า
        AnimatedVisibility(
            count > 0, Modifier.align(Alignment.BottomCenter),
            enter = slideInVertically(slide()) { it } + fadeIn(tween(200)), exit = slideOutVertically(slide()) { it } + fadeOut(tween(200)),
        ) {
            Row(
                Modifier.navigationBarsPadding().padding(start = 14.dp, end = 14.dp, bottom = 8.dp).fillMaxWidth().pressable { nav.navigate(Routes.checkout(shopId)) }
                    .shadow(12.dp, CircleShape, spotColor = c.brandDeep.copy(alpha = 0.5f)).clip(CircleShape).background(c.brand).heightIn(min = 58.dp).padding(start = 14.dp, end = 20.dp),
                Arrangement.spacedBy(12.dp), Alignment.CenterVertically,
            ) {
                Box(Modifier.heightIn(min = 32.dp).widthIn(min = 32.dp).background(Color.White, CircleShape).padding(horizontal = 6.dp), Alignment.Center) { Text("$count", style = KType.headline.bold(), color = c.brand) }
                Text("ดูตะกร้า", style = KType.headline.bold().copy(fontSize = 17.sp), color = Color.White, modifier = Modifier.weight(1f))
                SoftPrice(total, KType.headline.bold().copy(fontSize = 18.sp), Color.White)
            }
        }
      }
        ShopPanel(rise, d, reviews, canBlock, share, onBlock)
    }
}

/** ปุ่มกลมขาวบนรูปร้าน แตะได้ 48 */
@Composable
private fun HeroButton(lift: Dp, onClick: () -> Unit, content: @Composable BoxScope.() -> Unit) =
    Box(Modifier.size(48.dp).pressable(onClick = onClick), Alignment.Center) { Box(Modifier.size(44.dp).shadow(lift, CircleShape).background(K.colors.surface, CircleShape), Alignment.Center, content = content) }

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ShopHead(d: ShopDetail, codes: List<PublicCode>, onReviews: () -> Unit, onDetails: () -> Unit) {
    val c = K.colors
    val shop = d.shop
    Column(Modifier.padding(bottom = 12.dp), Arrangement.spacedBy(12.dp)) {
        Column(Modifier.padding(horizontal = 16.dp), Arrangement.spacedBy(12.dp)) {
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                // ตัวอักษรใหญ่มาก: ปุ่มลงบรรทัดใต้ชื่อ ชื่อร้านจะได้ไม่ถูกบีบ
                val big = androidx.compose.ui.platform.LocalDensity.current.fontScale > 1.4f
                val more = @Composable {
                    Row(Modifier.heightIn(min = 48.dp).pressable(label = "ดูรายละเอียดร้าน", onClick = onDetails), verticalAlignment = Alignment.CenterVertically) {
                        Text("รายละเอียด", style = KType.callout.semibold(), color = c.brandDark)
                        Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, null, Modifier.size(20.dp), tint = c.brandDark)
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text(shop.name, style = KType.title2.copy(fontSize = 24.sp, lineHeight = 33.sp), color = c.ink, modifier = Modifier.weight(1f).padding(top = 8.dp).semantics { heading() })
                    if (!big) more()
                }
                if (big) more()
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Rating(shop, onReviews)
                    Text(if (shop.isOpen) "เปิดอยู่" else openLine(shop), style = KType.subheadline, color = if (shop.isOpen) c.muted else c.bad)
                    if (shop.isOpen) Text(Queue.text(shop.queueCount), style = KType.subheadline.semibold(), color = if (shop.queueCount > 0) c.warn else c.ok)
                }
                if (shop.description.isNotEmpty()) Text(shop.description, style = KType.subheadline, color = c.muted)
            }
            shop.closure?.let { ClosureBox(it) }
            if (shop.closure?.now != true) shop.closurePart?.let { PartClosureBox(it) }
            if (!shop.isOpen && shop.closure?.now != true) NoteBox("ร้านปิดอยู่ ดูเมนูได้ แต่ยังสั่งไม่ได้", Tone.Warn)
            val until = shop.busy?.deliveryPausedUntil
            if (shop.isOpen && shop.busy?.deliveryOffered == true && until != null) NoteBox("ร้านพักการส่งชั่วคราวถึง ${fmtMinute(bkkClock(until).second)} รับที่ร้านหรือกินที่ร้านได้ตามปกติ", Tone.Warn)
        }
        Deals(d.promos.orEmpty(), codes)
        Column(Modifier.padding(horizontal = 16.dp), Arrangement.spacedBy(10.dp)) {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(22.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Way(Icons.Outlined.ShoppingBag, "รับที่ร้าน", shop.methods.pickup)
                Way(Icons.Outlined.DeliveryDining, "ร้านส่ง", shop.methods.delivery)
                Way(Icons.Outlined.Restaurant, "กินที่ร้าน", shop.methods.dinein)
            }
            shop.delivery?.takeIf { shop.methods.delivery }?.short?.let { (fee, deal) ->
                Text(
                    androidx.compose.ui.text.buildAnnotatedString {
                        append(fee)
                        if (deal.isNotEmpty()) { append(" · "); pushStyle(androidx.compose.ui.text.SpanStyle(c.ink, fontWeight = FontWeight.SemiBold)); append(deal); pop() }
                    }, style = KType.subheadline, color = c.muted,
                )
            }
        }
    }
}

/** คะแนนและจำนวนรีวิว: แตะเปิดแผ่นรีวิว · ยังไม่มีรีวิว = "ใหม่" */
@Composable
private fun Rating(shop: ShopDetail.Shop, onOpen: () -> Unit) {
    val c = K.colors
    val n = shop.ratingCount ?: 0
    val words = shop.rating?.takeIf { n > 0 }?.let(::score) ?: "ใหม่"
    // กินที่เท่าความสูงบรรทัด (โตตามขนาดตัวอักษรของเครื่อง) ส่วนที่แตะได้ยังเต็ม 48
    val spare = with(androidx.compose.ui.platform.LocalDensity.current) { ((48.dp - 20.sp.toDp()) / 2).coerceAtLeast(0.dp) }
    Row(
        if (n > 0) Modifier.tuck(spare).heightIn(min = 48.dp).pressable(label = "ดูรีวิว", onClick = onOpen).semantics(mergeDescendants = true) { contentDescription = "คะแนน $words จาก $n รีวิว" } else Modifier,
        Arrangement.spacedBy(4.dp), Alignment.CenterVertically,
    ) {
        Icon(Icons.Filled.Star, null, Modifier.size(16.dp), tint = P.star)
        Text(words, style = KType.subheadline.bold(), color = c.ink, modifier = if (n > 0) Modifier.clearAndSetSemantics {} else Modifier)
        if (n > 0) {
            Text("$n รีวิว", style = KType.subheadline.copy(textDecoration = TextDecoration.Underline), color = c.ink, modifier = Modifier.clearAndSetSemantics {})
            Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, null, Modifier.size(16.dp), tint = c.ink)
        }
    }
}

/** วิธีรับ: แสดงครบ 3 อย่างเสมอ อันที่ร้านไม่มี = เทาขีดฆ่า */
@Composable
private fun Way(icon: ImageVector, name: String, has: Boolean) {
    val tint = if (has) K.colors.ink else K.colors.muted
    Row(Modifier.semantics(mergeDescendants = true) { if (!has) contentDescription = "ไม่มี$name" }, Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
        Icon(icon, null, Modifier.size(20.dp), tint = tint)
        Text(name, style = KType.subheadline.copy(textDecoration = if (has) null else TextDecoration.LineThrough), color = tint, modifier = if (has) Modifier else Modifier.clearAndSetSemantics {})
    }
}

/** โปรและโค้ดแถวเดียวเลื่อนข้าง ให้เห็นเมนูตั้งแต่จอแรก · แตะโค้ด = คัดลอก */
@Composable
private fun Deals(promos: List<PublicPromo>, codes: List<PublicCode>) {
    val live = promos.filter { it.available != false }
    if (live.isEmpty() && codes.isEmpty()) return
    val clip = androidx.compose.ui.platform.LocalClipboardManager.current
    val haptic = LocalHapticFeedback.current
    var copied by remember { mutableStateOf<String?>(null) }
    Row(Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = 16.dp), Arrangement.spacedBy(8.dp)) {
        live.forEach { p -> DealChip(p.name, p.text.orEmpty()) }
        codes.forEach { k ->
            DealChip(k.code, if (copied == k.code) "คัดลอกแล้ว" else k.description, Modifier.clickable(onClickLabel = "คัดลอกโค้ด", role = Role.Button) {
                clip.setText(androidx.compose.ui.text.AnnotatedString(k.code)); copied = k.code
                haptic.performHapticFeedback(HapticFeedbackType.LongPress)
            })
        }
    }
}

@Composable
private fun DealChip(title: String, sub: String, tap: Modifier = Modifier) {
    val c = K.colors
    Column(Modifier.widthIn(max = 210.dp).heightIn(min = 50.dp).clip(RoundedCornerShape(12.dp)).background(c.brandTint).then(tap).padding(horizontal = 12.dp, vertical = 7.dp).semantics(mergeDescendants = true) {}, Arrangement.Center) {
        Text(title, style = KType.subheadline.semibold(), color = c.brandDark, maxLines = 1, overflow = TextOverflow.Ellipsis)
        if (sub.isNotEmpty()) Text(sub, style = KType.caption, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

/** แท็บหมวดเมนู: เส้นส้มเลื่อนไปหาหมวดที่แตะ · หมวดเยอะเลื่อนข้างได้ */
@Composable
fun CategoryTabs(items: List<Pair<String, String>>, selected: String, onPick: (String) -> Unit) {
    val c = K.colors
    val density = androidx.compose.ui.platform.LocalDensity.current
    val at = items.indexOfFirst { it.first == selected }.coerceAtLeast(0)
    val widths = remember(items.size) { androidx.compose.runtime.mutableStateListOf<Dp>().apply { repeat(items.size) { add(0.dp) } } }
    val scroll = rememberScrollState()
    val x by animateDpAsState(widths.take(at).fold(0.dp) { a, b -> a + b }, slide(), label = "x")
    val w by animateDpAsState(widths.getOrElse(at) { 0.dp }, slide(), label = "w")
    LaunchedEffect(at, widths.toList()) { with(density) { scroll.animateScrollTo((widths.take(at).fold(0.dp) { a, b -> a + b } - 80.dp).roundToPx().coerceAtLeast(0)) } }
    Box(Modifier.fillMaxWidth()) {
        RowLine(Modifier.align(Alignment.BottomCenter), inset = 0.dp)
        Box(Modifier.horizontalScroll(scroll).padding(horizontal = 8.dp)) {
            Row {
                items.forEachIndexed { i, (id, name) ->
                    Box(
                        Modifier.onSizeChangedDp(density) { widths[i] = it }.height(44.dp).selectable(i == at, remember { MutableInteractionSource() }, null, role = Role.Tab) { onPick(id) }.padding(horizontal = 14.dp),
                        Alignment.Center,
                    ) { Text(name, style = KType.callout.semibold(), color = if (i == at) c.ink else c.muted, maxLines = 1) }
                }
            }
            Box(Modifier.align(Alignment.BottomStart).offset { IntOffset(x.roundToPx(), 0) }.width(w).height(3.dp).background(c.brand, CircleShape))
        }
    }
}

private fun Modifier.onSizeChangedDp(density: androidx.compose.ui.unit.Density, f: (Dp) -> Unit) = onSizeChanged { s -> f(with(density) { s.width.toDp() }) }

/** แถวเมนู: รูปซ้าย ชื่อ คำอธิบาย ราคา ปุ่ม + (ใส่แล้ว = วงส้มบอกจำนวน) · แตะแถว = ดูรายละเอียดและตัวเลือก */
@Composable
fun PhoneMenuRow(item: MenuItem, deal: Deal?, qty: Int, open: Boolean, onOpen: () -> Unit, onAdd: () -> Unit) {
    val c = K.colors
    val fg = if (item.isAvailable) c.ink else c.muted
    Row(Modifier.fillMaxWidth().clickable(onClickLabel = "ดูรายละเอียดและตัวเลือก", role = Role.Button, onClick = onOpen).heightIn(min = 84.dp).padding(start = 16.dp, end = 14.dp, top = 6.dp, bottom = 6.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
        if (item.imageUrl != null) Thumb(item.imageUrl, 72.dp, Modifier.alpha(if (item.isAvailable) 1f else 0.5f), 14.dp)
        else Box(Modifier.size(72.dp).clip(RoundedCornerShape(14.dp)).background(P.tile), Alignment.Center) { Icon(Icons.Outlined.Restaurant, null, Modifier.size(24.dp), tint = P.arrow) }
        Column(Modifier.weight(1f)) {
            Text(item.name, style = KType.headline, color = fg, maxLines = 2, overflow = TextOverflow.Ellipsis)
            if (!item.description.isNullOrBlank()) Text(item.description, style = KType.footnote, color = c.muted, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                val off = deal != null && deal.kind == "item" && deal.saving > 0
                Text(baht(item.price - if (off) deal!!.saving else 0), style = KType.callout.semibold(), color = fg)
                if (off) Text(baht(item.price), style = KType.footnote.copy(textDecoration = TextDecoration.LineThrough), color = c.muted)
                if (deal?.kind == "bogo") StatePill("ซื้อ 1 แถม 1", PillTone.Brand)
            }
        }
        if (!item.isAvailable) Text("หมด", style = KType.subheadline.semibold(), color = c.muted, modifier = Modifier.padding(end = 2.dp))
        else Box(Modifier.size(48.dp).pressable(open, onClick = onAdd).semantics { contentDescription = "เพิ่ม ${item.name}" + if (qty > 0) " ในตะกร้า $qty" else "" }, Alignment.Center) {
            Box(Modifier.size(44.dp).clip(CircleShape).background(if (qty > 0) c.brand else c.fill), Alignment.Center) {
                if (qty > 0) Text("$qty", style = KType.headline.bold(), color = Color.White, modifier = Modifier.clearAndSetSemantics {}) else Icon(Icons.Filled.Add, null, Modifier.size(22.dp), tint = if (open) c.ink else c.muted)
            }
        }
    }
}

// ---------------- แผ่นเลือกเมนู ----------------

/** คำที่สั่งร้านบ่อย ตามประเภทร้าน · แตะแล้วไปอยู่ในหมายเหตุถึงร้าน */
fun quickNotes(cuisine: String?) = when (cuisine) {
    "ชานม กาแฟ" -> listOf("หวานน้อย", "ไม่ใส่น้ำแข็ง", "แยกน้ำแข็ง")
    "ของหวาน" -> listOf("หวานน้อย", "แยกน้ำ")
    "ก๋วยเตี๋ยว" -> listOf("ไม่ใส่ผัก", "ไม่ใส่ถั่วงอก", "แยกน้ำ")
    else -> listOf("ไม่ใส่ผัก", "เผ็ดน้อย", "แยกน้ำจิ้ม")
}

/** รูป ชื่อ ตัวเลือก ข้อความด่วนถึงร้าน จำนวน และปุ่มใส่ตะกร้าที่บอกราคารวม */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ColumnScope.PhoneItemSheet(item: MenuItem, cuisine: String?, open: Boolean, fav: Boolean, onFav: () -> Unit, close: () -> Unit, onAdd: (List<String>, String, Int) -> Unit) {
    val c = K.colors
    val haptic = LocalHapticFeedback.current
    var picked by remember { mutableStateOf(setOf<String>()) }
    var quick by remember { mutableStateOf(listOf<String>()) }
    var note by remember { mutableStateOf("") }
    var qty by remember { mutableIntStateOf(1) }
    val groups = item.options.orEmpty()
    val extra = groups.flatMap { g -> g.choices.filter { "${g.id}:${it.id}" in picked } }.sumOf { it.price }
    val missing = groups.firstOrNull { g -> g.choices.count { "${g.id}:${it.id}" in picked } < g.min }
    val enabled = open && item.isAvailable
    fun toggle(g: OptGroup, key: String) {
        haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
        if (key in picked) { picked = picked - key; return }
        val inGroup = picked.filter { it.startsWith("${g.id}:") }
        picked = when { g.max == 1 -> picked - inGroup.toSet() + key; inGroup.size >= g.max -> picked; else -> picked + key }
    }
    Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()).padding(horizontal = 16.dp).padding(bottom = 14.dp), Arrangement.spacedBy(14.dp)) {
        if (item.imageUrl != null) Box {
            RemoteImage(item.imageUrl, Modifier.fillMaxWidth().height(176.dp).clip(RoundedCornerShape(18.dp)), full = true)
            IconRound(Icons.Filled.Close, "ปิด", close, Modifier.align(Alignment.TopEnd).padding(8.dp), size = 40.dp, glyph = 20.dp)
        }
        Row {
            Column(Modifier.weight(1f), Arrangement.spacedBy(2.dp)) {
                Text(item.name, style = KType.title2, color = c.ink, modifier = Modifier.semantics { heading() })
                if (!item.description.isNullOrEmpty()) Text(item.description, style = KType.subheadline, color = c.muted)
                Text(baht(item.price), style = KType.headline, color = c.ink)
            }
            Box(Modifier.size(44.dp).pressable(onClick = onFav), Alignment.Center) { HeartIcon(fav, if (fav) "เอาออกจากเมนูโปรด" else "เก็บเป็นเมนูโปรด", off = c.ink) }
            if (item.imageUrl == null) IconRound(Icons.Filled.Close, "ปิด", close, size = 40.dp, glyph = 20.dp, bg = c.fill)
        }
        groups.forEach { g ->
            Column {
                Row {
                    Text(g.name, style = KType.subheadline.semibold(), color = c.muted, modifier = Modifier.weight(1f))
                    Text(
                        if (g.min > 0) (if (g.max > 1) "เลือก ${g.min} ถึง ${g.max}" else "เลือก 1") else if (g.max > 1) "ไม่บังคับ ไม่เกิน ${g.max}" else "ไม่บังคับ",
                        style = KType.caption, color = if (missing?.id == g.id) c.brandDark else c.muted,
                    )
                }
                g.choices.forEach { ch ->
                    val key = "${g.id}:${ch.id}"
                    val sold = ch.soldOut == true
                    val on = key in picked
                    Row(Modifier.fillMaxWidth().selectable(on, enabled = !sold, role = if (g.max == 1) Role.RadioButton else Role.Checkbox) { toggle(g, key) }.heightIn(min = 48.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
                        PickMark(on, g.max == 1)
                        Text(ch.name, style = KType.body.medium(), color = if (sold) c.muted else c.ink, modifier = Modifier.weight(1f))
                        if (sold) StatePill("หมด", PillTone.Bad) else if (ch.price > 0) Text("+${baht(ch.price)}", style = KType.callout, color = c.muted)
                    }
                    RowLine(inset = 0.dp)
                }
            }
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            quickNotes(cuisine).forEach { w -> NoteChip(w, w in quick) { quick = if (w in quick) quick - w else quick + w } }
        }
        BareField(note, { note = it }, "บอกร้านเพิ่ม ไม่บังคับ", Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(c.bgSoft).padding(horizontal = 14.dp, vertical = 12.dp), style = KType.callout)
    }
    Row(Modifier.padding(horizontal = 16.dp, vertical = 12.dp).navigationBarsPadding().imePadding(), Arrangement.spacedBy(10.dp), Alignment.CenterVertically) {
        QtyPill(qty, { qty = maxOf(1, qty - 1) }, { qty = minOf(50, qty + 1) }, item.name, width = 44.dp, height = 52.dp)
        val ready = enabled && missing == null
        PillButton(
            if (!enabled) (if (open) "วันนี้หมดแล้ว" else "ร้านปิดอยู่") else missing?.let { "เลือก${it.name}ก่อน" } ?: "ใส่ตะกร้า",
            { onAdd(picked.toList(), (quick + note.trim()).filter { it.isNotEmpty() }.joinToString(" "), qty) }, Modifier.weight(1f), enabled = ready,
            trailing = if (ready) ({ SoftPrice((item.price + extra) * qty, KType.headline.bold().copy(fontSize = 18.sp), Color.White) }) else null,
        )
    }
}

/** วงกลม = เลือกอย่างเดียว · สี่เหลี่ยมมุมมน = เลือกหลายอย่าง · เลือกแล้วขอบส้มหนา 7 */
@Composable
fun PickMark(on: Boolean, round: Boolean = true) {
    val w by animateDpAsState(if (on) 7.dp else 1.5.dp, Motion.close(), label = "mark")
    Box(Modifier.size(24.dp).border(w, if (on) K.colors.brand else Color(0xFF8E8E93), if (round) CircleShape else RoundedCornerShape(7.dp)))
}
