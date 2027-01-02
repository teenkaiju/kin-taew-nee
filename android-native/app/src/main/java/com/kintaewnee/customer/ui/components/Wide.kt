package com.kintaewnee.customer.ui.components

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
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
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Cancel
import androidx.compose.material.icons.outlined.NotificationsNone
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.Placeable
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kintaewnee.customer.AppState
import com.kintaewnee.customer.R
import com.kintaewnee.customer.ui.LocalNav
import com.kintaewnee.customer.ui.Routes
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.Noto
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

// จัดหน้าสำหรับแท็บเล็ต จอพับ และหน้าต่างกว้าง (คู่กับ ios/KinTaewNee/App/Wide.swift)
// ดูจากขนาดหน้าต่างจริง ไม่ดูจากรุ่นเครื่อง: แคบกว่า 700dp หรือเตี้ยกว่า 480dp ใช้หน้าตามือถือเดิมทุกอย่าง

data class Screen(
    val window: Dp = 390.dp,
    /** ความกว้างของช่องที่หน้านี้อยู่ (หักขอบและรายการด้านข้างแล้ว) */
    val pane: Dp = 390.dp,
    val wide: Boolean = false,
) {
    /** กว้างพอสำหรับสามช่อง (แท็บเล็ตแนวนอน) */
    val roomy: Boolean get() = wide && window >= 1000.dp

    /** ความกว้างรายการด้านซ้ายของหน้าสองช่อง (แชท บัญชี) */
    val list: Dp get() = if (roomy) 300.dp else 270.dp
}

val EDGE = 16.dp
val GAP = 12.dp
val LocalScreen = compositionLocalOf { Screen() }

/** อยู่ในช่องขวาของหน้าสองช่อง: ใช้หน้าแบบคอลัมน์เดียว ไม่แบ่งช่องซ้อนอีก */
val LocalInPane = compositionLocalOf { false }

@Composable
fun rememberScreen(): Screen {
    val c = LocalConfiguration.current
    return remember(c.screenWidthDp, c.screenHeightDp) {
        val w = c.screenWidthDp.dp
        val wide = c.screenWidthDp >= 700 && c.screenHeightDp >= 480
        Screen(w, if (wide) w - EDGE * 2 else w, wide)
    }
}

/** หน้าอ่านหรือกรอกข้อมูลบนจอกว้าง: อยู่กลางช่อง บรรทัดไม่ยาวเกินอ่าน · จอแคบเต็มจอเหมือนเดิม */
@Composable
fun Readable(max: Dp = 720.dp, content: @Composable () -> Unit) {
    if (!LocalScreen.current.wide) return content()
    Box(Modifier.fillMaxSize().background(K.colors.bgSoft), contentAlignment = Alignment.TopCenter) {
        Box(Modifier.widthIn(max = max).fillMaxSize()) { content() }
    }
}

// ---------- ตัวอักษรและกล่อง ----------

val W5 = FontWeight.Medium
val W6 = FontWeight.SemiBold
val W7 = FontWeight.Bold

/** ขนาดตามแบบจอแท็บเล็ต */
fun b(size: Int, weight: FontWeight = FontWeight.Normal) =
    TextStyle(fontFamily = Noto, fontSize = size.sp, fontWeight = weight, lineHeight = (size * if (size >= 28) 1.25f else 1.42f).sp)

@Composable
fun T(text: String, style: TextStyle, color: Color = K.colors.ink, modifier: Modifier = Modifier, lines: Int = Int.MAX_VALUE, align: TextAlign? = null) =
    Text(text, modifier, color, style = style, maxLines = lines, overflow = TextOverflow.Ellipsis, textAlign = align)

/** เส้นขอบช่องและปุ่มบนจอกว้าง */
val hair: Color @Composable get() = if (K.colors.dark) Color(0xFF2C2C2E) else Color(0xFFECECEE)

