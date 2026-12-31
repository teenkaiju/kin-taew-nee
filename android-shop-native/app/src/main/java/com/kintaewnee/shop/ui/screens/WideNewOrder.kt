package com.kintaewnee.shop.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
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
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.VolumeOff
import androidx.compose.material.icons.automirrored.filled.VolumeUp
import androidx.compose.material.icons.filled.ChatBubbleOutline
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Place
import androidx.compose.material.icons.filled.WarningAmber
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.kintaewnee.shop.App
import com.kintaewnee.shop.api.Api
import com.kintaewnee.shop.api.MenuResponse
import com.kintaewnee.shop.api.ShopOrder
import com.kintaewnee.shop.api.moneyAsk
import com.kintaewnee.shop.api.oneLine
import com.kintaewnee.shop.launchApp
import com.kintaewnee.shop.store.Chime
import com.kintaewnee.shop.store.Feedback
import com.kintaewnee.shop.store.Toast
import com.kintaewnee.shop.ui.BKK
import com.kintaewnee.shop.ui.Tab
import com.kintaewnee.shop.ui.baht
import com.kintaewnee.shop.ui.components.BoardButton
import com.kintaewnee.shop.ui.components.Coord
import com.kintaewnee.shop.ui.components.EDGE
import com.kintaewnee.shop.ui.components.GAP
import com.kintaewnee.shop.ui.components.Ic
import com.kintaewnee.shop.ui.components.Line
import com.kintaewnee.shop.ui.components.Loader
import com.kintaewnee.shop.ui.components.LocalScreen
import com.kintaewnee.shop.ui.components.OutlineButton
import com.kintaewnee.shop.ui.components.RouteMap
import com.kintaewnee.shop.ui.components.StockChip
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.TextBtn
import com.kintaewnee.shop.ui.components.box
import com.kintaewnee.shop.ui.components.colors
import com.kintaewnee.shop.ui.components.rememberLoader
import com.kintaewnee.shop.ui.queueLabel
import com.kintaewnee.shop.ui.slotText
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.W5
import com.kintaewnee.shop.ui.theme.W6
import com.kintaewnee.shop.ui.theme.W7
import com.kintaewnee.shop.ui.theme.b
import com.kintaewnee.shop.ui.waitText
import kotlin.math.abs
import kotlinx.coroutines.delay

// ออเดอร์ใหม่เต็มจอ (จอกว้าง แอปเปิดอยู่): ดังจนกดรับหรือกดหยุดเสียง
// ใบเดียว = เห็นครบทั้งใบ · ตั้งแต่ 2 ใบ = ตาราง รับทีละใบหรือรับพร้อมกันทุกใบที่จ่ายครบ · แบบ: S2-NewOrder1 / S2-NewOrder4

