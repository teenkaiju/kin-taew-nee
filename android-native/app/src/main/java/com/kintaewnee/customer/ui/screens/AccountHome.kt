package com.kintaewnee.customer.ui.screens

import com.kintaewnee.customer.ui.components.LocalScreen
import android.Manifest
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowRight
import androidx.compose.material.icons.outlined.Block
import androidx.compose.material.icons.outlined.CardGiftcard
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.FavoriteBorder
import androidx.compose.material.icons.outlined.HelpOutline
import androidx.compose.material.icons.outlined.Link
import androidx.compose.material.icons.outlined.LocalOffer
import androidx.compose.material.icons.outlined.NotificationsNone
import androidx.compose.material.icons.outlined.Place
import androidx.compose.material.icons.outlined.PrivacyTip
import androidx.compose.material.icons.outlined.ReceiptLong
import androidx.compose.material.icons.outlined.ReportProblem
import androidx.compose.material.icons.outlined.Restaurant
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.StarBorder
import androidx.compose.material.icons.outlined.Tune
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.kintaewnee.customer.AppState
import com.kintaewnee.customer.Config
import com.kintaewnee.customer.api.Api
import com.kintaewnee.customer.api.AddressesResponse
import com.kintaewnee.customer.api.BlocksResponse
import com.kintaewnee.customer.api.DeleteCheck
import com.kintaewnee.customer.api.Diet
import com.kintaewnee.customer.api.EatSummary
import com.kintaewnee.customer.api.Invite
import com.kintaewnee.customer.api.MyCodes
import com.kintaewnee.customer.api.MyReviews
import com.kintaewnee.customer.api.NotifyPrefs
import com.kintaewnee.customer.api.NotifyPrefsResponse
import com.kintaewnee.customer.api.AccountFavorites
import com.kintaewnee.customer.api.OrderDetail
import com.kintaewnee.customer.api.OrderRow
import com.kintaewnee.customer.api.OrdersResponse
import com.kintaewnee.customer.store.AppPrefs
import com.kintaewnee.customer.store.Push
import com.kintaewnee.customer.ui.LocalNav
import com.kintaewnee.customer.ui.Routes
import com.kintaewnee.customer.ui.baht
import com.kintaewnee.customer.ui.components.Avatar
import com.kintaewnee.customer.ui.components.Card
import com.kintaewnee.customer.ui.components.ConfirmDialog
import com.kintaewnee.customer.ui.components.ErrorBanner
import com.kintaewnee.customer.ui.components.InfoDialog
import com.kintaewnee.customer.ui.components.ListButton
import com.kintaewnee.customer.ui.components.ListRow
import com.kintaewnee.customer.ui.components.ListSection
import com.kintaewnee.customer.ui.components.LoginRequired
import com.kintaewnee.customer.ui.components.NoteBox
import com.kintaewnee.customer.ui.components.SettingsLinkButton
import com.kintaewnee.customer.ui.components.TopBar
import com.kintaewnee.customer.ui.components.backAction
import com.kintaewnee.customer.ui.components.openUrl
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType
import com.kintaewnee.customer.ui.theme.semibold
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch

/** ข้อมูลประกอบหน้าบัญชี (แต่ละอย่างอาจเป็น null ถ้าเซิร์ฟเวอร์ยังไม่มี) */
internal data class AcctExtras(
    val summary: EatSummary? = null,
    val recent: List<OrderRow> = emptyList(),
    val doneCount: Int = 0,
    val addresses: Int? = null,
    val codes: Int? = null,
    val reviewsPending: Int? = null,
    val reviewsWritten: Int = 0,
    /** ชื่อที่อยู่หลัก */
    val addressName: String? = null,
    val diet: Diet? = null,
    val invite: Invite? = null,
    val favorites: Int? = null,
)

/** ข้อมูลหน้าบัญชีล่าสุดของผู้ใช้คนนี้ (สลับแท็บกลับมาตัวเลขไม่หายแล้วเด้งใหม่) */
private var lastExtras: Pair<String, AcctExtras>? = null

