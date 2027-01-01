package com.kintaewnee.customer.ui.components

import androidx.compose.material3.LocalContentColor
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.tween
import androidx.compose.ui.draw.drawBehind
import android.Manifest
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.AccountCircle
import androidx.compose.material.icons.filled.Restaurant
import androidx.compose.material.icons.outlined.ErrorOutline
import androidx.compose.material.icons.outlined.WifiOff
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import com.kintaewnee.customer.ui.initial
import kotlinx.coroutines.launch
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import coil.compose.AsyncImagePainter
import coil.request.ImageRequest
import com.kintaewnee.customer.ui.LocalNav
import com.kintaewnee.customer.ui.Routes
import com.kintaewnee.customer.ui.imageUrl
import com.kintaewnee.customer.ui.thumbUrl
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType
import com.kintaewnee.customer.ui.theme.semibold

/** รูปจาก API (ไม่มีรูป = ไอคอนจานบนพื้นเทา)
 *  ปกติขอรูปเล็ก (?s=sm) สำหรับการ์ด · full = รูปใหญ่เต็มความกว้างจอ (หัวร้าน แบนเนอร์) ระหว่างรอใช้รูปเล็กที่เคยโหลดคั่น
 *  ใช้ AsyncImage แทน SubcomposeAsyncImage: ไม่ต้องวัดซ้อนทุกรูปตอนเลื่อน */
@Composable
fun RemoteImage(path: String?, modifier: Modifier = Modifier, full: Boolean = false) {
    val thumb = thumbUrl(path)
    val url = if (full) imageUrl(path) else thumb
    Box(modifier.background(K.colors.fill), contentAlignment = Alignment.Center) {
        if (url == null) {
            PlaceholderIcon()
            return@Box
        }
        val ctx = LocalContext.current
        val request = remember(url) {
            ImageRequest.Builder(ctx).data(url).memoryCacheKey(url)
                .apply { if (full) placeholderMemoryCacheKey(thumb) }
                // โหลดครั้งแรกค่อย ๆ ชัดขึ้น · รูปที่อยู่ในหน่วยความจำแล้วขึ้นทันที (Coil ข้ามให้เอง)
                .crossfade(Motion.OPEN).build()
        }
        var waiting by remember(url) { mutableStateOf(false) }
        AsyncImage(
            model = request,
            contentDescription = null,
            contentScale = ContentScale.Crop,
            modifier = Modifier.fillMaxSize(),
            onState = { st ->
                waiting = when (st) {
                    is AsyncImagePainter.State.Success -> false
                    is AsyncImagePainter.State.Loading -> st.painter == null
                    else -> true
                }
            },
        )
        if (waiting) PlaceholderIcon()
    }
}

@Composable
private fun PlaceholderIcon() {
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        Icon(Icons.Filled.Restaurant, null, tint = K.colors.muted.copy(alpha = 0.7f), modifier = Modifier.size(22.dp))
    }
}

