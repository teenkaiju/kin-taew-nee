package com.kintaewnee.customer.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowRight
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.kintaewnee.customer.api.Api
import com.kintaewnee.customer.api.EatSummary
import com.kintaewnee.customer.api.PaymentsHistory
import com.kintaewnee.customer.api.notReady
import com.kintaewnee.customer.ui.components.ListRow
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType
import com.kintaewnee.customer.ui.theme.semibold
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.TimeZone

internal val THAI = Locale("th", "TH")
internal val BKK: TimeZone = TimeZone.getTimeZone("Asia/Bangkok")

/** "ธันวาคม 2569" จาก "2026-12" */
internal fun monthTitle(m: String): String {
    val d = runCatching { SimpleDateFormat("yyyy-MM", Locale.US).apply { timeZone = BKK }.parse(m) }.getOrNull() ?: return m
    return SimpleDateFormat("MMMM yyyy", THAI).apply { timeZone = BKK }.format(d)
}

/** "ธันวาคม" จาก "2026-12" */
internal fun monthOnly(m: String): String {
    val d = runCatching { SimpleDateFormat("yyyy-MM", Locale.US).apply { timeZone = BKK }.parse(m) }.getOrNull() ?: return m
    return SimpleDateFormat("MMMM", THAI).apply { timeZone = BKK }.format(d)
}

internal fun monthKey(sec: Long): String = SimpleDateFormat("yyyy-MM", Locale.US).apply { timeZone = BKK }.format(Date(sec * 1000))

/** "วันนี้ 12:10" · "เมื่อวาน" · "13 ธ.ค." */
internal fun dayText(sec: Long, withTime: Boolean = false): String {
    val cal = Calendar.getInstance(BKK)
    val today = cal.get(Calendar.YEAR) * 1000 + cal.get(Calendar.DAY_OF_YEAR)
    cal.timeInMillis = sec * 1000
    val day = cal.get(Calendar.YEAR) * 1000 + cal.get(Calendar.DAY_OF_YEAR)
    val time = SimpleDateFormat("HH:mm", THAI).apply { timeZone = BKK }.format(Date(sec * 1000))
    val base = when (today - day) {
        0 -> "วันนี้"
        1 -> "เมื่อวาน"
        else -> SimpleDateFormat("d MMM", THAI).apply { timeZone = BKK }.format(Date(sec * 1000))
    }
    return if (withTime) "$base $time" else base
}

