package com.kintaewnee.shop.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.kintaewnee.shop.api.Api
import com.kintaewnee.shop.api.CodeStats
import com.kintaewnee.shop.api.CodesResponse
import com.kintaewnee.shop.api.DiscountCode
import com.kintaewnee.shop.api.MenuItem
import com.kintaewnee.shop.api.MenuResponse
import com.kintaewnee.shop.api.Promo
import com.kintaewnee.shop.api.PromoSchedule
import com.kintaewnee.shop.api.PromosResponse
import com.kintaewnee.shop.store.Toast
import com.kintaewnee.shop.ui.BKK
import com.kintaewnee.shop.ui.baht
import com.kintaewnee.shop.ui.bahtInput
import com.kintaewnee.shop.ui.components.Ask
import com.kintaewnee.shop.ui.components.AskDialog
import com.kintaewnee.shop.ui.components.Card
import com.kintaewnee.shop.ui.components.Chip
import com.kintaewnee.shop.ui.components.EmptyNote
import com.kintaewnee.shop.ui.components.ErrorBanner
import com.kintaewnee.shop.ui.components.Field
import com.kintaewnee.shop.ui.components.Flow
import com.kintaewnee.shop.ui.components.Hint
import com.kintaewnee.shop.ui.components.IconBtn
import com.kintaewnee.shop.ui.components.Item
import com.kintaewnee.shop.ui.components.Loader
import com.kintaewnee.shop.ui.components.LoadingOrError
import com.kintaewnee.shop.ui.components.NoteBox
import com.kintaewnee.shop.ui.components.Page
import com.kintaewnee.shop.ui.components.PickButton
import com.kintaewnee.shop.ui.components.Pill
import com.kintaewnee.shop.ui.components.PintoEmpty
import com.kintaewnee.shop.ui.components.PrimaryButton
import com.kintaewnee.shop.ui.components.SecondaryButton
import com.kintaewnee.shop.ui.components.Segments
import com.kintaewnee.shop.ui.components.Sheet
import com.kintaewnee.shop.ui.components.StatBox
import com.kintaewnee.shop.ui.components.SwitchRow
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.Tone
import com.kintaewnee.shop.ui.components.box
import com.kintaewnee.shop.ui.components.rememberLoader
import com.kintaewnee.shop.ui.dayShort
import com.kintaewnee.shop.ui.hhmm
import com.kintaewnee.shop.ui.nowSec
import com.kintaewnee.shop.ui.num
import com.kintaewnee.shop.ui.satang
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.KType
import com.kintaewnee.shop.ui.theme.bold
import com.kintaewnee.shop.ui.theme.medium
import com.kintaewnee.shop.ui.theme.semibold
import kotlinx.serialization.json.JsonNull

// ส่งเสริมการขาย และโค้ดส่วนลด · ส่วนลดออกจากเงินของร้าน

private val promoKinds = listOf(
    Triple("combo", "ชุดคอมโบ", "หลายเมนูราคาพิเศษ"),
    Triple("item", "ลดราคาเมนู", "ลดเป็นบาทหรือ %"),
    Triple("spend", "ซื้อครบลด", "ครบ X บาท ลด Y หรือส่งฟรี"),
    Triple("bogo", "ซื้อ 1 แถม 1", "เมนูที่เลือก"),
)

private const val FROM_SHOP = "ส่วนลดออกจากเงินของร้านเอง ลูกค้าโอนยอดหลังหักส่วนลดแล้ว\n\n"

/** โปรโมชันกับโค้ดส่วนลดในหน้าเดียว สองแท็บ */
@Composable
fun DealsPage(codes: Boolean) {
    var tab by rememberSaveable(codes) { mutableStateOf(codes) }
    val tabs: @Composable () -> Unit = { Segments(listOf(false to "โปรโมชัน", true to "โค้ดส่วนลด"), tab) { tab = it } }
    if (tab) CodesPage(tabs) else PromosPage(tabs)
}

// เตือนก่อนบันทึก (shared/deal-checks.ts)
private const val DEEP = "ลดเกินครึ่งราคา ส่วนลดออกจากเงินของร้าน ตรวจตัวเลขอีกครั้งก่อนบันทึก"

/** ใกล้หมด: เหลือสิทธิ์น้อย หรือหมดเขตใน 3 วัน */
private fun soon(ends: Long?, now: Long, limit: Int? = null, used: Int = 0): String? {
    if (limit != null && limit > used && limit - used <= maxOf(3.0, limit * 0.1)) return "เหลือ ${limit - used} สิทธิ์"
    if (ends != null && ends > now && ends - now < 3 * 86400) return "หมดใน ${(ends - now + 86399) / 86400} วัน"
    return null
}

/** กล่องสรุปก่อนบันทึก */
@Composable
private fun Summary(title: String, text: String, sub: String) = Column(Modifier.fillMaxWidth().box(K.colors.brandTint, 14.dp).padding(14.dp).semantics(mergeDescendants = true) {}, Arrangement.spacedBy(2.dp)) {
    T(title, KType.headline)
    T(text, KType.subheadline)
    T(sub, KType.subheadline, K.colors.muted)
}

