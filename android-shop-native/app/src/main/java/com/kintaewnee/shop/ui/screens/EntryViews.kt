package com.kintaewnee.shop.ui.screens

import android.app.Activity
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Image
import androidx.compose.material.icons.filled.Key
import androidx.compose.material.icons.filled.RadioButtonUnchecked
import androidx.compose.material.icons.filled.Restaurant
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material.icons.filled.Storefront
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kintaewnee.shop.App
import com.kintaewnee.shop.Config
import com.kintaewnee.shop.R
import com.kintaewnee.shop.api.Api
import com.kintaewnee.shop.api.InvitePreview
import com.kintaewnee.shop.api.MenuResponse
import com.kintaewnee.shop.api.Role
import com.kintaewnee.shop.api.SignupGift
import com.kintaewnee.shop.auth.quiet
import com.kintaewnee.shop.launchApp
import com.kintaewnee.shop.ui.BKK
import com.kintaewnee.shop.ui.Tab
import com.kintaewnee.shop.ui.components.Card
import com.kintaewnee.shop.ui.components.Check
import com.kintaewnee.shop.ui.components.Coord
import com.kintaewnee.shop.ui.components.ErrorBanner
import com.kintaewnee.shop.ui.components.Field
import com.kintaewnee.shop.ui.components.Hint
import com.kintaewnee.shop.ui.components.Ic
import com.kintaewnee.shop.ui.components.Input
import com.kintaewnee.shop.ui.components.Item
import com.kintaewnee.shop.ui.components.LocalScreen
import com.kintaewnee.shop.ui.components.Page
import com.kintaewnee.shop.ui.components.PickButton
import com.kintaewnee.shop.ui.components.Pill
import com.kintaewnee.shop.ui.components.PinMap
import com.kintaewnee.shop.ui.components.PrimaryButton
import com.kintaewnee.shop.ui.components.RemoteImage
import com.kintaewnee.shop.ui.components.RoundIcon
import com.kintaewnee.shop.ui.components.SecondaryButton
import com.kintaewnee.shop.ui.components.Section
import com.kintaewnee.shop.ui.components.SwitchRow
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.TextBtn
import com.kintaewnee.shop.ui.components.Tone
import com.kintaewnee.shop.ui.components.card
import com.kintaewnee.shop.ui.cuisines
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.KType
import com.kintaewnee.shop.ui.theme.medium
import com.kintaewnee.shop.ui.theme.semibold
import com.kintaewnee.shop.userMessage
import kotlinx.serialization.json.JsonNull

// หน้าก่อนเข้าร้าน: เข้าสู่ระบบ · ข้อกำหนด · ชื่อ · เลือกเปิดร้าน/เข้าร่วมร้าน · ใส่รหัสเชิญ · สมัครเปิดร้าน

/** หน้าเต็มจอไม่มีหัว */
@Composable
private fun Plain(modifier: Modifier = Modifier.fillMaxSize(), content: @Composable ColumnScope.() -> Unit) =
    Column(modifier.verticalScroll(rememberScrollState()).statusBarsPadding().navigationBarsPadding(), horizontalAlignment = Alignment.CenterHorizontally) {
        Column(Modifier.widthIn(max = 560.dp).fillMaxWidth().padding(16.dp), Arrangement.spacedBy(16.dp), content = content)
    }

