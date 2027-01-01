package com.kintaewnee.customer.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.EnterTransition
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleOut
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kintaewnee.customer.AppState
import com.kintaewnee.customer.api.Api
import com.kintaewnee.customer.api.ShopsResponse
import com.kintaewnee.customer.ui.components.StatusIcons
import com.kintaewnee.customer.ui.components.rememberStill
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType
import com.kintaewnee.customer.ui.theme.bold
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.withTimeoutOrNull

/** เปิดแอป: หน้าส้มคลุมไว้จนหน้าแรกมีข้อมูลครบ · ค่าอยู่เท่าอายุแอปในเครื่อง หมุนจอหรือกลับเข้ามาใหม่ไม่ขึ้นซ้ำ */
object Opening {
    enum class Home { Loading, Ready, Failed }

    var done by mutableStateOf(false)
    /** หน้าแรกบอกว่ารายการร้านมาแล้วหรือโหลดไม่ได้ */
    var home by mutableStateOf(Home.Loading)
    /** ส่วนอื่นของหน้าแรกที่ยังโหลดอยู่ */
    private var parts by mutableIntStateOf(0)

    /** งานโหลดของส่วนในหน้าแรก: หน้าส้มรอให้เสร็จก่อน หน้าแรกจะได้ไม่ขยับหลังเปิด */
    suspend fun <T> part(work: suspend () -> T): T {
        if (done) return work()
        parts++
        try { return work() } finally { parts-- }
    }

    /** รอจนเข้าหน้าแรกได้ · onHome = เปิดมาที่หน้าแรก (ไม่ใช่จากแจ้งเตือนหรือแท็บอื่น) · ต่อเน็ตไม่ได้ = ออกทันที ไปหน้าที่มีปุ่มลองใหม่ */
    suspend fun wait(onHome: Boolean, newcomer: Boolean, link: MutableStateFlow<String?>) {
        val loaded = AppState.session.loaded
        // มีรายการร้านของครั้งก่อนอยู่แล้ว: รอของใหม่แค่ครู่เดียว แล้วให้ของใหม่มาแทนในหน้า
        val known = Api.last<ShopsResponse>("/shops") != null
        withTimeoutOrNull(if (known) KNOWN_MS else Long.MAX_VALUE) {
            if (onHome) {
                val h = snapshotFlow { home }.first { it != Home.Loading }
                if (h == Home.Failed && !newcomer) return@withTimeoutOrNull
            }
            loaded.first { it }
            if (!onHome) { withTimeoutOrNull(PART_MS) { link.first { it == null } }; return@withTimeoutOrNull }
            // รู้แล้วว่าใครใช้: ให้ส่วนของคนนั้น (สั่งอีกครั้ง) ได้เริ่มโหลดก่อนแล้วค่อยดู
            delay(60)
            withTimeoutOrNull(PART_MS) { snapshotFlow { parts }.first { it == 0 } }
        }
        done = true
    }

    private const val KNOWN_MS = 4_000L
    private const val PART_MS = 1_500L
}

/** หน้าส้มตอนเปิดแอป ค่อย ๆ จางออกเมื่อหน้าแรกพร้อม */
@Composable
fun SplashCover() {
    AnimatedVisibility(!Opening.done, enter = EnterTransition.None, exit = fadeOut(tween(350)) + scaleOut(tween(350), 1.06f)) { Splash() }
}

private const val CYCLE = 2600
private val Drop = CubicBezierEasing(0.3f, 0.8f, 0.3f, 1f)

@Composable
fun Splash() {
    val brand = K.colors.brand
    StatusIcons(white = true)
    Box(
        // แตะทะลุไปโดนหน้าข้างใต้ไม่ได้
        Modifier.fillMaxSize().background(brand).clipToBounds().pointerInput(Unit) { awaitPointerEventScope { while (true) awaitPointerEvent().changes.forEach { it.consume() } } }
            .clearAndSetSemantics { contentDescription = "กำลังเปิดกินแถวนี้" },
        Alignment.Center,
    ) {
        Box(Modifier.requiredSize(360.dp).background(Color.Black.copy(alpha = 0.09f), CircleShape))
        Column(Modifier.fillMaxWidth().padding(horizontal = 24.dp), Arrangement.spacedBy(24.dp), Alignment.CenterHorizontally) {
            FillingPinto()
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Text("กินแถวนี้", style = KType.title2.bold().copy(fontSize = 32.sp, lineHeight = 45.sp), color = Color.White, textAlign = TextAlign.Center)
                Text("ข้าวหลังมอ สั่งก่อน ไปถึงได้เลย", style = KType.body, color = Color.White, textAlign = TextAlign.Center)
            }
        }
    }
}

/** ปิ่นโตขาว เติมทีละชั้นจากล่างขึ้นบนแล้วเริ่มใหม่ · ปิดภาพเคลื่อนไหวไว้ = เต็มนิ่ง ๆ · viewBox 12 2 96 124 */
@Composable
private fun FillingPinto() {
    val still = rememberStill()
    val at = if (still) remember { mutableStateOf(0.6f) } else rememberInfiniteTransition(label = "pinto").animateFloat(0f, 1f, infiniteRepeatable(tween(CYCLE, easing = LinearEasing)), label = "fill")
    val frame = remember {
        Path().apply {
            moveTo(20f, 120f); lineTo(20f, 46f); quadraticTo(20f, 38f, 28f, 38f); lineTo(92f, 38f); quadraticTo(100f, 38f, 100f, 46f); lineTo(100f, 120f)
            moveTo(44f, 36f); lineTo(44f, 24f); arcTo(Rect(44f, 8f, 76f, 40f), 180f, 180f, false); lineTo(76f, 36f)
        }
    }
    Canvas(Modifier.size(132.dp, 170.dp)) {
        val k = size.width / 96f
        withTransform({ scale(k, k, Offset.Zero); translate(-12f, -2f) }) {
            drawPath(frame, Color.White, style = Stroke(8f, cap = StrokeCap.Round))
            val t = at.value
            // ชั้นล่างลงก่อน ชั้นละ 12% ของรอบ ห่างกัน 16% · ค้างถึง 84% แล้วจางพร้อมกัน
            listOf(98f, 74f, 50f).forEachIndexed { i, y ->
                val into = Drop.transform(((t - i * 0.16f) / 0.12f).coerceIn(0f, 1f))
                val out = ((t - 0.84f) / 0.10f).coerceIn(0f, 1f)
                drawRoundRect(Color.White.copy(alpha = into * (1f - out)), Offset(30f, y - 12f * (1f - into)), Size(60f, 19f), CornerRadius(5f))
            }
        }
    }
}