/** การ์ดเลือกแบบโปร 4 แบบ */
@Composable
private fun PromoKinds(on: String? = null, enabled: Boolean = true, pick: (String) -> Unit) = Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
    promoKinds.chunked(2).forEach { row ->
        Row(Modifier.height(IntrinsicSize.Min), Arrangement.spacedBy(8.dp)) {
            row.forEach { (k, title, sub) ->
                Column(
                    Modifier.weight(1f).fillMaxHeight().heightIn(min = 84.dp).tap(enabled) { pick(k) }.semantics { selected = on == k }
                        .box(if (on == k) K.colors.brandTint else K.colors.surface, 14.dp, if (on == k) K.colors.brand else K.colors.line).padding(14.dp),
                    Arrangement.spacedBy(2.dp),
                ) {
                    T(title, KType.subheadline.semibold())
                    T(sub, KType.caption, K.colors.muted)
                }
            }
        }
    }
}

/** สวิตช์เปิด/ปิดมุมการ์ด */
@Composable
private fun CardSwitch(on: Boolean, label: String, enabled: Boolean, onChange: (Boolean) -> Unit) = Switch(
    on, onChange, Modifier.semantics { contentDescription = label }, enabled = enabled,
    colors = SwitchDefaults.colors(checkedThumbColor = Color.White, checkedTrackColor = K.colors.brand),
)

@Composable
private fun PromosPage(tabs: @Composable () -> Unit) {
    val menu = rememberLoader<MenuResponse>("/shop/menu")
    val promos = rememberLoader<PromosResponse>("/shop/promotions")
    var editing by remember { mutableStateOf<PromoDraft?>(null) }
    var ask by remember { mutableStateOf<Ask?>(null) }
    val items = menu.data?.items.orEmpty()
    val now = rememberNow()
    Page("โปรและโค้ดส่วนลด", refresh = { promos.load(); menu.load() }) {
        tabs()
        val d = promos.data ?: return@Page LoadingOrError(promos.error) { promos.load() }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            StatBox("ใช้อยู่ตอนนี้", "${d.promotions.count { it.live(now) }}", modifier = Modifier.weight(1f))
            StatBox("ออเดอร์ 30 วัน", num(d.month.orders), modifier = Modifier.weight(1f))
            StatBox(
                "ส่วนลด 30 วัน", baht(d.month.saving), modifier = Modifier.weight(1f),
                info = FROM_SHOP + "โปรคิดอัตโนมัติในตะกร้า 1 เมนูได้ 1 โปร (เอาที่ลดมากกว่า) ซื้อครบลดใช้ได้ 1 โปรต่อออเดอร์ แล้วจึงหักโค้ดส่วนลด",
            )
        }
        val full = d.promotions.size >= d.max
        if (d.promotions.isNotEmpty()) PrimaryButton("+ สร้างโปรโมชัน", enabled = !full && menu.data != null) { editing = PromoDraft() }
        ErrorBanner(promos.error)
        if (d.promotions.isEmpty()) {
            T("ยังไม่มีโปร เลือกแบบที่อยากทำ", KType.headline)
            PromoKinds(enabled = menu.data != null) { k -> editing = PromoDraft(start = k) }
        }
        d.promotions.forEach { p ->
            val over = p.endsAt != null && p.endsAt < now
            Card(gap = 8.dp) {
                Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
                    Pill(promoKinds.firstOrNull { it.first == p.kind }?.second ?: p.kind, Tone.Brand)
                    val (t, tone) = when {
                        !p.active -> "ปิดอยู่" to Tone.Gray
                        over -> "หมดอายุ" to Tone.Gray
                        p.live(now) -> "ใช้อยู่ตอนนี้" to Tone.Ok
                        else -> "นอกช่วงเวลา" to Tone.Warn
                    }
                    Pill(t, tone)
                    if (p.active) soon(p.endsAt, now)?.let { Pill(it, Tone.Warn) }
                    Spacer(Modifier.weight(1f))
                    if (!over) CardSwitch(p.active, "เปิดใช้ ${p.name}", !promos.busy) { on -> promos.go { Api.run("PATCH", "/shop/promotions/${p.id}", mapOf("active" to on)) } }
                }
                T(p.name, KType.headline)
                Hint(describe(p, items) + " · " + (p.schedule?.let { scheduleText(it) } ?: "ทุกวัน") + (p.endsAt?.let { " · ถึง ${BKK.day(it)}" } ?: ""))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    SecondaryButton("แก้ไข", Modifier.weight(1f), height = 38.dp) { editing = PromoDraft(p) }
                    SecondaryButton(if (over || !p.active) "ใช้อีกครั้ง" else "ทำสำเนา", Modifier.weight(1.2f), enabled = !full, height = 38.dp) { editing = PromoDraft(p, copy = true) }
                    SecondaryButton("ลบ", Modifier.weight(1f), danger = true, height = 38.dp) {
                        ask = Ask("ลบโปร ${p.name}?", "ออเดอร์ที่ใช้ไปแล้วไม่เปลี่ยน", "ลบโปรโมชัน") { promos.go { Api.run("POST", "/shop/promotions/${p.id}/delete") } }
                    }
                }
            }
        }
        if (d.promotions.isNotEmpty()) Hint("ชุดที่มีเมนู/วัตถุดิบหมด จะหมดตามอัตโนมัติ")
    }
    AskDialog(ask) { ask = null }
    editing?.let { PromoForm(it, items, promos) { editing = null } }
}

