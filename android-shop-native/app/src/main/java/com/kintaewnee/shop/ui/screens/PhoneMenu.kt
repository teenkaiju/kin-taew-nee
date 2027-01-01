package com.kintaewnee.shop.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.MoreHoriz
import androidx.compose.material.icons.filled.PhotoCamera
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material3.Switch
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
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
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.kintaewnee.shop.App
import com.kintaewnee.shop.api.Api
import com.kintaewnee.shop.api.Ingredient
import com.kintaewnee.shop.api.MenuItem
import com.kintaewnee.shop.api.MenuResponse
import com.kintaewnee.shop.api.WalkinCreated
import com.kintaewnee.shop.store.Chime
import com.kintaewnee.shop.store.Feedback
import com.kintaewnee.shop.store.Toast
import com.kintaewnee.shop.ui.Lane
import com.kintaewnee.shop.ui.Route
import com.kintaewnee.shop.ui.baht
import com.kintaewnee.shop.ui.components.ActButton
import com.kintaewnee.shop.ui.components.Ask
import com.kintaewnee.shop.ui.components.AskDialog
import com.kintaewnee.shop.ui.components.Chip
import com.kintaewnee.shop.ui.components.CircleButton
import com.kintaewnee.shop.ui.components.Dim
import com.kintaewnee.shop.ui.components.Ic
import com.kintaewnee.shop.ui.components.Item
import com.kintaewnee.shop.ui.components.LoadingOrError
import com.kintaewnee.shop.ui.components.Look
import com.kintaewnee.shop.ui.components.Num
import com.kintaewnee.shop.ui.components.PhoneButton
import com.kintaewnee.shop.ui.components.PhoneHead
import com.kintaewnee.shop.ui.components.PhonePage
import com.kintaewnee.shop.ui.components.PhoneRoot
import com.kintaewnee.shop.ui.components.PhoneRows
import com.kintaewnee.shop.ui.components.PhoneScroll
import com.kintaewnee.shop.ui.components.PhoneSegs
import com.kintaewnee.shop.ui.components.PintoEmpty
import com.kintaewnee.shop.ui.components.PlainInput
import com.kintaewnee.shop.ui.components.PopMenu
import com.kintaewnee.shop.ui.components.RemoteImage
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.box
import com.kintaewnee.shop.ui.components.colors
import com.kintaewnee.shop.ui.components.phoneSide
import com.kintaewnee.shop.ui.components.phoneSwitchColors
import com.kintaewnee.shop.ui.components.rememberLoader
import com.kintaewnee.shop.ui.imageUrl
import com.kintaewnee.shop.ui.queueLabel
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.W6
import com.kintaewnee.shop.ui.theme.W7
import com.kintaewnee.shop.ui.theme.b
import com.kintaewnee.shop.ui.thumb
import kotlinx.coroutines.CancellationException

// เมนูบนมือถือ · เจ้าของ: MS-Menu กับ MS-Edit · หน้าร้าน/ครัว: ของหมดอย่างเดียว (SR-FrontSold) · คู่กับ ios-shop/.../PhoneMenu.swift

