package com.kintaewnee.shop.ui.components

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.foundation.BorderStroke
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
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.CheckBox
import androidx.compose.material.icons.filled.CheckBoxOutlineBlank
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.filled.StarBorder
import androidx.compose.material.icons.filled.StarHalf
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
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
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.kintaewnee.shop.App
import com.kintaewnee.shop.ui.Motion
import com.kintaewnee.shop.ui.Tab
import com.kintaewnee.shop.ui.screens.hot
import com.kintaewnee.shop.ui.screens.line
import com.kintaewnee.shop.ui.short
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.KType
import com.kintaewnee.shop.ui.theme.medium
import com.kintaewnee.shop.ui.theme.semibold
import kotlin.math.max
import kotlinx.coroutines.launch

// ---------- ข้อความ ----------

@Composable
fun T(
    text: String, style: TextStyle = KType.body, color: Color = K.colors.ink, modifier: Modifier = Modifier,
    align: TextAlign? = null, maxLines: Int = Int.MAX_VALUE,
) = Text(text, modifier, color, style = style, textAlign = align, maxLines = maxLines, overflow = TextOverflow.Ellipsis)

/** ข้อความรอง */
@Composable
fun Hint(text: String, modifier: Modifier = Modifier, align: TextAlign? = null) = T(text, KType.footnote, K.colors.muted, modifier, align)

@Composable
fun Ic(icon: ImageVector, size: Dp = 20.dp, color: Color = K.colors.muted, label: String? = null, modifier: Modifier = Modifier) =
    Icon(icon, label, modifier.size(size), color)

@Composable
fun Line(modifier: Modifier = Modifier) = Box(modifier.fillMaxWidth().height(1.dp).background(K.colors.line))

@Composable
fun Spin(size: Dp = 26.dp, color: Color = K.colors.brand) = CircularProgressIndicator(Modifier.size(size), color, strokeWidth = 2.5.dp)

// ---------- โครงหน้า ----------

val PAGE_WIDTH = 720.dp
/** หน้าที่เรียงการ์ดหลายคอลัมน์บนจอกว้าง */
val WIDE_PAGE = 1400.dp

@Composable
fun TopBar(title: String, onBack: (() -> Unit)?, actions: @Composable RowScope.() -> Unit = {}) {
    Column(Modifier.background(K.colors.surface)) {
        Row(Modifier.statusBarsPadding().fillMaxWidth().height(54.dp).padding(horizontal = 6.dp), verticalAlignment = Alignment.CenterVertically) {
            if (onBack != null) IconBtn(Icons.AutoMirrored.Filled.ArrowBack, "ย้อนกลับ", onClick = onBack) else Spacer(Modifier.width(10.dp))
            T(title, KType.headline, modifier = Modifier.weight(1f).semantics { heading() }, maxLines = 1)
            actions()
        }
        Line()
    }
}

/** ปุ่มย้อนกลับของหน้าที่ซ้อนในแท็บ (หน้าแรกของแท็บ = ไม่มี) */
val routerBack: (() -> Unit)?
    @Composable get() = if (LocalListPane.current != null || App.router.stack().size <= LocalPaneRoot.current) null else App.router::back

/** หน้าย่อยทั่วไป: เลื่อนได้ การ์ดเรียงลงมา ดึงลงเพื่อรีเฟรช · จอกว้าง: การ์ดเรียงหลายคอลัมน์ตามที่ว่าง (form = แบบกรอก คงคอลัมน์เดียว) */
@Composable
fun Page(
    title: String, refresh: (suspend () -> Unit)? = null, onBack: (() -> Unit)? = routerBack,
    actions: @Composable RowScope.() -> Unit = {}, footer: (@Composable () -> Unit)? = null, form: Boolean = false, content: @Composable () -> Unit,
) {
    val columns = LocalScreen.current.wide && !form
    Column(Modifier.fillMaxSize().background(K.colors.bgSoft)) {
        TopBar(title, onBack, actions)
        Refreshable(refresh, Modifier.weight(1f)) {
            Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), horizontalAlignment = Alignment.CenterHorizontally) {
                CardColumns(Modifier.widthIn(max = if (columns) WIDE_PAGE else PAGE_WIDTH).fillMaxWidth().padding(16.dp), single = !columns, content = content)
            }
        }
        footer?.invoke()
    }
}

