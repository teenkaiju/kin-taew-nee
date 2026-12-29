package com.kintaewnee.shop.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.HelpOutline
import androidx.compose.material.icons.automirrored.filled.PlaylistAdd
import androidx.compose.material.icons.filled.PushPin
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.kintaewnee.shop.App
import com.kintaewnee.shop.api.Badges
import com.kintaewnee.shop.api.ChatSettings
import com.kintaewnee.shop.api.ShopOrder
import com.kintaewnee.shop.api.SupportPeek
import com.kintaewnee.shop.launchApp
import com.kintaewnee.shop.store.ShopStore.Watch
import com.kintaewnee.shop.ui.BKK
import com.kintaewnee.shop.ui.Labels
import com.kintaewnee.shop.ui.Route
import com.kintaewnee.shop.ui.components.Ask
import com.kintaewnee.shop.ui.components.AskDialog
import com.kintaewnee.shop.ui.components.CircleButton
import com.kintaewnee.shop.ui.components.Ic
import com.kintaewnee.shop.ui.components.LoadingOrError
import com.kintaewnee.shop.ui.components.PhonePull
import com.kintaewnee.shop.ui.components.PhoneRoot
import com.kintaewnee.shop.ui.components.Pill
import com.kintaewnee.shop.ui.components.PopBadge
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.TitleRow
import com.kintaewnee.shop.ui.components.box
import com.kintaewnee.shop.ui.components.colors
import com.kintaewnee.shop.ui.components.orderTone
import com.kintaewnee.shop.ui.components.rememberLoader
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.W6
import com.kintaewnee.shop.ui.theme.W7
import com.kintaewnee.shop.ui.theme.b
import com.kintaewnee.shop.ui.components.LocalBarRoom
import androidx.compose.foundation.layout.PaddingValues

/** แชทบนมือถือ: รายการเดียว ออเดอร์กับคนที่ถามก่อนสั่งปนกัน ข้อความล่าสุดอยู่บน แตะค้างเพื่อลบ · แบบ: MS-Chats · คู่กับ ios-shop/.../PhoneChats.swift */
@Composable
fun PhoneChats() {
    val store = App.store
    val router = App.router
    val now = rememberNow()
    val peek = if (store.isOwner) rememberLoader<SupportPeek>("/shop/support?peek=1") else null
    DisposableEffect(Unit) {
        store.updateWatch(Watch.Chats)
        onDispose { if (store.watch == Watch.Chats) store.updateWatch(Watch.Badges) }
    }
    val list = rememberChatEntries()
    var ask by remember { mutableStateOf<Ask?>(null) }
    // สายสดบอกว่ามีของใหม่: ข้อความล่าสุดของห้องแอดมินเปลี่ยนตาม
    OnShopLive { peek?.load() }
    PhoneRoot {
        TitleRow("แชท", leading = { if (store.isOwner) AdminChatPill(store.supportUnread) { router.push(Route.Support) } }) {
            if (store.isOwner) CircleButton(Icons.AutoMirrored.Filled.PlaylistAdd, "ตั้งค่าข้อความด่วน") { router.push(Route.ChatSettings) }
        }
        // เต็มกว้าง ชิดบน แบบแอปแชททั่วไป: ห้องแอดมินปักบนสุด แล้วตามด้วยลูกค้า
        PhonePull({ store.loadOrders(); peek?.load() }, Modifier.weight(1f)) {
            LazyColumn(Modifier.fillMaxSize().background(K.colors.surface), contentPadding = PaddingValues(bottom = LocalBarRoom.current)) {
                if (store.orders == null) item("load") { LoadingOrError(store.error) { store.loadOrders() } }
                else {
                    if (store.isOwner) item("admin") {
                        val last = peek?.data?.last
                        ChatLine("แอดมินกินแถวนี้", null, last?.let { BKK.relative(it.createdAt) }.orEmpty(), last?.chat, last?.body ?: "ถามทีมงานได้ตลอด", store.supportUnread, 0, admin = true, peer = "แอดมิน") { router.push(Route.Support) }
                    }
                    items(list, key = { it.id }) { e ->
                        val wait = e.awaiting?.takeIf { now - it >= 180 }?.let { (now - it) / 60 } ?: 0
                        val o = (e as? ChatEntry.Order)?.o
                        ChatLine(
                            e.name, o?.let { "#${it.code}" } ?: "ยังไม่สั่ง", BKK.relative(e.at), e.last, "ยังไม่มีข้อความ", e.unread, wait, o?.status.takeIf { o?.unpaid == true || it == "cancelled" },
                            onLong = { ask = askDeleteChat(e.name, e.path) { launchApp { store.loadOrders() } } },
                        ) { router.push(e.route) }
                    }
                    item("note") {
                        T(
                            (if (list.isEmpty()) "ยังไม่มีแชทจากลูกค้า\n" else "แตะค้างที่แชทเพื่อลบ · ") + CHAT_KEEP,
                            b(13), K.colors.muted, Modifier.padding(16.dp),
                        )
                    }
                }
            }
        }
    }
    AskDialog(ask) { ask = null }
}

