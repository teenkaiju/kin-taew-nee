package com.kintaewnee.customer.ui.screens

import android.content.Intent
import android.net.Uri
import android.provider.Settings
import androidx.activity.compose.BackHandler
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.MyLocation
import androidx.compose.material.icons.outlined.Place
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.Work
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.kintaewnee.customer.AppState
import com.kintaewnee.customer.api.Address
import com.kintaewnee.customer.api.Api
import com.kintaewnee.customer.api.patchJson
import com.kintaewnee.customer.store.SpotNames
import com.kintaewnee.customer.ui.LocalNav
import com.kintaewnee.customer.ui.Routes
import com.kintaewnee.customer.ui.components.BackRound
import com.kintaewnee.customer.ui.components.ErrorBanner
import com.kintaewnee.customer.ui.components.FoundPlace
import com.kintaewnee.customer.ui.components.IconRound
import com.kintaewnee.customer.ui.components.Kind
import com.kintaewnee.customer.ui.components.MapPoint
import com.kintaewnee.customer.ui.components.NearAnswer
import com.kintaewnee.customer.ui.components.NearPlace
import com.kintaewnee.customer.ui.components.NoteChip
import com.kintaewnee.customer.ui.components.P
import com.kintaewnee.customer.ui.components.PillButton
import com.kintaewnee.customer.ui.components.PinPicker
import com.kintaewnee.customer.ui.components.PlaceNamer
import com.kintaewnee.customer.ui.components.RowLine
import com.kintaewnee.customer.ui.components.Sheet18
import com.kintaewnee.customer.ui.components.TextLink
import com.kintaewnee.customer.ui.components.findPlaces
import com.kintaewnee.customer.ui.components.pressable
import com.kintaewnee.customer.ui.components.rememberLocationRequest
import com.kintaewnee.customer.ui.components.rememberStill
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType
import com.kintaewnee.customer.ui.theme.semibold
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import kotlin.math.roundToInt

/** แผ่นล่างของหน้าปักหมุดตอนนี้: ยังไม่ขอตำแหน่ง · กำลังหา · หาไม่ได้ · ปักหมุด · เลือกชื่อใกล้หมุด · ที่อยู่ที่บันทึก */
private enum class PlaceStep { Ask, Seek, Off, Pin, Names, Saved }

/** ห่างจากที่เดิมไม่เกินเท่านี้ = ยังเป็นที่เดิม (เท่ากับระยะที่ "สั่งจาก" ขึ้นชื่อที่บันทึกไว้) */
private const val SAME_PLACE = 100.0

/** ไกลกว่านี้ขึ้นว่า "ใกล้ …" (กติกาเดียวกับ SpotNames) */
private const val RIGHT_HERE = 25.0

private fun apart(a: MapPoint, lat: Double, lng: Double) = SpotNames.apart(a.lat, a.lng, lat, lng)
private fun meters(m: Double) = if (m < 1000) "${m.roundToInt().coerceAtLeast(1)} ม." else String.format(java.util.Locale.US, "%.1f กม.", m / 1000)

