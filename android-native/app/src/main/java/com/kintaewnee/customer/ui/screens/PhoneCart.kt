package com.kintaewnee.customer.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.shrinkVertically
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsTopHeight
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.automirrored.outlined.ArrowBackIos
import androidx.compose.material.icons.automirrored.outlined.Chat
import androidx.compose.material.icons.automirrored.outlined.HelpOutline
import androidx.compose.material.icons.automirrored.outlined.Logout
import androidx.compose.material.icons.automirrored.outlined.Undo
import androidx.compose.material.icons.automirrored.outlined.VolumeUp
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kintaewnee.customer.AppState
import com.kintaewnee.customer.R
import com.kintaewnee.customer.api.*
import com.kintaewnee.customer.store.*
import com.kintaewnee.customer.ui.*
import com.kintaewnee.customer.ui.components.*
import com.kintaewnee.customer.ui.theme.*
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

// ตะกร้าบนมือถือ (M-Cart) และหน้าปักหมุดที่ส่ง (M-Addr) · ข้อมูลและการสั่งอยู่ใน CheckoutScreen · เหมือน iOS Views/PhoneCart.swift

/** ค่าที่หน้าตะกร้าใช้ และสิ่งที่กดได้ (เจ้าของข้อมูลคือ CheckoutScreen) */
class CartForm(
    val shopId: String, val shop: ShopDetail.Shop?, val lines: List<CartLine>, val setQty: (CartLine, Int) -> Unit,
    val method: String, val setMethod: (String) -> Unit, val payMethod: String, val setPayMethod: (String) -> Unit, val payshopOK: Boolean,
    val note: String, val setNote: (String) -> Unit, val phone: String, val table: String, val setTable: (String) -> Unit,
    val slotsOn: Boolean, val slotAt: Long?, val setSlot: (Long?) -> Unit,
    val pin: MapPoint?, val pinName: String?, val saved: List<Address>, val savedId: String?, val useAddress: (id: String?, at: MapPoint, note: String, phone: String, by: String?) -> Unit,
    val priceAt: suspend (MapPoint) -> Quote,
    val code: String?, val setCode: (String?) -> Unit, val codes: List<PublicCode>,
    val diet: Diet?, val sendDiet: Boolean, val setSendDiet: (Boolean) -> Unit,
    val quote: Quote?, val quoteError: String?, val error: String?,
    val loggedIn: Boolean, val canOrder: Boolean, val press: Press, val order: () -> Unit,
)

