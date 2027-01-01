package com.kintaewnee.shop.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.DirectionsBike
import androidx.compose.material.icons.filled.Call
import androidx.compose.material.icons.filled.Forum
import androidx.compose.material.icons.filled.OpenInFull
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.kintaewnee.shop.App
import com.kintaewnee.shop.api.Badges
import com.kintaewnee.shop.api.Courier
import com.kintaewnee.shop.api.ShopOrder
import com.kintaewnee.shop.api.SlipCheck
import com.kintaewnee.shop.api.oneLine
import com.kintaewnee.shop.launchApp
import com.kintaewnee.shop.store.Feedback
import com.kintaewnee.shop.store.ShopStore.Watch
import com.kintaewnee.shop.store.Toast
import com.kintaewnee.shop.ui.BKK
import com.kintaewnee.shop.ui.Labels
import com.kintaewnee.shop.ui.baht
import com.kintaewnee.shop.ui.components.AuthImage
import com.kintaewnee.shop.ui.components.Badge
import com.kintaewnee.shop.ui.components.Card
import com.kintaewnee.shop.ui.components.EmptyNote
import com.kintaewnee.shop.ui.components.Flow
import com.kintaewnee.shop.ui.components.Hint
import com.kintaewnee.shop.ui.components.Ic
import com.kintaewnee.shop.ui.components.Item
import com.kintaewnee.shop.ui.components.Line
import com.kintaewnee.shop.ui.components.LocalScreen
import com.kintaewnee.shop.ui.components.NoteBox
import com.kintaewnee.shop.ui.components.PickButton
import com.kintaewnee.shop.ui.components.Pill
import com.kintaewnee.shop.ui.components.PrimaryButton
import com.kintaewnee.shop.ui.components.SecondaryButton
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.TextBtn
import com.kintaewnee.shop.ui.components.Tone
import com.kintaewnee.shop.ui.components.card
import com.kintaewnee.shop.ui.components.colors
import com.kintaewnee.shop.ui.queueLabel
import com.kintaewnee.shop.ui.slotText
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.KType
import com.kintaewnee.shop.ui.theme.bold
import com.kintaewnee.shop.ui.theme.medium
import com.kintaewnee.shop.ui.theme.semibold
import kotlinx.serialization.json.JsonNull

/** แผ่นที่เปิดจากการ์ดออเดอร์ */
sealed interface OrderSheet {
    data class Slip(val o: ShopOrder) : OrderSheet
    data class NotPaid(val o: ShopOrder) : OrderSheet
    data class Refund(val o: ShopOrder) : OrderSheet
    data class ReportUnpaid(val o: ShopOrder) : OrderSheet
    data object NewWalkin : OrderSheet
    /** เปิดจากบอร์ดบนจอกว้าง */
    data class Detail(val id: String) : OrderSheet
    data object Done : OrderSheet
}

/** หน้าออเดอร์ (แท็บแรก) · มือถือ: ทีละช่อง (PhoneOrders.kt) · จอกว้าง: ทุกขั้นขึ้นพร้อมกันเป็นบอร์ด (WideBoard.kt) */
@Composable
fun OrdersView() {
    val store = App.store
    var sheet by remember { mutableStateOf<OrderSheet?>(null) }
    val now = rememberNow()

    DisposableEffect(Unit) {
        store.updateWatch(Watch.Orders)
        onDispose { if (store.watch == Watch.Orders) store.updateWatch(Watch.Badges) }
    }
    val view = LocalView.current
    DisposableEffect(view, Feedback.awake) {
        view.keepScreenOn = Feedback.awake
        onDispose { view.keepScreenOn = false }
    }
    LaunchedEffect(Unit) { store.loadCouriers() }

    if (LocalScreen.current.wide) {
        WideOrders(now) { sheet = it }
        sheet?.let { s -> OrderSheets(s) { sheet = null } }
    } else PhoneOrders(now)
}