/** ชิปกรอง (เปิด/ปิด) */
@Composable
fun Chip(title: String, on: Boolean, onClick: () -> Unit) {
    val haptic = LocalHapticFeedback.current
    val c = K.colors
    val bg by animateColorAsState(if (on) c.ink else c.surface, tween(Motion.CLOSE), label = "chip")
    Box(
        Modifier
            .height(36.dp)
            .clip(CircleShape)
            .drawBehind { drawRect(bg) }
            .border(1.dp, if (on) Color.Transparent else c.line, CircleShape)
            .clickable {
                if (!on) haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                onClick()
            }
            .padding(horizontal = 14.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(title, style = if (on) KType.subheadline.semibold() else KType.subheadline, color = if (on) c.onInk else c.ink, maxLines = 1)
    }
}

/** หน้าโหลดไม่ขึ้น: บอกเหตุผลและปุ่มลองใหม่ (เหมือน iOS LoadError) */
@Composable
fun LoadError(message: String, modifier: Modifier = Modifier, retry: suspend () -> Unit) {
    val c = K.colors
    val scope = androidx.compose.runtime.rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }
    val off = message == com.kintaewnee.customer.api.OFFLINE
    Column(modifier.fillMaxWidth().padding(horizontal = 24.dp, vertical = 40.dp), Arrangement.spacedBy(8.dp), Alignment.CenterHorizontally) {
        Icon(if (off) Icons.Outlined.WifiOff else Icons.Outlined.ErrorOutline, null, tint = c.muted, modifier = Modifier.size(36.dp))
        Text(if (off) "ต่ออินเทอร์เน็ตไม่ได้" else message, style = KType.headline, color = c.ink, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
        if (off) Text("ตรวจสอบเน็ตแล้วลองใหม่", style = KType.subheadline, color = c.muted)
        PillButton(
            if (busy) "กำลังลองใหม่…" else "ลองใหม่", { scope.launch { busy = true; try { retry() } finally { busy = false } } },
            Modifier.padding(top = 8.dp), height = 48.dp, size = 16, full = false, pad = 40.dp, enabled = !busy,
        )
    }
}

/** กล่องแจ้งข้อผิดพลาด */
@Composable
fun ErrorBanner(message: String?, modifier: Modifier = Modifier) {
    if (message == null) return
    Text(
        message,
        style = KType.subheadline,
        color = K.colors.bad,
        modifier = modifier.fillMaxWidth().clip(RoundedCornerShape(K.radius)).background(K.colors.badBg).padding(12.dp),
    )
}

enum class Tone { Warn, Ok, Info }

/** กล่องหมายเหตุ (เหลือง/เขียว/เทา) */
@Composable
fun NoteBox(text: String, tone: Tone = Tone.Info, modifier: Modifier = Modifier) {
    val c = K.colors
    Text(
        text,
        style = KType.subheadline,
        color = when (tone) { Tone.Warn -> c.warn; Tone.Ok -> c.ok; Tone.Info -> c.ink },
        modifier = modifier.fillMaxWidth().clip(RoundedCornerShape(K.radius))
            .background(when (tone) { Tone.Warn -> c.warnBg; Tone.Ok -> c.okBg; Tone.Info -> c.fill })
            .padding(12.dp),
    )
}

/** ปุ่มหลัก: ดำ (ขาวในโหมดมืด) · orange = ปุ่มชวนทำสำคัญ เช่น ใส่ตะกร้า ไปจ่ายเงิน เปิดการ์ด */
@Composable
fun PrimaryButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    orange: Boolean = false,
    enabled: Boolean = true,
    leading: (@Composable () -> Unit)? = null,
    /** ราคาต่อท้ายข้อความ (ตัวเลขเปลี่ยนแบบนุ่ม) */
    price: Int? = null,
    /** ปุ่มสั่ง/จ่าย: ข้อความ → วงหมุน → เครื่องหมายถูก */
    press: Press? = null,
    busyText: String = text,
) {
    val c = K.colors
    val haptic = LocalHapticFeedback.current
    Button(
        onClick = {
            if (press?.busy != true) { haptic.performHapticFeedback(HapticFeedbackType.LongPress); onClick() }
        },
        enabled = enabled,
        modifier = modifier.fillMaxWidth().heightIn(min = 52.dp),
        shape = CircleShape,
        colors = ButtonDefaults.buttonColors(
            containerColor = if (orange) c.brand else c.ink,
            contentColor = if (orange) Color.White else c.onInk,
            disabledContainerColor = c.muted.copy(alpha = 0.5f),
            disabledContentColor = Color.White,
        ),
        contentPadding = PaddingValues(horizontal = 20.dp, vertical = 12.dp),
    ) {
        val label = @Composable {
            Row(verticalAlignment = Alignment.CenterVertically) {
                if (leading != null) { leading(); Spacer(Modifier.width(8.dp)) }
                Text(if (price != null) "$text · " else text, style = KType.headline, maxLines = 1, overflow = TextOverflow.Ellipsis)
                if (price != null) SoftPrice(price, KType.headline, LocalContentColor.current)
            }
        }
        if (press != null) PressLabel(press.phase, text, busyText, label) else label()
    }
}

/** ปุ่มรอง ขอบเทา */
@Composable
fun SecondaryButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true, danger: Boolean = false) {
    val c = K.colors
    OutlinedButton(
        onClick = onClick,
        enabled = enabled,
        modifier = modifier.fillMaxWidth().heightIn(min = 48.dp),
        shape = CircleShape,
        border = BorderStroke(1.dp, c.line),
        colors = ButtonDefaults.outlinedButtonColors(contentColor = if (danger) c.bad else c.ink),
    ) { Text(text, style = KType.callout.semibold()) }
}

/** การ์ดพื้นขาวมุมมน เงาบาง (โหมดมืดไม่มีเงา) */
@Composable
fun Card(modifier: Modifier = Modifier, padding: Dp = 14.dp, content: @Composable () -> Unit) {
    val dark = K.colors.dark
    Box(
        modifier
            .fillMaxWidth()
            .then(if (dark) Modifier else Modifier.shadow(8.dp, RoundedCornerShape(K.radius), ambientColor = Color.Black.copy(alpha = 0.06f), spotColor = Color.Black.copy(alpha = 0.08f)))
            .clip(RoundedCornerShape(K.radius))
            .background(K.colors.surface)
            .padding(padding),
    ) { content() }
}

