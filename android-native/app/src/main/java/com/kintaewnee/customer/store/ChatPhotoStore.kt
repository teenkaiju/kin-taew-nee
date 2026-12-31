package com.kintaewnee.customer.store

import android.content.ContentValues
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.os.Build
import android.provider.MediaStore
import android.util.LruCache
import com.kintaewnee.customer.api.Api
import com.kintaewnee.customer.api.Encoded
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlin.math.max
import kotlin.math.min

/** รูปในแชทพร้อมส่ง: รูปเต็ม + รูปเล็ก 320px ที่โชว์ในห้อง + ขนาด (อีกฝั่งจองที่ไว้ก่อนรูปโหลดเสร็จ) */
class ChatPhoto(val file: Encoded, val thumb: Encoded, val w: Int, val h: Int) {
    val fields: Map<String, String> get() = mapOf("w" to w.toString(), "h" to h.toString())
}

/** โหลดรูปในแชทพร้อม token แล้วเก็บไว้ในหน่วยความจำ · รูปเล็กกับรูปเต็มเก็บแยกกัน รูปเต็มไม่ดันรูปเล็กในห้องออก · คู่กับ ChatPhotoStore ใน ChatPhotos.swift
 *  ไฟล์นี้เหมือนกันทั้งแอปลูกค้าและแอปร้าน */
object ChatPhotoStore {
    private const val THUMB = "?s=1"
    private val heap = Runtime.getRuntime().maxMemory()
    private val small = cache(min(24L * 1024 * 1024, heap / 10))
    private val full = cache(heap / 5)

    private fun cache(bytes: Long) = object : LruCache<String, Bitmap>(bytes.toInt()) {
        override fun sizeOf(key: String, value: Bitmap) = value.allocationByteCount
    }

    fun cached(path: String, thumb: Boolean): Bitmap? = (if (thumb) small else full).get(path)

    /** เพิ่งส่งถึง: ใช้รูปในเครื่องต่อ ไม่ต้องโหลดกลับมา */
    fun keep(thumb: Encoded, path: String) {
        BitmapFactory.decodeByteArray(thumb.data, 0, thumb.data.size)?.let { small.put(path, it) }
    }

    /** null = โหลดไม่ได้ */
    suspend fun load(path: String, thumb: Boolean): Bitmap? {
        cached(path, thumb)?.let { return it }
        val bytes = try { Api.raw(if (thumb) path + THUMB else path) } catch (e: CancellationException) { throw e } catch (e: Exception) { return null }
        // เซิร์ฟเวอร์ส่งรูปเต็มมาแทนได้ (รูปเก่าไม่มีรูปเล็ก) จึงย่อตามช่องที่ใช้จริง
        val side = if (thumb) 480 else 2048
        val image = withContext(Dispatchers.Default) {
            val o = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size, o)
            var sample = 1
            while (max(o.outWidth, o.outHeight) / (sample * 2) >= side) sample *= 2
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size, BitmapFactory.Options().apply { inSampleSize = sample })
        } ?: return null
        (if (thumb) small else full).put(path, image)
        return image
    }

    /** บันทึกลงคลังรูปของเครื่อง · Android 9 ลงไปต้องขอสิทธิ์เขียนไฟล์ จึงยังบันทึกไม่ได้ */
    val canSave: Boolean get() = Build.VERSION.SDK_INT >= 29

    suspend fun save(ctx: Context, image: Bitmap): Boolean = withContext(Dispatchers.IO) {
        if (Build.VERSION.SDK_INT < 29) return@withContext false
        runCatching {
            val values = ContentValues().apply {
                put(MediaStore.Images.Media.DISPLAY_NAME, "kintaewnee-chat-${System.currentTimeMillis()}.jpg")
                put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg")
                put(MediaStore.Images.Media.RELATIVE_PATH, "Pictures/กินแถวนี้")
            }
            val uri = ctx.contentResolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values) ?: return@runCatching false
            ctx.contentResolver.openOutputStream(uri)?.use { image.compress(Bitmap.CompressFormat.JPEG, 92, it) } ?: false
        }.getOrDefault(false)
    }
}