/** ช่องพื้นขาว มุมบนโค้ง · พื้นวาดเลยลงไปหลังแถบนำทางของเครื่อง เนื้อหายังอยู่เหนือแถบ */
@Composable
fun Modifier.panel(fill: Color = K.colors.surface, border: Boolean = true): Modifier {
    val line = hair
    return drawBehind {
        val r = CornerRadius(22.dp.toPx())
        val s = Size(size.width, size.height + 80.dp.toPx())
        drawRoundRect(fill, size = s, cornerRadius = r)
        if (border) drawRoundRect(line, size = s, cornerRadius = r, style = Stroke(1.dp.toPx()))
    }.clip(RoundedCornerShape(topStart = 22.dp, topEnd = 22.dp))
}

fun Modifier.box(fill: Color, radius: Dp, line: Color? = null, width: Dp = 1.dp): Modifier {
    val shape = RoundedCornerShape(radius)
    return clip(shape).background(fill).then(if (line != null) Modifier.border(width, line, shape) else Modifier)
}

@Composable
fun Hair(modifier: Modifier = Modifier) = Box(modifier.fillMaxWidth().height(1.dp).background(hair))

@Composable
fun RoundButton(icon: ImageVector, label: String, size: Dp = 48.dp, fill: Color = K.colors.surface, tint: Color = K.colors.ink, onClick: () -> Unit) =
    Box(Modifier.size(size).box(fill, size / 2, hair).clickable(role = Role.Button, onClick = onClick), Alignment.Center) {
        Icon(icon, label, tint = tint, modifier = Modifier.size(21.dp))
    }

enum class Kind { Brand, Ink, Line, Soft }

/** ปุ่มแคปซูลเต็มแถว */
@Composable
fun WideButton(text: String, modifier: Modifier = Modifier, kind: Kind = Kind.Ink, height: Dp = 52.dp, size: Int = 16, enabled: Boolean = true, icon: ImageVector? = null, press: Press? = null, busyText: String = text, onClick: () -> Unit) {
    val c = K.colors
    val solid = kind == Kind.Brand || kind == Kind.Ink
    val fg = if (!enabled) { if (solid) Color.White else c.muted } else if (kind == Kind.Brand) Color.White else if (kind == Kind.Ink) c.onInk else c.ink
    val bg = if (!enabled && solid) c.muted.copy(alpha = 0.5f) else when (kind) { Kind.Brand -> c.brand; Kind.Ink -> c.ink; Kind.Soft -> c.fill; Kind.Line -> c.surface }
    Row(
        modifier.fillMaxWidth().heightIn(min = height).box(bg, height / 2, if (kind == Kind.Line) c.line else null)
            .clickable(enabled && press?.busy != true, role = Role.Button, onClick = onClick).padding(horizontal = 12.dp),
        Arrangement.Center, Alignment.CenterVertically,
    ) {
        CompositionLocalProvider(androidx.compose.material3.LocalContentColor provides fg) {
            val label: @Composable () -> Unit = {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (icon != null) Icon(icon, null, tint = fg, modifier = Modifier.size((size + 3).dp))
                    T(text, b(size, W6), fg, lines = 1)
                }
            }
            if (press != null) PressLabel(press.phase, text, busyText, label) else label()
        }
    }
}

/** ป้ายเล็ก */
@Composable
fun Mark(text: String, tone: ChipTone = ChipTone.Neutral, size: Int = 12, icon: ImageVector? = null, bad: Boolean = false, modifier: Modifier = Modifier) {
    val c = K.colors
    val fg = if (bad) c.bad else when (tone) { ChipTone.Ok -> c.ok; ChipTone.Warn -> c.warn; ChipTone.Brand -> c.brandDark; else -> c.muted }
    val bg = if (bad) c.badBg else when (tone) { ChipTone.Ok -> c.okBg; ChipTone.Warn -> c.warnBg; ChipTone.Brand -> c.brandTint; else -> c.fill }
    Row(modifier.heightIn(min = 24.dp).clip(CircleShape).background(bg).padding(horizontal = 9.dp), Arrangement.spacedBy(4.dp), Alignment.CenterVertically) {
        if (icon != null) Icon(icon, null, tint = fg, modifier = Modifier.size((size + 1).dp))
        T(text, b(size, W6), fg, lines = 1)
    }
}

