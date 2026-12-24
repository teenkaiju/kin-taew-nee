package com.kintaewnee.customer.store

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.MediaPlayer
import android.os.SystemClock
import androidx.annotation.RawRes
import com.kintaewnee.customer.R
import kotlin.concurrent.thread

/**
 * เสียงในแอปลูกค้า (ไฟล์ใน res/raw ชุดเดียวกับ iOS และเว็บ) · เงียบเมื่อเครื่องปิดเสียงหรือสั่น · ปิดได้ใน ตั้งค่าแอป
 * กฎว่าเหตุการณ์ไหนมีเสียง: shared/order-sounds.ts
 */
object Sounds {
    enum class Name(@param:RawRes val res: Int) {
        /** อาหารพร้อม หรือส่งถึงแล้ว */
        Ready(R.raw.sound_ready),
        /** ส่งสลิปแล้ว / แจ้งจ่ายแล้ว */
        Paid(R.raw.sound_paid),
        Shake(R.raw.sound_shake),
        Chat(R.raw.sound_chat),
        Error(R.raw.sound_error),
    }

    private lateinit var app: Context
    private var player: MediaPlayer? = null
    private var last: Pair<Name, Long>? = null

    fun init(context: Context) { app = context.applicationContext }

    /** เตรียมไฟล์นอกเธรดหลัก ไม่ให้หน้าจอสะดุด */
    fun play(name: Name) {
        if (!AppPrefs.sound.value) return
        thread(name = "ktn-sound") { runCatching { start(name) } }
    }

    @Synchronized
    private fun start(name: Name) {
        val manager = app.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        if (manager.ringerMode != AudioManager.RINGER_MODE_NORMAL) return
        // เสียงเดิมซ้ำใน 2 วินาที = ครั้งเดียว
        val now = SystemClock.elapsedRealtime()
        last?.let { (n, at) -> if (n == name && now - at < 2000) return }
        last = name to now
        player?.release()
        player = null
        val usage = if (name == Name.Ready || name == Name.Chat) AudioAttributes.USAGE_NOTIFICATION else AudioAttributes.USAGE_ASSISTANCE_SONIFICATION
        val attrs = AudioAttributes.Builder().setUsage(usage).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()
        val p = MediaPlayer.create(app, name.res, attrs, manager.generateAudioSessionId()) ?: return
        player = p
        p.setOnCompletionListener { finished(it) }
        p.setOnErrorListener { mp, _, _ -> finished(mp); true }
        p.start()
    }

    @Synchronized
    private fun finished(p: MediaPlayer) {
        p.release()
        if (player === p) player = null
    }

    /** สถานะออเดอร์เปลี่ยน: ส่งสลิปแล้ว และอาหารพร้อม/ส่งถึง มีเสียง · ร้านรับออเดอร์และกำลังไปส่ง = เงียบ */
    fun status(before: String?, now: String) {
        if (before == null || before == now) return
        if (before == "pending_payment" || before == "awaiting_slip") {
            if (now == "slip_review" || now == "preparing") play(Name.Paid)
        } else if (now == "ready" || now == "delivered") {
            play(Name.Ready)
        }
    }
}
