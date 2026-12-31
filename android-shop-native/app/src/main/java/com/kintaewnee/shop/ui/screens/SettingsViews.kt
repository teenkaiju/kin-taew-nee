package com.kintaewnee.shop.ui.screens

import android.net.Uri
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Storefront
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.toMutableStateList
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.kintaewnee.shop.App
import com.kintaewnee.shop.api.Api
import com.kintaewnee.shop.api.Closure
import com.kintaewnee.shop.api.Hours
import com.kintaewnee.shop.api.ImageSaved
import com.kintaewnee.shop.api.MyShop
import com.kintaewnee.shop.api.PayoutHistoryResponse
import com.kintaewnee.shop.api.SlipBankUse
import com.kintaewnee.shop.auth.quiet
import com.kintaewnee.shop.launchApp
import com.kintaewnee.shop.store.Feedback
import com.kintaewnee.shop.store.ImageEncoder
import com.kintaewnee.shop.store.Toast
import com.kintaewnee.shop.ui.BKK
import com.kintaewnee.shop.ui.Route
import com.kintaewnee.shop.ui.ShopSection
import com.kintaewnee.shop.ui.baht
import com.kintaewnee.shop.ui.bahtInput
import com.kintaewnee.shop.ui.components.Ask
import com.kintaewnee.shop.ui.components.AskDialog
import com.kintaewnee.shop.ui.components.AuthImage
import com.kintaewnee.shop.ui.components.Card
import com.kintaewnee.shop.ui.components.Chip
import com.kintaewnee.shop.ui.components.Coord
import com.kintaewnee.shop.ui.components.ErrorBanner
import com.kintaewnee.shop.ui.components.Field
import com.kintaewnee.shop.ui.components.Flow
import com.kintaewnee.shop.ui.components.Hint
import com.kintaewnee.shop.ui.components.IconBtn
import com.kintaewnee.shop.ui.components.KV
import com.kintaewnee.shop.ui.components.Line
import com.kintaewnee.shop.ui.components.Loader
import com.kintaewnee.shop.ui.components.LoadingOrError
import com.kintaewnee.shop.ui.components.NoteBox
import com.kintaewnee.shop.ui.components.Page
import com.kintaewnee.shop.ui.components.PinMap
import com.kintaewnee.shop.ui.components.PrimaryButton
import com.kintaewnee.shop.ui.components.RemoteImage
import com.kintaewnee.shop.ui.components.SecondaryButton
import com.kintaewnee.shop.ui.components.Section
import com.kintaewnee.shop.ui.components.Segments
import com.kintaewnee.shop.ui.components.SmallNumber
import com.kintaewnee.shop.ui.components.SwitchRow
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.TextBtn
import com.kintaewnee.shop.ui.components.rememberCropPicker
import com.kintaewnee.shop.ui.components.rememberLoader
import com.kintaewnee.shop.ui.components.rememberPhotoPicker
import com.kintaewnee.shop.ui.dayNames
import com.kintaewnee.shop.ui.satang
import com.kintaewnee.shop.ui.short
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.KType
import com.kintaewnee.shop.ui.theme.medium
import com.kintaewnee.shop.ui.theme.semibold
import com.kintaewnee.shop.userMessage
import kotlinx.serialization.json.JsonNull

/** ตั้งค่าร้านแยก 4 ส่วน · only = เปิดส่วนเดียว (มือถือ) · ไม่ส่ง = มีแถบเลือกส่วน */
@Composable
fun SettingsPage(only: ShopSection? = null) {
    val shop = App.store.shop
    if (shop == null) LoadingOrError(null) { App.store.load() } else SettingsForm(shop, only)
}

private class TierDraft(km: String = "", fee: String = "") {
    var km by mutableStateOf(km)
    var fee by mutableStateOf(fee)
}

private class RuleDraft(free: Boolean = true, min: String = "100", discount: String = "") {
    var free by mutableStateOf(free)
    var min by mutableStateOf(min)
    var discount by mutableStateOf(discount)
}

