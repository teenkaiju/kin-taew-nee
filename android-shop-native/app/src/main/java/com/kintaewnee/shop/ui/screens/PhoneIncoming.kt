package com.kintaewnee.shop.ui.screens

import android.app.Activity
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.VolumeOff
import androidx.compose.material.icons.automirrored.filled.VolumeUp
import androidx.compose.material.icons.filled.ChatBubbleOutline
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Place
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.view.WindowCompat
import com.kintaewnee.shop.App
import com.kintaewnee.shop.api.ShopOrder
import com.kintaewnee.shop.api.oneLine
import com.kintaewnee.shop.auth.quiet
import com.kintaewnee.shop.launchApp
import com.kintaewnee.shop.store.Chime
import com.kintaewnee.shop.store.Feedback
import com.kintaewnee.shop.store.Toast
import com.kintaewnee.shop.ui.Lane
import com.kintaewnee.shop.ui.Motion
import com.kintaewnee.shop.ui.baht
import com.kintaewnee.shop.ui.components.Act
import com.kintaewnee.shop.ui.components.ActButton
import com.kintaewnee.shop.ui.components.ActFrame
import com.kintaewnee.shop.ui.components.Beat
import com.kintaewnee.shop.ui.components.Ic
import com.kintaewnee.shop.ui.components.Line
import com.kintaewnee.shop.ui.components.Look
import com.kintaewnee.shop.ui.components.Num
import com.kintaewnee.shop.ui.components.PhoneButton
import com.kintaewnee.shop.ui.components.PhoneLine
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.box
import com.kintaewnee.shop.ui.components.colors
import com.kintaewnee.shop.ui.components.phoneSide
import com.kintaewnee.shop.ui.queueLabel
import com.kintaewnee.shop.ui.slotText
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.W6
import com.kintaewnee.shop.ui.theme.W7
import com.kintaewnee.shop.ui.theme.b
import com.kintaewnee.shop.ui.waitText
import kotlin.math.abs
import kotlin.math.max
import kotlinx.coroutines.delay

// ออเดอร์ใหม่เต็มจอบนมือถือ (แอปเปิดอยู่): ดังซ้ำจนกดรับหรือกดดูทีหลัง
// ใบเดียว = MS-Incoming · ตั้งแต่ 2 ใบ = MS-Many รับทีละใบ หรือรับพร้อมกันทุกใบที่จ่ายครบ · คู่กับ ios-shop/.../PhoneIncoming.swift

private val Peach = Color(0xFFFDBA74)

@Stable
private class Rush {
    /** เคยเห็นหลายใบแล้ว: เหลือใบเดียวก็ยังอยู่หน้ารายการ ไม่สลับหน้าใต้นิ้ว */
    var many by mutableStateOf(false)
    /** ใบที่กดรับแล้วไม่ผ่าน อยู่ต่อพร้อมเหตุผล */
    var failed by mutableStateOf(emptySet<String>())
    var working by mutableStateOf(emptySet<String>())
    var accepted by mutableStateOf(emptySet<String>())
    var all by mutableStateOf(Act.Idle)
    var count = 0

    fun waiting() = App.store.orders.orEmpty().filter { it.status == "slip_review" && it.id !in accepted }.sortedWith(compareBy({ if (it.mustCheckSlip) 1 else 0 }, { it.clockStart }))

    suspend fun take(o: ShopOrder): Boolean {
        Chime.stop()
        working = working + o.id
        val ok = App.store.post(o, "confirm-payment")
        working = working - o.id
        if (ok) count++ else failed = failed + o.id
        return ok
    }

    /** การ์ดที่รับแล้วพับหายก่อน แล้วค่อยดึงรายการใหม่ */
    suspend fun drop(o: ShopOrder) {
        accepted = accepted + o.id
        failed = failed - o.id
        if (waiting().isEmpty()) close(if (count > 1) "รับครบทุกออเดอร์แล้ว" else "รับออเดอร์แล้ว") else App.store.resync()
    }

