// ชิ้นส่วนหน้าเข้าสู่ระบบชุดใหม่ (แบบใน docs/design/login) · ชื่อตรงกับเว็บ AuthKit.tsx และ iOS AuthKit.swift
// วิธีใช้: ก๊อปไฟล์นี้ไปไว้ที่ ui/components/AuthKit.kt ของแต่ละแอป
//   แอปลูกค้า: ใช้ได้เลย
//   แอปร้านค้า: เปลี่ยน com.kintaewnee.customer เป็น com.kintaewnee.shop (2 ที่) และ AUTH_SHOP เป็น true
// แต่ละหน้าเขียนแค่: AuthStage ครอบ → AuthHead → ช่องกรอก → AuthButton แล้วต่อ API
package com.kintaewnee.customer.ui.components

import android.app.Activity
import android.provider.Settings
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.LinearOutSlowInEasing
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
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
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.outlined.Visibility
import androidx.compose.material.icons.outlined.VisibilityOff
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.view.WindowCompat
import com.kintaewnee.customer.ui.theme.*
import kotlin.math.PI
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin
import kotlinx.coroutines.launch

private const val AUTH_SHOP = false

private val Ground = Color(if (AUTH_SHOP) 0xFF7C2D12 else 0xFFC2410C)
private val Disc = Color(if (AUTH_SHOP) 0xFF6A240D else 0xFFB13A0A)
private val Sub = Color(if (AUTH_SHOP) 0xFFF3DDD3 else 0xFFFFE9DC)
private val OutEase = CubicBezierEasing(0.2f, 0.7f, 0.2f, 1f)

private fun type(size: Float, weight: FontWeight = FontWeight.Normal) = TextStyle(fontFamily = Noto, fontSize = size.sp, fontWeight = weight, lineHeight = (size * 1.42f).sp)