/** แถวเมนูในหน้าบัญชี: ไอคอน + ชื่อ + ค่าทางขวา + ลูกศร */
@Composable
internal fun NavRow(
    icon: ImageVector?,
    title: String,
    value: String? = null,
    divider: Boolean = true,
    subtitle: String? = null,
    selected: Boolean = false,
    onClick: () -> Unit,
) {
    val c = K.colors
    ListRow(onClick = onClick, divider = divider, selected = selected) {
        if (icon != null) {
            Box(Modifier.size(32.dp).clip(RoundedCornerShape(9.dp)).background(c.fill), contentAlignment = Alignment.Center) {
                Icon(icon, null, tint = c.ink, modifier = Modifier.size(18.dp))
            }
        }
        Column(Modifier.weight(1f)) {
            Text(title, style = KType.body, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
            if (subtitle != null) Text(subtitle, style = KType.footnote, color = c.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        if (value != null) Text(value, style = KType.subheadline, color = c.muted, maxLines = 1)
        Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, null, tint = c.muted)
    }
}

/** หัวข้อกลุ่ม + ปุ่มขวา (เช่น ดูทั้งหมด) */
@Composable
internal fun SectionHead(title: String, action: String? = null, onAction: (() -> Unit)? = null) {
    val c = K.colors
    Row(Modifier.fillMaxWidth().padding(start = 20.dp, end = 20.dp, top = 16.dp, bottom = 2.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(title, style = KType.headline, color = c.ink, modifier = Modifier.weight(1f))
        if (action != null && onAction != null) {
            Text(action, style = KType.subheadline.semibold(), color = c.brand, modifier = Modifier.clickable(onClick = onAction).padding(4.dp))
        }
    }
}

/** ตัวเลขใหญ่ + คำอธิบาย (การ์ดสรุป) */
@Composable
internal fun StatBox(value: String, label: String, modifier: Modifier = Modifier) {
    val c = K.colors
    Column(modifier.clip(RoundedCornerShape(12.dp)).background(c.fill).padding(horizontal = 10.dp, vertical = 10.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Text(value, style = KType.headline, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
        Text(label, style = KType.caption, color = c.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

/** ป้ายข้อความเล็ก ใช้บอกว่าหลังบ้านยังไม่เปิดเรื่องนี้ */
internal const val NOT_READY = "ยังเปิดใช้ไม่ได้ในตอนนี้ ลองใหม่ภายหลัง"

/** เดือนนี้และย้อนหลัง n-1 เดือน ("2026-12", "2026-11", …) ตามเวลาไทย */
internal fun recentMonths(n: Int = 6): List<String> {
    val cal = Calendar.getInstance(BKK)
    val f = SimpleDateFormat("yyyy-MM", Locale.US).apply { timeZone = BKK }
    return List(n) { i ->
        if (i > 0) cal.add(Calendar.MONTH, -1)
        f.format(cal.time)
    }
}

/** ป้ายสัปดาห์ของเดือน: "1–7", "8–14", … ตัวสุดท้ายจบที่วันสุดท้ายของเดือน */
internal fun weekLabels(month: String, count: Int? = null): List<String> {
    val last = runCatching {
        Calendar.getInstance(BKK).apply { time = SimpleDateFormat("yyyy-MM", Locale.US).apply { timeZone = BKK }.parse(month)!! }
            .getActualMaximum(Calendar.DAY_OF_MONTH)
    }.getOrDefault(31)
    return List(count ?: ((last + 6) / 7)) { i -> val a = i * 7 + 1; val b = minOf(a + 6, last); if (a == b) "$a" else "$a–$b" }
}

/** "12:00–13:00" จากชั่วโมง 12 */
internal fun hourRange(h: Int) = "%02d:00–%02d:00".format(h, (h + 1) % 24)

/**
 * สรุปการกินรายเดือน: GET /account/summary
 * ถ้าเซิร์ฟเวอร์ยังไม่มี คิดในเครื่องจาก /orders/history (นับเฉพาะออเดอร์ที่จ่ายแล้ว ไม่มีเมนูที่สั่งบ่อย)
 */
internal suspend fun loadSummary(month: String?): EatSummary {
    try {
        return Api.get<EatSummary>("/account/summary" + (month?.let { "?month=$it" } ?: ""))
    } catch (e: Exception) {
        if (!e.notReady) throw e
    }
    val h = Api.get<PaymentsHistory>("/orders/history" + (month?.let { "?month=$it" } ?: ""))
    val rows = h.orders.filter { it.status != "cancelled" && it.status != "rejected" && it.refundStatus != "done" }
    val spent = rows.sumOf { it.total }
    val cal = Calendar.getInstance(BKK)
    val weekSums = IntArray(5)
    val hours = IntArray(24)
    for (r in rows) {
        cal.timeInMillis = r.createdAt * 1000
        weekSums[((cal.get(Calendar.DAY_OF_MONTH) - 1) / 7).coerceAtMost(4)] += r.total
        hours[cal.get(Calendar.HOUR_OF_DAY)]++
    }
    return EatSummary(
        month = h.month,
        orders = rows.size,
        spent = spent,
        avg = if (rows.isEmpty()) 0 else spent / rows.size,
        weekly = weekSums.take(weekLabels(h.month).size),
        topShops = rows.groupBy { it.shopName }.map { (name, list) -> EatSummary.TopShop("", name, list.size, list.sumOf { it.total }) }
            .sortedByDescending { it.orders }.take(3),
        topMenu = null,
        usualHour = hours.indices.maxByOrNull { hours[it] }?.takeIf { hours[it] > 0 },
    )
}
