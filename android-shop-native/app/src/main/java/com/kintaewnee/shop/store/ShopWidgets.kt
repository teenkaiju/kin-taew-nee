package com.kintaewnee.shop.store

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.util.SizeF
import android.view.View
import android.widget.RemoteViews
import com.kintaewnee.shop.Config
import com.kintaewnee.shop.MainActivity
import com.kintaewnee.shop.R
import com.kintaewnee.shop.api.Api
import com.kintaewnee.shop.ui.BKK
import java.util.Locale
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.Serializable
import okhttp3.Request

/** คำตอบของ GET /widget ฝั่งร้าน · board = เจ้าของและหน้าร้าน · jobs = คนส่ง · none = ยังไม่มีร้านที่เปิดใช้ได้ */
@Serializable
data class ShopSnap(
    val at: Long = 0, val kind: String = "none", val state: String? = null, val wait: Int = 0, val cooking: Int = 0, val ready: Int = 0,
    /** คนส่ง: กำลังส่งกี่จุด และงานทั้งหมด */
    val out: Int = 0, val total: Int = 0, val jobs: List<Job> = emptyList(),
) {
    @Serializable data class Job(val id: String, val code: String, val out: Boolean = false, val place: String, val m: Double? = null) {
        val km: String? get() = m?.let { String.format(Locale.US, "%.1f กม.", it / 1000) }
    }
    val isOpen: Boolean get() = state == "open"
    val stateText: String get() = if (isOpen) "เปิดรับ" else if (state == "paused") "ปิดรับชั่วคราว" else "ปิดร้านอยู่"
}

/** วิดเจ็ตหน้าจอโฮม "หน้าร้านตอนนี้" ปรับตามบทบาท · กติกาและ API: docs/WIDGETS.md · คู่กับ ios-shop/LiveShared/ShopWidget.swift
 *  อ่านด้วยกุญแจของวิดเจ็ตเอง (อ่านอย่างเดียว) ไม่ใช้ token ของแอป · ช้ากว่าแอปได้หลายนาที ใช้แทนเสียงออเดอร์ใหม่ไม่ได้
 *  โหลดใหม่: ทุก 15 นาทีเมื่อมีออเดอร์หรืองาน 30 นาทีเมื่อไม่มี + ทันทีเมื่อจำนวนเปลี่ยนตอนเปิดแอป และตอนออกจากแอป */
object ShopWidgets {
    /** กว้างเท่านี้ขึ้นไปใช้แบบกลาง (dp) */
    private const val WIDE = 250
    const val TICK = "com.kintaewnee.shop.WIDGET_TICK"
    const val BOARD = "widget/board"
    const val JOB = "widget/job/"

    private lateinit var app: Context
    private lateinit var prefs: SharedPreferences
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val lock = Mutex()
    private var seen = ""
    @Volatile private var last = 0L
    @Volatile private var queued = false

    fun init(context: Context) {
        app = context.applicationContext
        prefs = app.getSharedPreferences("ktn.widget", Context.MODE_PRIVATE)
    }

    private val ids: IntArray get() = AppWidgetManager.getInstance(app).getAppWidgetIds(ComponentName(app, ShopWidget::class.java))

    /** จำนวนที่โชว์บนวิดเจ็ตเปลี่ยนระหว่างเปิดแอป */
    fun changed(key: String) {
        if (seen == key) return
        seen = key
        refresh()
    }

    /** โหลดใหม่ (เรียกได้บ่อย: เรียกถี่กว่า 10 วินาทีรวมเป็นครั้งเดียว เว้นแต่ now) */
    fun refresh(now: Boolean = false, done: () -> Unit = {}) {
        if (ids.isEmpty()) return done()
        val wait = if (now) 0 else (last + 10_000 - System.currentTimeMillis()).coerceAtLeast(0)
        if (wait > 0 && queued) return done()
        queued = true
        scope.launch {
            try {
                delay(wait)
                queued = false
                last = System.currentTimeMillis()
                lock.withLock { draw(load()) }
            } finally { done() }
        }
    }

    /** ออกจากระบบ: วิดเจ็ตว่างทันที (หลังบ้านยกเลิกกุญแจเอง) */
    fun forget() {
        prefs.edit().clear().apply()
        seen = ""
        draw(null)
    }

    @Serializable private data class Key(val token: String)

