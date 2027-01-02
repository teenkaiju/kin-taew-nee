package com.kintaewnee.customer.ui.screens

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.provider.Settings
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.core.animate
import androidx.compose.animation.core.tween
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.calculateCentroid
import androidx.compose.foundation.gestures.calculatePan
import androidx.compose.foundation.gestures.calculateZoom
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.detectVerticalDragGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.Reply
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.FileDownload
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.positionChanged
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import coil.compose.AsyncImage
import com.kintaewnee.customer.store.ChatPhotoStore
import com.kintaewnee.customer.store.Outbox
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType
import com.kintaewnee.customer.ui.theme.semibold
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.ZonedDateTime
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

// รูปในแชททุกห้อง (docs/CHAT-UI.md ข้อ 7) · คู่กับ ChatPhotos.swift และ ChatPhotos.tsx (ไฟล์นี้เหมือนกันทั้งแอปลูกค้าและแอปร้าน)
// ในห้องโหลดเฉพาะรูปเล็ก · แตะแล้วค่อยโหลดรูปเต็มและปัดดูทุกรูปในห้องได้ · เลือกส่งได้ครั้งละ 10 รูป
// สลิปไม่อยู่ในนี้ เปิดดูแยก

/** รูปหนึ่งรูปในห้อง */
data class ChatPic(
    val id: String,
    /** ที่อยู่รูปเต็ม นับจากหลัง /api (ต่อ ?s=1 = รูปเล็ก) */
    val path: String,
    val who: String,
    val at: Long,
    val w: Int? = null,
    val h: Int? = null,
    /** รูปในเครื่องที่กำลังส่ง (Uri หรือ Bitmap ที่ Coil เปิดได้) */
    val local: Any? = null,
    val sending: Sending? = null,
) {
    /** กำลังส่ง: รอส่ง · กำลังส่ง · ส่งไม่ไป (แตะเพื่อส่งใหม่) */
    enum class Sending { Waiting, Now, Failed }
}

/** รูปในคิวรอส่ง */
private fun ChatPic(item: Outbox.Item, photo: Outbox.Photo) = ChatPic(
    item.id, "", "คุณ", item.at, local = photo.preview,
    sending = when (item.state) {
        Outbox.State.Failed -> ChatPic.Sending.Failed
        Outbox.State.Sending -> if (item.tries > 0) ChatPic.Sending.Now else ChatPic.Sending.Waiting
        Outbox.State.Queued -> ChatPic.Sending.Waiting
        Outbox.State.Sent -> null
    },
)

/** ห่างจากรูปก่อนหน้าไม่เกินนี้ถือว่าส่งมาด้วยกัน (วินาที) */
const val PHOTO_GAP = 60L

private val BANGKOK = ZoneId.of("Asia/Bangkok")
private fun clock(sec: Long): ZonedDateTime = Instant.ofEpochSecond(sec).atZone(BANGKOK)

/** จำนวนรูปตั้งแต่ตำแหน่ง i ที่อยู่แถวเดียวกัน (ไม่ใช่รูป = 0) · กติกาเดียวกับ photoRun ใน src/lib/photo-groups.ts · photo = คืนค่าเมื่อเป็นรูป: ใครส่ง และเวลา */
fun <T> photoRun(list: List<T>, i: Int, photo: (T) -> Pair<String, Long>?): Int {
    var last = photo(list[i]) ?: return 0
    var n = i + 1
    while (n < list.size) {
        val next = photo(list[n]) ?: break
        if (next.first != last.first || next.second - last.second > PHOTO_GAP || clock(next.second).toLocalDate() != clock(last.second).toLocalDate()) break
        last = next
        n++
    }
    return n - i
}

/** แถวที่วาดจริง: รูปที่ติดกันรวมเป็นแถวเดียว ข้อความอื่นแถวละหนึ่ง */
class PhotoRuns<T>(list: List<T>, photo: (T) -> Pair<String, Long>?) {
    /** ตำแหน่งแรกของแถวรูป → จำนวนรูป */
    val starts: Map<Int, Int>
    /** รูปที่อยู่ในแถวของรูปก่อนหน้าแล้ว ไม่ต้องวาดซ้ำ */
    val inside: Set<Int>

