package com.kintaewnee.shop.ui.screens

import android.content.Context
import android.graphics.Bitmap
import android.net.Uri
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.PhotoCamera
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.Saver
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
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.kintaewnee.shop.App
import com.kintaewnee.shop.api.Api
import com.kintaewnee.shop.api.Ingredient
import com.kintaewnee.shop.api.IngredientNames
import com.kintaewnee.shop.api.ItemCreated
import com.kintaewnee.shop.api.MenuItem
import com.kintaewnee.shop.api.MenuResponse
import com.kintaewnee.shop.api.OptGroup
import com.kintaewnee.shop.store.Feedback
import com.kintaewnee.shop.store.ImageEncoder
import com.kintaewnee.shop.store.Toast
import com.kintaewnee.shop.ui.baht
import com.kintaewnee.shop.ui.bahtInput
import com.kintaewnee.shop.ui.components.ActButton
import com.kintaewnee.shop.ui.components.Ask
import com.kintaewnee.shop.ui.components.AskDialog
import com.kintaewnee.shop.ui.components.Chip
import com.kintaewnee.shop.ui.components.Dim
import com.kintaewnee.shop.ui.components.ErrorBanner
import com.kintaewnee.shop.ui.components.Flow
import com.kintaewnee.shop.ui.components.Ic
import com.kintaewnee.shop.ui.components.Item
import com.kintaewnee.shop.ui.components.Loader
import com.kintaewnee.shop.ui.components.Look
import com.kintaewnee.shop.ui.components.PhoneCard
import com.kintaewnee.shop.ui.components.PhoneField
import com.kintaewnee.shop.ui.components.PhonePage
import com.kintaewnee.shop.ui.components.PhoneRow
import com.kintaewnee.shop.ui.components.PhoneSwitch
import com.kintaewnee.shop.ui.components.Pill
import com.kintaewnee.shop.ui.components.PopMenu
import com.kintaewnee.shop.ui.components.RemoteImage
import com.kintaewnee.shop.ui.components.SecondaryButton
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.TextBtn
import com.kintaewnee.shop.ui.components.Tone
import com.kintaewnee.shop.ui.components.ZoneTitle
import com.kintaewnee.shop.ui.components.box
import com.kintaewnee.shop.ui.components.rememberCropPicker
import com.kintaewnee.shop.ui.satang
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.W6
import com.kintaewnee.shop.ui.theme.b
import com.kintaewnee.shop.ui.thumb
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull

// ฟอร์มเมนูหน้าเดียวครบ (เพิ่มและแก้) ใช้ทั้งมือถือ (PhoneMenu.kt) และจอกว้าง (WideMenu.kt) · คู่กับ ItemForm.tsx และ ItemForm.swift

private const val MAX_INGREDIENTS = 8
private val plain = Json { ignoreUnknownKeys = true }

/** สิ่งที่กรอกในฟอร์ม · ของเมนูใหม่เก็บเป็นร่างไว้ในเครื่อง (ไม่รวมรูป) ออกไปแล้วกลับมาทำต่อได้ */
@Serializable
data class ItemDraft(
    val name: String = "", val price: String = "", val category: String = "", val about: String = "",
    val options: List<OptGroup> = emptyList(), val ingredients: List<String> = emptyList(), val available: Boolean = true,
) {
    fun same(o: ItemDraft) = name.trim() == o.name.trim() && satang(price) == satang(o.price) && category == o.category && about.trim() == o.about.trim() &&
        options == o.options && ingredients.toSet() == o.ingredients.toSet() && available == o.available

    companion object {
        fun of(i: MenuItem, own: List<Ingredient>) = ItemDraft(
            i.name, bahtInput(i.price), i.categoryId.orEmpty(), i.description.orEmpty(), i.groups,
            i.ingredients.orEmpty().mapNotNull { id -> own.firstOrNull { it.id == id }?.name }, i.available,
        )

        val saver = Saver<ItemDraft, String>({ plain.encodeToString(it) }, { plain.decodeFromString<ItemDraft>(it) })
        private val prefs get() = App.context.getSharedPreferences("ktn.menu", Context.MODE_PRIVATE)

        fun kept(): ItemDraft? = prefs.getString("draft", null)?.let { runCatching { plain.decodeFromString<ItemDraft>(it) }.getOrNull() }
        fun keep(d: ItemDraft?) = prefs.edit().apply { if (d == null || d.copy(category = "") == ItemDraft()) remove("draft") else putString("draft", plain.encodeToString(d)) }.apply()
    }
}

