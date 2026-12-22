package com.kintaewnee.customer.ui.screens

import com.kintaewnee.customer.ui.components.LocalScreen
import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.slideInVertically
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Restaurant
import androidx.compose.material.icons.outlined.Vibration
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.kintaewnee.customer.AppState
import com.kintaewnee.customer.R
import com.kintaewnee.customer.api.Api
import com.kintaewnee.customer.api.ShopSummary
import com.kintaewnee.customer.api.ShopsResponse
import com.kintaewnee.customer.api.SpinMenu
import com.kintaewnee.customer.api.SpinMenuResponse
import com.kintaewnee.customer.store.AppPrefs
import com.kintaewnee.customer.store.Safety
import com.kintaewnee.customer.store.Sounds
import com.kintaewnee.customer.ui.Labels
import com.kintaewnee.customer.ui.LocalNav
import com.kintaewnee.customer.ui.Routes
import com.kintaewnee.customer.ui.baht
import com.kintaewnee.customer.ui.components.Card
import com.kintaewnee.customer.ui.components.Chip
import com.kintaewnee.customer.ui.components.EmptyState
import com.kintaewnee.customer.ui.components.ErrorBanner
import com.kintaewnee.customer.ui.components.ListToggle
import com.kintaewnee.customer.ui.components.LocalScreen
import com.kintaewnee.customer.ui.components.PrimaryButton
import com.kintaewnee.customer.ui.components.RemoteImage
import com.kintaewnee.customer.ui.components.SecondaryButton
import com.kintaewnee.customer.ui.components.TopBar
import com.kintaewnee.customer.ui.components.backAction
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType
import com.kintaewnee.customer.ui.theme.semibold
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.math.sqrt

private val budgets = listOf(0, 4000, 5000, 8000)

private fun cleanName(n: String) = n.replace(" [ตัวอย่าง]", "")

/**
 * จับฉลาก (ดีไซน์ Spin / SpinResult): เขย่าปิ่นโตแล้วได้ร้านเดียวไปเลย
 * เขย่าเครื่องหรือแตะปิ่นโต · "ไม่เอาร้านนี้วันนี้" ข้ามร้านจนจบวัน (เก็บในเครื่อง)
 */
@Composable
fun SpinScreen(pushed: Boolean = false) {
    val c = K.colors
    val nav = LocalNav.current
    val haptic = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()
    val blocksVersion by Safety.blocksVersion.collectAsState()
    val hapticsOn by AppPrefs.haptics.collectAsState()

    var openOnly by remember { mutableStateOf(true) }
    var budget by remember { mutableStateOf(0) }
    var method by remember { mutableStateOf("all") }
    var shops by remember { mutableStateOf<List<ShopSummary>>(emptyList()) }
    var menus by remember { mutableStateOf<List<SpinMenu>>(emptyList()) }
    var skipped by remember { mutableStateOf(AppPrefs.skippedToday()) }
    var picked by remember { mutableStateOf<ShopSummary?>(null) }
    var pool by remember { mutableStateOf(0) }
    var loaded by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var shaking by remember { mutableStateOf(false) }
    val wobble = remember { Animatable(0f) }

    fun buzz() { if (hapticsOn) haptic.performHapticFeedback(HapticFeedbackType.LongPress) }

    fun candidates(): List<ShopSummary> {
        val cheap = if (budget > 0) menus.filter { it.price <= budget }.map { it.shopId }.toSet() else null
        return shops.filter {
            it.id !in skipped && (!openOnly || it.isOpen) && (method == "all" || it.methods.has(method)) && (cheap?.contains(it.id) ?: true)
        }
    }

    fun shake() {
        if (shaking) return
        val list = candidates()
        if (list.isEmpty()) return
        shaking = true
        buzz()
        Sounds.play(Sounds.Name.Shake)
        scope.launch {
            for (d in listOf(-12f, 12f, -9f, 9f, -5f, 5f, 0f)) wobble.animateTo(d, tween(70))
            delay(120)
            pool = list.size
            picked = list.filter { it.id != picked?.id }.randomOrNull() ?: list.random()
            shaking = false
            buzz()
        }
    }

    LaunchedEffect(blocksVersion) {
        try {
            shops = Api.get<ShopsResponse>("/shops").shops
            menus = Api.get<SpinMenuResponse>("/spin/menu").items
            error = null
        } catch (e: Exception) { error = e.message }
        loaded = true
    }
    LaunchedEffect(openOnly, budget, method) { picked = null }

    ShakeDetector { shake() }

    val count = candidates().size
    if (!LocalScreen.current.wide) return PhoneSpin(
        SpinForm(
            openOnly, { openOnly = it }, budget, { budget = it }, method, { method = it }, loaded, error, count, shaking, { wobble.value }, { shake() },
            picked, picked?.let { p -> menus.filter { it.shopId == p.id }.minOfOrNull { it.price } }, skipped.isNotEmpty(),
            { picked?.let { AppPrefs.skipToday(it.id) }; skipped = AppPrefs.skippedToday(); picked = null }, { AppPrefs.clearSkipped(); skipped = emptySet() },
        ), if (pushed) backAction() else null,
    )
    Column(Modifier.fillMaxSize().background(c.bgSoft)) {
        if (pushed || !LocalScreen.current.wide) TopBar("จับฉลาก", onBack = if (pushed) backAction() else null)
        Column(
            Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            val p = picked
            if (p == null) {
                Text("เขย่าปิ่นโต แล้วได้ร้านเดียวไปเลย", style = KType.subheadline, color = c.muted)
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
            } else {
                Text(
                    listOf(if (openOnly) "เปิดอยู่" else "ทุกร้าน", if (budget == 0) "ไม่จำกัดงบ" else "ไม่เกิน ${baht(budget)}", if (method == "all") "ทุกแบบ" else Labels.method(method)).joinToString(" · "),
                    style = KType.subheadline, color = c.muted,
                )
            }
            ErrorBanner(error)

            if (loaded && count == 0 && p == null) {
                if (skipped.isEmpty()) {
                    EmptyState("ไม่มีร้านที่ตรงเงื่อนไข", "ลองปิด \"เปิดอยู่เท่านั้น\" หรือเพิ่มงบ", Icons.Outlined.Restaurant)
                } else {
                    EmptyState("ข้ามครบทุกร้านแล้ววันนี้", "ล้างร้านที่ข้ามไว้เพื่อเขย่าใหม่", Icons.Outlined.Restaurant) {
                        TextButton(onClick = { AppPrefs.clearSkipped(); skipped = emptySet() }) { Text("ล้างร้านที่ข้ามไว้", color = c.brand, style = KType.callout) }
                    }
                }
            } else if (p == null) {
                Text(
                    if (loaded) "ในปิ่นโตมี $count ร้านที่ตรงเงื่อนไข" else "กำลังใส่ร้านลงปิ่นโต…",
                    style = KType.headline, color = c.ink, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth(),
                )
                Box(Modifier.fillMaxWidth().padding(vertical = 8.dp), contentAlignment = Alignment.Center) {
                    Box(
                        Modifier.size(200.dp).clip(CircleShape).background(c.fill).clickable(enabled = loaded) { shake() },
                        contentAlignment = Alignment.Center,
                    ) {
                        Image(
                            painterResource(R.drawable.ic_pinto), "ปิ่นโต แตะเพื่อเขย่า",
                            colorFilter = ColorFilter.tint(c.brand),
                            modifier = Modifier.size(130.dp).rotate(wobble.value),
                        )
                    }
                }
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Outlined.Vibration, null, tint = c.brand)
                    Text("  เขย่าเครื่อง หรือแตะที่ปิ่นโต", style = KType.subheadline, color = c.muted)
                }
                PrimaryButton(if (shaking) "กำลังเขย่า…" else "เปิดปิ่นโตให้เลย", { shake() }, orange = true, enabled = loaded && count > 0 && !shaking)
            }

            AnimatedVisibility(p != null, enter = slideInVertically { it / 3 } + fadeIn()) {
                if (p != null) SpinResult(p, pool, menus.filter { it.shopId == p.id }) {
                    // ปุ่ม: go = ไปร้าน · again = เขย่าใหม่ · skip = ไม่เอาวันนี้
                    when (it) {
                        "go" -> nav.navigate(Routes.shop(p.id))
                        "again" -> { picked = null; shake() }
                        "skip" -> { AppPrefs.skipToday(p.id); skipped = AppPrefs.skippedToday(); picked = null }
                    }
                }
            }
        }
    }
}