    init {
        val s = mutableMapOf<Int, Int>()
        val x = mutableSetOf<Int>()
        var i = 0
        while (i < list.size) {
            val n = photoRun(list, i, photo)
            if (n > 0) {
                s[i] = n
                for (k in i + 1 until i + n) x += k
            }
            i += max(n, 1)
        }
        starts = s
        inside = x
    }
}

/** ย่อให้พอดีกรอบ 180×160 โดยไม่ตัดรูปและไม่ขยายเกินจริง */
private fun fitPhoto(w: Int, h: Int): DpSize {
    if (w <= 0 || h <= 0) return DpSize(160.dp, 160.dp)
    val k = min(1f, min(180f / w, 160f / h))
    return DpSize(max(44f, w * k).dp, max(44f, h * k).dp)
}

@Composable
private fun rememberCalm(): Boolean {
    val ctx = LocalContext.current
    return remember { Settings.Global.getFloat(ctx.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f }
}

// ---------- แถวรูปในห้อง ----------

/** รูปเดียวไม่ตัด · หลายรูปเป็นช่องละ 84 แถวเดียว ไม่เกิน 3 ช่อง ที่เหลือขึ้น "+จำนวน" */
@Composable
fun PhotoRow(pics: List<ChatPic>, menu: ((ChatPic) -> MessageMenu?)? = null, hit: String? = null, onOpen: (ChatPic) -> Unit = {}) {
    fun act(p: ChatPic) { if (p.sending == ChatPic.Sending.Failed) Outbox.retry(p.id) else if (p.local == null) onOpen(p) }
    val one = pics.singleOrNull()
    if (one != null) return HeldPhoto(menu?.invoke(one), hit == one.id) { long -> PhotoTile(one, if (one.w != null && one.h != null) fitPhoto(one.w, one.h) else null, 16.dp, onLong = long) { act(one) } }
    // รูปที่ส่งไม่ไปต้องเห็นเสมอ ไม่ซ่อนใน +จำนวน
    val shown = (pics.filter { it.sending == ChatPic.Sending.Failed } + pics.filter { it.sending != ChatPic.Sending.Failed }).take(3).map { it.id }.toSet()
    Row(Modifier.clip(RoundedCornerShape(16.dp)), Arrangement.spacedBy(3.dp)) {
        pics.filter { it.id in shown }.forEachIndexed { i, p ->
            HeldPhoto(menu?.invoke(p), hit == p.id) { long -> PhotoTile(p, DpSize(84.dp, 84.dp), 0.dp, more = if (i == 2 && pics.size > 3) pics.size - 2 else 0, onLong = long) { act(p) } }
        }
    }
}

/** รูปแต่ละรูปมีเมนูกดค้างของตัวเอง */
@Composable
private fun HeldPhoto(menu: MessageMenu?, hit: Boolean, tile: @Composable (onLong: (() -> Unit)?) -> Unit) {
    var on by remember { mutableStateOf(false) }
    Box(Modifier.hitGlow(hit)) {
        tile(if (menu == null || menu.empty) null else ({ on = true }))
        if (menu != null) MessageItems(menu, on) { on = false }
    }
}

/** size = null: รูปเก่าที่ไม่รู้ขนาด รู้ตอนโหลดเสร็จ · fill = ยืดเต็มช่องของตาราง (หน้ารวมรูป) */
@OptIn(ExperimentalFoundationApi::class)
@Composable
fun PhotoTile(pic: ChatPic, size: DpSize? = null, radius: Dp = 8.dp, more: Int = 0, fill: Boolean = false, label: String? = null, on: Boolean? = null, onLong: (() -> Unit)? = null, onClick: () -> Unit) {
    val c = K.colors
    var image by remember(pic.path) { mutableStateOf(if (pic.local != null) null else ChatPhotoStore.cached(pic.path, thumb = true)) }
    var failed by remember(pic.path) { mutableStateOf(false) }
    var round by remember(pic.path) { mutableIntStateOf(0) }
    var real by remember(pic.id) { mutableStateOf<DpSize?>(null) }
    LaunchedEffect(pic.path, round) {
        if (pic.local != null || image != null) return@LaunchedEffect
        failed = false
        image = ChatPhotoStore.load(pic.path, thumb = true)
        failed = image == null
    }
    val said = when {
        label != null -> label
        pic.sending == ChatPic.Sending.Failed -> "ส่งรูปไม่สำเร็จ แตะเพื่อส่งใหม่"
        pic.sending != null -> "รูปที่กำลังส่ง"
        failed -> "โหลดรูปไม่ได้ แตะเพื่อลองใหม่"
        else -> (if (pic.who == "คุณ") "รูปที่คุณส่ง" else "รูปจาก${pic.who}") + if (more > 0) " และอีก ${more - 1} รูป" else ""
    }
    val box = size ?: image?.let { fitPhoto(it.width, it.height) } ?: real ?: DpSize(160.dp, 160.dp)
    Box(
        (if (fill) Modifier.fillMaxWidth().aspectRatio(1f) else Modifier.size(box)).clip(RoundedCornerShape(radius)).background(c.fill)
            .combinedClickable(onClickLabel = if (pic.sending == null && !failed) "ดูรูปเต็ม" else null, role = Role.Button, onLongClick = onLong) { if (failed) round++ else onClick() }
            .clearAndSetSemantics { contentDescription = said; role = Role.Button; if (on != null) selected = on },
        Alignment.Center,
    ) {
        val img = image
        if (pic.local != null) AsyncImage(
            pic.local, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop,
            onSuccess = { if (size == null) { val s = it.painter.intrinsicSize; real = fitPhoto(s.width.roundToInt(), s.height.roundToInt()) } },
        ) else if (img != null) Image(remember(img) { img.asImageBitmap() }, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
        when {
            pic.sending == ChatPic.Sending.Failed -> Column(Modifier.fillMaxSize().background(Color.Black.copy(alpha = 0.6f)), Arrangement.spacedBy(2.dp, Alignment.CenterVertically), Alignment.CenterHorizontally) {
                Icon(Icons.Filled.Refresh, null, Modifier.size(22.dp), Color.White)
                Text("ส่งใหม่", style = KType.caption.semibold(), color = Color.White)
            }
            pic.sending != null -> Box(Modifier.fillMaxSize().background(Color.Black.copy(alpha = 0.45f)), Alignment.Center) {
                if (pic.sending == ChatPic.Sending.Now) CircularProgressIndicator(Modifier.size(22.dp), Color.White, strokeWidth = 2.dp)
            }
            failed -> Icon(Icons.Filled.Refresh, null, tint = c.muted)
            more > 0 -> Box(Modifier.fillMaxSize().background(Color.Black.copy(alpha = 0.55f)), Alignment.Center) { Text("+$more", style = KType.title2, color = Color.White) }
        }
    }
}

/** ใต้แถวรูปที่กำลังส่ง */
@Composable
fun PhotoSendNote(items: List<Outbox.Item>) {
    val c = K.colors
    val failed = items.filter { it.state == Outbox.State.Failed }
    val left = items.count { it.state != Outbox.State.Sent }
    if (failed.isEmpty()) return Text(if (left == 0) "ส่งแล้ว" else if (!Outbox.online) "รอเน็ต จะส่งให้เอง" else "กำลังส่ง $left รูป", style = KType.caption, color = c.muted)
    Row(verticalAlignment = Alignment.CenterVertically) {
        Text(failed.first().error ?: "ส่งไม่ไป ${failed.size} รูป แตะที่รูปเพื่อส่งใหม่", Modifier.weight(1f, fill = false), style = KType.caption, color = c.bad, textAlign = TextAlign.End)
        Box(Modifier.heightIn(min = 48.dp).clickable(role = Role.Button) { failed.forEach { Outbox.drop(it.id) } }.padding(horizontal = 8.dp), Alignment.Center) {
            Text("ลบ", style = KType.caption.semibold().copy(textDecoration = TextDecoration.Underline), color = c.bad)
        }
    }
}

/** คิวรอส่งของห้อง แยกรูปที่อยู่หน้าคิวออกจากข้อความ (รูปวาดเป็นแถวเดียว) */
class WaitingPhotos(items: List<Outbox.Item>) {
    val photos: List<Outbox.Item> = items.takeWhile { Outbox.photo(it.id) != null }
    val rest: List<Outbox.Item> = items.drop(photos.size)
    val pics: List<ChatPic> get() = photos.mapNotNull { p -> Outbox.photo(p.id)?.let { ChatPic(p, it) } }
}

/** แถวรูปที่กำลังส่ง (ยังไม่มีรูปในห้องให้ต่อท้าย) */
@Composable
fun SendingPhotos(waiting: WaitingPhotos) = Column(Modifier.fillMaxWidth().padding(start = 48.dp), Arrangement.spacedBy(4.dp), Alignment.End) {
    PhotoRow(waiting.pics)
    PhotoSendNote(waiting.photos)
}

/** รูปเดียวในคิว ที่อยู่หลังข้อความซึ่งยังไม่ส่ง */
@Composable
fun SendingPhoto(item: Outbox.Item) { Outbox.photo(item.id)?.let { PhotoRow(listOf(ChatPic(item, it))) } }

// ---------- ดูรูปเต็มจอ ----------

/** ดูรูปเต็มจอในหน้าเดิม: ปัดซ้ายขวาดูทุกรูป · กางนิ้วหรือแตะสองครั้งซูม · ปัดลงปิด · บันทึกรูป */
@Composable
fun PhotoGallery(start: List<ChatPic>, first: String, menu: ((ChatPic) -> MessageMenu?)? = null, onAct: () -> Unit = {}, onClose: () -> Unit) {
    // จำรายการตอนเปิด: มีรูปใหม่เข้ามาระหว่างดู เลขและตำแหน่งไม่กระโดด
    val pics = remember { start }
    if (pics.isEmpty()) return
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val calm = rememberCalm()
    val pager = rememberPagerState(remember { pics.indexOfFirst { it.id == first }.coerceAtLeast(0) }) { pics.size }
    var zoomed by remember { mutableStateOf(false) }
    var pull by remember { mutableFloatStateOf(0f) }
    var note by remember { mutableStateOf<String?>(null) }
    var saving by remember { mutableStateOf(false) }
    val at = pager.currentPage
    LaunchedEffect(at) { note = null; zoomed = false }

    Dialog(onClose, DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false)) {
        Column(Modifier.fillMaxSize().background(Color.Black.copy(alpha = max(0.35f, 1f - pull / 1000f))).statusBarsPadding().navigationBarsPadding(), horizontalAlignment = Alignment.CenterHorizontally) {
            Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 10.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
                Box(Modifier.size(48.dp).clip(CircleShape).background(Color.White.copy(alpha = 0.18f)).clickable(role = Role.Button, onClick = onClose), Alignment.Center) { Icon(Icons.Filled.Close, "ปิด", tint = Color.White) }
                Column(Modifier.weight(1f)) {
                    Text(pics[at].who, style = KType.headline, color = Color.White, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    if (pics[at].at > 0) Text(PhotoTime.long(pics[at].at), style = KType.caption, color = Color.White.copy(alpha = 0.75f))
                }
                if (pics.size > 1) Text("${at + 1} / ${pics.size}", style = KType.subheadline.semibold(), color = Color.White, modifier = Modifier.clearAndSetSemantics { contentDescription = "รูปที่ ${at + 1} จาก ${pics.size}" })
            }
            Box(
                Modifier.weight(1f).fillMaxWidth().graphicsLayer { translationY = pull }.pointerInput(zoomed) {
                    if (!zoomed) detectVerticalDragGestures(
                        onDragEnd = { if (pull > 110.dp.toPx()) onClose() else scope.launch { if (calm) pull = 0f else animate(pull, 0f) { v, _ -> pull = v } } },
                        onDragCancel = { pull = 0f },
                    ) { _, d -> pull = max(0f, pull + d) }
                },
            ) {
                HorizontalPager(pager, Modifier.fillMaxSize(), userScrollEnabled = !zoomed, key = { pics[it].id }) { i -> PhotoSlide(pics[i], near = abs(i - at) <= 1, shown = i == at) { zoomed = it } }
            }
            Column(Modifier.widthIn(max = 520.dp).fillMaxWidth().padding(horizontal = 16.dp, vertical = 12.dp), Arrangement.spacedBy(14.dp)) {
                if (pics.size > 1) PhotoStrip(pics, at) { i -> scope.launch { if (calm || abs(i - at) > 1) pager.scrollToPage(i) else pager.animateScrollToPage(i) } }
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    val m = menu?.invoke(pics[at])
                    if (m != null && m.open) GalleryButton("ตอบกลับ", Icons.AutoMirrored.Outlined.Reply, Modifier.weight(1f)) { onClose(); onAct(); m.actions.reply = m.quote }
                    GalleryButton(note ?: if (saving) "กำลังบันทึก…" else "บันทึกรูป", Icons.Outlined.FileDownload, Modifier.weight(1f), enabled = !saving) {
                        if (!ChatPhotoStore.canSave) { note = "เครื่องนี้บันทึกไม่ได้ แคปหน้าจอแทน"; return@GalleryButton }
                        val pic = pics[at]
                        saving = true
                        scope.launch {
                            val image = ChatPhotoStore.load(pic.path, thumb = false)
                            val said = if (image == null) "โหลดรูปไม่ได้ ลองใหม่" else if (ChatPhotoStore.save(ctx, image)) "บันทึกแล้ว" else "บันทึกไม่สำเร็จ ลองใหม่"
                            if (pics[pager.currentPage].id == pic.id) note = said
                            saving = false
                        }
                    }
                    if (m != null && m.canUnsend) GalleryButton(null, Icons.Outlined.Delete, Modifier.size(48.dp), label = "ยกเลิกข้อความ") { onClose(); onAct(); m.actions.asking = m.quote }
                }
            }
        }
    }
}

