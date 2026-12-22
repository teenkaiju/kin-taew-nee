package com.kintaewnee.shop.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshots.SnapshotStateList
import androidx.compose.runtime.toMutableStateList
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.kintaewnee.shop.api.Api
import com.kintaewnee.shop.api.Ingredient
import com.kintaewnee.shop.api.MenuItem
import com.kintaewnee.shop.api.MenuResponse
import com.kintaewnee.shop.store.Toast
import com.kintaewnee.shop.ui.bahtInput
import com.kintaewnee.shop.ui.components.Card
import com.kintaewnee.shop.ui.components.Chip
import com.kintaewnee.shop.ui.components.EmptyNote
import com.kintaewnee.shop.ui.components.ErrorBanner
import com.kintaewnee.shop.ui.components.Field
import com.kintaewnee.shop.ui.components.Flow
import com.kintaewnee.shop.ui.components.Hint
import com.kintaewnee.shop.ui.components.IconBtn
import com.kintaewnee.shop.ui.components.Input
import com.kintaewnee.shop.ui.components.Item
import com.kintaewnee.shop.ui.components.Line
import com.kintaewnee.shop.ui.components.Loader
import com.kintaewnee.shop.ui.components.PickButton
import com.kintaewnee.shop.ui.components.PrimaryButton
import com.kintaewnee.shop.ui.components.Sheet
import com.kintaewnee.shop.ui.components.SmallNumber
import com.kintaewnee.shop.ui.components.SwitchRow
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.TextBtn
import com.kintaewnee.shop.ui.components.colors
import com.kintaewnee.shop.ui.satang
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.KType
import kotlin.math.max

fun names(ids: List<String>, all: List<Ingredient>) = ids.mapNotNull { id -> all.firstOrNull { it.id == id }?.name }.joinToString(", ")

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