@Composable
fun NewOrderScreen() {
    val store = App.store
    val roomy = LocalScreen.current.roomy
    val now = rememberNow()
    val menu = rememberLoader<MenuResponse>("/shop/menu")
    var working by remember { mutableStateOf(emptySet<String>()) }
    val waiting = store.orders.orEmpty().filter { it.status == "slip_review" }.sortedBy { it.clockStart }
    val cooking = store.orders.orEmpty().filter { it.status == "preparing" }.sortedBy { it.clockStart }
    val accept: (List<ShopOrder>) -> Unit = { list ->
        if (working.isEmpty()) {
            working = list.map { it.id }.toSet()
            launchApp(onError = { working = emptySet() }) {
                list.forEach { store.act(it, "confirm-payment") }
                working = emptySet()
            }
        }
    }
    val focus = LocalFocusManager.current
    LaunchedEffect(Unit) { focus.clearFocus() }
    // ดังซ้ำจนกว่าจะมีคนกด (รอบแรกดังตอนออเดอร์เข้าแล้ว)
    LaunchedEffect(Unit) {
        while (true) {
            delay(5500)
            Chime.play(Chime.Name.NewOrder)
        }
    }
    Column(
        Modifier.fillMaxSize().background(K.colors.shop).pointerInput(Unit) { detectTapGestures {} }.statusBarsPadding().navigationBarsPadding().padding(start = EDGE, end = EDGE, top = 4.dp, bottom = 10.dp),
        Arrangement.spacedBy(10.dp),
    ) {
        Row(Modifier.fillMaxWidth().height(56.dp).padding(horizontal = 4.dp), Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
            T("ออเดอร์ใหม่ ${waiting.size}", b(if (waiting.size == 1) 32 else 28, W7), Color.White, Modifier.semantics { heading(); liveRegion = LiveRegionMode.Assertive }, maxLines = 1)
            Row(Modifier.height(40.dp).box(K.colors.brandDeep, 20.dp).padding(horizontal = 16.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
                Ic(if (Feedback.sound) Icons.AutoMirrored.Filled.VolumeUp else Icons.AutoMirrored.Filled.VolumeOff, 20.dp, Color.White)
                T(if (Feedback.sound) "กำลังดัง" else "ปิดเสียงอยู่", b(17, W6), Color.White, maxLines = 1)
            }
            Spacer(Modifier.weight(1f))
            Box(Modifier.height(52.dp).tap { store.silence() }.box(Color.White.copy(alpha = 0.16f), 26.dp, Color.White.copy(alpha = 0.3f)).padding(horizontal = 24.dp), Alignment.Center) { T("หยุดเสียง ดูทีหลัง", b(17, W6), Color.White, maxLines = 1) }
        }
        val soldOut: @Composable () -> Unit = { SoldOutNow(menu, waiting) }
        Row(Modifier.weight(1f).fillMaxWidth(), Arrangement.spacedBy(GAP)) {
            if (waiting.size == 1) {
                val o = waiting[0]
                Ticket(o, cooking, now, working, accept, Modifier.weight(1f))
                Column(Modifier.width(if (roomy) 340.dp else 330.dp).fillMaxHeight(), Arrangement.spacedBy(GAP)) {
                    Place(o, Modifier.weight(1f))
                    Payment(o)
                    if (!roomy) { Kitchen(cooking, now, false); soldOut() }
                }
                if (roomy) Column(Modifier.width(330.dp).fillMaxHeight(), Arrangement.spacedBy(GAP)) {
                    Before(cooking, now, Modifier.weight(1f))
                    Kitchen(cooking, now, true)
                    soldOut()
                }
            } else {
                BoxWithConstraints(Modifier.weight(1f)) {
                    // สองแถวพอดีจอ ถ้าเกิน 4 ใบเลื่อนลงดูต่อ
                    val h = if (roomy) maxOf(250.dp, (maxHeight - GAP) / 2) else 250.dp
                    LazyVerticalGrid(GridCells.Fixed(if (roomy) 2 else 1), Modifier.fillMaxSize(), horizontalArrangement = Arrangement.spacedBy(GAP), verticalArrangement = Arrangement.spacedBy(GAP)) {
                        items(waiting, key = { it.id }) { o -> Tile(o, now, working, accept, Modifier.animateItem().heightIn(min = h)) }
                    }
                }
                Column(Modifier.width(if (roomy) 330.dp else 290.dp).fillMaxHeight(), Arrangement.spacedBy(GAP)) {
                    Total(waiting, Modifier.weight(1f))
                    Kitchen(cooking, now, false)
                    soldOut()
                    val ready = waiting.filter { it.slipOK }
                    if (ready.size > 1 && working.isEmpty()) MoneyAsk(ready.moneyAsk)
                    if (ready.size > 1) Box(Modifier.fillMaxWidth().heightIn(min = 60.dp).tap(working.isEmpty()) { accept(ready) }.box(Color.White, 22.dp), Alignment.Center) {
                        T(if (working.isEmpty()) "รับ ${ready.size} ใบที่สลิปตรง" else "กำลังรับ…", b(18, W6))
                    }
                }
            }
        }
    }
}

/** กล่องขาวบนพื้นน้ำตาล */
@Composable
private fun White(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) =
    Column(modifier.fillMaxWidth().box(Color.White, 22.dp).padding(horizontal = 18.dp, vertical = 16.dp), Arrangement.spacedBy(10.dp), content = content)

private fun openSlip(o: ShopOrder) {
    App.store.silence()
    App.router.slip = o.id
}

@Composable
private fun Accept(o: ShopOrder, title: String, height: Dp, size: Int, working: Set<String>, accept: (List<ShopOrder>) -> Unit, modifier: Modifier = Modifier) {
    if (o.slipOK || o.payshop) BoardButton(if (o.id in working) "กำลังรับ…" else if (o.payshop) "เงินเข้าแล้ว เริ่มทำ" else title, modifier, dark = o.payshop, height = height, size = size, enabled = working.isEmpty()) { accept(listOf(o)) }
    else BoardButton("ตรวจสลิป", modifier, dark = true, height = height, size = size) { openSlip(o) }
}

@Composable
private fun Money(k: String, v: String) = Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween) {
    T(k, b(16), K.colors.muted)
    T(v, b(16, W5))
}

