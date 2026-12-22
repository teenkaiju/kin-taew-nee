package com.kintaewnee.shop.ui.screens

import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.isImeVisible
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.VolumeOff
import androidx.compose.material.icons.automirrored.filled.VolumeUp
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material.icons.filled.Storefront
import androidx.compose.material.icons.filled.WifiOff
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role as Kind
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.kintaewnee.shop.App
import com.kintaewnee.shop.api.Role
import com.kintaewnee.shop.launchApp
import com.kintaewnee.shop.store.Chime
import com.kintaewnee.shop.store.Feedback
import com.kintaewnee.shop.ui.BKK
import com.kintaewnee.shop.ui.Motion
import com.kintaewnee.shop.ui.Tab
import com.kintaewnee.shop.ui.baht
import com.kintaewnee.shop.ui.components.Ask
import com.kintaewnee.shop.ui.components.AskDialog
import com.kintaewnee.shop.ui.components.Capsule
import com.kintaewnee.shop.ui.components.EDGE
import com.kintaewnee.shop.ui.components.Ic
import com.kintaewnee.shop.ui.components.Initial
import com.kintaewnee.shop.ui.components.Item
import com.kintaewnee.shop.ui.components.LocalScreen
import com.kintaewnee.shop.ui.components.PopBadge
import com.kintaewnee.shop.ui.components.PopMenu
import com.kintaewnee.shop.ui.components.RailItem
import com.kintaewnee.shop.ui.components.RemoteImage
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.box
import com.kintaewnee.shop.ui.components.colors
import com.kintaewnee.shop.ui.imageUrl
import com.kintaewnee.shop.ui.num
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.W5
import com.kintaewnee.shop.ui.theme.W6
import com.kintaewnee.shop.ui.theme.W7
import com.kintaewnee.shop.ui.theme.b

// โครงจอกว้าง: แถบบน (แทนแถบล่างของมือถือ) · แถบเน็ตหลุด · หน้าเต็มจอ (ออเดอร์ใหม่ ตรวจสลิป) · คู่กับ ios-shop/.../App/Wide.swift

@Composable
fun WideShell(tabs: List<RailItem>, tab: Tab, wideOrders: Boolean, content: @Composable () -> Unit) {
    val store = App.store
    var walkin by remember { mutableStateOf(false) }
    val slip = App.router.slip
    val taking = wideOrders && store.incoming.isNotEmpty()
    LaunchedEffect(taking) { if (taking) walkin = false }
    Box(Modifier.fillMaxSize().background(K.colors.bgSoft).windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Horizontal))) {
        val covered = taking || (wideOrders && slip != null)
        Column(Modifier.fillMaxSize().statusBarsPadding().then(if (covered) Modifier.clearAndSetSemantics {} else Modifier)) {
            ShopBar(tabs, tab) { walkin = true }
            AnimatedVisibility(store.offlineSince != null, enter = Motion.open, exit = Motion.close) {
                var since by remember { mutableLongStateOf(0L) }
                store.offlineSince?.let { since = it }
                Box(Modifier.padding(top = 10.dp)) { OfflineBanner(since) }
            }
            // แป้นพิมพ์ปิดอยู่: เว้นที่ให้แถบนำทางของเครื่อง (พื้นของแต่ละช่องวาดเลยลงไปเอง)
            val ime = WindowInsets.isImeVisible
            Box(Modifier.weight(1f).padding(top = 10.dp).consumeWindowInsets(WindowInsets.statusBars).then(if (ime) Modifier else Modifier.navigationBarsPadding())) { content() }
        }
        AnimatedVisibility(wideOrders && slip != null && !taking, enter = fadeIn(Motion.move()), exit = fadeOut(Motion.quick())) {
            var id by remember { mutableStateOf(slip.orEmpty()) }
            if (slip != null) id = slip
            BackHandler { App.router.slip = null }
            SlipScreen(id)
        }
        AnimatedVisibility(taking, enter = fadeIn(Motion.move()), exit = fadeOut(Motion.quick())) {
            BackHandler { store.silence() }
            NewOrderScreen()
        }
    }
    if (walkin) OrderSheets(OrderSheet.NewWalkin) { walkin = false }
}

/** เต็ม → ตัดยอดวันนี้และย่อปุ่ม → เหลือชื่อเฉพาะแท็บที่เปิดอยู่ */
private enum class Fit { Full, Medium, Tight }

