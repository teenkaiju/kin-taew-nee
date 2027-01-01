package com.kintaewnee.customer.ui.screens

import com.kintaewnee.customer.ui.components.LocalScreen
import com.kintaewnee.customer.ui.components.PinStatus
import com.kintaewnee.customer.ui.components.MapPoint
import com.kintaewnee.customer.ui.components.PlaceMap
import com.kintaewnee.customer.ui.components.PinPicker
import com.kintaewnee.customer.ui.components.NearNames
import com.kintaewnee.customer.ui.components.PlaceNamer
import com.kintaewnee.customer.ui.components.FoldRows
import com.kintaewnee.customer.ui.components.SoftPrice
import com.kintaewnee.customer.ui.components.SlidingTabs
import com.kintaewnee.customer.ui.components.rememberPress
import android.content.Context
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.material.icons.filled.ConfirmationNumber
import androidx.compose.material.icons.filled.RadioButtonChecked
import androidx.compose.material.icons.filled.RadioButtonUnchecked
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.rememberModalBottomSheetState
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
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.kintaewnee.customer.AppState
import com.kintaewnee.customer.store.Ads
import com.kintaewnee.customer.store.Sounds
import com.kintaewnee.customer.api.Address
import com.kintaewnee.customer.api.AddressesResponse
import com.kintaewnee.customer.api.Api
import com.kintaewnee.customer.api.Diet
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
import com.kintaewnee.customer.ui.components.ListToggle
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
import java.util.Locale
import java.util.UUID
import com.kintaewnee.customer.api.Queue