@Composable
fun PhoneCart(f: CartForm) {
    val c = K.colors
    val nav = LocalNav.current
    val shopName = f.shop?.name ?: "ร้าน"
    var addressOpen by remember { mutableStateOf(false) }
    var slotsOpen by remember { mutableStateOf(false) }
    val phoneShort = f.phone.count { it.isDigit() } < 9
    val addressReady = f.method != "delivery" || (f.pin != null && !phoneShort)
    fun toShop() {
        val from = nav.previousBackStackEntry
        if (from?.destination?.route == "shop/{id}" && from.arguments?.getString("id") == f.shopId) nav.popBackStack() else nav.navigate(Routes.shop(f.shopId))
    }
    Box(Modifier.fillMaxSize().background(c.bgSoft)) {
        Column(Modifier.fillMaxSize()) {
            PhoneBar("ตะกร้า", { nav.popBackStack() }, f.shop?.name)
            if (f.lines.isEmpty()) {
                Column(Modifier.weight(1f).verticalScroll(rememberScrollState())) {
                    EmptyPinto("ตะกร้าว่าง", "เลือกเมนูก่อน แล้วกลับมาที่นี่", Modifier.padding(top = 40.dp)) { PillButton("ดูเมนู$shopName", { toShop() }, kind = Kind.Ink, height = 50.dp, size = 16, full = false, pad = 28.dp) }
                }
                return@Column
            }
            Column(
                Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 24.dp), Arrangement.spacedBy(14.dp),
            ) {
                // รายการ · เหลือ 0 = แถวจางแล้วแถวล่างเลื่อนขึ้นปิดช่อง
                RowGroup {
                    FoldRows(f.lines, { it.key }) { l, _ ->
                        Column {
                            Row(Modifier.padding(horizontal = 16.dp, vertical = 12.dp), Arrangement.spacedBy(10.dp), Alignment.CenterVertically) {
                                Column(Modifier.weight(1f), Arrangement.spacedBy(1.dp)) {
                                    Text(l.name, style = KType.headline, color = c.ink)
                                    val small = listOf(l.choiceText, l.note).filter { it.isNotEmpty() }.joinToString(" ")
                                    if (small.isNotEmpty()) Text(small, style = KType.footnote.semibold(), color = c.brandDark)
                                    SoftPrice(l.unitPrice * l.qty, KType.callout.semibold(), c.ink)
                                }
                                QtyPill(l.qty, { f.setQty(l, l.qty - 1) }, { f.setQty(l, l.qty + 1) }, l.name)
                            }
                            RowLine()
                        }
                    }
                    Row(Modifier.fillMaxWidth().clickable(role = Role.Button) { toShop() }.heightIn(min = 50.dp).padding(horizontal = 16.dp), Arrangement.spacedBy(10.dp), Alignment.CenterVertically) {
                        Icon(Icons.Filled.Add, null, Modifier.size(20.dp), tint = c.brandDark)
                        Text("เพิ่มอย่างอื่น", style = KType.callout.semibold(), color = c.brandDark)
                    }
                }
                // วิธีรับ
                val m = f.shop?.methods
                val all = listOf("pickup", "delivery", "dinein").filter { m?.has(it) == true }
                if (all.size > 1) Segments(all.map { it to Labels.method(it) }, f.method, f.setMethod)
                RowGroup {
                    when (f.method) {
                        "delivery" -> InfoRow(
                            if (f.pin == null) "ปักหมุดที่ส่ง" else f.note.ifEmpty { f.pinName ?: "จุดที่ปักหมุดไว้" }, icon = Icons.Outlined.Place,
                            sub = when {
                                f.pin == null -> "ร้านต้องรู้ว่าส่งตรงไหน"
                                phoneShort -> "ยังไม่ได้ใส่เบอร์โทรให้ร้านติดต่อ"
                                else -> f.quote?.let { listOfNotNull(it.distanceM?.let(::distanceWords), feeWords(it)).joinToString(" ") }
                            }, onClick = { addressOpen = true },
                        ) { RowWord(if (f.pin == null) "เลือก" else if (phoneShort) "ใส่เบอร์" else "เปลี่ยน") }
                        "dinein" -> {
                            IconField(Icons.Outlined.Restaurant) { BareField(f.table, f.setTable, "เลขโต๊ะ", Modifier.weight(1f), single = true) }
                            RowLine()
                            IconField(Icons.Outlined.ChatBubbleOutline) { BareField(f.note, f.setNote, "หมายเหตุถึงร้าน ไม่บังคับ", Modifier.weight(1f)) }
                        }
                        else -> {
                            InfoRow(
                                if (f.slotAt != null) "นัดรับ ${timeText(f.slotAt)} น." else "เร็วที่สุด", icon = Icons.Outlined.Schedule,
                                sub = if (f.slotAt != null) null else readyWords(f.shop), onClick = if (f.slotsOn) ({ slotsOpen = true }) else null,
                            ) { if (f.slotsOn) RowWord("เปลี่ยน") }
                            RowLine()
                            IconField(Icons.Outlined.ChatBubbleOutline) { BareField(f.note, f.setNote, "หมายเหตุถึงร้าน ไม่บังคับ", Modifier.weight(1f)) }
                        }
                    }
                }
                // วิธีจ่าย (มีให้เลือกมากกว่าหนึ่ง)
                if (f.payshopOK) RowGroup {
                    listOf(Triple("promptpay", "พร้อมเพย์เข้าร้าน", "สแกน QR แล้วแนบสลิป"), Triple("payshop", "จ่ายตรงกับร้าน (เป๋าตัง)", "สแกน QR ถุงเงินในแอปเป๋าตัง ใช้สิทธิรัฐได้")).forEach { (id, title, sub) ->
                        if (id == "payshop") RowLine()
                        Row(
                            Modifier.fillMaxWidth().selectable(f.payMethod == id, role = Role.RadioButton) { f.setPayMethod(id) }.heightIn(min = 54.dp).padding(horizontal = 16.dp, vertical = 7.dp),
                            Arrangement.spacedBy(12.dp), Alignment.CenterVertically,
                        ) { InfoLabel(title, sub = sub); PickMark(f.payMethod == id) }
                    }
                }
                CodeGroup(f)
                f.diet?.takeIf { !it.isEmpty }?.let { d ->
                    RowGroup {
                        SpringToggle(f.sendDiet, f.setSendDiet, Modifier.heightIn(min = 54.dp).padding(horizontal = 16.dp, vertical = 8.dp)) { InfoLabel("ส่งข้อมูลการกินให้ร้าน", sub = d.text()) }
                    }
                }
                Sums(f)
                ErrorBanner(f.quoteError ?: f.quote?.discountError)
                ErrorBanner(f.error)
            }
            Footer(Modifier.imePadding()) {
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f).semantics(mergeDescendants = true) {}) {
                        Text(if (f.quote?.total == 0) "รวม ไม่ต้องจ่าย" else if (f.payMethod == "payshop") "รวม จ่ายในเป๋าตัง" else "รวม จ่ายพร้อมเพย์เข้าร้าน", style = KType.footnote, color = c.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        SoftPrice(f.quote?.total ?: f.lines.sumOf { it.qty * it.unitPrice }, KType.title2.bold().copy(fontSize = 24.sp, lineHeight = 32.sp), c.ink)
                    }
                    PillButton(
                        when {
                            !f.loggedIn -> "เข้าสู่ระบบ"; !addressReady -> if (f.pin == null) "ใส่ที่อยู่" else "ใส่เบอร์โทร"
                            f.method == "dinein" && f.table.isBlank() -> "ใส่เลขโต๊ะ"; f.quote?.total == 0 -> "สั่งเลย"; else -> "ไปจ่ายเงิน"
                        },
                        { if (f.loggedIn && !addressReady) addressOpen = true else f.order() }, full = false, pad = 34.dp,
                        enabled = f.press.busy || !f.loggedIn || !addressReady || f.canOrder, press = f.press, busyText = "กำลังสร้างออเดอร์…",
                    )
                }
            }
        }
        AnimatedVisibility(addressOpen, enter = slideInVertically(slide()) { it / 3 } + fadeIn(tween(200)), exit = slideOutVertically(slide()) { it / 3 } + fadeOut(tween(160))) {
            AddressPage(shopName, f, onClose = { addressOpen = false }) { id, at, note, tel, by -> f.useAddress(id, at, note, tel, by); addressOpen = false }
        }
    }
    if (slotsOpen) PhoneSheet({ slotsOpen = false }) { close -> SlotSheet(f, close) }
}