@Composable
private fun ShopBar(tabs: List<RailItem>, tab: Tab, onWalkin: () -> Unit) {
    // ตัวอักษรใหญ่ของเครื่อง: แถบบนขยายได้ไม่เกิน 1.15 เท่า ปุ่มจะได้ไม่ล้น
    val d = LocalDensity.current
    CompositionLocalProvider(LocalDensity provides Density(d.density, minOf(d.fontScale, 1.15f))) {
        // คิดความกว้างจากหน้าต่างเอง ไม่ใช้ BoxWithConstraints: ประกอบหน้าซ้อนระหว่างวัดขนาดตอนขอบจอกำลังเปลี่ยน (หมุนจอ) ทำให้แอปปิดเอง
        val side = WindowInsets.safeDrawing.only(WindowInsetsSides.Horizontal).asPaddingValues()
        val room = LocalScreen.current.window - side.calculateLeftPadding(LayoutDirection.Ltr) - side.calculateRightPadding(LayoutDirection.Ltr) - EDGE * 2
        val width = rememberBarWidth(tabs, tab)
        Box(Modifier.fillMaxWidth().padding(start = EDGE, end = EDGE, top = 8.dp)) {
            BarRow(tabs, tab, if (width(Fit.Full) <= room) Fit.Full else if (width(Fit.Medium) <= room) Fit.Medium else Fit.Tight, onWalkin)
        }
    }
}

/** ความกว้างที่ BarRow ต้องใช้ในแต่ละแบบ · วัดจากตัวอักษรจริง (ระยะต้องตรงกับ BarRow) */
@Composable
private fun rememberBarWidth(tabs: List<RailItem>, tab: Tab): (Fit) -> Dp {
    val measurer = rememberTextMeasurer(24)
    val density = LocalDensity.current
    val store = App.store
    val front = store.role == Role.Front
    val now = rememberNow()
    fun w(text: String, style: TextStyle): Dp = with(density) { measurer.measure(text, style, maxLines = 1).size.width.toDp() }
    return { fit ->
        val full = fit == Fit.Full
        var sum = 44.dp + 12.dp
        val shown = if (front) tabs.filter { it.tab != Tab.More } else tabs
        shown.forEach { i ->
            sum += 2.dp + 28.dp + 19.dp
            if (fit != Fit.Tight || i.tab == tab) sum += 7.dp + w(i.title, b(15, W6))
            if (i.badge > 0) sum += 7.dp + maxOf(20.dp, w(if (i.badge > 99) "99+" else "${i.badge}", b(12, W6)) + 10.dp)
        }
        if (store.shop?.approved == true) {
            if (full) sum += 24.dp + maxOf(w("วันนี้ ${num(store.stats?.today ?: 0)} ออเดอร์", b(14, W5)), w(baht(store.stats?.salesToday ?: 0), b(17, W7)))
            if (store.role != Role.Delivery) {
                sum += 8.dp + if (full) 60.dp + w("ขายหน้าร้าน", b(15, W6)) else 48.dp
                sum += 8.dp + if (fit == Fit.Tight) 48.dp else 32.dp + 26.dp + w(if (store.shop?.busy(now) == true) "ยุ่งอยู่" else "ร้านยุ่ง", b(15, W6))
            }
            sum += 8.dp + 48.dp
        }
        if (front || store.role == Role.Delivery) sum += 8.dp + if (full) 65.dp + maxOf(w(personName(), b(14, W7)), w("หน้าร้าน/ครัว", b(12))) else 48.dp
        sum + 12.dp
    }
}

fun personName(): String = App.session.user.let { u -> u?.nickname?.ifEmpty { null } ?: u?.name?.ifEmpty { null } ?: "พนักงาน" }

