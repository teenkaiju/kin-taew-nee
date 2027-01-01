package com.kintaewnee.customer.ui.screens

import android.app.Activity
import android.graphics.Bitmap
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.draganddrop.dragAndDropTarget
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AttachFile
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.outlined.AccessTime
import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material.icons.outlined.Download
import androidx.compose.material.icons.outlined.Place
import androidx.compose.material.icons.outlined.Restaurant
import androidx.compose.material.icons.outlined.ShoppingBag
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draganddrop.DragAndDropEvent
import androidx.compose.ui.draganddrop.DragAndDropTarget
import androidx.compose.ui.draganddrop.mimeTypes
import androidx.compose.ui.draganddrop.toAndroidDragEvent
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.kintaewnee.customer.api.Api
import com.kintaewnee.customer.api.OrderDetail
import com.kintaewnee.customer.store.SlipAsked
import com.kintaewnee.customer.store.Sounds
import com.kintaewnee.customer.ui.Labels
import com.kintaewnee.customer.ui.baht
import com.kintaewnee.customer.ui.components.ChipTone
import com.kintaewnee.customer.ui.components.ErrorBanner
import com.kintaewnee.customer.ui.components.GAP
import com.kintaewnee.customer.ui.components.Hair
import com.kintaewnee.customer.ui.components.Kind
import com.kintaewnee.customer.ui.components.LocalScreen
import com.kintaewnee.customer.ui.components.Loading
import com.kintaewnee.customer.ui.components.Mark
import com.kintaewnee.customer.ui.components.NoteBox
import com.kintaewnee.customer.ui.components.T
import com.kintaewnee.customer.ui.components.Tone
import com.kintaewnee.customer.ui.components.TwoPinMap
import com.kintaewnee.customer.ui.components.W5
import com.kintaewnee.customer.ui.components.W6
import com.kintaewnee.customer.ui.components.W7
import com.kintaewnee.customer.ui.components.WideButton
import com.kintaewnee.customer.ui.components.b
import com.kintaewnee.customer.ui.components.box
import com.kintaewnee.customer.ui.components.hair
import com.kintaewnee.customer.ui.components.panel
import com.kintaewnee.customer.ui.components.rememberPress
import com.kintaewnee.customer.ui.nowSec
import com.kintaewnee.customer.ui.theme.K
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.util.Locale

/**
 * จ่ายเงินบนจอกว้าง (แบบ C2-Pay): QR | ขั้นตอนและช่องแนบสลิป | ออเดอร์นี้
 * แนบสลิปจากมือถือที่ล็อกอินบัญชีเดียวกันก็ได้ จอนี้อัปเดตเองทุก 6 วินาที · คู่กับ ios/KinTaewNee/Views/WidePay.swift
 */
@Composable
fun WidePay(d: OrderDetail, reload: () -> Unit) {
    val screen = LocalScreen.current
    val shopPay = d.order.payMethod == "payshop"
    if (screen.roomy) Row(Modifier.fillMaxSize(), Arrangement.spacedBy(GAP)) {
        if (shopPay) ShopPay(d, reload, Modifier.weight(1f).fillMaxHeight()) else {
            QRPanel(d, reload, Modifier.width(420.dp).fillMaxHeight())
            SlipPanel(d, reload, Modifier.weight(1f).fillMaxHeight())
        }
        Summary(d, true, Modifier.width(296.dp).fillMaxHeight())
    } else Column(Modifier.fillMaxSize(), Arrangement.spacedBy(GAP)) {
        Row(Modifier.fillMaxWidth().height(620.dp), Arrangement.spacedBy(GAP)) {
            if (shopPay) ShopPay(d, reload, Modifier.weight(1f).fillMaxHeight()) else {
                QRPanel(d, reload, Modifier.weight(1f).fillMaxHeight())
                SlipPanel(d, reload, Modifier.weight(1f).fillMaxHeight())
            }
        }
        Summary(d, false, Modifier.fillMaxWidth().weight(1f))
    }
}

