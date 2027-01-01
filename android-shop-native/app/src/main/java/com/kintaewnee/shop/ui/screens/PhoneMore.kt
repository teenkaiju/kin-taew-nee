package com.kintaewnee.shop.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.DirectionsBike
import androidx.compose.material.icons.automirrored.filled.HelpOutline
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.automirrored.filled.Undo
import androidx.compose.material.icons.automirrored.filled.VolumeUp
import androidx.compose.material.icons.filled.AccountBalance
import androidx.compose.material.icons.filled.AttachFile
import androidx.compose.material.icons.filled.BarChart
import androidx.compose.material.icons.filled.Block
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.Campaign
import androidx.compose.material.icons.filled.ChatBubbleOutline
import androidx.compose.material.icons.filled.ConfirmationNumber
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.Group
import androidx.compose.material.icons.filled.LightMode
import androidx.compose.material.icons.filled.PersonOutline
import androidx.compose.material.icons.filled.PersonRemove
import androidx.compose.material.icons.filled.PlayCircleOutline
import androidx.compose.material.icons.filled.QrCode2
import androidx.compose.material.icons.filled.ReportProblem
import androidx.compose.material.icons.filled.Restaurant
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material.icons.filled.Sell
import androidx.compose.material.icons.filled.ShoppingBag
import androidx.compose.material.icons.filled.StarBorder
import androidx.compose.material.icons.filled.Storefront
import androidx.compose.material.icons.filled.Tune
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.kintaewnee.shop.App
import com.kintaewnee.shop.BuildConfig
import com.kintaewnee.shop.api.Api
import com.kintaewnee.shop.api.MyShop
import com.kintaewnee.shop.api.RefundsResponse
import com.kintaewnee.shop.api.ReportResponse
import com.kintaewnee.shop.api.ReviewsResponse
import com.kintaewnee.shop.api.Role as Kind
import com.kintaewnee.shop.launchApp
import com.kintaewnee.shop.store.Chime
import com.kintaewnee.shop.store.Feedback
import com.kintaewnee.shop.store.ImageEncoder
import com.kintaewnee.shop.store.Toast
import com.kintaewnee.shop.ui.BKK
import com.kintaewnee.shop.ui.Labels
import com.kintaewnee.shop.ui.Route
import com.kintaewnee.shop.ui.ShopSection
import com.kintaewnee.shop.ui.baht
import com.kintaewnee.shop.ui.components.Act
import com.kintaewnee.shop.ui.components.ActButton
import com.kintaewnee.shop.ui.components.ActFrame
import com.kintaewnee.shop.ui.components.Ask
import com.kintaewnee.shop.ui.components.AskDialog
import com.kintaewnee.shop.ui.components.CopyButton
import com.kintaewnee.shop.ui.components.Dim
import com.kintaewnee.shop.ui.components.ErrorBanner
import com.kintaewnee.shop.ui.components.Flow
import com.kintaewnee.shop.ui.components.Ic
import com.kintaewnee.shop.ui.components.Initial
import com.kintaewnee.shop.ui.components.Line
import com.kintaewnee.shop.ui.components.LoadingOrError
import com.kintaewnee.shop.ui.components.Look
import com.kintaewnee.shop.ui.components.NoteBox
import com.kintaewnee.shop.ui.components.Num
import com.kintaewnee.shop.ui.components.PhoneButton
import com.kintaewnee.shop.ui.components.PhoneCard
import com.kintaewnee.shop.ui.components.PhoneGroup
import com.kintaewnee.shop.ui.components.PhoneHead
import com.kintaewnee.shop.ui.components.PhoneLine
import com.kintaewnee.shop.ui.components.PhonePage
import com.kintaewnee.shop.ui.components.PhoneRoot
import com.kintaewnee.shop.ui.components.PhoneRow
import com.kintaewnee.shop.ui.components.PhoneScroll
import com.kintaewnee.shop.ui.components.PhoneSegs
import com.kintaewnee.shop.ui.components.PhoneSwitch
import com.kintaewnee.shop.ui.components.Pill
import com.kintaewnee.shop.ui.components.PintoEmpty
import com.kintaewnee.shop.ui.components.PlainInput
import com.kintaewnee.shop.ui.components.Stars
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.Tone
import com.kintaewnee.shop.ui.components.box
import com.kintaewnee.shop.ui.components.colors
import com.kintaewnee.shop.ui.components.rememberLoader
import com.kintaewnee.shop.ui.components.rememberPhotoPicker
import com.kintaewnee.shop.ui.dayShort
import com.kintaewnee.shop.ui.hhmm
import com.kintaewnee.shop.ui.nowSec
import com.kintaewnee.shop.ui.num
import com.kintaewnee.shop.ui.short
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.W5
import com.kintaewnee.shop.ui.theme.W6
import com.kintaewnee.shop.ui.theme.W7
import com.kintaewnee.shop.ui.theme.b
import java.util.Locale
import kotlin.math.abs
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay

