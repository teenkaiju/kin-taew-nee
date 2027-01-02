package com.kintaewnee.customer.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowUpward
import androidx.compose.material.icons.outlined.PhotoLibrary
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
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
import com.kintaewnee.customer.api.ChatQuote
import com.kintaewnee.customer.api.HelpTopic
import com.kintaewnee.customer.api.TeamCase
import com.kintaewnee.customer.api.TeamChatResponse
import com.kintaewnee.customer.api.TeamMessage
import com.kintaewnee.customer.store.Outbox
import com.kintaewnee.customer.store.Sounds
import com.kintaewnee.customer.ui.components.ErrorBanner
import com.kintaewnee.customer.ui.components.Loading
import com.kintaewnee.customer.ui.components.LocalScreen
import com.kintaewnee.customer.ui.components.LoginRequired
import com.kintaewnee.customer.ui.components.NoteChip
import com.kintaewnee.customer.ui.components.PhoneBar
import com.kintaewnee.customer.ui.components.Pinto
import com.kintaewnee.customer.ui.components.TopBar
import com.kintaewnee.customer.ui.components.backAction
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType
import com.kintaewnee.customer.ui.theme.medium
import com.kintaewnee.customer.ui.timeText
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

const val TEAM_NAME = "ทีมงานกินแถวนี้"

