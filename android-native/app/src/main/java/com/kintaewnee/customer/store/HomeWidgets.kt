package com.kintaewnee.customer.store

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.os.Build
import android.os.Bundle
import android.util.SizeF
import android.view.View
import android.widget.RemoteViews
import com.kintaewnee.customer.Config
import com.kintaewnee.customer.MainActivity
import com.kintaewnee.customer.R
import com.kintaewnee.customer.api.Api
import com.kintaewnee.customer.api.OrderDetail
import com.kintaewnee.customer.ui.nowSec
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.Serializable
import okhttp3.Request

/** วิดเจ็ตหน้าจอโฮม: ออเดอร์ตอนนี้ และเขย่าปิ่นโต · กติกาและ API: docs/WIDGETS.md · คู่กับ ios WidgetViews.swift
 *  อ่านด้วยกุญแจของวิดเจ็ตเอง (อ่านอย่างเดียว) ไม่ใช้ token ของแอป · ช้ากว่าแอปได้หลายนาที
 *  โหลดใหม่: ทุก 15 นาทีเมื่อมีออเดอร์ 30 นาทีเมื่อไม่มี + ทันทีเมื่อขั้นหรือคิวเปลี่ยนตอนเปิดแอป และตอนออกจากแอป */
@Serializable
data class WidgetSnap(
    /** เวลาที่หลังบ้านตอบ */
    val at: Long = 0,
    val order: Order? = null,
    /** ออเดอร์อื่นที่ยังไม่จบ */
    val more: Int = 0,
    val again: Again? = null,
    val favs: List<Fav> = emptyList(),
) {
    @Serializable data class Order(val id: String, val code: String, val shop: String, val method: String, val live: OrderDetail.Live)
    @Serializable data class Again(val id: String, val shop: String, val items: String)
    @Serializable data class Fav(val id: String, val name: String, val queue: Int = 0)
}

object HomeWidgets {
    /** เก่ากว่านี้ไม่โชว์จำนวนคิว */
    private const val FRESH = 20 * 60L
    /** กว้างเท่านี้ขึ้นไปใช้แบบกลาง (dp) */
    private const val WIDE = 250

    private lateinit var app: Context
    private lateinit var prefs: SharedPreferences
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val lock = Mutex()
    private var seen = mapOf<String, String>()
    @Volatile private var last = 0L
    @Volatile private var queued = false

    fun init(context: Context) {
        app = context.applicationContext
        prefs = app.getSharedPreferences("ktn.widget", Context.MODE_PRIVATE)
    }

    private val ids: IntArray get() = AppWidgetManager.getInstance(app).getAppWidgetIds(ComponentName(app, OrderWidget::class.java))

    /** ขั้นหรือคิวของออเดอร์เปลี่ยนระหว่างเปิดแอป */
    fun changed(order: String, live: OrderDetail.Live?) {
        val now = live?.let { "${it.phase}${it.ahead}" }.orEmpty()
        if (seen[order] == now) return
        seen = seen + (order to now)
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
        seen = emptyMap()
        draw(null)
    }

    @Serializable private data class Key(val token: String)

    /** null = ยังไม่ล็อกอิน หรือยังไม่เคยโหลดได้เลย */
    private suspend fun load(): WidgetSnap? {
        val base = Config.API_BASE
        var token = prefs.getString("token", null)?.takeIf { prefs.getString("base", null) == base }
        if (token == null) {
            if (!Api.tokens.hasRefreshToken) return null
            token = runCatching { Api.post<Key>("/widget/token", mapOf("site" to "customer")).token }.getOrNull() ?: return null
            // ออกจากระบบระหว่างรอ = อย่าเก็บ
            if (!Api.tokens.hasRefreshToken) return null
            prefs.edit().remove("last").putString("token", token).putString("base", base).apply()
        }
        runCatching {
            Api.http.newCall(Request.Builder().url("$base/widget").header("X-Widget-Token", token).build()).execute().use {
                if (it.code == 401) { if (prefs.getString("token", null) == token) prefs.edit().clear().apply(); return null }
                val text = it.body?.string().orEmpty()
                if (it.code == 200) {
                    val snap = Api.json.decodeFromString<WidgetSnap>(text)
                    // ออกจากระบบระหว่างรอ = ห้ามวาดของบัญชีเดิม
                    if (prefs.getString("token", null) != token) return null
                    prefs.edit().putString("last", text).apply()
                    return snap
                }
            }
        }
        // เน็ตหลุด: ใช้คำตอบล่าสุด
        return prefs.getString("last", null)?.let { runCatching { Api.json.decodeFromString<WidgetSnap>(it) }.getOrNull() }
    }

