package com.kintaewnee.customer.ui.components

import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.outlined.Place
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.verticalScroll
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.runtime.key
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.kintaewnee.customer.R
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.outlined.MyLocation
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.text.input.ImeAction
import com.kintaewnee.customer.AppState
import com.kintaewnee.customer.api.Api
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable
import org.maplibre.android.style.layers.CircleLayer
import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.util.LruCache
import android.view.MotionEvent
import android.widget.FrameLayout
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType
import com.kintaewnee.customer.ui.theme.semibold
import kotlinx.coroutines.delay
import org.maplibre.android.MapLibre
import org.maplibre.android.camera.CameraPosition
import org.maplibre.android.camera.CameraUpdateFactory
import org.maplibre.android.geometry.LatLng
import org.maplibre.android.maps.MapLibreMap
import org.maplibre.android.maps.MapLibreMapOptions
import org.maplibre.android.maps.MapView
import org.maplibre.android.maps.Style
import org.maplibre.android.snapshotter.MapSnapshotter
import org.maplibre.android.style.layers.PropertyFactory
import org.maplibre.android.style.sources.GeoJsonSource
import org.maplibre.geojson.Point
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.ln
import kotlin.math.max
import kotlin.math.pow
import kotlin.math.roundToInt

/**
 * แผนที่ MapLibre + OpenStreetMap ผ่าน OpenFreeMap (ฟรี ไม่ต้องมี key) เหมือนเว็บ (src/components/MapPicker.tsx) และ iOS (Views/MapViews.swift)
 * - PlaceMap: ดูตำแหน่งร้าน/ที่อยู่ · นิ้วเดียวเลื่อนหน้า สองนิ้วเลื่อน/ซูมแผนที่ มีปุ่ม + −
 * - PinPicker: เลื่อนแผนที่ให้หมุดกลางจอตรงจุดที่ต้องการ · PlaceSearch: ค้นหาชื่อสถานที่แล้วแผนที่ไปที่นั่น
 * - ปุ่มตำแหน่งของฉันอยู่บนแผนที่ทุกอัน: ปักหมุด = ย้ายหมุดไปที่นั่น · ไว้ดู = จุดฟ้า หมุดเดิมไม่ขยับ ตำแหน่งไม่ออกจากเครื่อง
 * - PlaceThumb: ภาพนิ่งในรายการที่อยู่ (ไม่ต้องเปิดแผนที่จริงหลายอันพร้อมกัน)
 */
object MapStyle {
    /** หน้าตาแผนที่ เปลี่ยนที่ไฟล์นี้ที่เดียว (assets/map-style.json ไฟล์เดียวกับเว็บ public/map-style.json) */
    const val URL = "asset://map-style.json"

    /** มจพ. (จุดเริ่มเมื่อยังไม่มีพิกัด) */
    val KMUTNB = MapPoint(13.8196, 100.5145)
}

data class MapPoint(val lat: Double, val lng: Double) {
    companion object {
        /** ปัด 6 ตำแหน่ง (ราว 10 ซม.) เหมือนเว็บ */
        fun of(lat: Double, lng: Double) = MapPoint(Math.round(lat * 1e6) / 1e6, Math.round(lng * 1e6) / 1e6)
    }
}

// ---------------- ดูตำแหน่ง ----------------

@Composable
fun PlaceMap(point: MapPoint, modifier: Modifier = Modifier, label: String = "แผนที่ตำแหน่งร้าน", height: Dp = 260.dp) {
    var hints by remember { mutableIntStateOf(0) }
    var hint by remember { mutableStateOf(false) }
    LaunchedEffect(hints) { if (hints > 0) { hint = true; delay(1200); hint = false } }
    val scope = rememberCoroutineScope()
    val loc = AppState.location
    var me by remember { mutableStateOf<MapPoint?>(null) }
    var asked by remember { mutableStateOf(false) }
    val locError by loc.error.collectAsState()
    fun locate() {
        loc.gps.value?.let { me = MapPoint.of(it.latitude, it.longitude) }
        scope.launch { loc.fetch(exact = true); loc.gps.value?.let { me = MapPoint.of(it.latitude, it.longitude) } }
    }
    val ask = rememberLocationRequest { ok -> if (ok) locate() else loc.onDenied() }
    MapFrame(point, 16.0, true, label, height, modifier, onHint = { hints++ }, onLocate = { asked = true; me = null; if (loc.hasPermission) locate() else ask() }, me = me) {
        if (asked && locError != null) Text(
            locError!!, style = KType.footnote, color = K.colors.bad,
            modifier = Modifier.align(Alignment.TopStart).padding(start = 10.dp, top = 10.dp, end = 64.dp).clip(RoundedCornerShape(10.dp)).background(K.colors.surface).padding(horizontal = 12.dp, vertical = 8.dp),
        )
        AnimatedVisibility(hint, Modifier.fillMaxSize(), enter = fadeIn(Motion.open()), exit = fadeOut(Motion.close())) {
            Box(Modifier.fillMaxSize().background(Color.Black.copy(alpha = 0.45f)), contentAlignment = Alignment.Center) {
                Text("ใช้ 2 นิ้วเลื่อนแผนที่", style = KType.subheadline.semibold(), color = Color.White)
            }
        }
    }
}

