package com.kintaewnee.shop.ui.screens

import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.automirrored.filled.ReceiptLong
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Call
import androidx.compose.material.icons.filled.ChatBubbleOutline
import androidx.compose.material.icons.filled.Image
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.NotificationsNone
import androidx.compose.material.icons.filled.Payments
import androidx.compose.material.icons.filled.PersonOutline
import androidx.compose.material.icons.filled.PhotoCamera
import androidx.compose.material.icons.filled.Restaurant
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material.icons.filled.WarningAmber
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.kintaewnee.shop.App
import com.kintaewnee.shop.api.HelpTopic
import com.kintaewnee.shop.api.SupportCase
import com.kintaewnee.shop.api.SupportMessage
import com.kintaewnee.shop.store.Toast
import com.kintaewnee.shop.ui.BKK
import com.kintaewnee.shop.ui.Labels
import com.kintaewnee.shop.ui.components.Ask
import com.kintaewnee.shop.ui.components.AskDialog
import com.kintaewnee.shop.ui.components.Card
import com.kintaewnee.shop.ui.components.Chip
import com.kintaewnee.shop.ui.components.Field
import com.kintaewnee.shop.ui.components.Flow
import com.kintaewnee.shop.ui.components.Hint
import com.kintaewnee.shop.ui.components.Ic
import com.kintaewnee.shop.ui.components.Line
import com.kintaewnee.shop.ui.components.PAGE_WIDTH
import com.kintaewnee.shop.ui.components.PrimaryButton
import com.kintaewnee.shop.ui.components.SecondaryButton
import com.kintaewnee.shop.ui.components.Sheet
import com.kintaewnee.shop.ui.components.Stars
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.TextBtn
import com.kintaewnee.shop.ui.components.rememberPhotoPicker
import com.kintaewnee.shop.ui.nowSec
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.KType
import com.kintaewnee.shop.ui.theme.bold
import com.kintaewnee.shop.ui.theme.semibold

// ห้องแชทแอดมินของร้าน: เมนูช่วยเหลือก่อนคุย · ให้ดาวหลังปิดเคส · การ์ดและแผงเมนู ＋ (คู่กับ CaseHelp.tsx, AdminPanel.tsx และ AdminRoom.swift)

private fun topicIcon(s: String): ImageVector = when (s) {
    "money" -> Icons.Filled.Payments
    "orders" -> Icons.AutoMirrored.Filled.ReceiptLong
    "menu" -> Icons.Filled.Restaurant
    "clock" -> Icons.Filled.Schedule
    "bell" -> Icons.Filled.NotificationsNone
    "account" -> Icons.Filled.PersonOutline
    else -> Icons.Filled.ChatBubbleOutline
}