    private fun draw(snap: WidgetSnap?) {
        val m = AppWidgetManager.getInstance(app)
        val ids = ids
        if (ids.isEmpty()) return
        val stale = snap != null && nowSec() - snap.at > FRESH
        val small = small(snap, stale)
        val medium = medium(snap, stale)
        for (id in ids) {
            val v = if (Build.VERSION.SDK_INT >= 31) RemoteViews(mapOf(SizeF(100f, 100f) to small, SizeF(WIDE.toFloat(), 100f) to medium))
            else if (m.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH) >= WIDE) medium else small
            m.updateAppWidget(id, v)
        }
        val next = System.currentTimeMillis() + (if (snap?.order != null) 15 else 30) * 60_000L
        app.getSystemService(AlarmManager::class.java).set(AlarmManager.RTC, next, tick())
    }

    private fun tick() = PendingIntent.getBroadcast(app, 0, Intent(app, OrderWidget::class.java).setAction(TICK), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    fun stop() = app.getSystemService(AlarmManager::class.java).cancel(tick())
    const val TICK = "com.kintaewnee.customer.WIDGET_TICK"

    fun open(url: String): PendingIntent = PendingIntent.getActivity(
        app, url.hashCode(),
        Intent(app, MainActivity::class.java).setAction("widget").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP).putExtra("url", url),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )

    private fun words(s: WidgetSnap, stale: Boolean) = s.order?.let { LiveWords(LiveInfo(it.id, it.code, it.shop, it.method), it.live, stale) }
    /** ส้มทั้งใบ = พร้อมรับ หรือถึงตาลูกค้า */
    private fun hot(w: LiveWords?) = w != null && w.phase in setOf("ready", "answer", "here")
    private val pintos = intArrayOf(R.drawable.widget_pinto_0, R.drawable.widget_pinto_1, R.drawable.widget_pinto_2, R.drawable.widget_pinto_3)

    private fun RemoteViews.text(id: Int, t: String?) {
        setTextViewText(id, t.orEmpty())
        setViewVisibility(id, if (t.isNullOrEmpty()) View.GONE else View.VISIBLE)
    }
    private fun RemoteViews.tap(url: String, say: String) = apply {
        setOnClickPendingIntent(android.R.id.background, open(url))
        setContentDescription(android.R.id.background, say)
    }

    fun small(s: WidgetSnap?, stale: Boolean): RemoteViews {
        val w = s?.let { words(it, stale) }
        val hot = hot(w)
        val v = RemoteViews(app.packageName, if (hot) R.layout.widget_order_small_hot else R.layout.widget_order_small)
        val again = s?.again
        v.setImageViewResource(R.id.w_pinto, pintos[w?.tiers ?: 0])
        val pin = hot && w != null && w.big.isNotEmpty()
        v.text(R.id.w_side, w?.big?.takeIf { !hot })
        v.text(R.id.w_cap, w?.cap?.takeIf { pin })
        v.text(R.id.w_big, w?.big?.takeIf { pin })
        val lines = when {
            w != null -> listOf(w.title.takeIf { !pin }, s.order?.shop, null)
            again != null -> listOf("สั่งเหมือนเดิม", again.items, again.shop)
            s == null -> listOf("กินแถวนี้", "เปิดแอปเพื่อเริ่มใช้", null)
            else -> listOf("หิวหรือยัง", "แตะเพื่อเลือกร้าน", null)
        }
        v.text(R.id.w_title, lines[0]); v.text(R.id.w_line, lines[1]); v.text(R.id.w_line2, lines[2])
        val say = listOfNotNull(if (pin) "${w?.title} ${w?.cap} ${w?.big}" else lines[0], w?.big?.takeIf { !pin && it.isNotEmpty() }?.let { "${w.cap} $it" }, lines[1], lines[2]).joinToString(" ")
        return v.tap(if (s?.order != null) "/orders/${s.order.id}" else if (again != null) "/widget/again/${again.id}" else "/widget/home", say)
    }

    fun medium(s: WidgetSnap?, stale: Boolean): RemoteViews {
        val w = s?.let { words(it, stale) }
        if (s == null || (w == null && s.favs.isEmpty())) return small(s, stale)
        if (w == null) return favs(s, stale)
        val v = RemoteViews(app.packageName, if (hot(w)) R.layout.widget_order_medium_hot else R.layout.widget_order_medium)
        val o = s.order!!
        v.setImageViewResource(R.id.w_pinto, pintos[w.tiers])
        v.text(R.id.w_title, w.title); v.text(R.id.w_line, o.shop); v.text(R.id.w_cap, w.cap); v.text(R.id.w_big, w.big)
        listOf(R.id.w_bar1, R.id.w_bar2, R.id.w_bar3).forEachIndexed { i, id ->
            v.setImageViewResource(id, if (i >= w.tiers) R.drawable.widget_bar_off else if (i == w.tiers - 1) R.drawable.widget_bar_now else R.drawable.widget_bar_full)
        }
        val names = LiveWords.steps(o.method)
        listOf(R.id.w_step1, R.id.w_step2, R.id.w_step3).forEachIndexed { i, id ->
            v.setTextViewText(id, if (i != w.tiers - 1) names[i] else android.text.SpannableString(names[i]).apply { setSpan(android.text.style.StyleSpan(android.graphics.Typeface.BOLD), 0, length, 0) })
        }
        v.text(R.id.w_more, if (s.more > 0) "และอีก ${s.more} ออเดอร์" else null)
        return v.tap("/orders/${o.id}", listOf(w.title, o.shop, w.cap, w.big).filter { it.isNotEmpty() }.joinToString(" "))
    }

    private fun favs(s: WidgetSnap, stale: Boolean): RemoteViews {
        val v = RemoteViews(app.packageName, R.layout.widget_favs)
        val rows = listOf(R.id.w_fav1, R.id.w_fav2, R.id.w_fav3)
        val names = listOf(R.id.w_name1, R.id.w_name2, R.id.w_name3)
        val busy = listOf(R.id.w_busy1, R.id.w_busy2, R.id.w_busy3)
        val free = listOf(R.id.w_free1, R.id.w_free2, R.id.w_free3)
        for (i in 0..2) {
            val f = s.favs.getOrNull(i)
            v.setViewVisibility(rows[i], if (f == null) View.GONE else View.VISIBLE)
            if (f == null) continue
            v.setTextViewText(names[i], f.name)
            v.text(busy[i], if (!stale && f.queue > 0) "รอ ${f.queue} คิว" else null)
            v.setViewVisibility(free[i], if (!stale && f.queue == 0) View.VISIBLE else View.GONE)
            v.setOnClickPendingIntent(rows[i], open("/shops/${f.id}"))
        }
        return v.tap("/widget/home", "ร้านโปรดที่เปิดอยู่")
    }

    fun spin(): RemoteViews = RemoteViews(app.packageName, R.layout.widget_spin).tap("/widget/spin", "วันนี้กินอะไรดี แตะเพื่อเขย่าปิ่นโต")
}

class OrderWidget : AppWidgetProvider() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == HomeWidgets.TICK) load() else super.onReceive(context, intent)
    }
    override fun onUpdate(context: Context, m: AppWidgetManager, ids: IntArray) = load()
    override fun onAppWidgetOptionsChanged(context: Context, m: AppWidgetManager, id: Int, options: Bundle) { if (Build.VERSION.SDK_INT < 31) load() }
    override fun onDisabled(context: Context) = HomeWidgets.stop()

    private fun load() {
        val wait = goAsync()
        HomeWidgets.refresh(now = true) { wait.finish() }
    }
}

class SpinWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, m: AppWidgetManager, ids: IntArray) = m.updateAppWidget(ids, HomeWidgets.spin())
}