/**
 * ตะกร้า + วิธีรับ + วิธีจ่าย + โค้ดส่วนลด → ราคาจริงจาก POST /quote → สร้างออเดอร์ POST /orders
 * panel = จอกว้าง: เป็นช่องขวาของหน้าร้าน (CartPanel)
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CheckoutScreen(shopId: String, panel: Boolean = false) {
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
    // หมุดที่เลื่อนแผนที่ปักเอง (มาก่อนตำแหน่งปัจจุบัน)
    var picked by remember { mutableStateOf<MapPoint?>(null) }
    val locError by loc.error.collectAsState()
    val lines = carts[shopId].orEmpty()

    var data by remember { mutableStateOf<ShopDetail?>(null) }
    var method by remember { mutableStateOf("") }
    var payMethod by remember { mutableStateOf("promptpay") }
    var note by remember { mutableStateOf("") }
    // ชื่อจุดส่งมาจากไหน: พิมพ์เอง ค้นหา หรือระบบเติมจากหมุด (หน้าที่อยู่ของมือถือบอกมาทาง placeBy)
    val namer = remember { PlaceNamer() }
    var placeBy by remember { mutableStateOf<String?>(null) }
    var phone by remember { mutableStateOf("") }
    var table by remember { mutableStateOf("") }
    var codeInput by remember { mutableStateOf("") }
    var code by remember { mutableStateOf<String?>(null) }
    var codes by remember { mutableStateOf<List<PublicCode>>(emptyList()) }
    var quote by remember { mutableStateOf<Quote?>(null) }
    var quoteError by remember { mutableStateOf<String?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    val press = rememberPress()
    // นัดเวลารับ (ร้านเปิดช่วงนัดรับ + รับที่ร้าน)
    var whenSlot by remember { mutableStateOf(false) }
    var slots by remember { mutableStateOf<List<PickupSlot>?>(null) }
    var slotAt by remember { mutableStateOf<Long?>(null) }
    // ข้อมูลการกิน: ลูกค้าเลือกเองทุกออเดอร์ว่าจะส่งให้ร้านไหม (ค่าเริ่มต้น = ไม่ส่ง)
    var diet by remember { mutableStateOf<Diet?>(null) }
    var sendDiet by remember { mutableStateOf(false) }
    val slotsOn = method == "pickup" && data?.shop?.pickupSlots == true

    // ที่อยู่ที่บันทึกไว้ (บัญชี) · เลือกแล้วใช้หมุดนั้นแทนตำแหน่งปัจจุบัน
    var saved by remember { mutableStateOf<List<Address>>(emptyList()) }
    var chosen by remember { mutableStateOf<Address?>(null) }
    val pin = chosen?.let { it.lat to it.lng } ?: picked?.let { it.lat to it.lng } ?: location?.let { it.latitude to it.longitude }
    val payshopOK = method != "delivery" && (data?.shop?.payshopAllowed(method) ?: false)
    val canOrder = lines.isNotEmpty() && method.isNotEmpty() && quote != null && quoteError == null &&
        (method != "delivery" || (pin != null && phone.count { it.isDigit() } >= 9)) &&
        (method != "dinein" || table.isNotBlank()) &&
        (!slotsOn || !whenSlot || slotAt != null)
    val quoteKey = "$method|$payMethod|${code.orEmpty()}|${pin?.let { "${it.first},${it.second}" }.orEmpty()}|" + lines.joinToString(";") { "${it.key}x${it.qty}" }

    val requestLocation = rememberLocationRequest { ok -> if (ok) scope.launch { loc.fetch(exact = true) } else loc.onDenied() }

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
            }
            codes = runCatching { Api.get<CodesResponse>("/shops/$shopId/codes").codes }.getOrDefault(emptyList())
            // ส่งให้ร้านได้เฉพาะข้อมูลที่เก็บบนเซิร์ฟเวอร์ (เซิร์ฟเวอร์เขียนข้อความให้ร้านเองจาก sendDiet)
            if (me?.user != null) saved = runCatching { Api.get<AddressesResponse>("/account/addresses").addresses }.getOrDefault(emptyList())
            if (me?.user != null) diet = runCatching { loadDiet() }.getOrNull()?.takeIf { it.second }?.first?.takeIf { !it.isEmpty }
        } catch (e: Exception) { error = e.message }
    }
    fun choose(a: Address) {
        chosen = a
        note = a.shopNote
    }
    // "ชื่อหอ · ชั้น ห้อง" เก็บเป็นข้อความเดียว แยกช่องพิมพ์ (รูปแบบเดียวกับเว็บ shared/drop-note.ts)
    fun dropName() = note.substringBefore(" · ")
    fun dropMore() = note.substringAfter(" · ", "")
    fun setDrop(name: String, more: String) { note = if (more.isEmpty()) name else "$name · $more" }
    LaunchedEffect(method, saved) {
        if (!payshopOK) payMethod = "promptpay"
        // ร้านส่ง: ใช้ที่อยู่ค่าเริ่มต้นให้เลย ถ้ายังไม่ได้ปักหมุด
        if (method == "delivery" && chosen == null && location == null) saved.firstOrNull { it.isDefault }?.let { choose(it) }
        // เลือก "สั่งจาก" เป็นที่ที่บันทึกไว้ = ส่งที่นั่น พร้อมชั้นและห้องของที่นั้น
        if (method == "delivery" && chosen == null && picked == null && loc.chosen) saved.firstOrNull { it.id == loc.savedHere.value?.id }?.let { choose(it) }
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

    /** ย้ายหมุดมาที่ตำแหน่งปัจจุบัน */
    fun usePhone() {
        chosen = null
        picked = null
        if (loc.hasPermission) scope.launch { loc.fetch(exact = true) } else requestLocation()
    }

    fun placeOrder() {
        if (me?.user == null) { nav.navigate(Routes.LOGIN); return }
        scope.launch {
            error = null
            var placed = false
            try {
                val r = press.run { Api.post<CreatedOrder>("/orders", body(mapOf(
                    "phone" to if (method == "delivery") phone else null,
                    "note" to note.split(" · ").map { it.trim() }.filter { it.isNotEmpty() }.joinToString(" · ").ifEmpty { null },
                    "placeBy" to if (method == "delivery" && chosen == null) placeBy ?: namer.source(dropName()) else null,
                    "tableLabel" to if (method == "dinein") table else null,
                    "tableSession" to if (method == "dinein") tableSession(ctx, shopId, table) else null,
                    "pickupAt" to if (slotsOn && whenSlot) slotAt else null,
                    "sendDiet" to if (sendDiet && diet != null) true else null,
                    // เข้าร้านจากการ์ดโฆษณาภายใน 2 ชม. → ร้านจ่ายค่าโฆษณาเมื่อออเดอร์สำเร็จ
                    "fromAd" to if (Ads.cameFromAd(shopId)) true else null,
                ))).also { placed = true } } ?: return@launch
                if (Ads.cameFromAd(shopId)) Ads.clearFromAd()
                haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                nav.navigate(Routes.order(r.id)) { popUpTo("checkout/{id}") { inclusive = true } }
            } catch (e: ApiError) {
                // ยังไม่ได้ยอมรับข้อกำหนด/กรอกชื่อ → โหลดบัญชีใหม่ แล้วหน้านั้นจะขึ้นให้ทำ (ตะกร้ายังอยู่)
                if (e.needs) session.reload() else { error = e.message; Sounds.play(Sounds.Name.Error) }
            } catch (e: Exception) { error = e.message; if (e !is java.util.concurrent.CancellationException) Sounds.play(Sounds.Name.Error) } finally {
                // สั่งสำเร็จแล้วต้องล้างตะกร้าเสมอ แม้กดกลับระหว่างขึ้นเครื่องหมายถูก (กันสั่งซ้ำ)
                if (placed) cart.clear(shopId)
            }
        }
    }

    // มือถือ: หน้าตะกร้าตามแบบใหม่ (PhoneCart.kt)
    if (!LocalScreen.current.wide) {
        PhoneCart(CartForm(
            shopId, data?.shop, lines, { l, q -> cart.setQty(shopId, l.key, q) }, method, { method = it }, payMethod, { payMethod = it }, payshopOK,
            note, { note = it }, phone, table, { table = it },
            slotsOn, if (slotsOn && whenSlot) slotAt else null, { slotAt = it; whenSlot = it != null },
            pin?.let { MapPoint.of(it.first, it.second) }, chosen?.placeName, saved, chosen?.id,
            { id, at, text, tel, by -> placeBy = by; chosen = saved.firstOrNull { it.id == id }; if (chosen == null) picked = at; note = text; phone = tel },
            { p -> Api.post<Quote>("/quote", body(mapOf("lat" to p.lat, "lng" to p.lng))) },
            code, { code = it }, codes, diet, sendDiet, { sendDiet = it }, quote, quoteError, error, me?.user != null, canOrder, press, { placeOrder() },
            remember(data) { data?.items.orEmpty().mapNotNull { m -> m.imageUrl?.let { m.id to it } }.toMap() },
        ))
        return
    }

    // หมวดในหน้าจ่าย · จอกว้างใช้ methodPart กับ codePart ในแผ่นที่เปิดจากช่องตะกร้า
    val itemsPart: @Composable () -> Unit = {
        ListSection("รายการ") {
            FoldRows(lines, { it.key }) { l, last ->
                ListRow(divider = !last) {
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(l.name, style = KType.body, color = c.ink)
                        if (l.choiceText.isNotEmpty()) Text(l.choiceText, style = KType.footnote, color = c.muted)
                        if (l.note.isNotEmpty()) Text("หมายเหตุ: ${l.note}", style = KType.footnote, color = c.muted)
                        SoftPrice(l.unitPrice * l.qty, KType.subheadline, c.ink)
                    }
                    RoundIcon(Icons.Filled.Remove, "ลด ${l.name}", c.fill, c.ink, true) { cart.setQty(shopId, l.key, l.qty - 1) }
                    Text("${l.qty}", style = KType.headline, color = c.ink)
                    RoundIcon(Icons.Filled.Add, "เพิ่ม ${l.name}", c.fill, c.ink, l.qty < 50) { cart.setQty(shopId, l.key, l.qty + 1) }
                }
            }
        }
    }
    val methodPart: @Composable () -> Unit = {
        ListSection("วิธีรับอาหาร") {
            val m = data?.shop?.methods
            if (m != null) {
                val options = buildList {
                    if (m.pickup) add("pickup" to "รับที่ร้าน")
                    if (m.delivery) add("delivery" to "ร้านส่ง")
                    if (m.dinein) add("dinein" to "กินที่ร้าน")
                }
                Box(Modifier.padding(12.dp)) {
                    SlidingTabs(options, method, { method = it })
                }
            }
            Column(Modifier.padding(start = 12.dp, end = 12.dp, bottom = 12.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                when (method) {
                    "delivery" -> {
                        if (saved.isNotEmpty()) {
                            Text("ที่อยู่ที่บันทึกไว้", style = KType.footnote, color = c.muted)
                            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                saved.forEach { a -> Chip(a.label, chosen?.id == a.id) { choose(a) } }
                                Chip("ปักหมุดเอง", chosen == null) { chosen = null }
                            }
                        }
                        chosen?.let { a -> PlaceMap(MapPoint.of(a.lat, a.lng), label = "แผนที่จุดส่ง ${a.label}", height = 200.dp) }
                        if (chosen == null) {
                            PinPicker(pin?.let { MapPoint.of(it.first, it.second) }, { picked = it }, { usePhone() }, onName = { name, at -> setDrop(name, dropMore()); namer.choose(name, at) })
                            LaunchedEffect(pin) {
                                val at = pin ?: return@LaunchedEffect
                                placeBy = null
                                namer.moved(MapPoint.of(at.first, at.second)) { dropName() }?.let { setDrop(it, dropMore()) }
                            }
                            PinStatus(pin != null)
                        }
                        if (locError != null) Text(locError!!, style = KType.footnote, color = c.bad)
                        Field(dropName(), { setDrop(it, dropMore()) }, "ชื่อหอ ตึก หรือสถานที่")
                        if (chosen == null) NearNames(namer.near, dropName()) { p -> setDrop(p.name, dropMore()); namer.choose(p.name, MapPoint.of(p.lat, p.lng)) }
                        Field(dropMore(), { setDrop(dropName(), it) }, "ชั้น ห้อง หรือจุดสังเกต (ไม่บังคับ)")
                        Field(phone, { phone = it }, "เบอร์โทรให้ร้านติดต่อ", keyboard = KeyboardType.Phone)
                        val d = data?.shop?.delivery?.text
                        if (!d.isNullOrEmpty()) Text(d, style = KType.footnote, color = c.muted)
                    }
                    "dinein" -> Field(table, { table = it }, "เลขโต๊ะ")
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
                        } else Text("รับเร็วที่สุด · ${Queue.text(data?.shop?.queueCount ?: 0)}", style = KType.subheadline, color = c.muted)
                        Field(note, { note = it }, "หมายเหตุถึงร้าน (ไม่บังคับ)")
                    }
                }
            }
        }
    }
    val payPart: @Composable () -> Unit = {
        diet?.let { d ->
            ListSection("ข้อมูลการกิน", footer = "ส่งเฉพาะออเดอร์นี้ ร้านใช้ครัวร่วมกัน ถ้าแพ้รุนแรงทักแชทถามร้านก่อน") {
                ListToggle("ส่งข้อมูลการกินให้ร้าน", sendDiet, { sendDiet = it }, divider = true)
                ListRow(divider = false) { Text(d.text(), style = KType.footnote, color = c.muted) }
            }
        }
        ListSection("วิธีจ่าย") {
            PayOption("พร้อมเพย์ + แนบสลิป", payMethod == "promptpay", divider = payshopOK) { payMethod = "promptpay" }
            if (payshopOK) PayOption("จ่ายตรงกับร้าน (เป๋าตัง)", payMethod == "payshop", divider = payMethod == "payshop") { payMethod = "payshop" }
            if (payMethod == "payshop") ListRow(divider = false) {
                Text("สแกน QR ถุงเงินของร้านในแอปเป๋าตัง ใช้สิทธิรัฐได้ตามรอบของรัฐ", style = KType.footnote, color = c.muted)
            }
        }
    }
    val codePart: @Composable () -> Unit = {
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
    }
    val totalPart: @Composable () -> Unit = {
        ListSection {
            val q = quote
            when {
                q != null -> {
                    TotalRow("ค่าอาหาร", q.subtotal)
                    q.promos.orEmpty().forEach { p -> TotalRow(p.name, p.amount, "-") }
                    if (method == "delivery") TotalRow("ค่าส่ง", q.deliveryFee, free = q.freeDelivery == true)
                    if (q.discount > 0) TotalRow("ส่วนลด ${q.discountCode.orEmpty()}", q.discount, "-")
                    ListRow(divider = false) {
                        Text("รวม", style = KType.headline, color = c.ink, modifier = Modifier.weight(1f))
                        SoftPrice(q.total, KType.title3.bold(), c.ink)
                    }
                }
                quoteError != null -> ListRow(divider = false) { Text(quoteError!!, style = KType.body, color = c.bad) }
                method == "delivery" && pin == null -> ListRow(divider = false) { Text("ปักหมุดที่ส่งก่อน จึงจะคิดค่าส่งได้", style = KType.body, color = c.muted) }
                else -> Loading()
            }
        }
    }
    val payButton: @Composable () -> Unit = {
        PrimaryButton(
            when {
                me?.user == null -> "เข้าสู่ระบบเพื่อสั่ง"
                quote?.total == 0 -> "สั่งเลย"
                payMethod == "payshop" -> "ไปจ่ายในเป๋าตัง"
                else -> "ไปจ่ายเงิน"
            },
            { placeOrder() },
            orange = true,
            enabled = press.busy || me?.user == null || canOrder,
            press = press,
            busyText = "กำลังสร้างออเดอร์…",
        )
    }

    if (panel) {
        var sheet by remember { mutableStateOf<String?>(null) }
        val ready = pin != null && phone.count { it.isDigit() } >= 9
        CartPanel(
            data?.shop, lines, { l, n -> cart.setQty(shopId, l.key, minOf(50, n)) }, { cart.clear(shopId) },
            method, { method = it }, pin?.let { MapPoint(it.first, it.second) },
            if (method == "delivery") PlaceLine(
                note.ifEmpty { chosen?.placeName ?: if (pin == null) "ยังไม่ได้ปักหมุดที่ส่ง" else "ปักหมุดแล้ว" },
                if (ready) listOfNotNull(quote?.distanceM?.let { String.format(Locale.US, "%.1f กม.", it / 1000) }, "โทร $phone").joinToString(" ") else if (pin == null) "เลือกจุดส่งและใส่เบอร์โทรก่อนสั่ง" else "ใส่เบอร์โทรให้ร้านติดต่อก่อนสั่ง",
                !ready, if (ready) "เปลี่ยน" else "ใส่",
            ) else PlaceLine(
                if (slotsOn && whenSlot) slotAt?.let { "นัดรับ ${timeText(it)}" } ?: "ยังไม่ได้เลือกเวลานัดรับ" else "รับเร็วที่สุด · ${Queue.text(data?.shop?.queueCount ?: 0)}",
                note.ifEmpty { "เพิ่มหมายเหตุถึงร้านได้" }, slotsOn && whenSlot && slotAt == null, "เปลี่ยน",
            ),
            { sheet = "place" }, table, { table = it },
            code, codes.size, quote, { sheet = "code" }, { code = null },
            diet?.text(), sendDiet, { sendDiet = it },
            payshopOK, payMethod, { payMethod = it }, quote?.total ?: lines.sumOf { it.qty * it.unitPrice }, error ?: quoteError,
            if (me?.user == null) "เข้าสู่ระบบเพื่อสั่ง" else if (quote?.total == 0) "สั่งเลย" else if (payMethod == "payshop") "ไปจ่ายในเป๋าตัง" else "ไปจ่ายเงิน",
            press.busy || me?.user == null || canOrder, press, { placeOrder() },
        )
        LaunchedEffect(code) { if (code != null) sheet = null }
        sheet?.let { which ->
            ModalBottomSheet({ sheet = null }, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = c.bgSoft) {
                Column(Modifier.verticalScroll(rememberScrollState()).imePadding().padding(bottom = 24.dp)) {
                    if (which == "place") methodPart() else codePart()
                    PrimaryButton("เสร็จแล้ว", { sheet = null }, Modifier.padding(16.dp))
                }
            }
        }
        return
    }

    Column(Modifier.fillMaxSize().background(c.bgSoft)) {
        TopBar(data?.shop?.name ?: "ตะกร้า", onBack = { nav.popBackStack() })
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).imePadding().padding(bottom = 16.dp)) {
            if (lines.isEmpty()) {
                ListSection { ListRow(divider = false) { Text("ตะกร้าว่าง", style = KType.body, color = c.muted) } }
            } else {
                itemsPart(); methodPart(); payPart(); codePart(); totalPart()
            }
            ErrorBanner(error, Modifier.padding(16.dp))
        }
        if (lines.isNotEmpty()) Box(Modifier.background(c.surface).navigationBarsPadding().padding(16.dp)) { payButton() }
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
private fun TotalRow(a: String, amount: Int, prefix: String = "", free: Boolean = false) {
    val c = K.colors
    ListRow(divider = false) {
        Text(a, style = KType.body, color = c.ink, modifier = Modifier.weight(1f))
        if (free) Text("ส่งฟรี", style = KType.body, color = c.ink) else SoftPrice(amount, KType.body, c.ink, prefix = prefix)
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
