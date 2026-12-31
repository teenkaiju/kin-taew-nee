package com.kintaewnee.shop.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Call
import androidx.compose.material.icons.filled.ChatBubbleOutline
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.OpenInFull
import androidx.compose.material.icons.filled.PriorityHigh
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.kintaewnee.shop.App
import com.kintaewnee.shop.api.Api
import com.kintaewnee.shop.api.ShopOrder
import com.kintaewnee.shop.launchApp
import com.kintaewnee.shop.store.Feedback
import com.kintaewnee.shop.store.Toast
import com.kintaewnee.shop.ui.BKK
import com.kintaewnee.shop.ui.baht
import com.kintaewnee.shop.ui.components.AuthImage
import com.kintaewnee.shop.ui.components.BoardButton
import com.kintaewnee.shop.ui.components.Capsule
import com.kintaewnee.shop.ui.components.EDGE
import com.kintaewnee.shop.ui.components.EmptyNote
import com.kintaewnee.shop.ui.components.GAP
import com.kintaewnee.shop.ui.components.Ic
import com.kintaewnee.shop.ui.components.IconBtn
import com.kintaewnee.shop.ui.components.Item
import com.kintaewnee.shop.ui.components.KV
import com.kintaewnee.shop.ui.components.Line
import com.kintaewnee.shop.ui.components.LoadingOrError
import com.kintaewnee.shop.ui.components.LocalScreen
import com.kintaewnee.shop.ui.components.NoteBox
import com.kintaewnee.shop.ui.components.OutlineButton
import com.kintaewnee.shop.ui.components.Pill
import com.kintaewnee.shop.ui.components.PopMenu
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.Tone
import com.kintaewnee.shop.ui.components.ZoomImage
import com.kintaewnee.shop.ui.components.box
import com.kintaewnee.shop.ui.components.colors
import com.kintaewnee.shop.ui.components.panel
import com.kintaewnee.shop.ui.queueLabel
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.W5
import com.kintaewnee.shop.ui.theme.W6
import com.kintaewnee.shop.ui.theme.W7
import com.kintaewnee.shop.ui.theme.b
import com.kintaewnee.shop.ui.waitText
import kotlin.math.abs

/** ตรวจสลิปเต็มจอ (จอกว้าง): ออเดอร์ | สลิป | ผลตรวจและปุ่ม · แบบ: S2-Slip */
@Composable
fun SlipScreen(id: String) {
    val store = App.store
    val screen = LocalScreen.current
    val now = rememberNow()
    var sheet by remember { mutableStateOf<OrderSheet?>(null) }
    var zoom by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { if (store.orders == null) store.loadOrders() }
    val o = store.orders?.firstOrNull { it.id == id }
    Column(Modifier.fillMaxSize().background(K.colors.bgSoft).pointerInput(Unit) { detectTapGestures {} }.statusBarsPadding().padding(start = EDGE, end = EDGE, top = 8.dp), Arrangement.spacedBy(10.dp)) {
        SlipBar(o, id, now, screen.roomy)
        when {
            o != null -> Row(Modifier.weight(1f).navigationBarsPadding(), Arrangement.spacedBy(GAP)) {
                if (screen.roomy) {
                    OrderZone(o, Modifier.width(minOf(362.dp, screen.window * 0.303f)).fillMaxHeight())
                    SlipZone(o, Modifier.weight(1f).fillMaxHeight()) { zoom = true }
                    ResultZone(o, Modifier.width(384.dp).fillMaxHeight()) { sheet = it }
                } else {
                    Column(Modifier.weight(1f), Arrangement.spacedBy(GAP)) {
                        OrderZone(o, Modifier.fillMaxWidth().height(300.dp))
                        SlipZone(o, Modifier.fillMaxWidth().weight(1f)) { zoom = true }
                    }
                    ResultZone(o, Modifier.width(350.dp).fillMaxHeight()) { sheet = it }
                }
            }
            store.orders == null -> LoadingOrError(store.error) { store.loadOrders() }
            else -> EmptyNote("ออเดอร์นี้จบแล้ว")
        }
    }
    sheet?.let { s -> OrderSheets(s) { sheet = null } }
    if (zoom) SlipZoom(id) { zoom = false }
}

