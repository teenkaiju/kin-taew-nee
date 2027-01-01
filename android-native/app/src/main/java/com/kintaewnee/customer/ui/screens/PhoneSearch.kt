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

/**
 * ค้นหาเต็มหน้า (มือถือ) · เหมือน iOS Views/PhoneSearch.swift
 * ยังไม่พิมพ์ = คำที่ค้นล่าสุดและหมวดที่มีร้านขาย · ระหว่างพิมพ์ = คำแนะนำ · กดค้นหา = รายการร้าน พร้อมเมนูที่ตรงในแต่ละร้าน
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SearchScreen() {
    val c = K.colors
    val nav = LocalNav.current
    val loc = AppState.location
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val prefs = remember { ctx.getSharedPreferences("ktn.search", android.content.Context.MODE_PRIVATE) }
    val focus = remember { FocusRequester() }
    val keys = LocalFocusManager.current
    val me by AppState.session.me.collectAsState()
    val favIds by AppState.favorites.ids.collectAsState()
    val here by loc.location.collectAsState()
    val locError by loc.error.collectAsState()
    val locDenied by loc.denied.collectAsState()
    var typing by remember { mutableStateOf(false) }
    var q by rememberSaveable { mutableStateOf("") }
    var sent by rememberSaveable { mutableStateOf("") }
    var suggest by remember { mutableStateOf<List<FoodSuggestion>>(emptyList()) }
    // หมวดที่มีร้านขาย โชว์ตอนช่องยังว่าง · จำของรอบก่อนไว้ เปิดมาเห็นทันที
    var groups by remember { mutableStateOf(Api.last<SearchResponse>(FoodFound.GROUPS)?.suggest.orEmpty()) }
    var found by remember { mutableStateOf<FoodFound?>(null) }
    // ร้านที่ตรงกับคำที่กำลังพิมพ์ ขึ้นใต้คำแนะนำ
    var hint by remember { mutableStateOf<FoodFound?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var openOnly by rememberSaveable { mutableStateOf(false) }
    var near by rememberSaveable { mutableStateOf(false) }
    var deliver by rememberSaveable { mutableStateOf(false) }
    var recent by remember { mutableStateOf(prefs.getString("recent", "").orEmpty().split("\n").filter { it.isNotEmpty() }) }
    var all by remember { mutableStateOf(Api.last<ShopsResponse>("/shops")?.shops.orEmpty()) }
    val isDemo = me?.user?.isDemo == true
    val word = q.trim()
    // พิมพ์ค้างไว้แล้วปิดแป้นพิมพ์ ก็ยังเห็นคำแนะนำ
    val asking = typing || sent.isEmpty() || word != sent

    fun save(list: List<String>) {
        recent = list
        prefs.edit().putString("recent", list.joinToString("\n")).apply()
    }
    fun go(raw: String) {
        val w = raw.trim()
        if (w.isEmpty()) return
        q = w
        if (sent != w) found = null
        sent = w
        keys.clearFocus()
        if (w.length >= 2) save((listOf(w) + recent.filter { it != w }).take(6))
    }
    suspend fun search() {
        error = null
        if (sent.isEmpty()) return
        try { found = FoodFound(sent, FoodFound.reply(sent), all, isDemo) } catch (e: kotlinx.coroutines.CancellationException) { throw e } catch (e: Exception) { error = e.message }
    }
    LaunchedEffect(Unit) { if (q.isEmpty()) focus.requestFocus() }
    LaunchedEffect(isDemo) {
        val list = Api.last<ShopsResponse>("/shops")?.shops ?: runCatching { Api.fetch<ShopsResponse>("/shops", keep = true).shops }.getOrDefault(emptyList())
        all = if (isDemo) runCatching { Api.get<ShopsResponse>("/demo/shops").shops }.getOrDefault(emptyList()).let { demo -> demo + list.filter { s -> demo.none { it.id == s.id } } } else list
    }
    LaunchedEffect(Unit) {
        for (wait in listOf(0L, 2000L, 5000L)) {
            delay(wait)
            runCatching { Api.fetch<SearchResponse>(FoodFound.GROUPS).suggest }.getOrNull()?.let { groups = it; return@LaunchedEffect }
        }
    }
    // หน่วงระหว่างพิมพ์ · โหลดไม่ได้ก็แค่ไม่ขึ้น ยังกดค้นหาได้
    LaunchedEffect(word) {
        if (word.isEmpty()) { suggest = emptyList(); hint = null; return@LaunchedEffect }
        delay(150)
        try { FoodFound.reply(word).let { suggest = it.suggest; hint = FoodFound(word, it, all, isDemo) } } catch (e: kotlinx.coroutines.CancellationException) { throw e } catch (_: Exception) {}
    }
    LaunchedEffect(sent, all) { search() }
    val askLocation = rememberLocationRequest { ok -> if (ok) scope.launch { loc.here() } else loc.onDenied() }

    Column(Modifier.fillMaxSize().background(c.bgSoft).statusBarsPadding().imePadding()) {
        Row(Modifier.padding(start = 6.dp, end = 16.dp, top = 6.dp, bottom = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(2.dp)) {
            BackRound({ nav.popBackStack() }, bg = Color.Transparent)
            Row(
                Modifier.weight(1f).heightIn(min = 48.dp).clip(CircleShape).background(c.surface).border(if (typing) 2.dp else 1.dp, if (typing) c.ink else c.line, CircleShape).padding(horizontal = 14.dp),
                Arrangement.spacedBy(8.dp), Alignment.CenterVertically,
            ) {
                Icon(Icons.Outlined.Search, null, Modifier.size(20.dp), tint = c.ink)
                BareField(q, { q = it }, "ค้นหาร้านหรือเมนู", Modifier.weight(1f).focusRequester(focus).onFocusChanged { typing = it.hasFocus }, single = true, keyboard = KeyboardOptions(imeAction = ImeAction.Search), onDone = { go(q) })
                if (q.isNotEmpty()) Icon(Icons.Filled.Cancel, "ล้างคำค้นหา", Modifier.size(22.dp).clip(CircleShape).clickable { q = ""; focus.requestFocus() }, tint = c.muted)
            }
        }
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 24.dp).navigationBarsPadding(), Arrangement.spacedBy(14.dp)) {
            when {
                // ยังไม่พิมพ์: คำล่าสุดและหมวด
                asking && word.isEmpty() -> {
                    if (recent.isNotEmpty()) Column {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text("ค้นล่าสุด", style = KType.headline, color = c.ink, modifier = Modifier.weight(1f).semantics { heading() })
                            TextLink("ล้าง", { save(emptyList()) }, color = c.muted)
                        }
                        Words(recent) { go(it) }
                    }
                    if (groups.isNotEmpty()) Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Text("วันนี้กินอะไรดี?", style = KType.headline, color = c.ink, modifier = Modifier.semantics { heading() })
                        Words(groups.map { it.text }) { go(it) }
                    }
                }
                // ระหว่างพิมพ์: คำแนะนำ
                asking -> { RowGroup {
                    suggest.filter { it.text != word }.forEach { s ->
                        val shop = s.shopId.takeIf { s.kind == "shop" }
                        SuggestRow(if (shop != null) Icons.Outlined.Storefront else Icons.Outlined.Search, completed(s.text, word, c.muted), if (shop != null) "ร้าน" else "${s.shops} ร้าน") {
                            if (shop != null) nav.navigate(Routes.shop(shop)) else go(s.text)
                        }
                        RowLine()
                    }
                    SuggestRow(Icons.Outlined.Search, androidx.compose.ui.text.AnnotatedString("ค้นหา “$word”"), "") { go(word) }
                }
                    val h = hint?.takeIf { !it.isEmpty && it.term == word }
                    val match = remember(h, all) { if (h == null) emptyList() else all.filter { h.has(it.id) }.sortedWith(compareByDescending<ShopSummary> { it.isOpen }.thenBy { h.order(it.id) }).take(5) }
                    if (h != null && match.isNotEmpty()) {
                        Text("ร้านที่ตรงกัน", style = KType.callout.semibold(), color = c.ink, modifier = Modifier.semantics { heading() })
                        RowGroup {
                            match.forEachIndexed { i, s ->
                                if (i > 0) RowLine()
                                MatchRow(s, h.hit(s.id), loc.distanceText(s.lat, s.lng)) { nav.navigate(Routes.shop(s.id)) }
                            }
                        }
                    }
                }
                // กดค้นหาแล้ว: รายการร้าน
                else -> {
                    Row(Modifier.horizontalScroll(rememberScrollState()), Arrangement.spacedBy(8.dp)) {
                        Chip("เปิดอยู่ตอนนี้", openOnly) { openOnly = !openOnly }
                        Chip("ใกล้สุด", near) { near = !near; if (near && here == null) { if (loc.hasPermission) scope.launch { loc.here() } else askLocation() } }
                        Chip("ร้านส่ง", deliver) { deliver = !deliver }
                    }
                    if (near) locError?.let {
                        Text(it, style = KType.footnote, color = c.muted)
                        if (locDenied) SettingsLinkButton()
                    }
                    val f = found
                    val e = error
                    if (e != null) LoadError(e) { search() }
                    else if (f == null) Loading()
                    else {
                        val rows = remember(f, all, openOnly, near, deliver, here) {
                            all.filter { f.has(it.id) && (!openOnly || it.isOpen) && (!deliver || it.methods.delivery) }
                                .sortedWith(compareByDescending<ShopSummary> { it.isOpen }.thenBy { if (near) loc.distance(it.lat, it.lng) ?: 1e9 else 0.0 }.thenBy { f.order(it.id) })
                        }
                        SearchNote(f, rows.size)
                        rows.forEach { s ->
                            FoundShopCard(s, loc.distanceText(s.lat, s.lng), f.hit(s.id), s.id in favIds, onFav = { if (me?.user != null) AppState.favorites.toggle(s.id) else nav.navigate(Routes.LOGIN) }) { nav.navigate(Routes.shop(s.id)) }
                        }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Words(list: List<String>, onPick: (String) -> Unit) {
    val c = K.colors
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        list.forEach { w ->
            Box(Modifier.pressable { onPick(w) }.height(38.dp).clip(CircleShape).background(if (c.dark) c.fill else P.track).padding(horizontal = 14.dp), Alignment.Center) {
                Text(w, style = KType.subheadline.semibold(), color = c.ink)
            }
        }
    }
}

@Composable
private fun SuggestRow(icon: ImageVector, text: androidx.compose.ui.text.AnnotatedString, right: String, onClick: () -> Unit) {
    val c = K.colors
    Row(
        Modifier.fillMaxWidth().clickable(role = Role.Button, onClick = onClick).heightIn(min = 52.dp).padding(horizontal = 16.dp),
        Arrangement.spacedBy(12.dp), Alignment.CenterVertically,
    ) {
        Icon(icon, null, Modifier.size(22.dp), tint = c.muted)
        Text(text, style = KType.body, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
        if (right.isNotEmpty()) Text(right, style = KType.footnote, color = c.muted)
    }
}

/** ร้านที่ตรงกับคำที่กำลังพิมพ์: เมนูที่ตรงพร้อมราคา ดาว คิว ระยะ */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun MatchRow(s: ShopSummary, hit: FoundShop?, distance: String?, onClick: () -> Unit) {
    val c = K.colors
    val sub = hit?.items.orEmpty().filter { it.available }.take(3).joinToString(", ") { "${it.name} ${baht(it.price)}" }.ifEmpty { s.kinds.joinToString(", ") }
    Row(Modifier.fillMaxWidth().clickable(role = Role.Button, onClick = onClick).padding(horizontal = 16.dp, vertical = 12.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
        Thumb(s.imageUrl, 72.dp, radius = 14.dp)
        Column(Modifier.weight(1f), Arrangement.spacedBy(3.dp)) {
            Text(s.name, style = KType.callout.semibold(), color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
            if (sub.isNotEmpty()) Text(sub, style = KType.footnote, color = c.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                RatingLabel(s.rating, s.ratingCount)
                QueueText(s, KType.footnote)
                if (distance != null) Text(distance, style = KType.footnote, color = c.muted, maxLines = 1)
            }
        }
    }
}

/** ส่วนที่พิมพ์แล้วสีจาง ส่วนที่เติมให้ตัวหนา */
private fun completed(s: String, word: String, dim: Color) = androidx.compose.ui.text.buildAnnotatedString {
    val bold = androidx.compose.ui.text.SpanStyle(fontWeight = FontWeight.SemiBold)
    val i = s.indexOf(word, ignoreCase = true)
    if (i < 0) { pushStyle(bold); append(s); pop() } else {
        pushStyle(bold); append(s.substring(0, i)); pop()
        pushStyle(androidx.compose.ui.text.SpanStyle(color = dim)); append(s.substring(i, i + word.length)); pop()
        pushStyle(bold); append(s.substring(i + word.length)); pop()
    }
}