/** ผลที่ได้: ร้านเดียว + เมนูแนะนำ 3 อย่าง */
@Composable
private fun SpinResult(s: ShopSummary, pool: Int, menus: List<SpinMenu>, onAction: (String) -> Unit) {
    val c = K.colors
    val dist = AppState.location.distanceText(s.lat, s.lng)
    val from = menus.minOfOrNull { it.price }
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
            Text("ได้ร้านนี้!", style = KType.title2, color = c.ink)
            Text("สุ่มจาก $pool ร้านแถวนี้", style = KType.subheadline, color = c.muted)
        }
        Card(padding = 0.dp) {
            Column {
                RemoteImage(s.imageUrl, Modifier.fillMaxWidth().height(150.dp), full = true)
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(cleanName(s.name), style = KType.title3, color = c.ink, modifier = Modifier.weight(1f), maxLines = 2, overflow = TextOverflow.Ellipsis)
                        s.rating?.let { Text("★ %.1f".format(it), style = KType.subheadline.semibold(), color = c.amber) }
                    }
                    Text(listOfNotNull(s.cuisine?.takeIf { it.isNotBlank() }, dist, from?.let { "เริ่ม ${baht(it)}" }).joinToString(" · "), style = KType.footnote, color = c.muted)
                    Text(
                        if (s.isOpen) "เปิดอยู่ · รอ ~${s.waitMinutes} นาที" else "ปิดอยู่",
                        style = KType.footnote.semibold(), color = if (s.isOpen) c.ok else c.bad,
                    )
                    Text(listOf("pickup", "delivery", "dinein").filter { s.methods.has(it) }.joinToString(" · ") { Labels.method(it) }, style = KType.footnote, color = c.muted)
                }
                if (menus.isNotEmpty()) {
                    HorizontalDivider(color = c.line, thickness = 0.5.dp)
                    Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("เมนูแนะนำ", style = KType.footnote.semibold(), color = c.muted)
                        menus.take(3).forEach { m ->
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                RemoteImage(m.imageUrl, Modifier.size(40.dp).clip(RoundedCornerShape(8.dp)))
                                Text(m.name, style = KType.body, color = c.ink, modifier = Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
                                Text(baht(m.price), style = KType.subheadline, color = c.ink)
                            }
                        }
                    }
                }
            }
        }
        PrimaryButton("ไปที่ร้านนี้", { onAction("go") }, orange = true)
        SecondaryButton("เขย่าใหม่", { onAction("again") })
        TextButton(onClick = { onAction("skip") }, modifier = Modifier.fillMaxWidth()) { Text("ไม่เอาร้านนี้วันนี้", color = c.muted, style = KType.subheadline) }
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