@Composable
fun DoneList(list: List<ShopOrder>, onSheet: (OrderSheet) -> Unit) {
    if (list.isEmpty()) return EmptyNote("วันนี้ยังไม่มีออเดอร์ที่ปิด")
    Card(gap = 0.dp) {
        list.forEachIndexed { i, o ->
            if (i > 0) Line()
            Row(Modifier.fillMaxWidth().padding(vertical = 10.dp)) {
                Column(Modifier.weight(1f)) {
                    T("#${o.code} · ${o.customer}", KType.subheadline.semibold())
                    Hint("${Labels.method(o.method)} · ${Labels.status(o.status)} ${closedTime(o)}")
                    val note = o.unpaidNote
                    if (App.store.isOwner && note != null) Hint(note)
                    else if (App.store.isOwner && o.canReportUnpaid) TextBtn("แจ้งว่าไม่ได้รับเงิน", color = K.colors.bad) { onSheet(OrderSheet.ReportUnpaid(o)) }
                }
                T(baht(o.total), KType.subheadline.semibold())
            }
        }
    }
}

// ---------- การ์ดออเดอร์ ----------

/** inChat = อยู่ข้างห้องแชทของออเดอร์นี้แล้ว ไม่ต้องมีปุ่มแชท */
@Composable
fun OrderCard(o: ShopOrder, now: Long, prep: Int, couriers: List<Courier>, fresh: Boolean, modifier: Modifier, inChat: Boolean = false, onSheet: (OrderSheet) -> Unit) {
    var busy by remember(o.id) { mutableStateOf(false) }
    val late = o.isLate(now, prep)
    val go: (String, Map<String, Any?>) -> Unit = { action, body ->
        if (!busy) {
            busy = true
            launchApp(onError = { busy = false }) { App.store.act(o, action, body); busy = false }
        }
    }
    Column(
        modifier.alpha(if (busy) 0.6f else 1f).card(border = if (late || fresh) K.colors.brand else K.colors.line, width = if (late || fresh) 2.dp else 1.dp),
        Arrangement.spacedBy(10.dp),
    ) {
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp)) {
            Column(Modifier.weight(1f)) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    T("#${o.code}", KType.title3)
                    o.queueNo?.let { Pill("คิว ${queueLabel(it)}", Tone.Dark) }
                }
                Hint("${o.customer} · ${BKK.time(o.createdAt)}")
            }
            T(
                o.clockText(now), KType.subheadline.bold(), if (late) Color.White else K.colors.ink,
                Modifier.clip(CircleShape).background(if (late) K.colors.brand else K.colors.fill).padding(horizontal = 10.dp, vertical = 5.dp),
            )
        }
        Flow(6.dp) {
            Pill(o.whereText, if (o.method == "delivery") Tone.Brand else Tone.Gray)
            o.pickupAt?.let { Pill("นัด ${slotText(it)}", Tone.Warn) }
            payPill(o)?.let { (t, tone) -> Pill(t, tone) }
        }
        if (o.customerFlagged && o.status == "slip_review") NoteBox("ลูกค้าเคยมีปัญหาเรื่องเงิน ตรวจในแอปธนาคารให้แน่ใจ", Tone.Bad)
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            o.items.forEach { i ->
                Row(Modifier.semantics(mergeDescendants = true) {}, Arrangement.spacedBy(8.dp)) {
                    T("${i.qty}×", KType.headline, K.colors.brandDark, Modifier.widthIn(min = 28.dp))
                    Column {
                        T(i.name, KType.headline)
                        if (!i.optionsText.isNullOrEmpty()) T(i.optionsText, KType.subheadline, K.colors.muted)
                        if (i.noted != null) T("↳ ${i.noted}", KType.subheadline.semibold(), K.colors.brandDark)
                    }
                }
            }
        }
        o.shopNotes.oneLine?.let { NoteBox("จากแชท: $it") }
        if (!o.dietNote.isNullOrEmpty()) NoteBox("ข้อมูลการกิน: ${o.dietNote}")
        if (!o.deliveryNote.isNullOrEmpty()) NoteBox("โน้ตจากลูกค้า: ${o.deliveryNote}")
        if (o.method == "delivery") DeliveryRow(o, couriers) { id -> if (id != o.courierId) go("assign", mapOf("courier_id" to (id ?: JsonNull))) }
        Line()
        Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
            Hint("ยอดรวม")
            T(baht(o.total), KType.title3)
        }
        discountText(o)?.let { Hint(it) }
        Actions(o, !busy, go, inChat, onSheet)
    }
}

