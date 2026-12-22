package com.kintaewnee.customer.ui.components

import androidx.compose.foundation.layout.Arrangement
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
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.util.LruCache
import android.view.Gravity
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
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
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
import org.maplibre.android.style.layers.Property
import org.maplibre.android.style.layers.PropertyFactory
import org.maplibre.android.style.layers.SymbolLayer
import org.maplibre.android.style.sources.GeoJsonSource
import org.maplibre.geojson.Point
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.roundToInt

/**
 * แผนที่ MapLibre + OpenStreetMap ผ่าน OpenFreeMap (ฟรี ไม่ต้องมี key) เหมือนเว็บ (src/components/MapPicker.tsx) และ iOS (Views/MapViews.swift)
 * - PlaceMap: ดูตำแหน่งร้าน/ที่อยู่ · นิ้วเดียวเลื่อนหน้า สองนิ้วเลื่อน/ซูมแผนที่ มีปุ่ม + −
 * - PinPicker: เลื่อนแผนที่ให้หมุดกลางจอตรงจุดที่ต้องการ · PlaceSearch: ค้นหาชื่อสถานที่แล้วแผนที่ไปที่นั่น
 * - ปุ่มตำแหน่งของฉันอยู่บนแผนที่ทุกอัน: ปักหมุด = ย้ายหมุดไปที่นั่น · ไว้ดู = จุดฟ้า หมุดเดิมไม่ขยับ ตำแหน่งไม่ออกจากเครื่อง
 * - PlaceThumb: ภาพนิ่งในรายการที่อยู่ (ไม่ต้องเปิดแผนที่จริงหลายอันพร้อมกัน)
 */
