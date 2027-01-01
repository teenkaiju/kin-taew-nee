package com.kintaewnee.shop.ui.screens

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Cancel
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.KeyboardArrowUp
import androidx.compose.material.icons.filled.Search
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.kintaewnee.shop.api.Api
import com.kintaewnee.shop.api.MenuCategory
import com.kintaewnee.shop.api.MenuItem
import com.kintaewnee.shop.api.MenuResponse
import com.kintaewnee.shop.launchApp
import com.kintaewnee.shop.store.Feedback
import com.kintaewnee.shop.store.Toast
import com.kintaewnee.shop.ui.baht
import com.kintaewnee.shop.ui.components.Ask
import com.kintaewnee.shop.ui.components.AskDialog
import com.kintaewnee.shop.ui.components.Chip
import com.kintaewnee.shop.ui.components.Dim
import com.kintaewnee.shop.ui.components.Field
import com.kintaewnee.shop.ui.components.Flow
import com.kintaewnee.shop.ui.components.Hint
import com.kintaewnee.shop.ui.components.Ic
import com.kintaewnee.shop.ui.components.IconBtn
import com.kintaewnee.shop.ui.components.Input
import com.kintaewnee.shop.ui.components.Item
import com.kintaewnee.shop.ui.components.Line
import com.kintaewnee.shop.ui.components.Loader
import com.kintaewnee.shop.ui.components.PopMenu
import com.kintaewnee.shop.ui.components.PrimaryButton
import com.kintaewnee.shop.ui.components.SecondaryButton
import com.kintaewnee.shop.ui.components.Segments
import com.kintaewnee.shop.ui.components.Sheet
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.box
import com.kintaewnee.shop.ui.satang
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.KType
import com.kintaewnee.shop.ui.theme.W6
import com.kintaewnee.shop.ui.theme.W7
import com.kintaewnee.shop.ui.theme.b
import com.kintaewnee.shop.ui.theme.medium
import kotlinx.serialization.json.JsonNull

// เครื่องมือหน้าเมนูที่ใช้ทั้งมือถือและจอกว้าง: ค้นหา แก้หลายเมนู จัดหมวด (คู่กับ ios-shop/.../MenuTools.swift)

/** เมนูเกินนี้ขึ้นช่องค้นหา */
const val MENU_SEARCH = 10
/** วัตถุดิบเกินนี้พับไว้ */
const val MENU_STOCK = 6

private fun flat(s: String) = s.filterNot { it.isWhitespace() }.lowercase()

/** กำลังดูอะไรอยู่: หมวด (all · out = หมดอยู่ · id) คำค้น และเมนูที่เลือกไว้แก้ (null = ดูปกติ) */
@Stable
class MenuView {
    var category by mutableStateOf("all")
    var query by mutableStateOf("")
    var picks by mutableStateOf<Set<String>?>(null)

    val searching: Boolean get() = flat(query).isNotEmpty()
    /** หมวดจริงที่กำลังดู (เมนูใหม่เข้าหมวดนี้) */
    val real: String? get() = category.takeIf { it != "all" && it != "out" }

    fun shows(i: MenuItem): Boolean {
        val word = flat(query)
        return (category == "all" || (if (category == "out") !i.sellable else i.categoryId == category)) && (word.isEmpty() || word in flat(i.name))
    }

    fun tap(id: String) {
        val p = picks ?: return
        picks = if (id in p) p - id else p + id
    }
}

/** คำสั่งของหน้าเมนู · แก้แล้วมีปุ่มเลิกทำ 5 วินาที */
@Stable
class MenuDesk(private val menu: Loader<MenuResponse>) {
    var working by mutableStateOf(emptySet<String>())
        private set

    private fun fail() = Toast.show(menu.error ?: "บันทึกไม่สำเร็จ")

    fun patch(path: String, id: String, body: Map<String, Any?>) {
        working = working + id
        launchApp(onError = { working = working - id }) {
            if (menu.run { Api.run("PATCH", path, body) }) Feedback.success() else fail()
            working = working - id
        }
    }

    private suspend fun bulk(ids: List<String>, body: Map<String, Any?>): Boolean {
        val ok = menu.run { Api.run("PATCH", "/shop/menu/bulk", body + ("ids" to ids)) }
        if (!ok) fail()
        return ok
    }

