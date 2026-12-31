package com.kintaewnee.shop.ui.screens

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
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.DirectionsBike
import androidx.compose.material.icons.filled.Call
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Navigation
import androidx.compose.material.icons.filled.WarningAmber
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.kintaewnee.shop.App
import com.kintaewnee.shop.api.Api
import com.kintaewnee.shop.api.DeliveriesResponse
import com.kintaewnee.shop.api.DeliveryJob
import com.kintaewnee.shop.api.km
import com.kintaewnee.shop.store.Feedback
import com.kintaewnee.shop.store.Toast
import com.kintaewnee.shop.store.goOut
import com.kintaewnee.shop.ui.BKK
import com.kintaewnee.shop.ui.baht
import com.kintaewnee.shop.ui.components.BoardButton
import com.kintaewnee.shop.ui.components.Coord
import com.kintaewnee.shop.ui.components.EDGE
import com.kintaewnee.shop.ui.components.GAP
import com.kintaewnee.shop.ui.components.Ic
import com.kintaewnee.shop.ui.components.IconBtn
import com.kintaewnee.shop.ui.components.Line
import com.kintaewnee.shop.ui.components.Loader
import com.kintaewnee.shop.ui.components.LoadingOrError
import com.kintaewnee.shop.ui.components.LocalScreen
import com.kintaewnee.shop.ui.components.Pill
import com.kintaewnee.shop.ui.components.RouteMap
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.Tone
import com.kintaewnee.shop.ui.components.ZoneTitle
import com.kintaewnee.shop.ui.components.box
import com.kintaewnee.shop.ui.components.colors
import com.kintaewnee.shop.ui.components.panel
import com.kintaewnee.shop.ui.queueLabel
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.W6
import com.kintaewnee.shop.ui.theme.W7
import com.kintaewnee.shop.ui.theme.b

/** ใช้เมื่อเซิร์ฟเวอร์ไม่ได้ส่งชุดตามสถานะมา */
val courierQuick = listOf("ถึงหน้าหอแล้ว", "วางไว้หน้าห้องให้แล้ว", "หาห้องไม่เจอ ช่วยบอกทางหน่อย")

val DeliveryJob.place: String get() = deliveryNote?.ifEmpty { null } ?: "ส่งตามหมุดบนแผนที่"
val DeliveryJob.kmText: String? get() = distanceM?.let { "${km(it)} กม." }
val DeliveryJob.who: String get() = "#$code ${customerName ?: "ลูกค้า"}"
private val DeliveryJob.out: Boolean get() = status == "delivering"

/** งานส่งบนจอกว้าง: งานของฉัน | แผนที่และปุ่มใหญ่ | แชทกับลูกค้า · แบบ: S2-Jobs */
@Composable
fun WideJobs(list: Loader<DeliveriesResponse>) {
    val screen = LocalScreen.current
    var picked by rememberSaveable { mutableStateOf<String?>(null) }
    val d = list.data ?: return LoadingOrError(list.error) { list.load() }
    val (going, done) = d.jobs.partition { it.active }
    val active = going.sortedWith(compareBy({ if (it.out) 0 else 1 }, { it.queueNo ?: 0 }))
    val job = active.firstOrNull { it.id == picked } ?: active.firstOrNull()
    var closing by remember { mutableStateOf<DeliveryJob?>(null) }
    val step: (DeliveryJob, String) -> Unit = { j, s -> if (s == "done") closing = j else list.go({ Feedback.success() }) { if (s == "out") j.goOut() else Api.run("POST", "/shop/deliveries/${j.id}/$s") } }
    LaunchedEffect(list.error) { list.error?.let { Toast.show(it) } }
    LaunchedEffect(App.router.job) { App.router.job?.let { picked = it; App.router.job = null } }
    closing?.let { j -> DeliverSheet(j, onClose = { closing = null }) { list.load() } }
    Row(Modifier.fillMaxSize().padding(horizontal = EDGE), Arrangement.spacedBy(GAP)) {
        Column(Modifier.width(screen.list).fillMaxHeight(), Arrangement.spacedBy(10.dp)) {
            DutyCard()
            if (active.isNotEmpty()) Column(Modifier.weight(3f, fill = false).verticalScroll(rememberScrollState()), Arrangement.spacedBy(10.dp)) {
                active.forEach { j -> JobRow(j, j.id == job?.id, !list.busy, { picked = j.id }) { picked = j.id; step(j, "out") } }
            }
            Column(Modifier.weight(2f).fillMaxWidth().panel().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 14.dp)) {
                ZoneTitle("ส่งแล้ว 6 ชม. ล่าสุด", 15)
                if (done.isEmpty()) T("ยังไม่มีงานที่ส่งแล้ว", b(14), K.colors.muted, Modifier.padding(vertical = 10.dp))
                done.forEach { j ->
                    Row(Modifier.fillMaxWidth().heightIn(min = 54.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
                        T("#${j.code}", b(15, W7), maxLines = 1)
                        T(j.customerName ?: "ลูกค้า", b(14), K.colors.muted, Modifier.weight(1f), maxLines = 1)
                        j.updatedAt?.let { T(BKK.time(it), b(14), K.colors.muted) }
                        JobDoneTools(j) { list.load() }
                    }
                }
                T("เห็นเฉพาะออเดอร์ที่ร้านมอบให้คุณ", b(13), K.colors.muted, Modifier.padding(top = 8.dp))
            }
        }
        val shop = d.shop?.let { s -> if (s.lat != null && s.lng != null) Coord(s.lat, s.lng) else null }
        if (job == null) Column(Modifier.weight(1f).fillMaxHeight().panel(), Arrangement.spacedBy(12.dp, Alignment.CenterVertically), Alignment.CenterHorizontally) {
            Ic(Icons.AutoMirrored.Filled.DirectionsBike, 46.dp)
            T("ยังไม่มีงานส่ง", b(20, W7))
            T("ร้านมอบงานให้เมื่อไหร่จะขึ้นที่นี่พร้อมเสียงเตือน", b(15), K.colors.muted)
        } else if (screen.roomy) {
            JobMap(job, shop, list, Modifier.weight(1f).fillMaxHeight()) { step(job, it) }
            Talk(job, Modifier.width(330.dp).fillMaxHeight())
        } else Column(Modifier.weight(1f), Arrangement.spacedBy(GAP)) {
            JobMap(job, shop, list, Modifier.fillMaxWidth().weight(1f)) { step(job, it) }
            Talk(job, Modifier.fillMaxWidth().weight(1f))
        }
    }
}

