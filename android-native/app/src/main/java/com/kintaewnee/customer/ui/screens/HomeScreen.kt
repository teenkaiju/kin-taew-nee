package com.kintaewnee.customer.ui.screens

import com.kintaewnee.customer.ui.LocalTab
import com.kintaewnee.customer.ui.components.PintoPull
import com.kintaewnee.customer.ui.components.Pinto
import com.kintaewnee.customer.ui.components.pressable
import com.kintaewnee.customer.ui.components.slide
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.expandVertically
import androidx.compose.animation.shrinkVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.core.tween
import androidx.compose.foundation.horizontalScroll
import androidx.compose.material.icons.filled.KeyboardArrowDown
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
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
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
import androidx.compose.material.icons.outlined.RiceBowl
import androidx.compose.material.icons.outlined.Whatshot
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
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.layout.layout
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.unit.dp
import com.kintaewnee.customer.AppState
import com.kintaewnee.customer.R
import com.kintaewnee.customer.api.Api
import com.kintaewnee.customer.api.Banner
import com.kintaewnee.customer.store.Ads
import com.kintaewnee.customer.api.BannersResponse
import com.kintaewnee.customer.api.ShopSummary
import com.kintaewnee.customer.api.ShopsResponse
import com.kintaewnee.customer.store.Outbox
import com.kintaewnee.customer.store.Safety
import com.kintaewnee.customer.ui.LocalNav
import com.kintaewnee.customer.ui.Routes
import com.kintaewnee.customer.ui.baht
import com.kintaewnee.customer.ui.components.Chip
import com.kintaewnee.customer.ui.components.ChipTone
import com.kintaewnee.customer.ui.components.EDGE
import com.kintaewnee.customer.ui.components.EmptyState
import com.kintaewnee.customer.ui.components.ErrorBanner
import com.kintaewnee.customer.ui.components.Finder
import com.kintaewnee.customer.ui.components.GAP
import com.kintaewnee.customer.ui.components.InfoChip
import com.kintaewnee.customer.ui.components.LoadError
import com.kintaewnee.customer.ui.components.Loading
import com.kintaewnee.customer.ui.components.LocalScreen
import com.kintaewnee.customer.ui.components.NoteBox
import com.kintaewnee.customer.ui.components.Pill
import com.kintaewnee.customer.ui.components.RemoteImage
import com.kintaewnee.customer.ui.components.SettingsLinkButton
import com.kintaewnee.customer.ui.components.T
import com.kintaewnee.customer.ui.components.Tag
import com.kintaewnee.customer.ui.components.Tone
import com.kintaewnee.customer.ui.components.W7
import com.kintaewnee.customer.ui.components.b
import com.kintaewnee.customer.ui.components.grid
import com.kintaewnee.customer.ui.components.rememberColumns
import com.kintaewnee.customer.ui.components.rememberLocationRequest
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType
import com.kintaewnee.customer.ui.theme.medium
import com.kintaewnee.customer.ui.theme.semibold
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.util.Locale

