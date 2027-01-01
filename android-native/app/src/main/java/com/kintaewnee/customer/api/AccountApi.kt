package com.kintaewnee.customer.api

import kotlinx.serialization.Serializable

/**
 * API ของหน้าบัญชีใหม่ (แถว "บัญชี · ใหม่" ในแคนวาส iOS)
 * รูปข้อมูลตาม docs/APP-API.md หัวข้อ "หน้าบัญชีใหม่ ชวนเพื่อน แจ้งปัญหา" (migration 0039)
 * เงินเป็นสตางค์ · เวลาเป็นวินาที · ตัวเนื้อที่ส่งไปใช้ชื่อฟิลด์ตามเซิร์ฟเวอร์ (snake_case)
 * ถ้าเซิร์ฟเวอร์ยังไม่มี endpoint (404) หน้าจะแสดงว่ายังไม่เปิด แทนที่จะพัง
 */

/** PUT/PATCH แบบมีเนื้อ (Api.put เดิมส่ง {} อย่างเดียว) */
suspend fun Api.putJson(path: String, body: Map<String, Any?>) { send(path, "PUT", toJson(body).toString()) }
suspend fun Api.patchJson(path: String, body: Map<String, Any?>) { send(path, "PATCH", toJson(body).toString()) }

/** ยังไม่มีบนเซิร์ฟเวอร์ (หลังบ้านยังไม่ขึ้น) */
val Throwable.notReady: Boolean get() = this is ApiError && (status == 404 || status == 501)

// ---------- สรุปการกิน: GET /account/summary?month=YYYY-MM ----------
@Serializable
data class EatSummary(
    val month: String,
    val orders: Int = 0,
    val spent: Int = 0,
    val avg: Int = 0,
    val prevSpent: Int = 0,
    /** ยอดต่อสัปดาห์ (สัปดาห์ละ 7 วันนับจากวันที่ 1) */
    val weekly: List<Int> = emptyList(),
    val topShops: List<TopShop> = emptyList(),
    val topMenu: TopMenu? = null,
    /** ชั่วโมงที่สั่งบ่อย 0–23 */
    val usualHour: Int? = null,
) {
    @Serializable data class TopShop(val id: String = "", val name: String, val orders: Int = 0, val spent: Int = 0)
    @Serializable data class TopMenu(val name: String, val qty: Int = 0)
}

// ---------- ที่อยู่: ปักหมุด lat/lng ทุกที่ · สูงสุด 10 ----------
@Serializable
data class Address(
    val id: String,
    /** ชื่อเรียกที่เจ้าของเห็นคนเดียว เช่น บ้าน คอนโด */
    val label: String = "",
    /** ชื่อสถานที่ที่ร้านเห็น · null = แถวเดิม ใช้ label */
    val place: String? = null,
    val note: String? = null,
    val lat: Double = 0.0,
    val lng: Double = 0.0,
    val isDefault: Boolean = false,
    val createdAt: Long = 0,
) {
    val placeName: String get() = place?.takeIf { it.isNotEmpty() } ?: label
    val nick: String get() = if (placeName == label) "" else label

    /** ข้อความที่ส่งให้ร้าน ไม่มีชื่อเรียกส่วนตัว (savedNote ใน shared/drop-note.ts) */
    val shopNote: String get() = listOf(placeName, note.orEmpty()).filter { it.isNotBlank() }.joinToString(" · ")

    companion object {
        /** ค่าที่บันทึก: ไม่ตั้งชื่อเรียก = ใช้ชื่อสถานที่ (เหมือน savedBody ใน shared/drop-note.ts) */
        fun names(nick: String, place: String): Map<String, Any?> = mapOf("label" to nick.trim().ifEmpty { place.trim() }.take(40), "place" to place.trim())
    }
}
@Serializable data class AddressesResponse(val addresses: List<Address> = emptyList(), val max: Int = 10)