sealed interface ItemDone {
    data class Saved(val id: String) : ItemDone
    data object More : ItemDone
    data object Deleted : ItemDone
}

private val dashes = PathEffect.dashPathEffect(floatArrayOf(12f, 9f))
private fun Modifier.dashedLine(radius: Dp) = drawBehind { drawRoundRect(Dim, cornerRadius = CornerRadius(radius.toPx()), style = Stroke(1.5.dp.toPx(), pathEffect = dashes)) }

/** item = null คือเพิ่มเมนูใหม่ · wide = อยู่ในแผงขาวของจอกว้าง */
@Composable
fun ItemForm(item: MenuItem?, menu: Loader<MenuResponse>, wide: Boolean, startCategory: String? = null, onDirty: (Boolean) -> Unit = {}, done: (ItemDone) -> Unit) {
    val own = menu.data?.ingredients.orEmpty()
    val cats = menu.data?.categories.orEmpty()
    val items = menu.data?.items.orEmpty()
    val kept = remember { if (item == null) ItemDraft.kept() else null }
    var d by rememberSaveable(stateSaver = ItemDraft.saver) { mutableStateOf(if (item != null) ItemDraft.of(item, own) else kept ?: ItemDraft(category = startCategory.orEmpty())) }
    var resumed by rememberSaveable { mutableStateOf(kept != null) }
    var photo by remember { mutableStateOf<Bitmap?>(null) }
    var suggest by remember { mutableStateOf(emptyList<String>()) }
    var newCategory by remember { mutableStateOf<String?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var sheet by remember { mutableStateOf("") }
    var ask by remember { mutableStateOf<Ask?>(null) }
    var savedId by remember { mutableStateOf("") }
    val pick = rememberCropPicker(1f, "รูปเมนู") { photo = it }
    val base = if (item != null) ItemDraft.of(item, own) else ItemDraft()
    val changed = photo != null || !d.same(base)
    val name = d.name.trim()
    // ว่าง = ยังไม่ใส่ (-1) · 0 = แจกฟรี
    val price = satang(d.price) ?: -1

    fun set(x: ItemDraft) {
        error = null
        d = x
        if (item == null) ItemDraft.keep(x)
    }

    LaunchedEffect(item != null && changed) { onDirty(item != null && changed) }
    // เปิดปิดขายหรือลบวัตถุดิบจากรายการข้าง ๆ ระหว่างแก้: ฟอร์มตามของจริง ไม่เขียนทับกลับ
    val seen = remember { arrayOf(base) }
    LaunchedEffect(base.available, base.ingredients) {
        val old = seen[0]
        seen[0] = base
        if (item == null) return@LaunchedEffect
        if (old.available != base.available) d = d.copy(available = base.available)
        if (old.ingredients != base.ingredients && d.ingredients.toSet() == old.ingredients.toSet()) d = d.copy(ingredients = base.ingredients)
    }
    // แนะนำวัตถุดิบหลังหยุดพิมพ์ชื่อ
    LaunchedEffect(name) {
        if (name.length < 2) {
            suggest = emptyList()
            return@LaunchedEffect
        }
        delay(500)
        try {
            suggest = Api.get<IngredientNames>("/shop/ingredient-names?for=${Uri.encode(name)}").suggest
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            // แนะนำไม่ได้ก็ยังเลือกจากรายชื่อเองได้
        }
    }

    fun flip(n: String) = when {
        n in d.ingredients -> set(d.copy(ingredients = d.ingredients - n))
        d.ingredients.size >= MAX_INGREDIENTS -> Toast.show("เมนูหนึ่งเลือกวัตถุดิบได้ไม่เกิน $MAX_INGREDIENTS อย่าง")
        else -> set(d.copy(ingredients = d.ingredients + n))
    }

    fun addCategory() {
        val n = newCategory.orEmpty().trim()
        if (n.isEmpty()) return
        val same = cats.firstOrNull { it.name == n }
        if (same != null) {
            set(d.copy(category = same.id))
            newCategory = null
            return
        }
        var id = ""
        menu.go({
            set(d.copy(category = id))
            newCategory = null
        }) { id = Api.post<ItemCreated>("/shop/menu/categories", mapOf("name" to n)).id }
    }

    suspend fun save(more: Boolean): Boolean {
        if (menu.busy) return false
        val problem = if (name.isEmpty()) "ใส่ชื่อเมนูก่อน" else if (price < 0) "ใส่ราคาก่อน" else null
        if (problem != null) {
            Feedback.error()
            error = problem
            return false
        }
        val now = d
        val picture = photo
        val body = buildMap<String, Any?> {
            put("name", name)
            put("price", price)
            put("description", now.about.trim())
            put("category_id", now.category.takeIf { c -> cats.any { it.id == c } } ?: JsonNull)
            // แก้เมนู: ส่งเฉพาะที่เปลี่ยน
            if (item == null || now.options != base.options) put("options", now.options.map { g ->
                mapOf("id" to g.id, "name" to g.name, "min" to g.min, "max" to g.max, "choices" to g.choices.map { mapOf("id" to it.id, "name" to it.name, "price" to it.price, "ingredients" to it.ingredients.orEmpty()) })
            })
            if (item == null || now.ingredients.toSet() != base.ingredients.toSet()) put("ingredient_names", now.ingredients)
            if (item == null || now.available != base.available) put("available", now.available)
        }
        var id = item?.id.orEmpty()
        var photoOk = true
        val ok = menu.run {
            if (item == null) id = Api.post<ItemCreated>("/shop/menu/items", body).id else Api.run("PATCH", "/shop/menu/items/$id", body)
            if (picture != null) photoOk = try {
                val (full, small) = ImageEncoder.menuPhoto(picture)
                Api.upload("/shop/menu/items/$id/image", full, small)
                true
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                false
            }
        }
        if (!ok) return false
        Feedback.success()
        savedId = id
        if (photoOk) photo = null
        if (item == null) {
            if (more) {
                d = ItemDraft(category = now.category)
                photo = null
                resumed = false
            }
            ItemDraft.keep(null)
        } else menu.data?.items?.firstOrNull { it.id == id }?.let { d = ItemDraft.of(it, menu.data?.ingredients.orEmpty()) }
        if (photoOk) Toast.show(if (item == null) "เพิ่ม $name แล้ว" else "บันทึกแล้ว", good = true) else Toast.show("บันทึกเมนูแล้ว แต่รูปส่งไม่ผ่าน แตะเมนูเพื่อใส่รูปใหม่")
        return true
    }

    val delete: @Composable () -> Unit = {
        if (item != null) TextBtn("ลบ", Modifier.semantics { contentDescription = "ลบเมนูนี้" }, K.colors.bad) {
            ask = Ask("ลบ ${item.name}?", "ลูกค้าจะไม่เห็นเมนูนี้อีก", "ลบเมนู") { menu.go({ done(ItemDone.Deleted) }) { Api.run("PATCH", "/shop/menu/items/${item.id}", mapOf("deleted" to true)) } }
        }
    }

    val foot: @Composable ColumnScope.() -> Unit = {
        ErrorBanner(error ?: menu.error)
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            if (item == null) ActButton("เพิ่มต่ออีกเมนู", Modifier.weight(1f), Look.Line, height = 54.dp, radius = 27.dp, then = { done(ItemDone.More) }) { save(true) }
            ActButton(if (item == null) "เพิ่มเมนู" else "บันทึก", Modifier.weight(1f), height = 54.dp, size = 17, radius = 27.dp, enabled = item == null || changed, then = { done(ItemDone.Saved(savedId)) }) { save(false) }
        }
    }

    val content: @Composable ColumnScope.() -> Unit = {
        if (resumed) Row(Modifier.fillMaxWidth().box(K.colors.brandTint, 14.dp).padding(start = 14.dp, end = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            T("ทำต่อจากที่กรอกค้างไว้ (รูปต้องใส่ใหม่)", b(14), modifier = Modifier.weight(1f).padding(vertical = 8.dp))
            TextBtn("เริ่มใหม่", Modifier.heightIn(min = 48.dp)) {
                set(ItemDraft(category = startCategory.orEmpty()))
                photo = null
                resumed = false
            }
        }
        if (item == null && name.isEmpty() && items.isNotEmpty()) {
            var copying by remember { mutableStateOf(false) }
            Box {
                TextBtn("คัดลอกจากเมนูเดิม", Modifier.heightIn(min = 48.dp), K.colors.ink) { copying = true }
                PopMenu(copying, { copying = false }, items.map { x -> Item(x.name) { set(ItemDraft.of(x, own).copy(available = true)) } })
            }
        }
        Part(wide) {
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Photo(photo, item?.imageUrl, pick)
                Column(Modifier.weight(1f), Arrangement.spacedBy(10.dp)) {
                    PhoneField("ชื่อเมนู", d.name, { set(d.copy(name = it.take(80))) }, placeholder = "เช่น ข้าวมันไก่ต้ม")
                    PhoneField("ราคา", d.price, { set(d.copy(price = it.take(9))) }, placeholder = "45", keyboard = KeyboardType.Decimal, suffix = "บาท")
                }
            }
        }
        Part(wide) {
            Head("หมวด")
            Flow {
                Chip("ไม่ระบุ", cats.none { it.id == d.category }) { set(d.copy(category = "")) }
                cats.forEach { c -> Chip(c.name, c.id == d.category) { set(d.copy(category = c.id)) } }
                if (newCategory == null) DashChip("+ หมวดใหม่") { newCategory = "" }
            }
            newCategory?.let { n ->
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    PhoneField("ชื่อหมวดใหม่", n, { newCategory = it.take(40) }, Modifier.weight(1f), "เช่น เครื่องดื่ม")
                    SecondaryButton("เพิ่ม", full = false, enabled = !menu.busy && n.isNotBlank(), height = 58.dp) { addCategory() }
                }
            }
        }
        Part(wide) {
            Head("วัตถุดิบหลัก", "หมดตัวไหน เมนูนี้ปิดให้เอง")
            Flow {
                d.ingredients.forEach { n -> Chip(n, true) { flip(n) } }
                suggest.filter { it !in d.ingredients }.forEach { n -> Chip("+ $n") { flip(n) } }
                DashChip("เลือกจากรายชื่อ") { sheet = "ingredients" }
            }
        }
        Part(wide) {
            PhoneRow("ตัวเลือก", sub = if (d.options.isEmpty()) "เช่น ธรรมดา/พิเศษ หรือเพิ่มไข่ดาว" else d.options.joinToString(" · ") { g -> "${g.name}: " + g.choices.joinToString(", ") { it.name } }) { sheet = "options" }
            PhoneField("คำอธิบาย ไม่บังคับ", d.about, { set(d.copy(about = it.take(200))) }, placeholder = "เช่น ไก่บ้านต้ม น้ำจิ้มเต้าเจี้ยว", lines = 4)
            PhoneSwitch(if (item == null) "เปิดขายทันที" else "เปิดขาย", d.available, sub = if (item != null && item.available && !item.sellable) item.why(own) else null) { set(d.copy(available = it)) }
        }
        if (name.isNotEmpty() && price >= 0) Part(wide) {
            Head("ลูกค้าเห็นแบบนี้")
            Row(Modifier.fillMaxWidth().alpha(if (d.available) 1f else 0.6f).semantics(mergeDescendants = true) {}, Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
                val shape = Modifier.size(64.dp).clip(RoundedCornerShape(13.dp))
                photo?.let { Image(remember(it) { it.asImageBitmap() }, null, shape, contentScale = ContentScale.Crop) } ?: RemoteImage(thumb(item?.imageUrl), shape)
                Column(Modifier.weight(1f)) {
                    T(name, b(16, W6))
                    if (d.about.isNotBlank()) T(d.about.trim(), b(13), K.colors.muted, maxLines = 2)
                    T(baht(price), b(15, W6), K.colors.brandDark)
                }
                if (!d.available) Pill("หมด", Tone.Bad)
            }
        }
    }

    if (wide) Column(Modifier.fillMaxSize()) {
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(16.dp), Arrangement.spacedBy(18.dp)) {
            Row(Modifier.fillMaxWidth().heightIn(min = 36.dp), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                ZoneTitle(if (item == null) "เพิ่มเมนู" else "แก้เมนู")
                delete()
            }
            content()
        }
        Column(Modifier.fillMaxWidth().padding(16.dp), Arrangement.spacedBy(10.dp), content = foot)
    } else PhonePage(if (item == null) "เพิ่มเมนู" else "แก้เมนู", refresh = { menu.load() }, actions = { delete() }, foot = foot, content = content)

    AskDialog(ask) { ask = null }
    when (sheet) {
        "options" -> OptionsSheet(name.ifEmpty { "เมนูใหม่" }, d.options, own, { set(d.copy(options = it)) }) { sheet = "" }
        "ingredients" -> IngredientSheet(IngredientDraft(name, d.ingredients) { set(d.copy(ingredients = it)) }, menu) { sheet = "" }
    }
}