/** เครื่องปิดภาพเคลื่อนไหวไว้ */
@Composable
private fun isStill(): Boolean {
    val ctx = LocalContext.current
    return remember { Settings.Global.getFloat(ctx.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f }
}

// ---------------- ท่าของปิ่นโต ----------------

/** Open = ยกฝาตอนเปิดแอป · Idle = ไอร้อนลอย · Busy = เติมทีละชั้น · Error = ส่ายแล้วชั้นบนเอียง · Done = ชั้นหล่นครบ · Wait = กะพริบรอ · Still = นิ่ง */
enum class PintoMood { Open, Idle, Busy, Error, Done, Wait, Still }

private class Steam(val phase: Float?, val y: Float, val alpha: Float)

private fun span(t: Float, a: Float, b: Float) = ((t - a) / (b - a)).coerceIn(0f, 1f)
private fun out(x: Float) = 1 - (1 - x).pow(3)
private fun smooth(x: Float) = x * x * (3 - 2 * x)
/** เลยเป้านิดหนึ่งแล้วกลับ */
private fun back(x: Float): Float { val u = x - 1; return 1 + 2.4f * u * u * u + 1.4f * u * u }
private fun loop(t: Float, period: Float) = if (t < 0) 0f else (t % period) / period
/** ยกขึ้น ค้าง แล้วตกลงมาปิดที่ 0.8–1.0 */
private fun lift(t: Float, a: Float, b: Float, y: Float): Float { val d = span(t, 0.8f, 1f); return y * (out(span(t, a, b)) - d * d) }
private fun puff(t: Float) = List(3) { i ->
    val s = t - i * 1.1f
    if (s < 0) Steam(62f, 0f, 0f)
    else { val p = loop(s, 3.4f); Steam(62 - 184 * p, 0f, if (p < 0.3f) p / 0.3f * 0.5f else 0.5f * (1 - (p - 0.3f) / 0.7f)) }
}

/** ตำแหน่งของแต่ละชิ้น ณ วินาทีที่ t (หน่วยของแบบ สูง 302) · ชั้นเรียงบน กลาง ล่าง */
private class PintoPose(mood: PintoMood, t: Float) {
    var frameY = 0f
    var frameAlpha = 1f
    var tierY = listOf(0f, 0f, 0f)
    var tierAlpha = listOf(1f, 1f, 1f)
    var tilt = false
    var squashX = 1f
    var squashY = 1f
    var shake = 0f
    var spin = 0f
    var badge = 1f
    var steam = List(3) { Steam(null, 0f, 0f) }

    init {
        when (mood) {
            PintoMood.Still -> steam = List(3) { Steam(null, 0f, 0.4f) }
            PintoMood.Open -> {
                frameY = lift(t, 0.2f, 0.55f, -118f)
                tierY = listOf(lift(t, 0.3f, 0.6f, -52f), lift(t, 0.35f, 0.62f, -26f), 0f)
                if (t < 0.36f) {
                    val k = span(t, 0.12f, 0.22f) - span(t, 0.22f, 0.36f)
                    squashX = 1 + 0.04f * k; squashY = 1 - 0.06f * k
                } else {
                    val k = span(t, 0.98f, 1.06f) - back(span(t, 1.06f, 1.3f)).coerceAtLeast(0f)
                    squashX = 1 + 0.05f * k; squashY = 1 - 0.08f * k
                }
                badge = max(0f, if (t < 0.7f) 1 - out(span(t, 0.18f, 0.34f)) else back(span(t, 1.06f, 1.36f)))
                val s = out(span(t, 1.05f, 1.6f))
                steam = List(3) { Steam(null, 60 * (1 - s), 0.45f * s) }
            }
            PintoMood.Idle -> {
                tierY = List(3) { i ->
                    val p = loop(t - i * 0.18f, 3.6f)
                    if (p < 0.7f) -6 * sin(p / 0.7f * PI.toFloat()).pow(2) else 0f
                }
                steam = puff(t)
            }
            PintoMood.Busy, PintoMood.Wait -> tierAlpha = List(3) { i ->
                val p = loop(t - (2 - i) * 0.22f, if (mood == PintoMood.Busy) 1.5f else 1.8f)
                0.28f + 0.72f * (smooth(span(p, 0f, 0.35f)) - smooth(span(p, 0.65f, 1f)))
            }
            PintoMood.Error -> {
                tilt = true
                val p = span(t, 0.1f, 0.65f)
                val w = sin(p * 3 * PI.toFloat()) * (1 - p)
                shake = -14 * w; spin = -3 * w
            }
            PintoMood.Done -> {
                val fall = listOf(0.38f, 0.24f, 0.1f).map { span(t, it, it + 0.55f) }
                tierY = fall.map { -240 * (1 - back(it)) }
                tierAlpha = fall.map { min(1f, it * 2) }
                val f = span(t, 0.75f, 1.25f)
                frameY = -240 * (1 - back(f)); frameAlpha = min(1f, f * 2)
                badge = max(0f, back(span(t, 1.15f, 1.6f)))
                if (t > 1.3f) steam = puff(t - 1.3f)
            }
        }
    }
}

private val TIERS = listOf(226f, 291f, 356f)
private val HANDLE = Path().apply { moveTo(220f, 200f); lineTo(220f, 166f); arcTo(Rect(220f, 130f, 292f, 202f), 180f, 180f, false); lineTo(292f, 200f) }
private val FRAME = Path().apply { moveTo(149f, 399f); lineTo(149f, 215f); quadraticTo(149f, 198f, 166f, 198f); lineTo(346f, 198f); quadraticTo(363f, 198f, 363f, 215f); lineTo(363f, 399f) }
private val STEAM = listOf(206f, 256f, 306f).map { x -> Path().apply { moveTo(x, 104f); cubicTo(x - 15, 87f, x + 13, 77f, x, 58f); cubicTo(x - 13, 39f, x + 15, 29f, x + 2, 12f) } }
/** รูปร้านในกรอบ 24 */
private val STORE = Path().apply {
    moveTo(4f, 9.5f); lineTo(5.5f, 4f); lineTo(18.5f, 4f); lineTo(20f, 9.5f)
    listOf(4f, 9.3f, 14.7f).forEach { x -> moveTo(x, 9.5f); quadraticTo(x + 2.65f, 14.9f, x + 5.3f, 9.5f) }
    moveTo(5.5f, 12f); lineTo(5.5f, 20f); lineTo(18.5f, 20f); lineTo(18.5f, 12f)
    moveTo(10f, 20f); lineTo(10f, 15.5f); lineTo(14f, 15.5f); lineTo(14f, 20f)
}

private fun DrawScope.frame(ink: Color, alpha: Float = 1f) {
    drawPath(HANDLE, ink, alpha, Stroke(22f))
    drawPath(FRAME, ink, alpha, Stroke(22f, cap = StrokeCap.Round))
}

/** ปิ่นโตโลโก้ที่ขยับได้ · ร้านค้ามีป้ายรูปร้าน · ไอร้อนวาดเลยกรอบด้านบน อย่าใส่ clip */
@Composable
fun PintoMark(height: Dp, modifier: Modifier = Modifier, mood: PintoMood = PintoMood.Idle) {
    val still = isStill()
    var t by remember(mood) { mutableFloatStateOf(if (still) 9f else 0f) }
    if (!still && mood != PintoMood.Still) LaunchedEffect(mood) {
        val from = withFrameNanos { it }
        while (true) withFrameNanos { t = (it - from) / 1e9f }
    }
    Canvas(modifier.size(height * 236 / 302, height).clearAndSetSemantics {}) {
        val p = if (still && mood != PintoMood.Error) PintoPose(PintoMood.Still, 0f) else PintoPose(mood, t)
        val k = size.height / 302f
        withTransform({ scale(k, k, Offset.Zero); translate(-138f, -119f) }) {
            p.steam.forEachIndexed { i, s ->
                if (s.alpha > 0) withTransform({ translate(0f, s.y) }) {
                    drawPath(STEAM[i], Color.White, s.alpha, Stroke(11f, cap = StrokeCap.Round, pathEffect = s.phase?.let { PathEffect.dashPathEffect(floatArrayOf(62f, 120f), it) }))
                }
            }
            // ยุบและส่ายรอบจุดก้นปิ่นโต
            withTransform({ translate(p.shake, 0f); rotate(p.spin, Offset(256f, 410f)); scale(p.squashX, p.squashY, Offset(256f, 410f)) }) {
                TIERS.forEachIndexed { i, y ->
                    withTransform({
                        translate(0f, p.tierY[i])
                        if (i == 0 && p.tilt) { translate(4f, -2f); rotate(5f, Offset(256f, 253f)) }
                    }) { drawRoundRect(Color.White, Offset(172f, y), Size(168f, 54f), CornerRadius(12f), alpha = p.tierAlpha[i]) }
                }
                withTransform({ translate(0f, p.frameY) }) { frame(Color.White, p.frameAlpha) }
                if (AUTH_SHOP && p.badge > 0) withTransform({ scale(p.badge, p.badge, Offset(342f, 392f)) }) {
                    drawCircle(Disc, 54f, Offset(342f, 392f))
                    drawCircle(Color.White, 43f, Offset(342f, 392f))
                    withTransform({ translate(316f, 366f); scale(2.17f, 2.17f, Offset.Zero) }) { drawPath(STORE, Ground, style = Stroke(2.2f, cap = StrokeCap.Round, join = StrokeJoin.Round)) }
                }
            }
        }
    }
}

// ---------------- ปิ่นโตบอกขั้นตอน ----------------

/** ชื่อขั้น ล่าง → บน และขั้นที่กำลังทำ (1–3) */
@Immutable
class AuthSteps(val names: List<String>, val now: Int)

/** ชั้นของขั้นปัจจุบันหล่นลงที่หลังหน้าขึ้น 0.35 วินาที · 0 = ยังลอยอยู่ 1 = ลงแล้ว */
@Composable
private fun landing(now: Int): Float {
    val still = isStill()
    val a = remember(now) { Animatable(if (still) 1f else 0f) }
    LaunchedEffect(now) { kotlinx.coroutines.delay(350); a.animateTo(1f, spring(Spring.DampingRatioLowBouncy, Spring.StiffnessMediumLow)) }
    return a.value
}

/** ปิ่นโตใหญ่ที่เขียนชื่อขั้นบนแต่ละชั้น (จอกว้าง) */
@Composable
fun PintoSteps(steps: AuthSteps, height: Dp, modifier: Modifier = Modifier) {
    val k = height.value / 302
    val land = landing(steps.now)
    Box(modifier.size((236 * k).dp, height).clearAndSetSemantics { contentDescription = "ขั้นที่ ${steps.now} จาก 3" }) {
        Canvas(Modifier.fillMaxSize()) { val s = size.height / 302f; withTransform({ scale(s, s, Offset.Zero); translate(-138f, -119f) }) { frame(Color.White) } }
        steps.names.forEachIndexed { i, name ->
            val on = i < steps.now
            val now = i + 1 == steps.now
            val shape = RoundedCornerShape((12 * k).dp)
            Box(
                Modifier.offset((34 * k).dp, ((TIERS[2 - i] - 119) * k).dp).size((168 * k).dp, (54 * k).dp)
                    .graphicsLayer { if (now) { translationY = -150.dp.toPx() * (1 - land); alpha = land.coerceIn(0f, 1f) } }
                    .then(
                        if (on) Modifier.background(Color.White, shape)
                        else Modifier.drawBehind { drawRoundRect(Color(0xFFFFC9AE), cornerRadius = CornerRadius(12 * k * density), style = Stroke(2.dp.toPx(), pathEffect = PathEffect.dashPathEffect(floatArrayOf(6.dp.toPx(), 5.dp.toPx())))) }
                    ),
                Alignment.Center,
            ) { Text(name, style = type(16 * k, FontWeight.SemiBold), color = if (on) Ground else Color(0xFFFFE3D4), maxLines = 1) }
        }
    }
}

/** ปิ่นโตเล็กมุมขวาบน บอกว่าอยู่ขั้นไหน (มือถือ) */
@Composable
fun PintoMini(now: Int, modifier: Modifier = Modifier) {
    val land = landing(now)
    val ink = if (AUTH_SHOP) Ground else K.colors.ink
    val fill = K.colors.brand
    val empty = K.colors.muted.copy(alpha = 0.35f)
    Canvas(modifier.size(66.dp * 236 / 302, 66.dp).clearAndSetSemantics { contentDescription = "ขั้นที่ $now จาก 3" }) {
        val s = size.height / 302f
        withTransform({ scale(s, s, Offset.Zero); translate(-138f, -119f) }) {
            for (n in 1..3) {
                val y = TIERS[3 - n]
                if (n > now) drawRoundRect(empty, Offset(176f, y + 4), Size(160f, 46f), CornerRadius(9f), Stroke(8f))
                else drawRoundRect(fill, Offset(172f, if (n == now) y - 150 * (1 - land) else y), Size(168f, 54f), CornerRadius(12f), alpha = if (n == now) land.coerceIn(0f, 1f) else 1f)
            }
            frame(ink)
        }
    }
}

// ---------------- โครงหน้า ----------------

/** ไอคอนแถบสถานะเป็นสีขาวระหว่างที่พื้นสีอยู่บนสุด ออกจากหน้าแล้วคืนค่าเดิม */
@Composable
private fun WhiteStatusIcons() {
    val view = LocalView.current
    DisposableEffect(view) {
        val window = (view.context as? Activity)?.window
        val bars = window?.let { WindowCompat.getInsetsController(it, view) }
        val was = bars?.isAppearanceLightStatusBars
        bars?.isAppearanceLightStatusBars = false
        onDispose { if (was != null) bars.isAppearanceLightStatusBars = was }
    }
}

/** หน้าต่างกว้าง 700 ขึ้นไป (AuthStage ตั้งให้) */
private val LocalAuthWide = staticCompositionLocalOf { false }

/**
 * โครงหน้า · มือถือ: hero = พื้นสีกับปิ่นโตบน แผ่นขาวล่าง · ไม่ใส่ hero = หน้าขาวล้วน (หน้าฟอร์ม)
 * จอกว้าง: พื้นสีกับปิ่นโตอยู่ด้านซ้ายเสมอ (แนวตั้งอยู่ด้านบน) · steps = เขียนชื่อขั้นบนปิ่นโต · roomy = ฟอร์มกว้าง 580
 * mood Open เล่น 1.6 วินาทีแล้วเป็น Idle เอง แตะจอ = ข้าม
 */
@Composable
fun AuthStage(
    modifier: Modifier = Modifier, hero: Boolean = false, mood: PintoMood = PintoMood.Idle, title: String? = null, sub: String? = null,
    steps: AuthSteps? = null, roomy: Boolean = false, content: @Composable ColumnScope.() -> Unit,
) = BoxWithConstraints(modifier.fillMaxSize().background(if (hero) Ground else K.colors.surface)) {
    val still = isStill()
    var opened by rememberSaveable { mutableStateOf(mood != PintoMood.Open || still) }
    val home = remember { Animatable(if (opened) 1f else 0f) }
    val disc = remember { Animatable(if (opened) 1f else 0f) }
    LaunchedEffect(opened) {
        if (opened) { home.snapTo(1f); disc.snapTo(1f); return@LaunchedEffect }
        launch { disc.animateTo(1f, tween(600, 350, LinearOutSlowInEasing)) }
        home.animateTo(1f, tween(450, 950, OutEase))
        kotlinx.coroutines.delay(250)
        opened = true
    }
    val wide = maxWidth >= 700.dp
    val land = wide && maxWidth > maxHeight
    val w = maxWidth
    val h = maxHeight
    val now = if (mood == PintoMood.Open && opened) PintoMood.Idle else mood
    if ((hero || wide) && !land) WhiteStatusIcons()

    @Composable
    fun Side(m: Modifier, dx: Dp, dy: Dp) = BoxWithConstraints(m.background(Ground).statusBarsPadding().padding(20.dp, 12.dp), Alignment.Center) {
        // จอเตี้ย ตัวหนังสือใหญ่ หรือมีข้อความผิดพลาด: ปิ่นโตเล็กลงก่อน ชื่อแอปไม่ถูกตัด
        val gap = if (land) 60.dp else if (wide) 34.dp else if (maxHeight < 400.dp) 28.dp else 48.dp
        val lines = if (LocalDensity.current.fontScale > 1.15f) 2 else 1
        val text = if (title == null) 0.dp else with(LocalDensity.current) { ((if (AUTH_SHOP) 32 else 40) * 1.42f + 17 * 1.42f * lines).sp.toDp() } + gap
        val mark = minOf(if (wide) (if (land || title == null) 320.dp else 230.dp) else if (AUTH_SHOP) 176.dp else 240.dp, maxHeight - text).coerceAtLeast(56.dp)
        val round = if (wide) mark + 90.dp else mark * (if (AUTH_SHOP) 1.48f else 1.42f)
        Column(verticalArrangement = Arrangement.spacedBy(gap, Alignment.CenterVertically), horizontalAlignment = Alignment.CenterHorizontally) {
            Box(Modifier.height(mark).graphicsLayer { translationX = dx.toPx() * (1 - home.value); translationY = dy.toPx() * (1 - home.value) }, Alignment.Center) {
                Canvas(Modifier.size(mark)) { drawCircle(Disc, round.toPx() / 2 * (0.2f + 0.8f * disc.value), alpha = disc.value) }
                if (steps != null && wide) PintoSteps(steps, mark) else PintoMark(mark, mood = now)
            }
            if (title != null) Column(Modifier.alpha(home.value), horizontalAlignment = Alignment.CenterHorizontally) {
                Text(title, Modifier.semantics { heading() }, style = type(if (AUTH_SHOP) 32f else 40f, FontWeight.Bold), color = Color.White, textAlign = TextAlign.Center)
                if (sub != null) Text(sub, style = type(17f), color = Sub, textAlign = TextAlign.Center)
            }
        }
    }

    @Composable
    fun Sheet(m: Modifier, dx: Dp, dy: Dp, tall: Dp) {
        val r = if (wide) 40.dp else 30.dp
        val shape = if (land) RoundedCornerShape(topStart = r, bottomStart = r) else RoundedCornerShape(topStart = r, topEnd = r)
        Box(
            m.graphicsLayer { translationX = dx.toPx() * (1 - home.value); translationY = dy.toPx() * (1 - home.value) }.background(K.colors.surface, shape),
            if (land) Alignment.Center else Alignment.TopCenter,
        ) {
            Column(
                Modifier.verticalScroll(rememberScrollState()).then(if (land) Modifier.statusBarsPadding() else Modifier).navigationBarsPadding().imePadding()
                    .widthIn(max = if (!wide) 520.dp else if (roomy) 620.dp else 480.dp).fillMaxWidth()
                    .padding(horizontal = 20.dp).padding(top = if (wide) 48.dp else 28.dp, bottom = if (wide) 48.dp else 16.dp).heightIn(min = tall),
                Arrangement.spacedBy(if (hero && !wide) 12.dp else 20.dp), content = content,
            )
        }
    }

    CompositionLocalProvider(LocalAuthWide provides wide) {
        Box(Modifier.fillMaxSize().then(if (opened) Modifier else Modifier.pointerInput(Unit) { detectTapGestures { opened = true } })) {
            when {
                land -> Row(Modifier.fillMaxSize().background(Ground)) {
                    Side(Modifier.fillMaxHeight().width(w * 0.42f), w * 0.29f, 0.dp)
                    Sheet(Modifier.weight(1f).fillMaxHeight(), w * 0.58f, 0.dp, 0.dp)
                }
                wide -> Column(Modifier.fillMaxSize().background(Ground)) {
                    Side(Modifier.fillMaxWidth().height(440.dp), 0.dp, h * 0.25f)
                    Sheet(Modifier.weight(1f).fillMaxWidth(), 0.dp, h * 0.7f, 0.dp)
                }
                hero -> Column(Modifier.fillMaxSize()) {
                    Side(Modifier.weight(1f).fillMaxWidth(), 0.dp, h * 0.18f)
                    Sheet(Modifier.fillMaxWidth(), 0.dp, h * 0.7f, 0.dp)
                }
                // หน้าฟอร์มบนมือถือ: เต็มจอ ปุ่มอยู่ล่าง
                else -> Column(
                    Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding().imePadding().verticalScroll(rememberScrollState()).padding(20.dp, 8.dp).defaultMinSize(minHeight = h - 96.dp),
                    Arrangement.spacedBy(20.dp), content = content,
                )
            }
        }
    }
}

/** หัวหน้าฟอร์ม: ปุ่มกลับ ชื่อหน้า คำอธิบาย และปิ่นโตเล็ก (จอกว้างไม่แสดง เพราะมีปิ่นโตใหญ่แล้ว) */
@Composable
fun AuthHead(title: String, sub: String? = null, step: Int? = null, onBack: (() -> Unit)? = null) = Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(12.dp)) {
    val wide = LocalAuthWide.current
    Column(Modifier.weight(1f), Arrangement.spacedBy(4.dp)) {
        if (onBack != null) Box(Modifier.offset((-12).dp).size(48.dp).clip(CircleShape).clickable(onClickLabel = "กลับ", role = Role.Button, onClick = onBack), Alignment.Center) {
            Icon(Icons.AutoMirrored.Filled.ArrowBack, "กลับ", tint = K.colors.ink)
        }
        Text(title, Modifier.semantics { heading() }, style = type(if (wide) 34f else 28f, FontWeight.Bold), color = K.colors.ink)
        if (sub != null) Text(sub, style = type(15f), color = K.colors.muted)
    }
    if (step != null && !wide) PintoMini(step, Modifier.padding(top = 6.dp))
}