@Composable
private fun RowWord(text: String) = Text(text, style = KType.callout.semibold(), color = K.colors.brandDark)

@Composable
private fun IconField(icon: ImageVector, field: @Composable RowScope.() -> Unit) {
    Row(Modifier.fillMaxWidth().heightIn(min = 54.dp).padding(horizontal = 16.dp, vertical = 8.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
        Icon(icon, null, Modifier.size(24.dp), tint = K.colors.ink)
        field()
    }
}

private fun distanceWords(m: Double) = if (m < 1000) "${Math.round(m)} ม." else String.format(java.util.Locale.US, "%.1f กม.", m / 1000)
private fun feeWords(q: Quote) = "ค่าส่ง " + if (q.freeDelivery == true || q.deliveryFee == 0) "ฟรี" else baht(q.deliveryFee)
private fun readyWords(shop: ShopDetail.Shop?) = shop?.let { Queue.text(it.queueCount) }

@Composable
private fun CodeGroup(f: CartForm) {
    val c = K.colors
    var typed by remember { mutableStateOf("") }
    fun use() { typed.trim().uppercase().takeIf { it.isNotEmpty() }?.let { f.setCode(it) } }
    RowGroup {
        val code = f.code
        if (code != null) InfoRow(code, icon = Icons.Outlined.ConfirmationNumber, sub = f.quote?.let { if (it.discount > 0) "ลดแล้ว ${baht(it.discount)}" else it.discountError }) {
            TextLink("เอาออก", { f.setCode(null) }, color = c.muted)
        } else {
            IconField(Icons.Outlined.ConfirmationNumber) {
                BareField(
                    typed, { typed = it.uppercase() }, "โค้ดส่วนลด", Modifier.weight(1f), single = true,
                    keyboard = KeyboardOptions(capitalization = androidx.compose.ui.text.input.KeyboardCapitalization.Characters, imeAction = ImeAction.Done), onDone = { use() },
                )
                if (typed.isNotBlank()) TextLink("ใช้", { use() })
            }
            f.codes.forEach { pc ->
                RowLine()
                InfoRow(pc.code, sub = pc.description, onClick = { f.setCode(pc.code) }) { RowWord("ใช้") }
            }
        }
    }
}

@Composable
private fun Sums(f: CartForm) {
    val c = K.colors
    @Composable fun line(a: String, b: String) = Row {
        Text(a, style = KType.callout, color = c.muted, modifier = Modifier.weight(1f))
        Text(b, style = KType.callout.medium(), color = c.ink)
    }
    Sheet18(spacing = 7.dp) {
        val q = f.quote
        if (q != null) {
            line("อาหาร", baht(q.subtotal))
            q.promos.orEmpty().forEach { line(it.name, "−${baht(it.amount)}") }
            if (f.method == "delivery") line("ค่าส่ง", if (q.freeDelivery == true || q.deliveryFee == 0) "ส่งฟรี" else baht(q.deliveryFee))
            if (q.discount > 0) line("ส่วนลดโค้ด", "−${baht(q.discount)}")
        } else {
            line("อาหาร", baht(f.lines.sumOf { it.qty * it.unitPrice }))
            if (f.quoteError == null) Text(if (f.method == "delivery" && f.pin == null) "ปักหมุดที่ส่งก่อน จึงจะรู้ค่าส่ง" else "กำลังคิดราคา…", style = KType.footnote, color = c.muted)
        }
    }
}

// ---------------- เวลารับ ----------------

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun SlotSheet(f: CartForm, close: () -> Unit) {
    val c = K.colors
    var slots by remember { mutableStateOf<List<PickupSlot>?>(null) }
    LaunchedEffect(Unit) { slots = runCatching { Api.get<SlotsResponse>("/shops/${f.shopId}/slots").slots }.getOrDefault(emptyList()) }
    Column(Modifier.verticalScroll(rememberScrollState()).padding(start = 16.dp, end = 16.dp, bottom = 24.dp).navigationBarsPadding(), Arrangement.spacedBy(14.dp)) {
        Text("รับเมื่อไหร่", style = KType.title2, color = c.ink, modifier = Modifier.semantics { heading() })
        Row(Modifier.fillMaxWidth().clickable(role = Role.Button) { f.setSlot(null); close() }.heightIn(min = 54.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
            InfoLabel("เร็วที่สุด", Icons.Outlined.Schedule, readyWords(f.shop))
            if (f.slotAt == null) Icon(Icons.Filled.Check, "เลือกอยู่", tint = c.brand)
        }
        RowLine(inset = 0.dp)
        Text("หรือนัดเวลา", style = KType.subheadline.semibold(), color = c.muted)
        val l = slots
        when {
            l == null -> Loading()
            l.isEmpty() -> Text("วันนี้ไม่มีช่วงนัดรับที่ว่างแล้ว", style = KType.subheadline, color = c.muted)
            else -> FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                l.forEach { s -> NoteChip(timeText(s.at) + if (s.left <= 0) " เต็ม" else "", f.slotAt == s.at, enabled = s.left > 0) { f.setSlot(s.at); close() } }
            }
        }
    }
}

// ---------------- ปักหมุดที่ส่ง ----------------

/** แผนที่เต็มจอ หมุดอยู่กลาง · แผ่นล่างบอกระยะและค่าส่งของจุดนั้น ชื่อหอ/ห้อง คำบอกคนส่ง และเบอร์โทร */
@Composable
private fun AddressPage(shopName: String, f: CartForm, onClose: () -> Unit, onUse: (String?, MapPoint, String, String, String?) -> Unit) {
    val c = K.colors
    val loc = AppState.location
    val scope = rememberCoroutineScope()
    val focus = LocalFocusManager.current
    val namer = remember { PlaceNamer() }
    var point by remember { mutableStateOf(f.pin) }
    var savedId by remember { mutableStateOf(f.savedId) }
    // "หอพักซอย 3 · ชั้น 2 ห้อง 204" แยกกลับเป็นสองช่อง
    var room by remember { mutableStateOf(f.note.substringBefore(" · ")) }
    var hint by remember { mutableStateOf(f.note.substringAfter(" · ", "")) }
    var tel by remember { mutableStateOf(f.phone) }
    var info by remember { mutableStateOf<String?>(null) }
    var problem by remember { mutableStateOf<String?>(null) }
    val locError by loc.error.collectAsState()
    val telOK = tel.count { it.isDigit() } >= 9

    fun move() = scope.launch { loc.fetch(exact = true); loc.location.value?.let { savedId = null; point = MapPoint.of(it.latitude, it.longitude) } }
    val ask = rememberLocationRequest { ok -> if (ok) move() else loc.onDenied() }
    LaunchedEffect(Unit) { if (point == null && loc.hasPermission) move() }
    LaunchedEffect(point) {
        val p = point ?: return@LaunchedEffect
        info = null; problem = null
        delay(350)
        try {
            val q = f.priceAt(p)
            info = listOfNotNull(q.distanceM?.let { "${distanceWords(it)} จาก$shopName" }, feeWords(q)).joinToString(" ")
        } catch (e: kotlinx.coroutines.CancellationException) { throw e } catch (e: Exception) { problem = e.message }
    }
    LaunchedEffect(point, savedId) {
        val p = point
        if (p == null || savedId != null) { namer.near = emptyList(); return@LaunchedEffect }
        namer.moved(p) { room }?.let { room = it }
    }
    androidx.activity.compose.BackHandler { onClose() }

    // กันแตะทะลุไปหน้าตะกร้าด้านหลัง
    Column(Modifier.fillMaxSize().background(c.surface).clickable(remember { MutableInteractionSource() }, null) { focus.clearFocus() }.imePadding()) {
        Box(Modifier.weight(1f)) {
            PinPicker(
                point, { savedId = null; point = it }, { if (loc.hasPermission) move() else ask() }, height = null,
                inset = PaddingValues(start = 50.dp, top = WindowInsets.statusBars.asPaddingValues().calculateTopPadding(), bottom = 24.dp),
                onName = { name, at -> room = name; namer.choose(name, at) },
            )
            IconRound(Icons.AutoMirrored.Outlined.ArrowBackIos, "กลับ", onClose, Modifier.statusBarsPadding().padding(start = 8.dp, top = 13.dp).shadow(3.dp, CircleShape), size = 46.dp, glyph = 20.dp)
        }
        Column(
            Modifier.offset(y = (-26).dp).clip(RoundedCornerShape(topStart = 26.dp, topEnd = 26.dp)).background(c.surface).heightIn(max = 460.dp).verticalScroll(rememberScrollState())
                .padding(start = 16.dp, end = 16.dp, top = 20.dp), Arrangement.spacedBy(12.dp),
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(1.dp)) {
                Text(if (point == null) "เลื่อนแผนที่ให้หมุดตรงจุดส่ง" else "ส่งตรงหมุดนี้", style = KType.title2.copy(fontSize = 21.sp), color = c.ink, modifier = Modifier.semantics { heading() })
                val bad = problem ?: locError
                Text(bad ?: info ?: if (point == null) "หรือค้นหาชื่อหอด้านบน" else "กำลังคิดค่าส่ง…", style = KType.subheadline, color = if (bad != null) c.bad else c.muted, maxLines = 2, overflow = TextOverflow.Ellipsis)
            }
            if (f.saved.isNotEmpty()) Row(Modifier.horizontalScroll(rememberScrollState()), Arrangement.spacedBy(8.dp)) {
                f.saved.forEach { a -> Chip(a.label, savedId == a.id) { savedId = a.id; point = MapPoint.of(a.lat, a.lng); room = a.placeName; hint = a.note.orEmpty() } }
            }
            BoxField("ชื่อหอ ตึก หรือสถานที่", room, { room = it }, hint = "ไม่มีในรายชื่อ พิมพ์เองได้")
            NearNames(namer.near, room) { p -> room = p.name; namer.choose(p.name, MapPoint.of(p.lat, p.lng)) }
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                BoxField("ชั้น ห้อง จุดสังเกต", hint, { hint = it }, modifier = Modifier.weight(1f), hint = "ไม่บังคับ")
                BoxField("เบอร์โทร", tel, { tel = it }, KeyboardType.Phone, modifier = Modifier.weight(1f))
            }
        }
        PillButton(
            if (point != null && !telOK) "ใส่เบอร์โทรก่อน" else "ใช้ที่อยู่นี้",
            { point?.let { p -> onUse(savedId, p, listOf(room, hint).map { it.trim() }.filter { it.isNotEmpty() }.joinToString(" · "), tel, if (savedId == null) namer.source(room) else null) } },
            Modifier.navigationBarsPadding().padding(start = 16.dp, end = 16.dp, bottom = 10.dp), enabled = point != null && telOK && problem == null,
        )
    }
}

