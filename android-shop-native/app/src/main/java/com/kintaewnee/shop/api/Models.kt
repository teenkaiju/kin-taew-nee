package com.kintaewnee.shop.api

import com.kintaewnee.shop.ui.BKK
import com.kintaewnee.shop.ui.Labels
import com.kintaewnee.shop.ui.baht
import com.kintaewnee.shop.ui.components.Tone
import com.kintaewnee.shop.ui.hhmm
import com.kintaewnee.shop.ui.waitText
import kotlinx.serialization.KSerializer
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.descriptors.PrimitiveKind
import kotlinx.serialization.descriptors.PrimitiveSerialDescriptor
import kotlinx.serialization.encoding.Decoder
import kotlinx.serialization.encoding.Encoder
import kotlinx.serialization.json.JsonDecoder
import kotlinx.serialization.json.JsonPrimitive

// รูปแบบข้อมูลตาม API ของเว็บร้าน (เหมือน ios-shop/KinTaewNeeShop/API/Models.swift)
// snake_case แปลงเป็น camelCase อัตโนมัติ · เงินเป็นสตางค์ · เวลาเป็น Unix วินาที

/** ค่าเปิด/ปิดจาก API มาได้ทั้ง 0/1 และ true/false */
object FlagSerializer : KSerializer<Boolean> {
    override val descriptor = PrimitiveSerialDescriptor("Flag", PrimitiveKind.STRING)
    override fun serialize(encoder: Encoder, value: Boolean) = encoder.encodeBoolean(value)
    override fun deserialize(decoder: Decoder): Boolean {
        val v = ((decoder as? JsonDecoder)?.decodeJsonElement() as? JsonPrimitive)?.content ?: return false
        return v == "true" || (v != "false" && v != "null" && (v.toDoubleOrNull() ?: 0.0) != 0.0)
    }
}
typealias Flag = @Serializable(with = FlagSerializer::class) Boolean

@Serializable data class TokenPair(val accessToken: String, val refreshToken: String, val expiresIn: Int = 3600)
@Serializable data class AuthConfig(val demo: Boolean? = null, val app: App? = null) {
    @Serializable data class App(val email: Boolean? = null)
}

// ---------- ผู้ใช้ ----------

@Serializable
data class Me(val user: User? = null, val needs: Needs? = null, val shop: Place? = null, val staff: Place? = null, val unread: Int = 0, val removedFrom: Removed? = null) {
    @Serializable data class User(val id: String, val email: String? = null, val name: String = "", val nickname: String? = null, val isDemo: Flag = false)
    @Serializable data class Needs(val terms: String? = null, val shopTerms: Flag = false, val profile: Flag = false)
    @Serializable data class Place(val id: String, val name: String)
    @Serializable data class Removed(val name: String, val at: Long)
}

// ---------- ร้าน ----------

/** days[0] = อาทิตย์ · ช่วงละ [เปิด, ปิด] เป็นนาทีจากเที่ยงคืนเวลาไทย */
@Serializable
data class Hours(val auto: Flag = false, val days: List<List<List<Int>>> = List(7) { emptyList() }) {
    fun currentSlot(sec: Long): List<Int>? {
        val (day, minute) = BKK.clock(sec)
        return days.getOrNull(day)?.firstOrNull { it.size == 2 && minute >= it[0] && minute < it[1] }
    }
}

@Serializable
data class Closure(
    val from: String,
    val to: String,
    val note: String? = null,
    /** เฉพาะช่วงเวลา [นาทีเริ่ม, นาทีจบ] · null = ทั้งวัน */
    val at: List<Int>? = null,
    /** งดเฉพาะบริการ (pickup delivery dinein) · null = ทุกบริการ */
    val only: List<String>? = null,
    /** ให้ลูกค้าเห็นล่วงหน้ากี่วัน · null = 7 */
    val ahead: Int? = null,
) {
    companion object {
        val methods = listOf("pickup" to "รับที่ร้าน", "delivery" to "ร้านส่ง", "dinein" to "กินที่ร้าน")
    }

    val fullDay: Boolean get() = at == null && only == null
    fun covers(day: String) = day in from..to

    /** "ทั้งวัน" · "13:00–15:00" · "งดร้านส่ง 13:00–15:00" */
    val what: String
        get() {
            val time = at?.takeIf { it.size == 2 }?.let { "${hhmm(it[0])}–${hhmm(it[1])}" }
            if (only == null) return time ?: "ทั้งวัน"
            return listOfNotNull("งด" + methods.filter { it.first in only }.joinToString(", ") { it.second }, time).joinToString(" ")
        }

    /** "24–26 ธ.ค." / "1 ม.ค." */
    val text: String
        get() {
            val a = BKK.sec(from) ?: return "$from – $to"
            val b = BKK.sec(to) ?: return "$from – $to"
            if (from == to) return BKK.day(a)
            return (if (from.take(7) == to.take(7)) BKK.text(a, "d") else BKK.day(a)) + "–" + BKK.day(b)
        }

    /** ส่ง at และ only เสมอ (ไม่มี = null) ให้เซิร์ฟเวอร์รู้ว่าแอปรุ่นนี้รู้จักสองช่องนี้ */
    fun toMap() = buildMap<String, Any?> {
        put("from", from)
        put("to", to)
        put("at", at)
        put("only", only)
        if (!note.isNullOrBlank()) put("note", note)
        if (ahead != null) put("ahead", ahead)
    }
}

@Serializable
data class DeliveryConfig(val minOrder: Int = 0, val feeTiers: List<Tier> = emptyList(), val rules: List<Rule> = emptyList()) {
    @Serializable data class Tier(val upToKm: Double, val fee: Int)
    @Serializable data class Rule(val type: String, val minSubtotal: Int, val discount: Int? = null)
}

enum class Role(val title: String) {
    Owner("เจ้าของร้าน"), Front("พนักงานหน้าร้าน/ครัว"), Delivery("พนักงานส่ง"), Help("ทีมงานช่วยตั้งค่า");

    companion object {
        fun of(s: String?) = when (s) { "front" -> Front; "delivery" -> Delivery; "help" -> Help; else -> Owner }
    }
}

