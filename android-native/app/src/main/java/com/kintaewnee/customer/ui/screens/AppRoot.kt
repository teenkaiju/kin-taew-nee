package com.kintaewnee.customer.ui.screens

import androidx.lifecycle.repeatOnLifecycle
import com.kintaewnee.customer.ui.LocalTab
import com.kintaewnee.customer.store.OrdersStore
import com.kintaewnee.customer.ui.Nav
import com.kintaewnee.customer.ui.components.LocalScreen
import com.kintaewnee.customer.ui.components.EDGE
import com.kintaewnee.customer.ui.components.GAP
import com.kintaewnee.customer.ui.components.LocalInPane
import com.kintaewnee.customer.ui.components.MainBar
import com.kintaewnee.customer.ui.components.panel
import com.kintaewnee.customer.ui.components.RailItem
import com.kintaewnee.customer.ui.components.Readable
import com.kintaewnee.customer.ui.components.rememberScreen
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.displayCutout
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.ui.Alignment
import androidx.navigation.NavGraphBuilder
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.compose.ui.graphics.Color
import com.kintaewnee.customer.ui.components.Motion
import android.content.Context
import androidx.compose.animation.AnimatedContentTransitionScope
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.Chat
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material.icons.outlined.ReceiptLong
import androidx.compose.material3.Icon
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import com.kintaewnee.customer.api.Api
import com.kintaewnee.customer.api.OrderDetail
import com.kintaewnee.customer.api.ChatUnreadResponse
import kotlinx.coroutines.delay
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import com.kintaewnee.customer.AppState
import com.kintaewnee.customer.BuildConfig
import com.kintaewnee.customer.MainActivity
import com.kintaewnee.customer.auth.needsProfile
import com.kintaewnee.customer.auth.needsTerms
import com.kintaewnee.customer.store.AppUpdate
import com.kintaewnee.customer.store.HomeWidgets
import com.kintaewnee.customer.store.Outbox
import com.kintaewnee.customer.store.Push
import com.kintaewnee.customer.store.SlipAsk
import com.kintaewnee.customer.store.Sounds
import com.kintaewnee.customer.ui.LocalNav
import com.kintaewnee.customer.ui.Routes
import com.kintaewnee.customer.ui.routeForUrl
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType

private const val PREFS = "ktn.prefs"

