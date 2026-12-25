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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Undo
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.LockOpen
import androidx.compose.material.icons.filled.PauseCircleOutline
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.unit.dp
import com.kintaewnee.shop.App
import com.kintaewnee.shop.api.MyShop
import com.kintaewnee.shop.launchApp
import com.kintaewnee.shop.ui.components.Ic
import com.kintaewnee.shop.ui.components.Look
import com.kintaewnee.shop.ui.components.PhoneButton
import com.kintaewnee.shop.ui.components.PhoneLine
import com.kintaewnee.shop.ui.components.PhoneSheet
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.colors
import com.kintaewnee.shop.ui.openWords
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.W5
import com.kintaewnee.shop.ui.theme.W6
import com.kintaewnee.shop.ui.theme.b

// สถานะร้าน: เขียว เปิดรับ · เหลือง ยุ่งอยู่ · แดง ปิดชั่วคราว · เทาเข้ม ปิดร้าน · คู่กับ StatusSheet ใน ios-shop/.../PhoneOrders.swift

fun statusWord(s: MyShop, now: Long): String = if (s.isPaused) "ปิดชั่วคราว" else if (!s.isOpen) "ปิดร้าน" else if (s.busy(now)) "ยุ่งอยู่" else "เปิดรับ"

@Composable
fun StatusDot(s: MyShop, now: Long) {
    val c = if (s.isPaused) Color(0xFFDC2626) else if (!s.isOpen) Color(0xFF52525B) else if (s.busy(now)) Color(0xFFF59E0B) else Color(0xFF16A34A)
    Box(Modifier.size(19.dp).background(c.copy(alpha = 0.2f), CircleShape), Alignment.Center) { Box(Modifier.size(13.dp).background(c, CircleShape)) }
}

/** แผ่นสถานะร้าน: เปิด · ปิดรับชั่วคราว · ปิดร้าน · โหมดยุ่ง (หน้าร้านเห็นเฉพาะโหมดยุ่ง) */
@Composable
fun StatusSheet(now: Long, onClose: () -> Unit) {
    val store = App.store
    val shop = store.shop ?: return
    PhoneSheet("สถานะร้าน", openWords(shop), onClose) { close ->
        val go: (suspend () -> Unit) -> Unit = { action -> close(); launchApp { action() } }
        Column(Modifier.padding(top = 10.dp)) {
            if (store.isOwner) {
                if (shop.isOpen) StatusRow(Icons.Filled.PauseCircleOutline, "ปิดรับออเดอร์ชั่วคราว", "ปิดจนกว่าคุณจะกดเปิดเอง ออเดอร์ที่รับไว้แล้วทำต่อได้") { go { store.setOpen("paused") } }
                else StatusRow(Icons.Filled.LockOpen, if (shop.isPaused) "เปิดรับออเดอร์" else "เปิดร้าน", if (shop.canOpen(now)) null else "ตอนนี้อยู่นอกเวลาที่ตั้งไว้", enabled = shop.canOpen(now)) { go { store.setOpen("open") } }
                if (shop.isOpen || shop.isPaused) {
                    PhoneLine()
                    StatusRow(Icons.Filled.Lock, "ปิดร้าน", if (shop.hours?.auto == true) "ปิดถึงหมดวัน แล้วเปิดเองตามเวลาที่ตั้งไว้" else "ปิดจนกว่าคุณจะกดเปิดร้าน", danger = true) { go { store.setOpen("closed") } }
                }
            }
            if (shop.busy(now)) {
                if (store.isOwner) PhoneLine()
                StatusRow(Icons.AutoMirrored.Filled.Undo, "กลับเป็นปกติ", "เลิกโหมดยุ่ง") { go { store.busy(mapOf("action" to "clear")) } }
            } else if (shop.isOpen) {
                Choices("ร้านยุ่ง บวกเวลารอให้ลูกค้าเห็น 1 ชม.", listOf(10, 20), "+") { m -> go { store.busy(mapOf("action" to "extra", "minutes" to m)) } }
                if (shop.acceptDelivery) Choices("พักร้านส่งชั่วคราว", listOf(15, 30), "พักส่ง ") { m -> go { store.busy(mapOf("action" to "pause_delivery", "minutes" to m)) } }
            }
        }
    }
}

@Composable
private fun StatusRow(icon: ImageVector, title: String, sub: String?, danger: Boolean = false, enabled: Boolean = true, onClick: () -> Unit) = Row(
    Modifier.fillMaxWidth().heightIn(min = 58.dp).alpha(if (enabled) 1f else 0.5f).tap(enabled, 0.99f, onClick = onClick).padding(vertical = 8.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically,
) {
    val ink = if (danger) K.colors.bad else K.colors.ink
    Ic(icon, 23.dp, ink)
    Column(Modifier.weight(1f)) {
        T(title, b(16, W5), ink)
        if (sub != null) T(sub, b(13), K.colors.muted)
    }
}

@Composable
private fun Choices(title: String, list: List<Int>, word: String, pick: (Int) -> Unit) {
    T(title, b(14, W6), K.colors.muted, Modifier.padding(top = 14.dp, bottom = 8.dp))
    Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp)) {
        list.forEach { m -> PhoneButton("$word$m นาที", Modifier.weight(1f), Look.Soft, height = 48.dp) { pick(m) } }
    }
}
