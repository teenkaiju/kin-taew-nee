package com.kintaewnee.customer.store

import com.kintaewnee.customer.api.OrderDetail
import com.kintaewnee.customer.ui.nowSec
import com.kintaewnee.customer.ui.timeText
import kotlinx.serialization.Serializable

/** ข้อมูลที่ไม่เปลี่ยนตลอดออเดอร์ · ห้ามใส่ที่อยู่ เบอร์โทร หรือชื่อคนส่ง เพราะคนอื่นเห็นหน้าจอล็อกได้ (docs/LIVE-NOTIFICATIONS.md) */
@Serializable
data class LiveInfo(
    val orderId: String,
    val code: String,
    val shopName: String,
    /** pickup · delivery · dinein */
    val method: String,
    val lat: Double? = null,
    val lng: Double? = null,
) {
    constructor(d: OrderDetail) : this(d.order.id, d.order.code, d.shop.name, d.order.method, d.shop.lat, d.shop.lng)
}

/** ปุ่มบนแจ้งเตือนสด เปิดแอปแล้วพาไปหน้านั้น */
enum class LiveAction(private val label: String) {
    ORDER("ดูออเดอร์"), CHAT("แชท"), WAY("นำทางไปร้าน"),
    /** เปิดหน้าจ่ายเงินพร้อมเลือกรูปสลิป */
    SLIP("แนบสลิป"),
    /** เปิดหน้าจ่ายเงินดู QR */
    QR("ดู QR"),
    /** QR หมดอายุและยังไม่ได้โอน: เปิดหน้าจ่ายเงินแล้วขอ QR ใหม่ให้เลย */
    RENEW("ขอ QR ใหม่");

    fun label(phase: String) = when {
        this == ORDER && phase == "payshop" -> "จ่ายแล้ว"
        this == CHAT && phase == "waiting" -> "แชทถามร้าน"
        this == CHAT && phase == "answer" -> "ดูและตอบ"
        this == ORDER && phase == "done" -> "ให้คะแนนร้าน"
        this == ORDER && phase == "cancelled" -> "ดูรายละเอียด"
        else -> label
    }

    /** ลิงก์ที่ AppRoot รับ (WAY เปิดแอปแผนที่แทน) */
    fun url(orderId: String) = when (this) {
        CHAT -> "/orders/$orderId/chat"
        SLIP -> "/orders/$orderId?ask=slip"
        RENEW -> "/orders/$orderId?ask=renew"
        else -> "/orders/$orderId"
    }
}

/** คำทั้งหมดของแต่ละขั้น ใช้ทั้งแจ้งเตือนสดและวิดเจ็ต · คู่กับ LiveWords ใน ios/LiveShared/OrderLive.swift
 *  บอกเฉพาะข้อมูลจริง ไม่มีเวลาคาดการณ์ · stale = ข้อมูลเก่าแล้ว ไม่โชว์จำนวนคิว */
class LiveWords(a: LiveInfo, s: OrderDetail.Live, stale: Boolean = false, now: Long = nowSec()) {
    val title: String
    val sub: String
    /** ค่าเดียวที่สำคัญที่สุดตอนนี้ และคำกำกับ */
    var cap = ""; private set
    var big = ""; private set
    /** นับถอยหลังถึงเวลานี้ (อายุ QR เป็นเวลาจริง ไม่ใช่เวลาคาดการณ์) */
    var until: Long? = null; private set
    /** คำสั้นบนแถบสถานะ */
    val chip: String
    /** ปิ่นโตเต็มกี่ชั้น (0–3) */
    val tiers: Int
    /** ถึงตาลูกค้าทำอะไรแล้ว */
    var hot = false; private set
    var actions: List<LiveAction> = emptyList(); private set
    /** ขั้นที่โชว์จริง (pay ที่ QR หมดเวลาแล้ว = slip) */
    val phase: String = if (s.phase == "pay" && (s.until ?: Long.MAX_VALUE) <= now) "slip" else s.phase

