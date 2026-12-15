package com.kintaewnee.customer.ui.screens

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Build
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.outlined.ExpandLess
import androidx.compose.material.icons.outlined.ExpandMore
import androidx.compose.material.icons.outlined.Mail
import androidx.compose.material.icons.outlined.NotificationsNone
import androidx.compose.material.icons.outlined.PanTool
import androidx.compose.material.icons.outlined.QrCode2
import androidx.compose.material.icons.outlined.ShoppingBag
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.RadioButton
import androidx.compose.material3.RadioButtonDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.kintaewnee.customer.AppState
import com.kintaewnee.customer.Config
import com.kintaewnee.customer.R
import com.kintaewnee.customer.api.Api
import com.kintaewnee.customer.api.BlocksResponse
import com.kintaewnee.customer.api.DeleteCheck
import com.kintaewnee.customer.api.ShopDetail
import com.kintaewnee.customer.store.Push
import com.kintaewnee.customer.store.Safety
import com.kintaewnee.customer.ui.LocalNav
import com.kintaewnee.customer.ui.Routes
import com.kintaewnee.customer.ui.components.Avatar
import com.kintaewnee.customer.ui.components.ConfirmDialog
import com.kintaewnee.customer.ui.components.EmptyState
import com.kintaewnee.customer.ui.components.ErrorBanner
import com.kintaewnee.customer.ui.components.Field
import com.kintaewnee.customer.ui.components.InfoDialog
import com.kintaewnee.customer.ui.components.ListButton
import com.kintaewnee.customer.ui.components.ListRow
import com.kintaewnee.customer.ui.components.ListSection
import com.kintaewnee.customer.ui.components.ListToggle
import com.kintaewnee.customer.ui.components.LoginRequired
import com.kintaewnee.customer.ui.components.NoteBox
import com.kintaewnee.customer.ui.components.PrimaryButton
import com.kintaewnee.customer.ui.components.SecondaryButton
import com.kintaewnee.customer.ui.components.SettingsLinkButton
import com.kintaewnee.customer.ui.components.Tone
import com.kintaewnee.customer.ui.components.TopBar
import com.kintaewnee.customer.ui.components.backAction
import com.kintaewnee.customer.ui.components.openUrl
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType
import com.kintaewnee.customer.ui.theme.bold
import kotlinx.coroutines.launch

private val TERMS_URL = "${Config.SITE_ORIGIN}/terms"
private val PRIVACY_URL = "${Config.SITE_ORIGIN}/privacy"

/** หน้าต้อนรับครั้งแรก (เหมือน WelcomePage ของเว็บ) */
@Composable
fun WelcomeScreen(onLogin: () -> Unit, onSkip: () -> Unit) {
    val c = K.colors
    Column(
        Modifier.fillMaxSize().background(c.heroBg).statusBarsPadding().navigationBarsPadding().padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        Spacer(Modifier.weight(1f))
        Image(painterResource(R.drawable.logo), null, Modifier.size(112.dp).clip(RoundedCornerShape(28.dp)))
        Text("กินแถวนี้", style = KType.largeTitle, color = c.heroText)
        Text("สั่งอาหารร้านหลัง มจพ.\nรับที่ร้าน ให้ร้านส่ง หรือกินที่ร้าน", style = KType.body, color = c.heroText.copy(alpha = 0.8f), textAlign = TextAlign.Center)
        Column(Modifier.padding(top = 8.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Feature(Icons.Outlined.ShoppingBag, "สั่งล่วงหน้า ไม่ต้องรอคิวหน้าร้าน")
            Feature(Icons.Outlined.QrCode2, "จ่ายพร้อมเพย์ตรงกับร้าน แนบสลิปในแอป")
            Feature(Icons.Outlined.NotificationsNone, "แจ้งเตือนเมื่ออาหารพร้อม")
        }
        Spacer(Modifier.weight(1f))
        PrimaryButton("เริ่มเลย", onLogin, orange = true)
        TextButton(onClick = onSkip) { Text("ดูร้านก่อน ไม่ต้องเข้าสู่ระบบ", color = c.heroText, style = KType.callout) }
    }
}

@Composable
private fun Feature(icon: androidx.compose.ui.graphics.vector.ImageVector, text: String) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        Icon(icon, null, tint = K.colors.heroText)
        Text(text, style = KType.callout, color = K.colors.heroText)
    }
}