/** ค่าที่กำลังแก้อยู่ (ตั้งต้นจากร้าน ไม่เปลี่ยนตามการดึงข้อมูลเบื้องหลัง) */
private class SettingsDraft(s: MyShop) {
    var name by mutableStateOf(s.name)
    var about by mutableStateOf(s.description.orEmpty())
    var phone by mutableStateOf(s.phone.orEmpty())
    var groups by mutableStateOf(s.foodGroups)
    var prep by mutableStateOf(s.prepMinutes.toString())
    var ppId by mutableStateOf(s.promptpayId.orEmpty())
    var ppName by mutableStateOf(s.promptpayName.orEmpty())
    var editPay by mutableStateOf(false)
    var pickup by mutableStateOf(s.acceptPickup)
    var delivery by mutableStateOf(s.acceptDelivery)
    var dinein by mutableStateOf(s.acceptDinein)
    var pin by mutableStateOf(if (s.lat != null && s.lng != null) Coord(s.lat, s.lng) else null)
    var minOrder by mutableStateOf(bahtInput(s.deliveryConfig?.minOrder ?: 0))
    val tiers = s.deliveryConfig?.feeTiers.orEmpty().map { TierDraft(short(it.upToKm), bahtInput(it.fee)) }.ifEmpty { listOf(TierDraft("1", "10")) }.toMutableStateList()
    val rules = s.deliveryConfig?.rules.orEmpty().map { RuleDraft(it.type == "free_over", bahtInput(it.minSubtotal), it.discount?.let(::bahtInput).orEmpty()) }.toMutableStateList()
    var hours by mutableStateOf(s.hours ?: Hours())
    var queueAuto by mutableStateOf(s.queueAuto != 0)
    var queueMinutes by mutableStateOf(short(s.queueMinutes ?: 3.0))
    var slots by mutableStateOf((s.slotCapacity ?: 0).toString())

    val steps: List<Pair<Double, Int>> get() = tiers.mapNotNull { t -> t.km.toDoubleOrNull()?.takeIf { it > 0 }?.let { it to (satang(t.fee) ?: 0) } }.sortedBy { it.first }
    private val deals get() = rules.mapNotNull { r -> satang(r.min)?.takeIf { it > 0 }?.let { it to r } }

    val preview: String
        get() {
            if (!delivery) return "ไม่ได้เปิดร้านส่ง"
            val out = steps.mapIndexed { i, (km, fee) -> if (i == 0) "ส่ง ${baht(fee)} ใน ${short(km)} กม." else "${baht(fee)} ถึง ${short(km)} กม." }.toMutableList()
            deals.forEach { (m, r) -> out += if (r.free) "ครบ ${baht(m)} ส่งฟรี" else "ครบ ${baht(m)} ลดค่าส่ง ${baht(satang(r.discount) ?: 0)}" }
            satang(minOrder)?.takeIf { it > 0 }?.let { out += "ขั้นต่ำ ${baht(it)}" }
            return if (out.isEmpty()) "ยังไม่ได้ตั้งค่าส่ง" else out.joinToString(" · ")
        }

    fun body(): Map<String, Any?> = buildMap {
        put("name", name)
        put("description", about)
        put("phone", phone)
        put("food_groups", groups ?: JsonNull)
        put("prep_minutes", prep.toIntOrNull() ?: 0)
        put("queue_minutes", queueMinutes.toDoubleOrNull() ?: 0)
        put("slot_capacity", slots.toIntOrNull() ?: 0)
        put("queue_auto", queueAuto)
        put("accept_pickup", pickup)
        put("accept_delivery", delivery)
        put("accept_dinein", dinein)
        put("delivery_config", mapOf(
            "min_order" to (satang(minOrder) ?: 0),
            "fee_tiers" to steps.map { (km, fee) -> mapOf("up_to_km" to km, "fee" to fee) },
            "rules" to deals.map { (m, r) -> if (r.free) mapOf("type" to "free_over", "min_subtotal" to m) else mapOf("type" to "discount_over", "min_subtotal" to m, "discount" to (satang(r.discount) ?: 0)) },
        ))
        put("hours", mapOf("auto" to hours.auto, "days" to hours.days))
        if (editPay) {
            put("promptpay_id", ppId)
            put("promptpay_name", ppName)
        }
        pin?.let { put("lat", it.lat); put("lng", it.lng) }
    }
}