private val methods = listOf("all" to "ทั้งหมด", "pickup" to "รับที่ร้าน", "delivery" to "ร้านส่ง", "dinein" to "กินที่ร้าน")
private val cuisines: List<Pair<String, ImageVector>> = listOf(
    // ชื่อตรงกับ FOOD_GROUPS ใน shared/dishes.ts
    "ข้าวมันไก่" to Icons.Outlined.Restaurant,
    "ข้าวราด" to Icons.Outlined.RiceBowl,
    "ก๋วยเตี๋ยว" to Icons.Outlined.RamenDining,
    "ตามสั่ง" to Icons.Outlined.LunchDining,
    "อีสาน" to Icons.Outlined.Whatshot,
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
    val spotName by loc.spotName.collectAsState()
    var naming by remember { mutableStateOf(false) }
    val locError by loc.error.collectAsState()
    val locDenied by loc.denied.collectAsState()
    val blocksVersion by Safety.blocksVersion.collectAsState()

    // เริ่มจากของที่เห็นล่าสุด: กลับจากหน้าร้านหรือสลับแท็บมาแล้วอยู่ตำแหน่งเดิมทันที แล้วโหลดของใหม่มาแทน
    var shops by remember { mutableStateOf(Api.last<ShopsResponse>("/shops")?.shops) }
    var banners by remember { mutableStateOf(Api.last<BannersResponse>("/banners")?.banners.orEmpty()) }
    var found by remember { mutableStateOf<FoodFound?>(null) }
    var searchError by remember { mutableStateOf<String?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var refreshing by remember { mutableStateOf(false) }
    // คำค้นอยู่ที่ Finder เพราะจอกว้างพิมพ์จากแถบบน
    var q by Finder::q
    var method by rememberSaveable { mutableStateOf("all") }
    var cuisine by rememberSaveable { mutableStateOf<String?>(null) }
    var openOnly by rememberSaveable { mutableStateOf(false) }
    var favOnly by rememberSaveable { mutableStateOf(false) }
    var sortBy by rememberSaveable { mutableStateOf("auto") }
    val isDemo = me?.user?.isDemo == true

    val requestLocation = rememberLocationRequest { ok -> if (ok) scope.launch { loc.here() } else loc.onDenied() }
    fun askLocation() { if (loc.hasPermission) scope.launch { loc.here() } else requestLocation() }

    suspend fun load() {
        error = null
        val b = scope.launch { banners = runCatching { Api.fetch<BannersResponse>("/banners", keep = true).banners }.getOrDefault(banners) }
        try {
            var list = Api.fetch<ShopsResponse>("/shops", keep = true).shops
            if (isDemo) runCatching { Api.get<ShopsResponse>("/demo/shops") }.getOrNull()?.let { list = it.shops + list }
            shops = list
        } catch (e: kotlinx.coroutines.CancellationException) { throw e } catch (e: Exception) {
            error = e.message
            if (shops == null) { Opening.home = Opening.Home.Failed; return }
        }
        b.join()
        Opening.home = Opening.Home.Ready
    }

    LaunchedEffect(isDemo, blocksVersion) { load() }
    // เน็ตกลับมาแล้ว: โหลดให้เอง ไม่ต้องกดลองใหม่
    LaunchedEffect(Outbox.network) { if (error != null) load() }
    LaunchedEffect(Unit) { if (loc.hasPermission && location == null) loc.here() }
    // เข้าหรือออกจากระบบ: ที่อยู่ที่บันทึกไว้เปลี่ยน ชื่อ "สั่งจาก" จึงต้องหาใหม่
    LaunchedEffect(me?.user?.id) { loc.refreshSpot() }
    if (naming) PlaceNameSheet { naming = false }
    // จอกว้างพิมพ์จากแถบบน: รายการร้านกลายเป็นร้านที่ตรงคำค้น (หน่วงระหว่างพิมพ์ ผลเดิมค้างไว้จนผลใหม่มา)
    LaunchedEffect(q) {
        val term = q.trim()
        searchError = null
        if (term.isEmpty()) { found = null; return@LaunchedEffect }
        delay(250)
        try { found = FoodFound(term, FoodFound.reply(term), shops.orEmpty(), isDemo) } catch (e: kotlinx.coroutines.CancellationException) { throw e } catch (e: Exception) { searchError = e.message }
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
            .sortedWith(compareByDescending<ShopSummary> { it.rating ?: 0.0 }.thenBy { it.queueCount }).take(8)
    }
    // มือถือค้นหาที่หน้าค้นหา คำที่พิมพ์ค้างบนจอกว้างไม่กรองรายการ
    val screen = LocalScreen.current
    val searching = screen.wide && q.isNotBlank()
    val shown = remember(shops, method, openOnly, favOnly, if (favOnly) favIds else null, cuisine, searching, found, sortBy, location) {
        val far = HashMap<String, Double>()
        shops.orEmpty().filter { s ->
            (method == "all" || s.methods.has(method)) && (!openOnly || s.isOpen) && (!favOnly || s.id in favIds) &&
                (if (searching) found?.has(s.id) == true else cuisine == null || cuisine in s.kinds)
        }.onEach { far[it.id] = loc.distance(it.lat, it.lng) ?: 1e9 }.sortedWith { a, b ->
            // ร้านเปิดก่อนเสมอ → (เลือกเรียง) คิวน้อยสุด / ใกล้สุด → ระยะใกล้ (โฆษณาไม่ดันลำดับ ขึ้นเป็นการ์ดแยกด้านบนแทน)
            if (a.isOpen != b.isOpen) return@sortedWith if (a.isOpen) -1 else 1
            if (sortBy == "wait" && a.queueCount != b.queueCount) return@sortedWith a.queueCount.compareTo(b.queueCount)
            val f = found
            if (searching && sortBy != "near" && f != null) return@sortedWith f.order(a.id).compareTo(f.order(b.id))
            far.getValue(a.id).compareTo(far.getValue(b.id))
        }
    }
    // การ์ดโฆษณาด้านบนรายการ (ร้านที่เปิดอยู่และตรงตัวกรอง ไม่เกิน 2 ร้าน) · ร้านเดียวกันยังอยู่ตำแหน่งจริงด้านล่างแบบไม่มีป้าย
    val adShops = remember(shown) { if (searching && found?.isEmpty != false) emptyList() else shown.filter { it.sponsored == true && it.isOpen }.take(Ads.AD_CARDS) }
    val openCount = remember(shops) { shops?.count { it.isOpen } ?: 0 }
    val greeting = when {
        shops == null -> "วันนี้กินอะไรดี?"
        openCount > 0 -> "วันนี้กินอะไรดี? เปิดอยู่ $openCount ร้าน"
        else -> "ตอนนี้ร้านปิดหมด ดูเมนูไว้ก่อนได้"
    }
    val placeText = spotName ?: placeName ?: if (location != null) "ตำแหน่งปัจจุบัน" else "ร้านหลัง มจพ."

    val listHead: @Composable () -> Unit = {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            val f = found
            if (searching) { if (f != null) SearchNote(f, shown.size) } else Row(verticalAlignment = Alignment.CenterVertically) {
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
            val e = error
            if (e != null && shops == null && !searching) LoadError(e) { load() } else ErrorBanner(e ?: searchError)
            if ((shops == null && e == null) || (searching && f == null && searchError == null)) Loading()
            else if (shown.isEmpty() && shops != null && !(searching && f?.isEmpty != false)) EmptyState(
                if (favOnly && favIds.isEmpty()) "ยังไม่มีร้านโปรด" else "ยังไม่มีร้านที่ตรงกับที่ค้นหา",
                if (favOnly && favIds.isEmpty()) "กดรูปหัวใจที่ร้านเพื่อเก็บไว้" else null,
                Icons.Outlined.Storefront,
            )
        }
    }
    val shopCard: @Composable (ShopSummary, Boolean, Modifier) -> Unit = { s, ad, m ->
        if (ad) LaunchedEffect(s.id) { Ads.seeAdCard(s.id) }
        val onFav = {
            if (me?.user != null) {
                if (!ad) haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                AppState.favorites.toggle(s.id)
            } else nav.navigate(Routes.LOGIN)
        }
        val hit = if (searching && !ad) found?.hit(s.id) else null
        if (hit != null) FoundShopCard(s, loc.distanceText(s.lat, s.lng), hit, s.id in favIds, m, onFav) { nav.navigate(Routes.shop(s.id)) }
        else ShopCard(s, distance = loc.distanceText(s.lat, s.lng), fav = s.id in favIds, modifier = m, ad = ad, onFav = onFav, onItem = if (screen.wide) null else ({ id -> if (ad) Ads.tapAdCard(s.id); nav.navigate(Routes.menu(s.id, id)) })) {
            if (ad) Ads.tapAdCard(s.id)
            nav.navigate(Routes.shop(s.id))
        }
    }
    fun pickCuisine(name: String) {
        haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
        cuisine = if (cuisine == name) null else name
    }

    // จอกว้าง (แบบ C2-HomeB): ร้านทางซ้าย ออเดอร์ที่กำลังทำ จับฉลาก และสั่งอีกครั้งทางขวา
    if (screen.wide) {
        val uid = me?.user?.id
        val columns = minOf(3, rememberColumns(min = 340.dp, side = 0.dp, width = if (screen.roomy) screen.pane - 306.dp - GAP else screen.pane))
        Row(Modifier.fillMaxSize().padding(horizontal = EDGE), horizontalArrangement = Arrangement.spacedBy(GAP)) {
            PullToRefreshBox(refreshing, { scope.launch { refreshing = true; load(); refreshing = false } }, Modifier.weight(1f).fillMaxHeight()) {
                LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = 32.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                    if (isDemo) item(key = "demo") { NoteBox("คุณใช้บัญชีทดลอง สั่งได้เฉพาะร้านทดลอง ออเดอร์ไม่ใช่ของจริง", Tone.Warn) }
                    item(key = "head") {
                        Row(Modifier.fillMaxWidth().heightIn(min = 44.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            T(greeting, b(if (screen.window < 900.dp) 19 else 22, W7), modifier = Modifier.weight(1f), lines = 1)
                            methods.forEach { m -> Chip(m.second, method == m.first) { method = m.first } }
                            FilterMenu(
                                openOnly, { openOnly = it }, sortBy,
                                { sortBy = it; if (it == "near" && location == null) askLocation() },
                                favOnly,
                                { if (me?.user != null) favOnly = it else nav.navigate(Routes.LOGIN) },
                                round = true,
                            )
                        }
                    }
                    if (!searching) {
                        if (!screen.roomy) item(key = "live") {
                            Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                                if (uid != null) LiveOrderBar(uid, Modifier.weight(1f))
                                SpinEntry(Modifier.weight(1f)) { nav.navigate(Routes.SPIN) }
                            }
                        }
                        item(key = "banners") {
                            Row(horizontalArrangement = Arrangement.spacedBy(20.dp)) {
                                Column(Modifier.width(if (screen.window < 800.dp) 432.dp else 468.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                                    Row(Modifier.fillMaxWidth().height(28.dp), verticalAlignment = Alignment.CenterVertically) {
                                        Text("หมวดหมู่", style = KType.title3, color = c.ink, modifier = Modifier.weight(1f))
                                        if (cuisine != null) Text("ดูทั้งหมด", style = KType.subheadline.medium(), color = c.brand, modifier = Modifier.clip(CircleShape).clickable { cuisine = null }.padding(horizontal = 10.dp, vertical = 4.dp))
                                    }
                                    Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                        cuisines.forEach { (name, icon) -> CuisineButton(name, icon, cuisine == name) { pickCuisine(name) } }
                                    }
                                }
                                Box(Modifier.weight(1f)) { PromoCarousel(openBanners, 138.dp, 0.dp) }
                            }
                        }
                        if (!screen.roomy && uid != null) item(key = "again-$uid") { OrderAgainRow(uid) }
                    }
                    item(key = "list-head") { listHead() }
                    grid(adShops.map { true to it } + shown.map { false to it }, columns, { (ad, s) -> if (ad) "ad-" + s.id else s.id }, "shop") { (ad, s) -> shopCard(s, ad, Modifier) }
                }
            }
            if (screen.roomy) Column(Modifier.width(306.dp).fillMaxHeight().verticalScroll(rememberScrollState()).padding(bottom = 32.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                if (uid != null) LiveOrderBar(uid, Modifier.fillMaxWidth())
                SpinEntry(Modifier) { nav.navigate(Routes.SPIN) }
                if (uid != null) OrderAgainRow(uid, column = true)
            }
        }
        return
    }

    // แผงกรองใต้ชิปวิธีรับ (มือถือ)
    var filtering by rememberSaveable { mutableStateOf(false) }
    val toTab = LocalTab.current
    fun sort(k: String) { sortBy = k; if (k == "near" && location == null) askLocation() }
    fun favs(on: Boolean) { if (me?.user != null) favOnly = on else nav.navigate(Routes.LOGIN) }

    PintoPull({ load() }, Modifier.fillMaxSize().background(c.bgSoft)) {
        LazyColumn(
            Modifier.fillMaxSize().statusBarsPadding(),
            contentPadding = PaddingValues(top = 8.dp, bottom = 90.dp),
            verticalArrangement = Arrangement.spacedBy(22.dp),
        ) {
            item(key = "head") {
                Column(Modifier.padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f).clip(RoundedCornerShape(10.dp)).clickable(onClickLabel = if (location == null) "ใช้ตำแหน่งปัจจุบัน" else "ตั้งชื่อที่นี่") { if (location == null) askLocation() else naming = true }) {
                            Text("สั่งจาก", style = KType.caption, color = c.muted)
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                Icon(if (location == null) Icons.Outlined.LocationSearching else Icons.Filled.MyLocation, null, tint = c.brand, modifier = Modifier.size(18.dp))
                                Text(placeText, style = KType.headline, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
                                Icon(Icons.Filled.KeyboardArrowDown, null, tint = c.ink, modifier = Modifier.size(18.dp))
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
                    PhoneSearchRow(filtering, openOnly || favOnly || sortBy != "auto", { nav.navigate(Routes.SEARCH) }) { filtering = !filtering }
                    Column {
                        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            items(methods) { m -> Chip(m.second, method == m.first) { method = m.first } }
                        }
                        AnimatedVisibility(filtering, enter = expandVertically(slide()) + fadeIn(tween(200)), exit = shrinkVertically(slide()) + fadeOut(tween(150))) {
                            Row(Modifier.horizontalScroll(rememberScrollState()).padding(top = 14.dp), Arrangement.spacedBy(8.dp)) {
                                Chip("เปิดอยู่ตอนนี้", openOnly) { openOnly = !openOnly }
                                Chip("คิวน้อยสุด", sortBy == "wait") { sort(if (sortBy == "wait") "auto" else "wait") }
                                Chip("ใกล้สุด", sortBy == "near") { sort(if (sortBy == "near") "auto" else "near") }
                                Chip("ร้านโปรด", favOnly) { favs(!favOnly) }
                            }
                        }
                    }
                    if (!shops.isNullOrEmpty() && openCount == 0) Text("ตอนนี้ร้านปิดหมด ดูเมนูไว้ก่อนได้", style = KType.footnote, color = c.muted)
                }
            }
            // ต่อเน็ตไม่ได้และยังไม่เคยมีรายการร้าน: เหลือแค่หัวกับปุ่มลองใหม่ ไม่โชว์ส่วนที่ว่าง
            val down = error
            if (down != null && shops == null) {
                item(key = "down") { HomeDown(down, if (me?.user != null) ({ toTab(2) }) else null) { load() } }
                return@LazyColumn
            }
            if (isDemo) item(key = "demo") { NoteBox("คุณใช้บัญชีทดลอง สั่งได้เฉพาะร้านทดลอง ออเดอร์ไม่ใช่ของจริง", Tone.Warn, Modifier.padding(horizontal = 16.dp)) }
            // หมวดหมู่มาก่อนแบนเนอร์ · ค้นหาอยู่ที่หน้าค้นหา
            item(key = "cuisines") {
                // ชิดแถวปุ่มด้านบนกว่าช่วงอื่น
                Column(Modifier.tuckUp(8.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    SectionTitle("หมวดหมู่", if (cuisine == null) null else "ดูทั้งหมด") { cuisine = null }
                    LazyRow(contentPadding = PaddingValues(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                        items(cuisines) { (name, icon) -> CuisineButton(name, icon, cuisine == name) { pickCuisine(name) } }
                    }
                }
            }
            item(key = "banners") { PromoCarousel(openBanners) }
            // อยู่ช่องเดียวกัน: ยังไม่เคยสั่ง = ไม่เหลือที่ว่าง
            item(key = "again-spin") {
                Column(verticalArrangement = Arrangement.spacedBy(22.dp)) {
                    me?.user?.let { u -> OrderAgainRow(u.id) }
                    SpinEntry(Modifier.padding(horizontal = 16.dp)) { toTab(1) }
                }
            }
            if (cuisine == null && popular.isNotEmpty()) item(key = "popular") {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    SectionTitle("ยอดนิยมใกล้คุณ")
                    LazyRow(contentPadding = PaddingValues(horizontal = 16.dp, vertical = 6.dp), horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                        items(popular, key = { it.id }) { s -> PopularCard(s) { nav.navigate(Routes.shop(s.id)) } }
                    }
                }
            }
            item(key = "list-head") { Box(Modifier.padding(horizontal = 16.dp)) { listHead() } }
            // โฆษณาขึ้นก่อน แล้วต่อด้วยร้านตามลำดับ (ร้านเดียวกันอยู่ได้ทั้งสองที่)
            items(adShops, key = { "ad-" + it.id }, contentType = { "shop" }) { s -> shopCard(s, true, Modifier.padding(horizontal = 16.dp)) }
            items(shown, key = { it.id }, contentType = { "shop" }) { s -> shopCard(s, false, Modifier.padding(horizontal = 16.dp)) }
        }
        OrderStatusBar()
    }
}

/** หน้าแรกตอนโหลดร้านไม่ได้เลย: ปิ่นโตว่าง ปุ่มลองใหม่ · onOrders = ไปดูออเดอร์ที่กำลังทำ (ต้องรู้แล้วว่าใครใช้) */
@Composable
private fun HomeDown(message: String, onOrders: (() -> Unit)?, retry: suspend () -> Unit) {
    val c = K.colors
    val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }
    val off = message == com.kintaewnee.customer.api.OFFLINE
    Column(Modifier.fillMaxWidth().padding(start = 32.dp, end = 32.dp, top = 14.dp), Arrangement.spacedBy(8.dp), Alignment.CenterHorizontally) {
        com.kintaewnee.customer.ui.components.Pinto(134.dp, tiers = List(3) { com.kintaewnee.customer.ui.components.Tier.Empty })
        Text(if (off) "ต่อเน็ตไม่ได้" else "โหลดร้านไม่ได้", style = KType.title2, color = c.ink, modifier = Modifier.padding(top = 16.dp))
        Text(if (off) "เช็กเน็ตแล้วลองใหม่ พอเน็ตกลับมาจะโหลดให้เอง" else message, style = KType.subheadline, color = c.muted, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
        com.kintaewnee.customer.ui.components.PillButton(
            if (busy) "กำลังลองใหม่…" else "ลองใหม่", { scope.launch { busy = true; try { retry() } finally { busy = false } } },
            Modifier.padding(top = 16.dp), enabled = !busy,
        )
        if (onOrders != null) com.kintaewnee.customer.ui.components.TextLink("ดูออเดอร์ที่กำลังทำ", onOrders)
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
private fun CuisineButton(name: String, icon: ImageVector, on: Boolean, onClick: () -> Unit) {
    val c = K.colors
    Column(
        Modifier.width(72.dp).clip(RoundedCornerShape(12.dp)).clickable(onClick = onClick),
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

/** ปุ่มตัวกรอง (เปิดอยู่ · เรียง · ร้านโปรด) */
@Composable
private fun FilterMenu(
    openOnly: Boolean, setOpenOnly: (Boolean) -> Unit,
    sortBy: String, setSort: (String) -> Unit,
    favOnly: Boolean, setFavOnly: (Boolean) -> Unit, round: Boolean = false,
) {
    val c = K.colors
    var open by remember { mutableStateOf(false) }
    Box {
        Box(
            Modifier.size(if (round) 44.dp else 50.dp).clip(RoundedCornerShape(if (round) 22.dp else 16.dp)).background(c.surface).clickable { open = true },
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
            listOf("auto" to "แนะนำ", "wait" to "คิวน้อยสุด", "near" to "ใกล้สุด").forEach { (k, label) ->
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

/** ขยับขึ้น by โดยไม่ทิ้งช่องว่างไว้ข้างล่าง */
private fun Modifier.tuckUp(by: Dp) = layout { m, c ->
    val p = m.measure(c)
    val d = by.roundToPx()
    layout(p.width, p.height - d) { p.place(0, -d) }
}

/** การ์ดร้านในรายการ: แถวเล็ก รูปซ้าย ข้อมูลขวา หัวใจมุมขวา · onItem = มีแถวเมนูขายดีใต้ข้อมูลร้าน (มือถือ) แตะแล้วเปิดเมนูนั้น */
@Composable
fun ShopCard(
    shop: ShopSummary, distance: String?, fav: Boolean, modifier: Modifier = Modifier, ad: Boolean = false, bare: Boolean = false,
    onFav: () -> Unit, onItem: ((String) -> Unit)? = null, onClick: () -> Unit,
) {
    val c = K.colors
    val shape = RoundedCornerShape(K.radius)
    Column(
        modifier.fillMaxWidth()
            .then(if (c.dark || bare) Modifier else Modifier.shadow(5.dp, shape, ambientColor = Color.Black.copy(alpha = 0.05f), spotColor = Color.Black.copy(alpha = 0.06f)))
            .then(if (bare) Modifier else Modifier.clip(shape).background(c.surface)),
    ) {
        Box {
            ShopCardInfo(shop, distance, ad, Modifier.clickable(onClick = onClick))
            IconButton(onClick = onFav, modifier = Modifier.align(Alignment.TopEnd).size(48.dp)) {
                HeartIcon(fav, if (fav) "เอา ${shop.name} ออกจากร้านโปรด" else "เก็บ ${shop.name} เป็นร้านโปรด")
            }
        }
        if (onItem != null && !shop.topItems.isNullOrEmpty()) TopItems(shop, onItem)
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ShopCardInfo(shop: ShopSummary, distance: String?, ad: Boolean, modifier: Modifier) {
    val c = K.colors
    Row(modifier.fillMaxWidth().padding(12.dp).alpha(if (shop.isOpen) 1f else 0.7f), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Box(Modifier.size(84.dp).clip(RoundedCornerShape(14.dp))) {
            RemoteImage(shop.imageUrl, Modifier.fillMaxSize())
            if (!shop.isOpen) Pill("ปิดอยู่", modifier = Modifier.align(Alignment.BottomStart).padding(5.dp))
        }
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(5.dp)) {
            Row(Modifier.padding(end = 32.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(shop.name, style = KType.headline, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
                if (ad) Tag("โฆษณา")
            }
            val sub = listOfNotNull(shop.kinds.joinToString(", ").ifEmpty { shop.description }, distance).filter { it.isNotEmpty() }.joinToString(" · ")
            if (sub.isNotEmpty()) Text(sub, style = KType.footnote, color = c.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
            // ที่แคบหรือตัวอักษรใหญ่: ตกลงบรรทัดใหม่
            FlowRow(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                InfoChip(Icons.Outlined.AccessTime, if (!shop.isOpen) "ปิดอยู่" else shop.queueText, if (shop.queueCount > 0) ChipTone.Warn else ChipTone.Ok)
                if (shop.methods.delivery) InfoChip(Icons.Outlined.DeliveryDining, "ร้านส่ง", ChipTone.Brand)
                else if (shop.methods.pickup) InfoChip(Icons.Outlined.ShoppingBag, "รับที่ร้าน")
                else if (shop.methods.dinein) InfoChip(Icons.Outlined.Restaurant, "กินที่ร้าน")
                Stars(shop)
            }
            val d = remember(shop.delivery) { shop.delivery?.text }
            if (shop.methods.delivery && !d.isNullOrEmpty()) Text(d, style = KType.caption, color = c.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}

/** คะแนนในแถวเดียวกับคิว · ยังไม่มีรีวิว = "ใหม่" */
@Composable
private fun Stars(shop: ShopSummary) {
    val c = K.colors
    val score = shop.rating?.let { String.format(Locale.US, "%.1f", it) }
    Row(
        Modifier.clip(CircleShape).background(c.fill).padding(horizontal = 8.dp, vertical = 3.dp).clearAndSetSemantics { contentDescription = if (score != null) "คะแนน $score จาก 5" else "ร้านใหม่" },
        Arrangement.spacedBy(3.dp), Alignment.CenterVertically,
    ) {
        Text("★", style = KType.caption.medium(), color = Color(0xFFF59E0B))
        Text(score ?: "ใหม่", style = KType.caption.medium(), color = c.ink, maxLines = 1)
        val n = shop.ratingCount ?: 0
        if (score != null && n > 0) Text("($n)", style = KType.caption, color = c.muted, maxLines = 1)
    }
}

/** เมนูขายดีใต้ข้อมูลร้าน ปัดดูได้ */
@Composable
private fun TopItems(shop: ShopSummary, onItem: (String) -> Unit) {
    val c = K.colors
    // ตัวอักษรใหญ่: ช่องกว้างขึ้นตาม ชื่อเมนูจะได้ยังอ่านออก
    val wide = 148.dp * androidx.compose.ui.platform.LocalDensity.current.fontScale.coerceIn(1f, 1.6f)
    Row(
        Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(start = 12.dp, end = 12.dp, bottom = 12.dp).alpha(if (shop.isOpen) 1f else 0.7f),
        Arrangement.spacedBy(8.dp),
    ) {
        shop.topItems.orEmpty().forEach { m ->
            Row(
                Modifier.width(wide).clip(RoundedCornerShape(14.dp)).background(c.bgSoft).clickable(onClickLabel = "ดูเมนูนี้") { onItem(m.id) }.padding(6.dp),
                Arrangement.spacedBy(8.dp), Alignment.CenterVertically,
            ) {
                RemoteImage(m.imageUrl, Modifier.size(44.dp).clip(RoundedCornerShape(10.dp)))
                Column(Modifier.weight(1f)) {
                    Text(m.name, style = KType.footnote, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(baht(m.price), style = KType.footnote.semibold(), color = c.ink, maxLines = 1)
                }
            }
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
            Text((if (shop.rating != null) "· " else "") + shop.queueText, style = KType.caption, color = c.muted)
        }
        if (shop.methods.delivery) Text("มีส่ง", style = KType.caption.semibold(), color = c.ok)
        else Text(if (shop.methods.dinein) "กินที่ร้านได้" else "รับที่ร้าน", style = KType.caption, color = c.muted)
    }
}

/** ทางเข้าจับฉลาก (เขย่าปิ่นโต ได้ร้านเดียว) เหมือน iOS */
@Composable
private fun SpinEntry(modifier: Modifier, onClick: () -> Unit) {
    val c = K.colors
    com.kintaewnee.customer.ui.components.Card(modifier.clickable(onClick = onClick)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
            Pinto(56.dp)
            Column(Modifier.weight(1f)) {
                Text("คิดไม่ออก? เขย่าปิ่นโตเลย", style = KType.headline, color = c.ink)
                Text("เขย่าเครื่องหรือแตะปิ่นโต ได้ร้านเดียวไปเลย", style = KType.footnote, color = c.muted)
            }
            Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, null, tint = c.muted)
        }
    }
}

/** แบนเนอร์ใหญ่ด้านบน: โฆษณาร้าน (เลื่อนเองทุก 6 วินาที) · ไม่มีโฆษณา = การ์ดแนะนำของแอป */
@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun PromoCarousel(banners: List<Banner>, height: Dp = 170.dp, side: Dp = 16.dp) {
    val c = K.colors
    val nav = LocalNav.current
    if (banners.isEmpty()) {
        Row(
            Modifier.padding(horizontal = side).fillMaxWidth().heightIn(min = height)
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
        HorizontalPager(pager, contentPadding = PaddingValues(horizontal = side), pageSpacing = 10.dp, modifier = Modifier.height(height)) { i ->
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
