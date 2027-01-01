package com.kintaewnee.customer.ui.screens

import com.kintaewnee.customer.ui.components.CopyButton
import android.content.Intent
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.outlined.AddPhotoAlternate
import androidx.compose.material.icons.outlined.CardGiftcard
import androidx.compose.material.icons.outlined.ReportProblem
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.RadioButton
import androidx.compose.material3.RadioButtonDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import coil.imageLoader
import com.kintaewnee.customer.AppState
import com.kintaewnee.customer.Config
import com.kintaewnee.customer.api.Api
import com.kintaewnee.customer.api.Diet
import com.kintaewnee.customer.api.DietResponse
import com.kintaewnee.customer.api.NotifyPrefsResponse
import com.kintaewnee.customer.api.Invite
import com.kintaewnee.customer.api.NotifyPrefs
import com.kintaewnee.customer.api.OrderRow
import com.kintaewnee.customer.api.OrdersResponse
import com.kintaewnee.customer.api.Problem
import com.kintaewnee.customer.api.ProblemCreated
import com.kintaewnee.customer.api.ProblemKinds
import com.kintaewnee.customer.api.ProblemsResponse
import com.kintaewnee.customer.api.notReady
import com.kintaewnee.customer.api.putJson
import com.kintaewnee.customer.store.AppPrefs
import com.kintaewnee.customer.store.ImageEncoder
import com.kintaewnee.customer.store.Sounds
import com.kintaewnee.customer.ui.LocalNav
import com.kintaewnee.customer.ui.components.LocalScreen
import com.kintaewnee.customer.ui.Labels
import com.kintaewnee.customer.ui.Routes
import com.kintaewnee.customer.ui.baht
import com.kintaewnee.customer.ui.components.Chip
import com.kintaewnee.customer.ui.components.EmptyState
import com.kintaewnee.customer.ui.components.ErrorBanner
import com.kintaewnee.customer.ui.components.Field
import com.kintaewnee.customer.ui.components.InfoDialog
import com.kintaewnee.customer.ui.components.ListButton
import com.kintaewnee.customer.ui.components.ListRow
import com.kintaewnee.customer.ui.components.ListSection
import com.kintaewnee.customer.ui.components.ListToggle
import com.kintaewnee.customer.ui.components.Loading
import com.kintaewnee.customer.ui.components.NoteBox
import com.kintaewnee.customer.ui.components.PrimaryButton
import com.kintaewnee.customer.ui.components.SettingsLinkButton
import com.kintaewnee.customer.ui.components.Tone
import com.kintaewnee.customer.ui.components.TopBar
import com.kintaewnee.customer.ui.components.backAction
import com.kintaewnee.customer.ui.components.rememberLocationRequest
import com.kintaewnee.customer.ui.nowSec
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType
import com.kintaewnee.customer.ui.theme.semibold
import kotlinx.coroutines.launch

@Composable
private fun Page(title: String, content: @Composable () -> Unit) {
    Column(Modifier.fillMaxSize().background(K.colors.bgSoft)) {
        TopBar(title, onBack = backAction())
        content()
    }
}

// ---------------- ข้อมูลการกิน ----------------