/** ดูสลิปเต็มจอ */
@Composable
fun SlipZoom(id: String, onClose: () -> Unit) = Dialog(onClose, DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false)) {
    Box(Modifier.fillMaxSize().background(Color.Black)) {
        ZoomImage("/orders/$id/slip", Modifier.fillMaxSize().padding(16.dp))
        IconBtn(Icons.Filled.Close, "ปิด", Modifier.statusBarsPadding().padding(8.dp), Color.White, onClick = onClose)
    }
}

@Composable
private fun SlipBar(o: ShopOrder?, id: String, now: Long, roomy: Boolean) = Row(Modifier.fillMaxWidth().height(52.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
    val context = LocalContext.current
    Capsule(null, icon = Icons.AutoMirrored.Filled.ArrowBack, label = "กลับ") { App.router.slip = null }
    if (o == null) return@Row
    T("ตรวจสลิป #${o.code}", b(22, W7), modifier = Modifier.padding(start = 4.dp).semantics { heading() }, maxLines = 1)
    o.queueNo?.let { Pill("คิว ${queueLabel(it)}", Tone.Dark) }
    T("รอ ${waitText(o.minutes(now))}", b(12, W6), Color.White, Modifier.box(if (o.isLate(now, 0)) K.colors.brand else K.colors.muted, 14.dp).padding(horizontal = 9.dp, vertical = 4.dp), maxLines = 1)
    Spacer(Modifier.weight(1f))
    Capsule("แชทกับลูกค้า", icon = Icons.Filled.ChatBubbleOutline) { App.router.openChat(o.id) }
    if (roomy && !o.phone.isNullOrEmpty()) Capsule("โทร", icon = Icons.Filled.Call) { context.openUrl("tel:" + o.phone.filter { it.isDigit() || it == '+' }) }
    val list = App.store.orders.orEmpty().filter { it.status == "slip_review" && !it.payshop && !it.slipOK }.sortedBy { it.clockStart }
    val at = list.indexOfFirst { it.id == id }
    val next = if (at < 0) list.firstOrNull() else if (list.size > 1) list[(at + 1) % list.size] else null
    if (next != null && next.id != id) Capsule("ใบถัดไป") { App.router.slip = next.id }
}

@Composable
private fun Zone(title: String, value: String, modifier: Modifier, fill: Color = K.colors.zoneHead, ink: Color = K.colors.ink, content: @Composable ColumnScope.() -> Unit) = Column(modifier.panel()) {
    Row(Modifier.fillMaxWidth().height(54.dp).background(fill).padding(horizontal = 18.dp).semantics(mergeDescendants = true) {}, Arrangement.SpaceBetween, Alignment.CenterVertically) {
        T(title, b(16, W7), ink)
        T(value, b(20, W7), ink)
    }
    content()
}

@Composable
private fun OrderZone(o: ShopOrder, modifier: Modifier) = Zone("ออเดอร์", baht(o.total), modifier) {
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(18.dp), Arrangement.spacedBy(14.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
            Ic(o.methodIcon, 21.dp)
            T(if (o.method == "dinein") o.placeText else "${o.customer} ${o.placeText}", b(17, W7))
        }
        o.items.forEach { i ->
            Line()
            Row(Modifier.semantics(mergeDescendants = true) {}, Arrangement.spacedBy(12.dp)) {
                Box(Modifier.defaultMinSize(36.dp, 36.dp).box(K.colors.fill, 11.dp), Alignment.Center) { T("${i.qty}", b(18, W7)) }
                Column(Modifier.weight(1f).padding(top = 5.dp), Arrangement.spacedBy(2.dp)) {
                    T(i.name, b(17, W6))
                    if (!i.optionsText.isNullOrEmpty()) T(i.optionsText, b(14), K.colors.muted)
                    if (!i.note.isNullOrEmpty()) NoteTag(i.note)
                }
                if (i.price != null) T(baht(i.price * i.qty), b(17, W6), modifier = Modifier.padding(top = 5.dp), maxLines = 1)
            }
        }
        val off = (o.discount ?: 0) + (o.promoDiscount ?: 0)
        if ((o.deliveryFee ?: 0) > 0) { Line(); KV("ค่าส่ง", baht(o.deliveryFee ?: 0)) }
        if (off > 0) KV("ส่วนลด", "−${baht(off)}")
        if (o.customerFlagged) NoteBox("ลูกค้าเคยมีปัญหาเรื่องเงิน ตรวจในแอปธนาคารให้แน่ใจ", Tone.Bad)
        o.chatLast?.takeIf { !it.mine }?.let { c ->
            Column(Modifier.fillMaxWidth().box(K.colors.cardHead, 16.dp).padding(horizontal = 14.dp, vertical = 12.dp), Arrangement.spacedBy(2.dp)) {
                T("${o.customer} ${BKK.time(c.at)}", b(13), K.colors.muted)
                T(c.body, b(15, W5), maxLines = 4)
            }
        }
    }
}

