package com.kintaewnee.shop.ui.screens

import android.graphics.Bitmap
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kintaewnee.shop.Config
import com.kintaewnee.shop.api.Api
import com.kintaewnee.shop.api.ReferralResponse
import com.kintaewnee.shop.api.StaffResponse
import com.kintaewnee.shop.api.TokensResponse
import com.kintaewnee.shop.store.ImageEncoder
import com.kintaewnee.shop.store.Toast
import com.kintaewnee.shop.ui.BKK
import com.kintaewnee.shop.ui.components.Ask
import com.kintaewnee.shop.ui.components.AskDialog
import com.kintaewnee.shop.ui.components.Card
import com.kintaewnee.shop.ui.components.ErrorBanner
import com.kintaewnee.shop.ui.components.Hint
import com.kintaewnee.shop.ui.components.Item
import com.kintaewnee.shop.ui.components.Line
import com.kintaewnee.shop.ui.components.Loader
import com.kintaewnee.shop.ui.components.LoadingOrError
import com.kintaewnee.shop.ui.components.LocalScreen
import com.kintaewnee.shop.ui.components.NoteBox
import com.kintaewnee.shop.ui.components.Page
import com.kintaewnee.shop.ui.components.PickButton
import com.kintaewnee.shop.ui.components.Pill
import com.kintaewnee.shop.ui.components.PrimaryButton
import com.kintaewnee.shop.ui.components.SecondaryButton
import com.kintaewnee.shop.ui.components.Section
import com.kintaewnee.shop.ui.components.Segments
import com.kintaewnee.shop.ui.components.SmallNumber
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.Tone
import com.kintaewnee.shop.ui.components.colors
import com.kintaewnee.shop.ui.components.rememberCropPicker
import com.kintaewnee.shop.ui.components.rememberLoader
import com.kintaewnee.shop.ui.nowSec
import com.kintaewnee.shop.ui.num
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.KType
import com.kintaewnee.shop.ui.theme.b
import com.kintaewnee.shop.ui.theme.bold
import com.kintaewnee.shop.ui.theme.semibold
import kotlin.math.abs

/** Token และโฆษณา: ยอด ค่าแพลตฟอร์ม ชวนร้านเพื่อน โฆษณา สมุดบัญชี
 *  แอปไม่มีช่องเติม Token และไม่มีข้อความชวนไปเติมที่อื่น (เจ้าของเลือก 21 ธ.ค. 2026 · กฎร้านแอป) ห้ามเพิ่มลิงก์หรือคำว่าเติมที่เว็บในหน้านี้ */
@Composable
fun TokensPage() {
    val tokens = rememberLoader<TokensResponse>("/shop/tokens")
    val referral = rememberLoader<ReferralResponse>("/shop/referral")
    Page("Token และโฆษณา", refresh = { tokens.load(); referral.load() }) {
        val d = tokens.data ?: return@Page LoadingOrError(tokens.error) { tokens.load() }
        ErrorBanner(tokens.error)
        if (d.feeOverdue) NoteBox("ค้างค่าแพลตฟอร์มเกินกำหนด ร้านถูกซ่อนจากหน้าแรกชั่วคราว เมื่อมี Token พอ ระบบจะหักและแสดงร้านให้อัตโนมัติ", Tone.Bad)
        Card(gap = 4.dp) {
            T("Token คงเหลือ", KType.subheadline, K.colors.muted)
            T(num(d.balance), KType.largeTitle)
            Hint("คืนเป็นเงินไม่ได้ · ไม่มีวันหมดอายุ")
        }
        PlatformCard(d.platform)
        SearchAdCard(d, tokens)
        BannerAdCard(d, tokens)
        referral.data?.let { InviteShopCard(it) }
        Section("ความเคลื่อนไหว Token") {
            if (d.ledger.isEmpty()) Hint("ยังไม่มีรายการ")
            d.ledger.forEach { l ->
                Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp)) {
                    Column(Modifier.weight(1f)) {
                        T(l.note.orEmpty(), KType.subheadline)
                        Hint(if (BKK.isToday(l.createdAt)) "วันนี้ ${BKK.time(l.createdAt)}" else BKK.day(l.createdAt))
                    }
                    T((if (l.delta > 0) "+" else "−") + num(abs(l.delta)), KType.subheadline.semibold(), if (l.delta > 0) K.colors.ok else K.colors.bad)
                }
            }
        }
    }
}