private suspend fun loadExtras(): AcctExtras = coroutineScope {
    val summary = async { runCatching { loadSummary(null) }.getOrNull() }
    val orders = async { runCatching { Api.get<OrdersResponse>("/orders").orders }.getOrDefault(emptyList()) }
    val addresses = async { runCatching { Api.get<AddressesResponse>("/account/addresses").addresses }.getOrNull() }
    val codes = async { runCatching { Api.get<MyCodes>("/account/codes").codes.count { it.state == "available" } }.getOrNull() }
    val reviews = async { runCatching { Api.get<MyReviews>("/account/reviews") }.getOrNull() }
    val diet = async { runCatching { loadDiet().first }.getOrNull() }
    val favorites = async { runCatching { Api.get<AccountFavorites>("/account/favorites").let { it.shops.size + it.menus.size } }.getOrNull() }
    val invite = async { runCatching { Api.get<Invite>("/account/invite") }.getOrNull() }
    val done = orders.await().filter { it.status == "completed" }
    val places = addresses.await()
    val rated = reviews.await()
    AcctExtras(
        summary.await(), done.take(3), done.size, places?.size, codes.await(), rated?.pending?.size, rated?.written?.size ?: 0,
        (places?.firstOrNull { it.isDefault } ?: places?.firstOrNull())?.label, diet.await(), invite.await(), favorites.await(),
    )
}

internal const val DELETE_WARNING = "ชื่อ อีเมล ร้านโปรด การแจ้งเตือน แชท เบอร์โทร และจุดส่งในออเดอร์เก่าจะถูกลบ ออเดอร์ที่ยังไม่จ่ายจะถูกยกเลิก เข้าสู่ระบบด้วย Google เดิมอีกครั้งจะได้บัญชีใหม่"