/** ตัวเลขบนแท็บ: เด้งตอนเพิ่ม */
@Composable
fun PopBadge(count: Int) {
    if (count <= 0) return
    val scale = remember { Animatable(0.3f) }
    var last by remember { mutableIntStateOf(0) }
    LaunchedEffect(count) {
        if (count > last) {
            scale.snapTo(0.3f)
            scale.animateTo(1f, tween(350, easing = CubicBezierEasing(0.34f, 1.56f, 0.64f, 1f)))
        }
        last = count
    }
    Box(
        Modifier.graphicsLayer { scaleX = scale.value; scaleY = scale.value }.defaultMinSize(20.dp, 20.dp).clip(CircleShape).background(K.colors.brand).padding(horizontal = 5.dp),
        Alignment.Center,
    ) { T(if (count > 99) "99+" else "$count", b(12, W6), Color.White, lines = 1) }
}

/** ตัวอักษรใหญ่ของเครื่อง: แถบบนขยายได้ไม่เกิน 1.15 เท่า ปุ่มจะได้ไม่ล้น */
@Composable
private fun Capped(content: @Composable () -> Unit) {
    val d = LocalDensity.current
    CompositionLocalProvider(LocalDensity provides Density(d.density, minOf(d.fontScale, 1.15f)), content = content)
}

// ---------- แถบบน (แทนแถบล่างของมือถือ): สั่งจาก · ค้นหา · เมนูหลัก · แจ้งเตือน ----------

/** คำค้นหน้าแรก ใช้ร่วมกันระหว่างแถบบนกับหน้าแรก */
object Finder {
    var q by mutableStateOf("")

    /** เปลี่ยนเลข = ให้ช่องค้นหาพร้อมพิมพ์ (แตะช่องค้นหาจากแท็บอื่น) */
    var asks by mutableIntStateOf(0)
}

/** icon = ไอคอน Material · res = ไอคอนวาดเอง (ปิ่นโตของแท็บจับฉลาก) */
data class RailItem(val title: String, val icon: ImageVector? = null, val res: Int? = null)

