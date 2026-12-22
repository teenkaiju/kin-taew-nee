package com.kintaewnee.shop.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AddAPhoto
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshots.SnapshotStateList
import androidx.compose.runtime.toMutableStateList
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.kintaewnee.shop.api.Api
import com.kintaewnee.shop.api.Ingredient
import com.kintaewnee.shop.api.MenuCategory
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
import com.kintaewnee.shop.ui.components.Card
import com.kintaewnee.shop.ui.components.Chip
import com.kintaewnee.shop.ui.components.ChipRow
import com.kintaewnee.shop.ui.components.EmptyNote
import com.kintaewnee.shop.ui.components.ErrorBanner
import com.kintaewnee.shop.ui.components.Field
import com.kintaewnee.shop.ui.components.Flow
import com.kintaewnee.shop.ui.components.Hint
import com.kintaewnee.shop.ui.components.IconBtn
import com.kintaewnee.shop.ui.components.Input
import com.kintaewnee.shop.ui.components.Item
import com.kintaewnee.shop.ui.components.LazyPage
import com.kintaewnee.shop.ui.components.Line
import com.kintaewnee.shop.ui.components.Loader
import com.kintaewnee.shop.ui.components.LoadingOrError
import com.kintaewnee.shop.ui.components.NoteBox
import com.kintaewnee.shop.ui.components.PickButton
import com.kintaewnee.shop.ui.components.PrimaryButton
import com.kintaewnee.shop.ui.components.RemoteImage
import com.kintaewnee.shop.ui.components.SecondaryButton
import com.kintaewnee.shop.ui.components.Segments
import com.kintaewnee.shop.ui.components.Sheet
import com.kintaewnee.shop.ui.components.SmallNumber
import com.kintaewnee.shop.ui.components.SwitchRow
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.TextBtn
import com.kintaewnee.shop.ui.components.Tone
import com.kintaewnee.shop.ui.components.card
import com.kintaewnee.shop.ui.components.colors
import com.kintaewnee.shop.ui.components.grid
import com.kintaewnee.shop.ui.components.rememberColumns
import com.kintaewnee.shop.ui.components.rememberCropPicker
import com.kintaewnee.shop.ui.components.rememberLoader
import com.kintaewnee.shop.ui.imageUrl
import com.kintaewnee.shop.ui.satang
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.KType
import com.kintaewnee.shop.ui.theme.medium
import com.kintaewnee.shop.ui.theme.semibold
import com.kintaewnee.shop.ui.thumb
import kotlin.math.max
import kotlinx.serialization.json.JsonNull

private sealed interface MenuSheet {
    data object Add : MenuSheet
    data object Category : MenuSheet
    data object NewIngredient : MenuSheet
    data class Price(val i: MenuItem) : MenuSheet
    data class Options(val i: MenuItem) : MenuSheet
    data class Link(val i: MenuItem) : MenuSheet
}