/** ร้านกับจุดส่งในแผนที่เดียว (หมุดปิ่นโต = ร้าน หมุดบ้าน = จุดส่ง) ซูมให้เห็นครบทั้งคู่ · ขนาดตาม modifier · bottom = กันที่ให้การ์ดลอย */
@Composable
fun TwoPinMap(shop: MapPoint?, home: MapPoint?, modifier: Modifier, bottom: Dp = 0.dp, radius: Dp = 16.dp) {
    val center = home ?: shop ?: return
    val ctx = LocalContext.current
    val holder = remember { MapHolder(ctx, center, 16.0, true, {}, {}, {}) }
    val owner = LocalLifecycleOwner.current
    DisposableEffect(owner) {
        val watch = LifecycleEventObserver { _, e -> holder.lifecycle(e) }
        owner.lifecycle.addObserver(watch)
        onDispose { owner.lifecycle.removeObserver(watch); holder.close() }
    }
    var size by remember { mutableStateOf(IntSize.Zero) }
    val gap = with(LocalDensity.current) { bottom.roundToPx() }
    LaunchedEffect(shop, home, size, gap, holder.styled) { holder.fit(shop, home, size, gap) }
    Box(modifier.clip(RoundedCornerShape(radius)).background(K.colors.fill).onSizeChanged { size = it }.semantics { contentDescription = if (home == null) "แผนที่ตำแหน่งร้าน" else if (shop == null) "แผนที่จุดส่ง" else "แผนที่ร้านและจุดส่ง" }) {
        AndroidView({ holder.root }, Modifier.fillMaxSize())
        if (shop != null) Pin(Modifier.align(Alignment.Center).graphicsLayer { val at = holder.pinAt; alpha = if (at == null) 0f else 1f; translationX = at?.x ?: 0f; translationY = at?.y ?: 0f })
        if (home != null) Pin(Modifier.align(Alignment.Center).graphicsLayer { val at = holder.homeAt; alpha = if (at == null) 0f else 1f; translationX = at?.x ?: 0f; translationY = at?.y ?: 0f }, R.drawable.pin_home)
        Text(
            "© OpenMapTiles © OpenStreetMap", fontSize = 10.sp, lineHeight = 15.sp, color = Color(0xFF44403C),
            modifier = Modifier.align(if (bottom > 0.dp) Alignment.TopStart else Alignment.BottomStart).padding(if (bottom > 0.dp) 10.dp else 0.dp).background(Color.White.copy(alpha = 0.82f), RoundedCornerShape(6.dp)).padding(horizontal = 7.dp, vertical = 1.dp),
        )
        if (holder.failed) Box(Modifier.fillMaxSize().background(K.colors.fill), contentAlignment = Alignment.Center) { Text("โหลดแผนที่ไม่ได้", style = KType.footnote, color = K.colors.muted) }
    }
}

// ---------------- ปักหมุด ----------------

/** onLocate = กดปุ่มตำแหน่งของฉัน (หน้าที่ใช้เป็นคนขอตำแหน่งและย้ายหมุด) */
/** height = null: เต็มที่ว่าง ไม่มีมุมมน (หน้าปักหมุดเต็มจอบนมือถือ) · inset = เว้นที่ให้ปุ่มกลับและแผ่นล่างที่ซ้อนอยู่ */
@Composable
fun PinPicker(
    point: MapPoint?, onPick: (MapPoint) -> Unit, onLocate: () -> Unit, modifier: Modifier = Modifier, height: Dp? = 320.dp, inset: PaddingValues = PaddingValues(0.dp),
    /** ชื่อที่เลือกจากผลค้นหา (มีพิกัด) หรือชื่อที่พิมพ์แล้วไม่เจอ (null) · ไม่ส่งมา = หน้านี้ไม่มีช่องชื่อ */
    onName: ((String, MapPoint?) -> Unit)? = null,
    /** bare = ไม่มีช่องค้นหาและปุ่มซูม (หน้าที่ใช้มีช่องค้นหาของตัวเอง) · onMoving = กำลังลากแผนที่อยู่ไหม */
    bare: Boolean = false, onMoving: (Boolean) -> Unit = {},
    /** false = ยังไม่ปักตรงไหน (กำลังขอหรือหาตำแหน่ง) */
    pin: Boolean = true,
) {
    var located by remember { mutableStateOf(false) }
    /** เปลี่ยนเลข = เริ่มช่องค้นหาใหม่ (ล้างคำค้น) */
    var search by remember { mutableIntStateOf(0) }
    MapFrame(point, if (point == null) 15.0 else 17.0, false, "แผนที่ เลื่อนให้หมุดตรงจุดที่ต้องการ", height, modifier,
        // ลากแผนที่เอง: ล้างคำค้นหา (ไม่ใช่ที่ที่ค้นแล้ว)
        onDrag = { located = false; search++ },
        onLocate = { located = true; search++; onLocate() }, located = located, onPick = onPick, inset = inset, onMoving = onMoving, zoomable = !bare, pin = pin,
    ) {
        if (!bare) key(search) { PlaceSearch({ located = false; onPick(it) }, onName, Modifier.align(Alignment.TopCenter).padding(inset).padding(8.dp)) }
    }
}