private fun scheduleText(s: PromoSchedule): String {
    val d = s.days
    val run = d.size > 1 && d.zipWithNext().all { (a, b) -> b == a + 1 }
    val days = if (d.size == 7) "ทุกวัน" else if (run) "${dayShort[d.first()]}–${dayShort[d.last()]}" else d.joinToString(" ") { dayShort[it] }
    return "$days ${hhmm(s.from)}–${hhmm(s.to)}"
}

private fun describe(p: Promo, items: List<MenuItem>): String {
    val c = p.config
    fun item(id: String?) = items.firstOrNull { it.id == id }
    val off = c.value?.let { v -> if (c.mode == "percent") "$v%" + (c.max?.let { " สูงสุด ${baht(it)}" } ?: "") else baht(v) }.orEmpty()
    return when (p.kind) {
        "combo" -> {
            val lines = c.items.orEmpty()
            val normal = lines.sumOf { (item(it.id)?.price ?: 0) * it.qty }
            val price = c.price ?: 0
            lines.joinToString(" + ") { (item(it.id)?.name ?: "?") + if (it.qty > 1) " ×${it.qty}" else "" } + " ${baht(price)}" + if (normal > price) " (ปกติ ${baht(normal)})" else ""
        }
        "item" -> {
            val names = c.itemIds.orEmpty().mapNotNull { item(it)?.name }
            val what = if (names.isEmpty()) "เมนูที่ร่วมรายการ" else if (names.size > 2) "${names.take(2).joinToString(", ")} และอีก ${names.size - 2} เมนู" else names.joinToString(", ")
            "$what ลด $off"
        }
        "spend" -> if (c.mode == "free_delivery") "ซื้อครบ ${baht(c.min ?: 0)} ส่งฟรี" else "ซื้อครบ ${baht(c.min ?: 0)} ลด $off"
        else -> "ซื้อ 1 แถม 1 ${item(c.itemId)?.name.orEmpty()}"
    }
}

private class PromoDraft(p: Promo? = null, copy: Boolean = false, start: String? = null) {
    val id = if (copy) null else p?.id
    /** 1 เลือกแบบ · 2 รายละเอียด · 3 ช่วงเวลาและตรวจ */
    var step by mutableIntStateOf(if (p == null && start == null) 1 else 2)
    private val c = p?.config
    var kind by mutableStateOf(p?.kind ?: start ?: "combo")
    var name by mutableStateOf(p?.name.orEmpty())
    val combo = mutableStateMapOf<String, Int>().apply { c?.items?.forEach { put(it.id, it.qty) } }
    var comboPrice by mutableStateOf(c?.price?.let(::bahtInput).orEmpty())
    var itemIds by mutableStateOf(c?.itemIds.orEmpty())
    var mode by mutableStateOf(c?.mode ?: "baht")
    var value by mutableStateOf(if (c?.mode == "free_delivery") "" else c?.value?.let { if (c.mode == "percent") it.toString() else bahtInput(it) }.orEmpty())
    var max by mutableStateOf(c?.max?.let(::bahtInput).orEmpty())
    var min by mutableStateOf(c?.min?.let(::bahtInput).orEmpty())
    var bogoItem by mutableStateOf(c?.itemId.orEmpty())
    var timed by mutableStateOf(p?.schedule != null)
    var days by mutableStateOf(p?.schedule?.days?.toSet() ?: setOf(1, 2, 3, 4, 5))
    var from by mutableIntStateOf(p?.schedule?.from ?: (14 * 60))
    var to by mutableIntStateOf(p?.schedule?.to ?: (16 * 60))
    var hasEnd by mutableStateOf(!copy && p?.endsAt != null)
    var end by mutableStateOf(p?.endsAt?.takeIf { !copy }?.let { BKK.ymd(it) } ?: BKK.addDays(BKK.today, 7))

    /** แบบ "ลดราคาเมนู" ไม่มีส่งฟรี */
    val amountMode: String get() = if (kind == "item" && mode == "free_delivery") "baht" else mode

    private fun config(): Map<String, Any?> {
        val percent = amountMode == "percent"
        val amount = if (percent) value.toIntOrNull() ?: 0 else satang(value) ?: 0
        val top = if (percent) satang(max) else null
        return when (kind) {
            "combo" -> mapOf("items" to combo.map { mapOf("id" to it.key, "qty" to it.value) }, "price" to (satang(comboPrice) ?: 0))
            "item" -> mapOf("item_ids" to itemIds, "mode" to amountMode, "value" to amount, "max" to top)
            "spend" -> mapOf("min" to (satang(min) ?: 0), "mode" to mode, "value" to if (mode == "free_delivery") 0 else amount, "max" to top)
            else -> mapOf("item_id" to bogoItem)
        }
    }

