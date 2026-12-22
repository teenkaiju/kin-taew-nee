package com.kintaewnee.shop.ui.screens

import androidx.compose.foundation.border
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.MoreHoriz
import androidx.compose.material.icons.filled.PhotoCamera
import androidx.compose.material.icons.filled.UnfoldMore
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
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
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.kintaewnee.shop.api.Api
import com.kintaewnee.shop.api.Ingredient
import com.kintaewnee.shop.api.ItemCreated
import com.kintaewnee.shop.api.MenuItem
import com.kintaewnee.shop.api.MenuResponse
import com.kintaewnee.shop.launchApp
import com.kintaewnee.shop.store.Feedback
import com.kintaewnee.shop.store.ImageEncoder
import com.kintaewnee.shop.store.Toast
import com.kintaewnee.shop.ui.baht
import com.kintaewnee.shop.ui.bahtInput
import com.kintaewnee.shop.ui.components.Ask
import com.kintaewnee.shop.ui.components.AskDialog
import com.kintaewnee.shop.ui.components.BoardButton
import com.kintaewnee.shop.ui.components.Capsule
import com.kintaewnee.shop.ui.components.Chip
import com.kintaewnee.shop.ui.components.EDGE
import com.kintaewnee.shop.ui.components.EmptyNote
import com.kintaewnee.shop.ui.components.ErrorBanner
import com.kintaewnee.shop.ui.components.GAP
import com.kintaewnee.shop.ui.components.Ic
import com.kintaewnee.shop.ui.components.Item
import com.kintaewnee.shop.ui.components.Line
import com.kintaewnee.shop.ui.components.Loader
import com.kintaewnee.shop.ui.components.LoadingOrError
import com.kintaewnee.shop.ui.components.LocalScreen
import com.kintaewnee.shop.ui.components.OutlineButton
import com.kintaewnee.shop.ui.components.Pill
import com.kintaewnee.shop.ui.components.PopMenu
import com.kintaewnee.shop.ui.components.RemoteImage
import com.kintaewnee.shop.ui.components.StockChip
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.TextBtn
import com.kintaewnee.shop.ui.components.Tone
import com.kintaewnee.shop.ui.components.ZoneTitle
import com.kintaewnee.shop.ui.components.box
import com.kintaewnee.shop.ui.components.colors
import com.kintaewnee.shop.ui.components.panel
import com.kintaewnee.shop.ui.components.rememberCropPicker
import com.kintaewnee.shop.ui.components.rememberLoader
import com.kintaewnee.shop.ui.imageUrl
import com.kintaewnee.shop.ui.satang
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.W5
import com.kintaewnee.shop.ui.theme.W6
import com.kintaewnee.shop.ui.theme.W7
import com.kintaewnee.shop.ui.theme.b
import com.kintaewnee.shop.ui.thumb
import kotlinx.serialization.json.JsonNull

// เมนูบนจอกว้าง · เจ้าของ: หมวด | รายการ | ฟอร์มแก้ (S2-Menu) · หน้าร้าน/ครัว: วัตถุดิบ | รายการ เปิดปิดขายอย่างเดียว (S2-FrontSold)

/** ทำไมขายไม่ได้: ไก่ทอดหมด · ปิดขายไว้ */
private fun MenuItem.why(all: List<Ingredient>): String? {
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
private fun rememberPatch(menu: Loader<MenuResponse>): Pair<Set<String>, (String, String, Map<String, Any?>) -> Unit> {
    var working by remember { mutableStateOf(emptySet<String>()) }
    return working to { path, id, body ->
        working = working + id
        launchApp(onError = { working = working - id }) {
            if (menu.run { Api.run("PATCH", path, body) }) Feedback.success() else Toast.show(menu.error ?: "บันทึกไม่สำเร็จ")
            working = working - id
        }
    }
}

@Composable
private fun Grid(list: List<MenuItem>, modifier: Modifier, cell: @Composable (MenuItem, Modifier) -> Unit) = LazyVerticalGrid(
    GridCells.Adaptive(260.dp), modifier, contentPadding = PaddingValues(bottom = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp),
) { items(list, key = { it.id }) { cell(it, Modifier.animateItem()) } }

@Composable
fun WideMenu() {
    val menu = rememberLoader<MenuResponse>("/shop/menu")
    val screen = LocalScreen.current
    val (working, patch) = rememberPatch(menu)
    var category by rememberSaveable { mutableStateOf("all") }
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
                (listOf(Triple("all", "ทั้งหมด", d.items.size)) + d.categories.orEmpty().map { c -> Triple(c.id, c.name, d.items.count { it.categoryId == c.id }) }).forEach { (id, name, n) ->
                    val on = id == category
                    Row(
                        Modifier.fillMaxWidth().heightIn(min = 52.dp).tap { category = id }.semantics { selected = on }.box(if (on) K.colors.ink else Color.Transparent, 14.dp).padding(horizontal = 14.dp, vertical = 6.dp),
                        Arrangement.spacedBy(4.dp), Alignment.CenterVertically,
                    ) {
                        T(name, b(15, W6), if (on) Color.White else K.colors.ink, Modifier.weight(1f), maxLines = 2)
                        T("$n", b(14, W5), if (on) Color.White else K.colors.ink)
                    }
                }
                Row(Modifier.fillMaxWidth().heightIn(min = 44.dp).tap { naming = "category" }.padding(horizontal = 14.dp), Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
                    Ic(Icons.Filled.Add, 17.dp)
                    T("เพิ่มหมวด", b(14, W6), K.colors.muted, maxLines = 1)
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
                all.sortedBy { it.available }.forEach { x -> StockChip(x.name, x.available, full = true, enabled = x.id !in working) { patch("/shop/ingredients/${x.id}", x.id, mapOf("available" to !x.available)) } }
            }
        }
        if (d.items.isEmpty()) Box(Modifier.weight(1f)) { EmptyNote("ยังไม่มีเมนู ใส่ชื่อกับราคาทางขวาเพื่อเริ่ม") }
        else Grid(d.items.filter { category == "all" || it.categoryId == category }, Modifier.weight(1f).fillMaxHeight()) { i, m ->
            MenuCell(i, all, i.id in working, m, selected = i.id == now, open = { edit(i.id) }) { on -> patch("/shop/menu/items/${i.id}", i.id, mapOf("available" to on)) }
        }
        Box(Modifier.width(if (screen.roomy) 372.dp else 330.dp).fillMaxHeight().panel()) {
            key(now) { ItemEditor(d.items.firstOrNull { it.id == now }, category.takeIf { it != "all" }, menu, { dirty = it }) { id -> dirty = false; editing = id } }
        }
    }
    AskDialog(ask) { ask = null }
    when (naming) {
        "category" -> NameSheet("เพิ่มหมวด", "เช่น เครื่องดื่ม", "/shop/menu/categories", menu) { naming = null }
        "ingredient" -> NameSheet("เพิ่มวัตถุดิบ", "เช่น หมูแดง ไข่ต้ม", "/shop/ingredients", menu) { naming = null }
    }
}

