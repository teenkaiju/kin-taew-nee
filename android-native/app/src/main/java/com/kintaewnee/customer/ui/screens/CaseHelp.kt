package com.kintaewnee.customer.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowLeft
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.automirrored.filled.ReceiptLong
import androidx.compose.material.icons.filled.ChatBubbleOutline
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.Payments
import androidx.compose.material.icons.filled.PersonOutline
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material.icons.filled.Star
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.kintaewnee.customer.api.HelpTopic
import com.kintaewnee.customer.api.TeamCase
import com.kintaewnee.customer.ui.LocalNav
import com.kintaewnee.customer.ui.LocalTab
import com.kintaewnee.customer.ui.Routes
import com.kintaewnee.customer.ui.components.ConfirmDialog
import com.kintaewnee.customer.ui.components.Kind
import com.kintaewnee.customer.ui.components.PillButton
import com.kintaewnee.customer.ui.components.RowGroup
import com.kintaewnee.customer.ui.components.RowLine
import com.kintaewnee.customer.ui.components.TextLink
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType
import com.kintaewnee.customer.ui.theme.medium

// เมนูช่วยเหลือก่อนคุยกับทีมงาน และให้ดาวหลังปิดเคส (คู่กับ CaseHelp.tsx และ CaseHelp.swift)

private fun topicIcon(s: String): ImageVector = when (s) {
    "money" -> Icons.Filled.Payments
    "orders" -> Icons.AutoMirrored.Filled.ReceiptLong
    "clock" -> Icons.Filled.Schedule
    "account" -> Icons.Filled.PersonOutline
    else -> Icons.Filled.ChatBubbleOutline
}

@Composable
private fun HelpRow(title: String, icon: ImageVector? = null, sub: String? = null, end: ImageVector, onClick: () -> Unit) {
    val c = K.colors
    Row(
        Modifier.fillMaxWidth().clickable(role = Role.Button, onClick = onClick).heightIn(min = 52.dp).padding(horizontal = 16.dp, vertical = 8.dp),
        Arrangement.spacedBy(12.dp), Alignment.CenterVertically,
    ) {
        if (icon != null) Icon(icon, null, Modifier.size(22.dp), tint = c.muted)
        Column(Modifier.weight(1f)) {
            Text(title, style = if (icon == null) KType.body.medium() else KType.body, color = c.ink)
            if (sub != null) Text(sub, style = KType.footnote, color = c.muted)
        }
        Icon(end, null, Modifier.size(20.dp), tint = c.muted)
    }
}

/** เลือกเรื่อง → วิธีแก้ → แก้ได้แล้ว หรือคุยกับแอดมิน · "เรื่องอื่น" ไปหาแอดมินเลย */
@Composable
fun HelpMenu(topics: List<HelpTopic>, onAdmin: (String) -> Unit) {
    val c = K.colors
    val nav = LocalNav.current
    val toTab = LocalTab.current
    var picked by rememberSaveable { mutableStateOf<String?>(null) }
    var open by rememberSaveable { mutableStateOf<String?>(null) }
    var solved by rememberSaveable { mutableStateOf(false) }
    val topic = topics.firstOrNull { it.id == picked }

    /** ลิงก์ในคำตอบมีแค่หน้าออเดอร์กับหน้าบัญชี ซึ่งเป็นแท็บ */
    fun go(url: String) {
        nav.popBackStack(Routes.MAIN, false)
        toTab(if (url.startsWith("/account")) 4 else 2)
    }

    Column(Modifier.fillMaxWidth(), Arrangement.spacedBy(10.dp)) {
        if (topic == null) {
            Text(if (solved) "ดีเลย มีเรื่องอื่นอีกไหม" else "อยากให้ช่วยเรื่องอะไร", style = KType.headline, color = c.ink, modifier = Modifier.semantics { heading() })
            RowGroup {
                topics.forEachIndexed { i, t ->
                    if (i > 0) RowLine()
                    HelpRow(t.title, topicIcon(t.icon), if (t.answers.isEmpty()) "คุยกับแอดมินเลย" else null, Icons.AutoMirrored.Filled.KeyboardArrowRight) {
                        solved = false
                        if (t.answers.isEmpty()) onAdmin(t.id) else {
                            open = t.answers.singleOrNull()?.q
                            picked = t.id
                        }
                    }
                }
            }
        } else {
            Row(Modifier.clickable(role = Role.Button) { picked = null }.heightIn(min = 44.dp), verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.AutoMirrored.Filled.KeyboardArrowLeft, null, Modifier.size(20.dp), tint = c.muted)
                Text("เรื่องทั้งหมด", style = KType.body, color = c.muted)
            }
            Text(topic.title, style = KType.headline, color = c.ink, modifier = Modifier.semantics { heading() })
            RowGroup {
                topic.answers.forEachIndexed { i, a ->
                    if (i > 0) RowLine()
                    HelpRow(a.q, end = if (open == a.q) Icons.Filled.KeyboardArrowDown else Icons.AutoMirrored.Filled.KeyboardArrowRight) { open = if (open == a.q) null else a.q }
                    if (open == a.q) Column(Modifier.padding(start = 16.dp, end = 16.dp, bottom = 8.dp), Arrangement.spacedBy(8.dp)) {
                        a.steps.forEachIndexed { n, s -> Text("${n + 1}. $s", style = KType.body, color = c.ink) }
                        a.url?.let { url ->
                            Box(Modifier.clickable(role = Role.Button) { go(url) }.heightIn(min = 44.dp), Alignment.CenterStart) { Text(a.go ?: "เปิดหน้านี้", style = KType.headline, color = c.brand) }
                        }
                    }
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                PillButton("แก้ได้แล้ว", { picked = null; solved = true }, Modifier.weight(1f), Kind.Line, 48.dp, 16)
                PillButton("คุยกับแอดมิน", { onAdmin(topic.id) }, Modifier.weight(1f), Kind.Brand, 48.dp, 16)
            }
        }
    }
}

