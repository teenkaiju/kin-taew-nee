package com.kintaewnee.shop.store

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
import com.kintaewnee.shop.api.Encoded
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import kotlin.math.max
import kotlin.math.roundToInt

/** ย่อและบีบรูปก่อนส่งขึ้นเซิร์ฟเวอร์ (WebP ในเครื่อง · ขนาดเหมือนเว็บร้าน) · รูปร้าน/เมนูส่งรูปเล็กไปด้วย */
object ImageEncoder {
    suspend fun slip(context: Context, uri: Uri): Encoded = encode(load(context, uri, 2400), 1080, 65, gray = true)
    /** รูปในแชท: รูปเต็ม 1280px และรูปเล็ก 320px (store/ChatPhotoStore.kt) */
    suspend fun chatPhoto(context: Context, uri: Uri): ChatPhoto = chatPhoto(load(context, uri, 2560))
    suspend fun chatPhoto(b: Bitmap): ChatPhoto {
        val k = minOf(1f, 1280f / max(b.width, b.height))
        return ChatPhoto(encode(b, 1280, 75), encode(b, 320, 70), max(1, (b.width * k).roundToInt()), max(1, (b.height * k).roundToInt()))
    }
    suspend fun payQr(context: Context, uri: Uri): Encoded = encode(load(context, uri, 2000), 1000, 92)
    suspend fun shopPhoto(b: Bitmap): Pair<Encoded, Encoded> = encode(b, 1200, 82) to encode(b, 480, 75)
    suspend fun menuPhoto(b: Bitmap): Pair<Encoded, Encoded> = encode(b, 800, 82) to encode(b, 320, 75)
    suspend fun banner(b: Bitmap): Encoded = encode(b, 1200, 82)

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

}

/** สร้างรูป QR จากข้อความ (QR โต๊ะ) */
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
