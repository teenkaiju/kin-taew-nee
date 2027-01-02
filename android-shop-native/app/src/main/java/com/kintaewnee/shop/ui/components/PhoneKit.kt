package com.kintaewnee.shop.ui.components

import android.content.ClipData
import android.content.ClipboardManager
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.SizeTransform
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.keyframes
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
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
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.Check
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.material3.pulltorefresh.rememberPullToRefreshState
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.State
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.disabled
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.kintaewnee.shop.launchApp
import com.kintaewnee.shop.store.Feedback
import com.kintaewnee.shop.store.Toast
import com.kintaewnee.shop.store.UndoStep
import com.kintaewnee.shop.ui.Motion
import com.kintaewnee.shop.ui.Tab
import com.kintaewnee.shop.ui.screens.line
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.W5
import com.kintaewnee.shop.ui.theme.W6
import com.kintaewnee.shop.ui.theme.W7
import com.kintaewnee.shop.ui.theme.b
import kotlin.math.max
import kotlin.math.roundToInt
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

// ชิ้นส่วนของหน้ามือถือ (หน้าต่างแคบกว่า 700dp) ตามแบบ MS-* / SR-* ในแคนวาสแอปชุดสมบูรณ์
// คู่กับ ios-shop/.../PhoneKit.swift · จังหวะการเคลื่อนไหวชุดเดียวกับแบบ

val PhoneHeadFill = Color(0xFFEFEFF1)
val SegsFill = Color(0xFFEAEAED)
val Dim = Color(0xFFC9C9CE)
val PHONE_EDGE = 16.dp
private val PHONE_WIDTH = 640.dp

object Beat {
    private val out = CubicBezierEasing(0.2f, 0.8f, 0.2f, 1f)
    /** เม็ดเลื่อนใต้แท็บและช่องเลือก */
    fun <T> slide() = tween<T>(240, easing = out)
    /** ปุ่มเปลี่ยนสถานะ: คำ → หมุน → ติ๊ก */
    fun <T> swap() = tween<T>(200)
    /** ตัวเลขเปลี่ยนนุ่ม ๆ */
    fun <T> number() = tween<T>(450, easing = Motion.ease)
}

/** ตัวเลขหรือคำที่เปลี่ยนแบบนุ่ม */
@Composable
fun Num(value: String, style: TextStyle, color: Color = K.colors.ink, modifier: Modifier = Modifier) = AnimatedContent(
    value, modifier, label = "num", contentAlignment = Alignment.CenterStart,
    transitionSpec = { ((fadeIn(Beat.number()) + slideInVertically(Beat.number()) { it / 3 }) togetherWith fadeOut(Motion.quick())).using(SizeTransform(clip = false)) },
) { T(it, style, color, maxLines = 1) }

// ---------- ปิ่นโต ----------

/** ปิ่นโตสามชั้นจากโลโก้ · tiers = ชั้นที่เต็ม · พื้นที่วาดในแบบ 236 × 302 เริ่มที่ (138, 119) */
@Composable
fun Pinto(size: Dp = 80.dp, color: Color = Dim, tiers: Int = 0, modifier: Modifier = Modifier) = Canvas(modifier.size(size * 236 / 302, size)) {
    val k = minOf(this.size.width / 236f, this.size.height / 302f)
    withTransform({
        scale(k, k, Offset.Zero)
        translate(-138f, -119f)
    }) {
        val frame = Path().apply {
            moveTo(220f, 200f)
            lineTo(220f, 166f)
            arcTo(Rect(220f, 130f, 292f, 202f), 180f, 180f, false)
            lineTo(292f, 200f)
            moveTo(149f, 399f)
            lineTo(149f, 215f)
            quadraticTo(149f, 198f, 166f, 198f)
            lineTo(346f, 198f)
            quadraticTo(363f, 198f, 363f, 215f)
            lineTo(363f, 399f)
        }
        drawPath(frame, color, style = Stroke(22f, cap = StrokeCap.Round, join = StrokeJoin.Round))
        listOf(356f, 291f, 226f).forEachIndexed { i, y ->
            if (i < tiers) drawRoundRect(color, Offset(172f, y), Size(168f, 54f), CornerRadius(12f))
            else drawRoundRect(color, Offset(175f, y + 3f), Size(162f, 48f), CornerRadius(10f), Stroke(6f))
        }
    }
}