    fun body(): Map<String, Any?> = mapOf(
        "kind" to kind, "name" to name.trim(), "config" to config(),
        "schedule" to if (timed) mapOf("days" to days.sorted(), "from" to from, "to" to if (to == 1439) 1440 else to) else JsonNull,
        "ends_at" to (if (hasEnd) dayEnd(end) else JsonNull),
    )

    /** ราคาหลังลดต่อชิ้น (ตัวอย่างในฟอร์ม) */
    fun reduced(price: Int): Int {
        var d = if (amountMode == "percent") price * (value.toIntOrNull() ?: 0) / 100 else satang(value) ?: 0
        if (amountMode == "percent") satang(max)?.let { d = minOf(d, it) }
        return price - d.coerceIn(0, price)
    }

    /** กรอกครบพอไปขั้นต่อไป */
    val ready: Boolean get() = name.isNotBlank() && when (kind) {
        "combo" -> combo.values.sum() >= 2 && (satang(comboPrice) ?: 0) > 0
        "item" -> itemIds.isNotEmpty() && value.isNotEmpty()
        "spend" -> (satang(min) ?: 0) > 0 && (mode == "free_delivery" || value.isNotEmpty())
        else -> bogoItem.isNotEmpty()
    }

    /** ลดเกินครึ่งราคา */
    fun deep(price: (String) -> Int): Boolean {
        fun off(base: Int) = if (amountMode == "percent") minOf(base * (value.toIntOrNull() ?: 0) / 100, satang(max) ?: Int.MAX_VALUE) else satang(value) ?: 0
        return when (kind) {
            "combo" -> {
                val normal = combo.entries.sumOf { price(it.key) * it.value }
                val p = satang(comboPrice) ?: 0
                normal > 0 && p > 0 && p * 2 < normal
            }
            "item" -> itemIds.any { price(it) > 0 && off(price(it)) * 2 > price(it) }
            "spend" -> (satang(min) ?: 0).let { m -> mode != "free_delivery" && m > 0 && off(m) * 2 > m }
            else -> false
        }
    }

    /** ประโยคสรุปก่อนบันทึก */
    fun sentence(name: (String) -> String): String {
        val cut = if (amountMode == "percent") "$value%" + (satang(max)?.let { " สูงสุด ${baht(it)}" } ?: "") else baht(satang(value) ?: 0)
        return when (kind) {
            "combo" -> combo.map { name(it.key) + if (it.value > 1) " ×${it.value}" else "" }.sorted().joinToString(" + ") + " ${baht(satang(comboPrice) ?: 0)}"
            "item" -> (if (itemIds.size > 2) "${itemIds.take(2).joinToString(", ") { name(it) }} และอีก ${itemIds.size - 2} เมนู" else itemIds.joinToString(", ") { name(it) }) + " ลด $cut"
            "spend" -> "ซื้อครบ ${baht(satang(min) ?: 0)} " + if (mode == "free_delivery") "ส่งฟรี" else "ลด $cut"
            else -> "ซื้อ 1 แถม 1 ${name(bogoItem)}"
        }
    }
}

/** 23:59:59 เวลาไทยของวันนั้น */
private fun dayEnd(ymd: String): Long = (BKK.sec(ymd) ?: nowSec()) + 86400 - 1