    /** แก้หลายเมนู (available · price_add · category_id · deleted) แล้วให้กดเลิกทำได้ */
    suspend fun apply(items: List<MenuItem>, body: Map<String, Any?>): Boolean {
        val want = body["available"] as? Boolean
        val hit = if (want == null) items else items.filter { it.available != want }
        if (hit.isEmpty()) {
            Toast.show("เป็นแบบนี้อยู่แล้ว")
            return true
        }
        val ids = hit.map { it.id }
        if (!bulk(ids, body)) return false
        Feedback.success()
        val n = hit.size
        val add = body["price_add"] as? Int
        val (said, back) = when {
            "deleted" in body -> "ลบ $n เมนูแล้ว" to listOf(ids to mapOf<String, Any?>("deleted" to false))
            add != null -> "แก้ราคา $n เมนูแล้ว" to listOf(ids to mapOf<String, Any?>("price_add" to -add))
            "category_id" in body -> "ย้าย $n เมนูแล้ว" to hit.groupBy { it.categoryId }.map { (from, list) -> list.map { it.id } to mapOf<String, Any?>("category_id" to (from ?: JsonNull)) }
            else -> (if (want == true) "เปิดขาย " else "ปิดขาย ") + (if (n == 1) hit[0].name else "$n เมนู") + "แล้ว" to listOf(ids to mapOf<String, Any?>("available" to (want != true)))
        }
        Toast.show(said, good = true) { launchApp { back.forEach { (ids, b) -> bulk(ids, b) } } }
        return true
    }

    fun go(items: List<MenuItem>, body: Map<String, Any?>) { launchApp { apply(items, body) } }

    /** เปิดปิดขายเมนูเดียว · มีปุ่มเลิกทำ */
    fun flip(i: MenuItem, on: Boolean) {
        working = working + i.id
        launchApp(onError = { working = working - i.id; Toast.show(it) }) {
            apply(listOf(i), mapOf("available" to on))
            working = working - i.id
        }
    }

    fun send(method: String, path: String, body: Map<String, Any?> = emptyMap(), done: String? = null) {
        launchApp { if (!menu.run { Api.run(method, path, body) }) fail() else if (done != null) Toast.show(done, good = true) }
    }

    fun reopen() = send("POST", "/shop/menu/reopen", done = "เปิดขายทั้งหมดแล้ว")

    /** สลับที่กับเมนูข้าง ๆ ในหมวดเดียวกัน */
    fun move(i: MenuItem, step: Int) {
        val all = menu.data?.items ?: return
        val peers = all.filter { it.categoryId == i.categoryId }
        val other = peers.getOrNull(peers.indexOfFirst { it.id == i.id } + step) ?: return
        val ids = all.map { it.id }.toMutableList()
        val a = ids.indexOf(i.id)
        val c = ids.indexOf(other.id)
        if (a < 0 || c < 0) return
        ids[a] = other.id
        ids[c] = i.id
        Feedback.tap()
        send("PUT", "/shop/menu/order", mapOf("items" to ids))
    }
}

@Composable
fun rememberDesk(menu: Loader<MenuResponse>): MenuDesk = remember(menu) { MenuDesk(menu) }

fun askReopen(desk: MenuDesk, view: MenuView) = Ask("เปิดขายทุกอย่างที่หมด?", null, "เปิดทั้งหมด", danger = false) {
    desk.reopen()
    view.category = "all"
}

