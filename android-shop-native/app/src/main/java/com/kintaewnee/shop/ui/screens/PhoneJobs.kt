package com.kintaewnee.shop.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.Call
import androidx.compose.material.icons.filled.ChatBubbleOutline
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.Navigation
import androidx.compose.material.icons.filled.PhotoCamera
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import com.kintaewnee.shop.App
import com.kintaewnee.shop.api.Api
import com.kintaewnee.shop.api.DeliveriesResponse
import com.kintaewnee.shop.api.DeliveryJob
import com.kintaewnee.shop.store.Chime
import com.kintaewnee.shop.store.Feedback
import com.kintaewnee.shop.store.JobsLive
import com.kintaewnee.shop.store.Toast
import com.kintaewnee.shop.ui.BKK
import com.kintaewnee.shop.ui.Motion
import com.kintaewnee.shop.ui.Route
import com.kintaewnee.shop.ui.Tab
import com.kintaewnee.shop.ui.baht
import com.kintaewnee.shop.ui.components.ActButton
import com.kintaewnee.shop.ui.components.CircleButton
import com.kintaewnee.shop.ui.components.Coord
import com.kintaewnee.shop.ui.components.Dim
import com.kintaewnee.shop.ui.components.ErrorBanner
import com.kintaewnee.shop.ui.components.Ic
import com.kintaewnee.shop.ui.components.Initial
import com.kintaewnee.shop.ui.components.Line
import com.kintaewnee.shop.ui.components.Loader
import com.kintaewnee.shop.ui.components.LoadingOrError
import com.kintaewnee.shop.ui.components.Look
import com.kintaewnee.shop.ui.components.Num
import com.kintaewnee.shop.ui.components.PhoneButton
import com.kintaewnee.shop.ui.components.PhoneCard
import com.kintaewnee.shop.ui.components.PhoneGroup
import com.kintaewnee.shop.ui.components.PhoneIcon
import com.kintaewnee.shop.ui.components.PhoneLine
import com.kintaewnee.shop.ui.components.PhoneRoot
import com.kintaewnee.shop.ui.components.PhoneScroll
import com.kintaewnee.shop.ui.components.Pill
import com.kintaewnee.shop.ui.components.PintoEmpty
import com.kintaewnee.shop.ui.components.RouteMap
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.Tone
import com.kintaewnee.shop.ui.components.box
import com.kintaewnee.shop.ui.components.colors
import com.kintaewnee.shop.ui.components.rememberLoader
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.W5
import com.kintaewnee.shop.ui.theme.W7
import com.kintaewnee.shop.ui.theme.b
import kotlin.math.max
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay

// งานส่งบนมือถือ (พนักงานส่ง) · แบบ: SR-Jobs SR-Job · คู่กับ ios-shop/.../PhoneJobs.swift
// เห็นเฉพาะงานที่ร้านมอบให้ เบอร์ลูกค้ามีเฉพาะตอนกำลังไปส่ง ไม่มียอดขาย

private val DeliveryJob.dishes: String get() = items.joinToString(", ") { i -> listOf(i.name, i.optionsText.orEmpty(), "${i.qty}").filter { it.isNotEmpty() }.joinToString(" ") }
private val DeliveryJob.spot: Coord? get() = if (deliveryLat != null && deliveryLng != null) Coord(deliveryLat, deliveryLng) else null
private fun Coord.nav() = "https://www.google.com/maps/dir/?api=1&destination=$lat,$lng"
private val DeliveriesResponse.home: Coord? get() = shop?.let { s -> if (s.lat != null && s.lng != null) Coord(s.lat, s.lng) else null }

/** จ่ายแล้วหรือยัง: คนส่งต้องรู้ก่อนถึงหน้าห้อง */
@Composable
fun JobPaid(j: DeliveryJob) = if (!j.paid) PhoneAlert("ยังไม่จ่าย ${baht(j.total)}")
else Row(Modifier.semantics(mergeDescendants = true) {}, Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
    Ic(Icons.Filled.Check, 19.dp, K.colors.ok)
    T("ลูกค้าจ่ายแล้ว ไม่ต้องเก็บเงิน", b(15, W7), K.colors.ok)
}

