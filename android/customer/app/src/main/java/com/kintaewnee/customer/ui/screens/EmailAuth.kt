package com.kintaewnee.customer.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.kintaewnee.customer.AppState
import com.kintaewnee.customer.ui.components.ErrorBanner
import com.kintaewnee.customer.ui.components.Field
import com.kintaewnee.customer.ui.components.PrimaryButton
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/** กติกาเดียวกับ shared/email-auth.ts */
private const val PASSWORD_MIN = 8
private fun weak(p: String) = p.length < PASSWORD_MIN || p.length > 72 || p.none { it.isLetter() } || p.none { it.isDigit() }
private const val WEAK_MSG = "รหัสผ่านต้องยาว 8 ตัวขึ้นไป และมีทั้งตัวอักษรและตัวเลข"

private enum class Step { LOGIN, SIGNUP, VERIFY, FORGOT, RESET }

/**
 * สมัคร / เข้าสู่ระบบ / ลืมรหัสผ่าน ด้วยอีเมล + รหัสผ่าน (เหมือน EmailAuth ในเว็บ และ EmailAuthView.swift)
 * สมัคร: อีเมล รหัสผ่าน ชื่อ → รหัส 6 หลักทางอีเมล → เข้าสู่ระบบ · เข้าสำเร็จแล้ว LoginScreen ปิดเองเมื่อมีผู้ใช้
 */
@Composable
fun EmailAuthCard() {
    val session = AppState.session
    val scope = rememberCoroutineScope()
    val c = K.colors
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
                error = e.message ?: "เชื่อมต่อไม่ได้ ลองใหม่"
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

    Column(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(K.radius)).background(c.surface).padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Text(title, style = KType.headline, color = c.ink)
        notice?.let { Text(it, style = KType.subheadline, color = c.muted) }
        ErrorBanner(error)
        if (!codeStep) Field(email, { email = it }, "อีเมล", keyboard = KeyboardType.Email)
        if (step == Step.SIGNUP) Field(name, { name = it }, "ชื่อที่แสดง (ไม่บังคับ)")
        if (codeStep) Field(code, { v -> code = v.filter { it.isDigit() }.take(6) }, "รหัส 6 หลักจากอีเมล", keyboard = KeyboardType.NumberPassword)
        if (step == Step.LOGIN || step == Step.SIGNUP || step == Step.RESET) {
            Field(password, { password = it }, if (step == Step.RESET) "รหัสผ่านใหม่" else "รหัสผ่าน", password = true)
            if (step != Step.LOGIN) Text("อย่างน้อย $PASSWORD_MIN ตัว มีทั้งตัวอักษรและตัวเลข", style = KType.footnote, color = c.muted)
        }
        PrimaryButton(button, { submit() }, enabled = !busy)
        if (codeStep) {
            TextButton(
                onClick = {
                    act {
                        if (step == Step.VERIFY) session.emailSignup(mail, password, name.trim()) else session.emailForgot(mail)
                        wait = 60
                        notice = "ส่งรหัสใหม่แล้ว"
                    }
                },
                enabled = !busy && wait == 0,
                modifier = Modifier.fillMaxWidth(),
            ) { Text(if (wait > 0) "ขอรหัสใหม่ได้ใน $wait วินาที" else "ขอรหัสใหม่", color = c.brand, style = KType.callout) }
        }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            if (step == Step.LOGIN) {
                TextButton(onClick = { go(Step.SIGNUP) }) { Text("ยังไม่มีบัญชี? สมัครสมาชิก", color = c.brand, style = KType.footnote) }
                TextButton(onClick = { go(Step.FORGOT) }) { Text("ลืมรหัสผ่าน", color = c.brand, style = KType.footnote) }
            } else {
                TextButton(onClick = { go(Step.LOGIN) }) { Text("มีบัญชีแล้ว? เข้าสู่ระบบ", color = c.brand, style = KType.footnote) }
            }
        }
        if (step == Step.LOGIN) {
            Text("เคยเข้าด้วย Google? ใช้ปุ่ม Google ได้เลย หรือกดลืมรหัสผ่านเพื่อตั้งรหัสผ่านให้บัญชีเดิม", style = KType.footnote, color = c.muted)
        }
    }
}