@Composable
private fun PromoForm(d: PromoDraft, items: List<MenuItem>, promos: Loader<PromosResponse>, onClose: () -> Unit) {
    val comboable = items.filter { i -> i.groups.none { it.min > 0 } }
    fun item(id: String) = items.firstOrNull { it.id == id }
    val title = if (d.id != null) "แก้โปรโมชัน" else if (d.step == 1) "เลือกแบบโปร" else promoKinds.firstOrNull { it.first == d.kind }?.second ?: "สร้างโปรโมชัน"
    val footer: @Composable ColumnScope.(() -> Unit) -> Unit = { close ->
        ErrorBanner(promos.error)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            if (d.step == 3 || d.id == null) SecondaryButton("ย้อนกลับ", Modifier.width(110.dp), full = false, enabled = !promos.busy, height = 50.dp) { d.step -= 1 }
            PrimaryButton(if (d.step == 2) "ต่อไป" else if (promos.busy) "กำลังบันทึก…" else "บันทึกโปรโมชัน", Modifier.weight(1f), enabled = !promos.busy && d.ready) {
                if (d.step == 2) d.step = 3
                else promos.go(done = { Toast.show("บันทึกโปรโมชันแล้ว"); close() }) {
                    if (d.id != null) Api.run("PATCH", "/shop/promotions/${d.id}", d.body()) else Api.run("POST", "/shop/promotions", d.body())
                }
            }
        }
    }
    Sheet(onClose, title, locked = promos.busy, footer = footer.takeIf { d.step > 1 }) {
        Row(Modifier.fillMaxWidth().clearAndSetSemantics { contentDescription = "ขั้น ${d.step} จาก 3" }, Arrangement.spacedBy(6.dp)) {
            (1..3).forEach { Box(Modifier.weight(1f).height(5.dp).background(if (it <= d.step) K.colors.brand else K.colors.line, CircleShape)) }
        }
        if (d.step == 1) PromoKinds(d.kind) { k ->
            d.kind = k
            d.step = 2
        }
        if (d.step == 2) {
            Field("ชื่อโปร", d.name, { d.name = it }, placeholder = "เช่น ชุดอิ่มคุ้ม")
            Card(gap = 12.dp) {
                when (d.kind) {
                    "combo" -> {
                        T("เมนูในชุด", KType.headline)
                        items.filter { it.id in d.combo }.forEach { m ->
                            val q = d.combo[m.id] ?: 0
                            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                                T("${m.name} ${baht(m.price)}", KType.subheadline, modifier = Modifier.weight(1f))
                                IconBtn(Icons.Filled.Remove, "ลด ${m.name}") { if (q <= 1) d.combo.remove(m.id) else d.combo[m.id] = q - 1 }
                                T("×$q", KType.headline)
                                IconBtn(Icons.Filled.Add, "เพิ่ม ${m.name}", enabled = q < 10) { d.combo[m.id] = q + 1 }
                            }
                        }
                        PickButton("+ เพิ่มเมนูในชุด", comboable.filter { it.id !in d.combo }.map { m -> Item("${m.name} ${baht(m.price)}") { d.combo[m.id] = 1 } })
                        if (comboable.size < items.size) Hint("เมนูที่ลูกค้าต้องเลือกตัวเลือก (เช่น ขนาด) ใส่ในชุดไม่ได้")
                        Field("ราคาชุด (บาท)", d.comboPrice, { d.comboPrice = it }, keyboard = KeyboardType.Decimal)
                        val normal = d.combo.entries.sumOf { e -> (items.firstOrNull { it.id == e.key }?.price ?: 0) * e.value }
                        val p = satang(d.comboPrice) ?: 0
                        if (p > 0 && normal > 0) T(
                            if (p < normal) "ลูกค้าประหยัด ${baht(normal - p)} (${(normal - p) * 100 / normal}%)" else "ราคาชุดไม่ถูกกว่าซื้อแยก (${baht(normal)})",
                            KType.subheadline, if (p < normal) K.colors.ok else K.colors.bad,
                        )
                    }
                    "item" -> {
                        T("เมนูที่ลดราคา", KType.headline)
                        Flow { items.forEach { m -> Chip("${m.name} ${baht(m.price)}", m.id in d.itemIds) { d.itemIds = if (m.id in d.itemIds) d.itemIds - m.id else d.itemIds + m.id } } }
                        Amount(d, free = false)
                        if (d.value.isNotEmpty() && d.itemIds.isNotEmpty()) T(items.filter { it.id in d.itemIds }.take(3).joinToString(" · ") { "${it.name} ${baht(d.reduced(it.price))}" }, KType.subheadline, K.colors.ok)
                    }
                    "spend" -> {
                        Field("ซื้อครบ (บาท)", d.min, { d.min = it }, keyboard = KeyboardType.Decimal)
                        Amount(d, free = true)
                    }
                    else -> {
                        T("เมนูที่ซื้อ 1 แถม 1", KType.headline)
                        Flow { items.forEach { m -> Chip("${m.name} ${baht(m.price)}", d.bogoItem == m.id) { d.bogoItem = m.id } } }
                    }
                }
            }
        }
        if (d.step == 3) {
            Card(gap = 12.dp) {
                T("ใช้ได้เมื่อไหร่", KType.headline)
                Segments(listOf(false to "ทุกวัน ตลอดเวลาเปิด", true to "เลือกวันและเวลา"), d.timed) { d.timed = it }
                if (d.timed) {
                    Flow(6.dp) { listOf(1, 2, 3, 4, 5, 6, 0).forEach { x -> Chip(dayShort[x], x in d.days) { d.days = if (x in d.days) d.days - x else d.days + x } } }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        T("ตั้งแต่", KType.subheadline)
                        MinutePicker("ตั้งแต่", d.from) { d.from = it }
                        T("ถึง", KType.subheadline)
                        MinutePicker("ถึง", d.to) { d.to = it }
                    }
                }
                SwitchRow("มีวันหมดเขต", d.hasEnd) { d.hasEnd = it }
                if (d.hasEnd) DayPicker("ใช้ได้ถึงวันที่", d.end, BKK.today) { d.end = it }
            }
            Summary(d.name, d.sentence { item(it)?.name ?: "?" }, (if (d.timed) "เฉพาะวันและเวลาที่เลือก" else "ทุกวัน") + if (d.hasEnd) " · ถึง ${BKK.day(dayEnd(d.end))}" else " · ไม่มีวันหมด")
            if (d.deep { item(it)?.price ?: 0 }) NoteBox(DEEP, Tone.Warn)
        }
    }
}

@Composable
private fun Amount(d: PromoDraft, free: Boolean) {
    Segments(listOf("baht" to "บาท", "percent" to "%") + if (free) listOf("free_delivery" to "ส่งฟรี") else emptyList(), if (free) d.mode else d.amountMode) { d.mode = it }
    if (free && d.mode == "free_delivery") return
    val percent = d.amountMode == "percent"
    Field(if (percent) "ลด (%)" else "ลด (บาท)", d.value, { d.value = it }, keyboard = if (percent) KeyboardType.Number else KeyboardType.Decimal)
    if (percent) Field("ลดสูงสุด (บาท)", d.max, { d.max = it }, placeholder = "ไม่จำกัด", keyboard = KeyboardType.Decimal)
}

