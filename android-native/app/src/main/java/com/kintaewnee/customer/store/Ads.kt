package com.kintaewnee.customer.store

import android.content.Context
import android.content.SharedPreferences
import com.kintaewnee.customer.AppState
import com.kintaewnee.customer.api.Api
import com.kintaewnee.customer.api.Banner
import com.kintaewnee.customer.api.Methods
import kotlinx.coroutines.launch
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.builtins.MapSerializer
import kotlinx.serialization.builtins.serializer
import kotlinx.serialization.json.Json
import kotlin.math.ln
import kotlin.math.max
import kotlin.math.min

/**
 * โฆษณา (กติกาเดียวกับเว็บ · ดู FEATURES.md "โฆษณา" และ shared/banner-rotation.ts, src/lib/ad-source.ts)
 * - แบนเนอร์: สุ่มลำดับถ่วงน้ำหนักที่เครื่อง · นับยอดแสดง (เครื่องเดิมนับแบนเนอร์เดิม 1 ครั้งต่อ 30 นาที) + ยอดกด
 * - การ์ดโฆษณาในรายการร้าน: จำว่าเข้าร้านจากการ์ด แล้วส่ง fromAd ตอนสั่งภายใน 2 ชม. (เซิร์ฟเวอร์คิด 2 Token เมื่อออเดอร์สำเร็จ)
 */
object Ads {
    const val AD_CARDS = 2
    private const val AD_ORDER_WINDOW_S = 2 * 3600L

    private const val NEW_SHOP_BOOST = 1.25
    private const val REPEAT_LIMIT = 3
    private const val REPEAT_WINDOW_S = 3600L
    private const val REPEAT_PENALTY = 0.2
    private const val MAX_SHARE = 0.4
    private const val NEAR_BOOST = 0.2
    private const val NEAR_KM = 2.0
    private const val WALK_KM = 3.0
    private const val VIEW_GAP_S = 30 * 60L
    private const val EVENTS_MAX = 5

    private lateinit var prefs: SharedPreferences
    private val json = Json { ignoreUnknownKeys = true }
    private val seenSer = MapSerializer(String.serializer(), ListSerializer(Long.serializer()))
    private val lastSer = MapSerializer(String.serializer(), Long.serializer())

    fun init(ctx: Context) {
        prefs = ctx.getSharedPreferences("ktn.ads", Context.MODE_PRIVATE)
    }

    private fun nowS() = System.currentTimeMillis() / 1000

    // ---------- การ์ดโฆษณา → สั่ง ----------
    fun markFromAd(shopId: String) = prefs.edit().putString("from_shop", shopId).putLong("from_at", nowS()).apply()
    fun cameFromAd(shopId: String) = prefs.getString("from_shop", null) == shopId && prefs.getLong("from_at", 0) > nowS() - AD_ORDER_WINDOW_S
    fun clearFromAd() = prefs.edit().remove("from_shop").remove("from_at").apply()

    /** กดการ์ดโฆษณา: บันทึกยอดกดให้ร้านเห็น + จำไว้คิดเงินตอนสั่ง */
    fun tapAdCard(shopId: String) {
        markFromAd(shopId)
        AppState.scope.launch { runCatching { Api.postUnit("/ads/click", mapOf("shopId" to shopId)) } }
    }

    /** การ์ดโฆษณาที่ขึ้นจอ: นับคนเห็นวันละครั้งต่อร้าน (ไม่คิดเงิน) */
    private val sawCards = mutableSetOf<String>()
    fun seeAdCard(shopId: String) {
        if (!sawCards.add("${(nowS() + 7 * 3600) / 86400}-$shopId")) return
        AppState.scope.launch { runCatching { Api.postUnit("/ads/card-views", mapOf("shops" to listOf(shopId))) } }
    }

    // ---------- แบนเนอร์ ----------
    /** ลูกค้าที่อยู่ห่าง km สั่งร้านนี้ได้ไหม (ร้านส่งถึง หรือรับเอง/กินที่ร้านในระยะเดิน) · ไม่รู้ระยะ = ได้ */
    fun canServe(methods: Methods, maxDeliveryKm: Double?, km: Double?): Boolean {
        if (km == null) return true
        if (methods.delivery && maxDeliveryKm != null && km <= maxDeliveryKm) return true
        return (methods.pickup || methods.dinein) && km <= WALK_KM
    }

