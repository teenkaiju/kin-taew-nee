package com.kintaewnee.customer.store

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.graphics.drawable.Icon
import android.net.Uri
import android.os.Build
import android.os.Bundle
import androidx.annotation.RequiresApi
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.platform.LocalContext
import androidx.core.app.NotificationCompat
import com.kintaewnee.customer.MainActivity
import com.kintaewnee.customer.R
import com.kintaewnee.customer.api.Api
import com.kintaewnee.customer.api.OrderDetail
import com.kintaewnee.customer.api.OrderRow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString

/** แจ้งเตือนสดของออเดอร์ (หน้าจอล็อกและแถบสถานะ) คู่กับ ios LiveOrders.swift · กติกา docs/LIVE-NOTIFICATIONS.md
 *  - อัปเดตจากออเดอร์ที่แอปโหลดอยู่แล้ว ไม่เรียก API เพิ่ม · ยังไม่มี FCM = ปิดแอปแล้วไม่อัปเดต
 *  - ตอนจ่ายเงินใช้ได้ครบโดยไม่ต้องมี FCM: ระบบนับถอยหลังเอง และเปลี่ยนเป็นขั้นแนบสลิปเมื่อ QR หมดอายุ
 *  - ข้อมูลเก่าเกิน 3 นาที = เอาจำนวนคิวออก · ลูกค้าปัดทิ้งเอง = ออเดอร์นั้นไม่ขึ้นมาอีก
 *  เวลาเปลี่ยนขั้นเองใช้ setTimeoutAfter: ระบบเก็บใบเดิมแล้วปลุก LiveGone ให้ขึ้นใบใหม่ */
object LiveOrders {
    @Serializable
    data class Card(
        val info: LiveInfo,
        val live: OrderDetail.Live,
        /** ข้อมูลมาเมื่อไหร่ · ขึ้นใบล่าสุดเมื่อไหร่ · ระบบเก็บใบนี้เองเมื่อไหร่ (มิลลิวินาที) */
        val at: Long,
        val posted: Long = 0,
        val goneAt: Long = 0,
        val stale: Boolean = false,
    )

    private const val CHANNEL = "live"
    private const val TAG = "live"
    private const val MIN = 60_000L
    /** เท่ากับ LIVE_SLIP_WAIT และ LIVE_LINGER ใน shared/live.ts */
    private const val SLIP_WAIT = 30 * MIN
    private const val LINGER = 15 * MIN
    private const val FRESH = 3 * MIN
    /** ไม่ได้เปิดแอปเลยนานเท่านี้ = สถานะไม่น่าเชื่อแล้ว เอาออก */
    private const val KEEP = 4 * 60 * MIN

    private lateinit var app: Context
    private lateinit var prefs: SharedPreferences
    private val nm get() = app.getSystemService(NotificationManager::class.java)

    fun init(context: Context) {
        app = context.applicationContext
        prefs = app.getSharedPreferences("ktn.live", Context.MODE_PRIVATE)
        // ไม่มีเสียงและไม่สั่น: เรื่องที่ต้องรู้ทันทีเป็นหน้าที่ของช่อง "ออเดอร์และแชท"
        nm.createNotificationChannel(NotificationChannel(CHANNEL, "สถานะออเดอร์ตอนนี้", NotificationManager.IMPORTANCE_DEFAULT).apply {
            setSound(null, null); enableVibration(false); setShowBadge(false)
        })
    }

    private var cards: Map<String, Card>
        get() = prefs.getString("cards", null)?.let { runCatching { Api.json.decodeFromString<Map<String, Card>>(it) }.getOrNull() }.orEmpty()
        set(v) = prefs.edit().putString("cards", Api.json.encodeToString(v)).apply()

    /** ออเดอร์ที่เคยขึ้นแล้ว */
    private var started: List<String>
        get() = prefs.getString("started", null).orEmpty().split("\n").filter { it.isNotEmpty() }
        set(v) = prefs.edit().putString("started", v.takeLast(30).joinToString("\n")).apply()

