package com.kintaewnee.customer.api

import com.kintaewnee.customer.ui.baht
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlin.math.max
import kotlin.math.roundToInt

// รูปแบบข้อมูลตาม API ของเว็บ (เหมือน ios/KinTaewNee/API/Models.swift)
// ชื่อ snake_case แปลงเป็น camelCase อัตโนมัติ (Json namingStrategy) · เงินเป็นสตางค์ · เวลาเป็น Unix วินาที

@Serializable
data class Methods(val pickup: Boolean = false, val delivery: Boolean = false, val dinein: Boolean = false) {
    fun has(m: String) = when (m) {
        "pickup" -> pickup
        "delivery" -> delivery
        "dinein" -> dinein
        else -> true
    }
}

@Serializable
data class DeliveryConfig(val minOrder: Int? = null, val feeTiers: List<Tier>? = null, val rules: List<Rule>? = null) {
    @Serializable data class Tier(val upToKm: Double, val fee: Int)
    @Serializable data class Rule(val type: String, val minSubtotal: Int? = null, val discount: Int? = null)

    /** "ส่ง 10฿ ใน 1 กม. · 20฿ ถึง 3 กม. · ส่งฟรีเมื่อซื้อครบ 200฿" */
    val text: String get() = if (fees.isEmpty()) "" else (listOf("ส่ง $fees") + offers.map { (a, b) -> a + b }).joinToString(" · ")

    /** ค่าส่งตามระยะ "10฿ ใน 1 กม. · 15฿ ถึง 3 กม." */
    val fees: String
        get() = feeTiers.orEmpty().sortedBy { it.upToKm }.mapIndexed { i, x -> "${baht(x.fee)} ${if (i == 0) "ใน" else "ถึง"} ${km(x.upToKm)} กม." }.joinToString(" · ")

    /** ส่วนลดค่าส่งที่ร้านตั้ง: "ส่งฟรี" → "เมื่อซื้อครบ 100฿" */
    val offers: List<Pair<String, String>>
        get() = rules.orEmpty().mapNotNull { r ->
            when {
                r.minSubtotal == null -> null
                r.type == "free_over" -> "ส่งฟรี" to "เมื่อซื้อครบ ${baht(r.minSubtotal)}"
                r.type == "discount_over" && r.discount != null -> "ลดค่าส่ง" to " ${baht(r.discount)} เมื่อซื้อครบ ${baht(r.minSubtotal)}"
                else -> null
            }
        }

    /** หัวหน้าร้าน: "ส่งเริ่ม 10฿" กับ "ครบ 100฿ ส่งฟรี" */
    val short: Pair<String, String>?
        get() {
            val tiers = feeTiers.orEmpty()
            val fee = tiers.minByOrNull { it.upToKm }?.fee ?: return null
            val deal = rules.orEmpty().filter { it.minSubtotal != null }.sortedBy { it.minSubtotal }.joinToString(" · ") { r ->
                if (r.type == "free_over") "ครบ ${baht(r.minSubtotal!!)} ส่งฟรี" else if (r.discount != null) "ครบ ${baht(r.minSubtotal!!)} ลดค่าส่ง ${baht(r.discount)}" else ""
            }.trim(' ', '·')
            return (if (fee == 0) "ส่งฟรี" else if (tiers.size > 1) "ส่งเริ่ม ${baht(fee)}" else "ค่าส่ง ${baht(fee)}") to deal
        }

    private fun km(v: Double) = if (v == Math.rint(v)) v.toInt().toString() else v.toString()
}

/** ไม่บอกเวลาคาดการณ์ บอกแค่จำนวนคิวจริง (เจ้าของตัดสิน 26 ธ.ค. 2569) · เหมือน src/lib/queue-text.ts */
object Queue {
    /** คิวของร้านก่อนสั่ง */
    fun text(n: Int): String = if (n > 0) "รอ $n คิว" else "ไม่มีคิว"
}

@Serializable
data class ShopSummary(
    val id: String,
    val imageUrl: String? = null,
    val name: String,
    val cuisine: String? = null,
    val lat: Double? = null,
    val lng: Double? = null,
    val description: String = "",
    val isOpen: Boolean = false,
    val sponsored: Boolean? = null,
    val methods: Methods = Methods(),
    val delivery: DeliveryConfig? = null,
    val prepMinutes: Int = 10,
    val rating: Double? = null,
    val ratingCount: Int? = null,
    val queueCount: Int = 0,
    val queueMinutes: Double = 0.0,
    /** หมวดในหน้าแรก (ร้านหนึ่งอยู่ได้หลายหมวด) · null = เซิร์ฟเวอร์รุ่นก่อน ใช้ cuisine */
    val groups: List<String>? = null,
    /** เมนูขายดีที่ยังสั่งได้ ไม่เกิน 3 อย่าง (การ์ดร้านหน้าแรกบนมือถือ) · ว่างหรือ null = ไม่มีแถว */
    val topItems: List<TopItem>? = null,
) {
    @Serializable data class TopItem(val id: String, val name: String, val price: Int = 0, val imageUrl: String? = null)

    val kinds: List<String> get() = groups ?: listOfNotNull(cuisine)
    val queueText: String get() = Queue.text(queueCount)
}

