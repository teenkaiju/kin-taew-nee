package com.kintaewnee.shop.ui.theme

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kintaewnee.shop.R
import com.kintaewnee.shop.ui.components.colors
import com.kintaewnee.shop.ui.screens.line

/** สีของแอป: ขาว-ดำเป็นหลัก ส้มอิฐ #C2410C ใช้เป็นจุดเน้นเล็กๆ · การ์ดขาวมุมมน · โหมดสว่างอย่างเดียว (เจ้าของตัดสิน 22 ธ.ค. · เหมือนแอป iOS) */
@Immutable
data class KColors(
    val brand: Color,
    /** สีของฝั่งร้านค้า (หัวแอป ข้อความของร้าน) */
    val shop: Color,
    val brandDark: Color,
    val brandTint: Color,
    val fill: Color,
    val amber: Color,
    val brandDeep: Color,
    val heroBg: Color,
    val heroText: Color,
    val ink: Color,
    val muted: Color,
    val line: Color,
    val onInk: Color,
    val bgSoft: Color,
    val surface: Color,
    val okBg: Color,
    val ok: Color,
    val warnBg: Color,
    val warn: Color,
    val badBg: Color,
    val bad: Color,
    /** บอร์ดบนจอกว้าง: พื้นคอลัมน์ ใหม่ / กำลังทำ / พร้อม · หัวการ์ด หัวช่อง และเส้นขอบบาง */
    val laneNew: Color,
    val laneCook: Color,
    val laneReady: Color,
    val cardHead: Color,
    val zoneHead: Color,
    val hair: Color,
    val online: Color,
)

private fun c(hex: Long) = Color(0xFF000000 or hex)

private val Light = KColors(
    brand = c(0xC2410C), shop = c(0x7C2D12), brandDark = c(0x9A3412), brandTint = c(0xFFEDE3), fill = c(0xF0F0F0),
    amber = c(0xFBBF24), brandDeep = c(0x9A3412), heroBg = c(0x1C1917), heroText = c(0xFAFAF9),
    ink = c(0x111111), muted = c(0x6E6E73), line = c(0xE5E5EA), onInk = c(0xFFFFFF),
    bgSoft = c(0xF6F6F6), surface = c(0xFFFFFF), okBg = c(0xE7F8EE), ok = c(0x166534),
    warnBg = c(0xFFF7E0), warn = c(0x92400E), badBg = c(0xFEF0F0), bad = c(0x991B1B),
    laneNew = c(0xFFE4D3), laneCook = c(0xE9E9EC), laneReady = c(0xDDF3E5), cardHead = c(0xF6F6F7), zoneHead = c(0xF0F0F2), hair = c(0xECECEE), online = c(0x22C55E),
)

val LocalK = staticCompositionLocalOf { Light }

/** ใช้สี: K.colors.brand */
object K {
    val colors: KColors @Composable get() = LocalK.current
    val radius = 18.dp
}

/** Noto Sans Thai แบบ variable font (ไฟล์เดียวทุกน้ำหนัก) */
@OptIn(ExperimentalTextApi::class)
private fun noto(w: Int) = Font(R.font.noto_sans_thai, FontWeight(w), variationSettings = FontVariation.Settings(FontVariation.weight(w)))

val Noto = FontFamily(noto(400), noto(500), noto(600), noto(700))

/** ขนาดตัวอักษรเทียบกับแอป iOS (kTitle, kHeadline …) */
object KType {
    val largeTitle = TextStyle(fontFamily = Noto, fontSize = 32.sp, fontWeight = FontWeight.Bold, lineHeight = 42.sp)
    val title = TextStyle(fontFamily = Noto, fontSize = 27.sp, fontWeight = FontWeight.Bold, lineHeight = 36.sp)
    val title2 = TextStyle(fontFamily = Noto, fontSize = 22.sp, fontWeight = FontWeight.Bold, lineHeight = 30.sp)
    val title3 = TextStyle(fontFamily = Noto, fontSize = 19.sp, fontWeight = FontWeight.SemiBold, lineHeight = 26.sp)
    val headline = TextStyle(fontFamily = Noto, fontSize = 16.sp, fontWeight = FontWeight.SemiBold, lineHeight = 23.sp)
    val body = TextStyle(fontFamily = Noto, fontSize = 16.sp, lineHeight = 24.sp)
    val callout = TextStyle(fontFamily = Noto, fontSize = 15.sp, lineHeight = 22.sp)
    val subheadline = TextStyle(fontFamily = Noto, fontSize = 14.sp, lineHeight = 20.sp)
    val footnote = TextStyle(fontFamily = Noto, fontSize = 13.sp, lineHeight = 19.sp)
    val caption = TextStyle(fontFamily = Noto, fontSize = 12.sp, lineHeight = 17.sp)
    val caption2 = TextStyle(fontFamily = Noto, fontSize = 11.sp, lineHeight = 15.sp)
}

/** ขนาดตามแบบจอแท็บเล็ต (ขยายตามขนาดตัวอักษรของเครื่อง) */
fun b(size: Int, weight: FontWeight = FontWeight.Normal) = TextStyle(fontFamily = Noto, fontSize = size.sp, fontWeight = weight, lineHeight = (size * 1.42f).sp)
val W5 = FontWeight.Medium
val W6 = FontWeight.SemiBold
val W7 = FontWeight.Bold

fun TextStyle.semibold() = copy(fontWeight = FontWeight.SemiBold)
fun TextStyle.medium() = copy(fontWeight = FontWeight.Medium)
fun TextStyle.bold() = copy(fontWeight = FontWeight.Bold)

@Composable
fun KinTheme(content: @Composable () -> Unit) {
    val k = Light
    val scheme = lightColorScheme(
        primary = k.ink, onPrimary = k.onInk, secondary = k.brand, background = k.bgSoft, surface = k.surface,
        onBackground = k.ink, onSurface = k.ink, surfaceVariant = k.fill, onSurfaceVariant = k.muted, outline = k.line,
        error = k.bad, surfaceContainer = k.surface, surfaceContainerHigh = k.surface, surfaceContainerLow = k.bgSoft,
    )
    val base = Typography()
    val typo = Typography(
        displayLarge = base.displayLarge.copy(fontFamily = Noto), displayMedium = base.displayMedium.copy(fontFamily = Noto),
        displaySmall = base.displaySmall.copy(fontFamily = Noto), headlineLarge = base.headlineLarge.copy(fontFamily = Noto),
        headlineMedium = base.headlineMedium.copy(fontFamily = Noto), headlineSmall = base.headlineSmall.copy(fontFamily = Noto),
        titleLarge = KType.title3, titleMedium = KType.headline, titleSmall = KType.subheadline.semibold(),
        bodyLarge = KType.body, bodyMedium = KType.subheadline, bodySmall = KType.caption,
        labelLarge = KType.subheadline.semibold(), labelMedium = KType.caption.medium(), labelSmall = KType.caption2.medium(),
    )
    CompositionLocalProvider(LocalK provides k) {
        MaterialTheme(colorScheme = scheme, typography = typo, content = content)
    }
}
