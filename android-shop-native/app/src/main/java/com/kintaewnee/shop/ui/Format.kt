package com.kintaewnee.shop.ui

import com.kintaewnee.shop.Config
import com.kintaewnee.shop.api.MyShop
import java.text.DecimalFormat
import java.text.DecimalFormatSymbols
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import kotlin.math.roundToInt

// ตัวช่วยแสดงเงินและเวลา · เงินเป็นสตางค์ · เวลาเป็น Unix วินาที · วันและเวลาเปิดร้านคิดตามเวลาไทยเสมอ

private val decimal = DecimalFormat("#,##0.##", DecimalFormatSymbols(Locale.US))

/** สตางค์ → "45฿" หรือ "45.5฿" */
fun baht(satang: Int): String = synchronized(decimal) { decimal.format(satang / 100.0) } + "฿"

/** 12345 → "12,345" */
fun num(v: Int): String = synchronized(decimal) { decimal.format(v.toLong()) }

/** สตางค์ → ข้อความในช่องกรอก เช่น 4550 → "45.5" */
fun bahtInput(satang: Int): String = if (satang % 100 == 0) (satang / 100).toString() else (satang / 100.0).toString()

/** ข้อความในช่องกรอก (บาท) → สตางค์ · ว่างหรือไม่ใช่ตัวเลข = null */
fun satang(text: String): Int? {
    val v = text.replace(",", "").trim().toDoubleOrNull() ?: return null
    if (!v.isFinite() || kotlin.math.abs(v) >= 10_000_000) return null
    return (v * 100).roundToInt()
}

/** 1.0 → "1" · 1.5 → "1.5" */
fun short(v: Double): String = if (v == Math.rint(v)) v.toLong().toString() else v.toString()

fun nowSec(): Long = System.currentTimeMillis() / 1000

object BKK {
    val zone: TimeZone = TimeZone.getTimeZone("Asia/Bangkok")
    private val th = Locale("th", "TH")
    private val cache = HashMap<String, SimpleDateFormat>()

    fun text(sec: Long, format: String): String = synchronized(cache) {
        cache.getOrPut(format) { SimpleDateFormat(format, th).apply { timeZone = zone } }.format(Date(sec * 1000))
    }

    fun time(sec: Long) = text(sec, "HH:mm")
    fun day(sec: Long) = text(sec, "d MMM")
    fun dayTime(sec: Long) = text(sec, "d MMM HH:mm")

    private fun iso() = SimpleDateFormat("yyyy-MM-dd", Locale.US).apply { timeZone = zone }

    /** วินาที → "2026-12-24" */
    fun ymd(sec: Long): String = iso().format(Date(sec * 1000))

    /** "2026-12-24" → วินาทีของ 00:00 เวลาไทย */
    fun sec(ymd: String): Long? = runCatching { iso().parse(ymd)!!.time / 1000 }.getOrNull()
    val today: String get() = ymd(nowSec())
    fun addDays(ymd: String, n: Int): String = sec(ymd)?.let { ymd(it + n * 86400L) } ?: ymd

    /** วันในสัปดาห์ (0 = อาทิตย์) และนาทีของวัน */
    fun clock(sec: Long): Pair<Int, Int> {
        val local = sec + 7 * 3600
        return ((local / 86400 + 4) % 7).toInt() to ((local % 86400) / 60).toInt()
    }

    fun isToday(sec: Long) = ymd(sec) == today

    /** "12:52" วันนี้ · "เมื่อวาน" · "8 ธ.ค." */
    fun relative(sec: Long): String {
        val d = ymd(sec)
        val t = today
        return when (d) {
            t -> time(sec)
            addDays(t, -1) -> "เมื่อวาน"
            else -> day(sec)
        }
    }
}

/** นาทีของวัน → "09:30" */
fun hhmm(minute: Int): String = String.format(Locale.US, "%02d:%02d", minute / 60, minute % 60)

/** เวลาที่รอ: 9 → "9 นาที" · 395 → "6 ชม. 35 นาที" · ครบวันบอกแค่วัน (ตรงกับ waitText ใน iOS และเว็บ) */
fun waitText(m: Long): String = when {
    m < 60 -> "$m นาที"
    m >= 1440 -> "${m / 1440} วัน"
    m % 60 == 0L -> "${m / 60} ชม."
    else -> "${m / 60} ชม. ${m % 60} นาที"
}

