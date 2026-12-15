package com.kintaewnee.customer

import android.content.Intent
import android.os.Bundle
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
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        pendingUrl.value = intent?.getStringExtra("url")
        setContent {
            KinTheme { AppRoot(this) }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        intent.getStringExtra("url")?.let { pendingUrl.value = it }
    }
}
