package com.kintaewnee.customer.ui

import com.kintaewnee.customer.Config
import java.text.DecimalFormat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

// ตัวจัดรูปแบบใช้ซ้ำต่อ thread (สร้างใหม่ช้า และถูกเรียกหลายครั้งต่อการ์ดตอนเลื่อน)
private val wholeBaht = ThreadLocal.withInitial { DecimalFormat("#,##0") }
private val bahtSatang = ThreadLocal.withInitial { DecimalFormat("#,##0.00") }

/** สตางค์ → "45฿" หรือ "45.50฿" */
fun baht(satang: Int): String {
    val f = (if (satang % 100 == 0) wholeBaht else bahtSatang).get()!!
    return f.format(satang / 100.0) + "฿"
}

/** Unix วินาที → "12:30" */
fun timeText(sec: Long): String = SimpleDateFormat("HH:mm", Locale("th", "TH")).format(Date(sec * 1000))

fun timeText(sec: Int): String = timeText(sec.toLong())

/** ใส่ปี พ.ศ. ท้ายวันที่ (ปฏิทินไทยของ SimpleDateFormat บน Android ให้ปี ค.ศ.) เช่น "ธันวาคม 2569" · short = "ธ.ค. 69" */
fun withThaiYear(date: Date, pattern: String, zone: java.util.TimeZone, short: Boolean = false): String {
    val year = java.util.Calendar.getInstance(zone, Locale.US).apply { time = date }.get(java.util.Calendar.YEAR) + 543
    return SimpleDateFormat(pattern, Locale("th", "TH")).apply { timeZone = zone }.format(date) + " " + if (short) "%02d".format(Locale.US, year % 100) else "$year"
}

/** ตัวอักษรแรกสำหรับวงกลมแทนรูป: ข้ามสระหน้า (เ แ โ ใ ไ) และเครื่องหมาย เช่น "เจ" → "จ" (src/lib/initial.ts) */
val String.initial: String get() = firstOrNull { it in '\u0E01'..'\u0E2E' || it in 'a'..'z' || it in 'A'..'Z' || it in '0'..'9' }?.uppercase() ?: "?"

/** Unix วินาที → "15 ธ.ค. 12:30" */
fun dateTimeText(sec: Long): String = SimpleDateFormat("d MMM HH:mm", Locale("th", "TH")).format(Date(sec * 1000))

/** ที่อยู่รูปจาก API ("/api/img/..." หรือ https://...) → URL เต็ม */
fun imageUrl(path: String?): String? {
    if (path.isNullOrEmpty()) return null
    if (path.startsWith("http")) return path
    return Config.SITE_ORIGIN + (if (path.startsWith("/")) path else "/$path")
}

/** รูปเล็กสำหรับการ์ด (?s=sm) */
fun thumbUrl(path: String?): String? {
    val u = imageUrl(path) ?: return null
    if (!u.contains("/api/img/")) return u
    return if (u.contains("?")) "$u&s=sm" else "$u?s=sm"
}

fun nowSec(): Long = System.currentTimeMillis() / 1000

object Labels {
    private val status = mapOf(
        "pending_payment" to "รอจ่ายเงิน",
        "awaiting_slip" to "รอแนบสลิป",
        "slip_review" to "รอร้านรับ",
        "preparing" to "กำลังทำ",
        "ready" to "พร้อมรับ",
        "delivering" to "กำลังไปส่ง",
        "delivered" to "ส่งถึงแล้ว",
        "served" to "เสิร์ฟแล้ว",
        "completed" to "เสร็จสิ้น",
        "cancelled" to "ยกเลิกแล้ว",
        "rejected" to "ร้านปฏิเสธออเดอร์",
    )
    private val method = mapOf("pickup" to "รับที่ร้าน", "delivery" to "ร้านส่ง", "dinein" to "กินที่ร้าน")
    fun status(s: String) = status[s] ?: s
    fun method(m: String) = method[m] ?: m
}
