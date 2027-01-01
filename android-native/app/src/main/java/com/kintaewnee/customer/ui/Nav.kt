package com.kintaewnee.customer.ui

import androidx.compose.runtime.compositionLocalOf
import androidx.navigation.NavHostController
import androidx.navigation.NavOptionsBuilder

/** หน้าที่ไปต่อได้จากทุกแท็บ (เหมือน Route ของ iOS) */
object Routes {
    const val MAIN = "main"
    const val LOGIN = "login"
    const val NOTIFICATIONS = "notifications"
    const val SUPPORT = "support"
    const val BLOCKED = "blocked"
    const val PAYMENTS = "payments"
    const val PROFILE = "profile"
    const val SPIN = "spin"
    const val SEARCH = "search"
    /** สั่งจาก: ปักหมุดและตั้งชื่อที่ที่อยู่ (มือถือ) */
    const val PLACE = "place"
    const val ACCT_MORE = "acct/more"
    const val ACCT_SUMMARY = "acct/summary"
    const val ACCT_HISTORY = "acct/history"
    const val ACCT_FAVORITES = "acct/favorites"
    const val ACCT_ADDRESSES = "acct/addresses"
    const val ACCT_CODES = "acct/codes"
    const val ACCT_REVIEWS = "acct/reviews"
    const val ACCT_DIET = "acct/diet"
    const val ACCT_INVITE = "acct/invite"
    const val ACCT_NOTIFY = "acct/notify"
    const val ACCT_SETTINGS = "acct/settings"
    const val ACCT_LINKED = "acct/linked"
    fun problem(orderId: String? = null) = if (orderId == null) "problem" else "problem?order=$orderId"
    fun shop(id: String) = "shop/$id"
    /** เข้าหน้าร้านแล้วเปิดเมนูนี้ให้เลือกเลย */
    fun menu(shop: String, item: String) = "shop/$shop?item=$item"
    fun checkout(id: String) = "checkout/$id"
    fun order(id: String) = "order/$id"
    fun chat(id: String) = "chat/$id"
    /** ถามร้านก่อนสั่ง */
    fun ask(shopId: String) = "ask/$shopId"
    /** แชทกับทีมงาน · about = รหัสออเดอร์ที่จะถาม */
    fun team(about: String? = null) = if (about == null) "team" else "team?about=$about"
    fun receipt(id: String) = "receipt/$id"
}

/**
 * ตัวเปิดหน้าที่ทุกหน้าใช้ (LocalNav.current)
 * - ปกติ: เปิดหน้าใหม่ทับเต็มจอ
 * - หน้าสองช่องบนจอกว้าง (ออเดอร์ แชท บัญชี): รายการซ้ายเปิดหน้าในช่องขวา (onPick) · หน้าในช่องขวาเปิดซ้อนกันเองในช่องนั้น
 */
class Nav(
    val controller: NavHostController,
    /** หน้าที่เปิดอยู่ในช่องขวา (ใช้ขึ้นสีแถวที่เลือก) */
    val selected: String? = null,
    /** หน้าแรกของช่องขวา: ไม่มีปุ่มกลับ */
    val atRoot: Boolean = false,
    private val onPick: ((String) -> Unit)? = null,
    private val onFirst: ((String) -> Unit)? = null,
    private val onHome: (() -> Unit)? = null,
) {
    /** true = หน้านี้เป็นรายการด้านซ้าย */
    val isList get() = onPick != null
    val previousBackStackEntry get() = controller.previousBackStackEntry

    fun navigate(route: String, options: NavOptionsBuilder.() -> Unit = {}) {
        if (onPick != null) onPick.invoke(route) else controller.navigate(route, options)
    }

    /** รายการโหลดเสร็จ: เปิดหน้านี้ไว้ในช่องขวาถ้ายังไม่ได้เลือกอะไร (จอแคบไม่ทำอะไร) */
    fun first(route: String) { onFirst?.invoke(route) }

    fun popBackStack(): Boolean = controller.popBackStack()

    fun popBackStack(route: String, inclusive: Boolean): Boolean {
        if (route == Routes.MAIN && onHome != null) { onHome.invoke(); return true }
        return controller.popBackStack(route, inclusive)
    }
}

/** ไปแท็บล่าง (0 หน้าแรก · 1 จับฉลาก · 2 ออเดอร์ · 3 แชท · 4 บัญชี) จากหน้าแรกของแท็บอื่น */
val LocalTab = compositionLocalOf<(Int) -> Unit> { {} }

val LocalNav = compositionLocalOf<Nav> { error("ยังไม่ได้ตั้ง NavHost") }

/** แปลงลิงก์ของเว็บ (จากแจ้งเตือน) เป็นหน้าในแอป · ไม่รู้จัก = null */
fun routeForUrl(url: String): String? {
    val path = url.substringAfter("://", url).let { if (url.contains("://")) "/" + it.substringAfter("/", "") else it }
        .substringBefore("?").substringBefore("#").trimEnd('/')
    val parts = path.split("/").filter { it.isNotEmpty() }
    return when {
        parts.size >= 3 && parts[0] == "orders" && parts[2] == "chat" -> Routes.chat(parts[1])
        parts.size >= 2 && parts[0] == "orders" -> Routes.order(parts[1])
        parts.size >= 3 && parts[0] == "o" && parts[2] == "receipt" -> Routes.receipt(parts[1])
        parts.size >= 2 && parts[0] == "o" -> Routes.order(parts[1])
        parts.size >= 2 && parts[0] == "chat" && parts[1] == "team" -> Routes.team()
        parts.size >= 3 && (parts[0] == "shops" || parts[0] == "s") && parts[2] == "ask" -> Routes.ask(parts[1])
        // /s/<id> = ลิงก์ที่ปุ่มแชร์ร้านส่งออกไป
        parts.size >= 2 && (parts[0] == "shops" || parts[0] == "s") -> Routes.shop(parts[1])
        parts.isNotEmpty() && parts[0] == "notifications" -> Routes.NOTIFICATIONS
        else -> null
    }
}