/** บรรทัดใต้แผนที่ปักหมุด */
@Composable
fun PinStatus(set: Boolean) {
    val c = K.colors
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        Icon(if (set) Icons.Filled.CheckCircle else Icons.Outlined.Place, null, tint = if (set) c.ok else c.brand, modifier = Modifier.size(20.dp))
        Text(if (set) "ปักหมุดแล้ว · ค้นหาหรือเลื่อนแผนที่เพื่อเปลี่ยน" else "ค้นหาหรือเลื่อนแผนที่ให้หมุดตรงจุด", style = KType.footnote, color = if (set) c.ok else c.muted)
    }
}

// ---------------- ชื่อตรงหมุด ----------------

@Serializable
data class NearPlace(val name: String, val lat: Double, val lng: Double)

@Serializable
data class NearAnswer(val auto: String? = null, val list: List<NearPlace> = emptyList())

/** ชื่อจุดส่ง: ลากหมุดไปตรงไหนขึ้นชื่อตรงนั้น · ไม่ทับชื่อที่ลูกค้าพิมพ์เอง (กติกาเดียวกับเว็บ CheckoutPage และ iOS PlaceNamer) */
class PlaceNamer(private val wait: Long = 450, private val look: suspend (MapPoint) -> NearAnswer = { Api.post("/places/near", mapOf("lat" to it.lat, "lng" to it.lng)) }) {
    var near by mutableStateOf<List<NearPlace>>(emptyList())
    private var by: String? = null
    private var at: MapPoint? = null
    private var given = ""

    /** เลือกจากช่องค้นหา (มีพิกัด) หรือใช้ชื่อที่พิมพ์ (null) */
    fun choose(name: String, point: MapPoint?) {
        given = name
        at = point
        by = if (point == null) "typed" else "search"
    }

    /** typed · search · near · ชื่อในช่องเปลี่ยนไปจากที่ระบบใส่ = ลูกค้าพิมพ์เอง */
    fun source(name: String): String? = when {
        name.isBlank() -> null
        name == given -> by ?: "typed"
        else -> "typed"
    }

    /** หมุดนิ่งแล้ว: คืนชื่อที่ควรใส่ในช่อง · null = ไม่ต้องเปลี่ยน · name อ่านค่าล่าสุดหลังได้คำตอบ */
    suspend fun moved(point: MapPoint, name: () -> String): String? {
        delay(wait)
        val r = try {
            look(point)
        } catch (e: CancellationException) { throw e } catch (e: Exception) { return null }
        near = r.list
        val now = source(name())
        val far = now == "search" && at?.let { meters(it, point) > 100 } == true
        if (now != null && now != "near" && !far) return null
        given = r.auto.orEmpty()
        at = null
        by = if (r.auto == null) null else "near"
        return given
    }

    private fun meters(a: MapPoint, b: MapPoint): Double {
        val y = (a.lat - b.lat) * 111_200
        val x = (a.lng - b.lng) * 111_200 * cos(a.lat * PI / 180)
        return kotlin.math.sqrt(x * x + y * y)
    }
}

/** ชื่อใกล้หมุดให้แตะเลือก */
@Composable
fun NearNames(list: List<NearPlace>, name: String, onPick: (NearPlace) -> Unit) {
    val others = list.filter { it.name != name.trim() }
    if (others.isEmpty()) return
    Row(Modifier.horizontalScroll(rememberScrollState()), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
        Text("ใกล้หมุด", style = KType.footnote, color = K.colors.muted)
        others.forEach { p -> Chip(p.name, false) { onPick(p) } }
    }
}

// ---------------- ค้นหาสถานที่ ----------------

