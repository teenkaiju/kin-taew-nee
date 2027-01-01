package com.kintaewnee.customer.ui.components

import android.provider.Settings
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.keyframes
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.automirrored.outlined.ArrowBackIos
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.material3.pulltorefresh.rememberPullToRefreshState
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kintaewnee.customer.api.Api
import com.kintaewnee.customer.api.ShopsResponse
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType
import com.kintaewnee.customer.ui.theme.Noto
import com.kintaewnee.customer.ui.theme.bold
import com.kintaewnee.customer.ui.theme.medium
import com.kintaewnee.customer.ui.theme.semibold
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

// ชิ้นส่วนของหน้ามือถือชุดใหม่ (แบบ M-* 22 ธ.ค.) ให้ตรงกับ iOS App/PhoneKit.swift · ใช้เมื่อหน้าต่างแคบกว่า 700dp เท่านั้น
// ระยะและขนาดตามแบบ 390 × 844 หน่วย px = dp · สีใช้ชุดใน K จึงได้โหมดมืดด้วย

/** แถบเลือก แผงกรอง: 240ms (.2, .8, .2, 1) */
val SlideEase = CubicBezierEasing(0.2f, 0.8f, 0.2f, 1f)
/** เด้ง: 350ms (.34, 1.56, .64, 1) */
val SpringEase = CubicBezierEasing(0.34f, 1.56f, 0.64f, 1f)
fun <T> slide() = tween<T>(240, easing = SlideEase)
fun <T> springy() = tween<T>(350, easing = SpringEase)

/** สีที่ไม่อยู่ในชุดหลัก */
object P {
    val empty: Color @Composable get() = if (K.colors.dark) Color(0xFF48484A) else Color(0xFFD4D4D8)
    val track: Color @Composable get() = if (K.colors.dark) Color(0xFF1C1C1E) else Color(0xFFEAEAED)
    val rule: Color @Composable get() = if (K.colors.dark) Color(0xFF2C2C2E) else Color(0xFFECECEE)
    val arrow: Color @Composable get() = if (K.colors.dark) Color(0xFF6E6E73) else Color(0xFFA1A1A6)
    val tile: Color @Composable get() = if (K.colors.dark) Color(0xFF2C2C2E) else Color(0xFFF6F6F6)
    /** ส้มสำหรับตัวหนังสือและไอคอน (โหมดมืดสว่างขึ้นให้อ่านออก) */
    val brandText: Color @Composable get() = if (K.colors.dark) Color(0xFFFB923C) else K.colors.brand
    val star = Color(0xFFF59E0B)
    val h28 = KType.title.copy(fontSize = 28.sp, lineHeight = 38.sp)
}