internal const val CHAT_KEEP = "ออเดอร์จบแล้วคุยต่อได้ 24 ชม. แล้วแชทลบเอง · ถามก่อนสั่งลบเมื่อเงียบ 3 วัน"

/** ปุ่ม "แชทกับแอดมิน" บนหัวหน้าแชท */
@Composable
fun AdminChatPill(unread: Int, onClick: () -> Unit) = Row(
    Modifier.height(42.dp).tap(onClick = onClick).semantics(mergeDescendants = true) {}.box(K.colors.surface, 21.dp, K.colors.line).padding(horizontal = 13.dp), Arrangement.spacedBy(7.dp), Alignment.CenterVertically,
) {
    Ic(Icons.AutoMirrored.Filled.HelpOutline, 19.dp, K.colors.ink)
    T("แชทกับแอดมิน", b(14, W6), maxLines = 1)
    PopBadge(unread)
}

/** หนึ่งแถวในรายการแชท (ร้านและคนส่ง) · last = ข้อความล่าสุด บอกว่าใครพิมพ์และอ่านแล้วหรือยัง */
@Composable
internal fun ChatLine(
    name: String, code: String?, time: String, last: ShopOrder.LastChat?, empty: String, unread: Int, wait: Long, status: String? = null, admin: Boolean = false, peer: String = "ลูกค้า", onLong: (() -> Unit)? = null, onClick: () -> Unit,
) = Column { Row(
    Modifier.fillMaxWidth().heightIn(min = 76.dp).tap(scale = 0.99f, onLongClick = onLong, onClick = onClick).semantics(mergeDescendants = true) {}.padding(horizontal = 16.dp, vertical = 10.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically,
) {
    Box(Modifier.size(48.dp).background(if (admin) K.colors.brandTint else if (unread > 0) K.colors.shop else Color(0xFFE4E4E8), CircleShape).clearAndSetSemantics {}, Alignment.Center) {
        if (admin) Ic(Icons.AutoMirrored.Filled.HelpOutline, 25.dp, K.colors.brandDark)
        else T((name.firstOrNull { it.isLetter() && it !in "เแโใไ" } ?: 'ล').toString(), b(19, W7), if (unread > 0) Color.White else K.colors.ink)
    }
    Column(Modifier.weight(1f), Arrangement.spacedBy(1.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            T(name, b(16, W7), modifier = Modifier.weight(1f, fill = false), maxLines = 1)
            if (admin) Ic(Icons.Filled.PushPin, 14.dp, K.colors.muted, "ปักหมุด")
            if (code != null) T(code, b(13, W6), K.colors.brandDark, Modifier.background(K.colors.brandTint, CircleShape).padding(horizontal = 9.dp, vertical = 1.dp), maxLines = 1)
            if (status != null) Pill(Labels.status(status), orderTone(status))
            Spacer(Modifier.weight(0.01f))
            T(time, b(13), K.colors.muted, maxLines = 1)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            val style = b(14, if (unread > 0) W6 else FontWeight.Normal)
            val color = if (unread > 0) K.colors.ink else K.colors.muted
            if (last != null) LastLine(last.body, last.mine, last.read, peer, style, color, Modifier.weight(1f)) else T(empty, style, color, Modifier.weight(1f), maxLines = 1)
            if (wait > 0) T("รอตอบ $wait นาที", b(12, W7), K.colors.bad, maxLines = 1)
            PopBadge(unread)
        }
    }
}
    Box(Modifier.padding(start = 76.dp).fillMaxWidth().height(1.dp).background(K.colors.hair))
}
