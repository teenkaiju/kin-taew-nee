package com.kintaewnee.shop.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.MoreHoriz
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kintaewnee.shop.api.Api
import com.kintaewnee.shop.api.StaffResponse
import com.kintaewnee.shop.ui.BKK
import com.kintaewnee.shop.ui.components.ActButton
import com.kintaewnee.shop.ui.components.Ask
import com.kintaewnee.shop.ui.components.AskDialog
import com.kintaewnee.shop.ui.components.CopyButton
import com.kintaewnee.shop.ui.components.ErrorBanner
import com.kintaewnee.shop.ui.components.Ic
import com.kintaewnee.shop.ui.components.IconBtn
import com.kintaewnee.shop.ui.components.Initial
import com.kintaewnee.shop.ui.components.Item
import com.kintaewnee.shop.ui.components.LoadingOrError
import com.kintaewnee.shop.ui.components.Look
import com.kintaewnee.shop.ui.components.PhoneCard
import com.kintaewnee.shop.ui.components.PhoneGroup
import com.kintaewnee.shop.ui.components.PhoneLine
import com.kintaewnee.shop.ui.components.PhonePage
import com.kintaewnee.shop.ui.components.PhoneSegs
import com.kintaewnee.shop.ui.components.Pill
import com.kintaewnee.shop.ui.components.PopMenu
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.Tone
import com.kintaewnee.shop.ui.components.colors
import com.kintaewnee.shop.ui.components.rememberLoader
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.W5
import com.kintaewnee.shop.ui.theme.W7
import com.kintaewnee.shop.ui.theme.b

private fun roleName(r: String) = if (r == "front") "หน้าร้าน/ครัว" else "พนักงานส่ง"

/** ทำอะไรได้ · หน้าร้าน/ครัว · พนักงานส่ง (ตรงกับสิทธิ์ในเซิร์ฟเวอร์) */
private val roleCan = mapOf(
    "front" to (listOf("ออเดอร์ และตรวจสลิป", "แชทกับลูกค้า", "กดของหมด และออกคิวหน้าร้าน") to "ไม่เห็นยอดขาย เงิน และแก้เมนูไม่ได้"),
    "delivery" to (listOf("งานที่ร้านมอบให้ และแผนที่", "แชทของออเดอร์นั้น", "กดออกไปส่ง และส่งถึงแล้ว") to "ไม่เห็นเมนู เงิน เบอร์ลูกค้า และออเดอร์ของคนอื่น"),
)