@Serializable
data class MyShop(
    val id: String,
    val name: String,
    val description: String? = null,
    val phone: String? = null,
    val cuisine: String? = null,
    /** หมวดในหน้าแรกของลูกค้าที่ร้านเลือกเอง · null = ระบบจัดให้ */
    val foodGroups: List<String>? = null,
    val imageUrl: String? = null,
    val lat: Double? = null,
    val lng: Double? = null,
    val promptpayId: String? = null,
    val promptpayName: String? = null,
    val status: String,
    val adminNote: String? = null,
    val isOpen: Flag = false,
    val acceptPickup: Flag = false,
    val acceptDelivery: Flag = false,
    val acceptDinein: Flag = false,
    val prepMinutes: Int = 15,
    val busyExtraMin: Int? = null,
    val busyUntil: Long? = null,
    val deliveryPauseUntil: Long? = null,
    val queueMinutes: Double? = null,
    val slotCapacity: Int? = null,
    val queueAuto: Int? = null,
    val queueMinutesAuto: Double? = null,
    val hours: Hours? = null,
    val closedUntil: Long? = null,
    /** open · paused (ปิดชั่วคราว ต้องกดเปิดเอง) · closed */
    val openState: String? = null,
    /** ร้านจะเปิดเองเมื่อไร (ตั้งเวลาอัตโนมัติไว้) */
    val opensAt: Long? = null,
    val closures: List<Closure>? = null,
    val hold: Hold? = null,
    val createdAt: Long? = null,
    val deliveryConfig: DeliveryConfig? = null,
    val payshopEnabled: Flag = false,
    val payshopPickup: Flag = false,
    val payshopDinein: Flag = false,
    val payshopHasQr: Flag = false,
    /** ค้างค่าบริการเกินกำหนด ร้านปิดจนกว่าจะจ่าย */
    val billClosed: Flag = false,
) {
    @Serializable data class Hold(val kind: String, val until: Long? = null, val reason: String? = null)

    val approved: Boolean get() = status == "approved"
    val isPaused: Boolean get() = openState == "paused"
    /** กดเปิดได้ตอนนี้ (นอกเวลาที่ตั้งไว้เฉย ๆ = รอเปิดเองตามเวลา) */
    fun canOpen(now: Long) = !isOpen && !billClosed && (isPaused || hours?.auto != true || (closedUntil ?: 0) > now)
    fun extraMinutes(now: Long) = if ((busyUntil ?: 0) > now) busyExtraMin ?: 0 else 0
    fun deliveryPaused(now: Long) = (deliveryPauseUntil ?: 0) > now
    fun busy(now: Long) = extraMinutes(now) > 0 || deliveryPaused(now)
}

/** ตั้งร้านให้ครบ (GET /shop/setup) · auto = หมวดที่ระบบจัดให้จากชื่อเมนู */
@Serializable data class ShopSetup(val menus: Int = 0, val photos: Int = 0, val auto: List<String> = emptyList(), val steps: Steps = Steps()) {
    @Serializable data class Steps(val cover: Boolean = false, val menu: Boolean = false, val photos: Boolean = false, val hours: Boolean = false, val groups: Boolean = false)
}
@Serializable data class ShopResponse(val shop: MyShop? = null, val role: String? = null, val onDuty: Boolean? = null)
@Serializable data class DutySaved(val onDuty: Flag = false)
@Serializable data class ShopSaved(val shop: MyShop)
@Serializable data class Badges(val newOrders: Int = 0, val chatUnread: Int = 0, val supportUnread: Int = 0, val refundsPending: Int = 0, val alertsUnread: Int? = null, val askUnread: Int = 0) {
    /** ข้อความที่ยังไม่อ่าน: ออเดอร์ + คนที่ถามก่อนสั่ง */
    val talk: Int get() = chatUnread + askUnread
}

// ---------- ออเดอร์ ----------

/** ผลที่ธนาคารตอบ · state: ok bad not_found unsupported partial off */
@Serializable data class SlipBank(val state: String = "off", val amount: Int? = null, val amountOk: Boolean? = null, val payee: String? = null, val time: String? = null, val refOk: Boolean? = null)
/** โอนขาด: ก้อนแรกเข้าแล้ว ลูกค้าจ่ายส่วนที่เหลือได้ */
@Serializable data class SlipRest(val paid: Int = 0, val due: Int = 0, val sent: Boolean? = null, val state: String? = null)

/** ตัวหนังสือบนรูปสลิปเทียบกับ QR ชื่อบัญชีร้าน และเวลาที่สั่ง: "match" "mismatch" · null = เทียบไม่ได้ */
@Serializable data class SlipCross(val ref: String? = null, val payee: String? = null, val time: String? = null)

/** วันเวลาโอนบนรูป: ok ใกล้กับตอนสั่ง · far ห่างเกินไป (สลิปเก่า) · unread อ่านไม่ได้ */
@Serializable data class SlipTransfer(val state: String = "unread", val at: Long? = null, val ordered: Long = 0)

