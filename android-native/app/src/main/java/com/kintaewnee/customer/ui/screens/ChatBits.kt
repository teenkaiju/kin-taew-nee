package com.kintaewnee.customer.ui.screens

import android.os.SystemClock
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Image
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import coil.ImageLoader
import coil.compose.AsyncImage
import coil.compose.SubcomposeAsyncImage
import com.kintaewnee.customer.api.Api
import com.kintaewnee.customer.api.AskRow
import com.kintaewnee.customer.api.ChatRow
import com.kintaewnee.customer.api.ChatSocket
import com.kintaewnee.customer.api.ChatsResponse
import com.kintaewnee.customer.api.TeamChatRow
import com.kintaewnee.customer.store.Outbox
import com.kintaewnee.customer.ui.Routes
import com.kintaewnee.customer.ui.components.InfoDialog
import com.kintaewnee.customer.ui.components.LocalScreen
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType
import com.kintaewnee.customer.ui.theme.semibold
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

// ชิ้นส่วนแชทที่ใช้ร่วมกันทุกห้อง: ส่งแล้ว/อ่านแล้ว ใครพิมพ์ล่าสุด การจัดกลุ่มข้อความ ลบแชท และสายสดของห้อง
// กติกาอยู่ใน docs/CHAT-UI.md · คู่กับ ChatBits.swift และ ChatBits.tsx

/** ✓ ส่งแล้ว · ✓✓ อ่านแล้ว · มีคำกำกับเสมอ (ในรายการแชทเหลือเครื่องหมาย แต่ TalkBack อ่านคำ) */
@Composable
fun Receipt(read: Boolean, word: Boolean = true) {
    val c = K.colors
    val said = if (read) "อ่านแล้ว" else "ส่งแล้ว"
    val color = if (!read) c.muted else if (c.dark) Color(0xFF7DD3FC) else Color(0xFF0369A1)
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
        if (word) Text(said, style = if (read) KType.caption.semibold() else KType.caption, color = color)
    }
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

/** อีกฝั่งกำลังพิมพ์ */
@Composable
fun TypingBubble(name: String) {
    val c = K.colors
    val shape = RoundedCornerShape(18.dp)
    Row(Modifier.fillMaxWidth()) {
        Text("กำลังพิมพ์…", style = KType.body, color = c.muted, modifier = Modifier.semantics { contentDescription = "$name กำลังพิมพ์" }.clip(shape).background(c.surface).border(1.dp, c.line, shape).padding(horizontal = 14.dp, vertical = 10.dp))
    }
}

/** ข้อความในห้องทีมงานและห้องถามร้าน · กรอบกว้างตามข้อความ · meta = เวลา (null = มีข้อความต่อในกลุ่มเดียวกัน) · มือถือข้อความเราสีส้ม จอกว้างสีเข้ม */
@Composable
fun SayBubble(text: String, mine: Boolean, meta: String?, read: Boolean?, faint: Boolean = false) {
    val c = K.colors
    val phone = !LocalScreen.current.wide
    val shape = RoundedCornerShape(topStart = 18.dp, topEnd = 18.dp, bottomStart = if (mine) 18.dp else 4.dp, bottomEnd = if (mine) 4.dp else 18.dp)
    Row(Modifier.fillMaxWidth(), if (mine) Arrangement.End else Arrangement.Start) {
        Column(Modifier.widthIn(max = 300.dp), horizontalAlignment = if (mine) Alignment.End else Alignment.Start) {
            Text(
                richText(text), style = KType.body, color = if (faint) c.muted else if (!mine) c.ink else if (phone) Color.White else c.onInk,
                modifier = Modifier.clip(shape).background(if (!mine || faint) c.surface else if (phone) c.brand else c.ink).then(if (mine || phone) Modifier else Modifier.border(1.dp, c.line, shape))
                    .padding(horizontal = 14.dp, vertical = 10.dp),
            )
            if (meta != null) Row(Modifier.padding(top = 4.dp), Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
                Text(meta, style = KType.caption, color = c.muted)
                if (read != null) Receipt(read)
            }
        }
    }
}

/** ข้อความรอส่งต่อท้ายห้อง (ทุกห้องของลูกค้า) */
@Composable
fun PendingSay(p: Outbox.Item, next: Outbox.Item?, onEdit: (String) -> Unit) {
    val photo = Outbox.photo(p.id)
    Column(Modifier.fillMaxWidth().padding(bottom = 4.dp), Arrangement.spacedBy(4.dp), Alignment.End) {
        Box(Modifier.alpha(if (p.state == Outbox.State.Sent || p.state == Outbox.State.Failed) 1f else 0.6f)) {
            if (photo != null) AsyncImage(photo.preview, "รูปที่กำลังส่ง", Modifier.size(200.dp).clip(RoundedCornerShape(16.dp)), contentScale = ContentScale.Crop)
            else SayBubble(p.body, true, null, null)
        }
        PendingNote(p, next, onEdit)
    }
}

