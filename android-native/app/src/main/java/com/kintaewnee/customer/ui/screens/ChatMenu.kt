package com.kintaewnee.customer.ui.screens

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.provider.Settings
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.awaitLongPressOrCancellation
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.DirectionsWalk
import androidx.compose.material.icons.automirrored.outlined.Reply
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.Flag
import androidx.compose.material.icons.outlined.Image
import androidx.compose.material.icons.outlined.LocationOn
import androidx.compose.material.icons.outlined.QrCode2
import androidx.compose.material.icons.outlined.ShoppingBag
import androidx.compose.material.icons.outlined.SwapHoriz
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.onLongClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.kintaewnee.customer.api.ChatQuote
import com.kintaewnee.customer.store.Outbox
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType
import com.kintaewnee.customer.ui.theme.semibold
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

// ตอบกลับ คัดลอก และยกเลิกข้อความ ใช้ทุกห้องแชท (docs/CHAT-UI.md ข้อ 8) · คู่กับ ChatMenu.swift, ChatReply.tsx และ MessageMenu.tsx
// ไฟล์นี้เหมือนกันทั้งแอปลูกค้าและแอปร้าน

/** สถานะของเมนูข้อความในห้องที่เปิดอยู่ */
@Stable
class ChatActions {
    /** กำลังตอบข้อความไหน */
    var reply by mutableStateOf<ChatQuote?>(null)
    /** กำลังถามว่าจะยกเลิกข้อความไหน */
    var asking by mutableStateOf<ChatQuote?>(null)
    /** แตะข้อความเดิม: เลื่อนไปที่ข้อความนี้ */
    var jump by mutableStateOf<String?>(null)
    /** เน้นข้อความที่เพิ่งเลื่อนไปถึง */
    var hit by mutableStateOf<String?>(null)

    /** กำลังจะส่งข้อความ: รหัสที่ตอบ (ถ้ามี) แล้วปิดแถบ */
    fun take(): String? = reply?.id.also { reply = null }
}

/** รายการในเมนูกดค้างของข้อความ */
class MessageMenu(
    val actions: ChatActions,
    val quote: ChatQuote,
    /** ห้องยังส่งข้อความได้ */
    val open: Boolean = true,
    val extra: List<Extra> = emptyList(),
    val copy: String? = null,
    /** ยกเลิกข้อความนี้ได้ถึงเวลานี้ · null = ไม่ได้ */
    private val unsendUntil: Long? = null,
) {
    class Extra(val title: String, val icon: ImageVector, val run: () -> Unit)

    val canUnsend: Boolean get() = (unsendUntil ?: 0) > System.currentTimeMillis() / 1000
    val empty: Boolean get() = !open && extra.isEmpty() && copy == null && !canUnsend
}

private fun Context.copy(text: String) = (getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("ข้อความ", text))

/** กดค้าง: ใช้ได้แม้ข้างในเป็นการ์ดที่แตะได้ (ปล่อยนิ้วแล้วการ์ดไม่เปิด) */
@Composable
private fun Modifier.held(onHold: () -> Unit): Modifier {
    val haptic = LocalHapticFeedback.current
    val run by rememberUpdatedState(onHold)
    return semantics { onLongClick("ตัวเลือกข้อความ") { run(); true } }.pointerInput(Unit) {
        awaitEachGesture {
            val down = awaitFirstDown(requireUnconsumed = false)
            if (awaitLongPressOrCancellation(down.id) == null) return@awaitEachGesture
            haptic.performHapticFeedback(HapticFeedbackType.LongPress)
            run()
            do {
                val e = awaitPointerEvent(PointerEventPass.Initial)
                e.changes.forEach { it.consume() }
            } while (e.changes.any { it.pressed })
        }
    }
}

/** ตัวข้อความที่กดค้างแล้วขึ้นเมนู · menu = null คือไม่มีเมนู · hit = เพิ่งเลื่อนมาถึงข้อความนี้ */
@Composable
fun Held(menu: MessageMenu?, hit: Boolean = false, content: @Composable () -> Unit) {
    var on by remember { mutableStateOf(false) }
    Box(Modifier.hitGlow(hit).then(if (menu != null) Modifier.held { on = !menu.empty } else Modifier)) {
        content()
        if (menu != null) MessageItems(menu, on) { on = false }
    }
}

