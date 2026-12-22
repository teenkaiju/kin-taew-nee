package com.kintaewnee.shop.ui.screens

import android.app.Activity
import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.isImeVisible
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Assignment
import androidx.compose.material.icons.automirrored.filled.DirectionsBike
import androidx.compose.material.icons.automirrored.filled.HelpOutline
import androidx.compose.material.icons.filled.Description
import androidx.compose.material.icons.filled.Forum
import androidx.compose.material.icons.filled.MoreHoriz
import androidx.compose.material.icons.filled.NotificationsNone
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Restaurant
import androidx.compose.material.icons.filled.Tune
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.SaveableStateHolder
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role as Kind
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import com.kintaewnee.shop.App
import com.kintaewnee.shop.R
import com.kintaewnee.shop.api.ChatSettings
import com.kintaewnee.shop.api.Role
import com.kintaewnee.shop.store.ShopStore.Phase
import com.kintaewnee.shop.ui.Motion
import com.kintaewnee.shop.ui.Route
import com.kintaewnee.shop.ui.Tab
import com.kintaewnee.shop.ui.components.Badge
import com.kintaewnee.shop.ui.components.EDGE
import com.kintaewnee.shop.ui.components.GAP
import com.kintaewnee.shop.ui.components.Ic
import com.kintaewnee.shop.ui.components.Line
import com.kintaewnee.shop.ui.components.ListPane
import com.kintaewnee.shop.ui.components.LoadingOrError
import com.kintaewnee.shop.ui.components.LocalListPane
import com.kintaewnee.shop.ui.components.LocalPaneRoot
import com.kintaewnee.shop.ui.components.LocalScreen
import com.kintaewnee.shop.ui.components.Page
import com.kintaewnee.shop.ui.components.PaneEmpty
import com.kintaewnee.shop.ui.components.RailItem
import com.kintaewnee.shop.ui.components.Spin
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.ToastOverlay
import com.kintaewnee.shop.ui.components.colors
import com.kintaewnee.shop.ui.components.panel
import com.kintaewnee.shop.ui.components.rememberScreen
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.KType
import com.kintaewnee.shop.ui.theme.b
import com.kintaewnee.shop.ui.theme.semibold

/** ทางเข้าแอป: เข้าสู่ระบบ → ข้อกำหนด → ชื่อ → เลือกเปิดร้าน/เข้าร่วมร้าน → แท็บตามบทบาท */
@Composable
fun RootView(activity: Activity) {
    val session = App.session
    val store = App.store
    val owner = LocalLifecycleOwner.current

    LaunchedEffect(session.user?.id) {
        store.reset()
        if (session.isLoggedIn) store.load()
    }
    LaunchedEffect(owner) {
        owner.repeatOnLifecycle(Lifecycle.State.STARTED) {
            if (session.isLoggedIn && store.phase == Phase.Ready) store.load()
            store.pollLoop()
        }
    }

    Box(Modifier.fillMaxSize().background(K.colors.bgSoft)) {
        CompositionLocalProvider(LocalScreen provides rememberScreen()) { Column(Modifier.fillMaxSize().imePadding()) {
            val needs = session.me?.needs
            when {
                !session.loaded -> Splash()
                session.offline -> Center { LoadingOrError("เชื่อมต่ออินเทอร์เน็ตไม่ได้") { session.reload() } }
                !session.isLoggedIn -> LoginView(activity)
                needs?.terms != null -> TermsView(shop = false)
                needs?.profile == true -> ProfileView()
                needs?.shopTerms == true -> TermsView(shop = true)
                else -> when (val p = store.phase) {
                    Phase.Loading -> Splash()
                    is Phase.Failed -> Center { LoadingOrError(p.message) { store.load() } }
                    Phase.None -> ChooseView()
                    Phase.Ready -> ShopTabs()
                }
            }
        } }
        ToastOverlay()
    }
}

@Composable
private fun Center(content: @Composable () -> Unit) = Box(Modifier.fillMaxSize(), Alignment.Center) { content() }

@Composable
private fun Splash() = Column(Modifier.fillMaxSize(), Arrangement.spacedBy(20.dp, Alignment.CenterVertically), Alignment.CenterHorizontally) {
    Image(painterResource(R.drawable.logo), null, Modifier.size(96.dp).clip(RoundedCornerShape(22.dp)))
    Spin()
}

private typealias TabInfo = RailItem

/** แท็บตามบทบาท: จอแคบ = แถบล่าง · จอกว้าง (แท็บเล็ต) = แถบบน แชทกับเพิ่มเติมเป็นสองช่อง ออเดอร์ใหม่และตรวจสลิปขึ้นเต็มจอ
 *  เจ้าของ: ออเดอร์ แชท เมนู เพิ่มเติม · หน้าร้าน: ออเดอร์ แชท ของหมด เพิ่มเติม · พนักงานส่ง: งานส่ง เพิ่มเติม
 *  ร้านรออนุมัติ: สถานะ เมนู เพิ่มเติม */