// ---------- โค้ดส่วนลด ----------

private fun codeStatus(c: DiscountCode, now: Long): Pair<String, Tone> = when {
    c.adminSuspendedAt != null -> "ถูกระงับ" to Tone.Bad
    !c.active -> "ปิดอยู่" to Tone.Gray
    c.expired -> "หมดอายุ" to Tone.Gray
    c.totalLimit != null && c.used >= c.totalLimit -> "ใช้ครบแล้ว" to Tone.Warn
    c.startsAt > now -> "ยังไม่ถึงวันเริ่ม" to Tone.Warn
    else -> "เปิดอยู่" to Tone.Ok
}

@Composable
private fun CodesPage(tabs: @Composable () -> Unit) {
    val codes = rememberLoader<CodesResponse>("/shop/discount-codes")
    var editing by remember { mutableStateOf<CodeDraft?>(null) }
    var viewing by remember { mutableStateOf<DiscountCode?>(null) }
    var next by remember { mutableStateOf<CodeDraft?>(null) }
    val now = rememberNow()
    Page("โปรและโค้ดส่วนลด", refresh = { codes.load() }) {
        tabs()
        val d = codes.data ?: return@Page LoadingOrError(codes.error) { codes.load() }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            StatBox("โค้ดที่เปิดอยู่", "${d.codes.count { codeStatus(it, now).second == Tone.Ok }}", modifier = Modifier.weight(1f))
            StatBox("ใช้เดือนนี้", "${num(d.month.uses)} ครั้ง", modifier = Modifier.weight(1f))
            StatBox(
                "ส่วนลดเดือนนี้", baht(d.month.discountTotal), modifier = Modifier.weight(1f),
                info = FROM_SHOP + "ใช้ได้ 1 โค้ดต่อออเดอร์ ลดจากค่าอาหาร (ไม่รวมค่าส่ง) ปิดโค้ดแล้ว ออเดอร์ที่ใช้ไปแล้วไม่เปลี่ยน",
            )
        }
        PrimaryButton("+ สร้างโค้ดใหม่") { editing = CodeDraft() }
        ErrorBanner(codes.error)
        if (d.codes.isEmpty()) EmptyNote("ยังไม่มีโค้ดส่วนลด กด \"สร้างโค้ดใหม่\" เพื่อเริ่ม")
        d.codes.forEach { c ->
            Card(gap = 8.dp) {
                Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
                    SelectionContainer { T(c.code, KType.headline.bold().copy(fontFamily = FontFamily.Monospace)) }
                    val (t, tone) = codeStatus(c, now)
                    Pill(t, tone)
                    if (tone == Tone.Ok) soon(c.endsAt, now, c.totalLimit, c.used)?.let { Pill(it, Tone.Warn) }
                    Spacer(Modifier.weight(1f))
                    if (c.adminSuspendedAt == null) CardSwitch(c.active, "เปิดใช้โค้ด ${c.code}", !codes.busy) { on -> codes.go { Api.run("PATCH", "/shop/discount-codes/${c.id}", mapOf("active" to on)) } }
                }
                c.description?.let { T(it, KType.subheadline) }
                Hint(codeTerms(c))
                if (c.totalLimit != null && c.totalLimit > 0) {
                    T("ใช้ไป ${c.used} / ${c.totalLimit}", KType.subheadline)
                    Progress(c.used.toFloat() / c.totalLimit)
                } else T("ใช้ไป ${c.used}", KType.subheadline)
                if (c.adminSuspendedAt != null) NoteBox("ทีมกินแถวนี้ระงับโค้ดนี้: ${c.adminSuspendReason.orEmpty()}", Tone.Bad)
                else Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    SecondaryButton("ดูผล", Modifier.weight(1f).semantics { contentDescription = "ดูผลโค้ด ${c.code}" }, height = 38.dp) { viewing = c }
                    SecondaryButton("แก้ไข", Modifier.weight(1f), height = 38.dp) { editing = CodeDraft(c) }
                }
            }
        }
    }
    editing?.let { CodeForm(it, codes) { editing = null } }
    // ทำสำเนา: แผ่นเดิมปิดเสร็จก่อนค่อยเปิดฟอร์ม
    viewing?.let { c ->
        CodeDetail(c, { next = it }) {
            viewing = null
            editing = next
            next = null
        }
    }
}

private fun codeTerms(c: DiscountCode) =
    listOfNotNull(if (c.audience == "new") "ลูกค้าใหม่ของร้าน" else "ทุกคน", c.endsAt?.let { "ถึง ${BKK.day(it)}" } ?: "ไม่มีวันหมด", if (c.showPublic) null else "ไม่แสดงในหน้าร้าน").joinToString(" · ")