@Composable
private fun PlatformCard(p: TokensResponse.Platform) = Section("ค่าแพลตฟอร์มเดือนนี้") {
    T(if (p.firstMonth) "เดือนแรก · ${num(p.estimate.fee)}฿" else "ขั้น ${p.tier} · ${num(p.estimate.fee)}฿", KType.title3)
    T("ออเดอร์สำเร็จ ${num(p.completed)}" + (p.nextAt?.let { " / ${num(it - 1)} ก่อนขึ้นขั้น ${p.tier + 1} (${num(p.nextFee ?: 0)}฿)" } ?: " (ขั้นสูงสุด)"), KType.subheadline)
    if (!p.firstMonth && p.nextAt != null && p.nextAt > 1) Progress(p.completed.toFloat() / (p.nextAt - 1))
    Hint("หักจาก Token วันที่ 1 ของเดือนถัดไป ถ้า Token ไม่พอมีเวลา 7 วัน")
    p.history.forEach { f ->
        Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
            T("${BKK.sec("${f.month}-01")?.let { BKK.text(it, "MMM") } ?: f.month} · ${num(f.fee)}฿", KType.subheadline)
            when (f.status) {
                "paid" -> Pill("หักแล้ว", Tone.Ok)
                "unpaid" -> Pill("รอหัก (Token ไม่พอ)", Tone.Warn)
                "overdue" -> Pill("เลยกำหนด", Tone.Bad)
                else -> Pill("ยกเว้น")
            }
        }
    }
}

@Composable
private fun CodeBox(title: String, code: String, sub: String) = Column(
    Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(K.colors.bgSoft).padding(12.dp), Arrangement.spacedBy(2.dp), Alignment.CenterHorizontally,
) {
    Hint(title)
    SelectionContainer { T(code, KType.title.bold().copy(fontFamily = FontFamily.Monospace, letterSpacing = 2.sp)) }
    Hint(sub)
}

/** ชวนร้านเพื่อนมาเปิด (ซ่อนเมื่อแอดมินปิดรางวัล) */
@Composable
private fun InviteShopCard(r: ReferralResponse) {
    val code = r.code ?: return
    if (r.reward <= 0) return
    val context = LocalContext.current
    Section("ชวนร้านเพื่อนมาเปิด", "ได้ ${num(r.reward)} Token เมื่อร้านที่ชวนได้รับอนุมัติและขายสำเร็จครบ ${num(r.orders)} ออเดอร์") {
        CodeBox("รหัสชวนของร้าน", code, "ร้านใหม่ใส่รหัสนี้ตอนสมัครเปิดร้าน")
        PrimaryButton("ส่งลิงก์ชวน") { context.shareText("มาเปิดร้านบนกินแถวนี้ด้วยกัน ใส่รหัสชวน $code ตอนสมัคร ${Config.SHOP_ORIGIN}/shop/register?ref=$code") }
        r.invited.forEach { i ->
            Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                T(i.name, KType.subheadline)
                if (i.paid) Pill("ได้ Token แล้ว", Tone.Ok)
                else if (i.status == "approved") Pill("ขายแล้ว ${num(minOf(i.completed, r.orders))}/${num(r.orders)}", Tone.Brand)
                else Pill("รออนุมัติ", Tone.Warn)
            }
        }
    }
}

@Composable
private fun BudgetField(text: String, minimum: Int, onChange: (String) -> Unit) {
    Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
        T("งบต่อวันสูงสุด", KType.subheadline, modifier = Modifier.weight(1f))
        SmallNumber("งบต่อวันสูงสุด", text, onChange)
        T("token", KType.subheadline)
    }
    T("งบต่อวันขั้นต่ำ ${num(minimum)} token", KType.footnote, if ((text.toIntOrNull() ?: 0) < minimum) K.colors.bad else K.colors.muted)
}