    /** null = ยังไม่ล็อกอิน หรือยังไม่เคยโหลดได้เลย */
    private suspend fun load(): ShopSnap? {
        val base = Config.apiBase
        var token = prefs.getString("token", null)?.takeIf { prefs.getString("base", null) == base }
        if (token == null) {
            if (!Api.tokens.hasRefreshToken) return null
            token = runCatching { Api.post<Key>("/widget/token", mapOf("site" to "shop")).token }.getOrNull() ?: return null
            // ออกจากระบบระหว่างรอ = อย่าเก็บ
            if (!Api.tokens.hasRefreshToken) return null
            prefs.edit().remove("last").putString("token", token).putString("base", base).apply()
        }
        runCatching {
            Api.http.newCall(Request.Builder().url("$base/widget").header("X-Widget-Token", token).build()).execute().use {
                if (it.code == 401) { if (prefs.getString("token", null) == token) prefs.edit().clear().apply(); return null }
                val text = it.body?.string().orEmpty()
                if (it.code == 200) {
                    val snap = Api.json.decodeFromString<ShopSnap>(text)
                    // ออกจากระบบระหว่างรอ = ห้ามวาดของบัญชีเดิม
                    if (prefs.getString("token", null) != token) return null
                    prefs.edit().putString("last", text).apply()
                    return snap
                }
            }
        }
        // เน็ตหลุด: ใช้คำตอบล่าสุด (มีเวลาบอกบนวิดเจ็ต)
        return prefs.getString("last", null)?.let { runCatching { Api.json.decodeFromString<ShopSnap>(it) }.getOrNull() }
    }

