package com.kintaewnee.shop.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.ChatBubbleOutline
import androidx.compose.material.icons.filled.Image
import androidx.compose.material.icons.filled.PhotoCamera
import androidx.compose.material.icons.filled.Place
import androidx.compose.material.icons.filled.QrCode2
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material.icons.filled.SwapHoriz
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.kintaewnee.shop.api.Api
import com.kintaewnee.shop.api.ChatResponse
import com.kintaewnee.shop.api.SwapOptions
import com.kintaewnee.shop.ui.components.Hint
import com.kintaewnee.shop.ui.components.IconBtn
import com.kintaewnee.shop.ui.components.Input
import com.kintaewnee.shop.ui.components.Loader
import com.kintaewnee.shop.ui.components.LoadingOrError
import com.kintaewnee.shop.ui.components.OutlineButton
import com.kintaewnee.shop.ui.components.PrimaryButton
import com.kintaewnee.shop.ui.components.SwitchRow
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.TextBtn
import com.kintaewnee.shop.ui.theme.KType

private enum class PanelPage(val title: String) { Quick("ข้อความด่วน"), Eta("แจ้งเวลา"), Swap("เสนอเมนูแทน"), Spot("จุดรับของ") }

/** ตรงกับเซิร์ฟเวอร์ (SWAP_OK) */
internal val swapOk = setOf("slip_review", "preparing")
private val minutes = listOf(5, 10, 15, 20)

/** แผงเมนู ＋ ในห้องแชทลูกค้า: เก็บเงินเพิ่ม เสนอเมนูแทน จุดรับของ แจ้งเวลา รูปภาพ ถ่ายรูป ข้อความด่วน · คนส่งไม่มีสองอันแรก (ไม่มีปุ่มคืนเงินหรือยกเลิกออเดอร์) · คู่กับ ShopChatMenu.tsx และ ChatPanel.swift */
@Composable
internal fun ShopChatPanel(
    orderId: String, d: ChatResponse, quick: List<String>, busy: Boolean, rider: Boolean, onCharge: (() -> Unit)?, onPhoto: () -> Unit, onCamera: () -> Unit, onText: (String) -> Unit,
    /** (ปลายทางใต้ /orders/:id, ข้อมูล) */
    onCard: (String, Map<String, Any?>) -> Unit,
) = Column(Modifier.widthIn(max = 520.dp).fillMaxWidth().padding(horizontal = 12.dp), Arrangement.spacedBy(12.dp)) {
    var page by remember { mutableStateOf<PanelPage?>(null) }
    val canSwap = d.order?.status in swapOk
    val p = page
    if (p == null) {
        val full = Modifier.fillMaxWidth()
        buildList<@Composable () -> Unit> {
            if (onCharge != null) add { PanelTile(Icons.Filled.QrCode2, "เก็บเงินเพิ่ม", busy, full, onCharge) }
            if (!rider) add { PanelTile(Icons.Filled.SwapHoriz, "เสนอเมนูแทน", busy || !canSwap, full.alpha(if (canSwap) 1f else 0.4f)) { page = PanelPage.Swap } }
            add { PanelTile(Icons.Filled.Place, "จุดรับของ", busy, full) { page = PanelPage.Spot } }
            add { PanelTile(Icons.Filled.Schedule, "แจ้งเวลา", busy, full) { page = PanelPage.Eta } }
            add { PanelTile(Icons.Filled.Image, "รูปภาพ", busy, full, onPhoto) }
            add { PanelTile(Icons.Filled.PhotoCamera, "ถ่ายรูป", busy, full, onCamera) }
            add { PanelTile(Icons.Filled.ChatBubbleOutline, "ข้อความด่วน", busy, full) { page = PanelPage.Quick } }
        }.chunked(3).forEach { row ->
            Row(full) {
                row.forEach { tile -> Box(Modifier.weight(1f)) { tile() } }
                repeat(3 - row.size) { Spacer(Modifier.weight(1f)) }
            }
        }
        if (!rider && !canSwap) Hint("เสนอเมนูแทนได้หลังลูกค้าจ่าย และก่อนอาหารพร้อม", Modifier.fillMaxWidth(), TextAlign.Center)
        return@Column
    }
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        T(p.title, KType.headline, modifier = Modifier.weight(1f).semantics { heading() })
        IconBtn(Icons.AutoMirrored.Filled.ArrowBack, "ย้อนกลับ") { page = null }
    }
    Column(Modifier.fillMaxWidth().heightIn(max = 280.dp).verticalScroll(rememberScrollState()), Arrangement.spacedBy(8.dp)) {
        when (p) {
            PanelPage.Quick -> quick.forEach { q -> OutlineButton(q, height = 46.dp) { onText(q) } }
            PanelPage.Eta -> {
                Hint("แตะแล้วส่งบอกลูกค้าทันที")
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { minutes.forEach { n -> OutlineButton("$n นาที", Modifier.weight(1f)) { onText("อาหารเสร็จในอีกประมาณ $n นาที") } } }
            }
            PanelPage.Swap -> Swap(orderId, busy) { line, item -> onCard("swaps", mapOf("line_id" to line, "menu_item_id" to item)) }
            PanelPage.Spot -> Spot(d.shop, busy) { onCard("messages", it) }
        }
    }
}

@Composable
private fun Spot(shop: ChatResponse.Place?, busy: Boolean, send: (Map<String, Any?>) -> Unit) {
    var note by remember { mutableStateOf("") }
    var pin by remember { mutableStateOf(false) }
    Input("จุดรับของ", note, { note = it.take(140) }, Modifier.fillMaxWidth(), "เช่น รับที่เคาน์เตอร์หน้าร้าน")
    if (shop?.lat != null && shop.lng != null) SwitchRow("แนบแผนที่ร้าน", pin) { pin = it }
    PrimaryButton("ส่งจุดรับของ", enabled = !busy && (note.isNotBlank() || pin), height = 46.dp) {
        send(mapOf("kind" to "pickup", "note" to note.trim()) + if (pin) mapOf("lat" to shop?.lat, "lng" to shop?.lng) else emptyMap())
    }
}

/** เลือกรายการที่หมด แล้วเลือกเมนูราคาเท่ากัน */
@Composable
private fun Swap(orderId: String, busy: Boolean, offer: (String, String) -> Unit) {
    // ไม่จำข้ามครั้ง: เมนูที่ยังขายได้เปลี่ยนตลอด
    val source = remember(orderId) { Loader<SwapOptions> { Api.get("/orders/$orderId/swaps") } }
    LaunchedEffect(source) { source.load() }
    var picked by remember { mutableStateOf<SwapOptions.Line?>(null) }
    val lines = source.data?.lines ?: return LoadingOrError(source.error) { source.load() }
    val line = picked ?: lines.singleOrNull()
    if (line == null) {
        Hint("รายการไหนหมด")
        lines.forEach { l -> OutlineButton("${l.name} ×${l.qty}", height = 46.dp) { picked = l } }
        return
    }
    Hint(if (line.choices.isEmpty()) "ไม่มีเมนูราคาเท่ากับ ${line.name} ให้เสนอแทน" else "ใช้อะไรแทน ${line.name} (ราคาเท่ากัน) ลูกค้าต้องกดตกลงก่อน")
    line.choices.forEach { c -> OutlineButton(c.name, height = 46.dp, enabled = !busy) { offer(line.id, c.id) } }
    if (lines.size > 1) TextBtn("เลือกรายการอื่น") { picked = null }
}
