package com.kintaewnee.shop.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.kintaewnee.shop.App
import com.kintaewnee.shop.api.Api
import androidx.compose.ui.semantics.Role
import com.kintaewnee.shop.api.ShopOrder
import com.kintaewnee.shop.api.SlipRecheckResponse
import com.kintaewnee.shop.api.StaffResponse
import com.kintaewnee.shop.launchApp
import com.kintaewnee.shop.store.Toast
import com.kintaewnee.shop.ui.components.SecondaryButton
import com.kintaewnee.shop.ui.components.Sheet
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.ZoomImage
import com.kintaewnee.shop.ui.components.box
import com.kintaewnee.shop.ui.components.colors
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.W6
import com.kintaewnee.shop.ui.theme.W7
import com.kintaewnee.shop.ui.theme.b

/** สวิตช์ใหญ่ให้พนักงานเปิด/ปิดรับงานเอง · คู่กับ DutyViews.swift และ DutySwitch.tsx */
@Composable
fun DutyCard() {
    val store = App.store
    val on = store.onDuty
    val rider = store.role == com.kintaewnee.shop.api.Role.Delivery
    var busy by remember { mutableStateOf(false) }
    Row(
        Modifier.fillMaxWidth().heightIn(min = 76.dp).toggleable(on, enabled = !busy, role = Role.Switch) { v ->
            busy = true
            launchApp(onError = {
                busy = false
                Toast.show(it)
            }) {
                store.changeDuty(v)
                busy = false
            }
        }.box(K.colors.surface, 20.dp).padding(16.dp),
        Arrangement.spacedBy(14.dp), Alignment.CenterVertically,
    ) {
        Box(Modifier.size(12.dp).background(if (on) K.colors.ok else K.colors.muted, CircleShape))
        Column(Modifier.weight(1f)) {
            T(if (rider) (if (on) "เปิดรับงานอยู่" else "ปิดรับงานอยู่") else if (on) "เข้างานอยู่" else "เลิกงานแล้ว", b(18, W7))
            T(
                if (rider) (if (on) "ร้านมอบงานใหม่ให้คุณได้" else "ร้านมอบงานใหม่ไม่ได้ งานที่รับไว้ยังต้องส่งให้จบ") else if (on) "ออเดอร์ใหม่จะเด้งเตือน" else "ออเดอร์ใหม่จะไม่เด้งเตือน",
                b(14), K.colors.muted,
            )
        }
        Switch(on, null, enabled = !busy, colors = SwitchDefaults.colors(checkedThumbColor = Color.White, checkedTrackColor = K.colors.ok))
    }
}

/** "ออนไลน์ งานค้าง 2" · "ปิดรับงาน" */
val StaffResponse.Person.dutyText: String
    get() {
        val jobs = if (role == "delivery" && (activeJobs ?: 0) > 0) " งานค้าง $activeJobs" else ""
        return (if (onDuty != 0) "ออนไลน์" else if (role == "delivery") "ปิดรับงาน" else "เลิกงานแล้ว") + jobs
    }

/** ถามก่อนกดรับ: สลิปตรงไม่ได้แปลว่าเงินเข้า · ok = ธนาคารยืนยันแล้ว (สีเขียว ไม่ใช่คำเตือน) */
@Composable
fun MoneyAsk(text: String?, ok: Boolean = false) {
    if (text != null) T(text, b(14, W6), modifier = Modifier.fillMaxWidth().box(if (ok) K.colors.okBg else K.colors.warnBg, 12.dp).padding(horizontal = 12.dp, vertical = 9.dp))
}

/** ถามธนาคารอีกครั้ง และดูสลิปส่วนที่ขาด */
@Composable
fun SlipRecheck(o: ShopOrder) {
    var busy by remember { mutableStateOf(false) }
    var rest by remember { mutableStateOf(false) }
    if (o.status == "slip_review" && o.slipCheck?.canRecheck == true) SecondaryButton(if (busy) "กำลังถามธนาคาร…" else "ตรวจกับธนาคารอีกครั้ง", enabled = !busy) {
        busy = true
        launchApp(onError = {
            busy = false
            Toast.show(it)
        }) {
            val r: SlipRecheckResponse = Api.post("/shop/orders/${o.id}/recheck-slip")
            Toast.show(if (r.found) "ได้ผลจากธนาคารแล้ว" else "ธนาคารยังไม่พบรายการ ลองใหม่อีกครู่ หรือเช็กในแอปธนาคาร")
            App.store.resync()
            busy = false
        }
    }
    if (o.hasRestSlip) SecondaryButton("ดูสลิปส่วนที่ขาด") { rest = true }
    if (rest) Sheet({ rest = false }, "สลิปส่วนที่ขาด #${o.code}") { ZoomImage("/orders/${o.id}/rest-slip") }
}
