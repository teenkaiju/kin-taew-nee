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
import com.kintaewnee.shop.api.TokensResponse
import com.kintaewnee.shop.store.ImageEncoder
import com.kintaewnee.shop.store.Toast
import com.kintaewnee.shop.ui.BKK
import com.kintaewnee.shop.ui.components.Ask
import com.kintaewnee.shop.ui.components.AskDialog
import com.kintaewnee.shop.ui.components.Card
import com.kintaewnee.shop.ui.components.ErrorBanner
import com.kintaewnee.shop.ui.components.Hint
import com.kintaewnee.shop.ui.components.Line
import com.kintaewnee.shop.ui.components.Loader
import com.kintaewnee.shop.ui.components.LoadingOrError
import com.kintaewnee.shop.ui.components.LocalScreen
import com.kintaewnee.shop.ui.components.NoteBox
import com.kintaewnee.shop.ui.components.Page
import com.kintaewnee.shop.ui.components.Pill
import com.kintaewnee.shop.ui.components.PrimaryButton
import com.kintaewnee.shop.ui.components.SecondaryButton
import com.kintaewnee.shop.ui.components.Section
import com.kintaewnee.shop.ui.components.SmallNumber
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.Tone
import com.kintaewnee.shop.ui.components.colors
import com.kintaewnee.shop.ui.components.rememberCropPicker
import com.kintaewnee.shop.ui.components.rememberLoader
import com.kintaewnee.shop.ui.num
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.KType
import com.kintaewnee.shop.ui.theme.b
import com.kintaewnee.shop.ui.theme.bold
import com.kintaewnee.shop.ui.theme.semibold
import kotlin.math.abs

/** Token และโฆษณา: ยอด ค่าบริการ (บิลเงินบาท) ชวนร้านเพื่อน โฆษณา สมุดบัญชี
 *  แอปไม่มีช่องเติม Token และไม่มีข้อความชวนไปเติมที่อื่น (เจ้าของเลือก 21 ธ.ค. 2026 · กฎร้านแอป) ห้ามเพิ่มลิงก์หรือคำว่าเติมที่เว็บในหน้านี้ */
@Composable
fun TokensPage() {
    val tokens = rememberLoader<TokensResponse>("/shop/tokens")
    val referral = rememberLoader<ReferralResponse>("/shop/referral")
    Page("Token และโฆษณา", refresh = { tokens.load(); referral.load() }) {
        val d = tokens.data ?: return@Page LoadingOrError(tokens.error) { tokens.load() }
        ErrorBanner(tokens.error)
        if (d.feeOverdue) NoteBox("ค้างค่าบริการ ร้านปิดชั่วคราว ออเดอร์ที่รับไว้แล้วทำต่อได้", Tone.Bad)
        Card(gap = 4.dp) {
            T("Token คงเหลือ", KType.subheadline, K.colors.muted)
            T(num(d.balance), KType.largeTitle)
            Hint("1 Token = 1 บาท ไม่มีวันหมดอายุ คืนเป็นเงินไม่ได้")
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

private fun monthName(m: String): String = BKK.sec("$m-01")?.let { BKK.text(it, "MMM") } ?: m

private fun billLine(f: TokensResponse.Fee): String {
    val bill = "บิล ${monthName(f.month)} ${num(f.fee)} บาท"
    if (f.slipStatus == "pending") return "$bill รอทีมงานตรวจสลิป"
    if (f.status == "overdue") return "$bill เลยกำหนดแล้ว"
    return f.dueAt?.let { "$bill ครบกำหนด ${BKK.day(it)}" } ?: "$bill ยังไม่ได้ชำระ"
}

private fun feeLine(p: TokensResponse.Platform): String {
    val done = "ขายสำเร็จ ${num(p.completed)} ออเดอร์"
    if (p.free == true) return (p.freeUntil?.let { "ใช้ฟรีถึงสิ้นเดือน ${monthName(it)}" } ?: "ตอนนี้ยังไม่คิดค่าบริการ") + " · $done"
    if (p.firstMonth) return "เดือนแรก · $done"
    val next = p.nextAt ?: return "$done · ขั้นสูงสุดแล้ว"
    return "$done · ครบ ${num(next)} เป็น ${num(p.nextFee ?: 0)} บาท"
}

/** ค่าบริการเป็นบิลเงินบาท ไม่หักจาก Token · ในแอปบอกแค่สถานะบิล (ลิงก์จ่ายส่งทางอีเมล) */
@Composable
private fun PlatformCard(p: TokensResponse.Platform) = Section("ค่าบริการเดือนนี้") {
    T(if (p.free == true) "ฟรี" else "${num(p.estimate.fee)} บาท", KType.title)
    Hint(feeLine(p))
    p.history.filter { it.status == "unpaid" || it.status == "overdue" }.forEach { f ->
        T(billLine(f), KType.subheadline, if (f.slipStatus != "pending" && f.status == "overdue") K.colors.bad else K.colors.ink)
    }
    if (p.free != true && !p.firstMonth && p.nextAt != null && p.nextAt > 0) Progress(minOf(p.completed, p.nextAt).toFloat() / p.nextAt)
    val old = p.history.filter { it.status != "unpaid" && it.status != "overdue" }
    if (old.isNotEmpty()) Line()
    old.forEach { f ->
        Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
            T("${monthName(f.month)} · ${num(f.fee)} บาท", KType.subheadline)
            if (f.status == "paid") Pill("จ่ายแล้ว", Tone.Ok) else Pill("ยกเว้น")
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

@Composable
fun StaffPage() = if (LocalScreen.current.wide) WideStaff() else PhoneStaff()