/** ราก: 5 แท็บล่าง + หน้าที่เปิดซ้อน · หน้าต้อนรับครั้งแรก · ขอยอมรับข้อกำหนด/กรอกชื่อก่อนสั่ง */
@Composable
fun AppRoot(activity: MainActivity) {
    val session = AppState.session
    val nav = rememberNavController()
    val me by session.me.collectAsState()
    val loaded by session.loaded.collectAsState()
    val ctx = LocalContext.current
    val prefs = remember { ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE) }
    var welcomeSeen by remember {
        val skip = BuildConfig.TEST_HOOKS && activity.intent?.getBooleanExtra("ktn.skip_welcome", false) == true
        mutableStateOf(skip || prefs.getBoolean("welcome", false))
    }
    val pendingUrl by activity.pendingUrl.collectAsState()
    val updateRule by AppUpdate.required.collectAsState()

    LaunchedEffect(Unit) {
        // ทดสอบอัตโนมัติ (แอป debug เท่านั้น): เข้าบัญชีทดลองก่อนเปิดหน้า
        val email = activity.intent?.getStringExtra("ktn.demo_email")
        if (BuildConfig.TEST_HOOKS && email != null) session.signInDemo(email, activity.intent?.getStringExtra("ktn.demo_password").orEmpty())
        session.start()
    }
    // เวอร์ชันขั้นต่ำจากหลังบ้าน (เช็กอีกครั้งทุกครั้งที่กลับเข้าแอป)
    LaunchedEffect(Unit) { AppUpdate.check() }
    // ล็อกอินแล้ว: โหลดร้านโปรด + ส่ง token แจ้งเตือน
    LaunchedEffect(me?.user?.id) {
        if (me?.user != null) {
            AppState.favorites.load()
            Push.upload()
            HomeWidgets.refresh()
        } else {
            AppState.favorites.reset()
        }
    }
    // กลับเข้าแอป: โหลดสถานะผู้ใช้ใหม่ (เหมือน willEnterForeground ของ iOS)
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    DisposableEffect(lifecycle) {
        var first = true
        val obs = LifecycleEventObserver { _, e ->
            if (e == Lifecycle.Event.ON_STOP) HomeWidgets.refresh()
            if (e == Lifecycle.Event.ON_START) {
                if (!first) {
                    AppState.scope.launch { session.reload() }
                    AppState.scope.launch { AppUpdate.check() }
                }
                first = false
                Push.refreshPermission()
            }
        }
        lifecycle.addObserver(obs)
        onDispose { lifecycle.removeObserver(obs) }
    }
    var tab by rememberSaveable { mutableIntStateOf(if (BuildConfig.TEST_HOOKS) activity.intent?.getIntExtra("ktn.tab", 0) ?: 0 else 0) }
    // เปิดจากแจ้งเตือนหรือวิดเจ็ต · ลิงก์ล้างหลังเปิดเสร็จ ไม่งั้นถูกยกเลิกกลางทางตอนรอโหลดออเดอร์
    suspend fun openUrl(url: String) {
        if (SlipAsk.take(url)) return
        if (url.startsWith("/widget/")) {
            val part = url.removePrefix("/widget/")
            if (part.startsWith("again/")) {
                // สั่งเหมือนเดิม: ใส่ตะกร้าจากออเดอร์นี้แล้วไปหน้ายืนยัน
                if (session.isLoggedIn) runCatching { Api.get<OrderDetail>("/orders/${part.removePrefix("again/")}") }.getOrNull()?.let { d -> reorder(d) { nav.navigate(it) } }
            } else {
                nav.popBackStack(Routes.MAIN, false)
                tab = if (part == "spin") 1 else 0
            }
            return
        }
        routeForUrl(url)?.let { nav.navigate(it) }
    }
    LaunchedEffect(pendingUrl, loaded) {
        val url = pendingUrl ?: return@LaunchedEffect
        if (!loaded) return@LaunchedEffect
        openUrl(url)
        activity.pendingUrl.value = null
    }
    // หน้าส้มตอนเปิดแอป: ข้อมูลหน้าแรกครบหรือต่อเน็ตไม่ได้แล้วค่อยออก
    LaunchedEffect(Unit) { if (!Opening.done) Opening.wait(tab == 0 && activity.pendingUrl.value == null, !welcomeSeen, activity.pendingUrl) }
    // เปิดแอปตอนไม่มีเน็ต ยังไม่รู้ว่าใครใช้อยู่: เน็ตกลับมาแล้วถามใหม่
    LaunchedEffect(Outbox.network) { if (loaded && me == null) session.reload() }
    var chatUnread by remember { mutableIntStateOf(0) }
    // เวลาข้อความล่าสุดที่รู้แล้ว · null = เพิ่งเปิดแอป (ไม่ดังย้อนหลัง)
    var chatSeenAt by remember { mutableStateOf<Long?>(null) }
    // ดูแชทที่ยังไม่อ่านทุก 20 วินาที (ออกจากระบบ = ไม่แสดง)
    LaunchedEffect(me?.user?.id, tab) {
        while (true) {
            if (me?.user == null) { chatUnread = 0; chatSeenAt = null; break }
            runCatching { Api.get<ChatUnreadResponse>("/chats/unread") }.getOrNull()?.let {
                chatUnread = it.chats + it.asks + minOf(it.team, 1)
                val at = maxOf(it.latest?.at ?: 0L, it.latestAsk?.at ?: 0L)
                val seen = chatSeenAt
                if (seen != null && at > seen) Sounds.play(Sounds.Name.Chat)
                chatSeenAt = maxOf(seen ?: 0L, at)
            }
            delay(20_000)
        }
    }
    val screen = rememberScreen()
    // มือถือ: ออเดอร์ที่กำลังทำ (แถบหน้าแรก ตัวเลขบนแท็บ แท็บออเดอร์) · ดูเฉพาะตอนแอปอยู่หน้าจอ
    val pokes by OrdersStore.pokes.collectAsState()
    LaunchedEffect(me?.user?.id) { OrdersStore.reset() }
    LaunchedEffect(me?.user?.id, tab, pokes, screen.wide) {
        if (me?.user == null || screen.wide) return@LaunchedEffect
        lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) { OrdersStore.watch() }
    }

    // เวอร์ชันเก่ากว่าขั้นต่ำที่หลังบ้านตั้ง = หน้าให้อัปเดตแทนทั้งแอป
    val rule = updateRule
    if (rule != null) {
        UpdateRequiredScreen(rule)
        return
    }

    UpdateOffer()
    CompositionLocalProvider(LocalNav provides remember(nav) { Nav(nav) }, LocalScreen provides screen, LocalTab provides { tab = it }) {
        Box(Modifier.fillMaxSize().background(K.colors.bgSoft)) {
            NavHost(
                nav,
                startDestination = Routes.MAIN,
                // หน้าส้มยังคลุมอยู่: โปรแกรมอ่านหน้าจอไม่อ่านหน้าข้างใต้
                modifier = Modifier.fillMaxSize().then(if (Opening.done) Modifier else Modifier.clearAndSetSemantics {}).windowInsetsPadding(WindowInsets.displayCutout.only(WindowInsetsSides.Horizontal)),
                enterTransition = { slideIntoContainer(AnimatedContentTransitionScope.SlideDirection.Start, Motion.open()) },
                exitTransition = { fadeOut(tween(Motion.OPEN)) },
                popEnterTransition = { fadeIn(tween(Motion.CLOSE)) },
                popExitTransition = { slideOutOfContainer(AnimatedContentTransitionScope.SlideDirection.End, tween(Motion.OPEN, easing = Motion.Out)) },
            ) {
                composable(Routes.MAIN) { MainTabs(tab, { tab = it }, chatUnread) }
                pages()
            }

            when {
                loaded && me?.user == null && !welcomeSeen && !screen.wide -> PhoneLogin { welcomeSeen = true; prefs.edit().putBoolean("welcome", true).apply() }
                loaded && me?.user == null && !welcomeSeen -> WelcomeScreen(
                    onLogin = { welcomeSeen = true; prefs.edit().putBoolean("welcome", true).apply(); nav.navigate(Routes.LOGIN) },
                    onSkip = { welcomeSeen = true; prefs.edit().putBoolean("welcome", true).apply() },
                )
                me.needsTerms -> TermsScreen()
                me.needsProfile -> ProfileEditScreen(required = true)
            }
            SplashCover()
        }
    }
}