@Serializable data class ShopsResponse(val shops: List<ShopSummary> = emptyList())

/** weight = น้ำหนักสุ่มลำดับ (Token ต่อวัน หรืองบต่อวันที่ปรับตามจังหวะ) · newShop = ร้านใหม่ได้น้ำหนักเพิ่ม */
@Serializable data class Banner(val id: String, val shopId: String, val shopName: String, val imageUrl: String, val weight: Double = 1.0, val newShop: Boolean? = null)
@Serializable data class BannersResponse(val banners: List<Banner> = emptyList())

/** ผลค้นหา: ร้านเรียงแล้ว พร้อมเมนูที่ตรงในแต่ละร้าน · suggest = คำแนะนำระหว่างพิมพ์ (q ว่าง = หมวดที่มีร้านขาย) */
@Serializable
data class SearchResponse(
    val query: SearchQuery = SearchQuery(),
    val results: List<FoundShop> = emptyList(),
    val similar: List<SimilarShop> = emptyList(),
    val suggest: List<FoodSuggestion> = emptyList(),
)
@Serializable data class SearchQuery(val text: String = "", val fixed: Boolean = false)
@Serializable data class SimilarShop(val shopId: String)
@Serializable data class FoundShop(val shopId: String, val count: Int = 0, val items: List<FoundMenu> = emptyList())
@Serializable data class FoundMenu(val id: String, val name: String, val price: Int, val imageUrl: String? = null, val available: Boolean = true)
/** kind = dish เมนูกลาง · group หมวด · shop ชื่อร้าน */
@Serializable data class FoodSuggestion(val text: String, val kind: String = "", val shopId: String? = null, val shops: Int = 0)

@Serializable data class OptChoice(val id: String, val name: String, val price: Int = 0, val soldOut: Boolean? = null)

@Serializable data class OptGroup(val id: String, val name: String, val min: Int = 0, val max: Int = 1, val choices: List<OptChoice> = emptyList())

@Serializable
data class MenuItem(
    val id: String,
    val categoryId: String? = null,
    val name: String,
    val description: String? = null,
    val price: Int,
    val available: Int = 1,
    val imageUrl: String? = null,
    val options: List<OptGroup>? = null,
) {
    val isAvailable: Boolean get() = available != 0
    val hasOptions: Boolean get() = !options.isNullOrEmpty()
}

@Serializable data class PublicPromo(val id: String, val name: String, val text: String? = null, val available: Boolean? = null)

@Serializable data class Deal(val kind: String, val saving: Int, val name: String? = null)

@Serializable
data class ShopDetail(
    val shop: Shop,
    val categories: List<Category> = emptyList(),
    val items: List<MenuItem> = emptyList(),
    val promos: List<PublicPromo>? = null,
    val deals: Map<String, Deal>? = null,
) {
    @Serializable
    data class Shop(
        val id: String,
        val imageUrl: String? = null,
        val name: String,
        val description: String = "",
        val lat: Double? = null,
        val lng: Double? = null,
        val cuisine: String? = null,
        val isOpen: Boolean = false,
        val methods: Methods = Methods(),
        val delivery: DeliveryConfig? = null,
        val prepMinutes: Int = 10,
        val rating: Double? = null,
        val ratingCount: Int? = null,
        val queueCount: Int = 0,
        val queueMinutes: Double = 0.0,
        val pickupSlots: Boolean? = null,
        val payshop: PayShop? = null,
        val hours: Hours? = null,
        val busy: Busy? = null,
        val closure: ClosureNotice? = null,
        /** หยุดแค่บางช่วงเวลาหรือบางบริการ */
        val closurePart: PartClosure? = null,
    ) {
        @Serializable data class PayShop(val pickup: Boolean = false, val dinein: Boolean = false)
        /** โหมดยุ่ง: นาทีที่บวก (รวมใน prepMinutes แล้ว) · พักการส่งถึงเมื่อไร */
        @Serializable data class Busy(val extraMin: Int = 0, val deliveryPausedUntil: Long? = null, val deliveryOffered: Boolean = false)

        fun payshopAllowed(method: String): Boolean {
            val p = payshop ?: return false
            return when (method) {
                "pickup" -> p.pickup
                "dinein" -> p.dinein
                else -> false
            }
        }
    }

    @Serializable data class Category(val id: String, val name: String)
}