/** edit = เจ้าของแก้เมนูได้ · หน้าร้านเปิดปิดขายอย่างเดียว */
@Composable
fun PhoneMenu(edit: Boolean) {
    val menu = rememberLoader<MenuResponse>("/shop/menu")
    val desk = rememberDesk(menu)
    val view = remember { MenuView() }
    val working = desk.working
    val patch = desk::patch
    var ask by remember { mutableStateOf<Ask?>(null) }
    var more by remember { mutableStateOf(false) }
    var removing by remember { mutableStateOf(false) }
    var adding by remember { mutableStateOf("") }
    val d = menu.data
    val ings = d?.ingredients.orEmpty()
    val remove: (Ingredient) -> Unit = { x -> ask = Ask("ลบวัตถุดิบ ${x.name}?", null, "ลบวัตถุดิบ") { patch("/shop/ingredients/${x.id}", x.id, mapOf("deleted" to true)) } }
    PhoneRoot(if (edit) "เมนู" else "ของหมด", {
        if (edit) {
            Box {
                CircleButton(Icons.Filled.MoreHoriz, "จัดการวัตถุดิบและหมวด") { more = true }
                PopMenu(more, { more = false }, buildList {
                    add(Item("เพิ่มวัตถุดิบ") { adding = "ingredient" })
                    add(Item("จัดหมวด") { adding = "category" })
                    if (!d?.items.isNullOrEmpty()) add(Item("แก้หลายเมนู") { view.picks = emptySet() })
                    if (ings.isNotEmpty()) add(Item("ลบวัตถุดิบ", danger = true) { removing = true })
                })
                PopMenu(removing, { removing = false }, ings.map { x -> Item(x.name, danger = true) { remove(x) } })
            }
            Row(Modifier.height(42.dp).tap { App.router.push(Route.Dish(null)) }.background(K.colors.ink, CircleShape).padding(start = 14.dp, end = 18.dp), Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
                Ic(Icons.Filled.Add, 19.dp, Color.White)
                T("เพิ่มเมนู", b(15, W6), Color.White, maxLines = 1)
            }
        }
    }) {
        // แถบหมวดใต้หัว อยู่กับที่ตอนเลื่อน
        val tabs = d?.let { m ->
            val out = m.items.count { !it.sellable }
            listOf("all" to "ทั้งหมด ${m.items.size}") + (if (out > 0) listOf("out" to "หมดอยู่ $out") else emptyList()) + m.categories.orEmpty().map { c -> c.id to "${c.name} ${m.items.count { it.categoryId == c.id }}" }
        }.orEmpty()
        if (tabs.size > 1) Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(start = phoneSide(), end = phoneSide(), top = 4.dp, bottom = 10.dp), Arrangement.spacedBy(8.dp)) {
            tabs.forEach { (id, title) -> Chip(title, view.category == id) { view.category = id } }
        }
        PhoneScroll({ menu.load() }, Modifier.weight(1f)) {
            if (d == null) return@PhoneScroll LoadingOrError(menu.error) { menu.load() }
            if (view.picks == null) Stock(ings, edit, working, onFlip = { x -> patch("/shop/ingredients/${x.id}", x.id, mapOf("available" to !x.available)) }, onRemove = remove)
            // มีหมวด = แยกกล่องตามหมวด · ไม่มี = กล่องเดียว
            val cats = d.categories.orEmpty()
            val known = cats.map { it.id }.toSet()
            val shown = d.items.filter(view::shows)
            val rest = shown.filter { it.categoryId !in known }
            val groups = (cats.map { c -> Triple(c.id, c.name, shown.filter { it.categoryId == c.id }) } + Triple("", if (cats.isEmpty() || rest.size == shown.size) "" else "ไม่มีหมวด", rest)).filter { it.third.isNotEmpty() }
            if (d.items.size > MENU_SEARCH) MenuSearch(view.query) { view.query = it }
            if (edit && view.category == "out" && view.picks == null) PhoneButton("เปิดขายทุกอย่างที่หมด", look = Look.Line, height = 48.dp) { ask = askReopen(desk, view) }
            groups.forEach { (id, name, items) ->
                if (name.isNotEmpty()) Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                    PhoneHead(name)
                    if (edit && id.isNotEmpty() && view.picks == null && !view.searching && view.category != "out") {
                        val word = if (items.any { it.available }) "ปิด" else "เปิด"
                        Box(Modifier.heightIn(min = 44.dp).tap { desk.go(items, mapOf("available" to (word == "เปิด"))) }.semantics { contentDescription = "${word}ทั้งหมวด $name" }, Alignment.Center) { T("${word}ทั้งหมวด", b(14, W6), K.colors.brandDark, Modifier.clearAndSetSemantics {}, maxLines = 1) }
                    }
                }
                PhoneRows(items, { it.id }) { i ->
                    val picks = view.picks
                    if (picks != null) PickRow(i, ings, i.id in picks) { view.tap(i.id) }
                    else DishRow(i, ings, edit, i.id in working, desk, view) { on -> if (edit) desk.flip(i, on) else patch("/shop/menu/items/${i.id}", i.id, mapOf("available" to on)) }
                }
            }
            if (d.items.isNotEmpty() && groups.isEmpty()) PintoEmpty(if (view.searching) "ไม่พบเมนูนี้" else "ไม่มีเมนูในหมวดนี้")
            if (d.items.isEmpty()) PintoEmpty("ยังไม่มีเมนู", if (edit) "แตะเพิ่มเมนูเพื่อเริ่มขาย" else "เจ้าของร้านเป็นคนเพิ่มเมนู")
        }
        if (view.picks != null) BulkBar(menu, desk, view)
    }
    AskDialog(ask) { ask = null }
    if (adding == "category") CategorySheet(menu, desk) { adding = "" }
    if (adding == "ingredient") IngredientSheet(null, menu) { adding = "" }
}

