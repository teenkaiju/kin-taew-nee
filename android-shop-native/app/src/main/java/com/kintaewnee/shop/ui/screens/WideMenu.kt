package com.kintaewnee.shop.ui.screens

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.FolderOpen
import androidx.compose.material.icons.filled.MoreHoriz
import androidx.compose.material.icons.filled.PhotoCamera
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.kintaewnee.shop.api.Ingredient
import com.kintaewnee.shop.api.MenuItem
import com.kintaewnee.shop.api.MenuResponse
import com.kintaewnee.shop.store.Feedback
import com.kintaewnee.shop.store.Toast
import com.kintaewnee.shop.ui.baht
import com.kintaewnee.shop.ui.components.Ask
import com.kintaewnee.shop.ui.components.AskDialog
import com.kintaewnee.shop.ui.components.Chip
import com.kintaewnee.shop.ui.components.EDGE
import com.kintaewnee.shop.ui.components.EmptyNote
import com.kintaewnee.shop.ui.components.GAP
import com.kintaewnee.shop.ui.components.Ic
import com.kintaewnee.shop.ui.components.Item
import com.kintaewnee.shop.ui.components.LoadingOrError
import com.kintaewnee.shop.ui.components.LocalScreen
import com.kintaewnee.shop.ui.components.OutlineButton
import com.kintaewnee.shop.ui.components.Pill
import com.kintaewnee.shop.ui.components.PopMenu
import com.kintaewnee.shop.ui.components.RemoteImage
import com.kintaewnee.shop.ui.components.StockChip
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.Tone
import com.kintaewnee.shop.ui.components.ZoneTitle
import com.kintaewnee.shop.ui.components.box
import com.kintaewnee.shop.ui.components.colors
import com.kintaewnee.shop.ui.components.panel
import com.kintaewnee.shop.ui.components.rememberLoader
import com.kintaewnee.shop.ui.imageUrl
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.W5
import com.kintaewnee.shop.ui.theme.W6
import com.kintaewnee.shop.ui.theme.W7
import com.kintaewnee.shop.ui.theme.b
import com.kintaewnee.shop.ui.thumb

// เมนูบนจอกว้าง · เจ้าของ: หมวด | รายการ | ฟอร์มแก้ (S2-Menu) · หน้าร้าน/ครัว: วัตถุดิบ | รายการ เปิดปิดขายอย่างเดียว (S2-FrontSold)

/** ทำไมขายไม่ได้: ไก่ทอดหมด · ปิดขายไว้ */
fun MenuItem.why(all: List<Ingredient>): String? {
    if (!available) return "ปิดขายไว้"
    if (sellable) return null
    val out = stockOut.orEmpty().mapNotNull { id -> all.firstOrNull { it.id == id }?.name }
    return if (out.isEmpty()) "ตัวเลือกบังคับหมด" else out.joinToString(" ") + "หมด"
}

private val dashed = PathEffect.dashPathEffect(floatArrayOf(10f, 8f))

/** ช่องเมนูหนึ่งช่อง: รูป ชื่อ ราคา สวิตช์เปิดขาย */
@Composable
private fun MenuCell(i: MenuItem, all: List<Ingredient>, working: Boolean, modifier: Modifier = Modifier, selected: Boolean = false, big: Boolean = false, open: (() -> Unit)? = null, flip: (Boolean) -> Unit) {
    val why = i.why(all)
    Row(
        modifier.fillMaxWidth().heightIn(min = if (big) 102.dp else 80.dp).alpha(if (working) 0.6f else 1f)
            .then(if (open != null) Modifier.tap(label = "แก้เมนู", onClick = open) else Modifier)
            .box(if (selected) K.colors.brandTint else K.colors.surface, 16.dp, if (selected) K.colors.brand else K.colors.hair, if (selected) 2.dp else 1.dp).padding(horizontal = 10.dp, vertical = 6.dp),
        Arrangement.spacedBy(10.dp), Alignment.CenterVertically,
    ) {
        if (i.imageUrl == null) Box(Modifier.size(50.dp).drawBehind { drawRoundRect(Color(0xFFC9C9CE), cornerRadius = CornerRadius(11.dp.toPx()), style = Stroke(1.5.dp.toPx(), pathEffect = dashed)) }, Alignment.Center) { Ic(Icons.Filled.PhotoCamera, 18.dp) }
        else RemoteImage(thumb(i.imageUrl), Modifier.size(50.dp).clip(RoundedCornerShape(11.dp)))
        Column(Modifier.weight(1f)) {
            T(i.name, b(if (big) 17 else 15, W6), maxLines = 3)
            T(baht(i.price) + (why?.let { " $it" } ?: ""), if (why == null) b(13) else b(13, W6), if (why == null) K.colors.muted else K.colors.bad, maxLines = 2)
        }
        Switch(i.sellable, { on -> if (on && i.available && why != null) Toast.show("$why เปิดวัตถุดิบก่อนถึงจะขายได้") else flip(on) }, Modifier.semantics { contentDescription = "ขาย ${i.name}" }, enabled = !working, colors = shopSwitch())
    }
}

