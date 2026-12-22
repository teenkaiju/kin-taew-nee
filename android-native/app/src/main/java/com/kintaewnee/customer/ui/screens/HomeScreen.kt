package com.kintaewnee.customer.ui.screens

import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.horizontalScroll
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeOut
import androidx.compose.animation.fadeIn
import androidx.compose.animation.shrinkVertically
import androidx.compose.animation.expandVertically
import androidx.compose.animation.AnimatedVisibility
import com.kintaewnee.customer.ui.components.slide
import com.kintaewnee.customer.ui.components.pressable
import com.kintaewnee.customer.ui.components.PintoPull
import com.kintaewnee.customer.ui.LocalTab
import com.kintaewnee.customer.ui.components.HeartIcon
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.Cancel
import androidx.compose.material.icons.filled.MyLocation
import androidx.compose.material.icons.outlined.AccessTime
import androidx.compose.material.icons.outlined.Cake
import androidx.compose.material.icons.outlined.DeliveryDining
import androidx.compose.material.icons.outlined.EmojiFoodBeverage
import androidx.compose.material.icons.outlined.LocalCafe
import androidx.compose.material.icons.outlined.LocationSearching
import androidx.compose.material.icons.outlined.LunchDining
import androidx.compose.material.icons.outlined.NotificationsNone
import androidx.compose.material.icons.outlined.RamenDining
import androidx.compose.material.icons.outlined.Restaurant
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.ShoppingBag
import androidx.compose.material.icons.outlined.Storefront
import androidx.compose.material.icons.outlined.Tune
import androidx.compose.material.icons.filled.Star
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.RadioButton
import androidx.compose.material3.RadioButtonDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.kintaewnee.customer.AppState
import com.kintaewnee.customer.R
import com.kintaewnee.customer.api.Api
import com.kintaewnee.customer.api.Banner
import com.kintaewnee.customer.store.Ads
import com.kintaewnee.customer.api.BannersResponse
import com.kintaewnee.customer.api.MenuHit
import com.kintaewnee.customer.api.SearchResponse
import com.kintaewnee.customer.api.ShopSummary
import com.kintaewnee.customer.api.ShopsResponse
import com.kintaewnee.customer.store.Safety
import com.kintaewnee.customer.ui.LocalNav
import com.kintaewnee.customer.ui.Routes
import com.kintaewnee.customer.ui.baht
import com.kintaewnee.customer.ui.components.Chip
import com.kintaewnee.customer.ui.components.ChipTone
import com.kintaewnee.customer.ui.components.EmptyState
import com.kintaewnee.customer.ui.components.ErrorBanner
import com.kintaewnee.customer.ui.components.InfoChip
import com.kintaewnee.customer.ui.components.Loading
import com.kintaewnee.customer.ui.components.LocalScreen
import com.kintaewnee.customer.ui.components.NoteBox
import com.kintaewnee.customer.ui.components.Pill
import com.kintaewnee.customer.ui.components.RatingLabel
import com.kintaewnee.customer.ui.components.RemoteImage
import com.kintaewnee.customer.ui.components.SettingsLinkButton
import com.kintaewnee.customer.ui.components.Tag
import com.kintaewnee.customer.ui.components.Tone
import com.kintaewnee.customer.ui.components.grid
import com.kintaewnee.customer.ui.components.rememberColumns
import com.kintaewnee.customer.ui.components.rememberLocationRequest
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType
import com.kintaewnee.customer.ui.theme.medium
import com.kintaewnee.customer.ui.theme.semibold
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.net.URLEncoder
import java.util.Locale

/** เนื้อหาหน้าแรกไม่กว้างเกินนี้บนจอใหญ่ */
private val HOME_MAX = 1240.dp
private val methods = listOf("all" to "ทั้งหมด", "pickup" to "รับที่ร้าน", "delivery" to "ร้านส่ง", "dinein" to "กินที่ร้าน")
private val cuisines: List<Pair<String, ImageVector>> = listOf(
    "ข้าวมันไก่" to Icons.Outlined.Restaurant,
    "ก๋วยเตี๋ยว" to Icons.Outlined.RamenDining,
    "ตามสั่ง" to Icons.Outlined.LunchDining,
    "ชานม กาแฟ" to Icons.Outlined.LocalCafe,
    "ของหวาน" to Icons.Outlined.Cake,
    "ของทานเล่น" to Icons.Outlined.EmojiFoodBeverage,
)