/** พนักงานบนมือถือ: รายชื่อ รหัสเชิญ และสิทธิ์ของตำแหน่งที่เลือก · แบบ: MS-Staff · คู่กับ ios/shop/.../PhoneStaff.swift */
@Composable
fun PhoneStaff() {
    val staff = rememberLoader<StaffResponse>("/shop/staff")
    var role by rememberSaveable { mutableStateOf("front") }
    var ask by remember { mutableStateOf<Ask?>(null) }
    val run: (String, String, Map<String, Any?>) -> Unit = { method, path, body -> staff.go { Api.run(method, path, body) } }
    PhonePage("พนักงาน", refresh = { staff.load() }) {
        val d = staff.data ?: return@PhonePage LoadingOrError(staff.error) { staff.load() }
        ErrorBanner(staff.error)
        PhoneGroup {
            PersonLine(d.owner.name, "คุณ", "เจ้าของ", Tone.Dark, K.colors.ink)
            d.staff.forEach { p ->
                key(p.id) {
                    PhoneLine()
                    var open by remember { mutableStateOf(false) }
                    val name = p.name ?: "ผู้ใช้"
                    val jobs = p.activeJobs ?: 0
                    val other = if (p.role == "front") "delivery" else "front"
                    Box {
                        PersonLine(
                            name, if (p.role == "front") "ออเดอร์ แชท ของหมด" else if (jobs > 0) "งานค้าง $jobs" else "ไม่มีงานค้าง", roleName(p.role), if (p.role == "front") Tone.Brand else Tone.Ok, K.colors.shop,
                            Modifier.tap(scale = 0.99f, label = "จัดการ $name") { open = true },
                        )
                        PopMenu(open, { open = false }, listOf(
                            Item("เปลี่ยนเป็น${roleName(other)}") {
                                val change = { run("PATCH", "/shop/staff/${p.id}", mapOf("role" to other)) }
                                if (jobs > 0 && p.role == "delivery") ask = Ask("เปลี่ยนสิทธิ์ของ $name?", "มีงานส่งค้างอยู่ $jobs งาน เปลี่ยนแล้วงานจะกลับมาที่ร้าน", "เปลี่ยนสิทธิ์", danger = false, action = change) else change()
                            },
                            Item("เอาออกจากร้าน", danger = true) { ask = Ask("เอา $name ออกจากร้าน?", p.email, "เอาออก") { run("POST", "/shop/staff/${p.id}/remove", emptyMap()) } },
                        ))
                    }
                }
            }
        }
        PhoneCard(spacing = 12.dp) {
            T("เชิญคนใหม่", b(17, W7), modifier = Modifier.semantics { heading() })
            PhoneSegs(listOf("front" to roleName("front"), "delivery" to roleName("delivery")), role) { role = it }
            val i = d.invites.firstOrNull { it.role == role }
            if (i != null) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        T("รหัสเชิญ${roleName(role)}", b(14, W5), K.colors.muted)
                        T(i.code, b(30, W7).copy(letterSpacing = 2.sp), maxLines = 1)
                    }
                    CopyButton(i.code)
                }
                var open by remember { mutableStateOf(false) }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    T("ใช้ได้ครั้งเดียว ถึง ${BKK.dayTime(i.expiresAt)}", b(13), K.colors.muted, Modifier.weight(1f))
                    Box {
                        IconBtn(Icons.Filled.MoreHoriz, "จัดการรหัสเชิญ") { open = true }
                        PopMenu(open, { open = false }, listOf(
                            Item("สร้างรหัสใหม่") { run("POST", "/shop/staff/invites", mapOf("role" to role)) },
                            Item("ยกเลิกรหัส", danger = true) { run("POST", "/shop/staff/invites/${i.code}/revoke", emptyMap()) },
                        ))
                    }
                }
            } else {
                ActButton("สร้างรหัสเชิญ", look = Look.Dark, height = 50.dp, radius = 25.dp) { staff.run { Api.run("POST", "/shop/staff/invites", mapOf("role" to role)) } }
                T("ใช้ได้ครั้งเดียว ภายใน ${d.inviteHours ?: 48} ชม.", b(13), K.colors.muted)
            }
            T("พนักงานเปิดแอปนี้ เลือกเข้าร่วมร้าน แล้วใส่รหัส", b(13), K.colors.muted)
        }
        val (can, cannot) = roleCan.getValue(role)
        PhoneCard(spacing = 12.dp) {
            T("${roleName(role)}เห็น", b(17, W7), modifier = Modifier.semantics { heading() })
            can.forEach { t ->
                Row(Modifier.semantics(mergeDescendants = true) {}, Arrangement.spacedBy(11.dp), Alignment.CenterVertically) {
                    Box(Modifier.size(28.dp).background(K.colors.okBg, CircleShape), Alignment.Center) { Ic(Icons.Filled.Check, 17.dp, K.colors.ok) }
                    T(t, b(15, W5))
                }
            }
            T(cannot, b(14), K.colors.muted)
        }
    }
    AskDialog(ask) { ask = null }
}

@Composable
private fun PersonLine(name: String, sub: String, tag: String, tone: Tone, color: Color, modifier: Modifier = Modifier) = Row(
    modifier.fillMaxWidth().heightIn(min = 71.dp).semantics(mergeDescendants = true) {}, Arrangement.spacedBy(12.dp), Alignment.CenterVertically,
) {
    Initial(name, 46.dp, color)
    Column(Modifier.weight(1f)) {
        T(name, b(16, W7), maxLines = 1)
        T(sub, b(14), K.colors.muted, maxLines = 1)
    }
    Pill(tag, tone)
}