@Composable
fun LoginView(activity: Activity) {
    val session = App.session
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var showEmail by remember { mutableStateOf(false) }
    val hero: @Composable (Modifier) -> Unit = { m ->
        Column(m.background(K.colors.shop).padding(horizontal = 16.dp, vertical = 36.dp), Arrangement.spacedBy(14.dp, Alignment.CenterVertically), Alignment.CenterHorizontally) {
            Image(painterResource(R.drawable.logo), null, Modifier.size(92.dp).clip(RoundedCornerShape(22.dp)))
            T("กินแถวนี้ ร้านค้า", KType.title, Color.White)
            T("รับออเดอร์ ตอบแชทลูกค้า ดูยอดขาย\nเงินเข้าพร้อมเพย์ร้านโดยตรง", KType.subheadline, Color.White.copy(alpha = 0.85f), align = TextAlign.Center)
        }
    }
    val form: @Composable () -> Unit = {
        Hint("เจ้าของร้านและพนักงานเข้าที่นี่ ใช้บัญชีเดียวกับตอนสั่งอาหารได้", Modifier.fillMaxWidth(), TextAlign.Center)
        PrimaryButton(if (session.busy) "กำลังเข้าสู่ระบบ…" else "ดำเนินการต่อด้วย Google", enabled = !session.busy) { session.signInWithGoogle(activity) }
        ErrorBanner(session.loginError)
        // สมัคร/เข้าด้วยอีเมล + รหัสผ่าน (เมื่อเซิร์ฟเวอร์ตั้งผู้ส่งอีเมลแล้ว)
        if (session.config?.app?.email == true) {
            if (showEmail) EmailAuthCard() else SecondaryButton("ใช้อีเมลและรหัสผ่าน", enabled = !session.busy) { showEmail = true }
        }
        if (session.config?.demo == true) Section("บัญชีทดลอง") {
            Field("อีเมล", email, { email = it }, keyboard = KeyboardType.Email, caps = KeyboardCapitalization.None)
            Field("รหัสผ่าน", password, { password = it }, keyboard = KeyboardType.Password, caps = KeyboardCapitalization.None, secret = PasswordVisualTransformation())
            SecondaryButton("เข้าแบบทดลอง", enabled = !session.busy && email.isNotEmpty() && password.isNotEmpty()) { session.demo(email, password) }
        }
        Card(gap = 12.dp) {
            // กดเลือกก่อนเข้าสู่ระบบได้ · เข้าแล้ว ChooseView เปิดหน้าที่เลือกให้ทันที
            val picked = session.intent.isNotEmpty()
            T(
                if (picked) "เลือกแล้ว เข้าสู่ระบบด้านบน แล้วไปต่อให้ทันที" else "เลือกก่อนก็ได้ เข้าสู่ระบบแล้วไปต่อทันที",
                KType.footnote.semibold(), if (picked) K.colors.brand else K.colors.muted,
            )
            Choice(Icons.Filled.Storefront, "ยังไม่มีร้าน", "สมัครเปิดร้าน ทีมงานตรวจก่อนเปิดรับออเดอร์", "register")
            Choice(Icons.Filled.Key, "เป็นพนักงานร้าน", "ใส่รหัสเชิญ 6 ตัวที่เจ้าของร้านส่งให้", "join")
        }
        TermsLinks()
    }
    val screen = LocalScreen.current
    // จอกว้างแนวนอน: แนะนำแอปครึ่งซ้าย เข้าสู่ระบบครึ่งขวา
    if (screen.wide && screen.window >= 900.dp) Row(Modifier.fillMaxSize()) {
        hero(Modifier.weight(1f).fillMaxHeight())
        Box(Modifier.weight(1f).fillMaxHeight(), Alignment.Center) { Plain(Modifier) { form() } }
    } else Plain {
        hero(Modifier.fillMaxWidth().clip(RoundedCornerShape(24.dp)))
        form()
    }
}

@Composable
private fun Choice(icon: ImageVector, title: String, sub: String, key: String) {
    val session = App.session
    val on = session.intent == key
    Row(
        Modifier.fillMaxWidth().semantics { selected = on }.tap { session.intent = if (on) "" else key },
        Arrangement.spacedBy(12.dp), Alignment.CenterVertically,
    ) {
        RoundIcon(icon)
        Column(Modifier.weight(1f)) {
            T(title, KType.subheadline.semibold())
            Hint(sub)
        }
        Ic(if (on) Icons.Filled.CheckCircle else Icons.Filled.RadioButtonUnchecked, 22.dp, if (on) K.colors.brand else K.colors.muted)
    }
}