/** เมนูลอยข้างข้อความ */
@Composable
fun MessageItems(menu: MessageMenu, on: Boolean, close: () -> Unit) {
    val ctx = LocalContext.current
    DropdownMenu(on, close, containerColor = K.colors.surface) {
        if (menu.open) MenuLine("ตอบกลับ", Icons.AutoMirrored.Outlined.Reply) { close(); menu.actions.reply = menu.quote }
        menu.extra.forEach { x -> MenuLine(x.title, x.icon) { close(); x.run() } }
        menu.copy?.let { MenuLine("คัดลอก", Icons.Outlined.ContentCopy) { close(); ctx.copy(it) } }
        if (menu.canUnsend) MenuLine("ยกเลิกข้อความ", Icons.Outlined.Delete, K.colors.bad) { close(); menu.actions.asking = menu.quote }
    }
}

@Composable
private fun MenuLine(title: String, icon: ImageVector, color: Color = K.colors.ink, onClick: () -> Unit) =
    DropdownMenuItem({ Text(title, style = KType.body, color = color) }, onClick, leadingIcon = { Icon(icon, null, Modifier.size(20.dp), color) })

/** ข้อความที่ยังไม่ถึงเซิร์ฟเวอร์: เอาออกจากคิวได้เลย */
@Composable
fun HeldPending(item: Outbox.Item, content: @Composable () -> Unit) {
    var on by remember { mutableStateOf(false) }
    val ctx = LocalContext.current
    Box(Modifier.held { on = item.sticker == null || item.state != Outbox.State.Sent }) {
        content()
        DropdownMenu(on, { on = false }, containerColor = K.colors.surface) {
            if (item.sticker == null) MenuLine("คัดลอก", Icons.Outlined.ContentCopy) { on = false; ctx.copy(item.body) }
            if (item.state != Outbox.State.Sent) MenuLine("ยกเลิกข้อความ", Icons.Outlined.Delete, K.colors.bad) { on = false; Outbox.drop(item.id) }
        }
    }
}

/** สติกเกอร์ที่แอปรุ่นนี้รู้จัก */
private val ChatQuote.known: Sticker? get() = if (gone == null) Sticker.of(sticker) else null

private fun ChatQuote.icon(): ImageVector? = if (gone != null) null else when (kind) {
    "image" -> Icons.Outlined.Image
    "extra", "charge" -> Icons.Outlined.QrCode2
    "order" -> Icons.Outlined.ShoppingBag
    "pickup" -> Icons.Outlined.LocationOn
    "arrived" -> Icons.AutoMirrored.Outlined.DirectionsWalk
    "swap" -> Icons.Outlined.SwapHoriz
    "problem" -> Icons.Outlined.Flag
    else -> null
}