    private fun nearFactor(km: Double?) = if (km == null || km < 0) 1.0 else 1 + NEAR_BOOST * max(0.0, 1 - km / NEAR_KM)

    private fun firstSeen(): Map<String, List<Long>> =
        runCatching { json.decodeFromString(seenSer, prefs.getString("first_seen", null) ?: "{}") }.getOrDefault(emptyMap())

    /** น้ำหนักสุดท้ายของแต่ละแบนเนอร์ (km = ระยะถึงร้าน) */
    private fun weights(list: List<Pair<Banner, Double?>>, now: Long): DoubleArray {
        val seen = firstSeen()
        val raw = DoubleArray(list.size) { i ->
            val (b, km) = list[i]
            var w = if (b.weight > 0) b.weight else 1.0
            if (b.newShop == true) w *= NEW_SHOP_BOOST
            w *= nearFactor(km)
            if ((seen[b.id] ?: emptyList()).count { it > now - REPEAT_WINDOW_S } >= REPEAT_LIMIT) w *= REPEAT_PENALTY
            w
        }
        return capShare(raw, MAX_SHARE)
    }

    private fun capShare(weights: DoubleArray, cap: Double): DoubleArray {
        val n = weights.size
        if (n == 0 || cap * n < 1) return weights.copyOf()
        val w = weights.copyOf()
        val fixed = BooleanArray(n)
        repeat(n) {
            val total = w.sum()
            val over = w.indices.firstOrNull { !fixed[it] && w[it] > cap * total + 1e-9 } ?: return w
            val fixedShare = fixed.count { f -> f } * cap
            fixed[over] = true
            val freeSum = w.indices.filter { !fixed[it] }.sumOf { w[it] }
            val restShare = 1 - fixedShare - cap
            if (restShare <= 0 || freeSum <= 0) return w
            val unit = freeSum / restShare
            for (i in 0 until n) if (fixed[i]) w[i] = cap * unit
        }
        return w
    }

    /** สุ่มเรียงถ่วงน้ำหนัก (dice = ผลสุ่มต่อแบนเนอร์ คงที่ตลอดการเปิดหน้า) */
    fun order(list: List<Pair<Banner, Double?>>, dice: (String) -> Double): List<Banner> {
        if (list.size < 2) return list.map { it.first }
        val w = weights(list, nowS())
        return list.indices.sortedByDescending { i -> ln(min(max(dice(list[i].first.id), 1e-12), 1.0)) / max(w[i], 1e-9) }.map { list[it].first }
    }

    /** บันทึกว่าแบนเนอร์นี้ขึ้นเป็นรูปแรก (เห็นซ้ำบ่อยใน 1 ชม. จะถูกเลื่อนไปท้าย ๆ ครั้งหน้า) */
    fun noteFirstSeen(id: String) {
        val now = nowS()
        val out = firstSeen().mapValues { (_, v) -> v.filter { it > now - REPEAT_WINDOW_S } }.filterValues { it.isNotEmpty() }.toMutableMap()
        out[id] = ((out[id] ?: emptyList()) + now).takeLast(REPEAT_LIMIT * 2)
        prefs.edit().putString("first_seen", json.encodeToString(seenSer, out)).apply()
    }

    /** ส่งยอดแสดงที่ค้างไว้ (นับแบนเนอร์เดิมไม่เกิน 1 ครั้งต่อ 30 นาทีต่อเครื่อง) */
    fun flushViews(pending: MutableSet<String>) {
        if (pending.isEmpty()) return
        val now = nowS()
        val last = runCatching { json.decodeFromString(lastSer, prefs.getString("views", null) ?: "{}") }.getOrDefault(emptyMap())
        val ids = pending.filter { (last[it] ?: 0) <= now - VIEW_GAP_S }
        pending.clear()
        if (ids.isEmpty()) return
        val keep = last.filterValues { it > now - VIEW_GAP_S }.toMutableMap()
        ids.forEach { keep[it] = now }
        prefs.edit().putString("views", json.encodeToString(lastSer, keep)).apply()
        ids.chunked(EVENTS_MAX).forEach { chunk ->
            AppState.scope.launch { runCatching { Api.postUnit("/ads/banner-events", mapOf("views" to chunk)) } }
        }
    }

    fun tapBanner(id: String) {
        AppState.scope.launch { runCatching { Api.postUnit("/ads/banner-events", mapOf("tap" to id)) } }
    }
}
