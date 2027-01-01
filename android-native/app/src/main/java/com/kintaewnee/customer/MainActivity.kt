package com.kintaewnee.customer

import android.content.Intent
import android.content.pm.ActivityInfo
import android.content.res.Configuration
import android.os.Build
import android.os.Bundle
import android.util.DisplayMetrics
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import kotlinx.coroutines.flow.MutableStateFlow
import com.kintaewnee.customer.ui.screens.AppRoot
import com.kintaewnee.customer.ui.theme.KinTheme

class MainActivity : ComponentActivity() {
    /** ลิงก์จากแจ้งเตือน เช่น /orders/abc หรือ /orders/abc/chat */
    val pendingUrl = MutableStateFlow<String?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        setTheme(R.style.Theme_KinTaewNee)
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        lockPhonePortrait()
        pendingUrl.value = intent?.getStringExtra("url")
        // ใช้ในการทดสอบอัตโนมัติเท่านั้น (เซิร์ฟเวอร์ในเครื่องที่เปิด DEMO_LOGIN)
        // adb shell am start -n com.kintaewnee.customer/.MainActivity --es ktn.origin http://10.0.2.2:8787 --es ktn.demo_email 1234 --es ktn.demo_password 1234
        if (BuildConfig.TEST_HOOKS) intent?.getStringExtra("ktn.origin")?.let { Config.useOrigin(it) }
        if (BuildConfig.TEST_HOOKS && intent?.getBooleanExtra("ktn.widgets", false) == true) return setContentView(com.kintaewnee.customer.store.WidgetGallery.view(this))
        val slipRead = BuildConfig.TEST_HOOKS && intent?.getBooleanExtra("ktn.slip_read", false) == true
        setContent {
            if (slipRead) KinTheme { com.kintaewnee.customer.ui.screens.SlipReadCheck() } else
            KinTheme { AppRoot(this) }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        intent.getStringExtra("url")?.let { pendingUrl.value = it }
        if (BuildConfig.TEST_HOOKS && intent.getBooleanExtra("ktn.pin", false)) com.kintaewnee.customer.store.WidgetGallery.pin(this)
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        lockPhonePortrait()
    }

    /** มือถือล็อกแนวตั้งเหมือนเดิม · แท็บเล็ตและจอพับที่กางอยู่หมุนได้ (ดูจากขนาดจอจริง ไม่ใช่หน้าต่าง) */
    private fun lockPhonePortrait() {
        val density = resources.displayMetrics.density
        val (w, h) = if (Build.VERSION.SDK_INT >= 30) windowManager.maximumWindowMetrics.bounds.let { it.width() to it.height() }
        else DisplayMetrics().also { @Suppress("DEPRECATION") windowManager.defaultDisplay.getRealMetrics(it) }.let { it.widthPixels to it.heightPixels }
        val want = if (minOf(w, h) / density < 600) ActivityInfo.SCREEN_ORIENTATION_PORTRAIT else ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
        if (requestedOrientation != want) requestedOrientation = want
    }
}
