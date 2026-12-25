package com.kintaewnee.customer.ui.screens

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.kintaewnee.customer.R
import com.kintaewnee.customer.store.AppUpdate
import com.kintaewnee.customer.store.AppVersionRule
import com.kintaewnee.customer.ui.components.PrimaryButton
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType
import kotlinx.coroutines.launch

/** เปิดเฉพาะหน้าแอปบน Google Play (กันลิงก์แปลก) */
private fun playUri(url: String): Uri? {
    val u = runCatching { Uri.parse(url) }.getOrNull() ?: return null
    return if (u.scheme == "https" && u.host == "play.google.com") u else null
}

/** หน้าบังคับอัปเดต (แทนทั้งแอปจนกว่าจะอัปเดต) */
@Composable
fun UpdateRequiredScreen(rule: AppVersionRule) {
    val c = K.colors
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var checking by remember { mutableStateOf(false) }
    val store = remember(rule.storeUrl) { playUri(rule.storeUrl) }

    Column(
        Modifier.fillMaxSize().background(c.heroBg).statusBarsPadding().navigationBarsPadding().padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        Spacer(Modifier.weight(1f))
        Image(painterResource(R.drawable.logo), null, Modifier.size(96.dp).clip(RoundedCornerShape(24.dp)))
        Text("มีกินแถวนี้เวอร์ชันใหม่", style = KType.title2, color = c.heroText)
        Text(
            "เวอร์ชันที่ใช้อยู่ (${AppUpdate.current}) ใช้ต่อไม่ได้แล้ว\nอัปเดตเป็นเวอร์ชันล่าสุดเพื่อสั่งอาหารต่อ",
            style = KType.body,
            color = c.heroText.copy(alpha = 0.8f),
            textAlign = TextAlign.Center,
        )
        Spacer(Modifier.weight(1f))
        if (store != null) {
            PrimaryButton("อัปเดตใน Google Play", {
                runCatching { ctx.startActivity(Intent(Intent.ACTION_VIEW, store)) }
            }, orange = true)
        } else {
            Text("ลิงก์ใน Google Play จะมาเร็ว ๆ นี้", style = KType.footnote, color = c.heroText.copy(alpha = 0.7f))
        }
        TextButton(enabled = !checking, onClick = {
            checking = true
            scope.launch {
                AppUpdate.check()
                checking = false
            }
        }) { Text(if (checking) "กำลังตรวจ…" else "ลองอีกครั้ง", color = c.heroText, style = KType.callout) }
    }
}