/** เมนูและวัตถุดิบ (เจ้าของร้าน): เพิ่ม/แก้ราคา/รูป/ตัวเลือก/หมวด · ของหมดกดครั้งเดียว */
@Composable
fun MenuView() {
    val menu = rememberLoader<MenuResponse>("/shop/menu")
    var tab by rememberSaveable { mutableStateOf("menu") }
    var category by rememberSaveable { mutableStateOf("all") }
    var sheet by remember { mutableStateOf<MenuSheet?>(null) }
    var ask by remember { mutableStateOf<Ask?>(null) }
    var working by remember { mutableStateOf(emptySet<String>()) }
    var photoFor by remember { mutableStateOf("") }
    val pick = rememberCropPicker(1f, "รูปเมนู") { bmp ->
        val (full, small) = ImageEncoder.menuPhoto(bmp)
        if (menu.run { Api.upload("/shop/menu/items/$photoFor/image", full, small) }) Toast.show("เปลี่ยนรูปแล้ว") else Toast.show(menu.error ?: "บันทึกไม่สำเร็จ")
    }
    val patch: (String, String, Map<String, Any?>) -> Unit = { path, id, body ->
        working = working + id
        launchApp(onError = { working = working - id }) {
            if (menu.run { Api.run("PATCH", path, body) }) Feedback.success() else Toast.show(menu.error ?: "บันทึกไม่สำเร็จ")
            working = working - id
        }
    }

    val d = menu.data
    val ingredients = d?.ingredients.orEmpty()
    val categories = d?.categories.orEmpty()
    val out = ingredients.filter { !it.available }

    val columns = rememberColumns()
    LazyPage("เมนู", refresh = { menu.load() }, actions = {
        TextBtn("+ เพิ่ม", Modifier.padding(end = 8.dp)) { sheet = if (tab == "menu") MenuSheet.Add else MenuSheet.NewIngredient }
    }) {
        item("tabs") { Segments(listOf("menu" to "เมนู", "ing" to if (out.isEmpty()) "วัตถุดิบ" else "วัตถุดิบ · หมด ${out.size}"), tab) { tab = it } }
        if (out.isNotEmpty()) item("out") { NoteBox("วัตถุดิบหมด: ${out.joinToString(", ") { it.name }} · เมนูและตัวเลือกที่ผูกไว้ปิดอยู่", Tone.Warn) }
        if (d == null) return@LazyPage item("load") { LoadingOrError(menu.error) { menu.load() } }
        if (menu.error != null) item("error") { ErrorBanner(menu.error) }
        if (tab == "menu") {
            item("cats") {
                ChipRow {
                    Chip("ทั้งหมด · ${d.items.size}", category == "all") { category = "all" }
                    categories.forEach { c -> Chip("${c.name} · ${d.items.count { it.categoryId == c.id }}", category == c.id) { category = c.id } }
                    Chip("+ หมวด") { sheet = MenuSheet.Category }
                }
            }
            if (d.items.isEmpty()) item("empty") { EmptyNote("ยังไม่มีเมนู กด \"+ เพิ่ม\" เพื่อเริ่ม") }
            grid(d.items.filter { category == "all" || it.categoryId == category }, columns, { it.id }, "menu") { i, m ->
                MenuRow(
                    i, ingredients, i.id in working, m, onPhoto = { photoFor = i.id; pick() },
                    onStock = { patch("/shop/menu/items/${i.id}", i.id, mapOf("available" to !i.available)) }, onSheet = { sheet = it },
                ) { ask = Ask("ลบ ${i.name}?", null, "ลบเมนู") { patch("/shop/menu/items/${i.id}", i.id, mapOf("deleted" to true)) } }
            }
            if (d.items.isNotEmpty()) item("note") { Hint("ปิดเมนูที่หมดแล้ว ลูกค้าจะเห็นเป็น \"หมดแล้ว\" และสั่งไม่ได้ทันที") }
        } else {
            if (ingredients.isEmpty()) item("empty") { EmptyNote("ยังไม่มีวัตถุดิบ เพิ่มแล้วไปผูกกับเมนูหรือตัวเลือกในแท็บเมนู") }
            grid(ingredients, columns, { it.id }, "ing") { x, m ->
                Row(m.card(), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        T(x.name, KType.body.semibold(), if (x.available) K.colors.ink else K.colors.bad)
                        Hint(usage(x.id, d.items))
                    }
                    Stock(x.available, "มีของ", x.id !in working) { patch("/shop/ingredients/${x.id}", x.id, mapOf("available" to !x.available)) }
                    IconBtn(Icons.Filled.Close, "ลบวัตถุดิบ ${x.name}", color = K.colors.muted) {
                        ask = Ask("ลบวัตถุดิบ ${x.name}?", null, "ลบวัตถุดิบ") { patch("/shop/ingredients/${x.id}", x.id, mapOf("deleted" to true)) }
                    }
                }
            }
            item("note") { Hint("กด \"หมด\" ครั้งเดียว ทุกเมนู/ตัวเลือกที่ใช้วัตถุดิบนี้หมดตามทันที · กด \"มีของ\" เพื่อเปิดขายคืน") }
        }
    }
    AskDialog(ask) { ask = null }
    val close = { sheet = null }
    when (val s = sheet) {
        null -> Unit
        MenuSheet.Add -> AddItemSheet(categories, menu, close)
        MenuSheet.Category -> NameSheet("เพิ่มหมวด", "เช่น เครื่องดื่ม", "/shop/menu/categories", menu, close)
        MenuSheet.NewIngredient -> NameSheet("เพิ่มวัตถุดิบ", "เช่น หมูแดง ไข่ต้ม", "/shop/ingredients", menu, close)
        is MenuSheet.Price -> PriceSheet(s.i, menu, close)
        is MenuSheet.Options -> OptionsSheet(s.i, ingredients, menu, close)
        is MenuSheet.Link -> LinkSheet(s.i, ingredients, menu, close)
    }
}