@Composable
private fun SettingsForm(shop: MyShop, only: ShopSection?) {
    val d = remember(shop.id) { SettingsDraft(shop) }
    var section by rememberSaveable(only) { mutableStateOf(only ?: ShopSection.Info) }
    val payouts = rememberLoader<PayoutHistoryResponse>("/shop/payout-history")
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val pickPhoto = rememberCropPicker(16f / 9f, "รูปหน้าร้าน") { bmp ->
        val (full, small) = ImageEncoder.shopPhoto(bmp)
        val r = Api.json.decodeFromString(ImageSaved.serializer(), Api.upload("/shop/image", full, small))
        App.store.shop?.let { App.store.update(it.copy(imageUrl = r.imageUrl)) }
        Toast.show("เปลี่ยนรูปหน้าร้านแล้ว")
    }

    var askPay by remember { mutableStateOf<Ask?>(null) }
    AskDialog(askPay) { askPay = null }
    Page(only?.title ?: "ตั้งค่าร้าน", form = true, footer = {
        Column(Modifier.background(K.colors.surface)) {
            Line()
            Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 10.dp), Arrangement.spacedBy(8.dp), Alignment.CenterHorizontally) {
                ErrorBanner(error)
                PrimaryButton(if (busy) "กำลังบันทึก…" else "บันทึก", enabled = !busy) {
                    if (d.delivery && d.pin == null) error = "เปิดร้านส่งต้องตั้งตำแหน่งร้านในข้อมูลร้านก่อน"
                    else if (d.delivery && d.steps.isEmpty()) error = "เปิดร้านส่งต้องมีค่าส่งอย่างน้อย 1 ขั้น"
                    else {
                        val save = {
                            busy = true
                            error = null
                            launchApp(onError = { Feedback.error(); error = userMessage(it); busy = false }) {
                                App.store.patch(d.body())
                                if (d.editPay) payouts.load()
                                d.editPay = false
                                Feedback.success()
                                Toast.show("บันทึกแล้ว")
                                busy = false
                            }
                            Unit
                        }
                        // บัญชีรับเงินเปลี่ยน: ให้ดูเลขเดิมกับเลขใหม่แล้วกดยืนยันอีกครั้ง (เจ้าของสั่ง 26 ธ.ค. 2569)
                        val changed = d.editPay && (d.ppId.filter { it.isDigit() } != shop.promptpayId.orEmpty().filter { it.isDigit() } || d.ppName.trim() != shop.promptpayName.orEmpty().trim())
                        if (changed) askPay = Ask(
                            "เปลี่ยนบัญชีรับเงินของร้าน?",
                            "เดิม ${shop.promptpayName.orEmpty()} ${shop.promptpayId ?: "—"}\nใหม่ ${d.ppName} ${d.ppId}\nลูกค้าจะโอนเข้าบัญชีใหม่ทันที ระบบเก็บประวัติและแจ้งเตือนทุกเครื่องของคุณ",
                            "ยืนยันเปลี่ยนบัญชี", danger = false, cancel = "กลับไปตรวจ", action = save,
                        ) else save()
                    }
                }
            }
        }
    }) {
        if (only == null) Flow { ShopSection.entries.forEach { x -> Chip(x.title, section == x) { section = x } } }
        when (section) {
            ShopSection.Info -> {
                Section("ข้อมูลร้าน") {
                    Field("ชื่อร้าน", d.name, { d.name = it })
                    GroupPicker(d.groups) { d.groups = it }
                    Field("ขายอะไร", d.about, { d.about = it })
                    Field("เบอร์โทรร้าน", d.phone, { d.phone = it }, keyboard = KeyboardType.Phone, hint = "ลูกค้าเห็นเมื่อเลือกร้านส่ง")
                }
                Section("รูปหน้าร้าน") {
                    RemoteImage(shop.imageUrl, Modifier.fillMaxWidth().aspectRatio(16f / 9f).clip(RoundedCornerShape(12.dp)), Icons.Filled.Storefront)
                    SecondaryButton(if (shop.imageUrl == null) "เพิ่มรูปหน้าร้าน" else "เปลี่ยนรูปหน้าร้าน", onClick = pickPhoto)
                    Hint("ปรับกรอบ 16:9 ได้หลังเลือกรูป · ลูกค้าเห็นในหน้าแรกและหน้าเมนู")
                }
                Section("ตำแหน่งร้าน", "ใช้คิดระยะส่งและปุ่มนำทางของลูกค้า" + if (d.delivery) " · วงบนแผนที่ = ระยะที่ส่งถึง" else "") {
                    PinMap(d.pin, { d.pin = it }, if (d.delivery) d.steps.map { it.first } else emptyList())
                }
            }
            ShopSection.Hours -> {
                HoursEditor(d.hours) { d.hours = it }
                Section("คิวและนัดเวลารับ") {
                    Field("เวลาทำโดยประมาณ (นาที)", d.prep, { d.prep = it }, keyboard = KeyboardType.Number, hint = "ตัวจับเวลาในออเดอร์เป็นสีแดงเมื่อเกินนี้")
                    SwitchRow(
                        "คำนวณนาทีต่อออเดอร์อัตโนมัติ", d.queueAuto,
                        shop.queueMinutesAuto?.let { "จากเวลาที่ร้านทำจริง 7 วันล่าสุด: ${short(it)} นาทีต่อออเดอร์" }
                            ?: "ยังมีข้อมูลไม่พอ (ต้องมีออเดอร์ที่พร้อมต่อเนื่องอย่างน้อย 20 ครั้งใน 7 วัน) ระหว่างนี้ใช้ค่าที่ตั้งเอง",
                    ) { d.queueAuto = it }
                    Field(
                        "นาทีต่อออเดอร์ (ใช้ประมาณเวลารอคิว)", d.queueMinutes, { d.queueMinutes = it }, keyboard = KeyboardType.Decimal,
                        hint = if (d.queueAuto) "ใช้เมื่อปิดอัตโนมัติ หรือข้อมูลยังไม่พอ" else "ลูกค้าเห็นเวลารอ = เวลาทำ + จำนวนคิวก่อนหน้า × นาทีต่อออเดอร์",
                    )
                    Field("รับนัดได้กี่ออเดอร์ต่อช่วง 15 นาที (0 = ไม่เปิดให้นัด)", d.slots, { d.slots = it }, keyboard = KeyboardType.Number, hint = "ใช้กับรับที่ร้านเท่านั้น · ลูกค้านัดได้เฉพาะวันนี้ในเวลาเปิดร้าน")
                }
            }
            ShopSection.Methods -> {
                Section("วิธีรับ") {
                    SwitchRow("รับที่ร้าน", d.pickup, "ลูกค้าบอกรหัสรับ") { d.pickup = it }
                    SwitchRow("ร้านส่งเอง", d.delivery, d.steps.lastOrNull()?.let { "ส่งไกลสุด ${short(it.first)} กม. · ตั้งค่าส่งด้านล่าง" } ?: "ตั้งพื้นที่และค่าส่งด้านล่าง") { d.delivery = it }
                    SwitchRow("กินที่ร้าน", d.dinein, "พิมพ์ QR ติดโต๊ะได้") { d.dinein = it }
                    if (d.dinein && shop.acceptDinein && shop.approved) SecondaryButton("พิมพ์ QR โต๊ะ") { App.router.push(Route.Tables) }
                }
                Fees(d)
            }
            ShopSection.Pay -> {
                Section("รับเงินพร้อมเพย์") {
                    if (d.editPay) {
                        Field("พร้อมเพย์รับเงิน", d.ppId, { d.ppId = it }, keyboard = KeyboardType.Number)
                        Field("ชื่อบัญชีพร้อมเพย์", d.ppName, { d.ppName = it }, hint = "กดบันทึกด้านล่างเพื่อใช้เลขใหม่")
                    } else {
                        val digits = shop.promptpayId.orEmpty().filter { it.isDigit() }
                        KV("พร้อมเพย์", if (digits.isEmpty()) "ยังไม่ได้ตั้ง" else "xxx-xxx-${digits.takeLast(4)}")
                        KV("ชื่อบัญชี", shop.promptpayName.orEmpty().ifEmpty { "—" })
                        SecondaryButton("เปลี่ยนพร้อมเพย์") { d.editPay = true }
                        PayoutHistory(payouts)
                    }
                    Hint("เข้ารหัสไว้ แอดมินและพนักงานไม่เห็น")
                }
                SlipBankCard()
                PayShopCard(shop)
            }
        }
    }
}

