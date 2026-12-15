package com.kintaewnee.customer.ui.screens

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.slideInVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.outlined.Restaurant
import androidx.compose.material.icons.outlined.Vibration
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kintaewnee.customer.api.Api
import com.kintaewnee.customer.api.ShopSummary
import com.kintaewnee.customer.api.ShopsResponse
import com.kintaewnee.customer.api.SpinMenu
import com.kintaewnee.customer.api.SpinMenuResponse
import com.kintaewnee.customer.store.Safety
import com.kintaewnee.customer.ui.Labels
import com.kintaewnee.customer.ui.LocalNav
import com.kintaewnee.customer.ui.Routes
import com.kintaewnee.customer.ui.baht
import com.kintaewnee.customer.ui.components.Card
import com.kintaewnee.customer.ui.components.Chip
import com.kintaewnee.customer.ui.components.EmptyState
import com.kintaewnee.customer.ui.components.ErrorBanner
import com.kintaewnee.customer.ui.components.ListToggle
import com.kintaewnee.customer.ui.components.PrimaryButton
import com.kintaewnee.customer.ui.components.RemoteImage
import com.kintaewnee.customer.ui.components.TopBar
import com.kintaewnee.customer.ui.components.backAction
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType
import com.kintaewnee.customer.ui.theme.bold
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.math.sqrt

private data class Slot(val id: String, val title: String, val subtitle: String, val shopId: String, val imageUrl: String?)

private val budgets = listOf(0, 4000, 5000, 6000, 8000)
private const val CARD_COUNT = 3