fun names(ids: List<String>, all: List<Ingredient>) = ids.mapNotNull { id -> all.firstOrNull { it.id == id }?.name }.joinToString(", ")

private fun whyOut(i: MenuItem, all: List<Ingredient>): String? {
    if (!i.available || i.sellable) return null
    val out = i.stockOut.orEmpty()
    return if (out.isEmpty()) "หมดเพราะตัวเลือกบังคับหมดทุกตัว" else "หมดเพราะวัตถุดิบ: ${names(out, all)}"
}

private fun usage(id: String, items: List<MenuItem>): String {
    val menus = items.count { id in it.ingredients.orEmpty() }
    val choices = items.flatMap { i -> i.groups.flatMap { it.choices }.filter { id in it.ingredients.orEmpty() }.map { "${i.name} · ${it.name}" } }
    if (menus == 0 && choices.isEmpty()) return "ยังไม่ได้ผูกกับเมนูไหน"
    return listOfNotNull(if (menus > 0) "ใช้ใน $menus เมนู" else null, if (choices.isNotEmpty()) "ตัวเลือก: ${choices.joinToString(", ")}" else null).joinToString(" · ")
}

@Composable
private fun Stock(on: Boolean, label: String, enabled: Boolean, onClick: () -> Unit) = Box(
    Modifier.heightIn(min = 40.dp).widthIn(min = 66.dp).alpha(if (enabled) 1f else 0.5f).tap(enabled, onClick = onClick)
        .semantics { contentDescription = if (on) "$label แตะเมื่อหมด" else "หมด แตะเพื่อเปิดขาย" }
        .clip(CircleShape).background(if (on) K.colors.okBg else K.colors.badBg).padding(horizontal = 14.dp, vertical = 9.dp),
    Alignment.Center,
) { T(if (on) label else "หมด", KType.subheadline.semibold(), if (on) K.colors.ok else K.colors.bad) }

@Composable
private fun MenuRow(
    i: MenuItem, ingredients: List<Ingredient>, busy: Boolean, modifier: Modifier, onPhoto: () -> Unit, onStock: () -> Unit, onSheet: (MenuSheet) -> Unit, onDelete: () -> Unit,
) = Card(modifier) {
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
        RemoteImage(thumb(i.imageUrl), Modifier.size(64.dp).tap(onClick = onPhoto).semantics { contentDescription = "เปลี่ยนรูป ${i.name}" }.clip(RoundedCornerShape(12.dp)), Icons.Filled.AddAPhoto)
        Column(Modifier.weight(1f)) {
            T(i.name, KType.body.semibold(), if (i.sellable) K.colors.ink else K.colors.muted)
            T(baht(i.price), KType.subheadline, K.colors.muted)
            val why = whyOut(i, ingredients)
            if (why != null) T(why, KType.caption, K.colors.bad)
            else if (!i.ingredients.isNullOrEmpty()) T("ใช้ ${names(i.ingredients, ingredients)}", KType.caption, K.colors.muted, maxLines = 1)
        }
        Stock(i.available, "มีขาย", !busy, onStock)
    }
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
        SecondaryButton("แก้ราคา", Modifier.weight(1f), height = 38.dp) { onSheet(MenuSheet.Price(i)) }
        SecondaryButton("ตัวเลือก" + if (i.groups.isEmpty()) "" else " (${i.groups.size})", Modifier.weight(1.15f), height = 38.dp) { onSheet(MenuSheet.Options(i)) }
        SecondaryButton("วัตถุดิบ" + if (i.ingredients.isNullOrEmpty()) "" else " (${i.ingredients.size})", Modifier.weight(1.15f), height = 38.dp) { onSheet(MenuSheet.Link(i)) }
        IconBtn(Icons.Filled.DeleteOutline, "ลบ ${i.name}", color = K.colors.bad, onClick = onDelete)
    }
}