/** ฟอร์มแก้เมนู (item = null คือเพิ่มใหม่) · go = เปลี่ยนไปแก้เมนูไหนหลังเพิ่มหรือลบ */
@Composable
private fun ItemEditor(item: MenuItem?, startCategory: String?, menu: Loader<MenuResponse>, onDirty: (Boolean) -> Unit, go: (String?) -> Unit) {
    var name by rememberSaveable { mutableStateOf(item?.name.orEmpty()) }
    var price by rememberSaveable { mutableStateOf(item?.let { bahtInput(it.price) }.orEmpty()) }
    var category by rememberSaveable { mutableStateOf(item?.categoryId ?: startCategory.orEmpty()) }
    var about by rememberSaveable { mutableStateOf(item?.description.orEmpty()) }
    var sheet by remember { mutableStateOf("") }
    var ask by remember { mutableStateOf<Ask?>(null) }
    val all = menu.data?.ingredients.orEmpty()
    val categories = menu.data?.categories.orEmpty()
    val changed = name != item?.name.orEmpty() || price != item?.let { bahtInput(it.price) }.orEmpty() || about != item?.description.orEmpty() || (item != null && category != item.categoryId.orEmpty())
    LaunchedEffect(changed) { onDirty(changed) }
    val valid = name.isNotBlank() && (satang(price) ?: 0) > 0
    val pick = rememberCropPicker(1f, "รูปเมนู") { bmp ->
        val (full, small) = ImageEncoder.menuPhoto(bmp)
        if (menu.run { Api.upload("/shop/menu/items/${item?.id}/image", full, small) }) Toast.show("เปลี่ยนรูปแล้ว") else Toast.show(menu.error ?: "บันทึกไม่สำเร็จ")
    }
    Column(Modifier.fillMaxSize()) {
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(16.dp), Arrangement.spacedBy(12.dp)) {
            Row(Modifier.fillMaxWidth().heightIn(min = 36.dp), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                ZoneTitle(if (item == null) "เพิ่มเมนู" else "แก้เมนู")
                if (item != null) TextBtn("ลบ", Modifier.semantics { contentDescription = "ลบ ${item.name}" }, K.colors.bad) {
                    ask = Ask("ลบ ${item.name}?", "ลูกค้าจะไม่เห็นเมนูนี้อีก", "ลบเมนู") {
                        menu.go({ go(null) }) { Api.run("PATCH", "/shop/menu/items/${item.id}", mapOf("deleted" to true)) }
                    }
                }
            }
            if (item != null) Box(Modifier.fillMaxWidth().height(170.dp).clip(RoundedCornerShape(16.dp))) {
                RemoteImage(item.imageUrl, Modifier.fillMaxSize(), Icons.Filled.PhotoCamera)
                Capsule(if (item.imageUrl == null) "ใส่รูป" else "เปลี่ยนรูป", Modifier.align(Alignment.BottomEnd).padding(8.dp), 44.dp, icon = Icons.Filled.PhotoCamera, onClick = pick)
            }
            Labeled("ชื่อเมนู") { Plain("ชื่อเมนู", name, { name = it }, "เช่น ข้าวมันไก่ต้ม") }
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Labeled("ราคา", Modifier.weight(1f)) { Plain("ราคา", price, { price = it }, "45", KeyboardType.Decimal, suffix = "บาท") }
                Labeled("หมวด", Modifier.weight(1f)) {
                    var open by remember { mutableStateOf(false) }
                    Box {
                        Row(Modifier.fillMaxWidth().heightIn(min = 48.dp).tap { open = true }.border(1.dp, Color(0xFFC9C9CE), RoundedCornerShape(12.dp)).padding(horizontal = 14.dp), Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
                            T(categories.firstOrNull { it.id == category }?.name ?: "ไม่ระบุ", b(16), modifier = Modifier.weight(1f), maxLines = 1)
                            Ic(Icons.Filled.UnfoldMore, 17.dp)
                        }
                        PopMenu(open, { open = false }, listOf(Item("ไม่ระบุ", category.isEmpty()) { category = "" }) + categories.map { c -> Item(c.name, c.id == category) { category = c.id } })
                    }
                }
            }
            Labeled("คำอธิบาย ไม่บังคับ") { Plain("คำอธิบาย", about, { about = it.take(200) }, "เช่น ไก่บ้านต้ม", multiline = true) }
            if (item != null) Column {
                LinkRow("ตัวเลือกให้ลูกค้าเลือก", item.groups.joinToString(", ") { "${it.name} ${it.choices.size} แบบ" }.ifEmpty { "ยังไม่มี" }) { sheet = "options" }
                Line()
                LinkRow("วัตถุดิบที่ใช้", names(item.ingredients.orEmpty(), all).ifEmpty { "ยังไม่ผูก" }) { sheet = "link" }
            } else T("เพิ่มแล้วใส่รูป ตัวเลือก และวัตถุดิบต่อได้", b(14), K.colors.muted)
            ErrorBanner(menu.error)
        }
        BoardButton(if (menu.busy) "กำลังบันทึก…" else if (item == null) "เพิ่มเมนู" else "บันทึก", Modifier.padding(16.dp), height = 52.dp, size = 16, enabled = !menu.busy && valid && changed) {
            val body = mapOf("name" to name.trim(), "price" to (satang(price) ?: 0), "category_id" to category.ifEmpty { JsonNull }, "description" to about.trim())
            if (item != null) menu.go({
                name = name.trim()
                about = about.trim()
                Feedback.success()
                Toast.show("บันทึกแล้ว")
            }) { Api.run("PATCH", "/shop/menu/items/${item.id}", body) }
            else {
                var id: String? = null
                menu.go({
                    Feedback.success()
                    Toast.show("เพิ่ม ${name.trim()} แล้ว")
                    go(id)
                }) { id = Api.post<ItemCreated>("/shop/menu/items", body).id }
            }
        }
    }
    if (item != null && sheet == "options") OptionsSheet(item, all, menu) { sheet = "" }
    if (item != null && sheet == "link") LinkSheet(item, all, menu) { sheet = "" }
    AskDialog(ask) { ask = null }
}

