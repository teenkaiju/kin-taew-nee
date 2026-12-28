package com.kintaewnee.shop.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.MoreHoriz
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.kintaewnee.shop.App
import com.kintaewnee.shop.api.Api
import com.kintaewnee.shop.api.BlockedCustomers
import com.kintaewnee.shop.api.DeleteCheck
import com.kintaewnee.shop.launchApp
import com.kintaewnee.shop.store.Feedback
import com.kintaewnee.shop.store.Toast
import com.kintaewnee.shop.ui.BKK
import com.kintaewnee.shop.ui.baht
import com.kintaewnee.shop.ui.components.Ask
import com.kintaewnee.shop.ui.components.AskDialog
import com.kintaewnee.shop.ui.components.Card
import com.kintaewnee.shop.ui.components.EmptyNote
import com.kintaewnee.shop.ui.components.ErrorBanner
import com.kintaewnee.shop.ui.components.Field
import com.kintaewnee.shop.ui.components.Hint
import com.kintaewnee.shop.ui.components.IconBtn
import com.kintaewnee.shop.ui.components.Initial
import com.kintaewnee.shop.ui.components.Item
import com.kintaewnee.shop.ui.components.LoadingOrError
import com.kintaewnee.shop.ui.components.Page
import com.kintaewnee.shop.ui.components.PopMenu
import com.kintaewnee.shop.ui.components.PrimaryButton
import com.kintaewnee.shop.ui.components.SecondaryButton
import com.kintaewnee.shop.ui.components.Section
import com.kintaewnee.shop.ui.components.Sheet
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.TextBtn
import com.kintaewnee.shop.ui.components.box
import com.kintaewnee.shop.ui.components.rememberLoader
import com.kintaewnee.shop.ui.num
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.KType
import com.kintaewnee.shop.ui.theme.W7
import com.kintaewnee.shop.ui.theme.b
import com.kintaewnee.shop.userMessage

// กฎสโตร์ในแอปร้านค้า: ลบบัญชี · แจ้งและบล็อกลูกค้า · แจ้งรีวิว · ลบแชท (คู่กับ SafetyViews.swift และ DeletePage / BlockedPage / CustomerActions ของเว็บ)

// ---------- ลบบัญชี ----------

private const val DELETE_WORD = "ลบบัญชี"