/** ส่งคำสั่งแล้วโหลดเมนูใหม่ · สำเร็จ = เรียก done */
private fun save(menu: Loader<MenuResponse>, method: String, path: String, body: Map<String, Any?>, done: () -> Unit) = menu.go(done) { Api.run(method, path, body) }

@Composable
fun NameSheet(title: String, placeholder: String, path: String, menu: Loader<MenuResponse>, onClose: () -> Unit) {
    var name by remember { mutableStateOf("") }
    Sheet(onClose, title, locked = menu.busy) { close ->
        Field("ชื่อ", name, { name = it.take(40) }, placeholder = placeholder)
        ErrorBanner(menu.error)
        PrimaryButton(if (menu.busy) "กำลังบันทึก…" else "เพิ่ม", enabled = !menu.busy && name.isNotBlank()) { save(menu, "POST", path, mapOf("name" to name.trim()), close) }
    }
}

@Composable
private fun PriceSheet(i: MenuItem, menu: Loader<MenuResponse>, onClose: () -> Unit) {
    var price by remember { mutableStateOf(bahtInput(i.price)) }
    val value = satang(price) ?: 0
    Sheet(onClose, "ราคาใหม่ของ ${i.name}", locked = menu.busy) { close ->
        Field("ราคา (บาท)", price, { price = it }, keyboard = KeyboardType.Decimal)
        ErrorBanner(menu.error)
        PrimaryButton(if (menu.busy) "กำลังบันทึก…" else "บันทึก", enabled = !menu.busy && value > 0) { save(menu, "PATCH", "/shop/menu/items/${i.id}", mapOf("price" to value), close) }
    }
}

/** เพิ่มเมนูใหม่ (เพิ่มต่อเนื่องได้หลายรายการ) */
@Composable
private fun AddItemSheet(categories: List<MenuCategory>, menu: Loader<MenuResponse>, onClose: () -> Unit) {
    var name by remember { mutableStateOf("") }
    var price by remember { mutableStateOf("") }
    var category by remember { mutableStateOf("") }
    val value = satang(price) ?: 0
    Sheet(onClose, "เพิ่มเมนู", locked = menu.busy) {
        Field("ชื่อเมนู", name, { name = it }, placeholder = "เช่น ข้าวมันไก่ต้ม")
        Field("ราคา (บาท)", price, { price = it }, placeholder = "45", keyboard = KeyboardType.Decimal)
        Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
            T("หมวด", KType.subheadline.medium())
            PickButton(
                categories.firstOrNull { it.id == category }?.name ?: "ไม่ระบุ",
                listOf(Item("ไม่ระบุ", category.isEmpty()) { category = "" }) + categories.map { c -> Item(c.name, c.id == category) { category = c.id } }, label = "หมวด",
            )
        }
        ErrorBanner(menu.error)
        PrimaryButton(if (menu.busy) "กำลังบันทึก…" else "เพิ่มเมนู", enabled = !menu.busy && name.isNotBlank() && value > 0) {
            save(menu, "POST", "/shop/menu/items", mapOf("name" to name.trim(), "price" to value, "category_id" to category.ifEmpty { JsonNull })) {
                Toast.show("เพิ่ม ${name.trim()} แล้ว")
                name = ""
                price = ""
            }
        }
        Hint("เพิ่มรูปได้โดยแตะช่องรูปในรายการเมนู")
    }
}

