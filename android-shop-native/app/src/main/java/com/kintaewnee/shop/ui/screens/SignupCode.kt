package com.kintaewnee.shop.ui.screens

import androidx.compose.animation.animateColorAsState
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kintaewnee.shop.api.Api
import com.kintaewnee.shop.api.SignupGift
import com.kintaewnee.shop.api.SignupOffer
import com.kintaewnee.shop.api.SignupReply
import com.kintaewnee.shop.auth.quiet
import com.kintaewnee.shop.launchApp
import com.kintaewnee.shop.ui.components.Card
import com.kintaewnee.shop.ui.components.ErrorBanner
import com.kintaewnee.shop.ui.components.Field
import com.kintaewnee.shop.ui.components.Page
import com.kintaewnee.shop.ui.components.PrimaryButton
import com.kintaewnee.shop.ui.components.SecondaryButton
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.TextBtn
import com.kintaewnee.shop.ui.num
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.KType
import com.kintaewnee.shop.ui.theme.bold
import com.kintaewnee.shop.ui.theme.semibold
import com.kintaewnee.shop.userMessage
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay

// โค้ดเปิดร้าน (iOS: Views/EntryViews.swift CodeStep · เว็บ: SignupCard.tsx SignupCode.tsx)

/** ผลตรวจโค้ด */
private sealed interface CodeState {
    data object Idle : CodeState
    data object Checking : CodeState
    data class Bad(val text: String) : CodeState
    data class Good(val gift: SignupGift) : CodeState
}
private val CodeState.gift: SignupGift? get() = (this as? CodeState.Good)?.gift

/** การ์ดบอกของที่ได้ เปลี่ยนตามโค้ด · base = เดือนฟรีของร้านใหม่ทุกร้าน (null = ยังไม่รู้) */
@Composable
private fun SignupCard(base: Int?, gift: SignupGift?) {
    val free = gift?.takeIf { !it.isInvite }
    val months = free?.months ?: 0
    val tokens = free?.tokens ?: 0
    val usual = base ?: 0
    val over = if (free != null) free.title?.ifEmpty { null } ?: "โค้ด ${free.code.orEmpty()} ให้คุณ" else if (usual > 0) "ร้านใหม่ทุกร้านใช้ฟรี" else "ค่าสมัครเปิดร้าน"
    val under = listOfNotNull(
        if (free == null || usual == 0) null else if (months > usual) "แทนช่วงฟรีปกติ $usual เดือน" else if (months > 0) "ร้านใหม่ทุกร้านได้ฟรี $usual เดือนอยู่แล้ว" else "และใช้ฟรี $usual เดือนเหมือนทุกร้าน",
        if (tokens > 0) "Token ใช้ลงโฆษณาในแอป" else null,
        if (gift?.isInvite == true) "ร้านเพื่อนที่ชวนจะได้ Token เมื่อร้านคุณขายได้ตามเงื่อนไข" else "เริ่มเมื่อทีมงานอนุมัติร้าน",
    ).joinToString(" · ")
    val both = months > 0 && tokens > 0
    val bg by animateColorAsState(if (gift == null) K.colors.shop else K.colors.ok, label = "signup")
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(28.dp)).background(bg).semantics(mergeDescendants = true) {}) {
        Column(Modifier.padding(start = 24.dp, end = 24.dp, top = 20.dp, bottom = 12.dp)) {
            T(over, KType.callout, Color.White)
            Row(horizontalArrangement = Arrangement.spacedBy(24.dp)) {
                if (if (free == null) usual > 0 else months > 0) Big("${if (free == null) usual else months}", if (both) "เดือนฟรี" else "เดือน", both)
                if (tokens > 0) Big(num(tokens), "Token", both)
                if (free == null && usual == 0) Big("ฟรี", "", false)
            }
        }
        Canvas(Modifier.fillMaxWidth().height(2.dp)) {
            drawLine(Color.White.copy(alpha = 0.45f), Offset(0f, size.height / 2), Offset(size.width, size.height / 2), size.height, pathEffect = PathEffect.dashPathEffect(floatArrayOf(6.dp.toPx(), 5.dp.toPx())))
        }
        T(under, KType.subheadline, Color.White, Modifier.padding(start = 24.dp, end = 24.dp, top = 12.dp, bottom = 16.dp))
    }
}

@Composable
private fun Big(n: String, unit: String, small: Boolean) = Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
    val size = if (small) 44 else 64
    T(n, KType.largeTitle.bold().copy(fontSize = size.sp, lineHeight = (size * 1.35).sp), Color.White, Modifier.alignByBaseline(), maxLines = 1)
    if (unit.isNotEmpty()) T(unit, KType.title3, Color.White, Modifier.alignByBaseline(), maxLines = 1)
}