@Serializable
data class SlipCheck(
    val qrRead: Boolean? = null,
    val bankCode: String? = null,
    val bankName: String? = null,
    val refTail: String? = null,
    val slipDate: String? = null,
    val verdict: String? = null,
    val reasons: List<String>? = null,
    val uploadedAfterQrExpiry: Boolean? = null,
    val withinQrTime: Boolean? = null,
    val duplicate: Boolean? = null,
    val autoPassed: Boolean? = null,
    val amountRead: Int? = null,
    val amountExpected: Int? = null,
    val amountMatch: Boolean? = null,
    val cross: SlipCross? = null,
    val transfer: SlipTransfer? = null,
    val bank: SlipBank? = null,
    val rest: SlipRest? = null,
) {
    /** กดตรวจกับธนาคารอีกครั้งได้ (src/lib/slip-check.ts canRecheck) */
    val canRecheck: Boolean get() = (if (rest?.sent == true && rest.state != "ok") rest.state else bank?.state) in setOf("not_found", "off")

    /** ผลจากธนาคารสำหรับร้าน (src/lib/slip-check.ts bankLine) · null = ไม่ได้ถาม หรือถามไม่ได้ */
    val bankLine: Pair<String, Tone>?
        get() {
            val b = bank?.takeIf { it.state != "off" } ?: return null
            val r = rest
            if (r != null && r.state != "ok") {
                if (r.sent != true) return "โอนมา ${baht(r.paid)} ขาด ${baht(r.due)} ลูกค้าจ่ายส่วนที่เหลือในแอปได้" to Tone.Warn
                if (r.state == "bad") return "ก้อนแรก ${baht(r.paid)} เข้าแล้ว สลิปใบที่สองไม่ตรง เช็กเงินเข้าอีก ${baht(r.due)}" to Tone.Bad
                return "ก้อนแรก ${baht(r.paid)} เข้าแล้ว รอเช็กอีก ${baht(r.due)}" to Tone.Warn
            }
            if (b.state == "not_found") return "ธนาคารไม่พบรายการโอนนี้ เช็กเงินเข้าก่อนรับ" to Tone.Bad
            if (b.state == "unsupported") return "สลิปทรูมันนี่ ตรวจกับธนาคารไม่ได้ เช็กเงินเข้าเอง" to Tone.Warn
            val real = b.amount ?: return "ธนาคารตอบข้อมูลไม่ครบ เช็กเงินเข้าเอง" to Tone.Warn
            if (b.state == "ok") return "ธนาคารยืนยัน ${baht(real)} เข้าบัญชีถูกต้อง" to Tone.Ok
            val why = listOfNotNull(
                if (b.amountOk == true) "ธนาคารพบรายการโอน ${baht(real)}" else "ยอดจริง ${baht(real)} ไม่ตรงกับ ${baht(amountExpected ?: 0)}",
                "เงินไม่ได้เข้าบัญชีของร้าน".takeIf { b.payee == "mismatch" },
                "เวลาโอนจริงไม่ตรงกับรายการ".takeIf { b.time == "mismatch" },
                "เทียบบัญชีผู้รับไม่ได้".takeIf { b.payee == null },
                "ไม่รู้เวลาโอนจริง".takeIf { b.time == null },
                "เลขอ้างอิงไม่ตรงกับธนาคาร".takeIf { b.refOk == false },
            )
            return why.joinToString(" · ") to if (b.state == "bad") Tone.Bad else Tone.Warn
        }

    /** วันเวลาโอนบนรูปเทียบกับเวลาที่สั่ง (src/lib/slip-check.ts slipTimeLine) · null = สลิปก่อนมีการอ่านเวลา */
    val timeLine: Pair<String, Tone>?
        get() {
            val x = transfer ?: return null
            if (x.state == "unread") return "อ่านเวลาโอนในรูปไม่ได้ ดูวันเวลาบนสลิป" to Tone.Warn
            val sec = x.at ?: return "วันที่โอนในรูปไม่ตรงกับตอนสั่ง" to Tone.Bad
            val at = if (BKK.ymd(sec) == BKK.ymd(x.ordered)) BKK.time(sec) else BKK.dayTime(sec)
            return if (x.state == "ok") "โอน $at" to Tone.Ok else "โอน $at · สั่ง ${BKK.time(x.ordered)}" to Tone.Bad
        }

    /** ข้อที่ขัดกัน ร้านต้องตรวจเพิ่ม (src/lib/slip-check.ts slipCrossLines) */
    val crossLines: List<String>
        get() = listOfNotNull(
            "ชื่อผู้รับในรูปไม่ตรงกับบัญชีร้าน".takeIf { cross?.payee == "mismatch" },
            "เลขอ้างอิงในรูปไม่ตรงกับ QR".takeIf { cross?.ref == "mismatch" },
            (timeLine?.first ?: "เวลาโอนในรูปไม่ตรงกับตอนสั่ง").takeIf { cross?.time == "mismatch" },
        )

    /** ยอดเงินบนสลิป (src/lib/slip-check.ts slipAmountLine) */
    val amountLine: Pair<String, Tone>?
        get() {
            val want = amountExpected ?: return null
            val got = amountRead
            if (amountMatch == true && got != null) return "ยอดในสลิป ${baht(got)} ตรงกับออเดอร์" to Tone.Ok
            if (amountMatch == false && got != null) {
                val diff = want - got
                return if (diff > 0) "ยอดไม่ตรง: สลิป ${baht(got)} · ออเดอร์ ${baht(want)} (ขาด ${baht(diff)}) เช็กแอปธนาคารก่อนรับ" to Tone.Bad
                else "ยอดไม่ตรง: สลิป ${baht(got)} · ออเดอร์ ${baht(want)} (เกิน ${baht(-diff)})" to Tone.Bad
            }
            return "อ่านยอดในสลิปไม่ได้ เช็กยอดในแอปธนาคาร" to Tone.Warn
        }

    /** ผลตรวจ QR บนสลิป (src/lib/slip-check.ts slipCheckLine) */
    val checkLine: Pair<String, Tone>
        get() {
            if (duplicate == true) return "สลิปซ้ำ" to Tone.Bad
            if (verdict == null) {
                if (qrRead != true) return "อ่าน QR บนสลิปไม่ได้ ตรวจรูปให้ละเอียด" to Tone.Warn
                if (uploadedAfterQrExpiry == true || withinQrTime == false) return "แนบหลัง QR หมดอายุ ดูเวลาโอนในแอปธนาคาร" to Tone.Warn
                return "อ่าน QR บนสลิปได้ ไม่ซ้ำ" to Tone.Ok
            }
            val parts = mutableListOf("QR สลิปถูกต้อง ไม่ซ้ำ", "โอนจาก ${bankName ?: "รหัสธนาคาร ${bankCode ?: "-"}"}")
            slipDate?.let { d -> BKK.sec(d)?.let { parts += "โอนวันที่ ${BKK.day(it)} ตรงกับรายการ" } }
            if (transfer?.state == "ok") timeLine?.let { parts += it.first }
            if (!refTail.isNullOrEmpty()) parts += "เลขอ้างอิงลงท้าย $refTail"
            if (verdict == "pass") return parts.joinToString(" · ") to Tone.Ok
            parts += crossLines
            if (transfer?.state == "unread") timeLine?.let { parts += it.first }
            for (r in reasons.orEmpty()) parts += when (r) {
                "bank_unknown" -> "ธนาคารที่ระบบไม่รู้จัก"
                "date_unknown" -> "QR ธนาคารนี้ไม่มีวันที่ ดูวันที่โอนในแอปธนาคาร"
                else -> "แนบหลัง QR หมดอายุ ดูเวลาโอนในแอปธนาคาร"
            }
            return parts.joinToString(" · ") to Tone.Warn
        }
}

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

/** GET /orders/:id/notes: หน้าใส่หมายเหตุ · open = ยังใส่ได้ */
@Serializable
data class OrderNotes(val code: String, val open: Flag = false, val items: List<Item> = emptyList(), val notes: List<Note> = emptyList()) {
    @Serializable data class Item(val id: String, val name: String, val qty: Int, val optionsText: String? = null) {
        val line get() = listOfNotNull(name, optionsText?.ifEmpty { null }).joinToString(" ")
    }
    @Serializable data class Note(val id: String, val itemId: String? = null, val body: String)
    fun name(id: String?) = items.firstOrNull { it.id == id }?.line ?: "ทั้งออเดอร์"
}

