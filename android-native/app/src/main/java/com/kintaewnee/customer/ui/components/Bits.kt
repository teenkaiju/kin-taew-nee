package com.kintaewnee.customer.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.unit.dp
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType
import com.kintaewnee.customer.ui.theme.medium
import com.kintaewnee.customer.ui.theme.semibold

/** ป้ายเล็กบนรูป */
@Composable
fun Pill(text: String, dark: Boolean = true, modifier: Modifier = Modifier) {
    Text(
        text,
        style = KType.caption2.semibold(),
        color = if (dark) Color.White else K.colors.ink,
        modifier = modifier.clip(CircleShape).background(if (dark) Color.Black.copy(alpha = 0.65f) else K.colors.surface.copy(alpha = 0.9f))
            .padding(horizontal = 8.dp, vertical = 3.dp),
    )
}

enum class ChipTone { Ok, Warn, Brand, Neutral }

/** ชิปข้อมูล (ไอคอน + ข้อความ) */
@Composable
fun InfoChip(icon: ImageVector?, text: String, tone: ChipTone = ChipTone.Neutral) {
    val c = K.colors
    val fg = when (tone) { ChipTone.Ok -> c.ok; ChipTone.Warn -> c.warn; ChipTone.Brand -> c.ink; ChipTone.Neutral -> c.muted }
    val bg = when (tone) { ChipTone.Ok -> c.okBg; ChipTone.Warn -> c.warnBg; else -> c.fill }
    Row(
        Modifier.clip(CircleShape).background(bg).padding(horizontal = 8.dp, vertical = 3.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        if (icon != null) Icon(icon, null, tint = fg, modifier = Modifier.size(13.dp))
        Text(text, style = KType.caption.medium(), color = fg, maxLines = 1)
    }
}

@Composable
fun Tag(text: String) {
    Text(
        text,
        style = KType.caption2.semibold(),
        color = K.colors.muted,
        modifier = Modifier.clip(RoundedCornerShape(6.dp)).background(K.colors.fill).padding(horizontal = 6.dp, vertical = 1.dp),
    )
}