/** ทุกหน้าที่เปิดซ้อนได้ (ใช้ทั้งเต็มจอ และในช่องขวาของหน้าสองช่อง) */
private fun NavGraphBuilder.pages() {
    composable("shop/{id}?item={item}", listOf(navArgument("id") { type = NavType.StringType }, navArgument("item") { type = NavType.StringType; nullable = true; defaultValue = null })) {
        ShopScreen(it.arguments?.getString("id").orEmpty(), it.arguments?.getString("item"))
    }
    composable("checkout/{id}", listOf(navArgument("id") { type = NavType.StringType })) {
        val id = it.arguments?.getString("id").orEmpty()
        // จอกว้าง: ตะกร้าและการสั่งอยู่ข้างเมนูในหน้าร้าน
        if (LocalScreen.current.wide && !LocalInPane.current) ShopScreen(id) else Readable { CheckoutScreen(id) }
    }
    composable("order/{id}", listOf(navArgument("id") { type = NavType.StringType })) {
        val id = it.arguments?.getString("id").orEmpty()
        if (LocalScreen.current.wide && !LocalInPane.current) WideOrderPage(id) else Readable { OrderScreen(id) }
    }
    composable("chat/{id}", listOf(navArgument("id") { type = NavType.StringType })) { Readable(820.dp) { ChatScreen(it.arguments?.getString("id").orEmpty()) } }
    composable("ask/{id}", listOf(navArgument("id") { type = NavType.StringType })) { Readable(820.dp) { AskScreen(it.arguments?.getString("id").orEmpty()) } }
    composable("team?about={about}", listOf(navArgument("about") { type = NavType.StringType; nullable = true; defaultValue = null })) { Readable(820.dp) { TeamChatScreen(it.arguments?.getString("about")) } }
    composable("receipt/{id}", listOf(navArgument("id") { type = NavType.StringType })) { Readable(640.dp) { ReceiptScreen(it.arguments?.getString("id").orEmpty()) } }
    composable(Routes.NOTIFICATIONS) { Readable { NotificationsScreen() } }
    composable(Routes.LOGIN) { Readable(640.dp) { LoginScreen() } }
    composable(Routes.SUPPORT) { Readable { SupportScreen() } }
    composable(Routes.BLOCKED) { Readable { BlockedShopsScreen() } }
    composable(Routes.PAYMENTS) { ReceiptsScreen() }
    composable(Routes.PROFILE) { Readable { ProfileEditScreen(required = false) } }
    composable(Routes.SEARCH) { SearchScreen() }
    composable(
        Routes.PLACE,
        enterTransition = { slideIntoContainer(AnimatedContentTransitionScope.SlideDirection.Up, Motion.open()) },
        popExitTransition = { slideOutOfContainer(AnimatedContentTransitionScope.SlideDirection.Down, tween(Motion.OPEN, easing = Motion.Out)) },
    ) { PlaceScreen() }
    composable(Routes.SPIN) { Readable(640.dp) { SpinScreen(pushed = true) } }
    composable(Routes.ACCT_MORE) { Readable { AcctMoreScreen() } }
    composable(Routes.ACCT_SUMMARY) { Readable { AcctSummaryScreen() } }
    composable(Routes.ACCT_HISTORY) { Readable { AcctHistoryScreen() } }
    composable(Routes.ACCT_FAVORITES) { Readable { AcctFavoritesScreen() } }
    composable(Routes.ACCT_ADDRESSES) { Readable { AcctAddressesScreen() } }
    composable(Routes.ACCT_CODES) { Readable { AcctCodesScreen() } }
    composable(Routes.ACCT_REVIEWS) { Readable { AcctReviewsScreen() } }
    composable(Routes.ACCT_DIET) { Readable { AcctDietScreen() } }
    composable(Routes.ACCT_INVITE) { Readable { AcctInviteScreen() } }
    composable(Routes.ACCT_NOTIFY) { Readable { AcctNotifyScreen() } }
    composable(Routes.ACCT_SETTINGS) { Readable { AcctSettingsScreen() } }
    composable(Routes.ACCT_LINKED) { Readable { AcctLinkedScreen() } }
    composable("problem?order={order}", listOf(navArgument("order") { type = NavType.StringType; nullable = true; defaultValue = null })) {
        Readable { AcctProblemScreen(it.arguments?.getString("order")) }
    }
}

