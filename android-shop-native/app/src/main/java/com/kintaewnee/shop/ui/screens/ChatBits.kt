package com.kintaewnee.shop.ui.screens

import android.os.SystemClock
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowUpward
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import com.kintaewnee.shop.App
import com.kintaewnee.shop.api.ChatQuote
import com.kintaewnee.shop.api.ChatSocket
import com.kintaewnee.shop.api.ShopAsk
import com.kintaewnee.shop.api.ShopOrder
import com.kintaewnee.shop.store.Outbox
import com.kintaewnee.shop.store.UndoStep
import com.kintaewnee.shop.ui.BKK
import com.kintaewnee.shop.ui.Route
import com.kintaewnee.shop.ui.components.Ic
import com.kintaewnee.shop.ui.components.LocalScreen
import com.kintaewnee.shop.ui.components.PAGE_WIDTH
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.KType
import com.kintaewnee.shop.ui.theme.semibold
import kotlinx.coroutines.Job
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

// ชิ้นส่วนแชทที่ใช้ร่วมกันทุกห้อง: ส่งแล้ว/อ่านแล้ว ใครพิมพ์ล่าสุด การจัดกลุ่มข้อความ และสายสดของห้อง
// กติกาอยู่ใน docs/CHAT-UI.md · คู่กับ ChatBits.swift และ ChatBits.tsx

val ReadBlue = Color(0xFF0369A1)

/** ✓ ส่งแล้ว · ✓✓ อ่านแล้ว · มีคำกำกับเสมอ (ในรายการแชทเหลือเครื่องหมาย แต่ TalkBack อ่านคำ) */
@Composable
fun Receipt(read: Boolean, word: Boolean = true) {
    val said = if (read) "อ่านแล้ว" else "ส่งแล้ว"
    val color = if (read) ReadBlue else K.colors.muted
    Row(Modifier.clearAndSetSemantics { contentDescription = said }, Arrangement.spacedBy(3.dp), Alignment.CenterVertically) {
        Canvas(Modifier.size(16.dp, 11.dp)) {
            val k = size.width / 16f
            val pen = Stroke(1.7f * density, cap = StrokeCap.Round, join = StrokeJoin.Round)
            fun line(vararg p: Pair<Float, Float>) = drawPath(Path().apply { p.forEachIndexed { i, (x, y) -> if (i == 0) moveTo(x * k, y * k) else lineTo(x * k, y * k) } }, color, style = pen)
            if (read) {
                line(1f to 6f, 4f to 9f, 10.5f to 2f)
                line(7.5f to 8.6f, 8.1f to 9.2f, 15f to 2f)
            } else line(3.5f to 6f, 6.5f to 9f, 13f to 2f)
        }
        if (word) T(said, if (read) KType.caption2.semibold() else KType.caption2, color)
    }
}

/** ข้อความล่าสุดในรายการแชท บอกเสมอว่าใครพิมพ์: "✓✓ คุณ: โอเค" หรือ "ลูกค้า: มีครับ" */
@Composable
fun LastLine(text: String, mine: Boolean, read: Boolean?, peer: String, style: TextStyle, color: Color, modifier: Modifier = Modifier) = Row(modifier, Arrangement.spacedBy(4.dp), Alignment.CenterVertically) {
    if (mine && read != null) Receipt(read, word = false)
    T((if (mine) "คุณ: " else "$peer: ") + text, style, color, maxLines = 1)
}

/** ตำแหน่งที่ต้องขึ้นคำว่า ส่งแล้ว/อ่านแล้ว: ข้อความล่าสุดของเรา และตัวล่าสุดที่อ่านแล้ว (ไม่ขึ้นทุกบรรทัด) */
fun <M> receiptMarks(list: List<M>, id: (M) -> String, mine: (M) -> Boolean, read: (M) -> Boolean): Map<String, Boolean> {
    val last = list.lastOrNull(mine) ?: return emptyMap()
    if (read(last)) return mapOf(id(last) to true)
    val seen = list.lastOrNull { mine(it) && read(it) }
    return buildMap {
        put(id(last), false)
        if (seen != null) put(id(seen), true)
    }
}

/** ข้อความติดกันของคนเดียวกันในนาทีเดียวกัน = กลุ่มเดียว โชว์เวลาแค่ตัวท้าย */
fun sameGroup(aMine: Boolean, aAt: Long, bMine: Boolean, bAt: Long) = aMine == bMine && aAt / 60 == bAt / 60

/** ป้ายวันระหว่างข้อความ */
@Composable
fun DayPill(sec: Long) = T(if (BKK.isToday(sec)) "วันนี้" else BKK.day(sec), KType.caption, K.colors.muted, Modifier.clip(CircleShape).background(K.colors.fill).padding(horizontal = 12.dp, vertical = 4.dp))

