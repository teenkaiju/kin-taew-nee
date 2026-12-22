package com.kintaewnee.customer.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.Placeable
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.kintaewnee.customer.R
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType
import com.kintaewnee.customer.ui.theme.medium
import com.kintaewnee.customer.ui.theme.semibold

// จัดหน้าสำหรับแท็บเล็ต จอพับ และหน้าต่างกว้าง (แบ่งครึ่งจอ)
// ดูจากขนาดหน้าต่างจริง ไม่ดูจากรุ่นเครื่อง: แคบกว่า 700dp หรือเตี้ยกว่า 480dp ใช้หน้าตามือถือเดิมทุกอย่าง

data class Screen(
    val window: Dp = 390.dp,
    /** ความกว้างของช่องที่หน้านี้อยู่ (หักแถบซ้ายและรายการด้านข้างแล้ว) */
    val pane: Dp = 390.dp,
    val wide: Boolean = false,
) {
    /** ความกว้างรายการด้านซ้ายของหน้าสองช่อง (ออเดอร์ แชท บัญชี) */
    val list: Dp get() = if (window < 800.dp) 300.dp else if (window < 1200.dp) 340.dp else 380.dp
}

val RAIL_WIDTH = 88.dp
val LocalScreen = compositionLocalOf { Screen() }

@Composable
fun rememberScreen(): Screen {
    val c = LocalConfiguration.current
    return remember(c.screenWidthDp, c.screenHeightDp) {
        val w = c.screenWidthDp.dp
        val wide = c.screenWidthDp >= 700 && c.screenHeightDp >= 480
        Screen(w, if (wide) w - RAIL_WIDTH else w, wide)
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

/** กรอบรอบการ์ดที่กำลังเปิดอยู่ในช่องขวา */
@Composable
fun Modifier.ring(on: Boolean, radius: Dp = K.radius): Modifier =
    if (on) border(2.dp, K.colors.brand, RoundedCornerShape(radius)) else this

// ---------- แถบซ้าย (แทนแถบล่างของมือถือ) ----------

/** icon = ไอคอน Material · res = ไอคอนวาดเอง (ปิ่นโตของแท็บจับฉลาก) */
data class RailItem(val title: String, val icon: ImageVector? = null, val res: Int? = null)

@Composable
fun SideRail(items: List<RailItem>, selected: Int, badge: (Int) -> Int, onTap: (Int) -> Unit) {
    val c = K.colors
    Row(Modifier.fillMaxHeight().background(c.surface)) {
        Column(
            Modifier.width(RAIL_WIDTH - 1.dp).fillMaxHeight().verticalScroll(rememberScrollState()).statusBarsPadding().navigationBarsPadding().padding(vertical = 10.dp),
            Arrangement.spacedBy(8.dp), Alignment.CenterHorizontally,
        ) {
            androidx.compose.foundation.Image(painterResource(R.drawable.logo), null, Modifier.padding(bottom = 10.dp).size(48.dp).clip(RoundedCornerShape(12.dp)))
            items.forEachIndexed { i, t ->
                val on = selected == i
                val fg = if (on) c.brandDark else c.muted
                Column(
                    Modifier.size(72.dp, 64.dp).clip(RoundedCornerShape(16.dp)).background(if (on) c.brandTint else Color.Transparent)
                        .selectable(on, role = Role.Tab) { onTap(i) },
                    Arrangement.spacedBy(4.dp, Alignment.CenterVertically), Alignment.CenterHorizontally,
                ) {
                    Box {
                        if (t.res != null) Icon(painterResource(t.res), null, tint = fg, modifier = Modifier.size(26.dp))
                        else if (t.icon != null) Icon(t.icon, null, tint = fg, modifier = Modifier.size(26.dp))
                        val n = badge(i)
                        if (n > 0) Box(
                            Modifier.align(Alignment.TopEnd).offset(12.dp, (-6).dp).widthIn(min = 18.dp).clip(CircleShape).background(c.brand).padding(horizontal = 5.dp),
                            Alignment.Center,
                        ) { Text(if (n > 99) "99+" else "$n", style = KType.caption2.semibold(), color = Color.White) }
                    }
                    Text(t.title, style = if (on) KType.caption.semibold() else KType.caption.medium(), color = fg, maxLines = 1)
                }
            }
        }
        PaneLine()
    }
}

@Composable
fun PaneLine() = Box(Modifier.width(1.dp).fillMaxHeight().background(K.colors.line))

// ---------- การ์ดหลายคอลัมน์ ----------

/** จำนวนคอลัมน์ที่พอดีกับช่องนี้ (จอแคบ = 1) */
@Composable
fun rememberColumns(min: Dp = 320.dp, gap: Dp = 12.dp, side: Dp = 16.dp, width: Dp = LocalScreen.current.pane): Int {
    val s = LocalScreen.current
    return if (!s.wide) 1 else maxOf(1, ((width - side * 2 + gap) / (min + gap)).toInt())
}

/** รายการใน LazyColumn ที่เรียงเป็นหลายคอลัมน์บนจอกว้าง · 1 คอลัมน์ = items ธรรมดา ทุกอย่างเหมือนเดิม */
fun <T> LazyListScope.grid(list: List<T>, columns: Int, key: (T) -> Any, type: String, side: Dp = 0.dp, gap: Dp = 12.dp, cell: @Composable (T) -> Unit) {
    if (columns <= 1) {
        items(list, key = key, contentType = { type }) { cell(it) }
    } else {
        items(list.chunked(columns), key = { row -> key(row.first()) }, contentType = { type }) { row ->
            Row(Modifier.fillMaxWidth().padding(horizontal = side), Arrangement.spacedBy(gap)) {
                row.forEach { v -> Box(Modifier.weight(1f)) { cell(v) } }
                repeat(columns - row.size) { Box(Modifier.weight(1f)) }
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