@Composable
private fun ShopPay(d: OrderDetail, reload: () -> Unit, modifier: Modifier) {
    val scope = rememberCoroutineScope()
    val paid = rememberPress()
    var error by remember { mutableStateOf<String?>(null) }
    Column(modifier.panel().verticalScroll(rememberScrollState()).padding(22.dp), Arrangement.spacedBy(12.dp), Alignment.CenterHorizontally) {
        Box(Modifier.widthIn(max = 520.dp)) {
            PayShopBlock(d, paid) {
                scope.launch { try { paid.run { Api.postUnit("/orders/${d.order.id}/paid-at-shop") }; error = null; reload() } catch (e: Exception) { error = e.message } }
            }
        }
        ErrorBanner(error)
    }
}

/** เวลาที่เหลือ เดินทุกวินาที */
@Composable
private fun rememberLeft(until: Long): Long {
    var left by remember(until) { mutableLongStateOf(until - nowSec()) }
    LaunchedEffect(until) { while (left > 0) { delay(1000); left = until - nowSec() } }
    return left
}

/** นับถอยหลัง QR ที่หัวหน้า */
@Composable
fun QRClock(until: Long) {
    val left = rememberLeft(until)
    Mark(if (left > 0) "QR ใช้ได้อีก %02d:%02d".format(Locale.US, left / 60, left % 60) else "QR หมดอายุแล้ว", ChipTone.Brand, 14, Icons.Outlined.AccessTime, bad = left <= 0)
}