/** ผลของโค้ด: ยอดรวม กราฟ 30 วัน ออเดอร์ที่ใช้ · คัดลอก แชร์ ทำสำเนา */
@Composable
private fun CodeDetail(c: DiscountCode, copy: (CodeDraft) -> Unit, onClose: () -> Unit) {
    val context = LocalContext.current
    val stats = rememberLoader<CodeStats>("/shop/discount-codes/${c.id}/stats")
    Sheet(onClose, c.code) { close ->
        c.description?.let { T(it, KType.headline) }
        Hint(listOf(codeTerms(c), c.perUserLimit?.let { "คนละ $it ครั้ง" } ?: "ใช้ซ้ำได้ไม่จำกัด", c.totalLimit?.let { "รวม $it สิทธิ์" } ?: "ไม่จำกัดสิทธิ์").joinToString(" · "))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            SecondaryButton("คัดลอก", Modifier.weight(1f)) { context.copyText(c.code) }
            SecondaryButton("แชร์", Modifier.weight(1f)) { context.shareText("ใช้โค้ด ${c.code} ${c.description.orEmpty()} ที่กินแถวนี้") }
            SecondaryButton("ทำสำเนา", Modifier.weight(1f)) {
                copy(CodeDraft(c, copy = true))
                close()
            }
        }
        val d = stats.data ?: return@Sheet LoadingOrError(stats.error) { stats.load() }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            StatBox("ใช้แล้ว", "${num(d.total.uses)} ครั้ง", modifier = Modifier.weight(1f))
            StatBox("ยอดขาย", baht(d.total.sales), modifier = Modifier.weight(1f))
            StatBox("ส่วนลด", baht(d.total.discount), modifier = Modifier.weight(1f))
        }
        if (d.total.uses == 0) return@Sheet PintoEmpty("ยังไม่มีคนใช้โค้ดนี้", "แชร์โค้ดให้ลูกค้าได้จากปุ่มด้านบน")
        Card(Modifier.clearAndSetSemantics { contentDescription = "ใช้ ${d.days.sumOf { it.uses }} ครั้งใน 30 วัน" }, gap = 8.dp) {
            T("การใช้ 30 วันล่าสุด", KType.headline)
            val most = maxOf(1, d.days.maxOfOrNull { it.uses } ?: 1)
            Row(Modifier.fillMaxWidth().height(90.dp), Arrangement.spacedBy(3.dp), Alignment.Bottom) {
                d.days.forEach { x -> Box(Modifier.weight(1f).height(maxOf(4.dp, 90.dp * x.uses / most)).background(if (x.uses > 0) K.colors.brand else K.colors.line, RoundedCornerShape(3.dp))) }
            }
            Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween) {
                T(d.days.firstOrNull()?.let { BKK.sec(it.d) }?.let(BKK::day).orEmpty(), KType.caption, K.colors.muted)
                T("วันนี้", KType.caption, K.colors.muted)
            }
        }
        Card(gap = 10.dp) {
            T("ออเดอร์ที่ใช้โค้ดนี้", KType.headline)
            d.orders.forEach { o ->
                Row(Modifier.fillMaxWidth().semantics(mergeDescendants = true) {}, Arrangement.spacedBy(8.dp)) {
                    T("#${o.code}", KType.subheadline.semibold())
                    T(BKK.day(o.paidAt), KType.subheadline, K.colors.muted, Modifier.weight(1f))
                    T("-${baht(o.discount)}", KType.subheadline, K.colors.muted)
                    T(baht(o.total), KType.subheadline.semibold())
                }
            }
        }
    }
}

@Composable
fun Progress(value: Float) = LinearProgressIndicator({ value.coerceIn(0f, 1f) }, Modifier.fillMaxWidth(), color = K.colors.brand, trackColor = K.colors.fill, drawStopIndicator = {})

private class CodeDraft(c: DiscountCode? = null, copy: Boolean = false) {
    val id = if (copy) null else c?.id
    var code by mutableStateOf(if (copy) "" else c?.code.orEmpty())
    var kind by mutableStateOf(c?.kind ?: "baht")
    var value by mutableStateOf(c?.let { if (it.kind == "baht") bahtInput(it.value) else it.value.toString() }.orEmpty())
    var minOrder by mutableStateOf(c?.minOrder?.takeIf { it > 0 }?.let(::bahtInput).orEmpty())
    var maxDiscount by mutableStateOf(c?.maxDiscount?.let(::bahtInput).orEmpty())
    var total by mutableStateOf(c?.totalLimit?.toString().orEmpty())
    var perUser by mutableIntStateOf(if (c == null) 1 else c.perUserLimit?.takeIf { it in 1..2 } ?: 0)
    var audience by mutableStateOf(c?.audience ?: "all")
    var starts by mutableStateOf(c?.startsAt?.takeIf { !copy }?.let { BKK.ymd(it) } ?: BKK.today)
    var hasEnd by mutableStateOf(!copy && c?.endsAt != null)
    var ends by mutableStateOf(c?.endsAt?.takeIf { !copy }?.let { BKK.ymd(it) } ?: BKK.addDays(BKK.today, 7))
    var show by mutableStateOf(c?.showPublic ?: true)