/** ช่องกรอกมีกรอบ ชื่อช่องอยู่ข้างในด้านบน */
@Composable
fun BoxField(label: String, value: String, onChange: (String) -> Unit, keyboard: KeyboardType = KeyboardType.Text, password: Boolean = false, trailing: (@Composable () -> Unit)? = null, onDone: (() -> Unit)? = null, modifier: Modifier = Modifier, hint: String = "") {
    val c = K.colors
    var on by remember { mutableStateOf(false) }
    val at = remember { FocusRequester() }
    val shape = RoundedCornerShape(14.dp)
    Row(
        modifier.fillMaxWidth().clip(shape).border(if (on) 2.dp else 1.dp, if (on) c.ink else if (c.dark) Color(0xFF48484A) else Color(0xFFC9C9CE), shape)
            .clickable(remember { MutableInteractionSource() }, null) { at.requestFocus() }.padding(horizontal = 14.dp, vertical = 9.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text(label, style = KType.caption, color = c.muted)
            BasicTextField(
                value, onChange, Modifier.fillMaxWidth().focusRequester(at).onFocusChanged { on = it.isFocused }.semantics { contentDescription = label }, singleLine = true,
                textStyle = KType.body.semibold().copy(color = c.ink), cursorBrush = SolidColor(c.brand),
                visualTransformation = if (password) androidx.compose.ui.text.input.PasswordVisualTransformation() else androidx.compose.ui.text.input.VisualTransformation.None,
                keyboardOptions = KeyboardOptions(keyboardType = keyboard, imeAction = if (onDone != null) ImeAction.Done else ImeAction.Next),
                keyboardActions = KeyboardActions(onDone = { onDone?.invoke() }),
                decorationBox = { inner ->
                    Box {
                        if (value.isEmpty() && hint.isNotEmpty()) Text(hint, style = KType.body, color = c.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        inner()
                    }
                },
            )
        }
        trailing?.invoke()
    }
}