/** อีกฝั่งกำลังพิมพ์ */
@Composable
fun TypingBubble(name: String) = Row(Modifier.widthIn(max = PAGE_WIDTH).fillMaxWidth()) {
    T("กำลังพิมพ์…", KType.subheadline, K.colors.muted, Modifier.semantics { contentDescription = "$name กำลังพิมพ์" }.clip(RoundedCornerShape(18.dp)).background(K.colors.surface).padding(horizontal = 14.dp, vertical = 10.dp))
}

/** แถวในหน้ารวมแชท: ออเดอร์และคนที่ถามก่อนสั่งปนกัน ล่าสุดอยู่บน */
sealed interface ChatEntry {
    val id: String
    val at: Long
    val name: String
    val unread: Int
    val last: ShopOrder.LastChat?
    /** ลูกค้าทักล่าสุดเมื่อไร ถ้ายังไม่ได้ตอบ */
    val awaiting: Long?
    val route: Route
    /** ที่อยู่ API สำหรับลบแชทห้องนี้ (DELETE) */
    val path: String
    val needsReply: Boolean get() = unread > 0 || awaiting != null

    data class Order(val o: ShopOrder) : ChatEntry {
        override val id get() = o.id
        override val at get() = o.lastChatAt
        override val name get() = o.customer
        override val unread get() = o.unread
        override val last get() = o.chatLast
        override val awaiting get() = o.awaitingReply
        override val route get() = Route.Chat(o.id)
        override val path get() = "/orders/${o.id}/chat"
    }

    data class Ask(val a: ShopAsk) : ChatEntry {
        override val id get() = "ask-${a.id}"
        override val at get() = a.at
        override val name get() = a.customerName
        override val unread get() = a.unread
        override val last get() = a.last
        override val awaiting get() = a.awaiting
        override val route get() = Route.Ask(a.id)
        override val path get() = "/shop/asks/${a.id}"
    }
}

@Composable
fun rememberChatEntries(): List<ChatEntry> {
    val store = App.store
    return remember(store.orders, store.chats, store.asks) {
        (store.chatOrders.orEmpty().filter { !it.chatHidden }.map { ChatEntry.Order(it) } + store.asks.map { ChatEntry.Ask(it) }).sortedByDescending { it.at }
    }
}

/** สายสดของห้องที่ไม่ใช่ห้องออเดอร์ (ห้องแอดมิน ถามก่อนสั่ง): มีของใหม่แล้วโหลดทันที · ไม่มีสาย = ดึงทุก 5 วินาที
 *  คืนค่า true ตอนอีกฝั่งกำลังพิมพ์ · draft = ข้อความที่กำลังพิมพ์ (บอกอีกฝั่งให้เอง) */
@Composable
fun rememberLiveRoom(path: String, draft: String, load: suspend () -> Unit): Boolean {
    val scope = rememberCoroutineScope()
    val owner = LocalLifecycleOwner.current
    val live = remember(path) { ChatSocket(scope) }
    val fresh by rememberUpdatedState(load)
    var typing by remember(path) { mutableStateOf(false) }
    LaunchedEffect(live, owner) {
        val news = Channel<Unit>(Channel.CONFLATED)
        var hush: Job? = null
        live.onSignal = { s ->
            if (s == ChatSocket.Signal.Typing) {
                typing = true
                hush?.cancel()
                hush = scope.launch {
                    delay(6000)
                    typing = false
                }
            } else {
                if (s == ChatSocket.Signal.Changed) typing = false
                news.trySend(Unit)
            }
        }
        owner.repeatOnLifecycle(Lifecycle.State.STARTED) {
            live.start(path)
            try {
                launch { for (x in news) fresh() }
                var last = -100_000L
                while (true) {
                    val now = SystemClock.elapsedRealtime()
                    if (!live.connected || now - last >= 20_000) {
                        fresh()
                        last = now
                    }
                    delay(5000)
                }
            } finally { live.stop() }
        }
    }
    // สลับเครือข่ายหรือเน็ตกลับมา: สายเดิมใช้ต่อไม่ได้
    val net = Outbox.network
    val firstNet = remember(live) { net }
    LaunchedEffect(live, net) { if (net != firstNet) live.restart() }
    var said by remember(path) { mutableLongStateOf(0L) }
    LaunchedEffect(draft) {
        val now = SystemClock.elapsedRealtime()
        if (draft.isNotBlank() && now - said > 3000 && live.sendTyping()) said = now
    }
    return typing
}

/** หน้าที่โหลดข้อมูลของตัวเอง (งานส่ง แชทคนส่ง): มีสัญญาณจากสายสดของร้าน = โหลดใหม่ทันที */
@Composable
fun OnShopLive(load: suspend () -> Unit) {
    // ย้อนสถานะกลับก็โหลดใหม่ ไม่ต้องรอสายสด
    val tick = App.store.liveTick + UndoStep.stamp
    val first = remember { tick }
    val fresh by rememberUpdatedState(load)
    LaunchedEffect(tick) { if (tick != first) fresh() }
}

