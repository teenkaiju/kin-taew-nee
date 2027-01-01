package com.kintaewnee.customer.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowUpward
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.collectAsState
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.kintaewnee.customer.AppState
import com.kintaewnee.customer.api.Api
import com.kintaewnee.customer.api.AskResponse
import com.kintaewnee.customer.api.ChatQuote
import com.kintaewnee.customer.api.ShopsResponse
import com.kintaewnee.customer.store.Outbox
import com.kintaewnee.customer.store.Safety
import com.kintaewnee.customer.store.Sounds
import com.kintaewnee.customer.ui.LocalNav
import com.kintaewnee.customer.ui.components.ConfirmDialog
import com.kintaewnee.customer.ui.components.ErrorBanner
import com.kintaewnee.customer.ui.components.InfoDialog
import com.kintaewnee.customer.ui.components.Loading
import com.kintaewnee.customer.ui.components.LocalScreen
import com.kintaewnee.customer.ui.components.LoginRequired
import com.kintaewnee.customer.ui.components.Avatar
import com.kintaewnee.customer.ui.components.pressable
import com.kintaewnee.customer.ui.components.PhoneBar
import com.kintaewnee.customer.ui.components.TopBar
import com.kintaewnee.customer.ui.components.backAction
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType
import com.kintaewnee.customer.ui.theme.semibold
import com.kintaewnee.customer.ui.timeText
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

private val askQuick = listOf("วันนี้เปิดถึงกี่โมง", "มีที่นั่งไหม", "รอนานไหม")