@Serializable
data class Quote(
    val subtotal: Int = 0,
    val deliveryFee: Int = 0,
    val discount: Int = 0,
    val discountCode: String? = null,
    val discountError: String? = null,
    val total: Int = 0,
    val distanceM: Double? = null,
    val promoDiscount: Int? = null,
    val promos: List<Applied>? = null,
    val freeDelivery: Boolean? = null,
) {
    @Serializable data class Applied(val id: String, val name: String, val amount: Int)
}

@Serializable
data class PublicCode(
    val code: String,
    val description: String = "",
    val audience: String = "",
    val endsAt: Long? = null,
    val left: Int? = null,
) {
    val id: String get() = code
}
@Serializable data class CodesResponse(val codes: List<PublicCode> = emptyList())

@Serializable data class CreatedOrder(val id: String)

/** หมายเหตุที่ร้านใส่ในออเดอร์จากแชท (docs/CHAT-UI.md ข้อ 11) · แสดงต่อจากหมายเหตุที่ลูกค้าเขียนตอนสั่ง */
@Serializable data class ShopNote(val id: String, val body: String)
interface Noted {
    val note: String?
    val shopNotes: List<ShopNote>?
    /** หมายเหตุทั้งหมดเป็นบรรทัดเดียว · null = ไม่มี */
    val noted: String? get() = listOfNotNull(note?.ifBlank { null }, shopNotes.oneLine).joinToString(" · ").ifEmpty { null }
}
/** หมายเหตุของทั้งออเดอร์ · null = ไม่มี */
val List<ShopNote>?.oneLine: String? get() = orEmpty().joinToString(" · ") { it.body }.ifEmpty { null }