// เพิ่มเติม บัญชี ตั้งค่า รายงาน คืนเงิน รีวิว บนมือถือ · คู่กับ ios-shop/.../PhoneMore.swift
// แบบ: MS-More MS-Setup MS-Report MS-Refund MS-Reviews SR-JobsMe

@Composable
fun PhoneMore() {
    val store = App.store
    val session = App.session
    val desk = remember { MoreDesk() }
    val now = rememberNow()
    val load: suspend () -> Unit = { session.refreshUnread(); store.loadBadges(); desk.load() }
    LaunchedEffect(store.refundsPending) { load() }
    val row: @Composable (Route, ImageVector, String, String?, Boolean) -> Unit = { route, icon, title, value, hot -> PhoneRow(title, icon, value = value, hot = hot, chevron = value == null) { App.router.push(route) } }
    PhoneRoot("เพิ่มเติม") {
        PhoneScroll(load, Modifier.weight(1f)) {
            if (desk.refunds.isNotEmpty() || desk.problems.isNotEmpty()) Duty(desk, now)
            PhoneGroup {
                row(Route.Report, Icons.Filled.BarChart, "รายงานยอดขาย", store.stats?.let { baht(it.salesToday ?: 0) }, false)
                PhoneLine()
                row(Route.Promos, Icons.Filled.Sell, "ส่งเสริมการขาย", desk.promos?.let { "ใช้อยู่ $it" }, false)
                PhoneLine()
                row(Route.Codes, Icons.Filled.ConfirmationNumber, "โค้ดส่วนลด", desk.codes?.let { "ใช้อยู่ $it" }, false)
                PhoneLine()
                row(Route.Tokens, Icons.Filled.Campaign, "Token และโฆษณา", desk.tokens?.let { "เหลือ ${num(it)}" }, false)
                PhoneLine()
                row(Route.Payback, Icons.Filled.AccountBalance, "ยอดโอนคืนจากแอป", "รอบ 11:00", false)
            }
            PhoneGroup {
                row(Route.Reviews, Icons.Filled.StarBorder, "รีวิว", desk.rating?.let { String.format(Locale.US, "%.1f", it) }, false)
                PhoneLine()
                row(Route.Staff, Icons.Filled.Group, "พนักงาน", desk.staff?.let { "$it คน" }, false)
                PhoneLine()
                row(Route.Settings, Icons.Filled.Tune, "ตั้งค่าร้าน", null, false)
                PhoneLine()
                row(Route.Holidays, Icons.Filled.CalendarMonth, "วันหยุดร้าน", null, false)
                PhoneLine()
                row(Route.Tables, Icons.Filled.QrCode2, "พิมพ์ QR โต๊ะ", null, false)
            }
            PhoneGroup {
                row(Route.Refunds, Icons.AutoMirrored.Filled.Undo, "คืนเงินลูกค้าทั้งหมด", null, false)
                PhoneLine()
                row(Route.Problems, Icons.Filled.ReportProblem, "ลูกค้าแจ้งปัญหา", null, false)
                PhoneLine()
                row(Route.Blocked, Icons.Filled.Block, "ลูกค้าที่บล็อก", null, false)
                PhoneLine()
                row(Route.Support, Icons.AutoMirrored.Filled.HelpOutline, "แชทกับแอดมิน", if (store.supportUnread > 0) "${store.supportUnread} ใหม่" else null, store.supportUnread > 0)
                PhoneLine()
                row(Route.Account, Icons.Filled.PersonOutline, "บัญชี เสียง และหน้าจอ", null, false)
            }
        }
    }
}

/** เรื่องที่มีกำหนดเวลา ขึ้นก่อนทุกอย่าง */
@Composable
private fun Duty(desk: MoreDesk, now: Long) = Column(Modifier.fillMaxWidth().box(K.colors.shop, 20.dp).padding(horizontal = 16.dp)) {
    val split: @Composable () -> Unit = { Box(Modifier.fillMaxWidth().height(1.dp).background(Color.White.copy(alpha = 0.14f))) }
    desk.refunds.forEachIndexed { i, r ->
        if (i > 0) split()
        DutyRow(Icons.AutoMirrored.Filled.Undo, "โอนคืน ${baht(r.amount)} #${r.code}", if (r.deadlineAt == null) "" else "เหลือเวลา ${timeLeft(r.deadlineAt, now)}") { App.router.push(Route.Refund(r.id)) }
    }
    desk.problems.firstOrNull()?.let { p ->
        if (desk.refunds.isNotEmpty()) split()
        DutyRow(Icons.Filled.ReportProblem, if (desk.problems.size == 1) "ลูกค้าแจ้งปัญหา #${p.code}" else "ลูกค้าแจ้งปัญหา ${desk.problems.size} เรื่อง", "ตอบใน ${timeLeft(p.createdAt + 86400, now)} ก่อนทีมงานรับเรื่อง") { App.router.push(Route.Problems) }
    }
}

