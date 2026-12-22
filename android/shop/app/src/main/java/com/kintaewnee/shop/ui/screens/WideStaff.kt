package com.kintaewnee.shop.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.MoreHoriz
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role as Kind
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kintaewnee.shop.App
import com.kintaewnee.shop.api.Api
import com.kintaewnee.shop.api.StaffResponse
import com.kintaewnee.shop.store.Feedback
import com.kintaewnee.shop.ui.BKK
import com.kintaewnee.shop.ui.Tab
import com.kintaewnee.shop.ui.components.Ask
import com.kintaewnee.shop.ui.components.AskDialog
import com.kintaewnee.shop.ui.components.BoardButton
import com.kintaewnee.shop.ui.components.Capsule
import com.kintaewnee.shop.ui.components.ErrorBanner
import com.kintaewnee.shop.ui.components.GAP
import com.kintaewnee.shop.ui.components.Ic
import com.kintaewnee.shop.ui.components.Initial
import com.kintaewnee.shop.ui.components.Item
import com.kintaewnee.shop.ui.components.Line
import com.kintaewnee.shop.ui.components.LoadingOrError
import com.kintaewnee.shop.ui.components.LocalScreen
import com.kintaewnee.shop.ui.components.OutlineButton
import com.kintaewnee.shop.ui.components.Pill
import com.kintaewnee.shop.ui.components.PopMenu
import com.kintaewnee.shop.ui.components.Segments
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.Tone
import com.kintaewnee.shop.ui.components.ZoneTitle
import com.kintaewnee.shop.ui.components.box
import com.kintaewnee.shop.ui.components.colors
import com.kintaewnee.shop.ui.components.panel
import com.kintaewnee.shop.ui.components.rememberLoader
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.W5
import com.kintaewnee.shop.ui.theme.W6
import com.kintaewnee.shop.ui.theme.W7
import com.kintaewnee.shop.ui.theme.b

private fun positionLabel(r: String) = when (r) { "owner" -> "เจ้าของ"; "front" -> "หน้าร้าน/ครัว"; else -> "พนักงานส่ง" }
private fun positionTone(r: String) = when (r) { "owner" -> Tone.Dark; "front" -> Tone.Brand; else -> Tone.Ok }

/** ทำอะไรได้ · เจ้าของ หน้าร้าน/ครัว พนักงานส่ง (ตรงกับสิทธิ์ในเซิร์ฟเวอร์) */
private val canDo = listOf(
    "ออเดอร์และตรวจสลิป" to listOf(true, true, false),
    "งานที่มอบให้ไปส่ง" to listOf(true, true, true),
    "แชทกับลูกค้า" to listOf(true, true, true),
    "กดของหมด" to listOf(true, true, false),
    "แก้เมนูและราคา" to listOf(true, false, false),
    "ยอดขาย บัญชี คืนเงิน" to listOf(true, false, false),
    "ตั้งค่าร้านและพนักงาน" to listOf(true, false, false),
)

