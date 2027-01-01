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
import androidx.compose.runtime.key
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
import androidx.compose.ui.graphics.asImageBitmap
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

// จับฉลากบนมือถือ (M-Spin): ปิ่นโตใหญ่กลางจอ ได้ร้านแล้วขึ้นการ์ดใต้ปิ่นโต · ตัวกรองอยู่หลังปุ่มมุมขวา · เหมือน iOS Views/PhoneSpin.swift

/** ค่าที่หน้านี้ใช้ (เจ้าของข้อมูลคือ SpinScreen) */
class SpinForm(
    val openOnly: Boolean, val setOpenOnly: (Boolean) -> Unit, val budget: Int, val setBudget: (Int) -> Unit, val method: String, val setMethod: (String) -> Unit,
    val loaded: Boolean, val error: String?, val pool: Int, val shaking: Boolean, val turn: () -> Float, val shake: () -> Unit,
    val winner: ShopSummary?, val from: Int?, val skipped: Boolean, val onSkip: () -> Unit, val onClear: () -> Unit,
)

@Composable
fun PhoneSpin(f: SpinForm, onBack: (() -> Unit)?) {
    val c = K.colors
    val nav = LocalNav.current
    var filterOpen by remember { mutableStateOf(false) }
    val filtered = !f.openOnly || f.budget > 0 || f.method != "all"
    val still = rememberStill()
    Column(Modifier.fillMaxSize().background(c.bgSoft)) {
        if (onBack != null) PhoneBar("จับฉลาก", onBack)
        Column(Modifier.weight(1f).then(if (onBack == null) Modifier.statusBarsPadding() else Modifier.navigationBarsPadding()).padding(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 4.dp)) {
            BigTitle("คิดไม่ออก เขย่าเลย") { IconRound(Icons.Outlined.Tune, "ตัวกรอง", { filterOpen = true }, badge = filtered) }
            Text(
                if (!f.loaded) "กำลังโหลดร้าน…" else if (f.pool == 0) "ไม่มีร้านที่ตรงเงื่อนไข" else if (f.openOnly) "สุ่มจากร้านที่เปิดอยู่ ${f.pool} ร้าน" else "สุ่มจาก ${f.pool} ร้าน",
                style = KType.subheadline, color = c.muted,
            )
            ErrorBanner(f.error, Modifier.padding(top = 8.dp))
            // จอเตี้ยหรือตัวหนังสือใหญ่: ปิ่นโตเล็กลงให้ปุ่มไม่ตกจอ
            BoxWithConstraints(Modifier.weight(1f).fillMaxWidth(), Alignment.Center) {
                val h = minOf(250.dp, maxHeight - 24.dp).coerceAtLeast(60.dp)
                Box(Modifier.clickable(remember { MutableInteractionSource() }, null, enabled = f.pool > 0, role = Role.Button) { f.shake() }.clearAndSetSemantics { contentDescription = "แตะปิ่นโตเพื่อสุ่มร้าน" }.padding(12.dp)) {
                    Pinto(h, Modifier.graphicsLayer { rotationZ = if (still) 0f else f.turn(); transformOrigin = androidx.compose.ui.graphics.TransformOrigin(0.5f, 0f) })
                }
            }
            Box(Modifier.fillMaxWidth().heightIn(min = 128.dp), Alignment.Center) {
                val w = f.winner
                if (w != null) key(w.id) {
                    val pop = remember { Animatable(0f) }
                    LaunchedEffect(Unit) { pop.animateTo(1f, slide()) }
                    Column(Modifier.graphicsLayer { alpha = pop.value; scaleX = if (still) 1f else 0.92f + 0.08f * pop.value; scaleY = scaleX }, verticalArrangement = Arrangement.spacedBy(8.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                        Text("ได้ร้านนี้", style = KType.subheadline.semibold(), color = c.muted)
                        Winner(w, f.from) { nav.navigate(Routes.shop(w.id)) }
                    }
                } else if (f.loaded && f.pool == 0) Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(if (f.skipped) "ร้านที่ตรงเงื่อนไขถูกข้ามไว้วันนี้ทั้งหมด" else "ลองปิด \"เปิดอยู่เท่านั้น\" หรือเพิ่มงบ", style = KType.callout, color = c.muted, textAlign = TextAlign.Center)
                    if (f.skipped) TextLink("ล้างร้านที่ข้ามไว้วันนี้", f.onClear)
                } else Text("เขย่าเครื่อง หรือแตะที่ปิ่นโต", style = KType.callout, color = c.muted)
            }
            PillButton(if (f.winner == null) "เขย่าเลย" else "เขย่าอีกที", f.shake, Modifier.padding(top = 12.dp), enabled = f.pool > 0 && !f.shaking)
            // ที่ของลิงก์อยู่เสมอ ได้ร้านแล้วปุ่มไม่ขยับ
            Box(Modifier.fillMaxWidth().heightIn(min = 48.dp), Alignment.Center) { if (f.winner != null) TextLink("ไม่เอาร้านนี้วันนี้", f.onSkip, color = c.muted) }
        }
    }
    if (filterOpen) PhoneSheet({ filterOpen = false }) { close -> Filters(f, close) }
}