/** ปุ่มใต้รูปเต็ม · title = null คือมีแต่ไอคอน (label ให้โปรแกรมอ่านจอ) */
@Composable
private fun GalleryButton(title: String?, icon: ImageVector, modifier: Modifier, enabled: Boolean = true, label: String? = null, onClick: () -> Unit) = Row(
    modifier.heightIn(min = 48.dp).clip(RoundedCornerShape(14.dp)).background(Color.White.copy(alpha = 0.14f)).clickable(enabled = enabled, role = Role.Button, onClick = onClick).padding(horizontal = if (title == null) 0.dp else 8.dp),
    Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally), Alignment.CenterVertically,
) {
    Icon(icon, label, Modifier.size(20.dp), Color.White)
    if (title != null) Text(title, style = KType.subheadline.semibold(), color = Color.White, maxLines = 1, overflow = TextOverflow.Ellipsis)
}

/** แถบรูปเล็กใต้รูปเต็ม */
@Composable
private fun PhotoStrip(pics: List<ChatPic>, at: Int, onPick: (Int) -> Unit) {
    val list = rememberLazyListState(at.coerceAtLeast(2) - 2)
    LaunchedEffect(at) { if (list.layoutInfo.visibleItemsInfo.none { it.index == at }) list.scrollToItem(max(0, at - 2)) }
    LazyRow(Modifier.fillMaxWidth().height(56.dp), list, PaddingValues(horizontal = 2.dp), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
        itemsIndexed(pics, key = { _, p -> p.id }) { i, p ->
            Box(Modifier.alpha(if (i == at) 1f else 0.5f).then(if (i == at) Modifier.border(2.dp, Color.White, RoundedCornerShape(9.dp)) else Modifier)) {
                PhotoTile(p, DpSize(44.dp, 52.dp), 8.dp, label = "รูปที่ ${i + 1}", on = i == at) { onPick(i) }
            }
        }
    }
}