@Composable
fun MainBar(items: List<RailItem>, selected: Int, badge: (Int) -> Int, onTap: (Int) -> Unit) = Capped {
    val c = K.colors
    val nav = LocalNav.current
    val screen = LocalScreen.current
    val me by AppState.session.me.collectAsState()
    Row(Modifier.fillMaxWidth().padding(start = EDGE, end = EDGE, top = 8.dp, bottom = 10.dp).height(52.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
        Image(painterResource(R.drawable.logo), null, Modifier.size(48.dp).clip(RoundedCornerShape(12.dp)))
        if (screen.window >= 780.dp) Place()
        Search(selected == 0, Modifier.weight(1f)) { onTap(0) }
        Row(Modifier.box(c.surface, 26.dp, hair).padding(2.dp).selectableGroup(), Arrangement.spacedBy(2.dp)) {
            items.forEachIndexed { i, t ->
                val on = selected == i
                val n = badge(i)
                val bg by animateColorAsState(if (on) c.ink else Color.Transparent, Motion.open(), label = "tab")
                val fg = if (on) c.onInk else c.ink
                Row(
                    Modifier.height(48.dp).clip(CircleShape).background(bg).selectable(on, role = Role.Tab) { onTap(i) }.padding(horizontal = 14.dp)
                        .semantics { contentDescription = t.title + if (n > 0) " $n รายการใหม่" else "" },
                    Arrangement.spacedBy(7.dp), Alignment.CenterVertically,
                ) {
                    if (t.res != null) Icon(painterResource(t.res), null, tint = fg, modifier = Modifier.size(20.dp))
                    else if (t.icon != null) Icon(t.icon, null, tint = fg, modifier = Modifier.size(20.dp))
                    // ที่ไม่พอ: เหลือชื่อเฉพาะแท็บที่เปิดอยู่
                    if (screen.window >= 1100.dp || on) T(t.title, b(15, W6), fg, Modifier.clearAndSetSemantics {}, 1)
                    PopBadge(n)
                }
            }
        }
        if (me?.user != null) Box {
            RoundButton(Icons.Outlined.NotificationsNone, if ((me?.unread ?: 0) > 0) "การแจ้งเตือน ยังไม่อ่าน ${me?.unread}" else "การแจ้งเตือน", 52.dp) { nav.navigate(Routes.NOTIFICATIONS) }
            if ((me?.unread ?: 0) > 0) Box(Modifier.align(Alignment.TopEnd).offset((-12).dp, 12.dp).size(10.dp).clip(CircleShape).background(c.brand))
        } else Box(Modifier.height(48.dp).box(c.ink, 24.dp).clickable { nav.navigate(Routes.LOGIN) }.padding(horizontal = 16.dp), Alignment.Center) {
            T("เข้าสู่ระบบ", b(15, W6), c.onInk, lines = 1)
        }
    }
}

/** ชื่อที่ที่สั่ง · แตะ = ใช้ตำแหน่งปัจจุบัน · รู้ตำแหน่งแล้ว = ตั้งชื่อที่นี่ */
@Composable
private fun Place() {
    val loc = AppState.location
    val scope = rememberCoroutineScope()
    val here by loc.location.collectAsState()
    val name by loc.placeName.collectAsState()
    val spot by loc.spotName.collectAsState()
    var naming by remember { mutableStateOf(false) }
    if (naming) com.kintaewnee.customer.ui.screens.PlaceNameSheet { naming = false }
    val ask = rememberLocationRequest { ok -> if (ok) scope.launch { loc.here() } else loc.onDenied() }
    val text = spot ?: name ?: if (here != null) "ตำแหน่งปัจจุบัน" else "ร้านหลัง มจพ."
    Column(
        Modifier.width(128.dp).clip(RoundedCornerShape(10.dp)).clickable { if (here != null) naming = true else if (loc.hasPermission) scope.launch { loc.here() } else ask() }
            .semantics(mergeDescendants = true) { contentDescription = "สั่งจาก $text " + if (here == null) "แตะเพื่อใช้ตำแหน่งปัจจุบัน" else "แตะเพื่อตั้งชื่อที่นี่" },
    ) {
        T("สั่งจาก", b(12), K.colors.muted, Modifier.clearAndSetSemantics {}, 1)
        T(text, b(15, W7), modifier = Modifier.clearAndSetSemantics {}, lines = 1)
    }
}

/** หน้าแรก = พิมพ์ได้เลย · แท็บอื่น = พาไปค้นที่หน้าแรก */
@Composable
private fun Search(home: Boolean, modifier: Modifier, onHome: () -> Unit) {
    val c = K.colors
    val focus = remember { FocusRequester() }
    var done by remember { mutableIntStateOf(Finder.asks) }
    LaunchedEffect(Finder.asks, home) { if (home && Finder.asks != done) { done = Finder.asks; delay(80); runCatching { focus.requestFocus() } } }
    Row(
        modifier.height(52.dp).box(c.surface, 26.dp, hair).then(if (home) Modifier else Modifier.clickable { Finder.asks++; onHome() }).padding(horizontal = 18.dp),
        Arrangement.spacedBy(8.dp), Alignment.CenterVertically,
    ) {
        Icon(Icons.Outlined.Search, null, tint = c.muted, modifier = Modifier.size(22.dp))
        if (home) {
            SearchInput(Finder.q, { Finder.q = it }, "ค้นหาร้านหรือเมนู", Modifier.weight(1f).focusRequester(focus))
            if (Finder.q.isNotEmpty()) Icon(Icons.Filled.Cancel, "ล้างคำค้นหา", tint = c.muted, modifier = Modifier.size(36.dp).clip(CircleShape).clickable { Finder.q = "" }.padding(8.dp))
        } else T("ค้นหาร้านหรือเมนู", b(16), c.muted, lines = 1)
    }
}

@Composable
fun SearchInput(q: String, onChange: (String) -> Unit, hint: String, modifier: Modifier) {
    val c = K.colors
    val focus = LocalFocusManager.current
    BasicTextField(
        q, onChange, modifier, singleLine = true, textStyle = b(16).copy(color = c.ink), cursorBrush = SolidColor(c.brand),
        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search), keyboardActions = KeyboardActions(onSearch = { focus.clearFocus() }),
        decorationBox = { inner -> Box(contentAlignment = Alignment.CenterStart) { if (q.isEmpty()) T(hint, b(16), c.muted, lines = 1); inner() } },
    )
}