/** ถามร้านก่อนสั่ง (ไม่ผูกออเดอร์): ร้านเห็นแค่ชื่อเล่น · เงียบ 3 วันลบเอง · คู่กับ AskView.swift และ AskPage.tsx */
@Composable
fun AskScreen(shopId: String) {
    val c = K.colors
    val nav = LocalNav.current
    val scope = rememberCoroutineScope()
    val haptic = LocalHapticFeedback.current
    val listState = rememberLazyListState()
    val me by AppState.session.me.collectAsState()
    val userId = me?.user?.id
    val path = "/shops/$shopId/ask"
    // เปิดห้องเดิมซ้ำ: เห็นข้อความเดิมทันที แล้วของใหม่มาแทน
    var data by remember { mutableStateOf(Outbox.recall(path) as? AskResponse) }
    var text by rememberDraft(path)
    var stickers by remember { mutableStateOf(false) }
    val pending = Outbox.pending(path)
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    // ข้อความล่าสุดของร้านที่เห็นแล้ว (null = เพิ่งเปิดห้อง ยังไม่ดัง)
    var heard by remember { mutableStateOf<String?>(null) }
    var menu by remember { mutableStateOf(false) }
    var confirmBlock by remember { mutableStateOf(false) }
    var confirmDelete by remember { mutableStateOf(false) }
    var reporting by remember { mutableStateOf(false) }
    var reported by remember { mutableStateOf(false) }
    val actions = remember(shopId) { ChatActions() }
    val spots = remember { RowSpots() }

    suspend fun load() {
        try {
            val r = Api.get<AskResponse>(path)
            val newest = r.messages.lastOrNull { !it.mine }?.id.orEmpty()
            if (heard != null && newest.isNotEmpty() && newest != heard) Sounds.play(Sounds.Name.Chat)
            heard = newest
            data = r
            Outbox.remember(path, r)
            Outbox.settle(path, r.messages.map { it.id })
            error = null
        } catch (e: CancellationException) { throw e } catch (e: Exception) { if (data == null) error = e.message }
    }

    /** ทำคำสั่งแล้วโหลดใหม่ */
    fun act(done: () -> Unit = {}, work: suspend () -> Unit) {
        if (busy) return
        scope.launch {
            busy = true
            try {
                work()
                error = null
                done()
                load()
            } catch (e: CancellationException) { throw e } catch (e: Exception) { error = e.message } finally { busy = false }
        }
    }
    fun send(raw: String) {
        error = null
        Outbox.send(path, raw, replyTo = actions.take())
        text = ""
        haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
    }

    val typing = rememberLiveRoom(if (userId == null) null else "/shops/$shopId/ask/ws", text) { load() }
    val d = data
    OnSent(path) { load() }
    val follow = rememberFollowChat(listState, d?.let { it.messages.lastOrNull { m -> !m.mine }?.id.orEmpty() }, pending.size)
    // ออกจากห้องแล้วให้ตัวเลขยังไม่อ่านในแท็บอัปเดต
    DisposableEffect(Unit) { onDispose { AppState.scope.launch { AppState.session.reload() } } }

    val name = d?.shop?.name ?: "ถามร้าน"
    val sub = "ถามก่อนสั่ง" + (d?.let { if (it.shop.open) " · ร้านเปิดอยู่" else " · ร้านปิดอยู่" } ?: "")
    fun who(q: ChatQuote) = if (q.mine) "คุณ" else d?.shop?.name ?: "ร้าน"
    fun quoteFor(id: String) = d?.messages?.firstOrNull { it.id == id }?.quote
    val focus = rememberReplyFocus(actions)
    Jumps(actions, listState, follow, spots)
    Unsending(actions, "ร้านอาจอ่านไปแล้ว", { Api.delete("$path/messages/$it") }, { load() }) { error = it }
    val tools: @Composable RowScope.() -> Unit = {
        if (d != null) Box {
            IconButton(onClick = { menu = true }) { Icon(Icons.Filled.MoreVert, "ตัวเลือกแชท", tint = c.ink) }
            DropdownMenu(menu, { menu = false }) {
                if (d.messages.isNotEmpty()) {
                    DropdownMenuItem(text = { Text("แจ้งข้อความไม่เหมาะสม") }, onClick = { menu = false; reporting = true })
                    DropdownMenuItem(text = { Text("ลบแชท", color = c.bad) }, onClick = { menu = false; confirmDelete = true })
                }
                if (d.blocked) DropdownMenuItem(text = { Text("เลิกบล็อกร้านนี้") }, onClick = { menu = false; act { Safety.unblock(shopId) } })
                else DropdownMenuItem(text = { Text("บล็อกร้านนี้", color = c.bad) }, onClick = { menu = false; confirmBlock = true })
            }
        }
    }
    Column(Modifier.fillMaxSize().background(c.bgSoft).imePadding()) {
        if (LocalScreen.current.wide) TopBar(name, onBack = backAction(), actions = tools) else PhoneBar(name, backAction(), sub, actions = tools)
        if (userId == null) { LoginRequired("ยังไม่ได้เข้าสู่ระบบ", "เข้าสู่ระบบเพื่อถามร้าน"); return@Column }
        Box(Modifier.weight(1f).fillMaxWidth(), Alignment.TopCenter) {
            if (d == null) { if (error == null) Loading(Modifier.padding(top = 80.dp)) }
            else if (d.messages.isEmpty() && pending.isEmpty()) AskEmpty(d.shop.id, d.shop.name, quick = !d.blocked && text.isEmpty() && !stickers) { send(it) }
            else LazyColumn(Modifier.fillMaxSize(), listState, PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                val marks = receiptMarks(d.messages, { it.id }, { it.mine }) { d.peerSeenAt >= it.createdAt }
                spots.start()
                d.messages.forEach { spots.add(it.id) }
                itemsIndexed(d.messages, key = { _, m -> m.id }) { i, m ->
                    val next = d.messages.getOrNull(i + 1)
                    val joined = marks[m.id] == null && next != null && sameGroup(m.mine, m.createdAt, next.mine, next.createdAt)
                    Column(Modifier.padding(bottom = if (joined) 0.dp else 8.dp)) {
                        if (i == 0 || !sameDay(d.messages[i - 1].createdAt, m.createdAt)) DayDivider(m.createdAt)
                        SayBubble(m.body, m.mine, if (joined) null else (if (m.auto) "ข้อความอัตโนมัติ · " else "") + timeText(m.createdAt), marks[m.id], actions, ::who, m.reply,
                            menu = if (m.kind == "unsent") null else MessageMenu(actions, m.quote, open = !d.blocked, copy = m.body.takeIf { m.sticker == null }, unsendUntil = m.unsendUntil), unsent = if (m.kind == "unsent") who(m.quote) else null, sticker = Sticker.of(m.sticker))
                    }
                }
                itemsIndexed(pending, key = { _, p -> p.id }) { i, p -> PendingSay(p, pending.getOrNull(i + 1), actions, ::who, ::quoteFor) { text = it } }
                if (typing) item(key = "typing") { TypingBubble(name) }
            }
            JumpButton(follow, Modifier.align(Alignment.BottomEnd))
        }
        if (d == null) { Box(Modifier.navigationBarsPadding()) { ErrorBanner(error) }; return@Column }
        Column(Modifier.fillMaxWidth().background(c.surface).navigationBarsPadding().padding(vertical = 8.dp), Arrangement.spacedBy(8.dp)) {
            ErrorBanner(error, Modifier.padding(horizontal = 16.dp))
            if (d.blocked) {
                Text("คุณบล็อกร้านนี้อยู่ เลิกบล็อกก่อนจึงจะคุยได้", style = KType.footnote, color = c.muted, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth().padding(16.dp))
                return@Column
            }
            ReplyBar(actions, who = ::who)
            Row(Modifier.padding(horizontal = 16.dp), verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Box(Modifier.weight(1f)) {
                    BasicTextField(
                        value = text, onValueChange = { text = it.take(500) }, textStyle = KType.body.copy(color = c.ink), maxLines = 4, cursorBrush = SolidColor(c.brand),
                        modifier = Modifier.fillMaxWidth().focusRequester(focus).onFocusChanged { if (it.isFocused) { stickers = false } }.heightIn(min = 48.dp).clip(RoundedCornerShape(24.dp)).background(c.fill).padding(start = 16.dp, end = 46.dp, top = 12.dp, bottom = 12.dp).semantics { contentDescription = "พิมพ์ข้อความถึงร้าน" },
                        decorationBox = { inner ->
                            if (text.isEmpty()) Text("พิมพ์ข้อความถึงร้าน", style = KType.body, color = c.muted)
                            inner()
                        },
                    )
                    StickerButton(stickers, Modifier.align(Alignment.BottomEnd)) { stickers = it }
                }
                val canSend = text.isNotBlank()
                Box(
                    Modifier.size(48.dp).clip(CircleShape).background(if (canSend) c.brand else c.muted.copy(alpha = 0.5f)).clickable(enabled = canSend, role = Role.Button) { send(text) },
                    Alignment.Center,
                ) { Icon(Icons.Filled.ArrowUpward, "ส่งข้อความ", tint = Color.White) }
            }
            if (stickers) StickerPanel { error = null; Outbox.send(path, it.text, replyTo = actions.take(), sticker = it.code) }
        }
    }
    if (confirmDelete) DeleteChatDialog("/shops/$shopId/ask", name, { confirmDelete = false }) { nav.popBackStack() }
    if (confirmBlock) ConfirmDialog(
        "บล็อก$name?", "ร้านนี้ส่งข้อความหาคุณไม่ได้ และจะไม่ขึ้นในหน้าแรก เลิกบล็อกได้ที่ บัญชี", "บล็อกร้านนี้",
        onConfirm = { act { Safety.block(shopId) } }, onDismiss = { confirmBlock = false },
    )
    if (reporting) AlertDialog(
        onDismissRequest = { reporting = false }, containerColor = c.surface,
        title = { Text("แจ้งข้อความไม่เหมาะสม", style = KType.headline, color = c.ink) },
        text = {
            Column {
                Text("ทีมงานจะเห็นข้อความล่าสุดในห้องนี้ ร้านไม่รู้ว่าใครแจ้ง", style = KType.subheadline, color = c.muted)
                Safety.reasons.forEach { r ->
                    TextButton(onClick = {
                        reporting = false
                        act({ reported = true }) { Api.postUnit("/shops/$shopId/ask/report", mapOf("reason" to r)) }
                    }) { Text(r, style = KType.body, color = c.ink, modifier = Modifier.fillMaxWidth()) }
                }
            }
        },
        confirmButton = { TextButton(onClick = { reporting = false }) { Text("ยกเลิก", color = c.ink, style = KType.callout) } },
    )
    if (reported) InfoDialog("ส่งเรื่องแล้ว", "ขอบคุณที่แจ้ง ผู้ดูแลจะตรวจข้อความนี้") { reported = false }
}