/** หน้าแรก: หัว + ค้นหา · ตัวกรอง · หมวด · แบนเนอร์ · สุ่มกิน · ร้านใกล้คุณ */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HomeScreen() {
    val session = AppState.session
    val loc = AppState.location
    val nav = LocalNav.current
    val c = K.colors
    val scope = rememberCoroutineScope()
    val haptic = LocalHapticFeedback.current
    val me by session.me.collectAsState()
    val favIds by AppState.favorites.ids.collectAsState()
    val location by loc.location.collectAsState()
    val placeName by loc.placeName.collectAsState()
    val locError by loc.error.collectAsState()
    val locDenied by loc.denied.collectAsState()
    val blocksVersion by Safety.blocksVersion.collectAsState()

    // เริ่มจากของที่เห็นล่าสุด: กลับจากหน้าร้านหรือสลับแท็บมาแล้วอยู่ตำแหน่งเดิมทันที แล้วโหลดของใหม่มาแทน
    var shops by remember { mutableStateOf(Api.last<ShopsResponse>("/shops")?.shops) }
    var banners by remember { mutableStateOf(Api.last<BannersResponse>("/banners")?.banners.orEmpty()) }
    var hits by remember { mutableStateOf<List<MenuHit>>(emptyList()) }
    var error by remember { mutableStateOf<String?>(null) }
    var refreshing by remember { mutableStateOf(false) }
    var q by rememberSaveable { mutableStateOf("") }
    var method by rememberSaveable { mutableStateOf("all") }
    var cuisine by rememberSaveable { mutableStateOf<String?>(null) }
    var openOnly by rememberSaveable { mutableStateOf(false) }
    var favOnly by rememberSaveable { mutableStateOf(false) }
    var sortBy by rememberSaveable { mutableStateOf("auto") }
    val isDemo = me?.user?.isDemo == true

    val requestLocation = rememberLocationRequest { ok -> if (ok) scope.launch { loc.fetch() } else loc.onDenied() }
    fun askLocation() { if (loc.hasPermission) scope.launch { loc.fetch() } else requestLocation() }

    suspend fun load() {
        error = null
        val b = scope.launch { banners = runCatching { Api.fetch<BannersResponse>("/banners", keep = true).banners }.getOrDefault(banners) }
        try {
            var list = Api.fetch<ShopsResponse>("/shops", keep = true).shops
            if (isDemo) runCatching { Api.get<ShopsResponse>("/demo/shops") }.getOrNull()?.let { list = it.shops + list }
            shops = list
        } catch (e: Exception) {
            error = e.message
        }
        b.join()
    }

    LaunchedEffect(isDemo, blocksVersion) { load() }
    LaunchedEffect(Unit) { if (loc.hasPermission && location == null) loc.fetch() }
    // ค้นหาเมนูทุกร้าน (หน่วง 300ms ระหว่างพิมพ์)
    LaunchedEffect(q) {
        val term = q.trim()
        if (term.isEmpty()) { hits = emptyList(); return@LaunchedEffect }
        delay(300)
        hits = runCatching { Api.get<SearchResponse>("/search?q=" + URLEncoder.encode(term, "UTF-8")).items }.getOrDefault(emptyList())
    }

    // แบนเนอร์: เฉพาะร้านที่เปิดและสั่งได้จากตำแหน่งนี้ แล้วสุ่มลำดับถ่วงน้ำหนัก (ผลสุ่มต่อแบนเนอร์คงที่ตลอดการเปิดหน้า)
    val dice = remember { mutableMapOf<String, Double>() }
    val openBanners = remember(banners, shops, location) {
        val list = shops ?: return@remember emptyList()
        Ads.order(banners.mapNotNull { b ->
            val s = list.firstOrNull { it.id == b.shopId } ?: return@mapNotNull null
            if (!s.isOpen) return@mapNotNull null
            val km = loc.distance(s.lat, s.lng)?.div(1000)
            val maxKm = s.delivery?.feeTiers?.maxOfOrNull { it.upToKm }
            if (Ads.canServe(s.methods, maxKm, km)) b to km else null
        }) { id -> dice.getOrPut(id) { Math.random() } }
    }
    // กรอง/เรียง/คิดระยะเฉพาะตอนข้อมูลหรือตัวกรองเปลี่ยน (เดิมคิดใหม่ทุกครั้งที่หน้าวาดซ้ำ)
    val popular = remember(shops) {
        shops.orEmpty().filter { it.isOpen }
            .sortedWith(compareByDescending<ShopSummary> { it.rating ?: 0.0 }.thenBy { it.waitMinutes }).take(8)
    }
    val needle = q.trim().lowercase()
    val shown = remember(shops, method, openOnly, favOnly, if (favOnly) favIds else null, cuisine, needle, sortBy, location) {
        val far = HashMap<String, Double>()
        shops.orEmpty().filter { s ->
            (method == "all" || s.methods.has(method)) && (!openOnly || s.isOpen) && (!favOnly || s.id in favIds) &&
                (cuisine == null || s.cuisine == cuisine) &&
                (needle.isEmpty() || s.name.lowercase().contains(needle) || s.description.lowercase().contains(needle))
        }.onEach { far[it.id] = loc.distance(it.lat, it.lng) ?: 1e9 }.sortedWith { a, b ->
            // ร้านเปิดก่อนเสมอ → (เลือกเรียง) รอน้อยสุด / ใกล้สุด → ระยะใกล้ (โฆษณาไม่ดันลำดับ ขึ้นเป็นการ์ดแยกด้านบนแทน)
            if (a.isOpen != b.isOpen) return@sortedWith if (a.isOpen) -1 else 1
            if (sortBy == "wait" && a.waitMinutes != b.waitMinutes) return@sortedWith a.waitMinutes.compareTo(b.waitMinutes)
            far.getValue(a.id).compareTo(far.getValue(b.id))
        }
    }
    // การ์ดโฆษณาด้านบนรายการ (ร้านที่เปิดอยู่และตรงตัวกรอง ไม่เกิน 2 ร้าน) · ร้านเดียวกันยังอยู่ตำแหน่งจริงด้านล่างแบบไม่มีป้าย
    val adShops = remember(shown) { shown.filter { it.sponsored == true && it.isOpen }.take(Ads.AD_CARDS) }
    val openCount = remember(shops) { shops?.count { it.isOpen } ?: 0 }
    val greeting = when {
        shops == null -> "วันนี้กินอะไรดี?"
        openCount > 0 -> "วันนี้กินอะไรดี? เปิดอยู่ $openCount ร้าน"
        else -> "ตอนนี้ร้านปิดหมด ดูเมนูไว้ก่อนได้"
    }
    // จอกว้าง: ค้นหากับตัวกรองแถวเดียว แบนเนอร์คู่กับจับฉลาก ร้านหลายคอลัมน์
    val screen = LocalScreen.current
    val columns = rememberColumns(width = minOf(screen.pane, HOME_MAX))
    val oneRow = screen.wide && screen.pane >= 640.dp

    val placeText = placeName ?: if (location != null) "ตำแหน่งปัจจุบัน" else "ร้านหลัง มจพ."

    // แผงกรองใต้ชิปวิธีรับ (มือถือ)
    var filtering by rememberSaveable { mutableStateOf(false) }
    val toTab = LocalTab.current
    fun sort(k: String) { sortBy = k; if (k == "near" && location == null) askLocation() }
    fun favs(on: Boolean) { if (me?.user != null) favOnly = on else nav.navigate(Routes.LOGIN) }

    fun LazyListScope.cuisineRow() {
        item(key = "cuisines") {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                SectionTitle("หมวดหมู่", if (cuisine == null) null else "ดูทั้งหมด") { cuisine = null }
                LazyRow(contentPadding = PaddingValues(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                    items(cuisines) { (name, icon) ->
                        val on = cuisine == name
                        Column(
                            Modifier.width(72.dp).clip(RoundedCornerShape(12.dp)).clickable {
                                haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                cuisine = if (on) null else name
                            },
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Box(
                                Modifier.padding(top = 2.dp).size(62.dp).shadow(3.dp, CircleShape).clip(CircleShape).background(if (on) c.ink else c.surface),
                                contentAlignment = Alignment.Center,
                            ) { Icon(icon, null, tint = if (on) c.onInk else c.ink) }
                            Text(name, style = if (on) KType.caption.semibold() else KType.caption, color = c.ink, maxLines = 1)
                        }
                    }
                }
            }
        }
    }

    val page: @Composable BoxScope.() -> Unit = {
        LazyColumn(
            Modifier.align(Alignment.TopCenter).widthIn(max = if (screen.wide) HOME_MAX else Dp.Unspecified).fillMaxSize().statusBarsPadding(),
            contentPadding = PaddingValues(top = 8.dp, bottom = if (screen.wide) 32.dp else 90.dp),
            verticalArrangement = Arrangement.spacedBy(22.dp),
        ) {
            item(key = "head") {
                Column(Modifier.padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f).clip(RoundedCornerShape(10.dp)).clickable { askLocation() }) {
                            Text("สั่งจาก", style = KType.caption, color = c.muted)
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                Icon(if (location == null) Icons.Outlined.LocationSearching else Icons.Filled.MyLocation, null, tint = c.brand, modifier = Modifier.size(18.dp))
                                Text(placeText, style = KType.headline, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
                                if (!screen.wide) Icon(Icons.Filled.KeyboardArrowDown, null, tint = c.ink, modifier = Modifier.size(18.dp))
                            }
                        }
                        Spacer(Modifier.width(8.dp))
                        if (me?.user != null) {
                            Box(
                                Modifier.size(44.dp).clip(CircleShape).background(c.surface).clickable { nav.navigate(Routes.NOTIFICATIONS) },
                                contentAlignment = Alignment.Center,
                            ) {
                                Icon(Icons.Outlined.NotificationsNone, "การแจ้งเตือน", tint = c.ink)
                                if ((me?.unread ?: 0) > 0) Box(Modifier.align(Alignment.TopEnd).offset((-8).dp, 8.dp).size(10.dp).clip(CircleShape).background(c.brand))
                            }
                        } else {
                            Box(
                                Modifier.height(40.dp).clip(CircleShape).background(c.ink).clickable { nav.navigate(Routes.LOGIN) }.padding(horizontal = 16.dp),
                                contentAlignment = Alignment.Center,
                            ) { Text("เข้าสู่ระบบ", style = KType.subheadline.semibold(), color = c.onInk) }
                        }
                    }
                    Text(greeting, style = KType.title2, color = c.ink)
                    if (!screen.wide) PhoneSearchRow(filtering, openOnly || favOnly || sortBy != "auto", { nav.navigate(Routes.SEARCH) }) { filtering = !filtering }
                    else Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                        SearchField(q, { q = it }, Modifier.weight(1f))
                        FilterMenu(
                            openOnly, { openOnly = it }, sortBy,
                            { sort(it) },
                            favOnly,
                            { favs(it) },
                        )
                        if (oneRow) Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            methods.forEach { m -> Chip(m.second, method == m.first) { method = m.first } }
                        }
                    }
                    if (!oneRow) Column {
                        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            items(methods) { m -> Chip(m.second, method == m.first) { method = m.first } }
                        }
                        if (!screen.wide) AnimatedVisibility(filtering, enter = expandVertically(slide()) + fadeIn(tween(200)), exit = shrinkVertically(slide()) + fadeOut(tween(150))) {
                            Row(Modifier.horizontalScroll(rememberScrollState()).padding(top = 14.dp), Arrangement.spacedBy(8.dp)) {
                                Chip("เปิดอยู่ตอนนี้", openOnly) { openOnly = !openOnly }
                                Chip("รอน้อยสุด", sortBy == "wait") { sort(if (sortBy == "wait") "auto" else "wait") }
                                Chip("ใกล้สุด", sortBy == "near") { sort(if (sortBy == "near") "auto" else "near") }
                                Chip("ร้านโปรด", favOnly) { favs(!favOnly) }
                            }
                        }
                    }
                }
            }
            if (isDemo) item(key = "demo") { NoteBox("คุณใช้บัญชีทดลอง สั่งได้เฉพาะร้านทดลอง ออเดอร์ไม่ใช่ของจริง", Tone.Warn, Modifier.padding(horizontal = 16.dp)) }
            if (needle.isNotEmpty()) {
                if (hits.isNotEmpty()) item(key = "hits") { MenuResults(q, hits) }
            } else {
                // มือถือ: หมวดหมู่มาก่อนแบนเนอร์
                if (!screen.wide) cuisineRow()
                item(key = "banners") {
                    if (screen.wide) Row(verticalAlignment = Alignment.Top) {
                        Box(Modifier.weight(1f)) { PromoCarousel(openBanners, 220.dp) }
                        SpinTall(Modifier.padding(end = 16.dp).width(if (screen.pane < 900.dp) 220.dp else 300.dp).height(220.dp)) { nav.navigate(Routes.SPIN) }
                    } else PromoCarousel(openBanners)
                }
                me?.user?.let { u -> item(key = "again-" + u.id) { OrderAgainRow(u.id) } }
                if (screen.wide) cuisineRow()
                if (!screen.wide) item(key = "spin") { SpinEntry(Modifier.padding(horizontal = 16.dp)) { toTab(1) } }
                if (cuisine == null && popular.isNotEmpty()) item(key = "popular") {
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        SectionTitle("ยอดนิยมใกล้คุณ")
                        LazyRow(contentPadding = PaddingValues(horizontal = 16.dp, vertical = 6.dp), horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                            items(popular, key = { it.id }) { s -> PopularCard(s) { nav.navigate(Routes.shop(s.id)) } }
                        }
                    }
                }
            }
            item(key = "list-head") {
                Column(Modifier.padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(cuisine ?: "ร้านทั้งหมด", style = KType.title3, color = c.ink, modifier = Modifier.weight(1f))
                        if (location == null) TextButton(onClick = { askLocation() }) {
                            Icon(Icons.Outlined.LocationSearching, null, tint = c.brand, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("แสดงระยะทาง", style = KType.subheadline.medium(), color = c.brand)
                        }
                    }
                    if (locError != null) {
                        Text(locError!!, style = KType.footnote, color = c.muted)
                        if (locDenied) SettingsLinkButton()
                    }
                    ErrorBanner(error)
                    if (shops == null && error == null) Loading()
                    else if (shown.isEmpty()) EmptyState(
                        if (favOnly && favIds.isEmpty()) "ยังไม่มีร้านโปรด" else "ยังไม่มีร้านที่ตรงกับที่ค้นหา",
                        if (favOnly && favIds.isEmpty()) "กดรูปหัวใจที่ร้านเพื่อเก็บไว้" else null,
                        Icons.Outlined.Storefront,
                    )
                }
            }
            // โฆษณาขึ้นก่อน แล้วต่อด้วยร้านตามลำดับ (ร้านเดียวกันอยู่ได้ทั้งสองที่)
            grid(adShops.map { true to it } + shown.map { false to it }, columns, { (ad, s) -> if (ad) "ad-" + s.id else s.id }, "shop", side = 16.dp) { (ad, s) ->
                ShopCard(
                    s,
                    distance = loc.distanceText(s.lat, s.lng),
                    fav = s.id in favIds,
                    modifier = Modifier.padding(horizontal = if (columns > 1) 0.dp else 16.dp),
                    ad = ad,
                    onFav = {
                        if (me?.user != null) {
                            if (!ad) haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                            AppState.favorites.toggle(s.id)
                        } else nav.navigate(Routes.LOGIN)
                    },
                ) {
                    if (ad) Ads.tapAdCard(s.id)
                    nav.navigate(Routes.shop(s.id))
                }
            }
        }
    }
    if (screen.wide) PullToRefreshBox(
        isRefreshing = refreshing,
        onRefresh = { scope.launch { refreshing = true; load(); refreshing = false } },
        modifier = Modifier.fillMaxSize().background(c.bgSoft),
        content = page,
    ) else PintoPull({ load() }, Modifier.fillMaxSize().background(c.bgSoft)) {
        page()
        OrderStatusBar()
    }
}