/** รูปในแชท: เห็นเต็มรูปทั้งแนวตั้งและแนวนอน ไม่เกิน 220×300 */
@Composable
fun ChatThumb(url: String, loader: ImageLoader, label: String) {
    val c = K.colors
    SubcomposeAsyncImage(
        model = url, imageLoader = loader, contentDescription = null, modifier = Modifier.clip(RoundedCornerShape(16.dp)).background(c.fill),
        loading = { Box(Modifier.size(200.dp), Alignment.Center) { CircularProgressIndicator(Modifier.size(20.dp), color = c.brand, strokeWidth = 2.dp) } },
        error = { Box(Modifier.size(200.dp), Alignment.Center) { Icon(Icons.Outlined.Image, label, tint = c.muted) } },
        success = { s ->
            val real = s.painter.intrinsicSize
            val k = minOf(220f / real.width, 300f / real.height)
            Image(s.painter, label, Modifier.size((real.width * k).dp, (real.height * k).dp), contentScale = ContentScale.Fit)
        },
    )
}

/** รูปที่คนส่งถ่ายตอนส่งถึง · อยู่ในแชทออเดอร์ (ลบพร้อมแชท) เปิดไม่ได้ = ไม่แสดง · คู่กับ DeliveredPhoto.swift */
@Composable
fun DeliveredPhoto(orderId: String, photoId: String) {
    val ctx = LocalContext.current
    val loader = remember { ImageLoader.Builder(ctx).okHttpClient(Api.authedHttp).build() }
    val url = Api.url("/orders/$orderId/messages/$photoId/photo")
    var viewing by remember { mutableStateOf(false) }
    SubcomposeAsyncImage(
        model = url, imageLoader = loader, contentDescription = null, loading = {}, error = {},
        success = { s ->
            Box(Modifier.widthIn(max = 420.dp).fillMaxWidth().clip(RoundedCornerShape(20.dp)).clickable(onClickLabel = "ดูรูปเต็ม", role = Role.Button) { viewing = true }) {
                // ของมักวางอยู่ด้านล่างของรูป จึงตัดจากด้านบน
                Image(s.painter, "รูปตอนส่งถึง", Modifier.fillMaxWidth().aspectRatio(4f / 3f), Alignment.BottomCenter, ContentScale.Crop)
                Text("รูปตอนส่งถึง", style = KType.footnote.semibold(), color = Color.White, modifier = Modifier.align(Alignment.BottomStart).padding(10.dp).clip(CircleShape).background(Color.Black.copy(alpha = 0.66f)).padding(horizontal = 12.dp, vertical = 5.dp).clearAndSetSemantics {})
            }
        },
    )
    if (viewing) PhotoViewer(url, loader) { viewing = false }
}

// ---------- รายการแชท ----------

/** แถวในหน้ารวมแชท: ทุกชนิดปนกัน ล่าสุดอยู่บน เหมือนแอปแชททั่วไป */
sealed interface ChatEntry {
    val id: String
    val at: Long
    val name: String
    val shopId: String?
    val unread: Int
    val last: TeamChatRow.Last?
    val route: String
    /** ที่อยู่ API สำหรับลบแชทฝั่งเรา (DELETE) · ห้องทีมงานลบจากในห้อง */
    val path: String?
    /** ป้ายเล็กข้างชื่อ */
    val tag: String?
    val empty: String

    data class Order(val r: ChatRow) : ChatEntry {
        override val id get() = "chat-${r.orderId}"
        override val at get() = r.lastAt ?: r.createdAt
        override val name get() = r.shopName
        override val shopId get() = r.shopId
        override val unread get() = r.unread
        override val last get() = r.lastBody?.let { TeamChatRow.Last(it, r.lastMine, at, r.lastRead) }
        override val route get() = Routes.chat(r.orderId)
        override val path get() = "/orders/${r.orderId}/chat"
        override val tag get() = "#${r.code}"
        override val empty get() = "แตะเพื่อทักร้าน"
    }