/** ช่องว่างเปล่า: ปิ่นโตเปล่ากับคำสั้น ๆ */
@Composable
fun PintoEmpty(title: String, sub: String? = null) = Column(
    Modifier.fillMaxWidth().padding(horizontal = 24.dp, vertical = 56.dp).semantics(mergeDescendants = true) {}, Arrangement.spacedBy(6.dp), Alignment.CenterHorizontally,
) {
    Pinto(84.dp, modifier = Modifier.padding(bottom = 10.dp))
    T(title, b(17, W7), align = TextAlign.Center)
    if (sub != null) T(sub, b(14), K.colors.muted, align = TextAlign.Center)
}

// ---------- ดึงลงแล้วปิ่นโตเขย่า ----------

/** ดึงลงเพื่อโหลดใหม่: เห็นปิ่นโตเขย่าแทนวงหมุน (รอบละ 900 ms: -10° 9° -7° 5°) */
@Composable
fun PhonePull(refresh: suspend () -> Unit, modifier: Modifier = Modifier, content: @Composable BoxScope.() -> Unit) {
    val scope = rememberCoroutineScope()
    val state = rememberPullToRefreshState()
    var busy by remember { mutableStateOf(false) }
    PullToRefreshBox(
        busy,
        onRefresh = {
            scope.launch {
                busy = true
                try {
                    val least = launch { delay(900) }
                    refresh()
                    least.join()
                } finally { busy = false }
            }
        },
        modifier, state,
        indicator = {
            val pull = state.distanceFraction
            if (busy || pull > 0.05f) {
                val angle = if (busy) shake() else 0f
                Pinto(
                    38.dp, K.colors.brand, if (busy) 3 else minOf(3, (pull * 3).toInt()),
                    Modifier.align(Alignment.TopCenter).padding(top = 8.dp).graphicsLayer {
                        val k = if (busy) 1f else (0.6f + pull * 0.4f).coerceAtMost(1f)
                        alpha = if (busy) 1f else pull.coerceIn(0f, 1f)
                        scaleX = k
                        scaleY = k
                        rotationZ = angle
                        transformOrigin = TransformOrigin(0.5f, 0f)
                    },
                )
            }
        },
    ) {
        Box(Modifier.fillMaxSize().graphicsLayer { translationY = state.distanceFraction.coerceIn(0f, 1.6f) * 54.dp.toPx() }, content = content)
    }
}

@Composable
private fun shake(): Float {
    val t = rememberInfiniteTransition(label = "pinto")
    return t.animateFloat(0f, 0f, infiniteRepeatable(keyframes {
        durationMillis = 900
        0f at 0
        -10f at 180
        9f at 360
        -7f at 540
        5f at 720
        0f at 900
    }), label = "shake").value
}

/** ช่องว่างซ้ายขวา: จอมือถือ 16 · กว้างกว่านั้นเนื้อหาไม่เกิน 640 */
@Composable
fun phoneSide(): Dp = maxOf(PHONE_EDGE, (LocalScreen.current.window - PHONE_WIDTH) / 2 + PHONE_EDGE)

/** หน้าที่เลื่อนได้ */
@Composable
fun PhoneScroll(refresh: suspend () -> Unit, modifier: Modifier = Modifier, spacing: Dp = 14.dp, nav: Boolean = false, content: @Composable ColumnScope.() -> Unit) = PhonePull(refresh, modifier) {
    val end = 24.dp + if (nav) navBottom() else 0.dp
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(start = phoneSide(), end = phoneSide(), top = 2.dp, bottom = end), Arrangement.spacedBy(spacing), content = content)
}

