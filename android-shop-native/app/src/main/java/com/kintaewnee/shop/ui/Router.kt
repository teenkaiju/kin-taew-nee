package com.kintaewnee.shop.ui

import androidx.compose.foundation.layout.size
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshots.SnapshotStateList
import com.kintaewnee.shop.api.ChatSettings

/** หน้าที่เปิดต่อจากแท็บได้ */
sealed interface Route {
    data object Notifications : Route
    data object Refunds : Route
    data object Problems : Route
    data object Reviews : Route
    data object Promos : Route
    data object Codes : Route
    data object Report : Route
    data object Payback : Route
    data object Tokens : Route
    data object Ads : Route
    data object Staff : Route
    data object Settings : Route
    data object Holidays : Route
    data object Tables : Route
    data object Support : Route
    data object ChatSettings : Route
    data class Chat(val orderId: String) : Route
    /** ลูกค้าถามก่อนสั่ง */
    data class Ask(val id: String) : Route
    data object Blocked : Route
    data object DeleteAccount : Route
    /** จอกว้าง: คืนเงินทีละรายการ · บัญชี เสียง และหน้าจอ */
    data class Refund(val id: String) : Route
    data object Account : Route
    /** มือถือ: ตรวจสลิป ขายหน้าร้าน แก้เมนู (null = เพิ่มใหม่) ตั้งค่าร้านทีละส่วน งานส่งทีละงาน */
    data class Slip(val id: String) : Route
    data object Walkin : Route
    data class Dish(val id: String?) : Route
    data class ShopForm(val section: ShopSection) : Route
    data class Job(val id: String) : Route
}

/** ส่วนของหน้าตั้งค่าร้าน */
enum class ShopSection(val title: String) { Info("ข้อมูลร้าน"), Hours("เวลาและคิว"), Methods("วิธีรับและค่าส่ง"), Pay("รับเงิน") }

enum class Tab { Home, Chat, Menu, Alerts, More }

/** ช่องของออเดอร์บนมือถือ */
enum class Lane { New, Cooking, Ready, Done }

/** แท็บล่างและหน้าที่ซ้อนอยู่ในแต่ละแท็บ (จำแยกกัน) */
class Router {
    var tab by mutableStateOf(Tab.Home)
        private set
    /** จอกว้าง: ออเดอร์ที่กำลังตรวจสลิปเต็มจอ */
    var slip by mutableStateOf<String?>(null)
    /** มือถือ: จำไว้ข้างนอกหน้า เพราะรับออเดอร์จากหน้าเต็มจอแล้วต้องพาไปช่องกำลังทำ */
    var lane by mutableStateOf(Lane.New)
    private val stacks: Map<Tab, SnapshotStateList<Route>> = Tab.entries.associateWith { mutableStateListOf() }

    fun stack(t: Tab = tab): List<Route> = stacks.getValue(t)

    /** แตะแท็บเดิมซ้ำ = กลับหน้าแรกของแท็บ */
    fun select(t: Tab) {
        if (t == tab) stacks.getValue(t).clear() else tab = t
    }

    fun push(r: Route) {
        val s = stacks.getValue(tab)
        if (s.lastOrNull() != r) s.add(r)
    }

    /** เปิดจากรายการซ้ายของหน้าสองช่อง: แทนที่ทุกหน้าที่เปิดอยู่ในช่องขวา */
    fun replace(r: Route) {
        val s = stacks.getValue(tab)
        if (s.size == 1 && s[0] == r) return
        s.clear()
        s.add(r)
    }

    fun back() { stacks.getValue(tab).removeLastOrNull() }

    fun reset() {
        tab = Tab.Home
        slip = null
        job = null
        lane = Lane.New
        stacks.values.forEach { it.clear() }
    }

    fun openChat(orderId: String) {
        slip = null
        show(Tab.Chat, Route.Chat(orderId))
    }

    /** ไปช่องของหน้าออเดอร์บนมือถือ */
    fun home(l: Lane) {
        lane = l
        show(Tab.Home)
    }

    /** งานส่งที่กดมาจากวิดเจ็ตหรือแจ้งเตือนสด (จอกว้างเลือกงานนั้นในรายการ มือถือเปิดเป็นหน้า) */
    var job by mutableStateOf<String?>(null)
    fun home() = show(Tab.Home)
    fun pushJob(id: String) {
        job = null
        show(Tab.Home, Route.Job(id))
    }

    /** มือถือ: ตรวจสลิปเป็นหน้าที่เลื่อนเข้ามาในแท็บออเดอร์ */
    fun pushSlip(id: String) {
        slip = null
        show(Tab.Home, Route.Slip(id))
    }

    /** ร้านที่ยังไม่อนุมัติไม่มีแท็บแจ้งเตือน: เปิดเป็นหน้าในเพิ่มเติมแทน */
    fun alertsInMore() = show(Tab.More, Route.Notifications)

    /** ปิดหน้าที่เปิดอยู่ในแท็บ กลับไปรายการแรก */
    fun root(t: Tab) = stacks.getValue(t).clear()

    private fun show(t: Tab, vararg r: Route) {
        tab = t
        stacks.getValue(t).apply { clear(); addAll(r) }
    }

    /** เปิดหน้าตามลิงก์ของเว็บร้าน (แจ้งเตือนส่งมาเป็น "/shop/...") */
    fun open(url: String) {
        val chat = Regex("[?&]chat=([^&#]+)").find(url)?.groupValues?.get(1)
        if (chat != null) return show(Tab.Chat, Route.Chat(chat))
        val ask = Regex("[?&]ask=([^&#]+)").find(url)?.groupValues?.get(1)
        if (ask != null) return show(Tab.Chat, Route.Ask(ask))
        when (url.substringBefore('?').substringBefore('#').trimEnd('/').substringAfterLast('/')) {
            "chat" -> show(Tab.Chat)
            "menu" -> show(Tab.Menu)
            "more" -> show(Tab.More)
            "support" -> show(Tab.More, Route.Support)
            "refunds" -> show(Tab.More, Route.Refunds)
            "problems" -> show(Tab.More, Route.Problems)
            "reviews" -> show(Tab.More, Route.Reviews)
            "promos" -> show(Tab.More, Route.Promos)
            "discounts" -> show(Tab.More, Route.Codes)
            "report" -> show(Tab.More, Route.Report)
            "payback" -> show(Tab.More, Route.Payback)
            "tokens" -> show(Tab.More, Route.Tokens)
            "ads" -> show(Tab.More, Route.Tokens, Route.Ads)
            "staff" -> show(Tab.More, Route.Staff)
            "settings" -> show(Tab.More, Route.Settings)
            "holidays" -> show(Tab.More, Route.Holidays)
            "tables" -> show(Tab.More, Route.Tables)
            "blocked" -> show(Tab.More, Route.Blocked)
            "delete" -> show(Tab.More, Route.DeleteAccount)
            "notifications" -> show(Tab.Alerts)
            else -> show(Tab.Home)
        }
    }
}