/** แชทกับทีมงานกินแถวนี้ (/team-chat): เมนูช่วยเหลือก่อนคุย ให้ดาวหลังปิดเคส ลบเอง 48 ชม. หลังปิด · ข้อความใหม่ขึ้นทันทีผ่านสายสด · คู่กับ TeamChatPage.tsx และ TeamChatView.swift */
@Composable
fun TeamChatScreen(about: String? = null) {
    val c = K.colors
    val phone = !LocalScreen.current.wide
    val scope = rememberCoroutineScope()
    val haptic = LocalHapticFeedback.current
    val listState = rememberLazyListState()
    val me by AppState.session.me.collectAsState()
    val userId = me?.user?.id
    val path = "/team-chat/messages"
    var messages by remember { mutableStateOf<List<TeamMessage>?>(null) }
    // มาจากห้องแชทของออเดอร์ที่จบแล้ว: ใส่รหัสไว้ให้ ทีมงานหาเจอเลย
    var text by rememberDraft(path, about?.let { "เรื่องออเดอร์ #$it " }.orEmpty())
    var stickers by remember { mutableStateOf(false) }
    val pending = Outbox.pending(path)
    var help by remember { mutableStateOf<List<HelpTopic>?>(null) }
    var kase by remember { mutableStateOf<TeamCase?>(null) }
    // เรื่องที่เลือกในเมนูช่วยเหลือ (ส่งไปกับข้อความแรก = หัวข้อเคส)
    var topic by rememberSaveable { mutableStateOf<String?>(null) }
    val asking = help != null && topic == null
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    // ข้อความล่าสุดของทีมงานที่เห็นแล้ว (null = เพิ่งเปิดห้อง ยังไม่ดัง)
    var heard by remember { mutableStateOf<String?>(null) }
    var peerSeen by remember { mutableStateOf(0L) }
    val pics = remember(messages) { messages.orEmpty().filter { it.kind == "image" }.map { ChatPic(it.id, "/team-chat/photos/${it.id}", if (it.mine) "คุณ" else "ทีมงาน", it.createdAt) } }
    val actions = remember { ChatActions() }
    val spots = remember { RowSpots() }
    fun who(q: ChatQuote) = if (q.mine) "คุณ" else q.authorName ?: "ทีมงาน"
    fun quoteFor(id: String) = messages?.firstOrNull { it.id == id }?.quote
    // ห้องทีมงานตอบกลับและคัดลอกได้ แต่ยกเลิกข้อความไม่ได้
    fun menu(m: TeamMessage) = if (m.kind == "system" || m.kind == "unsent") null else MessageMenu(actions, m.quote, open = !asking, copy = m.body.takeIf { (m.kind ?: "text") == "text" })
    fun photoMenu(p: ChatPic) = messages?.firstOrNull { it.id == p.id }?.let(::menu)
    val photos = rememberChatPhotos(pics, ::photoMenu)

    suspend fun load() {
        try {
            val r = Api.get<TeamChatResponse>("/team-chat")
            val list = r.messages
            help = r.help
            kase = r.kase
            peerSeen = r.peerSeenAt ?: 0
            if (r.kase?.open == true) topic = null
            val newest = list.lastOrNull { !it.mine }?.id.orEmpty()
            if (heard != null && newest.isNotEmpty() && newest != heard) Sounds.play(Sounds.Name.Chat)
            heard = newest
            if (messages != list) messages = list
            Outbox.settle(path, list.map { it.id })
            error = null
        } catch (e: CancellationException) { throw e } catch (e: Exception) { if (messages == null) error = e.message }
    }

    fun send() {
        error = null
        Outbox.send(path, text, topic, replyTo = actions.take())
        text = ""
        haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
    }

    fun rate(no: Int, stars: Int, note: String) {
        if (busy) return
        scope.launch {
            busy = true
            try {
                Api.postUnit("/team-chat/cases/$no/rate", mapOf("stars" to stars, "note" to note))
                error = null
                load()
            } catch (e: CancellationException) { throw e } catch (e: Exception) { error = e.message } finally { busy = false }
        }
    }

    fun clearChat() {
        if (busy) return
        scope.launch {
            busy = true
            try { Api.delete("/team-chat/chat"); error = null; load() } catch (e: CancellationException) { throw e } catch (e: Exception) { error = e.message } finally { busy = false }
        }
    }

    val typing = rememberLiveRoom(if (userId == null) null else "/team-chat/ws", text) { load() }
    OnSent(path) { load() }
    // มีเมนูช่วยเหลือหรือช่องให้ดาวต่อท้าย: ท้ายห้องคืออันนั้น จึงเห็นก่อน
    val follow = rememberFollowChat(listState, messages?.let { it.lastOrNull { m -> !m.mine && m.kind != "system" }?.id.orEmpty() }, pending.size)
    val focus = rememberReplyFocus(actions)
    Jumps(actions, listState, follow, spots)
    // ออกจากห้องแล้วให้ตัวเลขยังไม่อ่านในแท็บอัปเดต
    DisposableEffect(Unit) { onDispose { AppState.scope.launch { AppState.session.reload() } } }

    Column(Modifier.fillMaxSize().background(c.bgSoft).imePadding()) {
        val album: @Composable RowScope.() -> Unit = { if (pics.isNotEmpty()) IconButton({ photos.all = true }) { Icon(Icons.Outlined.PhotoLibrary, "รูปในแชท", tint = c.ink) } }
        if (phone) PhoneBar(TEAM_NAME, backAction(), actions = album) else TopBar(TEAM_NAME, onBack = backAction(), actions = album)
        if (userId == null) { LoginRequired("ยังไม่ได้เข้าสู่ระบบ", "เข้าสู่ระบบเพื่อแชทกับทีมงาน"); return@Column }
        val list = messages
        Box(Modifier.weight(1f).fillMaxWidth(), Alignment.TopCenter) {
            if (list == null) { if (error == null) Loading(Modifier.padding(top = 80.dp)) }
            else if (list.isEmpty() && pending.isEmpty() && !asking) Column(Modifier.padding(start = 32.dp, end = 32.dp, top = 48.dp), Arrangement.spacedBy(14.dp), Alignment.CenterHorizontally) {
                Pinto(64.dp, ink = c.brand)
                Text("มีปัญหาหรือสงสัยอะไร พิมพ์บอกได้เลย\nทีมงานตอบแล้วจะมีแจ้งเตือน · แชทลบเอง 48 ชม. หลังปิดเคส", style = KType.footnote, color = c.muted, textAlign = TextAlign.Center)
            }
            else LazyColumn(Modifier.fillMaxSize(), listState, PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                val marks = receiptMarks(list.filter { it.kind != "system" }, { it.id }, { it.mine }) { peerSeen >= it.createdAt }
                val runs = PhotoRuns(list) { m -> if (m.kind == "image") (if (m.mine) "me" else m.authorName.orEmpty()) to m.createdAt else null }
                spots.start()
                list.forEach { spots.add(it.id) }
                runs.starts.forEach { (at, n) -> for (k in at + 1 until at + n) spots.same(list[k].id, list[at].id) }
                itemsIndexed(list, key = { _, m -> m.id }) { i, m ->
                    if (i in runs.inside) return@itemsIndexed
                    val next = list.getOrNull(i + 1)?.takeIf { it.kind != "system" }
                    val joined = m.kind != "system" && marks[m.id] == null && next != null && sameGroup(m.mine, m.createdAt, next.mine, next.createdAt)
                    Column(Modifier.padding(bottom = if (joined) 0.dp else 8.dp)) {
                        if (i == 0 || !sameDay(list[i - 1].createdAt, m.createdAt)) DayDivider(m.createdAt)
                        if (m.kind == "system") Text("${m.body} · ${timeText(m.createdAt)}", style = KType.caption, color = c.muted, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
                        else if (i in runs.starts) Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            val run = list.subList(i, i + runs.starts.getValue(i))
                            PhotoRow(pics.filter { p -> run.any { it.id == p.id } }, ::photoMenu, actions.hit, photos::open)
                            Text(timeText(run.last().createdAt), style = KType.caption, color = c.muted)
                        }
                        else SayBubble(m.body, m.mine, if (joined) null else (if (m.mine) "" else m.authorName?.let { "$it · " }.orEmpty()) + timeText(m.createdAt), marks[m.id], actions, ::who, m.reply, menu(m), unsent = if (m.kind == "unsent") who(m.quote) else null, sticker = Sticker.of(m.sticker))
                    }
                }
                itemsIndexed(pending, key = { _, p -> p.id }) { i, p -> PendingSay(p, pending.getOrNull(i + 1), actions, ::who, ::quoteFor) { text = it } }
                if (typing && !asking) item(key = "typing") { TypingBubble(TEAM_NAME) }
                val k = kase
                val gone = k?.takeIf { !it.open && list.isNotEmpty() }?.deletesAt
                if (gone != null) item(key = "closed") { ClosedChatRow(gone, busy) { clearChat() } }
                if (k != null && !k.open && (k.canRate || k.stars != null)) item(key = "rate${k.no}") { RateCase(k, busy) { stars, note -> rate(k.no, stars, note) } }
                val topics = help
                if (asking && topics != null) item(key = "help") { HelpMenu(topics) { topic = it } }
            }
            if (!asking) JumpButton(follow, Modifier.align(Alignment.BottomEnd))
        }
        if (list == null || asking) { Box(Modifier.navigationBarsPadding()) { ErrorBanner(error) }; return@Column }
        Column(Modifier.fillMaxWidth().background(c.surface).navigationBarsPadding().padding(horizontal = 16.dp, vertical = 8.dp), Arrangement.spacedBy(8.dp)) {
            ErrorBanner(error)
            ReplyBar(actions, who = ::who)
            Row(verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Box(Modifier.weight(1f)) {
                    BasicTextField(
                        value = text, onValueChange = { text = it.take(1000) }, textStyle = KType.body.copy(color = c.ink), maxLines = 4, cursorBrush = SolidColor(c.brand),
                        modifier = Modifier.fillMaxWidth().focusRequester(focus).onFocusChanged { if (it.isFocused) { stickers = false } }.heightIn(min = 48.dp).clip(RoundedCornerShape(24.dp)).background(c.fill).padding(start = 16.dp, end = 46.dp, top = 12.dp, bottom = 12.dp).semantics { contentDescription = "พิมพ์ข้อความถึงทีมงาน" },
                        decorationBox = { inner ->
                            if (text.isEmpty()) Text("พิมพ์ข้อความถึงทีมงาน", style = KType.body, color = c.muted)
                            inner()
                        },
                    )
                    StickerButton(stickers, Modifier.align(Alignment.BottomEnd)) { stickers = it }
                }
                val canSend = text.isNotBlank()
                Box(
                    Modifier.size(48.dp).clip(CircleShape).background(if (canSend) c.brand else c.muted.copy(alpha = 0.5f)).clickable(enabled = canSend, role = Role.Button) { send() },
                    Alignment.Center,
                ) { Icon(Icons.Filled.ArrowUpward, "ส่งข้อความ", tint = Color.White) }
            }
            if (stickers) StickerPanel { error = null; Outbox.send(path, it.text, topic, replyTo = actions.take(), sticker = it.code) }
        }
    }
}