/** เข้าสู่ระบบ: Google · Apple และ LINE ยังไม่เปิด · บัญชีทดลอง (เมื่อเซิร์ฟเวอร์เปิด) */
@Composable
fun LoginScreen() {
    val session = AppState.session
    val nav = LocalNav.current
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val c = K.colors
    val me by session.me.collectAsState()
    val busy by session.busy.collectAsState()
    val error by session.loginError.collectAsState()
    val config by session.config.collectAsState()
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }

    LaunchedEffect(Unit) { session.loginError.value = null }
    LaunchedEffect(me?.user?.id) { if (me?.user != null) nav.popBackStack() }

    Column(Modifier.fillMaxSize().background(c.bgSoft)) {
        TopBar("") { IconButton(onClick = { nav.popBackStack() }) { Icon(Icons.Filled.Close, "ปิด", tint = c.ink) } }
        Column(
            Modifier.fillMaxSize().verticalScroll(rememberScrollState()).imePadding().padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Image(painterResource(R.drawable.logo), null, Modifier.size(88.dp).clip(RoundedCornerShape(22.dp)))
            Text("เข้าสู่ระบบกินแถวนี้", style = KType.title2, color = c.ink)
            Text("ใช้บัญชีเดียวกับบนเว็บ ออเดอร์และร้านโปรดจะตามมาด้วย", style = KType.subheadline, color = c.muted, textAlign = TextAlign.Center)
            PrimaryButton(
                if (busy) "กำลังเข้าสู่ระบบ…" else "ดำเนินการต่อด้วย Google",
                { scope.launch { session.signInWithGoogle(ctx as Activity) } },
                enabled = !busy,
                leading = { Text("G", style = KType.headline.bold()) },
            )
            SecondaryButton("ดำเนินการต่อด้วย Apple", {}, enabled = false)
            SecondaryButton("ดำเนินการต่อด้วย LINE", {}, enabled = false)
            Text("Apple และ LINE ยังไม่เปิดใช้", style = KType.footnote, color = c.muted)
            ErrorBanner(error)
            if (config?.demo == true) {
                Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(K.radius)).background(c.surface).padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("บัญชีทดลอง", style = KType.headline, color = c.ink)
                    Field(email, { email = it }, "อีเมล")
                    Field(password, { password = it }, "รหัสผ่าน", password = true)
                    TextButton(
                        onClick = { scope.launch { session.signInDemo(email.trim(), password) } },
                        enabled = !busy && email.isNotBlank() && password.isNotEmpty(),
                    ) { Text("เข้าสู่ระบบแบบทดลอง", color = c.brand, style = KType.callout) }
                }
            }
            Text("การเข้าสู่ระบบถือว่ายอมรับข้อกำหนดการใช้งานและนโยบายความเป็นส่วนตัว ซึ่งจะให้กดยืนยันอีกครั้งก่อนสั่งครั้งแรก", style = KType.caption, color = c.muted, textAlign = TextAlign.Center)
            Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                TextButton(onClick = { openUrl(ctx, TERMS_URL) }) { Text("ข้อกำหนด", color = c.brand, style = KType.footnote) }
                TextButton(onClick = { openUrl(ctx, PRIVACY_URL) }) { Text("ความเป็นส่วนตัว", color = c.brand, style = KType.footnote) }
            }
        }
    }
}

/** ยอมรับข้อกำหนด + นโยบายความเป็นส่วนตัว (ต้องทำก่อนสั่งครั้งแรก) · รับข่าวโปรไม่บังคับ */
@Composable
fun TermsScreen() {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val c = K.colors
    var terms by remember { mutableStateOf(false) }
    var privacy by remember { mutableStateOf(false) }
    var promo by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    BackHandler { (ctx as? Activity)?.moveTaskToBack(true) }
    Column(Modifier.fillMaxSize().background(c.bgSoft)) {
        TopBar("ข้อกำหนดการใช้งาน")
        Column(Modifier.verticalScroll(rememberScrollState())) {
            ListSection {
                ListRow { Text("ก่อนเริ่มสั่งอาหาร อ่านและกดยอมรับข้อกำหนดของกินแถวนี้", style = KType.body, color = c.ink) }
                ListButton("อ่านข้อกำหนดการใช้งาน", { openUrl(ctx, TERMS_URL) })
                ListButton("อ่านนโยบายความเป็นส่วนตัว", { openUrl(ctx, PRIVACY_URL) }, divider = false)
            }
            ListSection {
                ListToggle("ยอมรับข้อกำหนดการใช้งาน", terms, { terms = it })
                ListToggle("ยอมรับนโยบายความเป็นส่วนตัว", privacy, { privacy = it })
                ListToggle("รับข่าวโปรโมชันจากร้าน (ไม่บังคับ)", promo, { promo = it }, divider = false)
            }
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                ErrorBanner(error)
                PrimaryButton(if (busy) "กำลังบันทึก…" else "ยืนยัน", {
                    scope.launch {
                        busy = true
                        try { AppState.session.acceptTerms(promo) } catch (e: Exception) { error = e.message } finally { busy = false }
                    }
                }, enabled = terms && privacy && !busy)
            }
        }
    }
}

