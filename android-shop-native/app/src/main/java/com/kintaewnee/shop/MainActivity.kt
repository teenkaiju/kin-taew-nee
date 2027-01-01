package com.kintaewnee.shop

import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import com.kintaewnee.shop.store.ShopWidgets
import com.kintaewnee.shop.store.WidgetGallery
import com.kintaewnee.shop.ui.screens.RootView
import com.kintaewnee.shop.ui.theme.KinTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // แอปร้านมีโหมดสว่างอย่างเดียว: ไอคอนแถบสถานะเป็นสีเข้มเสมอ
        enableEdgeToEdge(SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT), SystemBarStyle.light(Color.TRANSPARENT, Color.argb(0x80, 0xFF, 0xFF, 0xFF)))
        var email: String? = null
        var password: String? = null
        if (BuildConfig.TEST_HOOKS) {
            // ใช้ในการทดสอบอัตโนมัติเท่านั้น (เซิร์ฟเวอร์ในเครื่องที่เปิด DEMO_LOGIN)
            // adb shell am start -n com.kintaewnee.shop/.MainActivity --es ktn.api_base http://10.0.2.2:8787/api --es ktn.open settings
            intent.getStringExtra("ktn.api_base")?.let { Config.apiBase = it }
            email = intent.getStringExtra("ktn.demo_email")
            password = intent.getStringExtra("ktn.demo_password")
            intent.getStringExtra("ktn.open")?.let { if (it.startsWith("slip=")) App.router.slip = it.drop(5) else App.router.open("/shop/" + if (it == "orders") "" else it) }
            App.store.testNewOrder = intent.hasExtra("ktn.new_order")
            App.store.testOffline = intent.hasExtra("ktn.offline")
        }
        App.session.start(email, password)
        if (savedInstanceState == null) follow(intent)
        if (BuildConfig.TEST_HOOKS && intent.hasExtra("ktn.widgets")) return setContentView(WidgetGallery.view(this))
        setContent { KinTheme { RootView(this) } }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        follow(intent)
    }

    /** กดมาจากวิดเจ็ต: หน้าออเดอร์ หรืองานส่งนั้น */
    private fun follow(intent: Intent) {
        if (BuildConfig.TEST_HOOKS && intent.hasExtra("ktn.pin")) WidgetGallery.pin(this)
        val url = intent.getStringExtra("url") ?: return
        // หมุนจอหรือเปิดแอปใหม่ ไม่พาไปซ้ำ
        intent.removeExtra("url")
        if (url == ShopWidgets.BOARD) App.router.reset()
        if (url.startsWith(ShopWidgets.JOB)) App.router.job = url.removePrefix(ShopWidgets.JOB)
    }
}