@Composable
private fun Fees(d: SettingsDraft) {
    Section("ค่าส่งตามระยะ", "ไกลกว่าขั้นสุดท้าย ลูกค้าเลือก \"ร้านส่ง\" ไม่ได้ · ระยะคิดจากเส้นตรง × 1.3") {
        d.tiers.forEach { t ->
            key(t) {
                Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
                    T("ถึง", KType.subheadline)
                    SmallNumber("ระยะ (กม.)", t.km, { t.km = it }, 60.dp)
                    T("กม. ค่าส่ง", KType.subheadline)
                    SmallNumber("ค่าส่ง (บาท)", t.fee, { t.fee = it }, 60.dp)
                    T("บาท", KType.subheadline, modifier = Modifier.weight(1f))
                    if (d.tiers.size > 1) IconBtn(Icons.Filled.Close, "ลบขั้น", color = K.colors.muted) { d.tiers.remove(t) }
                }
            }
        }
        TextBtn("+ เพิ่มขั้นระยะ") { d.tiers.add(TierDraft()) }
    }
    Section("เงื่อนไขลดค่าส่ง", "เข้าหลายเงื่อนไข ระบบใช้ตัวที่ถูกที่สุดตัวเดียว") {
        d.rules.forEach { r ->
            key(r) {
                Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
                    T("ซื้อครบ", KType.subheadline)
                    SmallNumber("ยอดซื้อ (บาท)", r.min, { r.min = it })
                    T("บาท", KType.subheadline, modifier = Modifier.weight(1f))
                    IconBtn(Icons.Filled.Close, "ลบเงื่อนไข", color = K.colors.muted) { d.rules.remove(r) }
                }
                Segments(listOf(true to "ส่งฟรี", false to "ลดค่าส่ง"), r.free) { r.free = it }
                if (!r.free) Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                    T("ลดค่าส่ง", KType.subheadline)
                    SmallNumber("ลดค่าส่ง (บาท)", r.discount, { r.discount = it })
                    T("บาท", KType.subheadline)
                }
            }
        }
        TextBtn("+ เพิ่มเงื่อนไข") { d.rules.add(RuleDraft()) }
        Line()
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
            T("ยอดขั้นต่ำสำหรับร้านส่ง", KType.subheadline, modifier = Modifier.weight(1f))
            SmallNumber("ยอดขั้นต่ำ (บาท)", d.minOrder, { d.minOrder = it })
            T("บาท", KType.subheadline)
        }
    }
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(K.colors.brandTint).padding(14.dp), Arrangement.spacedBy(4.dp)) {
        T("ลูกค้าจะเห็นแบบนี้", KType.subheadline.semibold())
        T(d.preview, KType.subheadline, K.colors.brandDark)
    }
}