private val tabs = listOf(
    RailItem("หน้าแรก", Icons.Outlined.Home),
    RailItem("จับฉลาก", res = com.kintaewnee.customer.R.drawable.ic_pinto),
    RailItem("ออเดอร์", Icons.Outlined.ReceiptLong),
    RailItem("แชท", Icons.AutoMirrored.Outlined.Chat),
    RailItem("บัญชี", Icons.Outlined.Person),
)

/** 5 แท็บ (แจ้งเตือนอยู่ที่ปุ่มกระดิ่งหน้าแรก) · จอแคบมีแถบล่าง · จอกว้างใช้แถบบน (MainBar) และแชท บัญชีเป็นสองช่อง */
@Composable
private fun MainTabs(tab: Int, setTab: (Int) -> Unit, chatUnread: Int) {
    val screen = LocalScreen.current
    val tabStates = rememberSaveableStateHolder()
    val haptic = LocalHapticFeedback.current
    val c = K.colors
    val me by AppState.session.me.collectAsState()
    // จำตำแหน่งเลื่อนของแต่ละแท็บไว้ สลับกลับมาอยู่ที่เดิม
    val page: @Composable () -> Unit = {
        tabStates.SaveableStateProvider(tab) {
            val split = screen.wide && me?.user != null
            when (tab) {
                0 -> HomeScreen()
                1 -> Readable(640.dp) { SpinScreen() }
                2 -> if (split) WideOrders() else Readable { OrdersListScreen() }
                3 -> SplitTab(split, "เลือกแชทจากรายการด้านซ้าย", { setTab(0) }) { ChatsListScreen() }
                else -> SplitTab(split, "เลือกจากรายการด้านซ้าย", { setTab(0) }) { AccountScreen() }
            }
        }
    }
    if (screen.wide) {
        // เว้นขอบระบบครั้งเดียวตรงนี้ หน้าข้างในไม่เว้นซ้ำ
        Column(Modifier.fillMaxSize().background(c.bgSoft).statusBarsPadding().navigationBarsPadding()) {
            MainBar(tabs, tab, { if (it == 3) chatUnread else 0 }) { i ->
                if (tab != i) haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                setTab(i)
            }
            Box(Modifier.weight(1f).fillMaxWidth()) { page() }
        }
        return
    }
    Scaffold(
        containerColor = c.bgSoft,
        bottomBar = {
            val orders by OrdersStore.state.collectAsState()
            PhoneTabBar(tabs, tab, { if (it == 2 && me?.user != null) orders.active.size else if (it == 3) chatUnread else 0 }) { i ->
                if (tab != i) haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                setTab(i)
            }
        },
    ) { pad ->
        Box(Modifier.padding(bottom = pad.calculateBottomPadding()).fillMaxSize()) { page() }
    }
}