/** พนักงานบนจอกว้าง: รายชื่อและรหัสเชิญ | ตารางสิทธิ์ | คนที่เลือก · แบบ: S2-Staff */
@Composable
fun WideStaff() {
    val staff = rememberLoader<StaffResponse>("/shop/staff")
    val store = App.store
    val roomy = LocalScreen.current.roomy
    // คนที่เลือก ("" = เจ้าของ)
    var picked by rememberSaveable { mutableStateOf<String?>(null) }
    var ask by remember { mutableStateOf<Ask?>(null) }
    LaunchedEffect(Unit) { if (store.orders == null) store.loadOrders() }
    val d = staff.data ?: return LoadingOrError(staff.error) { staff.load() }
    val id = picked ?: d.staff.firstOrNull()?.id.orEmpty()
    val person = d.staff.firstOrNull { it.id == id }
    val run: (String, String, Map<String, Any?>) -> Unit = { method, path, body -> staff.go({ Feedback.success() }) { Api.run(method, path, body) } }
    Row(Modifier.fillMaxSize(), Arrangement.spacedBy(GAP)) {
        BoxWithConstraints(Modifier.width(if (roomy) 330.dp else 300.dp).fillMaxHeight().panel()) {
            val h = maxHeight
            Column(Modifier.verticalScroll(rememberScrollState()).heightIn(min = h).padding(start = 16.dp, end = 16.dp, top = 16.dp, bottom = 32.dp), Arrangement.spacedBy(10.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(36.dp, 40.dp).tap { App.router.root(Tab.More) }.semantics { contentDescription = "กลับไปรายการเพิ่มเติม" }, Alignment.CenterStart) { Ic(Icons.AutoMirrored.Filled.ArrowBack, 22.dp, K.colors.ink) }
                    ZoneTitle("พนักงาน ${d.staff.size + 1} คน")
                }
                PersonRow(d.owner.name, "คุณ", "owner", id.isEmpty()) { picked = "" }
                d.staff.forEach { p ->
                    val jobs = p.activeJobs ?: 0
                    PersonRow(p.name ?: "ผู้ใช้", if (p.role == "front") "เห็นออเดอร์ แชท ของหมด" else if (jobs > 0) "งานค้าง $jobs" else "ไม่มีงานค้าง", p.role, p.id == id) { picked = p.id }
                }
                ErrorBanner(staff.error)
                Spacer(Modifier.weight(1f).heightIn(min = 16.dp))
                Invite(d, !staff.busy, run)
            }
        }
        val detail: @Composable (Modifier) -> Unit = { m ->
            if (person == null) Column(m, Arrangement.spacedBy(12.dp)) {
                PersonHead(d.owner.name, K.colors.ink) { T("เจ้าของร้าน (คุณ)", b(14), K.colors.muted) }
                T(if (d.staff.isEmpty()) "ยังไม่มีพนักงาน สร้างรหัสเชิญแล้วส่งให้พนักงานได้เลย" else "เจ้าของร้านทำได้ทุกอย่าง", b(15), K.colors.muted)
            } else Detail(person, m, roomy, !staff.busy, { to ->
                val jobs = person.activeJobs ?: 0
                val change = { run("PATCH", "/shop/staff/${person.id}", mapOf("role" to to)) }
                if (person.role == "delivery" && jobs > 0) ask = Ask("เปลี่ยนตำแหน่ง ${person.name ?: "ผู้ใช้"}?", "มีงานส่งค้างอยู่ $jobs งาน เปลี่ยนตำแหน่งแล้วงานจะกลับมาที่ร้าน", "เปลี่ยนตำแหน่ง", danger = false) { change() } else change()
            }) {
                ask = Ask("เอา ${person.name ?: "ผู้ใช้"} ออกจากร้าน?", null, "เอาออก") {
                    picked = ""
                    run("POST", "/shop/staff/${person.id}/remove", emptyMap())
                }
            }
        }
        val role = person?.role ?: "owner"
        if (roomy) {
            Column(Modifier.weight(1f).fillMaxHeight().panel().verticalScroll(rememberScrollState()).padding(20.dp), Arrangement.spacedBy(12.dp)) { Matrix(role, 92.dp) }
            BoxWithConstraints(Modifier.width(318.dp).fillMaxHeight().panel()) {
                val h = maxHeight
                Box(Modifier.verticalScroll(rememberScrollState())) { detail(Modifier.fillMaxWidth().heightIn(min = h).padding(start = 18.dp, end = 18.dp, top = 18.dp, bottom = 32.dp)) }
            }
        } else Column(Modifier.weight(1f).fillMaxHeight().panel().verticalScroll(rememberScrollState()).padding(18.dp), Arrangement.spacedBy(18.dp)) {
            detail(Modifier.fillMaxWidth())
            Line()
            Matrix(role, 74.dp)
        }
    }
    AskDialog(ask) { ask = null }
}