@Composable
private fun Stock(all: List<Ingredient>, edit: Boolean, working: Set<String>, onFlip: (Ingredient) -> Unit, onRemove: (Ingredient) -> Unit) {
    var open by remember { mutableStateOf(false) }
    if (all.isEmpty()) return T(if (edit) "เพิ่มวัตถุดิบแล้วผูกกับเมนู กดหมดครั้งเดียวปิดทุกเมนูที่ใช้" else "ปิดเมนูที่หมด ลูกค้าจะสั่งไม่ได้ทันที", b(14), K.colors.muted)
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        T("แตะวัตถุดิบที่หมด เมนูที่ใช้จะปิดให้เอง", b(14), K.colors.muted)
        val sorted = all.sortedBy { it.available }
        (if (open) sorted else sorted.filterIndexed { i, x -> i < MENU_STOCK || !x.available }).chunked(2).forEach { pair ->
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                pair.forEach { x ->
                    val on = x.available
                    val fg = if (on) K.colors.ink else K.colors.bad
                    Row(
                        Modifier.weight(1f).heightIn(min = 52.dp).alpha(if (x.id in working) 0.5f else 1f).tap(x.id !in working, onLongClick = if (edit) ({ onRemove(x) }) else null) { onFlip(x) }
                            .clearAndSetSemantics {
                                contentDescription = if (on) "${x.name} มีของ แตะเมื่อหมด" else "${x.name} หมด แตะเมื่อมีของ"
                                role = Role.Button
                                onClick { onFlip(x); true }
                            }
                            .box(if (on) K.colors.surface else K.colors.badBg, 15.dp, if (on) K.colors.line else K.colors.bad, if (on) 1.dp else 1.5.dp).padding(horizontal = 14.dp),
                        Arrangement.spacedBy(6.dp), Alignment.CenterVertically,
                    ) {
                        T(x.name, b(16, W7), fg, Modifier.weight(1f), maxLines = 1)
                        T(if (on) "มีของ" else "หมด", b(13, W6), fg, maxLines = 1)
                    }
                }
                if (pair.size == 1) Spacer(Modifier.weight(1f))
            }
        }
        if (all.size > MENU_STOCK) Box(Modifier.heightIn(min = 44.dp).tap { open = !open }, Alignment.Center) { T(if (open) "ย่อวัตถุดิบ" else "ดูวัตถุดิบทั้งหมด ${all.size}", b(15, W6), K.colors.brandDark, maxLines = 1) }
    }
}

private val dash = PathEffect.dashPathEffect(floatArrayOf(10f, 8f))

