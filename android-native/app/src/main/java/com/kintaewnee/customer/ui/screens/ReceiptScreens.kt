package com.kintaewnee.customer.ui.screens

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.GenericShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.clickable
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.outlined.FileDownload
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.graphics.layer.GraphicsLayer
import androidx.compose.ui.graphics.rememberGraphicsLayer
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kintaewnee.customer.R
import com.kintaewnee.customer.api.Api
import com.kintaewnee.customer.api.OrderDetail
import com.kintaewnee.customer.api.OrderReceipt
import com.kintaewnee.customer.api.PaymentsHistory
import com.kintaewnee.customer.ui.LocalNav
import com.kintaewnee.customer.ui.Routes
import com.kintaewnee.customer.ui.baht
import com.kintaewnee.customer.ui.components.ErrorBanner
import com.kintaewnee.customer.ui.components.Kind
import com.kintaewnee.customer.ui.components.LoadError
import com.kintaewnee.customer.ui.components.Loading
import com.kintaewnee.customer.ui.components.LocalScreen
import com.kintaewnee.customer.ui.components.PhoneBar
import com.kintaewnee.customer.ui.components.PillButton
import com.kintaewnee.customer.ui.components.PintoPull
import com.kintaewnee.customer.ui.components.Toast
import com.kintaewnee.customer.ui.components.TopBar
import com.kintaewnee.customer.ui.components.backAction
import com.kintaewnee.customer.ui.nowSec
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType
import com.kintaewnee.customer.ui.theme.LocalK
import com.kintaewnee.customer.ui.theme.semibold
import com.kintaewnee.customer.ui.withThaiYear
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

// ใบเสร็จของลูกค้า (แบบ docs/design/receipt · เหมือน iOS Views/ReceiptViews.swift)
// ยอดมาจากหลังบ้านทั้งหมด (OrderDetail.receipt) แอปไม่คิดเอง · รูปที่บันทึกวาดในเครื่องจาก ReceiptPaper ตัวเดียวกับบนจอ

/** "30 ธ.ค." · คนละปี = "30 ธ.ค. 2568" */
private fun paidDay(sec: Long): String {
    val d = Date(sec * 1000)
    return if (monthKey(sec).take(4) == monthKey(nowSec()).take(4)) SimpleDateFormat("d MMM", THAI).apply { timeZone = BKK }.format(d) else withThaiYear(d, "d MMM", BKK)
}

private fun paidTime(sec: Long): String = SimpleDateFormat("HH:mm", THAI).apply { timeZone = BKK }.format(Date(sec * 1000))

private fun paidFull(sec: Long) = "${paidDay(sec)} ${paidTime(sec)}"

/** หัวกลุ่มวันในรายการ */
private fun paidGroup(sec: Long): String = dayText(sec).takeIf { it == "วันนี้" || it == "เมื่อวาน" } ?: paidDay(sec)

/** "2026-12" → "ธ.ค. 2569" */
private fun monthShort(key: String): String {
    val d = runCatching { SimpleDateFormat("yyyy-MM", Locale.US).apply { timeZone = BKK }.parse(key) }.getOrNull() ?: return key
    return withThaiYear(d, "MMM", BKK)
}

/** ตัวเลขกว้างเท่ากันทุกตัว ยอดตรงแถว */
private fun TextStyle.tabular() = copy(fontFeatureSettings = "tnum")

// ---------------- เนื้อหา ----------------

private class ReceiptLine(val name: String, val price: String, val sub: String? = null)

private enum class ReceiptTone { Ok, Wait, Off }

/** คำและยอดบนใบเสร็จ (ชุดเดียวกับ receipt/model.ts) */
private class ReceiptModel(d: OrderDetail, r: OrderReceipt) {
    val code = d.order.code
    val shop = d.shop.name
    val amount = baht(r.paid)
    /** คืนครบแล้ว: ขีดฆ่ายอด */
    val struck: Boolean
    val status: String
    val tone: ReceiptTone
    val items: List<ReceiptLine>
    val extras = r.extras.map { ReceiptLine("${it.name} ×${it.qty}", baht(it.price * it.qty)) }
    val fees: List<ReceiptLine>
    val meta: List<ReceiptLine>