@Serializable
data class OrderDetail(
    val order: Order,
    val queue: QueueInfo? = null,
    val live: Live? = null,
    val items: List<Item> = emptyList(),
    val chatUnread: Int? = null,
    /** ส่วนเพิ่มจากคำขอเพิ่มเมนูที่ร้านรับแล้ว */
    val extrasTotal: Int? = null,
    /** หมายเหตุทั้งออเดอร์ที่ร้านใส่จากแชท */
    val shopNotes: List<ShopNote>? = null,
    val shop: ShopInfo,
    val promptpayHint: String? = null,
    /** เรื่องคืนเงิน (ร้านปฏิเสธ/ยกเลิกหลังจ่าย) */
    val refund: Refund? = null,
    /** กินที่ร้าน: ทุกรอบของโต๊ะนี้ */
    val rounds: List<Round>? = null,
    /** ใบเสร็จ (หลังบ้านคิดยอดให้ ใช้ชุดเดียวกับเว็บ) · null = ร้านยังไม่ยืนยันเงิน หรือไม่เคยได้รับเงิน */
    val receipt: OrderReceipt? = null,
    /** คลังออเดอร์เก่าเปิดไม่ได้ชั่วคราว: ยังบอกยอดส่วนเพิ่มไม่ได้ */
    val receiptDown: Boolean? = null,
) {
    @Serializable
    data class Order(
        val id: String,
        val code: String,
        val method: String,
        val status: String,
        val subtotal: Int? = null,
        val deliveryFee: Int? = null,
        val total: Int,
        val discount: Int? = null,
        val discountCode: String? = null,
        val promoDiscount: Int? = null,
        val promoText: String? = null,
        val payMethod: String = "promptpay",
        val paidClaimedAt: Long? = null,
        val deliveryNote: String? = null,
        val deliveryLat: Double? = null,
        val deliveryLng: Double? = null,
        val distanceM: Double? = null,
        val tableLabel: String? = null,
        val pickupCode: String? = null,
        val qrExpiresAt: Long? = null,
        val qrActive: Boolean? = null,
        val hasSlip: Boolean? = null,
        val rejectReason: String? = null,
        val cancelReason: String? = null,
        val createdAt: Long,
        val paidAt: Long? = null,
        val pickupAt: Long? = null,
        val tableSession: String? = null,
        val slipCheck: SlipCheck? = null,
        val queueNo: Int? = null,
        /** เวลาที่แนบสลิป และเวลาที่อาหารพร้อม/ออกไปส่ง */
        val slipUploadedAt: Long? = null,
        val readyAt: Long? = null,
        /** คนส่งถึงจุดส่งแล้ว เรียกให้ออกมารับ */
        val arrivedAt: Long? = null,
        /** รูปตอนส่งถึง (รหัสข้อความรูปในแชท) */
        val deliveredPhoto: String? = null,
    ) {
        /** ยอด 0 บาท: ไม่ต้องจ่าย ไม่มีสลิป */
        val free: Boolean get() = total == 0
    }

    @Serializable data class SlipCheck(val autoPassed: Boolean? = null, val amountRead: Int? = null, val amountMatch: Boolean? = null, val rest: Rest? = null) {
        /** โอนขาด: จ่ายเฉพาะส่วนที่เหลือได้ */
        @Serializable data class Rest(val paid: Int = 0, val due: Int = 0, val sent: Boolean? = null, val done: Boolean? = null)
    }

    @Serializable data class QueueInfo(
        val no: Int? = null, val ahead: Int? = null, val waitMin: Int? = null, val calling: Int? = null, val slipWaitMin: Int? = null,
    ) {
        /** "ก่อนหน้าคุณอีก 2 คิว" หรือ "คิวถัดไปคือคุณ" */
        val aheadText: String get() = if ((ahead ?: 0) > 0) "ก่อนหน้าคุณอีก $ahead คิว" else "คิวถัดไปคือคุณ"
    }

    /** ออเดอร์อยู่ขั้นไหน สำหรับแจ้งเตือนสดและวิดเจ็ต (shared/live.ts) */
    @Serializable
    data class Live(
        /** pay · payshop · slip · waiting · answer · cooking · next · ready · out · here · done · cancelled (คำที่ไม่รู้จัก = โชว์แบบกลาง ๆ) */
        val phase: String = "",
        /** คิวก่อนหน้า · รหัสรับ · เวลาที่ออกจากร้าน · รอร้านรับมากี่นาที */
        val ahead: Int? = null,
        val pin: String? = null,
        val left: Long? = null,
        val waited: Int? = null,
        /** QR ใช้ได้ถึงเมื่อไหร่ (เฉพาะ pay) */
        val until: Long? = null,
        /** ยอดที่ต้องจ่าย สตางค์ (เฉพาะก่อนจ่าย) */
        val total: Int? = null,
        /** QR หมดอายุแล้วขอใหม่ได้ */
        val renew: Boolean? = null,
    )

    @Serializable
    data class Refund(
        val id: String,
        val amount: Int,
        val reason: String = "",
        /** awaiting_info · awaiting_transfer · sent · done · disputed */
        val status: String,
        val channel: String? = null,
        val accountHint: String? = null,
        val hasSlip: Boolean? = null,
        val deadlineAt: Long? = null,
    )

    @Serializable data class Round(val id: String, val code: String, val status: String, val total: Int, val createdAt: Long = 0)

    @Serializable
    data class Item(
        val id: String,
        val menuItemId: String = "",
        val name: String,
        val price: Int,
        val qty: Int,
        val optionsText: String? = null,
        override val note: String? = null,
        val choices: List<String>? = null,
        override val shopNotes: List<ShopNote>? = null,
    ) : Noted

    @Serializable
    data class ShopInfo(
        val id: String,
        val name: String,
        val phone: String? = null,
        val promptpayName: String? = null,
        val lat: Double? = null,
        val lng: Double? = null,
    )

    val isTerminal: Boolean get() = order.status in setOf("completed", "cancelled", "rejected")
    /** หน้าออเดอร์หยุดโหลดใหม่เมื่อจบแล้วและไม่มีเรื่องคืนเงินค้าง */
    val isSettled: Boolean get() = isTerminal && (refund == null || refund.status == "done")
}

/** บัญชีรับเงินคืนที่บันทึกไว้ (API ส่งแค่เลขแบบปิดบางส่วน) */
@Serializable data class RestQr(val payload: String, val amount: Int = 0, val promptpayName: String? = null)
@Serializable data class SavedRefundAccount(val channel: String, val bank: String? = null, val accountName: String = "", val accountHint: String? = null, val updatedAt: Long = 0)
@Serializable data class SavedRefundResponse(val saved: SavedRefundAccount? = null)
@Serializable data class DisputeResponse(val dispute: Dispute? = null) {
    @Serializable data class Dispute(val kind: String = "", val slipShared: Boolean = false, val canShare: Boolean = false)
}

