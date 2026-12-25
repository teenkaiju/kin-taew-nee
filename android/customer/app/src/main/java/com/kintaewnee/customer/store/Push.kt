package com.kintaewnee.customer.store

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.google.firebase.FirebaseApp
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import com.kintaewnee.customer.BuildConfig
import com.kintaewnee.customer.MainActivity
import com.kintaewnee.customer.R
import com.kintaewnee.customer.api.Api
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await

/** แจ้งเตือนแบบ push ของ Android (Firebase Cloud Messaging)
 *  ปิดอยู่จนกว่าเจ้าของจะวาง app/google-services.json (BuildConfig.FIREBASE) · ระหว่างนี้ดูแจ้งเตือนได้ที่กระดิ่งหน้าแรก
 *  ส่ง token ให้เซิร์ฟเวอร์ที่ POST /push/fcm · ออกจากระบบ = DELETE /push/fcm/:token */
object Push {
    private lateinit var app: Context
    private var token: String? = null
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    /** เครื่องให้สิทธิ์แสดงแจ้งเตือนแล้ว */
    val allowed = MutableStateFlow(false)

    fun init(context: Context) {
        app = context.applicationContext
        createChannel()
        refreshPermission()
    }

    /** ตั้ง Firebase แล้ว (มี google-services.json ตอนบิวด์) */
    val available: Boolean get() = BuildConfig.FIREBASE && FirebaseApp.getApps(app).isNotEmpty()

    fun refreshPermission() {
        allowed.value = if (Build.VERSION.SDK_INT >= 33) {
            ContextCompat.checkSelfPermission(app, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
        } else {
            NotificationManagerCompat.from(app).areNotificationsEnabled()
        }
    }

    /** ขอ token จาก Firebase แล้วส่งให้เซิร์ฟเวอร์ (เรียกหลังล็อกอิน · เรียกซ้ำได้) */
    suspend fun upload() {
        if (!available) return
        val t = token ?: runCatching { FirebaseMessaging.getInstance().token.await() }.getOrNull() ?: return
        token = t
        runCatching { Api.postUnit("/push/fcm", mapOf("token" to t)) }
    }

    fun onNewToken(t: String) {
        token = t
        scope.launch { upload() }
    }

    /** ออกจากระบบ: ไม่ให้เครื่องนี้ได้แจ้งเตือนของบัญชีเดิม */
    suspend fun forget() {
        val t = token ?: return
        runCatching { Api.delete("/push/fcm/${java.net.URLEncoder.encode(t, "UTF-8")}") }
    }

    private fun createChannel() {
        if (Build.VERSION.SDK_INT < 26) return
        val nm = app.getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel("orders", "ออเดอร์และแชท", NotificationManager.IMPORTANCE_HIGH))
    }

    /** แสดงแจ้งเตือนตอนเปิดแอปอยู่ (ตอนปิดแอประบบแสดงให้เอง) */
    fun show(title: String, body: String, url: String?) {
        refreshPermission()
        if (!allowed.value) return
        val intent = Intent(app, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            if (url != null) putExtra("url", url)
        }
        val pi = PendingIntent.getActivity(app, url.hashCode(), intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val n = NotificationCompat.Builder(app, "orders")
            .setSmallIcon(R.drawable.ic_stat_bowl)
            .setColor(0xFFC2410C.toInt())
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setAutoCancel(true)
            .setContentIntent(pi)
            .build()
        try {
            NotificationManagerCompat.from(app).notify((System.currentTimeMillis() % 100000).toInt(), n)
        } catch (e: SecurityException) {
            // ผู้ใช้ปิดสิทธิ์ระหว่างนั้น
        }
    }
}

/** รับข้อความจาก Firebase (ทำงานเมื่อมี google-services.json เท่านั้น) */
class PushService : FirebaseMessagingService() {
    override fun onNewToken(token: String) = Push.onNewToken(token)

    override fun onMessageReceived(message: RemoteMessage) {
        val title = message.notification?.title ?: message.data["title"] ?: "กินแถวนี้"
        val body = message.notification?.body ?: message.data["body"] ?: ""
        Push.show(title, body, message.data["url"])
    }
}