/** ช่วงนัดรับ 15 นาที เช่น "12:15–12:30" */
fun slotText(at: Long): String = "${BKK.time(at)}–${BKK.time(at + 15 * 60)}"

/** เลขคิว 7 → "07" */
fun queueLabel(n: Int): String = String.format(Locale.US, "%02d", n)

/** ที่อยู่รูปจาก API ("/api/img/..." หรือ https://...) → URL เต็ม */
fun imageUrl(path: String?): String? = when {
    path.isNullOrEmpty() -> null
    path.startsWith("http") -> path
    path.startsWith("/api/") -> Config.apiOrigin + path
    else -> Config.CUSTOMER_ORIGIN + (if (path.startsWith("/")) path else "/$path")
}

/** รูปเล็กสำหรับแถวรายการ (เบากว่ารูปเต็ม · src/lib/thumb.ts) */
fun thumb(path: String?): String? = if (path != null && path.startsWith("/api/img/")) "$path?s=sm" else path

val dayNames = listOf("อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์")
val dayShort = listOf("อา", "จ", "อ", "พ", "พฤ", "ศ", "ส")
val cuisines = listOf("ข้าวมันไก่", "ก๋วยเตี๋ยว", "ตามสั่ง", "ชานม กาแฟ", "ของหวาน", "ของทานเล่น", "อื่นๆ")

/** หมวดในหน้าแรกของแอปลูกค้า (ตรงกับ FOOD_GROUPS ใน shared/dishes.ts) · ร้านเลือกได้ไม่เกิน groupsMax */
val foodGroups = listOf("ข้าวมันไก่", "ข้าวราด", "ก๋วยเตี๋ยว", "ตามสั่ง", "อีสาน", "ชานม กาแฟ", "ของหวาน", "ของทานเล่น")
const val groupsMax = 3

object Labels {
    private val status = mapOf(
        "pending_payment" to "ยังไม่จ่าย",
        "awaiting_slip" to "ยังไม่จ่าย",
        "slip_review" to "รอตรวจสลิป",
        "preparing" to "กำลังทำ",
        "ready" to "พร้อมรับ",
        "delivering" to "กำลังส่ง",
        "delivered" to "ส่งถึงแล้ว",
        "served" to "เสิร์ฟแล้ว",
        "completed" to "เสร็จสิ้น",
        "cancelled" to "ยกเลิกแล้ว",
        "rejected" to "ร้านยกเลิก",
    )
    private val method = mapOf("pickup" to "รับที่ร้าน", "delivery" to "ร้านส่ง", "dinein" to "กินที่ร้าน")
    fun status(s: String) = status[s] ?: s
    fun method(m: String) = method[m] ?: m

    /** ปุ่มขั้นถัดไปของออเดอร์ (ตรงกับ NEXT_LABEL ในเว็บร้าน) */
    fun next(method: String, status: String): String? = when ("$method/$status") {
        "pickup/preparing" -> "ทำเสร็จ · เรียกลูกค้า"
        "pickup/ready" -> "ลูกค้ารับแล้ว"
        "delivery/preparing" -> "ทำเสร็จ · ออกไปส่ง"
        "delivery/delivering" -> "ส่งถึงแล้ว"
        "delivery/delivered" -> "ปิดออเดอร์"
        "dinein/preparing" -> "ทำเสร็จ · เสิร์ฟแล้ว"
        "dinein/served" -> "ปิดออเดอร์"
        else -> null
    }
}

/** สถานะร้านเต็มประโยค */
fun openWords(s: MyShop): String = when {
    s.isOpen -> "เปิดรับออเดอร์อยู่"
    s.billClosed -> "ค้างค่าบริการ ร้านปิดชั่วคราว"
    s.isPaused -> "ปิดรับออเดอร์ชั่วคราว จนกว่าจะกดเปิดเอง"
    else -> s.opensAt?.let { "ร้านปิดอยู่ เปิดเอง ${if (BKK.isToday(it)) "วันนี้ ${BKK.time(it)}" else BKK.dayTime(it)}" } ?: "ปิดร้านอยู่ ลูกค้าสั่งไม่ได้"
}