@Composable
private fun DutyRow(icon: ImageVector, title: String, sub: String, onClick: () -> Unit) = Row(Modifier.fillMaxWidth().heightIn(min = 66.dp).tap(scale = 0.99f, onClick = onClick), Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
    Ic(icon, 23.dp, Color.White)
    Column(Modifier.weight(1f)) {
        T(title, b(16, W7), Color.White)
        if (sub.isNotEmpty()) T(sub, b(14), Color.White.copy(alpha = 0.85f))
    }
    Ic(Icons.AutoMirrored.Filled.KeyboardArrowRight, 20.dp, Color.White.copy(alpha = 0.7f))
}

// ---------- บัญชี (พนักงาน = แท็บบัญชี · เจ้าของ = แถวในเพิ่มเติม) ----------

@Composable
fun PhoneMe(root: Boolean = false) {
    if (root) PhoneRoot("บัญชี") { PhoneScroll({ App.session.refreshUnread() }, Modifier.weight(1f)) { Me() } }
    else PhonePage("บัญชีและเสียง", refresh = { App.session.refreshUnread() }) { Me() }
}

@Composable
private fun Me() {
    val session = App.session
    val store = App.store
    var ask by remember { mutableStateOf<Ask?>(null) }
    val name = personName()
    PhoneCard {
        Row(Modifier.semantics(mergeDescendants = true) {}, Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
            Initial(name, 56.dp)
            Column {
                T(name, b(20, W7))
                T("${store.role.title} ${store.shop?.name.orEmpty()}", b(14), K.colors.muted)
                session.user?.email?.let { T(it, b(13), K.colors.muted, maxLines = 1) }
            }
        }
    }
    if (!store.isOwner && store.role != Kind.Delivery) DutyCard()
    PhoneHead("แอป")
    PhoneGroup {
        PhoneSwitch(
            "เสียงเตือน", Feedback.sound, Icons.AutoMirrored.Filled.VolumeUp,
            if (store.role == Kind.Delivery) "งานใหม่ แชทใหม่ และเสียงสั้นตอนกดปุ่ม ต้องเปิดแอปอยู่" else "ออเดอร์ใหม่ ออเดอร์รอนาน แชทใหม่ และเสียงสั้นตอนกดปุ่ม ต้องเปิดแอปอยู่",
        ) { Feedback.updateSound(it) }
        PhoneLine()
        PhoneRow("ลองฟังเสียง", Icons.Filled.PlayCircleOutline, chevron = false) { Chime.play(Chime.Name.NewOrder, force = true) }
        PhoneLine()
        PhoneSwitch("ไม่ให้หน้าจอดับ", Feedback.awake, Icons.Filled.LightMode, "ตอนเปิดหน้าออเดอร์ค้างไว้") { Feedback.updateAwake(it) }
    }
    PhoneGroup {
        if (!store.isOwner) {
            PhoneRow("ออกจากร้านนี้", Icons.Filled.PersonRemove, chevron = false) {
                ask = Ask("ออกจากร้าน ${store.shop?.name.orEmpty()}?", "ต้องขอรหัสเชิญใหม่จากเจ้าของร้านถ้าจะกลับมา", "ออกจากร้าน", cancel = "อยู่ต่อ") {
                    launchApp {
                        Api.run("POST", "/staff/leave")
                        store.reset()
                        session.reload()
                        store.load()
                    }
                }
            }
            PhoneLine()
        }
        PhoneRow("ออกจากระบบ", Icons.AutoMirrored.Filled.Logout, chevron = false) {
            ask = Ask("ออกจากระบบ?", "ออเดอร์ใหม่จะไม่เตือนในเครื่องนี้จนกว่าจะเข้าใหม่", "ออกจากระบบ") { launchApp { session.logout() } }
        }
        PhoneLine()
        PhoneRow("ลบบัญชี", Icons.Filled.DeleteOutline) { App.router.push(Route.DeleteAccount) }
    }
    Column(Modifier.padding(horizontal = 4.dp), Arrangement.spacedBy(8.dp)) {
        TermsLinks()
        T("เวอร์ชัน ${BuildConfig.VERSION_NAME}", b(12), K.colors.muted)
    }
    AskDialog(ask) { ask = null }
}

// ---------- ตั้งค่าร้าน ----------

