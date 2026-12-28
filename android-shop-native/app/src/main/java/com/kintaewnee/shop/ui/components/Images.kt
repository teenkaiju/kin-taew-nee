package com.kintaewnee.shop.ui.components

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.util.LruCache
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.detectTransformGestures
import androidx.compose.foundation.gestures.rememberTransformableState
import androidx.compose.foundation.gestures.transformable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.BrokenImage
import androidx.compose.material.icons.filled.Restaurant
import androidx.compose.material.icons.filled.ZoomIn
import androidx.compose.material.icons.filled.ZoomOut
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import coil.compose.AsyncImage
import com.kintaewnee.shop.App
import com.kintaewnee.shop.api.Api
import com.kintaewnee.shop.auth.quiet
import com.kintaewnee.shop.launchApp
import com.kintaewnee.shop.store.ImageEncoder
import com.kintaewnee.shop.store.Toast
import com.kintaewnee.shop.ui.imageUrl
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import kotlin.math.max
import kotlin.math.roundToInt
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** รูปสาธารณะจาก API (รูปร้าน รูปเมนู) · Coil จำรูปและย่อให้พอดีช่องเอง */
@Composable
fun RemoteImage(path: String?, modifier: Modifier = Modifier, icon: ImageVector = Icons.Filled.Restaurant) =
    Box(modifier.background(K.colors.fill), Alignment.Center) {
        val url = imageUrl(path)
        Ic(icon, 22.dp, K.colors.muted.copy(alpha = 0.7f))
        if (url != null) AsyncImage(url, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
    }

/** รูปที่ต้องล็อกอินก่อนถึงดูได้ (จำในหน่วยความจำ ~24 MB) */
private object AuthImages {
    val cache = object : LruCache<String, ImageBitmap>(24 * 1024 * 1024) {
        override fun sizeOf(key: String, value: ImageBitmap) = value.width * value.height * 4
    }

    suspend fun load(path: String, maxSide: Int): ImageBitmap? {
        val key = "$path@$maxSide"
        cache.get(key)?.let { return it }
        val bytes = quiet { Api.raw(path) } ?: return null
        val bmp = withContext(Dispatchers.Default) {
            val o = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size, o)
            var sample = 1
            while (max(o.outWidth, o.outHeight) / (sample * 2) >= maxSide) sample *= 2
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size, BitmapFactory.Options().apply { inSampleSize = sample })?.asImageBitmap()
        } ?: return null
        cache.put(key, bmp)
        return bmp
    }
}

/** สลิป รูปในแชท QR ถุงเงิน · path นับจากหลัง /api · fit = เห็นทั้งรูป */
@Composable
fun AuthImage(path: String, modifier: Modifier = Modifier, fit: Boolean = false, label: String? = null) {
    val side = if (fit) 1600 else 480
    var image by remember(path) { mutableStateOf(AuthImages.cache.get("$path@$side")) }
    var failed by remember(path) { mutableStateOf(false) }
    LaunchedEffect(path) {
        if (image == null) {
            image = AuthImages.load(path, side)
            failed = image == null
        }
    }
    val img = image
    if (img != null) Image(img, label, modifier, contentScale = if (fit) ContentScale.Fit else ContentScale.Crop)
    else Box(modifier.background(K.colors.fill), Alignment.Center) { if (failed) Ic(Icons.Filled.BrokenImage, 24.dp) else Spin(22.dp) }
}

/** รูปในแชท: เห็นเต็มรูปทั้งแนวตั้งและแนวนอน ไม่เกิน 220×300 · แตะเพื่อดูเต็มจอ */
@Composable
fun ChatThumb(path: String, label: String, onOpen: () -> Unit) {
    var image by remember(path) { mutableStateOf(AuthImages.cache.get("$path@640")) }
    var failed by remember(path) { mutableStateOf(false) }
    LaunchedEffect(path) {
        if (image == null) {
            image = AuthImages.load(path, 640)
            failed = image == null
        }
    }
    val img = image
    val k = if (img == null) 1f else minOf(220f / img.width, 300f / img.height)
    Box((if (img == null) Modifier.size(200.dp) else Modifier.size((img.width * k).dp, (img.height * k).dp)).tap(onClick = onOpen).clip(RoundedCornerShape(16.dp)).background(K.colors.fill), Alignment.Center) {
        if (img != null) Image(img, label, Modifier.fillMaxSize(), contentScale = ContentScale.Fit)
        else if (failed) Ic(Icons.Filled.BrokenImage, 24.dp) else Spin(22.dp)
    }
}

/** จีบเพื่อซูม แตะสองครั้งเพื่อซูม 2 เท่า */
@Composable
fun ZoomImage(path: String, modifier: Modifier = Modifier) {
    var zoom by remember { mutableFloatStateOf(1f) }
    var pan by remember { mutableStateOf(Offset.Zero) }
    val state = rememberTransformableState { z, p, _ ->
        zoom = (zoom * z).coerceIn(1f, 5f)
        pan = if (zoom == 1f) Offset.Zero else pan + p
    }
    Box(
        modifier.clipToBounds().transformable(state, canPan = { zoom > 1f })
            .pointerInput(Unit) { detectTapGestures(onDoubleTap = { zoom = if (zoom > 1f) 1f else 2f; pan = Offset.Zero }) },
        Alignment.Center,
    ) {
        AuthImage(path, Modifier.fillMaxWidth().heightIn(min = 320.dp).graphicsLayer { scaleX = zoom; scaleY = zoom; translationX = pan.x; translationY = pan.y }, fit = true, label = "รูป")
    }
}

// ---------- เลือกรูป ----------

