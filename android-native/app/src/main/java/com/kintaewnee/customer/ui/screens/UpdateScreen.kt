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
import androidx.compose.runtime.collectAsState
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
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material3.Icon
import com.kintaewnee.customer.ui.components.PhoneSheet

/** หน้าบังคับอัปเดต (แทนทั้งแอปจนกว่าจะอัปเดต) */
@Composable
fun UpdateRequiredScreen(rule: AppVersionRule) {
    val c = K.colors
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var checking by remember { mutableStateOf(false) }
    val store = remember(rule.storeUrl) { rule.store }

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

/** หน้าต่าง "มีเวอร์ชันใหม่" (ไม่บังคับ): สิ่งที่เปลี่ยน ปุ่มไป Google Play และปิดไว้ทีหลัง */
@Composable
fun UpdateOffer() {
    val rule = AppUpdate.offer.collectAsState().value ?: return
    val c = K.colors
    val ctx = LocalContext.current
    PhoneSheet({ AppUpdate.later() }) { close ->
        Column(Modifier.fillMaxWidth().padding(horizontal = 20.dp).padding(bottom = 16.dp), Arrangement.spacedBy(16.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(14.dp), verticalAlignment = Alignment.CenterVertically) {
                Image(painterResource(R.drawable.logo), null, Modifier.size(60.dp).clip(RoundedCornerShape(16.dp)))
                Column {
                    Text("มีเวอร์ชันใหม่ ${rule.latestVersion.orEmpty()}", style = KType.title2, color = c.ink)
                    Text("ตอนนี้ใช้ ${AppUpdate.current} อยู่", style = KType.subheadline, color = c.muted)
                }
            }
            rule.notes.orEmpty().lines().map { it.trim() }.filter { it.isNotEmpty() }.forEach { n ->
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Icon(Icons.Filled.CheckCircle, null, Modifier.size(20.dp), tint = c.brand)
                    Text(n, style = KType.body, color = c.ink)
                }
            }
            PrimaryButton("ไปอัปเดตที่ Google Play", {
                runCatching { ctx.startActivity(Intent(Intent.ACTION_VIEW, rule.store)) }
                close()
            }, Modifier.fillMaxWidth())
            TextButton({ close() }, Modifier.fillMaxWidth().heightIn(min = 48.dp)) { Text("ไว้ทีหลัง", style = KType.headline, color = c.ink) }
        }
    }
}
