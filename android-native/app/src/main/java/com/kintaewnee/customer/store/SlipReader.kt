package com.kintaewnee.customer.store

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import android.net.ConnectivityManager
import com.googlecode.tesseract.android.TessBaseAPI
import com.kintaewnee.customer.Config
import com.kintaewnee.customer.api.Api
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withTimeoutOrNull
import okhttp3.Request
import java.io.File
import java.security.MessageDigest
import java.util.zip.GZIPInputStream
import kotlin.math.max
import kotlin.math.roundToInt

/** อ่านตัวหนังสือบนสลิปในเครื่อง (Tesseract ไทย + อังกฤษ · ไม่ใช้ AI) ให้เซิร์ฟเวอร์เทียบยอด ชื่อผู้รับ และเวลา
 *  คู่กับ SlipReader.readText ของ iOS และ src/lib/slip-ocr.ts ของเว็บ
 *
 *  ไฟล์ตัวอ่านราว 4 MB โหลดครั้งเดียวจากเว็บเรา (ชุดเดียวกับเว็บ) เริ่มโหลดตอนเปิดหน้าจ่ายเงิน
 *  อ่านไม่ได้ โหลดไม่ได้ หรือนานเกิน = null ส่งสลิปได้ตามปกติ */
object SlipReader {
    /** ตรงกับ OCR ใน vite.config.ts */
    private const val FROM = "/ocr/7"
    private const val TIMEOUT_MS = 12_000L
    private const val MAX_SIDE = 1800
    private const val MAX_TEXT = 4000

    /** ภาษา → SHA-256 ของไฟล์หลังคลายแล้ว (@tesseract.js-data 1.0.0 แบบ 4.0.0_best_int) · ไม่ตรง = ไม่ใช้ */
    private val LANGS = mapOf(
        "tha" to "e8cf7af22c02b1cbd1b3a29a76c8e8bacc22c67dac28d8c95a2b40f36c359a70",
        "eng" to "5dc5d8d640a212c9d6184921ba103b186f50e0fed9ee716c53e6b312b400d747",
    )

    // อ่านต่อจนจบแม้คนออกจากหน้าไปแล้ว: ต้องคืนหน่วยความจำของตัวอ่านเองเสมอ
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private val loading = Mutex()
    private val reading = Mutex()

    /** โหลดตัวอ่านไว้ล่วงหน้า · โหมดประหยัดเน็ตไม่โหลดจนกว่าจะแนบสลิป */
    fun warm(context: Context) {
        val app = context.applicationContext
        val net = app.getSystemService(ConnectivityManager::class.java)
        if (net?.isActiveNetworkMetered == true && net.restrictBackgroundStatus == ConnectivityManager.RESTRICT_BACKGROUND_STATUS_ENABLED) return
        scope.launch { runCatching { ready(app) } }
    }

    /** ตัวหนังสือบนสลิปทีละบรรทัดจากบนลงล่าง · ป้ายซ้ายกับค่าขวาอยู่บรรทัดเดียวกัน */
    suspend fun read(context: Context, src: Bitmap): String? {
        val app = context.applicationContext
        val job = Pass()
        val text = scope.async { runCatching { job.run(ready(app), src) }.getOrNull() }
        // นานเกิน หรือคนปิดหน้าไปก่อน: หยุดอ่านทันที ไม่กินแบตต่อ
        return try { withTimeoutOrNull(TIMEOUT_MS) { text.await() } } finally { job.stop() }
    }

    /** อ่าน 1 รูป · สั่งหยุดกลางทางได้ และคืนหน่วยความจำทุกครั้ง */
    private class Pass {
        private var tess: TessBaseAPI? = null
        private var stopped = false

        suspend fun run(data: File, src: Bitmap): String? = reading.withLock {
            val t = synchronized(this) { if (stopped) return null else TessBaseAPI().also { tess = it } }
            try {
                if (!t.init(data.path, LANGS.keys.joinToString("+"), TessBaseAPI.OEM_LSTM_ONLY)) return null
                // ทั้งรูปเป็นก้อนเดียว อ่านเรียงบรรทัด (ค่าเดียวกับที่เว็บใช้)
                t.pageSegMode = TessBaseAPI.PageSegMode.PSM_SINGLE_BLOCK
                t.setImage(flat(src))
                // getHOCRText เป็นคำสั่งเดียวที่ stop() หยุดได้ · อ่านเสร็จแล้ว getUTF8Text ใช้ผลเดิม
                t.getHOCRText(0)
                if (synchronized(this) { stopped }) return null
                t.utF8Text?.trim()?.take(MAX_TEXT)?.ifEmpty { null }
            } finally {
                synchronized(this) { tess = null; t.recycle() }
            }
        }

        fun stop() = synchronized(this) { stopped = true; tess?.stop() }
    }

    /** พื้นขาว ด้านยาวไม่เกิน 1800px (ขนาดเดียวกับเว็บ) */
    private fun flat(src: Bitmap): Bitmap {
        val k = minOf(1f, MAX_SIDE.toFloat() / max(src.width, src.height))
        val out = Bitmap.createBitmap(max(1, (src.width * k).roundToInt()), max(1, (src.height * k).roundToInt()), Bitmap.Config.ARGB_8888)
        Canvas(out).apply { drawColor(Color.WHITE); drawBitmap(src, null, Rect(0, 0, out.width, out.height), Paint(Paint.FILTER_BITMAP_FLAG)) }
        return out
    }

    /** โฟลเดอร์ที่มี tessdata/ ครบทุกภาษา */
    private suspend fun ready(app: Context): File = loading.withLock {
        val root = File(app.noBackupFilesDir, "ocr7")
        val dir = File(root, "tessdata").apply { mkdirs() }
        LANGS.forEach { (lang, sum) ->
            val file = File(dir, "$lang.traineddata")
            if (!file.exists()) fetch(lang, sum, file)
        }
        root
    }

    private fun fetch(lang: String, sum: String, to: File) {
        val part = File(to.path + ".part")
        Api.http.newCall(Request.Builder().url("${Config.SITE_ORIGIN}$FROM/$lang.traineddata.gz").build()).execute().use { res ->
            check(res.isSuccessful) { "ocr $lang ${res.code}" }
            val body = res.body!!.byteStream().buffered()
            // เซิร์ฟเวอร์บางที่คลายให้แล้วระหว่างทาง ดูจากสองไบต์แรก
            body.mark(2)
            val zipped = body.read() == 0x1f && body.read() == 0x8b
            body.reset()
            val hash = MessageDigest.getInstance("SHA-256")
            part.outputStream().use { out ->
                val from = if (zipped) GZIPInputStream(body) else body
                val buf = ByteArray(64 * 1024)
                while (true) {
                    val n = from.read(buf)
                    if (n < 0) break
                    hash.update(buf, 0, n)
                    out.write(buf, 0, n)
                }
            }
            val got = hash.digest().joinToString("") { "%02x".format(it) }
            if (got != sum || !part.renameTo(to)) { part.delete(); error("ocr $lang ไฟล์ไม่ตรง") }
        }
    }
}