/** มือถือ = กล่องขาวแยกเรื่อง · จอกว้างอยู่ในแผงขาวอยู่แล้ว */
@Composable
private fun Part(wide: Boolean, content: @Composable ColumnScope.() -> Unit) =
    if (wide) Column(Modifier.fillMaxWidth(), Arrangement.spacedBy(10.dp), content = content) else PhoneCard(content = content)

@Composable
private fun Head(title: String, sub: String? = null) = Column {
    T(title, b(16, W6), modifier = Modifier.semantics { heading() })
    if (sub != null) T(sub, b(13), K.colors.muted)
}

@Composable
private fun DashChip(title: String, onClick: () -> Unit) = Box(Modifier.heightIn(min = 38.dp).tap(onClick = onClick).dashedLine(19.dp).padding(horizontal = 14.dp, vertical = 7.dp), Alignment.Center) {
    T(title, b(15, W6), maxLines = 1)
}

/** ช่องรูปสี่เหลี่ยมจัตุรัส แตะเพื่อใส่หรือเปลี่ยน */
@Composable
private fun Photo(photo: Bitmap?, url: String?, pick: () -> Unit) {
    val has = photo != null || url != null
    val label = if (has) "เปลี่ยนรูป" else "ใส่รูป"
    Box(
        Modifier.size(126.dp).tap(onClick = pick).clearAndSetSemantics {
            contentDescription = label
            role = Role.Button
            onClick { pick(); true }
        }.then(if (has) Modifier else Modifier.dashedLine(16.dp)).clip(RoundedCornerShape(16.dp)),
        Alignment.Center,
    ) {
        if (photo != null) Image(remember(photo) { photo.asImageBitmap() }, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
        else if (url != null) RemoteImage(thumb(url), Modifier.fillMaxSize(), Icons.Filled.PhotoCamera)
        else Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Ic(Icons.Filled.PhotoCamera, 26.dp)
            T(label, b(14, W6), K.colors.muted)
        }
        if (has) T(label, b(13, W6), Color.White, Modifier.align(Alignment.BottomCenter).fillMaxWidth().background(Color.Black.copy(alpha = 0.55f)).padding(vertical = 5.dp), TextAlign.Center, 1)
    }
}
