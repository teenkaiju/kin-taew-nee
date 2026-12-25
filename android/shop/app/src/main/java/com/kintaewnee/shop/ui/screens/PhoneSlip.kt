package com.kintaewnee.shop.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Call
import androidx.compose.material.icons.filled.ChatBubbleOutline
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.PriorityHigh
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.kintaewnee.shop.App
import com.kintaewnee.shop.api.Api
import com.kintaewnee.shop.api.Badges
import com.kintaewnee.shop.api.ShopOrder
import com.kintaewnee.shop.store.Chime
import com.kintaewnee.shop.store.Feedback
import com.kintaewnee.shop.store.ShopStore.Watch
import com.kintaewnee.shop.store.Toast
import com.kintaewnee.shop.ui.BKK
import com.kintaewnee.shop.ui.Lane
import com.kintaewnee.shop.ui.baht
import com.kintaewnee.shop.ui.components.ActButton
import com.kintaewnee.shop.ui.components.AuthImage
import com.kintaewnee.shop.ui.components.Ic
import com.kintaewnee.shop.ui.components.IconBtn
import com.kintaewnee.shop.ui.components.Line
import com.kintaewnee.shop.ui.components.LoadingOrError
import com.kintaewnee.shop.ui.components.Look
import com.kintaewnee.shop.ui.components.NoteBox
import com.kintaewnee.shop.ui.components.PhoneButton
import com.kintaewnee.shop.ui.components.PhoneCard
import com.kintaewnee.shop.ui.components.PhoneLine
import com.kintaewnee.shop.ui.components.PhonePage
import com.kintaewnee.shop.ui.components.PintoEmpty
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.Tone
import com.kintaewnee.shop.ui.components.box
import com.kintaewnee.shop.ui.components.colors
import com.kintaewnee.shop.ui.queueLabel
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.W5
import com.kintaewnee.shop.ui.theme.W6
import com.kintaewnee.shop.ui.theme.W7
import com.kintaewnee.shop.ui.theme.b
import kotlin.math.abs
import kotlinx.coroutines.CancellationException

/** ตรวจสลิปบนมือถือ: รูปคู่กับตัวเลข รายการ ผลตรวจ ปุ่มติดล่าง · แบบ: MS-Slip · คู่กับ ios/shop/.../PhoneSlip.swift */
@Composable
fun PhoneSlip(id: String) {
    val store = App.store
    val context = LocalContext.current
    var ask by remember { mutableStateOf<PhoneAsk?>(null) }
    var zoom by remember { mutableStateOf(false) }
    val o = store.orders?.firstOrNull { it.id == id }
    LaunchedEffect(Unit) { if (store.orders == null) store.loadOrders() }
    DisposableEffect(Unit) {
        store.updateWatch(Watch.Orders)
        onDispose { if (store.watch == Watch.Orders) store.updateWatch(Watch.Badges) }
    }
    PhonePage(
        "ตรวจสลิป", o?.let { listOfNotNull("#${it.code}", it.boardSub, it.queueNo?.let { q -> "คิว ${queueLabel(q)}" }).joinToString(" ") }, { store.loadOrders() },
        actions = {
            if (o != null) {
                if (!o.phone.isNullOrEmpty()) IconBtn(Icons.Filled.Call, "โทรหาลูกค้า") { context.openUrl("tel:" + o.phone.filter { it.isDigit() || it == '+' }) }
                else IconBtn(Icons.Filled.ChatBubbleOutline, "แชทกับลูกค้า") { App.router.openChat(o.id) }
            }
        },
        foot = o?.let { x -> { Foot(x) { ask = it } } },
    ) {
        if (o == null) {
            if (store.orders == null) LoadingOrError(store.error) { store.loadOrders() } else PintoEmpty("ออเดอร์นี้จบแล้ว")
            return@PhonePage
        }
        Top(o) { zoom = true }
        PhoneCard {
            T("รายการที่สั่ง", b(14, W6), K.colors.muted)
            o.items.forEach { i ->
                Row(Modifier.semantics(mergeDescendants = true) {}, Arrangement.spacedBy(8.dp)) {
                    T("${i.qty}×", b(16, W7), K.colors.brandDark, Modifier.widthIn(min = 26.dp))
                    Column(Modifier.weight(1f)) {
                        T(i.name, b(16, W5))
                        if (!i.optionsText.isNullOrEmpty()) T(i.optionsText, b(13), K.colors.muted)
                        if (!i.note.isNullOrEmpty()) NoteTag(i.note)
                    }
                    if (i.price != null) T(baht(i.price * i.qty), b(16, W5), maxLines = 1)
                }
            }
            PhoneLine()
            if ((o.deliveryFee ?: 0) > 0) Pair2("ค่าส่ง", baht(o.deliveryFee ?: 0))
            val off = (o.discount ?: 0) + (o.promoDiscount ?: 0)
            if (off > 0) Pair2("ส่วนลด", "−${baht(off)}")
            Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                T("รวม", b(16, W7))
                T(baht(o.total), b(20, W7))
            }
        }
        PhoneCard(spacing = 14.dp) {
            slipChecks(o).forEach { (tone, text) -> Mark(tone, text) }
            o.slipUploadedAt?.let { T("แนบสลิปเมื่อ ${BKK.time(it)} น.", b(14), K.colors.muted) }
        }
        if (o.customerFlagged) NoteBox("ลูกค้าเคยมีปัญหาเรื่องเงิน ตรวจในแอปธนาคารให้แน่ใจ", Tone.Bad)
    }
    PhoneAsks(ask) { ask = it }
    if (zoom) SlipZoom(id) { zoom = false }
}