/** ข้อความเดิม 1 บรรทัดในกล่องข้อความ · tint = สีตัวหนังสือของกล่อง (null = กล่องของอีกฝั่ง) */
@Composable
fun QuoteBox(quote: ChatQuote, who: String, tint: Color?, actions: ChatActions) {
    val c = K.colors
    val go = quote.gone == null
    val shape = RoundedCornerShape(10.dp)
    Row(
        Modifier.clip(shape).background(tint?.copy(alpha = 0.16f) ?: c.fill).clickable(go) { actions.jump = quote.id }
            .clearAndSetSemantics {
                contentDescription = "ตอบกลับ $who: ${quote.text}"
                if (go) { role = Role.Button; onClick("ไปที่ข้อความเดิม") { actions.jump = quote.id; true } }
            }.padding(horizontal = 10.dp, vertical = 6.dp),
        Arrangement.spacedBy(8.dp), Alignment.CenterVertically,
    ) {
        val sticker = quote.known
        if (sticker != null) StickerArt(sticker, 32.dp, said = false)
        else quote.icon()?.let { Box(Modifier.size(32.dp).clip(RoundedCornerShape(8.dp)).background(tint?.copy(alpha = 0.18f) ?: c.surface), Alignment.Center) { Icon(it, null, Modifier.size(18.dp), tint ?: c.muted) } }
        Column {
            Text(who, style = KType.caption.semibold(), color = tint ?: c.brand, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(quote.text, style = KType.footnote, color = tint?.copy(alpha = 0.9f) ?: c.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}

/** แถบเหนือช่องพิมพ์: กำลังตอบใคร ข้อความไหน */
@Composable
fun ReplyBar(actions: ChatActions, modifier: Modifier = Modifier, who: (ChatQuote) -> String) {
    val q = actions.reply ?: return
    val c = K.colors
    Row(modifier.widthIn(max = 820.dp).fillMaxWidth().padding(start = 18.dp, end = 6.dp), Arrangement.spacedBy(10.dp), Alignment.CenterVertically) {
        Icon(Icons.AutoMirrored.Outlined.Reply, null, Modifier.size(20.dp), c.brand)
        Column(Modifier.weight(1f)) {
            Text(if (q.mine) "ตอบกลับข้อความของคุณ" else "ตอบกลับ${who(q)}", style = KType.caption.semibold(), color = c.brand, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(q.text, style = KType.footnote, color = c.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        Box(Modifier.size(48.dp).clip(RoundedCornerShape(24.dp)).clickable(role = Role.Button) { actions.reply = null }, Alignment.Center) { Icon(Icons.Filled.Close, "เลิกตอบกลับ", Modifier.size(20.dp), c.muted) }
    }
}

/** แทนที่ข้อความที่ถูกยกเลิก · who = null คือเราเอง */
@Composable
fun UnsentBubble(who: String?) {
    val line = K.colors.muted.copy(alpha = 0.5f)
    Text(
        if (who == null) "คุณยกเลิกข้อความแล้ว" else "${who}ยกเลิกข้อความแล้ว", style = KType.subheadline, color = K.colors.muted,
        modifier = Modifier.drawBehind {
            val w = 1.dp.toPx()
            drawRoundRect(line, Offset(w / 2, w / 2), Size(size.width - w, size.height - w), CornerRadius(18.dp.toPx()), Stroke(w, pathEffect = PathEffect.dashPathEffect(floatArrayOf(4.dp.toPx(), 3.dp.toPx()))))
        }.padding(horizontal = 14.dp, vertical = 9.dp),
    )
}

/** แผ่นถามก่อนทำเรื่องที่ย้อนไม่ได้ในห้องแชท · คู่กับ AskSheet.tsx
 *  yes = ปุ่มที่ทำจริง (ตัวหนังสือแดง) · stack = ปุ่มเรียงลงมา ปุ่มถอยเป็นปุ่มหลัก · calm = ปุ่มที่ทำจริงไม่ใช่เรื่องอันตราย */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ChatAskSheet(title: String, note: String, yes: String, no: String, stack: Boolean = false, calm: Boolean = false, onClose: () -> Unit, onYes: () -> Unit) {
    val c = K.colors
    val state = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val scope = rememberCoroutineScope()
    fun shut(then: () -> Unit = {}) {
        scope.launch {
            try { state.hide() } finally { onClose(); then() }
        }
    }
    ModalBottomSheet(onClose, sheetState = state, containerColor = c.surface) {
        Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).navigationBarsPadding().padding(horizontal = 20.dp).padding(bottom = 16.dp), Arrangement.spacedBy(10.dp)) {
            Text(title, style = KType.title2, color = c.ink, modifier = Modifier.semantics { heading() })
            Text(note, style = KType.body, color = c.muted)
            val back: @Composable (Modifier) -> Unit = { AskButton(no, if (stack) Color.White else c.ink, if (stack) c.brand else c.fill, it) { shut() } }
            val go: @Composable (Modifier) -> Unit = { AskButton(yes, if (calm) c.ink else c.bad, c.fill, it) { shut(onYes) } }
            if (stack) Column(Modifier.padding(top = 6.dp), Arrangement.spacedBy(12.dp)) { go(Modifier.fillMaxWidth()); back(Modifier.fillMaxWidth()) }
            else Row(Modifier.padding(top = 6.dp), Arrangement.spacedBy(8.dp)) { back(Modifier.weight(1f)); go(Modifier.weight(1f)) }
        }
    }
}

@Composable
private fun AskButton(title: String, color: Color, back: Color, modifier: Modifier, onClick: () -> Unit) = Box(modifier.heightIn(min = 50.dp).clip(RoundedCornerShape(14.dp)).background(back).clickable(role = Role.Button, onClick = onClick).padding(horizontal = 12.dp), Alignment.Center) {
    Text(title, style = KType.body.semibold(), color = color)
}

/** แผ่นถามก่อนยกเลิกข้อความ · เซิร์ฟเวอร์เป็นคนตัดสินเรื่อง 15 นาที */
@Composable
fun Unsending(actions: ChatActions, note: String, unsend: suspend (String) -> Unit, reload: suspend () -> Unit, fail: (String) -> Unit) {
    val scope = rememberCoroutineScope()
    val haptic = LocalHapticFeedback.current
    val q = actions.asking ?: return
    ChatAskSheet("ยกเลิกข้อความนี้?", note, "ยกเลิกข้อความ", "เก็บไว้", onClose = { actions.asking = null }) {
        scope.launch {
            try {
                unsend(q.id)
                haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                actions.reply?.let { if (it.id == q.id) actions.reply = it.copy(gone = "unsent") }
            } catch (e: CancellationException) { throw e } catch (e: Exception) { fail(e.message ?: "ยกเลิกข้อความไม่ได้ ลองใหม่อีกครั้ง") }
            reload()
        }
    }
}

/** ลำดับของแต่ละแถวในห้อง (จดตอนวาง) ใช้เลื่อนไปหาข้อความเดิม */
class RowSpots {
    private val at = HashMap<Any, Int>()
    private var n = 0
    fun start() { at.clear(); n = 0 }
    fun add(key: Any) { at[key] = n++ }
    /** รูปหลายใบอยู่แถวเดียวกับรูปใบแรก */
    fun same(id: Any, key: Any) { at[key]?.let { at[id] = it } }
    operator fun get(key: Any): Int? = at[key]
}

/** แตะข้อความเดิมแล้วเลื่อนไปหา · ไม่เจอในห้อง = อยู่ที่เดิม */
@Composable
fun Jumps(actions: ChatActions, list: LazyListState, follow: FollowChat, spots: RowSpots) {
    val ctx = LocalContext.current
    val px = with(LocalDensity.current) { 120.dp.roundToPx() }
    LaunchedEffect(actions.jump) {
        val id = actions.jump ?: return@LaunchedEffect
        val at = spots[id]
        if (at != null) {
            val calm = Settings.Global.getFloat(ctx.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f
            follow.goTo(at, -(list.layoutInfo.viewportSize.height / 3), calm, px)
            actions.hit = id
        }
        actions.jump = null
    }
    LaunchedEffect(actions.hit) {
        if (actions.hit == null) return@LaunchedEffect
        delay(1400)
        actions.hit = null
    }
}

/** กรอบเน้นข้อความที่เพิ่งเลื่อนไปถึง */
@Composable
fun Modifier.hitGlow(on: Boolean): Modifier = if (on) border(2.dp, K.colors.brand, RoundedCornerShape(18.dp)) else this

/** กด "ตอบกลับ" แล้วแป้นพิมพ์ขึ้นให้เลย · รอเมนูปิดก่อน ไม่งั้นแป้นไม่ขึ้น */
@Composable
fun rememberReplyFocus(actions: ChatActions): FocusRequester {
    val focus = remember { FocusRequester() }
    val keys = LocalSoftwareKeyboardController.current
    val id = actions.reply?.id
    LaunchedEffect(id) {
        if (id == null) return@LaunchedEffect
        delay(200)
        runCatching { focus.requestFocus() }
        keys?.show()
    }
    return focus
}