/** ผูกวัตถุดิบหลักกับเมนู (หมดตัวไหน = เมนูหมด) */
@Composable
fun LinkSheet(i: MenuItem, ingredients: List<Ingredient>, menu: Loader<MenuResponse>, onClose: () -> Unit) {
    var picked by remember { mutableStateOf(i.ingredients.orEmpty()) }
    Sheet(onClose, "วัตถุดิบของ ${i.name}", locked = menu.busy) { close ->
        Hint("วัตถุดิบหลักของเมนู (หมด = เมนูหมด) · ถ้าใช้แค่บางตัวเลือก ให้ผูกที่ปุ่ม \"ตัวเลือก\" แทน")
        if (ingredients.isEmpty()) EmptyNote("ยังไม่มีวัตถุดิบ เพิ่มได้ที่แท็บวัตถุดิบ")
        Flow {
            ingredients.forEach { x ->
                Chip(if (x.available) x.name else "${x.name} (หมด)", x.id in picked) { picked = if (x.id in picked) picked - x.id else if (picked.size < 8) picked + x.id else picked }
            }
        }
        ErrorBanner(menu.error)
        PrimaryButton(if (menu.busy) "กำลังบันทึก…" else "บันทึก", enabled = !menu.busy) { save(menu, "PATCH", "/shop/menu/items/${i.id}", mapOf("ingredients" to picked), close) }
    }
}

private fun newId() = (1..8).map { "abcdefghijklmnopqrstuvwxyz0123456789".random() }.joinToString("")

private class ChoiceDraft(name: String = "", price: String = "0", ingredient: String = "", val id: String = newId()) {
    var name by mutableStateOf(name)
    var price by mutableStateOf(price)
    var ingredient by mutableStateOf(ingredient)
}

private class GroupDraft(name: String = "", required: Boolean = false, max: String = "1", choices: List<ChoiceDraft> = listOf(ChoiceDraft()), val id: String = newId()) {
    var name by mutableStateOf(name)
    var required by mutableStateOf(required)
    var max by mutableStateOf(max)
    val choices: SnapshotStateList<ChoiceDraft> = choices.toMutableStateList()
}

