package com.kintaewnee.customer.ui.components

import androidx.compose.animation.animateColorAsState
import androidx.compose.ui.unit.IntOffset
import com.kintaewnee.customer.ui.baht
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.SizeTransform
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.MutableTransitionState
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animate
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material.icons.outlined.FavoriteBorder
import androidx.compose.material.icons.outlined.StarBorder
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * ท่าเคลื่อนไหวของส่วนประกอบเล็ก ๆ ให้เหมือนเว็บ (src/lib/transitions.tsx) และ iOS (App/Motion.swift)
 * ดัดแปลงจาก transitions.dev (Copyright 2026 Jakub Antalik) เฉพาะท่าที่ใช้จริง · สวิตช์และเมนูตัวกรองใช้ของ Material ซึ่งเลื่อนอยู่แล้ว
 * จังหวะ: เปิด 250 ปิด 150 · โค้งเดียวกัน (0.22, 1, 0.36, 1) · เครื่องที่ปิดภาพเคลื่อนไหวไว้ Compose จะข้ามให้เอง
 */
object Motion {
    const val OPEN = 250
    const val CLOSE = 150
    val Out = CubicBezierEasing(0.22f, 1f, 0.36f, 1f)
    fun <T> open() = tween<T>(OPEN, easing = Out)
    fun <T> close() = tween<T>(CLOSE, easing = Out)
}

// ---------------- ปุ่มสั่ง/จ่าย: ข้อความ → วงหมุน → เครื่องหมายถูก ----------------

@Stable
class Press(private val scope: CoroutineScope) {
    enum class Phase { Idle, Busy, Loading, Done }

    var phase by mutableStateOf(Phase.Idle)
        private set
    val busy get() = phase != Phase.Idle

    /**
     * เสร็จเร็วกว่า 0.3 วิ ไม่ต้องขึ้นวงหมุน · ขึ้นแล้วค้างอย่างน้อย 0.5 วิ · เครื่องหมายถูกค้าง 0.6 วิแล้วค่อยไปต่อ
     * งานพลาด = กลับเป็นข้อความเดิมและโยน error ต่อ · กดซ้ำระหว่างทำ = null
     */
    suspend fun <T> run(task: suspend () -> T): T? {
        if (busy) return null
        phase = Phase.Busy
        var shownAt = 0L
        val reveal = scope.launch { delay(300); shownAt = System.currentTimeMillis(); phase = Phase.Loading }
        try {
            val result = task()
            reveal.cancel()
            if (shownAt > 0) delay(500 - (System.currentTimeMillis() - shownAt))
            phase = Phase.Done
            delay(600)
            // ปกติหน้าเปลี่ยนไปแล้ว · ถ้ายังอยู่หน้าเดิมค่อยคืนข้อความ
            scope.launch { delay(1200); if (phase == Phase.Done) phase = Phase.Idle }
            return result
        } catch (e: Throwable) {
            reveal.cancel()
            phase = Phase.Idle
            throw e
        }
    }
}

@Composable
fun rememberPress(): Press {
    val scope = rememberCoroutineScope()
    return remember { Press(scope) }
}

/** เนื้อในปุ่ม · ข้อความเดิมยังกินที่อยู่ ปุ่มจึงไม่เปลี่ยนขนาด · busyText ให้โปรแกรมอ่านหน้าจอ */
@Composable
fun PressLabel(phase: Press.Phase, text: String, busyText: String, label: @Composable () -> Unit) {
    val said = when (phase) { Press.Phase.Idle -> text; Press.Phase.Done -> "เสร็จแล้ว"; else -> busyText }
    Box(contentAlignment = Alignment.Center, modifier = Modifier.clearAndSetSemantics { contentDescription = said }) {
        Swap(phase == Press.Phase.Idle || phase == Press.Phase.Busy) { label() }
        // วงหมุนอยู่ในจอเฉพาะตอนใช้ ไม่งั้นปุ่มที่นิ่งอยู่จะวาดใหม่ทุกเฟรม
        if (phase == Press.Phase.Loading) CircularProgressIndicator(Modifier.size(22.dp), color = LocalContentColor.current, strokeWidth = 2.5.dp)
        Swap(phase == Press.Phase.Done) { Icon(Icons.Filled.Check, null, Modifier.size(24.dp)) }
    }
}

@Composable
fun Swap(shown: Boolean, content: @Composable () -> Unit) {
    val p by animateFloatAsState(if (shown) 1f else 0f, tween(200), label = "swap")
    Box(Modifier.graphicsLayer { alpha = p; scaleX = 0.6f + 0.4f * p; scaleY = scaleX }) { content() }
}

