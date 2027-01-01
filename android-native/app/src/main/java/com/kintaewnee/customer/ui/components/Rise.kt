package com.kintaewnee.customer.ui.components

import android.app.Activity
import androidx.activity.compose.BackHandler
import androidx.compose.animation.core.animate
import androidx.compose.animation.core.spring
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.Orientation
import androidx.compose.foundation.gestures.draggable
import androidx.compose.foundation.gestures.rememberDraggableState
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.nestedscroll.NestedScrollConnection
import androidx.compose.ui.input.nestedscroll.NestedScrollSource
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.layout.layout
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.dismiss
import androidx.compose.ui.semantics.expand
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.Velocity
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.offset
import androidx.core.view.WindowCompat
import com.kintaewnee.customer.ui.theme.K
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch

/**
 * ชั้นที่เลื่อนขึ้นมาทับหน้าเดิมและลากตามนิ้วได้ (รีวิว · รายละเอียดร้าน · เลือกเมนู)
 * อยู่ในหน้าเดียวกัน ไม่เปิดหน้าต่างใหม่ จึงต่อจากแผ่นครึ่งจอเป็นเต็มจอได้ · เครื่องที่ปิดภาพเคลื่อนไหวไว้ Compose จะข้ามท่าให้เอง
 */
@Stable
class Rise(private val scope: CoroutineScope, start: Float = 1f) {
    /** ห่างจากบนสุดกี่ส่วนของจอ · 0 = เต็มจอ 1 = ซ่อน */
    var y by mutableFloatStateOf(start)
        private set
    var open by mutableStateOf(start < 1f)
        private set
    /** จุดพัก (0 = เต็มจอ) · ลากพ้นจุดพักขึ้นไป = เต็มจอ ลากลง = ปิด */
    var rest by mutableFloatStateOf(0f)
        private set
    var onFull: () -> Unit = {}
    var onClosed: () -> Unit = {}
    internal var height by mutableIntStateOf(1)
    /** ระหว่างลากแผ่นครึ่งจอ ขอบบนหยุดใต้แถบสถานะ (พิกเซล) */
    internal var cap = 0
    /** แผ่นที่สูงไม่เต็มจอ: สูงกี่พิกเซล (0 = เต็มจอ) ใช้คิดว่าลากลงแค่ไหนถึงปิด */
    var tall = 0
    /** ความเร็วที่นับว่าสะบัด (พิกเซลต่อวินาที) */
    internal var flick = 1500f
    private var job: Job? = null
    private var dragged = false

    fun show(rest: Float) { this.rest = rest; tall = 0; open = true; go(rest) }
    fun hide() = go(1f)
    fun full() { rest = 0f; go(0f); onFull() }

    private fun go(to: Float, velocity: Float = 0f) {
        dragged = false
        job?.cancel()
        job = scope.launch {
            animate(y, to, velocity / height, spring(1f, 420f, 0.001f)) { v, _ -> y = v.coerceIn(0f, 1f) }
            if (to == 1f) { open = false; onClosed() }
        }
    }

    /** ลากตามนิ้ว คืนระยะที่ใช้ไป */
    internal fun drag(px: Float): Float {
        job?.cancel()
        dragged = true
        val next = (y + px / height).coerceIn(if (rest > 0f) minOf(cap.toFloat() / height, y) else 0f, 1f)
        val used = (next - y) * height
        y = next
        return used
    }

    /** ปล่อยนิ้ว: สะบัดไปทางไหนไปทางนั้น ไม่สะบัดก็ไปจุดที่ใกล้ */
    internal fun settle(velocity: Float) {
        if (!dragged) return
        val part = if (tall > 0) tall.toFloat() / height else 1f - rest
        when {
            velocity > flick || (velocity > -flick && y > rest + part * 0.3f) -> go(1f, velocity)
            rest > 0f && (velocity < -flick || y < rest * 0.55f) -> full()
            else -> go(rest, velocity)
        }
    }