@Serializable
data class OrderRow(
    val id: String,
    val code: String,
    val status: String,
    val method: String,
    val total: Int,
    val shopName: String,
    val createdAt: Long,
    val pickupCode: String? = null,
    val itemCount: Int? = null,
    val itemSummary: String? = null,
    val shopId: String? = null,
    val queueNo: Int? = null,
    /** awaiting_info · awaiting_transfer · sent · done · disputed */
    val refundStatus: String? = null,
)
@Serializable data class OrdersResponse(val orders: List<OrderRow> = emptyList())

/** ข้อความเดิมแบบย่อที่ถูกตอบ · gone = ลบ (deleted) หรือยกเลิก (unsent) ไปแล้ว */
@Serializable
data class ChatQuote(
    val id: String, val body: String = "", val kind: String = "text", val mine: Boolean = false, val gone: String? = null,
    val by: ChatMessage.By? = null, val authorName: String? = null, val sticker: String? = null,
) {
    val text: String
        get() = when {
            gone == "deleted" -> "ข้อความเดิมถูกลบแล้ว"
            gone != null || kind == "unsent" -> "ข้อความเดิมถูกยกเลิก"
            kind == "image" -> "รูปภาพ"
            else -> body
        }
}

@Serializable
data class ChatMessage(
    val id: String,
    val body: String = "",
    val createdAt: Long,
    val mine: Boolean = false,
    /** text · image (รูป) · order (ส่งออเดอร์) · arrived (ถึงร้านแล้ว) · pickup (จุดรับของ) · extra (ขอเพิ่มเมนู) · extra_update (สถานะคำขอ) · swap (ร้านเสนอเมนูแทน) · problem (แจ้งปัญหา) · charge (ร้านขอเก็บเงินเพิ่ม) */
    val kind: String? = null,
    val meta: Meta? = null,
    val by: By? = null,
    /** ข้อความเดิมที่ตอบ */
    val reply: ChatQuote? = null,
    /** เรายกเลิกข้อความนี้ได้ถึงเวลานี้ · null = ไม่ได้ */
    val unsendUntil: Long? = null,
    /** รหัสสติกเกอร์ (kind = sticker) */
    val sticker: String? = null,
) {
    val quote: ChatQuote get() = ChatQuote(id, body, kind ?: "text", mine, by = by, sticker = sticker)

    /** ใครในร้านเป็นคนส่ง (ไม่บอกชื่อ) · role = owner front courier */
    @Serializable data class By(val role: String = "")

    /** ชื่อฝั่งร้านใต้ข้อความ */
    val who: String get() = if (by?.role == "courier") "คนส่ง" else "ร้าน"

    /** ข้อมูลการ์ดในแชท (ใช้เฉพาะช่องที่การ์ดแต่ละแบบมี) */
    @Serializable
    data class Meta(
        val orderId: String? = null,
        val code: String? = null,
        val status: String? = null,
        val method: String? = null,
        val total: Int? = null,
        val pickupCode: String? = null,
        val items: List<Line>? = null,
        val note: String? = null,
        val lat: Double? = null,
        val lng: Double? = null,
        val extraId: String? = null,
        /** เสนอเมนูแทน (kind swap): เมนูที่หมด → เมนูราคาเท่ากัน */
        val from: String? = null,
        val to: String? = null,
        val price: Int? = null,
        val qty: Int? = null,
        /** รูปในแชท (kind image): ชื่อไฟล์ในเซิร์ฟเวอร์ · ดูรูปผ่าน /orders/:id/messages/:mid/photo */
        val photo: String? = null,
        /** ขนาดรูป (รูปเก่าไม่มี) */
        val w: Int? = null,
        val h: Int? = null,
        /** แจ้งปัญหา (kind problem): เรื่อง และร้านตอบแล้วหรือยัง */
        val title: String? = null,
        val replied: Boolean? = null,
    ) {
        @Serializable data class Line(val name: String, val qty: Int)
    }
}

/** คำขอเพิ่มเมนูในออเดอร์เดิม หรือร้านขอเก็บเงินเพิ่ม (items ว่าง) */
@Serializable
data class OrderExtra(
    val id: String,
    val items: List<Line> = emptyList(),
    val note: String = "",
    val amount: Int = 0,
    /** pending · accepted · rejected · paid_review · paid · cancelled */
    val status: String,
    val hasSlip: Boolean = false,
    val createdAt: Long = 0,
    /** ปิดเพราะออเดอร์จบก่อนตกลงกัน */
    val ended: Boolean? = null,
    /** ออเดอร์จบแล้ว แต่ยังแนบสลิปของที่โอนไปแล้วได้ */
    val canSlip: Boolean? = null,
    val updatedAt: Long? = null,
) {
    @Serializable data class Line(val itemId: String, val name: String, val qty: Int, val price: Int)
}

