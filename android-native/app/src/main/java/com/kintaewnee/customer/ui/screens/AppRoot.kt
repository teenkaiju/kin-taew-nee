package com.kintaewnee.customer.ui.screens

import androidx.compose.animation.core.Animatable
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.LayoutCoordinates
import androidx.compose.ui.layout.onGloballyPositioned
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
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import com.kintaewnee.customer.api.Api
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
import com.kintaewnee.customer.store.Push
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
        val skip = BuildConfig.DEBUG && activity.intent?.getBooleanExtra("ktn.skip_welcome", false) == true
        mutableStateOf(skip || prefs.getBoolean("welcome", false))
    }
    val pendingUrl by activity.pendingUrl.collectAsState()

    LaunchedEffect(Unit) { session.start() }
    // ล็อกอินแล้ว: โหลดร้านโปรด + ส่ง token แจ้งเตือน
    LaunchedEffect(me?.user?.id) {
        if (me?.user != null) {
            AppState.favorites.load()
            Push.upload()
        } else {
            AppState.favorites.reset()
        }
    }
    // กลับเข้าแอป: โหลดสถานะผู้ใช้ใหม่ (เหมือน willEnterForeground ของ iOS)
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    DisposableEffect(lifecycle) {
        var first = true
        val obs = LifecycleEventObserver { _, e ->
            if (e == Lifecycle.Event.ON_START) {
                if (!first) AppState.scope.launch { session.reload() }
                first = false
                Push.refreshPermission()
            }
        }
        lifecycle.addObserver(obs)
        onDispose { lifecycle.removeObserver(obs) }
    }
    // เปิดจากแจ้งเตือน
    LaunchedEffect(pendingUrl, loaded) {
        val url = pendingUrl ?: return@LaunchedEffect
        if (!loaded) return@LaunchedEffect
        activity.pendingUrl.value = null
        routeForUrl(url)?.let { nav.navigate(it) }
    }

    CompositionLocalProvider(LocalNav provides nav) {
        Box(Modifier.fillMaxSize().background(K.colors.bgSoft)) {
            NavHost(
                nav,
                startDestination = Routes.MAIN,
                enterTransition = { slideIntoContainer(AnimatedContentTransitionScope.SlideDirection.Start, Motion.open()) },
                exitTransition = { fadeOut(tween(Motion.OPEN)) },
                popEnterTransition = { fadeIn(tween(Motion.CLOSE)) },
                popExitTransition = { slideOutOfContainer(AnimatedContentTransitionScope.SlideDirection.End, tween(Motion.OPEN, easing = Motion.Out)) },
            ) {
                composable(Routes.MAIN) { MainTabs() }
                composable("shop/{id}", listOf(navArgument("id") { type = NavType.StringType })) { ShopScreen(it.arguments?.getString("id").orEmpty()) }
                composable("checkout/{id}", listOf(navArgument("id") { type = NavType.StringType })) { CheckoutScreen(it.arguments?.getString("id").orEmpty()) }
                composable("order/{id}", listOf(navArgument("id") { type = NavType.StringType })) { OrderScreen(it.arguments?.getString("id").orEmpty()) }
                composable("chat/{id}", listOf(navArgument("id") { type = NavType.StringType })) { ChatScreen(it.arguments?.getString("id").orEmpty()) }
                composable("receipt/{id}", listOf(navArgument("id") { type = NavType.StringType })) { ReceiptScreen(it.arguments?.getString("id").orEmpty()) }
                composable(Routes.NOTIFICATIONS) { NotificationsScreen() }
                composable(Routes.LOGIN) { LoginScreen() }
                composable(Routes.SUPPORT) { SupportScreen() }
                composable(Routes.BLOCKED) { BlockedShopsScreen() }
                composable(Routes.PAYMENTS) { PaymentsScreen() }
                composable(Routes.PROFILE) { ProfileEditScreen(required = false) }
                composable(Routes.SPIN) { SpinScreen(pushed = true) }
                composable(Routes.ACCT_MORE) { AcctMoreScreen() }
                composable(Routes.ACCT_SUMMARY) { AcctSummaryScreen() }
                composable(Routes.ACCT_HISTORY) { AcctHistoryScreen() }
                composable(Routes.ACCT_FAVORITES) { AcctFavoritesScreen() }
                composable(Routes.ACCT_ADDRESSES) { AcctAddressesScreen() }
                composable(Routes.ACCT_CODES) { AcctCodesScreen() }
                composable(Routes.ACCT_REVIEWS) { AcctReviewsScreen() }
                composable(Routes.ACCT_DIET) { AcctDietScreen() }
                composable(Routes.ACCT_INVITE) { AcctInviteScreen() }
                composable(Routes.ACCT_NOTIFY) { AcctNotifyScreen() }
                composable(Routes.ACCT_SETTINGS) { AcctSettingsScreen() }
                composable(Routes.ACCT_LINKED) { AcctLinkedScreen() }
                composable("problem?order={order}", listOf(navArgument("order") { type = NavType.StringType; nullable = true; defaultValue = null })) {
                    AcctProblemScreen(it.arguments?.getString("order"))
                }
            }

            when {
                loaded && me?.user == null && !welcomeSeen -> WelcomeScreen(
                    onLogin = { welcomeSeen = true; prefs.edit().putBoolean("welcome", true).apply(); nav.navigate(Routes.LOGIN) },
                    onSkip = { welcomeSeen = true; prefs.edit().putBoolean("welcome", true).apply() },
                )
                me.needsTerms -> TermsScreen()
                me.needsProfile -> ProfileEditScreen(required = true)
            }
        }
    }
}