/** กลุ่มปุ่มท้ายฟอร์ม: มือถืออยู่ล่างจอ จอกว้างต่อจากฟอร์ม */
@Composable
fun ColumnScope.AuthFoot(content: @Composable ColumnScope.() -> Unit) {
    if (!LocalAuthWide.current) Spacer(Modifier.weight(1f, fill = true))
    Column(Modifier.fillMaxWidth().padding(top = if (LocalAuthWide.current) 8.dp else 0.dp), Arrangement.spacedBy(6.dp), content = content)
}

// ---------------- ปุ่มและช่องกรอก ----------------

enum class AuthKind { Main, Line, Text }

/** Main = ปุ่มหลัก (ลูกค้าดำแคปซูล ร้านค้าส้ม) · Line = ขาวมีขอบ · Text = ตัวหนังสือล้วน */
@Composable
fun AuthButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, kind: AuthKind = AuthKind.Main, enabled: Boolean = true, busy: Boolean = false, icon: (@Composable () -> Unit)? = null) {
    val c = K.colors
    val shape = RoundedCornerShape(if (AUTH_SHOP) 16.dp else 27.dp)
    val off = !enabled && !busy
    val ink = if (off) c.muted else if (kind != AuthKind.Main) c.ink else if (AUTH_SHOP) Color.White else c.onInk
    val fill = when { kind == AuthKind.Text -> Color.Transparent; kind == AuthKind.Line -> c.surface; off -> c.fill; AUTH_SHOP -> c.brand; else -> c.ink }
    Row(
        modifier.fillMaxWidth().clip(shape).background(fill).then(if (kind == AuthKind.Line) Modifier.border(1.dp, c.line, shape) else Modifier)
            .clickable(enabled && !busy, role = Role.Button, onClick = onClick).defaultMinSize(minHeight = if (kind == AuthKind.Text) 48.dp else 54.dp).padding(16.dp, 6.dp),
        Arrangement.spacedBy(10.dp, Alignment.CenterHorizontally), Alignment.CenterVertically,
    ) {
        if (busy) CircularProgressIndicator(Modifier.size(20.dp), ink, 2.5.dp) else icon?.invoke()
        Text(text, style = type(if (kind == AuthKind.Text) 15f else 17f, FontWeight.SemiBold), color = ink, textAlign = TextAlign.Center)
    }
}