    data class Ask(val a: AskRow) : ChatEntry {
        override val id get() = "ask-${a.shopId}"
        override val at get() = a.lastAt
        override val name get() = a.shopName
        override val shopId get() = a.shopId
        override val unread get() = a.unread
        override val last get() = a.last
        override val route get() = Routes.ask(a.shopId)
        override val path get() = "/shops/${a.shopId}/ask"
        override val tag get() = "ยังไม่สั่ง"
        override val empty get() = "แตะเพื่อถามร้าน"
    }

    data class Team(val t: TeamChatRow) : ChatEntry {
        override val id get() = "chat-team"
        override val at get() = t.last?.at ?: 0
        override val name get() = TEAM_NAME
        override val shopId: String? get() = null
        override val unread get() = t.unread
        override val last get() = t.last
        override val route get() = Routes.team()
        override val path: String? get() = null
        override val tag: String? get() = null
        override val empty get() = "มีปัญหาหรือสงสัยอะไร ทักทีมงานได้"
    }
}

fun chatEntries(d: ChatsResponse): List<ChatEntry> = (d.chats.map { ChatEntry.Order(it) } + d.asks.map { ChatEntry.Ask(it) } + ChatEntry.Team(d.team ?: TeamChatRow())).sortedByDescending { it.at }

/** ข้อความล่าสุด บอกเสมอว่าใครพิมพ์: "✓✓ คุณ: โอเค" หรือ "ร้าน: มีครับ" */
@Composable
fun LastLine(e: ChatEntry, style: TextStyle, color: Color, modifier: Modifier = Modifier) = Row(modifier, Arrangement.spacedBy(4.dp), Alignment.CenterVertically) {
    val last = e.last
    val read = last?.read
    if (last != null && last.mine && read != null) Receipt(read, word = false)
    val who = if (last?.mine == true) "คุณ" else if (e is ChatEntry.Team) "ทีมงาน" else "ร้าน"
    Text(if (last == null) e.empty else "$who: ${last.body}", style = style, color = color, maxLines = 1, overflow = TextOverflow.Ellipsis)
}

/** ถามก่อนลบ แล้วลบ · หายจากฝั่งเราเท่านั้น ร้านยังเห็น · ร้านทักใหม่ = แชทกลับมา */
@Composable
fun DeleteChatDialog(path: String, name: String, onClose: () -> Unit, onDone: () -> Unit) {
    val c = K.colors
    val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }
    var failed by remember { mutableStateOf<String?>(null) }
    if (failed != null) return InfoDialog("ลบแชทไม่ได้", failed, onClose)
    AlertDialog(
        onDismissRequest = { if (!busy) onClose() }, containerColor = c.surface,
        title = { Text("ลบแชทกับ$name?", style = KType.headline, color = c.ink) },
        text = { Text("ข้อความจะหายจากฝั่งคุณและเอากลับมาไม่ได้ ร้านยังเห็นข้อความเดิม ถ้าร้านทักมาใหม่ แชทจะกลับมา", style = KType.subheadline, color = c.muted) },
        confirmButton = {
            TextButton(enabled = !busy, onClick = {
                busy = true
                scope.launch {
                    try {
                        Api.delete(path)
                        Api.forgetRecent()
                        onClose()
                        onDone()
                    } catch (e: CancellationException) { throw e } catch (e: Exception) { failed = e.message ?: "ลองใหม่อีกครั้ง" }
                    busy = false
                }
            }) { Text(if (busy) "กำลังลบ…" else "ลบแชท", color = c.bad, style = KType.callout) }
        },
        dismissButton = { TextButton(onClick = onClose, enabled = !busy) { Text("ยกเลิก", color = c.ink, style = KType.callout) } },
    )
}

// ---------- สายสด ----------

/** สายสดของห้อง (ออเดอร์ ทีมงาน ถามก่อนสั่ง): มีของใหม่แล้วโหลดทันที · ไม่มีสาย = ดึงทุก every มิลลิวินาที · path null = ไม่ต้องดูแล้ว
 *  คืนค่า true ตอนอีกฝั่งกำลังพิมพ์ · draft = ข้อความที่กำลังพิมพ์ (บอกอีกฝั่งให้เอง) */
@Composable
fun rememberLiveRoom(path: String?, draft: String = "", every: Long = 5000, load: suspend () -> Unit): Boolean {
    val scope = rememberCoroutineScope()
    val owner = LocalLifecycleOwner.current
    val live = remember(path) { ChatSocket(scope) }
    val fresh by rememberUpdatedState(load)
    var typing by remember(path) { mutableStateOf(false) }
    LaunchedEffect(live, owner) {
        if (path == null) return@LaunchedEffect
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
                    delay(every)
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
