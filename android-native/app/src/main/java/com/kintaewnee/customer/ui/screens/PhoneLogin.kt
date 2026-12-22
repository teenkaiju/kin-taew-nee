package com.kintaewnee.customer.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.shrinkVertically
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsTopHeight
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.automirrored.outlined.Chat
import androidx.compose.material.icons.automirrored.outlined.HelpOutline
import androidx.compose.material.icons.automirrored.outlined.Logout
import androidx.compose.material.icons.automirrored.outlined.Undo
import androidx.compose.material.icons.automirrored.outlined.VolumeUp
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kintaewnee.customer.AppState
import com.kintaewnee.customer.R
import com.kintaewnee.customer.api.*
import com.kintaewnee.customer.store.*
import com.kintaewnee.customer.ui.*
import com.kintaewnee.customer.ui.components.*
import com.kintaewnee.customer.ui.theme.*
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/** หน้าเข้าระบบบนมือถือ (M-Login): พื้นส้ม ปิ่นโตใหญ่ แผ่นขาวกับปุ่มเข้าระบบ · โชว์เฉพาะวิธีที่เปิดใช้จริง · เหมือน iOS Views/PhoneLogin.swift */
@Composable
fun PhoneLogin(onBrowse: () -> Unit) {
    val c = K.colors
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val session = AppState.session
    val busy by session.busy.collectAsState()
    val error by session.loginError.collectAsState()
    val config by session.config.collectAsState()
    var email by remember { mutableStateOf(false) }
    val brand = Color(0xFFC2410C)
    if (email) {
        androidx.activity.compose.BackHandler { email = false }
        Column(Modifier.fillMaxSize().background(c.bgSoft)) {
            PhoneBar("อีเมลและรหัสผ่าน", { email = false })
            Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).imePadding().navigationBarsPadding().padding(16.dp)) { EmailAuthCard() }
        }
        return
    }
    Column(Modifier.fillMaxSize().background(brand)) {
        BoxWithConstraints(Modifier.weight(1f).fillMaxWidth().statusBarsPadding(), Alignment.Center) {
            // จอเตี้ยหรือตัวหนังสือใหญ่: ปิ่นโตเล็กลงก่อน
            val text = with(androidx.compose.ui.platform.LocalDensity.current) { 120.sp.toDp() } + 60.dp
            val room = maxHeight
            Column(Modifier.padding(horizontal = 24.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                val h = minOf(276.dp, room - text)
                if (h >= 60.dp) Pinto(h, Modifier.padding(bottom = 28.dp), ink = Color.White, fill = Color.White)
                Text("กินแถวนี้", style = KType.largeTitle.copy(fontSize = 34.sp, lineHeight = 46.sp), color = Color.White, modifier = Modifier.semantics { heading() })
                Text("ข้าวหลังมอ สั่งก่อน ไปถึงได้เลย", style = KType.body, color = Color.White, textAlign = TextAlign.Center, modifier = Modifier.padding(top = 6.dp))
            }
        }
        Column(
            Modifier.fillMaxWidth().clip(RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp)).background(c.surface).imePadding().navigationBarsPadding().padding(start = 16.dp, end = 16.dp, top = 24.dp, bottom = 8.dp),
            Arrangement.spacedBy(10.dp), Alignment.CenterHorizontally,
        ) {
            ErrorBanner(error)
            PillButton(if (busy) "กำลังเข้าสู่ระบบ…" else "เข้าด้วย Google", { scope.launch { session.signInWithGoogle(ctx as android.app.Activity) } }, kind = Kind.Ink, enabled = !busy)
            if (config?.app?.email == true) PillButton("ใช้อีเมลและรหัสผ่าน", { email = true }, kind = Kind.Line, enabled = !busy)
            if (config?.demo == true) Demo(busy)
            TextLink("ดูร้านก่อน ยังไม่เข้าระบบ", onBrowse)
            Row(verticalAlignment = Alignment.CenterVertically) {
                val s = KType.caption
                Text("เข้าใช้งานถือว่ายอมรับ", style = s, color = c.muted)
                Text("ข้อกำหนด", style = s.copy(textDecoration = TextDecoration.Underline), color = c.muted, modifier = Modifier.clickable { openUrl(ctx, TERMS_URL) }.padding(vertical = 10.dp))
                Text("และ", style = s, color = c.muted)
                Text("ความเป็นส่วนตัว", style = s.copy(textDecoration = TextDecoration.Underline), color = c.muted, modifier = Modifier.clickable { openUrl(ctx, PRIVACY_URL) }.padding(vertical = 10.dp))
            }
        }
    }
}

/** บัญชีทดลอง (เฉพาะเซิร์ฟเวอร์ที่เปิดไว้) */
@Composable
private fun Demo(busy: Boolean) {
    val scope = rememberCoroutineScope()
    var open by remember { mutableStateOf(false) }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    TextLink("บัญชีทดลอง", { open = !open }, color = K.colors.ink)
    AnimatedVisibility(open) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            BoxField("อีเมล", email, { email = it })
            BoxField("รหัสผ่าน", password, { password = it }, password = true, keyboard = KeyboardType.Password)
            PillButton("เข้าสู่ระบบแบบทดลอง", { scope.launch { AppState.session.signInDemo(email.trim(), password) } }, kind = Kind.Soft, height = 44.dp, size = 15, enabled = !busy && email.isNotBlank() && password.isNotEmpty())
        }
    }
}
