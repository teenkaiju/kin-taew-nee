package com.kintaewnee.customer.store

import android.content.Context
import android.net.Uri
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.codescanner.GmsBarcodeScannerOptions
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning
import com.kintaewnee.customer.Config
import com.kintaewnee.customer.api.AuthConfig
import java.util.UUID

// สแกน QR ติดโต๊ะ (กินที่ร้าน) · ทำไว้แต่ซ่อน: แสดงเมื่อ GET /auth/config → features.table_scan = true
// (แอดมินเปิดที่หน้า "สถานะระบบ") · กติกาเดียวกับเว็บ shared/table.ts และ src/lib/table.ts

/** ร้านและโต๊ะที่ได้จากคิวอาร์ */
data class ScannedTable(val shopId: String, val label: String)

object TableQR {
    /** ชื่อโต๊ะยาวสุด (ตรงกับ TABLE_LABEL_MAX) */
    const val LABEL_MAX = 20

    /** เปิดสแกน QR โต๊ะในแอปไหม (ค่าเริ่มต้นปิด · โหลด config ไม่ได้ = ปิด) */
    fun enabled(cfg: AuthConfig?): Boolean = cfg?.features?.tableScan == true

    /** ที่อยู่เว็บลูกค้าที่ลิงก์ในคิวอาร์โต๊ะใช้ได้ */
    fun origins(cfg: AuthConfig?): List<String> = cfg?.tableQrOrigins ?: listOf(Config.SITE_ORIGIN)

    private fun hidden(cp: Int) = cp <= 0x1f || cp in 0x7f..0x9f || cp in 0x200b..0x200f || cp in 0x2028..0x202e || cp in 0x2066..0x2069 || cp == 0xfeff

    /** เหมือน normalizeTableLabel: อักขระควบคุม/มองไม่เห็น → ช่องว่าง · ยุบช่องว่าง · ตัดหัวท้าย · ไม่เกิน 20 ตัว */
    fun normalize(raw: String?): String? {
        if (raw == null) return null
        val sb = StringBuilder()
        raw.codePoints().forEach { cp -> if (hidden(cp)) sb.append(' ') else sb.appendCodePoint(cp) }
        val clean = sb.toString().trim().split(Regex("\\s+")).filter { it.isNotEmpty() }.joinToString(" ")
        val cps = clean.codePoints().toArray()
        val cut = String(cps, 0, minOf(cps.size, LABEL_MAX)).trim()
        return cut.ifEmpty { null }
    }

    /** เหมือน parseTableQr: ต้องเป็น https ของเว็บลูกค้า · path /s/<shopId> · มี ?table= ที่ใช้ได้ */
    fun parse(text: String, origins: List<String>): ScannedTable? {
        val uri = runCatching { Uri.parse(text.trim()) }.getOrNull() ?: return null
        if (uri.scheme != "https") return null
        val host = uri.host?.lowercase() ?: return null
        val origin = "https://$host" + if (uri.port != -1) ":${uri.port}" else ""
        if (origin !in origins) return null
        val parts = (uri.encodedPath ?: return null).split("/")
        // "/s/<id>" หรือ "/s/<id>/" → ["", "s", id] หรือ ["", "s", id, ""]
        if (!(parts.size == 3 || (parts.size == 4 && parts[3].isEmpty())) || parts[0].isNotEmpty() || parts[1] != "s") return null
        val shopId = Uri.decode(parts[2]).takeIf { it.isNotEmpty() } ?: return null
        val label = normalize(runCatching { uri.getQueryParameter("table") }.getOrNull()) ?: return null
        return ScannedTable(shopId, label)
    }

    /**
     * เปิดตัวสแกนของ Google Play services (ไม่ต้องขอสิทธิ์กล้องเอง) · ได้คิวอาร์ของเรา = onFound
     * ยกเลิก = ไม่ทำอะไร · คิวอาร์อื่น/สแกนไม่ได้ = onError พร้อมข้อความ
     */
    fun scan(ctx: Context, origins: List<String>, onFound: (ScannedTable) -> Unit, onError: (String) -> Unit) {
        val options = GmsBarcodeScannerOptions.Builder().setBarcodeFormats(Barcode.FORMAT_QR_CODE).enableAutoZoom().build()
        GmsBarcodeScanning.getClient(ctx, options).startScan()
            .addOnSuccessListener { code ->
                val t = code.rawValue?.let { parse(it, origins) }
                if (t != null) onFound(t) else onError("คิวอาร์นี้ไม่ใช่คิวอาร์ติดโต๊ะของร้านในกินแถวนี้")
            }
            .addOnFailureListener { onError("เปิดตัวสแกนไม่ได้ ลองใหม่อีกครั้ง") }
    }
}

/** โต๊ะที่นั่งอยู่ (ที่เก็บเดียวกับ tableSession ใน CheckoutScreen · 4 ชม.) */
object TableSeat {
    private fun prefs(ctx: Context) = ctx.getSharedPreferences("ktn.tables", Context.MODE_PRIVATE)

    fun current(ctx: Context, shopId: String): String? {
        val p = prefs(ctx)
        val now = System.currentTimeMillis() / 1000
        if (now - p.getLong("$shopId.at", 0) >= 4 * 3600) return null
        return p.getString("$shopId.label", null)
    }

    /** เหมือน scanTable บนเว็บ: โต๊ะเดิม = ใช้รอบเดิม (สั่งเพิ่ม) · โต๊ะใหม่ = เริ่มรอบใหม่ */
    fun scan(ctx: Context, t: ScannedTable) {
        if (current(ctx, t.shopId) == t.label) return
        prefs(ctx).edit()
            .putString("${t.shopId}.label", t.label)
            .putString("${t.shopId}.sid", UUID.randomUUID().toString())
            .putLong("${t.shopId}.at", System.currentTimeMillis() / 1000)
            .apply()
    }
}