/** ขึ้นอันดับต้นในหน้าแรกและการค้นหา */
@Composable
private fun SearchAdCard(d: TokensResponse, tokens: Loader<TokensResponse>) {
    val s = d.ads.search
    val minimum = s.minDailyBudget ?: 1
    var budget by remember { mutableStateOf(s.dailyBudget.toString()) }
    val ok = (budget.toIntOrNull() ?: 0) >= minimum && !tokens.busy
    val save: (Boolean) -> Unit = { on ->
        tokens.go(done = { Toast.show(if (on) "เริ่มโฆษณาแล้ว" else "หยุดโฆษณาแล้ว") }) { Api.run("PUT", "/shop/ads/search", mapOf("active" to on, "daily_budget" to (budget.toIntOrNull() ?: 0))) }
    }
    Section(
        "ขึ้นอันดับต้นในหน้าแรกและการค้นหา",
        "มีการ์ดโฆษณาแยกด้านบนรายการร้าน (ร้านยังอยู่ตำแหน่งปกติด้วย) · หัก ${num(d.ads.orderPrice)} token ต่อออเดอร์ที่ลูกค้าสั่งจากการ์ดโฆษณาแล้วสำเร็จ · ออเดอร์ยกเลิกไม่คิด",
    ) {
        BudgetField(budget, minimum) { budget = it }
        T("วันนี้: กดการ์ด ${num(s.todayClicks)} ครั้ง · ออเดอร์จากโฆษณา ${num(s.todayOrders)} · ใช้ไป ${num(s.todaySpent)} token", KType.subheadline)
        if (s.active) {
            Pill("กำลังแสดง", Tone.Ok)
            if (budget != s.dailyBudget.toString()) PrimaryButton("บันทึกงบใหม่", enabled = ok, height = 44.dp) { save(true) }
            SecondaryButton("หยุดโฆษณา", enabled = !tokens.busy) { save(false) }
        } else PrimaryButton("เริ่มโฆษณา", enabled = ok, height = 44.dp) { save(true) }
    }
}