/** โหลดข้อมูลการกิน: เซิร์ฟเวอร์ก่อน ถ้ายังไม่มี endpoint ใช้ที่เก็บในเครื่อง · คืน (ข้อมูล, เก็บที่เซิร์ฟเวอร์ได้ไหม) */
internal suspend fun loadDiet(): Pair<Diet, Boolean> {
    try {
        return Api.get<DietResponse>("/account/diet").diet to true
    } catch (e: Exception) {
        if (!e.notReady) throw e
    }
    val local = AppPrefs.dietJson?.let { runCatching { Api.json.decodeFromString(Diet.serializer(), it) }.getOrNull() }
    return (local ?: Diet()) to false
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun AcctDietScreen() {
    val c = K.colors
    val scope = rememberCoroutineScope()
    var diet by remember { mutableStateOf<Diet?>(null) }
    var server by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf<String?>(null) }
    var saving by remember { mutableStateOf(false) }
    var saved by remember { mutableStateOf(false) }
    var custom by remember { mutableStateOf("") }
    LaunchedEffect(Unit) {
        try { val (d, s) = loadDiet(); diet = d; server = s } catch (e: Exception) { error = e.message }
    }
    fun change(d: Diet) { diet = d; saved = false }

    Page("ข้อมูลการกิน") {
        val d = diet
        if (d == null) { if (error != null) ErrorBanner(error, Modifier.padding(16.dp)) else Loading(); return@Page }
        Column(Modifier.verticalScroll(rememberScrollState()).padding(bottom = 24.dp)) {
            Text(
                "เก็บไว้ที่นี่ ตอนสั่งคุณเลือกเองว่าจะส่งให้ร้านไหม",
                style = KType.subheadline, color = c.muted, modifier = Modifier.padding(horizontal = 20.dp, vertical = 8.dp),
            )
            ListSection("แพ้อาหาร") {
                FlowRow(Modifier.fillMaxWidth().padding(12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    (Diet.allergyChoices + d.allergies.filter { it !in Diet.allergyChoices }).forEach { a ->
                        Chip(a, a in d.allergies) { change(d.copy(allergies = if (a in d.allergies) d.allergies - a else d.allergies + a)) }
                    }
                }
                Row(Modifier.padding(start = 12.dp, end = 12.dp, bottom = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Field(custom, { custom = it.take(30) }, "เพิ่มเอง", Modifier.weight(1f))
                    TextButton(enabled = custom.isNotBlank(), onClick = {
                        val v = custom.trim()
                        if (v !in d.allergies) change(d.copy(allergies = d.allergies + v))
                        custom = ""
                    }) { Text("เพิ่ม", color = c.brand) }
                }
            }
            ListSection("ความเผ็ด") {
                Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Diet.spiceChoices.forEach { (k, label) -> Chip(label, d.spice == k) { change(d.copy(spice = if (d.spice == k) null else k)) } }
                }
            }
            ListSection("แบบการกิน") {
                Diet.dietChoices.forEachIndexed { i, s ->
                    ListToggle(s, s in d.diets, { on -> change(d.copy(diets = if (on) d.diets + s else d.diets - s)) }, divider = i < Diet.dietChoices.lastIndex)
                }
            }
            Field(d.note, { change(d.copy(note = it.take(120))) }, "หมายเหตุอื่น ๆ (ไม่ใส่ก็ได้)", Modifier.padding(horizontal = 16.dp, vertical = 8.dp))
            if (!d.isEmpty) {
                ListSection("ตัวอย่างตอนสั่ง") {
                    ListRow(divider = false) {
                        Column(Modifier.weight(1f)) {
                            Text("ส่งข้อมูลการกินให้ร้าน", style = KType.body, color = c.ink)
                            Text(d.text(), style = KType.footnote, color = c.muted)
                        }
                    }
                }
            }
            NoteBox("ร้านใช้ครัวร่วมกัน อาจมีส่วนผสมปนได้ ถ้าแพ้รุนแรงทักแชทถามร้านก่อนสั่ง", Tone.Warn, Modifier.padding(horizontal = 16.dp, vertical = 8.dp))
            if (!server) Text("ตอนนี้เก็บไว้ในเครื่องนี้เท่านั้น", style = KType.footnote, color = c.muted, modifier = Modifier.padding(horizontal = 20.dp))
            if (error != null) ErrorBanner(error, Modifier.padding(horizontal = 16.dp))
            Box(Modifier.padding(16.dp)) {
                PrimaryButton(if (saving) "กำลังบันทึก…" else if (saved) "บันทึกแล้ว" else "บันทึก", {
                    scope.launch {
                        saving = true
                        try {
                            if (server) Api.putJson("/account/diet", d.toMap())
                            else AppPrefs.dietJson = Api.json.encodeToString(Diet.serializer(), d)
                            saved = true; error = null
                        } catch (e: Exception) { error = e.message } finally { saving = false }
                    }
                }, enabled = !saving && !saved)
            }
        }
    }
}

// ---------------- ชวนเพื่อน ----------------

@Composable
fun AcctInviteScreen() {
    val c = K.colors
    val ctx = LocalContext.current
    var inv by remember { mutableStateOf<Invite?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(Unit) {
        try { inv = Api.get<Invite>("/account/invite") } catch (e: Exception) { if (e.notReady) inv = Invite(enabled = false) else error = e.message }
    }
    Page("ชวนเพื่อน") {
        val i = inv
        if (i == null) { if (error != null) ErrorBanner(error, Modifier.padding(16.dp)) else Loading(); return@Page }
        if (!i.enabled) { EmptyState("ตอนนี้ยังไม่เปิดชวนเพื่อน", "เปิดเมื่อไรจะแจ้งให้ทราบ", Icons.Outlined.CardGiftcard); return@Page }
        Column(Modifier.verticalScroll(rememberScrollState()).padding(bottom = 24.dp)) {
            Column(
                Modifier.padding(16.dp).fillMaxWidth().clip(RoundedCornerShape(K.radius)).background(c.brand).padding(20.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Icon(Icons.Outlined.CardGiftcard, null, tint = Color.White, modifier = Modifier.size(36.dp))
                Text("ชวนเพื่อนมาสั่ง ได้ส่วนลดทั้งคู่", style = KType.title2, color = Color.White)
                Text(
                    "เพื่อนได้ลด ${baht(i.friendAmount)} ออเดอร์แรก" + (if (i.minOrder > 0) " (สั่งครบ ${baht(i.minOrder)})" else "") +
                        " คุณได้โค้ดลด ${baht(i.rewardAmount)} เมื่อเพื่อนรับอาหารแล้ว",
                    style = KType.subheadline, color = Color.White.copy(alpha = 0.92f),
                )
            }
            ListSection("โค้ดของคุณ") {
                ListRow(divider = false) {
                    Text(i.code, style = KType.title2.semibold(), color = c.ink, modifier = Modifier.weight(1f))
                    CopyButton(i.code)
                }
            }
            Box(Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
                PrimaryButton("แชร์ให้เพื่อน", {
                    val text = "มาสั่งข้าวแถวมจพ.กับกินแถวนี้ ใส่โค้ด ${i.code} ลด ${baht(i.friendAmount)} ออเดอร์แรก\n${Config.SITE_ORIGIN}"
                    ctx.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), "ชวนเพื่อน"))
                }, orange = true)
            }
            ListSection("ทำยังไง") {
                listOf("ส่งโค้ดให้เพื่อน", "เพื่อนใส่โค้ดตอนสั่งครั้งแรก", "เพื่อนรับอาหารแล้ว คุณได้โค้ดส่วนลด").forEachIndexed { n, s ->
                    ListRow(divider = n < 2) {
                        Box(Modifier.size(26.dp).clip(CircleShape).background(c.fill), contentAlignment = Alignment.Center) { Text("${n + 1}", style = KType.footnote.semibold(), color = c.ink) }
                        Text(s, style = KType.body, color = c.ink)
                    }
                }
            }
            ListSection("ชวนแล้ว ${i.invitedCount} คน · สำเร็จ ${i.completed} คน") {
                if (i.invited.isEmpty()) ListRow(divider = false) { Text("ยังไม่มีเพื่อนใช้โค้ดของคุณ", style = KType.subheadline, color = c.muted) }
                i.invited.forEachIndexed { n, f ->
                    ListRow(divider = n < i.invited.lastIndex) {
                        Text(f.name, style = KType.body, color = c.ink, modifier = Modifier.weight(1f))
                        Text(
                            if (f.state == "completed") "สำเร็จ ได้รางวัลแล้ว" else "สั่งแล้ว รอรับอาหาร",
                            style = KType.subheadline, color = if (f.state == "completed") c.ok else c.muted,
                        )
                    }
                }
            }
            Text(
                "ส่วนลดนี้กินแถวนี้จ่ายเอง ร้านได้เงินเต็มราคา · ใช้ได้กับผู้ใช้ใหม่ครั้งเดียว" + (if (i.rewardDays > 0) " · โค้ดรางวัลใช้ได้ ${i.rewardDays} วัน" else ""),
                style = KType.footnote, color = c.muted, modifier = Modifier.padding(horizontal = 20.dp, vertical = 4.dp),
            )
        }
    }
}