    init {
        val o = d.order
        // ร้านไม่พบเงินออเดอร์ มีแค่ส่วนเพิ่มที่เข้าแล้ว: ไม่ใส่รายการที่ไม่ได้จ่าย
        val main = r.orderPaid > 0 || o.total == 0
        val part = r.refundAmount?.takeIf { it < r.paid }?.let { baht(it) }
        struck = r.state == "refunded" && part == null
        tone = when (r.state) { "refunding" -> ReceiptTone.Wait; "refunded" -> ReceiptTone.Off; else -> ReceiptTone.Ok }
        status = when (r.state) {
            "refunding" -> "รอเงินคืน" + (part?.let { " $it" } ?: "")
            "refunded" -> "คืนเงินแล้ว " + listOfNotNull(part, r.refundedAt?.let { paidFull(it) }).joinToString(" · ")
            "free" -> "ไม่มีค่าใช้จ่าย"
            else -> "จ่ายแล้ว"
        }
        items = if (!main) emptyList() else d.items.map { ReceiptLine("${it.name} ×${it.qty}", baht(it.price * it.qty), it.optionsText?.takeIf { s -> s.isNotBlank() }) }
        fees = if (!main) emptyList() else buildList {
            o.deliveryFee?.takeIf { it > 0 }?.let { add(ReceiptLine("ค่าส่ง", baht(it))) }
            o.discount?.takeIf { it > 0 }?.let { add(ReceiptLine(listOf("ส่วนลด", o.discountCode.orEmpty()).filter { s -> s.isNotEmpty() }.joinToString(" "), "−" + baht(it))) }
            o.promoDiscount?.takeIf { it > 0 }?.let { add(ReceiptLine("ส่วนลดโปรโมชัน", "−" + baht(it))) }
            if (r.orderPaid < o.total) add(ReceiptLine("โอนมาไม่ครบ", "−" + baht(o.total - r.orderPaid)))
        }
        meta = buildList {
            add(ReceiptLine("ออเดอร์", "#${o.code}"))
            add(ReceiptLine(if (r.state == "free") "สั่งเมื่อ" else "จ่ายเมื่อ", paidFull(r.paidAt)))
            if (r.cancelledBy != null) add(ReceiptLine(if (r.cancelledBy == "shop") "ร้านยกเลิก" else "คุณยกเลิก", r.reason?.takeIf { it.isNotBlank() } ?: "ไม่ได้บอกเหตุผล"))
            else if (r.state != "free") add(ReceiptLine("จ่ายด้วย", if (o.payMethod == "payshop") "เป๋าตัง" else "พร้อมเพย์"))
        }
    }
}

// ---------------- กระดาษ ----------------

/** ใบเสร็จ 1 ใบ · ใช้ทั้งบนจอและวาดเป็นรูป */
@Composable
private fun ReceiptPaper(v: ReceiptModel, modifier: Modifier = Modifier, side: Dp = 24.dp) {
    val c = K.colors
    val accent = if (c.dark) c.brandDark else c.brand
    Column(modifier.fillMaxWidth().clip(RoundedCornerShape(24.dp))) {
        Column(Modifier.fillMaxWidth().background(c.receiptHead).padding(start = side, end = side, top = 20.dp, bottom = 18.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Row(Modifier.padding(bottom = 16.dp).clearAndSetSemantics { contentDescription = "กินแถวนี้" }, Arrangement.spacedBy(7.dp), Alignment.CenterVertically) {
                Icon(painterResource(R.drawable.receipt_pinto), null, Modifier.size(21.dp, 24.dp), tint = accent)
                Icon(painterResource(R.drawable.receipt_name), null, Modifier.size(69.dp, 19.dp), tint = accent)
            }
            Text(v.shop, style = KType.headline, color = c.ink, textAlign = TextAlign.Center)
            val size = if (v.amount.length <= 8) 44 else if (v.amount.length <= 11) 34 else 26
            Text(
                v.amount, style = KType.largeTitle.semibold().tabular().copy(fontSize = size.sp, lineHeight = (size * 1.35f).sp, textDecoration = if (v.struck) TextDecoration.LineThrough else null),
                color = if (v.struck) c.muted else c.ink, maxLines = 1,
            )
            Text(v.status, style = KType.subheadline.semibold().tabular(), color = when (v.tone) { ReceiptTone.Ok -> c.receiptOk; ReceiptTone.Wait -> accent; ReceiptTone.Off -> c.muted }, textAlign = TextAlign.Center)
        }
        ReceiptTear(tint = true)
        Column(Modifier.fillMaxWidth().background(c.surface).padding(start = side, end = side, top = 14.dp, bottom = 22.dp), Arrangement.spacedBy(16.dp)) {
            if (v.items.isNotEmpty()) ReceiptRows(v.items, 10.dp)
            if (v.extras.isNotEmpty()) Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text("เพิ่มในแชท", style = KType.footnote, color = c.muted, modifier = Modifier.semantics { heading() })
                ReceiptRows(v.extras, 10.dp)
            }
            if (v.fees.isNotEmpty()) Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
                Box(Modifier.fillMaxWidth().height(1.dp).background(c.line))
                ReceiptRows(v.fees, 6.dp, small = true)
            }
        }
        ReceiptTear(tint = false)
        Column(Modifier.fillMaxWidth().background(c.surface).padding(start = side, end = side, top = 12.dp, bottom = 24.dp), Arrangement.spacedBy(6.dp)) {
            v.meta.forEach { l ->
                Row(Modifier.fillMaxWidth().semantics(mergeDescendants = true) {}, Arrangement.spacedBy(16.dp)) {
                    Text(l.name, style = KType.subheadline, color = c.muted, maxLines = 1)
                    Text(l.price, style = KType.subheadline.tabular(), color = c.ink, textAlign = TextAlign.End, modifier = Modifier.weight(1f))
                }
            }
        }
    }
}