// ---------- แถบล่าง หัวหน้า ----------

/** วางไว้กลางช่องที่ at จากทั้งหมด n ช่องกว้างเท่ากัน (at เป็นเศษได้ระหว่างเลื่อน) */
private fun Modifier.slot(n: Int, at: State<Float>) = layout { m, c ->
    val w = c.maxWidth / n
    val p = m.measure(c.copy(minWidth = 0, minHeight = 0, maxWidth = w))
    layout(c.maxWidth, p.height) { p.place((at.value * w + (w - p.width) / 2f).roundToInt(), 0) }
}

/** แท็บล่าง: เม็ดสีเลื่อนไปใต้แท็บที่เลือก ตัวเลขเด้งตอนเพิ่ม */
@Composable
fun PhoneBar(items: List<RailItem>, tab: Tab, onPick: (Tab) -> Unit) = Column(Modifier.fillMaxWidth().background(K.colors.surface), horizontalAlignment = Alignment.CenterHorizontally) {
    Line()
    Box(Modifier.navigationBarsPadding().widthIn(max = PHONE_WIDTH).fillMaxWidth().height(58.dp)) {
        val at = animateFloatAsState(items.indexOfFirst { it.tab == tab }.coerceAtLeast(0).toFloat(), Beat.slide(), label = "mark")
        Box(Modifier.slot(items.size, at).padding(top = 6.dp).size(60.dp, 32.dp).background(K.colors.brandTint, CircleShape))
        Row(Modifier.fillMaxSize()) {
            items.forEach { t ->
                val on = t.tab == tab
                val color by animateColorAsState(if (on) K.colors.brand else K.colors.muted, Beat.slide(), label = "tab")
                Column(
                    Modifier.weight(1f).fillMaxHeight().selectable(on, remember { MutableInteractionSource() }, null, role = Role.Tab) { onPick(t.tab) }.padding(top = 6.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Box(Modifier.size(60.dp, 32.dp), Alignment.Center) {
                        Ic(t.icon, 23.dp, color)
                        PopBadge(t.badge, Modifier.align(Alignment.TopCenter).offset(x = 15.dp, y = (-3).dp))
                    }
                    T(t.title, b(11, if (on) W6 else W5), color, maxLines = 1)
                }
            }
        }
    }
}

/** หน้าแรกของแท็บ: หัวใหญ่ + เนื้อหา */
@Composable
fun PhoneRoot(title: String? = null, trailing: @Composable RowScope.() -> Unit = {}, content: @Composable ColumnScope.() -> Unit) = Column(Modifier.fillMaxSize().background(K.colors.bgSoft).statusBarsPadding()) {
    if (title != null) TitleRow(title, trailing = trailing)
    content()
}

/** หัวใหญ่ของหน้าแรกแต่ละแท็บ · leading = ปุ่มก่อนชื่อหน้า */
@Composable
fun TitleRow(title: String, leading: @Composable RowScope.() -> Unit = {}, trailing: @Composable RowScope.() -> Unit = {}) =
    Row(Modifier.fillMaxWidth().height(56.dp).padding(horizontal = phoneSide()), Arrangement.spacedBy(10.dp), Alignment.CenterVertically) {
        leading()
        T(title, b(28, W7), modifier = Modifier.weight(1f).semantics { heading() }, maxLines = 1)
        trailing()
    }

/** หัวใหญ่ที่เว้นแถบสถานะเอง (หน้าที่ไม่ได้อยู่ใน PhoneRoot) */
@Composable
fun PhoneTitle(title: String) = Box(Modifier.statusBarsPadding()) { TitleRow(title) }

/** หน้าย่อย: ชื่อกลางบน บรรทัดรองใต้ชื่อ · foot = ปุ่มติดล่างจอ */
@Composable
fun PhonePage(
    title: String, sub: String? = null, refresh: suspend () -> Unit, actions: @Composable RowScope.() -> Unit = {}, foot: (@Composable ColumnScope.() -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit,
) = Column(Modifier.fillMaxSize().background(K.colors.bgSoft)) {
    PhoneTop(title, sub, actions)
    PhoneScroll(refresh, Modifier.weight(1f), nav = foot == null, content = content)
    if (foot != null) PhoneFoot(foot)
}

@Composable
fun PhoneTop(title: String, sub: String? = null, actions: @Composable RowScope.() -> Unit = {}) = Box(Modifier.statusBarsPadding().fillMaxWidth().height(54.dp).padding(horizontal = 6.dp), Alignment.Center) {
    Column(Modifier.padding(horizontal = 56.dp).semantics(mergeDescendants = true) { heading() }, horizontalAlignment = Alignment.CenterHorizontally) {
        T(title, b(17, W7), maxLines = 1)
        if (sub != null) T(sub, b(12), K.colors.muted, maxLines = 1)
    }
    routerBack?.let { IconBtn(Icons.AutoMirrored.Filled.ArrowBack, "ย้อนกลับ", Modifier.align(Alignment.CenterStart), onClick = it) }
    Row(Modifier.align(Alignment.CenterEnd), verticalAlignment = Alignment.CenterVertically, content = actions)
}

@Composable
fun CircleButton(icon: ImageVector, label: String, size: Dp = 42.dp, onClick: () -> Unit) =
    Box(Modifier.size(size).tap(scale = 0.95f, onClick = onClick).background(K.colors.surface, CircleShape), Alignment.Center) { Ic(icon, 21.dp, K.colors.ink, label) }

/** ช่องเลือกแบบเม็ดเลื่อน */
@Composable
fun <V> PhoneSegs(options: List<Pair<V, String>>, value: V, modifier: Modifier = Modifier, onChange: (V) -> Unit) = Box(modifier.fillMaxWidth().box(SegsFill, 13.dp).padding(3.dp).height(40.dp)) {
    val at = animateFloatAsState(options.indexOfFirst { it.first == value }.coerceAtLeast(0).toFloat(), Beat.slide(), label = "pill")
    Box(Modifier.slot(options.size, at).fillMaxSize().shadow(2.dp, RoundedCornerShape(10.dp)).background(Color.White, RoundedCornerShape(10.dp)))
    Row(Modifier.fillMaxSize()) {
        options.forEach { (v, title) ->
            val on = v == value
            Box(Modifier.weight(1f).fillMaxHeight().selectable(on, remember { MutableInteractionSource() }, null, role = Role.Tab) { onChange(v) }, Alignment.Center) {
                T(title, b(15, if (on) W7 else W5), if (on) K.colors.ink else K.colors.muted, maxLines = 1)
            }
        }
    }
}

// ---------- กลุ่มแถว ----------

/** กล่องขาวมุม 20 */
@Composable
fun PhoneCard(modifier: Modifier = Modifier, spacing: Dp = 10.dp, content: @Composable ColumnScope.() -> Unit) =
    Column(modifier.fillMaxWidth().box(K.colors.surface, 20.dp).padding(16.dp), Arrangement.spacedBy(spacing), content = content)

/** หลายแถวในกล่องเดียว */
@Composable
fun PhoneGroup(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) = Column(modifier.fillMaxWidth().box(K.colors.surface, 20.dp).padding(horizontal = 16.dp), content = content)

/** แถวจากรายการ เส้นคั่นไม่ชนขอบ */
@Composable
fun <V> PhoneRows(list: List<V>, id: (V) -> Any, row: @Composable (V) -> Unit) = PhoneGroup {
    list.forEachIndexed { i, x ->
        key(id(x)) {
            if (i > 0) PhoneLine()
            row(x)
        }
    }
}

@Composable
fun PhoneLine() = Box(Modifier.fillMaxWidth().height(1.dp).background(K.colors.hair))

@Composable
fun PhoneHead(text: String) = T(text, b(14, W6), K.colors.muted, Modifier.padding(start = 4.dp, end = 4.dp, top = 4.dp).semantics { heading() })

/** ไอคอน ชื่อ บรรทัดรอง ค่าขวา */
@Composable
fun PhoneRow(title: String, icon: ImageVector? = null, sub: String? = null, value: String? = null, hot: Boolean = false, chevron: Boolean = true, onClick: () -> Unit) = Row(
    Modifier.fillMaxWidth().heightIn(min = 54.dp).tap(scale = 0.99f, onClick = onClick).padding(vertical = 8.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically,
) {
    if (icon != null) Ic(icon, 23.dp, K.colors.ink)
    Column(Modifier.weight(1f)) {
        T(title, b(16, W5))
        if (sub != null) T(sub, b(13), K.colors.muted)
    }
    if (value != null) T(value, b(15, if (hot) W7 else FontWeight.Normal), if (hot) K.colors.brandDark else K.colors.muted, maxLines = 1)
    if (chevron) Ic(Icons.AutoMirrored.Filled.KeyboardArrowRight, 20.dp, Dim)
}

@Composable
fun phoneSwitchColors() = SwitchDefaults.colors(checkedThumbColor = Color.White, checkedTrackColor = K.colors.brand, uncheckedThumbColor = Color.White, uncheckedTrackColor = Color(0xFF8E8E93), uncheckedBorderColor = Color(0xFF8E8E93))

/** แถวสวิตช์ */
@Composable
fun PhoneSwitch(title: String, on: Boolean, icon: ImageVector? = null, sub: String? = null, busy: Boolean = false, onChange: (Boolean) -> Unit) = Row(
    Modifier.fillMaxWidth().heightIn(min = 60.dp).alpha(if (busy) 0.6f else 1f).toggleable(on, remember { MutableInteractionSource() }, null, enabled = !busy, role = Role.Switch, onValueChange = onChange).padding(vertical = 8.dp),
    Arrangement.spacedBy(12.dp), Alignment.CenterVertically,
) {
    if (icon != null) Ic(icon, 23.dp, K.colors.ink)
    Column(Modifier.weight(1f)) {
        T(title, b(16, W5))
        if (sub != null) T(sub, b(13), K.colors.muted)
    }
    Switch(on, null, enabled = !busy, colors = phoneSwitchColors())
}

// ---------- ปุ่ม ----------

enum class Look { Brand, Dark, Red, Soft, Line }

@Composable
private fun Modifier.look(look: Look, radius: Dp, enabled: Boolean): Modifier {
    val light = look == Look.Soft || look == Look.Line
    val fill = when (look) { Look.Brand -> K.colors.brand; Look.Dark -> K.colors.ink; Look.Red -> K.colors.bad; Look.Soft -> K.colors.fill; Look.Line -> Color.White }
    return box(if (enabled || light) fill else K.colors.fill, radius, if (look == Look.Line) K.colors.line else null)
}

@Composable
private fun Look.ink(enabled: Boolean) = if (!enabled) K.colors.muted else if (this == Look.Soft || this == Look.Line) K.colors.ink else Color.White

@Composable
fun PhoneButton(
    text: String, modifier: Modifier = Modifier, look: Look = Look.Brand, icon: ImageVector? = null, height: Dp = 52.dp, size: Int = 16, radius: Dp = 15.dp, enabled: Boolean = true, color: Color? = null, onClick: () -> Unit,
) = Row(
    modifier.fillMaxWidth().heightIn(min = height).tap(enabled, onClick = onClick).look(look, radius, enabled).padding(horizontal = 8.dp),
    Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally), Alignment.CenterVertically,
) {
    val fg = color?.takeIf { enabled } ?: look.ink(enabled)
    if (icon != null) Ic(icon, (size + 4).dp, fg)
    T(text, b(size, W6), fg, maxLines = 1)
}

enum class Act { Idle, Busy, Done }

/** ปุ่มสั่งงาน: คำ → หมุน → ติ๊ก แล้วค่อยทำขั้นต่อ (การ์ดหาย เปิดหน้าอื่น)
 *  action คืน true = สำเร็จ (ติ๊ก) · false = กลับเป็นปุ่มเดิม */
@Composable
fun ActButton(
    title: String, modifier: Modifier = Modifier, look: Look = Look.Brand, icon: ImageVector? = null, height: Dp = 52.dp, size: Int = 16, radius: Dp = 15.dp, enabled: Boolean = true, label: String = title,
    then: suspend () -> Unit = {}, action: suspend () -> Boolean,
) {
    var step by remember { mutableStateOf(Act.Idle) }
    ActFrame(title, step, modifier, look, icon, height, size, radius, enabled, label) {
        step = Act.Busy
        launchApp(onError = { step = Act.Idle; Toast.show(it) }) {
            if (action()) {
                step = Act.Done
                delay(600)
                then()
            }
            step = Act.Idle
        }
    }
}

/** หน้าตาของปุ่มสั่งงานตอนคุมสถานะเอง */
@Composable
fun ActFrame(
    title: String, step: Act, modifier: Modifier = Modifier, look: Look = Look.Brand, icon: ImageVector? = null, height: Dp = 52.dp, size: Int = 16, radius: Dp = 15.dp, enabled: Boolean = true, label: String = title, onClick: () -> Unit,
) = Box(
    modifier.fillMaxWidth().heightIn(min = height).tap(enabled && step == Act.Idle, onClick = onClick)
        .clearAndSetSemantics {
            contentDescription = if (step == Act.Busy) "กำลังบันทึก" else if (step == Act.Done) "เรียบร้อย" else label
            role = Role.Button
            if (!enabled || step != Act.Idle) disabled()
            onClick { if (enabled && step == Act.Idle) onClick(); true }
        }.look(look, radius, enabled || step != Act.Idle).padding(horizontal = 8.dp),
    Alignment.Center,
) {
    val fg = look.ink(enabled || step != Act.Idle)
    AnimatedContent(
        step, label = "act", contentAlignment = Alignment.Center,
        transitionSpec = { ((fadeIn(Beat.swap()) + scaleIn(Beat.swap(), 0.6f)) togetherWith (fadeOut(Beat.swap()) + scaleOut(Beat.swap(), 0.6f))).using(SizeTransform(clip = false)) },
    ) { s ->
        when (s) {
            Act.Idle -> Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                if (icon != null) Ic(icon, (size + 4).dp, fg)
                T(title, b(size, W6), fg, maxLines = 1)
            }
            Act.Busy -> Spin(22.dp, fg)
            Act.Done -> Ic(Icons.Filled.Check, 26.dp, fg)
        }
    }
}

/** ปุ่มไอคอนข้างปุ่มหลัก */
@Composable
fun PhoneIcon(icon: ImageVector, label: String, badge: Int = 0, enabled: Boolean = true, onClick: () -> Unit) =
    Box(Modifier.size(52.dp).tap(enabled, scale = 0.95f, onClick = onClick).semantics { contentDescription = label + if (badge > 0) " ยังไม่อ่าน $badge" else "" }) {
        Box(Modifier.fillMaxSize().box(K.colors.fill, 15.dp), Alignment.Center) { Ic(icon, 22.dp, K.colors.ink) }
        PopBadge(badge, Modifier.align(Alignment.TopEnd).offset(x = 5.dp, y = (-5).dp))
    }

/** ปุ่มลอยติดล่างจอ (พื้นขาว เส้นบาง) */
@Composable
fun PhoneFoot(content: @Composable ColumnScope.() -> Unit) = Column(Modifier.fillMaxWidth().background(K.colors.surface)) {
    Line()
    Column(Modifier.navigationBarsPadding().padding(start = phoneSide(), end = phoneSide(), top = 12.dp, bottom = 10.dp), Arrangement.spacedBy(10.dp), Alignment.CenterHorizontally, content)
}

/** คัดลอก → แล้ว (สลับในที่เดิม) */
@Composable
fun CopyButton(text: String, title: String = "คัดลอก", dark: Boolean = true) {
    val context = LocalContext.current
    var done by remember { mutableStateOf(false) }
    LaunchedEffect(done) {
        if (done) {
            delay(1600)
            done = false
        }
    }
    val fg = if (dark) Color.White else K.colors.ink
    Box(
        Modifier.height(42.dp).tap {
            context.getSystemService(ClipboardManager::class.java)?.setPrimaryClip(ClipData.newPlainText("", text))
            Feedback.tap()
            done = true
        }.semantics { contentDescription = if (done) "คัดลอกแล้ว" else title }.box(if (dark) K.colors.ink else K.colors.fill, 21.dp).padding(horizontal = 16.dp),
        Alignment.Center,
    ) {
        AnimatedContent(done, label = "copy", contentAlignment = Alignment.Center, transitionSpec = { (fadeIn(Beat.swap()) togetherWith fadeOut(Beat.swap())).using(SizeTransform(clip = false)) }) { on ->
            Row(Modifier.clearAndSetSemantics {}, Arrangement.spacedBy(5.dp), Alignment.CenterVertically) {
                if (on) Ic(Icons.Filled.Check, 17.dp, fg)
                T(if (on) "แล้ว" else title, b(14, W6), fg, maxLines = 1)
            }
        }
    }
}

// ---------- แผ่นเลือกหนึ่งอย่าง ----------

/** แผ่นจากล่างจอสูงเท่าเนื้อหา */
@Composable
fun PhoneSheet(title: String, sub: String? = null, onClose: () -> Unit, content: @Composable ColumnScope.(close: () -> Unit) -> Unit) {
    val state = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val scope = rememberCoroutineScope()
    val close: () -> Unit = { scope.launch { state.hide() }.invokeOnCompletion { onClose() } }
    ModalBottomSheet(onClose, Modifier.statusBarsPadding(), state, containerColor = Color.White, contentColor = K.colors.ink, shape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp), dragHandle = {
        Box(Modifier.padding(top = 10.dp, bottom = 10.dp).size(38.dp, 5.dp).background(Dim, CircleShape))
    }) {
        Column(Modifier.imePadding().navigationBarsPadding().verticalScroll(rememberScrollState()).padding(start = 16.dp, end = 16.dp, bottom = 12.dp)) {
            T(title, b(22, W7), modifier = Modifier.semantics { heading() })
            if (!sub.isNullOrEmpty()) T(sub, b(14), K.colors.muted)
            content(close)
        }
    }
}