object MapStyle {
    /** หน้าตาแผนที่ เปลี่ยนที่เดียวจบ · ใส่ลิงก์ไฟล์สไตล์ หรือไฟล์ในแอป "asset://map-style.json" */
    const val URL = "https://tiles.openfreemap.org/styles/liberty"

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
fun PlaceMap(point: MapPoint, modifier: Modifier = Modifier, label: String = "แผนที่ตำแหน่งร้าน", height: Dp = 180.dp) {
    var hints by remember { mutableIntStateOf(0) }
    var hint by remember { mutableStateOf(false) }
    LaunchedEffect(hints) { if (hints > 0) { hint = true; delay(1200); hint = false } }
    val scope = rememberCoroutineScope()
    val loc = AppState.location
    var me by remember { mutableStateOf<MapPoint?>(null) }
    var asked by remember { mutableStateOf(false) }
    val locError by loc.error.collectAsState()
    fun locate() {
        loc.location.value?.let { me = MapPoint.of(it.latitude, it.longitude) }
        scope.launch { loc.fetch(); loc.location.value?.let { me = MapPoint.of(it.latitude, it.longitude) } }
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

// ---------------- ปักหมุด ----------------

/** onLocate = กดปุ่มตำแหน่งของฉัน (หน้าที่ใช้เป็นคนขอตำแหน่งและย้ายหมุด) */
@Composable
fun PinPicker(point: MapPoint?, onPick: (MapPoint) -> Unit, onLocate: () -> Unit, modifier: Modifier = Modifier, height: Dp = 240.dp) {
    MapFrame(point, if (point == null) 15.0 else 17.0, false, "แผนที่ เลื่อนให้หมุดตรงจุดที่ต้องการ", height, modifier, onLocate = onLocate, onPick = onPick)
}

// ---------------- ค้นหาสถานที่ ----------------

@Serializable
private data class FoundPlace(val name: String, val detail: String = "", val lat: Double, val lng: Double)

@Serializable
private data class FoundPlaces(val places: List<FoundPlace> = emptyList())

/** พิมพ์ชื่อ → เลือก → แผนที่ไปที่นั่น แล้วเลื่อนหมุดต่อเองได้ (ค้นผ่านเซิร์ฟเวอร์เรา ส่งไปแค่คำที่พิมพ์) */
@Composable
fun PlaceSearch(onPick: (MapPoint) -> Unit, modifier: Modifier = Modifier) {
    val c = K.colors
    val focus = LocalFocusManager.current
    var text by remember { mutableStateOf("") }
    var picked by remember { mutableStateOf("") }
    var found by remember { mutableStateOf<List<FoundPlace>?>(null) }
    var note by remember { mutableStateOf<String?>(null) }
    val query = text.trim()
    LaunchedEffect(query) {
        note = null
        if (query.length < 2 || query == picked) { found = null; return@LaunchedEffect }
        // รอให้หยุดพิมพ์ก่อนค่อยถาม (พิมพ์ต่อ = งานเดิมถูกยกเลิก)
        delay(450)
        if (found == null) note = "กำลังค้นหา…"
        try {
            val r = Api.post<FoundPlaces>("/places", mapOf("q" to query)).places
            found = r
            note = if (r.isEmpty()) "ไม่เจอชื่อนี้ ลองคำอื่น หรือเลื่อนแผนที่ปักหมุดเอง" else null
        } catch (e: CancellationException) { throw e } catch (e: Exception) { found = null; note = e.message }
    }
    fun pick(p: FoundPlace) {
        picked = p.name; text = p.name; found = null; note = null
        focus.clearFocus()
        onPick(MapPoint.of(p.lat, p.lng))
    }
    Column(modifier.fillMaxWidth()) {
        OutlinedTextField(
            value = text,
            onValueChange = { text = it.take(80) },
            modifier = Modifier.fillMaxWidth(),
            placeholder = { Text("ค้นหาสถานที่ เช่น หอพัก ตึก ซอย", style = KType.body, color = c.muted, maxLines = 1) },
            leadingIcon = { Icon(Icons.Filled.Search, null, tint = c.muted) },
            trailingIcon = if (text.isEmpty()) null else ({ IconButton(onClick = { text = ""; picked = "" }) { Icon(Icons.Filled.Close, "ล้างคำค้นหา", tint = c.muted) } }),
            singleLine = true,
            shape = RoundedCornerShape(12.dp),
            textStyle = KType.body,
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
            keyboardActions = KeyboardActions(onSearch = { found?.firstOrNull()?.let { pick(it) } ?: focus.clearFocus() }),
            colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = c.brand, unfocusedBorderColor = c.line, cursorColor = c.brand, focusedTextColor = c.ink, unfocusedTextColor = c.ink),
        )
        note?.let { Text(it, style = KType.footnote, color = c.muted, modifier = Modifier.padding(horizontal = 4.dp, vertical = 8.dp)) }
        val list = found
        if (!list.isNullOrEmpty()) Column(Modifier.padding(top = 6.dp).fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(c.fill)) {
            list.forEachIndexed { i, p ->
                if (i > 0) HorizontalDivider(color = c.line, thickness = 0.5.dp)
                Column(Modifier.fillMaxWidth().clickable { pick(p) }.padding(horizontal = 12.dp, vertical = 10.dp)) {
                    Text(p.name, style = KType.body, color = c.ink)
                    if (p.detail.isNotEmpty()) Text(p.detail, style = KType.footnote, color = c.muted, maxLines = 1)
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
                ).also { m -> m.start({ s -> shots.put(key, s.bitmap); shot = s.bitmap }) }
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
    height: Dp,
    modifier: Modifier,
    onHint: () -> Unit = {},
    onPick: (MapPoint) -> Unit = {},
    onLocate: () -> Unit,
    me: MapPoint? = null,
    over: @Composable BoxScope.() -> Unit = {},
) {
    val c = K.colors
    val ctx = LocalContext.current
    val hintNow by rememberUpdatedState(onHint)
    val pickNow by rememberUpdatedState(onPick)
    val holder = remember { MapHolder(ctx, point, zoom, pinned, c.brand.toArgb(), { hintNow() }, { pickNow(it) }) }
    // แผนที่ต้องหยุดวาดเมื่อแอปไม่ได้อยู่หน้าจอ และคืนหน่วยความจำเมื่อออกจากหน้า
    val owner = LocalLifecycleOwner.current
    DisposableEffect(owner) {
        val watch = LifecycleEventObserver { _, e -> holder.lifecycle(e) }
        owner.lifecycle.addObserver(watch)
        onDispose { owner.lifecycle.removeObserver(watch); holder.close() }
    }
    LaunchedEffect(point) { holder.show(point) }
    LaunchedEffect(me, holder.styled) { if (me != null) holder.showMe(me) }
    Box(modifier.fillMaxWidth().height(height).clip(RoundedCornerShape(14.dp)).background(c.fill).semantics { contentDescription = label }) {
        AndroidView({ holder.root }, Modifier.fillMaxSize())
        if (!pinned || !holder.styled) Pin(Modifier.align(Alignment.Center))
        Column(Modifier.align(Alignment.TopEnd).padding(10.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            val tool = Modifier.shadow(4.dp, RoundedCornerShape(12.dp)).background(c.surface)
            Box(tool) { MapButton(Icons.Outlined.MyLocation, "ไปตำแหน่งของฉัน", onLocate) }
            Column(tool) {
                MapButton(Icons.Filled.Add, "ซูมเข้า") { holder.zoom(1.0) }
                HorizontalDivider(Modifier.width(44.dp), color = c.line, thickness = 0.5.dp)
                MapButton(Icons.Filled.Remove, "ซูมออก") { holder.zoom(-1.0) }
            }
        }
        over()
        if (holder.failed) Box(Modifier.fillMaxSize().background(c.fill), contentAlignment = Alignment.Center) {
            Text("โหลดแผนที่ไม่ได้", style = KType.footnote, color = c.muted)
        }
    }
}

@Composable
private fun MapButton(icon: ImageVector, label: String, onClick: () -> Unit) {
    Box(Modifier.size(44.dp).clickable(onClick = onClick), contentAlignment = Alignment.Center) {
        Icon(icon, label, tint = K.colors.ink, modifier = Modifier.size(20.dp))
    }
}

/** หมุดรูปเดียวกับเว็บ ปลายหมุดอยู่ตรงจุดกลาง */
@Composable
private fun Pin(modifier: Modifier = Modifier) {
    val density = LocalDensity.current.density
    val color = K.colors.brand.toArgb()
    val image = remember(density, color) { pinBitmap(density, color).asImageBitmap() }
    Image(image, null, modifier.offset(y = (-20).dp).size(30.dp, 40.dp))
}

private fun pinBitmap(density: Float, color: Int): Bitmap {
    val b = Bitmap.createBitmap((30 * density).roundToInt(), (40 * density).roundToInt(), Bitmap.Config.ARGB_8888)
    val g = Canvas(b)
    g.scale(b.width / 24f, b.height / 32f)
    val path = Path().apply {
        moveTo(12f, 31f)
        cubicTo(12f, 31f, 22f, 19.7f, 22f, 12f)
        arcTo(RectF(2f, 2f, 22f, 22f), 0f, -180f)
        cubicTo(2f, 19.7f, 12f, 31f, 12f, 31f)
        close()
    }
    val p = Paint(Paint.ANTI_ALIAS_FLAG)
    p.color = color
    g.drawPath(path, p)
    p.style = Paint.Style.STROKE; p.strokeWidth = 1.5f; p.color = android.graphics.Color.WHITE
    g.drawPath(path, p)
    p.style = Paint.Style.FILL
    g.drawCircle(12f, 12f, 3.6f, p)
    return b
}

/** ถือ MapView ตัวจริง + วงจรชีวิต (MapView ต้องได้ onCreate … onDestroy ครบตามลำดับ) */
private class MapHolder(
    context: Context,
    private var point: MapPoint?,
    private val firstZoom: Double,
    private val pinned: Boolean,
    private val pinColor: Int,
    onHint: () -> Unit,
    private val onPick: (MapPoint) -> Unit,
) {
    var styled by mutableStateOf(false)
        private set
    var failed by mutableStateOf(false)
        private set
    private var map: MapLibreMap? = null
    private var source: GeoJsonSource? = null
    private var byHand = false
    private var at = Lifecycle.State.INITIALIZED
    private val view: MapView
    val root: FrameLayout

    init {
        MapLibre.getInstance(context)
        val p = point ?: MapStyle.KMUTNB
        val edge = (8 * context.resources.displayMetrics.density).roundToInt()
        view = MapView(
            context,
            MapLibreMapOptions.createFromAttributes(context)
                // วาดเป็นส่วนหนึ่งของหน้า เลื่อนตามรายการและตัดมุมมนได้
                .textureMode(true)
                .camera(CameraPosition.Builder().target(LatLng(p.lat, p.lng)).zoom(firstZoom).build())
                // ไม่หมุน ไม่เอียง · ชื่อเจ้าของข้อมูลแผนที่ต้องแสดงไว้ (ปุ่ม i)
                .rotateGesturesEnabled(false).tiltGesturesEnabled(false).compassEnabled(false).logoEnabled(false)
                .attributionGravity(Gravity.BOTTOM or Gravity.START).attributionMargins(intArrayOf(edge, 0, 0, edge)),
        )
        root = TouchFrame(context, pinned, onHint) { on -> map?.uiSettings?.isScrollGesturesEnabled = on }.apply { addView(view) }
        view.addOnDidFailLoadingMapListener { if (!styled) failed = true }
        view.onCreate(null)
        at = Lifecycle.State.CREATED
        view.getMapAsync { m ->
            map = m
            // จุดเปลี่ยนไประหว่างรอแผนที่เปิด
            point?.takeIf { it != p }?.let { m.moveCamera(CameraUpdateFactory.newLatLngZoom(LatLng(it.lat, it.lng), 17.0)) }
            if (pinned) m.uiSettings.isScrollGesturesEnabled = false
            m.addOnCameraMoveStartedListener { why -> byHand = why == MapLibreMap.OnCameraMoveStartedListener.REASON_API_GESTURE }
            m.addOnCameraIdleListener {
                if (pinned || !byHand) return@addOnCameraIdleListener
                byHand = false
                val t = m.cameraPosition.target ?: return@addOnCameraIdleListener
                val now = MapPoint.of(t.latitude, t.longitude)
                if (now != point) { point = now; onPick(now) }
            }
            m.setStyle(Style.Builder().fromUri(MapStyle.URL)) { s ->
                val spot = point
                if (pinned && spot != null) {
                    s.addImage(PIN, pinBitmap(view.resources.displayMetrics.density, pinColor))
                    val src = GeoJsonSource(PIN, Point.fromLngLat(spot.lng, spot.lat))
                    s.addSource(src)
                    s.addLayer(
                        SymbolLayer(PIN, PIN).withProperties(
                            PropertyFactory.iconImage(PIN), PropertyFactory.iconAnchor(Property.ICON_ANCHOR_BOTTOM),
                            PropertyFactory.iconAllowOverlap(true), PropertyFactory.iconIgnorePlacement(true),
                        ),
                    )
                    source = src
                }
                styled = true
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
        source?.setGeoJson(Point.fromLngLat(p.lng, p.lat))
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

    private companion object { const val PIN = "ktn-pin"; const val ME = "ktn-me" }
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
