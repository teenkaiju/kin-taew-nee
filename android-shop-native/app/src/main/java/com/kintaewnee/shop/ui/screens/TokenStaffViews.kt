package com.kintaewnee.shop.ui.screens

import android.graphics.Bitmap
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.outlined.Group
import androidx.compose.material.icons.outlined.Info
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kintaewnee.shop.App
import com.kintaewnee.shop.Config
import com.kintaewnee.shop.api.Api
import com.kintaewnee.shop.api.ReferralResponse
import com.kintaewnee.shop.api.TokensResponse
import com.kintaewnee.shop.store.ImageEncoder
import com.kintaewnee.shop.store.Toast
import com.kintaewnee.shop.ui.BKK
import com.kintaewnee.shop.ui.Route
import com.kintaewnee.shop.ui.components.Ask
import com.kintaewnee.shop.ui.components.AskDialog
import com.kintaewnee.shop.ui.components.Card
import com.kintaewnee.shop.ui.components.Chip
import com.kintaewnee.shop.ui.components.ErrorBanner
import com.kintaewnee.shop.ui.components.ExplainDialog
import com.kintaewnee.shop.ui.components.Flow
import com.kintaewnee.shop.ui.components.Hint
import com.kintaewnee.shop.ui.components.Ic
import com.kintaewnee.shop.ui.components.IconBtn
import com.kintaewnee.shop.ui.components.Loader
import com.kintaewnee.shop.ui.components.LoadingOrError
import com.kintaewnee.shop.ui.components.LocalScreen
import com.kintaewnee.shop.ui.components.NoteBox
import com.kintaewnee.shop.ui.components.Page
import com.kintaewnee.shop.ui.components.Pill
import com.kintaewnee.shop.ui.components.PrimaryButton
import com.kintaewnee.shop.ui.components.RemoteImage
import com.kintaewnee.shop.ui.components.SecondaryButton
import com.kintaewnee.shop.ui.components.Section
import com.kintaewnee.shop.ui.components.Sheet
import com.kintaewnee.shop.ui.components.SmallNumber
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.Tone
import com.kintaewnee.shop.ui.components.card
import com.kintaewnee.shop.ui.components.colors
import com.kintaewnee.shop.ui.components.rememberCropPicker
import com.kintaewnee.shop.ui.components.rememberLoader
import com.kintaewnee.shop.ui.num
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.KType
import com.kintaewnee.shop.ui.theme.b
import com.kintaewnee.shop.ui.theme.bold
import com.kintaewnee.shop.ui.theme.semibold
import com.kintaewnee.shop.ui.thumb
import kotlin.math.abs

/** Token และโฆษณา: 3 การ์ด (คงเหลือ · ค่าบริการ · โปรโมทร้าน) ชวนร้านเพื่อน และสมุดบัญชี
 *  แอปไม่มีช่องเติม Token และไม่มีข้อความชวนไปเติมที่อื่น (เจ้าของเลือก 21 ธ.ค. 2026 · กฎร้านแอป) ห้ามเพิ่มลิงก์หรือคำว่าเติมที่เว็บในหน้านี้ */
