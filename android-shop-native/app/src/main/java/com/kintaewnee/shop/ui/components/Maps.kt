package com.kintaewnee.shop.ui.components

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.kintaewnee.shop.App
import com.kintaewnee.shop.Config
import com.kintaewnee.shop.api.km
import com.kintaewnee.shop.store.Feedback
import com.kintaewnee.shop.store.rememberLocationRequester
import com.kintaewnee.shop.ui.tap
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.ln
import kotlin.math.sin
import org.maplibre.android.annotations.IconFactory
import org.maplibre.android.annotations.MarkerOptions
import org.maplibre.android.annotations.PolygonOptions
import org.maplibre.android.camera.CameraUpdateFactory
import org.maplibre.android.geometry.LatLng
import org.maplibre.android.maps.MapLibreMap
import org.maplibre.android.maps.MapLibreMapOptions
import org.maplibre.android.maps.MapView
import org.maplibre.android.maps.Style

data class Coord(val lat: Double, val lng: Double) {
    companion object {
        /** หลัง มจพ (จุดเริ่มต้นเมื่อยังไม่ปักหมุด) */
        val start = Coord(13.8196, 100.5145)
    }
}

private const val STYLE = "https://tiles.openfreemap.org/styles/liberty"
private const val BRAND = 0xFFC2410C.toInt()

/** แผนที่ OpenFreeMap (ชุดเดียวกับเว็บ) · หมุด 1 จุด + วงระยะส่ง (ระยะตรง = ระยะถนน ÷ 1.3 เท่าเว็บ) */
@Suppress("DEPRECATION")
@Composable
private fun MapBox(
    pin: Coord?, center: Coord, radiiKm: List<Double>, height: Dp, label: String, live: Boolean, onTap: ((Coord) -> Unit)?,
    modifier: Modifier = Modifier.fillMaxWidth().height(height).clip(RoundedCornerShape(14.dp)), shop: Coord? = null, bottom: Dp = 0.dp, route: Boolean = false,
) {
    val context = LocalContext.current
    val tap by rememberUpdatedState(onTap)
    var map by remember { mutableStateOf<MapLibreMap?>(null) }
    val view = remember {
        // TextureView: แผนที่เลื่อนไปกับหน้าและโดนตัดมุมได้
        MapView(context, MapLibreMapOptions.createFromAttributes(context).textureMode(true).compassEnabled(false).rotateGesturesEnabled(false).tiltGesturesEnabled(false)).apply {
            onCreate(null)
            getMapAsync { m ->
                m.setStyle(Style.Builder().fromUri(STYLE))
                m.addOnMapClickListener { p ->
                    tap?.invoke(Coord(p.latitude, p.longitude))
                    tap != null
                }
                map = m
            }
        }
    }
    val owner = LocalLifecycleOwner.current
    DisposableEffect(owner) {
        var started = false
        var resumed = false
        val o = LifecycleEventObserver { _, e ->
            when (e) {
                Lifecycle.Event.ON_START -> { view.onStart(); started = true }
                Lifecycle.Event.ON_RESUME -> { view.onResume(); resumed = true }
                Lifecycle.Event.ON_PAUSE -> { view.onPause(); resumed = false }
                Lifecycle.Event.ON_STOP -> { view.onStop(); started = false }
                else -> Unit
            }
        }
        owner.lifecycle.addObserver(o)
        onDispose {
            owner.lifecycle.removeObserver(o)
            if (resumed) view.onPause()
            if (started) view.onStop()
            view.onDestroy()
        }
    }
    // แผนที่เส้นทาง: ปรับให้เห็นทั้งร้านและจุดส่ง
    var size by remember { mutableStateOf(IntSize.Zero) }
    val density = LocalDensity.current.density
    LaunchedEffect(map, pin, shop, radiiKm) {
        val m = map ?: return@LaunchedEffect
        m.clear()
        if (pin != null) {
            radiiKm.forEach { km ->
                m.addPolygon(PolygonOptions().addAll(circle(pin, km * 1000 / 1.3)).fillColor(BRAND).strokeColor(BRAND).alpha(0.1f))
            }
            m.addMarker(MarkerOptions().position(LatLng(pin.lat, pin.lng)).icon(IconFactory.getInstance(context).fromBitmap(if (route) spotBitmap else pinBitmap)))
        }
        if (shop != null) m.addMarker(MarkerOptions().position(LatLng(shop.lat, shop.lng)).icon(IconFactory.getInstance(context).fromBitmap(pinBitmap)))
    }
    LaunchedEffect(map, center, radiiKm, size) {
        val m = map ?: return@LaunchedEffect
        if (route && pin != null) {
            val w = size.width / density
            val h = size.height / density - bottom.value
            if (w < 60 || h < 60) return@LaunchedEffect
            m.setPadding(0, 0, 0, (bottom.value * density).toInt())
            val to = shop ?: pin
            val mid = LatLng((pin.lat + to.lat) / 2, (pin.lng + to.lng) / 2)
            val k = cos(mid.latitude * PI / 180)
            val perDp = maxOf(kotlin.math.abs(pin.lng - to.lng) * 111320 * k / w, kotlin.math.abs(pin.lat - to.lat) * 111320 / h) * 1.7
            val zoom = ln(156543.03 / 2 * k / maxOf(perDp, 0.8)) / ln(2.0)
            m.moveCamera(CameraUpdateFactory.newLatLngZoom(mid, zoom.coerceIn(9.0, 17.0)))
            return@LaunchedEffect
        }
        // กว้างพอเห็นวงใหญ่สุด (อย่างน้อย 700 ม.)
        val meters = maxOf(700.0, (radiiKm.maxOrNull() ?: 0.0) * 1000 / 1.3 * 2.4)
        val px = height.value.toDouble()
        val zoom = ln(156543.03 / 2 * cos(center.lat * PI / 180) * px / meters) / ln(2.0)
        m.moveCamera(CameraUpdateFactory.newLatLngZoom(LatLng(center.lat, center.lng), zoom.coerceIn(9.0, 17.0)))
    }
    AndroidView({
        view.apply {
            // แผนที่อยู่ในหน้าเลื่อน: ลากบนแผนที่ = เลื่อนแผนที่ ไม่ใช่เลื่อนหน้า
            setOnTouchListener { v, e ->
                if (e.actionMasked == android.view.MotionEvent.ACTION_DOWN && live) v.parent?.requestDisallowInterceptTouchEvent(true)
                false
            }
        }
    }, modifier.onSizeChanged { size = it }.semantics { contentDescription = label })
}