/** icon = ไอคอน Material · res = ไอคอนวาดเอง (ปิ่นโตของแท็บจับฉลาก) */
private data class Tab(val title: String, val icon: androidx.compose.ui.graphics.vector.ImageVector? = null, val res: Int? = null)

private val tabs = listOf(
    Tab("หน้าแรก", Icons.Outlined.Home),
    Tab("จับฉลาก", res = com.kintaewnee.customer.R.drawable.ic_pinto),
    Tab("ออเดอร์", Icons.Outlined.ReceiptLong),
    Tab("แชท", Icons.AutoMirrored.Outlined.Chat),
    Tab("บัญชี", Icons.Outlined.Person),
)

/** แถบล่าง 5 แท็บ (แจ้งเตือนอยู่ที่ปุ่มกระดิ่งหน้าแรก) */
@Composable
private fun MainTabs() {
    var tab by rememberSaveable { mutableIntStateOf(0) }
    val tabStates = rememberSaveableStateHolder()
    val haptic = LocalHapticFeedback.current
    val c = K.colors
    val me by AppState.session.me.collectAsState()
    var chatUnread by remember { mutableIntStateOf(0) }
    // ดูแชทที่ยังไม่อ่านทุก 20 วินาที (ออกจากระบบ = ไม่แสดง)
    LaunchedEffect(me?.user?.id, tab) {
        while (true) {
            if (me?.user == null) { chatUnread = 0; break }
            runCatching { Api.get<ChatUnreadResponse>("/chats/unread") }.getOrNull()?.let { chatUnread = it.chats }
            delay(20_000)
        }
    }
    Scaffold(
        containerColor = c.bgSoft,
        bottomBar = {
            // แถบสีหลังไอคอนเลื่อนไปแท็บที่กด (วัดตำแหน่งจากไอคอนจริง)
            val spots = remember { arrayOfNulls<LayoutCoordinates>(tabs.size + 1) }
            val centers = remember { mutableStateMapOf<Int, Offset>() }
            fun placed(i: Int, at: LayoutCoordinates) {
                spots[i] = at
                val bar = spots.last()?.takeIf { it.isAttached } ?: return
                tabs.indices.forEach { n ->
                    val icon = spots[n]?.takeIf { it.isAttached } ?: return@forEach
                    centers[n] = bar.localPositionOf(icon, Offset(icon.size.width / 2f, icon.size.height / 2f))
                }
            }
            val at = centers[tab]
            val pillX = remember { Animatable(Float.NaN) }
            LaunchedEffect(at?.x) {
                val x = at?.x ?: return@LaunchedEffect
                if (pillX.value.isNaN()) pillX.snapTo(x) else pillX.animateTo(x, Motion.open())
            }
            NavigationBar(
                Modifier.background(c.surface).onGloballyPositioned { placed(tabs.size, it) }.drawBehind {
                    val y = at?.y ?: return@drawBehind
                    if (pillX.value.isNaN()) return@drawBehind
                    val s = Size(64.dp.toPx(), 32.dp.toPx())
                    drawRoundRect(c.fill, Offset(pillX.value - s.width / 2, y - s.height / 2), s, CornerRadius(s.height / 2))
                },
                containerColor = Color.Transparent, tonalElevation = 0.dp,
            ) {
                tabs.forEachIndexed { i, t ->
                    NavigationBarItem(
                        selected = tab == i,
                        onClick = {
                            if (tab != i) haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                            tab = i
                        },
                        icon = {
                            Box(Modifier.onGloballyPositioned { placed(i, it) }) {
                                if (i == 3 && chatUnread > 0) {
                                    BadgedBox(badge = { Badge(containerColor = c.brand) { Text("$chatUnread") } }) { TabIcon(t) }
                                } else {
                                    TabIcon(t)
                                }
                            }
                        },
                        label = { Text(t.title, style = KType.caption2) },
                        colors = NavigationBarItemDefaults.colors(
                            selectedIconColor = c.ink,
                            selectedTextColor = c.ink,
                            indicatorColor = Color.Transparent,
                            unselectedIconColor = c.muted,
                            unselectedTextColor = c.muted,
                        ),
                    )
                }
            }
        },
    ) { pad ->
        Box(Modifier.padding(bottom = pad.calculateBottomPadding()).fillMaxSize()) {
            // จำตำแหน่งเลื่อนของแต่ละแท็บไว้ สลับกลับมาอยู่ที่เดิม
            tabStates.SaveableStateProvider(tab) {
                when (tab) {
                    0 -> HomeScreen()
                    1 -> SpinScreen()
                    2 -> OrdersListScreen()
                    3 -> ChatsListScreen()
                    else -> AccountScreen()
                }
            }
        }
    }
}

@Composable
private fun TabIcon(t: Tab) {
    if (t.res != null) Icon(androidx.compose.ui.res.painterResource(t.res), null)
    else if (t.icon != null) Icon(t.icon, null)
}
