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

private val starters = listOf("ข้าวมันไก่", "ก๋วยเตี๋ยว", "ส้มตำ", "ข้าวผัด")

/** ค้นหาเต็มหน้า (มือถือ): คำที่ค้นล่าสุด · เมนูจากทุกร้าน (/search) และร้านที่ชื่อตรง · ไม่เจอ = บอกวิธีลองต่อ */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SearchScreen() {
    val c = K.colors
    val nav = LocalNav.current
    val loc = AppState.location
    val ctx = LocalContext.current
    val prefs = remember { ctx.getSharedPreferences("ktn.search", android.content.Context.MODE_PRIVATE) }
    val focus = remember { FocusRequester() }
    val keys = LocalFocusManager.current
    var typing by remember { mutableStateOf(false) }
    var q by rememberSaveable { mutableStateOf("") }
    var hits by remember { mutableStateOf<List<MenuHit>>(emptyList()) }
    var searched by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    var recent by remember { mutableStateOf(prefs.getString("recent", "").orEmpty().split("\n").filter { it.isNotEmpty() }) }
    val all = remember { Api.last<ShopsResponse>("/shops")?.shops.orEmpty() }
    val term = q.trim()
    val shops = remember(term) { if (term.isEmpty()) emptyList() else all.filter { it.name.contains(term, true) || it.cuisine.orEmpty().contains(term, true) } }

    fun keep() {
        if (term.length < 2) return
        recent = (listOf(term) + recent.filter { it != term }).take(6)
        prefs.edit().putString("recent", recent.joinToString("\n")).apply()
    }
    LaunchedEffect(Unit) { if (q.isEmpty()) focus.requestFocus() }
    // หน่วง 300ms ระหว่างพิมพ์
    LaunchedEffect(term) {
        error = null
        if (term.isEmpty()) { hits = emptyList(); searched = ""; return@LaunchedEffect }
        delay(300)
        try {
            hits = Api.get<SearchResponse>("/search?q=" + java.net.URLEncoder.encode(term, "UTF-8")).items.sortedByDescending { if (it.shopOpen && it.available) 1 else 0 }.take(30)
            searched = term
        } catch (e: kotlinx.coroutines.CancellationException) { throw e } catch (e: Exception) { hits = emptyList(); error = e.message }
    }

    Column(Modifier.fillMaxSize().background(c.bgSoft).statusBarsPadding().imePadding()) {
        Row(Modifier.padding(start = 6.dp, end = 16.dp, top = 6.dp, bottom = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(2.dp)) {
            BackRound({ nav.popBackStack() }, bg = Color.Transparent)
            Row(
                Modifier.weight(1f).height(46.dp).clip(CircleShape).background(c.surface).border(if (typing) 2.dp else 1.dp, if (typing) c.ink else c.line, CircleShape).padding(horizontal = 14.dp),
                Arrangement.spacedBy(8.dp), Alignment.CenterVertically,
            ) {
                Icon(Icons.Outlined.Search, null, Modifier.size(20.dp), tint = c.ink)
                BareField(q, { q = it }, "ค้นหาร้านหรือเมนู", Modifier.weight(1f).focusRequester(focus).onFocusChanged { typing = it.hasFocus }, single = true, keyboard = KeyboardOptions(imeAction = ImeAction.Search), onDone = { keep(); keys.clearFocus() })
                if (q.isNotEmpty()) Icon(Icons.Filled.Cancel, "ล้างคำค้นหา", Modifier.size(22.dp).clip(CircleShape).clickable { q = ""; focus.requestFocus() }, tint = c.muted)
            }
        }
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 24.dp).navigationBarsPadding(), Arrangement.spacedBy(14.dp)) {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                recent.ifEmpty { starters }.forEach { w ->
                    Box(Modifier.pressable { q = w; keys.clearFocus() }.height(38.dp).clip(CircleShape).background(if (c.dark) c.fill else P.track).padding(horizontal = 14.dp), Alignment.Center) {
                        Text(w, style = KType.subheadline.semibold(), color = c.ink)
                    }
                }
            }
            ErrorBanner(error)
            when {
                term.isEmpty() -> {}
                shops.isNotEmpty() || hits.isNotEmpty() -> RowGroup {
                    fun open(id: String) { keep(); nav.navigate(Routes.shop(id)) }
                    shops.forEachIndexed { i, s ->
                        if (i > 0) RowLine()
                        SearchRow(s.imageUrl, s.name, listOfNotNull(s.cuisine, loc.distanceText(s.lat, s.lng)).joinToString(" "), if (s.isOpen) "${s.waitMinutes} นาที" else "ปิดอยู่", !s.isOpen) { open(s.id) }
                    }
                    hits.forEachIndexed { i, h ->
                        if (i > 0 || shops.isNotEmpty()) RowLine()
                        val far = all.firstOrNull { it.id == h.shopId }?.let { loc.distanceText(it.lat, it.lng) }
                        SearchRow(h.imageUrl, h.name, listOfNotNull(h.shopName, far).joinToString(" "), if (!h.available) "หมด" else if (!h.shopOpen) "ปิดอยู่" else baht(h.price), !h.available || !h.shopOpen) { open(h.shopId) }
                    }
                }
                searched == term && error == null -> Column(Modifier.fillMaxWidth().padding(vertical = 50.dp), Arrangement.spacedBy(8.dp), Alignment.CenterHorizontally) {
                    Text("ไม่เจอเมนูนี้แถวนี้", style = KType.title3, color = c.ink)
                    Text("ลองคำสั้นลง หรือดูร้านที่เปิดอยู่", style = KType.callout, color = c.muted)
                }
                error == null -> Loading()
            }
        }
    }
}

@Composable
private fun SearchRow(image: String?, name: String, sub: String, right: String, dim: Boolean, onClick: () -> Unit) {
    val c = K.colors
    Row(
        Modifier.fillMaxWidth().clickable(role = Role.Button, onClick = onClick).heightIn(min = 76.dp).padding(horizontal = 16.dp, vertical = 10.dp).alpha(if (dim) 0.6f else 1f),
        Arrangement.spacedBy(12.dp), Alignment.CenterVertically,
    ) {
        Thumb(image, 56.dp)
        Column(Modifier.weight(1f)) {
            Text(name, style = KType.headline, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
            if (sub.isNotEmpty()) Text(sub, style = KType.footnote, color = c.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        Text(right, style = KType.callout.bold(), color = if (dim) c.muted else c.ink)
    }
}
