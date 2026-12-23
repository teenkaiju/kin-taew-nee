package com.kintaewnee.shop.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.MoreHoriz
import androidx.compose.material.icons.filled.PhotoCamera
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.UnfoldMore
import androidx.compose.material3.Switch
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateMapOf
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
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.kintaewnee.shop.App
import com.kintaewnee.shop.api.Api
import com.kintaewnee.shop.api.Ingredient
import com.kintaewnee.shop.api.ItemCreated
import com.kintaewnee.shop.api.MenuItem
import com.kintaewnee.shop.api.MenuResponse
import com.kintaewnee.shop.api.WalkinCreated
import com.kintaewnee.shop.launchApp
import com.kintaewnee.shop.store.Chime
import com.kintaewnee.shop.store.Feedback
import com.kintaewnee.shop.store.ImageEncoder
import com.kintaewnee.shop.store.Toast
import com.kintaewnee.shop.ui.Lane
import com.kintaewnee.shop.ui.Route
import com.kintaewnee.shop.ui.baht
import com.kintaewnee.shop.ui.bahtInput
import com.kintaewnee.shop.ui.components.ActButton
import com.kintaewnee.shop.ui.components.Ask
import com.kintaewnee.shop.ui.components.AskDialog
import com.kintaewnee.shop.ui.components.CircleButton
import com.kintaewnee.shop.ui.components.Dim
import com.kintaewnee.shop.ui.components.ErrorBanner
import com.kintaewnee.shop.ui.components.FieldFrame
import com.kintaewnee.shop.ui.components.Ic
import com.kintaewnee.shop.ui.components.Item
import com.kintaewnee.shop.ui.components.Loader
import com.kintaewnee.shop.ui.components.LoadingOrError
import com.kintaewnee.shop.ui.components.Num
import com.kintaewnee.shop.ui.components.PhoneCard
import com.kintaewnee.shop.ui.components.PhoneField
import com.kintaewnee.shop.ui.components.PhoneGroup
import com.kintaewnee.shop.ui.components.PhoneHead
import com.kintaewnee.shop.ui.components.PhoneLine
import com.kintaewnee.shop.ui.components.PhonePage
import com.kintaewnee.shop.ui.components.PhoneRoot
import com.kintaewnee.shop.ui.components.PhoneRow
import com.kintaewnee.shop.ui.components.PhoneRows
import com.kintaewnee.shop.ui.components.PhoneScroll
import com.kintaewnee.shop.ui.components.PhoneSegs
import com.kintaewnee.shop.ui.components.PhoneSwitch
import com.kintaewnee.shop.ui.components.PintoEmpty
import com.kintaewnee.shop.ui.components.PlainInput
import com.kintaewnee.shop.ui.components.PopMenu
import com.kintaewnee.shop.ui.components.RemoteImage
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.TextBtn
import com.kintaewnee.shop.ui.components.box
import com.kintaewnee.shop.ui.components.colors
import com.kintaewnee.shop.ui.components.phoneSwitchColors
import com.kintaewnee.shop.ui.components.rememberCropPicker
import com.kintaewnee.shop.ui.components.rememberLoader
import com.kintaewnee.shop.ui.imageUrl
import com.kintaewnee.shop.ui.queueLabel
import com.kintaewnee.shop.ui.satang
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.W6
import com.kintaewnee.shop.ui.theme.W7
import com.kintaewnee.shop.ui.theme.b
import com.kintaewnee.shop.ui.thumb
import kotlinx.coroutines.CancellationException
import kotlinx.serialization.json.JsonNull

// เมนูบนมือถือ · เจ้าของ: MS-Menu กับ MS-Edit · หน้าร้าน/ครัว: ของหมดอย่างเดียว (SR-FrontSold) · คู่กับ ios-shop/.../PhoneMenu.swift

