package com.kintaewnee.customer.store

import android.content.Context
import com.kintaewnee.customer.api.MenuItem
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.serialization.Serializable
import kotlinx.serialization.decodeFromString
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

/** 1 รายการในตะกร้า (เมนู + ตัวเลือก + หมายเหตุ) · ราคาโดยประมาณ ราคาจริงมาจาก POST /quote */
@Serializable
data class CartLine(
    val key: String,
    val itemId: String,
    val name: String,
    /** ราคาเมนู + ตัวเลือก (สตางค์) */
    val unitPrice: Int,
    /** ["groupId:choiceId", ...] */
    val choices: List<String>,
    val choiceText: String,
    val note: String,
    val qty: Int,
) {
    companion object {
        /** เหมือน lineKey ของเว็บ: เมนูเดียวกัน ตัวเลือกเดียวกัน หมายเหตุเดียวกัน = รวมเป็นแถวเดียว */
        fun makeKey(itemId: String, choices: List<String>, note: String): String {
            val n = note.trim()
            if (choices.isEmpty() && n.isEmpty()) return itemId
            return "$itemId#${choices.sorted().joinToString(",")}#$n"
        }
    }
}

/** ตะกร้าแยกตามร้าน เก็บในเครื่อง (SharedPreferences) เหมือน localStorage ของเว็บ */
class CartStore(context: Context) {
    private val prefs = context.getSharedPreferences("ktn.carts", Context.MODE_PRIVATE)
    private val json = Json { ignoreUnknownKeys = true }
    private val _carts = MutableStateFlow<Map<String, List<CartLine>>>(load())
    val carts: StateFlow<Map<String, List<CartLine>>> = _carts.asStateFlow()

    private fun load(): Map<String, List<CartLine>> =
        prefs.getString("carts", null)?.let { runCatching { json.decodeFromString<Map<String, List<CartLine>>>(it) }.getOrNull() } ?: emptyMap()

    fun lines(shopId: String): List<CartLine> = _carts.value[shopId].orEmpty()
    fun count(shopId: String): Int = lines(shopId).sumOf { it.qty }
    fun total(shopId: String): Int = lines(shopId).sumOf { it.qty * it.unitPrice }
    fun qty(itemId: String, shopId: String): Int = lines(shopId).filter { it.itemId == itemId }.sumOf { it.qty }

    fun add(shopId: String, item: MenuItem, choices: List<String> = emptyList(), note: String = "", qty: Int = 1) {
        val list = lines(shopId).toMutableList()
        val key = CartLine.makeKey(item.id, choices, note)
        val i = list.indexOfFirst { it.key == key }
        if (i >= 0) {
            list[i] = list[i].copy(qty = minOf(50, list[i].qty + qty))
        } else {
            val picked = item.options.orEmpty().flatMap { g -> g.choices.filter { "${g.id}:${it.id}" in choices } }
            list += CartLine(
                key = key, itemId = item.id, name = item.name,
                unitPrice = item.price + picked.sumOf { it.price },
                choices = choices, choiceText = picked.joinToString(", ") { it.name },
                note = note.trim(), qty = qty,
            )
        }
        set(shopId, list)
    }

    /** สั่งซ้ำ: ใส่เมนูเดิมพร้อมตัวเลือกเดิม (ราคาคิดใหม่ตอน /quote) */
    fun addLine(shopId: String, itemId: String, name: String, unitPrice: Int, choices: List<String>, choiceText: String, note: String, qty: Int) {
        val list = lines(shopId).toMutableList()
        val key = CartLine.makeKey(itemId, choices, note)
        val i = list.indexOfFirst { it.key == key }
        if (i >= 0) list[i] = list[i].copy(qty = minOf(50, list[i].qty + qty))
        else list += CartLine(key, itemId, name, unitPrice, choices, choiceText, note.trim(), minOf(50, qty))
        set(shopId, list)
    }

    /** ลดเมนูธรรมดา (ไม่มีตัวเลือก) ทีละ 1 */
    fun removeOne(shopId: String, itemId: String) {
        val list = lines(shopId).toMutableList()
        val i = list.indexOfLast { it.itemId == itemId }
        if (i < 0) return
        list[i] = list[i].copy(qty = list[i].qty - 1)
        set(shopId, list)
    }

    fun setQty(shopId: String, key: String, qty: Int) {
        val list = lines(shopId).toMutableList()
        val i = list.indexOfFirst { it.key == key }
        if (i < 0) return
        list[i] = list[i].copy(qty = qty.coerceIn(0, 50))
        set(shopId, list)
    }

    fun clear(shopId: String) = set(shopId, emptyList())

    /** รายการที่ส่งให้ /quote และ /orders */
    fun payload(shopId: String): List<Map<String, Any>> = lines(shopId).map { l ->
        buildMap {
            put("id", l.itemId)
            put("qty", l.qty)
            put("choices", l.choices)
            if (l.note.isNotEmpty()) put("note", l.note)
        }
    }

    private fun set(shopId: String, list: List<CartLine>) {
        val clean = list.filter { it.qty > 0 }
        if (clean.isNotEmpty() && lines(shopId).isEmpty()) Funnel.track("add_cart")
        val next = _carts.value.toMutableMap()
        if (clean.isEmpty()) next.remove(shopId) else next[shopId] = clean
        _carts.value = next
        prefs.edit().putString("carts", json.encodeToString(next)).apply()
    }
}
