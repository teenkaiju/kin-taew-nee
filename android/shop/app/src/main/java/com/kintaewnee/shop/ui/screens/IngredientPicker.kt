package com.kintaewnee.shop.ui.screens

import android.net.Uri
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.kintaewnee.shop.api.Api
import com.kintaewnee.shop.api.IngredientNames
import com.kintaewnee.shop.api.MenuResponse
import com.kintaewnee.shop.store.Toast
import com.kintaewnee.shop.ui.components.Chip
import com.kintaewnee.shop.ui.components.ErrorBanner
import com.kintaewnee.shop.ui.components.Flow
import com.kintaewnee.shop.ui.components.Hint
import com.kintaewnee.shop.ui.components.Input
import com.kintaewnee.shop.ui.components.Loader
import com.kintaewnee.shop.ui.components.LoadingOrError
import com.kintaewnee.shop.ui.components.PrimaryButton
import com.kintaewnee.shop.ui.components.SecondaryButton
import com.kintaewnee.shop.ui.components.Sheet
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.rememberLoader
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.KType
import com.kintaewnee.shop.ui.theme.semibold

private const val MAX = 8
private fun flat(s: String) = s.filterNot { it.isWhitespace() }.lowercase()

@Composable
private fun Names(title: String, names: List<Pair<String, String>>, picked: List<String>, flip: (String) -> Unit) = Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
    T(title, KType.subheadline.semibold(), K.colors.muted, Modifier.semantics { heading() })
    Flow { names.forEach { (name, label) -> Chip(label, name in picked) { flip(name) } } }
}

class IngredientDraft(val name: String, val picked: List<String>, val onPick: (List<String>) -> Unit)

/**
 * เลือกวัตถุดิบจากรายชื่อสำเร็จรูป (ค้นหา แยกหมวด เลือกหลายอย่าง) ไม่มีค่อยพิมพ์เพิ่ม · คู่กับ IngredientPicker.tsx และ IngredientPicker.swift
 * draft = เลือกให้ฟอร์มเมนู (ยังไม่บันทึก) · null = เพิ่มเข้าร้าน แล้วเลือกได้ว่าใช้กับเมนูไหน
 */
@Composable
fun IngredientSheet(draft: IngredientDraft?, menu: Loader<MenuResponse>, onClose: () -> Unit) {
    val source = rememberLoader<IngredientNames>("/shop/ingredient-names?for=${Uri.encode(draft?.name.orEmpty())}")
    val data = source.data
    val own = menu.data?.ingredients.orEmpty()
    val items = menu.data?.items.orEmpty()
    var picked by remember { mutableStateOf(draft?.picked.orEmpty()) }
    var query by remember { mutableStateOf("") }
    // เมนูที่จะผูก (null = ยังอยู่หน้าเลือกวัตถุดิบ)
    var using by remember { mutableStateOf<List<String>?>(null) }
    val find = flat(query)
    val flip: (String) -> Unit = { name ->
        when {
            name in picked -> picked = picked - name
            draft != null && picked.size >= MAX -> Toast.show("เมนูหนึ่งเลือกวัตถุดิบได้ไม่เกิน $MAX อย่าง")
            else -> picked = picked + name
        }
    }
    fun save(itemIds: List<String>, close: () -> Unit) = menu.go(close) {
        Api.run("POST", "/shop/ingredients", mapOf("names" to picked, "item_ids" to itemIds))
    }

    Sheet(onClose, if (draft == null) "เพิ่มวัตถุดิบ" else if (draft.name.isEmpty()) "วัตถุดิบหลัก" else "วัตถุดิบของ ${draft.name}", locked = menu.busy, footer = { close ->
        val u = using
        if (u != null) Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            SecondaryButton("ย้อนกลับ", full = false, enabled = !menu.busy, height = 50.dp) { using = null }
            PrimaryButton(if (u.isEmpty()) "เพิ่มโดยยังไม่ผูกเมนู" else "เพิ่มและผูก ${u.size} เมนู", Modifier.weight(1f), !menu.busy) { save(u, close) }
        } else PrimaryButton(
            if (draft != null) "ใช้ ${picked.size}/$MAX อย่าง" else if (picked.isEmpty()) "แตะเลือกวัตถุดิบ" else "ต่อไป · เลือกแล้ว ${picked.size} อย่าง",
            enabled = !menu.busy && data != null && (draft != null || picked.isNotEmpty()),
        ) {
            if (draft != null) {
                draft.onPick(picked)
                close()
            } else if (items.isEmpty()) save(emptyList(), close) else using = emptyList()
        }
    }) {
        val u = using
        ErrorBanner(menu.error)
        if (u != null) {
            Hint("เลือกเมนูที่ใช้ ${picked.joinToString(", ")} ของหมดแล้วเมนูจะปิดให้เอง")
            Flow { items.forEach { i -> Chip(i.name, i.id in u) { using = if (i.id in u) u - i.id else u + i.id } } }
        } else {
            Input("ค้นหาวัตถุดิบ", query, { query = it.take(40) }, Modifier.fillMaxWidth(), "ค้นหา หรือพิมพ์ชื่อใหม่")
            if (data == null) LoadingOrError(source.error) { source.load() }
            val presets = data?.groups.orEmpty()
            fun hit(name: String, also: List<String> = emptyList()) = find.isEmpty() || (listOf(name) + also).any { find in flat(it) }
            val known = (own.map { it.name } + presets.flatMap { g -> g.names.flatMap { listOf(it.name) + it.also } }).any { flat(it) == find }
            if (find.isNotEmpty() && !known) SecondaryButton("+ เพิ่ม “${query.trim()}”") {
                val name = query.trim()
                if (name !in picked) flip(name)
                query = ""
            }
            val suggest = data?.suggest.orEmpty()
            if (find.isEmpty() && suggest.isNotEmpty()) Names("แนะนำสำหรับเมนูนี้", suggest.map { it to it }, picked, flip)
            // พิมพ์เพิ่มเอง: ไม่อยู่ในร้านและไม่อยู่ในรายชื่อ
            val typed = picked.filter { p -> own.none { it.name == p } && presets.none { g -> g.names.any { it.name == p } } }
            if (find.isEmpty() && typed.isNotEmpty()) Names("พิมพ์เพิ่มเอง", typed.map { it to it }, picked, flip)
            val mine = own.filter { hit(it.name) }
            if (mine.isNotEmpty() && draft != null) Names("ร้านมีอยู่แล้ว", mine.map { it.name to if (it.available) it.name else "${it.name} (หมด)" }, picked, flip)
            else if (mine.isNotEmpty() && find.isNotEmpty()) Hint("ร้านมีอยู่แล้ว: ${mine.joinToString(" · ") { it.name }}")
            presets.forEach { g ->
                val names = g.names.filter { hit(it.name, it.also) }
                if (names.isNotEmpty()) Names(g.title, names.map { it.name to it.name }, picked, flip)
            }
        }
    }
}