@Serializable
data class ChatResponse(
    val messages: List<ChatMessage> = emptyList(),
    val open: Boolean = false,
    val closesNote: String? = null,
    /** ลูกค้าบล็อกร้านนี้ไว้ (ร้านส่งข้อความหาไม่ได้) */
    val blocked: Boolean? = null,
    val extras: List<OrderExtra>? = null,
    val order: OrderInfo? = null,
    /** ร้านเปิดดูแชทล่าสุด (ข้อความเราก่อนเวลานี้ = อ่านแล้ว) */
    val peerSeenAt: Long? = null,
    /** ร้านกำลังพิมพ์ */
    val peerTyping: Boolean? = null,
    /** ปิดเสียงแจ้งเตือนแชทนี้อยู่ */
    val muted: Boolean? = null,
    /** บรรทัดสถานะออเดอร์ในแชท */
    val events: List<ChatEvent>? = null,
    /** ออเดอร์จบแล้ว: แชทลบเองเวลานี้ */
    val deletesAt: Long? = null,
    /** ข้อความด่วนตามสถานะตอนนี้ */
    val quickNow: List<String>? = null,
) {
    @Serializable
    data class OrderInfo(
        val code: String,
        val status: String,
        val method: String,
        val total: Int,
        val newTotal: Int = 0,
        val pickupCode: String? = null,
        /** การ์ดออเดอร์ที่ขึ้นเองตอนจ่าย: เวลาที่จ่าย (null = API เก่า ไม่มีการ์ด) · รายการ · คิวที่เหลือ · เหตุผลที่ยกเลิก · เรื่องคืนเงิน */
        val placedAt: Long? = null,
        val items: List<Line>? = null,
        val ahead: Int? = null,
        val reason: String? = null,
        val refund: Refund? = null,
        /** ออเดอร์จบแล้วและมีใบเสร็จ */
        val receipt: Boolean? = null,
        /** หมายเหตุทั้งออเดอร์ */
        val shopNotes: List<ShopNote>? = null,
    )
    @Serializable data class Line(val name: String, val qty: Int, override val note: String? = null, override val shopNotes: List<ShopNote>? = null) : Noted
    @Serializable data class Refund(val amount: Int, val status: String)
}

/** ออเดอร์ของฉันที่ร้านนี้ (เลือกส่งเข้าแชท) */
@Serializable
data class ShareableOrder(
    val id: String,
    val code: String,
    val status: String,
    val method: String,
    val total: Int,
    val createdAt: Long,
    val itemSummary: String? = null,
)
@Serializable data class ShareableResponse(val orders: List<ShareableOrder> = emptyList())

/** แถวในแท็บแชท (GET /chats) */
@Serializable
data class ChatRow(
    val orderId: String,
    val code: String,
    val status: String,
    val shopId: String,
    val shopName: String,
    val createdAt: Long,
    val lastBody: String? = null,
    val lastMine: Boolean = false,
    /** ข้อความล่าสุดเป็นของเราและร้านอ่านแล้ว */
    val lastRead: Boolean? = null,
    val lastAt: Long? = null,
    val unread: Int = 0,
    val open: Boolean = false,
    /** ออเดอร์จบแล้ว: เวลาที่แชทจะลบเอง (unix วินาที) · ยังเปิด = null */
    val deletesAt: Long? = null,
) {
    val id: String get() = orderId
}

/** บรรทัดสถานะออเดอร์ในแชท เช่น "ร้านรับออเดอร์แล้ว เริ่มทำอาหาร" */
@Serializable data class ChatEvent(val at: Long, val text: String, /** accepted ready out served arrived delivered completed cancelled rejected */ val key: String? = null)