/** ช่องกรอกพร้อมป้ายชื่อ คำใต้ช่อง และข้อความผิดพลาด · secret = รหัสผ่าน มีปุ่มดูรหัส */
@Composable
fun AuthField(
    label: String, value: String, onChange: (String) -> Unit, modifier: Modifier = Modifier, hint: String = "", note: String? = null, error: String? = null,
    optional: Boolean = false, secret: Boolean = false, keyboard: KeyboardOptions = KeyboardOptions.Default,
) = Column(modifier.fillMaxWidth(), Arrangement.spacedBy(6.dp)) {
    val c = K.colors
    var focused by remember { mutableStateOf(false) }
    var seen by rememberSaveable { mutableStateOf(false) }
    val shape = RoundedCornerShape(16.dp)
    Row(Modifier.clearAndSetSemantics {}) {
        Text(label, style = type(15f, FontWeight.SemiBold), color = c.ink)
        if (optional) Text(" ไม่บังคับ", style = type(15f), color = c.muted)
    }
    BasicTextField(
        value, onChange, Modifier.fillMaxWidth().onFocusChanged { focused = it.isFocused }.semantics { contentDescription = if (optional) "$label ไม่บังคับ" else label },
        textStyle = type(17f).copy(color = c.ink), singleLine = true, cursorBrush = SolidColor(c.brand),
        keyboardOptions = if (secret) keyboard.copy(keyboardType = KeyboardType.Password) else keyboard,
        visualTransformation = if (secret && !seen) PasswordVisualTransformation() else VisualTransformation.None,
        decorationBox = { field ->
            Row(
                Modifier.background(c.surface, shape).border(if (focused) 2.dp else 1.dp, if (focused) c.brand else if (error != null) c.bad else c.muted.copy(alpha = 0.4f), shape)
                    .defaultMinSize(minHeight = 56.dp).padding(start = 16.dp, end = if (secret) 4.dp else 16.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Box(Modifier.weight(1f)) {
                    if (value.isEmpty() && hint.isNotEmpty()) Text(hint, style = type(17f), color = c.muted, maxLines = 1)
                    field()
                }
                if (secret) Box(Modifier.size(48.dp).clip(CircleShape).clickable(role = Role.Button) { seen = !seen }, Alignment.Center) {
                    Icon(if (seen) Icons.Outlined.VisibilityOff else Icons.Outlined.Visibility, if (seen) "ซ่อนรหัสผ่าน" else "แสดงรหัสผ่าน", tint = if (seen) c.brand else c.muted)
                }
            }
        },
    )
    (error ?: note)?.let { Text(it, if (error != null) Modifier.semantics { liveRegion = LiveRegionMode.Polite } else Modifier, style = type(13f), color = if (error != null) c.bad else c.muted) }
}

/** กติการหัสผ่าน (เซิร์ฟเวอร์ตรวจซ้ำด้วย shared/email-auth.ts) */
fun passwordLong(s: String) = s.length >= 8
fun passwordMixed(s: String) = Regex("[A-Za-z\u0E00-\u0E7F]").containsMatchIn(s) && Regex("[0-9]").containsMatchIn(s)

/** ติ๊กให้ทันทีที่ครบ */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun PasswordRules(text: String) = FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
    listOf("8 ตัวขึ้นไป" to passwordLong(text), "มีตัวอักษรและตัวเลข" to passwordMixed(text)).forEach { (t, ok) ->
        Row(
            Modifier.background(if (ok) K.colors.okBg else K.colors.fill, CircleShape).padding(start = 8.dp, end = 12.dp, top = 6.dp, bottom = 6.dp).clearAndSetSemantics { contentDescription = "$t ${if (ok) "ครบแล้ว" else "ยังไม่ครบ"}" },
            Arrangement.spacedBy(6.dp), Alignment.CenterVertically,
        ) {
            val ink = if (ok) K.colors.ok else K.colors.muted
            Icon(Icons.Filled.Check, null, Modifier.size(16.dp), ink)
            Text(t, style = type(13f, FontWeight.Medium), color = ink)
        }
    }
}