@Composable
fun RadioRow(title: String, on: Boolean, sub: String? = null, onPick: () -> Unit) = Column(
    Modifier.fillMaxWidth().selectable(on, remember { MutableInteractionSource() }, null, role = Role.RadioButton) { Feedback.tap(); onPick() },
) {
    val w by animateDpAsState(if (on) 7.dp else 1.5.dp, Motion.quick(), label = "radio")
    Row(Modifier.heightIn(min = 58.dp).padding(vertical = 8.dp), Arrangement.spacedBy(13.dp), Alignment.CenterVertically) {
        Box(Modifier.size(24.dp).border(w, if (on) K.colors.brand else Color(0xFF8E8E93), CircleShape))
        Column(Modifier.weight(1f)) {
            T(title, b(16, W6))
            if (!sub.isNullOrEmpty()) T(sub, b(13), K.colors.muted)
        }
    }
    PhoneLine()
}

/** ช่องกรอกที่มีป้ายเล็กอยู่ในกรอบ */
@Composable
fun PhoneField(
    label: String, value: String, onChange: (String) -> Unit, modifier: Modifier = Modifier, placeholder: String = "", keyboard: KeyboardType = KeyboardType.Text, suffix: String? = null, lines: Int = 1,
) = BasicTextField(
    value, onChange, modifier.fillMaxWidth().semantics { contentDescription = label }, textStyle = b(16, W6).copy(color = K.colors.ink), singleLine = lines == 1, maxLines = lines,
    keyboardOptions = KeyboardOptions(keyboardType = keyboard), cursorBrush = SolidColor(K.colors.brand),
    decorationBox = { inner -> FieldFrame(label) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.weight(1f)) {
                if (value.isEmpty()) T(placeholder, b(16), K.colors.muted, maxLines = 1)
                inner()
            }
            if (suffix != null) T(suffix, b(15), K.colors.muted)
        }
    } },
)

