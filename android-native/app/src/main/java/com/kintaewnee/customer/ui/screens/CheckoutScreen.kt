package com.kintaewnee.customer.ui.screens

import android.content.Context
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.ConfirmationNumber
import androidx.compose.material.icons.filled.RadioButtonChecked
import androidx.compose.material.icons.filled.RadioButtonUnchecked
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.outlined.AddLocationAlt
import androidx.compose.material3.Icon
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.material.icons.outlined.QrCodeScanner
import com.kintaewnee.customer.store.TableQR
import com.kintaewnee.customer.store.TableSeat
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.kintaewnee.customer.AppState
import com.kintaewnee.customer.store.Ads
import com.kintaewnee.customer.api.Api
import com.kintaewnee.customer.api.ApiError
import com.kintaewnee.customer.api.CodesResponse
import com.kintaewnee.customer.api.CreatedOrder
import com.kintaewnee.customer.api.PickupSlot
import com.kintaewnee.customer.api.PublicCode
import com.kintaewnee.customer.api.Quote
import com.kintaewnee.customer.api.ShopDetail
import com.kintaewnee.customer.api.SlotsResponse
import com.kintaewnee.customer.ui.LocalNav
import com.kintaewnee.customer.ui.Routes
import com.kintaewnee.customer.ui.baht
import com.kintaewnee.customer.ui.timeText
import com.kintaewnee.customer.ui.components.ErrorBanner
import com.kintaewnee.customer.ui.components.Field
import com.kintaewnee.customer.ui.components.ListRow
import com.kintaewnee.customer.ui.components.ListSection
import com.kintaewnee.customer.ui.components.Chip
import com.kintaewnee.customer.ui.components.Loading
import com.kintaewnee.customer.ui.components.PrimaryButton
import com.kintaewnee.customer.ui.components.TopBar
import com.kintaewnee.customer.ui.components.rememberLocationRequest
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType
import com.kintaewnee.customer.ui.theme.bold
import com.kintaewnee.customer.ui.theme.semibold
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.util.UUID