/** เครื่องที่ปิดภาพเคลื่อนไหวไว้ */
@Composable
fun rememberStill(): Boolean {
    val ctx = LocalContext.current
    return remember { Settings.Global.getFloat(ctx.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f }
}

// ---------------- ปิ่นโตลายเส้น (ทรงโลโก้) ----------------

enum class Tier { Empty, Fill, Done }

/** ชั้นที่เติมแล้วตามสถานะออเดอร์ (บนลงล่าง) */
fun pintoTiers(status: String): List<Tier> = when (status) {
    "slip_review" -> listOf(Tier.Empty, Tier.Empty, Tier.Fill)
    "preparing" -> listOf(Tier.Empty, Tier.Fill, Tier.Done)
    "delivering" -> listOf(Tier.Fill, Tier.Done, Tier.Done)
    "ready", "delivered", "served", "completed" -> listOf(Tier.Fill, Tier.Fill, Tier.Fill)
    else -> listOf(Tier.Empty, Tier.Empty, Tier.Empty)
}

private val FULL = listOf(Tier.Fill, Tier.Fill, Tier.Fill)

/** ปิ่นโต 3 ชั้น บอกความคืบหน้าของออเดอร์ เติมจากชั้นล่าง · viewBox 138 119 236 302 */
@Composable
fun Pinto(height: Dp, modifier: Modifier = Modifier, tiers: List<Tier> = FULL, ink: Color = K.colors.ink, fill: Color = K.colors.brand, done: Color = ink, empty: Color = P.empty) {
    val handle = remember { Path().apply { moveTo(220f, 200f); lineTo(220f, 166f); arcTo(Rect(220f, 130f, 292f, 202f), 180f, 180f, false); lineTo(292f, 200f) } }
    val frame = remember {
        Path().apply { moveTo(149f, 399f); lineTo(149f, 215f); quadraticTo(149f, 198f, 166f, 198f); lineTo(346f, 198f); quadraticTo(363f, 198f, 363f, 215f); lineTo(363f, 399f) }
    }
    Canvas(modifier.size(height * 236 / 302, height)) {
        val k = size.height / 302f
        withTransform({ scale(k, k, Offset.Zero); translate(-138f, -119f) }) {
            drawPath(handle, ink, style = Stroke(22f))
            drawPath(frame, ink, style = Stroke(22f, cap = StrokeCap.Round))
            listOf(226f, 291f, 356f).forEachIndexed { i, y ->
                val t = tiers[i]
                if (t == Tier.Empty) drawRoundRect(empty, Offset(175f, y + 3), Size(162f, 48f), CornerRadius(10f), Stroke(6f))
                else drawRoundRect(if (t == Tier.Done) done else fill, Offset(172f, y), Size(168f, 54f), CornerRadius(12f))
            }
        }
    }
}

// ---------------- โครงสีเทาระหว่างโหลด ----------------

/** แผ่นเทามีแสงวิ่งผ่านทุก 1.6 วินาที · ปิดภาพเคลื่อนไหวไว้ = เทานิ่ง */
@Composable
fun Ghost(modifier: Modifier = Modifier, shape: androidx.compose.ui.graphics.Shape = RoundedCornerShape(8.dp)) {
    val dark = K.colors.dark
    val base = if (dark) Color(0xFF2C2C2E) else Color(0xFFE9E9EC)
    val shine = Color.White.copy(alpha = if (dark) 0.08f else 0.75f)
    val at = if (rememberStill()) null else androidx.compose.animation.core.rememberInfiniteTransition(label = "ghost")
        .animateFloat(0f, 1f, androidx.compose.animation.core.infiniteRepeatable(tween(1600, easing = androidx.compose.animation.core.LinearEasing)), label = "shine")
    Box(modifier.clip(shape).drawBehind {
        drawRect(base)
        if (at != null) {
            val w = size.width
            val x = -w + at.value * 3 * w
            drawRect(androidx.compose.ui.graphics.Brush.horizontalGradient(listOf(Color.Transparent, shine, Color.Transparent), x - w / 2, x + w / 2))
        }
    })
}

// ---------------- รูป ----------------

/** รูปร้านที่รู้แล้วจากรายการร้านหน้าแรก (/shops) · รายการออเดอร์และแชทไม่ส่งรูปมา */
fun shopImage(shopId: String?): String? = shopId?.let { id -> Api.last<ShopsResponse>("/shops")?.shops?.firstOrNull { it.id == id }?.imageUrl }

/** รูปสี่เหลี่ยมมุมมน (หรือวงกลม) · ไม่มีรูป = ปิ่นโตบนพื้นส้มอ่อน */
@Composable
fun Thumb(path: String?, size: Dp, modifier: Modifier = Modifier, radius: Dp = 13.dp) {
    val shape = RoundedCornerShape(radius)
    if (!path.isNullOrEmpty()) RemoteImage(path, modifier.size(size).clip(shape))
    else Box(modifier.size(size).clip(shape).background(K.colors.brandTint), Alignment.Center) { Pinto(size * 0.6f, ink = K.colors.brand) }
}

// ---------------- ปุ่ม ----------------

/** กดแล้วหดนิดเดียว (.97) */
fun Modifier.pressable(enabled: Boolean = true, label: String? = null, role: Role = Role.Button, onClick: () -> Unit): Modifier = composed {
    val src = remember { MutableInteractionSource() }
    val down by src.collectIsPressedAsState()
    val s by animateFloatAsState(if (down) 0.97f else 1f, tween(if (down) 80 else 150, easing = Motion.Out), label = "press")
    graphicsLayer { scaleX = s; scaleY = s }.clickable(src, null, enabled, label, role, onClick)
}

/** ปุ่มแคปซูล · Brand = ส้ม · Ink = ดำ · Line = ขาวมีขอบ · Soft = เทาอ่อน */
@Composable
fun PillButton(
    text: String, onClick: () -> Unit, modifier: Modifier = Modifier, kind: Kind = Kind.Brand, height: Dp = 54.dp, size: Int = 17, full: Boolean = true, pad: Dp = 16.dp,
    enabled: Boolean = true, icon: ImageVector? = null, press: Press? = null, busyText: String = text, trailing: (@Composable () -> Unit)? = null,
    /** ชิดสองข้าง: ข้อความซ้าย trailing (ราคา) ขวา */
    spread: Boolean = false,
) {
    val c = K.colors
    val haptic = LocalHapticFeedback.current
    // ปุ่มหลักที่ยังกดไม่ได้ = เทา ไม่ใช่ส้มจาง
    val off = !enabled && (kind == Kind.Brand || kind == Kind.Ink)
    val fg = if (off) c.ink.copy(alpha = 0.72f) else when (kind) { Kind.Brand -> Color.White; Kind.Ink -> c.onInk; else -> c.ink }
    val bg = if (off) c.line else when (kind) { Kind.Brand -> c.brand; Kind.Ink -> c.ink; Kind.Line -> c.surface; Kind.Soft -> c.fill }
    Box(
        modifier.then(if (full) Modifier.fillMaxWidth() else Modifier).pressable(enabled) {
            if (press?.busy != true) { haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove); onClick() }
        }.graphicsLayer { alpha = if (enabled || off) 1f else 0.45f }.heightIn(min = height).clip(CircleShape).background(bg)
            .then(if (kind == Kind.Line) Modifier.border(1.dp, c.line, CircleShape) else Modifier).padding(horizontal = pad),
        Alignment.Center,
    ) {
        androidx.compose.runtime.CompositionLocalProvider(androidx.compose.material3.LocalContentColor provides fg) {
            val label = @Composable {
                Row(if (spread) Modifier.fillMaxWidth() else Modifier, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (icon != null) Icon(icon, null, Modifier.size((size + 4).dp), tint = fg)
                    Text(text, style = KType.headline.copy(fontSize = size.sp), color = fg, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = if (spread) Modifier.weight(1f) else Modifier)
                    trailing?.invoke()
                }
            }
            if (press != null) PressLabel(press.phase, text, busyText, label) else label()
        }
    }
}