// ---------- ข้อมูลการกิน: GET|PUT /account/diet → { diet } ----------
@Serializable
data class Diet(
    val allergies: List<String> = emptyList(),
    /** none · mild · normal · hot · null = ไม่ได้ตั้ง */
    val spice: String? = null,
    val diets: List<String> = emptyList(),
    val note: String = "",
) {
    val isEmpty: Boolean get() = allergies.isEmpty() && spice == null && diets.isEmpty() && note.isBlank()

    /** ข้อความแบบที่ร้านเห็น (เหมือน dietNote ในเซิร์ฟเวอร์) */
    fun text(): String = buildList {
        if (allergies.isNotEmpty()) add("แพ้: " + allergies.joinToString(", "))
        spiceLabel(spice)?.let { add(it) }
        if (diets.isNotEmpty()) add(diets.joinToString(", "))
        if (note.isNotBlank()) add(note.trim())
    }.joinToString(" · ")

    fun toMap(): Map<String, Any?> = mapOf("allergies" to allergies, "spice" to spice, "diets" to diets, "note" to note)

    companion object {
        val allergyChoices = listOf("ถั่วลิสง", "อาหารทะเล", "นมวัว", "ไข่", "แป้งสาลี")
        val spiceChoices = listOf("none" to "ไม่เผ็ด", "mild" to "เผ็ดน้อย", "normal" to "เผ็ดปกติ", "hot" to "เผ็ดมาก")
        val dietChoices = listOf("มังสวิรัติ", "เจ", "ไม่ทานหมู", "ไม่ใส่ผักชี")
        fun spiceLabel(s: String?) = spiceChoices.firstOrNull { it.first == s }?.second
    }
}
@Serializable data class DietResponse(val diet: Diet = Diet())

// ---------- รีวิวของฉัน ----------
@Serializable
data class MyReviews(val pending: List<Pending> = emptyList(), val written: List<Written> = emptyList(), val shownAs: String? = null) {
    @Serializable data class Pending(
        val orderId: String, val code: String = "", val shopId: String = "", val shopName: String = "",
        val completedAt: Long = 0, val items: String? = null,
    )
    @Serializable data class Written(
        val orderId: String, val shopId: String = "", val shopName: String = "", val items: String? = null,
        val rating: Int = 0, val body: String? = null, val tags: List<String>? = null, val reply: String? = null, val teamReply: String? = null, val repliedAt: Long? = null,
        val createdAt: Long = 0, val editedAt: Long? = null,
        /** แก้/ลบได้ภายใน 7 วันหลังรีวิว */
        val editable: Boolean = false,
    )
}

// ---------- โค้ดส่วนลดของฉัน ----------
@Serializable
data class MyCode(
    val id: String,
    val code: String,
    /** invite · platform · shop */
    val source: String = "shop",
    val shopId: String? = null,
    val shopName: String? = null,
    /** ข้อความส่วนลดที่เซิร์ฟเวอร์เขียนให้ เช่น "ลด 20฿ เมื่อครบ 100฿ · ใช้ได้ทุกร้าน" */
    val description: String = "",
    /** ยอดลดแยกช่อง (หลังบ้าน #79) · ไม่มี = API เก่า ใช้ description แทน */
    val discount: CodeDiscount? = null,
    val expiresAt: Long? = null,
    /** available · used · expired */
    val state: String = "available",
)

/** baht: value = สตางค์ · percent: value = 1..100, maxDiscount = ลดสูงสุด (สตางค์) */
@Serializable
data class CodeDiscount(
    val kind: String = "baht",
    val value: Int = 0,
    val minOrder: Int = 0,
    val maxDiscount: Int? = null,
)
@Serializable data class MyCodes(val codes: List<MyCode> = emptyList())