/** หน้าที่มีรายการยาว (วาดเฉพาะแถวที่เห็น) */
@Composable
fun LazyPage(
    title: String, refresh: (suspend () -> Unit)? = null, onBack: (() -> Unit)? = routerBack, state: LazyListState = rememberLazyListState(),
    gap: Dp = 12.dp, header: (@Composable () -> Unit)? = null, actions: @Composable RowScope.() -> Unit = {}, content: LazyListScope.() -> Unit,
) {
    Column(Modifier.fillMaxSize().background(if (LocalListPane.current != null) K.colors.surface else K.colors.bgSoft)) {
        if (header != null) header() else TopBar(title, onBack, actions)
        Refreshable(refresh, Modifier.weight(1f)) {
            BoxWithConstraints(Modifier.fillMaxSize()) {
                val edge = if (LocalListPane.current != null) 12.dp else 16.dp
                val side = maxOf(edge, (maxWidth - if (LocalScreen.current.wide) WIDE_PAGE else PAGE_WIDTH) / 2 + 16.dp)
                LazyColumn(Modifier.fillMaxSize(), state, PaddingValues(side, 16.dp), verticalArrangement = Arrangement.spacedBy(gap), content = content)
            }
        }
    }
}

@Composable
private fun Refreshable(refresh: (suspend () -> Unit)?, modifier: Modifier, content: @Composable BoxScope.() -> Unit) {
    if (refresh == null) return Box(modifier, content = content)
    val scope = rememberCoroutineScope()
    var on by remember { mutableStateOf(false) }
    PullToRefreshBox(on, onRefresh = {
        scope.launch {
            on = true
            try { refresh() } finally { on = false }
        }
    }, modifier, content = content)
}

/** หมุนรอ หรือบอกว่าโหลดไม่ได้พร้อมปุ่มลองใหม่ */
@Composable
fun LoadingOrError(error: String?, modifier: Modifier = Modifier, retry: suspend () -> Unit) {
    val scope = rememberCoroutineScope()
    Column(modifier.fillMaxWidth().heightIn(min = 200.dp).padding(20.dp), Arrangement.spacedBy(12.dp, Alignment.CenterVertically), Alignment.CenterHorizontally) {
        if (error != null) {
            T(error, KType.subheadline, K.colors.muted, align = TextAlign.Center)
            SecondaryButton("ลองใหม่", full = false) { scope.launch { retry() } }
        } else Spin()
    }
}

// ---------- การ์ด ป้าย ปุ่ม ----------

private val cardShape = RoundedCornerShape(16.dp)

@Composable
fun Modifier.card(pad: Dp = 14.dp, border: Color = K.colors.line, width: Dp = 1.dp): Modifier =
    this.columnItem().fillMaxWidth().clip(cardShape).background(K.colors.surface).border(width, border, cardShape).padding(pad)

@Composable
fun Card(modifier: Modifier = Modifier, gap: Dp = 10.dp, content: @Composable ColumnScope.() -> Unit) =
    Column(modifier.card(), Arrangement.spacedBy(gap), content = content)

/** การ์ดที่มีหัวข้อ */
@Composable
fun Section(title: String, note: String? = null, modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) = Card(modifier) {
    T(title, KType.headline, modifier = Modifier.semantics { heading() })
    if (note != null) Hint(note)
    content()
}

enum class Tone { Gray, Ok, Warn, Bad, Brand, Dark }

@Composable
fun Tone.colors(): Pair<Color, Color> = when (this) {
    Tone.Gray -> K.colors.muted to K.colors.fill
    Tone.Ok -> K.colors.ok to K.colors.okBg
    Tone.Warn -> K.colors.warn to K.colors.warnBg
    Tone.Bad -> K.colors.bad to K.colors.badBg
    Tone.Brand -> K.colors.brandDark to K.colors.brandTint
    Tone.Dark -> Color.White to K.colors.heroBg
}