/** ชื่อ-นามสกุล + ชื่อเล่น (ร้านใช้เรียกรับอาหาร) + ที่ส่งประจำ */
@Composable
fun ProfileEditScreen(required: Boolean) {
    val session = AppState.session
    val nav = LocalNav.current
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val c = K.colors
    val u = session.user
    var name by remember { mutableStateOf(u?.name.orEmpty()) }
    var nickname by remember { mutableStateOf(u?.nickname.orEmpty()) }
    var homeNote by remember { mutableStateOf(u?.homeNote.orEmpty()) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    if (required) BackHandler { (ctx as? Activity)?.moveTaskToBack(true) }
    Column(Modifier.fillMaxSize().background(c.bgSoft)) {
        TopBar("โปรไฟล์", onBack = if (required) null else ({ nav.popBackStack() }))
        Column(Modifier.verticalScroll(rememberScrollState()).imePadding().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            if (required) NoteBox("กรอกชื่อก่อนเริ่มสั่ง ร้านจะใช้ชื่อเล่นเรียกตอนรับอาหาร")
            Field(name, { name = it }, "ชื่อ-นามสกุล")
            Field(nickname, { nickname = it }, "ชื่อเล่น")
            Field(homeNote, { homeNote = it }, "ที่ส่งประจำ (ไม่บังคับ) เช่น หอพัก ห้อง 305")
            ErrorBanner(error)
            PrimaryButton(if (busy) "กำลังบันทึก…" else "บันทึก", {
                scope.launch {
                    busy = true
                    try {
                        session.saveProfile(name.trim(), nickname.trim(), homeNote.trim())
                        if (!required) nav.popBackStack()
                    } catch (e: Exception) { error = e.message } finally { busy = false }
                }
            }, enabled = !busy && name.isNotBlank() && nickname.isNotBlank())
        }
    }
}

/** บัญชี: ข้อมูลผู้ใช้ แก้โปรไฟล์ แจ้งเตือน ช่วยเหลือ ออกจากระบบ ลบบัญชี */
@Composable
fun AccountScreen() {
    val session = AppState.session
    val nav = LocalNav.current
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val c = K.colors
    val me by session.me.collectAsState()
    val u = me?.user
    var confirmLogout by remember { mutableStateOf(false) }
    var confirmDelete by remember { mutableStateOf(false) }
    var deleting by remember { mutableStateOf(false) }
    var deleteError by remember { mutableStateOf<String?>(null) }
    var deleted by remember { mutableStateOf(false) }

    Column(Modifier.fillMaxSize().background(c.bgSoft)) {
        TopBar("บัญชี", large = true)
        if (u == null) {
            Box(Modifier.weight(1f)) {
                LoginRequired("ยังไม่ได้เข้าสู่ระบบ", "เข้าสู่ระบบด้วย Google เพื่อสั่งอาหาร ดูออเดอร์ และเก็บร้านโปรด")
            }
            Row(Modifier.fillMaxWidth().padding(bottom = 8.dp), horizontalArrangement = Arrangement.Center) {
                TextButton(onClick = { nav.navigate(Routes.SUPPORT) }) { Text("ติดต่อเรา", color = c.brand, style = KType.footnote) }
                TextButton(onClick = { openUrl(ctx, TERMS_URL) }) { Text("ข้อกำหนด", color = c.brand, style = KType.footnote) }
                TextButton(onClick = { openUrl(ctx, PRIVACY_URL) }) { Text("ความเป็นส่วนตัว", color = c.brand, style = KType.footnote) }
            }
        } else {
            Column(Modifier.verticalScroll(rememberScrollState()).padding(bottom = 24.dp)) {
                ListSection {
                    ListRow {
                        Avatar(u.avatarUrl, u.name, 56.dp)
                        Column(Modifier.weight(1f)) {
                            Text(u.name, style = KType.headline, color = c.ink)
                            if (!u.nickname.isNullOrEmpty()) Text("ชื่อเล่น: ${u.nickname}", style = KType.subheadline, color = c.ink)
                            Text(u.email, style = KType.footnote, color = c.muted)
                        }
                    }
                    if (u.isDemo == true) ListRow { NoteBox("บัญชีทดลอง: ใช้ข้อมูลร้านทดลองเท่านั้น") }
                    ListButton("แก้ไขโปรไฟล์", { nav.navigate(Routes.PROFILE) }, divider = false)
                }
                if (!u.homeNote.isNullOrEmpty()) {
                    ListSection("ที่ส่งประจำ") { ListRow(divider = false) { Text(u.homeNote, style = KType.body, color = c.ink) } }
                }
                ListSection("การจ่ายเงิน") { ListButton("ประวัติการจ่าย", { nav.navigate(Routes.PAYMENTS) }, divider = false) }
                SavedRefundAccountSection()
                ListSection("การแจ้งเตือน", footer = "แจ้งเตือนทุกอย่างดูย้อนหลังได้ที่กระดิ่งหน้าแรก") { PushSettingRow() }
                ListSection("ช่วยเหลือและความปลอดภัย") {
                    ListButton("ติดต่อและช่วยเหลือ", { nav.navigate(Routes.SUPPORT) })
                    ListButton("ร้านที่บล็อกไว้", { nav.navigate(Routes.BLOCKED) }, divider = false)
                }
                ListSection("เกี่ยวกับ") {
                    ListButton("ข้อกำหนดการใช้งาน", { openUrl(ctx, TERMS_URL) })
                    ListButton("นโยบายความเป็นส่วนตัว", { openUrl(ctx, PRIVACY_URL) })
                    ListButton("เปิดเว็บกินแถวนี้", { openUrl(ctx, Config.SITE_ORIGIN) }, divider = false)
                }
                ListSection { ListButton("ออกจากระบบ", { confirmLogout = true }, danger = true, divider = false) }
                ListSection(footer = "ลบบัญชีและข้อมูลส่วนตัวถาวร กู้คืนไม่ได้ ประวัติออเดอร์ที่ร้านต้องใช้จะเก็บแบบไม่ระบุชื่อ") {
                    ListButton(if (deleting) "กำลังลบบัญชี…" else "ลบบัญชี", {
                        // เช็กก่อนว่าลบได้ไหม (เป็นเจ้าของร้าน/พนักงาน/มีออเดอร์หรือคืนเงินค้าง = ลบไม่ได้)
                        scope.launch {
                            val block = runCatching { Api.get<DeleteCheck>("/account/delete-check") }.getOrNull()
                            if (block != null && !block.ok) deleteError = block.block?.error ?: "ยังลบบัญชีไม่ได้" else { deleteError = null; confirmDelete = true }
                        }
                    }, danger = true, enabled = !deleting && u.isDemo != true, divider = deleteError != null)
                    if (deleteError != null) ListRow(divider = false) { ErrorBanner(deleteError) }
                }
            }
        }
    }
    if (confirmLogout) ConfirmDialog("ออกจากระบบ?", null, "ออกจากระบบ", onConfirm = {
        scope.launch { session.logout(); AppState.favorites.reset() }
    }, onDismiss = { confirmLogout = false })
    if (confirmDelete) ConfirmDialog(
        "ลบบัญชีถาวร?",
        "ชื่อ อีเมล ร้านโปรด การแจ้งเตือน แชท เบอร์โทร และจุดส่งในออเดอร์เก่าจะถูกลบ ออเดอร์ที่ยังไม่จ่ายจะถูกยกเลิก เข้าสู่ระบบด้วย Google เดิมอีกครั้งจะได้บัญชีใหม่",
        "ลบบัญชี",
        onConfirm = {
            scope.launch {
                deleting = true
                try {
                    session.deleteAccount(); AppState.favorites.reset(); deleteError = null; deleted = true
                } catch (e: Exception) { deleteError = e.message } finally { deleting = false }
            }
        },
        onDismiss = { confirmDelete = false },
    )
    if (deleted) InfoDialog("ลบบัญชีแล้ว", "ข้อมูลบัญชีของคุณถูกลบแล้ว ขอบคุณที่ใช้กินแถวนี้") { deleted = false }
}

/** แถวสถานะการแจ้งเตือนในบัญชี */
@Composable
private fun PushSettingRow() {
    val c = K.colors
    val allowed by Push.allowed.collectAsState()
    val scope = rememberCoroutineScope()
    var asked by remember { mutableStateOf(false) }
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { ok ->
        asked = true
        Push.refreshPermission()
        if (ok) scope.launch { Push.upload() }
    }
    ListRow(divider = false) {
        Icon(Icons.Outlined.NotificationsNone, null, tint = c.ink)
        Column(Modifier.weight(1f)) {
            Text("แจ้งเตือนออเดอร์และแชท", style = KType.body, color = c.ink)
            if (allowed && !Push.available) Text("แจ้งเตือนบนเครื่องยังไม่เปิดในแอปรุ่นนี้", style = KType.caption, color = c.muted)
        }
        when {
            allowed -> Text("เปิดอยู่", style = KType.body, color = c.muted)
            asked || Build.VERSION.SDK_INT < 33 -> SettingsLinkButton()
            else -> TextButton(onClick = { launcher.launch(Manifest.permission.POST_NOTIFICATIONS) }) { Text("เปิด", color = c.brand, style = KType.callout) }
        }
    }
}

/** ร้านที่บล็อกไว้ (GET /blocks) เลิกบล็อกได้ */
@Composable
fun BlockedShopsScreen() {
    val c = K.colors
    val scope = rememberCoroutineScope()
    val ids = remember { mutableStateListOf<String>() }
    val names = remember { mutableStateMapOf<String, String>() }
    var loaded by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(Unit) {
        try {
            val r = Api.get<BlocksResponse>("/blocks")
            ids.clear(); ids.addAll(r.shopIds)
            for (id in r.shopIds) runCatching { Api.get<ShopDetail>("/shops/$id") }.getOrNull()?.let { names[id] = it.shop.name }
            error = null
        } catch (e: Exception) { error = e.message }
        loaded = true
    }
    Column(Modifier.fillMaxSize().background(c.bgSoft)) {
        TopBar("ร้านที่บล็อกไว้", onBack = backAction())
        Column(Modifier.verticalScroll(rememberScrollState())) {
            ErrorBanner(error, Modifier.padding(16.dp))
            if (loaded && ids.isEmpty()) {
                EmptyState("ยังไม่ได้บล็อกร้านไหน", "บล็อกร้านได้จากแชทออเดอร์หรือหน้าร้าน ร้านที่บล็อกจะไม่แสดงในหน้าแรกกับการสุ่ม และส่งข้อความหาคุณไม่ได้", Icons.Outlined.PanTool)
            }
            if (ids.isNotEmpty()) ListSection {
                ids.forEachIndexed { i, id ->
                    ListRow(divider = i < ids.lastIndex) {
                        Text(names[id] ?: "ร้าน ${id.take(8)}", style = KType.body, color = c.ink, modifier = Modifier.weight(1f))
                        TextButton(onClick = {
                            scope.launch {
                                try { Safety.unblock(id); ids.remove(id) } catch (e: Exception) { error = e.message }
                            }
                        }) { Text("เลิกบล็อก", color = c.brand, style = KType.subheadline) }
                    }
                }
            }
        }
    }
}

/** ติดต่อเราและช่วยเหลือ */
@Composable
fun SupportScreen() {
    val c = K.colors
    val ctx = LocalContext.current
    Column(Modifier.fillMaxSize().background(c.bgSoft)) {
        TopBar("ติดต่อและช่วยเหลือ", onBack = backAction())
        Column(Modifier.verticalScroll(rememberScrollState()).padding(bottom = 24.dp)) {
            ListSection(footer = "ตอบภายใน 1-2 วันทำการ เรื่องออเดอร์ให้แนบเลขออเดอร์มาด้วย") {
                ListRow(onClick = {
                    runCatching {
                        ctx.startActivity(Intent(Intent.ACTION_SENDTO, Uri.parse("mailto:${Safety.CONTACT_EMAIL}?subject=" + Uri.encode("ติดต่อกินแถวนี้"))))
                    }
                }) {
                    Icon(Icons.Outlined.Mail, null, tint = c.brand)
                    Text("อีเมลถึงทีมกินแถวนี้", style = KType.body, color = c.brand)
                }
                ListRow(divider = false) { Text(Safety.CONTACT_EMAIL, style = KType.footnote, color = c.muted) }
            }
            ListSection("เรื่องที่พบบ่อย") {
                Faq("อยากยกเลิกออเดอร์", "เปิดออเดอร์แล้วกด ยกเลิก ได้ก่อนร้านเริ่มทำ ถ้าร้านรับแล้วให้แชทคุยกับร้าน")
                Faq("จ่ายแล้วแต่ร้านยังไม่ยืนยัน", "แนบสลิปในหน้าออเดอร์ ร้านจะตรวจและยืนยัน ถ้าเกิน 15 นาทีให้แชทหาร้าน")
                Faq("เจอข้อความไม่เหมาะสมจากร้าน", "ในแชทกดปุ่ม ⋮ มุมขวาบน แล้วเลือก แจ้งข้อความไม่เหมาะสม หรือ บล็อกร้านนี้")
                Faq("อยากลบบัญชี", "ไปที่ บัญชี แล้วกด ลบบัญชี ด้านล่างสุด", divider = false)
            }
            ListSection("เอกสาร") {
                ListButton("ข้อกำหนดการใช้งาน", { openUrl(ctx, TERMS_URL) })
                ListButton("นโยบายความเป็นส่วนตัว", { openUrl(ctx, PRIVACY_URL) }, divider = false)
            }
        }
    }
}

@Composable
private fun Faq(q: String, a: String, divider: Boolean = true) {
    val c = K.colors
    var open by remember { mutableStateOf(false) }
    ListRow(onClick = { open = !open }, divider = divider && !open) {
        Text(q, style = KType.body, color = c.ink, modifier = Modifier.weight(1f))
        Icon(if (open) Icons.Outlined.ExpandLess else Icons.Outlined.ExpandMore, null, tint = c.muted)
    }
    if (open) ListRow(divider = divider) { Text(a, style = KType.subheadline, color = c.muted) }
}

/** แจ้งข้อความแชทที่ไม่เหมาะสม (POST /orders/:id/report) ผู้ดูแลจะตรวจ */
@Composable
fun ReportChatDialog(orderId: String, messageId: String?, quoted: String?, onBlock: (() -> Unit)?, onDismiss: () -> Unit) {
    val c = K.colors
    val scope = rememberCoroutineScope()
    var reason by remember { mutableStateOf(Safety.reasons[0]) }
    var detail by remember { mutableStateOf("") }
    var sending by remember { mutableStateOf(false) }
    var sent by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }

    suspend fun send(): Boolean {
        sending = true
        val extra = detail.trim()
        val text = (if (extra.isEmpty()) reason else "$reason: $extra").take(500)
        return try {
            Safety.report(orderId, text, messageId); error = null; true
        } catch (e: Exception) { error = e.message; false } finally { sending = false }
    }

    if (sent) {
        InfoDialog("ส่งเรื่องแล้ว", "ขอบคุณที่แจ้ง ผู้ดูแลจะตรวจข้อความนี้") { onDismiss() }
        return
    }
    androidx.compose.material3.AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = c.surface,
        title = { Text("แจ้งข้อความไม่เหมาะสม", style = KType.headline, color = c.ink) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                if (quoted != null) Text("“$quoted”", style = KType.subheadline, color = c.muted, maxLines = 3)
                Safety.reasons.forEach { r ->
                    Row(Modifier.fillMaxWidth().clickable { reason = r }, verticalAlignment = Alignment.CenterVertically) {
                        RadioButton(reason == r, { reason = r }, colors = RadioButtonDefaults.colors(selectedColor = c.brand))
                        Text(r, style = KType.body, color = c.ink)
                    }
                }
                Field(detail, { detail = it }, "รายละเอียดเพิ่มเติม (ไม่บังคับ)", singleLine = false, minLines = 2)
                Text("ผู้ดูแลจะได้รับเรื่องและตรวจข้อความล่าสุดในแชทนี้ ถ้าไม่อยากคุยกับร้านนี้อีก บล็อกร้านได้ทันที", style = KType.footnote, color = c.muted)
                if (onBlock != null) {
                    TextButton(onClick = { scope.launch { if (send()) { onBlock(); onDismiss() } } }, enabled = !sending) {
                        Text("ส่งเรื่องและบล็อกร้านนี้", color = c.bad, style = KType.callout)
                    }
                }
                ErrorBanner(error)
            }
        },
        confirmButton = {
            TextButton(onClick = { scope.launch { if (send()) sent = true } }, enabled = !sending) {
                Text(if (sending) "กำลังส่ง…" else "ส่ง", color = c.brand, style = KType.callout)
            }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("ยกเลิก", color = c.ink, style = KType.callout) } },
    )
}