/** มือถือ: แตะแล้วเปิดหน้าค้นหา · ปุ่มขวากางแผงกรอง */
@Composable
private fun PhoneSearchRow(open: Boolean, dot: Boolean, onSearch: () -> Unit, onFilter: () -> Unit) {
    val c = K.colors
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(
            Modifier.weight(1f).height(50.dp).pressable(onClick = onSearch).clip(RoundedCornerShape(16.dp)).background(c.surface).padding(horizontal = 14.dp),
            Arrangement.spacedBy(8.dp), Alignment.CenterVertically,
        ) {
            Icon(Icons.Outlined.Search, null, tint = c.muted)
            Text("ค้นหาร้านหรือเมนู", style = KType.body, color = c.muted)
        }
        Box(Modifier.size(50.dp).pressable(onClick = onFilter).clip(RoundedCornerShape(16.dp)).background(c.surface), Alignment.Center) {
            Icon(Icons.Outlined.Tune, if (open) "พับตัวกรองและการเรียง" else "ตัวกรองและการเรียง", tint = c.ink)
            if (dot) Box(Modifier.align(Alignment.TopEnd).offset((-6).dp, 6.dp).size(10.dp).clip(CircleShape).background(c.brand))
        }
    }
}

@Composable
private fun SearchField(q: String, onChange: (String) -> Unit, modifier: Modifier) {
    val c = K.colors
    val focus = LocalFocusManager.current
    Row(
        modifier.height(50.dp).clip(RoundedCornerShape(16.dp)).background(c.surface).padding(horizontal = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Icon(Icons.Outlined.Search, null, tint = c.muted)
        Box(Modifier.weight(1f)) {
            if (q.isEmpty()) Text("ค้นหาร้านหรือเมนู", style = KType.body, color = c.muted)
            BasicTextField(
                q, onChange,
                singleLine = true,
                textStyle = KType.body.copy(color = c.ink),
                cursorBrush = SolidColor(c.brand),
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                keyboardActions = KeyboardActions(onSearch = { focus.clearFocus() }),
                modifier = Modifier.fillMaxWidth(),
            )
        }
        if (q.isNotEmpty()) Icon(Icons.Filled.Cancel, "ล้างคำค้นหา", tint = c.muted, modifier = Modifier.size(20.dp).clickable { onChange("") })
    }
}

/** ปุ่มตัวกรอง (เปิดอยู่ · เรียง · ร้านโปรด) */
@Composable
private fun FilterMenu(
    openOnly: Boolean, setOpenOnly: (Boolean) -> Unit,
    sortBy: String, setSort: (String) -> Unit,
    favOnly: Boolean, setFavOnly: (Boolean) -> Unit,
) {
    val c = K.colors
    var open by remember { mutableStateOf(false) }
    Box {
        Box(
            Modifier.size(50.dp).clip(RoundedCornerShape(16.dp)).background(c.surface).clickable { open = true },
            contentAlignment = Alignment.Center,
        ) {
            Icon(Icons.Outlined.Tune, "ตัวกรองและการเรียง", tint = c.ink)
            if (openOnly || favOnly || sortBy != "auto") Box(Modifier.align(Alignment.TopEnd).offset((-6).dp, 6.dp).size(10.dp).clip(CircleShape).background(c.brand))
        }
        DropdownMenu(open, { open = false }, containerColor = c.surface) {
            DropdownMenuItem(
                text = { Text("เปิดอยู่ตอนนี้", style = KType.body) },
                leadingIcon = { Checkbox(openOnly, null, colors = CheckboxDefaults.colors(checkedColor = c.brand)) },
                onClick = { setOpenOnly(!openOnly) },
            )
            HorizontalDivider(color = c.line)
            Text("เรียงตาม", style = KType.footnote, color = c.muted, modifier = Modifier.padding(horizontal = 16.dp, vertical = 6.dp))
            listOf("auto" to "แนะนำ", "wait" to "รอน้อยสุด", "near" to "ใกล้สุด").forEach { (k, label) ->
                DropdownMenuItem(
                    text = { Text(label, style = KType.body) },
                    leadingIcon = { RadioButton(sortBy == k, null, colors = RadioButtonDefaults.colors(selectedColor = c.brand)) },
                    onClick = { setSort(k); open = false },
                )
            }
            HorizontalDivider(color = c.line)
            DropdownMenuItem(
                text = { Text("เฉพาะร้านโปรด", style = KType.body) },
                leadingIcon = { Checkbox(favOnly, null, colors = CheckboxDefaults.colors(checkedColor = c.brand)) },
                onClick = { open = false; setFavOnly(!favOnly) },
            )
        }
    }
}

@Composable
private fun SectionTitle(title: String, trailing: String? = null, action: () -> Unit = {}) {
    val c = K.colors
    Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(title, style = KType.title3, color = c.ink, modifier = Modifier.weight(1f))
        if (trailing != null) TextButton(onClick = action) { Text(trailing, style = KType.subheadline.medium(), color = c.brand) }
    }
}