    /** ประโยคสรุป และคำเตือน (shared/deal-checks.ts codeRisk) */
    val sentence: String
        get() {
            val v = if (kind == "baht") baht(satang(value) ?: 0) else "$value%" + (satang(maxDiscount)?.let { " สูงสุด ${baht(it)}" } ?: "")
            return "ลด $v" + (satang(minOrder)?.takeIf { it > 0 }?.let { " เมื่อซื้อครบ ${baht(it)}" } ?: "")
        }
    val warning: String?
        get() {
            val low = satang(minOrder) ?: 0
            if (kind == "baht") {
                val v = satang(value) ?: 0
                return if (v <= 0) null else if (low <= v) "ออเดอร์เล็กอาจเหลือ 0 บาท ตั้งซื้อขั้นต่ำให้มากกว่าส่วนลด" else if (v * 2 > low) DEEP else null
            }
            return if ((value.toIntOrNull() ?: 0) > 50 && (satang(maxDiscount)?.let { it * 2 > low } ?: true)) DEEP else null
        }

    fun body(): Map<String, Any?> = mapOf(
        "code" to code, "kind" to kind, "value" to (if (kind == "baht") satang(value) else value.toIntOrNull()).let { it ?: 0 },
        "min_order" to (satang(minOrder) ?: 0), "max_discount" to ((if (kind == "percent") satang(maxDiscount) else null) ?: JsonNull),
        "total_limit" to (total.toIntOrNull() ?: JsonNull), "per_user_limit" to (if (perUser == 0) JsonNull else perUser), "audience" to audience,
        "starts_at" to (BKK.sec(starts) ?: nowSec()), "ends_at" to (if (hasEnd) dayEnd(ends) else JsonNull), "show_public" to show,
    )
}

@Composable
private fun CodeForm(d: CodeDraft, codes: Loader<CodesResponse>, onClose: () -> Unit) {
    Sheet(onClose, if (d.id == null) "สร้างโค้ดใหม่" else "แก้โค้ด ${d.code}", locked = codes.busy, footer = { close ->
        ErrorBanner(codes.error)
        PrimaryButton(if (codes.busy) "กำลังบันทึก…" else "บันทึกโค้ด", enabled = !codes.busy && d.code.isNotEmpty() && d.value.isNotEmpty()) {
            codes.go(done = { Toast.show("บันทึกโค้ดแล้ว"); close() }) {
                if (d.id != null) Api.run("PATCH", "/shop/discount-codes/${d.id}", d.body()) else Api.run("POST", "/shop/discount-codes", d.body())
            }
        }
    }) {
        Card(gap = 12.dp) {
            if (d.id == null) Field(
                "ชื่อโค้ด", d.code, { v -> d.code = v.uppercase().filter { it in 'A'..'Z' || it in '0'..'9' }.take(16) }, placeholder = "เช่น KMUTNB10",
                keyboard = KeyboardType.Ascii, hint = "ตัวอักษรภาษาอังกฤษและตัวเลข 3–16 ตัว", caps = KeyboardCapitalization.Characters,
            )
            Segments(listOf("baht" to "ลดเป็นบาท", "percent" to "ลดเป็น %"), d.kind) { d.kind = it }
            Field(if (d.kind == "baht") "ลด (บาท)" else "ลด (%)", d.value, { d.value = it }, keyboard = KeyboardType.Decimal)
            if (d.kind == "percent") Field("ลดสูงสุด (บาท)", d.maxDiscount, { d.maxDiscount = it }, placeholder = "ไม่จำกัด", keyboard = KeyboardType.Decimal)
            Field("ซื้อขั้นต่ำ (บาท)", d.minOrder, { d.minOrder = it }, placeholder = "0", keyboard = KeyboardType.Decimal)
            Field("จำนวนสิทธิ์ทั้งหมด", d.total, { d.total = it }, placeholder = "ไม่จำกัด", keyboard = KeyboardType.Number)
        }
        Card(gap = 12.dp) {
            T("1 คนใช้ได้", KType.subheadline.medium())
            Segments(listOf(1 to "1 ครั้ง", 2 to "2 ครั้ง", 0 to "ไม่จำกัด"), d.perUser) { d.perUser = it }
            T("ใครใช้ได้", KType.subheadline.medium())
            Segments(listOf("all" to "ทุกคน", "new" to "ลูกค้าใหม่ของร้าน"), d.audience) { d.audience = it }
            DayPicker("เริ่ม", d.starts) { d.starts = it; if (d.ends < it) d.ends = it }
            SwitchRow("มีวันหมดเขต", d.hasEnd) { d.hasEnd = it }
            if (d.hasEnd) DayPicker("ถึงวันที่", d.ends, d.starts) { d.ends = it }
            SwitchRow("แสดงโค้ดในหน้าร้าน", d.show, "ให้ลูกค้าเห็นและกดใช้ได้") { d.show = it }
        }
        if (d.value.isNotEmpty()) Summary(
            d.code.ifEmpty { "โค้ดนี้" }, d.sentence,
            listOf(if (d.audience == "new") "ลูกค้าใหม่ของร้าน" else "ทุกคน", if (d.perUser == 0) "ใช้ซ้ำได้ไม่จำกัด" else "คนละ ${d.perUser} ครั้ง", if (d.hasEnd) "ถึง ${BKK.day(dayEnd(d.ends))}" else "ไม่มีวันหมด").joinToString(" · "),
        )
        d.warning?.let { NoteBox(it, Tone.Warn) }
    }
}