/** เปิดคลังรูปของเครื่อง (ไม่ต้องขอสิทธิ์) */
@Composable
fun rememberPhotoPicker(onPick: (Uri) -> Unit): () -> Unit {
    val pick by rememberUpdatedState(onPick)
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri -> if (uri != null) pick(uri) }
    return { launcher.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) }
}

/** เลือกรูปแล้วปรับกรอบก่อนส่ง · ratio = กว้าง ÷ สูง */
@Composable
fun rememberCropPicker(ratio: Float, title: String, onDone: suspend (Bitmap) -> Unit): () -> Unit {
    var image by remember { mutableStateOf<Bitmap?>(null) }
    val open = rememberPhotoPicker { uri ->
        launchApp(onError = { Toast.show("เปิดรูปนี้ไม่ได้ ลองรูปอื่น") }) { image = ImageEncoder.load(App.context, uri, 2400) }
    }
    image?.let { CropDialog(it, ratio, title, onClose = { image = null }, onDone) }
    return open
}

/** ปรับกรอบรูป (รูปร้าน 16:9 · เมนู 1:1 · แบนเนอร์ 3:1): ลากเพื่อเลื่อน จีบนิ้วเพื่อซูม */
@Composable
private fun CropDialog(image: Bitmap, ratio: Float, title: String, onClose: () -> Unit, onDone: suspend (Bitmap) -> Unit) {
    var busy by remember { mutableStateOf(false) }
    var zoom by remember { mutableFloatStateOf(1f) }
    var pan by remember { mutableStateOf(Offset.Zero) }
    Dialog({ if (!busy) onClose() }, DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false)) {
        Column(Modifier.fillMaxSize().background(K.colors.bgSoft)) {
            TopBar(title, onBack = { if (!busy) onClose() })
            Column(Modifier.weight(1f).padding(16.dp).navigationBarsPadding(), Arrangement.spacedBy(16.dp), Alignment.CenterHorizontally) {
                BoxWithConstraints(Modifier.weight(1f).fillMaxWidth(), Alignment.Center) {
                    val density = LocalDensity.current
                    val fw = with(density) { minOf(maxWidth, maxHeight * ratio).toPx() }
                    val fh = fw / ratio
                    val fit = max(fw / image.width, fh / image.height)
                    fun clamp(o: Offset, z: Float): Offset {
                        val mx = max(0f, (image.width * fit * z - fw) / 2)
                        val my = max(0f, (image.height * fit * z - fh) / 2)
                        return Offset(o.x.coerceIn(-mx, mx), o.y.coerceIn(-my, my))
                    }
                    pan = clamp(pan, zoom)
                    Column(Modifier.fillMaxSize(), Arrangement.spacedBy(16.dp, Alignment.CenterVertically), Alignment.CenterHorizontally) {
                        Box(
                            with(density) { Modifier.requiredSize(fw.toDp(), fh.toDp()) }.clip(RoundedCornerShape(12.dp)).background(Color.Black)
                                .pointerInput(image) {
                                    detectTransformGestures { _, p, z, _ ->
                                        zoom = (zoom * z).coerceIn(1f, 4f)
                                        pan = clamp(pan + p, zoom)
                                    }
                                }.semantics { contentDescription = "กรอบรูป" },
                            Alignment.Center,
                        ) {
                            Image(
                                remember(image) { image.asImageBitmap() }, null,
                                with(density) { Modifier.requiredSize((image.width * fit).toDp(), (image.height * fit).toDp()) }
                                    .graphicsLayer { scaleX = zoom; scaleY = zoom; translationX = pan.x; translationY = pan.y },
                                contentScale = ContentScale.FillBounds,
                            )
                        }
                        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(10.dp), Alignment.CenterVertically) {
                            Ic(Icons.Filled.ZoomOut)
                            Slider(
                                zoom, { zoom = it; pan = clamp(pan, it) }, Modifier.weight(1f).semantics { contentDescription = "ซูมรูป" }, valueRange = 1f..4f,
                                colors = SliderDefaults.colors(thumbColor = K.colors.brand, activeTrackColor = K.colors.brand),
                            )
                            Ic(Icons.Filled.ZoomIn)
                        }
                        Hint("ลากเพื่อเลื่อนรูป จีบนิ้วเพื่อซูม")
                        PrimaryButton(if (busy) "กำลังส่ง…" else "ใช้รูปนี้", enabled = !busy) {
                            busy = true
                            launchApp(onError = { busy = false; Toast.show(it) }) {
                                onDone(crop(image, ratio, fit * zoom, pan, fw, fh))
                                onClose()
                            }
                        }
                    }
                }
            }
        }
    }
}

/** ตัดส่วนที่อยู่ในกรอบ ออกมากว้างไม่เกิน 1400 px */
private suspend fun crop(src: Bitmap, ratio: Float, k: Float, pan: Offset, fw: Float, fh: Float): Bitmap = withContext(Dispatchers.Default) {
    val outW = 1400
    val outH = (outW / ratio).roundToInt()
    val s = outW / fw
    val w = src.width * k * s
    val h = src.height * k * s
    val left = (outW - w) / 2 + pan.x * s
    val top = (outH - h) / 2 + pan.y * s
    Bitmap.createBitmap(outW, outH, Bitmap.Config.ARGB_8888).also {
        val c = android.graphics.Canvas(it)
        c.drawColor(android.graphics.Color.WHITE)
        c.drawBitmap(src, null, android.graphics.RectF(left, top, left + w, top + h), android.graphics.Paint(android.graphics.Paint.FILTER_BITMAP_FLAG))
    }
}
