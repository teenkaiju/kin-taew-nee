package com.kintaewnee.shop.ui.screens

import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.PhotoCamera
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import com.kintaewnee.shop.App
import com.kintaewnee.shop.api.Api
import com.kintaewnee.shop.api.DeliveryJob
import com.kintaewnee.shop.launchApp
import com.kintaewnee.shop.store.Chime
import com.kintaewnee.shop.store.Feedback
import com.kintaewnee.shop.store.ImageEncoder
import com.kintaewnee.shop.store.Toast
import com.kintaewnee.shop.ui.BKK
import com.kintaewnee.shop.ui.components.AuthImage
import com.kintaewnee.shop.ui.components.ErrorBanner
import com.kintaewnee.shop.ui.components.Hint
import com.kintaewnee.shop.ui.components.IconBtn
import com.kintaewnee.shop.ui.components.Look
import com.kintaewnee.shop.ui.components.PhoneButton
import com.kintaewnee.shop.ui.components.Sheet
import com.kintaewnee.shop.ui.components.TextBtn
import com.kintaewnee.shop.ui.components.rememberPhotoPicker
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.userMessage
import kotlinx.coroutines.launch

/** ส่งถึงแล้ว: ถ่ายหรือเลือกรูปแล้วจบงานในครั้งเดียว · again = จบงานไปแล้ว ส่งรูปตามหลัง · คู่กับ DeliverSheet.swift และ DeliverSheet.tsx */
@Composable
fun DeliverSheet(j: DeliveryJob, again: Boolean = false, onClose: () -> Unit, onDone: suspend () -> Unit) {
    val context = LocalContext.current
    var photo by rememberSaveable { mutableStateOf<Uri?>(null) }
    var shot by rememberSaveable { mutableStateOf<Uri?>(null) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val pick = rememberPhotoPicker { photo = it }
    val camera = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { ok -> if (ok) photo = shot }
    Sheet(onClose, if (again) "ส่งรูป #${j.code}" else "ส่งถึงแล้ว #${j.code}", locked = busy) { close ->
        fun send(file: Uri?) {
            busy = true
            error = null
            launchApp(onError = {
                busy = false
                Feedback.error()
                Chime.play(Chime.Name.Error)
                error = userMessage(it)
            }) {
                val path = "/shop/deliveries/${j.id}/${if (again) "photo" else "done"}"
                if (file != null) Api.upload(path, ImageEncoder.chatPhoto(App.context, file)) else Api.run("POST", path)
                Feedback.success()
                Chime.play(Chime.Name.Done)
                busy = false
                close()
                onDone()
            }
        }
        Hint("ถ่ายจุดที่วางของหรือตอนส่งให้ลูกค้า ลูกค้าจะเห็นรูปนี้")
        if (!again && !j.paid) JobPaid(j)
        val image = photo
        if (image != null) AsyncImage(image, "รูปที่จะส่ง", Modifier.fillMaxWidth().heightIn(max = 340.dp).clip(RoundedCornerShape(16.dp)), contentScale = ContentScale.Fit)
        ErrorBanner(error)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            PhoneButton(if (image == null) "ถ่ายรูป" else "ถ่ายใหม่", Modifier.weight(1f), if (image == null) Look.Brand else Look.Line, Icons.Filled.PhotoCamera, enabled = !busy) {
                val uri = shareFile(context, "photo-${System.currentTimeMillis()}.jpg").second
                shot = uri
                try { camera.launch(uri) } catch (e: Exception) { Toast.show("เครื่องนี้เปิดกล้องไม่ได้") }
            }
            PhoneButton("เลือกจากเครื่อง", Modifier.weight(1f), Look.Line, enabled = !busy, onClick = pick)
        }
        if (image != null) PhoneButton(if (busy) "กำลังส่ง…" else if (again) "ส่งรูปให้ลูกค้า" else "ส่งรูปและจบงาน", height = 58.dp, size = 18, enabled = !busy) { send(image) }
        else if (!again) TextBtn(if (busy) "กำลังบันทึก…" else "จบงานโดยไม่มีรูป", Modifier.fillMaxWidth().heightIn(min = 48.dp), K.colors.muted, !busy) { send(null) }
        Hint("เห็นเฉพาะลูกค้ากับร้าน ลบเอง 24 ชม. หลังออเดอร์จบ")
    }
}

/** งานที่ส่งแล้ว: ดูรูปที่ส่งไป และส่งรูปตามหลัง */
@Composable
fun JobDoneTools(j: DeliveryJob, onDone: suspend () -> Unit) {
    var viewing by remember { mutableStateOf(false) }
    var adding by remember { mutableStateOf(false) }
    val path = j.photoPath
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
        if (path != null) AuthImage(path, Modifier.size(44.dp).tap { viewing = true }.clip(RoundedCornerShape(10.dp)), label = "ดูรูปตอนส่งถึง #${j.code}")
        IconBtn(Icons.Filled.PhotoCamera, if (path == null) "ส่งรูป #${j.code}" else "ส่งรูปใหม่ #${j.code}") { adding = true }
    }
    if (viewing && path != null) PhotoViewer(path, "รูปตอนส่งถึง" + (j.updatedAt?.let { " · ${BKK.dayTime(it)}" } ?: "")) { viewing = false }
    if (adding) DeliverSheet(j, again = true, onClose = { adding = false }, onDone = onDone)
}
