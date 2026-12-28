package com.kintaewnee.shop.ui.screens

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.kintaewnee.shop.Config
import com.kintaewnee.shop.R
import com.kintaewnee.shop.launchApp
import com.kintaewnee.shop.store.AppUpdate
import com.kintaewnee.shop.store.AppVersionRule
import com.kintaewnee.shop.ui.components.Ic
import com.kintaewnee.shop.ui.components.PrimaryButton
import com.kintaewnee.shop.ui.components.Sheet
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.TextBtn
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.KType

/** หน้าบังคับอัปเดต (แทนทั้งแอปจนกว่าจะอัปเดต) · คู่กับ AppUpdate.swift */
@Composable
fun UpdateRequiredView(rule: AppVersionRule) {
    val context = LocalContext.current
    var checking by remember { mutableStateOf(false) }
    val store = rule.store
    Column(Modifier.fillMaxSize().background(K.colors.surface).statusBarsPadding().navigationBarsPadding().padding(24.dp), Arrangement.spacedBy(16.dp), Alignment.CenterHorizontally) {
        Spacer(Modifier.weight(1f))
        Image(painterResource(R.drawable.logo), null, Modifier.size(88.dp).clip(RoundedCornerShape(22.dp)))
        T("มีแอปร้านค้าเวอร์ชันใหม่", KType.title2)
        T("เวอร์ชัน ${AppUpdate.current} ใช้ต่อไม่ได้แล้ว อัปเดตก่อนเพื่อรับออเดอร์ต่อ", KType.body, K.colors.muted, align = TextAlign.Center)
        Spacer(Modifier.weight(1f))
        if (store != null) PrimaryButton("อัปเดตใน Google Play") { context.openUrl(rule.storeUrl) }
        else {
            T("ลิงก์ Google Play ยังไม่พร้อม ใช้เว็บร้านค้ารับออเดอร์ไปก่อนได้", KType.subheadline, K.colors.muted, align = TextAlign.Center)
            PrimaryButton("เปิดเว็บร้านค้า") { context.openUrl(Config.SHOP_ORIGIN) }
        }
        TextBtn(if (checking) "กำลังตรวจ" else "ลองอีกครั้ง", Modifier.fillMaxWidth(), K.colors.ink, !checking) {
            checking = true
            launchApp {
                AppUpdate.check()
                checking = false
            }
        }
    }
}

/** หน้าต่าง "มีเวอร์ชันใหม่" (ไม่บังคับ) */
@Composable
fun UpdateOffer() {
    val rule = AppUpdate.offer.collectAsState().value ?: return
    val context = LocalContext.current
    Sheet({ AppUpdate.later() }) { close ->
        Row(horizontalArrangement = Arrangement.spacedBy(14.dp), verticalAlignment = Alignment.CenterVertically) {
            Image(painterResource(R.drawable.logo), null, Modifier.size(60.dp).clip(RoundedCornerShape(16.dp)))
            Column {
                T("มีเวอร์ชันใหม่ ${rule.latestVersion.orEmpty()}", KType.title2)
                T("ตอนนี้ใช้ ${AppUpdate.current} อยู่", KType.subheadline, K.colors.muted)
            }
        }
        rule.notes.orEmpty().lines().map { it.trim() }.filter { it.isNotEmpty() }.forEach { n ->
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Ic(Icons.Filled.CheckCircle, 20.dp, K.colors.brand)
                T(n, KType.body)
            }
        }
        PrimaryButton("ไปอัปเดตที่ Google Play") {
            context.openUrl(rule.storeUrl)
            close()
        }
        TextBtn("ไว้ทีหลัง", Modifier.fillMaxWidth(), K.colors.ink) { close() }
    }
}