    /** เนื้อหาที่เลื่อนได้ในชั้น: ลากขึ้นขยายชั้นก่อนค่อยเลื่อนเนื้อหา · เนื้อหาอยู่บนสุดแล้วลากลง = ลากชั้นลง */
    internal val nested = object : NestedScrollConnection {
        override fun onPreScroll(available: Offset, source: NestedScrollSource) =
            if (source == NestedScrollSource.UserInput && available.y < 0 && (y > 0f || rest > 0f)) { val used = drag(available.y); Offset(0f, if (rest > 0f) available.y else used) } else Offset.Zero
        override fun onPostScroll(consumed: Offset, available: Offset, source: NestedScrollSource) =
            if (source == NestedScrollSource.UserInput && available.y > 0) Offset(0f, drag(available.y)) else Offset.Zero
        override suspend fun onPreFling(available: Velocity): Velocity { if (!dragged) return Velocity.Zero; settle(available.y); return available }
    }
}

@Composable
fun rememberRise(start: Float = 1f): Rise { val scope = rememberCoroutineScope(); return remember { Rise(scope, start) } }

/** พื้นมืด + ชั้นที่เลื่อนขึ้นมา · pull = ลากเนื้อหาเพื่อขยายหรือปิดได้ */
@Composable
fun BoxScope.RiseLayer(rise: Rise, title: String, pull: Boolean = true, content: @Composable BoxScope.() -> Unit) {
    if (!rise.open) return
    val tall = with(LocalDensity.current) { 600.dp.toPx() }
    rise.flick = tall * 1.2f
    rise.cap = WindowInsets.statusBars.getTop(LocalDensity.current)
    BackHandler { rise.hide() }
    Box(Modifier.fillMaxSize().drawBehind { drawRect(Color.Black, alpha = 0.45f * ((1f - rise.y) / (1f - rise.rest).coerceAtLeast(0.01f)).coerceIn(0f, 1f)) }
        .clickable(remember { MutableInteractionSource() }, null, onClickLabel = "ปิด") { rise.hide() }.clearAndSetSemantics {})
    Box(
        Modifier.fillMaxSize().onSizeChanged { rise.height = it.height.coerceAtLeast(1) }.graphicsLayer { translationY = rise.y * size.height }
            .then(if (pull) Modifier.nestedScroll(rise.nested) else Modifier)
            .semantics {
                paneTitle = title
                dismiss { rise.hide(); true }
                if (rise.rest > 0f) expand { rise.full(); true }
            },
        content = content,
    )
}

/** ส่วนหัวที่จับลากได้ (ขีดจับ ชื่อ) */
@Composable
fun Modifier.riseHandle(rise: Rise): Modifier =
    draggable(rememberDraggableState { rise.drag(it) }, Orientation.Vertical, onDragStopped = { rise.settle(it) })

@Composable
fun Grip(modifier: Modifier = Modifier) = Box(modifier.fillMaxWidth().padding(top = 8.dp, bottom = 6.dp), Alignment.Center) { Box(Modifier.size(36.dp, 5.dp).clip(CircleShape).background(P.empty)) }

/** ปุ่มที่แตะได้เต็ม 48 แต่ไม่ดันบรรทัดข้างเคียงให้ห่าง: กินที่น้อยลงด้านละ by */
fun Modifier.tuck(by: Dp) = layout { m, c ->
    val p = m.measure(c.offset(vertical = by.roundToPx() * 2))
    val h = (p.height - by.roundToPx() * 2).coerceAtLeast(0)
    layout(p.width, h) { p.place(0, (h - p.height) / 2) }
}

/** สีไอคอนแถบสถานะของหน้านี้ (ขาวเมื่ออยู่บนรูป) · ออกจากหน้าแล้วคืนของเดิม */
@Composable
fun StatusIcons(white: Boolean) {
    val window = (LocalContext.current as? Activity)?.window ?: return
    val bars = remember(window) { WindowCompat.getInsetsController(window, window.decorView) }
    val dark = K.colors.dark
    DisposableEffect(bars, white, dark) {
        val before = bars.isAppearanceLightStatusBars
        bars.isAppearanceLightStatusBars = !white && !dark
        onDispose { bars.isAppearanceLightStatusBars = before }
    }
}