@Serializable
data class ShopOrder(
    val id: String,
    val code: String,
    val method: String,
    val status: String,
    val total: Int,
    val deliveryFee: Int? = null,
    val deliveryLat: Double? = null,
    val deliveryLng: Double? = null,
    val discount: Int? = null,
    val discountCode: String? = null,
    val promoDiscount: Int? = null,
    val platformDiscount: Int? = null,
    val dietNote: String? = null,
    /** หมายเหตุทั้งออเดอร์ที่ร้านใส่จากแชท */
    val shopNotes: List<ShopNote>? = null,
    val promoText: String? = null,
    val payMethod: String? = null,
    val deliveryNote: String? = null,
    val tableLabel: String? = null,
    val phone: String? = null,
    val distanceM: Double? = null,
    val pickupCode: String? = null,
    val slipCheck: SlipCheck? = null,
    val slipUploadedAt: Long? = null,
    val createdAt: Long,
    val updatedAt: Long? = null,
    val customerName: String? = null,
    val customerFlagged: Flag = false,
    val paidAt: Long? = null,
    val chatUnread: Int? = null,
    val chatLast: LastChat? = null,
    val queueNo: Int? = null,
    val pickupAt: Long? = null,
    val courierId: String? = null,
    val courierName: String? = null,
    /** ร้านลบแชทนี้ไปแล้ว (ลูกค้าทักใหม่ = กลับมา) */
    val chatHidden: Flag = false,
    /** ลูกค้าส่งสลิปส่วนที่ขาดมาแล้ว */
    val hasRestSlip: Flag = false,
    /** ส่วนที่ลูกค้าจ่ายเพิ่มในแชทแล้ว (ไม่รวมใน total) */
    val extrasPaid: Int? = null,
    /** ร้านแจ้งว่าไม่ได้รับเงินแล้ว: "open" รอแอดมินตรวจ · "closed" แอดมินปิดเรื่องแล้ว แจ้งซ้ำไม่ได้ */
    val notPaidReport: String? = null,
    val items: List<Item> = emptyList(),
) {
    @Serializable data class Item(val menuItemId: String? = null, val name: String, val qty: Int, val optionsText: String? = null, override val note: String? = null,
        /** ราคาต่อหน่วยรวมตัวเลือก · หลังบ้านส่งให้เจ้าของเท่านั้น (พนักงานไม่มีช่องนี้) */
        val price: Int? = null, override val shopNotes: List<ShopNote>? = null) : Noted
    @Serializable data class LastChat(val body: String = "", val mine: Flag = false, val at: Long = 0, val read: Boolean? = null)

    companion object {
        /** สลิปค้างตรวจนานเท่านี้ (วินาที) นับว่าลูกค้ารอนาน */
        const val STALE_SLIP = 5 * 60
        /** แล้วเตือนซ้ำทุกเท่านี้ (ตรงกับ shared/order-sounds.ts และ Push ของเซิร์ฟเวอร์) */
        const val STALE_REPEAT = 10 * 60
    }

    val unread: Int get() = chatUnread ?: 0
    val customer: String get() = customerName?.ifEmpty { null } ?: "ลูกค้า"
    val payshop: Boolean get() = payMethod == "payshop"
    val autoPassed: Boolean get() = slipCheck?.autoPassed == true
    /** ยอด 0 บาท: ไม่มีสลิป ไม่มีเงินให้เช็กหรือคืน */
    val free: Boolean get() = total == 0
    /** ยอดที่ต้องคืนถ้ายกเลิกตอนนี้ (รวมส่วนที่จ่ายเพิ่มในแชทแล้ว) */
    val refundDue: Int get() = total + (extrasPaid ?: 0)
    /** แจ้งว่าไม่ได้รับเงินได้: ออเดอร์จบแล้ว และยังไม่เคยแจ้ง (เฉพาะเจ้าของ) */
    val canReportUnpaid: Boolean get() = paidAt != null && status == "completed" && notPaidReport == null
    /** ขึ้นแทนปุ่มหลังแจ้งไปแล้ว */
    val unpaidNote: String? get() = notPaidReport?.let { if (it == "open") "แจ้งแอดมินว่าไม่ได้รับเงินแล้ว รอตรวจ" else "แอดมินตรวจเรื่องไม่ได้รับเงินแล้ว" }
    /** ธนาคารยืนยันสลิปแล้ว */
    val bankOK: Boolean get() = slipCheck?.bank?.state == "ok"
    /** สลิปบอกแค่ว่ารูปถูก ไม่ได้บอกว่าเงินเข้า: เตือนทุกใบที่มีเงิน */
    val moneyAsk: String? get() = when {
        status != "slip_review" || free || payshop -> null
        bankOK -> slipCheck?.bankLine?.first
        else -> "เงินเข้า ${baht(total)} แล้วหรือยัง? เช็กแอปธนาคารก่อนกดรับ"
    }
    val paidText: String get() = if (free) "ฟรี ไม่ต้องเก็บเงิน" else "สลิปตรง"
    val isLater: Boolean get() = status in setOf("ready", "delivering", "delivered", "served")
    val isClosed: Boolean get() = status == "completed" || status == "rejected"
    /** ลูกค้าเขียนมาก่อนจ่าย: คุยได้ แต่ยังไม่มีอะไรให้ร้านทำ */
    val unpaid: Boolean get() = status == "pending_payment" || status == "awaiting_slip"
    /** อยู่หน้าออเดอร์และยังทำขั้นต่อไปได้ (ยังไม่จ่าย ยกเลิก หรือจบแล้ว = คุยได้อย่างเดียว) */
    val active: Boolean get() = !isClosed && !unpaid && status != "cancelled"
    val needsReply: Boolean get() = unread > 0 || awaitingReply != null
    /** ลูกค้าทักล่าสุดเมื่อไร ถ้ายังไม่ได้ตอบและยังตอบได้ (จบหรือยกเลิกแล้ว = ไม่ต้องรอตอบ) */
    val awaitingReply: Long? get() = if (isClosed || status == "cancelled") null else chatLast?.takeIf { !it.mine }?.at
    val lastChatAt: Long get() = chatLast?.at ?: createdAt
    val next: String? get() = Labels.next(method, status)

    /** จุดเริ่มจับเวลา: รอตรวจสลิป = ตั้งแต่ส่งสลิป · กำลังทำ = ตั้งแต่รับออเดอร์ · ขั้นหลัง = ตั้งแต่เปลี่ยนสถานะ */
    val clockStart: Long
        get() = when (status) {
            "slip_review" -> slipUploadedAt ?: createdAt
            "preparing" -> paidAt ?: createdAt
            else -> updatedAt ?: createdAt
        }

    fun minutes(now: Long): Long = ((now - clockStart) / 60).coerceAtLeast(0)

    fun clockText(now: Long): String {
        val m = minutes(now)
        return when {
            status == "slip_review" -> if (m < 1) "เพิ่งเข้า" else "รอ ${waitText(m)}"
            status == "preparing" -> "ทำมา ${waitText(m)}"
            method == "pickup" -> "รอรับ ${waitText(m)}"
            method == "delivery" -> "ส่งมา ${waitText(m)}"
            else -> waitText(m)
        }
    }

    fun isLate(now: Long, prep: Int): Boolean =
        (status == "preparing" && minutes(now) > prep) || (status == "slip_review" && now - clockStart >= STALE_SLIP)

    val whereText: String
        get() {
            val m = Labels.method(method)
            if (method == "delivery" && distanceM != null) return "$m · ${km(distanceM)} กม."
            if (method == "dinein" && !tableLabel.isNullOrEmpty()) return "$m · $tableLabel"
            if (method == "pickup" && !pickupCode.isNullOrEmpty()) return "$m · รหัส $pickupCode"
            return m
        }
}

/** หลายใบพร้อมกัน: ถามรวมครั้งเดียว */
val List<ShopOrder>.moneyAsk: String?
    get() {
        val paid = filter { it.moneyAsk != null }
        return if (paid.size <= 1) paid.firstOrNull()?.moneyAsk else "เงินเข้าครบ ${paid.size} ใบ รวม ${baht(paid.sumOf { it.total })} แล้วหรือยัง? เช็กแอปธนาคารก่อนกดรับ"
    }