/** GET /chats/unread: จำนวนแชทที่ยังไม่อ่าน (ตัวเลขบนแท็บแชท) */
@Serializable data class ChatUnreadResponse(val chats: Int = 0, /** ทีมงานตอบแล้วยังไม่อ่าน */ val team: Int = 0, /** ห้องถามก่อนสั่งที่ยังไม่อ่าน */ val asks: Int = 0, val latestAsk: Latest? = null, /** ข้อความล่าสุดที่ยังไม่อ่าน (ใช้รู้ว่ามีข้อความใหม่) */ val latest: Latest? = null) {
    @Serializable data class Latest(val at: Long = 0)
}
/** ห้องทีมงานในแท็บแชท · last = null คือยังไม่เคยคุย */
@Serializable data class TeamChatRow(val unread: Int = 0, val last: Last? = null) {
    @Serializable data class Last(val body: String, val mine: Boolean = false, val at: Long, val read: Boolean? = null)
}
@Serializable data class ChatsResponse(val chats: List<ChatRow> = emptyList(), val team: TeamChatRow? = null, val asks: List<AskRow> = emptyList())
/** ถามร้านก่อนสั่ง (ไม่มีออเดอร์) · เงียบ 3 วันลบเอง */
@Serializable data class AskRow(val shopId: String, val shopName: String, val lastAt: Long, val last: TeamChatRow.Last? = null, val unread: Int = 0, val deletesAt: Long = 0)
@Serializable data class AskMessage(val id: String, val body: String = "", val mine: Boolean = false, val auto: Boolean = false, val createdAt: Long, val kind: String? = null, val reply: ChatQuote? = null, val unsendUntil: Long? = null, val sticker: String? = null) {
    val quote: ChatQuote get() = ChatQuote(id, body, kind ?: "text", mine, sticker = sticker)
}
/** ห้องถามก่อนสั่ง (GET /shops/:id/ask) */
@Serializable data class AskResponse(val shop: Shop, val blocked: Boolean = false, val messages: List<AskMessage> = emptyList(), val peerSeenAt: Long = 0) {
    @Serializable data class Shop(val id: String, val name: String, val open: Boolean = false)
}

/** แชทกับทีมงาน (GET /team-chat) */
@Serializable data class TeamMessage(val id: String, val authorName: String? = null, val body: String, val createdAt: Long, val mine: Boolean = false, val kind: String? = null, val reply: ChatQuote? = null, val sticker: String? = null) {
    val quote: ChatQuote get() = ChatQuote(id, body, kind ?: "text", mine, authorName = authorName, sticker = sticker)
}
@Serializable data class TeamChatResponse(val messages: List<TeamMessage> = emptyList(), @SerialName("case") val kase: TeamCase? = null, val help: List<HelpTopic>? = null, val peerSeenAt: Long? = null)
/** เคสล่าสุดกับทีมงาน · ให้ดาวได้ภายใน 7 วันหลังปิด */
@Serializable data class TeamCase(val no: Int, val title: String = "", val open: Boolean = false, val canRate: Boolean = false, val stars: Int? = null, val deletesAt: Long? = null)
/** เมนูช่วยเหลือ (ข้อความมาจากเซิร์ฟเวอร์ shared/help-topics.ts) */
@Serializable data class HelpTopic(val id: String, val icon: String = "", val title: String, val answers: List<Answer> = emptyList()) {
    @Serializable data class Answer(val q: String, val steps: List<String> = emptyList(), val url: String? = null, val go: String? = null)
}

@Serializable data class BlocksResponse(
    val shopIds: List<String> = emptyList(),
    /** ร้านที่บล็อก ใหม่สุดก่อน (หลังบ้าน #75) · ไม่มี = API เก่า */
    val shops: List<BlockedShop> = emptyList(),
)
@Serializable data class BlockedShop(val id: String, val name: String = "", val imageUrl: String? = null)

@Serializable
data class AppNotification(
    val id: String,
    val kind: String = "",
    val title: String,
    val body: String = "",
    val url: String = "",
    val createdAt: Long,
    val read: Boolean = false,
)
@Serializable data class NotificationsResponse(val notifications: List<AppNotification> = emptyList(), val days: Int? = null)

@Serializable
data class SpinMenu(
    val id: String,
    val name: String,
    val price: Int,
    val imageUrl: String? = null,
    val shopId: String,
    val shopName: String,
)
@Serializable data class SpinMenuResponse(val items: List<SpinMenu> = emptyList())

@Serializable
data class Me(val user: User? = null, val needs: Needs? = null, val unread: Int? = null) {
    @Serializable
    data class User(
        val id: String,
        val email: String = "",
        val name: String = "",
        val nickname: String? = null,
        val homeNote: String? = null,
        val promoOptIn: Boolean? = null,
        val avatarUrl: String? = null,
        val role: String = "customer",
        val isDemo: Boolean? = null,
        val via: String? = null,
    )

    @Serializable data class Needs(val terms: String? = null, val shopTerms: Boolean? = null, val profile: Boolean? = null)
}

@Serializable
data class AuthConfig(val demo: Boolean? = null, val app: App? = null) {
    /** googleWebClientId: Client ID แบบ Web สำหรับ Credential Manager บน Android (เซิร์ฟเวอร์ส่งให้ ไม่ใช่ความลับ) */
    @Serializable data class App(val google: Boolean = false, val line: Boolean = false, val apple: Boolean? = null, val email: Boolean? = null, val googleWebClientId: String? = null)
}

@Serializable data class FavoritesResponse(val shopIds: List<String> = emptyList())