/** กล่องข้อความหนึ่งฝั่ง: ชิดขวา (ของเรา) หรือชิดซ้าย · กว้างตามข้อความ */
@Composable
internal fun Side(mine: Boolean, modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) = Box(modifier.widthIn(max = PAGE_WIDTH).fillMaxWidth(), if (mine) Alignment.CenterEnd else Alignment.CenterStart) {
    Column(
        Modifier.padding(start = if (mine) 48.dp else 0.dp, end = if (mine) 0.dp else 48.dp), Arrangement.spacedBy(4.dp),
        if (mine) Alignment.End else Alignment.Start, content,
    )
}

/** เรื่องตอบกลับของห้องที่เปิดอยู่ · who = ชื่อคนพิมพ์ข้อความเดิม · find = หาข้อความเดิมจากรหัส */
internal class Talk(val actions: ChatActions, val who: (ChatQuote) -> String, val find: (String) -> ChatQuote?)

/** quote = ข้อความเดิมที่ตอบ · sticker = รหัสสติกเกอร์ (ไม่มีกรอบ) ที่ไม่รู้จัก = ขึ้นชื่อเป็นข้อความ */
@Composable
internal fun TextBubble(body: String, mine: Boolean, talk: Talk, quote: ChatQuote? = null, sticker: String? = null) {
    Sticker.of(sticker)?.let { return StickerSaid(it, mine, quote, talk.actions, talk.who) }
    val phone = !LocalScreen.current.wide
    // มือถือ: หางบอลลูน = มุมล่างฝั่งคนพูด
    val shape = if (phone) RoundedCornerShape(20.dp, 20.dp, if (mine) 6.dp else 20.dp, if (mine) 20.dp else 6.dp) else RoundedCornerShape(18.dp)
    Column(
        Modifier.clip(shape).background(if (!mine) K.colors.surface else if (phone) K.colors.brand else K.colors.shop).border(1.dp, if (mine || phone) Color.Transparent else K.colors.line, shape).padding(horizontal = 14.dp, vertical = 10.dp),
        Arrangement.spacedBy(6.dp),
    ) {
        if (quote != null) QuoteBox(quote, talk.who(quote), if (mine) Color.White else null, talk.actions)
        Text(richText(body), style = KType.body, color = if (mine) Color.White else K.colors.ink)
    }
}

/** ข้อความรอส่งของห้อง (ออเดอร์ ถามก่อนสั่ง แอดมิน) */
@Composable
internal fun PendingRow(p: Outbox.Item, next: Outbox.Item?, talk: Talk, onEdit: (String) -> Unit) = Side(mine = true) {
    if (Outbox.photo(p.id) != null) SendingPhoto(p)
    else Box(Modifier.alpha(if (p.state == Outbox.State.Sent || p.state == Outbox.State.Failed) 1f else 0.6f)) { HeldPending(p) { TextBubble(p.body, true, talk, p.replyTo?.let(talk.find), p.sticker) } }
    PendingNote(p, next) { onEdit(it.body); talk.actions.reply = it.replyTo?.let(talk.find) }
}

/** ช่องพิมพ์ข้อความในห้องแชท มีปุ่มสติกเกอร์อยู่ท้ายช่อง · field = ของตัวช่องพิมพ์ (โฟกัส) */
@Composable
internal fun MessageField(value: String, onChange: (String) -> Unit, placeholder: String, field: Modifier, stickers: Boolean, onStickers: (Boolean) -> Unit, modifier: Modifier) = Box(modifier) {
    BasicTextField(
        value, onChange, field.fillMaxWidth().heightIn(min = 46.dp).semantics { contentDescription = placeholder }, textStyle = KType.body.copy(color = K.colors.ink), maxLines = 4,
        keyboardOptions = KeyboardOptions(KeyboardCapitalization.Sentences), cursorBrush = SolidColor(K.colors.brand),
        decorationBox = { inner ->
            Box(Modifier.clip(RoundedCornerShape(22.dp)).background(K.colors.fill).padding(start = 14.dp, end = 46.dp, top = 11.dp, bottom = 11.dp), Alignment.CenterStart) {
                if (value.isEmpty()) T(placeholder, KType.body, K.colors.muted, maxLines = 1)
                inner()
            }
        },
    )
    StickerButton(stickers, Modifier.align(Alignment.BottomEnd), onStickers)
}

/** ปุ่มส่งวงกลม */
@Composable
internal fun SendButton(enabled: Boolean, onClick: () -> Unit) = Box(
    Modifier.size(46.dp).tap(enabled, scale = 0.95f, onClick = onClick).semantics { contentDescription = "ส่งข้อความ" }.clip(CircleShape).background(if (enabled) K.colors.brand else K.colors.muted.copy(alpha = 0.5f)),
    Alignment.Center,
) { Ic(Icons.Filled.ArrowUpward, 22.dp, Color.White) }