/** edit = เจ้าของแก้เมนูได้ · หน้าร้านเปิดปิดขายอย่างเดียว */
@Composable
fun PhoneMenu(edit: Boolean) {
    val menu = rememberLoader<MenuResponse>("/shop/menu")
    val (working, patch) = rememberPatch(menu)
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
                    add(Item("เพิ่มหมวด") { adding = "category" })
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
        PhoneScroll({ menu.load() }, Modifier.weight(1f)) {
            if (d == null) return@PhoneScroll LoadingOrError(menu.error) { menu.load() }
            Stock(ings, edit, working, onFlip = { x -> patch("/shop/ingredients/${x.id}", x.id, mapOf("available" to !x.available)) }, onRemove = remove)
            // มีหมวด = แยกกล่องตามหมวด · ไม่มี = กล่องเดียว
            val cats = d.categories.orEmpty()
            val known = cats.map { it.id }.toSet()
            val rest = d.items.filter { it.categoryId !in known }
            val groups = cats.map { c -> c.name to d.items.filter { it.categoryId == c.id } } + ((if (cats.isEmpty() || rest.size == d.items.size) "" else "ไม่มีหมวด") to rest)
            groups.filter { it.second.isNotEmpty() }.forEach { (name, items) ->
                if (name.isNotEmpty()) PhoneHead(name)
                PhoneRows(items, { it.id }) { i -> DishRow(i, ings, edit, i.id in working) { on -> patch("/shop/menu/items/${i.id}", i.id, mapOf("available" to on)) } }
            }
            if (d.items.isEmpty()) PintoEmpty("ยังไม่มีเมนู", if (edit) "แตะเพิ่มเมนูเพื่อเริ่มขาย" else "เจ้าของร้านเป็นคนเพิ่มเมนู")
        }
    }
    AskDialog(ask) { ask = null }
    if (adding == "category") NameSheet("เพิ่มหมวด", "เช่น เครื่องดื่ม", "/shop/menu/categories", menu) { adding = "" }
    if (adding == "ingredient") NameSheet("เพิ่มวัตถุดิบ", "เช่น หมูแดง ไข่ต้ม", "/shop/ingredients", menu) { adding = "" }
}

@Composable
private fun Stock(all: List<Ingredient>, edit: Boolean, working: Set<String>, onFlip: (Ingredient) -> Unit, onRemove: (Ingredient) -> Unit) {
    if (all.isEmpty()) return T(if (edit) "เพิ่มวัตถุดิบแล้วผูกกับเมนู กดหมดครั้งเดียวปิดทุกเมนูที่ใช้" else "ปิดเมนูที่หมด ลูกค้าจะสั่งไม่ได้ทันที", b(14), K.colors.muted)
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        T("แตะวัตถุดิบที่หมด เมนูที่ใช้จะปิดให้เอง", b(14), K.colors.muted)
        all.sortedBy { it.available }.chunked(2).forEach { pair ->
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
    }
}

private val dash = PathEffect.dashPathEffect(floatArrayOf(10f, 8f))