@Composable
private fun BarRow(tabs: List<RailItem>, tab: Tab, fit: Fit, onWalkin: () -> Unit) {
    val store = App.store
    val shop = store.shop ?: return
    val approved = shop.approved
    val front = store.role == Role.Front
    val full = fit == Fit.Full
    Row(Modifier.fillMaxWidth().height(52.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
        RemoteImage(shop.imageUrl, Modifier.size(44.dp).clip(RoundedCornerShape(12.dp)), Icons.Filled.Storefront)
        Row(Modifier.box(K.colors.surface, 26.dp, K.colors.hair).padding(2.dp).selectableGroup(), Arrangement.spacedBy(2.dp)) {
            // พนักงานหน้าร้านเข้าหน้าบัญชีจากชื่อตัวเองทางขวา
            (if (front && approved) tabs.filter { it.tab != Tab.More } else tabs).forEach { i ->
                val on = i.tab == tab
                val bg by animateColorAsState(if (on) K.colors.ink else Color.Transparent, Motion.move(), label = "tab")
                val fg = if (on) Color.White else K.colors.ink
                Row(
                    Modifier.height(48.dp).clip(CircleShape).background(bg).selectable(on, role = Kind.Tab) { App.router.select(i.tab) }.padding(horizontal = 14.dp)
                        .semantics { contentDescription = i.title + if (i.badge > 0) " ${i.badge} รายการใหม่" else "" },
                    Arrangement.spacedBy(7.dp), Alignment.CenterVertically,
                ) {
                    Ic(i.icon, 19.dp, fg)
                    if (fit != Fit.Tight || on) T(i.title, b(15, W6), fg, Modifier.clearAndSetSemantics {}, maxLines = 1)
                    PopBadge(i.badge)
                }
            }
        }
        if (approved && full) Box(Modifier.padding(start = 8.dp)) { Today() }
        Spacer(Modifier.weight(1f))
        if (approved && store.role != Role.Delivery) {
            if (front && shop.isOpen) ShopMenu(true, fit == Fit.Tight)
            Capsule(if (full) "ขายหน้าร้าน" else null, icon = Icons.Filled.Add, label = "ขายหน้าร้าน ออกเลขคิว", onClick = onWalkin)
            if (store.isOwner) ShopMenu(false, fit == Fit.Tight)
        }
        if (approved) SoundMenu()
        if (front || store.role == Role.Delivery) Person(full, tab == Tab.More)
    }
}

@Composable
private fun Today() {
    val store = App.store
    val s = store.stats
    if (store.isOwner && s != null) Column(Modifier.semantics(mergeDescendants = true) {}) {
        T("วันนี้ ${num(s.today)} ออเดอร์", b(14, W5), K.colors.muted, maxLines = 1)
        T(baht(s.salesToday ?: 0), b(17, W7), maxLines = 1)
    } else if (store.role == Role.Front) Row(horizontalArrangement = Arrangement.spacedBy(7.dp), verticalAlignment = Alignment.CenterVertically) {
        val open = store.shop?.isOpen == true
        Box(Modifier.size(9.dp).clip(CircleShape).background(if (open) K.colors.online else K.colors.muted))
        T(if (open) "ร้านเปิดอยู่" else "ร้านปิดอยู่", b(14, W6), maxLines = 1)
    }
}

/** เจ้าของ: เปิด/ปิดรับ + โหมดยุ่งในปุ่มเดียว · หน้าร้าน: โหมดยุ่งอย่างเดียว */
@Composable
private fun ShopMenu(front: Boolean, compact: Boolean) {
    val store = App.store
    val shop = store.shop ?: return
    val now = rememberNow()
    val busy = shop.busy(now)
    var open by remember { mutableStateOf(false) }
    var ask by remember { mutableStateOf<Ask?>(null) }
    val send: (Map<String, Any?>) -> Unit = { body -> launchApp { store.busy(body) } }
    Box {
        Row(
            Modifier.height(48.dp).widthIn(min = 48.dp).tap { open = true }
                .semantics { contentDescription = if (front) "โหมดร้านยุ่ง" else if (shop.isOpen) "ร้านเปิดรับออเดอร์อยู่ แตะเพื่อปิดหรือตั้งโหมดยุ่ง" else "ร้านปิดอยู่ แตะเพื่อเปิดรับออเดอร์" }
                .box(K.colors.surface, 24.dp, K.colors.line).padding(horizontal = if (compact) 0.dp else 16.dp),
            Arrangement.spacedBy(7.dp, Alignment.CenterHorizontally), Alignment.CenterVertically,
        ) {
            if (front) Ic(Icons.Filled.Schedule, 19.dp, K.colors.ink)
            else Box(Modifier.size(9.dp).clip(CircleShape).background(if (!shop.isOpen) K.colors.muted else if (busy) K.colors.amber else K.colors.online))
            if (!compact) T(if (front) { if (busy) "ยุ่งอยู่" else "ร้านยุ่ง" } else if (!shop.isOpen) "ปิดอยู่" else if (busy) "ร้านยุ่ง" else "เปิดรับ", b(15, W6), modifier = Modifier.clearAndSetSemantics {}, maxLines = 1)
        }
        PopMenu(open, { open = false }, buildList {
            if (!front) {
                if (shop.isOpen) add(Item("ปิดรับออเดอร์", danger = true) {
                    ask = Ask("ปิดรับออเดอร์ชั่วคราว?", "ลูกค้าเห็นร้านแต่สั่งไม่ได้ ออเดอร์ที่รับไว้แล้วยังทำต่อได้", "ปิดรับออเดอร์") { launchApp { store.toggleOpen() } }
                }) else add(Item("เปิดรับออเดอร์") { launchApp { store.toggleOpen() } })
            }
            if (busy) add(Item("เลิกโหมดยุ่ง กลับเป็นปกติ") { send(mapOf("action" to "clear")) })
            else if (shop.isOpen) {
                listOf(10, 20).forEach { m -> add(Item("ร้านยุ่ง บวกเวลา +$m นาที (1 ชม.)") { send(mapOf("action" to "extra", "minutes" to m)) }) }
                if (shop.acceptDelivery) listOf(15, 30).forEach { m -> add(Item("พักร้านส่ง $m นาที") { send(mapOf("action" to "pause_delivery", "minutes" to m)) }) }
            }
        })
    }
    AskDialog(ask) { ask = null }
}

@Composable
private fun SoundMenu() {
    var open by remember { mutableStateOf(false) }
    val courier = App.store.role == Role.Delivery
    Box {
        Box(
            Modifier.size(48.dp).tap(scale = 0.95f) { open = true }.semantics { contentDescription = if (Feedback.sound) "เสียงเตือนเปิดอยู่" else "เสียงเตือนปิดอยู่" }.clip(CircleShape).background(K.colors.surface),
            Alignment.Center,
        ) { Ic(if (Feedback.sound) Icons.AutoMirrored.Filled.VolumeUp else Icons.AutoMirrored.Filled.VolumeOff, 21.dp, if (Feedback.sound) K.colors.ink else K.colors.bad) }
        PopMenu(open, { open = false }, buildList {
            add(Item(if (courier) "เสียงเตือนงานใหม่" else "เสียงเตือนออเดอร์ใหม่", Feedback.sound) { Feedback.updateSound(!Feedback.sound) })
            if (!courier) add(Item("เปิดหน้าจอค้างไว้", Feedback.awake) { Feedback.updateAwake(!Feedback.awake) })
            add(Item("ลองเสียงเตือน") { Chime.play(Chime.Name.NewOrder, force = true) })
        })
    }
}

@Composable
private fun Person(full: Boolean, on: Boolean) {
    val name = personName()
    val front = App.store.role == Role.Front
    Row(
        Modifier.height(48.dp).tap { if (App.router.tab != Tab.More) App.router.select(Tab.More) }.semantics { contentDescription = "บัญชีของ $name" }
            .box(K.colors.surface, 24.dp, if (on) K.colors.ink else K.colors.hair).padding(start = 7.dp, end = if (full) 16.dp else 7.dp),
        Arrangement.spacedBy(8.dp), Alignment.CenterVertically,
    ) {
        Initial(name, 34.dp)
        if (full) Column(Modifier.clearAndSetSemantics {}) {
            T(name, b(14, W7), maxLines = 1)
            T(if (front) "หน้าร้าน/ครัว" else "พนักงานส่ง", b(12), K.colors.muted, maxLines = 1)
        }
        if (front) PopBadge(App.session.unread)
    }
}

/** เน็ตหลุด: บอกตั้งแต่กี่โมงและทำอะไรได้ */
@Composable
private fun OfflineBanner(since: Long) {
    var trying by remember { mutableStateOf(false) }
    val roomy = LocalScreen.current.roomy
    Row(
        Modifier.fillMaxWidth().padding(horizontal = EDGE).heightIn(min = 64.dp).box(K.colors.bad, 16.dp).padding(start = 18.dp, end = 10.dp).semantics { liveRegion = LiveRegionMode.Polite },
        Arrangement.spacedBy(14.dp), Alignment.CenterVertically,
    ) {
        Ic(Icons.Filled.WifiOff, 27.dp, Color.White)
        val title: @Composable () -> Unit = { T("เน็ตหลุดตั้งแต่ ${BKK.time(since)}", b(20, W7), Color.White, maxLines = 1) }
        val sub: @Composable (Modifier) -> Unit = { T("ออเดอร์ใหม่ยังไม่เข้าเครื่องนี้ ลองเปิดเน็ตมือถือ หรือใช้เครื่องอื่นรับแทน", b(if (roomy) 15 else 13), Color.White, it, maxLines = 2) }
        if (roomy) { title(); sub(Modifier.weight(1f)) } else Column(Modifier.weight(1f)) { title(); sub(Modifier) }
        Capsule(if (trying) "กำลังลอง…" else "ลองต่อใหม่", height = 46.dp, icon = Icons.Filled.Refresh) {
            if (!trying) {
                trying = true
                launchApp { App.store.loadOrders(); trying = false }
            }
        }
    }
}