/** เจ้าของ = ร้านปิดถาวร · พนักงาน = ออกจากร้านให้เอง · หลังบ้านตัดสินว่าลบได้ไหม */
@Composable
fun DeleteAccountPage() {
    val check = rememberLoader<DeleteCheck>("/account/delete-check?with_shop=1")
    var typed by remember { mutableStateOf("") }
    var ask by remember { mutableStateOf<Ask?>(null) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val c = check.data
    Page("ลบบัญชี", { check.load() }, form = true) {
        if (c == null) {
            LoadingOrError(check.error) { check.load() }
            return@Page
        }
        val s = c.shop
        val owner = s?.role == "owner"
        Section(if (owner) "ร้าน ${s?.name.orEmpty()} จะปิดถาวร" else "สิ่งที่จะหายไป") {
            val lost = buildList {
                if (s != null && owner) {
                    add("ลูกค้าไม่เห็นร้านและสั่งไม่ได้อีก เมนู โปรโมชัน และโฆษณาหายทั้งหมด")
                    if (s.tokens > 0) add("Token ที่เหลือ ${num(s.tokens)} Token หายไป ไม่คืนเป็นเงิน")
                    if (s.staff > 0) add("พนักงาน ${s.staff} คนออกจากร้านโดยอัตโนมัติ")
                    if (s.payback > 0) add("ยอดโอนคืนจากแอป ${baht(s.payback)} ยังโอนเข้าพร้อมเพย์เดิมตามรอบ")
                } else if (s != null) add("ออกจากร้าน ${s.name} ให้เอง งานส่งที่ถืออยู่กลับไปที่ร้าน")
                add("ชื่อ อีเมล เบอร์ ประวัติ และแชทของบัญชีนี้ รวมถึงฝั่งสั่งอาหาร")
                add("ออกจากระบบทุกเครื่อง กู้คืนไม่ได้")
            }
            lost.forEach { line ->
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    T("•", KType.subheadline, K.colors.muted)
                    T(line, KType.subheadline, modifier = Modifier.weight(1f))
                }
            }
        }
        val block = c.block
        if (block != null) ErrorBanner(block.error)
        else Card(gap = 12.dp) {
            Field("พิมพ์ \"$DELETE_WORD\" เพื่อยืนยัน", typed, { typed = it }, Modifier.fillMaxWidth(), DELETE_WORD)
            ErrorBanner(error)
            val go = if (owner) "ปิดร้านและลบบัญชีถาวร" else "ลบบัญชีถาวร"
            PrimaryButton(if (busy) "กำลังลบ…" else go, enabled = !busy && typed.trim() == DELETE_WORD, danger = true) {
                ask = Ask(if (owner) "ปิดร้านและลบบัญชี?" else "ลบบัญชี?", "กู้คืนไม่ได้", if (owner) "ปิดร้านและลบบัญชี" else "ลบบัญชี") {
                    busy = true
                    launchApp(onError = {
                        busy = false
                        Feedback.error()
                        error = userMessage(it)
                        launchApp { check.load() }
                    }) {
                        App.session.deleteAccount()
                        App.store.reset()
                        Toast.show("ลบบัญชีแล้ว")
                        busy = false
                    }
                }
            }
        }
    }
    AskDialog(ask) { ask = null }
}

// ---------- ลูกค้าที่บล็อก ----------

@Composable
fun BlockedPage() {
    val list = rememberLoader<BlockedCustomers>("/shop/blocked")
    Page("ลูกค้าที่บล็อก", { list.load() }, form = true) {
        val d = list.data
        if (d == null) {
            LoadingOrError(list.error) { list.load() }
            return@Page
        }
        ErrorBanner(list.error)
        if (d.customers.isEmpty()) EmptyNote("ยังไม่ได้บล็อกใคร บล็อกได้จากปุ่ม ⋯ ในห้องแชทของลูกค้า")
        d.customers.forEach { u ->
            Card { Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                Initial(u.name)
                Column(Modifier.weight(1f)) {
                    T(u.name, KType.headline, maxLines = 1)
                    Hint("บล็อกเมื่อ ${BKK.day(u.createdAt)}")
                }
                SecondaryButton("เลิกบล็อก", full = false, enabled = !list.busy) { list.go { Api.run("DELETE", "/shop/blocked/${u.id}") } }
            } }
        }
        Hint("ลูกค้าที่บล็อกสั่งร้านนี้ใหม่ไม่ได้ ออเดอร์ที่ค้างอยู่ยังทำต่อตามปกติ")
    }
}

// ---------- แจ้ง บล็อก และลบแชท ----------

/** ถามก่อนลบ แล้วลบ · หายจากร้านทุกเครื่อง ลูกค้ายังเห็น · ลูกค้าทักใหม่ = แชทกลับมา */
fun askDeleteChat(name: String, path: String, done: () -> Unit) = Ask("ลบแชทกับ $name?", "ข้อความจะหายจากร้านทุกเครื่องและเอากลับมาไม่ได้ ลูกค้ายังเห็นข้อความเดิม ถ้าลูกค้าทักมาใหม่ แชทจะกลับมา", "ลบแชท") {
    launchApp {
        Api.run("DELETE", path)
        Toast.show("ลบแชทแล้ว", good = true)
        done()
    }
}

private val customerReasons = listOf("ข้อความหยาบคายหรือคุกคาม", "สั่งแล้วไม่จ่ายหรือไม่มารับ", "สลิปปลอมหรือหลอกลวง", "สแปมหรือโฆษณา")
private val reviewReasons = listOf("ข้อความหยาบคายหรือคุกคาม", "ไม่เกี่ยวกับร้านนี้", "มีข้อมูลส่วนตัว")