/** แบนเนอร์หน้าแรก 3:1 (แอดมินตรวจก่อนขึ้น) */
@Composable
private fun BannerAdCard(d: TokensResponse, tokens: Loader<TokensResponse>) {
    val b = d.ads.banner
    var budget by remember { mutableStateOf((b.mine?.dailyBudget?.takeIf { it > 0 } ?: b.minDailyBudget).toString()) }
    var ask by remember { mutableStateOf<Ask?>(null) }
    val price = "${num(b.viewTokens)} Token ต่อการแสดง ${num(b.viewCount)} ครั้ง"
    val value = budget.toIntOrNull() ?: 0
    val low = value < b.minDailyBudget
    val send: (Bitmap) -> Unit = { bmp ->
        tokens.go(done = { Toast.show("ส่งแบนเนอร์แล้ว รอแอดมินตรวจ") }) { Api.upload("/shop/ads/banner?daily_budget=$value", ImageEncoder.banner(bmp)) }
    }
    val pick = rememberCropPicker(3f, "รูปแบนเนอร์") { bmp ->
        ask = Ask("ส่งแบนเนอร์ให้แอดมินตรวจ?", "ผ่านแล้วจะหัก $price ไม่เกินวันละ ${num(value)} Token", "ส่งให้ตรวจ", danger = false) { send(bmp) }
    }
    Section("แบนเนอร์หน้าแรก", if (b.mine?.billing == "flat") "เหมาจ่าย ${b.days} วัน · ${num(b.price)} token" else "หักตามการแสดงจริง · $price (1 คนนับครั้งเดียวในครึ่งชั่วโมง)") {
        val m = b.mine
        if (m != null) {
            val perView = m.billing == "per_view"
            if (m.review == "pending") {
                Pill("รอแอดมินตรวจแบนเนอร์", Tone.Warn)
                Hint(if (perView) "ผ่านแล้วขึ้นหน้าแรกทันที ยังไม่หัก Token จนกว่าแบนเนอร์จะแสดงจริง" else "ผ่านแล้วจะขึ้นหน้าแรกและเริ่มนับ ${b.days} วัน ถ้าไม่ผ่าน ร้านได้ Token คืนเต็มจำนวน")
            } else {
                Pill(if (perView) "แบนเนอร์ของร้านกำลังแสดง" else "แบนเนอร์ของร้านแสดงถึง ${m.endsAt?.let { BKK.day(it) } ?: "-"}", Tone.Ok)
                m.stats?.let { s ->
                    T("วันนี้: แสดง ${num(s.todayViews)} ครั้ง · กด ${num(s.todayTaps)} ครั้ง" + if (perView) " · ใช้ไป ${num(s.todayCost)}/${num(m.dailyBudget ?: 0)} Token" else "", KType.subheadline)
                    T("ทั้งแคมเปญ: แสดง ${num(s.views)} ครั้ง · กด ${num(s.taps)} ครั้ง" + if (perView) " · ใช้ไป ${num(s.cost)} Token" else "", KType.subheadline)
                    if (perView && s.todayCost >= (m.dailyBudget ?: 0)) Hint("งบวันนี้ครบแล้ว แบนเนอร์จะกลับมาแสดงพรุ่งนี้")
                }
                if (perView && d.balance <= 0) T("Token หมด แบนเนอร์หยุดแสดง", KType.subheadline, K.colors.bad)
                Hint("แบนเนอร์หลายร้านสลับกันขึ้นเป็นรูปแรกแบบสุ่ม ร้านที่ตั้งงบเท่ากันได้โอกาสเท่ากัน")
            }
            if (perView) {
                BudgetField(budget, b.minDailyBudget) { budget = it }
                if (budget != (m.dailyBudget ?: 0).toString()) PrimaryButton("บันทึกงบใหม่", enabled = !low && !tokens.busy, height = 44.dp) {
                    tokens.go(done = { Toast.show("บันทึกงบแล้ว") }) { Api.run("PUT", "/shop/ads/banner/budget", mapOf("daily_budget" to value)) }
                }
                val pending = m.review == "pending"
                SecondaryButton(if (pending) "ยกเลิกแบนเนอร์" else "หยุดแบนเนอร์", danger = true, enabled = !tokens.busy) {
                    ask = Ask(if (pending) "ยกเลิกแบนเนอร์ที่รอตรวจ?" else "หยุดแสดงแบนเนอร์ตอนนี้?", if (pending) null else "ถ้าจะลงอีกต้องส่งรูปให้ตรวจใหม่", "หยุดแบนเนอร์", cancel = "ไม่") {
                        tokens.go { Api.run("POST", "/shop/ads/banner/stop") }
                    }
                }
            }
        } else {
            b.rejected?.let { r -> NoteBox("แบนเนอร์ล่าสุดไม่ผ่านการตรวจ: ${r.reviewNote.orEmpty()}" + if ((r.price ?: 0) > 0) " · คืน ${num(r.price ?: 0)} Token แล้ว" else "", Tone.Warn) }
            BudgetField(budget, b.minDailyBudget) { budget = it }
            Hint("รูปแบนเนอร์ 1200×400 (3:1) ปรับกรอบได้หลังเลือกรูป")
            if (d.balance < b.minDailyBudget) T("Token ไม่พอ (ต้องมีอย่างน้อย ${num(b.minDailyBudget)})", KType.subheadline, K.colors.muted)
            else SecondaryButton(if (tokens.busy) "กำลังส่ง…" else "เลือกรูปแล้วส่งแบนเนอร์ให้ตรวจ", enabled = !low && !tokens.busy, onClick = pick)
        }
    }
    AskDialog(ask) { ask = null }
}

// ---------- พนักงาน ----------

private val staffCan = mapOf("front" to "ออเดอร์ · เมนูหมด · แชท", "delivery" to "เฉพาะออเดอร์ที่มอบให้")
private val rights = listOf(
    Triple("สิทธิ์", "หน้าร้าน/ครัว", "พนักงานส่ง"),
    Triple("ดูและอัปเดตออเดอร์", "✓", "เฉพาะที่มอบให้"),
    Triple("กดเมนูหมด / ตอบแชท", "✓", "—"),
    Triple("แผนที่และปุ่มส่งถึงแล้ว", "—", "✓"),
    Triple("เงิน พร้อมเพย์ Token รายงาน", "—", "—"),
    Triple("แก้เมนู ราคา ตั้งค่าร้าน", "—", "—"),
)

private fun roleLabel(r: String) = if (r == "front") "หน้าร้าน/ครัว" else "พนักงานส่ง"

@Composable
fun StaffPage() = if (LocalScreen.current.wide) WideStaff() else PhoneStaff()