@Composable
private fun DishRow(i: MenuItem, ings: List<Ingredient>, edit: Boolean, busy: Boolean, desk: MenuDesk, view: MenuView, flip: (Boolean) -> Unit) {
    val why = i.why(ings)
    var more by remember { mutableStateOf(false) }
    Row(Modifier.fillMaxWidth().heightIn(min = 73.dp).alpha(if (busy) 0.6f else 1f), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
        Box(Modifier.weight(1f)) {
            Row(
                Modifier.fillMaxWidth().then(if (edit) Modifier.tap(scale = 0.99f, label = "แก้เมนู", onLongClick = { more = true }) { App.router.push(Route.Dish(i.id)) } else Modifier).semantics(mergeDescendants = true) {}.padding(vertical = 10.dp),
                Arrangement.spacedBy(12.dp), Alignment.CenterVertically,
            ) { DishInfo(i, why, edit) }
            PopMenu(more, { more = false }, listOf(
                Item(if (i.available) "ปิดขาย" else "เปิดขาย") { desk.flip(i, !i.available) },
                Item("เลือกหลายเมนู") { view.picks = setOf(i.id) },
                Item("ลบ", danger = true) { desk.go(listOf(i), mapOf("deleted" to true)) },
            ))
        }
        Switch(
            i.sellable, { on -> if (on && i.available && why != null) Toast.show("$why เปิดวัตถุดิบก่อนถึงจะขายได้") else flip(on) },
            Modifier.semantics { contentDescription = "ขาย ${i.name}" }, enabled = !busy, colors = phoneSwitchColors(),
        )
    }
}

/** แถวตอนแก้หลายเมนู: แตะเพื่อเลือก */
@Composable
private fun PickRow(i: MenuItem, ings: List<Ingredient>, on: Boolean, onClick: () -> Unit) = Row(
    Modifier.fillMaxWidth().heightIn(min = 73.dp).toggleable(on, remember { MutableInteractionSource() }, null, role = Role.Checkbox) { Feedback.tap(); onClick() }.padding(vertical = 10.dp),
    Arrangement.spacedBy(12.dp), Alignment.CenterVertically,
) {
    PickBox(on)
    DishInfo(i, i.why(ings), true)
}

@Composable
private fun RowScope.DishInfo(i: MenuItem, why: String?, edit: Boolean) {
    if (edit) {
        if (i.imageUrl == null) Box(Modifier.size(50.dp).drawBehind { drawRoundRect(Dim, cornerRadius = CornerRadius(13.dp.toPx()), style = Stroke(1.5.dp.toPx(), pathEffect = dash)) }, Alignment.Center) { Ic(Icons.Filled.PhotoCamera, 18.dp) }
        else RemoteImage(thumb(i.imageUrl), Modifier.size(50.dp).clip(RoundedCornerShape(13.dp)))
    }
    Column(Modifier.weight(1f)) {
        T(i.name, b(16, W6), if (why == null) K.colors.ink else K.colors.muted)
        if (why != null) T(if (edit) "${baht(i.price)} $why" else why, b(14, W6), K.colors.bad)
        else if (edit) T(baht(i.price), b(14), K.colors.muted)
    }
}

/** แก้เมนู หรือเพิ่มเมนูใหม่ (id = null) · แบบ: MS-Edit */
@Composable
fun PhoneDish(id: String?) {
    val menu = rememberLoader<MenuResponse>("/shop/menu")
    val d = menu.data
    val item = d?.items?.firstOrNull { it.id == id }
    if (d == null || (id != null && item == null)) return PhonePage(if (id == null) "เพิ่มเมนู" else "แก้เมนู", refresh = { menu.load() }) {
        if (d == null) LoadingOrError(menu.error) { menu.load() } else PintoEmpty("เมนูนี้ถูกลบแล้ว")
    }
    ItemForm(item, menu, wide = false) { r -> if (r != ItemDone.More) App.router.back() }
}

// ---------- ขายหน้าร้าน ----------