private val shopPoints = listOf(
    "ร้านรับผิดชอบอะไร" to "คุณภาพและความสะอาดของอาหาร ราคาในเมนู และการส่งตามที่รับออเดอร์",
    "การรับเงิน" to "ร้านรับเงินจากลูกค้าเองผ่านบัญชีของร้าน แอปไม่ได้รับเงินแทน",
    "ข้อมูลลูกค้า" to "ชื่อและที่ส่งของลูกค้า ใช้ทำและส่งออเดอร์นั้นเท่านั้น ติดต่อลูกค้าผ่านแชตออเดอร์ในแอป",
    "บัญชีพนักงาน" to "เจ้าของร้านเป็นคนเชิญและนำพนักงานออก พนักงานเห็นเฉพาะงานตามสิทธิ์ที่ได้",
    "การระงับร้าน" to "ทีมงานพักร้านได้เมื่อมีการร้องเรียนซ้ำ หรือข้อมูลร้านไม่ตรงจริง",
)
private val customerPoints = listOf(
    "กินแถวนี้คืออะไร" to "ที่สั่งอาหารจากร้านหลัง มจพ ร้านเป็นคนทำอาหาร รับเงิน และส่งอาหารเอง",
    "การจ่ายเงิน" to "จ่ายตรงกับร้าน เงินไม่ผ่านแอป เรื่องเงินคืนคุยกับร้าน ทีมงานช่วยประสานได้",
    "การยกเลิก" to "ยกเลิกเองได้ก่อนร้านรับออเดอร์ หลังจากนั้นติดต่อร้านในแชตออเดอร์",
    "สิ่งที่ห้ามทำ" to "สั่งปลอม รีวิวปลอม หรือใช้บัญชีคนอื่น ทีมงานระงับบัญชีได้",
    "ข้อมูลของคุณ" to "เก็บชื่อ อีเมล รูปจาก Google หรือ LINE ที่ส่งประจำ และประวัติออเดอร์ ส่งให้เฉพาะร้านที่คุณสั่ง ขอลบบัญชีได้ที่หน้าบัญชี",
)

/** ยอมรับข้อกำหนด: ลูกค้า (บัญชีใหม่/ฉบับใหม่) และร้านค้า (เจ้าของร้านและพนักงาน ครั้งเดียว) */
@Composable
fun TermsView(shop: Boolean) {
    val context = LocalContext.current
    var accept by remember(shop) { mutableStateOf(false) }
    var second by remember(shop) { mutableStateOf(false) }
    var promo by remember(shop) { mutableStateOf(false) }
    var busy by remember(shop) { mutableStateOf(false) }
    var error by remember(shop) { mutableStateOf<String?>(null) }
    val update = !shop && App.session.me?.needs?.terms == "update"
    Plain {
        T(if (shop) "ข้อกำหนดสำหรับร้านค้า" else if (update) "ข้อกำหนดการใช้งานมีการเปลี่ยนแปลง" else "ข้อกำหนดการใช้งาน", KType.title2)
        Hint(if (shop) "เจ้าของร้านและพนักงานกดยอมรับครั้งเดียว ก่อนเปิดร้านหรือเข้าร่วมร้าน" else "อ่านสรุปแล้วกดยอมรับก่อนเริ่มใช้ กินแถวนี้")
        Pill("ร่าง · ต้องตรวจข้อความก่อนใช้จริง", Tone.Warn)
        Card(gap = 12.dp) {
            (if (shop) shopPoints else customerPoints).forEach { (a, b) ->
                Column {
                    T(a, KType.subheadline.semibold())
                    T(b, KType.subheadline, K.colors.muted)
                }
            }
            TextBtn("อ่านฉบับเต็ม") { context.openUrl("${Config.CUSTOMER_ORIGIN}/terms") }
        }
        Column {
            Check(accept, if (shop) "ฉันอ่านและยอมรับข้อกำหนดสำหรับร้านค้า" else "ฉันอ่านและยอมรับข้อกำหนดการใช้งาน") { accept = it }
            if (!update) {
                Check(second, if (shop) "ฉันจะใช้ข้อมูลลูกค้าเฉพาะเพื่อทำและส่งออเดอร์" else "ฉันรับทราบนโยบายความเป็นส่วนตัว") { second = it }
                if (!shop) {
                    TextBtn("อ่านนโยบายความเป็นส่วนตัว") { context.openUrl("${Config.CUSTOMER_ORIGIN}/privacy") }
                    Check(promo, "รับข่าวโปรโมชันของร้านแถวนี้ (ไม่บังคับ)") { promo = it }
                }
            }
        }
        ErrorBanner(error)
        PrimaryButton(if (busy) "กำลังบันทึก…" else "ยอมรับและดำเนินการต่อ", enabled = accept && (update || second) && !busy) {
            busy = true
            error = null
            launchApp(onError = { error = userMessage(it); busy = false }) {
                if (shop) App.session.acceptShopTerms() else App.session.acceptTerms(if (update) null else promo)
                busy = false
            }
        }
        TextBtn("ไม่ยอมรับ ออกจากระบบ", Modifier.fillMaxWidth(), K.colors.muted) { launchApp { App.session.logout() } }
    }
}