/** ช่องค้นหาเมนู */
@Composable
fun MenuSearch(text: String, modifier: Modifier = Modifier, onChange: (String) -> Unit) {
    val focus = LocalFocusManager.current
    BasicTextField(
        text, onChange, modifier.fillMaxWidth().semantics { contentDescription = "ค้นหาเมนู" }, textStyle = b(16).copy(color = K.colors.ink), singleLine = true,
        keyboardOptions = KeyboardOptions(autoCorrectEnabled = false, imeAction = ImeAction.Done), keyboardActions = KeyboardActions(onDone = { focus.clearFocus() }), cursorBrush = SolidColor(K.colors.brand),
        decorationBox = { inner ->
            Row(Modifier.fillMaxWidth().heightIn(min = 48.dp).box(K.colors.surface, 15.dp, K.colors.line).padding(start = 14.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
                Ic(Icons.Filled.Search, 20.dp)
                Box(Modifier.weight(1f)) {
                    if (text.isEmpty()) T("ค้นหาเมนู", b(16), K.colors.muted, maxLines = 1)
                    inner()
                }
                if (text.isNotEmpty()) IconBtn(Icons.Filled.Cancel, "ล้างคำค้น", color = K.colors.muted) { onChange("") }
            }
        },
    )
}

/** ช่องติ๊กของเมนูตอนแก้หลายเมนู */
@Composable
fun PickBox(on: Boolean) = Box(Modifier.size(26.dp).box(if (on) K.colors.brand else Color.Transparent, 8.dp, if (on) K.colors.brand else Dim, 2.dp), Alignment.Center) {
    if (on) Ic(Icons.Filled.Check, 18.dp, Color.White)
}

/** แถบล่างตอนเลือกหลายเมนู */
@Composable
fun BulkBar(menu: Loader<MenuResponse>, desk: MenuDesk, view: MenuView, modifier: Modifier = Modifier) {
    val items = menu.data?.items.orEmpty()
    val picks = view.picks ?: return
    val picked = items.filter { it.id in picks }
    val shown = items.filter(view::shows)
    val all = shown.isNotEmpty() && shown.all { it.id in picks }
    val n = picked.size
    val on = n > 0 && !menu.busy
    var price by remember { mutableStateOf(false) }
    var moving by remember { mutableStateOf(false) }
    // ข้อความแจ้งผลลอยเหนือแถบนี้ ไม่บังปุ่ม
    DisposableEffect(Unit) {
        Toast.lift = 104
        onDispose { Toast.lift = 0 }
    }
    Column(modifier.fillMaxWidth().box(K.colors.surface, 0.dp)) {
        Line()
        Column(Modifier.padding(start = 16.dp, top = 4.dp, bottom = 10.dp), Arrangement.spacedBy(6.dp)) {
            Row(Modifier.fillMaxWidth().padding(end = 8.dp), Arrangement.spacedBy(4.dp), Alignment.CenterVertically) {
                T(if (n == 0) "แตะเมนูที่จะแก้" else "เลือกแล้ว $n เมนู", b(16, W7), modifier = Modifier.weight(1f), maxLines = 1)
                BarLink(if (all) "ไม่เลือกเลย" else "เลือกทั้งหมด") { view.picks = if (all) emptySet() else shown.map { it.id }.toSet() }
                BarLink("เสร็จ") { view.picks = null }
            }
            Row(Modifier.fillMaxWidth().alpha(if (n > 0) 1f else 0.45f).horizontalScroll(rememberScrollState()).padding(end = 16.dp), Arrangement.spacedBy(8.dp)) {
                Act("เปิดขาย", on) { desk.go(picked, mapOf("available" to true)) }
                Act("ปิดขาย", on) { desk.go(picked, mapOf("available" to false)) }
                Act("แก้ราคา", on) { price = true }
                val cats = menu.data?.categories.orEmpty()
                if (cats.isNotEmpty()) Box {
                    Act("ย้ายหมวด", on) { moving = true }
                    PopMenu(moving, { moving = false }, cats.map { c -> Item(c.name) { desk.go(picked, mapOf("category_id" to c.id)) } } + Item("ไม่มีหมวด") { desk.go(picked, mapOf("category_id" to JsonNull)) })
                }
                val one = picked.singleOrNull()
                if (one != null && !view.searching && view.category != "out") {
                    Act("เลื่อนขึ้น", on) { desk.move(one, -1) }
                    Act("เลื่อนลง", on) { desk.move(one, 1) }
                }
                Act("ลบ", on, bad = true) {
                    desk.go(picked, mapOf("deleted" to true))
                    view.picks = emptySet()
                }
            }
        }
    }
    if (price) BulkPrice(picked, { add -> desk.apply(picked, mapOf("price_add" to add)) }) { price = false }
}

@Composable
private fun BarLink(text: String, onClick: () -> Unit) = Box(Modifier.heightIn(min = 44.dp).tap(onClick = onClick).padding(horizontal = 8.dp), Alignment.Center) { T(text, b(15, W6), K.colors.brandDark, maxLines = 1) }

@Composable
private fun Act(text: String, enabled: Boolean, bad: Boolean = false, onClick: () -> Unit) =
    Box(Modifier.heightIn(min = 46.dp).tap(enabled, onClick = onClick).box(K.colors.surface, 14.dp, K.colors.line).padding(horizontal = 16.dp), Alignment.Center) { T(text, b(15, W6), if (bad) K.colors.bad else K.colors.ink, maxLines = 1) }

/** ขึ้นหรือลดราคาหลายเมนูเท่ากัน */
@Composable
private fun BulkPrice(items: List<MenuItem>, save: suspend (Int) -> Boolean, onClose: () -> Unit) {
    var up by remember { mutableStateOf(true) }
    var amount by remember { mutableStateOf("5") }
    var busy by remember { mutableStateOf(false) }
    val add = (if (up) 1 else -1) * (satang(amount) ?: 0)
    Sheet(onClose, "แก้ราคา ${items.size} เมนู", locked = busy) { close ->
        Segments(listOf(true to "ขึ้นราคา", false to "ลดราคา"), up) { up = it }
        Field("เมนูละกี่บาท", amount, { amount = it }, keyboard = KeyboardType.Decimal)
        Flow { listOf("5", "10", "20").forEach { v -> Chip(v, amount == v) { amount = v } } }
        items.firstOrNull()?.takeIf { add != 0 }?.let { Hint("เช่น ${it.name} จาก ${baht(it.price)} เป็น ${baht(maxOf(0, it.price + add))}") }
        PrimaryButton(if (busy) "กำลังบันทึก…" else "ใช้ราคาใหม่", enabled = add != 0 && !busy) {
            busy = true
            launchApp(onError = { busy = false; Toast.show(it) }) {
                val done = save(add)
                busy = false
                if (done) close()
            }
        }
    }
}

/** จัดหมวด: ลูกศรเรียงลำดับ แตะชื่อเพื่อเปลี่ยน ลบแล้วเมนูไม่หาย แตะชื่อสำเร็จรูปเพื่อเพิ่ม */
@Composable
fun CategorySheet(menu: Loader<MenuResponse>, desk: MenuDesk, onClose: () -> Unit) {
    var name by remember { mutableStateOf("") }
    var renaming by remember { mutableStateOf<MenuCategory?>(null) }
    var ask by remember { mutableStateOf<Ask?>(null) }
    val d = menu.data
    val cats = d?.categories.orEmpty()
    val clean: (String) -> String? = { s -> s.trim().take(40).ifEmpty { null } }
    val add: (String) -> Unit = { n -> desk.send("POST", "/shop/menu/categories", mapOf("name" to n)) }
    val on = !menu.busy
    Sheet(onClose, "จัดหมวด") {
        if (cats.isNotEmpty()) {
            Column(Modifier.fillMaxWidth().box(K.colors.surface, 16.dp).padding(start = 14.dp, end = 4.dp)) {
                cats.forEachIndexed { i, c ->
                    key(c.id) {
                        if (i > 0) Line()
                        val count = d?.items.orEmpty().count { it.categoryId == c.id }
                        Row(Modifier.fillMaxWidth().heightIn(min = 60.dp).alpha(if (on) 1f else 0.6f), verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f).heightIn(min = 48.dp).tap(on, scale = 0.99f, label = "เปลี่ยนชื่อ") { renaming = c }, Arrangement.Center) {
                                T(c.name, b(16, W6), maxLines = 2)
                                T("$count เมนู", b(14), K.colors.muted)
                            }
                            val move: (Int) -> Unit = { step ->
                                val ids = cats.map { it.id }.toMutableList()
                                ids.add(i + step, ids.removeAt(i))
                                Feedback.tap()
                                desk.send("PUT", "/shop/menu/order", mapOf("categories" to ids))
                            }
                            IconBtn(Icons.Filled.KeyboardArrowUp, "เลื่อน ${c.name} ขึ้น", enabled = on && i > 0) { move(-1) }
                            IconBtn(Icons.Filled.KeyboardArrowDown, "เลื่อน ${c.name} ลง", enabled = on && i < cats.lastIndex) { move(1) }
                            IconBtn(Icons.Filled.DeleteOutline, "ลบหมวด ${c.name}", color = K.colors.bad, enabled = on) {
                                ask = Ask("ลบหมวด ${c.name}?", if (count > 0) "เมนู $count รายการไม่หาย จะย้ายไปอยู่ ไม่มีหมวด" else "หมวดนี้ไม่มีเมนู", "ลบหมวด") { desk.send("PATCH", "/shop/menu/categories/${c.id}", mapOf("deleted" to true)) }
                            }
                        }
                    }
                }
            }
            Hint("แตะชื่อเพื่อเปลี่ยน · ลูกค้าเห็นตามลำดับนี้ หมวดที่ไม่มีเมนูไม่ขึ้นให้ลูกค้าเห็น")
        }
        val ideas = d?.categoryIdeas.orEmpty()
        if (ideas.isNotEmpty()) Labeled("แตะเพื่อเพิ่ม") { Flow { ideas.forEach { n -> Chip("+ $n", enabled = on) { add(n) } } } }
        Labeled("หรือพิมพ์ชื่อหมวดเอง") {
            Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
                Input("ชื่อหมวดใหม่", name, { name = it.take(40) }, Modifier.weight(1f), "เช่น เครื่องดื่ม")
                SecondaryButton("เพิ่ม", full = false, enabled = on && clean(name) != null) { clean(name)?.let { add(it); name = "" } }
            }
        }
    }
    renaming?.let { c ->
        var text by remember(c.id) { mutableStateOf(c.name) }
        Sheet({ renaming = null }, "เปลี่ยนชื่อหมวด") { close ->
            Field("ชื่อหมวด", text, { text = it.take(40) })
            PrimaryButton("บันทึก", enabled = on && clean(text) != null) {
                clean(text)?.takeIf { it != c.name }?.let { desk.send("PATCH", "/shop/menu/categories/${c.id}", mapOf("name" to it)) }
                close()
            }
        }
    }
    AskDialog(ask) { ask = null }
}

@Composable
private fun Labeled(title: String, content: @Composable ColumnScope.() -> Unit) = Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
    T(title, KType.subheadline.medium())
    content()
}