/** เรื่องที่เปลี่ยนบ่อยเป็นสวิตช์ ที่เหลือเปิดหน้าตั้งค่าทีละส่วน */
@Composable
fun PhoneSetup() = PhonePage("ตั้งค่าร้าน", refresh = { App.store.load() }) {
    val store = App.store
    val s = store.shop ?: return@PhonePage
    val now = rememberNow()
    var saving by remember { mutableStateOf(false) }
    val save: (suspend () -> Unit) -> Unit = { work ->
        saving = true
        launchApp(onError = { saving = false; Toast.show(it) }) {
            work()
            saving = false
        }
    }
    // หลังบ้านมีแต่คำสั่งกลับปกติทั้งสองอย่างพร้อมกัน: ปิดอย่างเดียวแล้วตั้งอีกอย่างคืน
    val busy: (Map<String, Any?>, Map<String, Any?>?) -> Unit = { body, keep -> save { store.busy(body); if (keep != null) store.busy(keep) } }
    val clear = mapOf("action" to "clear")
    val extra = s.extraMinutes(now)
    val paused = s.deliveryPaused(now)
    val fee = s.deliveryConfig?.feeTiers?.firstOrNull()?.let { "ใน ${short(it.upToKm)} กม. ค่าส่ง ${baht(it.fee)}" }
    PhoneHead("ตอนนี้")
    PhoneGroup {
        PhoneSwitch(
            if (extra > 0) "ร้านยุ่ง บวกเวลา $extra นาที" else "ร้านยุ่ง บวกเวลา 10 นาที", extra > 0, Icons.Filled.Schedule,
            if (extra > 0) "ถึง ${BKK.time(s.busyUntil ?: now)}" else "ลูกค้าเห็นเวลารอนานขึ้น 1 ชม.", saving || !s.isOpen,
        ) { on ->
            if (on) busy(mapOf("action" to "extra", "minutes" to 10), null)
            else busy(clear, if (paused) mapOf("action" to "pause_delivery", "minutes" to if (((s.deliveryPauseUntil ?: now) - now) / 60 > 15) 30 else 15) else null)
        }
        if (s.acceptDelivery) {
            PhoneLine()
            PhoneSwitch(if (paused) "พักส่งอยู่" else "พักส่ง 15 นาที", paused, Icons.AutoMirrored.Filled.DirectionsBike, if (paused) "ถึง ${BKK.time(s.deliveryPauseUntil ?: now)}" else "รับที่ร้านและกินที่ร้านยังได้", saving || !s.isOpen) { on ->
                if (on) busy(mapOf("action" to "pause_delivery", "minutes" to 15), null) else busy(clear, if (extra > 0) mapOf("action" to "extra", "minutes" to extra) else null)
            }
        }
    }
    PhoneHead("วิธีรับ")
    PhoneGroup {
        val method: @Composable (String, ImageVector, String, String?, Boolean) -> Unit = { key, icon, title, sub, isOn ->
            PhoneSwitch(title, isOn, icon, sub, saving) { on ->
                if (!on && listOf(s.acceptPickup, s.acceptDelivery, s.acceptDinein).count { it } == 1) Toast.show("ต้องเปิดวิธีรับอย่างน้อย 1 แบบ")
                else save { store.patch(mapOf(key to on)); Feedback.success() }
            }
        }
        method("accept_pickup", Icons.Filled.ShoppingBag, "รับที่ร้าน", null, s.acceptPickup)
        PhoneLine()
        method("accept_delivery", Icons.AutoMirrored.Filled.DirectionsBike, "ร้านส่ง", fee, s.acceptDelivery)
        PhoneLine()
        method("accept_dinein", Icons.Filled.Restaurant, "กินที่ร้าน", null, s.acceptDinein)
    }
    PhoneHead("ร้าน")
    PhoneGroup {
        val form: @Composable (ImageVector, ShopSection, String) -> Unit = { icon, section, sub -> PhoneRow(section.title, icon, sub.ifEmpty { "ยังไม่ได้ตั้ง" }) { App.router.push(Route.ShopForm(section)) } }
        form(Icons.Filled.Storefront, ShopSection.Info, "ชื่อ รูป เบอร์ ตำแหน่ง")
        PhoneLine()
        form(Icons.Filled.CalendarMonth, ShopSection.Hours, openHours(s))
        PhoneLine()
        form(Icons.AutoMirrored.Filled.DirectionsBike, ShopSection.Methods, fee ?: "ยังไม่ได้ตั้งค่าส่ง")
        PhoneLine()
        form(Icons.Filled.AccountBalance, ShopSection.Pay, listOfNotNull(s.promptpayId?.ifEmpty { null }?.let { "ลงท้าย ${it.takeLast(4)}" }, s.promptpayName?.ifEmpty { null }).joinToString(" "))
        PhoneLine()
        PhoneSwitch("เสียงออเดอร์ใหม่", Feedback.sound, Icons.AutoMirrored.Filled.VolumeUp, "ตอนเปิดแอปอยู่ ดังซ้ำจนกดรับหรือดูทีหลัง") { Feedback.updateSound(it) }
    }
}

