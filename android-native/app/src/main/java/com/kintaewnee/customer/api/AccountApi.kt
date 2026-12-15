package com.kintaewnee.customer.api

import kotlinx.serialization.Serializable

/**
 * API ของหน้าบัญชีใหม่ (แถว "บัญชี · ใหม่" ในแคนวาส iOS)
 * รูปข้อมูลตาม PR หลังบ้าน (docs/APP-API.md) · เงินเป็นสตางค์ · เวลาเป็นวินาที
 * ถ้าเซิร์ฟเวอร์ยังไม่มี endpoint (404) หน้าจะแสดงว่ายังไม่เปิด แทนที่จะพัง
 */

/** PUT/PATCH แบบมีเนื้อ (Api.put เดิมส่ง {} อย่างเดียว) */
suspend fun Api.putJson(path: String, body: Map<String, Any?>) { send(path, "PUT", toJson(body).toString()) }
suspend fun Api.patchJson(path: String, body: Map<String, Any?>) { send(path, "PATCH", toJson(body).toString()) }

/** ยังไม่มีบนเซิร์ฟเวอร์ (หลังบ้านยังไม่ขึ้น) */
val Throwable.notReady: Boolean get() = this is ApiError && (status == 404 || status == 501)

// ---------- สรุปการกิน ----------
@Serializable
data class EatSummary(
    val month: String,
    val months: List<String> = emptyList(),
    val orders: Int = 0,
    val spent: Int = 0,
    val avgPerOrder: Int = 0,
    val weeks: List<Week> = emptyList(),
    val topShops: List<TopShop> = emptyList(),
    val topMenu: TopMenu? = null,
    val usualHours: String? = null,
) {
    @Serializable data class Week(val label: String, val spent: Int = 0)
    @Serializable data class TopShop(val shopId: String = "", val name: String, val count: Int = 0)
    @Serializable data class TopMenu(val name: String, val count: Int = 0)
}

// ---------- ที่อยู่ ----------
@Serializable
data class Address(
    val id: String,
    val label: String = "",
    val detail: String = "",
    val note: String? = null,
    val lat: Double? = null,
    val lng: Double? = null,
    val isDefault: Boolean = false,
)
@Serializable data class AddressesResponse(val addresses: List<Address> = emptyList())

// ---------- ข้อมูลการกิน ----------
@Serializable
data class Diet(
    val allergies: List<String> = emptyList(),
    /** none · mild · normal · hot */
    val spice: String? = null,
    val styles: List<String> = emptyList(),
) {
    val isEmpty: Boolean get() = allergies.isEmpty() && spice == null && styles.isEmpty()

    /** ข้อความที่ส่งให้ร้านตอนลูกค้าเลือกส่งในออเดอร์นั้น */
    fun text(): String = buildList {
        if (allergies.isNotEmpty()) add("แพ้" + allergies.joinToString(", "))
        spiceLabel(spice)?.let { add(it) }
        addAll(styles)
    }.joinToString(" · ")

    companion object {
        val allergyChoices = listOf("ถั่วลิสง", "อาหารทะเล", "นมวัว", "ไข่", "แป้งสาลี")
        val spiceChoices = listOf("none" to "ไม่เผ็ด", "mild" to "เผ็ดน้อย", "normal" to "ปกติ", "hot" to "เผ็ดมาก")
        val styleChoices = listOf("มังสวิรัติ", "เจ", "ไม่ทานหมู", "ไม่ใส่ผักชี")
        fun spiceLabel(s: String?) = spiceChoices.firstOrNull { it.first == s }?.second
    }
}

// ---------- รีวิวของฉัน ----------
@Serializable
data class MyReviews(val pending: List<Pending> = emptyList(), val written: List<Written> = emptyList()) {
    @Serializable data class Pending(val orderId: String, val code: String = "", val shopId: String = "", val shopName: String = "", val completedAt: Long = 0)
    @Serializable data class Written(
        val orderId: String, val code: String = "", val shopId: String = "", val shopName: String = "",
        val rating: Int = 0, val body: String? = null, val reply: String? = null,
        val createdAt: Long = 0, val editableUntil: Long = 0,
    )
}

// ---------- โค้ดส่วนลดของฉัน ----------
@Serializable
data class MyCode(
    val code: String,
    /** amount · percent */
    val kind: String = "amount",
    val value: Int = 0,
    val maxDiscount: Int? = null,
    val minTotal: Int? = null,
    val shopId: String? = null,
    val shopName: String? = null,
    /** shop · platform · invite */
    val source: String = "shop",
    val expiresAt: Long? = null,
    val usesLeft: Int? = null,
) {
    /** 10฿ หรือ 15% (value ของ amount เป็นสตางค์) */
    val valueText: String get() = if (kind == "percent") "$value%" else com.kintaewnee.customer.ui.baht(value)
}
@Serializable data class MyCodes(val available: List<MyCode> = emptyList(), val used: List<MyCode> = emptyList(), val expired: List<MyCode> = emptyList())
@Serializable data class AddCodeResponse(val ok: Boolean = true, val code: MyCode? = null)

// ---------- ชวนเพื่อน ----------
@Serializable
data class Invite(
    /** แอดมินปิดได้ · ปิด = ซ่อนการ์ดชวนเพื่อน */
    val enabled: Boolean = false,
    val code: String = "",
    val shareUrl: String? = null,
    val friendDiscount: Int = 0,
    val inviterDiscount: Int = 0,
    val invited: Int = 0,
    val earned: Int = 0,
)

// ---------- แจ้งปัญหาออเดอร์ ----------
object ProblemKinds {
    val all = listOf(
        "missing" to "ได้ของไม่ครบ",
        "wrong" to "ได้ผิดเมนู",
        "quality" to "อาหารมีปัญหา",
        "unconfirmed" to "จ่ายแล้ว แต่ร้านยังไม่ยืนยัน",
        "no_refund" to "ร้านยกเลิก แต่ยังไม่ได้เงินคืน",
        "other" to "อื่น ๆ",
    )
    fun label(k: String) = all.firstOrNull { it.first == k }?.second ?: k
}
@Serializable data class ProblemCreated(val ok: Boolean = true, val id: String? = null)
@Serializable
data class Problem(
    val id: String, val orderId: String = "", val code: String = "", val shopName: String = "",
    val kind: String = "other",
    /** open · shop_replied · escalated · closed */
    val status: String = "open",
    val createdAt: Long = 0, val escalateAt: Long? = null,
)
@Serializable data class ProblemsResponse(val problems: List<Problem> = emptyList())

// ---------- ตั้งค่าแจ้งเตือน ----------
@Serializable
data class NotifyPrefs(
    val orderStatus: Boolean = true,
    val chat: Boolean = true,
    val spinDaily: Boolean = false,
    val reviewReminder: Boolean = true,
    val favoriteOpen: Boolean = false,
    val promo: Boolean = false,
) {
    val onCount: Int get() = listOf(orderStatus, chat, spinDaily, reviewReminder, favoriteOpen, promo).count { it }
    fun toMap(): Map<String, Any?> = mapOf(
        "orderStatus" to orderStatus, "chat" to chat, "spinDaily" to spinDaily,
        "reviewReminder" to reviewReminder, "favoriteOpen" to favoriteOpen, "promo" to promo,
    )
}

// ---------- เมนูโปรด ----------
@Serializable
data class FavoriteItem(val id: String, val name: String, val price: Int = 0, val shopId: String = "", val shopName: String = "", val imageUrl: String? = null)
@Serializable data class FavoriteDetails(val shops: List<ShopSummary> = emptyList(), val items: List<FavoriteItem> = emptyList())