/** รูปหนึ่งหน้า: เห็นรูปเล็กก่อน แล้วรูปเต็มมาแทน (โหลดเฉพาะรูปที่ดูอยู่กับรูปข้าง ๆ) */
@Composable
private fun PhotoSlide(pic: ChatPic, near: Boolean, shown: Boolean, onZoom: (Boolean) -> Unit) {
    var image by remember { mutableStateOf(ChatPhotoStore.cached(pic.path, thumb = false) ?: ChatPhotoStore.cached(pic.path, thumb = true)) }
    var failed by remember { mutableStateOf(false) }
    var round by remember { mutableIntStateOf(0) }
    LaunchedEffect(near, round) {
        if (!near) return@LaunchedEffect
        failed = false
        val got = ChatPhotoStore.load(pic.path, thumb = false)
        if (got != null) image = got else failed = image == null
    }
    Box(Modifier.fillMaxSize(), Alignment.Center) {
        val img = image
        when {
            img != null -> ZoomPhoto(img, "รูปจาก${pic.who}", shown, onZoom)
            failed -> TextButton({ round++ }) { Text("โหลดรูปไม่ได้ แตะเพื่อลองใหม่", style = KType.subheadline, color = Color.White) }
            else -> CircularProgressIndicator(color = Color.White)
        }
    }
}