/** แท็บบัญชี (ดีไซน์ "บัญชี · ใหม่"): โปรไฟล์ · สรุปการกิน · ประวัติล่าสุด · ของฉัน · การจ่ายเงิน · ช่วยเหลือ */
@Composable
fun AccountScreen() {
    val session = AppState.session
    val nav = LocalNav.current
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val c = K.colors
    val me by session.me.collectAsState()
    val favIds by AppState.favorites.ids.collectAsState()
    val u = me?.user
    var extras by remember(u?.id) { mutableStateOf(lastExtras?.takeIf { it.first == u?.id }?.second ?: AcctExtras()) }
    var confirmLogout by remember { mutableStateOf(false) }
    var confirmDelete by remember { mutableStateOf(false) }
    var deleting by remember { mutableStateOf(false) }
    var deleteError by remember { mutableStateOf<String?>(null) }
    var deleted by remember { mutableStateOf(false) }
    var reorderError by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(u?.id) { if (u != null) extras = loadExtras().also { lastExtras = u.id to it } }
    // จอกว้าง: เปิดประวัติการสั่งไว้ในช่องขวาก่อน
    LaunchedEffect(u?.id) { if (u != null) nav.first(Routes.ACCT_HISTORY) }
    if (!LocalScreen.current.wide) return PhoneAccount(u, extras, favIds.size) { if (u != null) extras = loadExtras().also { lastExtras = u.id to it } }

    Column(Modifier.fillMaxSize().background(c.bgSoft)) {
        TopBar("บัญชี", large = true)
        if (u == null) {
            Box(Modifier.weight(1f)) {
                LoginRequired("ยังไม่ได้เข้าสู่ระบบ", "เข้าสู่ระบบด้วย Google เพื่อสั่งอาหาร ดูออเดอร์ และเก็บร้านโปรด")
            }
            Row(Modifier.fillMaxWidth().padding(bottom = 8.dp), horizontalArrangement = Arrangement.Center) {
                TextButton(onClick = { nav.navigate(Routes.SUPPORT) }) { Text("ติดต่อเรา", color = c.brand, style = KType.footnote) }
                TextButton(onClick = { openUrl(ctx, TERMS_URL) }) { Text("ข้อกำหนด", color = c.brand, style = KType.footnote) }
                TextButton(onClick = { openUrl(ctx, PRIVACY_URL) }) { Text("ความเป็นส่วนตัว", color = c.brand, style = KType.footnote) }
            }
            return@Column
        }
        Column(Modifier.verticalScroll(rememberScrollState()).padding(bottom = 24.dp)) {
            // โปรไฟล์
            Row(Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                Avatar(u.avatarUrl, u.name, 60.dp)
                Column(Modifier.weight(1f)) {
                    Text(u.name, style = KType.title3, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    if (!u.nickname.isNullOrEmpty()) Text("ชื่อเล่น ${u.nickname}", style = KType.subheadline, color = c.ink)
                    Text(u.email, style = KType.footnote, color = c.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
                TextButton(onClick = { nav.navigate(Routes.PROFILE) }) { Text("แก้ไขโปรไฟล์", color = c.brand, style = KType.subheadline.semibold()) }
            }
            if (u.isDemo == true) NoteBox("บัญชีทดลอง: ใช้ข้อมูลร้านทดลองเท่านั้น", modifier = Modifier.padding(horizontal = 16.dp))

            // สรุปการกินเดือนนี้
            extras.summary?.let { s -> SummaryCard(s) { nav.navigate(Routes.ACCT_SUMMARY) } }

            // ประวัติการสั่งล่าสุด
            if (extras.recent.isNotEmpty()) {
                ListSection("ประวัติการสั่งล่าสุด") {
                    extras.recent.forEach { o ->
                        ListRow(onClick = { nav.navigate(Routes.order(o.id)) }, selected = nav.selected == Routes.order(o.id)) {
                            Column(Modifier.weight(1f)) {
                                Text(o.shopName, style = KType.body.semibold(), color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                Text(listOfNotNull(o.itemSummary, dayText(o.createdAt)).joinToString(" · "), style = KType.footnote, color = c.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            }
                            Text(baht(o.total), style = KType.subheadline, color = c.ink)
                            TextButton(onClick = {
                                scope.launch {
                                    reorderError = null
                                    try {
                                        val d = Api.get<OrderDetail>("/orders/${o.id}")
                                        reorder(d) { nav.navigate(it) }
                                    } catch (e: Exception) { reorderError = e.message ?: "สั่งอีกไม่สำเร็จ" }
                                }
                            }) { Text("สั่งอีก", color = c.brand, style = KType.subheadline.semibold()) }
                        }
                    }
                    if (reorderError != null) ListRow(divider = false) { ErrorBanner(reorderError) }
                    ListButton("ดูประวัติทั้งหมด ${extras.doneCount} ออเดอร์", { nav.navigate(Routes.ACCT_HISTORY) }, divider = false)
                }
            }

            ListSection("ของฉัน") {
                NavRow(Icons.Outlined.FavoriteBorder, "ร้านและเมนูโปรด", (extras.favorites ?: favIds.size).takeIf { it > 0 }?.toString(), selected = nav.selected == Routes.ACCT_FAVORITES) { nav.navigate(Routes.ACCT_FAVORITES) }
                NavRow(Icons.Outlined.Place, "ที่อยู่ที่บันทึกไว้", extras.addresses?.takeIf { it > 0 }?.toString(), selected = nav.selected == Routes.ACCT_ADDRESSES) { nav.navigate(Routes.ACCT_ADDRESSES) }
                NavRow(Icons.Outlined.LocalOffer, "โค้ดส่วนลดของฉัน", extras.codes?.takeIf { it > 0 }?.let { "$it ใช้ได้" }, selected = nav.selected == Routes.ACCT_CODES) { nav.navigate(Routes.ACCT_CODES) }
                NavRow(Icons.Outlined.StarBorder, "รีวิวของฉัน", extras.reviewsPending?.takeIf { it > 0 }?.let { "รอให้คะแนน $it" }, selected = nav.selected == Routes.ACCT_REVIEWS) { nav.navigate(Routes.ACCT_REVIEWS) }
                NavRow(Icons.Outlined.Restaurant, "ข้อมูลการกิน", extras.diet?.takeIf { !it.isEmpty }?.text(), divider = false, selected = nav.selected == Routes.ACCT_DIET) { nav.navigate(Routes.ACCT_DIET) }
            }

            extras.invite?.takeIf { it.enabled }?.let { inv -> InviteCard(inv) { nav.navigate(Routes.ACCT_INVITE) } }

            ListSection("การจ่ายเงิน") {
                NavRow(Icons.Outlined.ReceiptLong, "ประวัติการจ่าย", selected = nav.selected == Routes.PAYMENTS) { nav.navigate(Routes.PAYMENTS) }
                NavRow(Icons.Outlined.Settings, "ตั้งค่า", subtitle = "แจ้งเตือน · ภาษา · บัญชีที่เชื่อม · ร้านที่บล็อก", divider = false, selected = nav.selected == Routes.ACCT_MORE) { nav.navigate(Routes.ACCT_MORE) }
            }
            SavedRefundAccountSection()

            ListSection("ช่วยเหลือและความปลอดภัย") {
                NavRow(Icons.Outlined.ReportProblem, "แจ้งปัญหาออเดอร์", selected = nav.selected == Routes.problem()) { nav.navigate(Routes.problem()) }
                NavRow(Icons.Outlined.HelpOutline, "ติดต่อและช่วยเหลือ", divider = false, selected = nav.selected == Routes.SUPPORT) { nav.navigate(Routes.SUPPORT) }
            }

            ListSection { ListButton("ออกจากระบบ", { confirmLogout = true }, danger = true, divider = false) }
            ListSection(footer = "ลบบัญชีและข้อมูลส่วนตัวถาวร กู้คืนไม่ได้ ประวัติออเดอร์ที่ร้านต้องใช้จะเก็บแบบไม่ระบุชื่อ") {
                ListButton(if (deleting) "กำลังลบบัญชี…" else "ลบบัญชี", {
                    // เช็กก่อนว่าลบได้ไหม (เป็นเจ้าของร้าน/พนักงาน/มีออเดอร์หรือคืนเงินค้าง = ลบไม่ได้)
                    scope.launch {
                        val block = runCatching { Api.get<DeleteCheck>("/account/delete-check") }.getOrNull()
                        if (block != null && !block.ok) deleteError = block.block?.error ?: "ยังลบบัญชีไม่ได้" else { deleteError = null; confirmDelete = true }
                    }
                }, danger = true, enabled = !deleting && u.isDemo != true, divider = deleteError != null)
                if (deleteError != null) ListRow(divider = false) { ErrorBanner(deleteError) }
            }
            Text(
                "กินแถวนี้ เวอร์ชัน ${appVersion(ctx)}",
                style = KType.footnote, color = c.muted, textAlign = TextAlign.Center,
                modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
            )
        }
    }
    if (confirmLogout) ConfirmDialog("ออกจากระบบ?", null, "ออกจากระบบ", onConfirm = {
        scope.launch { session.logout(); AppState.favorites.reset() }
    }, onDismiss = { confirmLogout = false })
    if (confirmDelete) ConfirmDialog(
        "ลบบัญชีถาวร?",
        DELETE_WARNING,
        "ลบบัญชี",
        onConfirm = {
            scope.launch {
                deleting = true
                try {
                    session.deleteAccount(); AppState.favorites.reset(); deleteError = null; deleted = true
                } catch (e: Exception) { deleteError = e.message } finally { deleting = false }
            }
        },
        onDismiss = { confirmDelete = false },
    )
    if (deleted) InfoDialog("ลบบัญชีแล้ว", "ข้อมูลบัญชีของคุณถูกลบแล้ว ขอบคุณที่ใช้กินแถวนี้") { deleted = false }
}

internal fun appVersion(ctx: android.content.Context): String =
    runCatching { ctx.packageManager.getPackageInfo(ctx.packageName, 0).versionName }.getOrNull() ?: "1.0.0"

@Composable
private fun SummaryCard(s: EatSummary, onClick: () -> Unit) {
    val c = K.colors
    Box(Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
        Card(Modifier.clickable(onClick = onClick)) {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("สรุปการกินเดือน${monthOnly(s.month)}", style = KType.headline, color = c.ink, modifier = Modifier.weight(1f))
                    Text("ดูสรุป", style = KType.subheadline.semibold(), color = c.brand)
                    Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, null, tint = c.brand)
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    StatBox("${s.orders}", "ออเดอร์", Modifier.weight(1f))
                    StatBox(baht(s.spent), "ใช้ไป", Modifier.weight(1f))
                    StatBox(s.topShops.firstOrNull()?.name ?: "–", "ร้านที่สั่งบ่อย", Modifier.weight(1.3f))
                }
            }
        }
    }
}

@Composable
private fun InviteCard(inv: Invite, onClick: () -> Unit) {
    val c = K.colors
    Row(
        Modifier.padding(horizontal = 16.dp, vertical = 8.dp).fillMaxWidth().clip(RoundedCornerShape(K.radius))
            .background(c.brand).clickable(onClick = onClick).padding(16.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Box(Modifier.size(40.dp).clip(CircleShape).background(Color.White.copy(alpha = 0.2f)), contentAlignment = Alignment.Center) {
            Icon(Icons.Outlined.CardGiftcard, null, tint = Color.White)
        }
        Column(Modifier.weight(1f)) {
            Text("ชวนเพื่อนมาสั่ง ได้ส่วนลดทั้งคู่", style = KType.headline, color = Color.White)
            Text("โค้ดของคุณ ${inv.code} · ชวนแล้ว ${inv.invitedCount} คน", style = KType.footnote, color = Color.White.copy(alpha = 0.9f))
        }
        Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, null, tint = Color.White)
    }
}

/** ตั้งค่า (ย้ายออกจากหน้าบัญชี): แจ้งเตือน · ตั้งค่าแอป · บัญชีที่เชื่อม · ร้านที่บล็อก · เกี่ยวกับ */
@Composable
fun AcctMoreScreen() {
    if (!LocalScreen.current.wide) return PhoneSettings()
    val nav = LocalNav.current
    val ctx = LocalContext.current
    val c = K.colors
    val theme by AppPrefs.theme.collectAsState()
    var prefs by remember { mutableStateOf<NotifyPrefs?>(null) }
    var blocked by remember { mutableStateOf<Int?>(null) }
    LaunchedEffect(Unit) {
        prefs = runCatching { Api.get<NotifyPrefsResponse>("/account/notify-prefs").prefs }.getOrNull()
        blocked = runCatching { Api.get<BlocksResponse>("/blocks").shopIds.size }.getOrNull()
    }
    val themeText = when (theme) { "light" -> "สว่าง"; "dark" -> "มืด"; else -> "ตามเครื่อง" }
    Column(Modifier.fillMaxSize().background(c.bgSoft)) {
        TopBar("ตั้งค่า", onBack = backAction())
        Column(Modifier.verticalScroll(rememberScrollState()).padding(bottom = 24.dp)) {
            ListSection("การตั้งค่า") {
                NavRow(Icons.Outlined.NotificationsNone, "การแจ้งเตือน", prefs?.let { "เปิด ${it.onCount} จาก 6" }) { nav.navigate(Routes.ACCT_NOTIFY) }
                NavRow(Icons.Outlined.Tune, "ตั้งค่าแอป", "ไทย · $themeText") { nav.navigate(Routes.ACCT_SETTINGS) }
                NavRow(Icons.Outlined.Link, "บัญชีที่เชื่อมไว้", "Google") { nav.navigate(Routes.ACCT_LINKED) }
                NavRow(Icons.Outlined.Block, "ร้านที่บล็อกไว้", blocked?.takeIf { it > 0 }?.toString(), divider = false) { nav.navigate(Routes.BLOCKED) }
            }
            ListSection("เกี่ยวกับ") {
                NavRow(Icons.Outlined.Description, "ข้อกำหนดการใช้งาน") { openUrl(ctx, TERMS_URL) }
                NavRow(Icons.Outlined.PrivacyTip, "นโยบายความเป็นส่วนตัว") { openUrl(ctx, PRIVACY_URL) }
                ListButton("เปิดเว็บกินแถวนี้", { openUrl(ctx, Config.SITE_ORIGIN) }, divider = false)
            }
            Spacer(Modifier.height(4.dp))
            Text("กินแถวนี้ เวอร์ชัน ${appVersion(ctx)}", style = KType.footnote, color = c.muted, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
        }
    }
}

/** แถวสิทธิ์แจ้งเตือนของเครื่อง (ใช้ในหน้าการแจ้งเตือน) */
@Composable
internal fun PushSettingRow() {
    val c = K.colors
    val allowed by Push.allowed.collectAsState()
    val scope = rememberCoroutineScope()
    var asked by remember { mutableStateOf(false) }
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { ok ->
        asked = true
        Push.refreshPermission()
        if (ok) scope.launch { Push.upload() }
    }
    ListRow(divider = false) {
        Icon(Icons.Outlined.NotificationsNone, null, tint = c.ink)
        Column(Modifier.weight(1f)) {
            Text("แจ้งเตือนบนเครื่อง", style = KType.body, color = c.ink)
            Text(
                when {
                    allowed && !Push.available -> "แจ้งเตือนบนเครื่องยังไม่เปิดในแอปรุ่นนี้"
                    allowed -> "เครื่องอนุญาตแล้ว"
                    else -> "ปิดอยู่ ต้องเปิดก่อนถึงจะได้แจ้งเตือนด้านล่าง"
                },
                style = KType.caption, color = c.muted,
            )
        }
        when {
            allowed -> Text("เปิดอยู่", style = KType.body, color = c.muted)
            asked || Build.VERSION.SDK_INT < 33 -> SettingsLinkButton()
            else -> TextButton(onClick = { launcher.launch(Manifest.permission.POST_NOTIFICATIONS) }) { Text("เปิด", color = c.brandDark, style = KType.callout) }
        }
    }
}