@Composable
private fun shopSwitch() = SwitchDefaults.colors(checkedThumbColor = Color.White, checkedTrackColor = K.colors.brand, uncheckedThumbColor = Color.White, uncheckedTrackColor = Color(0xFF8E8E93), uncheckedBorderColor = Color(0xFF8E8E93))

@Composable
private fun Grid(list: List<MenuItem>, modifier: Modifier, cell: @Composable (MenuItem, Modifier) -> Unit) = LazyVerticalGrid(
    GridCells.Adaptive(260.dp), modifier, contentPadding = PaddingValues(bottom = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp),
) { items(list, key = { it.id }) { cell(it, Modifier.animateItem()) } }

@Composable
fun WideMenu() {
    val menu = rememberLoader<MenuResponse>("/shop/menu")
    val screen = LocalScreen.current
    val desk = rememberDesk(menu)
    val view = remember { MenuView() }
    val working = desk.working
    val patch = desk::patch
    var allStock by remember { mutableStateOf(false) }
    // เมนูที่กำลังแก้ · "" = เพิ่มเมนูใหม่
    var editing by rememberSaveable { mutableStateOf<String?>(null) }
    var dirty by remember { mutableStateOf(false) }
    var ask by remember { mutableStateOf<Ask?>(null) }
    var naming by remember { mutableStateOf<String?>(null) }
    val d = menu.data ?: return LoadingOrError(menu.error) { menu.load() }
    val all = d.ingredients.orEmpty()
    val now = editing ?: d.items.firstOrNull()?.id.orEmpty()
    val edit: (String) -> Unit = { id ->
        if (id != now) {
            if (dirty) ask = Ask("ทิ้งที่แก้ไว้?", null, "ทิ้ง ไม่บันทึก", cancel = "แก้ต่อ") { dirty = false; editing = id } else editing = id
        }
    }
    Row(Modifier.fillMaxSize().padding(horizontal = EDGE), Arrangement.spacedBy(GAP)) {
        BoxWithConstraints(Modifier.width(if (screen.roomy) 168.dp else 148.dp).fillMaxHeight()) {
            val h = maxHeight
            Column(Modifier.verticalScroll(rememberScrollState()).heightIn(min = h).padding(bottom = 16.dp), Arrangement.spacedBy(4.dp)) {
                val out = d.items.count { !it.sellable }
                (listOf(Triple("all", "ทั้งหมด", d.items.size)) + (if (out > 0) listOf(Triple("out", "หมดอยู่", out)) else emptyList()) + d.categories.orEmpty().map { c -> Triple(c.id, c.name, d.items.count { it.categoryId == c.id }) }).forEach { (id, name, n) ->
                    val on = id == view.category
                    Row(
                        Modifier.fillMaxWidth().heightIn(min = 52.dp).tap { view.category = id }.semantics { selected = on }.box(if (on) K.colors.ink else Color.Transparent, 14.dp).padding(horizontal = 14.dp, vertical = 6.dp),
                        Arrangement.spacedBy(4.dp), Alignment.CenterVertically,
                    ) {
                        T(name, b(15, W6), if (on) Color.White else K.colors.ink, Modifier.weight(1f), maxLines = 2)
                        T("$n", b(14, W5), if (on) Color.White else K.colors.ink)
                    }
                }
                Row(Modifier.fillMaxWidth().heightIn(min = 44.dp).tap { naming = "category" }.padding(horizontal = 14.dp), Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
                    Ic(Icons.Filled.FolderOpen, 17.dp)
                    T("จัดหมวด", b(14, W6), K.colors.muted, maxLines = 1)
                }
                OutlineButton("เพิ่มเมนู", icon = Icons.Filled.Add) { edit("") }
                Spacer(Modifier.weight(1f).heightIn(min = 24.dp))
                Row(Modifier.fillMaxWidth().padding(start = 2.dp), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                    T("วัตถุดิบ แตะเมื่อหมด", b(14, W7), modifier = Modifier.weight(1f), maxLines = 2)
                    var more by remember { mutableStateOf(false) }
                    Box {
                        Box(Modifier.size(36.dp).tap { more = true }.semantics { contentDescription = "จัดการวัตถุดิบ" }, Alignment.Center) { Ic(Icons.Filled.MoreHoriz, 20.dp, K.colors.ink) }
                        PopMenu(more, { more = false }, listOf(Item("เพิ่มวัตถุดิบ") { naming = "ingredient" }) + all.map { x ->
                            Item("ลบ ${x.name}", danger = true) { ask = Ask("ลบวัตถุดิบ ${x.name}?", null, "ลบวัตถุดิบ") { patch("/shop/ingredients/${x.id}", x.id, mapOf("deleted" to true)) } }
                        })
                    }
                }
                if (all.isEmpty()) T("เพิ่มวัตถุดิบแล้วผูกกับเมนู กดหมดครั้งเดียวปิดทุกเมนูที่ใช้", b(13), K.colors.muted)
                val sorted = all.sortedBy { it.available }
                (if (allStock) sorted else sorted.filterIndexed { i, x -> i < MENU_STOCK || !x.available }).forEach { x -> StockChip(x.name, x.available, full = true, enabled = x.id !in working) { patch("/shop/ingredients/${x.id}", x.id, mapOf("available" to !x.available)) } }
                if (all.size > MENU_STOCK) Box(Modifier.heightIn(min = 44.dp).tap { allStock = !allStock }.padding(horizontal = 2.dp), Alignment.Center) { T(if (allStock) "ย่อวัตถุดิบ" else "ดูทั้งหมด ${all.size}", b(14, W6), K.colors.brandDark, maxLines = 1) }
            }
        }
        if (d.items.isEmpty()) Box(Modifier.weight(1f)) { EmptyNote("ยังไม่มีเมนู ใส่ชื่อกับราคาทางขวาเพื่อเริ่ม") }
        else Column(Modifier.weight(1f).fillMaxHeight(), Arrangement.spacedBy(8.dp)) {
            val picks = view.picks
            val shown = d.items.filter(view::shows)
            Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
                if (d.items.size > MENU_SEARCH) MenuSearch(view.query, Modifier.weight(1f)) { view.query = it } else Spacer(Modifier.weight(1f))
                if (picks == null) {
                    if (view.category == "out") OutlineButton("เปิดขายทั้งหมด", Modifier.width(136.dp)) { ask = askReopen(desk, view) }
                    OutlineButton("แก้หลายเมนู", Modifier.width(116.dp)) { if (dirty) Toast.show("บันทึกเมนูที่แก้อยู่ก่อน") else view.picks = emptySet() }
                }
            }
            if (shown.isEmpty()) Box(Modifier.weight(1f)) { EmptyNote(if (view.searching) "ไม่พบเมนูนี้" else "ไม่มีเมนูในหมวดนี้") }
            else Grid(shown, Modifier.weight(1f).fillMaxWidth()) { i, m ->
                if (picks != null) PickCell(i, i.id in picks, m) { view.tap(i.id) }
                else MenuCell(i, all, i.id in working, m, selected = i.id == now, open = { edit(i.id) }) { on -> desk.flip(i, on) }
            }
            if (picks != null) BulkBar(menu, desk, view, Modifier.padding(bottom = 10.dp).clip(RoundedCornerShape(18.dp)))
        }
        // แก้หลายเมนูอยู่ = ใช้ที่ของฟอร์มให้รายการ
        if (view.picks == null) Box(Modifier.width(if (screen.roomy) 372.dp else 330.dp).fillMaxHeight().panel()) {
            key(now) {
                ItemForm(d.items.firstOrNull { it.id == now }, menu, wide = true, startCategory = view.real, onDirty = { dirty = it }) { r ->
                    dirty = false
                    when (r) {
                        is ItemDone.Saved -> editing = r.id
                        ItemDone.Deleted -> editing = null
                        ItemDone.More -> Unit
                    }
                }
            }
        }
    }
    AskDialog(ask) { ask = null }
    when (naming) {
        "category" -> CategorySheet(menu, desk) { naming = null }
        "ingredient" -> IngredientSheet(null, menu) { naming = null }
    }
}