/** "สั่งจาก" บนมือถือ: เลื่อนแผนที่ใต้หมุดกลางจอ ปล่อยแล้วขึ้นชื่อที่นั่น · ไม่ให้ตำแหน่งก็ปักเองได้ · จอกว้างใช้ PlaceNameSheet */
@Composable
fun PlaceScreen() {
    val c = K.colors
    val ctx = LocalContext.current
    val nav = LocalNav.current
    val loc = AppState.location
    val scope = rememberCoroutineScope()
    val focus = LocalFocusManager.current
    val me by AppState.session.me.collectAsState()
    val signedIn = me?.user != null
    // ชื่อรอบหมุดหาในเครื่อง ไม่ส่งพิกัดไปเซิร์ฟเวอร์
    val namer = remember {
        PlaceNamer(0) { p ->
            val list = withTimeoutOrNull(6_000) { SpotNames.around(p.lat, p.lng, 150) } ?: error("ยังไม่มีรายชื่อสถานที่")
            NearAnswer(list.firstOrNull { apart(p, it.lat, it.lng) <= 80 }?.name, list.take(6))
        }
    }

    var saved by remember { mutableStateOf(if (signedIn) SpotNames.saved.orEmpty() else emptyList()) }
    var point by remember { mutableStateOf(loc.location.value?.let { MapPoint.of(it.latitude, it.longitude) }) }
    var step by remember {
        mutableStateOf(
            when {
                saved.isNotEmpty() -> PlaceStep.Saved
                point != null -> PlaceStep.Pin
                loc.hasPermission && loc.serviceOn -> PlaceStep.Seek
                loc.hasPermission -> PlaceStep.Off
                else -> PlaceStep.Ask
            },
        )
    }
    /** ที่อยู่ที่เลือกในรายการ · null = ตำแหน่งตอนนี้ */
    var picked by remember { mutableStateOf(saved.firstOrNull { it.id == loc.savedHere.value?.id } ?: if (point == null) saved.firstOrNull { it.isDefault } ?: saved.firstOrNull() else null) }
    /** ที่อยู่ที่กำลังแก้ (หมุดยังอยู่ที่เดิม) · null = ที่ใหม่ */
    var base by remember { mutableStateOf<Address?>(null) }
    var name by remember { mutableStateOf("") }
    var note by remember { mutableStateOf("") }
    var nick by remember { mutableStateOf("") }
    var nicking by remember { mutableStateOf(false) }
    /** พิมพ์ชื่อสถานที่เอง (ไม่มีชื่อใกล้หมุด หรือเลือกพิมพ์เอง) */
    var typing by remember { mutableStateOf(false) }
    var known by remember { mutableStateOf(true) }
    var looking by remember { mutableStateOf(true) }
    var moving by remember { mutableStateOf(false) }
    var searching by remember { mutableStateOf(false) }
    var touched by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    /** ใช้ที่นี่แล้วแต่บันทึกลงบัญชีไม่ได้ */
    var unsaved by remember { mutableStateOf(false) }
    var seek by remember { mutableStateOf<Job?>(null) }

    fun close() { focus.clearFocus(); nav.popBackStack() }

    fun edit(a: Address) {
        base = a; name = a.placeName; note = a.note.orEmpty(); nick = a.nick; nicking = a.nick.isNotEmpty(); typing = false
        namer.choose(a.placeName, null)
    }

    /** หมุดย้ายไปจุดใหม่: ไกลจากที่เดิมแล้ว = ที่ใหม่ ไม่เอาชื่อและโน้ตของที่เดิมไปด้วย */
    fun moveTo(p: MapPoint) {
        val from = base ?: if (step == PlaceStep.Saved) picked else null
        if (from != null && apart(p, from.lat, from.lng) <= SAME_PLACE) { if (base == null) edit(from) } else if (base != null) {
            base = null; name = ""; note = ""; nick = ""; nicking = false; typing = false
        }
        unsaved = false; error = null
        point = p
        step = PlaceStep.Pin
    }

    fun locate() {
        touched = true
        val list = step == PlaceStep.Saved
        if (!loc.serviceOn) { step = PlaceStep.Off; return }
        if (!list) step = PlaceStep.Seek
        seek?.cancel()
        seek = scope.launch {
            val at = try { withTimeoutOrNull(25_000) { loc.locate() } } catch (e: CancellationException) { throw e } catch (e: Exception) { null }
            when {
                at == null -> step = PlaceStep.Off
                list -> { picked = null; point = MapPoint.of(at.latitude, at.longitude) }
                else -> moveTo(MapPoint.of(at.latitude, at.longitude))
            }
        }
    }
    val request = rememberLocationRequest { ok -> if (ok) locate() else { loc.denied.value = true; step = PlaceStep.Off } }
    fun locateOrAsk() { if (loc.hasPermission) locate() else request() }

    /** เลือกบนแผนที่เอง: เลิกรอตำแหน่ง แล้วให้เลื่อนแผนที่ */
    fun byHand() { touched = true; seek?.cancel(); step = PlaceStep.Pin }

    LaunchedEffect(Unit) { if (step == PlaceStep.Seek) locate().also { touched = false } }
    // ที่อยู่ที่บันทึกไว้: มีอยู่แล้วแสดงเลย แล้วโหลดของใหม่มาแทน
    LaunchedEffect(me?.user?.id) {
        if (!signedIn) return@LaunchedEffect
        val list = runCatching { SpotNames.addresses() }.getOrNull() ?: return@LaunchedEffect
        val first = saved.isEmpty()
        saved = list
        if (first && list.isNotEmpty() && !touched && name.isBlank().or(!typing) && step != PlaceStep.Seek) {
            picked = point?.let { p -> list.minByOrNull { apart(p, it.lat, it.lng) }?.takeIf { apart(p, it.lat, it.lng) <= SAME_PLACE } } ?: if (point == null) list.firstOrNull { it.isDefault } ?: list.first() else null
            step = PlaceStep.Saved
        } else if (step == PlaceStep.Saved) {
            if (list.isEmpty()) step = if (point != null) PlaceStep.Pin else PlaceStep.Ask else picked = picked?.let { p -> list.firstOrNull { it.id == p.id } }
        }
    }
    // กลับจากหน้าการตั้งค่า: เปิดตำแหน่งแล้วก็หาให้เลย
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    val back by rememberUpdatedState { if (step == PlaceStep.Off && loc.hasPermission && loc.serviceOn) locate() }
    DisposableEffect(lifecycle) {
        var paused = false
        val watch = LifecycleEventObserver { _, e -> if (e == Lifecycle.Event.ON_PAUSE) paused = true else if (e == Lifecycle.Event.ON_RESUME && paused) { paused = false; back() } }
        lifecycle.addObserver(watch)
        onDispose { lifecycle.removeObserver(watch) }
    }
    // ปล่อยนิ้วแล้วค่อยหาชื่อ ระหว่างลากไม่หา
    LaunchedEffect(point, step == PlaceStep.Pin, moving) {
        val p = point
        if (p == null || step != PlaceStep.Pin || moving) return@LaunchedEffect
        looking = true
        val got = namer.moved(p) { name }
        known = namer.near.isNotEmpty() || SpotNames.ready
        if (got != null) { name = got; typing = got.isEmpty() } else if (name.isBlank()) typing = true
        looking = false
    }

    fun use() {
        if (busy) return
        if (unsaved) return close()
        focus.clearFocus()
        if (step == PlaceStep.Saved) {
            val a = picked
            if (a != null) { loc.use(a.lat, a.lng, a.label); AppState.scope.launch { loc.refreshSpot() } } else AppState.scope.launch { loc.here() }
            return close()
        }
        val at = point ?: return
        val place = name.trim()
        val near = namer.source(name) == "near" && namer.near.firstOrNull { it.name == place }?.let { apart(at, it.lat, it.lng) > RIGHT_HERE } == true
        if (!signedIn) { loc.use(at.lat, at.lng, if (near) "ใกล้ $place" else place); return close() }
        scope.launch {
            busy = true; error = null
            loc.use(at.lat, at.lng, nick.ifBlank { place })
            try {
                val body = Address.names(nick, place) + mapOf("note" to note.trim(), "lat" to at.lat, "lng" to at.lng)
                // ที่ที่เคยบันทึก แก้ของเดิม ไม่สร้างซ้ำ
                val old = base ?: saved.firstOrNull { it.placeName == place && apart(at, it.lat, it.lng) <= SAME_PLACE }
                if (old == null) Api.postUnit("/account/addresses", body) else Api.patchJson("/account/addresses/${old.id}", body)
                loc.refreshSpot()
                close()
            } catch (e: CancellationException) { throw e } catch (e: Exception) { unsaved = true; error = "สั่งจากที่นี่ได้แล้ว แต่ยังไม่ได้บันทึกไว้: ${e.message}" } finally { busy = false }
        }
    }

    BackHandler(searching || step == PlaceStep.Names || (step == PlaceStep.Pin && saved.isNotEmpty())) {
        when {
            searching -> searching = false
            step == PlaceStep.Names -> step = PlaceStep.Pin
            else -> { base = null; name = ""; note = ""; nick = ""; nicking = false; step = PlaceStep.Saved }
        }
    }

    val shown = if (step == PlaceStep.Saved) picked?.let { MapPoint.of(it.lat, it.lng) } ?: loc.gps.collectAsState().value?.let { MapPoint.of(it.latitude, it.longitude) } ?: point else point
    val screenTall = with(LocalDensity.current) { LocalConfiguration.current.screenHeightDp.dp.roundToPx() }
    var tall by remember { mutableIntStateOf(screenTall) }
    val waiting = step == PlaceStep.Ask || step == PlaceStep.Seek || step == PlaceStep.Off
    Box(Modifier.fillMaxSize().background(c.surface)) {
        Box(Modifier.fillMaxSize().imePadding().onSizeChanged { tall = it.height }) {
            // แผ่นล่างสูงได้ไม่เกินเท่านี้ แผนที่จึงยังเห็นเสมอ เนื้อหายาวเลื่อนในแผ่น
            val most = with(LocalDensity.current) { tall.toDp() } * 0.7f
            Column(Modifier.fillMaxSize()) {
                Box(Modifier.weight(1f)) {
                    PinPicker(
                        shown, { touched = true; seek?.cancel(); moveTo(it) }, { locateOrAsk() }, height = null, inset = PaddingValues(bottom = 26.dp), bare = true, pin = !waiting,
                        onMoving = { if (it) { touched = true; focus.clearFocus() }; moving = it },
                    )
                    if (waiting) Box(Modifier.fillMaxSize().background(c.surface.copy(alpha = 0.45f)))
                    if (step == PlaceStep.Seek) Pulse(Modifier.align(Alignment.Center))
                    MapTop({ close() }) { touched = true; searching = true }
                }
                Column(
                    Modifier.offset(y = (-26).dp).clip(RoundedCornerShape(topStart = 26.dp, topEnd = 26.dp)).background(c.surface)
                        .clickable(remember { MutableInteractionSource() }, null) { focus.clearFocus() }.heightIn(max = most)
                        .navigationBarsPadding().padding(start = 16.dp, end = 16.dp, top = 20.dp),
                    Arrangement.spacedBy(14.dp),
                ) {
                    when (step) {
                        PlaceStep.Ask -> Panel("คุณอยู่ที่ไหน", "ใช้ตำแหน่งเพื่อเรียงร้านใกล้คุณก่อน และบอกร้านว่าไปส่งที่ไหน") {
                            PillButton("ใช้ตำแหน่งของฉัน", { request() }, icon = Icons.Outlined.MyLocation)
                            PillButton("เลือกบนแผนที่เอง", { byHand() }, kind = Kind.Soft, height = 50.dp, size = 16)
                            Text("ตอนนี้แสดงร้านแถวหลัง มจพ.", style = KType.footnote, color = c.muted, modifier = Modifier.align(Alignment.CenterHorizontally))
                        }
                        PlaceStep.Seek -> Panel("กำลังหาตำแหน่ง") {
                            GreyRow(Icons.Outlined.MyLocation, "รอสักครู่", "อยู่ในตึกอาจใช้เวลานานขึ้น")
                            PillButton("เลือกบนแผนที่เอง", { byHand() }, kind = Kind.Soft, height = 50.dp, size = 16)
                        }
                        PlaceStep.Off -> {
                            val off = !loc.hasPermission || !loc.serviceOn
                            Panel("หาตำแหน่งไม่ได้", if (!loc.hasPermission) "ตำแหน่งของแอปนี้ปิดอยู่ในเครื่อง เลือกบนแผนที่เองได้เลย" else if (off) "เครื่องนี้ปิดตำแหน่งอยู่ เลือกบนแผนที่เองได้เลย" else "ตอนนี้ยังหาคุณไม่เจอ เลือกบนแผนที่เองได้เลย") {
                                if (point == null) GreyRow(Icons.Outlined.Place, "แถวหลัง มจพ.", "เลื่อนแผนที่ให้หมุดตรงที่คุณอยู่")
                                PillButton("เลือกบนแผนที่เอง", { byHand() })
                                PillButton(if (off) "เปิดตำแหน่งในการตั้งค่า" else "ลองหาอีกครั้ง", {
                                    if (!off) locate() else runCatching {
                                        ctx.startActivity(
                                            if (loc.hasPermission) Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS)
                                            else Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", ctx.packageName, null)),
                                        )
                                    }
                                }, kind = Kind.Soft, height = 50.dp, size = 16)
                            }
                        }
                        PlaceStep.Names -> NamesPanel(point, namer.near, name, onType = { name = ""; namer.choose("", null); typing = true; step = PlaceStep.Pin }) { p ->
                            name = p.name; typing = false
                            namer.choose(p.name, MapPoint.of(p.lat, p.lng))
                            step = PlaceStep.Pin
                        }
                        PlaceStep.Saved -> {
                            Panel("สั่งจากที่ไหน", fill = true) {
                                Column {
                                    saved.forEach { a ->
                                        SavedRow(nickIcon(a.nick), a.label, listOf(a.placeName.takeIf { it != a.label }, a.note).filter { !it.isNullOrBlank() }.joinToString(" "), picked?.id == a.id) { seek?.cancel(); picked = a }
                                        RowLine(inset = 0.dp)
                                    }
                                    SavedRow(Icons.Outlined.MyLocation, "ตำแหน่งตอนนี้", "หาใหม่จากที่คุณอยู่", picked == null) { picked = null; locateOrAsk() }
                                }
                                PillButton("ปักหมุดที่ใหม่", {
                                    touched = true; base = null; name = ""; note = ""; nick = ""; nicking = false; typing = false; namer.choose("", null)
                                    point = shown; picked = null; step = PlaceStep.Pin
                                }, kind = Kind.Soft, height = 50.dp, size = 16)
                            }
                            PillButton("ใช้ที่นี่", { use() }, Modifier.padding(bottom = 10.dp))
                        }
                        PlaceStep.Pin -> {
                            val p = point
                            val ready = p != null && !moving && name.isNotBlank()
                            Panel(
                                if (moving) "ปล่อยนิ้วตรงที่คุณอยู่" else if (typing && !looking) "ที่นี่ชื่ออะไร" else "คุณอยู่ที่ไหน",
                                when {
                                    moving -> "ปล่อยแล้วชื่อสถานที่จะขึ้นเอง"
                                    !typing || looking -> "เลื่อนแผนที่ให้หมุดตรงกับที่คุณอยู่"
                                    !known -> "โหลดรายชื่อสถานที่ไม่ได้ พิมพ์ให้ร้านหาเจอ"
                                    namer.near.isEmpty() -> "ยังไม่มีชื่อสถานที่ใกล้หมุด พิมพ์ให้ร้านหาเจอ"
                                    else -> "พิมพ์ชื่อที่ร้านหาเจอ"
                                },
                                fill = true,
                            ) {
                                if (typing) Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                    LineField("ชื่อสถานที่", "ร้านเห็นตอนส่ง", name, { name = it.take(80); namer.choose(name, null) }, "เช่น หอพักสีฟ้า ซอย 2")
                                    if (namer.near.isNotEmpty() && !moving) TextLink("เลือกจากชื่อใกล้หมุด", { focus.clearFocus(); step = PlaceStep.Names }, Modifier.offset(x = (-8).dp))
                                } else {
                                    val at = namer.near.firstOrNull { it.name == name }
                                    val away = if (p != null && at != null) apart(p, at.lat, at.lng) else 0.0
                                    val by = namer.source(name)
                                    GreyRow(
                                        Icons.Outlined.Place,
                                        if (p == null) "แถวหลัง มจพ." else if (moving) "…" else if (looking && name.isBlank()) "กำลังหาชื่อ…" else if (by == "near" && away > RIGHT_HERE) "ใกล้ $name" else name,
                                        when {
                                            p == null -> "เลื่อนแผนที่ให้หมุดตรงที่คุณอยู่"
                                            moving -> "สถานที่ใกล้หมุดที่สุด"
                                            looking && name.isBlank() -> "รอสักครู่"
                                            base != null -> "ที่ที่คุณบันทึกไว้"
                                            away > RIGHT_HERE -> "ห่างจากหมุดราว ${meters(away)}"
                                            by == "near" -> "สถานที่ใกล้หมุดที่สุด"
                                            by == "search" -> "ที่ที่คุณเลือก"
                                            else -> "ชื่อที่คุณพิมพ์"
                                        },
                                        action = "เปลี่ยน".takeIf { p != null && !moving },
                                    ) { focus.clearFocus(); step = PlaceStep.Names }
                                }
                                if (signedIn && p != null) {
                                    LineField("บอกร้านเพิ่ม", "(ไม่บังคับ)", note, { note = it.take(160) }, "ชั้น ห้อง หรือจุดสังเกต")
                                    if (nicking) Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                        FieldTitle("ชื่อเรียก", "คุณเห็นคนเดียว")
                                        Row(Modifier.horizontalScroll(rememberScrollState()), Arrangement.spacedBy(6.dp)) {
                                            (NICKS + listOf(nick, base?.nick.orEmpty()).filter { it.isNotEmpty() && it !in NICKS }.distinct()).forEach { n -> NoteChip(n, nick == n, height = 48.dp) { nick = if (nick == n) "" else n } }
                                        }
                                    } else TextLink("ตั้งชื่อเรียก เช่น บ้าน หอ", { nicking = true }, Modifier.offset(x = (-8).dp))
                                }
                                if (!signedIn && p != null && !typing) Row(
                                    Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(c.brandTint).padding(start = 14.dp, end = 6.dp, top = 8.dp, bottom = 8.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically,
                                ) {
                                    Column(Modifier.weight(1f)) {
                                        Text("จำที่นี่ไว้ใช้ครั้งหน้า", style = KType.subheadline.semibold(), color = c.brandDark)
                                        Text("เข้าสู่ระบบแล้วไม่ต้องปักใหม่", style = KType.footnote, color = c.brandDark)
                                    }
                                    TextLink("เข้าสู่ระบบ", { nav.navigate(Routes.LOGIN) })
                                }
                                ErrorBanner(error)
                            }
                            PillButton(if (busy) "กำลังบันทึก…" else if (unsaved) "ไปต่อ" else "ใช้ที่นี่", { use() }, Modifier.padding(bottom = 10.dp), enabled = ready && !busy)
                        }
                    }
                }
            }
        }
        if (searching) SearchPage(point ?: shown, onBack = { searching = false }, onTyped = { words ->
            searching = false; base = null; name = words; typing = false; namer.choose(words, null); step = PlaceStep.Pin
            if (point == null) point = shown
        }) { f ->
            searching = false; base = null; note = ""; nick = ""; typing = false
            name = f.name; namer.choose(f.name, MapPoint.of(f.lat, f.lng))
            seek?.cancel(); error = null; unsaved = false
            point = MapPoint.of(f.lat, f.lng); step = PlaceStep.Pin
        }
    }
}