// ---------- ใบเดียว ----------

@Composable
private fun Ticket(o: ShopOrder, cooking: List<ShopOrder>, now: Long, working: Set<String>, accept: (List<ShopOrder>) -> Unit, modifier: Modifier) = Column(
    modifier.fillMaxHeight().box(Color.White, 22.dp).padding(start = 22.dp, end = 22.dp, top = 14.dp, bottom = 22.dp), Arrangement.spacedBy(14.dp),
) {
    Row(horizontalArrangement = Arrangement.spacedBy(14.dp), verticalAlignment = Alignment.CenterVertically) {
        T("#${o.code}", b(46, W7), maxLines = 1)
        Column {
            T(listOfNotNull(o.customer, o.queueNo?.let { "คิว ${queueLabel(it)}" }).joinToString(" "), b(17, W6), maxLines = 1)
            T(if (o.minutes(now) < 1) "เพิ่งเข้า" else "รอมา ${waitText(o.minutes(now))}", b(15), K.colors.muted)
        }
    }
    Row(Modifier.fillMaxWidth().box(K.colors.brandTint, 14.dp).padding(horizontal = 14.dp, vertical = 12.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
        Ic(o.methodIcon, 21.dp, K.colors.brandDark)
        T(o.placeText, b(18, W7), modifier = Modifier.weight(1f))
        o.pickupAt?.let { T("นัด ${slotText(it)}", b(17, W7), K.colors.brandDark) }
    }
    Column(Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState()).padding(vertical = 6.dp), Arrangement.spacedBy(14.dp)) {
        o.items.forEach { ItemLine(it.qty, it.line, it.noted, 24, 40.dp) }
        o.shopNotes.oneLine?.let { NoteTag(it, 17) }
        if (!o.dietNote.isNullOrEmpty()) NoteTag(o.dietNote, 17, bad = true)
        if (o.method != "delivery" && !o.deliveryNote.isNullOrEmpty()) NoteTag(o.deliveryNote, 17)
        Line()
        if ((o.deliveryFee ?: 0) > 0) Money("ค่าส่ง", baht(o.deliveryFee ?: 0))
        val off = (o.discount ?: 0) + (o.promoDiscount ?: 0)
        if (off > 0) Money("ส่วนลด", "−${baht(off)}")
        Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
            T("รวม", b(18, W7))
            T(baht(o.total), b(26, W7))
        }
    }
    // เมนูเดียวกันที่กำลังทำอยู่ในใบอื่น (สูงสุด 2 อย่าง)
    val shared = o.items.mapNotNull { it.menuItemId }.distinct().mapNotNull { id ->
        val same = cooking.map { c -> c.code to c.items.filter { it.menuItemId == id }.sumOf { it.qty } }.filter { it.second > 0 }
        if (same.isEmpty()) null else Triple(o.items.first { it.menuItemId == id }.name, same.sumOf { it.second }, same.take(3).joinToString(" ") { "#${it.first}" })
    }.take(2)
    if (shared.isNotEmpty()) Column(Modifier.fillMaxWidth().box(K.colors.bgSoft, 16.dp).padding(horizontal = 16.dp, vertical = 14.dp), Arrangement.spacedBy(8.dp)) {
        T("รวมทำกับใบอื่นได้", b(15, W7))
        shared.forEach { (name, qty, codes) ->
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                T("$name กำลังทำอยู่ $qty", b(16, W5), modifier = Modifier.weight(1f))
                T(codes, b(15, W6), K.colors.brandDark, align = TextAlign.End)
            }
        }
    }
    Accept(o, "รับออเดอร์ เริ่มทำ", 68.dp, 22, working, accept)
}