/** ช่องรหัส 6 ตัว: ตัวเลข = รหัสยืนยันจากอีเมล · letters = รหัสเชิญ · เป็นช่องพิมพ์จริงช่องเดียว วางรหัสได้ */
@Composable
fun CodeBoxes(label: String, code: String, onChange: (String) -> Unit, modifier: Modifier = Modifier, letters: Boolean = false) {
    val c = K.colors
    var focused by remember { mutableStateOf(false) }
    val clean = { s: String -> s.uppercase().filter { it in '0'..'9' || (letters && it in 'A'..'Z') }.take(6) }
    BasicTextField(
        code, { onChange(clean(it)) }, modifier.fillMaxWidth().onFocusChanged { focused = it.isFocused }.semantics { contentDescription = label },
        singleLine = true, cursorBrush = SolidColor(Color.Transparent), textStyle = TextStyle(color = Color.Transparent),
        keyboardOptions = KeyboardOptions(if (letters) KeyboardCapitalization.Characters else KeyboardCapitalization.None, false, if (letters) KeyboardType.Ascii else KeyboardType.NumberPassword),
        decorationBox = { field ->
            Box {
                Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(9.dp)) {
                    repeat(6) { i ->
                        val on = i < code.length
                        val next = focused && i == code.length
                        val shape = RoundedCornerShape(16.dp)
                        Box(
                            Modifier.weight(1f).heightIn(min = 64.dp).background(if (on) c.surface else c.fill.copy(alpha = 0.4f), shape)
                                .border(if (on || next) 2.dp else 1.dp, if (next) c.brand else if (on) c.ink else c.muted.copy(alpha = 0.4f), shape).clearAndSetSemantics {},
                            Alignment.Center,
                        ) { Text(if (on) code[i].toString() else "", style = type(28f, FontWeight.Bold), color = c.ink) }
                    }
                }
                Box(Modifier.size(1.dp).alpha(0f)) { field() }
            }
        },
    )
}

