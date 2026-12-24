package com.kintaewnee.shop.ui.screens

import android.content.Context
import android.content.Intent
import android.graphics.Color as AColor
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import android.graphics.pdf.PdfDocument
import android.net.Uri
import android.os.Bundle
import android.os.CancellationSignal
import android.os.ParcelFileDescriptor
import android.print.PageRange
import android.print.PrintAttributes
import android.print.PrintDocumentAdapter
import android.print.PrintDocumentInfo
import android.print.PrintManager
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.unit.dp
import com.kintaewnee.shop.App
import com.kintaewnee.shop.Config
import com.kintaewnee.shop.api.MyShop
import com.kintaewnee.shop.launchApp
import com.kintaewnee.shop.store.QrImage
import com.kintaewnee.shop.ui.Route
import com.kintaewnee.shop.ui.components.Card
import com.kintaewnee.shop.ui.components.Field
import com.kintaewnee.shop.ui.components.Hint
import com.kintaewnee.shop.ui.components.LazyPage
import com.kintaewnee.shop.ui.components.NoteBox
import com.kintaewnee.shop.ui.components.PrimaryButton
import com.kintaewnee.shop.ui.components.SecondaryButton
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.Tone
import com.kintaewnee.shop.ui.components.rememberColumns
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.KType
import com.kintaewnee.shop.ui.theme.bold
import java.io.File
import java.io.FileOutputStream
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** QR ติดโต๊ะ: ใส่จำนวนหรือรายชื่อโต๊ะ → พิมพ์ A4 หน้าละ 6 ใบ หรือแชร์เป็น PDF */
@Composable
fun TableQrPage() {
    val context = LocalContext.current
    var input by rememberSaveable { mutableStateOf("10") }
    var busy by remember { mutableStateOf(false) }
    val tables = remember(input) { TableQr.parse(input) }
    val shop = App.store.shop
    val withPdf: ((File) -> Unit) -> Unit = { done ->
        if (shop != null && !busy) {
            busy = true
            launchApp(onError = { com.kintaewnee.shop.store.Toast.show(it); busy = false }) {
                val file = shareFile(context, "table-qr.pdf").first
                withContext(Dispatchers.Default) { TableQr.pdf(shop, tables, file) }
                busy = false
                done(file)
            }
        }
    }
    val columns = maxOf(2, rememberColumns(150.dp, 10.dp))
    LazyPage("พิมพ์ QR โต๊ะ", gap = 10.dp) {
        if (shop?.acceptDinein != true) item {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                NoteBox("เปิด \"กินที่ร้าน\" ในตั้งค่าร้านก่อน ลูกค้าจึงจะสแกน QR โต๊ะแล้วสั่งได้", Tone.Warn)
                SecondaryButton("ไปตั้งค่าร้าน") { App.router.push(Route.Settings) }
            }
        } else {
            item("form") {
                Card {
                    Field(
                        "โต๊ะที่จะพิมพ์", input, { input = it }, multiline = true,
                        hint = "ใส่จำนวนโต๊ะ เช่น 10 (โต๊ะ 1–10) หรือชื่อคั่นด้วยจุลภาค เช่น A1, A2, VIP หรือช่วง A1-A5 · ครั้งละไม่เกิน 100 โต๊ะ",
                    )
                    Hint("${tables.size} โต๊ะ · กระดาษ A4 หน้าละ 6 ใบ")
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        PrimaryButton(if (busy) "กำลังเตรียม…" else "พิมพ์", Modifier.weight(1f), tables.isNotEmpty() && !busy) { withPdf { TableQr.print(context, it, "QR โต๊ะ ${shop.name}") } }
                        SecondaryButton("บันทึก/ส่ง PDF", Modifier.weight(1f), enabled = tables.isNotEmpty() && !busy, height = 50.dp) {
                            withPdf {
                                val uri = shareFile(context, it.name).second
                                context.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("application/pdf").putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION), null))
                            }
                        }
                    }
                    Hint("ลูกค้าสแกนแล้วเปิดหน้าร้าน เลือกกินที่ร้านและใส่ชื่อโต๊ะให้อัตโนมัติ")
                }
            }
            items(tables.chunked(columns), key = { it.first() }) { row ->
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    row.forEach { TableCard(shop, it, Modifier.weight(1f)) }
                    repeat(columns - row.size) { Box(Modifier.weight(1f)) }
                }
            }
        }
    }
}

@Composable
private fun TableCard(shop: MyShop, table: String, modifier: Modifier) {
    val shape = RoundedCornerShape(14.dp)
    var qr by remember(shop.id, table) { mutableStateOf<ImageBitmap?>(null) }
    LaunchedEffect(shop.id, table) { qr = withContext(Dispatchers.Default) { QrImage.bitmap(TableQr.url(shop.id, table), 360).asImageBitmap() } }
    Column(
        modifier.clearAndSetSemantics { contentDescription = "QR ${TableQr.title(table)}" }.clip(shape).background(Color.White).border(1.dp, K.colors.line, shape).padding(12.dp),
        Arrangement.spacedBy(6.dp), Alignment.CenterHorizontally,
    ) {
        T(shop.name, KType.footnote, Color.Black, maxLines = 1)
        Box(Modifier.size(130.dp)) { qr?.let { Image(it, null, Modifier.size(130.dp)) } }
        T(TableQr.title(table), KType.title3.bold(), Color.Black, maxLines = 1)
        T("สแกนเพื่อสั่งอาหาร กินที่ร้าน", KType.caption2, Color.Black, maxLines = 1)
    }
}