// ---------- ชวนเพื่อน ----------
@Serializable
data class Invite(
    /** แอดมินปิด หรืองบเดือนนี้หมด = false → ซ่อนการ์ดชวนเพื่อน */
    val enabled: Boolean = false,
    val code: String = "",
    /** ส่วนลดที่เพื่อนได้ (สตางค์) */
    val friendAmount: Int = 0,
    /** รางวัลที่เราได้เมื่อเพื่อนรับอาหารแล้ว (สตางค์) */
    val rewardAmount: Int = 0,
    val minOrder: Int = 0,
    /** โค้ดรางวัลใช้ได้กี่วัน */
    val rewardDays: Int = 0,
    val invitedCount: Int = 0,
    val invited: List<Friend> = emptyList(),
) {
    /** state: ordered = สั่งแล้วรอรับ · completed = สำเร็จ ได้รางวัลแล้ว */
    @Serializable data class Friend(val name: String = "เพื่อน", val state: String = "ordered", val at: Long = 0)
    val completed: Int get() = invited.count { it.state == "completed" }
}

// ---------- แจ้งปัญหาออเดอร์ ----------
object ProblemKinds {
    /** ตรงกับ shared/problems.ts */
    val all = listOf(
        "missing" to "ได้ของไม่ครบ",
        "wrong" to "ได้ผิดเมนู",
        "food" to "อาหารมีปัญหา",
        "not_confirmed" to "จ่ายแล้วแต่ร้านยังไม่ยืนยัน",
        "no_refund" to "ร้านยกเลิกแต่ยังไม่ได้เงินคืน",
        "other" to "อื่น ๆ",
    )
    fun label(k: String) = all.firstOrNull { it.first == k }?.second ?: k
    const val WINDOW_DAYS = 7
    const val MAX_PHOTOS = 4
}
@Serializable data class ProblemCreated(val id: String? = null)
@Serializable
data class Problem(
    val id: String,
    val orderId: String = "",
    val code: String = "",
    val shopName: String = "",
    val category: String = "other",
    val categoryText: String? = null,
    val body: String = "",
    /** open = รอร้าน · escalated = ร้านเงียบเกิน 24 ชม. รอทีมงาน · following = ทีมงานกำลังตาม · closed */
    val status: String = "open",
    val createdAt: Long = 0,
    val shopRepliedAt: Long? = null,
    val escalatedAt: Long? = null,
    val closedAt: Long? = null,
) {
    val title: String get() = categoryText ?: ProblemKinds.label(category)
    val statusText: String get() = when {
        status == "closed" -> "ปิดเรื่องแล้ว"
        status == "following" -> "ทีมงานกำลังตามร้าน"
        status == "escalated" -> "ส่งต่อทีมงานแล้ว"
        shopRepliedAt != null -> "ร้านตอบในแชทแล้ว"
        else -> "รอร้านตอบในแชท"
    }
}
@Serializable data class ProblemsResponse(val problems: List<Problem> = emptyList())

// ---------- ตั้งค่าแจ้งเตือน: GET|PUT /account/notify-prefs → { prefs } ----------
@Serializable
data class NotifyPrefs(
    val order: Boolean = true,
    val chat: Boolean = true,
    val dailySpin: Boolean = true,
    val review: Boolean = true,
    val favOpen: Boolean = true,
    val promo: Boolean = true,
) {
    val onCount: Int get() = listOf(order, chat, dailySpin, review, favOpen, promo).count { it }
    fun toMap(): Map<String, Any?> = mapOf(
        "order" to order, "chat" to chat, "daily_spin" to dailySpin,
        "review" to review, "fav_open" to favOpen, "promo" to promo,
    )
}
@Serializable data class NotifyPrefsResponse(val prefs: NotifyPrefs = NotifyPrefs())

// ---------- ร้านและเมนูโปรด: GET /account/favorites ----------
@Serializable
data class FavoriteShop(val id: String, val name: String, val imageUrl: String? = null, val rating: Double? = null)
@Serializable
data class FavoriteMenu(
    val id: String, val name: String, val price: Int = 0, val available: Boolean = true,
    val imageUrl: String? = null, val shopId: String = "", val shopName: String = "",
)
@Serializable data class AccountFavorites(val shops: List<FavoriteShop> = emptyList(), val menus: List<FavoriteMenu> = emptyList())