@Serializable
data class FoundPlace(val name: String, val detail: String = "", val lat: Double, val lng: Double)

@Serializable
private data class FoundPlaces(val places: List<FoundPlace> = emptyList())

/** ค้นชื่อสถานที่ผ่านเซิร์ฟเวอร์เรา ส่งไปแค่คำที่พิมพ์ */
suspend fun findPlaces(words: String): List<FoundPlace> = Api.post<FoundPlaces>("/places", mapOf("q" to words)).places

/** พิมพ์ชื่อ → เลือก → แผนที่ไปที่นั่น แล้วเลื่อนหมุดต่อเองได้ (ค้นผ่านเซิร์ฟเวอร์เรา ส่งไปแค่คำที่พิมพ์) */
@Composable
private fun PlaceSearch(onPick: (MapPoint) -> Unit, onName: ((String, MapPoint?) -> Unit)?, modifier: Modifier = Modifier) {
    val c = K.colors
    val focus = LocalFocusManager.current
    var text by remember { mutableStateOf("") }
    var picked by remember { mutableStateOf("") }
    var found by remember { mutableStateOf<List<FoundPlace>?>(null) }
    var note by remember { mutableStateOf<String?>(null) }
    // ค้นหาล่มก็ยังใช้ชื่อที่พิมพ์ได้
    var error by remember { mutableStateOf<String?>(null) }
    val query = text.trim()
    LaunchedEffect(query) {
        note = null; error = null
        if (query.length < 2 || query == picked) { found = null; return@LaunchedEffect }
        // รอให้หยุดพิมพ์ก่อนค่อยถาม (พิมพ์ต่อ = งานเดิมถูกยกเลิก)
        delay(450)
        if (found == null) note = "กำลังค้นหา…"
        try {
            val r = findPlaces(query)
            found = r
            note = if (r.isEmpty() && onName == null) "ไม่เจอชื่อนี้ ลองคำอื่น หรือเลื่อนแผนที่ปักหมุดเอง" else null
        } catch (e: CancellationException) { throw e } catch (e: Exception) {
            note = null
            if (onName == null) { found = null; note = e.message } else { found = emptyList(); error = e.message }
        }
    }
    /** ไม่เจอที่ต้องการ: เก็บชื่อที่พิมพ์ไว้ แล้วให้ปักหมุดเอง */
    fun useTyped(tell: (String, MapPoint?) -> Unit) {
        val name = query
        picked = name; text = name; found = null; note = null; error = null
        focus.clearFocus()
        tell(name, null)
    }
    fun pick(p: FoundPlace) {
        picked = p.name; text = p.name; found = null; note = null
        focus.clearFocus()
        onPick(MapPoint.of(p.lat, p.lng))
        onName?.invoke(p.name, MapPoint.of(p.lat, p.lng))
    }
    Column(modifier.fillMaxWidth()) {
        OutlinedTextField(
            value = text,
            onValueChange = { text = it.take(80) },
            modifier = Modifier.fillMaxWidth().shadow(3.dp, RoundedCornerShape(12.dp)),
            placeholder = { Text("ค้นหาชื่อสถานที่", style = KType.body, color = c.muted, maxLines = 1) },
            leadingIcon = { Icon(Icons.Filled.Search, null, tint = c.muted) },
            trailingIcon = if (text.isEmpty()) null else ({ IconButton(onClick = { text = ""; picked = "" }) { Icon(Icons.Filled.Close, "ล้างคำค้นหา", tint = c.muted) } }),
            singleLine = true,
            shape = RoundedCornerShape(12.dp),
            textStyle = KType.body,
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
            keyboardActions = KeyboardActions(onSearch = { found?.firstOrNull()?.let { pick(it) } ?: focus.clearFocus() }),
            colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = c.brand, unfocusedBorderColor = Color.Transparent, focusedContainerColor = c.surface, unfocusedContainerColor = c.surface, cursorColor = c.brand, focusedTextColor = c.ink, unfocusedTextColor = c.ink),
        )
        // ผลค้นหาลอยอยู่บนแผนที่ ยาวเกินเลื่อนได้
        val list = found.orEmpty()
        val typed = onName?.takeIf { found != null }
        if (note != null || list.isNotEmpty() || typed != null) Column(
            Modifier.padding(top = 6.dp).fillMaxWidth().heightIn(max = 210.dp).shadow(6.dp, RoundedCornerShape(12.dp)).background(c.surface).verticalScroll(rememberScrollState()),
        ) {
            note?.let { Text(it, style = KType.footnote, color = c.muted, modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp)) }
            list.forEachIndexed { i, p ->
                if (i > 0) HorizontalDivider(color = c.line, thickness = 0.5.dp)
                Column(Modifier.fillMaxWidth().clickable { pick(p) }.padding(horizontal = 14.dp, vertical = 8.dp)) {
                    Text(p.name, style = KType.body, color = c.ink)
                    if (p.detail.isNotEmpty()) Text(p.detail, style = KType.footnote, color = c.muted, maxLines = 1)
                }
            }
            if (typed != null) {
                if (list.isNotEmpty()) HorizontalDivider(color = c.line, thickness = 0.5.dp)
                Column(Modifier.fillMaxWidth().clickable { useTyped(typed) }.padding(horizontal = 14.dp, vertical = 8.dp)) {
                    Text("ใช้ชื่อ “$query”", style = KType.body, color = c.brandDark, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(
                        error ?: if (list.isEmpty()) "ไม่มีในรายชื่อ เลื่อนแผนที่ปักหมุดเอง" else "ไม่ใช่ที่เหล่านี้ เลื่อนแผนที่ปักหมุดเอง",
                        style = KType.footnote, color = c.muted, maxLines = 1, overflow = TextOverflow.Ellipsis,
                    )
                }
            }
        }
    }
}