    /** ไม่มีคำสั่งรับรวมในหลังบ้าน: ยืนยันทีละใบ ใบที่ไม่ผ่านอยู่ต่อ และบอกว่าใบไหน */
    fun takeAll(list: List<ShopOrder>) {
        if (all != Act.Idle || list.isEmpty()) return
        Chime.stop()
        all = Act.Busy
        failed = emptySet()
        working = list.map { it.id }.toSet()
        launchApp(onError = { all = Act.Idle; working = emptySet(); Toast.show(it) }) {
            val (ok, bad) = list.map { it to App.store.post(it, "confirm-payment", quiet = true) }.partition { it.second }
            val done = ok.map { it.first.id }
            count += ok.size
            working = emptySet()
            if (bad.isEmpty()) {
                Feedback.success()
                Chime.play(Chime.Name.Done)
                all = Act.Done
                delay(600)
                accepted = accepted + done
                val left = waiting().size
                close(if (left > 0) "รับแล้ว ${ok.size} ใบ เหลือตรวจสลิป $left" else "รับครบทุกออเดอร์แล้ว")
            } else {
                Feedback.error()
                Chime.play(Chime.Name.Error)
                failed = bad.map { it.first.id }.toSet()
                accepted = accepted + done
                Toast.show((if (ok.isEmpty()) "" else "รับแล้ว ${ok.size} ใบ ") + "ยังไม่ได้รับ " + bad.joinToString(" ") { "#${it.first.code}" })
                App.store.resync()
            }
            all = Act.Idle
        }
    }

    suspend fun close(text: String) {
        App.router.home(Lane.Cooking)
        Toast.show(text, good = true)
        App.store.silence()
        App.store.resync()
    }
}

private fun toSlip(o: ShopOrder) {
    App.store.silence()
    App.router.pushSlip(o.id)
}

private fun toChat(o: ShopOrder) {
    App.store.silence()
    App.router.openChat(o.id)
}