private fun circle(c: Coord, meters: Double): List<LatLng> = (0..72).map {
    val a = it / 72.0 * 2 * PI
    LatLng(c.lat + meters * cos(a) / 111320.0, c.lng + meters * sin(a) / (111320.0 * cos(c.lat * PI / 180)))
}

/** หมุดส้มอิฐวาดเอง (ครึ่งล่างโปร่งใส ปลายหมุดจึงอยู่ตรงจุด) */
private val pinBitmap: Bitmap by lazy { drawPin(BRAND) }
private val spotBitmap: Bitmap by lazy { drawPin(0xFF111111.toInt()) }

private fun drawPin(ink: Int): Bitmap {
    val d = App.context.resources.displayMetrics.density
    val r = 11 * d
    return Bitmap.createBitmap((r * 2 + 4 * d).toInt(), (64 * d).toInt(), Bitmap.Config.ARGB_8888).also {
        val c = Canvas(it)
        val x = it.width / 2f
        val tip = it.height / 2f
        val y = tip - 18 * d
        val p = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = ink }
        val path = android.graphics.Path().apply {
            moveTo(x - r * 0.75f, y + r * 0.65f)
            lineTo(x, tip)
            lineTo(x + r * 0.75f, y + r * 0.65f)
            close()
        }
        c.drawPath(path, p)
        c.drawCircle(x, y, r, p)
        p.color = android.graphics.Color.WHITE
        c.drawCircle(x, y, r * 0.42f, p)
    }
}

/** ปักหมุดร้าน: แตะแผนที่เพื่อวาง หรือใช้ตำแหน่งปัจจุบัน · วงกลม = ระยะส่ง */
@Composable
fun PinMap(value: Coord?, onChange: (Coord) -> Unit, radiiKm: List<Double> = emptyList(), height: Dp = 260.dp) {
    var center by remember { mutableStateOf(value ?: Coord.start) }
    val location = rememberLocationRequester { lat, lng ->
        val c = Coord(lat, lng)
        onChange(c)
        center = c
    }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        MapBox(value, center, radiiKm, height, "แผนที่ร้าน แตะเพื่อปักหมุด", live = true, onTap = {
            Feedback.tap()
            onChange(it)
        })
        Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
            Hint(if (value == null) "แตะแผนที่เพื่อปักหมุดร้าน" else "แตะที่ใหม่เพื่อย้ายหมุด", Modifier.weight(1f))
            TextBtn(if (location.busy) "กำลังหา…" else "ใช้ตำแหน่งปัจจุบัน", enabled = !location.busy) { location.request() }
        }
        if (location.denied) Hint("เปิดสิทธิ์ตำแหน่งได้ในการตั้งค่าของเครื่อง หรือแตะแผนที่เพื่อปักหมุดเอง")
    }
}

/** แผนที่ร้านกับจุดส่ง (ดูอย่างเดียว ไม่มีตำแหน่งคนส่ง) · bottom = กันที่ด้านล่างให้การ์ดลอย */
@Composable
fun RouteMap(shop: Coord?, spot: Coord, modifier: Modifier, bottom: Dp = 0.dp) =
    MapBox(spot, spot, emptyList(), 0.dp, "แผนที่ร้านและจุดส่ง", live = true, onTap = null, modifier = modifier, shop = shop, bottom = bottom, route = true)

/** แผนที่จุดส่ง (ดูอย่างเดียว) */
@Composable
fun SpotMap(point: Coord) = MapBox(point, point, emptyList(), 200.dp, "แผนที่จุดส่ง", live = false, onTap = null)
