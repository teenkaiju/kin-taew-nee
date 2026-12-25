package com.kintaewnee.shop.ui

import androidx.compose.animation.EnterTransition
import androidx.compose.animation.ExitTransition
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.semantics.Role

/** จังหวะการเคลื่อนไหวชุดเดียวกันทุกแพลตฟอร์ม (ค่าเวลาตามแนวทาง transitions.dev · เหมือน ios/shop/.../Motion.swift)
 *  เข้า 250 ms · ออก 150 ms · กดปุ่ม 80/150 ms · ปิดภาพเคลื่อนไหวในเครื่อง = Compose ข้ามให้เอง */
object Motion {
    val ease = CubicBezierEasing(0.22f, 1f, 0.36f, 1f)
    const val MOVE = 250
    const val QUICK = 150

    fun <T> move() = tween<T>(MOVE, easing = ease)
    fun <T> quick() = tween<T>(QUICK, easing = ease)
    fun <T> toastIn() = tween<T>(350, easing = ease)

    /** ยุบ/ขยายในหน้า */
    val open: EnterTransition get() = expandVertically(move()) + fadeIn(move())
    val close: ExitTransition get() = shrinkVertically(quick()) + fadeOut(quick())
}

/** แตะได้ + ยุบลงใต้นิ้วเล็กน้อย: กด 80 ms ปล่อย 150 ms */
fun Modifier.tap(
    enabled: Boolean = true,
    scale: Float = 0.97f,
    role: Role? = Role.Button,
    label: String? = null,
    onLongClick: (() -> Unit)? = null,
    onClick: () -> Unit,
): Modifier = composed {
    val source = remember { MutableInteractionSource() }
    val pressed by source.collectIsPressedAsState()
    val k by animateFloatAsState(if (pressed) scale else 1f, tween(if (pressed) 80 else 150, easing = Motion.ease), label = "press")
    this
        .graphicsLayer {
            scaleX = k
            scaleY = k
            alpha = 1f - (1f - k) * 5f
        }
        .combinedClickable(source, indication = null, enabled = enabled, onClickLabel = label, role = role, onLongClick = onLongClick, onClick = onClick)
}
