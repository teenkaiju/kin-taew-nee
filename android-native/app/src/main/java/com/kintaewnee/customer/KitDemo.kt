package com.kintaewnee.customer

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.runtime.*
import com.kintaewnee.customer.ui.components.*

@Composable
fun KitDemo(v: String, shop: Boolean) {
    var a by remember { mutableStateOf("may@example.com") }
    var p by remember { mutableStateOf("khao1234") }
    var c by remember { mutableStateOf("4829") }
    var w by remember { mutableStateOf(1) }
    val hero = mapOf("open" to PintoMood.Open, "login" to PintoMood.Idle, "busy" to PintoMood.Busy, "error" to PintoMood.Error, "done" to PintoMood.Done)[v]
    if (hero != null) AuthStage(hero = true, mood = hero, title = if (shop) "กินแถวนี้ ร้านค้า" else "กินแถวนี้", sub = if (shop) "รับออเดอร์ ตอบแชท ดูยอดขาย" else "ข้าวหลังมอ สั่งก่อน ไปถึงได้เลย") {
        if (shop) ChoiceTiles(listOf(AuthChoice(1, Icons.Outlined.Assignment, "มีร้านแล้ว"), AuthChoice(2, Icons.Outlined.Storefront, "เปิดร้านใหม่"), AuthChoice(3, Icons.Outlined.Key, "เป็นพนักงาน")), setOf(w), { w = it })
        if (v == "error") AuthAlert("เชื่อมต่ออินเทอร์เน็ตไม่ได้ ลองใหม่อีกครั้ง")
        AuthButton(if (v == "busy") "กำลังเข้าสู่ระบบ" else "เข้าด้วย Google", {}, busy = v == "busy")
        AuthButton("ใช้อีเมล", {}, kind = AuthKind.Line)
        AuthButton("ดูร้านก่อน", {}, kind = AuthKind.Text)
    } else AuthStage(steps = AuthSteps(listOf("กรอกอีเมล", "ใส่รหัส", "ตกลงกัน"), if (v == "signup") 1 else 2)) {
        if (v == "signup") {
            AuthHead("สมัครสมาชิก", "กรอกอีเมล แล้วเราส่งรหัส 6 หลักไปให้", 1) {}
            AuthField("อีเมล", a, { a = it })
            AuthField("ชื่อที่แสดง", "", {}, hint = "เช่น เมย์", optional = true, note = "ร้านเห็นชื่อนี้")
            AuthField("ตั้งรหัสผ่าน", p, { p = it }, secret = true)
            PasswordRules(p)
        } else {
            AuthHead("ใส่รหัส 6 หลัก", "ส่งไปที่ may@example.com แล้ว", 2) {}
            CodeBoxes("รหัส 6 หลักจากอีเมล", c, { c = it })
            AuthNote("ดูในกล่องจดหมายขยะด้วย", Icons.Outlined.Email)
        }
        AuthFoot { AuthButton("ไปต่อ", {}, enabled = v != "off"); AuthButton("มีบัญชีแล้ว? เข้าสู่ระบบ", {}, kind = AuthKind.Text) }
    }
}