@Composable
private fun PersonRow(name: String, sub: String, role: String, on: Boolean, onClick: () -> Unit) = Row(
    Modifier.fillMaxWidth().heightIn(min = 68.dp).tap(onClick = onClick).semantics { selected = on }.box(if (on) K.colors.brandTint else K.colors.surface, 16.dp, if (on) K.colors.brand else K.colors.hair, if (on) 2.dp else 1.dp).padding(horizontal = 12.dp, vertical = 8.dp),
    Arrangement.spacedBy(12.dp), Alignment.CenterVertically,
) {
    Initial(name, 44.dp, if (role == "owner") K.colors.ink else K.colors.shop)
    Column(Modifier.weight(1f)) {
        T(name, b(16, W7), maxLines = 1)
        T(sub, b(13), K.colors.muted, maxLines = 2)
    }
    Pill(positionLabel(role), positionTone(role))
}

@Composable
private fun Invite(d: StaffResponse, enabled: Boolean, run: (String, String, Map<String, Any?>) -> Unit) {
    val context = LocalContext.current
    var role by rememberSaveable { mutableStateOf("front") }
    var more by remember { mutableStateOf(false) }
    val create = { run("POST", "/shop/staff/invites", mapOf("role" to role)) }
    ZoneTitle("เชิญคนใหม่", 15)
    Segments(listOf("front" to "หน้าร้าน/ครัว", "delivery" to "พนักงานส่ง"), role) { role = it }
    Column(Modifier.fillMaxWidth().box(K.colors.bgSoft, 16.dp).padding(horizontal = 16.dp, vertical = 14.dp), Arrangement.spacedBy(6.dp)) {
        T("รหัสเชิญ${positionLabel(role)}", b(14, W6), K.colors.muted)
        val i = d.invites.firstOrNull { it.role == role }
        if (i == null) {
            BoardButton("สร้างรหัสเชิญ", dark = true, height = 48.dp, size = 15, enabled = enabled) { create() }
            T("ใช้ได้ครั้งเดียว ภายใน ${d.inviteHours ?: 48} ชม. พนักงานเลือก \"เข้าร่วมร้าน\" ในแอปนี้แล้วใส่รหัส", b(13), K.colors.muted)
            return@Column
        }
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
            SelectionContainer(Modifier.weight(1f)) { T(i.code, b(30, W7).copy(letterSpacing = 1.5.sp), maxLines = 1) }
            Capsule("คัดลอก", height = 44.dp, dark = true) { context.copyText(i.code) }
        }
        Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
            val left = maxOf(0, i.expiresAt - rememberNow())
            T("ใช้ได้ครั้งเดียว " + if (left >= 3600) "หมดอายุใน ${left / 3600} ชม." else "หมดอายุใน ${(left + 59) / 60} นาที", b(13), K.colors.muted, Modifier.weight(1f))
            Box {
                Box(Modifier.size(40.dp, 32.dp).tap { more = true }.semantics { contentDescription = "จัดการรหัสเชิญ" }, Alignment.Center) { Ic(Icons.Filled.MoreHoriz, 20.dp, K.colors.ink) }
                PopMenu(more, { more = false }, listOf(Item("สร้างรหัสใหม่") { create() }, Item("ยกเลิกรหัส", danger = true) { run("POST", "/shop/staff/invites/${i.code}/revoke", emptyMap()) }))
            }
        }
    }
}