/** ออกคิวให้ลูกค้าหน้าร้าน · แบบ: MS-Walkin */
@Composable
fun PhoneWalkin() {
    val menu = rememberLoader<MenuResponse>("/shop/menu")
    val picked = remember { mutableStateMapOf<String, Int>() }
    var dineIn by remember { mutableStateOf(false) }
    var note by remember { mutableStateOf("") }
    var issued by remember { mutableStateOf<Int?>(null) }
    val items = menu.data?.items
    val total = items.orEmpty().sumOf { it.price * (picked[it.id] ?: 0) }
    PhonePage("ขายหน้าร้าน", refresh = { menu.load() }, foot = {
        Row(horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.width(120.dp).semantics(mergeDescendants = true) {}) {
                T("รับเงินที่ร้าน", b(13), K.colors.muted)
                Num(baht(total), b(26, W7))
            }
            ActButton("ออกคิว", Modifier.weight(1f), height = 54.dp, size = 17, radius = 27.dp, enabled = total > 0, then = {
                App.router.home(Lane.Cooking)
                Toast.show(issued?.let { "ออกคิว ${queueLabel(it)} แล้ว" } ?: "ออกคิวแล้ว", good = true)
                App.store.resync()
            }) {
                try {
                    val body = picked.filter { it.value > 0 }.map { mapOf("id" to it.key, "qty" to it.value) }
                    issued = Api.post<WalkinCreated>("/shop/walkins", mapOf("items" to body, "dine_in" to dineIn, "note" to note)).walkin?.queueNo
                    Feedback.success()
                    Chime.play(Chime.Name.Done)
                    true
                } catch (e: CancellationException) {
                    throw e
                } catch (e: Exception) {
                    Feedback.error()
                    Chime.play(Chime.Name.Error)
                    Toast.show(e)
                    false
                }
            }
        }
    }) {
        PhoneSegs(listOf(false to "กลับบ้าน", true to "กินที่ร้าน"), dineIn) { dineIn = it }
        if (items == null) return@PhonePage LoadingOrError(menu.error) { menu.load() }
        PhoneRows(items, { it.id }) { m ->
            val q = picked[m.id] ?: 0
            Row(Modifier.fillMaxWidth().heightIn(min = 66.dp), Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
                Column(Modifier.weight(1f).semantics(mergeDescendants = true) {}) {
                    T(m.name, b(16, W6), if (m.sellable) K.colors.ink else K.colors.muted)
                    T(if (m.sellable) baht(m.price) else "หมด", b(14), if (m.sellable) K.colors.muted else K.colors.bad)
                }
                Step(Icons.Filled.Remove, "ลด ${m.name}", q > 0) { picked[m.id] = q - 1 }
                Box(Modifier.widthIn(min = 30.dp).semantics { contentDescription = "จำนวน $q" }, Alignment.Center) { Num("$q", b(18, W7), if (q > 0) K.colors.brand else Dim, Modifier.clearAndSetSemantics {}) }
                Step(Icons.Filled.Add, "เพิ่ม ${m.name}", m.sellable && q < 50) { picked[m.id] = q + 1 }
            }
        }
        PlainInput(note, { note = it }, "หมายเหตุ เช่น ไม่เอาหนัง", fill = K.colors.surface, lines = 3)
        T("ลูกค้าจ่ายที่ร้านตามปกติ คิวนี้ต่อจากออเดอร์ออนไลน์", b(13), K.colors.muted, Modifier.padding(horizontal = 4.dp))
    }
}

@Composable
private fun Step(icon: ImageVector, label: String, on: Boolean, onClick: () -> Unit) =
    Box(Modifier.size(44.dp).tap(on, scale = 0.92f) { Feedback.tap(); onClick() }.background(K.colors.fill, CircleShape), Alignment.Center) { Ic(icon, 20.dp, if (on) K.colors.ink else Dim, label) }
