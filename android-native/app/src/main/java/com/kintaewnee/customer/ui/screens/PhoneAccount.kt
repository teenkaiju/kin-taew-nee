package com.kintaewnee.customer.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.shrinkVertically
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsTopHeight
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.automirrored.outlined.Chat
import androidx.compose.material.icons.automirrored.outlined.HelpOutline
import androidx.compose.material.icons.automirrored.outlined.Logout
import androidx.compose.material.icons.automirrored.outlined.Undo
import androidx.compose.material.icons.automirrored.outlined.VolumeUp
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kintaewnee.customer.AppState
import com.kintaewnee.customer.R
import com.kintaewnee.customer.api.*
import com.kintaewnee.customer.store.*
import com.kintaewnee.customer.ui.*
import com.kintaewnee.customer.ui.components.*
import com.kintaewnee.customer.ui.theme.*
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

// บัญชี (M-Me) และตั้งค่า (M-Settings) บนมือถือ · การโหลดข้อมูลหน้าบัญชีอยู่ใน AccountScreen · เหมือน iOS Views/PhoneAccount.swift

@Composable
internal fun PhoneAccount(u: Me.User?, x: AcctExtras, favorites: Int, reload: suspend () -> Unit) {
    val nav = LocalNav.current
    TabPage("บัญชี", if (u == null) null else reload, { IconRound(Icons.Outlined.Tune, "ตั้งค่า", { nav.navigate(Routes.ACCT_MORE) }) }) {
        if (u == null) PhoneGate("เข้าระบบแล้วสั่งอาหาร ดูออเดอร์ และเก็บร้านโปรดได้") else {
            ProfileCard(u, x.summary, favorites)
            if (u.isDemo == true) NoteBox("บัญชีทดลอง: ใช้ข้อมูลร้านทดลองเท่านั้น")
            x.invite?.takeIf { it.enabled }?.let { InviteRow(it.code) }
            RowGroup {
                Go(Icons.Outlined.FavoriteBorder, "ร้านและเมนูโปรด", Routes.ACCT_FAVORITES, "${x.favorites ?: favorites}")
                RowLine()
                Go(Icons.Outlined.Place, "ที่อยู่ของฉัน", Routes.ACCT_ADDRESSES, x.addressName ?: if (x.addresses == null && !u.homeNote.isNullOrEmpty()) "1" else "ยังไม่มี")
                x.diet?.let { RowLine(); Go(Icons.Outlined.Restaurant, "แพ้อาหาร", Routes.ACCT_DIET, sub = if (it.isEmpty) "เลือกใส่ทีละออเดอร์" else it.text()) }
                x.reviewsPending?.let { n ->
                    RowLine()
                    InfoRow("รีวิวของฉัน", icon = Icons.Outlined.StarBorder, onClick = { nav.navigate(Routes.ACCT_REVIEWS) }) { if (n > 0) StatePill("รอให้คะแนน $n", PillTone.Brand) else RowNext("${x.reviewsWritten}") }
                }
            }
            RowGroup {
                x.codes?.let { n ->
                    InfoRow("โค้ดส่วนลด", icon = Icons.Outlined.ConfirmationNumber, onClick = { nav.navigate(Routes.ACCT_CODES) }) { if (n > 0) StatePill("ใช้ได้ $n", PillTone.Brand) else RowNext() }
                    RowLine()
                }
                Go(Icons.Outlined.ReceiptLong, "ใบเสร็จ", Routes.PAYMENTS)
                RowLine()
                Go(Icons.Outlined.History, "ประวัติการสั่ง", Routes.ACCT_HISTORY)
            }
        }
        RowGroup {
            if (u != null) { Go(Icons.Outlined.ReportProblem, "แจ้งปัญหา", Routes.problem()); RowLine() }
            Go(Icons.AutoMirrored.Outlined.HelpOutline, "ติดต่อและช่วยเหลือ", Routes.SUPPORT)
        }
    }
}

@Composable
private fun Go(icon: ImageVector, title: String, to: String, value: String? = null, sub: String? = null) {
    val nav = LocalNav.current
    InfoRow(title, icon = icon, sub = sub, onClick = { nav.navigate(to) }) { RowNext(value) }
}