/** ตะกร้า + วิธีรับ + วิธีจ่าย + โค้ดส่วนลด → ราคาจริงจาก POST /quote → สร้างออเดอร์ POST /orders */
@Composable
fun CheckoutScreen(shopId: String) {
    val nav = LocalNav.current
    val ctx = LocalContext.current
    val c = K.colors
    val cart = AppState.cart
    val loc = AppState.location
    val session = AppState.session
    val scope = rememberCoroutineScope()
    val haptic = LocalHapticFeedback.current
    val me by session.me.collectAsState()
    val carts by cart.carts.collectAsState()
    val location by loc.location.collectAsState()
    val locError by loc.error.collectAsState()
    val lines = carts[shopId].orEmpty()

    var data by remember { mutableStateOf<ShopDetail?>(null) }
    var method by remember { mutableStateOf("") }
    var payMethod by remember { mutableStateOf("promptpay") }
    var note by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("") }
    var table by remember { mutableStateOf("") }
    var codeInput by remember { mutableStateOf("") }
    var code by remember { mutableStateOf<String?>(null) }
    var codes by remember { mutableStateOf<List<PublicCode>>(emptyList()) }
    var quote by remember { mutableStateOf<Quote?>(null) }
    var quoteError by remember { mutableStateOf<String?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    // นัดเวลารับ (ร้านเปิดช่วงนัดรับ + รับที่ร้าน)
    var whenSlot by remember { mutableStateOf(false) }
    var slots by remember { mutableStateOf<List<PickupSlot>?>(null) }
    var slotAt by remember { mutableStateOf<Long?>(null) }
    val slotsOn = method == "pickup" && data?.shop?.pickupSlots == true

    val pin = location?.let { it.latitude to it.longitude }
    val payshopOK = method != "delivery" && (data?.shop?.payshopAllowed(method) ?: false)
    val canOrder = lines.isNotEmpty() && method.isNotEmpty() && quote != null && quoteError == null &&
        (method != "delivery" || (pin != null && phone.count { it.isDigit() } >= 9)) &&
        (method != "dinein" || table.isNotBlank()) &&
        (!slotsOn || !whenSlot || slotAt != null)
    val quoteKey = "$method|$payMethod|${code.orEmpty()}|${pin?.let { "${it.first},${it.second}" }.orEmpty()}|" + lines.joinToString(";") { "${it.key}x${it.qty}" }

    val requestLocation = rememberLocationRequest { ok -> if (ok) scope.launch { loc.fetch() } else loc.onDenied() }

    fun body(extra: Map<String, Any?> = emptyMap()): Map<String, Any?> {
        val b = mutableMapOf<String, Any?>(
            "shopId" to shopId, "items" to cart.payload(shopId), "method" to method, "payMethod" to payMethod, "discountCode" to code,
        )
        if (method == "delivery" && pin != null) { b["lat"] = pin.first; b["lng"] = pin.second }
        b.putAll(extra)
        return b
    }

    LaunchedEffect(shopId) {
        try {
            val d = Api.get<ShopDetail>("/shops/$shopId")
            data = d
            if (method.isEmpty()) {
                val m = d.shop.methods
                method = if (m.pickup) "pickup" else if (m.delivery) "delivery" else if (m.dinein) "dinein" else ""
                // สแกน QR โต๊ะร้านนี้ไว้ (ภายใน 4 ชม.) → กินที่ร้าน + ชื่อโต๊ะให้ (เฉพาะเมื่อเปิดฟีเจอร์)
                val seat = TableSeat.current(ctx, shopId)
                if (TableQR.enabled(session.config.value) && m.dinein && seat != null) {
                    method = "dinein"
                    if (table.isEmpty()) table = seat
                }
            }
            codes = runCatching { Api.get<CodesResponse>("/shops/$shopId/codes").codes }.getOrDefault(emptyList())
        } catch (e: Exception) { error = e.message }
    }
    LaunchedEffect(method) {
        if (!payshopOK) payMethod = "promptpay"
        if (method == "delivery" && note.isEmpty()) note = me?.user?.homeNote.orEmpty()
    }
    LaunchedEffect(slotsOn, whenSlot) {
        if (!slotsOn || !whenSlot) return@LaunchedEffect
        slots = null
        slots = runCatching { Api.get<SlotsResponse>("/shops/$shopId/slots").slots }.getOrDefault(emptyList())
    }
    LaunchedEffect(quoteKey) {
        if (method.isEmpty() || lines.isEmpty()) return@LaunchedEffect
        if (method == "delivery" && pin == null) { quote = null; quoteError = null; return@LaunchedEffect }
        delay(250)
        try { quote = Api.post<Quote>("/quote", body()); quoteError = null } catch (e: Exception) { quote = null; quoteError = e.message }
    }

    fun placeOrder() {
        if (me?.user == null) { nav.navigate(Routes.LOGIN); return }
        scope.launch {
            busy = true
            error = null
            try {
                val r = Api.post<CreatedOrder>("/orders", body(mapOf(
                    "phone" to if (method == "delivery") phone else null,
                    "note" to note.ifEmpty { null },
                    "tableLabel" to if (method == "dinein") table else null,
                    "tableSession" to if (method == "dinein") tableSession(ctx, shopId, table) else null,
                    "pickupAt" to if (slotsOn && whenSlot) slotAt else null,
                    // เข้าร้านจากการ์ดโฆษณาภายใน 2 ชม. → ร้านจ่ายค่าโฆษณาเมื่อออเดอร์สำเร็จ
                    "fromAd" to if (Ads.cameFromAd(shopId)) true else null,
                )))
                if (Ads.cameFromAd(shopId)) Ads.clearFromAd()
                cart.clear(shopId)
                haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                nav.navigate(Routes.order(r.id)) { popUpTo("checkout/{id}") { inclusive = true } }
            } catch (e: ApiError) {
                // ยังไม่ได้ยอมรับข้อกำหนด/กรอกชื่อ → โหลดบัญชีใหม่ แล้วหน้านั้นจะขึ้นให้ทำ (ตะกร้ายังอยู่)
                if (e.needs) session.reload() else error = e.message
            } catch (e: Exception) { error = e.message } finally { busy = false }
        }
    }

    Column(Modifier.fillMaxSize().background(c.bgSoft)) {
        TopBar(data?.shop?.name ?: "ตะกร้า", onBack = { nav.popBackStack() })
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).imePadding().padding(bottom = 16.dp)) {
            if (lines.isEmpty()) {
                ListSection { ListRow(divider = false) { Text("ตะกร้าว่าง", style = KType.body, color = c.muted) } }
            } else {
                ListSection("รายการ") {
                    lines.forEachIndexed { i, l ->
                        ListRow(divider = i < lines.lastIndex) {
                            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                Text(l.name, style = KType.body, color = c.ink)
                                if (l.choiceText.isNotEmpty()) Text(l.choiceText, style = KType.footnote, color = c.muted)
                                if (l.note.isNotEmpty()) Text("หมายเหตุ: ${l.note}", style = KType.footnote, color = c.muted)
                                Text(baht(l.unitPrice * l.qty), style = KType.subheadline, color = c.ink)
                            }
                            RoundIcon(Icons.Filled.Remove, "ลด ${l.name}", c.fill, c.ink, true) { cart.setQty(shopId, l.key, l.qty - 1) }
                            Text("${l.qty}", style = KType.headline, color = c.ink)
                            RoundIcon(Icons.Filled.Add, "เพิ่ม ${l.name}", c.fill, c.ink, l.qty < 50) { cart.setQty(shopId, l.key, l.qty + 1) }
                        }
                    }
                }
                ListSection("วิธีรับอาหาร") {
                    val m = data?.shop?.methods
                    if (m != null) {
                        val options = buildList {
                            if (m.pickup) add("pickup" to "รับที่ร้าน")
                            if (m.delivery) add("delivery" to "ร้านส่ง")
                            if (m.dinein) add("dinein" to "กินที่ร้าน")
                        }
                        Box(Modifier.padding(12.dp)) {
                            SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth()) {
                                options.forEachIndexed { i, (k, label) ->
                                    SegmentedButton(
                                        selected = method == k,
                                        onClick = { method = k },
                                        shape = SegmentedButtonDefaults.itemShape(i, options.size),
                                        colors = SegmentedButtonDefaults.colors(activeContainerColor = c.ink, activeContentColor = c.onInk, inactiveContainerColor = c.surface, inactiveContentColor = c.ink, activeBorderColor = c.ink, inactiveBorderColor = c.line),
                                        icon = {},
                                    ) { Text(label, style = KType.subheadline) }
                                }
                            }
                        }
                    }
                    Column(Modifier.padding(start = 12.dp, end = 12.dp, bottom = 12.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        when (method) {
                            "delivery" -> {
                                Row(
                                    Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).clickable { if (loc.hasPermission) scope.launch { loc.fetch() } else requestLocation() }.padding(vertical = 8.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                ) {
                                    Icon(if (pin == null) Icons.Outlined.AddLocationAlt else Icons.Filled.CheckCircle, null, tint = if (pin == null) c.brand else c.ok)
                                    Text(if (pin == null) "ปักหมุดที่ส่งจากตำแหน่งปัจจุบัน" else "ปักหมุดแล้ว · แตะเพื่ออัปเดต", style = KType.body, color = c.brand)
                                }
                                if (locError != null) Text(locError!!, style = KType.footnote, color = c.bad)
                                Field(note, { note = it }, "รายละเอียดที่ส่ง เช่น หอ 3 ห้อง 512")
                                Field(phone, { phone = it }, "เบอร์โทรให้ร้านติดต่อ", keyboard = KeyboardType.Phone)
                                val d = data?.shop?.delivery?.text
                                if (!d.isNullOrEmpty()) Text(d, style = KType.footnote, color = c.muted)
                            }
                            "dinein" -> {
                                Field(table, { table = it }, "เลขโต๊ะ")
                                val cfg = session.config.collectAsState().value
                                if (TableQR.enabled(cfg)) Row(
                                    Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).clickable {
                                        TableQR.scan(ctx, TableQR.origins(cfg), onFound = { t ->
                                            if (t.shopId == shopId) {
                                                TableSeat.scan(ctx, t)
                                                table = t.label
                                                error = null
                                                haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                                            } else error = "คิวอาร์นี้เป็นโต๊ะของร้านอื่น"
                                        }, onError = { error = it })
                                    }.padding(vertical = 8.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                ) {
                                    Icon(Icons.Outlined.QrCodeScanner, null, tint = c.brand)
                                    Text("สแกน QR โต๊ะ", style = KType.body, color = c.brand)
                                }
                            }
                            "pickup" -> {
                                if (slotsOn) Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    Chip("รับเร็วที่สุด", !whenSlot) { whenSlot = false }
                                    Chip("นัดเวลารับ", whenSlot) { whenSlot = true }
                                }
                                if (slotsOn && whenSlot) {
                                    val l = slots
                                    when {
                                        l == null -> Loading()
                                        l.isEmpty() -> Text("วันนี้ไม่มีช่วงนัดรับที่ว่างแล้ว", style = KType.subheadline, color = c.muted)
                                        else -> androidx.compose.foundation.lazy.LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                            items(l.size) { i ->
                                                val sl = l[i]
                                                val full = sl.left <= 0
                                                Column(
                                                    Modifier.clip(RoundedCornerShape(12.dp)).background(if (slotAt == sl.at) c.ink else c.bgSoft)
                                                        .clickable(enabled = !full) { slotAt = sl.at }.padding(horizontal = 14.dp, vertical = 8.dp),
                                                    horizontalAlignment = Alignment.CenterHorizontally,
                                                ) {
                                                    Text(timeText(sl.at), style = KType.subheadline.semibold(), color = if (slotAt == sl.at) c.onInk else if (full) c.muted else c.ink)
                                                    Text(if (full) "เต็มแล้ว" else "เหลือ ${sl.left} ที่", style = KType.caption, color = if (slotAt == sl.at) c.onInk else c.muted)
                                                }
                                            }
                                        }
                                    }
                                } else Text("รับเร็วที่สุด · ร้านทำประมาณ ${data?.shop?.waitMinutes ?: 0} นาที", style = KType.subheadline, color = c.muted)
                                Field(note, { note = it }, "หมายเหตุถึงร้าน (ไม่บังคับ)")
                            }
                        }
                    }
                }
                ListSection("วิธีจ่าย") {
                    PayOption("พร้อมเพย์ + แนบสลิป", payMethod == "promptpay", divider = payshopOK) { payMethod = "promptpay" }
                    if (payshopOK) PayOption("จ่ายตรงกับร้าน (เป๋าตัง)", payMethod == "payshop", divider = payMethod == "payshop") { payMethod = "payshop" }
                    if (payMethod == "payshop") ListRow(divider = false) {
                        Text("สแกน QR ถุงเงินของร้านในแอปเป๋าตัง ใช้สิทธิรัฐได้ตามรอบของรัฐ", style = KType.footnote, color = c.muted)
                    }
                }
                ListSection("โค้ดส่วนลด") {
                    val applied = code
                    if (applied != null) {
                        ListRow {
                            Icon(Icons.Filled.ConfirmationNumber, null, tint = c.brand)
                            Text(applied, style = KType.body, color = c.ink, modifier = Modifier.weight(1f))
                            TextButton(onClick = { code = null }) { Text("เอาออก", color = c.brand, style = KType.callout) }
                        }
                    } else {
                        Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Field(codeInput, { codeInput = it.uppercase() }, "กรอกโค้ด", Modifier.weight(1f))
                            TextButton(onClick = { code = codeInput.trim().uppercase() }, enabled = codeInput.isNotBlank()) {
                                Text("ใช้โค้ด", color = if (codeInput.isNotBlank()) c.brand else c.muted, style = KType.callout)
                            }
                        }
                        codes.forEach { pc ->
                            ListRow(onClick = { code = pc.code }) {
                                Column {
                                    Text(pc.code, style = KType.subheadline.bold(), color = c.ink)
                                    if (pc.description.isNotEmpty()) Text(pc.description, style = KType.footnote, color = c.muted)
                                }
                            }
                        }
                    }
                    val e = quote?.discountError
                    if (e != null) ListRow(divider = false) { Text(e, style = KType.footnote, color = c.bad) }
                }
                ListSection {
                    val q = quote
                    when {
                        q != null -> {
                            TotalRow("ค่าอาหาร", baht(q.subtotal))
                            q.promos.orEmpty().forEach { p -> TotalRow(p.name, "-${baht(p.amount)}") }
                            if (method == "delivery") TotalRow("ค่าส่ง", if (q.freeDelivery == true) "ส่งฟรี" else baht(q.deliveryFee))
                            if (q.discount > 0) TotalRow("ส่วนลด ${q.discountCode.orEmpty()}", "-${baht(q.discount)}")
                            ListRow(divider = false) {
                                Text("รวม", style = KType.headline, color = c.ink, modifier = Modifier.weight(1f))
                                Text(baht(q.total), style = KType.title3.bold(), color = c.ink)
                            }
                        }
                        quoteError != null -> ListRow(divider = false) { Text(quoteError!!, style = KType.body, color = c.bad) }
                        method == "delivery" && pin == null -> ListRow(divider = false) { Text("ปักหมุดที่ส่งก่อน จึงจะคิดค่าส่งได้", style = KType.body, color = c.muted) }
                        else -> Loading()
                    }
                }
            }
            ErrorBanner(error, Modifier.padding(16.dp))
        }
        if (lines.isNotEmpty()) {
            Box(Modifier.background(c.surface).navigationBarsPadding().padding(16.dp)) {
                PrimaryButton(
                    when {
                        busy -> "กำลังสร้างออเดอร์…"
                        me?.user == null -> "เข้าสู่ระบบเพื่อสั่ง"
                        payMethod == "payshop" -> "ไปจ่ายในเป๋าตัง"
                        else -> "ไปจ่ายเงิน"
                    },
                    { placeOrder() },
                    orange = true,
                    enabled = !busy && (me?.user == null || canOrder),
                )
            }
        }
    }
}

