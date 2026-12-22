package com.kintaewnee.shop.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.kintaewnee.shop.App
import com.kintaewnee.shop.ui.components.Card
import com.kintaewnee.shop.ui.components.ErrorBanner
import com.kintaewnee.shop.ui.components.Field
import com.kintaewnee.shop.ui.components.Hint
import com.kintaewnee.shop.ui.components.PrimaryButton
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.KType
import com.kintaewnee.shop.userMessage
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/** กติกาเดียวกับ shared/email-auth.ts */
private const val PASSWORD_MIN = 8
private fun weak(p: String) = p.length < PASSWORD_MIN || p.length > 72 || p.none { it.isLetter() } || p.none { it.isDigit() }
private const val WEAK_MSG = "รหัสผ่านต้องยาว 8 ตัวขึ้นไป และมีทั้งตัวอักษรและตัวเลข"

private enum class Step { LOGIN, SIGNUP, VERIFY, FORGOT, RESET }

/**
 * แอปร้านค้า: สมัคร / เข้าสู่ระบบ / ลืมรหัสผ่าน ด้วยอีเมล + รหัสผ่าน (เหมือนแอปลูกค้าและเว็บ)
 * เข้าสำเร็จ = Session.reload() แล้วหน้าเข้าร้านพาไปขั้นถัดไปเอง (ข้อกำหนด ชื่อ สมัครร้าน/รหัสเชิญ)
 */
@Composable
fun EmailAuthCard() {
    val session = App.session
    val scope = rememberCoroutineScope()
    var step by remember { mutableStateOf(Step.LOGIN) }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var name by remember { mutableStateOf("") }
    var code by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var notice by remember { mutableStateOf<String?>(null) }
    var wait by remember { mutableIntStateOf(0) }
    LaunchedEffect(wait) {
        if (wait > 0) {
            delay(1000)
            wait -= 1
        }
    }

    fun go(s: Step) {
        step = s
        error = null
        notice = null
        code = ""
    }

    fun act(work: suspend () -> Unit) {
        scope.launch {
            busy = true
            error = null
            try {
                work()
            } catch (e: Exception) {
                error = userMessage(e)
            } finally {
                busy = false
            }
        }
    }

    val mail = email.trim()
    val codeStep = step == Step.VERIFY || step == Step.RESET

    fun submit() {
        when (step) {
            Step.LOGIN -> act { session.emailLogin(mail, password) }
            Step.SIGNUP -> if (weak(password)) error = WEAK_MSG else act {
                session.emailSignup(mail, password, name.trim())
                go(Step.VERIFY)
                wait = 60
                notice = "ส่งรหัส 6 หลักไปที่ $mail แล้ว (ดูในกล่องจดหมายขยะด้วย)"
            }
            Step.VERIFY -> act { session.emailVerify(mail, code) }
            Step.FORGOT -> act {
                session.emailForgot(mail)
                go(Step.RESET)
                password = ""
                wait = 60
                notice = "ถ้า $mail มีบัญชีอยู่ เราส่งรหัส 6 หลักไปให้แล้ว"
            }
            Step.RESET -> if (weak(password)) error = WEAK_MSG else act { session.emailReset(mail, code, password) }
        }
    }

    val title = when (step) {
        Step.LOGIN -> "เข้าสู่ระบบด้วยอีเมล"
        Step.SIGNUP -> "สมัครสมาชิกด้วยอีเมล"
        Step.VERIFY -> "ยืนยันอีเมล"
        Step.FORGOT -> "ลืมรหัสผ่าน"
        Step.RESET -> "ตั้งรหัสผ่านใหม่"
    }
    val button = if (busy) "กำลังดำเนินการ…" else when (step) {
        Step.LOGIN -> "เข้าสู่ระบบ"
        Step.SIGNUP -> "สมัครและรับรหัสทางอีเมล"
        Step.VERIFY -> "ยืนยันและเข้าสู่ระบบ"
        Step.FORGOT -> "ส่งรหัสไปที่อีเมล"
        Step.RESET -> "ตั้งรหัสผ่านใหม่และเข้าสู่ระบบ"
    }

    @Composable
    fun Link(text: String, onClick: () -> Unit) =
        T(text, KType.subheadline, K.colors.brand, Modifier.tap(onClick = onClick).padding(vertical = 6.dp))

    Card(gap = 12.dp) {
        T(title, KType.headline)
        notice?.let { Hint(it) }
        ErrorBanner(error)
        if (!codeStep) Field("อีเมล", email, { email = it }, keyboard = KeyboardType.Email, caps = KeyboardCapitalization.None)
        if (step == Step.SIGNUP) Field("ชื่อที่แสดง (ไม่บังคับ)", name, { name = it })
        if (codeStep) Field("รหัส 6 หลักจากอีเมล", code, { v -> code = v.filter { it.isDigit() }.take(6) }, keyboard = KeyboardType.NumberPassword)
        if (step == Step.LOGIN || step == Step.SIGNUP || step == Step.RESET) {
            Field(
                if (step == Step.RESET) "รหัสผ่านใหม่" else "รหัสผ่าน", password, { password = it },
                keyboard = KeyboardType.Password, caps = KeyboardCapitalization.None, secret = PasswordVisualTransformation(),
                hint = if (step == Step.LOGIN) null else "อย่างน้อย $PASSWORD_MIN ตัว มีทั้งตัวอักษรและตัวเลข",
            )
        }
        PrimaryButton(button, enabled = !busy) { submit() }
        if (codeStep) {
            val label = if (wait > 0) "ขอรหัสใหม่ได้ใน $wait วินาที" else "ขอรหัสใหม่"
            T(
                label, KType.subheadline, if (busy || wait > 0) K.colors.muted else K.colors.brand,
                Modifier.fillMaxWidth().tap(enabled = !busy && wait == 0) {
                    act {
                        if (step == Step.VERIFY) session.emailSignup(mail, password, name.trim()) else session.emailForgot(mail)
                        wait = 60
                        notice = "ส่งรหัสใหม่แล้ว"
                    }
                }.padding(vertical = 8.dp),
                align = TextAlign.Center,
            )
        }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            if (step == Step.LOGIN) {
                Link("ยังไม่มีบัญชี? สมัครสมาชิก") { go(Step.SIGNUP) }
                Link("ลืมรหัสผ่าน") { go(Step.FORGOT) }
            } else {
                Link("มีบัญชีแล้ว? เข้าสู่ระบบ") { go(Step.LOGIN) }
            }
        }
        if (step == Step.LOGIN) Hint("เคยเข้าด้วย Google? ใช้ปุ่ม Google ได้เลย หรือกดลืมรหัสผ่านเพื่อตั้งรหัสผ่านให้บัญชีเดิม")
    }
}