@Composable
private fun ShopTabs() {
    val store = App.store
    val router = App.router
    val shop = store.shop ?: return
    val extra = if (store.isOwner) store.supportUnread else 0
    val more = TabInfo(Tab.More, "เพิ่มเติม", Icons.Filled.MoreHoriz, App.session.unread + if (store.isOwner) store.supportUnread + store.refundsPending else 0)
    val screen = LocalScreen.current
    val tabs = when {
        store.role == Role.Delivery && screen.wide -> listOf(
            TabInfo(Tab.Home, "งานส่งของฉัน", Icons.AutoMirrored.Filled.DirectionsBike, store.activeJobs), TabInfo(Tab.More, "บัญชี", Icons.Filled.Person, App.session.unread),
        )
        store.role == Role.Delivery -> listOf(TabInfo(Tab.Home, "งานส่ง", Icons.AutoMirrored.Filled.DirectionsBike), more)
        !shop.approved -> listOf(
            TabInfo(Tab.Home, "สถานะ", Icons.Filled.Description), TabInfo(Tab.Menu, "เมนู", Icons.Filled.Restaurant),
            TabInfo(Tab.More, "เพิ่มเติม", Icons.Filled.MoreHoriz, App.session.unread),
        )
        else -> listOf(
            TabInfo(Tab.Home, "ออเดอร์", Icons.AutoMirrored.Filled.Assignment, store.newOrders),
            TabInfo(Tab.Chat, "แชท", Icons.Filled.Forum, store.chatUnread + extra),
            TabInfo(Tab.Menu, if (store.role == Role.Front) "ของหมด" else "เมนู", Icons.Filled.Restaurant),
            more,
        )
    }
    val tab = if (tabs.any { it.tab == router.tab }) router.tab else Tab.Home
    val stack = router.stack(tab)
    val top = stack.lastOrNull()
    val split = screen.wide && (tab == Tab.Chat || tab == Tab.More)
    BackHandler(stack.isNotEmpty() || tab != Tab.Home) { if (stack.size > (if (split) 1 else 0)) router.back() else router.select(Tab.Home) }

    val holder = rememberSaveableStateHolder()
    // จอกว้างและดูแลออเดอร์ของร้านได้: ออเดอร์ใหม่และตรวจสลิปขึ้นเต็มจอ
    val wideOrders = screen.wide && store.role != Role.Delivery && shop.approved
    LaunchedEffect(wideOrders) {
        store.takeover = wideOrders
        if (!wideOrders) router.slip = null
    }
    if (screen.wide) {
        WideShell(tabs, tab, wideOrders) {
            if (split) SplitTab(tab, stack, holder, shop.approved, store.role) else Pages(tab, stack, holder, shop.approved, store.role)
        }
        return
    }
    Column(Modifier.fillMaxSize()) {
        Box(Modifier.weight(1f)) { Pages(tab, stack, holder, shop.approved, store.role) }
        // แชทใช้พื้นที่เต็มจอ · เปิดแป้นพิมพ์ = ซ่อนแท็บ
        val full = top is Route.Chat || top == Route.Support
        if (WindowInsets.isImeVisible) Unit
        else if (full) Box(Modifier.fillMaxWidth().background(K.colors.surface).navigationBarsPadding())
        else TabBar(tabs, tab)
    }
}

/** หน้าที่ซ้อนกันในแท็บ */
@Composable
private fun Pages(tab: Tab, stack: List<Route>, holder: SaveableStateHolder, approved: Boolean, role: Role) = AnimatedContent(
    Triple(tab, stack.size, stack.lastOrNull()), Modifier.fillMaxSize(), label = "page",
    transitionSpec = {
        val a = initialState
        val b = targetState
        if (a.first != b.first || a.second == b.second) fadeIn(Motion.quick()) togetherWith fadeOut(Motion.quick())
        else {
            // เปิดหน้าใหม่ = เข้าจากขวา · ย้อนกลับ = ออกทางขวา
            val dir = if (b.second > a.second) 1 else -1
            (slideInHorizontally(Motion.move()) { it / 6 * dir } + fadeIn(Motion.move())) togetherWith (slideOutHorizontally(Motion.move()) { -it / 6 * dir } + fadeOut(Motion.quick()))
        }
    },
) { (t, depth, route) ->
    holder.SaveableStateProvider("$t/$depth/$route") {
        if (route != null) RouteView(route) else TabRoot(t, approved, role)
    }
}

