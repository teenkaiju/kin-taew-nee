package com.kintaewnee.customer.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.shrinkVertically
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsTopHeight
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.automirrored.outlined.Chat
import androidx.compose.material.icons.automirrored.outlined.HelpOutline
import androidx.compose.material.icons.automirrored.outlined.Logout
import androidx.compose.material.icons.automirrored.outlined.Undo
import androidx.compose.material.icons.automirrored.outlined.VolumeUp
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kintaewnee.customer.AppState
import com.kintaewnee.customer.R
import com.kintaewnee.customer.api.*
import com.kintaewnee.customer.store.*
import com.kintaewnee.customer.ui.*
import com.kintaewnee.customer.ui.components.*
import com.kintaewnee.customer.ui.theme.*
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/** แถบล่างของมือถือ: กระจกลอยเหนือเนื้อหา แผ่นส้มอ่อนเลื่อนไปหาแท็บที่แตะ · ตัวเลขเด้งเฉพาะตอนเพิ่ม (เหมือน iOS Views/PhoneTabs.swift) */
@Composable
fun BoxScope.PhoneTabBar(items: List<RailItem>, selected: Int, back: Backdrop, badge: (Int) -> Int, onTap: (Int) -> Unit) {
    val c = K.colors
    Box(Modifier.align(Alignment.BottomCenter).navigationBarsPadding().padding(start = 16.dp, end = 16.dp, bottom = 6.dp).widthIn(max = 520.dp).semantics { contentDescription = "เมนูหลัก" }) {
        BoxWithConstraints(Modifier.fillMaxWidth().height(GLASS_BAR).glassCapsule(back).padding(horizontal = 4.dp)) {
            val w = maxWidth / items.size
            val x by animateDpAsState(w * selected + 2.dp, slide(), label = "tab")
            Box(Modifier.offset { IntOffset(x.roundToPx(), 4.dp.roundToPx()) }.size(w - 4.dp, 52.dp).background(c.brandTint.copy(alpha = 0.85f), CircleShape))
            Row {
                items.forEachIndexed { i, t ->
                    val on = i == selected
                    val fg = if (on) P.brandText else c.ink
                    val n = badge(i)
                    Column(
                        Modifier.width(w).fillMaxHeight().selectable(on, remember { MutableInteractionSource() }, null, role = Role.Tab) { onTap(i) }
                            .semantics(mergeDescendants = true) { if (n > 0) contentDescription = "${t.title} $n รายการ" }.padding(top = 8.dp),
                        Arrangement.spacedBy(3.dp), Alignment.CenterHorizontally,
                    ) {
                        Box(Modifier.size(26.dp)) {
                            if (t.res != null) Icon(painterResource(t.res), null, Modifier.fillMaxSize(), tint = fg) else if (t.icon != null) Icon(t.icon, null, Modifier.fillMaxSize(), tint = fg)
                            TabBadge(n, Modifier.offset(17.dp, (-6).dp))
                        }
                        Text(t.title, style = KType.caption2.semibold(), color = fg, maxLines = 1)
                    }
                }
            }
        }
    }
}

/** ตัวเลขบนแท็บ: เพิ่มขึ้น = เด้งจาก .3 · ลดลงหรือหมด = เปลี่ยนเฉย ๆ */
@Composable
private fun TabBadge(count: Int, modifier: Modifier) {
    val s = remember { Animatable(1f) }
    val before = remember { intArrayOf(0) }
    LaunchedEffect(count) {
        val up = count > before[0]
        before[0] = count
        if (up) { s.snapTo(0.3f); s.animateTo(1f, springy()) }
    }
    if (count > 0) Box(
        modifier.graphicsLayer { scaleX = s.value; scaleY = s.value }.heightIn(min = 18.dp).widthIn(min = 18.dp).background(K.colors.brand, CircleShape).padding(horizontal = 5.dp),
        Alignment.Center,
    ) { Text(if (count > 99) "99+" else "$count", style = KType.caption2.bold(), color = Color.White, maxLines = 1, softWrap = false) }
}

/** แถบ "กำลังทำ" ลอยเหนือแถบล่างเมื่อมีออเดอร์ค้าง · แยกอ่านข้อมูลเอง ออเดอร์อัปเดตแล้วรายการร้านไม่ต้องวาดใหม่ */
@Composable
fun BoxScope.OrderStatusBar() {
    val state by OrdersStore.state.collectAsState()
    val nav = LocalNav.current
    val o = state.hero
    var last by remember { mutableStateOf(o) }
    if (o != null) last = o
    AnimatedVisibility(
        o != null, Modifier.align(Alignment.BottomCenter),
        enter = slideInVertically(slide()) { it } + fadeIn(tween(200)), exit = slideOutVertically(slide()) { it } + fadeOut(tween(200)),
    ) {
        val r = last ?: return@AnimatedVisibility
        val d = state.details[r.id]
        Row(
            Modifier.padding(start = 12.dp, end = 12.dp, bottom = 10.dp + LocalBarRoom.current).fillMaxWidth().pressable(label = "เปิดออเดอร์") { nav.navigate(Routes.order(r.id)) }
                .shadow(10.dp, CircleShape).clip(CircleShape).background(K.colors.heroBg).border(1.dp, Color.White.copy(alpha = 0.12f), CircleShape)
                .heightIn(min = 60.dp).padding(start = 14.dp, end = 18.dp, top = 6.dp, bottom = 6.dp),
            Arrangement.spacedBy(12.dp), Alignment.CenterVertically,
        ) {
            Pinto(44.dp, tiers = pintoTiers(r.status), ink = Color.White, fill = Color(0xFFFB923C), done = Color(0xFF78716C), empty = Color(0xFF57534E))
            Column(Modifier.weight(1f)) {
                Text(barTitle(r), style = KType.callout.bold(), color = Color.White, maxLines = 1, overflow = TextOverflow.Ellipsis)
                barSub(r, d)?.let { Text(it, style = KType.footnote, color = Color(0xFFE7E5E4), maxLines = 1, overflow = TextOverflow.Ellipsis) }
            }
            Text(if (r.unpaid) "จ่ายเงิน" else "ดู", style = KType.callout.bold(), color = Color(0xFFFDBA74))
        }
    }
}

private fun barTitle(o: OrderRow) = when (o.status) {
    "pending_payment", "awaiting_slip" -> "${o.shopName} ${OrderWords.title(o.status, o.method)}"
    "slip_review" -> "รอ${o.shopName}รับออเดอร์"
    "ready" -> "อาหารพร้อมแล้ว"
    else -> o.shopName + OrderWords.title(o.status, o.method)
}

private fun barSub(o: OrderRow, d: OrderDetail?): String? {
    if (o.unpaid) return baht(o.total)
    if (o.status == "ready" && o.pickupCode != null) return "รหัส ${o.pickupCode} ที่${o.shopName}"
    return listOfNotNull(OrderWords.queue(d?.queue?.no ?: o.queueNo), if (o.status == "preparing") d?.queue?.aheadText else null)
        .joinToString(" ").ifEmpty { null }
}