@Composable
private fun ReceiptRows(list: List<ReceiptLine>, gap: Dp, small: Boolean = false) = Column(verticalArrangement = Arrangement.spacedBy(gap)) {
    val c = K.colors
    val style = if (small) KType.subheadline else KType.callout
    val tint = if (small) c.muted else c.ink
    list.forEach { l ->
        Row(Modifier.fillMaxWidth().semantics(mergeDescendants = true) {}, Arrangement.spacedBy(16.dp)) {
            Column(Modifier.weight(1f)) {
                Text(l.name, style = style, color = tint)
                if (l.sub != null) Text(l.sub, style = KType.footnote, color = c.muted)
            }
            Text(l.price, style = style.tabular(), color = tint, maxLines = 1)
        }
    }
}

/** รอยฉีก: เว้าสองข้างจริง (เห็นพื้นหลังทะลุ) */
private val TearShape = GenericShape { s, _ ->
    val r = s.height / 2
    moveTo(0f, 0f)
    lineTo(s.width, 0f)
    arcTo(Rect(Offset(s.width, r), r), 270f, -180f, false)
    lineTo(0f, s.height)
    arcTo(Rect(Offset(0f, r), r), 90f, -180f, false)
    close()
}

@Composable
private fun ReceiptTear(tint: Boolean) {
    val c = K.colors
    val top = if (tint) c.receiptHead else c.surface
    Box(
        Modifier.fillMaxWidth().height(20.dp).clip(TearShape).drawBehind {
            val mid = size.height / 2
            drawRect(c.surface)
            drawRect(top, size = Size(size.width, mid))
            drawLine(c.receiptDash, Offset(20.dp.toPx(), mid), Offset(size.width - 20.dp.toPx(), mid), 2.dp.toPx(), pathEffect = PathEffect.dashPathEffect(floatArrayOf(6.dp.toPx(), 4.dp.toPx())))
        },
    )
}

/** รูปที่บันทึกและแชร์: กระดาษบนพื้นเทา สว่างเสมอ ขนาดตัวหนังสือคงที่ ไม่ตามการตั้งค่าเครื่อง · ไม่ขึ้นบนจอ วาดลง layer อย่างเดียว */
@Composable
private fun ReceiptPicture(v: ReceiptModel, layer: GraphicsLayer) = CompositionLocalProvider(LocalK provides K.light, LocalDensity provides Density(3f, 1f)) {
    Box(
        Modifier.clearAndSetSemantics {}.layout { m, _ ->
            val p = m.measure(Constraints.fixedWidth(400.dp.roundToPx()))
            layout(0, 0) { p.place(0, 0) }
        }.drawWithContent { layer.record { this@drawWithContent.drawContent() } },
    ) {
        Column(Modifier.fillMaxWidth().background(K.colors.bgSoft).padding(start = 21.dp, end = 21.dp, top = 21.dp, bottom = 18.dp), Arrangement.spacedBy(12.dp), Alignment.CenterHorizontally) {
            ReceiptPaper(v)
            Text("ไม่ใช่ใบกำกับภาษี", style = KType.footnote, color = K.colors.muted)
        }
    }
}