@Composable
fun PhoneJobs(list: Loader<DeliveriesResponse>) {
    var showDone by remember { mutableStateOf(false) }
    val name = personName()
    PhoneRoot("งานส่งของฉัน", {
        Row(
            Modifier.height(46.dp).tap(label = "เปิดบัญชี") { App.router.select(Tab.More) }.semantics(mergeDescendants = true) {}.background(K.colors.surface, CircleShape).padding(start = 6.dp, end = 12.dp),
            Arrangement.spacedBy(8.dp), Alignment.CenterVertically,
        ) {
            Initial(name, 34.dp)
            Column(Modifier.widthIn(max = if (LocalConfiguration.current.screenWidthDp >= 360) 96.dp else 44.dp)) {
                T(name, b(14, W7), maxLines = 1)
                T(App.store.shop?.name.orEmpty(), b(12), K.colors.muted, maxLines = 1)
            }
        }
    }) {
        PhoneScroll({ list.load() }, Modifier.weight(1f)) {
            DutyCard()
            val d = list.data ?: return@PhoneScroll LoadingOrError(list.error) { list.load() }
            ErrorBanner(list.error)
            val active = d.jobs.filter { it.active }.sortedBy { it.queueNo ?: 0 }
            val (going, waiting) = active.partition { it.status == "delivering" }
            if (active.isEmpty()) PintoEmpty("ยังไม่มีงานส่ง", if (App.store.onDuty) "ร้านมอบงานให้เมื่อไหร่จะขึ้นที่นี่พร้อมเสียงเตือน" else "เปิดรับงานก่อน ร้านจึงจะมอบงานให้ได้")
            going.forEach { j -> key(j.id) { Big(j, d.home, list) } }
            if (waiting.isNotEmpty()) T("รอออกไปส่ง ${waiting.size}", b(17, W7), modifier = Modifier.padding(horizontal = 4.dp).semantics { heading() })
            waiting.forEach { j -> key(j.id) { Small(j, list) } }
            val done = d.jobs.filter { !it.active }
            PhoneGroup {
                Row(Modifier.fillMaxWidth().heightIn(min = 70.dp).tap(done.isNotEmpty(), scale = 0.99f) { showDone = !showDone }, Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        T("ส่งแล้ว", b(16, W7))
                        T("ย้อนหลัง 6 ชม.", b(13), K.colors.muted)
                    }
                    Num("${done.size}", b(22, W7))
                    Ic(if (showDone) Icons.Filled.KeyboardArrowDown else Icons.AutoMirrored.Filled.KeyboardArrowRight, 20.dp, Dim)
                }
                AnimatedVisibility(showDone, enter = Motion.open, exit = Motion.close) {
                    Column {
                        done.forEach { j ->
                            PhoneLine()
                            Row(Modifier.fillMaxWidth().heightIn(min = 58.dp), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                                T(j.who, b(15, W5), modifier = Modifier.weight(1f), maxLines = 1)
                                j.updatedAt?.let { T(BKK.time(it), b(14), K.colors.muted) }
                                Spacer(Modifier.width(6.dp))
                                JobDoneTools(j) { list.load() }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun Big(j: DeliveryJob, shop: Coord?, list: Loader<DeliveriesResponse>) = Column(Modifier.fillMaxWidth().box(K.colors.surface, 20.dp, K.colors.brand, 2.dp).padding(16.dp), Arrangement.spacedBy(12.dp)) {
    val context = LocalContext.current
    val spot = j.spot
    Column(Modifier.tap(scale = 0.99f, label = "ดูแผนที่เต็มจอ") { App.router.push(Route.Job(j.id)) }, Arrangement.spacedBy(12.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            Pill("กำลังส่ง", Tone.Brand)
            T(j.who, b(16, W7), modifier = Modifier.weight(1f), maxLines = 1)
            j.kmText?.let { T(it, b(16, W7), maxLines = 1) }
        }
        if (spot != null) Box(Modifier.fillMaxWidth().height(150.dp).clip(RoundedCornerShape(16.dp))) {
            RouteMap(shop, spot, Modifier.fillMaxSize())
            // แตะแผนที่เล็ก = เปิดเต็มจอ ไม่ใช่เลื่อนแผนที่
            Box(Modifier.fillMaxSize().tap(scale = 1f, role = null) { App.router.push(Route.Job(j.id)) }.clearAndSetSemantics {})
        }
        T(j.place, b(22, W7))
        T(j.dishes, b(15), K.colors.muted)
    }
    JobPaid(j)
    JobSaid(j)
    JobCall(j, list)
    JobStep(j, list, 60.dp)
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        if (spot != null) PhoneButton("นำทาง", Modifier.weight(1f), Look.Dark, Icons.Filled.Navigation, 50.dp) { context.openUrl(spot.nav()) }
        PhoneButton("แชท", Modifier.weight(1f), Look.Line, Icons.Filled.ChatBubbleOutline, 50.dp) { App.router.push(Route.Chat(j.id)) }
        j.tel?.let { t -> PhoneIcon(Icons.Filled.Call, "โทรหาลูกค้า") { context.openUrl("tel:$t") } }
    }
}

@Composable
private fun Small(j: DeliveryJob, list: Loader<DeliveriesResponse>) = PhoneCard {
    val context = LocalContext.current
    Column(Modifier.fillMaxWidth().tap(scale = 0.99f, label = "ดูแผนที่เต็มจอ") { App.router.push(Route.Job(j.id)) }, Arrangement.spacedBy(4.dp)) {
        Row {
            T(j.who, b(16, W7), modifier = Modifier.weight(1f), maxLines = 1)
            j.kmText?.let { T(it, b(16, W7), maxLines = 1) }
        }
        T(j.place, b(19, W7))
        T(j.dishes, b(15), K.colors.muted)
    }
    if (!j.paid) JobPaid(j)
    JobSaid(j)
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Box(Modifier.weight(1f)) { JobStep(j, list, 52.dp) }
        j.spot?.let { s -> PhoneIcon(Icons.Filled.Navigation, "นำทางไป ${j.place}") { context.openUrl(s.nav()) } }
        PhoneIcon(Icons.Filled.ChatBubbleOutline, "แชทกับลูกค้า", j.chatUnread) { App.router.push(Route.Chat(j.id)) }
    }
}

/** ปุ่มขั้นต่อไปของงานส่ง: ออกไปส่ง (ดำ) → ส่งถึงแล้ว (ส้ม เปิดแผ่นถ่ายรูปก่อนจบงาน) */
@Composable
private fun JobStep(j: DeliveryJob, list: Loader<DeliveriesResponse>, height: Dp, then: () -> Unit = {}) = key(j.status) {
    val size = if (height > 55.dp) 20 else 16
    var asking by remember { mutableStateOf(false) }
    if (j.status != "preparing") {
        PhoneButton("ส่งถึงแล้ว", icon = Icons.Filled.PhotoCamera, height = height, size = size, radius = 16.dp) { asking = true }
        if (asking) DeliverSheet(j, onClose = { asking = false }) {
            list.load()
            then()
        }
    } else ActButton("ออกไปส่ง", look = Look.Dark, height = height, size = size, radius = 16.dp, label = "ออกไปส่ง #${j.code}", then = {
        list.load()
        then()
    }) {
        try {
            Api.run("POST", "/shop/deliveries/${j.id}/out")
            Feedback.success()
            Chime.play(Chime.Name.Done)
            true
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Feedback.error()
            Chime.play(Chime.Name.Error)
            Toast.show(e)
            list.load()
            false
        }
    }
}

/** งานเดียวเต็มจอ: แผนที่เป็นพื้น การ์ดอยู่ล่าง · แบบ: SR-Job */
@Composable
fun PhoneJob(id: String) {
    val list = rememberLoader<DeliveriesResponse>("/shop/deliveries")
    val context = LocalContext.current
    val owner = LocalLifecycleOwner.current
    val density = LocalDensity.current
    var tall by remember { mutableStateOf(340.dp) }
    LaunchedEffect(owner) {
        owner.repeatOnLifecycle(Lifecycle.State.STARTED) {
            while (true) {
                delay(15_000)
                list.load()
            }
        }
    }
    OnShopLive { list.load() }
    LaunchedEffect(list.data?.jobs) { list.data?.jobs?.let { JobsLive.apply(it) } }
    val j = list.data?.jobs?.firstOrNull { it.id == id }
    Box(Modifier.fillMaxSize().background(K.colors.bgSoft)) {
        if (j == null) Box(Modifier.fillMaxSize(), Alignment.Center) { if (list.data != null) PintoEmpty("งานนี้จบแล้ว") else LoadingOrError(list.error) { list.load() } }
        else {
            val spot = j.spot
            if (spot != null) RouteMap(list.data?.home, spot, Modifier.fillMaxSize(), bottom = tall)
            else T("ลูกค้าไม่ได้ปักหมุด ดูที่อยู่ด้านล่าง", b(15), K.colors.muted, Modifier.align(Alignment.Center).padding(bottom = tall))
            Column(
                Modifier.align(Alignment.BottomCenter).fillMaxWidth().onSizeChanged { tall = with(density) { it.height.toDp() } }.shadow(12.dp, RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp))
                    .background(Color.White, RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp)).pointerInput(Unit) { detectTapGestures {} }.navigationBarsPadding().padding(start = 18.dp, end = 18.dp, top = 22.dp, bottom = 12.dp),
                Arrangement.spacedBy(12.dp),
            ) {
                T(j.place, b(25, W7), maxLines = 3)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        T(j.who, b(16, W7))
                        T(j.dishes, b(15), K.colors.muted, maxLines = 3)
                    }
                    j.kmText?.let { T(it, b(24, W7), maxLines = 1) }
                }
                JobPaid(j)
                JobSaid(j)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (spot != null) PhoneButton("เปิดแอปแผนที่", Modifier.weight(1.4f), Look.Dark, Icons.Filled.Navigation) { context.openUrl(spot.nav()) }
                    PhoneButton("แชท", Modifier.weight(1f), Look.Line, Icons.Filled.ChatBubbleOutline) { App.router.push(Route.Chat(j.id)) }
                    j.tel?.let { t -> PhoneIcon(Icons.Filled.Call, "โทรหาลูกค้า") { context.openUrl("tel:$t") } }
                }
                JobCall(j, list)
                if (j.active) JobStep(j, list, 62.dp) { if (list.data?.jobs?.firstOrNull { it.id == id }?.active != true) App.router.back() }
                else Pill("ส่งแล้ว", Tone.Ok)
            }
        }
        Box(Modifier.statusBarsPadding().padding(start = 16.dp, top = 6.dp).shadow(6.dp, CircleShape)) { CircleButton(Icons.AutoMirrored.Filled.ArrowBack, "กลับ", 48.dp) { App.router.back() } }
    }
}
