package com.kintaewnee.customer.ui

import androidx.compose.runtime.staticCompositionLocalOf
import androidx.navigation.NavHostController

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
    fun checkout(id: String) = "checkout/$id"
    fun order(id: String) = "order/$id"
    fun chat(id: String) = "chat/$id"
    fun receipt(id: String) = "receipt/$id"
}

val LocalNav = staticCompositionLocalOf<NavHostController> { error("ยังไม่ได้ตั้ง NavHost") }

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
        parts.size >= 2 && parts[0] == "shops" -> Routes.shop(parts[1])
        parts.isNotEmpty() && parts[0] == "notifications" -> Routes.NOTIFICATIONS
        else -> null
    }
}
