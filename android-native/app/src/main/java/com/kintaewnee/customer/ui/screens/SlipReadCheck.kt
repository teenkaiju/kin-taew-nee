package com.kintaewnee.customer.ui.screens

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.kintaewnee.customer.store.SlipReader
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType

/** วาดสลิปตัวอย่างแล้วอ่านด้วย SlipReader ไว้ตรวจว่าอ่านไทยได้จริงบนเครื่อง (เฉพาะ debug และ smoke): --ez ktn.slip_read true
 *  คู่กับ SlipReadCheck ของ iOS */
@Composable
fun SlipReadCheck() {
    val ctx = LocalContext.current
    val sample = remember { sampleSlip() }
    var text by remember { mutableStateOf("กำลังอ่าน") }
    LaunchedEffect(Unit) {
        val from = System.currentTimeMillis()
        val read = SlipReader.read(ctx, sample)
        text = (read ?: "อ่านไม่ได้") + "\nใช้เวลา ${System.currentTimeMillis() - from} ms"
    }
    Column(Modifier.fillMaxSize().background(K.colors.bgSoft).systemBarsPadding().padding(16.dp), Arrangement.spacedBy(16.dp)) {
        Image(sample.asImageBitmap(), "สลิปตัวอย่าง", Modifier.fillMaxWidth(), contentScale = ContentScale.FillWidth)
        Text(text, style = KType.body, color = K.colors.ink)
    }
}

private fun sampleSlip(): Bitmap {
    val rows = listOf(
        Triple("ตัวอย่าง (ไม่ใช่สลิปจริง)", "", 34f), Triple("โอนเงินสำเร็จ", "", 60f), Triple("26 ธ.ค. 69  12:03 น.", "", 42f), Triple("น.ส. มะลิ ท", "", 46f), Triple("xxx-x-x4821-x", "", 38f),
        Triple("นาย สมชาย ใ***", "", 46f), Triple("เลขที่รายการ:", "016360120355APP08417", 38f), Triple("จำนวน:", "179.00 บาท", 46f), Triple("ค่าธรรมเนียม:", "0.00 บาท", 38f),
    )
    val out = Bitmap.createBitmap(1080, 1000, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(out).apply { drawColor(Color.rgb(227, 240, 230)) }
    val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.rgb(51, 51, 51) }
    var y = 40f
    rows.forEach { (left, right, size) ->
        paint.textSize = size
        canvas.drawText(left, 60f, y + size, paint)
        if (right.isNotEmpty()) canvas.drawText(right, 1020f - paint.measureText(right), y + size, paint)
        y += size * 2
    }
    return out
}