// ---------------- แจ้งปัญหาออเดอร์ ----------------

@Composable
fun AcctProblemScreen(orderId: String?) {
    val c = K.colors
    val ctx = LocalContext.current
    val nav = LocalNav.current
    val scope = rememberCoroutineScope()
    var orders by remember { mutableStateOf<List<OrderRow>?>(null) }
    var picked by remember { mutableStateOf<String?>(orderId) }
    var picking by remember { mutableStateOf(false) }
    var kind by remember { mutableStateOf<String?>(null) }
    var detail by remember { mutableStateOf("") }
    val photos = remember { mutableStateListOf<Uri>() }
    var sending by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var done by remember { mutableStateOf(false) }
    var ready by remember { mutableStateOf(true) }
    var mine by remember { mutableStateOf<List<Problem>>(emptyList()) }
    val pick = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri: Uri? -> if (uri != null && photos.size < ProblemKinds.MAX_PHOTOS) photos.add(uri) }

    suspend fun loadMine() {
        try { mine = Api.get<ProblemsResponse>("/account/problems").problems } catch (e: Exception) { if (e.notReady) ready = false }
    }
    LaunchedEffect(Unit) {
        val since = nowSec() - ProblemKinds.WINDOW_DAYS * 86400L
        orders = runCatching { Api.get<OrdersResponse>("/orders").orders.filter { it.status != "pending_payment" && it.createdAt >= since } }.getOrDefault(emptyList())
        if (picked == null) picked = orders?.firstOrNull()?.id
        loadMine()
    }
    Page("แจ้งปัญหาออเดอร์") {
        val list = orders
        if (list == null) { Loading(); return@Page }
        if (list.isEmpty() && orderId == null) { EmptyState("ยังไม่มีออเดอร์ให้แจ้ง", "ถ้ามีเรื่องอื่น ติดต่อทีมได้ที่ติดต่อและช่วยเหลือ", Icons.Outlined.ReportProblem); return@Page }
        val o = list.firstOrNull { it.id == picked }
        Column(Modifier.verticalScroll(rememberScrollState()).padding(bottom = 24.dp)) {
            ListSection("ออเดอร์") {
                ListRow(divider = false) {
                    Column(Modifier.weight(1f)) {
                        Text(o?.shopName ?: "ออเดอร์ที่เลือก", style = KType.body.semibold(), color = c.ink)
                        if (o != null) Text("#${o.code} · ${baht(o.total)} · ${dayText(o.createdAt, true)}", style = KType.footnote, color = c.muted)
                    }
                    if (list.size > 1) TextButton(onClick = { picking = true }) { Text("เปลี่ยน", color = c.brand) }
                }
            }
            ListSection("เกิดอะไรขึ้น") {
                ProblemKinds.all.forEachIndexed { i, (k, label) ->
                    ListRow(onClick = { kind = k }, divider = i < ProblemKinds.all.lastIndex) {
                        RadioButton(selected = kind == k, onClick = { kind = k }, colors = RadioButtonDefaults.colors(selectedColor = c.brand))
                        Text(label, style = KType.body, color = c.ink)
                    }
                }
            }
            Field(detail, { detail = it.take(500) }, if (kind == "other") "เล่าเพิ่มเติม" else "เล่าเพิ่มเติม (ไม่ใส่ก็ได้)", Modifier.padding(horizontal = 16.dp, vertical = 8.dp), singleLine = false, minLines = 3)
            Row(Modifier.padding(horizontal = 16.dp, vertical = 4.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                photos.forEach { u ->
                    Box(Modifier.size(64.dp).clip(RoundedCornerShape(10.dp))) {
                        AsyncImage(u, null, modifier = Modifier.fillMaxSize(), contentScale = androidx.compose.ui.layout.ContentScale.Crop)
                        IconButton(onClick = { photos.remove(u) }, modifier = Modifier.size(24.dp).align(Alignment.TopEnd).background(Color.Black.copy(alpha = 0.5f), CircleShape)) {
                            Icon(Icons.Filled.Close, "เอารูปออก", tint = Color.White, modifier = Modifier.size(14.dp))
                        }
                    }
                }
                if (photos.size < ProblemKinds.MAX_PHOTOS) {
                    Box(
                        Modifier.size(64.dp).clip(RoundedCornerShape(10.dp)).background(c.fill)
                            .clickable { pick.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) },
                        contentAlignment = Alignment.Center,
                    ) { Icon(Icons.Outlined.AddPhotoAlternate, "แนบรูป", tint = c.muted) }
                }
            }
            Text("แนบรูปได้ไม่เกิน 4 รูป", style = KType.footnote, color = c.muted, modifier = Modifier.padding(horizontal = 20.dp))
            if (!ready) NoteBox("ส่งเรื่องในแอปยังเปิดใช้ไม่ได้ ทักแชทกับร้านจากหน้าออเดอร์ หรือติดต่อทีมได้ก่อน", Tone.Warn, Modifier.padding(16.dp))
            if (error != null) ErrorBanner(error, Modifier.padding(horizontal = 16.dp))
            Box(Modifier.padding(16.dp)) {
                PrimaryButton(if (sending) "กำลังส่ง…" else "ส่งเรื่องให้ร้าน", {
                    val id = picked ?: return@PrimaryButton
                    val k = kind ?: return@PrimaryButton
                    scope.launch {
                        sending = true; error = null
                        try {
                            Api.post<ProblemCreated>("/orders/$id/problem", mapOf("category" to k, "body" to detail.trim()))
                            // รูปประกอบส่งเข้าแชทของออเดอร์ ร้านเห็นต่อจากการ์ดแจ้งปัญหา
                            photos.forEach { u -> Api.uploadPhoto("/orders/$id/messages/photo", ImageEncoder.chatPhoto(ctx, u)) }
                            done = true; kind = null; detail = ""; photos.clear(); loadMine()
                        } catch (e: Exception) { error = if (e.notReady) NOT_READY else e.message } finally { sending = false }
                    }
                }, orange = true, enabled = !sending && picked != null && kind != null && (kind != "other" || detail.isNotBlank()))
            }
            Text(
                "ร้านจะเห็นเรื่องนี้ในแชทของออเดอร์ ถ้าร้านไม่ตอบภายใน 24 ชั่วโมง ทีมกินแถวนี้จะเข้ามาช่วยดูให้",
                style = KType.footnote, color = c.muted, modifier = Modifier.padding(horizontal = 20.dp),
            )
            if (mine.isNotEmpty()) {
                ListSection("เรื่องที่แจ้งไว้") {
                    mine.forEachIndexed { i, p ->
                        ListRow(onClick = { nav.navigate(Routes.order(p.orderId)) }, divider = i < mine.lastIndex) {
                            Column(Modifier.weight(1f)) {
                                Text("${p.shopName} · ${p.title}", style = KType.body, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                Text("#${p.code} · ${dayText(p.createdAt)}", style = KType.footnote, color = c.muted)
                            }
                            Text(
                                p.statusText,
                                style = KType.footnote.semibold(), color = if (p.status == "closed") c.muted else c.brand,
                            )
                        }
                    }
                }
            }
        }
    }
    if (picking) {
        AlertDialog(
            onDismissRequest = { picking = false },
            containerColor = c.surface,
            title = { Text("เลือกออเดอร์", style = KType.headline, color = c.ink) },
            text = {
                Column(Modifier.verticalScroll(rememberScrollState())) {
                    orders.orEmpty().take(20).forEach { r ->
                        Row(Modifier.fillMaxWidth().clickable { picked = r.id; picking = false }.padding(vertical = 10.dp)) {
                            Column(Modifier.weight(1f)) {
                                Text(r.shopName, style = KType.body, color = c.ink)
                                Text("#${r.code} · ${Labels.status(r.status)} · ${dayText(r.createdAt)}", style = KType.footnote, color = c.muted)
                            }
                            Text(baht(r.total), style = KType.subheadline, color = c.ink)
                        }
                    }
                }
            },
            confirmButton = { TextButton(onClick = { picking = false }) { Text("ปิด", color = c.ink) } },
        )
    }
    if (done) InfoDialog("ส่งเรื่องแล้ว", "ร้านจะตอบในแชทของออเดอร์ ถ้าไม่ตอบใน 24 ชั่วโมง ทีมจะเข้ามาช่วย") { done = false }
}