@Composable
private fun JobRow(j: DeliveryJob, on: Boolean, enabled: Boolean, onPick: () -> Unit, onOut: () -> Unit) = Column(
    Modifier.fillMaxWidth().tap(onClick = onPick).semantics { selected = on }.box(if (on) K.colors.brandTint else K.colors.surface, 18.dp, if (on) K.colors.brand else K.colors.hair, if (on) 2.dp else 1.dp).padding(horizontal = 16.dp, vertical = 14.dp),
    Arrangement.spacedBy(6.dp),
) {
    Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
        T(j.who, b(16, W7), modifier = Modifier.weight(1f), maxLines = 1)
        if (j.out) Pill("กำลังส่ง", Tone.Brand) else Pill("รอไปส่ง")
    }
    T(j.place, b(17, W6), maxLines = 2)
    j.kmText?.let { T(it, b(14), K.colors.muted) }
    if (!j.out) BoardButton("ออกไปส่ง", dark = true, height = 48.dp, size = 16, enabled = enabled, onClick = onOut)
}

@Composable
private fun JobMap(j: DeliveryJob, shop: Coord?, list: Loader<DeliveriesResponse>, modifier: Modifier, step: (String) -> Unit) = Box(modifier.panel()) {
    val context = LocalContext.current
    val roomy = LocalScreen.current.roomy
    val lat = j.deliveryLat
    val lng = j.deliveryLng
    if (lat != null && lng != null) key(j.id) { RouteMap(shop, Coord(lat, lng), Modifier.fillMaxSize(), 170.dp) }
    else Box(Modifier.fillMaxSize().background(K.colors.fill), Alignment.Center) { T("ลูกค้าไม่ได้ปักหมุด ดูที่อยู่ด้านล่าง", b(15), K.colors.muted) }
    Column(
        Modifier.align(Alignment.BottomCenter).padding(14.dp).shadow(10.dp, RoundedCornerShape(22.dp)).fillMaxWidth().box(Color.White, 22.dp).padding(horizontal = 20.dp, vertical = 18.dp), Arrangement.spacedBy(12.dp),
    ) {
        val size = if (roomy) 26 else 20
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp)) {
            T(j.place, b(size, W7), modifier = Modifier.weight(1f), maxLines = 3)
            j.kmText?.let { T(it, b(size, W7), maxLines = 1) }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            if (lat != null && lng != null) BoardButton("นำทาง", Modifier.weight(1f), dark = true, height = 60.dp, size = 18, icon = Icons.Filled.Navigation) { context.openUrl("https://www.google.com/maps/dir/?api=1&destination=$lat,$lng") }
            BoardButton(if (j.out) "ส่งถึงแล้ว" else "ออกไปส่ง", Modifier.weight(1.6f), height = 60.dp, size = 20, enabled = !list.busy) { step(if (j.out) "done" else "out") }
        }
        JobCall(j, list)
    }
}

@Composable
private fun Talk(j: DeliveryJob, modifier: Modifier) = Column(modifier.panel()) {
    Column(Modifier.fillMaxWidth().padding(16.dp), Arrangement.spacedBy(8.dp)) {
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
            T(j.who, b(18, W7), modifier = Modifier.weight(1f).semantics { heading() }, maxLines = 1)
            j.queueNo?.let { Pill("คิว ${queueLabel(it)}", Tone.Dark) }
            val context = LocalContext.current
            j.tel?.let { t -> IconBtn(Icons.Filled.Call, "โทรหาลูกค้า") { context.openUrl("tel:$t") } }
        }
        j.items.forEach { i ->
            Row(Modifier.semantics(mergeDescendants = true) {}, Arrangement.spacedBy(8.dp)) {
                T("${i.qty}×", b(17, W7), K.colors.brandDark, Modifier.widthIn(min = 26.dp))
                T(listOf(i.name, i.optionsText.orEmpty()).filter { it.isNotEmpty() }.joinToString(" "), b(17, W6))
            }
        }
        val fg = if (j.paid) K.colors.ok else K.colors.bad
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
            Ic(if (j.paid) Icons.Filled.Check else Icons.Filled.WarningAmber, 18.dp, fg)
            T(if (j.paid) "ลูกค้าจ่ายแล้ว ไม่ต้องเก็บเงิน" else "ยังไม่จ่าย ${baht(j.total)}", b(15, W6), fg)
        }
    }
    Line()
    CompositionLocalProvider(LocalScreen provides LocalScreen.current.copy(pane = 330.dp)) {
        key(j.id) { Box(Modifier.weight(1f)) { ChatRoom(j.id, courierQuick) } }
    }
}