/** สองช่อง: รายการค้างไว้ซ้าย เปิดหน้าย่อยในช่องขวา · ใช้ลำดับหน้าเดียวกับจอแคบ หมุนจอหรือย่อหน้าต่างแล้วยังอยู่หน้าเดิม */
@Composable
private fun SplitTab(tab: Tab, stack: List<Route>, holder: SaveableStateHolder, approved: Boolean, role: Role) {
    val screen = LocalScreen.current
    val desk = remember { MoreDesk() }
    // เพิ่มเติม: เปิดเรื่องคืนเงินที่ค้างไว้ก่อน ไม่มีก็รายงาน · แชท: ให้เลือกห้องเอง (เปิดห้อง = นับว่าอ่านแล้ว)
    val first = if (tab == Tab.Chat) null else if (!App.store.isOwner) Route.Account else if (approved) desk.first ?: Route.Report else Route.Settings
    val shown = stack.firstOrNull() ?: first
    // หน้าพนักงานใช้ทั้งจอ (รายชื่อเป็นรายการซ้ายของตัวเอง) · หน้าที่แบ่งช่องเองไม่ต้องครอบอีกชั้น
    val full = shown == Route.Staff && stack.size == 1
    val own = stack.size <= 1 && (shown is Route.Refund || shown == Route.Staff)
    Row(Modifier.fillMaxSize().padding(horizontal = EDGE), Arrangement.spacedBy(GAP)) {
        if (!full) Box(Modifier.width(screen.list).fillMaxHeight().panel()) {
            CompositionLocalProvider(LocalListPane provides ListPane(shown), LocalScreen provides screen.copy(pane = screen.list)) {
                if (tab == Tab.More && (approved || role == Role.Delivery)) WideMore(desk) else holder.SaveableStateProvider("$tab/0/null") { TabRoot(tab, approved, role) }
            }
        }
        val pane = if (full) screen.pane else screen.pane - screen.list - GAP
        Box(Modifier.weight(1f).fillMaxHeight().then(if (own) Modifier else Modifier.panel(K.colors.bgSoft))) {
            CompositionLocalProvider(LocalPaneRoot provides 1, LocalScreen provides screen.copy(pane = pane)) {
                AnimatedContent(
                    maxOf(1, stack.size) to (stack.lastOrNull() ?: first), Modifier.fillMaxSize(), label = "detail",
                    transitionSpec = { fadeIn(Motion.quick()) togetherWith fadeOut(Motion.quick()) },
                ) { (depth, route) ->
                    if (route == null) PaneEmpty(Icons.Filled.Forum, "เลือกแชทจากรายการด้านซ้าย")
                    else holder.SaveableStateProvider("$tab/$depth/$route") { RouteView(route) }
                }
            }
        }
    }
}

@Composable
private fun TabBar(tabs: List<TabInfo>, current: Tab) = Column(Modifier.background(K.colors.surface)) {
    Line()
    Row(Modifier.navigationBarsPadding().fillMaxWidth().height(58.dp)) {
        tabs.forEach { t ->
            val on = t.tab == current
            val color by animateColorAsState(if (on) K.colors.brand else K.colors.muted, Motion.quick(), label = "tab")
            Column(
                Modifier.weight(1f).fillMaxHeight().selectable(on, remember { MutableInteractionSource() }, null, role = Kind.Tab) { App.router.select(t.tab) },
                Arrangement.Center, Alignment.CenterHorizontally,
            ) {
                Box {
                    Ic(t.icon, 24.dp, color)
                    Badge(t.badge, Modifier.align(Alignment.TopEnd).offset(x = 14.dp, y = (-6).dp))
                }
                T(t.title, KType.caption2.semibold(), color, maxLines = 1)
            }
        }
    }
}

@Composable
private fun TabRoot(tab: Tab, approved: Boolean, role: Role) = when (tab) {
    Tab.Home -> if (role == Role.Delivery) DeliveriesView() else if (!approved) PendingView() else OrdersView()
    Tab.Chat -> ChatsView()
    Tab.Menu -> if (LocalScreen.current.wide) { if (role == Role.Front) WideSoldOut() else WideMenu() } else if (role == Role.Front) SoldOutPage() else MenuView()
    Tab.More -> if (!approved && role != Role.Delivery) PendingMore() else MoreView()
}

@Composable
private fun RouteView(r: Route) = when (r) {
    Route.Notifications -> NotificationsPage()
    Route.Refunds -> RefundsPage()
    Route.Problems -> ProblemsPage()
    Route.Reviews -> ReviewsPage()
    Route.Promos -> PromosPage()
    Route.Codes -> CodesPage()
    Route.Report -> ReportPage()
    Route.Payback -> PaybackPage()
    Route.Tokens -> TokensPage()
    Route.Staff -> StaffPage()
    Route.Settings -> SettingsPage()
    Route.Holidays -> ClosuresPage()
    Route.Tables -> TableQrPage()
    Route.Support -> SupportPage()
    Route.ChatSettings -> ChatSettingsPage()
    is Route.Chat -> ChatRoom(r.orderId)
    is Route.Refund -> RefundRoute(r.id)
    Route.Account -> AccountPage()
}

/** ร้านยังไม่อนุมัติ: หน้าเพิ่มเติมแบบสั้น */
@Composable
private fun PendingMore() = Page("เพิ่มเติม") {
    MoreRow(Route.Settings, Icons.Filled.Tune, "ข้อมูลร้าน", "เวลาเปิด-ปิด · ค่าส่ง · แผนที่ · รูป")
    MoreRow(Route.Notifications, Icons.Filled.NotificationsNone, "แจ้งเตือน", "ผลการตรวจและข้อความจากทีมงาน", App.session.unread)
    MoreRow(Route.Support, Icons.AutoMirrored.Filled.HelpOutline, "ติดต่อทีมงาน", "ตอบในเวลาทำการ 9:00–21:00")
    AccountCard()
}