/** ตรวจสลิปลูกค้ากับธนาคาร (GET POST /shop/slip-bank) */
@Serializable data class SlipBankUse(val available: Flag = false, val on: Flag = false, val used: Int = 0, val cap: Int = 0)
/** ประวัติการเปลี่ยนบัญชีรับเงิน (GET /shop/payout-history) */
@Serializable data class PayoutHistoryResponse(val changes: List<Change> = emptyList()) {
    @Serializable
    data class Change(val id: String, val kind: String = "", val oldName: String? = null, val newName: String? = null, val oldTail: String? = null, val newTail: String? = null, val device: String? = null, val createdAt: Long = 0) {
        val line: String
            get() {
                if (kind == "payshop_qr") return "เปลี่ยนรูป QR ถุงเงิน"
                fun side(name: String?, tail: String?) = listOfNotNull(name?.ifEmpty { null }, tail?.ifEmpty { null }?.let { "ลงท้าย $it" }).joinToString(" ").ifEmpty { "—" }
                return "${side(oldName, oldTail)} → ${side(newName, newTail)}"
            }
    }
}
@Serializable data class SlipRecheckResponse(val found: Flag = false)

fun km(meters: Double): String = String.format(java.util.Locale.US, "%.1f", meters / 1000)

@Serializable data class OrderStats(val today: Int = 0, val salesToday: Int? = null, val refundsPending: Int? = null)

@Serializable
data class Walkin(val id: String, val queueNo: Int, val dineIn: Flag = false, val items: List<Item> = emptyList(), val note: String? = null, val status: String, val createdAt: Long? = null, val updatedAt: Long? = null) {
    @Serializable data class Item(val name: String, val qty: Int)
}

/** chats = มีแชทแต่ไม่อยู่หน้าออเดอร์ (ยังไม่จ่าย ยกเลิก หรือจบเกิน 6 ชม.) */
@Serializable data class OrdersResponse(val orders: List<ShopOrder>, val chats: List<ShopOrder> = emptyList(), val asks: List<ShopAsk> = emptyList(), val stats: OrderStats = OrderStats(), val walkins: List<Walkin>? = null)

/** ลูกค้าถามก่อนสั่ง: เห็นแค่ชื่อเล่น ไม่มีเบอร์และที่อยู่ (docs/CHAT-UI.md ข้อ 4) */
@Serializable data class ShopAsk(val id: String, val createdAt: Long, val customerName: String = "ลูกค้า", val last: ShopOrder.LastChat? = null, val unread: Int = 0) {
    val awaiting: Long? get() = last?.takeIf { !it.mine }?.at
    val at: Long get() = last?.at ?: createdAt
}
@Serializable data class AskMessage(val id: String, val body: String = "", val mine: Flag = false, val auto: Flag = false, val createdAt: Long, val kind: String? = null, val reply: ChatQuote? = null, val unsendUntil: Long? = null, val sticker: String? = null) {
    val quote: ChatQuote get() = ChatQuote(id, body, kind ?: "text", mine, sticker = sticker)
}
/** ห้องถามก่อนสั่ง (GET /shop/asks/:id) */
@Serializable data class AskResponse(val customerName: String = "ลูกค้า", val blocked: Flag = false, val messages: List<AskMessage> = emptyList(), val peerSeenAt: Long = 0)
/** ออเดอร์ที่ปิดแล้วทั้งวัน (GET /shop/orders/done) */
@Serializable data class DoneResponse(val since: Long, val orders: List<ShopOrder> = emptyList())
@Serializable data class WalkinCreated(val walkin: Walkin? = null)
@Serializable data class Courier(val id: String, val name: String, val activeJobs: Int? = null, val onDuty: Int? = null) {
    /** ปิดรับงานอยู่ มอบงานใหม่ไม่ได้ */
    val off: Boolean get() = onDuty == 0
}
@Serializable data class CouriersResponse(val couriers: List<Courier> = emptyList())

@Serializable
data class DeliveryJob(
    val id: String,
    val code: String,
    val status: String,
    val total: Int,
    val paid: Flag = false,
    val customerName: String? = null,
    val deliveryLat: Double? = null,
    val deliveryLng: Double? = null,
    val deliveryNote: String? = null,
    val distanceM: Double? = null,
    val queueNo: Int? = null,
    val updatedAt: Long? = null,
    /** มีเฉพาะตอนกำลังไปส่ง */
    val phone: String? = null,
    /** เรียกลูกค้ามารับแล้วเมื่อไหร่ */
    val arrivedAt: Long? = null,
    /** แชทกับลูกค้า: ข้อความล่าสุด และที่คนส่งยังไม่อ่าน */
    val chatUnread: Int = 0,
    val chatLast: ShopOrder.LastChat? = null,
    /** รูปตอนส่งถึง (รหัสข้อความรูปในแชท) */
    val photo: String? = null,
    val items: List<Item> = emptyList(),
) {
    val lastChatAt: Long get() = chatLast?.at ?: updatedAt ?: 0
    val photoPath: String? get() = photo?.let { "/orders/$id/messages/$it/photo" }
    val tel: String? get() = phone?.filter { it.isDigit() || it == '+' }?.ifEmpty { null }
    @Serializable data class Item(val name: String, val qty: Int, val optionsText: String? = null)
    val active: Boolean get() = status == "preparing" || status == "delivering"
}
@Serializable data class DeliveriesResponse(val shop: Shop? = null, val jobs: List<DeliveryJob> = emptyList(), val onDuty: Boolean? = null) {
    @Serializable data class Shop(val name: String = "", val lat: Double? = null, val lng: Double? = null)
}

// ---------- เมนู ----------

@Serializable data class OptChoice(val id: String, val name: String, val price: Int = 0, val ingredients: List<String>? = null)
@Serializable data class OptGroup(val id: String, val name: String, val min: Int = 0, val max: Int = 1, val choices: List<OptChoice> = emptyList())

@Serializable
data class MenuItem(
    val id: String,
    val name: String,
    val price: Int,
    val available: Flag = false,
    val sellable: Flag = false,
    val stockOut: List<String>? = null,
    val ingredients: List<String>? = null,
    val categoryId: String? = null,
    val imageUrl: String? = null,
    val description: String? = null,
    val options: List<OptGroup>? = null,
) {
    val groups: List<OptGroup> get() = options.orEmpty()
}
@Serializable data class MenuCategory(val id: String, val name: String)
@Serializable data class Ingredient(val id: String, val name: String, val available: Flag = false)
/** รายชื่อวัตถุดิบสำเร็จรูป (shared/ingredient-names.ts) */
@Serializable data class IngredientNames(val groups: List<Group> = emptyList(), val suggest: List<String> = emptyList()) {
    @Serializable data class Name(val name: String, val also: List<String> = emptyList())
    @Serializable data class Group(val title: String, val names: List<Name> = emptyList())
}
@Serializable data class ItemCreated(val id: String)
@Serializable data class MenuResponse(val items: List<MenuItem> = emptyList(), val categories: List<MenuCategory>? = null, val ingredients: List<Ingredient>? = null,
    /** หมวดสำเร็จรูปที่ร้านยังไม่มี เรียงตามเมนูของร้าน */
    val categoryIdeas: List<String>? = null)

