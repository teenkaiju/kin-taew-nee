package com.kintaewnee.customer.ui.screens

import androidx.compose.foundation.layout.Column
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import com.kintaewnee.customer.api.Api
import com.kintaewnee.customer.api.SavedRefundResponse
import com.kintaewnee.customer.ui.components.ConfirmDialog
import com.kintaewnee.customer.ui.components.ErrorBanner
import com.kintaewnee.customer.ui.components.ListButton
import com.kintaewnee.customer.ui.components.ListRow
import com.kintaewnee.customer.ui.components.ListSection
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType
import kotlinx.coroutines.launch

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