/** คำตอบล็อกอิน/ต่ออายุ (docs/APP-API.md) */
@Serializable data class TokenPair(val accessToken: String, val expiresIn: Int, val refreshToken: String, val refreshExpiresIn: Int? = null)

/** เวลาเปิดร้าน: นาทีนับจากเที่ยงคืนเวลาไทย · days[0] = อาทิตย์ (ตรงกับ shared/hours.ts) */
@Serializable data class Hours(val auto: Boolean = false, val days: List<List<List<Int>>> = emptyList())

/** วันหยุดร้าน (วันนี้ หรือที่จะถึงภายใน 7 วัน) วันที่ "YYYY-MM-DD" */
@Serializable data class ClosureNotice(val from: String, val to: String, val note: String? = null, val now: Boolean = false, val reopen: String = "")

/** วันหยุดบางส่วน · at = [นาทีเริ่ม, นาทีจบ] (null = ทั้งวัน) · only = บริการที่งด (null = ทุกอย่าง) */
@Serializable data class PartClosure(val from: String, val to: String, val note: String? = null, val at: List<Int>? = null, val only: List<String>? = null, val now: Boolean = false)

@Serializable data class Review(val id: String? = null, val rating: Int, val body: String? = null, val tags: List<String>? = null, val reply: String? = null, val teamReply: String? = null, val createdAt: Long = 0, val name: String = "")
@Serializable data class ReviewsResponse(val reviews: List<Review> = emptyList())

/** สั่งอีกครั้ง (/orders/again): ออเดอร์ล่าสุดที่สำเร็จ ร้านละ 1 */
@Serializable data class AgainOrder(val id: String, val total: Int = 0, val shop: AgainShop, val items: List<AgainItem> = emptyList()) {
    @Serializable data class AgainShop(val id: String, val name: String, val isOpen: Boolean = false, val prepMinutes: Int = 10, val queueMinutes: Double = 0.0, val queueCount: Int = 0)
    @Serializable data class AgainItem(val menuItemId: String = "", val name: String, val qty: Int = 1)
}
@Serializable data class AgainResponse(val orders: List<AgainOrder> = emptyList())

/** ใบเสร็จ 1 ใบ (shared/receipt.ts) · ยอดเป็นสตางค์ */
@Serializable data class OrderReceipt(
    /** paid · free (0 บาท) · refunding · refunded */
    val state: String,
    /** จ่ายจริงทั้งหมด รวมส่วนเพิ่มในแชท · orderPaid = เฉพาะออเดอร์ */
    val paid: Int,
    val orderPaid: Int = 0,
    val extras: List<Line> = emptyList(),
    val paidAt: Long,
    /** น้อยกว่า paid = คืนบางส่วน */
    val refundAmount: Int? = null,
    val refundedAt: Long? = null,
    /** shop · customer · null = ไม่ได้ยกเลิก */
    val cancelledBy: String? = null,
    val reason: String? = null,
) {
    @Serializable data class Line(val name: String, val qty: Int = 1, val price: Int = 0)
}

/** ใบเสร็จรายเดือน (/orders/history?month=YYYY-MM) */
@Serializable data class PaymentsHistory(
    val month: String,
    val months: List<String> = emptyList(),
    val orders: List<Row> = emptyList(),
    val paid: Int = 0,
    val refunded: Int = 0,
    val spent: Int = 0,
    /** คลังออเดอร์เก่าเปิดไม่ได้ชั่วคราว: ใบเก่าและยอดยังไม่ครบ */
    val partial: Boolean? = null,
) {
    @Serializable data class Row(
        val id: String, val code: String, val status: String, val total: Int, val createdAt: Long,
        val paidAt: Long? = null, val shopName: String = "", val refundStatus: String? = null, val refundAmount: Int? = null,
        /** เวลาที่จ่าย ยอดที่จ่ายจริง และสถานะใบเสร็จ (null = ยังไม่มีใบเสร็จ) */
        val payAt: Long? = null, val paidTotal: Int? = null, val receiptState: String? = null,
    )
}

/** /account/delete-check: ok = ลบได้ · block.error = เหตุผลที่ยังลบไม่ได้ */
@Serializable data class DeleteCheck(val ok: Boolean = true, val block: Block? = null) {
    @Serializable data class Block(val code: String = "", val error: String = "")
}

/** ช่วงนัดรับ (/shops/:id/slots): at = เวลา (วินาที) · left = เหลือกี่ที่ */
@Serializable data class PickupSlot(val at: Long, val left: Int = 0)
@Serializable data class SlotsResponse(val slots: List<PickupSlot> = emptyList())