// ---------------- การแจ้งเตือน ----------------

@Composable
fun AcctNotifyScreen() {
    val c = K.colors
    val scope = rememberCoroutineScope()
    var prefs by remember { mutableStateOf<NotifyPrefs?>(null) }
    var ready by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(Unit) {
        try { prefs = Api.get<NotifyPrefsResponse>("/account/notify-prefs").prefs } catch (e: Exception) {
            if (e.notReady) { ready = false; prefs = NotifyPrefs() } else error = e.message
        }
    }
    fun save(next: NotifyPrefs) {
        val old = prefs
        prefs = next
        scope.launch {
            try { Api.putJson("/account/notify-prefs", next.toMap()); error = null } catch (e: Exception) { prefs = old; error = e.message }
        }
    }
    if (!LocalScreen.current.wide) { PhoneNotify(prefs, ready, error, ::save); return }
    Page("การแจ้งเตือน") {
        Column(Modifier.verticalScroll(rememberScrollState()).padding(bottom = 24.dp)) {
            ListSection(footer = "แจ้งเตือนทุกอย่างดูย้อนหลังได้ที่กระดิ่งหน้าแรก") { PushSettingRow() }
            val p = prefs
            if (p == null) { if (error != null) ErrorBanner(error, Modifier.padding(16.dp)) else Loading(); return@Column }
            if (!ready) {
                ListSection("แจ้งเรื่องอะไรบ้าง", footer = "ตอนนี้แจ้งเตือนสถานะออเดอร์และแชทเสมอ เลือกทีละเรื่องยังเปิดใช้ไม่ได้") {
                    ListRow(divider = true) { Text("สถานะออเดอร์", style = KType.body, color = c.ink, modifier = Modifier.weight(1f)); Text("เปิด", style = KType.subheadline, color = c.muted) }
                    ListRow(divider = false) { Text("ข้อความแชท", style = KType.body, color = c.ink, modifier = Modifier.weight(1f)); Text("เปิด", style = KType.subheadline, color = c.muted) }
                }
                return@Column
            }
            ListSection("แจ้งเรื่องอะไรบ้าง", footer = "ปิดแล้วยังดูย้อนหลังได้ที่กระดิ่ง · เรื่องเงินคืนและเรื่องที่แจ้งปัญหาไว้แจ้งเสมอ") {
                ListToggle("สถานะออเดอร์", p.order, { save(p.copy(order = it)) })
                ListToggle("ข้อความแชท", p.chat, { save(p.copy(chat = it)) })
                ListToggle("จับฉลากรายวัน", p.dailySpin, { save(p.copy(dailySpin = it)) })
                ListToggle("ให้คะแนนหลังกิน", p.review, { save(p.copy(review = it)) })
                ListToggle("ร้านโปรดเปิดร้าน", p.favOpen, { save(p.copy(favOpen = it)) })
                ListToggle("โค้ดส่วนลดและโปรโมชัน", p.promo, { save(p.copy(promo = it)) }, divider = false)
            }
            if (error != null) ErrorBanner(error, Modifier.padding(horizontal = 16.dp))
        }
    }
}

