package com.kintaewnee.shop.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.PlaylistAdd
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.remember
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
import com.kintaewnee.shop.store.ShopStore.Watch
import com.kintaewnee.shop.ui.BKK
import com.kintaewnee.shop.ui.Labels
import com.kintaewnee.shop.ui.Route
import com.kintaewnee.shop.ui.components.CircleButton
import com.kintaewnee.shop.ui.components.LoadingOrError
import com.kintaewnee.shop.ui.components.PhoneGroup
import com.kintaewnee.shop.ui.components.PhoneRoot
import com.kintaewnee.shop.ui.components.PhoneRows
import com.kintaewnee.shop.ui.components.PhoneScroll
import com.kintaewnee.shop.ui.components.Pill
import com.kintaewnee.shop.ui.components.PintoEmpty
import com.kintaewnee.shop.ui.components.PopBadge
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.colors
import com.kintaewnee.shop.ui.components.orderTone
import com.kintaewnee.shop.ui.components.rememberLoader
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.W6
import com.kintaewnee.shop.ui.theme.W7
import com.kintaewnee.shop.ui.theme.b

/** แชทบนมือถือ: รายการเดียว ยังไม่อ่านขึ้นก่อน · แบบ: MS-Chats · คู่กับ ios-shop/.../PhoneChats.swift */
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
    val list = remember(store.orders, store.chats) { store.chatOrders.orEmpty().sortedWith(compareByDescending<ShopOrder> { it.unread > 0 }.thenByDescending { it.lastChatAt }) }
    PhoneRoot("แชท", { if (store.isOwner) CircleButton(Icons.AutoMirrored.Filled.PlaylistAdd, "ตั้งค่าข้อความด่วน") { router.push(Route.ChatSettings) } }) {
        PhoneScroll({ store.loadOrders(); peek?.load() }, Modifier.weight(1f)) {
            if (store.orders == null) LoadingOrError(store.error) { store.loadOrders() }
            else {
                if (list.isEmpty()) PintoEmpty("ยังไม่มีแชทลูกค้า", "มีออเดอร์แล้วคุยกับลูกค้าได้ที่นี่")
                else PhoneRows(list, { it.id }) { o ->
                    val last = o.chatLast
                    val wait = if (last != null && !last.mine && now - last.at >= 180) (now - last.at) / 60 else 0
                    ChatLine(o.customer, "#${o.code}", BKK.relative(o.lastChatAt), last?.let { (if (it.mine) "คุณ: " else "") + it.body } ?: "ยังไม่มีข้อความ", o.unread, wait, o.status.takeIf { o.unpaid || it == "cancelled" }) { router.push(Route.Chat(o.id)) }
                }
                if (store.isOwner) PhoneGroup {
                    val last = peek?.data?.last
                    ChatLine("ทีมงานกินแถวนี้", null, last?.let { BKK.relative(it.createdAt) }.orEmpty(), last?.body ?: "ถามทีมงานได้ตลอด", store.supportUnread, 0) { router.push(Route.Support) }
                }
            }
            T(if (store.isOwner) "แชทลูกค้าลบเอง 24 ชม. หลังออเดอร์จบ แชททีมงานเก็บไว้" else "แชทลูกค้าลบเอง 24 ชม. หลังออเดอร์จบ", b(13), K.colors.muted, Modifier.padding(horizontal = 4.dp))
        }
    }
}

@Composable
private fun ChatLine(name: String, code: String?, time: String, text: String, unread: Int, wait: Long, status: String? = null, onClick: () -> Unit) = Row(
    Modifier.fillMaxWidth().heightIn(min = 76.dp).tap(scale = 0.99f, onClick = onClick).semantics(mergeDescendants = true) {}.padding(vertical = 10.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically,
) {
    Box(Modifier.size(48.dp).background(if (unread > 0) K.colors.shop else Color(0xFFE4E4E8), CircleShape).clearAndSetSemantics {}, Alignment.Center) {
        T((name.firstOrNull { it.isLetter() && it !in "เแโใไ" } ?: 'ล').toString(), b(19, W7), if (unread > 0) Color.White else K.colors.ink)
    }
    Column(Modifier.weight(1f), Arrangement.spacedBy(1.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            T(name, b(16, W7), modifier = Modifier.weight(1f, fill = false), maxLines = 1)
            if (code != null) T(code, b(13, W6), K.colors.brandDark, Modifier.background(K.colors.brandTint, CircleShape).padding(horizontal = 9.dp, vertical = 1.dp), maxLines = 1)
            Spacer(Modifier.weight(0.01f))
            T(time, b(13), K.colors.muted, maxLines = 1)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            T(text, b(14, if (unread > 0) W6 else FontWeight.Normal), if (unread > 0) K.colors.ink else K.colors.muted, Modifier.weight(1f), maxLines = 1)
            if (status != null) Pill(Labels.status(status), orderTone(status))
            if (wait > 0) T("รอตอบ $wait นาที", b(12, W7), K.colors.bad, maxLines = 1)
            PopBadge(unread)
        }
    }
}