// ---------------- ภาพนิ่ง ----------------

private val shots = object : LruCache<String, Bitmap>(12 * 1024 * 1024) {
    override fun sizeOf(key: String, value: Bitmap) = value.byteCount
}

@Composable
fun PlaceThumb(point: MapPoint, modifier: Modifier = Modifier, height: Dp = 110.dp) {
    val ctx = LocalContext.current
    val density = LocalDensity.current.density
    BoxWithConstraints(modifier.fillMaxWidth().height(height).clip(RoundedCornerShape(14.dp)).background(K.colors.fill), contentAlignment = Alignment.Center) {
        val w = maxWidth.value.roundToInt()
        val h = height.value.roundToInt()
        val key = "${point.lat},${point.lng},${w}x$h"
        var shot by remember(key) { mutableStateOf(shots.get(key)) }
        DisposableEffect(key) {
            var maker: MapSnapshotter? = null
            if (shot == null && w > 0) {
                MapLibre.getInstance(ctx)
                maker = MapSnapshotter(
                    ctx,
                    MapSnapshotter.Options(w, h).withPixelRatio(density).withLogo(false)
                        .withStyleBuilder(Style.Builder().fromUri(MapStyle.URL))
                        .withCameraPosition(CameraPosition.Builder().target(LatLng(point.lat, point.lng)).zoom(16.0).build()),
                ).also { m ->
                    // ได้ภาพแล้วปล่อยตัววาดทันที: ถือไว้จนออกจากหน้า หน่วยความจำของการ์ดจอจะค้าง และถูกคืนชนกับตอนเปิดแผนที่จริง
                    m.start({ s -> shots.put(key, s.bitmap); shot = s.bitmap; maker = null })
                }
            }
            onDispose { maker?.cancel() }
        }
        shot?.let { Image(it.asImageBitmap(), null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop) }
        Pin()
    }
}

// ---------------- แผนที่จริง ----------------