private const val EMPTY = "empty"

/** จอกว้าง: รายการค้างไว้ซ้าย เปิดหน้าย่อยในช่องขวา · จอแคบหรือยังไม่ได้เข้าสู่ระบบ: หน้าเดียวเหมือนเดิม */
@Composable
private fun SplitTab(split: Boolean, empty: String, onHome: () -> Unit, list: @Composable () -> Unit) {
    if (!split) return Readable { list() }
    val screen = LocalScreen.current
    val detail = rememberNavController()
    var picked by rememberSaveable { mutableStateOf<String?>(null) }
    val entry by detail.currentBackStackEntryAsState()
    val route = entry?.destination?.route
    fun open(r: String) {
        picked = r
        detail.navigate(r) { popUpTo(EMPTY); launchSingleTop = false }
    }
    Row(Modifier.fillMaxSize().padding(horizontal = EDGE), Arrangement.spacedBy(GAP)) {
        CompositionLocalProvider(
            LocalNav provides Nav(detail, if (route == EMPTY) null else picked, onPick = ::open, onFirst = { if (picked == null) open(it) }, onHome = onHome),
            LocalScreen provides screen.copy(pane = screen.list),
        ) { Box(Modifier.width(screen.list).fillMaxHeight().panel()) { list() } }
        CompositionLocalProvider(
            LocalNav provides Nav(detail, atRoot = detail.previousBackStackEntry?.destination?.route == EMPTY, onHome = onHome),
            LocalScreen provides screen.copy(pane = screen.pane - screen.list - GAP),
            LocalInPane provides true,
        ) {
            NavHost(
                detail, startDestination = EMPTY, modifier = Modifier.weight(1f).fillMaxHeight().panel(K.colors.bgSoft),
                enterTransition = { fadeIn(tween(Motion.CLOSE)) }, exitTransition = { fadeOut(tween(Motion.CLOSE)) },
                popEnterTransition = { fadeIn(tween(Motion.CLOSE)) }, popExitTransition = { fadeOut(tween(Motion.CLOSE)) },
            ) {
                composable(EMPTY) {
                    Box(Modifier.fillMaxSize().background(K.colors.bgSoft), contentAlignment = Alignment.Center) {
                        Text(empty, style = KType.subheadline, color = K.colors.muted)
                    }
                }
                pages()
            }
        }
    }
}