@Composable
private fun Matrix(role: String, w: Dp) {
    val cols = listOf("owner" to "เจ้าของ", "front" to "หน้าร้าน\n/ครัว", "delivery" to "พนักงาน\nส่ง")
    Column {
        ZoneTitle("สิทธิ์ของแต่ละแบบ")
        T("ส่วนที่ไม่มีสิทธิ์จะไม่ขึ้นในแอปของคนนั้นเลย", b(14), K.colors.muted)
    }
    Column(Modifier.fillMaxWidth()) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            T("ทำอะไรได้", b(14, W6), K.colors.muted, Modifier.weight(1f))
            cols.forEach { (r, t) ->
                val on = r == role
                Box(Modifier.width(w).height(56.dp).clip(RoundedCornerShape(topStart = 14.dp, topEnd = 14.dp)).background(if (on) K.colors.brandTint else Color.Transparent), Alignment.Center) { T(t, b(13, W7), if (on) K.colors.brandDark else K.colors.ink, align = TextAlign.Center) }
            }
        }
        canDo.forEach { (name, can) ->
            Line()
            Row(Modifier.semantics(mergeDescendants = true) {}, verticalAlignment = Alignment.CenterVertically) {
                T(name, b(if (w > 80.dp) 16 else 15, W5), modifier = Modifier.weight(1f))
                cols.forEachIndexed { k, (r, _) ->
                    Box(Modifier.width(w).height(66.dp).background(if (r == role) K.colors.brandTint else Color.Transparent).semantics { contentDescription = "${positionLabel(r)} ${if (can[k]) "ทำได้" else "ทำไม่ได้"}" }, Alignment.Center) {
                        if (can[k]) Box(Modifier.size(28.dp).clip(CircleShape).background(K.colors.okBg), Alignment.Center) { Ic(Icons.Filled.Check, 17.dp, K.colors.ok) }
                        else Box(Modifier.size(12.dp, 2.dp).background(Color(0xFF8E8E93)))
                    }
                }
            }
        }
    }
}

@Composable
private fun PersonHead(name: String, color: Color, sub: @Composable () -> Unit) = Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
    Initial(name, 56.dp, color)
    Column {
        T(name, b(20, W7))
        sub()
    }
}

@Composable
private fun Detail(p: StaffResponse.Person, modifier: Modifier, fill: Boolean, enabled: Boolean, onRole: (String) -> Unit, onRemove: () -> Unit) = Column(modifier, Arrangement.spacedBy(12.dp)) {
    PersonHead(p.name ?: "ผู้ใช้", K.colors.shop) {
        p.createdAt?.let { T("เข้าร้านเมื่อ ${BKK.day(it)}", b(14), K.colors.muted) }
        p.email?.let { T(it, b(13), K.colors.muted, maxLines = 1) }
    }
    T("ตำแหน่ง", b(15, W7))
    listOf("front" to "ออเดอร์ แชท ของหมด", "delivery" to "เฉพาะงานที่ร้านมอบให้").forEach { (r, sub) ->
        val on = r == p.role
        Row(
            Modifier.fillMaxWidth().heightIn(min = 68.dp).selectable(on, enabled = enabled, role = Kind.RadioButton) { if (!on) onRole(r) }.box(if (on) K.colors.brandTint else K.colors.surface, 16.dp, if (on) K.colors.brand else K.colors.line, if (on) 2.dp else 1.dp).padding(horizontal = 14.dp, vertical = 8.dp),
            Arrangement.spacedBy(10.dp), Alignment.CenterVertically,
        ) {
            Box(Modifier.size(24.dp).clip(CircleShape).background(Color.White).border(if (on) 7.dp else 2.dp, if (on) K.colors.brand else Color(0xFFC9C9CE), CircleShape))
            Column {
                T(positionLabel(r), b(16, W7))
                T(sub, b(13), K.colors.muted)
            }
        }
    }
    if (p.role == "delivery") {
        val jobs = App.store.orders.orEmpty().filter { it.courierId != null && it.courierId == p.userId && it.status in setOf("preparing", "ready", "delivering") }
        if ((p.activeJobs ?: 0) > 0) T("มีงานค้าง ${p.activeJobs} งาน ถ้าเปลี่ยนตำแหน่ง งานจะกลับมาที่ร้าน", b(13), K.colors.muted)
        Line()
        T("งานที่ถืออยู่", b(15, W7))
        if (jobs.isEmpty()) T("ไม่มีงานค้าง", b(14), K.colors.muted)
        jobs.forEach { o ->
            Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
                T("#${o.code}", b(16, W7), maxLines = 1)
                T(o.boardSub, b(14), K.colors.muted, Modifier.weight(1f), maxLines = 1)
                if (o.status == "delivering") Pill("กำลังส่ง", Tone.Brand) else Pill("รอไปส่ง")
            }
        }
    }
    if (fill) Spacer(Modifier.weight(1f).heightIn(min = 16.dp))
    OutlineButton("เอาออกจากร้าน", danger = true, enabled = enabled, onClick = onRemove)
}