/** ร้านส่ง = แผนที่กับที่อยู่ · วิธีอื่น = บอกว่าลูกค้าจะมารับหรือนั่งที่ไหน */
@Composable
private fun Place(o: ShopOrder, modifier: Modifier) = White(modifier) {
    val shop = App.store.shop
    if (o.method == "delivery" && o.deliveryLat != null && o.deliveryLng != null) {
        RouteMap(if (shop?.lat != null && shop.lng != null) Coord(shop.lat, shop.lng) else null, Coord(o.deliveryLat, o.deliveryLng), Modifier.weight(1f).fillMaxWidth().clip(RoundedCornerShape(14.dp)))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Ic(Icons.Filled.Place, 22.dp, K.colors.ink)
            Column {
                T(o.deliveryNote?.ifEmpty { null } ?: "ส่งตามหมุดบนแผนที่", b(17, W7), maxLines = 3)
                o.kmText?.let { T("$it จากร้าน", b(14), K.colors.muted) }
            }
        }
    } else Column(Modifier.weight(1f).fillMaxWidth(), Arrangement.spacedBy(8.dp, Alignment.CenterVertically), Alignment.CenterHorizontally) {
        Ic(o.methodIcon, 48.dp, K.colors.brandDark)
        T(o.placeText, b(26, W7), align = TextAlign.Center)
        T(if (o.method == "dinein") "ทำเสร็จแล้วเสิร์ฟที่โต๊ะ" else if (o.pickupCode.isNullOrEmpty()) "ทำเสร็จแล้วเรียกลูกค้า" else "ลูกค้าบอกรหัส ${o.pickupCode} ตอนมารับ", b(15), K.colors.muted, align = TextAlign.Center)
    }
    OutlineButton("แชทกับ${o.customer}", height = 46.dp, icon = Icons.Filled.ChatBubbleOutline) {
        App.store.silence()
        App.router.openChat(o.id)
    }
}

@Composable
private fun Payment(o: ShopOrder) = White {
    val fg = if (o.slipOK) K.colors.ok else if (o.payshop) K.colors.brandDark else K.colors.bad
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
        Ic(if (o.slipOK) Icons.Filled.Check else Icons.Filled.WarningAmber, 21.dp, fg)
        T(if (o.free) o.paidText else if (o.slipOK) "สลิปตรง ${baht(o.total)}" else o.slipIssue ?: "ต้องตรวจสลิป", b(17, W7), fg)
    }
    if (o.slipOK) MoneyAsk(o.moneyAsk, o.bankOK)
    if (!o.free) T(if (o.slipOK) "ยอดตรง ไม่ซ้ำ" + (o.paidTime?.let { " $it" } ?: o.slipUploadedAt?.let { " แนบสลิป ${BKK.time(it)} น." } ?: "") else "เช็กในแอปธนาคารก่อนรับออเดอร์", b(14), K.colors.muted)
    if (!o.payshop && !o.free) OutlineButton("ดูสลิป", height = 46.dp) { openSlip(o) }
}