/** ซูมและเลื่อนรูป: ปัดไปรูปอื่นยังใช้ได้ตอนไม่ได้ซูม */
@Composable
private fun ZoomPhoto(image: Bitmap, label: String, shown: Boolean, onZoom: (Boolean) -> Unit) {
    val scope = rememberCoroutineScope()
    val calm = rememberCalm()
    var scale by remember { mutableFloatStateOf(1f) }
    var move by remember { mutableStateOf(Offset.Zero) }
    var box by remember { mutableStateOf(IntSize.Zero) }
    // เลื่อนไปรูปอื่นแล้ว: กลับขนาดเดิม
    LaunchedEffect(shown) { if (!shown) { scale = 1f; move = Offset.Zero } }

    /** ซูมรอบจุดที่แตะ แล้วไม่ให้รูปหลุดขอบ */
    fun zoom(to: Float, at: Offset, pan: Offset = Offset.Zero) {
        val next = to.coerceIn(1f, 4f)
        val c = at - Offset(box.width / 2f, box.height / 2f)
        val m = c - (c - move) * (next / scale) + pan
        val (mx, my) = box.width * (next - 1) / 2 to box.height * (next - 1) / 2
        scale = next
        move = Offset(m.x.coerceIn(-mx, mx), m.y.coerceIn(-my, my))
        onZoom(next > 1.01f)
    }

    Box(
        Modifier.fillMaxSize().clipToBounds().onSizeChanged { box = it }
            .pointerInput(Unit) {
                detectTapGestures(onDoubleTap = { p ->
                    val from = scale
                    val to = if (from > 1.01f) 1f else 2.5f
                    if (calm) zoom(to, p) else scope.launch { animate(from, to, animationSpec = tween(200)) { v, _ -> zoom(v, p) } }
                })
            }
            .pointerInput(Unit) {
                awaitEachGesture {
                    awaitFirstDown(requireUnconsumed = false)
                    do {
                        val e = awaitPointerEvent()
                        // นิ้วเดียวตอนไม่ได้ซูม = ปล่อยให้ปัดไปรูปอื่นหรือปัดลงปิด
                        if (e.changes.count { it.pressed } >= 2 || scale > 1.01f) {
                            val z = e.calculateZoom()
                            val pan = e.calculatePan()
                            if (z != 1f || pan != Offset.Zero) {
                                zoom(scale * z, e.calculateCentroid(), pan)
                                e.changes.forEach { if (it.positionChanged()) it.consume() }
                            }
                        }
                    } while (e.changes.any { it.pressed })
                }
            },
    ) {
        Image(
            remember(image) { image.asImageBitmap() }, label, contentScale = ContentScale.Fit,
            modifier = Modifier.fillMaxSize().graphicsLayer { scaleX = scale; scaleY = scale; translationX = move.x; translationY = move.y },
        )
    }
}