    /** ปัดทิ้งตอนจ่ายเงิน ยังขึ้นใหม่ได้เมื่อร้านเริ่มทำ */
    private fun key(id: String, unpaid: Boolean) = if (unpaid) "$id:pay" else id

    /** ออเดอร์หนึ่งใบเปลี่ยน (เรียกซ้ำได้) */
    @Synchronized
    fun apply(d: OrderDetail) {
        // คำตอบที่มาช้ากว่าการออกจากระบบ ห้ามขึ้นใบของบัญชีเดิม
        if (!Api.tokens.hasRefreshToken) return
        val id = d.order.id
        val live = d.live
        HomeWidgets.changed(id, live)
        val key = key(id, live?.unpaid == true)
        val card = cards[id]
        if (card != null) {
            if (live == null) return drop(id)
            if (key !in started) started = started + key
            // ยกเลิกเองก่อนจ่าย: หายเลย ไม่ต้องบอกซ้ำ
            if (live.ended) return if (card.live.unpaid) drop(id) else end(card, live)
            val now = System.currentTimeMillis()
            // หน้าจอไม่เปลี่ยน ไม่ต้องขึ้นซ้ำทุกรอบที่โหลด · ใบหายเพราะระบบปิดแอปทิ้ง (ไม่ใช่ปัดทิ้ง) ขึ้นใหม่ได้เลย
            if (live == card.live && !card.stale && now - card.posted < MIN && showing(id)) return
            return post(card.copy(info = LiveInfo(d), live = live, at = now, stale = false))
        }
        if (live == null || live.ended || key in started) return
        Push.refreshPermission()
        if (!Push.allowed.value) return
        started = started + key
        post(Card(LiveInfo(d), live, System.currentTimeMillis()))
    }

    /** หลังโหลดรายการออเดอร์: จบใบของออเดอร์ที่ไม่ค้างแล้ว */
    @Synchronized
    fun settle(rows: List<OrderRow>) {
        if (!Api.tokens.hasRefreshToken) return
        cards.values.forEach { card ->
            // ไม่เจอในรายการ = รายการอาจโหลดก่อนสั่ง ปล่อยไว้รอบหน้า
            val row = rows.firstOrNull { it.id == card.info.orderId }?.takeIf { it.status in OrdersStore.DONE } ?: return@forEach
            if (card.live.unpaid) drop(row.id) else end(card, OrderDetail.Live(if (row.status == "completed") "done" else "cancelled"))
        }
    }

    /** ออกจากระบบ: ของบัญชีเดิมต้องหายทันที */
    @Synchronized
    fun forget() {
        cards.keys.forEach { nm.cancel(TAG, it.hashCode()) }
        // ใบที่จบแล้วแต่ยังค้าง 15 นาที
        nm.activeNotifications.filter { it.tag == TAG }.forEach { nm.cancel(TAG, it.id) }
        prefs.edit().clear().apply()
    }

    /** ใบหายไปจากเครื่อง: ครบเวลา = ขึ้นขั้นถัดไป · ยังไม่ครบ = ลูกค้าปัดทิ้ง */
    @Synchronized
    fun gone(id: String) {
        val card = cards[id] ?: return
        val now = System.currentTimeMillis()
        if (card.goneAt == 0L || now < card.goneAt - 1000) { cards = cards - id; return }
        val live = card.live
        when {
            live.phase == "pay" && live.until != null && now < live.until * 1000 + SLIP_WAIT -> post(card)
            !live.unpaid && !card.stale && now - card.at < KEEP -> post(card.copy(stale = true))
            else -> cards = cards - id
        }
    }

    private fun showing(id: String) = nm.activeNotifications.any { it.tag == TAG && it.id == id.hashCode() }

    private fun drop(id: String) {
        cards = cards - id
        nm.cancel(TAG, id.hashCode())
    }

    private fun end(card: Card, live: OrderDetail.Live) {
        cards = cards - card.info.orderId
        show(card.info, live, false, LINGER, null)
    }

