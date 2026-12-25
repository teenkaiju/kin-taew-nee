package com.kintaewnee.shop.ui.components

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.ParentDataModifier
import androidx.compose.ui.layout.Placeable
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.kintaewnee.shop.App
import com.kintaewnee.shop.ui.Route
import com.kintaewnee.shop.ui.Tab
import com.kintaewnee.shop.ui.screens.line
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.KType
import com.kintaewnee.shop.ui.theme.W6
import com.kintaewnee.shop.ui.theme.W7
import com.kintaewnee.shop.ui.theme.b
import kotlin.math.max

// จัดหน้าสำหรับแท็บเล็ต จอพับ และหน้าต่างกว้าง (คู่กับ ios/shop/.../Wide.swift)
// ดูจากขนาดหน้าต่างจริง ไม่ดูจากรุ่นเครื่อง: แคบกว่า 700dp (มือถือ แบ่งครึ่งจอ) ใช้หน้าตามือถือเดิมทุกอย่าง

/** window = ความกว้างหน้าต่าง · pane = ความกว้างช่องที่หน้านี้อยู่ (หักขอบและรายการด้านข้างแล้ว) */
data class Screen(val window: Dp = 390.dp, val pane: Dp = 390.dp, val wide: Boolean = false) {
    /** กว้างพอสำหรับสามช่อง (แท็บเล็ตแนวนอน) */
    val roomy: Boolean get() = wide && window >= 1000.dp

    /** ความกว้างรายการด้านซ้ายของหน้าแบบสองช่อง (แชท เพิ่มเติม) */
    val list: Dp get() = if (window < 800.dp) 270.dp else 290.dp
}

/** ขอบซ้ายขวาและช่องไฟระหว่างช่องของจอกว้าง */
val EDGE = 16.dp
val GAP = 12.dp
val LocalScreen = compositionLocalOf { Screen() }

/** ขนาดหน้าต่างตอนนี้ · มือถือแนวนอน (เตี้ยกว่า 480dp) ไม่นับเป็นจอกว้าง */
@Composable
fun rememberScreen(): Screen {
    val c = LocalConfiguration.current
    val w = c.screenWidthDp.dp
    val wide = c.screenWidthDp >= 700 && c.screenHeightDp >= 480
    return remember(w, wide) { Screen(w, if (wide) w - EDGE * 2 else w, wide) }
}

// ---------- ช่อง (พื้นขาว มุมบนโค้ง ยาวถึงขอบล่างจอ) ----------

/** พื้นช่องวาดเลยลงไปหลังแถบนำทางของเครื่อง เนื้อหายังอยู่เหนือแถบ */
@Composable
fun Modifier.panel(fill: Color = K.colors.surface, radius: Dp = 22.dp, border: Boolean = true): Modifier {
    val hair = K.colors.hair
    return drawBehind {
        val r = radius.toPx()
        val h = size.height + 80.dp.toPx()
        drawRoundRect(fill, size = Size(size.width, h), cornerRadius = CornerRadius(r))
        if (border) drawRoundRect(hair, size = Size(size.width, h), cornerRadius = CornerRadius(r), style = Stroke(1.dp.toPx()))
    }.clip(RoundedCornerShape(topStart = radius, topEnd = radius))
}

/** กล่องมุมมน (การ์ด กล่องข้อมูล) */
fun Modifier.box(fill: Color, radius: Dp, line: Color? = null, width: Dp = 1.dp): Modifier {
    val shape = RoundedCornerShape(radius)
    return clip(shape).background(fill).then(if (line != null) Modifier.border(width, line, shape) else Modifier)
}

// ---------- ปุ่ม ----------

/** ปุ่มบนการ์ดและหน้าเต็มจอ: ส้ม = ทำต่อ · ดำ = ต้องดูก่อน */
@Composable
fun BoardButton(text: String, modifier: Modifier = Modifier, dark: Boolean = false, height: Dp = 44.dp, size: Int = 17, enabled: Boolean = true, icon: ImageVector? = null, onClick: () -> Unit) = Row(
    modifier.fillMaxWidth().heightIn(min = height).tap(enabled, onClick = onClick).box(if (!enabled) K.colors.fill else if (dark) K.colors.ink else K.colors.brand, 12.dp).padding(horizontal = 8.dp),
    Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally), Alignment.CenterVertically,
) {
    val fg = if (enabled) Color.White else K.colors.muted
    if (icon != null) Ic(icon, (size + 3).dp, fg)
    T(text, b(size, W6), fg, maxLines = 1)
}