@Composable
private fun MapFrame(
    point: MapPoint?,
    zoom: Double,
    pinned: Boolean,
    label: String,
    height: Dp?,
    modifier: Modifier,
    me: MapPoint? = null,
    onHint: () -> Unit = {},
    onPick: (MapPoint) -> Unit = {},
    onDrag: () -> Unit = {},
    onLocate: () -> Unit,
    located: Boolean = me != null,
    inset: PaddingValues = PaddingValues(0.dp),
    zoomable: Boolean = true,
    pin: Boolean = true,
    onMoving: (Boolean) -> Unit = {},
    over: @Composable BoxScope.() -> Unit = {},
) {
    val c = K.colors
    val ctx = LocalContext.current
    val hintNow by rememberUpdatedState(onHint)
    val pickNow by rememberUpdatedState(onPick)
    val dragNow by rememberUpdatedState(onDrag)
    val holder = remember { MapHolder(ctx, point, zoom, pinned, { hintNow() }, { dragNow() }, { pickNow(it) }) }
    // แผนที่ต้องหยุดวาดเมื่อแอปไม่ได้อยู่หน้าจอ และคืนหน่วยความจำเมื่อออกจากหน้า
    val owner = LocalLifecycleOwner.current
    DisposableEffect(owner) {
        val watch = LifecycleEventObserver { _, e -> holder.lifecycle(e) }
        owner.lifecycle.addObserver(watch)
        onDispose { owner.lifecycle.removeObserver(watch); holder.close() }
    }
    LaunchedEffect(point) { holder.show(point) }
    val movingNow by rememberUpdatedState(onMoving)
    LaunchedEffect(holder.lifted) { movingNow(holder.lifted) }
    LaunchedEffect(me, holder.styled) { if (me != null) holder.showMe(me) }
    Box(modifier.fillMaxWidth().then(if (height == null) Modifier.fillMaxHeight() else Modifier.height(height).clip(RoundedCornerShape(14.dp))).background(c.fill).semantics { contentDescription = label }) {
        AndroidView({ holder.root }, Modifier.fillMaxSize())
        // ปักหมุด/ระหว่างโหลด = หมุดอยู่กลางจอ · ไว้ดู = หมุดติดพิกัด (คำนวณตอนวาด ไม่ต้องจัดหน้าใหม่ทุกเฟรมที่เลื่อนแผนที่)
        val lift by animateDpAsState(if (holder.lifted) (-10).dp else 0.dp, Motion.close(), label = "pin")
        if (!pinned && pin) Box(Modifier.align(Alignment.Center).size(10.dp, 5.dp).clip(CircleShape).background(Color.Black.copy(alpha = 0.3f)))
        if (pin) Pin(Modifier.align(Alignment.Center).graphicsLayer {
            val at = holder.pinAt?.takeIf { pinned }
            translationX = at?.x ?: 0f; translationY = (at?.y ?: 0f) + lift.toPx()
        })
        // ซูมมุมบนขวา (ใต้ช่องค้นหา) · ตำแหน่งของฉันมุมล่างขวา · เครดิตข้อมูลแผนที่ต้องแสดงเสมอ
        if (zoomable) Column(Modifier.align(Alignment.TopEnd).padding(inset).padding(top = if (pinned) 8.dp else 72.dp, end = 8.dp).shadow(3.dp, RoundedCornerShape(12.dp)).background(c.surface)) {
            MapButton(Icons.Filled.Add, "ซูมเข้า") { holder.zoom(1.0) }
            HorizontalDivider(Modifier.width(44.dp), color = c.line, thickness = 0.5.dp)
            MapButton(Icons.Filled.Remove, "ซูมออก") { holder.zoom(-1.0) }
        }
        Box(Modifier.align(Alignment.BottomEnd).padding(inset).padding(8.dp).shadow(3.dp, CircleShape).background(c.surface)) {
            MapButton(Icons.Outlined.MyLocation, "ไปตำแหน่งของฉัน", if (located) Color(0xFF2563EB) else c.ink, onLocate)
        }
        Text(
            // ตัวหนังสือใหญ่สุดของเครื่องไม่ให้ทับปุ่มตำแหน่งของฉัน
            "© OpenMapTiles © OpenStreetMap", fontSize = (10 * minOf(1f, 1.3f / LocalDensity.current.fontScale)).sp, lineHeight = 1.5.em, color = Color(0xFF44403C),
            modifier = Modifier.align(Alignment.BottomStart).padding(bottom = inset.calculateBottomPadding()).background(Color.White.copy(alpha = 0.82f), RoundedCornerShape(topEnd = 8.dp)).padding(horizontal = 7.dp, vertical = 1.dp),
        )
        over()
        if (holder.failed) Box(Modifier.fillMaxSize().background(c.fill), contentAlignment = Alignment.Center) {
            Text("โหลดแผนที่ไม่ได้", style = KType.footnote, color = c.muted)
        }
    }
}

@Composable
private fun MapButton(icon: ImageVector, label: String, tint: Color = K.colors.ink, onClick: () -> Unit) {
    Box(Modifier.size(44.dp).clickable(onClick = onClick), contentAlignment = Alignment.Center) {
        Icon(icon, label, tint = tint, modifier = Modifier.size(20.dp))
    }
}

/** หมุดปิ่นโตรูปเดียวกับเว็บ ปลายหมุดอยู่ตรงจุดกลาง */
@Composable
private fun Pin(modifier: Modifier = Modifier, image: Int = R.drawable.pin_pinto) {
    Image(painterResource(image), null, modifier.offset(y = (-27).dp).size(44.dp, 56.dp))
}