@Composable
private fun Winner(s: ShopSummary, from: Int?, onClick: () -> Unit) {
    val c = K.colors
    val sub = listOfNotNull(s.kinds.firstOrNull(), AppState.location.distanceText(s.lat, s.lng), from?.let { "เริ่ม ${baht(it)}" }).joinToString(" · ")
    Row(
        Modifier.fillMaxWidth().pressable(label = "ไปที่ร้านนี้", onClick = onClick).semantics(mergeDescendants = true) {}.clip(RoundedCornerShape(18.dp)).background(c.surface).padding(horizontal = 16.dp, vertical = 14.dp),
        Arrangement.spacedBy(12.dp), Alignment.CenterVertically,
    ) {
        Thumb(s.imageUrl, 72.dp, radius = 14.dp)
        Column(Modifier.weight(1f)) {
            Text(s.name.replace(" [ตัวอย่าง]", ""), style = KType.headline.copy(fontSize = 17.sp), color = c.ink, maxLines = 2, overflow = TextOverflow.Ellipsis)
            if (sub.isNotEmpty()) Text(sub, style = KType.subheadline, color = c.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
            QueueText(s, KType.subheadline)
        }
        RowNext()
    }
}

/** คิวของร้าน: ไม่มีคิว = เขียว มีคิว = ส้ม ปิดอยู่ = เทา */
@Composable
internal fun QueueText(s: ShopSummary, style: androidx.compose.ui.text.TextStyle, modifier: Modifier = Modifier) {
    val c = K.colors
    Text(if (s.isOpen) s.queueText else "ปิดอยู่", style = style.semibold(), color = if (!s.isOpen) c.muted else if (s.queueCount > 0) c.brandDark else c.ok, maxLines = 1, modifier = modifier)
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Filters(f: SpinForm, close: () -> Unit) {
    val c = K.colors
    Column(Modifier.verticalScroll(rememberScrollState()).padding(start = 16.dp, end = 16.dp, bottom = 12.dp).navigationBarsPadding(), Arrangement.spacedBy(16.dp)) {
        Text("ร้านแบบไหน", style = KType.title2, color = c.ink, modifier = Modifier.semantics { heading() })
        SpringToggle(f.openOnly, f.setOpenOnly, Modifier.heightIn(min = 44.dp)) { InfoLabel("เปิดอยู่เท่านั้น") }
        Text("งบต่อเมนู", style = KType.headline, color = c.ink)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf(0, 4000, 5000, 8000).forEach { b -> Chip(if (b == 0) "ไม่จำกัด" else "ไม่เกิน ${baht(b)}", f.budget == b) { f.setBudget(b) } }
        }
        Text("วิธีรับ", style = KType.headline, color = c.ink)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("all", "pickup", "delivery", "dinein").forEach { m -> Chip(if (m == "all") "ทุกแบบ" else Labels.method(m), f.method == m) { f.setMethod(m) } }
        }
        PillButton(if (f.pool == 0) "ไม่มีร้านที่ตรงเงื่อนไข" else "ใช้ตัวกรองนี้ ${f.pool} ร้าน", close)
    }
}