@Composable
fun Pill(text: String, tone: Tone = Tone.Gray, modifier: Modifier = Modifier) {
    val (fg, bg) = tone.colors()
    T(text, KType.caption.semibold(), fg, modifier.clip(CircleShape).background(bg).padding(horizontal = 9.dp, vertical = 4.dp), maxLines = 1)
}

/** สีป้ายตามสถานะออเดอร์ */
fun orderTone(status: String): Tone = when (status) {
    "cancelled", "rejected" -> Tone.Bad
    "ready", "delivered", "served", "completed" -> Tone.Ok
    "delivering" -> Tone.Brand
    else -> Tone.Warn
}

private val btnShape = RoundedCornerShape(12.dp)
/** ปุ่มเต็มแถวไม่ยืดเกินนี้บนจอกว้าง (cap = Dp.Infinity: ปุ่มที่มีปุ่มอื่นต่อท้ายในแถว ให้เต็มที่ว่าง) */
private val BTN_WIDTH = 720.dp
private fun Modifier.fullButton(cap: Dp = BTN_WIDTH) = fillMaxWidth().wrapContentWidth(Alignment.CenterHorizontally).widthIn(max = cap).fillMaxWidth()

/** ปุ่มหลักส้มอิฐ */
@Composable
fun PrimaryButton(text: String, modifier: Modifier = Modifier, enabled: Boolean = true, height: Dp = 50.dp, danger: Boolean = false, full: Boolean = true, cap: Dp = BTN_WIDTH, onClick: () -> Unit) {
    val bg by animateColorAsState(if (!enabled) K.colors.muted.copy(alpha = 0.5f) else if (danger) Color(0xFFB91C1C) else K.colors.brand, Motion.quick(), label = "btn")
    Box(
        (if (full) modifier.fullButton(cap) else modifier).heightIn(min = height).tap(enabled, onClick = onClick).clip(btnShape).background(bg).padding(horizontal = 16.dp, vertical = 8.dp),
        Alignment.Center,
    ) { T(text, KType.headline, Color.White, align = TextAlign.Center) }
}

/** ปุ่มรองพื้นขาวมีขอบ (danger = ตัวแดง) */
@Composable
fun SecondaryButton(
    text: String, modifier: Modifier = Modifier, full: Boolean = true, danger: Boolean = false, enabled: Boolean = true, height: Dp = 44.dp,
    icon: ImageVector? = null, onClick: () -> Unit,
) {
    val fg = (if (danger) K.colors.bad else K.colors.ink).copy(alpha = if (enabled) 1f else 0.45f)
    Row(
        (if (full) modifier.fullButton() else modifier).heightIn(min = height).tap(enabled, onClick = onClick).clip(btnShape).background(K.colors.surface)
            .border(1.dp, if (danger) K.colors.bad.copy(alpha = 0.35f) else K.colors.line, btnShape).padding(horizontal = 14.dp, vertical = 6.dp),
        Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally), Alignment.CenterVertically,
    ) {
        if (icon != null) Ic(icon, 18.dp, fg)
        T(text, KType.subheadline.semibold(), fg, align = TextAlign.Center)
    }
}

/** ปุ่มข้อความล้วน */
@Composable
fun TextBtn(text: String, modifier: Modifier = Modifier, color: Color = K.colors.brandDark, enabled: Boolean = true, onClick: () -> Unit) =
    Box(modifier.defaultMinSize(minHeight = 40.dp).tap(enabled, onClick = onClick).padding(horizontal = 6.dp), Alignment.Center) {
        T(text, KType.subheadline.semibold(), if (enabled) color else K.colors.muted, align = TextAlign.Center)
    }

@Composable
fun IconBtn(icon: ImageVector, label: String, modifier: Modifier = Modifier, color: Color = K.colors.ink, enabled: Boolean = true, onClick: () -> Unit) =
    Box(modifier.size(44.dp).tap(enabled, scale = 0.95f, onClick = onClick), Alignment.Center) {
        Ic(icon, 23.dp, if (enabled) color else K.colors.muted.copy(alpha = 0.5f), label)
    }