/** ถือ MapView ตัวจริง + วงจรชีวิต (MapView ต้องได้ onCreate … onDestroy ครบตามลำดับ) */
private class MapHolder(
    context: Context,
    private var point: MapPoint?,
    private val firstZoom: Double,
    private val pinned: Boolean,
    onHint: () -> Unit,
    private val onDrag: () -> Unit,
    private val onPick: (MapPoint) -> Unit,
) {
    var styled by mutableStateOf(false)
        private set
    var failed by mutableStateOf(false)
        private set
    /** กำลังลากแผนที่ปักหมุด: หมุดยกขึ้นเล็กน้อย */
    var lifted by mutableStateOf(false)
        private set
    /** หมุดห่างจากกลางแผนที่กี่พิกเซล */
    var pinAt by mutableStateOf<Offset?>(null)
        private set
    /** หมุดที่สอง (จุดส่ง) ใน TwoPinMap */
    var homeAt by mutableStateOf<Offset?>(null)
        private set
    private var home: MapPoint? = null
    private var map: MapLibreMap? = null
    private var byHand = false
    private var at = Lifecycle.State.INITIALIZED
    private val view: MapView
    val root: FrameLayout

    init {
        MapLibre.getInstance(context)
        val p = point ?: MapStyle.KMUTNB
        view = MapView(
            context,
            MapLibreMapOptions.createFromAttributes(context)
                // วาดเป็นส่วนหนึ่งของหน้า เลื่อนตามรายการและตัดมุมมนได้
                .textureMode(true)
                .camera(CameraPosition.Builder().target(LatLng(p.lat, p.lng)).zoom(firstZoom).build())
                // ไม่หมุน ไม่เอียง · เครดิตเขียนเองที่มุมล่างซ้าย เห็นตลอดไม่ต้องกด
                .rotateGesturesEnabled(false).tiltGesturesEnabled(false).compassEnabled(false).logoEnabled(false).attributionEnabled(false),
        )
        root = TouchFrame(context, pinned, onHint) { on -> map?.uiSettings?.isScrollGesturesEnabled = on }.apply { addView(view) }
        view.addOnDidFailLoadingMapListener { if (!styled) failed = true }
        view.onCreate(null)
        at = Lifecycle.State.CREATED
        view.getMapAsync { m ->
            map = m
            // จุดเปลี่ยนไประหว่างรอแผนที่เปิด
            point?.takeIf { it != p }?.let { m.moveCamera(CameraUpdateFactory.newLatLngZoom(LatLng(it.lat, it.lng), 17.0)) }
            if (pinned) {
                m.uiSettings.isScrollGesturesEnabled = false
                m.addOnCameraMoveListener { movePin() }
                m.addOnCameraIdleListener { movePin() }
            }
            m.addOnCameraMoveStartedListener { why ->
                byHand = why == MapLibreMap.OnCameraMoveStartedListener.REASON_API_GESTURE
                if (byHand && !pinned && !lifted) { lifted = true; onDrag() }
            }
            m.addOnCameraIdleListener {
                lifted = false
                if (pinned || !byHand) return@addOnCameraIdleListener
                byHand = false
                val t = m.cameraPosition.target ?: return@addOnCameraIdleListener
                val now = MapPoint.of(t.latitude, t.longitude)
                if (now != point) { point = now; onPick(now) }
            }
            m.setStyle(Style.Builder().fromUri(MapStyle.URL)) {
                styled = true
                movePin()
                failed = false
            }
        }
    }

    /** จุดเปลี่ยนจากข้างนอก (กดตำแหน่งปัจจุบัน / เปลี่ยนที่อยู่) → แผนที่ตามไป · จุดที่มาจากการเลื่อนแผนที่เองไม่ต้องขยับ */
    fun show(p: MapPoint?) {
        if (p == null || p == point) return
        val first = point == null
        point = p
        val m = map ?: return
        val z = if (first) 17.0 else max(m.cameraPosition.zoom, 16.0)
        m.animateCamera(CameraUpdateFactory.newLatLngZoom(LatLng(p.lat, p.lng), z), 500)
        movePin()
    }

    private fun movePin() {
        val m = map ?: return
        fun on(p: MapPoint) = m.projection.toScreenLocation(LatLng(p.lat, p.lng)).let { Offset(it.x - view.width / 2f, it.y - view.height / 2f) }
        pinAt = point?.let { on(it) }
        homeAt = home?.let { on(it) }
    }

    /** ให้เห็นทั้งร้านและจุดส่ง (เผื่อความสูงหมุดด้านบน) · bottom = พิกเซลที่การ์ดลอยบัง */
    fun fit(shop: MapPoint?, home: MapPoint?, size: IntSize, bottom: Int) {
        point = shop
        this.home = home
        val m = map ?: return
        val a = shop ?: home ?: return
        val b = home ?: a
        val d = view.resources.displayMetrics.density
        val w = size.width / d
        val h = (size.height - bottom) / d
        if (w < 60 || h < 60) return
        m.setPadding(0, 0, 0, bottom)
        val mid = LatLng((a.lat + b.lat) / 2, (a.lng + b.lng) / 2)
        val k = cos(mid.latitude * PI / 180)
        // ช่องที่วางหมุดได้จริง: เว้นข้างละ 34 และด้านบนเท่าความสูงหมุด
        val perDp = max(abs(a.lng - b.lng) * 111320 * k / max(w - 68, 40f), abs(a.lat - b.lat) * 111320 / max(h - 88, 30f))
        val zoom = (ln(156543.03 / 2 * k / max(perDp, 0.5)) / ln(2.0)).coerceIn(9.0, 16.0)
        // เลื่อนลงครึ่งหมุด ให้หมุดบนไม่ชนขอบ
        val down = 26 * (156543.03 / 2 * k / 2.0.pow(zoom)) / 111320
        m.moveCamera(CameraUpdateFactory.newLatLngZoom(LatLng(mid.latitude + down, mid.longitude), zoom))
        movePin()
    }

    /** จุดฟ้า + เลื่อนไปดูว่าเราอยู่ตรงไหน */
    fun showMe(p: MapPoint) {
        val m = map ?: return
        val s = m.style?.takeIf { styled } ?: return
        val at = Point.fromLngLat(p.lng, p.lat)
        val src = s.getSourceAs<GeoJsonSource>(ME)
        if (src != null) src.setGeoJson(at) else {
            s.addSource(GeoJsonSource(ME, at))
            val blue = 0xFF2563EB.toInt()
            s.addLayer(CircleLayer("$ME-halo", ME).withProperties(PropertyFactory.circleRadius(15f), PropertyFactory.circleColor(blue), PropertyFactory.circleOpacity(0.18f)))
            s.addLayer(
                CircleLayer(ME, ME).withProperties(
                    PropertyFactory.circleRadius(7f), PropertyFactory.circleColor(blue),
                    PropertyFactory.circleStrokeWidth(3f), PropertyFactory.circleStrokeColor(android.graphics.Color.WHITE),
                ),
            )
        }
        m.animateCamera(CameraUpdateFactory.newLatLngZoom(LatLng(p.lat, p.lng), max(m.cameraPosition.zoom, 16.0)), 500)
    }

    fun zoom(by: Double) { map?.animateCamera(CameraUpdateFactory.zoomBy(by), Motion.OPEN) }

    fun lifecycle(e: Lifecycle.Event) {
        when (e) {
            Lifecycle.Event.ON_START -> if (at == Lifecycle.State.CREATED) { view.onStart(); at = Lifecycle.State.STARTED }
            Lifecycle.Event.ON_RESUME -> if (at == Lifecycle.State.STARTED) { view.onResume(); at = Lifecycle.State.RESUMED }
            Lifecycle.Event.ON_PAUSE -> if (at == Lifecycle.State.RESUMED) { view.onPause(); at = Lifecycle.State.STARTED }
            Lifecycle.Event.ON_STOP -> if (at == Lifecycle.State.STARTED) { view.onStop(); at = Lifecycle.State.CREATED }
            else -> Unit
        }
    }

    fun close() {
        lifecycle(Lifecycle.Event.ON_PAUSE)
        lifecycle(Lifecycle.Event.ON_STOP)
        if (at != Lifecycle.State.DESTROYED) { view.onDestroy(); at = Lifecycle.State.DESTROYED }
    }

    private companion object { const val ME = "ktn-me" }
}