private fun payPill(o: ShopOrder): Pair<String, Tone>? = when {
    o.payshop -> "จ่ายที่ร้าน · เป๋าตัง" to Tone.Gray
    o.autoPassed -> "สลิปผ่านอัตโนมัติ" to Tone.Ok
    o.status == "slip_review" -> if (o.slipCheck?.amountMatch == false) "ยอดไม่ตรง" to Tone.Bad else "รอเช็กยอด" to Tone.Warn
    o.paidAt != null -> "ร้านยืนยันเงินเข้าแล้ว" to Tone.Gray
    else -> null
}

private fun discountText(o: ShopOrder): String? = listOfNotNull(
    o.promoDiscount?.takeIf { it > 0 }?.let { "โปร ${o.promoText.orEmpty()} −${baht(it)}" },
    o.discount?.takeIf { it > 0 }?.let { "โค้ด ${o.discountCode.orEmpty()} −${baht(it)}" },
    o.platformDiscount?.takeIf { it > 0 }?.let { "แอปออกส่วนลด โอนคืนร้านรอบ 11:00" },
).ifEmpty { null }?.joinToString(" · ")

@Composable
private fun DeliveryRow(o: ShopOrder, couriers: List<Courier>, assign: (String?) -> Unit) {
    val context = LocalContext.current
    if (o.status in setOf("preparing", "delivering") && (couriers.isNotEmpty() || o.courierId != null)) {
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
            Ic(Icons.AutoMirrored.Filled.DirectionsBike)
            T("คนส่ง", KType.subheadline, K.colors.muted, Modifier.weight(1f))
            val name = if (o.courierId == null) "ร้านส่งเอง" else couriers.firstOrNull { it.id == o.courierId }?.name ?: o.courierName ?: "พนักงานส่ง"
            PickButton(name, listOf(Item("ร้านส่งเอง", o.courierId == null) { assign(null) }) + couriers.map { c ->
                Item(c.name + if (c.off) " · ปิดรับงาน" else if ((c.activeJobs ?: 0) > 0) " · งานค้าง ${c.activeJobs}" else "", c.id == o.courierId) { if (c.off) Toast.show("${c.name} ปิดรับงานอยู่ เลือกคนอื่นหรือส่งเอง") else assign(c.id) }
            }, label = "คนส่ง")
        }
    }
    if (!o.phone.isNullOrEmpty()) SecondaryButton("โทร ${o.phone}", icon = Icons.Filled.Call) { context.openUrl("tel:" + o.phone.filter { it.isDigit() || it == '+' }) }
}

