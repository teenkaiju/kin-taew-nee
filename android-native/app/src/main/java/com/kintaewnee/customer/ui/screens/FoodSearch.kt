package com.kintaewnee.customer.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.kintaewnee.customer.api.Api
import com.kintaewnee.customer.api.FoundShop
import com.kintaewnee.customer.api.SearchResponse
import com.kintaewnee.customer.api.ShopSummary
import com.kintaewnee.customer.ui.baht
import com.kintaewnee.customer.ui.components.RowLine
import com.kintaewnee.customer.ui.components.Thumb
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType
import com.kintaewnee.customer.ui.theme.semibold
import java.net.URLEncoder

/**
 * ผลค้นหา: ร้านที่ตรงคำค้นเรียงแล้ว พร้อมเมนูที่ตรงในแต่ละร้าน (เหมือน iOS Views/FoundShops.swift และเว็บ lib/food-search.ts)
 * shops = รายการร้านบนจอ · ร้านทดลองไม่อยู่ในคำตอบของเซิร์ฟเวอร์ จึงเทียบชื่อเอง (เห็นเฉพาะบัญชีทดลอง)
 */
class FoodFound(val term: String, reply: SearchResponse, shops: List<ShopSummary>, demo: Boolean) {
    val fixed: String? = reply.query.text.takeIf { reply.query.fixed }
    private val similar = reply.similar.map { it.shopId }
    private val hits = reply.results.associateBy { it.shopId }
    private val rank: Map<String, Int> = LinkedHashMap<String, Int>().apply {
        reply.results.forEachIndexed { i, r -> putIfAbsent(r.shopId, i) }
        if (demo) shops.forEach { s -> if (s.id !in this && s.name.contains(term, ignoreCase = true)) put(s.id, size) }
    }

    val isEmpty: Boolean get() = rank.isEmpty()

    /** ไม่เจอเลย = ร้านที่สั่งได้ตอนนี้แทน */
    fun has(id: String): Boolean = if (isEmpty) id in similar else id in rank
    fun order(id: String): Int = rank[id] ?: similar.indexOf(id).takeIf { it >= 0 } ?: 999
    fun hit(id: String): FoundShop? = hits[id]?.takeIf { it.items.isNotEmpty() }

    companion object {
        const val GROUPS = "/search?q="
        suspend fun reply(term: String): SearchResponse = Api.get(GROUPS + URLEncoder.encode(term, "UTF-8"))
    }
}

/** บรรทัดบนผลค้นหา: เจอกี่ร้าน แก้คำให้หรือไม่ · ไม่เจอ = บอกตรง ๆ แล้วเสนอร้านที่สั่งได้ */
@Composable
fun SearchNote(found: FoodFound, count: Int) {
    val c = K.colors
    if (found.isEmpty) Column(Modifier.fillMaxWidth().padding(top = 20.dp, bottom = 6.dp), Arrangement.spacedBy(4.dp), Alignment.CenterHorizontally) {
        Text("ยังไม่มีร้านขาย “${found.term}”", style = KType.title3, color = c.ink, textAlign = TextAlign.Center)
        Text(if (count > 0) "ร้านที่สั่งได้ตอนนี้" else "ลองคำสั้นลง หรือค้นชื่ออื่น", style = KType.callout, color = c.muted)
    } else Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(10.dp), Alignment.CenterVertically) {
        Text("เจอ $count ร้าน", style = KType.headline, color = c.ink)
        found.fixed?.let { Text("แสดงผลของ “$it”", style = KType.subheadline, color = c.muted, maxLines = 1, overflow = TextOverflow.Ellipsis) }
    }
}

private const val MOST = 3

/** การ์ดร้านในผลค้นหา: การ์ดร้านเดิม + เมนูที่ตรงคำค้นไม่เกิน 3 อย่างในการ์ดเดียวกัน */
@Composable
fun FoundShopCard(shop: ShopSummary, distance: String?, hit: FoundShop?, fav: Boolean, modifier: Modifier = Modifier, onFav: () -> Unit, onOpen: () -> Unit) {
    val c = K.colors
    val shape = RoundedCornerShape(K.radius)
    Column(
        modifier.fillMaxWidth()
            .then(if (c.dark) Modifier else Modifier.shadow(5.dp, shape, ambientColor = Color.Black.copy(alpha = 0.05f), spotColor = Color.Black.copy(alpha = 0.06f)))
            .clip(shape).background(c.surface),
    ) {
        ShopCard(shop, distance, fav, bare = true, onFav = onFav, onClick = onOpen)
        val menus = hit?.items.orEmpty().take(MOST)
        menus.forEach { m ->
            val tint = if (!m.available || !shop.isOpen) c.muted else c.ink
            RowLine(inset = 12.dp)
            Row(
                Modifier.fillMaxWidth().clickable(role = Role.Button, onClick = onOpen).heightIn(min = 48.dp).padding(horizontal = 12.dp, vertical = 4.dp),
                Arrangement.spacedBy(10.dp), Alignment.CenterVertically,
            ) {
                if (m.imageUrl != null) Thumb(m.imageUrl, 40.dp, radius = 10.dp)
                Text(m.name, style = KType.callout, color = tint, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                Text(if (m.available) baht(m.price) else "หมด", style = KType.callout.semibold(), color = tint)
            }
        }
        val more = (hit?.count ?: 0) - menus.size
        if (menus.isNotEmpty() && more > 0) {
            RowLine(inset = 12.dp)
            Row(Modifier.fillMaxWidth().clickable(role = Role.Button, onClick = onOpen).heightIn(min = 48.dp).padding(horizontal = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("ดูอีก $more เมนูในร้านนี้", style = KType.subheadline, color = c.muted)
            }
        }
    }
}