/** เลือกเรื่อง → วิธีแก้ → แก้ได้แล้ว หรือคุยกับแอดมิน · "เรื่องอื่น" ไปหาแอดมินเลย */
@Composable
fun HelpMenu(topics: List<HelpTopic>, onAdmin: (String) -> Unit) {
    var picked by rememberSaveable { mutableStateOf<String?>(null) }
    var open by rememberSaveable { mutableStateOf<String?>(null) }
    var solved by rememberSaveable { mutableStateOf(false) }
    val topic = topics.firstOrNull { it.id == picked }
    Column(Modifier.widthIn(max = PAGE_WIDTH).fillMaxWidth(), Arrangement.spacedBy(10.dp)) {
        if (topic == null) {
            T(if (solved) "ดีเลย มีเรื่องอื่นอีกไหม" else "อยากให้ช่วยเรื่องอะไร", KType.headline, modifier = Modifier.semantics { heading() })
            Card(gap = 0.dp) {
                topics.forEachIndexed { i, t ->
                    if (i > 0) Line()
                    Row(
                        Modifier.fillMaxWidth().heightIn(min = 52.dp).tap(scale = 0.99f) {
                            solved = false
                            if (t.answers.isEmpty()) onAdmin(t.id) else {
                                open = t.answers.singleOrNull()?.q
                                picked = t.id
                            }
                        }.padding(vertical = 8.dp),
                        Arrangement.spacedBy(12.dp), Alignment.CenterVertically,
                    ) {
                        Ic(topicIcon(t.icon), 22.dp)
                        Column(Modifier.weight(1f)) {
                            T(t.title, KType.body)
                            if (t.answers.isEmpty()) Hint("คุยกับแอดมินเลย")
                        }
                        Ic(Icons.AutoMirrored.Filled.KeyboardArrowRight, 20.dp)
                    }
                }
            }
            return@Column
        }
        TextBtn("‹ เรื่องทั้งหมด", color = K.colors.muted) { picked = null }
        T(topic.title, KType.headline, modifier = Modifier.semantics { heading() })
        Card(gap = 0.dp) {
            topic.answers.forEachIndexed { i, a ->
                if (i > 0) Line()
                Row(Modifier.fillMaxWidth().heightIn(min = 52.dp).tap(scale = 0.99f) { open = if (open == a.q) null else a.q }.padding(vertical = 8.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
                    T(a.q, KType.body.semibold(), modifier = Modifier.weight(1f))
                    Ic(if (open == a.q) Icons.Filled.KeyboardArrowDown else Icons.AutoMirrored.Filled.KeyboardArrowRight, 20.dp)
                }
                if (open == a.q) Column(Modifier.padding(bottom = 8.dp), Arrangement.spacedBy(8.dp)) {
                    a.steps.forEachIndexed { n, s ->
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            T("${n + 1}.", KType.body, K.colors.muted)
                            T(s, KType.body, modifier = Modifier.weight(1f))
                        }
                    }
                    a.url?.let { url -> TextBtn(a.go ?: "เปิดหน้านี้") { App.router.open(url) } }
                }
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            SecondaryButton("แก้ได้แล้ว", Modifier.weight(1f), height = 48.dp) {
                picked = null
                solved = true
            }
            PrimaryButton("คุยกับแอดมิน", Modifier.weight(1f), height = 48.dp) { onAdmin(topic.id) }
        }
    }
}

/** ให้ดาว 1–5 หลังปิดเคส (ภายใน 7 วัน ครั้งเดียวต่อเคส) */
@Composable
fun RateCase(k: SupportCase, busy: Boolean, send: (Int, String) -> Unit) {
    var stars by remember(k.no) { mutableIntStateOf(0) }
    var note by remember(k.no) { mutableStateOf("") }
    Card(Modifier.widthIn(max = PAGE_WIDTH)) {
        val done = k.stars
        Column(Modifier.fillMaxWidth(), Arrangement.spacedBy(10.dp), Alignment.CenterHorizontally) {
            if (done != null) {
                Stars(done.toDouble(), 22.dp)
                Hint("ให้ $done ดาวแล้ว ขอบคุณนะ")
                return@Column
            }
            Hint("เคส #${k.no} ปิดแล้ว")
            T("แอดมินช่วยได้ดีแค่ไหน", KType.headline)
            Row {
                for (i in 1..5) Box(Modifier.size(48.dp).tap(label = "$i ดาว") { stars = i }.semantics { contentDescription = "$i ดาว" }, Alignment.Center) {
                    Ic(Icons.Filled.Star, 34.dp, if (i <= stars) Color(0xFFF59E0B) else K.colors.muted.copy(alpha = 0.5f))
                }
            }
            if (stars > 0) {
                Field("ความเห็นถึงทีมงาน", note, { note = it.take(300) }, Modifier.fillMaxWidth(), "บอกเพิ่มได้ ไม่บังคับ", multiline = true)
                PrimaryButton("ส่งคะแนน", enabled = !busy, height = 48.dp) { send(stars, note.trim()) }
            }
        }
    }
}

internal fun supportCardTitle(kind: String?, m: SupportMessage.Meta): String = when (kind) {
    "order" -> "ออเดอร์ #${m.code.orEmpty()}"
    "callback" -> "ขอให้โทรกลับ"
    "setup" -> "ขอให้ทีมช่วยตั้งค่า"
    else -> "แจ้งปัญหา: ${m.title.orEmpty()}"
}

/** คำขอช่วยตั้งค่าถึงขั้นไหน (คู่กับ SETUP_STATE ใน CaseHelp.tsx) */
private val setupSteps = mapOf(
    "waiting" to "ส่งแล้ว รอแอดมิน", "asked" to "แอดมินขอสิทธิ์แล้ว รอร้านกดอนุญาต", "allowed" to "แอดมินกำลังช่วยอยู่",
    "done" to "ช่วยเสร็จแล้ว", "declined" to "ร้านไม่อนุญาต", "closed" to "ปิดเคสแล้ว",
)

/** เคสปิดแล้ว: แชทลบเอง หรือกดลบเองได้เลย */
@Composable
internal fun ClosedChatRow(deletesAt: Long, busy: Boolean, clear: () -> Unit) {
    var ask by remember { mutableStateOf<Ask?>(null) }
    Row(Modifier.widthIn(max = PAGE_WIDTH).fillMaxWidth(), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
        Hint("เคสนี้ปิดแล้ว · แชทลบเองใน ${maxOf(1, (deletesAt - nowSec() + 3599) / 3600)} ชม.", Modifier.weight(1f))
        TextBtn("ลบแชท", color = K.colors.bad, enabled = !busy) { ask = Ask("ลบแชทนี้?", "ข้อความหายจากเครื่องของคุณทันที", "ลบแชท", action = clear) }
    }
    AskDialog(ask) { ask = null }
}

@Composable
internal fun SupportCardBody(kind: String?, m: SupportMessage.Meta) {
    if (kind == "order") {
        T(m.items.orEmpty().joinToString(" · ") { "${it.name} ×${it.qty}" }, KType.subheadline)
        Hint("${Labels.method(m.method.orEmpty())} · ${Labels.status(m.status.orEmpty())}")
        return
    }
    if (kind == "callback") {
        T(m.phone.orEmpty(), KType.body.bold())
        Hint(m.at.orEmpty())
    }
    if (!m.note.isNullOrEmpty()) T(m.note, KType.subheadline)
    m.calledAt?.let { T("โทรแล้ว ${BKK.time(it)}", KType.footnote.bold()) }
    if (kind == "setup") setupSteps[m.state]?.let { T(it, KType.footnote.bold()) }
}

enum class AdminForm(val kind: String, val title: String) {
    Order("order", "ส่งออเดอร์ให้แอดมินดู"), Problem("problem", "แจ้งปัญหา"), Setup("setup", "ให้ทีมช่วยตั้งค่า"), Callback("callback", "ขอให้โทรกลับ")
}

@Composable
internal fun PlusButton(on: Boolean, onClick: () -> Unit) {
    val turn by animateFloatAsState(if (on) 45f else 0f, label = "plus")
    Box(
        Modifier.size(46.dp).tap(onClick = onClick).semantics { contentDescription = if (on) "ปิดเมนู" else "เปิดเมนู" }.clip(CircleShape).background(if (on) K.colors.ink else K.colors.fill),
        Alignment.Center,
    ) { Ic(Icons.Filled.Add, 24.dp, if (on) K.colors.onInk else K.colors.ink, modifier = Modifier.rotate(turn)) }
}

/** แผงเมนู ＋: 6 ปุ่ม 3×2 */
@Composable
internal fun AdminPanel(busy: Boolean, onPhoto: (Uri) -> Unit, onForm: (AdminForm) -> Unit) {
    val context = LocalContext.current
    var shot by rememberSaveable { mutableStateOf<Uri?>(null) }
    val pick = rememberPhotoPicker(onPhoto)
    val camera = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { ok -> if (ok) shot?.let(onPhoto) }
    Column(Modifier.fillMaxWidth().padding(start = 12.dp, end = 12.dp, top = 16.dp), Arrangement.spacedBy(12.dp), Alignment.CenterHorizontally) {
        Row(Modifier.widthIn(max = 520.dp).fillMaxWidth()) {
            PanelTile(Icons.Filled.Image, "รูปภาพ", busy, Modifier.weight(1f), pick)
            PanelTile(Icons.Filled.PhotoCamera, "ถ่ายรูป", busy, Modifier.weight(1f)) {
                val uri = shareFile(context, "photo-${System.currentTimeMillis()}.jpg").second
                shot = uri
                try { camera.launch(uri) } catch (e: Exception) { Toast.show("เครื่องนี้เปิดกล้องไม่ได้") }
            }
            PanelTile(Icons.AutoMirrored.Filled.ReceiptLong, "ส่งออเดอร์", busy, Modifier.weight(1f)) { onForm(AdminForm.Order) }
        }
        Row(Modifier.widthIn(max = 520.dp).fillMaxWidth()) {
            PanelTile(Icons.Filled.WarningAmber, "แจ้งปัญหา", busy, Modifier.weight(1f)) { onForm(AdminForm.Problem) }
            PanelTile(Icons.Filled.Tune, "ให้ทีมช่วยตั้งค่า", busy, Modifier.weight(1f)) { onForm(AdminForm.Setup) }
            PanelTile(Icons.Filled.Call, "ขอให้โทรกลับ", busy, Modifier.weight(1f)) { onForm(AdminForm.Callback) }
        }
        Hint(if (busy) "กำลังส่ง…" else "รูปในห้องนี้ลบเอง 48 ชม. หลังปิดเคส", align = TextAlign.Center)
    }
}

/** ปุ่มไอคอนในแผงเมนู ＋ (ห้องลูกค้าและห้องแอดมิน) */
@Composable
internal fun PanelTile(icon: ImageVector, title: String, busy: Boolean, modifier: Modifier, onClick: () -> Unit) = Column(modifier.tap(!busy, onClick = onClick), Arrangement.spacedBy(6.dp), Alignment.CenterHorizontally) {
    Box(Modifier.size(56.dp).clip(RoundedCornerShape(18.dp)).background(K.colors.fill), Alignment.Center) { Ic(icon, 24.dp, K.colors.ink) }
    T(title, KType.footnote.semibold(), maxLines = 1)
}

private val callTimes = listOf("โทรได้เลย", "ช่วงเช้า 9:00–12:00", "ช่วงบ่าย 13:00–17:00", "ช่วงเย็น 17:00–21:00")
private val problemTopics = listOf("money" to "เงินและสลิป", "orders" to "ออเดอร์", "menu" to "เมนูและราคา", "hours" to "เวลาเปิดปิดร้าน", "alerts" to "แจ้งเตือนไม่ดัง", "other" to "เรื่องอื่น")

/** แผ่นของแต่ละปุ่ม: เลือกออเดอร์ · แจ้งปัญหา · ขอช่วยตั้งค่า · ขอให้โทรกลับ */
@Composable
internal fun AdminFormSheet(form: AdminForm, onClose: () -> Unit, send: (Map<String, Any?>) -> Unit) {
    var note by rememberSaveable { mutableStateOf("") }
    var phone by rememberSaveable { mutableStateOf("") }
    var at by rememberSaveable { mutableStateOf(callTimes[0]) }
    var topic by rememberSaveable { mutableStateOf("other") }
    Sheet(onClose, form.title) { close ->
        if (form == AdminForm.Order) {
            Hint("แอดมินเห็นเลขออเดอร์ รายการ และสถานะ ไม่เห็นยอดเงินหรือข้อมูลลูกค้า")
            val list = App.store.chatOrders.orEmpty().sortedByDescending { it.createdAt }.take(40)
            if (list.isEmpty()) Hint("ยังไม่มีออเดอร์วันนี้")
            list.forEach { o ->
                Card(Modifier.tap(scale = 0.99f) { close(); send(mapOf("kind" to "order", "order_id" to o.id)) }, gap = 2.dp) {
                    T("#${o.code} · ${o.customer}", KType.body.semibold(), maxLines = 1)
                    Hint("${Labels.status(o.status)} · ${BKK.time(o.createdAt)}")
                }
            }
            return@Sheet
        }
        if (form == AdminForm.Setup) Hint("แอดมินจะส่งคำขอสิทธิ์ 1 ชั่วโมงมาในแชท คุณกดอนุญาตเอง แอดมินไม่เห็นพร้อมเพย์ สลิป และยอดเงิน")
        if (form == AdminForm.Problem) Flow { problemTopics.forEach { (id, title) -> Chip(title, topic == id) { topic = id } } }
        if (form == AdminForm.Callback) {
            Field("เบอร์โทร", phone, { phone = it.take(14) }, Modifier.fillMaxWidth(), keyboard = KeyboardType.Phone)
            Flow { callTimes.forEach { x -> Chip(x, at == x) { at = x } } }
        }
        Field(
            when (form) { AdminForm.Problem -> "เกิดอะไรขึ้น"; AdminForm.Setup -> "อยากให้ช่วยตั้งอะไร"; else -> "เรื่องที่อยากคุย (ไม่บังคับ)" }, note, { note = it.take(500) }, Modifier.fillMaxWidth(),
            when (form) { AdminForm.Problem -> "เช่น ออเดอร์เข้าแล้วไม่มีเสียงตั้งแต่เมื่อเช้า"; AdminForm.Setup -> "เช่น ตั้งค่าส่งตามระยะ หรือใส่เมนูให้"; else -> "" }, multiline = true,
        )
        val digits = phone.filter { it.isDigit() }
        val ready = if (form == AdminForm.Callback) digits.startsWith("0") && digits.length in 9..10 else note.isNotBlank()
        PrimaryButton(when (form) { AdminForm.Problem -> "ส่งให้แอดมิน"; AdminForm.Setup -> "ส่งคำขอ"; else -> "ขอให้โทรกลับ" }, enabled = ready) {
            close()
            send(
                when (form) {
                    AdminForm.Callback -> mapOf("kind" to form.kind, "phone" to digits, "when" to at, "note" to note.trim())
                    AdminForm.Problem -> mapOf("kind" to form.kind, "topic" to topic, "note" to note.trim())
                    else -> mapOf("kind" to form.kind, "note" to note.trim())
                },
            )
        }
    }
}