private suspend fun GraphicsLayer.picture(): Bitmap {
    val bmp = toImageBitmap().asAndroidBitmap()
    return if (bmp.config == Bitmap.Config.ARGB_8888) bmp else withContext(Dispatchers.Default) { bmp.copy(Bitmap.Config.ARGB_8888, false) }
}

private suspend fun shareReceipt(ctx: android.content.Context, bmp: Bitmap, code: String) {
    val uri = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
        val dir = java.io.File(ctx.cacheDir, "share").apply { mkdirs() }
        val f = java.io.File(dir, "receipt-$code.png")
        f.outputStream().use { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }
        androidx.core.content.FileProvider.getUriForFile(ctx, ctx.packageName + ".files", f)
    }
    val send = Intent(Intent.ACTION_SEND).apply {
        type = "image/png"; putExtra(Intent.EXTRA_STREAM, uri); addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    }
    runCatching { ctx.startActivity(Intent.createChooser(send, "แชร์ใบเสร็จ #$code")) }
}

// ---------------- หน้าใบเสร็จ ----------------

@Composable
private fun ReceiptBar() = if (LocalScreen.current.wide) TopBar("ใบเสร็จ", onBack = backAction()) else PhoneBar("ใบเสร็จ", backAction())

/** ใบเสร็จของออเดอร์ · บันทึกเป็นรูป (วาดในเครื่อง) · แชร์ */
@Composable
fun ReceiptScreen(orderId: String) = Column(Modifier.fillMaxSize().background(K.colors.bgSoft)) {
    ReceiptBar()
    ReceiptPage(orderId, Modifier.weight(1f))
}

/** เนื้อหน้าใบเสร็จ ไม่มีหัวของตัวเอง (ใช้ในช่องขวาของรายการด้วย) */
@Composable
private fun ReceiptPage(orderId: String, modifier: Modifier = Modifier) {
    val c = K.colors
    val wide = LocalScreen.current.wide
    var d by remember(orderId) { mutableStateOf<OrderDetail?>(null) }
    var error by remember(orderId) { mutableStateOf<String?>(null) }
    var toast by remember(orderId) { mutableStateOf<String?>(null) }
    var problem by remember(orderId) { mutableStateOf<String?>(null) }
    val layer = rememberGraphicsLayer()
    val reload: suspend () -> Unit = {
        try {
            val x = Api.get<OrderDetail>("/orders/$orderId")
            if (x.receiptDown == true) error = "เปิดใบเสร็จเก่ายังไม่ได้ตอนนี้ ลองใหม่อีกครั้ง" else { d = x; error = null }
        } catch (e: CancellationException) { throw e } catch (e: Exception) { if (d == null) error = e.message ?: "โหลดไม่สำเร็จ" }
    }
    LaunchedEffect(orderId) { reload() }
    val v = remember(d) { d?.let { x -> x.receipt?.let { ReceiptModel(x, it) } } }
    val buttons = @Composable {
        if (v != null) ReceiptButtons(v, layer, wide) { ok -> if (ok) { problem = null; toast = "บันทึกรูปแล้ว" } else problem = "บันทึกรูปไม่สำเร็จ แคปหน้าจอแทนได้" }
    }
    Column(modifier.fillMaxSize().background(c.bgSoft)) {
        if (v != null) ReceiptPicture(v, layer)
        Box(Modifier.weight(1f)) {
            PintoPull(reload, Modifier.fillMaxSize()) {
                Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 24.dp), Arrangement.spacedBy(18.dp), Alignment.CenterHorizontally) {
                    val x = d
                    val e = error
                    when {
                        e != null -> LoadError(e) { reload() }
                        v != null -> {
                            ReceiptPaper(v, Modifier.widthIn(max = 420.dp), if (wide) 32.dp else 24.dp)
                            ErrorBanner(problem, Modifier.widthIn(max = 420.dp))
                            if (wide) buttons()
                        }
                        x != null -> Text(
                            if (x.order.status == "cancelled" || x.order.status == "rejected") "ออเดอร์นี้ไม่มีใบเสร็จ" else "ใบเสร็จออกได้หลังร้านยืนยันเงินเข้า",
                            style = KType.callout, color = c.muted, textAlign = TextAlign.Center, modifier = Modifier.padding(top = 56.dp),
                        )
                        else -> Loading()
                    }
                }
            }
            Toast(toast, { toast = null })
        }
        if (!wide && error == null && v != null) Box(Modifier.navigationBarsPadding().padding(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 10.dp)) { buttons() }
    }
}