@Composable
private fun ProfileCard(u: Me.User, s: EatSummary?, favorites: Int) {
    val c = K.colors
    val nav = LocalNav.current
    val name = u.nickname?.takeIf { it.isNotEmpty() } ?: u.name
    Sheet18(radius = 20.dp, spacing = 14.dp) {
        Row(horizontalArrangement = Arrangement.spacedBy(14.dp), verticalAlignment = Alignment.CenterVertically) {
            if (!u.avatarUrl.isNullOrEmpty()) Avatar(u.avatarUrl, u.name, 58.dp)
            else Box(Modifier.size(58.dp).clip(CircleShape).background(c.brand), Alignment.Center) { Text(name.initial, style = KType.title2, color = Color.White, modifier = Modifier.clearAndSetSemantics {}) }
            Column(Modifier.weight(1f)) {
                Text(name, style = KType.title3, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(VIA[u.via]?.takeIf { u.via != "email" }?.let { "เข้าด้วย $it" } ?: u.email, style = KType.subheadline, color = c.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            TextLink("แก้ไข", { nav.navigate(Routes.PROFILE) }, Modifier.semantics { contentDescription = "แก้ไขโปรไฟล์" })
        }
        RowLine(inset = 0.dp)
        Row(Modifier.fillMaxWidth().pressable(label = "ดูสรุปการกิน") { nav.navigate(Routes.ACCT_SUMMARY) }.semantics(mergeDescendants = true) {}) {
            listOf("${s?.orders ?: 0}" to "มื้อเดือนนี้", baht(s?.spent ?: 0) to "จ่ายไป", "$favorites" to "ร้านโปรด").forEach { (v, l) ->
                Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(v, style = KType.title3.copy(fontSize = 20.sp), color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(l, style = KType.footnote, color = c.muted)
                }
            }
        }
    }
}

private val VIA = mapOf("google" to "Google", "apple" to "Apple", "line" to "LINE", "email" to "อีเมล")

@Composable
private fun InviteRow(code: String) {
    val c = K.colors
    val nav = LocalNav.current
    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(c.brandTint).clickable(onClickLabel = "ดูรายละเอียดการชวนเพื่อน") { nav.navigate(Routes.ACCT_INVITE) }.padding(16.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text("ชวนเพื่อนด้วยรหัส", style = KType.subheadline, color = c.brandDark)
            Text(code, style = KType.title2.copy(fontSize = 22.sp, letterSpacing = 0.8.sp, fontWeight = FontWeight.ExtraBold), color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        CopyPill(code)
    }
}

// ---------------- ตั้งค่า ----------------

@Composable
fun PhoneSettings() {
    val c = K.colors
    val nav = LocalNav.current
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val session = AppState.session
    val me by session.me.collectAsState()
    val theme by AppPrefs.theme.collectAsState()
    val sound by AppPrefs.sound.collectAsState()
    val allowed by Push.allowed.collectAsState()
    val u = me?.user
    var blocked by remember { mutableStateOf<Int?>(null) }
    var refund by remember { mutableStateOf<SavedRefundAccount?>(null) }
    var ask by remember { mutableStateOf<String?>(null) }
    var docs by remember { mutableStateOf(false) }
    var deleting by remember { mutableStateOf(false) }
    var deleted by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(u?.id) {
        if (u == null) return@LaunchedEffect
        launch { blocked = runCatching { Api.get<BlocksResponse>("/blocks").shopIds.size }.getOrNull() }
        launch { refund = runCatching { Api.get<SavedRefundResponse>("/account/refund-account").saved }.getOrNull() }
    }
    @Composable fun toggle(icon: ImageVector, title: String, on: Boolean, set: (Boolean) -> Unit) =
        SpringToggle(on, set, Modifier.heightIn(min = 54.dp).padding(horizontal = 16.dp, vertical = 7.dp)) { InfoLabel(title, icon) }

    Column(Modifier.fillMaxSize().background(c.bgSoft)) {
        PhoneBar("ตั้งค่า", { nav.popBackStack() })
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 24.dp).navigationBarsPadding(), Arrangement.spacedBy(14.dp)) {
            ErrorBanner(error)
            GroupLabel(if (u != null) "แจ้งเตือน" else "เสียง")
            RowGroup {
                if (u != null) { Go(Icons.Outlined.NotificationsNone, "การแจ้งเตือน", Routes.ACCT_NOTIFY, if (allowed) "เปิด" else "ปิดในเครื่องนี้"); RowLine() }
                toggle(Icons.AutoMirrored.Outlined.VolumeUp, "เสียงในแอป", sound) { AppPrefs.setSound(it); if (it) Sounds.play(Sounds.Name.Chat) }
            }
            GroupLabel("หน้าจอ")
            Segments(listOf("system" to "ตามเครื่อง", "light" to "สว่าง", "dark" to "มืด"), theme, { AppPrefs.setTheme(it) })
            RowGroup { Go(Icons.Outlined.Language, "ภาษา ตำแหน่ง และรูปในเครื่อง", Routes.ACCT_SETTINGS) }
            GroupLabel("บัญชี")
            RowGroup {
                if (u != null) {
                    Go(Icons.Outlined.Person, "บัญชีที่เชื่อมไว้", Routes.ACCT_LINKED, VIA[u.via])
                    RowLine()
                    Go(Icons.Outlined.Block, "ร้านที่บล็อก", Routes.BLOCKED, blocked?.let { if (it == 0) "ไม่มี" else "$it" })
                    RowLine()
                    refund?.let { r ->
                        InfoRow("บัญชีรับเงินคืน", icon = Icons.AutoMirrored.Outlined.Undo, sub = (if (r.channel == "promptpay") "พร้อมเพย์" else r.bank.orEmpty()) + " ${r.accountHint.orEmpty()}", onClick = { ask = "refund" }) {
                            Text("ลบ", style = KType.callout.semibold(), color = c.bad)
                        }
                        RowLine()
                    }
                }
                Box {
                    InfoRow("ข้อกำหนดและความเป็นส่วนตัว", icon = Icons.Outlined.Description, onClick = { docs = true }) { RowNext() }
                    androidx.compose.material3.DropdownMenu(docs, { docs = false }, containerColor = c.surface) {
                        listOf("ข้อกำหนดการใช้งาน" to TERMS_URL, "นโยบายความเป็นส่วนตัว" to PRIVACY_URL, "เปิดเว็บกินแถวนี้" to com.kintaewnee.customer.Config.SITE_ORIGIN).forEach { (t, url) ->
                            androidx.compose.material3.DropdownMenuItem({ Text(t, style = KType.body, color = c.ink) }, { docs = false; openUrl(ctx, url) })
                        }
                    }
                }
                if (u != null) { RowLine(); InfoRow("ออกจากระบบ", icon = Icons.AutoMirrored.Outlined.Logout, onClick = { ask = "logout" }) { RowNext() } }
            }
            if (u != null) TextLink(if (deleting) "กำลังลบบัญชี…" else "ลบบัญชี", {
                // เช็กก่อนว่าลบได้ไหม (เป็นเจ้าของร้าน พนักงาน หรือมีออเดอร์/คืนเงินค้าง = ลบไม่ได้)
                scope.launch {
                    val block = runCatching { Api.get<DeleteCheck>("/account/delete-check") }.getOrNull()
                    if (block != null && !block.ok) error = block.block?.error ?: "ยังลบบัญชีไม่ได้" else { error = null; ask = "delete" }
                }
            }, Modifier.fillMaxWidth(), color = c.bad, enabled = !deleting && u.isDemo != true)
            Text("กินแถวนี้ ${appVersion(ctx)}", style = KType.footnote, color = c.muted, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
        }
    }
    when (ask) {
        "logout" -> ConfirmDialog("ออกจากระบบ?", null, "ออกจากระบบ", onConfirm = { scope.launch { session.logout(); AppState.favorites.reset(); nav.popBackStack() } }, onDismiss = { ask = null })
        "refund" -> ConfirmDialog("ลบบัญชีรับเงินคืน?", "ครั้งหน้าที่ต้องรับเงินคืนจะต้องกรอกใหม่", "ลบ", onConfirm = {
            scope.launch { try { Api.delete("/account/refund-account"); refund = null } catch (e: Exception) { error = e.message } }
        }, onDismiss = { ask = null })
        "delete" -> ConfirmDialog("ลบบัญชีถาวร?", DELETE_WARNING, "ลบบัญชี", onConfirm = {
            scope.launch {
                deleting = true
                try { session.deleteAccount(); AppState.favorites.reset(); deleted = true } catch (e: Exception) { error = e.message } finally { deleting = false }
            }
        }, onDismiss = { ask = null })
    }
    if (deleted) InfoDialog("ลบบัญชีแล้ว", "ข้อมูลบัญชีของคุณถูกลบแล้ว ขอบคุณที่ใช้กินแถวนี้") { deleted = false; nav.popBackStack() }
}

// ---------------- การแจ้งเตือน ----------------

/** ตั้งค่าแจ้งเตือน (M-Notify): เครื่องนี้เปิดหรือปิดอยู่ขึ้นก่อน · เครื่องปิดไว้ = สวิตช์ทุกเรื่องจาง กดไม่ได้ · ข้อมูลอยู่ที่ AcctNotifyScreen */
@Composable
internal fun PhoneNotify(prefs: NotifyPrefs?, ready: Boolean, error: String?, save: (NotifyPrefs) -> Unit) {
    val c = K.colors
    val nav = LocalNav.current
    val ask = rememberPushAsk()
    @Composable fun row(title: String, sub: String, on: Boolean, next: NotifyPrefs) =
        SpringToggle(on, { save(next) }, Modifier.heightIn(min = 66.dp).padding(horizontal = 16.dp, vertical = 8.dp), enabled = ask == null) { NotifyLabel(title, sub) }

    Column(Modifier.fillMaxSize().background(c.bgSoft)) {
        PhoneBar("การแจ้งเตือน", { nav.popBackStack() })
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 24.dp).navigationBarsPadding(), Arrangement.spacedBy(12.dp)) {
            Sheet18(spacing = 14.dp) {
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(46.dp).clip(CircleShape).background(if (ask == null) c.okBg else c.brandTint), Alignment.Center) {
                        Icon(if (ask == null) Icons.Outlined.Check else Icons.Outlined.NotificationsNone, null, Modifier.size(24.dp), tint = if (ask == null) c.ok else c.brandDark)
                    }
                    Column(Modifier.weight(1f)) {
                        Text(if (ask != null) "ปิดอยู่ในเครื่องนี้" else if (Push.available) "เปิดอยู่ในเครื่องนี้" else "เครื่องนี้อนุญาตแล้ว", style = KType.headline.copy(fontSize = 17.sp), color = c.ink)
                        Text(
                            if (ask != null) "อาหารพร้อมหรือร้านตอบแชท จะไม่เด้งเตือน" else if (Push.available) "แจ้งเตือนเด้งขึ้นหน้าจอ" else "แอปรุ่นนี้ยังเด้งขึ้นหน้าจอไม่ได้",
                            style = KType.subheadline, color = c.muted,
                        )
                    }
                }
                if (ask != null) PillButton("เปิดแจ้งเตือน", ask, height = 50.dp, size = 16)
            }
            ErrorBanner(error)
            if (prefs == null) { if (error == null) Loading() } else {
                GroupLabel("ออเดอร์ที่สั่ง")
                if (!ready) RowGroup {
                    InfoRow("สถานะออเดอร์", sub = ORDER_SUB) { Text("เปิด", style = KType.callout, color = c.muted) }
                    RowLine()
                    InfoRow("ข้อความแชท", sub = CHAT_SUB) { Text("เปิด", style = KType.callout, color = c.muted) }
                } else {
                    RowGroup {
                        row("สถานะออเดอร์", ORDER_SUB, prefs.order, prefs.copy(order = !prefs.order))
                        RowLine()
                        row("ข้อความแชท", CHAT_SUB, prefs.chat, prefs.copy(chat = !prefs.chat))
                    }
                    GroupLabel("ชวนกิน")
                    RowGroup {
                        row("ร้านโปรดเปิดร้าน", "ร้านที่กดหัวใจไว้เปิดแล้ว", prefs.favOpen, prefs.copy(favOpen = !prefs.favOpen))
                        RowLine()
                        row("จับฉลากรายวัน", "ชวนเขย่าปิ่นโตตอนเที่ยง", prefs.dailySpin, prefs.copy(dailySpin = !prefs.dailySpin))
                        RowLine()
                        row("ให้คะแนนหลังกิน", "ชวนรีวิวหลังรับอาหาร", prefs.review, prefs.copy(review = !prefs.review))
                        RowLine()
                        row("โค้ดส่วนลดและโปรโมชัน", "โค้ดใหม่ ประกาศจากแอป", prefs.promo, prefs.copy(promo = !prefs.promo))
                    }
                }
                Text("เรื่องเงินคืนและเรื่องที่แจ้งปัญหาไว้แจ้งเสมอ ปิดไม่ได้\nทุกเรื่องดูย้อนหลังได้ที่กระดิ่งหน้าแรก", style = KType.footnote, color = c.muted, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth().padding(top = 2.dp))
            }
        }
    }
}

private const val ORDER_SUB = "ร้านรับออเดอร์ อาหารพร้อม ร้านยกเลิก"
private const val CHAT_SUB = "ร้านตอบในแชทออเดอร์"

@Composable
private fun NotifyLabel(title: String, sub: String) = Column {
    Text(title, style = KType.body.medium(), color = K.colors.ink)
    Text(sub, style = KType.footnote, color = K.colors.muted)
}
