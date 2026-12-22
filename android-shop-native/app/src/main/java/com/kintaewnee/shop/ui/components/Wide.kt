package com.kintaewnee.shop.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Storefront
import androidx.compose.runtime.Composable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.ParentDataModifier
import androidx.compose.ui.layout.Placeable
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.kintaewnee.shop.App
import com.kintaewnee.shop.ui.Route
import com.kintaewnee.shop.ui.Tab
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.KType
import com.kintaewnee.shop.ui.theme.medium
import com.kintaewnee.shop.ui.theme.semibold

// จัดหน้าสำหรับแท็บเล็ต จอพับ และหน้าต่างกว้าง (คู่กับ ios-shop/.../Wide.swift)
// ดูจากขนาดหน้าต่างจริง ไม่ดูจากรุ่นเครื่อง: แคบกว่า 700dp (มือถือ แบ่งครึ่งจอ) ใช้หน้าตามือถือเดิมทุกอย่าง

/** window = ความกว้างหน้าต่าง · pane = ความกว้างช่องที่หน้านี้อยู่ (หักแถบซ้ายและรายการด้านข้างแล้ว) */
data class Screen(val window: Dp = 390.dp, val pane: Dp = 390.dp, val wide: Boolean = false) {
    /** ความกว้างรายการด้านซ้ายของหน้าแบบสองช่อง (แชท เพิ่มเติม) */
    val list: Dp get() = if (window < 800.dp) 292.dp else if (window < 1200.dp) 330.dp else 370.dp
}

val RAIL_WIDTH = 88.dp
val LocalScreen = compositionLocalOf { Screen() }

/** ขนาดหน้าต่างตอนนี้ · มือถือแนวนอน (เตี้ยกว่า 480dp) ไม่นับเป็นจอกว้าง */
@Composable
fun rememberScreen(): Screen {
    val c = LocalConfiguration.current
    val w = c.screenWidthDp.dp
    val wide = c.screenWidthDp >= 700 && c.screenHeightDp >= 480
    return remember(w, wide) { Screen(w, if (wide) w - RAIL_WIDTH else w, wide) }
}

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

class RailItem(val tab: Tab, val title: String, val icon: ImageVector, val badge: Int = 0)

/** แถบซ้ายของจอกว้าง (แทนแถบล่างของมือถือ) */
@Composable
fun SideRail(items: List<RailItem>, current: Tab) = Row(Modifier.fillMaxHeight().background(K.colors.surface)) {
    Column(
        Modifier.width(RAIL_WIDTH - 1.dp).fillMaxHeight().verticalScroll(rememberScrollState()).statusBarsPadding().navigationBarsPadding().padding(vertical = 10.dp),
        Arrangement.spacedBy(8.dp), Alignment.CenterHorizontally,
    ) {
        val shop = App.store.shop
        Box(Modifier.padding(bottom = 10.dp)) {
            RemoteImage(shop?.imageUrl, Modifier.size(48.dp).clip(RoundedCornerShape(12.dp)), Icons.Filled.Storefront)
            if (shop?.approved == true) Box(
                Modifier.align(Alignment.BottomEnd).offset(4.dp, 4.dp).size(17.dp).clip(CircleShape).background(K.colors.surface).padding(2.5.dp).clip(CircleShape)
                    .background(if (shop.isOpen) Color(0xFF22C55E) else K.colors.muted),
            )
        }
        items.forEach { i ->
            val on = i.tab == current
            val fg = if (on) K.colors.brandDark else K.colors.muted
            Column(
                Modifier.size(72.dp, 64.dp).clip(RoundedCornerShape(16.dp)).background(if (on) K.colors.brandTint else Color.Transparent)
                    .selectable(on, role = Role.Tab) { App.router.select(i.tab) },
                Arrangement.spacedBy(3.dp, Alignment.CenterVertically), Alignment.CenterHorizontally,
            ) {
                Box {
                    Ic(i.icon, 25.dp, fg)
                    Badge(i.badge, Modifier.align(Alignment.TopEnd).offset(x = 14.dp, y = (-6).dp))
                }
                T(i.title, if (on) KType.caption.semibold() else KType.caption.medium(), fg, maxLines = 1)
            }
        }
    }
    Box(Modifier.width(1.dp).fillMaxHeight().background(K.colors.line))
}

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

/** เรียงการ์ดลงคอลัมน์ที่สั้นที่สุด · ชิ้นที่ไม่ใช่การ์ด (คำอธิบาย ปุ่ม ตัวกรอง) กินเต็มแถวและคั่นชุดการ์ด · single = คอลัมน์เดียวเสมอ */
@Composable
fun CardColumns(modifier: Modifier = Modifier, single: Boolean = false, gap: Dp = 14.dp, content: @Composable () -> Unit) = Layout(content, modifier) { items, c ->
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
        val n = minOf(fit, end - i)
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