@Composable
private fun QRPanel(d: OrderDetail, reload: () -> Unit, modifier: Modifier) {
    val c = K.colors
    val o = d.order
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val clip = LocalClipboardManager.current
    val live = rememberLeft(o.qrExpiresAt ?: 0) > 0 && o.status == "pending_payment"
    var qr by remember(o.id) { mutableStateOf<Bitmap?>(null) }
    var saved by remember { mutableStateOf<Boolean?>(null) }
    var copied by remember { mutableStateOf(false) }
    LaunchedEffect(o.id, live) { if (live && qr == null) qr = runCatching { svgBitmap(Api.raw("/orders/${o.id}/qr.svg")) }.getOrNull() }
    LaunchedEffect(copied) { if (copied) { delay(1500); copied = false } }
    BoxWithConstraints(modifier.panel()) {
        val side = minOf(300.dp, maxWidth - 76.dp, maxHeight - 330.dp).coerceAtLeast(160.dp)
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).heightIn(min = maxHeight).padding(22.dp), Arrangement.spacedBy(16.dp, Alignment.CenterVertically), Alignment.CenterHorizontally) {
            Column(Modifier.semantics(mergeDescendants = true) {}, horizontalAlignment = Alignment.CenterHorizontally) {
                T("ยอดที่ต้องโอน", b(14), c.muted)
                T(baht(o.total), b(40, W7), lines = 1)
            }
            if (live) Box(Modifier.box(Color.White, 20.dp, hair).padding(14.dp).size(side), Alignment.Center) {
                val image = qr
                if (image != null) Image(image.asImageBitmap(), "QR พร้อมเพย์ ยอด ${baht(o.total)}", Modifier.fillMaxSize()) else Loading()
            } else {
                NoteBox("QR หมดอายุแล้ว ถ้าโอนไปแล้วแนบสลิปได้เลย ระบบดูจากเวลาโอนบนสลิป", Tone.Warn)
                NewQrButton(d) { reload() }
            }
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                T(d.shop.promptpayName ?: d.shop.name, b(17, W7), align = TextAlign.Center)
                T(listOfNotNull(d.shop.name.takeIf { d.shop.promptpayName != null }, d.promptpayHint?.let { "พร้อมเพย์ลงท้าย ${it.takeLast(4)}" }).joinToString(" "), b(14), c.muted, align = TextAlign.Center)
            }
            if (live) Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                qr?.let { image ->
                    WideButton(if (saved == true) "บันทึกแล้ว" else "บันทึก QR", Modifier.weight(1f), Kind.Soft, 46.dp, 15, icon = if (saved == true) Icons.Filled.Check else Icons.Outlined.Download) {
                        scope.launch { saved = saveToGallery(ctx, image, "qr-${o.code}") }
                    }
                }
                WideButton(if (copied) "คัดลอกแล้ว" else "คัดลอกยอด", Modifier.weight(1f), Kind.Soft, 46.dp, 15, icon = if (copied) Icons.Filled.Check else Icons.Outlined.ContentCopy) {
                    clip.setText(AnnotatedString(String.format(Locale.US, if (o.total % 100 == 0) "%.0f" else "%.2f", o.total / 100.0)))
                    copied = true
                }
            }
            if (saved == false) T("บันทึกรูป QR ไม่สำเร็จ แคปหน้าจอแทนได้", b(13), c.muted, align = TextAlign.Center)
        }
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun SlipPanel(d: OrderDetail, reload: () -> Unit, modifier: Modifier) {
    val c = K.colors
    val ctx = LocalContext.current
    val haptic = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf<String?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var over by remember { mutableStateOf(false) }

    fun send(uri: Uri, done: () -> Unit = {}) {
        if (busy != null) return done()
        error = null
        busy = "กำลังอ่านสลิป…"
        scope.launch {
            try {
                sendSlip(ctx, uri, d.order.id) { busy = "กำลังส่งสลิป…" }
                haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                reload()
            } catch (e: Exception) {
                error = e.message ?: "ส่งสลิปไม่สำเร็จ"
                if (e !is java.util.concurrent.CancellationException) Sounds.play(Sounds.Name.Error)
            }
            busy = null
            done()
        }
    }
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri: Uri? -> if (uri != null) send(uri) }
    val pick = { picker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) }
    SlipAsked(d.order.id, pick)
    val drop by rememberUpdatedState<(Uri, () -> Unit) -> Unit> { uri, done -> send(uri, done) }
    val target = remember {
        object : DragAndDropTarget {
            override fun onEntered(event: DragAndDropEvent) { over = true }
            override fun onExited(event: DragAndDropEvent) { over = false }
            override fun onEnded(event: DragAndDropEvent) { over = false }
            override fun onDrop(event: DragAndDropEvent): Boolean {
                over = false
                val e = event.toAndroidDragEvent()
                val uri = e.clipData?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.uri ?: return false
                // รูปจากแอปอื่น: ขออ่านชั่วคราว คืนสิทธิ์เมื่อส่งเสร็จ
                val permit = (ctx as? Activity)?.requestDragAndDropPermissions(e)
                drop(uri) { permit?.release() }
                return true
            }
        }
    }
    Column(modifier.panel().padding(22.dp), Arrangement.spacedBy(18.dp)) {
        Step(1, "สแกนจอนี้ด้วยมือถือ", "เปิดแอปธนาคารแล้วส่อง QR ได้เลย")
        Step(2, "เช็กชื่อและยอด แล้วโอน", listOfNotNull(d.shop.promptpayName, baht(d.order.total)).joinToString(" "))
        Step(3, "แนบสลิป", "ที่จอนี้ หรือจากกินแถวนี้ในมือถือ บัญชีเดียวกัน")
        val line = c.brand
        Column(
            Modifier.fillMaxWidth().weight(1f).heightIn(min = 120.dp).clip(RoundedCornerShape(20.dp)).background(if (over) c.brandTint else if (c.dark) Color(0xFF2A1C15) else Color(0xFFFFF7F2))
                .drawBehind { drawRoundRect(line, cornerRadius = CornerRadius(20.dp.toPx()), style = Stroke(2.dp.toPx() * 2, pathEffect = PathEffect.dashPathEffect(floatArrayOf(7.dp.toPx(), 6.dp.toPx())))) }
                .dragAndDropTarget({ e -> e.mimeTypes().any { it.startsWith("image/") } }, target)
                .clickable(busy == null) { pick() }
                .semantics { contentDescription = "แนบสลิป" },
            Arrangement.spacedBy(6.dp, Alignment.CenterVertically), Alignment.CenterHorizontally,
        ) {
            if (busy != null) CircularProgressIndicator(Modifier.size(34.dp), color = c.brand, strokeWidth = 3.dp)
            else Icon(Icons.Filled.AttachFile, null, tint = c.brand, modifier = Modifier.size(32.dp))
            T(busy ?: "แตะเพื่อแนบสลิป", b(17, W7), align = TextAlign.Center)
            if (busy == null) T("หรือลากรูปสลิปมาวางที่นี่", b(14), c.muted, align = TextAlign.Center)
        }
        ErrorBanner(error)
        T("แนบแล้วแอปตรวจยอดให้ และส่งออเดอร์ให้ร้านทันที", b(13), c.muted, Modifier.fillMaxWidth(), align = TextAlign.Center)
    }
}