// ---------------- ราคา ----------------

/** ราคาที่เปลี่ยน: เฉพาะตัวเลขที่ต่างจากเดิมสลับแบบนุ่ม ขึ้นหรือลงตามค่า */
@Composable
fun SoftPrice(value: Int, style: TextStyle, color: Color, modifier: Modifier = Modifier, prefix: String = "") {
    val text = prefix + baht(value)
    // เลขก่อนหน้าไว้ดูว่าเลื่อนขึ้นหรือลง
    val last = remember { intArrayOf(value, 1) }
    if (value != last[0]) { last[1] = if (value > last[0]) 1 else -1; last[0] = value }
    val dir = last[1]
    val digits = remember(style) { style.copy(fontFeatureSettings = "tnum") }
    Row(modifier.clearAndSetSemantics { contentDescription = text }) {
        text.forEachIndexed { i, ch ->
            // นับจากขวา: 90 → 100 หลักหน่วยยังเป็นช่องเดิม
            key(text.length - i) {
                AnimatedContent(
                    ch,
                    transitionSpec = {
                        (slideInVertically(tween(300, easing = Motion.Out)) { it * dir / 3 } + fadeIn(tween(200)))
                            .togetherWith(slideOutVertically(tween(300, easing = Motion.Out)) { -it * dir / 3 } + fadeOut(tween(120)))
                            .using(SizeTransform(clip = false))
                    },
                    label = "digit",
                ) { Text("$it", style = digits, color = color, maxLines = 1) }
            }
        }
    }
}

// ---------------- แถวที่ลบ ----------------

private class FoldItem<T>(val key: Any, item: T, visible: Boolean) {
    var item by mutableStateOf(item)
    val shown = MutableTransitionState(visible)
}

private class FoldList<T> {
    private var rows = listOf<FoldItem<T>>()
    private var first = true

    /** แถวที่หายไปจากรายการยังอยู่ที่เดิมจนพับเสร็จ */
    fun merge(items: List<T>, keyOf: (T) -> Any): List<FoldItem<T>> {
        val old = rows.filter { it.shown.currentState || it.shown.targetState }
        val byKey = old.associateBy { it.key }
        val next = items.map { x ->
            val k = keyOf(x)
            (byKey[k]?.also { it.item = x } ?: FoldItem(k, x, first)).also { it.shown.targetState = true }
        }.toMutableList()
        val alive = next.mapTo(HashSet()) { it.key }
        old.forEachIndexed { i, r ->
            if (r.key in alive) return@forEachIndexed
            r.shown.targetState = false
            val before = old.subList(0, i).lastOrNull()?.key
            next.add(next.indexOfFirst { it.key == before } + 1, r)
        }
        first = false
        rows = next
        return next
    }
}

/** รายการที่ลบแถวได้: จางหายก่อน แล้วช่องว่างค่อยปิด · แถวใหม่เปิดที่ก่อนแล้วค่อยขึ้น */
@Composable
fun <T> FoldRows(items: List<T>, keyOf: (T) -> Any, row: @Composable (item: T, last: Boolean) -> Unit) {
    val list = remember { FoldList<T>() }
    val rows = remember(items) { list.merge(items, keyOf) }
    val lastKey = items.lastOrNull()?.let(keyOf)
    rows.forEach { r ->
        key(r.key) {
            AnimatedVisibility(
                r.shown,
                enter = expandVertically(Motion.open()) + fadeIn(tween(Motion.OPEN, delayMillis = 60)),
                exit = fadeOut(tween(Motion.CLOSE)) + shrinkVertically(tween(Motion.OPEN, delayMillis = 90, easing = Motion.Out)),
            ) { Box { row(r.item, r.key == lastKey) } }
        }
    }
}

// ---------------- หัวใจ ----------------

/** หัวใจ: กดเก็บแล้วเติมสีและเด้ง · เอาออก = เปลี่ยนกลับเฉย ๆ (ไม่เริ่มท่าอะไรตอนเลื่อนรายการ) */
@Composable
fun HeartIcon(on: Boolean, label: String, off: Color = K.colors.muted, modifier: Modifier = Modifier) {
    var was by remember { mutableStateOf(on) }
    val scale = remember { mutableFloatStateOf(1f) }
    if (was != on) {
        LaunchedEffect(on) {
            if (on) animate(0.6f, 1f, animationSpec = spring(0.42f, Spring.StiffnessMediumLow)) { v, _ -> scale.floatValue = v }
            scale.floatValue = 1f
            was = on
        }
    }
    Icon(
        if (on) Icons.Filled.Favorite else Icons.Outlined.FavoriteBorder,
        label,
        tint = if (on) K.colors.brand else off,
        modifier = modifier.graphicsLayer { scaleX = scale.floatValue; scaleY = scale.floatValue },
    )
}