/** ยังไม่เคยถาม: รูปร้าน บอกว่าถามได้และร้านเห็นอะไร แล้วคำถามสำเร็จรูปกลางจอ · แตะแล้วส่งเลย */
@Composable
private fun AskEmpty(id: String, name: String, quick: Boolean, onAsk: (String) -> Unit) {
    val c = K.colors
    val pic = remember(id) { Api.last<ShopsResponse>("/shops")?.shops?.firstOrNull { it.id == id }?.imageUrl }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 32.dp, vertical = 24.dp), Arrangement.spacedBy(10.dp, Alignment.CenterVertically), Alignment.CenterHorizontally) {
        Avatar(pic, name, 88.dp)
        Text("ถามอะไรร้านก็ได้ก่อนสั่ง", style = KType.title3, color = c.ink, textAlign = TextAlign.Center, modifier = Modifier.padding(top = 8.dp))
        Text("ร้านเห็นแค่ชื่อเล่น แชทลบเองเมื่อเงียบ 3 วัน", style = KType.subheadline, color = c.muted, textAlign = TextAlign.Center)
        if (quick) Column(Modifier.padding(top = 14.dp), Arrangement.spacedBy(8.dp), Alignment.CenterHorizontally) {
            askQuick.forEach { q ->
                Box(Modifier.pressable { onAsk(q) }.heightIn(min = 48.dp).clip(CircleShape).background(c.surface).padding(horizontal = 18.dp, vertical = 8.dp), Alignment.Center) {
                    Text(q, style = KType.subheadline.semibold(), color = c.ink)
                }
            }
        }
    }
}