// ---------------- ป้ายรีวิว ----------------

/** ป้ายที่แตะตอนรีวิว (รหัสตรงกับ shared/review-tags.ts) */
private val REVIEW_TAGS = linkedMapOf("tasty" to "อร่อย", "generous" to "ได้เยอะ", "fast" to "เร็ว", "kind" to "ใจดี")

/** ป้ายที่แอปรู้จัก เรียงตามลำดับมาตรฐาน: รหัส → คำ */
val reviewTagNames: Map<String, String> get() = REVIEW_TAGS

/** ส่งเรียงตามลำดับมาตรฐาน */
fun reviewTagCodes(tags: Set<String>): List<String> = REVIEW_TAGS.keys.filter { it in tags }

/** ชิปเลือกป้าย เลือกได้หลายอัน ไม่บังคับ */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ReviewTagPicker(tags: Set<String>, onChange: (Set<String>) -> Unit, modifier: Modifier = Modifier, align: Alignment.Horizontal = Alignment.Start) {
    FlowRow(modifier, horizontalArrangement = Arrangement.spacedBy(8.dp, align), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        REVIEW_TAGS.forEach { (code, title) -> NoteChip(title, code in tags) { onChange(if (code in tags) tags - code else tags + code) } }
    }
}

/** ป้ายในรีวิวที่เขียนแล้ว · ป้ายที่แอปรุ่นนี้ไม่รู้จักไม่แสดง */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ReviewTagLine(tags: List<String>?) {
    val c = K.colors
    val known = tags.orEmpty().mapNotNull { REVIEW_TAGS[it] }
    if (known.isEmpty()) return
    FlowRow(Modifier.semantics(mergeDescendants = true) {}, horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        known.forEach { Text(it, style = KType.caption.medium(), color = c.muted, modifier = Modifier.clip(CircleShape).background(c.fill).padding(horizontal = 9.dp, vertical = 3.dp)) }
    }
}
