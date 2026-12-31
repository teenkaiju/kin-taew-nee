package com.kintaewnee.customer.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowDownward
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import com.kintaewnee.customer.store.Outbox
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType
import com.kintaewnee.customer.ui.theme.semibold
import kotlinx.coroutines.flow.filter
import kotlinx.coroutines.launch

// ชิ้นส่วนของห้องแชททุกห้อง: ข้อความรอส่ง ร่าง ลิงก์ในข้อความ และการตามข้อความใหม่ · คู่กับ ChatRoomParts.tsx และ ChatRoomParts.swift
// ไฟล์นี้เหมือนกันทั้งแอปลูกค้าและแอปร้าน

/** ข้อความในช่องพิมพ์ของห้องนี้: ออกจากห้องแล้วกลับมายังอยู่ · first = ข้อความตั้งต้นที่หน้าอื่นใส่มาให้ */
@Composable
fun rememberDraft(path: String, first: String = ""): MutableState<String> {
    val text = rememberSaveable(path) { mutableStateOf(first.ifEmpty { Outbox.draft(path) }) }
    LaunchedEffect(path, text.value) { Outbox.keepDraft(path, text.value) }
    return text
}

/** ข้อความของเราในห้องนี้ส่งถึงแล้ว: โหลดห้องใหม่ทันที */
@Composable
fun OnSent(path: String, load: suspend () -> Unit) {
    val fresh by rememberUpdatedState(load)
    LaunchedEffect(path) { Outbox.sent.filter { it == path }.collect { fresh() } }
}

private val chatLink = Regex("""(https?://[^\s<>"'“”]+)|((?<!\d)0\d{1,2}[- ]?\d{3}[- ]?\d{3,4}(?!\d))""")

/** ข้อความที่กดลิงก์และเบอร์โทรได้ (กติกาเดียวกับ Rich บนเว็บ) */
fun richText(text: String): AnnotatedString {
    val style = TextLinkStyles(SpanStyle(textDecoration = TextDecoration.Underline))
    return buildAnnotatedString {
        append(text)
        for (m in chatLink.findAll(text)) {
            val web = m.groups[1] != null
            // จุดหรือวงเล็บปิดท้ายประโยคไม่ใช่ส่วนของที่อยู่
            val hit = if (web) m.value.trimEnd('.', ',', ';', ':', '!', '?', ')', ']', '}', 'ๆ', 'ฯ') else m.value
            addLink(LinkAnnotation.Url(if (web) hit else "tel:" + hit.filter { it.isDigit() }, style), m.range.first, m.range.first + hit.length)
        }
    }
}

/** ใต้ข้อความที่ยังไม่อยู่ในห้อง: กำลังส่ง · รอเน็ต · ส่งไม่สำเร็จ (ส่งใหม่/แก้ และลบ) · next = ข้อความรอส่งถัดไป (สถานะเดียวกันบอกครั้งเดียวที่ตัวท้าย) */
@Composable
fun PendingNote(item: Outbox.Item, next: Outbox.Item?, onEdit: (Outbox.Item) -> Unit) {
    val c = K.colors
    if (item.state != Outbox.State.Failed) {
        if (next != null && next.state != Outbox.State.Failed) return
        val said = when {
            item.state == Outbox.State.Sent -> "ส่งแล้ว"
            item.state == Outbox.State.Sending -> "กำลังส่ง"
            Outbox.online -> "กำลังลองส่งใหม่"
            else -> "รอเน็ต จะส่งให้เอง"
        }
        Text(said, style = KType.caption, color = c.muted)
        return
    }
    val photo = Outbox.photo(item.id) != null
    Row(verticalAlignment = Alignment.CenterVertically) {
        Text(item.error ?: if (photo) "ส่งรูปไม่สำเร็จ" else "ส่งไม่สำเร็จ", Modifier.weight(1f, fill = false), style = KType.caption, color = c.bad, textAlign = TextAlign.End)
        // เซิร์ฟเวอร์ไม่รับข้อความนี้: ส่งซ้ำก็ไม่ผ่าน ให้แก้ก่อน
        if (item.error != null && !photo && item.sticker == null) NoteLink("แก้ข้อความ") { Outbox.drop(item.id); onEdit(item) }
        else NoteLink("ส่งใหม่") { Outbox.retry(item.id) }
        NoteLink("ลบ") { Outbox.drop(item.id) }
    }
}

@Composable
private fun NoteLink(title: String, onClick: () -> Unit) = Box(Modifier.heightIn(min = 48.dp).clickable(role = Role.Button, onClick = onClick).padding(horizontal = 8.dp), Alignment.Center) {
    Text(title, style = KType.caption.semibold().copy(textDecoration = TextDecoration.Underline), color = K.colors.bad)
}

