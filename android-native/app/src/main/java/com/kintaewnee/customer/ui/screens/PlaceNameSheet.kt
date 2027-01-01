package com.kintaewnee.customer.ui.screens

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.kintaewnee.customer.AppState
import com.kintaewnee.customer.api.Address
import com.kintaewnee.customer.api.Api
import com.kintaewnee.customer.api.patchJson
import com.kintaewnee.customer.ui.LocalNav
import com.kintaewnee.customer.ui.Routes
import com.kintaewnee.customer.ui.components.Chip
import com.kintaewnee.customer.ui.components.ErrorBanner
import com.kintaewnee.customer.ui.components.Field
import com.kintaewnee.customer.ui.components.Kind
import com.kintaewnee.customer.ui.components.MapPoint
import com.kintaewnee.customer.ui.components.PhoneSheet
import com.kintaewnee.customer.ui.components.PillButton
import com.kintaewnee.customer.ui.components.PinPicker
import com.kintaewnee.customer.ui.components.PinStatus
import com.kintaewnee.customer.ui.components.rememberLocationRequest
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType
import kotlinx.coroutines.launch

/** แตะ "สั่งจาก" → ตั้งชื่อที่นี่ (บันทึกเป็นที่อยู่ส่ง) · ที่ที่เคยบันทึก แก้ชื่อเดิม ไม่สร้างซ้ำ · เหมือน iOS Views/PlaceNameSheet.swift */
@Composable
fun PlaceNameSheet(onClose: () -> Unit) {
    val c = K.colors
    val loc = AppState.location
    val nav = LocalNav.current
    val scope = rememberCoroutineScope()
    val me by AppState.session.me.collectAsState()
    val near by loc.nearNames.collectAsState()
    val locError by loc.error.collectAsState()
    val saved = remember { loc.savedHere.value }
    var nick by remember { mutableStateOf(saved?.nick.orEmpty()) }
    var place by remember { mutableStateOf(saved?.placeName ?: loc.nearNames.value.firstOrNull().orEmpty()) }
    var note by remember { mutableStateOf(saved?.note.orEmpty()) }
    var pin by remember { mutableStateOf(saved?.let { MapPoint.of(it.lat, it.lng) } ?: loc.location.value?.let { MapPoint.of(it.latitude, it.longitude) }) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }

    fun move() = scope.launch { loc.fetch(exact = true); loc.location.value?.let { pin = MapPoint.of(it.latitude, it.longitude) } }
    val ask = rememberLocationRequest { ok -> if (ok) move() else loc.onDenied() }

    PhoneSheet(onClose) { close ->
        Column(
            Modifier.verticalScroll(rememberScrollState()).imePadding().navigationBarsPadding().padding(start = 16.dp, end = 16.dp, bottom = 16.dp),
            Arrangement.spacedBy(12.dp),
        ) {
            Text(if (saved == null) "ที่นี่คือที่ไหน" else "แก้ที่นี่", style = KType.title2, color = c.ink, modifier = Modifier.semantics { heading() })
            if (me?.user == null) {
                Text("เข้าสู่ระบบเพื่อตั้งชื่อและบันทึกที่นี่ไว้สั่งครั้งหน้า", style = KType.callout, color = c.muted)
                PillButton("เข้าสู่ระบบ", { close(); nav.navigate(Routes.LOGIN) })
                PillButton("หาตำแหน่งใหม่", { AppState.scope.launch { loc.here() }; close() }, kind = Kind.Line)
                return@Column
            }
            PlaceFields(nick, { nick = it }, place, { place = it }, near)
            Field(note, { note = it.take(160) }, "ชั้น ห้อง หรือจุดสังเกต (ไม่บังคับ)")
            PinPicker(pin, { pin = it }, { if (loc.hasPermission) move() else ask() }, height = 240.dp, onName = { n, _ -> place = n })
            PinStatus(pin != null)
            ErrorBanner(locError ?: error)
            PillButton(if (busy) "กำลังบันทึก…" else "บันทึก", {
                val at = pin ?: return@PillButton
                scope.launch {
                    busy = true; error = null
                    try {
                        val body = Address.names(nick, place) + mapOf("note" to note.trim(), "lat" to at.lat, "lng" to at.lng)
                        if (saved == null) Api.postUnit("/account/addresses", body) else Api.patchJson("/account/addresses/${saved.id}", body)
                        loc.refreshSpot()
                        close()
                    } catch (e: Exception) { error = e.message } finally { busy = false }
                }
            }, enabled = !busy && pin != null && place.isNotBlank())
        }
    }
    LaunchedEffect(Unit) { loc.error.value = null }
}

private val NICKS = listOf("บ้าน", "คอนโด", "หอ", "ห้อง", "ที่ทำงาน")

/** ช่องชื่อของที่อยู่ที่บันทึก: ชื่อเรียกที่เห็นคนเดียว + ชื่อสถานที่ที่ร้านเห็น · เหมือน PlaceFields.tsx ในเว็บ */
@Composable
fun PlaceFields(nick: String, setNick: (String) -> Unit, place: String, setPlace: (String) -> Unit, near: List<String> = emptyList()) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Field(nick, { setNick(it.take(40)) }, "ชื่อเรียก คุณเห็นคนเดียว (ไม่บังคับ)")
        Row(Modifier.horizontalScroll(rememberScrollState()), Arrangement.spacedBy(8.dp)) {
            NICKS.forEach { n -> Chip(n, nick == n) { setNick(if (nick == n) "" else n) } }
        }
        Field(place, { setPlace(it.take(80)) }, "ชื่อสถานที่ ร้านเห็นตอนส่ง")
        if (near.any { it != place }) Row(Modifier.horizontalScroll(rememberScrollState()), Arrangement.spacedBy(8.dp)) {
            near.forEach { n -> Chip(n, place == n) { setPlace(n) } }
        }
    }
}
