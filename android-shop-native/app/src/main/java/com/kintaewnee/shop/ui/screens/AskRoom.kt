package com.kintaewnee.shop.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.kintaewnee.shop.App
import com.kintaewnee.shop.api.Api
import com.kintaewnee.shop.api.AskResponse
import com.kintaewnee.shop.launchApp
import com.kintaewnee.shop.store.Feedback
import com.kintaewnee.shop.store.Outbox
import com.kintaewnee.shop.store.Toast
import com.kintaewnee.shop.ui.BKK
import com.kintaewnee.shop.ui.components.Hint
import com.kintaewnee.shop.ui.components.LoadingOrError
import com.kintaewnee.shop.ui.components.LocalScreen
import com.kintaewnee.shop.ui.components.PAGE_WIDTH
import com.kintaewnee.shop.ui.components.PhoneTop
import com.kintaewnee.shop.ui.components.SegsFill
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.TopBar
import com.kintaewnee.shop.ui.components.routerBack
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.KType
import com.kintaewnee.shop.ui.theme.W6
import com.kintaewnee.shop.ui.theme.b
import com.kintaewnee.shop.userMessage
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

/** ตอบลูกค้าที่ถามก่อนสั่ง: เห็นแค่ชื่อเล่น ไม่มีเบอร์และที่อยู่ · เงียบ 3 วันลบเอง · คู่กับ AskRoom.swift และ AskRoom.tsx */
@Composable
fun AskRoom(id: String) {
    val store = App.store
    val scope = rememberCoroutineScope()
    val actions = remember(id) { ChatActions() }
    val spots = remember { RowSpots() }
    val path = "/shop/asks/$id/messages"
    // เปิดห้องเดิมซ้ำ: เห็นข้อความเดิมทันที แล้วของใหม่มาแทน
    var data by remember(id) { mutableStateOf(Outbox.recall(path) as? AskResponse) }
    var error by remember(id) { mutableStateOf<String?>(null) }
    var text by rememberDraft(path)
    var stickers by remember(id) { mutableStateOf(false) }
    val pending = Outbox.pending(path)
    suspend fun load() {
        try {
            val r: AskResponse = Api.get("/shop/asks/$id")
            data = r
            Outbox.remember(path, r)
            Outbox.settle(path, r.messages.map { it.id })
            store.askRead(id)
            error = null
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            if (data == null) error = userMessage(e)
        }
    }
    val typing = rememberLiveRoom("/shop/asks/$id/ws", text) { load() }
    val d = data
    val name = d?.customerName ?: store.asks.firstOrNull { it.id == id }?.customerName ?: "ลูกค้า"
    val talk = Talk(actions, { q -> if (q.mine) "คุณ" else name }, { mid -> d?.messages?.firstOrNull { it.id == mid }?.quote })
    val focus = rememberReplyFocus(actions)
    Unsending(actions, "ลูกค้าอาจอ่านไปแล้ว", { Api.run("DELETE", "$path/$it") }, { load() }) { Toast.show(it) }
    val tools: @Composable RowScope.() -> Unit = {
        if (d?.blocked == false) ChatTools("/shop/asks/$id", name, "/shop/asks/$id", "report", "block", onChanged = { scope.launch { load() } }) {
            launchApp { store.loadOrders() }
            App.router.back()
        }
    }
    Column(Modifier.fillMaxSize().background(K.colors.bgSoft)) {
        if (LocalScreen.current.wide) TopBar(name, routerBack, tools) else PhoneTop(name, "ถามก่อนสั่ง", tools)
        val list = rememberLazyListState()
        OnSent(path) { load() }
        val follow = rememberFollowChat(list, d?.let { it.messages.lastOrNull { m -> !m.mine }?.id.orEmpty() }, pending.size, reversed = true)
        Jumps(actions, list, follow, spots)
        Box(Modifier.weight(1f).fillMaxWidth()) {
        LazyColumn(Modifier.fillMaxSize(), list, PaddingValues(16.dp), reverseLayout = true, verticalArrangement = Arrangement.spacedBy(2.dp, Alignment.Bottom), horizontalAlignment = Alignment.CenterHorizontally) {
            if (d == null) item("load") { LoadingOrError(error) { load() } }
            else {
                spots.start()
                if (typing) { spots.add("typing"); item("typing") { TypingBubble(name) } }
                for (i in pending.indices.reversed()) spots.add(pending[i].id)
                for (i in pending.indices.reversed()) item(pending[i].id) { Box(Modifier.padding(bottom = 8.dp)) { PendingRow(pending[i], pending.getOrNull(i + 1), talk) { text = it } } }
                val marks = receiptMarks(d.messages, { it.id }, { it.mine }) { d.peerSeenAt >= it.createdAt }
                for (i in d.messages.indices.reversed()) {
                    val m = d.messages[i]
                    val next = d.messages.getOrNull(i + 1)
                    val joined = marks[m.id] == null && next != null && sameGroup(m.mine, m.createdAt, next.mine, next.createdAt)
                    spots.add(m.id)
                    item(m.id) {
                        Side(m.mine, Modifier.padding(bottom = if (joined) 0.dp else 8.dp)) {
                            if (m.kind == "unsent") UnsentBubble(if (m.mine) null else name)
                            else Held(MessageMenu(actions, m.quote, open = !d.blocked, copy = m.body.takeIf { m.sticker == null }, unsendUntil = m.unsendUntil), actions.hit == m.id) { TextBubble(m.body, m.mine, talk, m.reply, m.sticker) }
                            if (!joined) Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                T((if (m.auto) "ข้อความอัตโนมัติ · " else "") + BKK.time(m.createdAt), KType.caption2, K.colors.muted)
                                marks[m.id]?.let { Receipt(it) }
                            }
                        }
                    }
                    if (i == 0 || BKK.ymd(d.messages[i - 1].createdAt) != BKK.ymd(m.createdAt)) { spots.add("d${m.id}"); item("d${m.id}") { Box(Modifier.padding(bottom = 8.dp)) { DayPill(m.createdAt) } } }
                }
            }
            item("note") {
                T("ถามก่อนสั่ง · ยังไม่มีออเดอร์ · ลบเองเมื่อเงียบ 3 วัน", b(13, W6), K.colors.muted, Modifier.padding(bottom = 8.dp).clip(CircleShape).background(SegsFill).padding(horizontal = 14.dp, vertical = 6.dp), TextAlign.Center)
            }
        }
        JumpButton(follow, Modifier.align(Alignment.BottomEnd))
        }
        if (d != null) Column(Modifier.fillMaxWidth().background(K.colors.surface).padding(12.dp), Arrangement.spacedBy(8.dp), Alignment.CenterHorizontally) {
            error?.let { T(it, KType.footnote, K.colors.bad) }
            if (d.blocked) Hint("บล็อกลูกค้าคนนี้อยู่ จึงคุยต่อไม่ได้", align = TextAlign.Center)
            else ReplyBar(actions, who = talk.who)
            if (!d.blocked) Row(Modifier.widthIn(max = PAGE_WIDTH).fillMaxWidth(), Arrangement.spacedBy(8.dp), Alignment.Bottom) {
                MessageField(text, { text = it.take(500) }, "พิมพ์ข้อความถึงลูกค้า", Modifier.focusRequester(focus).onFocusChanged { if (it.isFocused) stickers = false }, stickers, { stickers = it }, Modifier.weight(1f))
                SendButton(text.isNotBlank()) {
                    error = null
                    Outbox.send(path, text, replyTo = actions.take())
                    text = ""
                    Feedback.tap()
                }
            }
            if (!d.blocked && stickers) StickerPanel { error = null; Outbox.send(path, it.text, replyTo = actions.take(), sticker = it.code) }
        }
    }
}