/** หัวหน้าย่อยบนจอกว้าง (หน้าร้าน จ่ายเงิน ออเดอร์): ปุ่มกลับ ชื่อ ป้าย และปุ่มทางขวา */
@Composable
fun PageHeader(title: String, chips: @Composable RowScope.() -> Unit = {}, actions: @Composable RowScope.() -> Unit = {}) = Capped {
    val nav = LocalNav.current
    Row(Modifier.fillMaxWidth().statusBarsPadding().padding(start = EDGE, end = EDGE, top = 8.dp, bottom = 10.dp).height(52.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
        RoundButton(Icons.AutoMirrored.Filled.ArrowBack, "กลับ") { nav.popBackStack() }
        Row(Modifier.weight(1f).padding(start = 4.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
            T(title, b(22, W7), modifier = Modifier.weight(1f, fill = false).semantics { heading() }, lines = 1)
            chips()
        }
        actions()
    }
}

// ---------- การ์ดหลายคอลัมน์ ----------

/** จำนวนคอลัมน์ที่พอดีกับช่องนี้ (จอแคบ = 1) */
@Composable
fun rememberColumns(min: Dp = 320.dp, gap: Dp = 12.dp, side: Dp = 16.dp, width: Dp = LocalScreen.current.pane): Int {
    val s = LocalScreen.current
    return if (!s.wide) 1 else maxOf(1, ((width - side * 2 + gap) / (min + gap)).toInt())
}

/** รายการใน LazyColumn ที่เรียงเป็นหลายคอลัมน์บนจอกว้าง · 1 คอลัมน์ = items ธรรมดา ทุกอย่างเหมือนเดิม */
fun <V> LazyListScope.grid(list: List<V>, columns: Int, key: (V) -> Any, type: String, side: Dp = 0.dp, gap: Dp = 12.dp, cell: @Composable (V) -> Unit) {
    if (columns <= 1) {
        items(list, key = key, contentType = { type }) { cell(it) }
    } else {
        items(list.chunked(columns), key = { row -> key(row.first()) }, contentType = { type }) { row ->
            Row(Modifier.fillMaxWidth().padding(horizontal = side), Arrangement.spacedBy(gap)) {
                row.forEach { v -> Box(Modifier.weight(1f)) { cell(v) } }
                repeat(columns - row.size) { Spacer(Modifier.weight(1f)) }
            }
        }
    }
}

/** เรียงการ์ดลงคอลัมน์ที่สั้นที่สุด (จอแคบ = คอลัมน์เดียวเหมือนเดิม) */
@Composable
fun CardColumns(columns: Int, modifier: Modifier = Modifier, gap: Dp = 14.dp, content: @Composable () -> Unit) {
    if (columns <= 1) {
        Column(modifier, verticalArrangement = Arrangement.spacedBy(gap)) { content() }
        return
    }
    Layout(content, modifier) { measurables, constraints ->
        val g = gap.roundToPx()
        val w = (constraints.maxWidth - g * (columns - 1)) / columns
        val tops = IntArray(columns)
        val placed = ArrayList<Triple<Placeable, Int, Int>>(measurables.size)
        measurables.forEach { m ->
            val p = m.measure(Constraints(maxWidth = w))
            var c = 0
            for (i in 1 until columns) if (tops[i] < tops[c]) c = i
            placed += Triple(p, c * (w + g), tops[c])
            if (p.height > 0) tops[c] += p.height + g
        }
        layout(constraints.maxWidth, maxOf(0, (tops.maxOrNull() ?: 0) - g)) { placed.forEach { (p, x, y) -> p.place(x, y) } }
    }
}
