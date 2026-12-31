package com.kintaewnee.shop.ui.screens

import android.os.SystemClock
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Undo
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.kintaewnee.shop.store.UndoStep
import com.kintaewnee.shop.ui.Motion
import com.kintaewnee.shop.ui.components.Ic
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.KType
import com.kintaewnee.shop.ui.theme.W6
import com.kintaewnee.shop.ui.theme.W7
import com.kintaewnee.shop.ui.theme.b
import kotlinx.coroutines.delay

// แถบ "แจ้งลูกค้าในอีก N วินาที" กับปุ่มย้อนกลับ (docs/CHAT-UI.md ข้อ 13) · คู่กับ UndoBar ใน UndoStep.swift และ UndoBar.tsx

private val Ink = Color(0xFF1C1917)

@Composable
private fun UndoBar(list: List<UndoStep.Held>, modifier: Modifier = Modifier) {
    val last = list.lastOrNull() ?: return
    var now by remember { mutableLongStateOf(SystemClock.elapsedRealtime()) }
    // เปิดรายการทีละออเดอร์
    var each by remember { mutableStateOf(false) }
    // เดินทีละวินาที: โปรแกรมอ่านจอและตัวทดสอบต้องมีจังหวะที่จอนิ่ง
    LaunchedEffect(last.id) {
        while (true) {
            now = SystemClock.elapsedRealtime()
            delay(1000)
        }
    }
    val left = (last.ends - now).coerceIn(0, 10_000)
    Column(
        modifier.widthIn(max = 460.dp).fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(Ink).padding(start = 16.dp, end = 10.dp, top = 12.dp, bottom = 12.dp),
        Arrangement.spacedBy(8.dp),
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f).semantics(mergeDescendants = true) {}, Arrangement.spacedBy(2.dp)) {
                T(if (list.size > 1) "${list.size} ออเดอร์" else "#${last.code} ${last.done}", b(15, W7), Color.White)
                T("แจ้งลูกค้าในอีก ${(left + 999) / 1000} วินาที", b(13), Color(0xFFD6D3D1))
                Box(Modifier.padding(top = 4.dp).fillMaxWidth().height(4.dp).clip(CircleShape).background(Color(0xFF57534E)).drawBehind {
                    drawRoundRect(Color(0xFFFDBA74), size = Size(size.width * left / 10_000f, size.height), cornerRadius = CornerRadius(size.height / 2))
                })
            }
            Back(if (list.size > 1) "ย้อนทั้งหมด" else "ย้อนกลับ", main = true) { UndoStep.undo(list) }
        }
        if (list.size > 1) {
            Box(Modifier.heightIn(min = 44.dp).tap { each = !each }, Alignment.CenterStart) { T(if (each) "ซ่อนรายการ" else "เลือกทีละออเดอร์", b(14, W6), Color.White) }
            if (each) Column(Modifier.heightIn(max = 180.dp).verticalScroll(rememberScrollState()), Arrangement.spacedBy(6.dp)) {
                list.forEach { h ->
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        T("#${h.code} ${h.done}", b(14), Color.White, Modifier.weight(1f))
                        Back("ย้อนกลับ #${h.code}", main = false) { UndoStep.undo(listOf(h)) }
                    }
                }
            }
        }
    }
}

@Composable
private fun Back(title: String, main: Boolean, onClick: () -> Unit) {
    val ink = if (main) Ink else Color.White
    Row(
        Modifier.tap(onClick = onClick).clip(RoundedCornerShape(14.dp)).background(if (main) Color.White else Color(0xFF44403C)).heightIn(min = if (main) 46.dp else 44.dp).padding(horizontal = 14.dp),
        Arrangement.spacedBy(6.dp), Alignment.CenterVertically,
    ) {
        Ic(Icons.AutoMirrored.Filled.Undo, 18.dp, ink)
        T(title, b(15, W7), ink, maxLines = 1)
    }
}

/** จำแถบสุดท้ายไว้ระหว่างค่อย ๆ หายไป */
@Composable
private fun Fading(on: Boolean, modifier: Modifier = Modifier, content: @Composable (List<UndoStep.Held>) -> Unit) {
    var last by remember { mutableStateOf(UndoStep.held) }
    val list = UndoStep.held
    LaunchedEffect(list) { if (list.isNotEmpty()) last = list }
    AnimatedVisibility(on, modifier, enter = fadeIn(Motion.move()), exit = fadeOut(Motion.quick())) { content(list.ifEmpty { last }) }
}

/** ลอยเหนือแถบล่างทุกหน้าของร้าน และแผ่น "ย้อนไม่ทัน" */
@Composable
fun BoxScope.UndoPlace(wide: Boolean) {
    Fading(UndoStep.floating, Modifier.align(Alignment.BottomCenter)) {
        Box(Modifier.navigationBarsPadding().imePadding().padding(start = 12.dp, end = 12.dp, bottom = if (wide) 20.dp else 66.dp)) { UndoBar(it, Modifier.shadow(12.dp, RoundedCornerShape(18.dp))) }
    }
    UndoStep.late?.let { h ->
        ChatAskSheet("แจ้งลูกค้าไปแล้ว", "ส่งข้อความบอกลูกค้าของ #${h.code} ได้", "ส่ง “${h.sorry}”", "ปิด", stack = true, calm = true, onClose = { UndoStep.late = null }) { UndoStep.tell(h) }
    }
}

/** ในห้องแชท: แถบเดียวกันอยู่เหนือช่องพิมพ์ · ย้อนแล้วมีบรรทัดบอกว่ายังไม่ได้แจ้งลูกค้า */
@Composable
fun UndoInRoom(order: String) {
    DisposableEffect(Unit) {
        UndoStep.rooms++
        onDispose { UndoStep.rooms-- }
    }
    if (UndoStep.held.isNotEmpty()) UndoBar(UndoStep.held, Modifier.padding(horizontal = 12.dp))
    else if (UndoStep.undone == order) Row(Modifier.padding(horizontal = 16.dp).semantics(mergeDescendants = true) {}, Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
        Ic(Icons.AutoMirrored.Filled.Undo, 16.dp, K.colors.muted)
        T("ย้อนกลับแล้ว ยังไม่ได้แจ้งลูกค้า · เห็นแค่ร้าน", KType.footnote, K.colors.muted)
    }
}