@Composable
private fun Step(n: Int, title: String, sub: String) {
    val c = K.colors
    Row(Modifier.semantics(mergeDescendants = true) {}, Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
        Box(Modifier.size(34.dp).clip(CircleShape).background(c.ink), Alignment.Center) { T("$n", b(16, W7), c.onInk) }
        Column(Modifier.weight(1f)) { T(title, b(17, W7)); T(sub, b(14), c.muted) }
    }
}

@Composable
private fun Summary(d: OrderDetail, map: Boolean, modifier: Modifier) {
    val c = K.colors
    val o = d.order
    Column(modifier.panel().verticalScroll(rememberScrollState()).padding(16.dp), Arrangement.spacedBy(10.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            T("ออเดอร์นี้", b(17, W7), modifier = Modifier.weight(1f))
            Mark(Labels.method(o.method), ChipTone.Brand)
        }
        OrderLines(d, prices = false)
        Hair()
        if (map) TwoPinMap(d.shopPoint, d.homePoint, Modifier.fillMaxWidth().height(220.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(if (o.method == "delivery") Icons.Outlined.Place else if (o.method == "dinein") Icons.Outlined.Restaurant else Icons.Outlined.ShoppingBag, null, tint = c.ink, modifier = Modifier.size(20.dp))
            Column {
                T(if (o.method == "delivery") o.deliveryNote ?: "จุดที่ปักหมุดไว้" else o.tableLabel?.let { "โต๊ะ $it" } ?: "รับที่ร้าน", b(15, W6))
                T(o.distanceM?.takeIf { o.method == "delivery" }?.let { String.format(Locale.US, "%.1f กม. จากร้าน", it / 1000) } ?: d.shop.name, b(13), c.muted)
            }
        }
        Hair()
        o.subtotal?.let { Sum("ค่าอาหาร", baht(it)) }
        o.deliveryFee?.takeIf { it > 0 }?.let { Sum("ค่าส่ง", baht(it)) }
        o.promoDiscount?.takeIf { it > 0 }?.let { Sum(o.promoText ?: "โปรร้าน", "-${baht(it)}") }
        o.discount?.takeIf { it > 0 }?.let { Sum(o.discountCode ?: "ส่วนลด", "-${baht(it)}") }
        Row(verticalAlignment = Alignment.CenterVertically) {
            T("รวม", b(16, W7), modifier = Modifier.weight(1f))
            T(baht(o.total), b(20, W7))
        }
    }
}

@Composable
private fun Sum(a: String, v: String) = Row {
    T(a, b(14), K.colors.muted, Modifier.weight(1f))
    T(v, b(14, W5))
}