/** แก้ตัวเลือกของเมนู (ขนาด ท็อปปิ้ง) ผูกวัตถุดิบต่อตัวเลือกได้ */
@Composable
fun OptionsSheet(i: MenuItem, ingredients: List<Ingredient>, menu: Loader<MenuResponse>, onClose: () -> Unit) {
    val groups = remember {
        mutableStateListOf<GroupDraft>().apply {
            addAll(i.groups.map { g -> GroupDraft(g.name, g.min >= 1, g.max.toString(), g.choices.map { ChoiceDraft(it.name, bahtInput(it.price), it.ingredients?.firstOrNull().orEmpty(), it.id) }, g.id) })
        }
    }
    var error by remember { mutableStateOf<String?>(null) }
    Sheet(onClose, "ตัวเลือก · ${i.name}", locked = menu.busy, footer = { close ->
        ErrorBanner(error ?: menu.error)
        PrimaryButton(if (menu.busy) "กำลังบันทึก…" else "บันทึกตัวเลือก", enabled = !menu.busy) {
            val out = groups.map { g ->
                val choices = g.choices.filter { it.name.isNotBlank() }.map {
                    mapOf("id" to it.id, "name" to it.name.trim(), "price" to (satang(it.price) ?: 0), "ingredients" to if (it.ingredient.isEmpty()) emptyList() else listOf(it.ingredient))
                }
                mapOf(
                    "id" to g.id, "name" to g.name.trim(), "min" to if (g.required) 1 else 0,
                    "max" to if (g.required) 1 else (g.max.toIntOrNull() ?: 1).coerceIn(1, maxOf(1, choices.size)), "choices" to choices,
                )
            }
            if (out.any { (it["name"] as String).isEmpty() || (it["choices"] as List<*>).isEmpty() }) error = "ทุกกลุ่มต้องมีชื่อ และมีตัวเลือกอย่างน้อย 1 อย่าง"
            else {
                error = null
                save(menu, "PATCH", "/shop/menu/items/${i.id}", mapOf("options" to out)) {
                    Toast.show("บันทึกตัวเลือกแล้ว")
                    close()
                }
            }
        }
    }) {
        Hint(
            "\"บังคับเลือก 1\" ใช้กับขนาด (ราคาที่ใส่คือส่วนที่บวกจากราคาเมนู) · ไม่บังคับ ใช้กับท็อปปิ้ง" +
                if (ingredients.isEmpty()) "" else " · ผูกวัตถุดิบกับตัวเลือก: วัตถุดิบหมด = ตัวเลือกนั้นกดไม่ได้ แต่เมนูยังขายได้",
        )
        if (groups.isEmpty()) EmptyNote("เมนูนี้ยังไม่มีตัวเลือก ลูกค้ากด + แล้วลงตะกร้าเลย")
        groups.forEach { g -> androidx.compose.runtime.key(g.id) { GroupCard(g, ingredients) { groups.remove(g) } } }
        Flow {
            Chip("+ ขนาด (ธรรมดา/พิเศษ)") { groups.add(GroupDraft("ขนาด", true, choices = listOf(ChoiceDraft("ธรรมดา"), ChoiceDraft("พิเศษ", "5")))) }
            Chip("+ เพิ่มเติม (ท็อปปิ้ง)") { groups.add(GroupDraft("เพิ่มเติม", max = "3", choices = listOf(ChoiceDraft("ไข่ดาว", "10")))) }
            Chip("+ กลุ่มว่าง") { groups.add(GroupDraft()) }
        }
    }
}

@Composable
private fun ColumnScope.GroupCard(g: GroupDraft, ingredients: List<Ingredient>, onDelete: () -> Unit) = Card {
    Row(verticalAlignment = Alignment.Bottom) {
        Field("ชื่อกลุ่ม", g.name, { g.name = it }, Modifier.weight(1f), placeholder = "เช่น ขนาด")
        IconBtn(Icons.Filled.DeleteOutline, "ลบกลุ่ม ${g.name}", color = K.colors.bad, onClick = onDelete)
    }
    SwitchRow("บังคับเลือก 1", g.required) { g.required = it }
    if (!g.required) Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
        T("เลือกได้สูงสุด", KType.subheadline)
        SmallNumber("เลือกได้สูงสุด", g.max, { g.max = it })
    }
    Line()
    g.choices.forEach { c ->
        androidx.compose.runtime.key(c.id) {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                    Input("ชื่อตัวเลือก", c.name, { c.name = it }, Modifier.weight(1f), "เช่น พิเศษ")
                    T("+฿", KType.subheadline)
                    SmallNumber("ราคาเพิ่ม ${c.name}", c.price, { c.price = it }, 64.dp)
                    IconBtn(Icons.Filled.Close, "ลบตัวเลือก ${c.name}", color = K.colors.muted) { g.choices.remove(c) }
                }
                if (ingredients.isNotEmpty()) PickButton(
                    ingredients.firstOrNull { it.id == c.ingredient }?.name ?: "ผูกวัตถุดิบ: —",
                    listOf(Item("ไม่ผูก", c.ingredient.isEmpty()) { c.ingredient = "" }) + ingredients.map { x -> Item(if (x.available) x.name else "${x.name} (หมด)", x.id == c.ingredient) { c.ingredient = x.id } },
                    label = "วัตถุดิบ",
                )
            }
        }
    }
    TextBtn("+ เพิ่มตัวเลือก") { g.choices.add(ChoiceDraft()) }
}
