package com.kintaewnee.customer.ui.components

import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.RenderEffect
import android.graphics.RuntimeShader
import android.graphics.Shader
import android.os.Build
import androidx.annotation.ChecksSdkIntAtLeast
import androidx.annotation.RequiresApi
import androidx.compose.foundation.border
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asComposeRenderEffect
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.layer.GraphicsLayer
import androidx.compose.ui.graphics.layer.drawLayer
import androidx.compose.ui.graphics.rememberGraphicsLayer
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import com.kintaewnee.customer.ui.theme.K
import kotlin.math.roundToInt

// แถบล่างแบบกระจกลอย (Liquid Glass) คู่กับ iOS Views/GlassBar.swift · ไม่ใช้ไลบรารีเพิ่ม
// Android 13+ = เบลอและหักเหขอบ · 12 = เบลอ · 8-11 = แผ่นเกือบทึบ (เครื่องเบลอฉากหลังไม่ได้)

val GLASS_BAR = 60.dp

/** ที่ว่างท้ายหน้าที่ต้องเว้นให้แถบกระจกที่ลอยทับอยู่ (0 = หน้านี้ไม่มีแถบ) */
val LocalBarRoom = compositionLocalOf<Dp> { 0.dp }

/** ภาพของเนื้อหาใต้กระจก */
@Stable
class Backdrop(val layer: GraphicsLayer) {
    var origin by mutableStateOf(Offset.Zero)
}

@Composable
fun rememberBackdrop(): Backdrop {
    val layer = rememberGraphicsLayer()
    return remember(layer) { Backdrop(layer) }
}

@ChecksSdkIntAtLeast(api = Build.VERSION_CODES.S)
private val canBlur = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S

/** เนื้อหาที่อยู่ใต้กระจก */
fun Modifier.behindGlass(b: Backdrop): Modifier = if (!canBlur) this else onGloballyPositioned { b.origin = it.positionInRoot() }.drawWithContent {
    b.layer.record { this@drawWithContent.drawContent() }
    drawLayer(b.layer)
}

/** แผ่นกระจกทรงแคปซูล */
@Composable
fun Modifier.glassCapsule(b: Backdrop): Modifier {
    val c = K.colors
    val dark = c.surface.red < 0.5f
    val rim = Brush.verticalGradient(if (dark) listOf(Color.White.copy(alpha = 0.28f), Color.White.copy(alpha = 0.08f)) else listOf(Color.White, Color.White.copy(alpha = 0.45f)))
    val base = shadow(12.dp, CircleShape, ambientColor = Color.Black.copy(alpha = 0.5f), spotColor = Color.Black.copy(alpha = 0.5f)).clip(CircleShape)
    if (!canBlur) return base.drawBehind { drawRect(c.surface.copy(alpha = 0.97f)) }.border(1.dp, rim, CircleShape)
    val pane = rememberGraphicsLayer()
    var at by remember { mutableStateOf(Offset.Zero) }
    var size by remember { mutableStateOf(IntSize.Zero) }
    val px = LocalDensity.current.density
    val effect = remember(size, px) { if (size.width > 0 && size.height > 0) glassEffect(size, px) else null }
    return base
        .onGloballyPositioned { at = it.positionInRoot(); size = it.size }
        .drawBehind {
            pane.renderEffect = effect?.asComposeRenderEffect()
            pane.record(size = IntSize(this.size.width.roundToInt(), this.size.height.roundToInt())) {
                drawRect(c.bgSoft)
                translate(b.origin.x - at.x, b.origin.y - at.y) { drawLayer(b.layer) }
            }
            drawLayer(pane)
            drawRect(c.surface.copy(alpha = if (dark) 0.62f else 0.6f), size = Size(this.size.width, this.size.height))
        }
        .border(1.dp, rim, CircleShape)
}

@RequiresApi(Build.VERSION_CODES.S)
private fun glassEffect(size: IntSize, px: Float): RenderEffect {
    val vivid = RenderEffect.createColorFilterEffect(ColorMatrixColorFilter(ColorMatrix().apply { setSaturation(1.5f) }))
    val blur = RenderEffect.createBlurEffect(7f * px, 7f * px, vivid, Shader.TileMode.CLAMP)
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return blur
    return RenderEffect.createChainEffect(lens(size, px), blur)
}

/** ขอบแก้วโค้ง: ใกล้ขอบดึงภาพจากด้านในมาแสดง */
@RequiresApi(Build.VERSION_CODES.TIRAMISU)
private fun lens(size: IntSize, px: Float): RenderEffect {
    val shader = RuntimeShader(LENS)
    shader.setFloatUniform("size", size.width.toFloat(), size.height.toFloat())
    shader.setFloatUniform("depth", 16f * px)
    shader.setFloatUniform("pull", 22f * px)
    return RenderEffect.createRuntimeShaderEffect(shader, "content")
}

private const val LENS = """
uniform shader content;
uniform float2 size;
uniform float depth;
uniform float pull;

half4 main(float2 xy) {
    float r = size.y * 0.5;
    float2 p = xy - size * 0.5;
    float2 q = float2(max(abs(p.x) - (size.x * 0.5 - r), 0.0), abs(p.y));
    float len = length(q);
    float inside = r - len;
    if (inside >= depth || len < 0.001) return content.eval(xy);
    float t = 1.0 - clamp(inside / depth, 0.0, 1.0);
    float bend = 1.0 - sqrt(max(1.0 - t * t, 0.0));
    float2 n = q / len * float2(p.x < 0.0 ? -1.0 : 1.0, p.y < 0.0 ? -1.0 : 1.0);
    return content.eval(clamp(xy - n * bend * pull, float2(0.5), size - 0.5));
}
"""