@Composable
fun OutlineButton(text: String, modifier: Modifier = Modifier, height: Dp = 48.dp, danger: Boolean = false, enabled: Boolean = true, icon: ImageVector? = null, onClick: () -> Unit) = Row(
    modifier.fillMaxWidth().heightIn(min = height).tap(enabled, onClick = onClick).box(Color.White, 12.dp, K.colors.line).padding(horizontal = 6.dp),
    Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally), Alignment.CenterVertically,
) {
    val fg = if (!enabled) K.colors.muted else if (danger) K.colors.bad else K.colors.ink
    if (icon != null) Ic(icon, 18.dp, fg)
    T(text, b(15, W6), fg, maxLines = 1)
}

/** ปุ่มแคปซูล (แถบบน คัดลอก) */
@Composable
fun Capsule(text: String?, modifier: Modifier = Modifier, height: Dp = 48.dp, dark: Boolean = false, icon: ImageVector? = null, label: String? = null, onClick: () -> Unit) = Row(
    modifier.height(height).widthIn(min = height).tap(onClick = onClick).semantics { if (label != null) contentDescription = label }
        .box(if (dark) K.colors.ink else K.colors.surface, height / 2, if (dark) null else K.colors.line).padding(horizontal = if (text == null) 0.dp else 16.dp),
    Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally), Alignment.CenterVertically,
) {
    val fg = if (dark) Color.White else K.colors.ink
    if (icon != null) Ic(icon, 19.dp, fg)
    if (text != null) T(text, b(15, W6), fg, maxLines = 1)
}

/** ตัวเลขบนแท็บ: เด้งตอนเพิ่ม */
@Composable
fun PopBadge(count: Int, modifier: Modifier = Modifier) {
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
        modifier.graphicsLayer { scaleX = scale.value; scaleY = scale.value }.defaultMinSize(20.dp, 20.dp).clip(CircleShape).background(K.colors.brand).padding(horizontal = 5.dp),
        Alignment.Center,
    ) { T(if (count > 99) "99+" else "$count", b(12, W6), Color.White, maxLines = 1) }
}

/** ตัวอักษรแรกของชื่อในวงกลม */
@Composable
fun Initial(name: String, size: Dp = 44.dp, color: Color = K.colors.shop) = Box(Modifier.size(size).clip(CircleShape).background(color).clearAndSetSemantics {}, Alignment.Center) {
    T((name.firstOrNull { it.isLetter() && it !in "เแโใไ" } ?: name.firstOrNull() ?: '?').toString(), b((size.value * 0.42f).toInt(), W7), Color.White)
}

/** ระยะที่แถบนำทางของเครื่องกินด้านล่าง ใช้เป็นที่ว่างท้ายรายการเลื่อน */
@Composable
fun navBottom(): Dp = WindowInsets.navigationBars.asPaddingValues().calculateBottomPadding()

/** หัวข้อย่อยในช่อง */
@Composable
fun ZoneTitle(text: String, size: Int = 18, modifier: Modifier = Modifier) = T(text, b(size, W7), modifier = modifier.semantics { heading() })

/** วัตถุดิบ: แตะ = หมด แตะอีกครั้ง = มีของ */
@Composable
fun StockChip(name: String, on: Boolean, modifier: Modifier = Modifier, full: Boolean = false, enabled: Boolean = true, onClick: () -> Unit) = Box(
    (if (full) modifier.fillMaxWidth() else modifier).heightIn(min = 44.dp).alpha(if (enabled) 1f else 0.5f).tap(enabled, onClick = onClick)
        .semantics { contentDescription = if (on) "$name มีของ แตะเมื่อหมด" else "$name หมด แตะเมื่อมีของ" }
        .box(if (on) Color.White else K.colors.badBg, if (full) 12.dp else 22.dp, if (on) K.colors.line else K.colors.bad).padding(horizontal = 14.dp),
    if (full) Alignment.CenterStart else Alignment.Center,
) { T(if (on) name else "$name หมด", b(14, W6), if (on) K.colors.ink else K.colors.bad, Modifier.clearAndSetSemantics {}, maxLines = 1) }

/** อยู่ในรายการซ้ายของหน้าสองช่อง: แตะแถวแล้วเปิดช่องขวาแทนการเลื่อนหน้าใหม่ทับ (null = ไม่ได้อยู่) */
class ListPane(val selected: Route?)

val LocalListPane = compositionLocalOf<ListPane?> { null }

/** จำนวนหน้าในแท็บที่ถือเป็นหน้าแรกของช่องนี้ (ช่องขวาของหน้าสองช่อง = 1 · หน้าแรกจึงไม่มีปุ่มย้อนกลับ) */
val LocalPaneRoot = compositionLocalOf { 0 }