@Composable
fun PhoneIncoming() {
    val store = App.store
    val now = rememberNow()
    val rush = remember { Rush() }
    var ask by remember { mutableStateOf<PhoneAsk?>(null) }
    val list = rush.waiting()
    val asking by rememberUpdatedState(ask != null)
    LaunchedEffect(list.size) { if (list.size > 1) rush.many = true }
    val focus = LocalFocusManager.current
    LaunchedEffect(Unit) {
        focus.clearFocus()
        // รอบแรกดังตอนออเดอร์เข้าแล้ว · หยุดชั่วคราวระหว่างเลือกเหตุผลหรือกำลังรับ
        while (true) {
            delay(5500)
            if (!asking && rush.working.isEmpty() && rush.waiting().isNotEmpty()) Chime.play(Chime.Name.NewOrder)
        }
    }
    BackHandler { store.silence() }
    // พื้นเข้ม: ไอคอนแถบสถานะเป็นสีขาวระหว่างหน้านี้ค้างอยู่
    val view = LocalView.current
    DisposableEffect(view) {
        val bars = (view.context as? Activity)?.window?.let { WindowCompat.getInsetsController(it, view) }
        bars?.isAppearanceLightStatusBars = false
        onDispose { bars?.isAppearanceLightStatusBars = true }
    }
    Column(Modifier.fillMaxSize().background(K.colors.shop).pointerInput(Unit) { detectTapGestures {} }.statusBarsPadding()) {
        Row(Modifier.fillMaxWidth().height(56.dp).padding(horizontal = phoneSide() + 4.dp), Arrangement.SpaceBetween, Alignment.CenterVertically) {
            Row(Modifier.height(38.dp).box(K.colors.brandDeep, 19.dp).padding(horizontal = 16.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
                Ic(if (Feedback.sound) Icons.AutoMirrored.Filled.VolumeUp else Icons.AutoMirrored.Filled.VolumeOff, 19.dp, Color.White)
                T(if (Feedback.sound) "กำลังดัง" else "ปิดเสียงอยู่", b(15, W6), Color.White, maxLines = 1)
            }
            Box(Modifier.heightIn(min = 44.dp).widthIn(min = 72.dp).tap(rush.all == Act.Idle) { store.silence() }, Alignment.CenterEnd) { T("ดูทีหลัง", b(16, W6), Color.White) }
        }
        val one = list.firstOrNull()
        if (!rush.many && one != null && list.size == 1) Single(one, now, rush) { ask = it } else Many(list, now, rush) { ask = it }
    }
    PhoneAsks(ask) { ask = it }
}

// ---------- ใบเดียว ----------

@Composable
private fun ColumnScope.Single(o: ShopOrder, now: Long, rush: Rush, ask: (PhoneAsk) -> Unit) {
    Column(Modifier.weight(1f).fillMaxWidth().padding(horizontal = phoneSide() + 6.dp).semantics(mergeDescendants = true) { liveRegion = LiveRegionMode.Assertive }, Arrangement.spacedBy(2.dp, Alignment.CenterVertically)) {
        T("ออเดอร์ใหม่", b(18, W6), Peach)
        T("#${o.code}", b(68, W7).copy(lineHeight = 76.sp), Color.White, maxLines = 1)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            Ic(o.methodIcon, 22.dp, Color.White)
            T(listOfNotNull(if (o.method == "delivery") "ส่ง ${o.kmText.orEmpty()}" else o.placeText, if (o.method == "dinein") null else o.customer, o.queueNo?.let { "คิว ${queueLabel(it)}" }).joinToString(" "), b(18, W6), Color.White, maxLines = 2)
        }
        if (o.minutes(now) > 0) T("รอมา ${waitText(o.minutes(now))}", b(15), Color.White.copy(alpha = 0.8f))
    }
    Column(Modifier.fillMaxWidth().heightIn(max = LocalConfiguration.current.screenHeightDp.dp * 0.66f).background(Color.White, RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp)).navigationBarsPadding().padding(start = phoneSide() + 4.dp, end = phoneSide() + 4.dp, top = 22.dp, bottom = 12.dp)) {
        Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()).padding(bottom = 16.dp), Arrangement.spacedBy(14.dp)) {
            o.items.forEach { ItemLine(it.qty, it.line, it.noted, 22, 42.dp) }
            o.shopNotes.oneLine?.let { NoteTag(it, 17) }
            if (!o.dietNote.isNullOrEmpty()) NoteTag(o.dietNote, 17, bad = true)
            if (!o.deliveryNote.isNullOrEmpty()) {
                if (o.method == "delivery") Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Ic(Icons.Filled.Place, 22.dp, K.colors.ink)
                    T(o.deliveryNote, b(16, W6))
                } else NoteTag(o.deliveryNote, 17)
            }
            o.pickupAt?.let { NoteTag("นัดรับ ${slotText(it)}", 17) }
            if (o.customerFlagged) PhoneAlert("ลูกค้าเคยมีปัญหาเรื่องเงิน")
        }
        Line()
        Row(Modifier.fillMaxWidth().padding(vertical = 12.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
            Box(Modifier.weight(1f)) { if (o.slipOK) Paid(listOfNotNull(o.paidText, o.paidTime).joinToString(" · "), 16) else PhoneAlert(o.slipIssue ?: "ต้องตรวจสลิป", soft = o.payshop) }
            T(baht(o.total), b(26, W7), maxLines = 1)
        }
        if (o.slipOK) Box(Modifier.padding(bottom = 12.dp)) { MoneyAsk(o.moneyAsk, o.bankOK) }
        if (o.mustCheckSlip) PhoneButton("ตรวจสลิป", look = Look.Dark, height = 62.dp, size = 20, radius = 18.dp) { toSlip(o) }
        else ActButton(if (o.payshop) "เงินเข้าแล้ว เริ่มทำ" else "รับออเดอร์ เริ่มทำ", look = if (o.payshop) Look.Dark else Look.Brand, height = 62.dp, size = 20, radius = 18.dp, then = { rush.close("รับ #${o.code} แล้ว") }) { rush.take(o) }
        Row(Modifier.padding(top = 14.dp), Arrangement.spacedBy(8.dp)) {
            if (!o.payshop && !o.free) PhoneButton("ดูสลิป", Modifier.weight(1f), Look.Line, height = 48.dp, size = 15, radius = 24.dp) { toSlip(o) }
            PhoneButton("แชท", Modifier.weight(1f), Look.Line, Icons.Filled.ChatBubbleOutline, 48.dp, 15, 24.dp) { toChat(o) }
            PhoneButton("มีปัญหา", Modifier.weight(1f), Look.Line, height = 48.dp, size = 15, radius = 24.dp) {
                Chime.stop()
                ask(PhoneAsk.Problem(o))
            }
        }
    }
}

@Composable
private fun Paid(text: String, size: Int) = Row(horizontalArrangement = Arrangement.spacedBy(5.dp), verticalAlignment = Alignment.CenterVertically) {
    Ic(Icons.Filled.Check, (size + 4).dp, K.colors.ok)
    T(text, b(size, W7), K.colors.ok, maxLines = 1)
}

// ---------- หลายใบ ----------