@Composable
private fun Actions(o: ShopOrder, enabled: Boolean, go: (String, Map<String, Any?>) -> Unit, inChat: Boolean, onSheet: (OrderSheet) -> Unit) {
    if (o.status == "slip_review") {
        if (o.payshop) Hint("ลูกค้าแจ้งว่าจ่ายผ่านเป๋าตัง ${baht(o.total)} แล้ว เช็กยอดในแอปถุงเงินก่อนกดยืนยัน")
        else if (!o.free) {
            SlipRow(o, onSheet)
            SlipRecheck(o)
            MoneyAsk(o.moneyAsk, o.bankOK)
        } else T(o.paidText, KType.headline, K.colors.ok)
        PrimaryButton(if (o.free || o.autoPassed) "รับออเดอร์ · เริ่มทำ" else "เงินเข้าแล้ว · เริ่มทำ", enabled = enabled) { go("confirm-payment", emptyMap()) }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            if (!o.free) SecondaryButton(if (o.payshop) "ไม่พบเงินเข้า · ยกเลิก" else "เงินไม่เข้า · ยกเลิก", Modifier.weight(1f), danger = true, enabled = enabled) { onSheet(OrderSheet.NotPaid(o)) }
            if (!inChat) ChatButton(o)
        }
        if (!o.payshop) TextBtn(if (o.free) "ทำให้ไม่ได้ · ยกเลิก" else "ทำให้ไม่ได้ · คืนเงิน", Modifier.fillMaxWidth(), K.colors.muted, enabled) { onSheet(OrderSheet.Refund(o)) }
        return
    }
    if (o.status == "preparing" && o.autoPassed && !o.free) SlipRow(o, onSheet)
    o.next?.let { n -> PrimaryButton(n, enabled = enabled) { go("advance", emptyMap()) } }
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        if (o.status == "preparing" && o.autoPassed && !o.free) SecondaryButton("เงินไม่เข้า", Modifier.weight(0.7f), danger = true, enabled = enabled) { onSheet(OrderSheet.NotPaid(o)) }
        if (o.status == "preparing" || o.status == "ready") SecondaryButton("ทำให้ไม่ได้ · คืนเงิน", Modifier.weight(1f), danger = true, enabled = enabled) { onSheet(OrderSheet.Refund(o)) }
        else Spacer(Modifier.weight(1f))
        if (!inChat) ChatButton(o)
    }
}

@Composable
private fun ChatButton(o: ShopOrder) = Box(
    Modifier.width(56.dp).height(44.dp).tap(scale = 0.95f) { App.store.silence(); App.router.openChat(o.id) }
        .semantics { contentDescription = "แชทกับลูกค้า" + if (o.unread > 0) " ยังไม่อ่าน ${o.unread}" else "" },
) {
    Box(Modifier.width(52.dp).height(44.dp).clip(RoundedCornerShape(12.dp)).background(K.colors.surface).border(1.dp, K.colors.line, RoundedCornerShape(12.dp)), Alignment.Center) {
        Ic(Icons.Filled.Forum, 22.dp, K.colors.ink)
    }
    Badge(o.unread, Modifier.align(Alignment.TopEnd).offset(x = 2.dp, y = (-6).dp))
}

@Composable
private fun SlipRow(o: ShopOrder, onSheet: (OrderSheet) -> Unit) = Row(
    Modifier.fillMaxWidth().tap(label = "ดูสลิปเต็ม") { onSheet(OrderSheet.Slip(o)) }.clip(RoundedCornerShape(12.dp)).background(K.colors.bgSoft).padding(10.dp), Arrangement.spacedBy(12.dp),
) {
    AuthImage("/orders/${o.id}/slip", Modifier.size(56.dp, 76.dp).clip(RoundedCornerShape(8.dp)), label = "สลิป")
    SlipText(o.slipCheck, Modifier.weight(1f))
    Ic(Icons.Filled.OpenInFull, 16.dp)
}

@Composable
fun SlipText(check: SlipCheck?, modifier: Modifier = Modifier) = Column(modifier, Arrangement.spacedBy(4.dp)) {
    check?.bankLine?.let { (t, tone) -> T(t, KType.footnote.bold(), tone.colors().first) }
    check?.amountLine?.let { (t, tone) -> T(t, if (tone == Tone.Bad) KType.footnote.bold() else KType.footnote.medium(), tone.colors().first) }
    val (t, tone) = check?.checkLine ?: ("ยังไม่ได้ตรวจ" to Tone.Gray)
    T(t, KType.footnote, tone.colors().first)
    if (check?.autoPassed == true) Hint("เช็กยอดในแอปธนาคารได้ภายหลัง ถ้าไม่เข้ากดยกเลิกได้")
}