/** เปิดหน้าจากแถว: ในรายการซ้าย = แทนที่ช่องขวา · ที่อื่น = ซ้อนหน้าใหม่ */
@Composable
fun rememberOpen(): (Route) -> Unit {
    val inList = LocalListPane.current != null
    return remember(inList) { { r -> if (inList) App.router.replace(r) else App.router.push(r) } }
}

/** แท็บหลักของร้าน (จอแคบ = แถบล่าง · จอกว้าง = แถบบน) */
class RailItem(val tab: Tab, val title: String, val icon: ImageVector, val badge: Int = 0)

/** เส้นคั่นช่องซ้าย/ขวา */
@Composable
fun PaneLine() = Box(Modifier.width(1.dp).fillMaxHeight().background(K.colors.line))

/** ช่องขวาตอนยังไม่ได้เลือก */
@Composable
fun PaneEmpty(icon: ImageVector, text: String) = Column(Modifier.fillMaxSize().background(K.colors.bgSoft), Arrangement.spacedBy(12.dp, Alignment.CenterVertically), Alignment.CenterHorizontally) {
    Ic(icon, 38.dp)
    T(text, KType.subheadline, K.colors.muted, align = TextAlign.Center)
}

// ---------- การ์ดหลายคอลัมน์ ----------

private object ColumnItem : ParentDataModifier {
    override fun Density.modifyParentData(parentData: Any?): Any = this@ColumnItem
}

/** ชิ้นที่วางเรียงเป็นคอลัมน์ได้บนจอกว้าง (การ์ด) · ชิ้นอื่นกว้างเต็มแถว */
fun Modifier.columnItem(): Modifier = this then ColumnItem

private val COLUMN_MIN = 320.dp

/** เรียงการ์ดลงคอลัมน์ที่สั้นที่สุด · ชิ้นที่ไม่ใช่การ์ด (คำอธิบาย ปุ่ม ตัวกรอง) กินเต็มแถวและคั่นชุดการ์ด · single = คอลัมน์เดียวเสมอ · columns = จำนวนตายตัว */
@Composable
fun CardColumns(modifier: Modifier = Modifier, single: Boolean = false, gap: Dp = 14.dp, columns: Int? = null, content: @Composable () -> Unit) = Layout(content, modifier) { items, c ->
    val space = gap.roundToPx()
    val width = c.maxWidth
    val fit = if (single) 1 else maxOf(1, (width + space) / (COLUMN_MIN.roundToPx() + space))
    val placed = arrayOfNulls<Placeable>(items.size)
    val xs = IntArray(items.size)
    val ys = IntArray(items.size)
    var y = 0
    var i = 0
    while (i < items.size) {
        if (items[i].parentData !== ColumnItem) {
            val p = items[i].measure(Constraints(maxWidth = width))
            placed[i] = p
            ys[i] = y
            y += p.height + space
            i++
            continue
        }
        var end = i
        while (end < items.size && items[end].parentData === ColumnItem) end++
        val n = columns ?: minOf(fit, end - i)
        val w = (width - space * (n - 1)) / n
        val tops = IntArray(n) { y }
        for (k in i until end) {
            val col = tops.indices.minBy { tops[it] }
            val p = items[k].measure(Constraints(maxWidth = w))
            placed[k] = p
            xs[k] = col * (w + space)
            ys[k] = tops[col]
            tops[col] += p.height + space
        }
        y = tops.max()
        i = end
    }
    layout(width, maxOf(0, y - space)) { placed.forEachIndexed { k, p -> p?.placeRelative(xs[k], ys[k]) } }
}

/** จำนวนคอลัมน์ของรายการยาวในช่องนี้ */
@Composable
fun rememberColumns(min: Dp = COLUMN_MIN, gap: Dp = 12.dp): Int {
    val s = LocalScreen.current
    return if (!s.wide) 1 else maxOf(1, ((minOf(s.pane, WIDE_PAGE) - 32.dp + gap) / (min + gap)).toInt())
}

/** รายการการ์ดยาว (วาดเฉพาะแถวที่เห็น): 1 คอลัมน์ = เรียงลงมาแบบมือถือ · มากกว่า = เป็นแถวละหลายใบ */
fun <V> LazyListScope.grid(list: List<V>, columns: Int, key: (V) -> Any, type: String, gap: Dp = 12.dp, content: @Composable (V, Modifier) -> Unit) {
    if (columns == 1) return items(list, key = key, contentType = { type }) { content(it, Modifier.animateItem()) }
    items(list.chunked(columns), key = { key(it.first()) }, contentType = { type }) { row ->
        Row(Modifier.animateItem().fillMaxWidth(), Arrangement.spacedBy(gap)) {
            row.forEach { v -> Box(Modifier.weight(1f)) { content(v, Modifier) } }
            repeat(columns - row.size) { Box(Modifier.weight(1f)) }
        }
    }
}
