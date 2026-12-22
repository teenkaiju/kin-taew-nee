package com.kintaewnee.shop.ui.screens

import android.app.DatePickerDialog
import android.app.TimePickerDialog
import android.content.Context
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import com.kintaewnee.shop.ui.BKK
import com.kintaewnee.shop.ui.components.SecondaryButton
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.hhmm
import com.kintaewnee.shop.ui.theme.KType
import java.util.Calendar
import java.util.Locale
import androidx.compose.ui.unit.dp

/** เลือกเวลา (นาทีของวัน 0–1439) · 24:00 แสดงเป็น 23:59 */
@Composable
fun MinutePicker(label: String, minute: Int, onChange: (Int) -> Unit) {
    val context = LocalContext.current
    val m = minOf(minute, 1439)
    SecondaryButton(hhmm(m), Modifier.semantics { contentDescription = "$label ${hhmm(m)}" }, full = false, height = 40.dp) {
        TimePickerDialog(context, { _, h, min -> onChange(h * 60 + min) }, m / 60, m % 60, true).show()
    }
}

/** เลือกวันที่ · ค่าเป็น "2026-12-24" ตามเวลาไทย */
@Composable
fun DayPicker(label: String, day: String, from: String? = null, onChange: (String) -> Unit) = Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
    val context = LocalContext.current
    T(label, KType.subheadline)
    val text = BKK.sec(day)?.let { BKK.text(it, "d MMM yyyy") } ?: day
    SecondaryButton(text, Modifier.semantics { contentDescription = "$label $text" }, full = false, height = 40.dp) { pickDay(context, day, from, onChange) }
}

private fun pickDay(context: Context, day: String, from: String?, onChange: (String) -> Unit) {
    val (y, m, d) = day.split("-").map { it.toInt() }
    DatePickerDialog(context, { _, yy, mm, dd -> onChange(String.format(Locale.US, "%04d-%02d-%02d", yy, mm + 1, dd)) }, y, m - 1, d).apply {
        if (from != null) {
            val (a, b, c) = from.split("-").map { it.toInt() }
            datePicker.minDate = Calendar.getInstance().apply { clear(); set(a, b - 1, c) }.timeInMillis
        }
    }.show()
}