@Composable
private fun PayOption(label: String, on: Boolean, divider: Boolean, onClick: () -> Unit) {
    val c = K.colors
    ListRow(onClick = onClick, divider = divider) {
        Icon(if (on) Icons.Filled.RadioButtonChecked else Icons.Filled.RadioButtonUnchecked, null, tint = c.brand)
        Text(label, style = KType.body, color = c.ink)
    }
}

@Composable
private fun TotalRow(a: String, b: String) {
    val c = K.colors
    ListRow(divider = false) {
        Text(a, style = KType.body, color = c.ink, modifier = Modifier.weight(1f))
        Text(b, style = KType.body, color = c.ink)
    }
}

/** รอบโต๊ะ (กินที่ร้าน สั่งเพิ่มหลายรอบ) เก็บในเครื่อง 4 ชม. เหมือน src/lib/table.ts */
fun tableSession(ctx: Context, shopId: String, label: String): String {
    val p = ctx.getSharedPreferences("ktn.tables", Context.MODE_PRIVATE)
    val now = System.currentTimeMillis() / 1000
    if (p.getString("$shopId.label", null) == label && now - p.getLong("$shopId.at", 0) < 4 * 3600) {
        p.getString("$shopId.sid", null)?.let { return it }
    }
    val sid = UUID.randomUUID().toString()
    p.edit().putString("$shopId.label", label).putString("$shopId.sid", sid).putLong("$shopId.at", now).apply()
    return sid
}