@Composable
private fun MenuResults(q: String, hits: List<MenuHit>) {
    val c = K.colors
    val nav = LocalNav.current
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        SectionTitle("เมนูที่ตรงกับ \"$q\"")
        val list = hits.sortedByDescending { if (it.shopOpen && it.available) 1 else 0 }.take(20)
        LazyRow(contentPadding = PaddingValues(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            items(list, key = { it.id }) { h ->
                val ok = h.shopOpen && h.available
                Column(
                    Modifier.width(160.dp).clip(RoundedCornerShape(K.radius)).background(c.surface)
                        .clickable { nav.navigate(Routes.shop(h.shopId)) }.padding(10.dp).alpha(if (ok) 1f else 0.55f),
                    verticalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    RemoteImage(h.imageUrl, Modifier.fillMaxWidth().height(96.dp).clip(RoundedCornerShape(14.dp)))
                    Text(h.name, style = KType.subheadline.semibold(), color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(h.shopName, style = KType.caption, color = c.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(if (!h.available) "หมดแล้ว" else if (!h.shopOpen) "ร้านปิดอยู่" else baht(h.price), style = KType.subheadline.semibold(), color = c.ink)
                }
            }
        }
    }
}

/** การ์ดร้านในรายการ: รูปซ้าย ข้อมูลขวา หัวใจมุมขวา */
@Composable
fun ShopCard(shop: ShopSummary, distance: String?, fav: Boolean, modifier: Modifier = Modifier, ad: Boolean = false, onFav: () -> Unit, onClick: () -> Unit) {
    val c = K.colors
    val dark = K.colors.dark
    Row(
        modifier.fillMaxWidth()
            .then(if (dark) Modifier else Modifier.shadow(5.dp, RoundedCornerShape(K.radius), ambientColor = Color.Black.copy(alpha = 0.05f), spotColor = Color.Black.copy(alpha = 0.06f)))
            .clip(RoundedCornerShape(K.radius)).background(c.surface).clickable(onClick = onClick)
            .padding(12.dp).alpha(if (shop.isOpen) 1f else 0.7f),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Box(Modifier.size(84.dp).clip(RoundedCornerShape(14.dp))) {
            RemoteImage(shop.imageUrl, Modifier.fillMaxSize())
            if (!shop.isOpen) Pill("ปิดอยู่", modifier = Modifier.align(Alignment.BottomStart).padding(5.dp))
        }
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(5.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(shop.name, style = KType.headline, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
                if (ad) Tag("โฆษณา")
                Spacer(Modifier.weight(1f))
                RatingLabel(shop.rating, shop.ratingCount)
            }
            val sub = listOfNotNull(shop.cuisine ?: shop.description, distance).filter { it.isNotEmpty() }.joinToString(" · ")
            if (sub.isNotEmpty()) Text(sub, style = KType.footnote, color = c.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                InfoChip(
                    Icons.Outlined.AccessTime,
                    if (!shop.isOpen) "ปิดอยู่" else if (shop.queueCount > 0) "${shop.queueCount} คิว · ~${shop.waitMinutes} นาที" else "${shop.prepMinutes} นาที",
                    if (shop.queueCount > 0) ChipTone.Warn else ChipTone.Ok,
                )
                if (shop.methods.delivery) InfoChip(Icons.Outlined.DeliveryDining, "ร้านส่ง", ChipTone.Brand)
                else if (shop.methods.pickup) InfoChip(Icons.Outlined.ShoppingBag, "รับที่ร้าน")
            }
            val d = remember(shop.delivery) { shop.delivery?.text }
            if (shop.methods.delivery && !d.isNullOrEmpty()) Text(d, style = KType.caption, color = c.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        IconButton(onClick = onFav, modifier = Modifier.size(36.dp)) {
            HeartIcon(
                fav,
                if (fav) "เอา ${shop.name} ออกจากร้านโปรด" else "เก็บ ${shop.name} เป็นร้านโปรด",
            )
        }
    }
}

/** การ์ดเล็กในแถวยอดนิยม */
@Composable
private fun PopularCard(shop: ShopSummary, onClick: () -> Unit) {
    val c = K.colors
    Column(
        Modifier.width(190.dp).shadow(6.dp, RoundedCornerShape(K.radius), ambientColor = Color.Black.copy(alpha = 0.06f), spotColor = Color.Black.copy(alpha = 0.07f))
            .clip(RoundedCornerShape(K.radius)).background(c.surface).clickable(onClick = onClick).padding(10.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        RemoteImage(shop.imageUrl, Modifier.fillMaxWidth().height(110.dp).clip(RoundedCornerShape(14.dp)))
        Text(shop.name, style = KType.subheadline.semibold(), color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            if (shop.rating != null) {
                Icon(Icons.Filled.Star, null, tint = c.ink, modifier = Modifier.size(13.dp))
                Text(String.format(Locale.US, "%.1f", shop.rating), style = KType.caption.semibold(), color = c.ink)
            }
            Text("· ${shop.waitMinutes} นาที", style = KType.caption, color = c.muted)
        }
        if (shop.methods.delivery) Text("มีส่ง", style = KType.caption.semibold(), color = c.ok)
        else Text(if (shop.methods.dinein) "กินที่ร้านได้" else "รับที่ร้าน", style = KType.caption, color = c.muted)
    }
}

/** ทางเข้าสุ่มกิน (การ์ดคว่ำ 3 ใบ) */
@Composable
private fun SpinEntry(modifier: Modifier, onClick: () -> Unit) {
    val c = K.colors
    com.kintaewnee.customer.ui.components.Card(modifier.clickable(onClick = onClick)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
            MiniCards()
            Column(Modifier.weight(1f)) {
                Text("คิดไม่ออก? เขย่าสุ่มเลย", style = KType.headline, color = c.ink)
                Text("การ์ดคว่ำ 3 ใบ เขย่าเครื่องหรือแตะเพื่อเปิด", style = KType.footnote, color = c.muted)
            }
            Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, null, tint = c.muted)
        }
    }
}

/** ทางเข้าสุ่มกินบนจอกว้าง: การ์ดสูงเท่าแบนเนอร์ */
@Composable
private fun SpinTall(modifier: Modifier, onClick: () -> Unit) {
    val c = K.colors
    Column(
        modifier.shadow(6.dp, RoundedCornerShape(22.dp), ambientColor = Color.Black.copy(alpha = 0.05f), spotColor = Color.Black.copy(alpha = 0.06f))
            .clip(RoundedCornerShape(22.dp)).background(c.surface).clickable(onClick = onClick).padding(14.dp),
        Arrangement.spacedBy(10.dp, Alignment.CenterVertically), Alignment.CenterHorizontally,
    ) {
        MiniCards()
        Text("คิดไม่ออก? เขย่าสุ่มเลย", style = KType.headline, color = c.ink, textAlign = TextAlign.Center)
        Text("เขย่าเครื่องหรือแตะเพื่อเปิด", style = KType.footnote, color = c.muted, textAlign = TextAlign.Center)
    }
}

@Composable
private fun MiniCards() {
    val c = K.colors
    Box(Modifier.size(56.dp, 52.dp), contentAlignment = Alignment.Center) {
        for (i in 0..2) {
            Box(
                Modifier.offset(x = ((i - 1) * 8).dp).rotate((i - 1) * 14f).size(26.dp, 36.dp)
                    .clip(RoundedCornerShape(6.dp)).background(c.brand.copy(alpha = 0.45f + i * 0.275f)),
            )
        }
        Text("?", style = KType.caption.semibold(), color = Color.White, modifier = Modifier.offset(x = 8.dp))
    }
}

/** แบนเนอร์ใหญ่ด้านบน: โฆษณาร้าน (เลื่อนเองทุก 6 วินาที) · ไม่มีโฆษณา = การ์ดแนะนำของแอป */
@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun PromoCarousel(banners: List<Banner>, height: Dp = 170.dp) {
    val c = K.colors
    val nav = LocalNav.current
    if (banners.isEmpty()) {
        Row(
            Modifier.padding(horizontal = 16.dp).fillMaxWidth().heightIn(min = height)
                .shadow(6.dp, RoundedCornerShape(22.dp), ambientColor = Color.Black.copy(alpha = 0.05f), spotColor = Color.Black.copy(alpha = 0.06f))
                .clip(RoundedCornerShape(22.dp)).background(c.surface).clickable { nav.navigate(Routes.SPIN) }.padding(20.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("สั่งล่วงหน้า\nไม่ต้องยืนรอคิว", style = KType.title2, color = c.ink)
                Text("ไม่รู้จะกินอะไร ลองเขย่าสุ่ม", style = KType.footnote, color = c.muted)
                Text("ลองเลย", style = KType.subheadline.semibold(), color = Color.White, modifier = Modifier.clip(CircleShape).background(c.brand).padding(horizontal = 14.dp, vertical = 6.dp))
            }
            Spacer(Modifier.width(8.dp))
            Image(painterResource(R.drawable.logo), null, Modifier.size(84.dp).rotate(-8f).shadow(8.dp, RoundedCornerShape(20.dp)).clip(RoundedCornerShape(20.dp)))
        }
        return
    }
    val pager = rememberPagerState { banners.size }
    // ยอดแสดง: นับรูปที่ขึ้นในกรอบ · ส่งรวมหลังนิ่ง 8 วิ หรือตอนออกจากหน้า (คิดเงินแบนเนอร์แบบต่อครั้งที่แสดง)
    val pending = remember { mutableSetOf<String>() }
    LaunchedEffect(banners.firstOrNull()?.id) { banners.firstOrNull()?.let { Ads.noteFirstSeen(it.id) } }
    LaunchedEffect(pager.currentPage, banners) {
        banners.getOrNull(pager.currentPage)?.let { pending.add(it.id) }
        delay(8000)
        Ads.flushViews(pending)
    }
    DisposableEffect(Unit) { onDispose { Ads.flushViews(pending) } }
    LaunchedEffect(banners.size) {
        if (banners.size < 2) return@LaunchedEffect
        while (true) {
            delay(6000)
            pager.animateScrollToPage((pager.currentPage + 1) % banners.size)
        }
    }
    Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        HorizontalPager(pager, contentPadding = PaddingValues(horizontal = 16.dp), pageSpacing = 10.dp, modifier = Modifier.height(height)) { i ->
            val b = banners[i]
            Box(Modifier.fillMaxSize().clip(RoundedCornerShape(22.dp)).clickable { Ads.tapBanner(b.id); nav.navigate(Routes.shop(b.shopId)) }) {
                RemoteImage(b.imageUrl, Modifier.fillMaxSize(), full = true)
                Box(Modifier.fillMaxSize().background(Brush.verticalGradient(0.5f to Color.Transparent, 1f to Color.Black.copy(alpha = 0.6f))))
                Column(Modifier.align(Alignment.BottomStart).padding(16.dp)) {
                    Text(b.shopName.replace(" [ตัวอย่าง]", ""), style = KType.title3, color = Color.White)
                    Text("แตะเพื่อดูร้าน", style = KType.caption, color = Color.White.copy(alpha = 0.85f))
                }
                Pill("โฆษณา", dark = false, modifier = Modifier.align(Alignment.TopEnd).padding(10.dp))
            }
        }
        if (banners.size > 1) Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            repeat(banners.size) { i ->
                Box(Modifier.size(if (i == pager.currentPage) 8.dp else 6.dp).clip(CircleShape).background(if (i == pager.currentPage) c.ink else c.line))
            }
        }
    }
}