/** ประวัติการเปลี่ยนบัญชีรับเงิน: พับไว้ เปิดดูได้ */
@Composable
private fun PayoutHistory(payouts: Loader<PayoutHistoryResponse>) {
    val rows = payouts.data?.changes.orEmpty()
    if (rows.isEmpty()) return
    var open by rememberSaveable { mutableStateOf(false) }
    Line()
    Row(Modifier.fillMaxWidth().heightIn(min = 44.dp).tap(scale = 0.99f) { open = !open }, Arrangement.SpaceBetween, Alignment.CenterVertically) {
        T("ประวัติการเปลี่ยน (${rows.size})", KType.subheadline.medium())
        Hint(if (open) "ซ่อน" else "เปิดดู")
    }
    if (open) {
        rows.forEach { r ->
            Column(Modifier.fillMaxWidth().semantics(mergeDescendants = true) {}) {
                T(r.line, KType.subheadline)
                Hint(BKK.dayTime(r.createdAt) + (r.device?.ifEmpty { null }?.let { " · $it" } ?: ""))
            }
        }
        Hint("ถ้ามีรายการที่คุณไม่ได้ทำ เปลี่ยนกลับแล้วทักทีมงานทันที")
    }
}

/** ตรวจสลิปลูกค้ากับธนาคาร: บันทึกทันทีที่กด · เปิดใช้ไม่ได้ = ไม่แสดงการ์ด */
@Composable
private fun SlipBankCard() {
    var use by remember { mutableStateOf<SlipBankUse?>(null) }
    var busy by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { quiet { use = Api.get("/shop/slip-bank") } }
    val u = use ?: return
    if (!u.available && !u.on) return
    Section("ตรวจสลิปกับธนาคาร") {
        SwitchRow("ตรวจสลิปลูกค้ากับธนาคาร", u.on, "รู้ยอดจริง บัญชีที่เงินเข้า และเวลาโอน จับรูปแต่งยอดได้", !busy) { on ->
            busy = true
            launchApp(onError = { Toast.show(it); busy = false }) {
                use = Api.post("/shop/slip-bank", mapOf("on" to on))
                busy = false
            }
        }
        if (u.on) Hint(
            if (!u.available) "ตอนนี้ตรวจกับธนาคารไม่ได้ ใช้ระบบตรวจของเราแทน"
            else if (u.used >= u.cap) "เดือนนี้ตรวจครบ ${u.cap} ใบแล้ว ใช้ระบบตรวจของเราแทนจนถึงสิ้นเดือน"
            else "เดือนนี้ตรวจแล้ว ${u.used} จาก ${u.cap} ใบ",
        )
        Hint("ตอนนี้ร้านไม่ต้องจ่ายค่าตรวจ · ชื่อบัญชีพร้อมเพย์ต้องเป็นชื่อ-นามสกุลตรงกับธนาคาร")
        NoteBox("ส่งเฉพาะข้อความใน QR ของสลิปให้ SlipXPay ไม่ส่งรูป · ร้านยังกดรับออเดอร์เองทุกครั้ง")
    }
}