/** ปุ่มตัวหนังสืออย่างเดียว พื้นที่แตะ 44 */
@Composable
fun TextLink(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, color: Color = K.colors.brandDark, enabled: Boolean = true) {
    Box(modifier.heightIn(min = 44.dp).clip(RoundedCornerShape(12.dp)).clickable(enabled = enabled, role = Role.Button, onClick = onClick).padding(horizontal = 8.dp), Alignment.Center) {
        Text(text, style = KType.callout.semibold(), color = if (enabled) color else K.colors.muted, textAlign = TextAlign.Center)
    }
}

/** ปุ่มกลมไอคอนเดียว */
@Composable
fun IconRound(icon: ImageVector, label: String, onClick: () -> Unit, modifier: Modifier = Modifier, size: Dp = 44.dp, glyph: Dp = 22.dp, bg: Color = K.colors.surface, tint: Color = K.colors.ink, badge: Boolean = false) {
    Box(modifier.size(size).pressable(label = label, onClick = onClick), Alignment.Center) {
        Box(Modifier.fillMaxSize().clip(CircleShape).background(bg), Alignment.Center) { Icon(icon, label, Modifier.size(glyph), tint = tint) }
        if (badge) Box(Modifier.align(Alignment.TopEnd).padding(3.dp).size(10.dp).clip(CircleShape).background(K.colors.brand))
    }
}

/** ปุ่ม − จำนวน + · soft = พื้นเทาไม่มีขอบ · ถึง min แล้วปุ่มลบจาง */
@Composable
fun QtyPill(qty: Int, onMinus: () -> Unit, onPlus: () -> Unit, name: String = "", modifier: Modifier = Modifier, width: Dp = 42.dp, height: Dp = 42.dp, soft: Boolean = false, min: Int = 0) {
    val c = K.colors
    val haptic = LocalHapticFeedback.current
    fun tap(f: () -> Unit) { haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove); f() }
    Row(modifier.clip(CircleShape).then(if (soft) Modifier.background(c.fill) else Modifier.background(c.surface).border(1.dp, c.line, CircleShape)), verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(width, height).pressable(qty > min) { tap(onMinus) }.graphicsLayer { alpha = if (qty > min) 1f else 0.35f }, Alignment.Center) { Icon(Icons.Filled.Remove, "ลด $name".trim(), Modifier.size(19.dp), tint = c.ink) }
        Text("$qty", style = KType.headline.bold(), color = c.ink, textAlign = TextAlign.Center, modifier = Modifier.widthIn(min = 24.dp).semantics { contentDescription = "จำนวน $qty" })
        Box(Modifier.size(width, height).pressable { tap(onPlus) }, Alignment.Center) { Icon(Icons.Filled.Add, "เพิ่มจำนวน $name".trim(), Modifier.size(19.dp), tint = c.ink) }
    }
}