@Composable
private fun SlipZone(o: ShopOrder, modifier: Modifier, onZoom: () -> Unit) = Zone("สลิปที่ส่งมา", o.slipCheck?.amountRead?.let { baht(it) }.orEmpty(), modifier) {
    Column(Modifier.fillMaxSize().padding(18.dp), Arrangement.spacedBy(14.dp)) {
        Box(Modifier.weight(1f).fillMaxWidth().tap(scale = 0.99f, onClick = onZoom).box(Color(0xFFE4E4E8), 18.dp).padding(18.dp), Alignment.Center) {
            AuthImage("/orders/${o.id}/slip", Modifier.fillMaxSize(), fit = true, label = "รูปสลิป แตะเพื่อดูเต็มจอ")
        }
        Capsule("ดูรูปเต็มจอ", Modifier.fillMaxWidth(), icon = Icons.Filled.OpenInFull, onClick = onZoom)
    }
}

/** ผลตรวจสลิปทีละข้อ */
fun slipChecks(o: ShopOrder): List<Pair<Tone, String>> = buildList<Pair<Tone, String>> {
    val c = o.slipCheck
    val gap = o.slipGap
    add(if (gap != null) Tone.Bad to (if (gap > 0) "ยอดไม่ครบ" else "ยอดเกิน ${baht(-gap)}") else if (c?.amountMatch == true) Tone.Ok to "ยอดครบ" else Tone.Warn to "อ่านยอดในสลิปไม่ได้")
    add(if (c?.qrRead == true) Tone.Ok to "QR ถูกต้อง" else Tone.Warn to "อ่าน QR บนสลิปไม่ได้")
    add(if (c?.duplicate == true) Tone.Bad to "สลิปซ้ำ" else Tone.Ok to "ไม่ใช่สลิปซ้ำ")
    val day = c?.slipDate?.let { BKK.sec(it) }
    add(if (day == null) Tone.Warn to "สลิปไม่บอกวันที่โอน" else if (BKK.isToday(day)) Tone.Ok to "โอนวันนี้" else Tone.Warn to "โอนวันที่ ${BKK.day(day)}")
    // เวลาที่ห่างเกินไปอยู่ใน crossLines แล้ว
    c?.timeLine?.let { (text, tone) -> if (tone != Tone.Bad) add(tone to text) }
    c?.crossLines?.forEach { add(Tone.Bad to it) }
    if (c?.transfer?.state != "ok" && (c?.uploadedAfterQrExpiry == true || c?.withinQrTime == false)) add(Tone.Warn to "แนบหลัง QR หมดอายุ")
}.sortedBy { it.first != Tone.Bad } // ข้อที่ผิดขึ้นก่อน จะได้ไม่ตกไปอยู่ใต้จอ