/** จ่ายตรงกับร้าน (เป๋าตัง/สิทธิรัฐ): บันทึกทันทีที่กด · ร้านส่งปิดไว้ก่อนเสมอ */
@Composable
private fun PayShopCard(shop: MyShop) {
    var busy by remember { mutableStateOf(false) }
    var version by remember { mutableIntStateOf(0) }
    val set: (String, Boolean) -> Unit = { k, on ->
        busy = true
        launchApp(onError = { Toast.show(it); busy = false }) { App.store.patch(mapOf(k to on)); busy = false }
    }
    var ask by remember { mutableStateOf<Ask?>(null) }
    AskDialog(ask) { ask = null }
    val send: (Uri) -> Unit = { uri ->
        busy = true
        launchApp(onError = { Toast.show(it); busy = false }) {
            Api.upload("/shop/payshop-qr", ImageEncoder.payQr(App.context, uri))
            App.store.load()
            version++
            Toast.show("บันทึกรูป QR แล้ว")
            busy = false
        }
    }
    // มีรูปเดิมอยู่แล้ว = เปลี่ยนที่รับเงิน ต้องยืนยันก่อน
    val pick = rememberPhotoPicker { uri ->
        if (shop.payshopHasQr) ask = Ask("เปลี่ยนบัญชีรับเงินของร้าน?", "ลูกค้าที่จ่ายผ่านเป๋าตังจะเห็นรูป QR ใหม่ทันที ระบบเก็บประวัติและแจ้งเตือนทุกเครื่องของคุณ", "ยืนยันเปลี่ยนรูป QR", danger = false, cancel = "กลับไปตรวจ") { send(uri) }
        else send(uri)
    }
    Section("จ่ายตรงกับร้าน (เป๋าตัง/สิทธิรัฐ)") {
        SwitchRow("เปิดให้ลูกค้าจ่ายผ่านเป๋าตัง", shop.payshopEnabled, "ลูกค้าใช้สิทธิรัฐ เช่น 60/40 จ่ายเข้าถุงเงินของร้าน", !busy) { set("payshop_enabled", it) }
        Hint("QR ถุงเงินของร้าน · รูป QR จากแอปถุงเงิน ลูกค้าจะเห็นตอนจ่าย")
        if (shop.payshopHasQr) AuthImage("/shop/payshop-qr?v=$version", Modifier.size(180.dp).clip(RoundedCornerShape(10.dp)).background(Color.White), fit = true, label = "QR ถุงเงินของร้าน")
        SecondaryButton(if (busy) "กำลังบันทึก…" else if (shop.payshopHasQr) "เปลี่ยนรูป QR" else "ใส่รูป QR", enabled = !busy, onClick = pick)
        Line()
        SwitchRow("ใช้กับรับที่ร้าน", shop.payshopPickup, enabled = !busy) { set("payshop_pickup", it) }
        SwitchRow("ใช้กับกินที่ร้าน", shop.payshopDinein, enabled = !busy) { set("payshop_dinein", it) }
        Hint("ร้านส่งปิดไว้ก่อน ขึ้นกับกติกาแต่ละรอบของโครงการว่าให้สแกนจ่ายตอนรับของจากคนส่งได้ไหม")
        NoteBox("เงินเข้าแอปถุงเงินของร้านตรง ไม่ผ่านกินแถวนี้ ออเดอร์จะเริ่มทำหลังร้านกด \"เงินเข้าแล้ว\" ในหน้าออเดอร์")
    }
}