/** สวิตช์: ปุ่มกลมเด้งเข้าที่ 350ms พื้นเปลี่ยนสี 200ms · แตะได้ทั้งแถว */
@Composable
fun SpringToggle(on: Boolean, onChange: (Boolean) -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true, label: @Composable RowScope.() -> Unit) {
    val c = K.colors
    val haptic = LocalHapticFeedback.current
    val x by animateDpAsState(if (on) 23.dp else 3.dp, springy(), label = "thumb")
    val bg by animateColorAsState(if (on) c.brand else if (c.dark) Color(0xFF48484A) else Color(0xFF8E8E93), tween(200), label = "track")
    Row(
        modifier.fillMaxWidth().toggleable(on, enabled, Role.Switch) { haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove); onChange(it) },
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(Modifier.weight(1f), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp), content = label)
        Box(Modifier.graphicsLayer { alpha = if (enabled) 1f else 0.4f }.size(52.dp, 32.dp).clip(CircleShape).drawBehind { drawRect(bg) }) {
            Box(Modifier.offset { IntOffset(x.roundToPx(), 3.dp.roundToPx()) }.size(26.dp).shadow(2.dp, CircleShape).background(Color.White, CircleShape))
        }
    }
}

// ---------------- แถบเลือก ----------------

/** แถบเลือกแบ่งช่อง: แผ่นขาวเลื่อนไปหาช่องที่แตะ 240ms */
@Composable
fun <T> Segments(items: List<Pair<T, String>>, selected: T, onPick: (T) -> Unit, modifier: Modifier = Modifier, height: Dp = 42.dp) {
    val c = K.colors
    val haptic = LocalHapticFeedback.current
    val at = items.indexOfFirst { it.first == selected }.coerceAtLeast(0)
    BoxWithConstraints(modifier.fillMaxWidth().clip(CircleShape).background(P.track).padding(3.dp)) {
        val cell = maxWidth / items.size.coerceAtLeast(1)
        val x by animateDpAsState(cell * at, slide(), label = "seg")
        Box(Modifier.offset { IntOffset(x.roundToPx(), 0) }.width(cell).height(height).shadow(1.5.dp, CircleShape).background(if (c.dark) Color(0xFF48484A) else Color.White, CircleShape))
        Row(Modifier.selectableGroup()) {
            items.forEachIndexed { i, (id, title) ->
                Box(
                    Modifier.width(cell).height(height).selectable(i == at, remember { MutableInteractionSource() }, null, role = Role.Tab) {
                        if (i != at) haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                        onPick(id)
                    },
                    Alignment.Center,
                ) { Text(title, style = KType.callout.semibold(), color = if (i == at) c.ink else c.muted, maxLines = 1, overflow = TextOverflow.Ellipsis) }
            }
        }
    }
}

// ---------------- โครงหน้า ----------------

