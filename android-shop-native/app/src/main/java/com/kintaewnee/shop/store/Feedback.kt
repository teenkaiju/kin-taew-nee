package com.kintaewnee.shop.store

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.MediaPlayer
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.util.Log
import androidx.annotation.RawRes
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.kintaewnee.shop.App
import com.kintaewnee.shop.BuildConfig
import com.kintaewnee.shop.R
import com.kintaewnee.shop.userMessage
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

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

/** เสียงในแอปร้าน (ไฟล์ใน res/raw ชุดเดียวกับ iOS และเว็บ) · ใช้ช่องเสียงปลุก ดังแม้ปิดเสียงเรียกเข้า เพราะครัวต้องได้ยิน */
object Chime {
    enum class Name(@param:RawRes val res: Int, val alert: Boolean = false) {
        /** ออเดอร์ใหม่ (ในไฟล์มีครบ 3 รอบ) */
        NewOrder(R.raw.sound_new_order, alert = true),
        /** ออเดอร์รอตรวจสลิปนาน */
        Waiting(R.raw.sound_waiting, alert = true),
        Chat(R.raw.sound_chat),
        /** กดรับออเดอร์หรือเลื่อนขั้นสำเร็จ */
        Done(R.raw.sound_done),
        Error(R.raw.sound_error),
    }

    private var player: MediaPlayer? = null
    private var current: Name? = null

    fun play(name: Name, force: Boolean = false) {
        if (!force && !Feedback.sound) return
        App.scope.launch(Dispatchers.IO) { runCatching { start(name) } }
    }

    /** เสียงใหม่แทนเสียงเก่า ยกเว้นแชทไม่ตัดเสียงออเดอร์ใหม่ */
    @Synchronized
    private fun start(name: Name) {
        if (name == Name.Chat && current?.alert == true) return
        player?.release()
        player = null
        current = null
        val attrs = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()
        val manager = App.context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        val p = MediaPlayer.create(App.context, name.res, attrs, manager.generateAudioSessionId()) ?: return
        player = p
        current = name
        p.setOnCompletionListener { finished(it) }
        p.setOnErrorListener { mp, _, _ -> finished(mp); true }
        p.start()
        if (BuildConfig.DEBUG) Log.i("KTN", "CHIME ${name.name} ${if (p.isPlaying) "playing" else "silent"}")
    }

    /** หยุดเสียงที่กำลังดัง (กดรับหรือกดดูทีหลัง) */
    fun stop() { App.scope.launch(Dispatchers.IO) { release() } }

    @Synchronized
    private fun release() {
        player?.release()
        player = null
        current = null
    }

    @Synchronized
    private fun finished(p: MediaPlayer) {
        p.release()
        if (player !== p) return
        player = null
        current = null
    }
}

/** ข้อความสั้นด้านบนจอ หายเองใน 2.6 วินาที */
object Toast {
    var message by mutableStateOf<String?>(null)
        private set
    /** ทำสำเร็จ: มือถือขึ้นเครื่องหมายถูกหน้าข้อความ */
    var good by mutableStateOf(false)
        private set
    /** ปุ่ม "เลิกทำ" ท้ายข้อความ (มี = ค้าง 5 วินาที) */
    var undo by mutableStateOf<(() -> Unit)?>(null)
        private set
    /** ยกข้อความ (มือถือ) ให้พ้นแถบที่ลอยอยู่ด้านล่าง หน่วย dp */
    var lift by mutableIntStateOf(0)
    private var hide: Job? = null

    fun show(text: String, good: Boolean = false, undo: (() -> Unit)? = null) {
        this.good = good
        this.undo = undo
        message = text
        hide?.cancel()
        hide = App.scope.launch {
            delay(if (undo == null) 2600 else 5000)
            message = null
        }
    }

    /** กดเลิกทำแล้วปิดข้อความทันที */
    fun runUndo() {
        val work = undo
        hide?.cancel()
        message = null
        undo = null
        work?.invoke()
    }

    fun show(e: Throwable) = show(userMessage(e))
}