// ---------------- ตั้งค่าแอป ----------------

@Composable
fun AcctSettingsScreen() {
    val c = K.colors
    val ctx = LocalContext.current
    val theme by AppPrefs.theme.collectAsState()
    val haptics by AppPrefs.haptics.collectAsState()
    val sound by AppPrefs.sound.collectAsState()
    val denied by AppState.location.denied.collectAsState()
    var hasLoc by remember { mutableStateOf(AppState.location.hasPermission) }
    var cleared by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val askLocation = rememberLocationRequest { ok ->
        hasLoc = ok
        if (ok) scope.launch { AppState.location.fetch() } else AppState.location.onDenied()
    }
    Page("ตั้งค่าแอป") {
        Column(Modifier.verticalScroll(rememberScrollState()).padding(bottom = 24.dp)) {
            ListSection("ภาษา") {
                ListRow(divider = true) {
                    Text("ไทย", style = KType.body, color = c.ink, modifier = Modifier.weight(1f))
                    RadioButton(selected = true, onClick = {}, colors = RadioButtonDefaults.colors(selectedColor = c.brand))
                }
                ListRow(divider = false) {
                    Text("English", style = KType.body, color = c.muted, modifier = Modifier.weight(1f))
                    Text("เร็ว ๆ นี้", style = KType.footnote, color = c.muted)
                }
            }
            ListSection("ธีม") {
                listOf("system" to "ตามเครื่อง", "light" to "สว่าง", "dark" to "มืด").forEachIndexed { i, (k, label) ->
                    ListRow(onClick = { AppPrefs.setTheme(k) }, divider = i < 2) {
                        Text(label, style = KType.body, color = c.ink, modifier = Modifier.weight(1f))
                        RadioButton(selected = theme == k, onClick = { AppPrefs.setTheme(k) }, colors = RadioButtonDefaults.colors(selectedColor = c.brand))
                    }
                }
            }
            ListSection {
                ListToggle("เสียงในแอป", sound, { AppPrefs.setSound(it); if (it) Sounds.play(Sounds.Name.Chat) })
                ListToggle("การสั่นตอบสนอง", haptics, { AppPrefs.setHaptics(it) })
                ListRow(divider = true) {
                    Column(Modifier.weight(1f)) {
                        Text("ตำแหน่ง", style = KType.body, color = c.ink)
                        Text("ใช้คำนวณระยะทางไปร้าน", style = KType.caption, color = c.muted)
                    }
                    when {
                        hasLoc -> Text("อนุญาตแล้ว", style = KType.subheadline, color = c.muted)
                        denied -> SettingsLinkButton()
                        else -> TextButton(onClick = askLocation) { Text("อนุญาต", color = c.brand) }
                    }
                }
                ListButton(if (cleared) "ล้างรูปในเครื่องแล้ว" else "ล้างรูปที่เก็บไว้ในเครื่อง", {
                    clearImageCache(ctx); cleared = true
                }, enabled = !cleared, divider = false)
            }
        }
    }
}