@Composable
fun ProfileView() {
    var name by remember { mutableStateOf(App.session.user?.name.orEmpty()) }
    var nickname by remember { mutableStateOf(App.session.user?.nickname.orEmpty()) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    Plain {
        T("ชื่อของคุณ", KType.title2)
        Hint("ใช้แสดงในรายชื่อพนักงาน และตอนคุยกับลูกค้า")
        Field("ชื่อ-นามสกุล", name, { name = it }, caps = KeyboardCapitalization.Words)
        Field("ชื่อเล่น", nickname, { nickname = it }, caps = KeyboardCapitalization.Words)
        ErrorBanner(error)
        PrimaryButton(if (busy) "กำลังบันทึก…" else "บันทึก", enabled = !busy && name.isNotBlank() && nickname.isNotBlank()) {
            busy = true
            launchApp(onError = { error = userMessage(it); busy = false }) {
                App.session.saveProfile(name, nickname)
                busy = false
            }
        }
    }
}

/** บัญชีที่ยังไม่อยู่ในร้านไหน: เปิดร้านใหม่ หรือเข้าร่วมด้วยรหัสเชิญ (และบอกถ้าถูกเอาออกจากร้าน) */
@Composable
fun ChooseView() {
    // เริ่มที่ตัวเลือกที่กดไว้ในหน้าเข้าสู่ระบบ (ถ้ามี) แล้วล้างทิ้ง
    var page by rememberSaveable { mutableStateOf(App.session.intent) }
    LaunchedEffect(Unit) { App.session.intent = "" }
    BackHandler(page.isNotEmpty()) { page = "" }
    when (page) {
        "register" -> RegisterView { page = "" }
        "join" -> JoinView { page = "" }
        else -> Page("กินแถวนี้ ร้านค้า", onBack = null, form = true) {
            App.session.me?.removedFrom?.let { r ->
                Card(gap = 6.dp) {
                    T("คุณไม่ได้อยู่ในร้าน ${r.name} แล้ว", KType.headline)
                    Hint("เจ้าของร้านเอาบัญชีนี้ออกจากทีมเมื่อ ${BKK.dayTime(r.at)} ถ้าไม่ได้ตั้งใจ บอกเจ้าของร้านให้ส่งรหัสเชิญใหม่")
                }
            }
            T("เริ่มใช้แบบไหน", KType.title2)
            StartRow(Icons.Filled.Storefront, "เปิดร้านใหม่", "กรอกข้อมูล 3 ขั้น ทีมงานตรวจก่อนเปิดรับออเดอร์") { page = "register" }
            StartRow(Icons.Filled.Key, "เข้าร่วมร้าน (พนักงาน)", "ใส่รหัสเชิญ 6 ตัวที่เจ้าของร้านส่งให้") { page = "join" }
            AccountCard()
        }
    }
}

@Composable
private fun StartRow(icon: ImageVector, title: String, sub: String, onClick: () -> Unit) =
    Row(Modifier.tap(onClick = onClick).card(), Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
        RoundIcon(icon, 48.dp)
        Column(Modifier.weight(1f)) {
            T(title, KType.headline)
            Hint(sub)
        }
        Ic(Icons.AutoMirrored.Filled.KeyboardArrowRight)
    }

/** พนักงานใส่รหัสเชิญ → ดูว่าเป็นร้านไหน สิทธิ์อะไร → เข้าร่วม */
@Composable
private fun JoinView(onBack: () -> Unit) {
    var code by rememberSaveable { mutableStateOf("") }
    var preview by remember { mutableStateOf<InvitePreview?>(null) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val fail: (Throwable) -> Unit = { error = userMessage(it); preview = null; busy = false }

    Page("เข้าร่วมร้าน", onBack = onBack, form = true) {
        val p = preview
        if (p != null) {
            Row(Modifier.card(), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
                RemoteImage(p.shop.imageUrl, Modifier.size(56.dp).clip(RoundedCornerShape(12.dp)), Icons.Filled.Storefront)
                Column {
                    T(p.shop.name, KType.headline)
                    T("ชวนคุณเป็น${Role.of(p.role).title}", KType.subheadline, K.colors.brandDark)
                }
            }
            Section("ทำอะไรได้บ้าง") {
                val can = if (p.role == "delivery") listOf("เห็นเฉพาะออเดอร์ที่ร้านมอบให้", "แผนที่จุดส่ง แชทกับลูกค้า", "กดออกไปส่ง / ส่งถึงแล้ว")
                else listOf("ดูและอัปเดตออเดอร์", "กดเมนูหมด", "ตอบแชทลูกค้า")
                can.forEach { Mark(Icons.Filled.Check, it, K.colors.ink) }
                Mark(Icons.Filled.Close, "ไม่เห็นยอดเงิน พร้อมเพย์ หรือ Token", K.colors.muted)
            }
            Hint("เจ้าของร้านเปลี่ยนสิทธิ์หรือเอาคุณออกจากร้านได้ทุกเมื่อ")
            ErrorBanner(error)
            PrimaryButton("เข้าร่วม ${p.shop.name}", enabled = !busy) {
                busy = true
                error = null
                launchApp(fail) {
                    Api.run("POST", "/staff/join", mapOf("code" to code))
                    App.session.reload()
                    App.store.load()
                    busy = false
                }
            }
            SecondaryButton("ไม่ใช่ร้านนี้", enabled = !busy) { preview = null }
        } else {
            T("ใส่รหัสเชิญ 6 ตัวที่เจ้าของร้านส่งให้", KType.subheadline)
            Input(
                "รหัสเชิญ", code, { v -> code = v.uppercase().filter { it in 'A'..'Z' || it in '0'..'9' }.take(6) }, Modifier.fillMaxWidth(), "ABC123",
                keyboard = KeyboardType.Ascii, caps = KeyboardCapitalization.Characters, align = TextAlign.Center, bad = error != null,
                style = KType.largeTitle.copy(fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold, letterSpacing = 4.sp),
            )
            ErrorBanner(error)
            Hint("รหัสใช้ได้ 48 ชั่วโมง และครั้งเดียว · ไม่มีรหัส? ขอจากเจ้าของร้าน (เมนูพนักงานและรหัสเชิญ)")
            PrimaryButton(if (busy) "กำลังตรวจ…" else "ตรวจรหัส", enabled = !busy && code.length == 6) {
                busy = true
                error = null
                launchApp(fail) {
                    preview = Api.post<InvitePreview>("/staff/preview", mapOf("code" to code))
                    busy = false
                }
            }
        }
    }
}

@Composable
private fun Mark(icon: ImageVector, text: String, color: Color) = Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
    Ic(icon, 18.dp, color)
    T(text, KType.subheadline, color)
}

/** ใส่โค้ด (ข้ามได้) แล้วสมัครเปิดร้าน 3 ขั้น: ข้อมูลร้าน → รับเงิน → ตำแหน่ง แล้วส่งให้ทีมงานตรวจ */
@Composable
private fun RegisterView(onBack: () -> Unit) {
    var step by rememberSaveable { mutableIntStateOf(0) }
    var name by rememberSaveable { mutableStateOf("") }
    var phone by rememberSaveable { mutableStateOf("") }
    var cuisine by rememberSaveable { mutableStateOf("") }
    var about by rememberSaveable { mutableStateOf("") }
    var pickup by rememberSaveable { mutableStateOf(true) }
    var delivery by rememberSaveable { mutableStateOf(false) }
    var dinein by rememberSaveable { mutableStateOf(false) }
    var ppId by rememberSaveable { mutableStateOf("") }
    var ppName by rememberSaveable { mutableStateOf("") }
    // ขั้น 0 = หน้าใส่โค้ด
    var ref by rememberSaveable { mutableStateOf("") }
    var gift by remember { mutableStateOf<SignupGift?>(null) }
    var pin by remember { mutableStateOf<Coord?>(null) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }

    BackHandler(step > 0) { step-- }
    if (step == 0) return CodeStep(ref, onBack) { code, g -> ref = code; gift = g; step = 1 }
    Page("สมัครเปิดร้าน", onBack = { step-- }, form = true) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("1. ข้อมูลร้าน", "2. รับเงิน", "3. ตำแหน่ง").forEachIndexed { i, s ->
                Column(Modifier.weight(1f), Arrangement.spacedBy(4.dp)) {
                    Box(Modifier.fillMaxWidth().height(4.dp).clip(CircleShape).background(if (i < step) K.colors.brand else K.colors.line))
                    T(s, KType.caption, if (i < step) K.colors.ink else K.colors.muted, maxLines = 1)
                }
            }
        }
        ErrorBanner(error)
        when (step) {
            1 -> Card(gap = 14.dp) {
                Field("ชื่อร้าน", name, { name = it }, placeholder = "เช่น ข้าวมันไก่ป้าแดง")
                Field("เบอร์โทรร้าน", phone, { phone = it }, placeholder = "08x-xxx-xxxx", keyboard = KeyboardType.Phone, hint = "ลูกค้าเห็นเบอร์นี้เมื่อสั่งให้ร้านส่ง")
                CuisinePicker(cuisine) { cuisine = it }
                Field("ขายอะไร (สั้น ๆ)", about, { about = it }, placeholder = "เช่น ข้าวมันไก่ ต้ม ทอด")
                T("วิธีรับที่ร้านเปิด", KType.subheadline.medium())
                SwitchRow("รับที่ร้าน", pickup, "ลูกค้าบอกรหัสรับ") { pickup = it }
                SwitchRow("ร้านส่งเอง", delivery, "ตั้งค่าส่งตามระยะทีหลัง") { delivery = it }
                SwitchRow("กินที่ร้าน", dinein, "สแกน QR ที่โต๊ะ") { dinein = it }
            }
            2 -> Card(gap = 14.dp) {
                Hint("ลูกค้าจะโอนเงินเข้าพร้อมเพย์ของร้านโดยตรง แอดมินจะตรวจข้อมูลก่อนร้านขึ้นในแอป")
                Field("พร้อมเพย์รับเงิน (เบอร์โทรหรือเลขบัตร)", ppId, { ppId = it }, keyboard = KeyboardType.Number)
                Field("ชื่อบัญชีพร้อมเพย์", ppName, { ppName = it })
            }
            else -> {
                Section("ตำแหน่งร้าน", "แตะแผนที่ตรงร้าน ใช้คิดค่าส่งและปุ่มนำทางของลูกค้า") { PinMap(pin, { pin = it }) }
                gift?.let { g -> GiftRow(g, "ส่งไปพร้อมใบสมัคร") { step = 0 } }
                Hint("ใส่รูปหน้าร้านและเวลาเปิด-ปิด ได้ในข้อมูลร้านระหว่างรอตรวจ")
            }
        }
        val ready = when (step) { 1 -> name.isNotBlank(); 2 -> ppId.isNotBlank() && ppName.isNotBlank(); else -> true }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            SecondaryButton("ย้อนกลับ", Modifier.weight(1f), enabled = !busy, height = 50.dp) { step-- }
            PrimaryButton(
                when (step) { 1 -> "ถัดไป: ตั้งค่ารับเงิน"; 2 -> "ถัดไป: ตำแหน่งร้าน"; else -> if (busy) "กำลังส่ง…" else "ส่งให้แอดมินตรวจ" },
                Modifier.weight(1.6f), enabled = ready && !busy,
            ) {
                if (step < 3) step++ else {
                    busy = true
                    error = null
                    launchApp(onError = { error = userMessage(it); busy = false }) {
                        Api.run("POST", "/shop", mapOf(
                            "name" to name, "description" to about, "phone" to phone, "promptpay_id" to ppId, "promptpay_name" to ppName,
                            "ref_code" to ref, "lat" to pin?.lat, "lng" to pin?.lng,
                        ))
                        quiet {
                            Api.run("PATCH", "/shop", mapOf(
                                "cuisine" to cuisine.ifEmpty { JsonNull }, "accept_pickup" to pickup, "accept_delivery" to delivery, "accept_dinein" to dinein,
                            ))
                        }
                        App.session.reload()
                        App.store.load()
                        busy = false
                    }
                }
            }
        }
    }
}