/** ชื่อหน้าใหญ่ของแท็บ (28 ตัวหนา) + ปุ่มขวา */
@Composable
fun BigTitle(text: String, modifier: Modifier = Modifier, trailing: @Composable RowScope.() -> Unit = {}) {
    Row(modifier.fillMaxWidth().heightIn(min = 48.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(text, style = P.h28, color = K.colors.ink, modifier = Modifier.weight(1f).semantics { heading() })
        trailing()
    }
}

/** กลุ่มแถวพื้นขาวมุมมน 18 */
@Composable
fun RowGroup(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) =
    Column(modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(K.colors.surface).padding(vertical = 2.dp), content = content)

/** แผ่นขาวทั่วไป */
@Composable
fun Sheet18(modifier: Modifier = Modifier, radius: Dp = 18.dp, pad: Dp = 16.dp, spacing: Dp = 0.dp, content: @Composable ColumnScope.() -> Unit) =
    Column(modifier.fillMaxWidth().clip(RoundedCornerShape(radius)).background(K.colors.surface).padding(pad), Arrangement.spacedBy(spacing), content = content)

@Composable
fun RowLine(modifier: Modifier = Modifier, inset: Dp = 16.dp) = Box(modifier.padding(horizontal = inset).fillMaxWidth().height(1.dp).background(P.rule))

/** แถว: ไอคอน ชื่อ คำรอง ของทางขวา */
@Composable
fun InfoRow(
    title: String, modifier: Modifier = Modifier, icon: ImageVector? = null, sub: String? = null, tint: Color = K.colors.ink, onClick: (() -> Unit)? = null,
    trailing: @Composable RowScope.() -> Unit = {},
) {
    Row(
        modifier.fillMaxWidth().then(if (onClick != null) Modifier.clickable(role = Role.Button, onClick = onClick) else Modifier).heightIn(min = 54.dp).padding(horizontal = 16.dp, vertical = 7.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        InfoLabel(title, icon, sub, tint)
        trailing()
    }
}

@Composable
fun RowScope.InfoLabel(title: String, icon: ImageVector? = null, sub: String? = null, tint: Color = K.colors.ink) {
    if (icon != null) Icon(icon, null, Modifier.size(24.dp), tint = tint)
    Column(Modifier.weight(1f)) {
        Text(title, style = KType.body.medium(), color = tint)
        if (!sub.isNullOrEmpty()) Text(sub, style = KType.footnote, color = K.colors.muted, maxLines = 2, overflow = TextOverflow.Ellipsis)
    }
}

/** ของทางขวาของแถวที่เปิดหน้าต่อ: ค่า (ถ้ามี) + ลูกศร */
@Composable
fun RowNext(value: String? = null) {
    if (value != null) Text(value, style = KType.callout, color = K.colors.muted, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.widthIn(max = 150.dp))
    Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, null, Modifier.size(20.dp), tint = P.arrow)
}

@Composable
fun GroupLabel(text: String) = Text(text, style = KType.subheadline.semibold(), color = K.colors.muted, modifier = Modifier.padding(start = 4.dp, end = 4.dp, top = 4.dp).semantics { heading() })

/** ป้ายสีเล็ก (จ่ายแล้ว · หมด · ใช้ได้ 2) */
enum class PillTone { Ok, Warn, Bad, Brand, Gray }

@Composable
fun StatePill(text: String, tone: PillTone = PillTone.Ok) {
    val c = K.colors
    val (fg, bg) = when (tone) {
        PillTone.Ok -> c.ok to c.okBg; PillTone.Warn -> c.warn to c.warnBg; PillTone.Bad -> c.bad to c.badBg
        PillTone.Brand -> c.brandDark to c.brandTint; PillTone.Gray -> c.muted to c.fill
    }
    Box(Modifier.heightIn(min = 24.dp).clip(CircleShape).background(bg).padding(horizontal = 9.dp), Alignment.Center) { Text(text, style = KType.footnote.semibold(), color = fg, maxLines = 1) }
}

/** แถบล่างของหน้าที่มีปุ่มหลัก: พื้นขาว เส้นบน */
@Composable
fun Footer(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
    Column(modifier.fillMaxWidth().background(K.colors.surface)) {
        RowLine(inset = 0.dp)
        Column(Modifier.navigationBarsPadding().padding(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 10.dp), Arrangement.spacedBy(10.dp), content = content)
    }
}

/** หน้าว่าง: ปิ่นโตเปล่า หัวข้อ คำอธิบาย ปุ่ม */
@Composable
fun EmptyPinto(title: String, text: String = "", modifier: Modifier = Modifier, action: @Composable () -> Unit = {}) {
    Column(modifier.fillMaxWidth().padding(horizontal = 40.dp, vertical = 60.dp), Arrangement.spacedBy(14.dp), Alignment.CenterHorizontally) {
        Pinto(180.dp, tiers = listOf(Tier.Empty, Tier.Empty, Tier.Empty), ink = P.arrow)
        Text(title, style = KType.title2, color = K.colors.ink, textAlign = TextAlign.Center)
        if (text.isNotEmpty()) Text(text, style = KType.callout, color = K.colors.muted, textAlign = TextAlign.Center)
        action()
    }
}

/** แถบบนของหน้าที่เปิดซ้อน: ชื่อกลาง คำรองใต้ชื่อ ลูกศรกลับไม่มีคำ */
@Composable
fun PhoneBar(title: String, onBack: (() -> Unit)?, sub: String? = null, modifier: Modifier = Modifier, actions: @Composable RowScope.() -> Unit = {}) {
    Box(modifier.fillMaxWidth().background(K.colors.bgSoft).statusBarsPadding().heightIn(min = 52.dp).padding(horizontal = 10.dp, vertical = 4.dp)) {
        if (onBack != null) BackRound(onBack, Modifier.align(Alignment.CenterStart), Color.Transparent)
        Column(Modifier.align(Alignment.Center).padding(horizontal = 56.dp).semantics(mergeDescendants = true) { heading() }, horizontalAlignment = Alignment.CenterHorizontally) {
            Text(title, style = KType.headline.copy(fontSize = 17.sp), color = K.colors.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
            if (!sub.isNullOrEmpty()) Text(sub, style = KType.caption, color = K.colors.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        Row(Modifier.align(Alignment.CenterEnd), Arrangement.spacedBy(4.dp), Alignment.CenterVertically, actions)
    }
}

@Composable
fun BackRound(onBack: () -> Unit, modifier: Modifier = Modifier, bg: Color = K.colors.surface) =
    IconRound(Icons.AutoMirrored.Outlined.ArrowBackIos, "กลับ", onBack, modifier, glyph = 19.dp, bg = bg)

/** แผ่นเลื่อนขึ้นสูงเท่าเนื้อหา มุมมน 26 มีขีดจับ */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PhoneSheet(onClose: () -> Unit, content: @Composable ColumnScope.(close: () -> Unit) -> Unit) {
    val state = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val scope = rememberCoroutineScope()
    ModalBottomSheet(
        onClose, sheetState = state, containerColor = K.colors.surface, shape = RoundedCornerShape(topStart = 26.dp, topEnd = 26.dp),
        dragHandle = { Box(Modifier.padding(top = 10.dp, bottom = 10.dp).size(40.dp, 5.dp).clip(CircleShape).background(P.empty)) },
    ) { content { scope.launch { state.hide(); onClose() } } }
}

/** ข้อความสั้นลอยล่างจอ 1.8 วิ แล้วหายเอง */
@Composable
fun BoxScope.Toast(text: String?, onDone: () -> Unit, bottom: Dp = 20.dp) {
    var last by remember { mutableStateOf("") }
    if (text != null) last = text
    LaunchedEffect(text) { if (text != null) { delay(1800); onDone() } }
    androidx.compose.animation.AnimatedVisibility(
        text != null, Modifier.align(Alignment.BottomCenter).padding(bottom = bottom),
        enter = androidx.compose.animation.fadeIn(tween(150)) + androidx.compose.animation.slideInVertically(slide()) { it / 2 },
        exit = androidx.compose.animation.fadeOut(tween(150)),
    ) {
        Row(Modifier.padding(horizontal = 24.dp).clip(CircleShape).background(K.colors.heroBg).padding(horizontal = 18.dp, vertical = 11.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
            Icon(Icons.Filled.Check, null, Modifier.size(18.dp), tint = Color(0xFF86EFAC))
            Text(last, style = KType.callout.semibold(), color = Color.White)
        }
    }
}

/** ปุ่มคัดลอกทรงแคปซูล: ไอคอนเปลี่ยนเป็นเครื่องหมายถูก แล้วกลับเองใน 1.5 วิ */
@Composable
fun CopyPill(text: String, title: String = "คัดลอก", kind: Kind = Kind.Line, modifier: Modifier = Modifier, height: Dp = 42.dp) {
    val clip = LocalClipboardManager.current
    var count by remember { mutableIntStateOf(0) }
    var copied by remember { mutableStateOf(false) }
    LaunchedEffect(count) { if (count > 0) { copied = true; delay(1500); copied = false } }
    val c = K.colors
    Box(
        modifier.pressable { clip.setText(AnnotatedString(text)); count++ }.heightIn(min = height).clip(CircleShape).background(if (kind == Kind.Soft) c.fill else c.surface).padding(horizontal = 16.dp),
        Alignment.Center,
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Box(Modifier.size(19.dp), Alignment.Center) {
                Swap(!copied) { Icon(Icons.Outlined.ContentCopy, null, Modifier.size(19.dp), tint = c.ink) }
                Swap(copied) { Icon(Icons.Filled.Check, null, Modifier.size(19.dp), tint = c.ok) }
            }
            Text(if (copied) "คัดลอกแล้ว" else title, style = KType.callout.semibold(), color = c.ink)
        }
    }
}

/** ป้ายเลือก (ข้อความด่วน เวลารับ คำชม): เลือกแล้ว = ดำ */
@Composable
fun NoteChip(text: String, on: Boolean, enabled: Boolean = true, height: Dp = 40.dp, onClick: () -> Unit) {
    val c = K.colors
    val haptic = LocalHapticFeedback.current
    val bg by animateColorAsState(if (on) c.ink else c.surface, tween(Motion.CLOSE), label = "chip")
    Box(
        Modifier.pressable(enabled) { haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove); onClick() }.graphicsLayer { alpha = if (enabled) 1f else 0.45f }
            .heightIn(min = height).clip(CircleShape).drawBehind { drawRect(bg) }.then(if (on) Modifier else Modifier.border(1.dp, c.line, CircleShape)).padding(horizontal = 15.dp),
        Alignment.Center,
    ) { Text(text, style = KType.subheadline.semibold(), color = if (on) c.onInk else c.ink, maxLines = 1) }
}

/** ช่องพิมพ์ในกลุ่มแถว (ไม่มีกรอบ) */
@Composable
fun BareField(value: String, onChange: (String) -> Unit, hint: String, modifier: Modifier = Modifier, single: Boolean = false, style: androidx.compose.ui.text.TextStyle = KType.body, keyboard: androidx.compose.foundation.text.KeyboardOptions = androidx.compose.foundation.text.KeyboardOptions.Default, onDone: (() -> Unit)? = null, minLines: Int = 1) {
    val c = K.colors
    Box(modifier) {
        if (value.isEmpty()) Text(hint, style = style, color = c.muted)
        androidx.compose.foundation.text.BasicTextField(
            value, onChange, Modifier.fillMaxWidth().semantics { contentDescription = hint }, singleLine = single, minLines = minLines, maxLines = if (single) 1 else 5,
            textStyle = style.copy(color = c.ink), cursorBrush = androidx.compose.ui.graphics.SolidColor(c.brand), keyboardOptions = keyboard,
            keyboardActions = androidx.compose.foundation.text.KeyboardActions(onAny = { onDone?.invoke() ?: defaultKeyboardAction(androidx.compose.ui.text.input.ImeAction.Done) }),
        )
    }
}

// ---------------- ดึงลงเพื่อโหลดใหม่: ปิ่นโตเขย่าแทนวงหมุน ----------------

/** ใช้ท่าดึงของระบบ แค่เปลี่ยนวงหมุนเป็นปิ่นโต · โหลดเร็วแค่ไหนก็ให้เห็นเขย่าจบรอบ (0.9 วิ) */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PintoPull(reload: (suspend () -> Unit)?, modifier: Modifier = Modifier, top: Dp = 0.dp, content: @Composable BoxScope.() -> Unit) {
    if (reload == null) { Box(modifier, content = content); return }
    val scope = rememberCoroutineScope()
    val state = rememberPullToRefreshState()
    var busy by remember { mutableStateOf(false) }
    val turn = remember { Animatable(0f) }
    val still = rememberStill()
    LaunchedEffect(busy) {
        if (busy && !still) turn.animateTo(0f, infiniteRepeatable(keyframes { durationMillis = 900; 0f at 0; -10f at 135; 9f at 315; -7f at 495; 5f at 675; 0f at 900 using LinearEasing }, RepeatMode.Restart))
        else turn.snapTo(0f)
    }
    PullToRefreshBox(
        busy, onRefresh = { scope.launch { busy = true; coroutineScope { val least = async { delay(900) }; reload(); least.await() }; busy = false } }, modifier, state,
        indicator = {
            // ดึงเกิน 50 = โหลด · ค้างไว้ที่ 60
            val f = if (busy) 1f else state.distanceFraction
            Box(
                Modifier.align(Alignment.TopCenter).statusBarsPadding().padding(top = top).graphicsLayer {
                    val p = state.distanceFraction
                    alpha = (p * 1.6f - 0.4f).coerceIn(0f, 1f)
                    translationY = (p.coerceAtMost(1.3f) * 60 - 50).dp.toPx()
                    rotationZ = turn.value
                    transformOrigin = TransformOrigin(0.5f, 0f)
                },
            ) { if (f > 0.05f) Pinto(44.dp) }
        },
    ) {
        Box(Modifier.fillMaxSize().graphicsLayer { translationY = state.distanceFraction.coerceIn(0f, 1.3f) * 60.dp.toPx() }, content = content)
    }
}