@Composable
private fun Before(cooking: List<ShopOrder>, now: Long, modifier: Modifier) = White(modifier) {
    Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
        T("กำลังทำก่อนหน้า", b(16, W7))
        T("รอนานสุดก่อน", b(13), K.colors.muted)
    }
    Column(Modifier.weight(1f).verticalScroll(rememberScrollState()), Arrangement.spacedBy(14.dp)) {
        if (cooking.isEmpty()) T("ครัวว่างอยู่", b(15), K.colors.muted)
        cooking.forEach { c ->
            Row(Modifier.fillMaxWidth().heightIn(min = 36.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
                T("#${c.code}", b(17, W7), modifier = Modifier.widthIn(min = 66.dp), maxLines = 1)
                T(c.boardSub, b(15), K.colors.muted, Modifier.weight(1f), maxLines = 1)
                T(waitText(c.minutes(now)), b(15, W7), if (c.isLate(now, App.store.shop?.prepMinutes ?: 15)) K.colors.brandDark else K.colors.ink, maxLines = 1)
            }
        }
    }
}

// ---------- หลายใบ ----------

@Composable
private fun Tile(o: ShopOrder, now: Long, working: Set<String>, accept: (List<ShopOrder>) -> Unit, modifier: Modifier) = Column(
    modifier.fillMaxWidth().box(Color.White, 22.dp).padding(start = 18.dp, end = 18.dp, top = 12.dp, bottom = 18.dp), Arrangement.SpaceBetween,
) {
    val late = o.isLate(now, 0)
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
            T("#${o.code}", b(36, W7), maxLines = 1)
            Column(Modifier.weight(1f)) {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                    Ic(o.methodIcon, 17.dp, K.colors.ink)
                    T(if (o.method == "delivery") "ส่ง ${o.kmText.orEmpty()}" else if (o.method == "dinein") o.placeText.removePrefix("กินที่ร้าน ").ifEmpty { "กินที่ร้าน" } else "รับที่ร้าน", b(17, W7), maxLines = 1)
                }
                T(listOfNotNull(o.customer, o.pickupAt?.let { "นัด ${BKK.time(it)}" } ?: o.queueNo?.let { "คิว ${queueLabel(it)}" }).joinToString(" "), b(14), K.colors.muted, maxLines = 1)
            }
            Box(Modifier.height(34.dp).box(if (late) K.colors.brand else K.colors.fill, 17.dp).padding(horizontal = 12.dp), Alignment.Center) { T(o.boardClock(now), b(15, W7), if (late) Color.White else K.colors.ink, maxLines = 1) }
        }
        Line()
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            o.items.forEach { i ->
                Row(Modifier.semantics(mergeDescendants = true) {}, Arrangement.spacedBy(6.dp)) {
                    T("${i.qty}×", b(22, W7), K.colors.brandDark, Modifier.widthIn(min = 34.dp))
                    Column {
                        T(i.line, b(22, W7))
                        i.noted?.let { T(it, b(18, W7), K.colors.brandDark) }
                    }
                }
            }
            o.shopNotes.oneLine?.let { NoteTag(it, 17) }
            if (!o.dietNote.isNullOrEmpty()) NoteTag(o.dietNote, 17, bad = true)
        }
    }
    if (o.slipOK) Box(Modifier.padding(top = 10.dp)) { MoneyAsk(o.moneyAsk, o.bankOK) }
    Row(Modifier.padding(top = 12.dp), Arrangement.spacedBy(10.dp), Alignment.CenterVertically) {
        val gap = o.slipGap
        val fg = if (o.slipOK) K.colors.ok else if (o.payshop) K.colors.brandDark else K.colors.bad
        Column(Modifier.width(104.dp)) {
            T(baht(if (gap == null) o.total else o.slipCheck?.amountRead ?: o.total), b(20, W7), if (o.slipOK || o.payshop) K.colors.ink else K.colors.bad, maxLines = 1)
            Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
                Ic(if (o.slipOK) Icons.Filled.Check else Icons.Filled.WarningAmber, 15.dp, fg)
                T(if (o.free) "ฟรี" else if (o.slipOK) "สลิปตรง" else if (o.payshop) "เป๋าตัง" else if (gap != null) (if (gap > 0) "ขาด " else "เกิน ") + baht(abs(gap)) else "ต้องตรวจ", b(14, W6), fg, maxLines = 1)
            }
        }
        Accept(o, "รับ เริ่มทำ", 56.dp, 18, working, accept, Modifier.weight(1f))
    }
}