@Composable
private fun ReceiptButtons(v: ReceiptModel, layer: GraphicsLayer, wide: Boolean, onSaved: (Boolean) -> Unit) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val height = if (wide) 44.dp else 50.dp
    val size = if (wide) 15 else 16
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        val each = if (wide) Modifier else Modifier.weight(1f)
        PillButton("บันทึกรูป", { scope.launch { onSaved(runCatching { saveToGallery(ctx, layer.picture(), "receipt-${v.code}") }.getOrDefault(false)) } }, each, Kind.Line, height, size, full = !wide, icon = Icons.Outlined.FileDownload)
        PillButton("แชร์", { scope.launch { runCatching { shareReceipt(ctx, layer.picture(), v.code) } } }, each, if (wide) Kind.Line else Kind.Brand, height, size, full = !wide, icon = Icons.Outlined.Share)
    }
}

// ---------------- รายการใบเสร็จ ----------------

/** บัญชี → ใบเสร็จ: ยอดของเดือน เลือกเดือน รายการตามวันที่จ่าย · ช่องกว้างพอ = รายการซ้าย ใบเสร็จขวา */
@Composable
fun ReceiptsScreen() {
    val c = K.colors
    val nav = LocalNav.current
    val screen = LocalScreen.current
    val split = screen.wide && screen.pane >= 700.dp
    var month by rememberSaveable { mutableStateOf(monthKey(nowSec())) }
    var months by remember { mutableStateOf(emptyList<String>()) }
    var h by remember { mutableStateOf<PaymentsHistory?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var picked by rememberSaveable { mutableStateOf<String?>(null) }
    val reload: suspend () -> Unit = {
        val path = "/orders/history?month=$month"
        if (h?.month != month) h = Api.last(path)
        error = null
        try {
            val x = Api.fetch<PaymentsHistory>(path)
            h = x
            months = x.months
        } catch (e: CancellationException) { throw e } catch (e: Exception) { error = e.message ?: "โหลดไม่สำเร็จ" }
    }
    LaunchedEffect(month) { reload() }
    val rows = h?.orders.orEmpty().filter { it.receiptState != null }
    val shown = rows.firstOrNull { it.id == picked }?.id ?: rows.firstOrNull()?.id
    val list: @Composable (Modifier) -> Unit = { m ->
        PintoPull(reload, m) {
            Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 24.dp).navigationBarsPadding(), horizontalAlignment = Alignment.CenterHorizontally) {
                Column(Modifier.widthIn(max = 520.dp).fillMaxWidth(), Arrangement.spacedBy(10.dp)) {
                    MonthTop(month, h?.spent, (listOf(monthKey(nowSec()), month) + months).distinct().sortedDescending()) { month = it }
                    val e = error
                    when {
                        h == null && e != null -> LoadError(e) { reload() }
                        h == null -> Loading()
                        rows.isEmpty() -> Text("ยังไม่มีใบเสร็จเดือนนี้", style = KType.callout, color = c.muted, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth().padding(top = 120.dp))
                        else -> rows.groupBy { paidGroup(it.payAt ?: it.createdAt) }.forEach { (day, group) ->
                            Text(day, style = KType.footnote.semibold(), color = c.muted, modifier = Modifier.padding(horizontal = 4.dp).semantics { heading() })
                            Column(Modifier.padding(bottom = 4.dp).fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(c.surface)) {
                                group.forEachIndexed { i, o ->
                                    if (i > 0) Box(Modifier.padding(horizontal = 16.dp).fillMaxWidth().height(1.dp).background(c.line))
                                    if (split) ReceiptRow(o, Modifier.background(if (o.id == shown) c.receiptHead else c.surface).selectable(o.id == shown, role = Role.Button) { picked = o.id })
                                    else ReceiptRow(o, Modifier.clickable(role = Role.Button) { nav.navigate(Routes.receipt(o.id)) })
                                }
                            }
                        }
                    }
                    if (h?.partial == true) Text("ใบเสร็จเก่ายังโหลดไม่ครบ ยอดอาจน้อยกว่าจริง ลองเปิดใหม่อีกครั้ง", style = KType.footnote, color = c.muted, modifier = Modifier.padding(horizontal = 4.dp))
                }
            }
        }
    }
    Column(Modifier.fillMaxSize().background(c.bgSoft)) {
        ReceiptBar()
        if (split) Row(Modifier.weight(1f).fillMaxWidth()) {
            list(Modifier.width(320.dp).fillMaxHeight())
            if (shown != null) ReceiptPage(shown, Modifier.weight(1f))
        } else list(Modifier.weight(1f).fillMaxWidth())
    }
}