@Composable
fun TokensPage() {
    val tokens = rememberLoader<TokensResponse>("/shop/tokens")
    val referral = rememberLoader<ReferralResponse>("/shop/referral")
    var how by remember { mutableStateOf(false) }
    var inviting by remember { mutableStateOf(false) }
    Page("Token และโฆษณา", refresh = { tokens.load(); referral.load() }) {
        val d = tokens.data ?: return@Page LoadingOrError(tokens.error) { tokens.load() }
        ErrorBanner(tokens.error)
        if (d.feeOverdue) NoteBox("ค้างค่าบริการ ร้านปิดชั่วคราว ออเดอร์ที่รับไว้แล้วทำต่อได้", Tone.Bad)
        ValueCard("คงเหลือ", "${num(d.balance)} Token", "1 Token = 1 บาท ไม่มีวันหมดอายุ คืนเป็นเงินไม่ได้")
        val p = d.platform
        ValueCard("ค่าบริการเดือนนี้", if (p.free == true) "ฟรี" else "${num(p.estimate.fee)} บาท", feeLine(p)) {
            p.history.filter { it.status == "unpaid" || it.status == "overdue" }.forEach { f ->
                T(billLine(f), KType.subheadline, if (f.slipStatus != "pending" && f.status == "overdue") K.colors.bad else K.colors.ink)
            }
            if (p.free != true && !p.firstMonth && p.nextAt != null && p.nextAt > 0) Progress(minOf(p.completed, p.nextAt).toFloat() / p.nextAt)
            SecondaryButton("คิดเงินยังไง") { how = true }
        }
        val running = (if (d.ads.search.active) 1 else 0) + if (d.ads.banner.mine?.review == "approved") 1 else 0
        val spent = d.ads.search.todaySpent + (d.ads.banner.mine?.stats?.todayCost ?: 0)
        ValueCard("โปรโมทร้าน", if (running > 0) "กำลังแสดง $running แบบ" else "ยังไม่ได้โปรโมท", if (running > 0) "วันนี้ใช้ไป ${num(spent)} Token" else "ให้ร้านขึ้นก่อนในหน้าแรกและการค้นหา") {
            SecondaryButton(if (running > 0) "ดูผลและปรับงบ" else "เลือกวิธีโปรโมท") { App.router.push(Route.Ads) }
        }
        // ซ่อนเมื่อแอดมินปิดรางวัล
        val r = referral.data
        if (r?.code != null && r.reward > 0) Row(Modifier.fillMaxWidth().tap { inviting = true }.card(), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
            Ic(Icons.Outlined.Group, 24.dp, K.colors.ink)
            Column(Modifier.weight(1f)) {
                T("ชวนร้านเพื่อนมาเปิด", KType.body)
                Hint("ได้ ${num(r.reward)} Token ต่อร้าน")
            }
            Ic(Icons.AutoMirrored.Filled.KeyboardArrowRight, 20.dp)
        }
        Section("ความเคลื่อนไหว Token") {
            if (d.ledger.isEmpty()) Hint("ยังไม่มีรายการ")
            d.ledger.forEach { l ->
                Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp)) {
                    Column(Modifier.weight(1f)) {
                        T(l.note.orEmpty(), KType.subheadline)
                        Hint(if (BKK.isToday(l.createdAt)) "วันนี้ ${BKK.time(l.createdAt)}" else BKK.day(l.createdAt))
                    }
                    T((if (l.delta > 0) "+" else "−") + num(abs(l.delta)), KType.subheadline.semibold(), if (l.delta > 0) K.colors.ok else K.colors.ink)
                }
            }
        }
    }
    tokens.data?.platform?.let { if (how) FeeSheet(it) { how = false } }
    referral.data?.let { if (inviting) InviteShopSheet(it) { inviting = false } }
}