// ---------- รูปทั้งหมดในห้อง ----------

@Composable
private fun ChatPhotosPage(pics: List<ChatPic>, menu: ((ChatPic) -> MessageMenu?)?, onClose: () -> Unit) {
    val c = K.colors
    var viewing by remember { mutableStateOf<String?>(null) }
    Dialog(onClose, DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false)) {
        Column(Modifier.fillMaxSize().background(c.surface).statusBarsPadding()) {
            SheetBar("รูปในแชท", "ปิด", onClose)
            if (pics.isEmpty()) Text("ยังไม่มีรูป", style = KType.subheadline, color = c.muted, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth().padding(top = 80.dp))
            LazyVerticalGrid(GridCells.Adaptive(100.dp), Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                pics.groupBy { PhotoTime.day(it.at) }.forEach { (day, list) ->
                    item(key = day, span = { GridItemSpan(maxLineSpan) }) { Text(day, style = KType.subheadline.semibold(), color = c.ink, modifier = Modifier.padding(top = 10.dp, bottom = 4.dp).semantics { heading() }) }
                    items(list, key = { it.id }) { p -> PhotoTile(p, fill = true) { viewing = p.id } }
                }
            }
        }
        viewing?.let { id -> PhotoGallery(pics, id, menu, onAct = onClose) { viewing = null } }
    }
}