/** ยอดของเดือน และปุ่มเลือกเดือน */
@Composable
private fun MonthTop(month: String, spent: Int?, options: List<String>, onPick: (String) -> Unit) {
    val c = K.colors
    var open by remember { mutableStateOf(false) }
    Row(Modifier.fillMaxWidth().padding(start = 4.dp, end = 4.dp, bottom = 8.dp), Arrangement.spacedBy(12.dp), Alignment.Bottom) {
        Column(Modifier.weight(1f).semantics(mergeDescendants = true) {}) {
            Text(if (month == monthKey(nowSec())) "จ่ายเดือนนี้" else "จ่ายไป", style = KType.footnote, color = c.muted)
            val sum = spent?.let { baht(it) } ?: "–"
            Text(sum, style = KType.largeTitle.semibold().tabular().copy(fontSize = (if (sum.length <= 9) 34 else 26).sp, lineHeight = 44.sp), color = c.ink, maxLines = 1)
        }
        Box {
            Row(
                Modifier.heightIn(min = 44.dp).clip(CircleShape).background(c.surface).clickable(onClickLabel = "เลือกเดือน", role = Role.DropdownList) { open = true }.padding(start = 16.dp, end = 12.dp)
                    .semantics(mergeDescendants = true) { contentDescription = "เลือกเดือน ${monthShort(month)}" },
                Arrangement.spacedBy(4.dp), Alignment.CenterVertically,
            ) {
                Text(monthShort(month), style = KType.callout.semibold(), color = c.ink, maxLines = 1)
                Icon(Icons.Filled.KeyboardArrowDown, null, Modifier.size(20.dp), tint = c.ink)
            }
            DropdownMenu(open, { open = false }, containerColor = c.surface) {
                options.forEach { m ->
                    DropdownMenuItem({ Text(monthShort(m), style = if (m == month) KType.callout.semibold() else KType.callout, color = c.ink) }, { open = false; onPick(m) })
                }
            }
        }
    }
}

@Composable
private fun ReceiptRow(o: PaymentsHistory.Row, tap: Modifier) {
    val c = K.colors
    val note = when (o.receiptState) {
        "refunding" -> "รอเงินคืน"
        "refunded" -> if ((o.refundAmount ?: 0) < (o.paidTotal ?: 0)) "คืนเงินแล้ว ${baht(o.refundAmount ?: 0)}" else "คืนเงินแล้ว"
        else -> null
    }
    Row(Modifier.fillMaxWidth().then(tap).heightIn(min = 64.dp).padding(horizontal = 16.dp, vertical = 8.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text(o.shopName, style = KType.callout.semibold(), color = c.ink)
            Text(paidTime(o.payAt ?: o.createdAt), style = KType.footnote.tabular(), color = c.muted)
        }
        Column(horizontalAlignment = Alignment.End) {
            Text(baht(o.paidTotal ?: o.total), style = KType.callout.semibold().tabular(), color = c.ink, maxLines = 1)
            if (note != null) Text(note, style = KType.footnote.tabular(), color = c.muted, maxLines = 1)
        }
    }
}