    private fun draw(snap: ShopSnap?) {
        val ids = ids
        if (ids.isEmpty()) return
        val m = AppWidgetManager.getInstance(app)
        val small = small(snap)
        val medium = medium(snap)
        for (id in ids) {
            val v = if (Build.VERSION.SDK_INT >= 31) RemoteViews(mapOf(SizeF(100f, 100f) to small, SizeF(WIDE.toFloat(), 100f) to medium))
            else if (m.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH) >= WIDE) medium else small
            m.updateAppWidget(id, v)
        }
        val busy = snap != null && snap.wait + snap.cooking + snap.ready + snap.total > 0
        app.getSystemService(AlarmManager::class.java).set(AlarmManager.RTC, System.currentTimeMillis() + (if (busy) 15 else 30) * 60_000L, tick())
    }

    private fun tick() = PendingIntent.getBroadcast(app, 0, Intent(app, ShopWidget::class.java).setAction(TICK), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    fun stop() = app.getSystemService(AlarmManager::class.java).cancel(tick())

    fun open(url: String): PendingIntent = PendingIntent.getActivity(
        app, url.hashCode(),
        Intent(app, MainActivity::class.java).setAction("widget").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP).putExtra("url", url),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )

    private fun RemoteViews.text(id: Int, t: String?) {
        setTextViewText(id, t.orEmpty())
        setViewVisibility(id, if (t.isNullOrEmpty()) View.GONE else View.VISIBLE)
    }
    private fun RemoteViews.tap(url: String, say: String) = apply {
        setOnClickPendingIntent(android.R.id.background, open(url))
        setContentDescription(android.R.id.background, say)
    }
    private fun RemoteViews.head(s: ShopSnap, busy: Boolean = false, time: Boolean = true) {
        val board = s.kind == "board"
        setViewVisibility(R.id.w_dot, if (board) View.VISIBLE else View.GONE)
        setImageViewResource(R.id.w_dot, if (!s.isOpen) R.drawable.widget_dot_closed else if (busy) R.drawable.widget_dot_busy else R.drawable.widget_dot_open)
        text(R.id.w_state, if (board) s.stateText else "งานส่งของฉัน")
        if (!board) setTextColor(R.id.w_state, app.getColor(R.color.widget_muted))
        text(R.id.w_time, if (time) BKK.time(s.at) else null)
    }

    fun small(s: ShopSnap?): RemoteViews {
        val v = RemoteViews(app.packageName, R.layout.widget_shop_small)
        if (s == null || s.kind == "none") {
            val title = if (s == null) "กินแถวนี้ ร้านค้า" else "ยังไม่มีร้าน"
            v.setViewVisibility(R.id.w_dot, View.GONE)
            v.text(R.id.w_big, null); v.text(R.id.w_line, title); v.text(R.id.w_line2, "เปิดแอปเพื่อเริ่มใช้")
            v.setTextColor(R.id.w_line, app.getColor(R.color.widget_ink))
            return v.tap(BOARD, "$title เปิดแอปเพื่อเริ่มใช้")
        }
        if (s.kind == "jobs") {
            val place = s.jobs.firstOrNull()?.place ?: "ยังไม่มีงาน"
            v.head(s)
            v.text(R.id.w_state, "งานส่ง"); v.text(R.id.w_big, "${s.total}"); v.text(R.id.w_line, place); v.text(R.id.w_line2, null)
            v.setTextColor(R.id.w_line, app.getColor(R.color.widget_ink))
            return v.tap(s.jobs.firstOrNull()?.let { JOB + it.id } ?: BOARD, "งานส่ง ${s.total} $place")
        }
        // มีออเดอร์รอ = ทั้งใบเป็นสีเข้ม
        val busy = s.isOpen && s.wait > 0
        v.head(s, busy, time = !busy && s.isOpen)
        if (busy) {
            v.setInt(android.R.id.background, "setBackgroundResource", R.drawable.widget_card_busy)
            for (id in listOf(R.id.w_state, R.id.w_big, R.id.w_line)) v.setTextColor(id, Color.WHITE)
        }
        val counts = s.isOpen || s.wait > 0
        v.text(R.id.w_big, if (counts) "${s.wait}" else null)
        v.text(R.id.w_line, if (counts) "ออเดอร์รอรับ" else "ยังไม่รับออเดอร์")
        v.text(R.id.w_line2, if (counts) null else "แตะเพื่อเปิดแอป")
        if (!counts) v.setTextColor(R.id.w_line, app.getColor(R.color.widget_ink))
        return v.tap(BOARD, if (counts) "${s.stateText} ออเดอร์รอรับ ${s.wait}" else "${s.stateText} ยังไม่รับออเดอร์")
    }

    fun medium(s: ShopSnap?): RemoteViews {
        if (s == null || s.kind == "none") return small(s)
        if (s.kind == "jobs") return jobs(s)
        val v = RemoteViews(app.packageName, R.layout.widget_shop_board)
        v.head(s)
        v.setTextViewText(R.id.w_n1, "${s.wait}"); v.setTextViewText(R.id.w_n2, "${s.cooking}"); v.setTextViewText(R.id.w_n3, "${s.ready}")
        if (s.wait > 0) v.setTextColor(R.id.w_n1, app.getColor(R.color.brand))
        return v.tap(BOARD, "${s.stateText} รอรับ ${s.wait} กำลังทำ ${s.cooking} พร้อมแล้ว ${s.ready} อัปเดต ${BKK.time(s.at)}")
    }

    private fun jobs(s: ShopSnap): RemoteViews {
        val v = RemoteViews(app.packageName, R.layout.widget_shop_jobs)
        v.head(s)
        val rows = listOf(R.id.w_job1, R.id.w_job2)
        val places = listOf(R.id.w_place1, R.id.w_place2)
        val far = listOf(R.id.w_km1, R.id.w_km2)
        for (i in rows.indices) {
            val j = s.jobs.getOrNull(i)
            v.setViewVisibility(rows[i], if (j == null) View.GONE else View.VISIBLE)
            if (j == null) continue
            v.setTextViewText(places[i], j.place)
            v.text(far[i], j.km)
            v.setOnClickPendingIntent(rows[i], open(JOB + j.id))
        }
        v.setViewVisibility(R.id.w_empty, if (s.jobs.isEmpty()) View.VISIBLE else View.GONE)
        v.text(R.id.w_sum, if (s.jobs.isEmpty()) null else if (s.out > 0) "กำลังส่ง ${s.out} จุด" else "รอออกไปส่ง ${s.total} จุด")
        return v.tap(BOARD, "งานส่งของฉัน")
    }
}

class ShopWidget : AppWidgetProvider() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == ShopWidgets.TICK) load() else super.onReceive(context, intent)
    }
    override fun onUpdate(context: Context, m: AppWidgetManager, ids: IntArray) = load()
    override fun onAppWidgetOptionsChanged(context: Context, m: AppWidgetManager, id: Int, options: Bundle) { if (Build.VERSION.SDK_INT < 31) load() }
    override fun onDisabled(context: Context) = ShopWidgets.stop()

    private fun load() {
        val wait = goAsync()
        ShopWidgets.refresh(now = true) { wait.finish() }
    }
}