/** หัวของหน้าที่เปิดทับห้องแชท */
@Composable
private fun SheetBar(title: String, close: String, onClose: () -> Unit) = Box(Modifier.fillMaxWidth().height(56.dp).padding(horizontal = 4.dp), Alignment.Center) {
    TextButton(onClose, Modifier.align(Alignment.CenterStart)) { Text(close, style = KType.body, color = K.colors.brand) }
    Text(title, style = KType.headline, color = K.colors.ink, modifier = Modifier.semantics { heading() })
}

// ---------- เลือกรูปก่อนส่ง ----------

private const val PICK_MAX = 10
private const val SAY_MAX = 500

private suspend fun readable(ctx: Context, uris: List<Uri>): List<Uri> = withContext(Dispatchers.IO) {
    uris.filter { uri ->
        runCatching {
            val o = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            ctx.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, o) }
            o.outWidth > 0
        }.getOrDefault(false)
    }
}

/** รูปที่เลือกมา รอดูก่อนส่ง: เอาออก เพิ่ม เขียนข้อความ */
@Composable
private fun PickedSheet(first: List<Uri>, onClose: () -> Unit, onSend: (List<Uri>, String) -> Unit) {
    val c = K.colors
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var shots by remember { mutableStateOf(first) }
    var at by remember { mutableIntStateOf(0) }
    var text by remember { mutableStateOf("") }
    var broken by remember { mutableStateOf(false) }
    val add = rememberLauncherForActivityResult(ActivityResultContracts.PickMultipleVisualMedia(PICK_MAX)) { got ->
        if (got.isNotEmpty()) scope.launch {
            val ok = readable(ctx, got)
            broken = ok.size < got.size
            shots = (shots + ok).distinct().take(PICK_MAX)
        }
    }
    Dialog(onClose, DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false)) {
        Column(Modifier.fillMaxSize().background(c.bgSoft).statusBarsPadding().imePadding()) {
            SheetBar("ส่ง ${shots.size} รูป", "ยกเลิก", onClose)
            AsyncImage(shots[at], "รูปที่ ${at + 1}", Modifier.weight(1f).fillMaxWidth().padding(20.dp).clip(RoundedCornerShape(20.dp)), contentScale = ContentScale.Fit)
            Box(Modifier.fillMaxWidth().background(c.surface).navigationBarsPadding(), Alignment.Center) {
                Column(Modifier.widthIn(max = 560.dp).fillMaxWidth().padding(16.dp), Arrangement.spacedBy(14.dp)) {
                    Row(Modifier.horizontalScroll(rememberScrollState()).padding(start = 4.dp, end = 4.dp, top = 8.dp, bottom = 4.dp), Arrangement.spacedBy(14.dp)) {
                        shots.forEachIndexed { i, s ->
                            Box {
                                AsyncImage(
                                    s, "รูปที่ ${i + 1}", contentScale = ContentScale.Crop,
                                    modifier = Modifier.then(if (i == at) Modifier.border(2.dp, c.brand, RoundedCornerShape(14.dp)) else Modifier).padding(3.dp).size(64.dp).clip(RoundedCornerShape(12.dp))
                                        .clickable(role = Role.Button) { at = i }.semantics { selected = i == at },
                                )
                                Box(
                                    Modifier.align(Alignment.TopEnd).offset(14.dp, (-14).dp).size(48.dp).clip(CircleShape).clickable(role = Role.Button) {
                                        val left = shots.filterIndexed { k, _ -> k != i }
                                        if (left.isEmpty()) return@clickable onClose()
                                        if (at > i || at >= left.size) at = max(0, at - 1)
                                        shots = left
                                    },
                                    Alignment.Center,
                                ) { Icon(Icons.Filled.Close, "เอารูปที่ ${i + 1} ออก", Modifier.size(24.dp).clip(CircleShape).background(c.ink).padding(5.dp), c.onInk) }
                            }
                        }
                        if (shots.size < PICK_MAX) Box(
                            Modifier.padding(3.dp).size(64.dp).clip(RoundedCornerShape(12.dp)).border(1.dp, c.line, RoundedCornerShape(12.dp))
                                .clickable(role = Role.Button) { add.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) },
                            Alignment.Center,
                        ) { Icon(Icons.Filled.Add, "เพิ่มรูป", tint = c.ink) }
                    }
                    BasicTextField(
                        text, { text = it.take(SAY_MAX) }, Modifier.fillMaxWidth().semantics { contentDescription = "เขียนข้อความ" }, textStyle = KType.body.copy(color = c.ink), maxLines = 3, cursorBrush = SolidColor(c.brand),
                        decorationBox = { inner ->
                            Box(Modifier.border(1.dp, c.line, RoundedCornerShape(14.dp)).padding(horizontal = 14.dp, vertical = 12.dp)) {
                                if (text.isEmpty()) Text("เขียนข้อความ (ไม่ใส่ก็ได้)", style = KType.body, color = c.muted)
                                inner()
                            }
                        },
                    )
                    Box(Modifier.fillMaxWidth().heightIn(min = 50.dp).clip(RoundedCornerShape(14.dp)).background(c.brand).clickable(role = Role.Button) { onSend(shots, text.trim()); onClose() }, Alignment.Center) {
                        Text("ส่ง ${shots.size} รูป", style = KType.headline, color = Color.White)
                    }
                    Text(if (broken) "บางรูปเปิดไม่ได้ ลองเลือกรูปอื่น" else "ส่งได้ครั้งละ $PICK_MAX รูป", style = KType.caption, color = if (broken) c.bad else c.muted, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
                }
            }
        }
    }
}