// ---------------- ตัวเลือกและกล่องข้อความ ----------------

@Immutable
class AuthChoice<T>(val key: T, val icon: ImageVector, val label: String)

/** ตัวเลือกแบบการ์ดแถวเดียว (เข้าในฐานะอะไร · วิธีรับอาหาร) เลือกได้หลายอันเมื่อ picked มีหลายค่า */
@Composable
fun <T> ChoiceTiles(items: List<AuthChoice<T>>, picked: Set<T>, onPick: (T) -> Unit, modifier: Modifier = Modifier) = Row(modifier.fillMaxWidth(), Arrangement.spacedBy(10.dp)) {
    val c = K.colors
    val tall = if (LocalAuthWide.current) 100.dp else 88.dp
    items.forEach { x ->
        val on = x.key in picked
        val shape = RoundedCornerShape(20.dp)
        val ink = if (on) c.brandDark else c.ink
        Column(
            Modifier.weight(1f).clip(shape).background(if (on) c.brandTint else c.surface).border(if (on) 2.dp else 1.dp, if (on) c.brand else c.line, shape)
                .clickable(role = Role.Button) { onPick(x.key) }.semantics { selected = on }.heightIn(min = tall).padding(4.dp, 6.dp),
            Arrangement.spacedBy(6.dp, Alignment.CenterVertically), Alignment.CenterHorizontally,
        ) {
            Icon(x.icon, null, Modifier.size(27.dp), ink)
            Text(x.label, style = type(14f, FontWeight.SemiBold), color = ink, textAlign = TextAlign.Center)
        }
    }
}

/** กล่องบอกข้อมูล */
@Composable
fun AuthNote(text: String, icon: ImageVector? = null) = Row(Modifier.fillMaxWidth().background(K.colors.bgSoft, RoundedCornerShape(18.dp)).padding(16.dp, 14.dp), Arrangement.spacedBy(12.dp)) {
    if (icon != null) Icon(icon, null, Modifier.size(22.dp), K.colors.brandDark)
    Text(text, style = type(14f), color = K.colors.muted)
}

/** กล่องแจ้งว่าไม่สำเร็จ (TalkBack อ่านทันที) */
@Composable
fun AuthAlert(text: String) = Text(
    text, Modifier.fillMaxWidth().background(K.colors.badBg, RoundedCornerShape(16.dp)).padding(16.dp, 13.dp).semantics { liveRegion = LiveRegionMode.Assertive },
    style = type(15f), color = K.colors.bad, textAlign = TextAlign.Center,
)