/** เวลาเปิด-ปิดรายวัน (สูงสุด 2 ช่วง/วัน) + เปิด-ปิดอัตโนมัติ */
@Composable
private fun HoursEditor(value: Hours, onChange: (Hours) -> Unit) {
    fun set(d: Int, slots: List<List<Int>>) = onChange(value.copy(days = List(7) { i -> if (i == d) slots else value.days.getOrElse(i) { emptyList() } }))
    Section("เวลาเปิด-ปิดร้าน") {
        SwitchRow("เปิด-ปิดร้านอัตโนมัติตามเวลา", value.auto, "ปิดอยู่ = ร้านกดเปิด/ปิดเองที่หน้าออเดอร์ตามเดิม") { onChange(value.copy(auto = it)) }
        Column(Modifier.alpha(if (value.auto) 1f else 0.6f), Arrangement.spacedBy(8.dp)) {
            for (d in listOf(1, 2, 3, 4, 5, 6, 0)) {
                val slots = value.days.getOrElse(d) { emptyList() }
                Line()
                SwitchRow(dayNames[d], slots.isNotEmpty(), if (slots.isEmpty()) "หยุด" else null) { set(d, if (it) listOf(listOf(600, 1200)) else emptyList()) }
                slots.forEachIndexed { i, s ->
                    val edit: (List<Int>) -> Unit = { v -> set(d, slots.mapIndexed { k, old -> if (k == i) v else old }) }
                    Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
                        MinutePicker("${dayNames[d]} เวลาเปิด", s[0]) { edit(listOf(it, s[1])) }
                        T("–")
                        MinutePicker("${dayNames[d]} เวลาปิด", s[1]) { edit(listOf(s[0], if (it == 1439) 1440 else it)) }
                        if (slots.size > 1) TextBtn("ลบช่วง") { set(d, slots.filterIndexed { k, _ -> k != i }) }
                    }
                }
                if (slots.isNotEmpty()) Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                    if (slots.size < 2) TextBtn("+ ช่วงเย็น") { set(d, slots + listOf(listOf(1020, 1200))) }
                    TextBtn("ใช้กับทุกวัน") {
                        onChange(value.copy(days = List(7) { slots }))
                        Toast.show("ใช้เวลาวัน${dayNames[d]}กับทุกวันแล้ว")
                    }
                }
            }
        }
    }
}