/** ช่องเมนูตอนแก้หลายเมนู: แตะเพื่อเลือก */
@Composable
private fun PickCell(i: MenuItem, on: Boolean, modifier: Modifier, onClick: () -> Unit) = Row(
    modifier.fillMaxWidth().heightIn(min = 80.dp).toggleable(on, remember { MutableInteractionSource() }, null, role = Role.Checkbox) { Feedback.tap(); onClick() }
        .box(if (on) K.colors.brandTint else K.colors.surface, 16.dp, if (on) K.colors.brand else K.colors.hair, if (on) 2.dp else 1.dp).padding(horizontal = 12.dp, vertical = 6.dp),
    Arrangement.spacedBy(12.dp), Alignment.CenterVertically,
) {
    PickBox(on)
    Column(Modifier.weight(1f)) {
        T(i.name, b(15, W6), maxLines = 2)
        T(baht(i.price) + if (i.sellable) "" else " หมดอยู่", b(13), if (i.sellable) K.colors.muted else K.colors.bad, maxLines = 1)
    }
}

// ---------- ของหมด (หน้าร้าน/ครัว) ----------

@Composable
fun WideSoldOut() {
    val menu = rememberLoader<MenuResponse>("/shop/menu")
    val desk = rememberDesk(menu)
    val working = desk.working
    val patch = desk::patch
    var category by rememberSaveable { mutableStateOf("all") }
    val d = menu.data ?: return LoadingOrError(menu.error) { menu.load() }
    val all = d.ingredients.orEmpty()
    Row(Modifier.fillMaxSize().padding(horizontal = EDGE), Arrangement.spacedBy(GAP)) {
        if (all.isNotEmpty()) Column(Modifier.width(if (LocalScreen.current.roomy) 262.dp else 220.dp).fillMaxHeight().verticalScroll(rememberScrollState()).padding(bottom = 16.dp), Arrangement.spacedBy(8.dp)) {
            Column(Modifier.padding(horizontal = 4.dp)) {
                ZoneTitle("วัตถุดิบ")
                T("แตะเมื่อหมด เมนูที่ใช้จะปิดให้เอง", b(13), K.colors.muted)
            }
            all.sortedBy { it.available }.forEach { x ->
                val fg = if (x.available) K.colors.ink else K.colors.bad
                Row(
                    Modifier.fillMaxWidth().heightIn(min = 86.dp).alpha(if (x.id in working) 0.5f else 1f).tap(x.id !in working) { patch("/shop/ingredients/${x.id}", x.id, mapOf("available" to !x.available)) }
                        .box(if (x.available) K.colors.surface else K.colors.badBg, 16.dp, if (x.available) K.colors.line else K.colors.bad, if (x.available) 1.dp else 2.dp).padding(horizontal = 16.dp, vertical = 8.dp),
                    Arrangement.spacedBy(8.dp), Alignment.CenterVertically,
                ) {
                    T(x.name, b(18, W7), fg, Modifier.weight(1f), maxLines = 2)
                    T(if (x.available) "มีของ" else "หมด", b(14, W6), fg)
                }
            }
        }
        val off = d.items.count { !it.sellable }
        Column(Modifier.weight(1f).fillMaxHeight(), Arrangement.spacedBy(8.dp)) {
            Row(Modifier.fillMaxWidth().heightIn(min = 46.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
                ZoneTitle("เมนู")
                Pill("ขายอยู่ ${d.items.size - off}", Tone.Ok)
                if (off > 0) Pill("ปิดอยู่ $off", Tone.Bad)
                Row(Modifier.weight(1f).horizontalScroll(rememberScrollState()), Arrangement.spacedBy(8.dp, Alignment.End)) {
                    Chip("ทั้งหมด", category == "all") { category = "all" }
                    d.categories.orEmpty().forEach { c -> Chip(c.name, category == c.id) { category = c.id } }
                }
            }
            Grid(d.items.filter { category == "all" || it.categoryId == category }, Modifier.weight(1f).fillMaxWidth()) { i, m ->
                MenuCell(i, all, i.id in working, m, big = true) { on -> patch("/shop/menu/items/${i.id}", i.id, mapOf("available" to on)) }
            }
        }
    }
}
