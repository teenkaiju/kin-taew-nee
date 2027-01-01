package com.kintaewnee.shop.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.kintaewnee.shop.App
import com.kintaewnee.shop.api.Api
import com.kintaewnee.shop.api.MenuItem
import com.kintaewnee.shop.api.MenuResponse
import com.kintaewnee.shop.api.ShopOrder
import com.kintaewnee.shop.api.WalkinCreated
import com.kintaewnee.shop.launchApp
import com.kintaewnee.shop.store.Feedback
import com.kintaewnee.shop.ui.baht
import com.kintaewnee.shop.ui.components.AskSheet
import com.kintaewnee.shop.ui.components.Check
import com.kintaewnee.shop.ui.components.Chip
import com.kintaewnee.shop.ui.components.ErrorBanner
import com.kintaewnee.shop.ui.components.Field
import com.kintaewnee.shop.ui.components.Flow
import com.kintaewnee.shop.ui.components.Hint
import com.kintaewnee.shop.ui.components.KV
import com.kintaewnee.shop.ui.components.LoadingOrError
import com.kintaewnee.shop.ui.components.NoteBox
import com.kintaewnee.shop.ui.components.PrimaryButton
import com.kintaewnee.shop.ui.components.Segments
import com.kintaewnee.shop.ui.components.Sheet
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.Tone
import com.kintaewnee.shop.ui.components.ZoomImage
import com.kintaewnee.shop.ui.components.colors
import com.kintaewnee.shop.ui.components.rememberLoader
import com.kintaewnee.shop.ui.queueLabel
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.KType
import com.kintaewnee.shop.ui.theme.bold
import com.kintaewnee.shop.ui.theme.medium
import com.kintaewnee.shop.ui.theme.semibold
import com.kintaewnee.shop.userMessage

@Composable
fun OrderSheets(s: OrderSheet, onClose: () -> Unit) = when (s) {
    is OrderSheet.Slip -> Sheet(onClose, "สลิป #${s.o.code}") {
        KV("ยอดออเดอร์ #${s.o.code}", baht(s.o.total))
        SlipText(s.o.slipCheck)
        ZoomImage("/orders/${s.o.id}/slip")
    }
    is OrderSheet.NotPaid -> NotPaidSheet(s.o, onClose)
    is OrderSheet.Refund -> RefundSheet(s.o, onClose)
    is OrderSheet.ReportUnpaid -> ReportUnpaidSheet(s.o, onClose)
    OrderSheet.NewWalkin -> WalkinSheet(onClose)
    is OrderSheet.Detail -> OrderDetailSheet(s.id, onClose)
    OrderSheet.Done -> DoneSheet(onClose)
}

/** ไม่พบเงินเข้า: ไม่ต้องคืนเงิน ระบบแจ้งแอดมิน */
@Composable
private fun NotPaidSheet(o: ShopOrder, onClose: () -> Unit) {
    var reason by remember { mutableStateOf("") }
    AskSheet(
        "ยกเลิก #${o.code} เพราะเงินไม่เข้า?",
        "ยืนยันว่าเช็ก${if (o.payshop) "แอปถุงเงิน" else "แอปธนาคาร"}แล้วไม่พบเงินเข้า ${baht(o.total)} ลูกค้าจะได้ข้อความในแชท และระบบจะแจ้งแอดมิน ไม่ต้องคืนเงินเพราะเงินไม่ได้เข้าร้าน",
        "ยกเลิกออเดอร์", onClose, cancel = if (o.payshop) "กลับไปเช็กอีกครั้ง" else "กลับไปดูสลิป",
        action = { App.store.act(o, "reject", mapOf("not_paid" to true, "reason" to reason.trim().ifEmpty { null })) },
    ) { Field("ข้อความถึงลูกค้า (ไม่ใส่ก็ได้)", reason, { reason = it }, placeholder = "เช่น ยอดในสลิปไม่ตรง ช่วยส่งสลิปใหม่ในแชท", multiline = true) }
}

private const val SOLD_OUT = "ของหมด"

/** ลูกค้าจ่ายแล้วแต่ร้านทำให้ไม่ได้ → เปิดเรื่องคืนเงิน (ของหมด: ปิดขายเมนูนั้นให้เลย) */
@Composable
private fun RefundSheet(o: ShopOrder, onClose: () -> Unit) {
    var reason by remember { mutableStateOf(SOLD_OUT) }
    var picked by remember { mutableStateOf(emptySet<String>()) }
    val menuItems = remember(o) { o.items.mapNotNull { i -> i.menuItemId?.let { it to i.name } }.distinctBy { it.first } }
    AskSheet(
        if (o.refundDue == 0) "ยกเลิก #${o.code}?" else "ทำ #${o.code} ให้ไม่ได้ ต้องคืนเงินลูกค้า?",
        if (o.refundDue == 0) "ออเดอร์ฟรี ไม่ต้องคืนเงิน ลูกค้าจะเห็นเหตุผลที่เลือก" else "ลูกค้าจ่ายแล้ว ออเดอร์จะย้ายไป \"ต้องโอนเงินคืน\" ร้านต้องโอนคืน ${baht(o.refundDue)} ให้ลูกค้า ภายใน 24 ชม. หลังลูกค้าส่งบัญชีรับเงินคืน",
        if (o.refundDue == 0) "ยกเลิกออเดอร์" else "ยกเลิกและคืนเงิน", onClose, cancel = "ทำต่อ", enabled = reason.isNotBlank(),
        action = { App.store.act(o, "reject", mapOf("reason" to reason, "sold_out" to picked.toList().takeIf { reason == SOLD_OUT && it.isNotEmpty() })) },
    ) {
        Field("เหตุผล (ลูกค้าเห็น)", reason, { reason = it })
        Flow { listOf(SOLD_OUT, "ร้านต้องปิดฉุกเฉิน", "ลูกค้าขอยกเลิก (ตกลงในแชท)", "ทำไม่ทัน").forEach { p -> Chip(p, reason == p) { reason = p } } }
        if (reason == SOLD_OUT && menuItems.isNotEmpty()) Column {
            T("เมนูที่หมด (ปิดขายให้เลย)", KType.subheadline.medium())
            menuItems.forEach { (id, name) -> Check(id in picked, name) { on -> picked = if (on) picked + id else picked - id } }
        }
    }
}