// ---------- ใช้ในห้องแชท ----------

/** ตัวดูรูป หน้ารวมรูป และการเลือกรูปก่อนส่งของห้องหนึ่ง */
@Stable
class ChatPhotoLayer {
    var viewing by mutableStateOf<String?>(null)
    var all by mutableStateOf(false)
    internal var launch: () -> Unit = {}
    fun open(pic: ChatPic) { viewing = pic.id }
    fun pick() = launch()
}

/** onSend = null คือห้องที่ส่งรูปไม่ได้ */
@Composable
fun rememberChatPhotos(pics: List<ChatPic>, menu: ((ChatPic) -> MessageMenu?)? = null, onSend: ((List<Uri>, String) -> Unit)? = null): ChatPhotoLayer {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val layer = remember { ChatPhotoLayer() }
    var picked by remember { mutableStateOf<List<Uri>?>(null) }
    var broken by remember { mutableStateOf(false) }
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.PickMultipleVisualMedia(PICK_MAX)) { got ->
        if (got.isNotEmpty()) scope.launch {
            val ok = readable(ctx, got).take(PICK_MAX)
            if (ok.isEmpty()) broken = true else picked = ok
        }
    }
    layer.launch = { picker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) }
    layer.viewing?.let { id -> PhotoGallery(pics, id, menu) { layer.viewing = null } }
    if (layer.all) ChatPhotosPage(pics, menu) { layer.all = false }
    picked?.let { p -> PickedSheet(p, { picked = null }) { shots, text -> onSend?.invoke(shots, text) } }
    if (broken) AlertDialog(
        onDismissRequest = { broken = false }, containerColor = K.colors.surface,
        title = { Text("เปิดรูปนี้ไม่ได้", style = KType.headline, color = K.colors.ink) },
        text = { Text("ลองเลือกรูปอื่น", style = KType.subheadline, color = K.colors.muted) },
        confirmButton = { TextButton({ broken = false }) { Text("ปิด", style = KType.callout, color = K.colors.ink) } },
    )
    return layer
}

/** เวลาของรูป: "วันนี้ 12:12" */
private object PhotoTime {
    private val th = Locale("th", "TH")
    private val short = DateTimeFormatter.ofPattern("d MMM", th)
    private val time = DateTimeFormatter.ofPattern("HH:mm", Locale.US)

    fun day(sec: Long): String {
        val d = clock(sec).toLocalDate()
        val today = LocalDate.now(BANGKOK)
        return if (d == today) "วันนี้" else if (d == today.minusDays(1)) "เมื่อวาน" else short.format(d)
    }

    fun long(sec: Long): String = "${day(sec)} ${time.format(clock(sec))}"
}