/** ตัวเลขแดงบนไอคอน/แถว */
@Composable
fun Badge(count: Int, modifier: Modifier = Modifier) {
    if (count <= 0) return
    Box(modifier.defaultMinSize(20.dp, 20.dp).clip(CircleShape).background(K.colors.brand).padding(horizontal = 6.dp), Alignment.Center) {
        T(if (count > 99) "99+" else "$count", KType.caption2.semibold(), Color.White)
    }
}

/** ชิปเลือก · off = ของหมด (ตัวแดงขีดฆ่า) */
@Composable
fun Chip(title: String, on: Boolean = false, off: Boolean = false, enabled: Boolean = true, label: String? = null, modifier: Modifier = Modifier, onClick: () -> Unit) {
    val bg by animateColorAsState(if (off) K.colors.badBg else if (on) K.colors.ink else K.colors.surface, Motion.quick(), label = "chip")
    Box(
        modifier.heightIn(min = 38.dp).tap(enabled, onClick = onClick).clip(CircleShape).background(bg)
            .border(BorderStroke(1.dp, if (on || off) Color.Transparent else K.colors.line), CircleShape)
            .padding(horizontal = 14.dp, vertical = 7.dp)
            .semantics { if (label != null) contentDescription = label },
        Alignment.Center,
    ) {
        T(
            title, (if (on) KType.subheadline.semibold() else KType.subheadline).copy(textDecoration = if (off) TextDecoration.LineThrough else null),
            (if (off) K.colors.bad else if (on) K.colors.onInk else K.colors.ink).copy(alpha = if (enabled) 1f else 0.5f),
        )
    }
}

/** แถวชิปเลื่อนแนวนอน */
@Composable
fun ChipRow(content: @Composable RowScope.() -> Unit) =
    Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), Arrangement.spacedBy(8.dp), content = content)

/** เรียงชิปหลายบรรทัด */
@Composable
fun Flow(gap: Dp = 8.dp, content: @Composable () -> Unit) = FlowRow(Modifier.fillMaxWidth(), Arrangement.spacedBy(gap), Arrangement.spacedBy(gap)) { content() }

@Composable
fun ErrorBanner(message: String?) {
    if (message != null) NoteBox(message, Tone.Bad)
}

@Composable
fun NoteBox(text: String, tone: Tone = Tone.Gray, modifier: Modifier = Modifier) {
    val (fg, bg) = tone.colors()
    T(text, KType.subheadline, if (tone == Tone.Gray) K.colors.ink else fg, modifier.fillMaxWidth().clip(btnShape).background(bg).padding(12.dp))
}

@Composable
fun EmptyNote(text: String) {
    val line = K.colors.line
    Box(
        Modifier.fillMaxWidth().clip(cardShape).background(K.colors.surface).drawBehind {
            drawRoundRect(line, cornerRadius = CornerRadius(16.dp.toPx()), style = Stroke(1.5.dp.toPx(), pathEffect = PathEffect.dashPathEffect(floatArrayOf(5.dp.toPx(), 4.dp.toPx()))))
        }.padding(24.dp),
        Alignment.Center,
    ) { T(text, KType.subheadline, K.colors.muted, align = TextAlign.Center) }
}

// ---------- ช่องกรอก ----------

private val fieldShape = RoundedCornerShape(10.dp)

@Composable
fun Field(
    label: String, value: String, onChange: (String) -> Unit, modifier: Modifier = Modifier, placeholder: String = "", keyboard: KeyboardType = KeyboardType.Text,
    hint: String? = null, multiline: Boolean = false, caps: KeyboardCapitalization = KeyboardCapitalization.Sentences, secret: VisualTransformation = VisualTransformation.None,
) = Column(modifier, Arrangement.spacedBy(5.dp)) {
    T(label, KType.subheadline.medium())
    Input(label, value, onChange, Modifier.fillMaxWidth(), placeholder, keyboard, multiline, caps, secret)
    if (hint != null) Hint(hint)
}

