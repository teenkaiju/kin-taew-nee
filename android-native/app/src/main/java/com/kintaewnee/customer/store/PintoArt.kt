package com.kintaewnee.customer.store

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF

/** ปิ่นโต 3 ชั้นเป็นรูปบิตแมป สำหรับแจ้งเตือนสดและวิดเจ็ต (ใช้ Compose ไม่ได้) · รูปเดียวกับ LivePinto ของ iOS */
object PintoArt {
    const val BRAND = 0xFFC2410C.toInt()
    const val INK = 0xFF111111.toInt()
    const val WHITE = 0xFFFFFFFF.toInt()
    private const val OFF = 0xFFD9D9DE.toInt()
    private const val OFF_BRAND = 0xFFE08A62.toInt()
    private const val OFF_DARK = 0xFF4A4A4E.toInt()

    /** hot = เส้นขาวบนพื้นส้ม · dark = เส้นขาวบนพื้นดำ · back = พื้นการ์ดมนใต้รูป (null = โปร่งใส) */
    fun draw(tiers: Int, px: Int, hot: Boolean, dark: Boolean = false, back: Int? = null): Bitmap {
        val bmp = Bitmap.createBitmap(px, px, Bitmap.Config.ARGB_8888)
        val cv = Canvas(bmp)
        val p = Paint(Paint.ANTI_ALIAS_FLAG)
        val size = px.toFloat()
        if (back != null) { p.color = back; cv.drawRoundRect(RectF(0f, 0f, size, size), size * 0.24f, size * 0.24f, p) }
        val full = if (hot || dark) WHITE else INK
        val empty = if (hot) OFF_BRAND else if (dark) OFF_DARK else OFF
        val now = if (hot) WHITE else if (dark) 0xFFFF8A5B.toInt() else BRAND
        // ช่องวาดเดิม 132 × 158 จุด เริ่มที่ (62, 54)
        val k = size * (if (back != null) 0.72f else 1f) / 158f
        cv.translate((size - 132 * k) / 2 - 62 * k, (size - 158 * k) / 2 - 54 * k)
        cv.scale(k, k)
        p.style = Paint.Style.STROKE; p.strokeWidth = 9f; p.strokeCap = Paint.Cap.ROUND; p.color = full
        cv.drawPath(Path().apply {
            moveTo(74f, 200f); lineTo(74f, 106f); quadTo(74f, 100f, 80f, 100f); lineTo(176f, 100f); quadTo(182f, 100f, 182f, 106f); lineTo(182f, 200f)
            moveTo(110f, 98f); lineTo(110f, 82f); arcTo(RectF(110f, 64f, 146f, 100f), 180f, 180f); lineTo(146f, 98f)
        }, p)
        p.style = Paint.Style.FILL
        listOf(177f, 149f, 120f).forEachIndexed { i, y ->
            p.color = if (i < tiers) (if (i == tiers - 1) now else full) else empty
            cv.drawRoundRect(RectF(81f, y, 175f, y + 8), 4f, 4f, p)
            cv.drawRoundRect(RectF(85f, y + 4, 171f, y + 25), 7f, 7f, p)
        }
        return bmp
    }
}
