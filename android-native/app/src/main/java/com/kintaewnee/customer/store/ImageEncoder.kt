package com.kintaewnee.customer.store

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.Matrix
import android.graphics.Paint
import android.net.Uri
import android.os.Build
import androidx.exifinterface.media.ExifInterface
import com.google.zxing.BinaryBitmap
import com.google.zxing.DecodeHintType
import com.google.zxing.MultiFormatReader
import com.google.zxing.RGBLuminanceSource
import com.google.zxing.common.HybridBinarizer
import com.kintaewnee.customer.api.Encoded
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import kotlin.math.max
import kotlin.math.roundToInt

/** ย่อและบีบรูปก่อนส่งขึ้นเซิร์ฟเวอร์ (WebP ในเครื่อง · ขนาดเหมือนเว็บและ iOS)
 *  สลิปขาวดำ 1080px q65 · รูปแชท 1280px q75 */
object ImageEncoder {
    suspend fun slip(context: Context, uri: Uri): Encoded = encode(load(context, uri, 2400), 1080, 65, gray = true)
    /** รูปในแชท: รูปเต็ม 1280px และรูปเล็ก 320px (store/ChatPhotoStore.kt) */
    suspend fun chatPhoto(context: Context, uri: Uri): ChatPhoto = chatPhoto(load(context, uri, 2560))
    suspend fun chatPhoto(b: Bitmap): ChatPhoto {
        val k = minOf(1f, 1280f / max(b.width, b.height))
        return ChatPhoto(encode(b, 1280, 75), encode(b, 320, 70), max(1, (b.width * k).roundToInt()), max(1, (b.height * k).roundToInt()))
    }

    /** อ่านรูปจาก Uri ย่อขนาดตอนอ่าน (กันหน่วยความจำเต็ม) และหมุนตาม EXIF */
    suspend fun load(context: Context, uri: Uri, maxSide: Int): Bitmap = withContext(Dispatchers.IO) {
        val cr = context.contentResolver
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        cr.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
        var sample = 1
        while (max(bounds.outWidth, bounds.outHeight) / (sample * 2) >= maxSide) sample *= 2
        val bmp = cr.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = sample }) }
            ?: throw IllegalStateException("อ่านรูปไม่ได้")
        val rotation = runCatching {
            cr.openInputStream(uri)?.use { ExifInterface(it).rotationDegrees } ?: 0
        }.getOrDefault(0)
        if (rotation == 0) bmp else Bitmap.createBitmap(bmp, 0, 0, bmp.width, bmp.height, Matrix().apply { postRotate(rotation.toFloat()) }, true)
    }

    suspend fun encode(src: Bitmap, maxSide: Int, quality: Int, gray: Boolean = false): Encoded = withContext(Dispatchers.Default) {
        val scale = minOf(1f, maxSide.toFloat() / max(src.width, src.height))
        val w = max(1, (src.width * scale).roundToInt())
        val h = max(1, (src.height * scale).roundToInt())
        // วาดลงพื้นขาว (รูปโปร่งใสไม่กลายเป็นดำ) · ขาวดำตามสูตร Rec.601 เหมือนเว็บ
        val out = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(out)
        canvas.drawColor(Color.WHITE)
        val paint = Paint(Paint.FILTER_BITMAP_FLAG).apply {
            if (gray) colorFilter = ColorMatrixColorFilter(
                ColorMatrix(floatArrayOf(
                    0.299f, 0.587f, 0.114f, 0f, 0f,
                    0.299f, 0.587f, 0.114f, 0f, 0f,
                    0.299f, 0.587f, 0.114f, 0f, 0f,
                    0f, 0f, 0f, 1f, 0f,
                ))
            )
        }
        canvas.drawBitmap(src, null, android.graphics.Rect(0, 0, w, h), paint)
        val buf = ByteArrayOutputStream()
        @Suppress("DEPRECATION")
        val format = if (Build.VERSION.SDK_INT >= 30) Bitmap.CompressFormat.WEBP_LOSSY else Bitmap.CompressFormat.WEBP
        if (out.compress(format, quality, buf) && buf.size() > 0) {
            Encoded(buf.toByteArray(), "image/webp")
        } else {
            buf.reset()
            out.compress(Bitmap.CompressFormat.JPEG, quality, buf)
            Encoded(buf.toByteArray(), "image/jpeg")
        }
    }

    /** อ่าน QR บนสลิปในเครื่อง (ส่งข้อความ QR ให้เซิร์ฟเวอร์ตรวจ) · ไม่เจอ = "" */
    suspend fun readQr(src: Bitmap): String = withContext(Dispatchers.Default) {
        fun tryDecode(b: Bitmap): String? {
            val px = IntArray(b.width * b.height)
            b.getPixels(px, 0, b.width, 0, 0, b.width, b.height)
            val bitmap = BinaryBitmap(HybridBinarizer(RGBLuminanceSource(b.width, b.height, px)))
            return runCatching {
                MultiFormatReader().decode(bitmap, mapOf(DecodeHintType.TRY_HARDER to true, DecodeHintType.POSSIBLE_FORMATS to listOf(com.google.zxing.BarcodeFormat.QR_CODE))).text
            }.getOrNull()
        }
        // ลองขนาดเต็ม แล้วลองย่อ (QR เล็กบนรูปใหญ่ บางทีย่อแล้วอ่านง่ายขึ้น)
        tryDecode(src) ?: run {
            val s = 1000f / max(src.width, src.height)
            if (s < 1f) tryDecode(Bitmap.createScaledBitmap(src, (src.width * s).roundToInt(), (src.height * s).roundToInt(), true)) else null
        } ?: ""
    }
}

/** สร้างรูป QR จากข้อความ (QR พร้อมเพย์) */
object QrImage {
    fun bitmap(text: String, size: Int = 720): Bitmap {
        val matrix = com.google.zxing.qrcode.QRCodeWriter().encode(
            text, com.google.zxing.BarcodeFormat.QR_CODE, size, size,
            mapOf(com.google.zxing.EncodeHintType.MARGIN to 1, com.google.zxing.EncodeHintType.ERROR_CORRECTION to com.google.zxing.qrcode.decoder.ErrorCorrectionLevel.M),
        )
        val px = IntArray(size * size) { i -> if (matrix.get(i % size, i / size)) Color.BLACK else Color.WHITE }
        return Bitmap.createBitmap(px, size, size, Bitmap.Config.ARGB_8888)
    }
}