private fun openHours(s: MyShop): String {
    val h = s.hours?.takeIf { it.auto } ?: return "เปิดปิดเอง"
    val days = h.days.map { d -> d.filter { it.size == 2 }.joinToString(", ") { "${hhmm(it[0])} ถึง ${hhmm(it[1] % 1440)}" } }
    val first = days.firstOrNull().orEmpty()
    if (first.isNotEmpty() && days.all { it == first }) return "ทุกวัน $first"
    return "วันนี้ " + days.getOrNull(BKK.clock(nowSec()).first).orEmpty().ifEmpty { "หยุด" }
}

// ---------- รายงาน ----------

private class DaySum(val id: String, val orders: Int, val revenue: Int)

private fun dayLabel(d: String): String = BKK.sec(if (d.length == 7) "$d-01" else d)?.let { BKK.text(it, if (d.length == 7) "MMM yyyy" else "d MMM") } ?: d

@Composable
fun PhoneReport() {
    val report = rememberLoader<ReportResponse>("/shop/report")
    var period by rememberSaveable { mutableStateOf("today") }
    var list by rememberSaveable { mutableStateOf("day") }
    PhonePage("รายงานยอดขาย", refresh = { report.load() }) {
        val r = report.data ?: return@PhonePage LoadingOrError(report.error) { report.load() }
        val hit = r.days.associateBy { it.d }
        val all = (29 downTo 0).map { i -> BKK.addDays(r.today, -i).let { d -> DaySum(d, hit[d]?.orders ?: 0, hit[d]?.revenue ?: 0) } }
        val week = all.takeLast(7)
        val month = r.months.firstOrNull { it.m == r.month }
        val picked = if (period == "today") all.takeLast(1) else week
        val revenue = if (period == "month") month?.revenue ?: 0 else picked.sumOf { it.revenue }
        val orders = if (period == "month") month?.orders ?: 0 else picked.sumOf { it.orders }
        PhoneSegs(listOf("today" to "วันนี้", "week" to "7 วัน", "month" to "เดือนนี้"), period) { period = it }
        PhoneCard(spacing = 0.dp) {
            T(if (period == "today") "ยอดขายวันนี้" else if (period == "week") "ยอดขาย 7 วัน" else "ยอดขายเดือนนี้", b(14), K.colors.muted)
            Row(verticalAlignment = Alignment.CenterVertically) {
                Num(baht(revenue), b(38, W7), modifier = Modifier.weight(1f))
                val before = all[all.size - 2].revenue
                val today = all.last().revenue
                if (period == "today" && before > 0 && today != before) Pill("${if (today > before) "มากกว่า" else "น้อยกว่า"}เมื่อวาน ${Math.round(abs(today - before) * 100.0 / before)}%", if (today > before) Tone.Ok else Tone.Gray)
            }
            if (period == "today" && r.hoursToday != null) {
                if (r.hours.isEmpty()) T("วันนี้ยังไม่มีออเดอร์สำเร็จ", b(15), K.colors.muted, Modifier.padding(top = 14.dp))
                else {
                    HourBars(r.hours, Modifier.padding(top = 14.dp))
                    T("ยอดรายชั่วโมง นับเฉพาะออเดอร์สำเร็จ", b(13), K.colors.muted, Modifier.padding(top = 8.dp))
                }
            } else {
                Bars(week, r.today)
                T("ยอดรายวัน 7 วันล่าสุด นับเฉพาะออเดอร์สำเร็จ", b(13), K.colors.muted, Modifier.padding(top = 8.dp))
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Sum("ออเดอร์", num(orders), Modifier.weight(1f))
            Sum("เฉลี่ยต่อใบ", if (orders > 0) baht(Math.round(revenue / 100.0 / orders).toInt() * 100) else "–", Modifier.weight(1f))
            if (period == "today" && r.rejectedToday != null) Sum("ยกเลิก", num(r.rejectedToday), Modifier.weight(1f))
            else Sum("ยกเลิกเดือนนี้", num(r.rejectedThisMonth), Modifier.weight(1f))
        }
        PhoneCard {
            val today = if (period == "today") r.topToday else null
            val top = today ?: r.topItems
            T(if (today != null) "ขายดีวันนี้" else "ขายดีเดือนนี้", b(16, W7))
            if (top.isEmpty()) T(if (today != null) "วันนี้ยังไม่มีออเดอร์สำเร็จ" else "ยังไม่มีข้อมูล", b(15), K.colors.muted)
            top.forEachIndexed { i, t ->
                Row(Modifier.fillMaxWidth().semantics(mergeDescendants = true) {}, Arrangement.spacedBy(12.dp)) {
                    T("${i + 1}", b(15), K.colors.muted, Modifier.widthIn(min = 14.dp))
                    T(t.name, b(15, W5), modifier = Modifier.weight(1f))
                    T("${num(t.qty)} จาน", b(15, W7), maxLines = 1)
                }
            }
        }
        if (r.methods.isNotEmpty()) PhoneCard {
            T("วิธีรับเดือนนี้", b(16, W7))
            r.methods.forEach { SumLine(Labels.method(it.method), "${num(it.orders)} ออเดอร์") }
        }
        PhoneCard {
            T(if (list == "day") "30 วันล่าสุด" else "รายเดือน", b(16, W7))
            PhoneSegs(listOf("day" to "รายวัน", "month" to "รายเดือน"), list) { list = it }
            val rows = (if (list == "day") all else r.months.map { DaySum(it.m, it.orders, it.revenue) }.sortedBy { it.id }).reversed().filter { it.orders > 0 }
            if (rows.isEmpty()) T("ยังไม่มีออเดอร์สำเร็จ", b(15), K.colors.muted)
            rows.forEach { SumLine(dayLabel(it.id), "${num(it.orders)} ออเดอร์ ${baht(it.revenue)}") }
        }
    }
}

@Composable
private fun Bars(week: List<DaySum>, today: String) {
    val top = maxOf(1, week.maxOf { it.revenue })
    Row(Modifier.padding(top = 14.dp).fillMaxWidth().height(150.dp), Arrangement.spacedBy(7.dp), Alignment.Bottom) {
        week.forEach { d ->
            val on = d.id == today
            Column(Modifier.weight(1f).clearAndSetSemantics { contentDescription = "${dayLabel(d.id)} ${baht(d.revenue)} ${d.orders} ออเดอร์" }, Arrangement.spacedBy(4.dp), Alignment.CenterHorizontally) {
                T(if (d.revenue > 0) num(d.revenue / 100) else " ", b(12, W7), if (on) K.colors.ink else K.colors.muted, maxLines = 1)
                Box(Modifier.fillMaxWidth().height(maxOf(4.dp, 104.dp * (d.revenue.toFloat() / top))).background(if (on) K.colors.brand else Color(0xFFF2C9B5), RoundedCornerShape(6.dp, 6.dp, 3.dp, 3.dp)))
                T(BKK.sec(d.id)?.let { dayShort[BKK.clock(it).first] }.orEmpty(), b(12), K.colors.muted)
            }
        }
    }
}

/** ยอดวันนี้รายชั่วโมง: เน้นชั่วโมงที่ขายได้มากสุดพร้อมตัวเลข */
@Composable
fun HourBars(hours: List<ReportResponse.Hour>, modifier: Modifier = Modifier) {
    val top = hours.maxOf { it.revenue }
    Row(modifier.fillMaxWidth().height(150.dp), Arrangement.spacedBy(if (hours.size > 9) 4.dp else 7.dp), Alignment.Bottom) {
        hours.forEach { h ->
            val best = h.revenue == top && top > 0
            Column(Modifier.weight(1f).clearAndSetSemantics { contentDescription = "${h.h} นาฬิกา ${baht(h.revenue)} ${h.orders} ออเดอร์" }, Arrangement.spacedBy(4.dp), Alignment.CenterHorizontally) {
                // ตัวเลขกว้างกว่าแท่งได้เมื่อมีหลายชั่วโมง
                T(if (best) num(h.revenue / 100) else " ", b(12, W7), modifier = Modifier.wrapContentWidth(unbounded = true), maxLines = 1)
                Box(Modifier.fillMaxWidth().height(maxOf(4.dp, 104.dp * (h.revenue.toFloat() / maxOf(1, top)))).background(if (best) K.colors.brand else Color(0xFFF2C9B5), RoundedCornerShape(6.dp, 6.dp, 3.dp, 3.dp)))
                T("${h.h}", b(if (hours.size > 14) 10 else 12), K.colors.muted, maxLines = 1)
            }
        }
    }
}

@Composable
private fun Sum(k: String, v: String, modifier: Modifier) = Column(modifier.box(K.colors.surface, 18.dp).semantics(mergeDescendants = true) {}.padding(horizontal = 12.dp, vertical = 12.dp)) {
    T(k, b(13), K.colors.muted, maxLines = 1)
    Num(v, b(21, W7))
}

@Composable
private fun SumLine(k: String, v: String) = Row(Modifier.fillMaxWidth().semantics(mergeDescendants = true) {}, Arrangement.spacedBy(8.dp)) {
    T(k, b(15, W5), modifier = Modifier.weight(1f))
    T(v, b(15, W6), align = TextAlign.End)
}

// ---------- คืนเงิน ----------

@Composable
fun PhoneRefund(id: String) {
    val refunds = rememberLoader<RefundsResponse>("/shop/refunds")
    val store = App.store
    val now = rememberNow()
    var step by remember { mutableStateOf(Act.Idle) }
    var full by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { if (store.orders == null) store.loadOrders() }
    val r = refunds.data?.refunds?.firstOrNull { it.id == id }
    val o = r?.let { x -> store.orders?.firstOrNull { it.id == x.orderId } }
    val who = o?.customer ?: "ลูกค้า"
    val pick = rememberPhotoPicker { uri ->
        step = Act.Busy
        launchApp(onError = {
            step = Act.Idle
            Feedback.error()
            Chime.play(Chime.Name.Error)
            Toast.show(it)
        }) {
            Api.upload("/shop/refunds/$id/slip", ImageEncoder.slip(App.context, uri))
            Feedback.success()
            step = Act.Done
            delay(600)
            Toast.show("ส่งสลิปแล้ว รอลูกค้ายืนยัน", good = true)
            refunds.load()
            store.loadBadges()
            step = Act.Idle
        }
    }
    PhonePage(
        "คืนเงิน", r?.let { "#${it.code} ${o?.customer.orEmpty()}".trim() }, { refunds.load() },
        foot = if (r?.status != "awaiting_transfer") null else ({ ActFrame("แนบสลิปโอนคืน", step, icon = Icons.Filled.AttachFile, height = 54.dp, size = 17, radius = 27.dp, onClick = pick) }),
    ) {
        if (r == null) return@PhonePage if (refunds.data != null) PintoEmpty("รายการนี้จบแล้ว") else LoadingOrError(refunds.error) { refunds.load() }
        PhoneCard(spacing = 12.dp) {
            Row(verticalAlignment = Alignment.Bottom) {
                Column(Modifier.weight(1f)) {
                    T("โอนคืนให้$who", b(15), K.colors.muted)
                    T(baht(r.amount), b(44, W7), maxLines = 1)
                }
                if (r.status == "awaiting_transfer" && r.deadlineAt != null) Column(Modifier.padding(bottom = 10.dp).semantics(mergeDescendants = true) {}, horizontalAlignment = Alignment.End) {
                    T("เหลือเวลา", b(14), K.colors.muted)
                    T(timeLeft(r.deadlineAt, now), b(18, W7), K.colors.brandDark)
                }
            }
            if (r.accountNo != null && r.status == "awaiting_transfer") {
                PhoneLine()
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Row(Modifier.weight(1f).tap(scale = 0.99f, label = if (full) "ซ่อนเลข" else "ดูเลขเต็ม") { full = !full }, Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
                        Ic(Icons.Filled.AccountBalance, 23.dp, K.colors.ink)
                        Column {
                            T((if (r.channel == "bank") "บัญชี ${r.bank.orEmpty()} " else "พร้อมเพย์ ") + if (full) r.accountNo else "ลงท้าย ${r.accountNo.takeLast(4)}", b(16, W7))
                            T(r.accountName.orEmpty(), b(14), K.colors.muted)
                        }
                    }
                    CopyButton(r.accountNo, dark = false)
                }
            }
        }
        when (r.status) {
            "awaiting_transfer" -> T("โอนในแอปธนาคารก่อน แล้วแนบสลิปที่ปุ่มล่าง ระบบลบเลขบัญชีเมื่อลูกค้ายืนยัน", b(14), K.colors.muted, Modifier.padding(horizontal = 4.dp))
            "awaiting_info" -> NoteBox("รอลูกค้าส่งบัญชีรับเงินคืน ได้แล้วจะขึ้นให้โอนที่นี่", Tone.Warn)
            "sent" -> NoteBox("ส่งสลิปแล้ว รอลูกค้ายืนยันว่าได้รับเงิน", Tone.Warn)
            "done" -> NoteBox("คืนเงินแล้ว ลูกค้ายืนยันแล้ว", Tone.Ok)
            else -> {
                NoteBox("ลูกค้าแจ้งว่ายังไม่ได้รับเงิน แอดมินกำลังตรวจ", Tone.Bad)
                DisputeCard(r)
            }
        }
        // ที่เกิดขึ้น: ใส่เวลาเฉพาะที่ระบบเก็บไว้
        PhoneCard(spacing = 14.dp) {
            if (o != null) Event("${who}สั่งและจ่ายแล้ว", BKK.time(o.paidAt ?: o.slipUploadedAt ?: o.createdAt))
            Event("ร้านยกเลิก" + (r.reason?.ifEmpty { null }?.let { " $it" } ?: ""), if (o?.status == "rejected") o.updatedAt?.let { BKK.time(it) }.orEmpty() else "")
            when (r.status) {
                "awaiting_info" -> Event("รอ${who}ส่งบัญชี", "ตอนนี้", true)
                "awaiting_transfer" -> {
                    Event("${who}ส่งบัญชีรับเงินคืน")
                    Event("รอร้านโอนคืน", "ตอนนี้", true)
                }
                "sent" -> {
                    Event("ร้านโอนคืนแล้ว")
                    Event("รอ${who}ยืนยัน", "ตอนนี้", true)
                }
                "done" -> {
                    Event("ร้านโอนคืนแล้ว")
                    Event("${who}ได้รับเงินแล้ว")
                }
                else -> Event("แอดมินกำลังตรวจ", "ตอนนี้", true)
            }
        }
        PhoneButton("แชทกับลูกค้า", look = Look.Line, icon = Icons.Filled.ChatBubbleOutline, height = 50.dp, size = 15, radius = 25.dp) { App.router.openChat(r.orderId) }
        ErrorBanner(refunds.error)
    }
}