/** กล่องกรอกเปล่า (ไม่มีป้ายด้านบน) */
@Composable
fun Input(
    label: String, value: String, onChange: (String) -> Unit, modifier: Modifier = Modifier, placeholder: String = "", keyboard: KeyboardType = KeyboardType.Text,
    multiline: Boolean = false, caps: KeyboardCapitalization = KeyboardCapitalization.Sentences, secret: VisualTransformation = VisualTransformation.None,
    style: TextStyle = KType.body, align: TextAlign = TextAlign.Start, bad: Boolean = false,
) = BasicTextField(
    value, onChange, modifier.semantics { contentDescription = label },
    textStyle = style.copy(color = K.colors.ink, textAlign = align), singleLine = !multiline, minLines = if (multiline) 2 else 1, maxLines = if (multiline) 5 else 1,
    keyboardOptions = KeyboardOptions(capitalization = caps, keyboardType = keyboard, autoCorrectEnabled = false),
    visualTransformation = secret, cursorBrush = SolidColor(K.colors.brand),
    decorationBox = { inner ->
        Box(
            Modifier.clip(fieldShape).background(K.colors.bgSoft).border(1.dp, if (bad) K.colors.bad else K.colors.line, fieldShape).padding(horizontal = 12.dp, vertical = 11.dp),
            if (align == TextAlign.Center) Alignment.Center else Alignment.CenterStart,
        ) {
            if (value.isEmpty() && placeholder.isNotEmpty()) T(placeholder, style, K.colors.muted.copy(alpha = 0.7f), align = align, maxLines = if (multiline) 3 else 1)
            inner()
        }
    },
)

/** ช่องตัวเลขเล็กในแถว */
@Composable
fun SmallNumber(label: String, value: String, onChange: (String) -> Unit, width: Dp = 76.dp) =
    Input(label, value, onChange, Modifier.width(width), "0", KeyboardType.Decimal, align = TextAlign.Center)

/** สวิตช์พร้อมคำอธิบาย */
@Composable
fun SwitchRow(title: String, on: Boolean, sub: String? = null, enabled: Boolean = true, onChange: (Boolean) -> Unit) = Row(
    Modifier.fillMaxWidth().heightIn(min = 44.dp).toggleable(on, enabled = enabled, role = Role.Switch, onValueChange = onChange),
    Arrangement.spacedBy(12.dp), Alignment.CenterVertically,
) {
    Column(Modifier.weight(1f)) {
        T(title, KType.body)
        if (sub != null) Hint(sub)
    }
    Switch(on, null, enabled = enabled, colors = SwitchDefaults.colors(checkedThumbColor = Color.White, checkedTrackColor = K.colors.brand))
}

/** ช่องติ๊ก */
@Composable
fun Check(on: Boolean, text: String, onChange: (Boolean) -> Unit) = Row(
    Modifier.fillMaxWidth().heightIn(min = 44.dp).toggleable(on, role = Role.Checkbox, onValueChange = onChange),
    Arrangement.spacedBy(10.dp), Alignment.CenterVertically,
) {
    Ic(if (on) Icons.Filled.CheckBox else Icons.Filled.CheckBoxOutlineBlank, 24.dp, if (on) K.colors.brand else K.colors.muted)
    T(text, KType.subheadline, modifier = Modifier.weight(1f))
}

/** แถบเลือก 1 อย่าง · ตัวเลื่อนสีขาวไหลไปหาที่เลือก */
@Composable
fun <V> Segments(options: List<Pair<V, String>>, value: V, onChange: (V) -> Unit) {
    BoxWithConstraints(Modifier.fillMaxWidth().clip(btnShape).background(K.colors.fill).padding(3.dp).height(40.dp)) {
        val w = maxWidth / options.size
        val x by animateDpAsState(w * options.indexOfFirst { it.first == value }.coerceAtLeast(0), Motion.move(), label = "seg")
        Box(Modifier.offset(x = x).width(w).fillMaxHeight().clip(RoundedCornerShape(9.dp)).background(K.colors.surface))
        Row(Modifier.fillMaxSize()) {
            options.forEach { (v, title) ->
                val on = v == value
                Box(Modifier.weight(1f).fillMaxHeight().selectable(on, remember { androidx.compose.foundation.interaction.MutableInteractionSource() }, null, role = Role.Tab) { onChange(v) }, Alignment.Center) {
                    T(title, if (on) KType.footnote.semibold() else KType.footnote, if (on) K.colors.ink else K.colors.muted, maxLines = 1)
                }
            }
        }
    }
}

