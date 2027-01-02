package com.kintaewnee.shop.ui.components

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.SheetValue
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.kintaewnee.shop.launchApp
import com.kintaewnee.shop.store.Toast
import com.kintaewnee.shop.ui.Motion
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.KType
import com.kintaewnee.shop.ui.theme.medium
import com.kintaewnee.shop.ui.theme.semibold
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/** ข้อความสั้นด้านบนจอ */
@Composable
fun ToastOverlay() {
    var last by remember { mutableStateOf("") }
    val message = Toast.message
    LaunchedEffect(message) { if (message != null) last = message }
    Box(Modifier.fillMaxWidth().statusBarsPadding().padding(horizontal = 20.dp, vertical = 6.dp), Alignment.Center) {
        AnimatedVisibility(message != null, enter = slideInVertically(Motion.toastIn()) { -it } + fadeIn(Motion.toastIn()), exit = slideOutVertically(Motion.move()) { -it } + fadeOut(Motion.move())) {
            Row(
                Modifier.semantics { liveRegion = LiveRegionMode.Polite }.clip(RoundedCornerShape(24.dp)).background(Color(0xFF1C1917)).padding(horizontal = 18.dp, vertical = 12.dp),
                Arrangement.spacedBy(14.dp), Alignment.CenterVertically,
            ) {
                T(message ?: last, KType.subheadline.medium(), Color.White, Modifier.weight(1f, fill = false), TextAlign.Center)
                if (Toast.undo != null) UndoButton()
            }
        }
    }
}

/** เลิกทำสิ่งที่เพิ่งกด */
@Composable
fun UndoButton() = Box(Modifier.heightIn(min = 32.dp).widthIn(min = 52.dp).tap { Toast.runUndo() }, Alignment.Center) { T("เลิกทำ", KType.subheadline.semibold(), Color(0xFFFDBA74), maxLines = 1) }

private class SheetGate {
    var locked = false
    var closing = false
    val check: (SheetValue) -> Boolean = { closing || !locked }
}

/** แผ่นเลื่อนขึ้นจากล่าง · close() = เลื่อนลงก่อนแล้วค่อยเรียก onDismiss */
@Composable
fun Sheet(
    onDismiss: () -> Unit, title: String? = null, locked: Boolean = false, footer: (@Composable ColumnScope.(close: () -> Unit) -> Unit)? = null,
    content: @Composable ColumnScope.(close: () -> Unit) -> Unit,
) {
    // กำลังบันทึก = ปัดปิดไม่ได้ (ฟังก์ชันต้องเป็นตัวเดิมตลอด ไม่งั้นแผ่นเริ่มเลื่อนขึ้นใหม่)
    val gate = remember { SheetGate() }
    gate.locked = locked
    val state = rememberModalBottomSheetState(skipPartiallyExpanded = true, confirmValueChange = gate.check)
    val scope = rememberCoroutineScope()
    val close: () -> Unit = {
        gate.closing = true
        scope.launch { state.hide() }.invokeOnCompletion { onDismiss() }
    }
    // เนื้อหาโหลดเสร็จระหว่างที่แผ่นกำลังเลื่อนขึ้น: แผ่นหยุดที่ความสูงเดิม ท้ายแผ่นตกจอ จึงเลื่อนให้พอดีอีกครั้ง
    var tall by remember { mutableIntStateOf(0) }
    LaunchedEffect(tall) {
        if (tall == 0) return@LaunchedEffect
        delay(450)
        // ดูจากแผ่นหยุดนิ่งแล้วหรือยัง ไม่ดู currentValue: เนื้อหาสูงขึ้นมากตอนเปิด แผ่นที่ค้างอยู่ต่ำจะยังนับว่าไม่ได้เปิด
        val at = state.requireOffset()
        delay(60)
        if (!gate.closing && state.requireOffset() == at) state.expand()
    }
    ModalBottomSheet(onDismiss, Modifier.statusBarsPadding(), state, containerColor = K.colors.bgSoft, contentColor = K.colors.ink) {
        if (title != null) Row(Modifier.fillMaxWidth().padding(start = 20.dp, end = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            T(title, KType.title3, modifier = Modifier.weight(1f), maxLines = 1)
            IconBtn(Icons.Filled.Close, "ปิด", enabled = !locked, onClick = close)
        }
        Column(Modifier.onSizeChanged { tall = it.height }.imePadding().navigationBarsPadding()) {
            Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()).padding(horizontal = 20.dp).padding(top = 6.dp, bottom = 16.dp), Arrangement.spacedBy(14.dp)) { content(close) }
            if (footer != null) Column(Modifier.background(K.colors.surface).padding(16.dp), Arrangement.spacedBy(8.dp)) { footer(close) }
        }
    }
}

/** แผ่นถามก่อนทำ */
@Composable
fun AskSheet(
    title: String, message: String, ok: String, onDismiss: () -> Unit, cancel: String = "ยกเลิก", danger: Boolean = true, enabled: Boolean = true,
    action: suspend () -> Boolean, content: @Composable ColumnScope.() -> Unit = {},
) {
    var busy by remember { mutableStateOf(false) }
    Sheet(onDismiss, locked = busy) { close ->
        T(title, KType.title3)
        T(message, KType.subheadline, K.colors.muted)
        content()
        PrimaryButton(if (busy) "กำลังบันทึก…" else ok, enabled = enabled && !busy, danger = danger) {
            busy = true
            launchApp(onError = { busy = false; Toast.show(it) }) {
                val done = action()
                busy = false
                if (done) close()
            }
        }
        SecondaryButton(cancel, enabled = !busy, onClick = close)
    }
}

/** กล่องถามสั้น ๆ: ใช้คู่กับ var ask by remember { mutableStateOf<Ask?>(null) } */
class Ask(val title: String, val message: String? = null, val ok: String, val danger: Boolean = true, val cancel: String = "ยกเลิก", val action: () -> Unit)

@Composable
fun AskDialog(ask: Ask?, onClose: () -> Unit) {
    if (ask == null) return
    AlertDialog(
        onDismissRequest = onClose,
        confirmButton = { TextBtn(ask.ok, color = if (ask.danger) K.colors.bad else K.colors.brandDark) { onClose(); ask.action() } },
        dismissButton = { TextBtn(ask.cancel, color = K.colors.ink, onClick = onClose) },
        title = { T(ask.title, KType.title3) },
        text = ask.message?.let { m -> { T(m, KType.subheadline, K.colors.muted) } },
        containerColor = K.colors.surface, shape = RoundedCornerShape(20.dp),
    )
}

/** เมนูรายการให้เลือก */
class Item(val title: String, val on: Boolean = false, val danger: Boolean = false, val action: () -> Unit)

@Composable
fun PopMenu(open: Boolean, onClose: () -> Unit, items: List<Item>) = DropdownMenu(open, onClose, containerColor = K.colors.surface) {
    items.forEach { i ->
        DropdownMenuItem(
            { T((if (i.on) "✓ " else "") + i.title, KType.subheadline, if (i.danger) K.colors.bad else K.colors.ink) },
            onClick = { onClose(); i.action() },
        )
    }
}

/** ปุ่มเปิดรายการให้เลือก 1 อย่าง */
@Composable
fun PickButton(value: String, items: List<Item>, modifier: Modifier = Modifier, label: String? = null) {
    var open by remember { mutableStateOf(false) }
    Box(modifier) {
        SecondaryButton("$value  ▾", full = false, height = 40.dp, modifier = Modifier.semantics { if (label != null) stateDescription = label }) { open = true }
        PopMenu(open, { open = false }, items)
    }
}