@OptIn(coil.annotation.ExperimentalCoilApi::class)
private fun clearImageCache(ctx: android.content.Context) {
    val l = ctx.imageLoader
    l.memoryCache?.clear()
    l.diskCache?.clear()
}

// ---------------- บัญชีที่เชื่อมไว้ ----------------

@Composable
fun AcctLinkedScreen() {
    val c = K.colors
    val me by AppState.session.me.collectAsState()
    Page("บัญชีที่เชื่อมไว้") {
        Column(Modifier.verticalScroll(rememberScrollState()).padding(bottom = 24.dp)) {
            ListSection(footer = "ใช้บัญชีที่เชื่อมไว้เข้าสู่ระบบได้ทุกเครื่อง ร้านไม่เห็นอีเมลของคุณ") {
                ListRow(divider = true) {
                    Column(Modifier.weight(1f)) {
                        Text("Google", style = KType.body, color = c.ink)
                        Text(me?.user?.email.orEmpty(), style = KType.footnote, color = c.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                    Text("เชื่อมแล้ว", style = KType.subheadline.semibold(), color = c.ok)
                }
                ListRow(divider = true) {
                    Text("LINE", style = KType.body, color = c.muted, modifier = Modifier.weight(1f))
                    Text("เร็ว ๆ นี้", style = KType.footnote, color = c.muted)
                }
                ListRow(divider = false) {
                    Text("Apple", style = KType.body, color = c.muted, modifier = Modifier.weight(1f))
                    Text("เร็ว ๆ นี้", style = KType.footnote, color = c.muted)
                }
            }
        }
    }
}