@Composable
fun FieldFrame(label: String, modifier: Modifier = Modifier, content: @Composable () -> Unit) = Column(
    modifier.fillMaxWidth().heightIn(min = 58.dp).border(1.dp, Dim, RoundedCornerShape(14.dp)).padding(horizontal = 14.dp, vertical = 7.dp),
) {
    T(label, b(12, W5), K.colors.muted, Modifier.clearAndSetSemantics {}, maxLines = 1)
    content()
}

/** ช่องพิมพ์พื้นเทา (เหตุผล หมายเหตุ คำตอบรีวิว) */
@Composable
fun PlainInput(value: String, onChange: (String) -> Unit, placeholder: String, modifier: Modifier = Modifier, fill: Color = K.colors.bgSoft, lines: Int = 4) = BasicTextField(
    value, onChange, modifier.fillMaxWidth().semantics { contentDescription = placeholder }, textStyle = b(16).copy(color = K.colors.ink), maxLines = lines,
    keyboardOptions = KeyboardOptions(KeyboardCapitalization.Sentences), cursorBrush = SolidColor(K.colors.brand),
    decorationBox = { inner ->
        Box(Modifier.box(fill, 14.dp).padding(horizontal = 14.dp, vertical = 12.dp)) {
            if (value.isEmpty()) T(placeholder, b(16), K.colors.muted, maxLines = 1)
            inner()
        }
    },
)