    init {
        val tagged = "${a.shopName} · #${a.code}"
        val money = s.total?.let(::money)
        when (phase) {
            "pay" -> {
                title = money?.let { "โอน $it" } ?: "จ่ายแล้วกลับมาแนบสลิป"
                sub = tagged; cap = "QR ใช้ได้อีก"; until = s.until; chip = "แนบสลิป"; tiers = 0; hot = true
                actions = listOf(LiveAction.SLIP, LiveAction.QR)
            }
            "slip" -> {
                title = "จ่ายแล้วแนบสลิปได้เลย"
                sub = listOfNotNull(money, a.shopName).joinToString(" · "); chip = "แนบสลิป"; tiers = 0; hot = true
                actions = if (s.renew == true) listOf(LiveAction.SLIP, LiveAction.RENEW) else listOf(LiveAction.SLIP)
            }
            "payshop" -> {
                title = money?.let { "จ่าย $it ในเป๋าตัง" } ?: "จ่ายในเป๋าตัง"
                sub = "จ่ายแล้วกลับมากดยืนยัน"; chip = "รอจ่าย"; tiers = 0; hot = true
                actions = listOf(LiveAction.ORDER)
            }
            "waiting" -> {
                val min = s.waited?.takeIf { it > 0 && !stale }
                title = if (min != null) "ร้านยังไม่รับออเดอร์" else "รอร้านรับออเดอร์"
                sub = if (min != null) "รอมา $min นาทีแล้ว" else tagged
                chip = "รอร้าน"; tiers = 1
                if (min != null) actions = listOf(LiveAction.CHAT)
            }
            "answer" -> { title = "ร้านรอคำตอบจากคุณ"; sub = "ร้านเสนอเปลี่ยนเมนู"; chip = "ตอบร้าน"; tiers = 2; hot = true; actions = listOf(LiveAction.CHAT) }
            "next" -> { title = "คิวถัดไปคือคุณ"; sub = tagged; chip = "คิวถัดไป"; tiers = 2 }
            "ready" -> {
                title = if (a.method == "pickup") "พร้อมรับแล้ว" else "อาหารพร้อมแล้ว"
                sub = a.shopName
                if (s.pin != null) { cap = "รหัสรับ"; big = s.pin }
                chip = s.pin ?: "พร้อมแล้ว"; tiers = 3; hot = true
                actions = listOf(if (a.lat == null || a.lng == null) LiveAction.ORDER else LiveAction.WAY, LiveAction.CHAT)
            }
            "out" -> {
                title = "กำลังไปส่ง"; sub = a.shopName
                if (s.left != null) { cap = "ออกจากร้าน"; big = timeText(s.left) }
                chip = "ไปส่งแล้ว"; tiers = 3; actions = listOf(LiveAction.CHAT, LiveAction.ORDER)
            }
            "here" -> { title = "คนส่งมาถึงแล้ว"; sub = "ออกมารับได้เลย"; chip = "ถึงแล้ว"; tiers = 3; hot = true; actions = listOf(LiveAction.CHAT, LiveAction.ORDER) }
            "done" -> {
                title = when (a.method) { "delivery" -> "ส่งถึงแล้ว"; "dinein" -> "เสิร์ฟแล้ว"; else -> "รับของแล้ว" }
                sub = a.shopName; chip = "เรียบร้อย"; tiers = 3; actions = listOf(LiveAction.ORDER)
            }
            "cancelled" -> { title = "ออเดอร์ถูกยกเลิก"; sub = tagged; chip = "ยกเลิก"; tiers = 1; actions = listOf(LiveAction.ORDER) }
            // cooking และขั้นใหม่ที่แอปรุ่นนี้ยังไม่รู้จัก
            else -> {
                title = "ร้านกำลังทำ"; sub = tagged; tiers = 2
                val n = s.ahead?.takeIf { it > 0 && !stale && phase == "cooking" }
                if (n != null) { cap = "ก่อนหน้าคุณ"; big = "$n คิว" }
                chip = if (n != null) "อีก $n คิว" else "กำลังทำ"
            }
        }
    }

    companion object {
        fun steps(method: String) = listOf("ร้านรับ", "กำลังทำ", when (method) { "delivery" -> "ไปส่ง"; "dinein" -> "เสิร์ฟ"; else -> "พร้อมรับ" })
        /** สตางค์ → "100฿" หรือ "100.50฿" */
        fun money(satang: Int) = (if (satang % 100 == 0) "${satang / 100}" else "%.2f".format(java.util.Locale.US, satang / 100.0)) + "฿"
    }
}

val OrderDetail.Live.unpaid get() = phase in setOf("pay", "payshop", "slip")
val OrderDetail.Live.ended get() = phase == "done" || phase == "cancelled"