/** สุ่มกินแบบการ์ดคว่ำ 3 ใบ: เขย่าเครื่องหรือแตะการ์ดเพื่อเปิด (เหมือน SpinView ใน iOS) */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SpinScreen(pushed: Boolean = false) {
    val c = K.colors
    val nav = LocalNav.current
    val haptic = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()
    val blocksVersion by Safety.blocksVersion.collectAsState()

    var menuMode by remember { mutableStateOf(false) }
    var openOnly by remember { mutableStateOf(true) }
    var budget by remember { mutableStateOf(0) }
    var method by remember { mutableStateOf("all") }
    var shops by remember { mutableStateOf<List<ShopSummary>>(emptyList()) }
    var menus by remember { mutableStateOf<List<SpinMenu>>(emptyList()) }
    val skip = remember { mutableStateListOf<String>() }
    var slots by remember { mutableStateOf<List<Slot>>(emptyList()) }
    val flipped = remember { mutableStateListOf<Int>() }
    var picked by remember { mutableStateOf<Int?>(null) }
    var loaded by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var revealing by remember { mutableStateOf(false) }
    val wobble = remember { Animatable(0f) }

    fun shopPasses(s: ShopSummary) = (!openOnly || s.isOpen) && (method == "all" || s.methods.has(method))

    fun candidates(): List<Slot> = if (!menuMode) {
        val cheap = if (budget > 0) menus.filter { it.price <= budget }.map { it.shopId }.toSet() else null
        shops.filter { it.id !in skip && shopPasses(it) && (cheap?.contains(it.id) ?: true) }
            .map { Slot(it.id, it.name.replace(" [ตัวอย่าง]", ""), it.cuisine.orEmpty(), it.id, it.imageUrl) }
    } else {
        val ok = shops.filter(::shopPasses).map { it.id }.toSet()
        menus.filter { it.id !in skip && it.shopId in ok && (budget == 0 || it.price <= budget) }
            .map { Slot(it.id, it.name, "${it.shopName.replace(" [ตัวอย่าง]", "")} · ${baht(it.price)}", it.shopId, it.imageUrl) }
    }

    fun deal() {
        picked = null
        flipped.clear()
        slots = candidates().shuffled().take(CARD_COUNT)
    }

    fun reveal(index: Int?) {
        val closed = slots.indices.filter { it !in flipped }
        val i = index ?: closed.randomOrNull() ?: return
        if (i !in slots.indices || i in flipped) return
        flipped.add(i)
        picked = i
        haptic.performHapticFeedback(HapticFeedbackType.LongPress)
    }

    fun shake() {
        if (revealing || slots.isEmpty()) return
        revealing = true
        if (picked != null) deal()
        haptic.performHapticFeedback(HapticFeedbackType.LongPress)
        scope.launch {
            for (d in listOf(-5f, 5f, -3f, 0f)) wobble.animateTo(d, tween(90))
            delay(150)
            revealing = false
            reveal(null)
        }
    }

    LaunchedEffect(blocksVersion) {
        try {
            shops = Api.get<ShopsResponse>("/shops").shops
            menus = Api.get<SpinMenuResponse>("/spin/menu").items
            error = null
            deal()
        } catch (e: Exception) { error = e.message }
        loaded = true
    }
    LaunchedEffect(menuMode) { if (loaded) { skip.clear(); deal() } }
    LaunchedEffect(openOnly, budget, method) { if (loaded) deal() }

    ShakeDetector { shake() }

    Column(Modifier.fillMaxSize().background(c.bgSoft)) {
        TopBar("จับฉลาก", onBack = if (pushed) backAction() else null)
        Column(
            Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth()) {
                SegmentedButton(selected = !menuMode, onClick = { menuMode = false }, shape = SegmentedButtonDefaults.itemShape(0, 2)) { Text("สุ่มร้าน", style = KType.footnote) }
                SegmentedButton(selected = menuMode, onClick = { menuMode = true }, shape = SegmentedButtonDefaults.itemShape(1, 2)) { Text("สุ่มเมนู", style = KType.footnote) }
            }
            Card(padding = 0.dp) {
                Column(Modifier.padding(bottom = 12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    ListToggle("เปิดอยู่เท่านั้น", openOnly, { openOnly = it }, divider = false)
                    Row(Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = 14.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        budgets.forEach { b -> Chip(if (b == 0) "ไม่จำกัดงบ" else "ไม่เกิน ${baht(b)}", budget == b) { budget = b } }
                    }
                    Row(Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = 14.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf("all", "pickup", "delivery", "dinein").forEach { m ->
                            Chip(if (m == "all") "ทุกแบบ" else Labels.method(m), method == m) { method = m }
                        }
                    }
                }
            }
            ErrorBanner(error)

            if (loaded && slots.isEmpty()) {
                if (skip.isEmpty()) {
                    EmptyState("ไม่มีตัวเลือกที่ตรงเงื่อนไข", "ลองปิด \"เปิดอยู่เท่านั้น\" หรือเพิ่มงบ", Icons.Outlined.Restaurant)
                } else {
                    EmptyState("ข้ามครบทุกตัวเลือกแล้ว", "ล้างรายการที่ข้ามไว้เพื่อสุ่มใหม่", Icons.Outlined.Restaurant) {
                        TextButton(onClick = { skip.clear(); deal() }) { Text("ล้างที่ข้ามไว้", color = c.brand, style = KType.callout) }
                    }
                }
            } else {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Outlined.Vibration, null, tint = c.brand)
                    Text(
                        if (picked == null) "  เขย่าเครื่อง หรือแตะการ์ดใบไหนก็ได้" else "  แตะใบอื่นเพื่อดูตัวเลือกเพิ่ม",
                        style = KType.subheadline, color = c.muted,
                    )
                }
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    slots.forEachIndexed { i, s ->
                        FlipCard(
                            slot = s, index = i, open = i in flipped,
                            dimmed = picked != null && picked != i && i !in flipped,
                            modifier = Modifier.weight(1f).rotate(wobble.value),
                        ) { reveal(i) }
                    }
                }
                if (picked == null) {
                    PrimaryButton("เปิดการ์ดให้เลย", { reveal(null) }, orange = true, enabled = slots.isNotEmpty(),
                        leading = { Icon(Icons.Filled.AutoAwesome, null) })
                }
            }

            val p = picked
            AnimatedVisibility(p != null && p in slots.indices, enter = slideInVertically { it / 2 } + fadeIn()) {
                val w = slots.getOrNull(p ?: -1)
                if (w != null) {
                    Card {
                        Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            Text("ได้แล้ว!", style = KType.subheadline, color = c.muted)
                            Text(w.title, style = KType.title2, color = c.ink, textAlign = TextAlign.Center)
                            if (w.subtitle.isNotEmpty()) Text(w.subtitle, style = KType.callout, color = c.muted, textAlign = TextAlign.Center)
                            PrimaryButton("ไปที่ร้าน", { nav.navigate(Routes.shop(w.shopId)) }, orange = true)
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                TextButton(onClick = { deal() }) { Text("สับการ์ดใหม่", color = c.brand, style = KType.subheadline) }
                                TextButton(onClick = { skip.add(w.id); deal() }) { Text("ไม่เอาอันนี้", color = c.brand, style = KType.subheadline) }
                            }
                        }
                    }
                }
            }
        }
    }
}