// ---------- แชท ----------

/** ข้อความเดิมแบบย่อที่ถูกตอบ · gone = ลบ (deleted) หรือยกเลิก (unsent) ไปแล้ว */
@Serializable
data class ChatQuote(
    val id: String, val body: String = "", val kind: String = "text", val mine: Flag = false, val gone: String? = null,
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

/** kind: text · image · order · arrived (ถึงร้านแล้ว) · pickup (จุดรับของ) · extra (ขอเพิ่มเมนู) · extra_update · swap (เสนอเมนูแทน) · problem (แจ้งปัญหา) */
@Serializable
data class ChatMessage(val id: String, val body: String = "", val createdAt: Long, val mine: Flag = false, val kind: String? = null, val meta: Meta? = null, val by: By? = null, val reply: ChatQuote? = null, /** เรายกเลิกข้อความนี้ได้ถึงเวลานี้ · null = ไม่ได้ */ val unsendUntil: Long? = null, /** รหัสสติกเกอร์ (kind = sticker) */ val sticker: String? = null) {
    val quote: ChatQuote get() = ChatQuote(id, body, kind ?: "text", mine, by = by, sticker = sticker)

    /** ใครในร้านเป็นคนส่ง · role = owner front courier */
    @Serializable data class By(val role: String = "", val name: String? = null, val me: Flag = false)

    /** ชื่อเพื่อนร่วมทีมที่ตอบ (ของตัวเองไม่ขึ้นชื่อ) */
    val teamName: String?
        get() {
            val b = by?.takeIf { !it.me } ?: return null
            return b.name?.ifEmpty { null } ?: when (b.role) { "courier" -> "คนส่ง"; "owner" -> "เจ้าของร้าน"; else -> "หน้าร้าน" }
        }

    @Serializable
    data class Meta(
        val code: String? = null, val status: String? = null, val total: Int? = null, val pickupCode: String? = null, val items: List<Line>? = null,
        val note: String? = null, val lat: Double? = null, val lng: Double? = null, val extraId: String? = null,
        // เสนอเมนูแทน (kind = swap)
        val from: String? = null, val to: String? = null, val price: Int? = null, val qty: Int? = null,
        // ลูกค้าแจ้งปัญหา (kind = problem)
        val title: String? = null, val replied: Boolean? = null,
        /** ขนาดรูปในแชท (kind = image · รูปเก่าไม่มี) */
        val w: Int? = null, val h: Int? = null,
    )
    @Serializable data class Line(val name: String, val qty: Int, override val note: String? = null, override val shopNotes: List<ShopNote>? = null) : Noted
}

@Serializable
data class OrderExtra(val id: String, val items: List<ChatMessage.Line> = emptyList(), val note: String? = null, val amount: Int, val status: String, val ended: Boolean? = null, val hasSlip: Flag = false, val slipUploadedAt: Long? = null, val updatedAt: Long? = null)

/** key = เรื่องอะไร เช่น cancelled rejected (การ์ดคืนเงินขึ้นตรงนี้) · note = หมายเหตุที่ร้านใส่ในออเดอร์ */
@Serializable data class ChatEvent(val at: Long, val text: String, val key: String? = null, val noteId: String? = null)

@Serializable
data class ChatResponse(
    val messages: List<ChatMessage> = emptyList(),
    val open: Flag = false,
    val closesNote: String? = null,
    val extras: List<OrderExtra>? = null,
    val order: Info? = null,
    val peerSeenAt: Long? = null,
    val peerTyping: Flag = false,
    val muted: Flag = false,
    val events: List<ChatEvent>? = null,
    val quick: List<String>? = null,
    /** ข้อความด่วนตามสถานะตอนนี้ (ของร้านขึ้นก่อน) */
    val quickNow: List<String>? = null,
    val deletesAt: Long? = null,
    val shop: Place? = null,
    /** คนส่งเปิดห้องนี้อยู่: ดูสลิปและยืนยันเงินไม่ได้ */
    val courier: Flag = false,
    /** ร้านเก็บเงินเพิ่มในแชทได้ (จ่ายแล้ว ยังไม่จบ มีพร้อมเพย์) */
    val canCharge: Flag = false,
) {
    @Serializable data class Place(val lat: Double? = null, val lng: Double? = null)
    @Serializable data class Info(
        val code: String, val status: String, val method: String, val total: Int, val newTotal: Int? = null, val pickupCode: String? = null,
        /** การ์ดออเดอร์ที่ขึ้นเอง: เวลาที่ลูกค้าจ่าย รายการ เหตุผลที่ยกเลิก และเรื่องคืนเงิน (คนส่งไม่เห็นเงินคืน) */
        val placedAt: Long? = null, val items: List<ChatMessage.Line>? = null, val reason: String? = null, val refund: Refund? = null,
        /** หมายเหตุทั้งออเดอร์ */
        val shopNotes: List<ShopNote>? = null,
    )
    @Serializable data class Refund(val amount: Int, val status: String)
}

/** รายการในออเดอร์กับเมนูราคาเท่ากันที่เสนอแทนได้ (GET /orders/:id/swaps) */
@Serializable data class SwapOptions(val lines: List<Line> = emptyList()) {
    @Serializable data class Choice(val id: String, val name: String)
    @Serializable data class Line(val id: String, val name: String, val price: Int = 0, val qty: Int = 1, val choices: List<Choice> = emptyList())
}

@Serializable data class ChatSettings(val quick: List<String> = emptyList(), val autoReply: String? = null, val defaults: List<String>? = null, val max: Int? = null)

@Serializable data class SupportMessage(val id: String, val sender: String, val authorName: String? = null, val body: String, val createdAt: Long, val mine: Flag = false, val kind: String? = null, val meta: Meta? = null, val reply: ChatQuote? = null, val sticker: String? = null) {
    val quote: ChatQuote get() = ChatQuote(id, body, kind ?: "text", mine, authorName = authorName, sticker = sticker)

    /** รายละเอียดในการ์ด (order | problem | setup | callback | grant) */
    @Serializable
    data class Meta(
        val code: String? = null, val method: String? = null, val status: String? = null, val items: List<ChatMessage.Line>? = null,
        val title: String? = null, val note: String? = null, val phone: String? = null, @SerialName("when") val at: String? = null,
        /** โทรกลับแล้วเมื่อไหร่ · ขั้นของคำขอช่วยตั้งค่า: waiting asked allowed done declined closed */
        val calledAt: Long? = null, val state: String? = null,
        // แอดมินขอสิทธิ์ช่วยตั้งค่า (kind = grant) · status: requested granted declined cancelled revoked ended
        val grant: String? = null, val expiresAt: Long? = null, @SerialName("at") val answeredAt: Long? = null, val edits: List<Edit>? = null,
        /** ขนาดรูป (kind = image · รูปเก่าไม่มี) */
        val w: Int? = null, val h: Int? = null,
    ) {
        /** ผลของคำขอสิทธิ์ · null = ยังรอร้านตอบ (คู่กับ grantResult ใน SupportThread.tsx) */
        fun grantResult(now: Long): String? {
            val time = answeredAt?.let { " · ${BKK.time(it)}" }.orEmpty()
            return when (status) {
                "requested" -> null
                "granted" -> if ((expiresAt ?: 0) > now) "อนุญาตแล้ว ใช้ได้ถึง ${BKK.time(expiresAt ?: 0)}" else "หมดเวลาแล้ว"
                "declined" -> "ร้านไม่อนุญาต$time"
                "cancelled" -> "ทีมงานยกเลิกคำขอแล้ว$time"
                "revoked" -> "ร้านยกเลิกสิทธิ์แล้ว$time"
                else -> "ปิดสิทธิ์แล้ว$time"
            }
        }
    }
    @Serializable data class Edit(val summary: String = "", val at: Long = 0)
}
/** เคสล่าสุดของห้องแอดมิน · ให้ดาวได้ภายใน 7 วันหลังปิด */
@Serializable data class SupportCase(val no: Int, val title: String = "", val open: Boolean = false, val canRate: Boolean = false, val stars: Int? = null, val deletesAt: Long? = null)
/** เมนูช่วยเหลือ (ข้อความมาจากเซิร์ฟเวอร์ shared/help-topics.ts) */
@Serializable data class HelpTopic(val id: String, val icon: String = "", val title: String, val answers: List<Answer> = emptyList()) {
    @Serializable data class Answer(val q: String, val steps: List<String> = emptyList(), val url: String? = null, val go: String? = null)
}
@Serializable data class HelpGrant(val id: String, val status: String, val expiresAt: Long? = null)
@Serializable data class HelpEdit(val id: String, val area: String, val summary: String, val createdAt: Long, val adminName: String? = null)
@Serializable data class SupportResponse(val messages: List<SupportMessage> = emptyList(), val grant: HelpGrant? = null, val edits: List<HelpEdit>? = null, val now: Long? = null, @SerialName("case") val kase: SupportCase? = null, val help: List<HelpTopic>? = null, val peerSeenAt: Long? = null)
@Serializable data class SupportPeek(val unread: Int? = null, val last: Last? = null) {
    @Serializable data class Last(val body: String, val createdAt: Long, val mine: Boolean? = null, val read: Boolean? = null, val system: Boolean? = null) {
        /** ข้อความของระบบ (เช่น ปิดเคส) ไม่มีคนพิมพ์ = null */
        val chat: ShopOrder.LastChat? get() = mine?.takeIf { system != true }?.let { ShopOrder.LastChat(body, it, createdAt, read) }
    }
}

// ---------- หน้าอื่น ----------

@Serializable
data class ShopRefund(
    val id: String, val code: String, val amount: Int, val reason: String? = null, val orderId: String, val status: String,
    val channel: String? = null, val accountNo: String? = null, val accountName: String? = null, val bank: String? = null, val deadlineAt: Long? = null,
)
@Serializable data class RefundsResponse(val refunds: List<ShopRefund> = emptyList())
@Serializable data class DisputeResponse(val dispute: Dispute? = null) {
    @Serializable data class Dispute(val kind: String, val slipShared: Flag = false, val canShare: Flag = false)
}

@Serializable
data class ProblemsResponse(val problems: List<Problem> = emptyList()) {
    @Serializable
    data class Problem(
        val id: String, val orderId: String, val code: String, val categoryText: String? = null, val body: String? = null,
        val status: String, val createdAt: Long, val shopRepliedAt: Long? = null,
    )
}

@Serializable
data class PaybackResponse(val nextRoundAt: Long, val dueAmount: Int = 0, val todayAmount: Int = 0, val orders: List<Due> = emptyList(), val history: List<Paid> = emptyList()) {
    @Serializable data class Due(val code: String, val platformDiscount: Int, val discountCode: String? = null, val isInvite: Flag = false, val createdAt: Long)
    @Serializable data class Paid(val id: String, val amount: Int, val orderCount: Int, val slipRef: String? = null, val paidAt: Long)
}

@Serializable
data class ReviewsResponse(val rating: Double? = null, val ratingCount: Int? = null, val canReply: Boolean? = null, val reviews: List<Review> = emptyList()) {
    @Serializable
    data class Review(val orderId: String, val code: String? = null, val rating: Int, val body: String? = null, val reply: String? = null, val createdAt: Long, val name: String? = null, val tags: List<String>? = null, val teamReply: String? = null) {
        /** ป้ายที่ลูกค้าแตะตอนรีวิว (ตรงกับ shared/review-tags.ts) · ป้ายที่แอปรุ่นนี้ไม่รู้จักไม่แสดง */
        val tagLabels: List<String> get() = tags.orEmpty().mapNotNull { REVIEW_TAGS[it] }
    }
}
private val REVIEW_TAGS = mapOf("tasty" to "อร่อย", "generous" to "ได้เยอะ", "fast" to "เร็ว", "kind" to "ใจดี")

@Serializable
data class ReportResponse(
    val today: String, val month: String, val days: List<Day> = emptyList(), val months: List<Month> = emptyList(),
    val topItems: List<Top> = emptyList(), val methods: List<Method> = emptyList(), val rejectedThisMonth: Int = 0,
    // ของวันนี้ (หลังบ้านรุ่นก่อนยังไม่ส่ง)
    val hoursToday: List<Hour>? = null, val topToday: List<Top>? = null, val rejectedToday: Int? = null,
) {
    @Serializable data class Hour(val h: Int, val orders: Int, val revenue: Int)

    /** ชั่วโมงแรกที่ขายได้ถึงชั่วโมงล่าสุด · ชั่วโมงที่ไม่มีออเดอร์สำเร็จคั่นกลาง = 0 */
    val hours: List<Hour>
        get() {
            val list = hoursToday.orEmpty()
            if (list.isEmpty()) return list
            return (list.minOf { it.h }..list.maxOf { it.h }).map { h -> list.firstOrNull { it.h == h } ?: Hour(h, 0, 0) }
        }

    @Serializable data class Day(val d: String, val orders: Int, val revenue: Int)
    @Serializable data class Month(val m: String, val orders: Int, val revenue: Int)
    @Serializable data class Top(val name: String, val qty: Int, val revenue: Int)
    @Serializable data class Method(val method: String, val orders: Int)
}

@Serializable
data class ShopInbox(
    val todo: List<Todo> = emptyList(), val notes: List<Note> = emptyList(), val categories: List<String> = emptyList(),
    val prefs: Map<String, Boolean> = emptyMap(), val days: Int = 30,
) {
    @Serializable data class Todo(val kind: String, val title: String, val action: String, val url: String)
    @Serializable data class Note(val id: String, val kind: String, val category: String, val thread: String, val title: String, val body: String? = null, val url: String, val createdAt: Long, val read: Flag = false)
}
@Serializable data class InboxPrefs(val prefs: Map<String, Boolean> = emptyMap())

@Serializable data class PromoSchedule(val days: List<Int>, val from: Int, val to: Int)
@Serializable
data class PromoConfig(
    val items: List<Line>? = null, val price: Int? = null, val itemIds: List<String>? = null, val mode: String? = null,
    val value: Int? = null, val max: Int? = null, val min: Int? = null, val itemId: String? = null,
) {
    @Serializable data class Line(val id: String, val qty: Int)
}
@Serializable
data class Promo(
    val id: String, val name: String, val kind: String, val active: Flag = false, val startsAt: Long, val endsAt: Long? = null,
    val schedule: PromoSchedule? = null, val config: PromoConfig = PromoConfig(),
) {
    /** ใช้ได้ตอนนี้ไหม (shared/promo.ts promoLive) */
    fun live(now: Long): Boolean {
        if (!active || now < startsAt || (endsAt != null && now > endsAt)) return false
        val s = schedule ?: return true
        val (d, m) = BKK.clock(now)
        return d in s.days && m >= s.from && m < s.to
    }
}
@Serializable
data class PromosResponse(val promotions: List<Promo> = emptyList(), val month: Month = Month(), val max: Int = 30) {
    @Serializable data class Month(val orders: Int = 0, val saving: Int = 0)
}

@Serializable
data class DiscountCode(
    val id: String, val code: String, val kind: String, val value: Int, val minOrder: Int = 0, val maxDiscount: Int? = null, val totalLimit: Int? = null,
    val perUserLimit: Int? = null, val audience: String = "all", val startsAt: Long, val endsAt: Long? = null, val showPublic: Flag = false, val active: Flag = false,
    val adminSuspendedAt: Long? = null, val adminSuspendReason: String? = null, val used: Int = 0, val description: String? = null, val expired: Flag = false,
)
@Serializable
data class CodesResponse(val codes: List<DiscountCode> = emptyList(), val month: Month = Month()) {
    @Serializable data class Month(val uses: Int = 0, val discountTotal: Int = 0)
}
/** ผลของโค้ดหนึ่งตัว (GET /shop/discount-codes/:id/stats) · days = 30 วันล่าสุด */
@Serializable data class CodeStats(val days: List<Day> = emptyList(), val total: Total = Total(), val orders: List<Use> = emptyList()) {
    @Serializable data class Day(val d: String, val uses: Int = 0)
    @Serializable data class Total(val uses: Int = 0, val discount: Int = 0, val sales: Int = 0)
    @Serializable data class Use(val code: String, val total: Int = 0, val discount: Int = 0, val paidAt: Long = 0)
}

@Serializable
data class TokensResponse(val balance: Int = 0, val feeOverdue: Flag = false, val ledger: List<Ledger> = emptyList(), val platform: Platform, val ads: Ads) {
    @Serializable data class Ledger(val delta: Int, val note: String? = null, val createdAt: Long)
    @Serializable data class Fee(val id: String, val month: String, val fee: Int, val status: String, val dueAt: Long? = null, val free: Int? = null, val slipStatus: String? = null)
    @Serializable data class Estimate(val tier: Int? = null, val fee: Int = 0)
    @Serializable
    data class Platform(
        val completed: Int = 0, val firstMonth: Flag = false, val estimate: Estimate = Estimate(), val tier: Int = 1,
        val nextAt: Int? = null, val nextFee: Int? = null, val history: List<Fee> = emptyList(),
        /** ช่วงใช้ฟรี · freeUntil = เดือนสุดท้าย "YYYY-MM" */
        val free: Boolean? = null, val freeUntil: String? = null,
    )
    @Serializable data class Search(val active: Flag = false, val dailyBudget: Int = 0, val minDailyBudget: Int? = null, val todayClicks: Int = 0, val todayOrders: Int = 0, val todaySpent: Int = 0)
    @Serializable data class BannerStats(val views: Int = 0, val taps: Int = 0, val cost: Int = 0, val todayViews: Int = 0, val todayTaps: Int = 0, val todayCost: Int = 0)
    @Serializable data class MyBanner(val id: String, val endsAt: Long? = null, val review: String, val billing: String, val dailyBudget: Int? = null, val stats: BannerStats? = null)
    @Serializable data class Rejected(val reviewNote: String? = null, val price: Int? = null)
    @Serializable
    data class Banner(
        val price: Int = 0, val days: Int = 0, val viewTokens: Int = 0, val viewCount: Int = 0, val minDailyBudget: Int = 0,
        val mine: MyBanner? = null, val rejected: Rejected? = null,
    )
    @Serializable data class Ads(val orderPrice: Int = 0, val search: Search = Search(), val banner: Banner = Banner())
}
@Serializable
data class ReferralResponse(val code: String? = null, val reward: Int = 0, val orders: Int = 0, val invited: List<Invited> = emptyList()) {
    @Serializable data class Invited(val name: String, val status: String, val completed: Int = 0, val paid: Flag = false)
}

@Serializable
data class StaffResponse(val owner: Owner, val staff: List<Person> = emptyList(), val invites: List<Invite> = emptyList(), val inviteHours: Int? = null) {
    @Serializable data class Owner(val name: String)
    @Serializable data class Person(val id: String, val role: String, val userId: String? = null, val name: String? = null, val email: String? = null, val activeJobs: Int? = null, val onDuty: Int? = null, val createdAt: Long? = null)
    @Serializable data class Invite(val code: String, val role: String, val expiresAt: Long)
}
@Serializable data class InvitePreview(val shop: Place, val role: String) {
    @Serializable data class Place(val name: String, val imageUrl: String? = null)
}
/** ของที่ร้านใหม่ได้จากโค้ด: ฟรีกี่เดือน และ/หรือกี่ Token ตามที่แอดมินตั้ง · invite = รหัสชวนจากร้านเพื่อน */
@Serializable data class SignupGift(val kind: String, val code: String? = null, val months: Int? = null, val tokens: Int? = null, val title: String? = null) {
    val isInvite: Boolean get() = kind == "invite"
    /** "ฟรี 6 เดือน + 200 Token" */
    val text: String get() = if (isInvite) "ร้านเพื่อนชวนมา" else listOfNotNull(months?.takeIf { it > 0 }?.let { "ฟรี $it เดือน" }, tokens?.takeIf { it > 0 }?.let { "$it Token" }).joinToString(" + ")
}
@Serializable data class SignupOffer(val freeMonths: Int = 0)
@Serializable data class SignupReply(val code: SignupGift? = null)
/** ลบบัญชีได้ไหม และจะเสียอะไรบ้าง (GET /account/delete-check?with_shop=1) */
@Serializable data class DeleteCheck(val ok: Flag = false, val block: Block? = null, val shop: Shop? = null) {
    @Serializable data class Block(val code: String = "", val error: String)
    @Serializable data class Shop(val role: String, val name: String = "", val tokens: Int = 0, val staff: Int = 0, val payback: Int = 0)
}
@Serializable data class BlockedCustomers(val customers: List<Customer> = emptyList()) {
    @Serializable data class Customer(val id: String, val name: String = "ลูกค้า", val createdAt: Long)
}
@Serializable data class ImageSaved(val imageUrl: String? = null)