/** วันหยุดร้าน: หยุดวันนี้ทั้งวัน + ตั้งล่วงหน้า · ลูกค้าเห็นล่วงหน้า 7 วัน */
@Composable
fun ClosuresPage() {
    val today = BKK.today
    val list = App.store.shop?.closures.orEmpty()
    var from by remember { mutableStateOf(BKK.addDays(today, 1)) }
    var to by remember { mutableStateOf(BKK.addDays(today, 1)) }
    var note by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    val only = list.firstOrNull { it.from == today && it.to == today }
    val covered = list.firstOrNull { it.from <= today && it.to >= today }

    fun save(next: List<Closure>, message: String, done: () -> Unit = {}) {
        busy = true
        launchApp(onError = { Toast.show(it); busy = false }) {
            App.store.patch(mapOf("closures" to next.map { it.toMap() }))
            Feedback.success()
            Toast.show(message)
            done()
            busy = false
        }
    }

    Page("วันหยุดร้าน", refresh = { App.store.load() }) {
        Hint("วันหยุดที่ตั้งไว้ ร้านจะปิดรับออเดอร์ทั้งวันอัตโนมัติ และลูกค้าเห็นล่วงหน้า 7 วันในหน้าร้าน")
        Card {
            SwitchRow(
                "หยุดวันนี้ทั้งวัน", covered != null,
                if (covered != null && only == null) "วันนี้อยู่ในวันหยุดที่ตั้งไว้ (${covered.text})" else "กดเมื่อต้องปิดกะทันหัน · พรุ่งนี้เปิดตามเวลาปกติ",
                enabled = !busy && (covered == null || only != null),
            ) { on -> if (on) save(list + Closure(today, today), "หยุดวันนี้แล้ว ร้านปิดรับออเดอร์") else save(list - setOfNotNull(only), "ยกเลิกหยุดวันนี้แล้ว") }
        }
        Section("วันหยุดที่ตั้งไว้") {
            if (list.isEmpty()) Hint("ยังไม่มีวันหยุด")
            list.forEach { c ->
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        T(c.text, KType.body)
                        if (!c.note.isNullOrEmpty()) Hint(c.note)
                    }
                    TextBtn("ลบ", color = K.colors.bad, enabled = !busy) { save(list - c, "ลบวันหยุดแล้ว") }
                }
            }
        }
        Section("เพิ่มวันหยุด") {
            DayPicker("ตั้งแต่", from, today) { from = it; if (to < it) to = it }
            DayPicker("ถึง", to, from) { to = it }
            Field("บอกลูกค้า (ไม่บังคับ)", note, { note = it.take(80) }, placeholder = "เช่น กลับบ้านช่วงปีใหม่")
            PrimaryButton("บันทึกวันหยุด", enabled = !busy) {
                if (to < from) Toast.show("วันสิ้นสุดต้องไม่ก่อนวันเริ่ม")
                else if (from < today) Toast.show("เลือกวันตั้งแต่วันนี้เป็นต้นไป")
                else if (list.size >= 20) Toast.show("ตั้งวันหยุดได้ไม่เกิน 20 ช่วง ลบช่วงเก่าก่อน")
                else save(list + Closure(from, to, note.trim()), "บันทึกวันหยุดแล้ว") { note = "" }
            }
        }
    }
}