/** แผ่นเลือกเหตุผลที่แจ้งทีมงาน */
@Composable
private fun ReportSheet(title: String, note: String, reasons: List<String>, path: String, onClose: () -> Unit) = Sheet(onClose, title) { close ->
    Hint(note)
    reasons.forEach { r ->
        SecondaryButton(r, height = 48.dp) {
            close()
            launchApp {
                Api.run("POST", path, mapOf("reason" to r))
                Toast.show("ส่งแล้ว ทีมงานจะตรวจ", good = true)
            }
        }
    }
}

/** ปุ่ม ⋯ บนหัวห้องแชท: ปิดเสียง แจ้งทีมงาน ลบแชท (เจ้าของและหน้าร้าน) · บล็อก (เจ้าของร้าน)
 *  path = "/shop/orders/<รหัส>" หรือ "/shop/asks/<รหัส>" · chat = ที่อยู่สำหรับลบแชท */
@Composable
fun ChatTools(path: String, name: String, chat: String, report: String = "report-customer", block: String = "block-customer", first: List<Item> = emptyList(), onChanged: () -> Unit = {}, onDeleted: () -> Unit) {
    var open by remember { mutableStateOf(false) }
    var reporting by remember { mutableStateOf(false) }
    var ask by remember { mutableStateOf<Ask?>(null) }
    Box {
        IconBtn(Icons.Filled.MoreHoriz, "ตัวเลือกแชท") { open = true }
        PopMenu(open, { open = false }, buildList {
            addAll(first)
            add(Item("แจ้งทีมงาน") { reporting = true })
            add(Item("ลบแชท", danger = true) { ask = askDeleteChat(name, chat, onDeleted) })
            if (App.store.isOwner) add(Item("บล็อกลูกค้า", danger = true) {
                ask = Ask("บล็อก $name?", "สั่งร้านนี้ใหม่ไม่ได้ ออเดอร์ที่ค้างอยู่ยังทำต่อตามปกติ เลิกบล็อกได้ในเพิ่มเติม", "บล็อกลูกค้า") {
                    launchApp {
                        Api.run("POST", "$path/$block")
                        Toast.show("บล็อก $name แล้ว", good = true)
                        onChanged()
                    }
                }
            })
        })
    }
    if (reporting) ReportSheet("แจ้งทีมงานเรื่อง $name", "ทีมงานจะเห็นเหตุผลและแชท 20 ข้อความล่าสุดของห้องนี้ ลูกค้าไม่รู้ว่าร้านแจ้ง", customerReasons, "$path/$report") { reporting = false }
    AskDialog(ask) { ask = null }
}

/** คำตอบของทีมงานใต้รีวิว (ร้านปิดหรือโดนร้องเรียน) */
@Composable
fun TeamReply(text: String?) {
    if (text.isNullOrEmpty()) return
    Column(Modifier.fillMaxWidth().box(K.colors.brandTint, 14.dp).padding(horizontal = 13.dp, vertical = 9.dp)) {
        T("ทีมงานกินแถวนี้ตอบ", b(13, W7), K.colors.brandDark)
        T(text, b(14))
    }
}

/** แจ้งรีวิวที่ผิดกติกา */
@Composable
fun ReviewFlag(orderId: String, name: String) {
    var asking by remember { mutableStateOf(false) }
    TextBtn("แจ้งรีวิวนี้", color = K.colors.muted) { asking = true }
    if (asking) ReportSheet("แจ้งรีวิวของ $name", "แจ้งได้เฉพาะรีวิวที่หยาบคาย ไม่เกี่ยวกับร้าน หรือมีข้อมูลส่วนตัว ทีมงานตรวจก่อนซ่อน", reviewReasons, "/reviews/$orderId/report") { asking = false }
}