@Composable
private fun Labeled(label: String, modifier: Modifier = Modifier, content: @Composable () -> Unit) = Column(modifier, Arrangement.spacedBy(5.dp)) {
    T(label, b(14, W5))
    content()
}

@Composable
private fun Plain(label: String, value: String, onChange: (String) -> Unit, placeholder: String, keyboard: KeyboardType = KeyboardType.Text, suffix: String? = null, multiline: Boolean = false) = BasicTextField(
    value, onChange, Modifier.fillMaxWidth().semantics { contentDescription = label }, textStyle = b(16).copy(color = K.colors.ink), singleLine = !multiline, maxLines = if (multiline) 4 else 1,
    keyboardOptions = KeyboardOptions(keyboardType = keyboard), cursorBrush = SolidColor(K.colors.brand),
    decorationBox = { inner ->
        Row(Modifier.fillMaxWidth().heightIn(min = 48.dp).border(1.dp, Color(0xFFC9C9CE), RoundedCornerShape(12.dp)).padding(horizontal = 14.dp, vertical = 10.dp), Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
            Box(Modifier.weight(1f)) {
                if (value.isEmpty()) T(placeholder, b(16), K.colors.muted.copy(alpha = 0.7f), maxLines = 1)
                inner()
            }
            if (suffix != null) T(suffix, b(15), K.colors.muted, maxLines = 1)
        }
    },
)

@Composable
private fun LinkRow(title: String, sub: String, onClick: () -> Unit) = Row(Modifier.fillMaxWidth().heightIn(min = 56.dp).tap(onClick = onClick).padding(vertical = 8.dp), Arrangement.spacedBy(10.dp), Alignment.CenterVertically) {
    Column(Modifier.weight(1f)) {
        T(title, b(15, W6))
        T(sub, b(13), K.colors.muted, maxLines = 2)
    }
    Ic(Icons.AutoMirrored.Filled.KeyboardArrowRight)
}

// ---------- ของหมด (หน้าร้าน/ครัว) ----------

@Composable
fun WideSoldOut() {
    val menu = rememberLoader<MenuResponse>("/shop/menu")
    val (working, patch) = rememberPatch(menu)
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