@Composable
fun CuisinePicker(value: String, onChange: (String) -> Unit) = Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
    T("ประเภทอาหารหลัก", KType.subheadline.medium(), modifier = Modifier.weight(1f))
    PickButton(value.ifEmpty { "ไม่ระบุ" }, (listOf("") + cuisines).map { c -> Item(c.ifEmpty { "ไม่ระบุ" }, c == value) { onChange(c) } }, label = "ประเภทอาหารหลัก")
}

/** ร้านที่ยังไม่อนุมัติ: สถานะใบสมัคร 3 ขั้น + สิ่งที่เตรียมได้ระหว่างรอ */
@Composable
fun PendingView() {
    val store = App.store
    var items by remember { mutableStateOf<Int?>(null) }
    LaunchedEffect(Unit) {
        store.load()
        items = quiet { Api.get<MenuResponse>("/shop/menu") }?.items?.size
    }
    Page("สถานะการสมัคร", refresh = { store.load() }, form = true) {
        val shop = store.shop ?: return@Page
        val bad = shop.status == "rejected"
        val fg = if (bad) K.colors.bad else K.colors.warn
        T(shop.name, KType.title2)
        Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(if (bad) K.colors.badBg else K.colors.warnBg).padding(14.dp), Arrangement.spacedBy(6.dp)) {
            T(when (shop.status) { "pending" -> "ส่งใบสมัครแล้ว รอทีมงานตรวจ"; "changes_requested" -> "แอดมินขอให้แก้ไขข้อมูล"; else -> "ร้านไม่ผ่านการอนุมัติ" }, KType.headline, fg)
            T(
                when (shop.status) {
                    "pending" -> "เราจะแจ้งผ่านแอปเมื่ออนุมัติ ปกติไม่เกิน 1 วันทำการ"
                    "changes_requested" -> "แก้ตามหมายเหตุแล้วทีมงานจะตรวจอีกครั้ง"
                    else -> "สอบถามเหตุผลหรือส่งข้อมูลเพิ่มได้ที่ทีมงาน"
                }, KType.subheadline, fg,
            )
            if (!shop.adminNote.isNullOrEmpty()) T("หมายเหตุจากแอดมิน: ${shop.adminNote}", KType.subheadline.semibold(), fg)
        }
        Card(gap = 14.dp) {
            StepRow("ส่งใบสมัคร", shop.createdAt?.let { BKK.dayTime(it) }.orEmpty(), true)
            StepRow("ทีมงานตรวจข้อมูล", if (shop.status == "changes_requested") "รอคุณแก้ข้อมูล" else "เช็กชื่อบัญชีพร้อมเพย์ ตำแหน่งร้าน และเมนู", false)
            StepRow("เปิดร้าน", "ร้านขึ้นในหน้าแรกของลูกค้าแถว มจพ", false)
        }
        if (!bad) PendingCode()
        T("ระหว่างรอ เตรียมร้านได้เลย", KType.headline)
        RowLabel(Icons.Filled.Restaurant, "ลงเมนูและราคา", items?.let { if (it > 0) "ลงแล้ว $it รายการ" else "ยังไม่ได้ลง" }) { App.router.select(Tab.Menu) }
        RowLabel(Icons.Filled.Schedule, "ตั้งเวลาเปิด-ปิด", if (shop.hours?.days?.any { it.isNotEmpty() } == true) "ตั้งแล้ว" else "ยังไม่ได้ตั้ง") { App.router.open("/shop/settings") }
        RowLabel(Icons.Filled.Image, "ใส่รูปหน้าร้าน", if (shop.imageUrl != null) "ใส่แล้ว" else "ภาพแนวนอน 16:9") { App.router.open("/shop/settings") }
        SecondaryButton("ถามทีมงาน") { App.router.open("/shop/support") }
    }
}

@Composable
private fun StepRow(title: String, sub: String, done: Boolean) = Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
    Ic(if (done) Icons.Filled.CheckCircle else Icons.Filled.RadioButtonUnchecked, 22.dp, if (done) K.colors.ok else K.colors.muted)
    Column {
        T(title, KType.subheadline.semibold())
        if (sub.isNotEmpty()) Hint(sub)
    }
}