/** ยืนยันเงินเข้าไปแล้วแต่ภายหลังพบว่าไม่เข้า → แจ้งแอดมิน */
@Composable
private fun ReportUnpaidSheet(o: ShopOrder, onClose: () -> Unit) {
    var note by remember { mutableStateOf("") }
    AskSheet(
        "แจ้งแอดมินว่าไม่ได้รับเงิน #${o.code}?", "ใช้เมื่อยืนยันเงินเข้าไปแล้ว แต่ภายหลังพบว่าเงินไม่เข้าบัญชีร้าน ทีมงานจะติดต่อกลับ",
        "แจ้งแอดมิน", onClose, danger = false, action = { App.store.act(o, "not-paid", mapOf("note" to note)) },
    ) { Field("รายละเอียด (ถ้ามี)", note, { note = it }, multiline = true) }
}

// ---------- คิวหน้าร้าน ----------

/** ออกเลขคิวให้ลูกค้าหน้าร้าน (คิวเดียวกับออนไลน์) */
@Composable
private fun WalkinSheet(onClose: () -> Unit) {
    val menu = rememberLoader<MenuResponse>("/shop/menu")
    val picked = remember { mutableStateMapOf<String, Int>() }
    var dineIn by remember { mutableStateOf(false) }
    var note by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var issued by remember { mutableStateOf<Int?>(null) }
    val items = menu.data?.items.orEmpty()
    val total = items.sumOf { it.price * (picked[it.id] ?: 0) }

    Sheet(onClose, "ออกคิวหน้าร้าน", locked = busy, footer = {
        PrimaryButton(if (busy) "กำลังออกคิว…" else "ออกเลขคิว · ${baht(total)}", enabled = !busy && total > 0) {
            busy = true
            error = null
            launchApp(onError = { error = userMessage(it); busy = false }) {
                val body = picked.filter { it.value > 0 }.map { mapOf("id" to it.key, "qty" to it.value) }
                issued = Api.post<WalkinCreated>("/shop/walkins", mapOf("items" to body, "dine_in" to dineIn, "note" to note)).walkin?.queueNo
                picked.clear()
                note = ""
                Feedback.success()
                App.store.loadOrders()
                busy = false
            }
        }
    }) {
        issued?.let { NoteBox("ออกคิว ${queueLabel(it)} แล้ว", Tone.Ok) }
        ErrorBanner(error ?: menu.error)
        Segments(listOf(true to "กินที่ร้าน", false to "กลับบ้าน"), dineIn) { dineIn = it }
        if (menu.data == null && menu.error == null) LoadingOrError(null) {}
        items.chunked(2).forEach { row ->
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                row.forEach { m -> WalkinCell(m, picked[m.id] ?: 0, Modifier.weight(1f)) { picked[m.id] = it } }
                if (row.size == 1) Box(Modifier.weight(1f))
            }
        }
        Field("หมายเหตุ (ถ้ามี)", note, { note = it }, placeholder = "เช่น ไม่เอาหนัง")
        Hint("ลูกค้าหน้าร้านจ่ายที่ร้านตามปกติ ระบบแค่ใส่เข้าคิวเดียวกับออนไลน์")
    }
}

@Composable
private fun WalkinCell(m: MenuItem, q: Int, modifier: Modifier, onChange: (Int) -> Unit) {
    val shape = RoundedCornerShape(12.dp)
    Row(
        modifier.clip(shape).background(if (q > 0) K.colors.brandTint else K.colors.surface).border(1.dp, if (q > 0) K.colors.brand else K.colors.line, shape).padding(10.dp),
        Arrangement.spacedBy(6.dp), Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f).heightIn(min = 48.dp).tap(m.sellable) { Feedback.tap(); onChange(minOf(50, q + 1)) }.semantics { contentDescription = "เพิ่ม ${m.name}" }, Arrangement.Center) {
            T(m.name, KType.subheadline.semibold(), if (m.sellable) K.colors.ink else K.colors.muted, maxLines = 2)
            Hint(if (m.sellable) baht(m.price) else "หมด")
        }
        if (q > 0) Box(
            Modifier.heightIn(min = 36.dp).tap { onChange(q - 1) }.semantics { contentDescription = "ลด ${m.name} ตอนนี้ $q" }.clip(CircleShape).background(K.colors.brand).padding(horizontal = 11.dp, vertical = 7.dp),
            Alignment.Center,
        ) { T("$q −", KType.subheadline.bold(), Color.White) }
    }
}

// ---------- ของหมดกดเร็ว ----------