@Composable
private fun Event(text: String, at: String = "", now: Boolean = false) = Row(Modifier.fillMaxWidth().semantics(mergeDescendants = true) {}, Arrangement.spacedBy(10.dp), Alignment.CenterVertically) {
    Box(Modifier.size(12.dp).background(if (now) K.colors.brand else Dim, CircleShape))
    T(text, b(15, if (now) W7 else W5), modifier = Modifier.weight(1f))
    T(at, b(14), K.colors.muted)
}

// ---------- รีวิว ----------

/** ป้ายที่ลูกค้าแตะตอนรีวิว */
@Composable
fun ReviewTags(tags: List<String>) {
    if (tags.isNotEmpty()) Flow(6.dp) { tags.forEach { Pill(it) } }
}

@Composable
fun PhoneReviews() {
    val list = rememberLoader<ReviewsResponse>("/shop/reviews")
    var writing by rememberSaveable { mutableStateOf<String?>(null) }
    val draft = remember { mutableStateMapOf<String, String>() }
    PhonePage("รีวิว", refresh = { list.load() }) {
        val d = list.data ?: return@PhonePage LoadingOrError(list.error) { list.load() }
        val left = d.reviews.count { it.reply.isNullOrEmpty() }
        if (d.rating != null) PhoneCard {
            Row(Modifier.semantics(mergeDescendants = true) {}, Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
                T(String.format(Locale.US, "%.1f", d.rating), b(44, W7))
                Column {
                    T("${d.ratingCount ?: 0} รีวิว", b(15, W5))
                    if (left > 0) T("รอร้านตอบ $left", b(14, W7), K.colors.brandDark)
                }
            }
        }
        ErrorBanner(list.error)
        if (d.reviews.isEmpty()) PintoEmpty("ยังไม่มีรีวิว", "ลูกค้ารีวิวได้หลังได้รับอาหาร")
        d.reviews.forEach { r ->
            key(r.orderId) {
                PhoneCard {
                    Row {
                        Column(Modifier.weight(1f), Arrangement.spacedBy(2.dp)) {
                            T(r.name ?: "ลูกค้า", b(16, W7))
                            Stars(r.rating.toDouble(), 17.dp)
                        }
                        T(if (BKK.isToday(r.createdAt)) "วันนี้" else BKK.relative(r.createdAt), b(14), K.colors.muted)
                    }
                    ReviewTags(r.tagLabels)
                    if (!r.body.isNullOrEmpty()) T(r.body, b(15))
                    if (!r.reply.isNullOrEmpty()) Column(Modifier.fillMaxWidth().box(K.colors.bgSoft, 14.dp).padding(horizontal = 13.dp, vertical = 9.dp)) {
                        T("ร้านตอบ", b(13, W7), K.colors.brandDark)
                        T(r.reply, b(14))
                    } else if (d.canReply == false) Unit
                    else if (writing == r.orderId) {
                        val focus = remember { FocusRequester() }
                        LaunchedEffect(Unit) { focus.requestFocus() }
                        PlainInput(draft[r.orderId].orEmpty(), { draft[r.orderId] = it.take(300) }, "ตอบลูกค้า ทุกคนเห็น", Modifier.focusRequester(focus), lines = 5)
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            PhoneButton("ยกเลิก", Modifier.width(110.dp), Look.Soft, height = 44.dp, size = 15, radius = 22.dp) { writing = null }
                            ActButton("ส่งคำตอบ", Modifier.weight(1f), height = 44.dp, size = 15, radius = 22.dp, enabled = !draft[r.orderId].isNullOrBlank(), then = { list.load() }) {
                                try {
                                    Api.run("POST", "/shop/reviews/${r.orderId}/reply", mapOf("reply" to draft[r.orderId].orEmpty().trim()))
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
                        }
                    } else PhoneButton("ตอบกลับ", look = Look.Soft, height = 44.dp, size = 15, radius = 22.dp) { writing = r.orderId }
                    TeamReply(r.teamReply)
                    ReviewFlag(r.orderId, r.name ?: "ลูกค้า")
                }
            }
        }
        if (d.reviews.isNotEmpty()) T("ร้านตอบได้ 1 ครั้งต่อรีวิว ทุกคนเห็นคำตอบ", b(13), K.colors.muted, Modifier.padding(horizontal = 4.dp))
    }
}