/** หัวข้อ คำอธิบาย แล้วเนื้อหา · fill = มีปุ่มหลักอยู่ใต้แผ่น เนื้อหาจึงเลื่อนได้โดยปุ่มไม่หาย */
@Composable
private fun ColumnScope.Panel(title: String, sub: String? = null, fill: Boolean = false, content: @Composable ColumnScope.() -> Unit) {
    Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()).then(if (fill) Modifier else Modifier.padding(bottom = 10.dp)), Arrangement.spacedBy(14.dp)) {
        Column(verticalArrangement = Arrangement.spacedBy(1.dp)) {
            Text(title, style = KType.title2.copy(fontSize = 22.sp), color = K.colors.ink, modifier = Modifier.semantics { heading() })
            if (sub != null) Text(sub, style = KType.subheadline, color = K.colors.muted)
        }
        content()
    }
}

/** ปุ่มปิดกับช่องค้นหาลอยบนแผนที่ */
@Composable
private fun BoxScope.MapTop(onClose: () -> Unit, onSearch: () -> Unit) {
    val c = K.colors
    Box(Modifier.align(Alignment.TopCenter).fillMaxWidth().background(Brush.verticalGradient(listOf(c.surface.copy(alpha = 0.85f), c.surface.copy(alpha = 0f))))) {
        Row(Modifier.statusBarsPadding().padding(start = 12.dp, end = 12.dp, top = 8.dp, bottom = 16.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
            IconRound(Icons.Filled.Close, "ปิด", onClose, Modifier.shadow(3.dp, CircleShape), size = 48.dp)
            Row(
                Modifier.weight(1f).pressable(onClick = onSearch).shadow(3.dp, RoundedCornerShape(16.dp)).background(c.surface).heightIn(min = 48.dp).padding(horizontal = 14.dp),
                Arrangement.spacedBy(8.dp), Alignment.CenterVertically,
            ) {
                Icon(Icons.Outlined.Search, null, Modifier.size(20.dp), tint = c.muted)
                Text("ค้นหาชื่อสถานที่", style = KType.callout, color = c.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
    }
}

/** จุดส้มเต้นระหว่างหาตำแหน่ง (ปิดภาพเคลื่อนไหว = นิ่ง) */
@Composable
private fun Pulse(modifier: Modifier) {
    val c = K.colors
    val grow = if (rememberStill()) 1f else rememberInfiniteTransition(label = "seek").animateFloat(0.7f, 1f, infiniteRepeatable(tween(900), RepeatMode.Reverse), label = "seek").value
    Box(modifier, Alignment.Center) {
        Box(Modifier.size(140.dp).graphicsLayer { scaleX = grow; scaleY = grow }.background(c.brand.copy(alpha = 0.12f), CircleShape))
        Box(Modifier.size(22.dp).shadow(3.dp, CircleShape).background(Color.White).padding(4.dp).background(c.brand, CircleShape))
    }
}

@Composable
private fun GreyRow(icon: ImageVector, title: String, sub: String, action: String? = null, onClick: () -> Unit = {}) {
    val c = K.colors
    Row(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(P.tile).then(if (action != null) Modifier.clickable(role = Role.Button, onClickLabel = "เปลี่ยนชื่อสถานที่", onClick = onClick) else Modifier)
            .heightIn(min = 64.dp).padding(horizontal = 14.dp, vertical = 8.dp),
        Arrangement.spacedBy(12.dp), Alignment.CenterVertically,
    ) {
        Icon(icon, null, Modifier.size(22.dp), tint = P.brandText)
        Column(Modifier.weight(1f)) {
            Text(title, style = KType.headline.copy(fontSize = 17.sp), color = c.ink, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Text(sub, style = KType.footnote, color = c.muted)
        }
        if (action != null) Text(action, style = KType.callout.semibold(), color = c.brandDark)
    }
}

@Composable
private fun FieldTitle(title: String, more: String) = Text(
    buildAnnotatedString { append("$title "); withStyle(SpanStyle(color = K.colors.muted, fontWeight = FontWeight.Normal)) { append(more) } },
    style = KType.subheadline.semibold(), color = K.colors.ink,
)

@Composable
private fun LineField(title: String, more: String, value: String, onChange: (String) -> Unit, hint: String) {
    val c = K.colors
    val focus = LocalFocusManager.current
    var on by remember { mutableStateOf(false) }
    val edge = if (on) BorderStroke(2.dp, c.ink) else BorderStroke(1.dp, if (c.dark) Color(0xFF48484A) else Color(0xFFC7C7CC))
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        FieldTitle(title, more)
        BasicTextField(
            value, onChange, Modifier.fillMaxWidth().onFocusChanged { on = it.isFocused }.semantics { contentDescription = title }, singleLine = true,
            textStyle = KType.callout.copy(color = c.ink), cursorBrush = SolidColor(c.brand),
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done), keyboardActions = KeyboardActions(onDone = { focus.clearFocus() }),
            decorationBox = { inner ->
                Box(Modifier.border(edge, RoundedCornerShape(16.dp)).heightIn(min = 50.dp).padding(horizontal = 14.dp, vertical = 10.dp), Alignment.CenterStart) {
                    if (value.isEmpty()) Text(hint, style = KType.callout, color = c.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    inner()
                }
            },
        )
    }
}

/** ชื่อใกล้หมุดให้เลือก */
@Composable
private fun ColumnScope.NamesPanel(point: MapPoint?, near: List<NearPlace>, now: String, onType: () -> Unit, onPick: (NearPlace) -> Unit) {
    val c = K.colors
    var sel by remember { mutableStateOf(near.firstOrNull { it.name == now } ?: near.firstOrNull()) }
    Panel("เลือกชื่อสถานที่", if (near.isEmpty()) "ไม่มีชื่ออื่นใกล้หมุด พิมพ์เองได้" else "ที่อยู่ใกล้หมุด", fill = true) {
        Column {
            near.forEachIndexed { i, p ->
                val on = p == sel
                if (i > 0) RowLine(inset = 0.dp)
                Row(
                    Modifier.fillMaxWidth().clickable(remember { MutableInteractionSource() }, null, role = Role.RadioButton) { sel = p }.semantics { selected = on }.heightIn(min = 58.dp).padding(vertical = 6.dp),
                    Arrangement.spacedBy(12.dp), Alignment.CenterVertically,
                ) {
                    Icon(Icons.Outlined.Place, null, Modifier.size(22.dp), tint = if (on) P.brandText else c.muted)
                    Column(Modifier.weight(1f)) {
                        Text(p.name, style = if (on) KType.callout.semibold() else KType.callout, color = c.ink)
                        val m = point?.let { apart(it, p.lat, p.lng) } ?: 0.0
                        Text(if (m <= RIGHT_HERE) "ตรงหมุด" else meters(m), style = KType.footnote, color = c.muted)
                    }
                    if (on) Icon(Icons.Filled.Check, null, Modifier.size(22.dp), tint = P.brandText)
                }
            }
        }
        Row(
            Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).border(1.dp, if (c.dark) Color(0xFF48484A) else Color(0xFFC7C7CC), RoundedCornerShape(16.dp)).clickable(role = Role.Button, onClick = onType).heightIn(min = 52.dp).padding(horizontal = 14.dp),
            Arrangement.spacedBy(10.dp), Alignment.CenterVertically,
        ) {
            Icon(Icons.Outlined.Edit, null, Modifier.size(20.dp), tint = c.brandDark)
            Text("พิมพ์ชื่อเอง", style = KType.callout.semibold(), color = c.brandDark)
        }
    }
    PillButton("เลือกชื่อนี้", { sel?.let(onPick) }, Modifier.padding(bottom = 10.dp), enabled = sel != null)
}

private fun nickIcon(nick: String): ImageVector = when (nick) {
    "ที่ทำงาน" -> Icons.Outlined.Work
    "" -> Icons.Outlined.Place
    else -> Icons.Outlined.Home
}

@Composable
private fun SavedRow(icon: ImageVector, title: String, sub: String, on: Boolean, onClick: () -> Unit) {
    val c = K.colors
    Row(
        Modifier.fillMaxWidth().clickable(remember { MutableInteractionSource() }, null, role = Role.RadioButton, onClick = onClick).semantics { selected = on }.heightIn(min = 66.dp).padding(vertical = 6.dp),
        Arrangement.spacedBy(12.dp), Alignment.CenterVertically,
    ) {
        Box(Modifier.size(42.dp).background(if (on) c.brandTint else c.fill, CircleShape), Alignment.Center) { Icon(icon, null, Modifier.size(22.dp), tint = if (on) P.brandText else c.ink) }
        Column(Modifier.weight(1f)) {
            Text(title, style = KType.callout.semibold(), color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
            if (sub.isNotEmpty()) Text(sub, style = KType.footnote, color = c.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        if (on) Icon(Icons.Filled.Check, null, Modifier.size(22.dp), tint = P.brandText)
    }
}

/** ค้นหาชื่อสถานที่เต็มหน้า · ส่งไปแค่คำที่พิมพ์ ระยะคิดในเครื่อง */
@Composable
private fun SearchPage(from: MapPoint?, onBack: () -> Unit, onTyped: (String) -> Unit, onPick: (FoundPlace) -> Unit) {
    val c = K.colors
    val focus = LocalFocusManager.current
    val at = remember { FocusRequester() }
    var text by remember { mutableStateOf("") }
    var found by remember { mutableStateOf<List<FoundPlace>?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    val words = text.trim()
    LaunchedEffect(Unit) { at.requestFocus() }
    LaunchedEffect(words) {
        error = null
        if (words.length < 2) { found = null; return@LaunchedEffect }
        delay(450)
        try { found = findPlaces(words) } catch (e: CancellationException) { throw e } catch (e: Exception) { found = emptyList(); error = e.message }
    }
    Column(Modifier.fillMaxSize().background(c.bgSoft).clickable(remember { MutableInteractionSource() }, null) { focus.clearFocus() }.statusBarsPadding().imePadding()) {
        Row(Modifier.padding(start = 12.dp, end = 12.dp, top = 8.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
            BackRound({ focus.clearFocus(); onBack() }, Modifier.size(48.dp))
            Row(Modifier.weight(1f).clip(CircleShape).background(c.surface).border(2.dp, c.ink, CircleShape).heightIn(min = 48.dp).padding(start = 14.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
                Icon(Icons.Outlined.Search, null, Modifier.size(20.dp), tint = c.muted)
                BasicTextField(
                    text, { text = it.take(80) }, Modifier.weight(1f).focusRequester(at).semantics { contentDescription = "ค้นหาชื่อสถานที่" }, singleLine = true,
                    textStyle = KType.callout.copy(color = c.ink), cursorBrush = SolidColor(c.brand),
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search), keyboardActions = KeyboardActions(onSearch = { focus.clearFocus() }),
                    decorationBox = { inner -> Box(contentAlignment = Alignment.CenterStart) { if (text.isEmpty()) Text("ค้นหาชื่อสถานที่", style = KType.callout, color = c.muted, maxLines = 1); inner() } },
                )
                if (text.isNotEmpty()) IconRound(Icons.Filled.Close, "ล้างคำค้นหา", { text = "" }, size = 48.dp, glyph = 20.dp, bg = Color.Transparent, tint = c.muted)
                else Box(Modifier.size(14.dp))
            }
        }
        Column(Modifier.verticalScroll(rememberScrollState()).navigationBarsPadding().padding(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 30.dp), Arrangement.spacedBy(12.dp)) {
            val list = found
            if (words.length < 2) Text("พิมพ์ชื่อหอ ตึก หรือร้าน อย่างน้อย 2 ตัวอักษร", style = KType.subheadline, color = c.muted, modifier = Modifier.padding(horizontal = 4.dp))
            else if (list == null) Text("กำลังค้นหา…", style = KType.subheadline, color = c.muted, modifier = Modifier.padding(horizontal = 4.dp))
            else if (list.isEmpty()) Text(error ?: "ไม่เจอชื่อนี้ ลองคำอื่น หรือใช้ชื่อนี้แล้วปักหมุดเอง", style = KType.subheadline, color = if (error != null) c.bad else c.muted, modifier = Modifier.padding(horizontal = 4.dp))
            else Sheet18(pad = 0.dp) {
                list.forEachIndexed { i, f ->
                    if (i > 0) RowLine()
                    val far = from?.let { apart(it, f.lat, f.lng) }?.takeIf { it < 50_000 }?.let { meters(it) }
                    ResultRow(Icons.Outlined.Place, f.name, listOfNotNull(far, f.detail.takeIf { it.isNotBlank() }).joinToString(" · "), c.ink, c.muted) { focus.clearFocus(); onPick(f) }
                }
            }
            if (words.length >= 2 && list != null) Sheet18(pad = 0.dp) {
                ResultRow(Icons.Outlined.Add, "ใช้ชื่อ “$words”", if (list.isEmpty()) "แล้วปักหมุดเอง" else "ไม่ใช่ที่เหล่านี้ แล้วปักหมุดเอง", c.brandDark, c.brandDark) { focus.clearFocus(); onTyped(words) }
            }
        }
    }
}

@Composable
private fun ResultRow(icon: ImageVector, title: String, sub: String, ink: Color, tint: Color, onClick: () -> Unit) {
    Row(Modifier.fillMaxWidth().clickable(role = Role.Button, onClick = onClick).heightIn(min = 60.dp).padding(horizontal = 16.dp, vertical = 8.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
        Icon(icon, null, Modifier.size(22.dp), tint = tint)
        Column(Modifier.weight(1f)) {
            Text(title, style = KType.callout.semibold(), color = ink, maxLines = 2, overflow = TextOverflow.Ellipsis)
            if (sub.isNotEmpty()) Text(sub, style = KType.footnote, color = K.colors.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}