/** ให้ดาว 1–5 หลังปิดเคส (ภายใน 7 วัน ครั้งเดียวต่อเคส) */
@Composable
fun RateCase(k: TeamCase, busy: Boolean, send: (Int, String) -> Unit) {
    val c = K.colors
    var stars by remember(k.no) { mutableIntStateOf(0) }
    var note by remember(k.no) { mutableStateOf("") }
    val done = k.stars
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(c.surface).padding(16.dp), Arrangement.spacedBy(10.dp), Alignment.CenterHorizontally) {
        if (done == null) {
            Text("เคส #${k.no} ปิดแล้ว", style = KType.footnote, color = c.muted)
            Text("แอดมินช่วยได้ดีแค่ไหน", style = KType.headline, color = c.ink)
        }
        Row {
            for (i in 1..5) {
                val tint = if (i <= (done ?: stars)) Color(0xFFF59E0B) else c.muted.copy(alpha = 0.5f)
                Box(
                    Modifier.size(if (done == null) 48.dp else 26.dp).clickable(enabled = done == null, role = Role.Button) { stars = i }.semantics { contentDescription = "$i ดาว" },
                    Alignment.Center,
                ) { Icon(Icons.Filled.Star, null, Modifier.size(if (done == null) 34.dp else 24.dp), tint = tint) }
            }
        }
        if (done != null) Text("ให้ $done ดาวแล้ว ขอบคุณนะ", style = KType.footnote, color = c.muted)
        else if (stars > 0) {
            BasicTextField(
                value = note, onValueChange = { note = it.take(300) }, textStyle = KType.body.copy(color = c.ink), maxLines = 4, cursorBrush = SolidColor(c.brand),
                modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(c.fill).padding(14.dp).semantics { contentDescription = "ความเห็นถึงทีมงาน" },
                decorationBox = { inner ->
                    if (note.isEmpty()) Text("บอกเพิ่มได้ ไม่บังคับ", style = KType.body, color = c.muted)
                    inner()
                },
            )
            PillButton("ส่งคะแนน", { send(stars, note.trim()) }, height = 48.dp, size = 16, enabled = !busy)
        }
    }
}

/** เคสปิดแล้ว: แชทลบเอง หรือกดลบเองได้เลย */
@Composable
fun ClosedChatRow(deletesAt: Long, busy: Boolean, clear: () -> Unit) {
    val c = K.colors
    var asking by remember { mutableStateOf(false) }
    Row(Modifier.fillMaxWidth().padding(bottom = 8.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
        Text("เคสนี้ปิดแล้ว · แชทลบเองใน ${maxOf(1L, (deletesAt - System.currentTimeMillis() / 1000 + 3599) / 3600)} ชม.", style = KType.footnote, color = c.muted, modifier = Modifier.weight(1f))
        TextLink("ลบแชท", { asking = true }, color = c.bad, enabled = !busy)
    }
    if (asking) ConfirmDialog("ลบแชทนี้?", "ข้อความหายจากเครื่องของคุณทันที", "ลบแชท", onConfirm = clear, onDismiss = { asking = false })
}