@Composable
private fun Pair2(k: String, v: String) = Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween) {
    T(k, b(15), K.colors.muted)
    T(v, b(15, W5))
}

@Composable
private fun Mark(tone: Tone, text: String) = Row(Modifier.semantics(mergeDescendants = true) {}, Arrangement.spacedBy(11.dp), Alignment.CenterVertically) {
    val (fg, bg) = tone.colors()
    Box(Modifier.size(30.dp).background(bg, CircleShape), Alignment.Center) { Ic(if (tone == Tone.Ok) Icons.Filled.Check else if (tone == Tone.Bad) Icons.Filled.Close else Icons.Filled.PriorityHigh, 18.dp, fg) }
    T(text, b(16, if (tone == Tone.Bad) W7 else W6), if (tone == Tone.Bad) K.colors.bad else K.colors.ink)
}

@Composable
private fun Top(o: ShopOrder, onZoom: () -> Unit) = Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
    Box(Modifier.weight(1f).height(228.dp).tap(label = "ดูสลิปเต็มจอ", onClick = onZoom).box(Color(0xFFE4E4E8), 20.dp).padding(12.dp), Alignment.Center) {
        AuthImage("/orders/${o.id}/slip", Modifier.fillMaxSize().clip(RoundedCornerShape(10.dp)), fit = true, label = "รูปสลิป แตะเพื่อดูเต็มจอ")
    }
    Column(Modifier.weight(1f), Arrangement.spacedBy(8.dp)) {
        val c = o.slipCheck
        val gap = o.slipGap
        Tile("ในสลิป", c?.amountRead?.let { baht(it) } ?: "อ่านไม่ได้")
        Tile("ต้องได้", baht(c?.amountExpected ?: o.total))
        if (gap != null) Tile(if (gap > 0) "ขาด" else "เกิน", baht(abs(gap)), Tone.Bad)
        else if (c?.duplicate == true) Tile("ผลตรวจ", "สลิปซ้ำ", Tone.Bad)
        else Tile("ผลตรวจ", if (o.slipOK) "ผ่าน" else "เช็กเพิ่ม", if (o.slipOK) Tone.Ok else Tone.Gray)
    }
}

@Composable
private fun Tile(k: String, v: String, tone: Tone = Tone.Gray) = Column(
    Modifier.fillMaxWidth().height(70.6.dp).box(if (tone == Tone.Bad) Color(0xFFFDECEC) else K.colors.surface, 16.dp).padding(horizontal = 14.dp).semantics(mergeDescendants = true) {}, Arrangement.Center,
) {
    T(k, b(14, W5), if (tone == Tone.Bad) K.colors.bad else K.colors.muted, maxLines = 1)
    T(v, b(if (v.length > 7) 20 else 25, W7), if (tone == Tone.Bad) K.colors.bad else if (tone == Tone.Ok) K.colors.ok else K.colors.ink, maxLines = 1)
}

@Composable
private fun ColumnScope.Foot(o: ShopOrder, ask: (PhoneAsk) -> Unit) {
    val store = App.store
    val on = store.offlineSince == null
    var asked by remember { mutableStateOf(false) }
    if (o.status != "slip_review") {
        T("ออเดอร์นี้ผ่านขั้นตรวจสลิปแล้ว", b(15), K.colors.muted)
        PhoneButton("กลับหน้าออเดอร์", look = Look.Line, height = 50.dp, radius = 25.dp) { App.router.home(App.router.lane) }
        return
    }
    val gap = o.slipGap ?: 0
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
        if (gap > 0) {
            if (asked) Row(Modifier.weight(1f).heightIn(min = 50.dp), Arrangement.spacedBy(6.dp, Alignment.CenterHorizontally), Alignment.CenterVertically) {
                Ic(Icons.Filled.Check, 19.dp, K.colors.ok)
                T("ส่งในแชทแล้ว", b(15, W6), K.colors.ok)
            } else ActButton("ขอให้โอนเพิ่ม ${baht(gap)}", Modifier.weight(1f), Look.Line, Icons.Filled.ChatBubbleOutline, 50.dp, 15, 25.dp, on, then = { asked = true }) {
                try {
                    Api.run("POST", "/orders/${o.id}/messages", mapOf("body" to "สลิปของออเดอร์ #${o.code} โอนมา ${baht(o.total - gap)} แต่ยอดคือ ${baht(o.total)} ขาด ${baht(gap)} ช่วยโอนเพิ่มแล้วส่งสลิปในแชทนี้ได้เลย"))
                    Feedback.success()
                    true
                } catch (e: CancellationException) {
                    throw e
                } catch (e: Exception) {
                    Chime.play(Chime.Name.Error)
                    Toast.show(e)
                    false
                }
            }
        } else PhoneButton("แชท", Modifier.weight(1f), Look.Line, Icons.Filled.ChatBubbleOutline, 50.dp, 15, 25.dp) { App.router.openChat(o.id) }
        PhoneButton("ยกเลิก", Modifier.width(130.dp), Look.Line, height = 50.dp, size = 15, radius = 25.dp, enabled = on, color = K.colors.bad) { ask(PhoneAsk.Problem(o)) }
    }
    T("ดูยอดจริงในแอปธนาคารก่อนกด", b(13), K.colors.muted)
    ActButton("เงินเข้าครบแล้ว เริ่มทำ", look = Look.Dark, height = 54.dp, size = 17, radius = 27.dp, enabled = on, then = {
        App.router.home(Lane.Cooking)
        Toast.show("รับ #${o.code} แล้ว", good = true)
        store.resync()
    }) { store.post(o, "confirm-payment") }
}