object TableQr {
    private const val LIMIT = 100
    private val range = Regex("""(\D*?)\s*(\d+)\s*[-–]\s*(\D*?)\s*(\d+)""")

    /** "10" = โต๊ะ 1–10 · "A1-A5" = ช่วง · "A1, VIP" = ตามรายการ (shared/table.ts parseTableList) */
    fun parse(input: String): List<String> {
        val parts = input.split(',', '\n', '、', ';').map { it.trim() }.filter { it.isNotEmpty() }
        val out = LinkedHashSet<String>()
        fun push(raw: String) {
            val label = raw.replace(Regex("\\s+"), " ").trim().take(20).trim()
            if (label.isNotEmpty() && out.size < LIMIT) out.add(label)
        }
        val count = parts.singleOrNull()?.takeIf { p -> p.all { it in '0'..'9' } }?.let { it.toIntOrNull() ?: LIMIT }
        if (count != null && count > 0) {
            for (i in 1..minOf(count, LIMIT)) push(i.toString())
            return out.toList()
        }
        for (p in parts) {
            val m = range.matchEntire(p)?.destructured
            val a = m?.component2()?.toIntOrNull()
            val b = m?.component4()?.toIntOrNull()
            if (m != null && a != null && b != null && b >= a && (m.component3().isEmpty() || m.component3() == m.component1())) {
                for (i in a..minOf(b, a + LIMIT)) push(m.component1() + i)
            } else push(p)
        }
        return out.toList()
    }

    fun title(label: String) = if (label.startsWith("โต๊ะ") || label.lowercase().startsWith("table")) label else "โต๊ะ $label"

    fun url(shopId: String, label: String) = "${Config.CUSTOMER_ORIGIN}/s/$shopId?table=${Uri.encode(label)}"

    /** การ์ด 2 × 3 ใบต่อหน้า A4 (595 × 842 จุด) */
    fun pdf(shop: MyShop, tables: List<String>, file: File) {
        val margin = 28f
        val gap = 14f
        val w = (595 - margin * 2 - gap) / 2
        val h = (842 - margin * 2 - gap * 2) / 3
        val side = 140f
        val border = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; color = AColor.LTGRAY; strokeWidth = 1f }
        val image = Paint().apply { isFilterBitmap = false }
        val doc = PdfDocument()
        try {
            tables.chunked(6).forEachIndexed { n, group ->
                val page = doc.startPage(PdfDocument.PageInfo.Builder(595, 842, n + 1).create())
                val c = page.canvas
                group.forEachIndexed { i, t ->
                    val x = margin + (i % 2) * (w + gap)
                    val y = margin + (i / 2) * (h + gap)
                    val mid = x + w / 2
                    fun line(text: String, size: Float, bold: Boolean, top: Float) {
                        val p = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                            textSize = size
                            textAlign = Paint.Align.CENTER
                            color = AColor.BLACK
                            typeface = if (bold) Typeface.DEFAULT_BOLD else Typeface.DEFAULT
                        }
                        val fit = p.breakText(text, true, w - 20, null)
                        c.drawText(if (fit < text.length) text.take(maxOf(1, fit - 1)) + "…" else text, mid, top + size * 1.1f, p)
                    }
                    c.drawRoundRect(RectF(x, y, x + w, y + h), 10f, 10f, border)
                    line(shop.name, 13f, false, y + 12)
                    c.drawBitmap(QrImage.bitmap(url(shop.id, t), 420), null, RectF(mid - side / 2, y + 36, mid + side / 2, y + 36 + side), image)
                    val under = y + 36 + side
                    line(title(t), 22f, true, under + 4)
                    line("สแกนเพื่อสั่งอาหาร กินที่ร้าน", 10.5f, false, under + 36)
                    line("Scan to order · Dine in", 9.5f, false, under + 51)
                }
                doc.finishPage(page)
            }
            FileOutputStream(file).use { doc.writeTo(it) }
        } finally {
            doc.close()
        }
    }

    /** เปิดหน้าพิมพ์ของเครื่อง */
    fun print(context: Context, file: File, name: String) {
        val adapter = object : PrintDocumentAdapter() {
            override fun onLayout(old: PrintAttributes?, new: PrintAttributes?, cancel: CancellationSignal?, cb: LayoutResultCallback, extras: Bundle?) {
                if (cancel?.isCanceled == true) return cb.onLayoutCancelled()
                cb.onLayoutFinished(PrintDocumentInfo.Builder("table-qr.pdf").setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT).build(), old != new)
            }

            override fun onWrite(pages: Array<out PageRange>?, dest: ParcelFileDescriptor, cancel: CancellationSignal?, cb: WriteResultCallback) {
                try {
                    FileOutputStream(dest.fileDescriptor).use { out -> file.inputStream().use { it.copyTo(out) } }
                    cb.onWriteFinished(arrayOf(PageRange.ALL_PAGES))
                } catch (e: Exception) {
                    cb.onWriteFailed(e.message)
                }
            }
        }
        (context.getSystemService(Context.PRINT_SERVICE) as PrintManager).print(name, adapter, PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build())
    }
}