@Composable
private fun ColumnScope.Many(list: List<ShopOrder>, now: Long, rush: Rush, ask: (PhoneAsk) -> Unit) {
    LazyColumn(Modifier.weight(1f), contentPadding = PaddingValues(start = phoneSide(), end = phoneSide(), bottom = 16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item("head") {
            Row(Modifier.padding(horizontal = 4.dp).semantics(mergeDescendants = true) { heading(); liveRegion = LiveRegionMode.Assertive }, Arrangement.spacedBy(10.dp)) {
                T("ออเดอร์ใหม่", b(28, W7), Color.White)
                Num("${list.size}", b(28, W7), Peach)
            }
        }
        items(list, key = { it.id }) { o -> Ticket(o, now, rush, Modifier.animateItem(Motion.quick(), Motion.move(), Beat.swap()), ask) }
    }
    val ok = list.filter { it.slipOK }
    Box(Modifier.fillMaxWidth().height(1.dp).background(Color.White.copy(alpha = 0.14f)))
    Box(Modifier.fillMaxWidth().navigationBarsPadding().padding(start = phoneSide(), end = phoneSide(), top = 12.dp, bottom = 10.dp).heightIn(min = 56.dp), Alignment.Center) {
        if (ok.isEmpty() && rush.all == Act.Idle) T("เหลือใบที่ต้องตรวจก่อนรับ", b(16, W6), Color.White.copy(alpha = 0.85f))
        else ActFrame(if (ok.size == 1) "รับออเดอร์ที่เหลือ" else "รับพร้อมกัน ${ok.size} ใบ", rush.all, height = 56.dp, size = 17, radius = 28.dp, enabled = rush.working.isEmpty()) { rush.takeAll(ok) }
    }
}

@Composable
private fun Ticket(o: ShopOrder, now: Long, rush: Rush, modifier: Modifier, ask: (PhoneAsk) -> Unit) = Column(
    modifier.fillMaxWidth().alpha(if (rush.all != Act.Idle && o.id in rush.working) 0.7f else 1f).box(Color.White, 20.dp).padding(start = 16.dp, end = 14.dp),
) {
    Row(Modifier.fillMaxWidth().heightIn(min = 46.dp).tap(scale = 1f, label = "ดูรายละเอียด") { ask(PhoneAsk.Detail(o.id)) }, Arrangement.spacedBy(9.dp), Alignment.CenterVertically) {
        T("#${o.code}", b(18, W7), maxLines = 1)
        Ic(o.methodIcon, 18.dp)
        T(o.boardSub, b(14), K.colors.muted, Modifier.weight(1f), maxLines = 1)
        T(o.boardClock(now), b(14, W6), if (o.isLate(now, 0)) K.colors.brandDark else K.colors.muted, maxLines = 1)
    }
    PhoneLine()
    Column(Modifier.padding(vertical = 10.dp), Arrangement.spacedBy(5.dp)) {
        o.items.forEach { i ->
            Row(Modifier.semantics(mergeDescendants = true) {}, Arrangement.spacedBy(10.dp)) {
                T("${i.qty}", b(16, W7), K.colors.brandDark, Modifier.widthIn(min = 19.dp), TextAlign.End)
                Column {
                    T(i.line, b(16, W6))
                    i.noted?.let { T(it, b(13, W7), K.colors.brandDark) }
                }
            }
        }
        o.shopNotes.oneLine?.let { NoteTag(it) }
        if (!o.dietNote.isNullOrEmpty()) NoteTag(o.dietNote, bad = true)
        o.pickupAt?.let { NoteTag("นัดรับ ${slotText(it)}") }
    }
    if (o.id in rush.failed) PhoneAlert("รับไม่สำเร็จ ลองกดอีกครั้ง", modifier = Modifier.padding(bottom = 8.dp))
    Row(Modifier.fillMaxWidth().padding(bottom = 14.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
        Row(Modifier.weight(1f), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
            if (o.slipOK) {
                T(baht(o.total), b(17, W7), maxLines = 1)
                Paid(if (o.free) "ฟรี" else "สลิปตรง", 14)
            } else {
                val gap = o.slipGap
                PhoneAlert(if (o.payshop) "${baht(o.total)} เช็กแอปถุงเงิน" else if (gap != null) "สลิป${if (gap > 0) "ขาด" else "เกิน"} ${baht(abs(gap))}" else o.slipIssue ?: "ต้องตรวจ", soft = o.payshop)
            }
        }
        val idle = rush.all == Act.Idle
        if (o.mustCheckSlip) PhoneButton("ตรวจสลิป", Modifier.width(124.dp), Look.Dark, height = 46.dp, radius = 23.dp, enabled = idle) { toSlip(o) }
        else ActButton("รับ", Modifier.width(124.dp), if (o.payshop) Look.Dark else Look.Brand, height = 46.dp, radius = 23.dp, enabled = idle, label = "รับ #${o.code}", then = { rush.drop(o) }) { rush.take(o) }
    }
}