@Composable
private fun ResultZone(o: ShopOrder, modifier: Modifier, onSheet: (OrderSheet) -> Unit) {
    val store = App.store
    val gap = o.slipGap
    val bad = gap != null || o.slipCheck?.duplicate == true
    val title = if (gap != null) (if (gap > 0) "ขาด " else "เกิน ") + baht(abs(gap)) else if (bad) "สลิปซ้ำ" else if (o.slipOK) "ผ่าน" else "เช็กเพิ่ม"
    var busy by remember(o.id) { mutableStateOf(false) }
    var menu by remember { mutableStateOf(false) }
    val enabled = !busy && store.offlineSince == null
    Zone("ผลตรวจ", title, modifier, if (bad) K.colors.bad else if (o.slipOK) K.colors.ok else K.colors.warn, Color.White) {
        Column(Modifier.fillMaxSize().padding(18.dp), Arrangement.spacedBy(14.dp)) {
            Column(Modifier.weight(1f).verticalScroll(rememberScrollState()), Arrangement.spacedBy(6.dp)) {
                slipChecks(o).forEach { (tone, text) ->
                    val (fg, bg) = tone.colors()
                    Row(Modifier.heightIn(min = 36.dp).semantics(mergeDescendants = true) {}, Arrangement.spacedBy(11.dp), Alignment.CenterVertically) {
                        Box(Modifier.size(28.dp).clip(CircleShape).background(bg), Alignment.Center) { Ic(if (tone == Tone.Ok) Icons.Filled.Check else if (tone == Tone.Bad) Icons.Filled.Close else Icons.Filled.PriorityHigh, 17.dp, fg) }
                        T(text, b(16, if (tone == Tone.Bad) W7 else W6), if (tone == Tone.Bad) K.colors.bad else K.colors.ink)
                    }
                }
                o.slipUploadedAt?.let { T("แนบสลิปเมื่อ ${BKK.time(it)} น.", b(14), K.colors.muted, Modifier.padding(start = 39.dp)) }
                if (gap != null && gap > 0) Column(Modifier.padding(top = 8.dp), Arrangement.spacedBy(10.dp)) {
                    Line()
                    T("เงินยังไม่ครบ", b(14, W6), K.colors.muted)
                    Message(o, "ขอให้โอนเพิ่ม ${baht(gap)}", "สลิปของออเดอร์ #${o.code} โอนมา ${baht(o.total - gap)} แต่ยอดคือ ${baht(o.total)} ขาด ${baht(gap)} ช่วยโอนเพิ่มแล้วส่งสลิปในแชทนี้ได้เลย", main = true)
                    if (o.method != "delivery") Message(o, "บอกว่าจ่ายเงินสดที่ร้านได้", "ออเดอร์ #${o.code} ยังขาด ${baht(gap)} จ่ายเป็นเงินสดที่ร้านตอนรับอาหารได้เลย", main = false)
                }
            }
            if (o.status == "slip_review") {
                T("ดูยอดจริงในแอปธนาคารก่อนกด", b(13), K.colors.muted, Modifier.fillMaxWidth(), TextAlign.Center)
                BoardButton(if (busy) "กำลังรับ…" else "เงินเข้าครบแล้ว เริ่มทำ", dark = true, height = 56.dp, enabled = enabled) {
                    busy = true
                    launchApp(onError = { busy = false }) {
                        // กลับบอร์ดเสมอ ไม่เด้งไปใบถัดไป กันกดซ้ำแล้วรับใบที่ยังไม่ได้ดู
                        if (store.act(o, "confirm-payment")) App.router.slip = null
                        busy = false
                    }
                }
                Box {
                    OutlineButton("มีปัญหา ยกเลิกออเดอร์", danger = true, enabled = enabled) { menu = true }
                    PopMenu(menu, { menu = false }, listOf(Item("เงินไม่เข้า ยกเลิกออเดอร์", danger = true) { onSheet(OrderSheet.NotPaid(o)) }, Item("เงินเข้าแล้วแต่ทำให้ไม่ได้ คืนเงิน") { onSheet(OrderSheet.Refund(o)) }))
                }
            } else {
                T("ออเดอร์นี้ผ่านขั้นตรวจสลิปแล้ว", b(15), K.colors.muted, Modifier.fillMaxWidth(), TextAlign.Center)
                OutlineButton("กลับหน้าออเดอร์") { App.router.slip = null }
            }
        }
    }
}

/** ส่งข้อความสำเร็จรูปเข้าแชทลูกค้า (กดแล้วไม่ส่งซ้ำ) */
@Composable
private fun Message(o: ShopOrder, title: String, text: String, main: Boolean) {
    var sent by remember(o.id) { mutableStateOf(false) }
    val enabled = !sent && App.store.offlineSince == null
    val send = {
        sent = true
        launchApp(onError = { sent = false; Toast.show(it) }) {
            Api.run("POST", "/orders/${o.id}/messages", mapOf("body" to text))
            Feedback.success()
            Toast.show("ส่งข้อความถึง${o.customer}แล้ว")
        }
        Unit
    }
    val label = if (sent) "ส่งในแชทแล้ว" else title
    val icon = if (sent) Icons.Filled.Check else Icons.Filled.ChatBubbleOutline
    if (main) BoardButton(label, height = 58.dp, enabled = enabled, icon = icon, onClick = send) else OutlineButton(label, height = 50.dp, enabled = enabled, icon = icon, onClick = send)
}