// ---------------- คัดลอก ----------------

/** ปุ่มคัดลอก: ไอคอนเปลี่ยนเป็นเครื่องหมายถูก แล้วกลับเองใน 1.5 วิ */
@Composable
fun CopyButton(text: String, title: String = "คัดลอก") {
    val c = K.colors
    val clip = LocalClipboardManager.current
    var count by remember { mutableIntStateOf(0) }
    var copied by remember { mutableStateOf(false) }
    LaunchedEffect(count) { if (count > 0) { copied = true; delay(1500); copied = false } }
    TextButton(onClick = { clip.setText(AnnotatedString(text)); count++ }) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            Box(Modifier.size(18.dp), contentAlignment = Alignment.Center) {
                Swap(!copied) { Icon(Icons.Outlined.ContentCopy, null, Modifier.size(18.dp), tint = c.brand) }
                Swap(copied) { Icon(Icons.Filled.Check, null, Modifier.size(18.dp), tint = c.ok) }
            }
            Text(if (copied) "คัดลอกแล้ว" else title, color = if (copied) c.ok else c.brand)
        }
    }
}

// ---------------- ดาวรีวิว ----------------

/** ให้ดาว: ไล่เติมทีละดวงจนถึงดวงที่กด */
@Composable
fun StarPicker(rating: Int, size: Dp, onPick: (Int) -> Unit, modifier: Modifier = Modifier, gap: Dp = 4.dp, glyph: Dp = size) {
    var shown by remember { mutableIntStateOf(rating) }
    LaunchedEffect(rating) {
        while (shown < rating) { shown++; delay(45) }
        shown = rating
    }
    Row(modifier, horizontalArrangement = Arrangement.spacedBy(gap)) {
        for (n in 1..5) {
            val on = n <= shown
            val pop by animateFloatAsState(if (on) 1f else 0f, if (on) spring(0.45f, Spring.StiffnessMedium) else tween(Motion.CLOSE), label = "star")
            Box(
                Modifier.size(size).clip(CircleShape).selectable(n == rating, role = Role.RadioButton) { onPick(n) }
                    .clearAndSetSemantics { contentDescription = "$n ดาว" },
                contentAlignment = Alignment.Center,
            ) {
                Icon(Icons.Outlined.StarBorder, null, Modifier.size(glyph), tint = K.colors.muted)
                Icon(
                    Icons.Filled.Star, null, tint = K.colors.amber,
                    modifier = Modifier.size(glyph).graphicsLayer { alpha = pop.coerceIn(0f, 1f); scaleX = 0.5f + 0.5f * pop; scaleY = scaleX },
                )
            }
        }
    }
}

// ---------------- ตัวเลือกแบ่งช่อง ----------------

/** ตัวเลือกแบ่งช่อง: แถบสีเลื่อนไปช่องที่กด */
@Composable
fun SlidingTabs(options: List<Pair<String, String>>, selected: String, onPick: (String) -> Unit, modifier: Modifier = Modifier) {
    val c = K.colors
    val at = options.indexOfFirst { it.first == selected }
    BoxWithConstraints(modifier.fillMaxWidth().height(42.dp).clip(CircleShape).background(c.surface).border(1.dp, c.line, CircleShape)) {
        val cell = maxWidth / options.size.coerceAtLeast(1)
        if (at >= 0) {
            val x by animateDpAsState(cell * at, Motion.open(), label = "tab")
            Box(Modifier.offset { IntOffset(x.roundToPx(), 0) }.width(cell).fillMaxHeight().clip(CircleShape).background(c.ink))
        }
        Row(Modifier.selectableGroup()) {
            options.forEachIndexed { i, (k, label) ->
                val on = i == at
                val tint by animateColorAsState(if (on) c.onInk else c.ink, tween(Motion.CLOSE), label = "tabText")
                Box(
                    Modifier.width(cell).fillMaxHeight().selectable(
                        on, interactionSource = remember { MutableInteractionSource() }, indication = null, role = Role.Tab,
                    ) { onPick(k) },
                    contentAlignment = Alignment.Center,
                ) { Text(label, style = KType.subheadline, color = tint, maxLines = 1) }
            }
        }
    }
}