/** การ์ดตัวเลขใหญ่หนึ่งเรื่อง */
@Composable
private fun ValueCard(title: String, value: String, sub: String, more: @Composable ColumnScope.() -> Unit = {}) = Card(gap = 8.dp) {
    T(title, KType.subheadline, K.colors.muted, Modifier.semantics { heading() })
    T(value, KType.title)
    Hint(sub)
    more()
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

/** กติกาค่าบริการและบิลเก่า · ค่าบริการเป็นบิลเงินบาท ไม่หักจาก Token · ในแอปบอกแค่สถานะบิล (ลิงก์จ่ายส่งทางอีเมล) */
@Composable
private fun FeeSheet(p: TokensResponse.Platform, onClose: () -> Unit) = Sheet(onClose, "ค่าบริการคิดเงินยังไง") {
    Card {
        T("คิดเป็นขั้นตามจำนวนออเดอร์ที่ขายสำเร็จในเดือนนั้น ออเดอร์ที่ยกเลิกไม่นับ", KType.body)
        T("ออกบิลวันที่ 1 ของเดือนถัดไป มีเวลาจ่าย 7 วัน ไม่หักจาก Token", KType.body)
        T("เกินกำหนด ร้านปิดรับออเดอร์จนกว่าจะจ่าย", KType.body)
    }
    if (p.history.isNotEmpty()) Section("เดือนก่อน ๆ") {
        p.history.forEach { f ->
            Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                T("${monthName(f.month)} · " + if (f.free == 1) "ฟรี" else "${num(f.fee)} บาท", KType.subheadline)
                when (f.status) {
                    "paid" -> Pill("จ่ายแล้ว", Tone.Ok)
                    "unpaid" -> Pill("ยังไม่ได้ชำระ", Tone.Warn)
                    "overdue" -> Pill("เลยกำหนด", Tone.Bad)
                    else -> if (f.free != 1) Pill("ยกเว้น")
                }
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

@Composable
private fun InviteShopSheet(r: ReferralResponse, onClose: () -> Unit) {
    val code = r.code ?: return
    val context = LocalContext.current
    Sheet(onClose, "ชวนร้านเพื่อนมาเปิด") {
        Card(gap = 12.dp) {
            T("ได้ ${num(r.reward)} Token เมื่อร้านที่ชวนได้รับอนุมัติและขายสำเร็จครบ ${num(r.orders)} ออเดอร์", KType.subheadline)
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
}

// ---------- โปรโมทร้าน ----------

/** โฆษณา 2 แบบ: เห็นตัวอย่างก่อน แตะเลือกงบ แล้วรู้ว่าได้อะไร (เว็บ: AdsPage.tsx) */
@Composable
fun AdsPage() {
    val tokens = rememberLoader<TokensResponse>("/shop/tokens")
    Page("โปรโมทร้าน", refresh = { tokens.load() }) {
        val d = tokens.data ?: return@Page LoadingOrError(tokens.error) { tokens.load() }
        ErrorBanner(tokens.error)
        T("เหลือ ${num(d.balance)} Token", KType.subheadline, K.colors.muted)
        SearchAdCard(d, tokens)
        BannerAdCard(d, tokens)
    }
}

/** ตัวอย่างที่ลูกค้าเห็น */
@Composable
private fun AdPreview(banner: Boolean) {
    val shop = App.store.shop
    val name = shop?.name.orEmpty()
    val tag: @Composable (Color, Modifier) -> Unit = { bg, m -> T("โฆษณา", KType.caption2, K.colors.muted, m.clip(CircleShape).background(bg).padding(horizontal = 8.dp, vertical = 2.dp), maxLines = 1) }
    Box(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(K.colors.bgSoft).padding(12.dp)
            .clearAndSetSemantics { contentDescription = if (banner) "ตัวอย่างแบนเนอร์ที่ลูกค้าเห็น" else "ตัวอย่างการ์ดโฆษณาที่ลูกค้าเห็น" },
    ) {
        if (banner) Box(Modifier.fillMaxWidth().height(116.dp).clip(RoundedCornerShape(14.dp))) {
            RemoteImage(shop?.imageUrl, Modifier.fillMaxSize())
            T(
                name, KType.body.bold(), Color.White,
                Modifier.align(Alignment.BottomStart).fillMaxWidth().background(Brush.verticalGradient(listOf(Color.Transparent, Color.Black.copy(alpha = 0.65f)))).padding(12.dp), maxLines = 1,
            )
            tag(Color.White, Modifier.padding(8.dp))
        } else Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(K.colors.surface).padding(10.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
            RemoteImage(thumb(shop?.imageUrl), Modifier.size(60.dp).clip(RoundedCornerShape(12.dp)))
            Column(Modifier.weight(1f), Arrangement.spacedBy(4.dp)) {
                T(name, KType.body.bold(), maxLines = 1)
                tag(K.colors.fill, Modifier)
            }
        }
    }
}

/** ราคาสั้น ๆ กับปุ่ม ⓘ เปิดกติกาเต็ม */
@Composable
private fun PriceLine(text: String, title: String, rules: String) {
    var open by remember { mutableStateOf(false) }
    Row(verticalAlignment = Alignment.CenterVertically) {
        Hint(text, Modifier.weight(1f, fill = false))
        IconBtn(Icons.Outlined.Info, title, color = K.colors.muted) { open = true }
    }
    if (open) ExplainDialog(title, rules) { open = false }
}

/** งบต่อวัน: แตะเลือกหรือพิมพ์เอง แล้วบอกว่าได้อะไร */
@Composable
private fun BudgetField(text: String, minimum: Int, result: (Int) -> String, onChange: (String) -> Unit) {
    val value = text.toIntOrNull() ?: 0
    Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
        T("งบต่อวันสูงสุด", KType.subheadline, modifier = Modifier.weight(1f))
        SmallNumber("งบต่อวันสูงสุด", text, onChange)
        T("Token", KType.subheadline)
    }
    Flow { listOf(minimum, 50, 100, 200).filter { it >= minimum }.distinct().sorted().forEach { v -> Chip(num(v), value == v) { onChange(v.toString()) } } }
    T(if (value < minimum) "งบต่อวันขั้นต่ำ ${num(minimum)} Token" else result(value), KType.subheadline.semibold(), if (value < minimum) K.colors.bad else K.colors.ink)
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
    val price = num(d.ads.orderPrice)
    Section("ขึ้นอันดับต้นในหน้าแรกและการค้นหา") {
        AdPreview(false)
        PriceLine(
            "จ่ายเฉพาะเมื่อขายได้ $price Token ต่อออเดอร์", "ขึ้นอันดับต้นคิดเงินยังไง",
            "ร้านได้การ์ดโฆษณาแยกด้านบนรายการร้าน และยังอยู่ตำแหน่งปกติด้วย\n\nหัก $price Token ต่อออเดอร์ที่ลูกค้าสั่งจากการ์ดโฆษณาแล้วสำเร็จ ออเดอร์ที่ยกเลิกไม่คิด\n\nครบงบของวันแล้วหยุดเอง พรุ่งนี้กลับมาแสดงใหม่",
        )
        BudgetField(budget, minimum, { "ได้สูงสุดราว ${num(it / maxOf(1, d.ads.orderPrice))} ออเดอร์ต่อวัน" }) { budget = it }
        T("วันนี้: กดการ์ด ${num(s.todayClicks)} ครั้ง · ออเดอร์จากโฆษณา ${num(s.todayOrders)} · ใช้ไป ${num(s.todaySpent)} Token", KType.subheadline)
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
    val views: (Int) -> String = { "แสดงได้สูงสุดราว ${num(it / maxOf(1, b.viewTokens) * b.viewCount)} ครั้งต่อวัน" }
    Section("แบนเนอร์หน้าแรก", if (b.mine?.billing == "flat") "เหมาจ่าย ${b.days} วัน · ${num(b.price)} Token" else null) {
        AdPreview(true)
        if (b.mine?.billing != "flat") PriceLine(
            price, "แบนเนอร์คิดเงินยังไง",
            "หักตามการแสดงจริง $price (1 คนนับครั้งเดียวในครึ่งชั่วโมง)\n\nแบนเนอร์หลายร้านสลับกันขึ้นเป็นรูปแรกแบบสุ่ม ร้านที่ตั้งงบเท่ากันได้โอกาสเท่ากัน\n\nแอดมินตรวจรูปก่อนขึ้น ยังไม่หัก Token จนกว่าแบนเนอร์จะแสดงจริง",
        )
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
            }
            if (perView) {
                BudgetField(budget, b.minDailyBudget, views) { budget = it }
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
            BudgetField(budget, b.minDailyBudget, views) { budget = it }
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