/** ตามข้อความใหม่เหมือนแชททั่วไป
 *  - อยู่ท้ายแชท: ข้อความใหม่เข้ามา รูปโหลดเสร็จ หรือแป้นพิมพ์เปิด = เลื่อนตาม
 *  - กำลังอ่านข้อความเก่า: จอไม่ขยับ ขึ้นปุ่มบอกจำนวนข้อความใหม่ · เรากดส่งเอง = ไปท้ายแชทเสมอ */
@Stable
class FollowChat(private val list: LazyListState, private val reversed: Boolean) {
    /** อยู่ท้ายแชท */
    var stick by mutableStateOf(true)
    var fresh by mutableIntStateOf(0)

    suspend fun toEnd() {
        stick = true
        fresh = 0
        val total = list.layoutInfo.totalItemsCount
        if (total > 0) list.scrollToItem(if (reversed) 0 else total - 1)
    }

    /** ไปที่แถวหนึ่ง (แตะข้อความเดิม): หยุดตามท้ายแชทก่อน ไม่งั้นโดนดึงกลับ */
    suspend fun goTo(index: Int, offset: Int, calm: Boolean, px: Int) {
        stick = false
        if (calm) list.scrollToItem(index, offset) else list.animateScrollToItem(index, offset)
        stick = near(px)
    }

    fun near(px: Int): Boolean {
        if (reversed) return list.firstVisibleItemIndex == 0 && list.firstVisibleItemScrollOffset < px
        val info = list.layoutInfo
        val last = info.visibleItemsInfo.lastOrNull() ?: return true
        return last.index >= info.totalItemsCount - 1 && last.offset + last.size - info.viewportEndOffset < px
    }
}

/** newest = รหัสข้อความล่าสุดของอีกฝั่ง (null = ยังโหลดไม่เสร็จ) · pending = จำนวนข้อความรอส่ง · reversed = รายการเรียงจากล่างขึ้นบน */
@Composable
fun rememberFollowChat(list: LazyListState, newest: String?, pending: Int, reversed: Boolean = false): FollowChat {
    val follow = remember(list) { FollowChat(list, reversed) }
    val px = with(LocalDensity.current) { 120.dp.roundToPx() }
    LaunchedEffect(follow) {
        snapshotFlow {
            val info = list.layoutInfo
            // จำนวนแถว ความสูงของแถวล่าสุด และความสูงของห้อง เปลี่ยน = ต้องเช็กว่ายังเห็นท้ายแชทไหม
            listOf(info.totalItemsCount, info.viewportEndOffset, info.visibleItemsInfo.sumOf { it.size }, if (follow.near(px)) 1 else 0, if (list.isScrollInProgress) 1 else 0)
        }.collect { s ->
            when {
                s[3] == 1 -> { follow.stick = true; follow.fresh = 0 }
                s[4] == 1 -> follow.stick = false // คนเลื่อนขึ้นไปอ่านของเก่า
                follow.stick -> follow.toEnd()
            }
        }
    }
    var seen by remember(list) { mutableStateOf<String?>(null) }
    LaunchedEffect(newest) {
        if (seen != null && newest != null && newest != seen && !follow.stick) follow.fresh++
        seen = newest
    }
    var sending by remember(list) { mutableIntStateOf(pending) }
    LaunchedEffect(pending) {
        if (pending > sending) follow.toEnd()
        sending = pending
    }
    return follow
}

/** ปุ่มลอย: ไปข้อความล่าสุด · มีข้อความใหม่ระหว่างอ่านของเก่า = บอกจำนวน */
@Composable
fun JumpButton(follow: FollowChat, modifier: Modifier = Modifier) {
    if (follow.stick) return
    val c = K.colors
    val scope = rememberCoroutineScope()
    val n = follow.fresh
    Row(
        modifier.padding(12.dp).shadow(4.dp, CircleShape).clip(CircleShape).background(if (n > 0) c.ink else c.surface).clickable(role = Role.Button) { scope.launch { follow.toEnd() } }
            .semantics(mergeDescendants = true) { contentDescription = if (n > 0) "ข้อความใหม่ $n ข้อความ ไปข้อความล่าสุด" else "ไปข้อความล่าสุด" }
            .heightIn(min = 48.dp).widthIn(min = 48.dp).padding(horizontal = if (n > 0) 16.dp else 0.dp),
        Arrangement.spacedBy(6.dp, Alignment.CenterHorizontally), Alignment.CenterVertically,
    ) {
        if (n > 0) Text("ข้อความใหม่ $n", style = KType.subheadline.semibold(), color = c.onInk)
        Icon(Icons.Filled.ArrowDownward, null, Modifier.size(20.dp), tint = if (n > 0) c.onInk else c.ink)
    }
}