/** ช่องใส่โค้ด ตรวจให้หลังหยุดพิมพ์ */
@Composable
private fun SignupCodeField(code: String, setCode: (String) -> Unit, state: CodeState, setState: (CodeState) -> Unit, note: String = "มีผลเมื่อทีมงานอนุมัติร้าน ไม่มีโค้ดเว้นว่างได้") {
    LaunchedEffect(code) {
        if (code.isEmpty()) return@LaunchedEffect setState(CodeState.Idle)
        setState(CodeState.Checking)
        delay(500)
        try {
            setState(CodeState.Good(Api.post<SignupGift>("/shop/code-check", mapOf("ref_code" to code)).copy(code = code)))
        } catch (e: CancellationException) { throw e } catch (e: Exception) { setState(CodeState.Bad(userMessage(e))) }
    }
    Field(
        "โค้ดจากทีมงานหรือร้านเพื่อน", code, { v -> setCode(v.uppercase().filter { it in 'A'..'Z' || it in '0'..'9' }.take(12)) },
        placeholder = "เช่น K7M2QX", keyboard = KeyboardType.Ascii, caps = KeyboardCapitalization.Characters,
        hint = when (state) {
            CodeState.Idle -> note
            CodeState.Checking -> "กำลังเช็กโค้ด…"
            is CodeState.Bad -> null
            is CodeState.Good -> if (state.gift.isInvite) "ใช้ได้ เป็นรหัสชวนจากร้านเพื่อน" else "ใช้โค้ดนี้ได้"
        },
    )
    if (state is CodeState.Bad) T(state.text, KType.footnote, K.colors.bad)
}

/** หน้าก่อนขั้นที่ 1: การ์ดเปลี่ยนตามโค้ด · ไม่มีโค้ดข้ามได้ */
@Composable
internal fun CodeStep(start: String, onBack: () -> Unit, onNext: (String, SignupGift?) -> Unit) {
    var code by rememberSaveable { mutableStateOf(start) }
    var state by remember { mutableStateOf<CodeState>(CodeState.Idle) }
    var base by remember { mutableStateOf<Int?>(null) }
    LaunchedEffect(Unit) { base = quiet { Api.get<SignupOffer>("/shop/signup-offer") }?.freeMonths }
    Page("มีโค้ดเปิดร้านไหม", onBack = onBack, form = true) {
        T("ไม่มีก็เปิดร้านได้ ข้ามไปได้เลย", KType.body, K.colors.muted)
        val gift = state.gift
        SignupCard(base, gift)
        Card { SignupCodeField(code, { code = it }, state, { state = it }, "ลืมใส่ตอนนี้ ใส่ทีหลังได้ก่อนร้านอนุมัติ") }
        PrimaryButton(if (gift != null) "ใช้โค้ดแล้วไปต่อ" else if (code.isEmpty()) "ไม่มีโค้ด เริ่มกรอกเลย" else "ข้ามโค้ดนี้ แล้วไปต่อ", enabled = state != CodeState.Checking) {
            onNext(if (gift == null) "" else code, gift)
        }
    }
}

/** สรุปโค้ดก่อนส่งใบสมัคร และในหน้ารออนุมัติ */
@Composable
internal fun GiftRow(gift: SignupGift, note: String, onChange: () -> Unit) = Row(
    Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(K.colors.okBg).padding(start = 16.dp, end = 10.dp, top = 12.dp, bottom = 12.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically,
) {
    Column(Modifier.weight(1f), Arrangement.spacedBy(2.dp)) {
        T(gift.text, KType.callout.semibold(), K.colors.ok)
        T(listOfNotNull(if (gift.isInvite) null else gift.code, note).joinToString(" · "), KType.subheadline, K.colors.ok)
    }
    TextBtn("เปลี่ยนโค้ด", color = K.colors.ok, onClick = onChange)
}

/** หน้ารออนุมัติ: โค้ดที่ใช้อยู่ หรือใส่โค้ดที่ลืมใส่ตอนสมัคร */
@Composable
internal fun PendingCode() {
    var loaded by remember { mutableStateOf(false) }
    var now by remember { mutableStateOf<SignupGift?>(null) }
    var editing by remember { mutableStateOf(false) }
    var value by rememberSaveable { mutableStateOf("") }
    var state by remember { mutableStateOf<CodeState>(CodeState.Idle) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(Unit) { quiet { Api.get<SignupReply>("/shop/signup-code") }?.let { now = it.code; loaded = true } }
    if (!loaded) return
    T("โค้ดตอนเปิดร้าน", KType.headline)
    val used = now
    if (used != null && !editing) return GiftRow(used, "มีผลเมื่อทีมงานอนุมัติร้าน") { editing = true }
    val gift = state.gift
    if (gift != null) SignupCard(null, gift)
    Card {
        SignupCodeField(value, { value = it }, state, { state = it })
        ErrorBanner(error)
        SecondaryButton("ใช้โค้ดนี้", enabled = !busy && gift != null) {
            busy = true
            error = null
            launchApp({ error = userMessage(it); busy = false }) {
                now = Api.call<SignupReply>("PUT", "/shop/signup-code", mapOf("ref_code" to value)).code
                editing = false
                value = ""
                busy = false
            }
        }
        if (editing) TextBtn("ใช้โค้ดเดิม") { editing = false }
    }
}