/**
 * แบ่งนิ้วระหว่างหน้ากับแผนที่ · ปักหมุด: แตะแผนที่แล้วหน้าหยุดเลื่อน
 * ไว้ดู: นิ้วเดียวเลื่อนหน้าได้ตามปกติ (ลากแนวนอน = บอกให้ใช้สองนิ้ว) สองนิ้วเป็นของแผนที่
 */
@SuppressLint("ViewConstructor")
private class TouchFrame(context: Context, private val pinned: Boolean, private val onHint: () -> Unit, private val scrolls: (Boolean) -> Unit) : FrameLayout(context) {
    private var startX = Float.NaN
    private val far = 24 * resources.displayMetrics.density
    private var two = false

    /** แผนที่ขอจับนิ้วไว้คนเดียวไม่ได้ ถ้ายังใช้นิ้วเดียวบนแผนที่ไว้ดู */
    override fun requestDisallowInterceptTouchEvent(disallowIntercept: Boolean) {
        if (!pinned || two) super.requestDisallowInterceptTouchEvent(disallowIntercept)
    }

    override fun dispatchTouchEvent(e: MotionEvent): Boolean {
        when (e.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                two = false
                if (pinned) { startX = e.x; scrolls(false) } else parent?.requestDisallowInterceptTouchEvent(true)
            }
            MotionEvent.ACTION_POINTER_DOWN -> if (pinned) {
                startX = Float.NaN
                two = true
                scrolls(true)
                parent?.requestDisallowInterceptTouchEvent(true)
            }
            MotionEvent.ACTION_MOVE -> if (!startX.isNaN() && abs(e.x - startX) > far) { startX = Float.NaN; onHint() }
        }
        if (pinned && !two && e.actionMasked == MotionEvent.ACTION_MOVE) return true
        return super.dispatchTouchEvent(e)
    }
}