    private fun post(card: Card) {
        val now = System.currentTimeMillis()
        val until = card.live.until?.times(1000)
        val counts = (card.live.ahead ?: 0) > 0 || (card.live.waited ?: 0) > 0
        val left = when {
            card.live.phase == "pay" && until != null -> if (now < until) until - now else until + SLIP_WAIT - now
            card.live.unpaid -> SLIP_WAIT
            counts && !card.stale -> card.at + FRESH - now
            else -> card.at + KEEP - now
        }.coerceAtLeast(1000)
        // จำไว้ก่อนขึ้น เพราะใบเดิมที่ถูกแทนอาจปลุก LiveGone
        cards = cards + (card.info.orderId to card.copy(posted = now, goneAt = now + left))
        show(card.info, card.live, card.stale, left, card.info.orderId)
    }

    private fun open(url: String): PendingIntent {
        val i = Intent(app, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra("url", url)
        }
        return PendingIntent.getActivity(app, "live$url".hashCode(), i, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    }

    private fun intent(a: LiveAction, info: LiveInfo): PendingIntent =
        if (a != LiveAction.WAY) open(a.url(info.orderId))
        else PendingIntent.getActivity(
            app, info.orderId.hashCode(),
            Intent(Intent.ACTION_VIEW, Uri.parse("https://www.google.com/maps/dir/?api=1&destination=${info.lat},${info.lng}")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )

    /** watch = รหัสออเดอร์ที่ให้ปลุก LiveGone เมื่อใบหาย · null = จบแล้ว ไม่ต้องตาม */
    private fun show(info: LiveInfo, live: OrderDetail.Live, stale: Boolean, left: Long, watch: String?) {
        val w = LiveWords(info, live, stale)
        // ค่าสำคัญที่สุดขึ้นก่อน แล้วตามด้วยชื่อร้าน
        val text = if (w.big.isEmpty()) w.sub else "${w.cap} ${w.big} · ${w.sub}"
        val gone = watch?.let {
            PendingIntent.getBroadcast(app, it.hashCode(), Intent(app, LiveGone::class.java).putExtra("order", it), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        }
        val art = PintoArt.draw(w.tiers, 192, w.hot, back = if (w.hot) PintoArt.BRAND else PintoArt.WHITE)
        val n = if (Build.VERSION.SDK_INT >= 36) modern(info, w, text, left, gone, art) else classic(info, w, text, left, gone, art)
        try { nm.notify(TAG, info.orderId.hashCode(), n) } catch (e: SecurityException) { /* ปิดสิทธิ์ระหว่างนั้น */ }
    }

    /** จบแล้วปัดทิ้งได้ตามปกติ และไม่ใช่ขั้นของครัว = ไม่มีแถบ 3 ท่อน */
    private val LiveWords.done get() = phase == "done" || phase == "cancelled"
    /** ลำดับเมื่อมีหลายออเดอร์: กำลังจ่ายก่อน เพราะเพิ่งออกไปแอปธนาคารและต้องกดกลับมา */
    private val LiveWords.rank get() = if (tiers == 0) "0" else if (phase == "ready") "1" else "2"

    private fun classic(info: LiveInfo, w: LiveWords, text: String, left: Long, gone: PendingIntent?, art: android.graphics.Bitmap): Notification =
        NotificationCompat.Builder(app, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_bowl).setColor(PintoArt.BRAND).setLargeIcon(art)
            .setContentTitle(w.title).setContentText(text)
            .setContentIntent(open("/orders/${info.orderId}")).setDeleteIntent(gone).setTimeoutAfter(left)
            .setOngoing(!w.done).setAutoCancel(w.done).setOnlyAlertOnce(true).setSortKey(w.rank)
            .setCategory(NotificationCompat.CATEGORY_STATUS).setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .apply {
                val until = w.until
                if (until != null) { setShowWhen(true); setWhen(until * 1000); setUsesChronometer(true); setChronometerCountDown(true); setSubText(w.cap) } else setShowWhen(false)
                if (w.tiers > 0 && !w.done) { setSubText("ขั้นที่ ${w.tiers} จาก 3"); setProgress(3, w.tiers, false) }
                w.actions.forEach { addAction(0, it.label(w.phase), intent(it, info)) }
            }.build()

    /** Android 16: แถบ 3 ท่อนตามขั้น และขอขึ้นเป็น Live Update บนแถบสถานะ */
    @RequiresApi(36)
    private fun modern(info: LiveInfo, w: LiveWords, text: String, left: Long, gone: PendingIntent?, art: android.graphics.Bitmap): Notification =
        Notification.Builder(app, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_bowl).setColor(PintoArt.BRAND).setLargeIcon(art)
            .setContentTitle(w.title).setContentText(text)
            .setContentIntent(open("/orders/${info.orderId}")).setDeleteIntent(gone).setTimeoutAfter(left)
            .setOngoing(!w.done).setAutoCancel(w.done).setOnlyAlertOnce(true).setSortKey(w.rank)
            .setCategory(Notification.CATEGORY_STATUS).setVisibility(Notification.VISIBILITY_PUBLIC)
            // = setRequestPromotedOngoing(true) ซึ่งเพิ่งมีชื่อใน SDK 36.1
            .addExtras(Bundle().apply { putBoolean("android.requestPromotedOngoing", !w.done) })
            .apply {
                val until = w.until
                // ไม่ตั้งคำสั้นตอนจ่ายเงิน = แถบสถานะโชว์เวลานับถอยหลังแทน
                if (until != null) { setShowWhen(true); setWhen(until * 1000); setUsesChronometer(true); setChronometerCountDown(true); setSubText(w.cap) }
                else { setShowWhen(false); if (!w.done) setShortCriticalText(w.chip) }
                if (w.tiers > 0 && !w.done) setStyle(
                    Notification.ProgressStyle().setStyledByProgress(true).setProgress(w.tiers * 100)
                        .setProgressSegments(List(3) { Notification.ProgressStyle.Segment(100).setColor(PintoArt.BRAND) }),
                )
                w.actions.forEach { addAction(Notification.Action.Builder(null as Icon?, it.label(w.phase), intent(it, info)).build()) }
            }.build()
}

/** แจ้งเตือนสดหายไปจากเครื่อง (ปัดทิ้ง หรือครบเวลาที่ตั้งไว้) */
class LiveGone : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) { intent.getStringExtra("order")?.let { LiveOrders.gone(it) } }
}

/** กด "แนบสลิป" หรือ "ขอ QR ใหม่" จากแจ้งเตือนสด: หน้าจ่ายเงินของออเดอร์นั้นทำให้เลย */
object SlipAsk {
    val slip = MutableStateFlow<String?>(null)
    val renew = MutableStateFlow<String?>(null)
    /** หน้าจ่ายเงินที่เปิดอยู่ (ออกไปแอปธนาคารจากหน้านี้) ไม่ต้องเปิดซ้อน */
    val visible = mutableSetOf<String>()

    /** คืน true = เปิดหน้านั้นอยู่แล้ว ไม่ต้องไปไหน */
    fun take(url: String): Boolean {
        val id = url.substringAfter("/orders/", "").substringBefore("?").substringBefore("/")
        when (url.substringAfter("ask=", "")) {
            "slip" -> slip.value = id
            "renew" -> renew.value = id
            else -> return false
        }
        return id in visible
    }
}

/** ใส่ในหน้าจ่ายเงินทุกแบบ (มือถือและจอกว้าง) · pick = เปิดตัวเลือกรูปสลิป */
@Composable
fun SlipAsked(id: String, pick: () -> Unit) {
    val ask by SlipAsk.slip.collectAsState()
    val run by rememberUpdatedState(pick)
    val ctx = LocalContext.current
    LaunchedEffect(Unit) { SlipReader.warm(ctx) }
    DisposableEffect(id) {
        SlipAsk.visible += id
        onDispose { SlipAsk.visible -= id }
    }
    LaunchedEffect(ask, id) { if (ask == id) { SlipAsk.slip.value = null; run() } }
}