// ---------- ข้อความสั้น ----------

/** ข้อความแจ้งผลเหนือแถบล่าง (มือถือ) · จอกว้างใช้ด้านบนแบบเดิม */
@Composable
fun BoxScope.PhoneToast() {
    var last by remember { mutableStateOf("" to false) }
    val message = Toast.message
    LaunchedEffect(message) { if (message != null) last = message to Toast.good }
    AnimatedVisibility(
        message != null, Modifier.align(Alignment.BottomCenter).navigationBarsPadding().imePadding().padding(start = 20.dp, end = 20.dp, bottom = 72.dp + maxOf(Toast.lift, if (UndoStep.floating) 92 else 0).dp),
        enter = slideInVertically(Motion.toastIn()) { it } + fadeIn(Motion.toastIn()), exit = slideOutVertically(Motion.move()) { it } + fadeOut(Motion.move()),
    ) {
        Row(Modifier.semantics(mergeDescendants = true) { liveRegion = LiveRegionMode.Polite }.box(K.colors.heroBg, 24.dp).padding(horizontal = 18.dp, vertical = 12.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
            if (if (message != null) Toast.good else last.second) Ic(Icons.Filled.Check, 18.dp, Color(0xFF86EFAC))
            T(message ?: last.first, b(15, W6), Color.White, Modifier.weight(1f, fill = false))
            if (Toast.undo != null) UndoButton()
        }
    }
}