/** ข้อมูล 1 บรรทัด: ชื่อซ้าย ค่าขวา */
@Composable
fun KV(key: String, value: String) = Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(12.dp)) {
    T(key, KType.subheadline, K.colors.muted)
    SelectionContainer(Modifier.weight(1f)) { T(value, KType.subheadline.medium(), align = TextAlign.End, modifier = Modifier.fillMaxWidth()) }
}

/** คำอธิบายหลังปุ่ม ⓘ */
@Composable
fun ExplainDialog(title: String, text: String, onClose: () -> Unit) = AlertDialog(
    onDismissRequest = onClose, confirmButton = { TextBtn("เข้าใจแล้ว", onClick = onClose) }, title = { T(title, KType.title3) }, text = { T(text, KType.subheadline, K.colors.muted) },
    containerColor = K.colors.surface, shape = RoundedCornerShape(20.dp),
)

@Composable
fun StatBox(label: String, value: String, sub: String? = null, hot: Boolean = false, modifier: Modifier = Modifier, info: String? = null) {
    // มีคำอธิบาย: ขึ้นปุ่ม ⓘ แทนบรรทัดเล็ก ช่องจึงสูงเท่ากัน
    var explain by remember { mutableStateOf(false) }
    if (info != null && explain) ExplainDialog(label, info) { explain = false }
    val fg = if (hot) K.colors.brandDark else K.colors.muted
    val shape = RoundedCornerShape(14.dp)
    Column(
        modifier.clip(shape).background(if (hot) K.colors.brandTint else K.colors.surface).border(1.dp, if (hot) K.colors.brand.copy(alpha = 0.4f) else K.colors.line, shape)
            .padding(10.dp).semantics(mergeDescendants = true) {},
        Arrangement.spacedBy(2.dp),
    ) {
        T(label, KType.caption, fg, maxLines = 1)
        Row(verticalAlignment = Alignment.CenterVertically) {
            T(value, KType.title3, if (hot) K.colors.brandDark else K.colors.ink, Modifier.weight(1f), maxLines = 1)
            if (info != null) Box(Modifier.size(28.dp).tap(onClick = { explain = true }).semantics { contentDescription = "$label คืออะไร" }, Alignment.Center) { Ic(Icons.Outlined.Info, 18.dp) }
        }
        if (sub != null) T(sub, KType.caption2, fg, maxLines = 1)
    }
}

@Composable
fun Stars(value: Double, size: Dp = 16.dp) = Row(Modifier.clearAndSetSemantics { contentDescription = "${short(value)} ดาว" }) {
    for (i in 1..5) Ic(if (value >= i - 0.25) Icons.Filled.Star else if (value >= i - 0.75) Icons.Filled.StarHalf else Icons.Filled.StarBorder, size, Color(0xFFF59E0B))
}

/** ไอคอนในวงกลม */
@Composable
fun RoundIcon(icon: ImageVector, size: Dp = 40.dp) =
    Box(Modifier.size(size).clip(CircleShape).background(K.colors.brandTint), Alignment.Center) { Ic(icon, size / 2, K.colors.brandDark) }

@Composable
fun Expand(modifier: Modifier = Modifier, text: String, open: Boolean, onToggle: () -> Unit) = Row(
    modifier.fillMaxWidth().heightIn(min = 40.dp).clickable(remember { androidx.compose.foundation.interaction.MutableInteractionSource() }, null, onClick = onToggle),
    Arrangement.SpaceBetween, Alignment.CenterVertically,
) {
    T(text, KType.headline)
    Hint(if (open) "ซ่อน" else "เปิดดู")
}
