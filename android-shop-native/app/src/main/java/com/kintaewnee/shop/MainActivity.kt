package com.kintaewnee.shop

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import com.kintaewnee.shop.ui.screens.RootView
import com.kintaewnee.shop.ui.theme.KinTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        var email: String? = null
        var password: String? = null
        if (BuildConfig.DEBUG) {
            // ใช้ในการทดสอบอัตโนมัติเท่านั้น (เซิร์ฟเวอร์ในเครื่องที่เปิด DEMO_LOGIN)
            // adb shell am start -n com.kintaewnee.shop/.MainActivity --es ktn.api_base http://10.0.2.2:8787/api --es ktn.open settings
            intent.getStringExtra("ktn.api_base")?.let { Config.apiBase = it }
            email = intent.getStringExtra("ktn.demo_email")
            password = intent.getStringExtra("ktn.demo_password")
            intent.getStringExtra("ktn.open")?.let { App.router.open("/shop/" + if (it == "orders") "" else it) }
        }
        App.session.start(email, password)
        setContent { KinTheme { RootView(this) } }
    }
}