/** การ์ดหนึ่งใบ: พลิกจากด้านหลัง (คว่ำ) ไปด้านหน้า */
@Composable
private fun FlipCard(slot: Slot, index: Int, open: Boolean, dimmed: Boolean, modifier: Modifier, onTap: () -> Unit) {
    val c = K.colors
    val angle by animateFloatAsState(if (open) 180f else 0f, spring(dampingRatio = 0.75f, stiffness = Spring.StiffnessLow), label = "flip")
    val shape = RoundedCornerShape(K.radius)
    Box(
        modifier
            .aspectRatio(0.68f)
            .alpha(if (dimmed) 0.55f else 1f)
            .graphicsLayer { rotationY = angle; cameraDistance = 12f * density }
            .shadow(10.dp, shape)
            .clip(shape)
            .clickable(onClick = onTap),
    ) {
        if (angle < 90f) {
            Box(
                Modifier.fillMaxSize().background(Brush.linearGradient(listOf(c.brand, c.brandDeep))),
                contentAlignment = Alignment.Center,
            ) {
                Box(Modifier.fillMaxSize().padding(6.dp).border(BorderStroke(1.5.dp, Color.White.copy(alpha = 0.35f)), RoundedCornerShape(K.radius - 4.dp)))
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text("?", fontSize = 34.sp, style = KType.title.bold(), color = Color.White)
                    Text("ใบที่ ${index + 1}", style = KType.caption, color = Color.White)
                }
            }
        } else {
            Column(
                Modifier.fillMaxSize().graphicsLayer { rotationY = 180f }.background(c.surface).border(2.dp, c.brand, shape),
            ) {
                RemoteImage(slot.imageUrl, Modifier.fillMaxWidth().height(70.dp))
                Column(
                    Modifier.fillMaxSize().padding(8.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.Center,
                ) {
                    Text(slot.title, style = KType.callout.bold(), color = c.ink, textAlign = TextAlign.Center, maxLines = 3, overflow = TextOverflow.Ellipsis)
                    if (slot.subtitle.isNotEmpty()) {
                        Text(slot.subtitle, style = KType.caption2, color = c.muted, textAlign = TextAlign.Center, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    }
                }
            }
        }
    }
}

/** จับการเขย่าเครื่องด้วยเซนเซอร์ความเร่ง (ทำงานเฉพาะตอนหน้านี้แสดงอยู่) */
@Composable
private fun ShakeDetector(onShake: () -> Unit) {
    val ctx = LocalContext.current
    val current by rememberUpdatedState(onShake)
    DisposableEffect(Unit) {
        val sm = ctx.getSystemService(Context.SENSOR_SERVICE) as? SensorManager
        val sensor = sm?.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)
        var last = 0L
        val listener = object : SensorEventListener {
            override fun onSensorChanged(e: SensorEvent) {
                val (x, y, z) = Triple(e.values[0], e.values[1], e.values[2])
                val g = sqrt(x * x + y * y + z * z) / SensorManager.GRAVITY_EARTH
                val now = System.currentTimeMillis()
                if (g > 2.6f && now - last > 1200) { last = now; current() }
            }
            override fun onAccuracyChanged(s: Sensor?, a: Int) {}
        }
        if (sensor != null) sm.registerListener(listener, sensor, SensorManager.SENSOR_DELAY_UI)
        onDispose { sm?.unregisterListener(listener) }
    }
}