@Composable
private fun DishRow(i: MenuItem, ings: List<Ingredient>, edit: Boolean, busy: Boolean, flip: (Boolean) -> Unit) {
    val why = i.why(ings)
    Row(Modifier.fillMaxWidth().heightIn(min = 73.dp).alpha(if (busy) 0.6f else 1f), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
        Row(
            Modifier.weight(1f).then(if (edit) Modifier.tap(scale = 0.99f, label = "แก้เมนู") { App.router.push(Route.Dish(i.id)) } else Modifier).semantics(mergeDescendants = true) {}.padding(vertical = 10.dp),
            Arrangement.spacedBy(12.dp), Alignment.CenterVertically,
        ) {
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
        Switch(
            i.sellable, { on -> if (on && i.available && why != null) Toast.show("$why เปิดวัตถุดิบก่อนถึงจะขายได้") else flip(on) },
            Modifier.semantics { contentDescription = "ขาย ${i.name}" }, enabled = !busy, colors = phoneSwitchColors(),
        )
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
    DishForm(item, menu)
}

@Composable
private fun DishForm(item: MenuItem?, menu: Loader<MenuResponse>) {
    var name by rememberSaveable { mutableStateOf(item?.name.orEmpty()) }
    var price by rememberSaveable { mutableStateOf(item?.let { bahtInput(it.price) }.orEmpty()) }
    var category by rememberSaveable { mutableStateOf(item?.categoryId.orEmpty()) }
    var about by rememberSaveable { mutableStateOf(item?.description.orEmpty()) }
    var sheet by remember { mutableStateOf("") }
    var pickCategory by remember { mutableStateOf(false) }
    var flipping by remember { mutableStateOf(false) }
    var created by remember { mutableStateOf<String?>(null) }
    var ask by remember { mutableStateOf<Ask?>(null) }
    val ings = menu.data?.ingredients.orEmpty()
    val cats = menu.data?.categories.orEmpty()
    val changed = item == null || name != item.name || satang(price) != item.price || about != item.description.orEmpty() || category != item.categoryId.orEmpty()
    val valid = name.isNotBlank() && (satang(price) ?: 0) > 0
    val pick = rememberCropPicker(1f, "รูปเมนู") { bmp ->
        val (full, small) = ImageEncoder.menuPhoto(bmp)
        if (menu.run { Api.upload("/shop/menu/items/${item?.id}/image", full, small) }) Toast.show("เปลี่ยนรูปแล้ว", good = true) else Toast.show(menu.error ?: "บันทึกไม่สำเร็จ")
    }
    PhonePage(
        if (item == null) "เพิ่มเมนู" else "แก้เมนู", refresh = { menu.load() },
        actions = {
            if (item != null) TextBtn("ลบ", Modifier.semantics { contentDescription = "ลบเมนูนี้" }, K.colors.bad) {
                ask = Ask("ลบ ${item.name}?", "ลูกค้าจะไม่เห็นเมนูนี้อีก", "ลบเมนู") { menu.go({ App.router.back() }) { Api.run("PATCH", "/shop/menu/items/${item.id}", mapOf("deleted" to true)) } }
            }
        },
        foot = {
            ActButton(if (item == null) "เพิ่มเมนู" else "บันทึก", height = 54.dp, size = 17, radius = 27.dp, enabled = valid && changed, then = {
                // เพิ่มใหม่แล้วเปิดหน้าแก้ต่อ (ใส่รูป ตัวเลือก) · แก้แล้วกลับรายการ
                created?.let { App.router.replace(Route.Dish(it)) } ?: App.router.back()
            }) {
                val body = mapOf("name" to name.trim(), "price" to (satang(price) ?: 0), "category_id" to category.ifEmpty { JsonNull }, "description" to about.trim())
                val ok = menu.run { if (item != null) Api.run("PATCH", "/shop/menu/items/${item.id}", body) else created = Api.post<ItemCreated>("/shop/menu/items", body).id }
                if (ok) Feedback.success()
                ok
            }
        },
    ) {
        if (item != null) Box(Modifier.fillMaxWidth().height(196.dp).clip(RoundedCornerShape(20.dp))) {
            RemoteImage(item.imageUrl, Modifier.fillMaxSize(), Icons.Filled.PhotoCamera)
            Row(Modifier.align(Alignment.BottomEnd).padding(10.dp).height(42.dp).tap(onClick = pick).background(Color.White, CircleShape).padding(horizontal = 16.dp), Arrangement.spacedBy(7.dp), Alignment.CenterVertically) {
                Ic(Icons.Filled.PhotoCamera, 19.dp, K.colors.ink)
                T(if (item.imageUrl == null) "ใส่รูป" else "เปลี่ยนรูป", b(15, W6))
            }
        }
        PhoneCard {
            PhoneField("ชื่อเมนู", name, { name = it }, placeholder = "เช่น ข้าวมันไก่ต้ม")
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                PhoneField("ราคา", price, { price = it }, Modifier.width(140.dp), "45", KeyboardType.Decimal, "บาท")
                Box(Modifier.weight(1f)) {
                    FieldFrame("หมวด", Modifier.tap(scale = 0.99f, label = "เลือกหมวด") { pickCategory = true }) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            T(cats.firstOrNull { it.id == category }?.name ?: "ไม่ระบุ", b(16, W6), modifier = Modifier.weight(1f), maxLines = 1)
                            Ic(Icons.Filled.UnfoldMore, 18.dp)
                        }
                    }
                    PopMenu(pickCategory, { pickCategory = false }, listOf(Item("ไม่ระบุ", category.isEmpty()) { category = "" }) + cats.map { c -> Item(c.name, c.id == category) { category = c.id } })
                }
            }
            PhoneField("คำอธิบาย ไม่บังคับ", about, { about = it.take(200) }, placeholder = "เช่น ไก่บ้านต้ม น้ำจิ้มเต้าเจี้ยว", lines = 4)
        }
        if (item == null) T("เพิ่มแล้วใส่รูป ตัวเลือก และวัตถุดิบต่อได้", b(14), K.colors.muted, Modifier.padding(horizontal = 4.dp))
        else PhoneGroup {
            PhoneSwitch("เปิดขาย", item.available, sub = if (item.available && !item.sellable) item.why(ings) else "ปิดแล้วลูกค้าเห็นทันที", busy = flipping) { on ->
                flipping = true
                launchApp(onError = { flipping = false }) {
                    if (menu.run { Api.run("PATCH", "/shop/menu/items/${item.id}", mapOf("available" to on)) }) Feedback.success()
                    flipping = false
                }
            }
            PhoneLine()
            PhoneRow("ตัวเลือก", sub = if (item.groups.isEmpty()) "ยังไม่มี" else item.groups.joinToString(", ") { "${it.name} ${it.choices.size} แบบ" }) { sheet = "options" }
            PhoneLine()
            PhoneRow("วัตถุดิบที่ใช้", sub = names(item.ingredients.orEmpty(), ings).ifEmpty { "ยังไม่ผูก" }) { sheet = "link" }
        }
        ErrorBanner(menu.error)
    }
    AskDialog(ask) { ask = null }
    if (item != null && sheet == "options") OptionsSheet(item, ings, menu) { sheet = "" }
    if (item != null && sheet == "link") LinkSheet(item, ings, menu) { sheet = "" }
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