@Composable
private fun PhoneStaff() {
    val staff = rememberLoader<StaffResponse>("/shop/staff")
    var ask by remember { mutableStateOf<Ask?>(null) }
    Page("พนักงาน", refresh = { staff.load() }) {
        val d = staff.data ?: return@Page LoadingOrError(staff.error) { staff.load() }
        ErrorBanner(staff.error)
        Card(gap = 12.dp) {
            Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                T("${d.owner.name} (คุณ)", KType.body.semibold())
                Pill("เจ้าของร้าน", Tone.Dark)
            }
            d.staff.forEach { p ->
                val name = p.name ?: "ผู้ใช้"
                val jobs = p.activeJobs ?: 0
                val other = if (p.role == "front") "delivery" else "front"
                val change = { staff.go { Api.run("PATCH", "/shop/staff/${p.id}", mapOf("role" to other)) } }
                Line()
                Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp)) {
                    Column(Modifier.weight(1f)) {
                        T(name, KType.body.semibold())
                        p.email?.let { Hint(it) }
                        Hint(staffCan[p.role].orEmpty() + if (p.role == "delivery" && jobs > 0) " · งานค้าง $jobs" else "")
                    }
                    PickButton(roleLabel(p.role), listOf(
                        Item("เปลี่ยนเป็น${roleLabel(other)}") {
                            if (p.role == "delivery" && jobs > 0) ask = Ask("เปลี่ยนสิทธิ์ $name?", "มีงานส่งค้างอยู่ $jobs งาน เปลี่ยนสิทธิ์แล้วงานจะกลับมาที่ร้าน", "เปลี่ยนสิทธิ์", danger = false) { change() } else change()
                        },
                        Item("เอาออกจากร้าน", danger = true) { ask = Ask("เอา $name ออกจากร้าน?", null, "เอาออก") { staff.go { Api.run("POST", "/shop/staff/${p.id}/remove") } } },
                    ), label = "จัดการ $name")
                }
            }
            if (d.staff.isEmpty()) Hint("ยังไม่มีพนักงาน สร้างรหัสเชิญด้านล่างแล้วส่งให้พนักงาน")
        }
        InviteStaff(d, staff)
        Section("สิทธิ์ของแต่ละบทบาท", "เจ้าของร้านทำได้ทุกอย่าง") {
            rights.forEachIndexed { i, (a, b, c) ->
                val style = if (i == 0) KType.caption.semibold() else KType.footnote
                val color = if (i == 0) K.colors.muted else K.colors.ink
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    T(a, style, color, Modifier.weight(1.5f))
                    T(b, style, color, Modifier.weight(1f))
                    T(c, style, color, Modifier.weight(1f))
                }
            }
        }
    }
    AskDialog(ask) { ask = null }
}

@Composable
private fun InviteStaff(d: StaffResponse, staff: Loader<StaffResponse>) {
    val context = LocalContext.current
    var role by remember { mutableStateOf("front") }
    val create = { staff.go { Api.run("POST", "/shop/staff/invites", mapOf("role" to role)) } }
    Section("ชวนพนักงานเข้าร้าน") {
        Segments(listOf("front" to "หน้าร้าน/ครัว", "delivery" to "พนักงานส่ง"), role) { role = it }
        val i = d.invites.firstOrNull { it.role == role }
        if (i != null) {
            val left = maxOf(0, i.expiresAt - nowSec())
            CodeBox("รหัสเชิญ", i.code, "ใช้ได้ครั้งเดียว · " + if (left >= 3600) "หมดอายุใน ${left / 3600} ชม." else "หมดอายุใน ${(left + 59) / 60} นาที")
            PrimaryButton("คัดลอกรหัส", height = 46.dp) { context.copyText(i.code) }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                SecondaryButton("สร้างรหัสใหม่", Modifier.weight(1f), enabled = !staff.busy) { create() }
                SecondaryButton("ยกเลิกรหัส", Modifier.weight(1f), danger = true, enabled = !staff.busy) { staff.go { Api.run("POST", "/shop/staff/invites/${i.code}/revoke") } }
            }
        } else {
            PrimaryButton("สร้างรหัสเชิญ", enabled = !staff.busy, height = 46.dp) { create() }
            Hint("รหัสใช้ได้ครั้งเดียว อายุ ${d.inviteHours ?: 48} ชม.")
        }
        Hint("พนักงานเปิดแอปร้านค้า เลือก \"เข้าร่วมร้าน (พนักงาน)\" แล้วใส่รหัสนี้")
    }
}