@Composable
private fun Total(list: List<ShopOrder>, modifier: Modifier) = White(modifier) {
    T("ต้องทำรวม ${list.size} ใบ", b(16, W7))
    Column(Modifier.weight(1f).verticalScroll(rememberScrollState()), Arrangement.spacedBy(14.dp)) {
        list.flatMap { it.items }.groupBy { it.name }.map { (n, i) -> n to i.sumOf { it.qty } }.sortedByDescending { it.second }.forEach { (n, q) ->
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                T(n, b(17, W6), modifier = Modifier.weight(1f))
                T("$q", b(22, W7), K.colors.brandDark)
            }
        }
    }
}

// ---------- ครัวและของหมด ----------

@Composable
private fun Kitchen(cooking: List<ShopOrder>, now: Long, big: Boolean) = White {
    val store = App.store
    Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
        T("ครัวตอนนี้", b(16, W7))
        cooking.firstOrNull()?.let { T("รอนานสุด ${waitText(it.minutes(now))}", b(14, W7), K.colors.brandDark) }
    }
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
        T("${cooking.size}", b(if (big) 48 else 38, W7))
        Column {
            T("ใบกำลังทำ", b(16, W6))
            T("พร้อมแล้ว ${store.orders.orEmpty().count { it.isLater }}", b(14), K.colors.muted)
        }
    }
    Line()
    val shop = store.shop ?: return@White
    val send: (Map<String, Any?>) -> Unit = { body -> launchApp { store.busy(body) } }
    if (shop.busy(now)) Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
        T(if (shop.extraMinutes(now) > 0) "ลูกค้าเห็น +${shop.extraMinutes(now)} นาทีอยู่" else "พักร้านส่งอยู่", b(14, W6), K.colors.warn)
        TextBtn("กลับปกติ") { send(mapOf("action" to "clear")) }
    } else {
        T("ทำไม่ทัน บวกเวลาให้ลูกค้าเห็น", b(14, W6), K.colors.muted)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf(10, 20).forEach { m -> OutlineButton("+$m นาที", Modifier.weight(1f)) { send(mapOf("action" to "extra", "minutes" to m)) } }
            if (shop.acceptDelivery) OutlineButton("พักส่ง 15", Modifier.weight(1f)) { send(mapOf("action" to "pause_delivery", "minutes" to 15)) }
        }
    }
}

/** วัตถุดิบ (ถ้าไม่มีใช้ชื่อเมนูในใบที่รออยู่) */
@Composable
private fun SoldOutNow(menu: Loader<MenuResponse>, waiting: List<ShopOrder>) {
    val d = menu.data ?: return
    var toggling by remember { mutableStateOf(emptySet<String>()) }
    val ids = waiting.flatMap { it.items }.mapNotNull { it.menuItemId }.toSet()
    data class C(val id: String, val name: String, val on: Boolean, val path: String)
    val chips = d.ingredients.orEmpty().map { C(it.id, it.name, it.available, "/shop/ingredients/${it.id}") }
        .ifEmpty { d.items.filter { it.id in ids }.map { C(it.id, it.name, it.available, "/shop/menu/items/${it.id}") } }
    if (chips.isEmpty()) return
    White {
        Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
            T("แตะถ้าของหมด", b(16, W7))
            TextBtn("ดูทั้งหมด") {
                App.store.silence()
                if (App.router.tab != Tab.Menu) App.router.select(Tab.Menu)
            }
        }
        Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), Arrangement.spacedBy(8.dp)) {
            chips.forEach { c ->
                StockChip(c.name, c.on, enabled = c.id !in toggling) {
                    toggling = toggling + c.id
                    launchApp(onError = { toggling = toggling - c.id }) {
                        if (!menu.run { Api.run("PATCH", c.path, mapOf("available" to !c.on)) }) Toast.show(menu.error ?: "บันทึกไม่สำเร็จ")
                        toggling = toggling - c.id
                    }
                }
            }
        }
    }
}