/** แถบหัวหน้าจอ: ปุ่มกลับ + ชื่อ + ปุ่มด้านขวา */
@Composable
fun TopBar(
    title: String,
    onBack: (() -> Unit)? = null,
    large: Boolean = false,
    actions: @Composable RowScope.() -> Unit = {},
) {
    val c = K.colors
    // จอกว้าง: หน้าแรกของแท็บมีแถบบน (MainBar) อยู่แล้ว ไม่ต้องมีหัวซ้ำ
    if (LocalScreen.current.wide && large) return Spacer(Modifier.height(10.dp))
    Column(Modifier.fillMaxWidth().background(c.bgSoft).statusBarsPadding()) {
        Row(Modifier.fillMaxWidth().height(52.dp).padding(horizontal = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            // หน้าแรกของช่องขวา (จอกว้าง) ไม่มีที่ให้กลับ
            if (onBack != null && !LocalNav.current.atRoot) {
                IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "กลับ", tint = c.ink) }
            } else {
                Spacer(Modifier.width(12.dp))
            }
            if (!large) {
                Text(title, style = KType.headline, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
            } else {
                Spacer(Modifier.weight(1f))
            }
            actions()
        }
        if (large) {
            Text(title, style = KType.largeTitle, color = c.ink, modifier = Modifier.padding(start = 16.dp, end = 16.dp, bottom = 8.dp))
        }
    }
}

/** ปุ่มกลับมาตรฐาน */
@Composable
fun backAction(): () -> Unit {
    val nav = LocalNav.current
    return { nav.popBackStack() }
}

/** หน้าว่าง ไอคอน + หัวข้อ + คำอธิบาย + ปุ่ม */
@Composable
fun EmptyState(
    title: String,
    message: String? = null,
    icon: androidx.compose.ui.graphics.vector.ImageVector? = null,
    modifier: Modifier = Modifier,
    action: (@Composable () -> Unit)? = null,
) {
    val c = K.colors
    Column(
        modifier.fillMaxWidth().padding(horizontal = 32.dp, vertical = 48.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        if (icon != null) Icon(icon, null, tint = c.muted, modifier = Modifier.size(44.dp))
        Text(title, style = KType.title3, color = c.ink, textAlign = TextAlign.Center)
        if (message != null) Text(message, style = KType.subheadline, color = c.muted, textAlign = TextAlign.Center)
        if (action != null) { Spacer(Modifier.height(4.dp)); action() }
    }
}

/** แท็บที่ต้องล็อกอินก่อน */
@Composable
fun LoginRequired(title: String, message: String, modifier: Modifier = Modifier) {
    val nav = LocalNav.current
    Box(modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        EmptyState(title, message, Icons.Filled.AccountCircle) {
            PrimaryButton("เข้าสู่ระบบ", { nav.navigate(Routes.LOGIN) }, Modifier.width(200.dp))
        }
    }
}

/** ดาว ★ 4.5 (12) */
@Composable
fun RatingLabel(rating: Double?, count: Int? = null) {
    if (rating == null) return
    Row(horizontalArrangement = Arrangement.spacedBy(2.dp), verticalAlignment = Alignment.CenterVertically) {
        Text("★", style = KType.subheadline, color = Color(0xFFF59E0B))
        Text(String.format(java.util.Locale.US, "%.1f", rating), style = KType.subheadline, color = K.colors.ink)
        if (count != null && count > 0) Text("($count)", style = KType.subheadline, color = K.colors.muted)
    }
}

@Composable
fun Loading(modifier: Modifier = Modifier) {
    Box(modifier.fillMaxWidth().padding(32.dp), contentAlignment = Alignment.Center) {
        CircularProgressIndicator(color = K.colors.brand, strokeWidth = 3.dp, modifier = Modifier.size(28.dp))
    }
}

/** ปุ่มเปิดหน้าตั้งค่าแอป (เมื่อผู้ใช้เคยปิดสิทธิ์) */
@Composable
fun SettingsLinkButton(text: String = "เปิดในการตั้งค่า") {
    val ctx = LocalContext.current
    TextButton(onClick = {
        ctx.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", ctx.packageName, null)))
    }) { Text(text, color = K.colors.brand, style = KType.callout) }
}

/** เปิดลิงก์ในเบราว์เซอร์ */
fun openUrl(ctx: android.content.Context, url: String) {
    runCatching { ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) }
}

/** ขอสิทธิ์ตำแหน่งตอนผู้ใช้กด แล้วอ่านตำแหน่ง */
@Composable
fun rememberLocationRequest(onResult: (Boolean) -> Unit): () -> Unit {
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { r ->
        onResult(r.values.any { it })
    }
    return { launcher.launch(arrayOf(Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION)) }
}

/** วงกลมตัวอักษร (รูปโปรไฟล์ไม่มี) */
@Composable
fun Avatar(path: String?, name: String, size: Dp) {
    val c = K.colors
    if (path != null) {
        RemoteImage(path, Modifier.size(size).clip(CircleShape))
    } else {
        Box(Modifier.size(size).clip(CircleShape).background(c.brandTint), contentAlignment = Alignment.Center) {
            Text(name.initial, style = KType.headline, color = c.brand)
        }
    }
}
