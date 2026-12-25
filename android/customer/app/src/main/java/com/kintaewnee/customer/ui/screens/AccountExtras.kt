package com.kintaewnee.customer.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ReceiptLong
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.kintaewnee.customer.api.Api
import com.kintaewnee.customer.api.PaymentsHistory
import com.kintaewnee.customer.api.SavedRefundResponse
import com.kintaewnee.customer.ui.LocalNav
import com.kintaewnee.customer.ui.Routes
import com.kintaewnee.customer.ui.baht
import com.kintaewnee.customer.ui.components.Chip
import com.kintaewnee.customer.ui.components.ConfirmDialog
import com.kintaewnee.customer.ui.components.EmptyState
import com.kintaewnee.customer.ui.components.ErrorBanner
import com.kintaewnee.customer.ui.components.ListButton
import com.kintaewnee.customer.ui.components.ListRow
import com.kintaewnee.customer.ui.components.ListSection
import com.kintaewnee.customer.ui.components.Loading
import com.kintaewnee.customer.ui.components.Tag
import com.kintaewnee.customer.ui.components.TopBar
import com.kintaewnee.customer.ui.components.backAction
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType
import com.kintaewnee.customer.ui.theme.semibold
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

private val TH = Locale("th", "TH")

private fun monthName(m: String, short: Boolean = false): String {
    val d = runCatching { SimpleDateFormat("yyyy-MM", Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC") }.parse(m) }.getOrNull() ?: return m
    return SimpleDateFormat(if (short) "MMM yy" else "MMMM yyyy", TH).apply { timeZone = TimeZone.getTimeZone("UTC") }.format(d)
}

private fun payTag(o: PaymentsHistory.Row): String = when {
    o.refundStatus == "done" -> "คืนเงินแล้ว"
    o.refundStatus != null -> "กำลังคืนเงิน"
    o.status == "rejected" || o.status == "cancelled" -> "ยกเลิก"
    o.status == "completed" -> "สำเร็จ"
    o.paidAt == null -> "รอร้านยืนยัน"
    else -> "กำลังทำ"
}

/** ประวัติการจ่ายรายเดือน (เหมือน PaymentsPage บนเว็บ) · แตะดูใบเสร็จ */
@Composable
fun PaymentsScreen() {
    val c = K.colors
    val nav = LocalNav.current
    var month by remember { mutableStateOf<String?>(null) }
    var d by remember { mutableStateOf<PaymentsHistory?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(month) {
        d = null
        try { d = Api.get<PaymentsHistory>("/orders/history" + (month?.let { "?month=$it" } ?: "")); error = null } catch (e: Exception) { error = e.message }
    }
    Column(Modifier.fillMaxSize().background(c.bgSoft)) {
        TopBar("ประวัติการจ่าย", onBack = backAction())
        Column(Modifier.verticalScroll(rememberScrollState()).padding(vertical = 8.dp)) {
            ErrorBanner(error, Modifier.padding(16.dp))
            val h = d
            if (h == null) { if (error == null) Loading(); return@Column }
            ListSection {
                ListRow(divider = false) {
                    Column(Modifier.weight(1f)) {
                        Text(monthName(h.month), style = KType.subheadline, color = c.muted)
                        Text(
                            "${h.orders.size} ออเดอร์" + if (h.refunded > 0) " · คืนเงินแล้ว ${baht(h.refunded)}" else "",
                            style = KType.footnote, color = c.muted,
                        )
                    }
                    Text(baht(h.spent), style = KType.title2, color = c.ink)
                }
            }
            val months = if (h.month in h.months) h.months else listOf(h.month) + h.months
            if (months.size > 1) LazyRow(contentPadding = PaddingValues(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                items(months.size) { i -> Chip(monthName(months[i], true), months[i] == h.month) { month = months[i] } }
            }
            if (h.orders.isEmpty()) EmptyState("ยังไม่มีการจ่ายเดือนนี้", "นับเฉพาะออเดอร์ที่จ่ายแล้ว", Icons.AutoMirrored.Outlined.ReceiptLong)
            else ListSection(footer = "แตะรายการเพื่อดูใบเสร็จ · นับเฉพาะออเดอร์ที่จ่ายแล้ว") {
                h.orders.forEachIndexed { i, o ->
                    ListRow(onClick = { nav.navigate(if (o.paidAt != null) Routes.receipt(o.id) else Routes.order(o.id)) }, divider = i < h.orders.lastIndex) {
                        Column(Modifier.weight(1f)) {
                            Text(o.shopName, style = KType.body, color = c.ink)
                            Text("${SimpleDateFormat("d MMM", TH).format(Date(o.createdAt * 1000))} · #${o.code}", style = KType.footnote, color = c.muted)
                        }
                        Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text(baht(o.total), style = KType.body.semibold(), color = c.ink)
                            Tag(payTag(o))
                        }
                    }
                }
            }
        }
    }
}

/** บัญชีรับเงินคืนที่บันทึกไว้ (แสดงแบบปิดบางส่วน) · ลบได้ */
@Composable
fun SavedRefundAccountSection() {
    val c = K.colors
    val scope = rememberCoroutineScope()
    var saved by remember { mutableStateOf<com.kintaewnee.customer.api.SavedRefundAccount?>(null) }
    var ask by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(Unit) { saved = runCatching { Api.get<SavedRefundResponse>("/account/refund-account").saved }.getOrNull() }
    val s = saved ?: return
    ListSection("บัญชีรับเงินคืน", footer = "ใช้ตอนร้านต้องโอนเงินคืน กรอกครั้งเดียวไม่ต้องกรอกใหม่") {
        ListRow {
            Column(Modifier.weight(1f)) {
                Text(if (s.channel == "promptpay") "พร้อมเพย์ ${s.accountHint.orEmpty()}" else "${s.bank.orEmpty()} ${s.accountHint.orEmpty()}", style = KType.body, color = c.ink)
                Text(s.accountName, style = KType.footnote, color = c.muted)
            }
        }
        ListButton("ลบบัญชีรับเงินคืน", { ask = true }, danger = true, divider = error != null)
        if (error != null) ListRow(divider = false) { ErrorBanner(error) }
    }
    if (ask) ConfirmDialog(
        "ลบบัญชีรับเงินคืน?", "ครั้งหน้าที่ต้องรับเงินคืนจะต้องกรอกใหม่", "ลบ",
        onConfirm = { scope.launch { try { Api.delete("/account/refund-account"); saved = null } catch (e: Exception) { error = e.message } } },
        onDismiss = { ask = false },
    )
}
