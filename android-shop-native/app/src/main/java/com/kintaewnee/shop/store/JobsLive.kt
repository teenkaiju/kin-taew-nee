package com.kintaewnee.shop.store

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.graphics.drawable.Icon
import android.net.Uri
import android.os.Build
import android.os.Bundle
import com.kintaewnee.shop.R
import com.kintaewnee.shop.api.DeliveryJob
import com.kintaewnee.shop.ui.screens.kmText
import com.kintaewnee.shop.ui.screens.place

/** แจ้งเตือนสดของคนส่ง: มีงานที่กำลังไปส่ง = ขึ้น · ส่งครบ = หายทันที (คู่กับ ios-shop JobsLive.swift · กติกา docs/LIVE-NOTIFICATIONS.md)
 *  - เปลี่ยนตามที่คนส่งกดในแอปเอง จึงไม่ต้องใช้ push · งานใหม่ตอนปิดแอปยังไม่ขึ้นที่นี่
 *  - หน้าจอล็อกโชว์จุดส่งกับเลขออเดอร์ได้ ห้ามโชว์ชื่อ เบอร์ลูกค้า และยอดเงิน
 *  - ปัดทิ้งแล้วไม่ขึ้นมาอีกจนกว่าจะออกไปส่งงานใหม่ */
object JobsLive {
    private const val CHANNEL = "live"
    private const val TAG = "live"
    private const val ID = 1
    /** ไม่ได้เปิดแอปเลยนานเท่านี้ = งานน่าจะจบแล้ว เอาออก */
    private const val KEEP = 4 * 3_600_000L

    private lateinit var app: Context
    private lateinit var prefs: SharedPreferences
    private val nm get() = app.getSystemService(NotificationManager::class.java)
    private var last: DeliveryJob? = null
    private var left = 0

    fun init(context: Context) {
        app = context.applicationContext
        prefs = app.getSharedPreferences("ktn.live", Context.MODE_PRIVATE)
        nm.createNotificationChannel(NotificationChannel(CHANNEL, "งานที่กำลังไปส่ง", NotificationManager.IMPORTANCE_DEFAULT).apply {
            setSound(null, null); enableVibration(false); setShowBadge(false)
        })
    }

    val allowed: Boolean
        get() = if (Build.VERSION.SDK_INT >= 33) app.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED else nm.areNotificationsEnabled()

    /** ถามสิทธิ์ครั้งเดียว ตอนออกไปส่งงานแรก */
    fun shouldAsk(jobs: List<DeliveryJob>): Boolean {
        if (Build.VERSION.SDK_INT < 33 || allowed || prefs.getBoolean("asked", false) || jobs.none { it.going }) return false
        prefs.edit().putBoolean("asked", true).apply()
        return true
    }

    private val DeliveryJob.going get() = status == "delivering"
    /** งานที่เคยขึ้นแล้ว */
    private var shown: Set<String>
        get() = prefs.getStringSet("shown", null).orEmpty()
        set(v) = prefs.edit().putStringSet("shown", v).apply()

    fun apply(jobs: List<DeliveryJob>) {
        val going = jobs.filter { it.going }.sortedBy { it.queueNo ?: 0 }
        val job = going.firstOrNull()
        if (job == null) {
            last = null
            if (shown.isNotEmpty()) shown = emptySet()
            return nm.cancel(TAG, ID)
        }
        if (!allowed) return
        val ids = going.map { it.id }.toSet()
        val up = nm.activeNotifications.any { it.tag == TAG }
        // ไม่มีใบบนเครื่อง และไม่มีงานใหม่ = คนส่งปัดทิ้งไปแล้ว
        if (!up && (ids - shown).isEmpty()) return
        shown = ids
        if (up && last == job && left == going.size) return
        last = job
        left = going.size
        try { nm.notify(TAG, ID, draw(job, going.size)) } catch (e: SecurityException) { /* ปิดสิทธิ์ระหว่างนั้น */ }
    }

    /** ออกจากระบบ */
    fun forget() {
        last = null
        shown = emptySet()
        nm.cancel(TAG, ID)
    }

    private fun draw(j: DeliveryJob, left: Int): Notification {
        val km = j.kmText
        val more = if (left > 1) "อีก $left จุด" else null
        val text = listOfNotNull("#${j.code}", if (j.arrivedAt != null) "เรียกลูกค้าแล้ว" else more, km?.let { "ห่างจากร้าน $it" }).joinToString(" · ")
        val open = ShopWidgets.open(ShopWidgets.JOB + j.id)
        return Notification.Builder(app, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_bike).setColor(app.getColor(R.color.icon_bg))
            .setContentTitle(j.place).setContentText(text)
            .setContentIntent(open).setTimeoutAfter(KEEP).setOngoing(true).setOnlyAlertOnce(true).setShowWhen(false)
            .setCategory(Notification.CATEGORY_STATUS).setVisibility(Notification.VISIBILITY_PUBLIC)
            .apply {
                if (j.deliveryLat != null && j.deliveryLng != null) addAction(action("นำทาง", way(j.deliveryLat, j.deliveryLng)))
                addAction(action("เปิดงาน", open))
                // Android 16: ขอขึ้นเป็น Live Update บนแถบสถานะ (= setRequestPromotedOngoing(true) ซึ่งเพิ่งมีชื่อใน SDK 36.1)
                if (Build.VERSION.SDK_INT >= 36) {
                    addExtras(Bundle().apply { putBoolean("android.requestPromotedOngoing", true) })
                    setShortCriticalText(more ?: km ?: "ไปส่ง")
                }
            }.build()
    }

    private fun action(label: String, intent: PendingIntent) = Notification.Action.Builder(null as Icon?, label, intent).build()

    private fun way(lat: Double, lng: Double): PendingIntent = PendingIntent.getActivity(
        app, ID, Intent(Intent.ACTION_VIEW, Uri.parse("https://www.google.com/maps/dir/?api=1&destination=$lat,$lng")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )
}
