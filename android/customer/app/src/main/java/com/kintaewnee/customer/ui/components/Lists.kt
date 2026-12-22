package com.kintaewnee.customer.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.ui.unit.dp
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType

/** กลุ่มรายการแบบหน้าตั้งค่า (เหมือน List Section ของ iOS) */
@Composable
fun ListSection(header: String? = null, footer: String? = null, content: @Composable ColumnScope.() -> Unit) {
    val c = K.colors
    Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp)) {
        if (header != null) Text(header, style = KType.footnote, color = c.muted, modifier = Modifier.padding(start = 16.dp, bottom = 6.dp))
        Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(c.surface), content = content)
        if (footer != null) Text(footer, style = KType.footnote, color = c.muted, modifier = Modifier.padding(start = 16.dp, end = 16.dp, top = 6.dp))
    }
}

/** แถวในกลุ่มรายการ */
@Composable
fun ListRow(
    onClick: (() -> Unit)? = null,
    divider: Boolean = true,
    /** กำลังเปิดอยู่ในช่องขวา (จอกว้าง) */
    selected: Boolean = false,
    content: @Composable RowScope.() -> Unit,
) {
    Row(
        Modifier.fillMaxWidth().then(if (selected) Modifier.background(K.colors.brandTint) else Modifier).heightIn(min = 50.dp)
            .then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier)
            .padding(horizontal = 16.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        content = content,
    )
    if (divider) HorizontalDivider(Modifier.padding(start = 16.dp), color = K.colors.line, thickness = 0.5.dp)
}

/** แถวข้อความกดได้ (สีส้ม หรือแดงเมื่อเป็นการลบ) */
@Composable
fun ListButton(text: String, onClick: () -> Unit, danger: Boolean = false, enabled: Boolean = true, divider: Boolean = true) {
    val c = K.colors
    ListRow(onClick = if (enabled) onClick else null, divider = divider) {
        Text(text, style = KType.body, color = when { !enabled -> c.muted; danger -> c.bad; else -> c.brand })
    }
}

/** แถวสวิตช์ */
@Composable
fun ListToggle(text: String, checked: Boolean, onChange: (Boolean) -> Unit, divider: Boolean = true) {
    val c = K.colors
    ListRow(onClick = { onChange(!checked) }, divider = divider) {
        Text(text, style = KType.body, color = c.ink, modifier = Modifier.weight(1f))
        Switch(
            checked = checked,
            onCheckedChange = onChange,
            colors = SwitchDefaults.colors(checkedTrackColor = c.brand, checkedThumbColor = Color.White, uncheckedBorderColor = c.line),
        )
    }
}

/** ช่องกรอกข้อความ */
@Composable
fun Field(
    value: String,
    onChange: (String) -> Unit,
    label: String,
    modifier: Modifier = Modifier,
    singleLine: Boolean = true,
    minLines: Int = 1,
    password: Boolean = false,
    keyboard: KeyboardType = KeyboardType.Text,
) {
    val c = K.colors
    OutlinedTextField(
        value = value,
        onValueChange = onChange,
        label = { Text(label, style = KType.subheadline) },
        singleLine = singleLine,
        minLines = minLines,
        textStyle = KType.body,
        visualTransformation = if (password) PasswordVisualTransformation() else androidx.compose.ui.text.input.VisualTransformation.None,
        keyboardOptions = KeyboardOptions(keyboardType = if (password) KeyboardType.Password else keyboard),
        shape = RoundedCornerShape(12.dp),
        colors = OutlinedTextFieldDefaults.colors(
            focusedBorderColor = c.ink,
            unfocusedBorderColor = c.line,
            focusedLabelColor = c.ink,
            cursorColor = c.brand,
            focusedContainerColor = c.surface,
            unfocusedContainerColor = c.surface,
        ),
        modifier = modifier.fillMaxWidth(),
    )
}

/** กล่องยืนยันก่อนทำสิ่งที่ย้อนไม่ได้ */
@Composable
fun ConfirmDialog(
    title: String,
    message: String? = null,
    confirm: String,
    danger: Boolean = true,
    onConfirm: () -> Unit,
    onDismiss: () -> Unit,
) {
    val c = K.colors
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = c.surface,
        title = { Text(title, style = KType.headline, color = c.ink) },
        text = message?.let { { Text(it, style = KType.subheadline, color = c.muted) } },
        confirmButton = { TextButton(onClick = { onDismiss(); onConfirm() }) { Text(confirm, color = if (danger) c.bad else c.brand, style = KType.callout) } },
        dismissButton = { TextButton(onClick = onDismiss) { Text("ยกเลิก", color = c.ink, style = KType.callout) } },
    )
}

/** กล่องแจ้งผล ปุ่มตกลงปุ่มเดียว */
@Composable
fun InfoDialog(title: String, message: String?, onDismiss: () -> Unit) {
    val c = K.colors
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = c.surface,
        title = { Text(title, style = KType.headline, color = c.ink) },
        text = message?.let { { Text(it, style = KType.subheadline, color = c.muted) } },
        confirmButton = { TextButton(onClick = onDismiss) { Text("ตกลง", color = c.brand, style = KType.callout) } },
    )
}
