package com.kintaewnee.shop.store

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.kintaewnee.shop.App
import com.kintaewnee.shop.userMessage
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlin.math.PI
import kotlin.math.exp
import kotlin.math.sin

/** เสียง สั่น และตัวเลือกของเครื่องนี้ */
object Feedback {
    private lateinit var vibrator: Vibrator

    fun init(context: Context) {
        val p = context.getSharedPreferences("ktn.shop", Context.MODE_PRIVATE)
        sound = p.getBoolean("sound", true)
        awake = p.getBoolean("awake", true)
        @Suppress("DEPRECATION")
        vibrator = if (Build.VERSION.SDK_INT >= 31) (context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager).defaultVibrator
        else context.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
    }

    /** เสียงเตือนออเดอร์ใหม่ (ปิดได้ที่หน้าออเดอร์) */
    var sound by mutableStateOf(true)
        private set

    /** เปิดหน้าจอค้างไว้ตอนอยู่หน้าออเดอร์ */
    var awake by mutableStateOf(true)
        private set

    fun updateSound(on: Boolean) { sound = on; save("sound", on) }
    fun updateAwake(on: Boolean) { awake = on; save("awake", on) }
    private fun save(key: String, on: Boolean) =
        App.context.getSharedPreferences("ktn.shop", Context.MODE_PRIVATE).edit().putBoolean(key, on).apply()

    fun tap() = buzz(12)
    fun success() = buzz(30)
    fun warning() = pattern(longArrayOf(0, 200, 120, 200, 120, 300))
    fun error() = pattern(longArrayOf(0, 60, 60, 60))

    private fun buzz(ms: Long) = runCatching { vibrator.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE)) }.let { }
    private fun pattern(p: LongArray) = runCatching { vibrator.vibrate(VibrationEffect.createWaveform(p, -1)) }.let { }
}

/** เสียงกริ่งออเดอร์ใหม่ (สร้างเสียงเอง ไม่ใช้ไฟล์) · ใช้ช่องเสียงปลุก ดังแม้ปิดเสียงเรียกเข้า เพราะครัวต้องได้ยิน */
object Chime {
    private const val RATE = 22050
    private var playing: Job? = null

    fun play(times: Int, force: Boolean = false) {
        if (!force && !Feedback.sound) return
        playing?.cancel()
        playing = App.scope.launch {
            withContext(Dispatchers.Default) {
                val pcm = samples(times)
                val track = runCatching {
                    AudioTrack.Builder()
                        .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
                        .setAudioFormat(AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(RATE).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                        .setTransferMode(AudioTrack.MODE_STATIC)
                        .setBufferSizeInBytes(pcm.size * 2)
                        .build()
                }.getOrNull() ?: return@withContext
                try {
                    track.write(pcm, 0, pcm.size)
                    track.play()
                    delay(pcm.size * 1000L / RATE + 200)
                } finally {
                    track.release()
                }
            }
        }
    }

    /** กริ่งสองโน้ต (A5 → E6) ต่อรอบ 0.7 วินาที */
    private fun samples(times: Int): ShortArray {
        val round = (RATE * 0.7).toInt()
        val out = ShortArray(round * times)
        for (r in 0 until times) for ((start, freq) in listOf(0.0 to 880.0, 0.18 to 1318.5)) {
            val from = (start * RATE).toInt()
            for (i in from until round) {
                val t = (i - from).toDouble() / RATE
                val k = r * round + i
                out[k] = (out[k] + sin(2 * PI * freq * t) * exp(-t * 7) * 0.6 * 32000).coerceIn(-32000.0, 32000.0).toInt().toShort()
            }
        }
        return out
    }
}

/** ข้อความสั้นด้านบนจอ หายเองใน 2.6 วินาที */
object Toast {
    var message by mutableStateOf<String?>(null)
        private set
    private var hide: Job? = null

    fun show(text: String) {
        message = text
        hide?.cancel()
        hide = App.scope.launch {
            delay(2600)
            message = null
        }
    }

    fun show(e: Throwable) = show(userMessage(e))
}
