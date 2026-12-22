package com.kintaewnee.customer.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.UnfoldMore
import androidx.compose.material.icons.outlined.AccessTime
import androidx.compose.material.icons.outlined.ConfirmationNumber
import androidx.compose.material.icons.outlined.Place
import androidx.compose.material.icons.outlined.Restaurant
import androidx.compose.material.icons.outlined.ShoppingBag
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.kintaewnee.customer.api.Quote
import com.kintaewnee.customer.api.ShopDetail
import com.kintaewnee.customer.store.CartLine
import com.kintaewnee.customer.ui.baht
import com.kintaewnee.customer.ui.components.ErrorBanner
import com.kintaewnee.customer.ui.components.Hair
import com.kintaewnee.customer.ui.components.Kind
import com.kintaewnee.customer.ui.components.MapPoint
import com.kintaewnee.customer.ui.components.Press
import com.kintaewnee.customer.ui.components.SoftPrice
import com.kintaewnee.customer.ui.components.T
import com.kintaewnee.customer.ui.components.TwoPinMap
import com.kintaewnee.customer.ui.components.W5
import com.kintaewnee.customer.ui.components.W6
import com.kintaewnee.customer.ui.components.W7
import com.kintaewnee.customer.ui.components.WideButton
import com.kintaewnee.customer.ui.components.b
import com.kintaewnee.customer.ui.components.box
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType

/** บรรทัดจุดส่งหรือเวลารับในช่องตะกร้า · bad = ยังสั่งไม่ได้จนกว่าจะใส่ */
class PlaceLine(val title: String, val sub: String, val bad: Boolean, val action: String)

/** จอกว้าง: ตะกร้าและการสั่งในช่องขวาของหน้าร้าน (แบบ C2-Shop) · ค่าทั้งหมดอยู่ใน CheckoutScreen */
@Composable
fun CartPanel(
    shop: ShopDetail.Shop?, lines: List<CartLine>, onQty: (CartLine, Int) -> Unit, onClear: () -> Unit,
    method: String, setMethod: (String) -> Unit, home: MapPoint?, place: PlaceLine, onPlace: () -> Unit, table: String, setTable: (String) -> Unit,
    code: String?, codes: Int, quote: Quote?, onCode: () -> Unit, clearCode: () -> Unit,
    diet: String?, sendDiet: Boolean, setSendDiet: (Boolean) -> Unit,
    payshop: Boolean, payMethod: String, setPay: (String) -> Unit, total: Int, error: String?, label: String, enabled: Boolean, press: Press, onOrder: () -> Unit,
) = BoxWithConstraints(Modifier.fillMaxSize()) {
    val c = K.colors
    // แป้นพิมพ์เปิดหรือจอเตี้ย: ซ่อนแผนที่แล้วเลื่อนได้ทั้งช่อง
    val short = maxHeight < 540.dp
    val linesMax = if (maxHeight < 740.dp) 190.dp else 260.dp
    Column(
        Modifier.fillMaxSize().then(if (short || lines.isEmpty()) Modifier.verticalScroll(rememberScrollState()) else Modifier).padding(start = 16.dp, end = 16.dp, top = 14.dp, bottom = 16.dp),
        Arrangement.spacedBy(10.dp),
    ) {
        Row(Modifier.fillMaxWidth().heightIn(min = 30.dp), verticalAlignment = Alignment.CenterVertically) {
            T("ตะกร้า", b(20, W7), modifier = Modifier.weight(1f).semantics { heading() })
            if (lines.isNotEmpty()) T("ล้าง", b(14, W6), c.muted, Modifier.clip(CircleShape).clickable(onClickLabel = "ล้างตะกร้า", onClick = onClear).padding(horizontal = 12.dp, vertical = 8.dp))
        }
        if (lines.isEmpty()) {
            Column(Modifier.fillMaxWidth().padding(vertical = 120.dp), Arrangement.spacedBy(10.dp), Alignment.CenterHorizontally) {
                Icon(Icons.Outlined.ShoppingBag, null, tint = c.muted, modifier = Modifier.size(34.dp))
                T(if (shop?.isOpen == false) "ร้านปิดอยู่ ยังสั่งไม่ได้" else "แตะ + ที่เมนูเพื่อใส่ตะกร้า", KType.subheadline, c.muted, align = TextAlign.Center)
            }
            return@Column
        }
        Column(Modifier.fillMaxWidth().then(if (short) Modifier else Modifier.heightIn(max = linesMax).verticalScroll(rememberScrollState())), Arrangement.spacedBy(10.dp)) {
            lines.forEach { l -> Line(l) { onQty(l, it) } }
        }
        Methods(shop, method, setMethod)
        val at = shop?.let { s -> if (s.lat != null && s.lng != null) MapPoint(s.lat, s.lng) else null }
        if (!short) Box(Modifier.fillMaxWidth().weight(1f)) {
            TwoPinMap(at, home.takeIf { method == "delivery" }, Modifier.fillMaxSize())
            if (method == "delivery") Box(
                Modifier.align(Alignment.BottomStart).padding(start = 8.dp, bottom = 20.dp).height(44.dp).shadow(3.dp, CircleShape).background(c.surface).clickable(onClick = onPlace).padding(horizontal = 14.dp), Alignment.Center,
            ) { T(if (home == null) "ปักหมุดที่ส่ง" else "ย้ายหมุด", b(14, W6)) }
        }
        if (method == "dinein") TableField(table, setTable) else InfoRow(if (method == "delivery") Icons.Outlined.Place else Icons.Outlined.AccessTime, place, onPlace)
        CodeRow(code, codes, quote, onCode, clearCode)
        if (diet != null) Row(Modifier.fillMaxWidth().toggleable(sendDiet, role = Role.Switch, onValueChange = setSendDiet), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
            T("ส่งข้อมูลการกินให้ร้าน: $diet", b(13), modifier = Modifier.weight(1f), lines = 2)
            Switch(sendDiet, null, colors = SwitchDefaults.colors(checkedTrackColor = c.brand, checkedThumbColor = Color.White))
        }
        Hair()
        ErrorBanner(error)
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                T(priceLine(quote, method), b(13), c.muted)
                PayPicker(payshop, payMethod, setPay)
            }
            SoftPrice(total, b(34, W7), c.ink)
        }
        WideButton(label, kind = Kind.Brand, height = 56.dp, size = 18, enabled = enabled, press = press, busyText = "กำลังสร้างออเดอร์…", onClick = onOrder)
    }
}

private fun priceLine(q: Quote?, method: String): String {
    if (q == null) return "ราคาจากเมนู ยังไม่รวมค่าส่งและส่วนลด"
    val off = q.discount + (q.promoDiscount ?: 0)
    return listOfNotNull(
        "อาหาร ${baht(q.subtotal)}",
        (if (q.freeDelivery == true) "ส่งฟรี" else "ส่ง ${baht(q.deliveryFee)}").takeIf { method == "delivery" },
        "ลด ${baht(off)}".takeIf { off > 0 },
    ).joinToString(" ")
}

@Composable
private fun Line(l: CartLine, onQty: (Int) -> Unit) {
    val c = K.colors
    Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            T(l.name + if (l.choiceText.isEmpty()) "" else " ${l.choiceText}", b(16, W6), lines = 3)
            if (l.note.isNotEmpty()) T(l.note, b(13, W6), c.brandDark, lines = 2)
            SoftPrice(l.unitPrice * l.qty, b(15, W6), c.ink)
        }
        Row(Modifier.size(128.dp, 44.dp).box(c.surface, 22.dp, c.line), verticalAlignment = Alignment.CenterVertically) {
            Step(Icons.Filled.Remove, "ลด ${l.name}", true) { onQty(l.qty - 1) }
            T("${l.qty}", b(15, W6), modifier = Modifier.weight(1f), align = TextAlign.Center)
            Step(Icons.Filled.Add, "เพิ่มอีก ${l.name}", l.qty < 50) { onQty(l.qty + 1) }
        }
    }
}

@Composable
private fun Step(icon: ImageVector, label: String, enabled: Boolean, onClick: () -> Unit) =
    Box(Modifier.size(44.dp).clip(CircleShape).clickable(enabled, onClick = onClick), Alignment.Center) { Icon(icon, label, tint = if (enabled) K.colors.ink else K.colors.muted, modifier = Modifier.size(18.dp)) }

@Composable
private fun Methods(shop: ShopDetail.Shop?, method: String, setMethod: (String) -> Unit) {
    val m = shop?.methods ?: return
    val c = K.colors
    Row(Modifier.fillMaxWidth().box(c.fill, 12.dp).padding(3.dp), Arrangement.spacedBy(4.dp)) {
        listOf("pickup" to "รับที่ร้าน", "delivery" to "ร้านส่ง", "dinein" to "กินที่ร้าน").filter { m.has(it.first) }.forEach { (k, title) ->
            val on = method == k
            Box(
                Modifier.weight(1f).height(40.dp).then(if (on) Modifier.shadow(2.dp, RoundedCornerShape(9.dp)).background(c.surface) else Modifier.clip(RoundedCornerShape(9.dp)))
                    .selectable(on, role = Role.Tab) { setMethod(k) },
                Alignment.Center,
            ) { T(title, b(14, if (on) W6 else W5), if (on) c.ink else c.muted, lines = 1) }
        }
    }
}

@Composable
private fun InfoRow(icon: ImageVector, p: PlaceLine, onClick: () -> Unit) {
    val c = K.colors
    Row(Modifier.fillMaxWidth().heightIn(min = 44.dp).clip(RoundedCornerShape(10.dp)).clickable(onClick = onClick), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
        Icon(icon, null, tint = c.ink, modifier = Modifier.size(20.dp))
        Column(Modifier.weight(1f)) {
            T(p.title, b(15, W6), lines = 2)
            T(p.sub, b(13), if (p.bad) c.bad else c.muted, lines = 1)
        }
        T(p.action, b(14, W6), c.brand)
    }
}

@Composable
private fun TableField(table: String, setTable: (String) -> Unit) {
    val c = K.colors
    val focus = LocalFocusManager.current
    Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
        Icon(Icons.Outlined.Restaurant, null, tint = c.ink, modifier = Modifier.size(20.dp))
        T("เลขโต๊ะ", b(15, W6))
        BasicTextField(
            table, { setTable(it.take(20)) }, Modifier.width(110.dp).semantics { contentDescription = "เลขโต๊ะ" }, singleLine = true, textStyle = b(17, W7).copy(color = c.ink, textAlign = TextAlign.Center), cursorBrush = SolidColor(c.brand),
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done), keyboardActions = KeyboardActions(onDone = { focus.clearFocus() }),
            decorationBox = { inner -> Box(Modifier.fillMaxWidth().height(44.dp).box(c.fill, 12.dp), Alignment.Center) { if (table.isEmpty()) T("เช่น 5", b(15), c.muted); inner() } },
        )
    }
}

@Composable
private fun CodeRow(code: String?, codes: Int, quote: Quote?, onCode: () -> Unit, clear: () -> Unit) {
    val c = K.colors
    Row(
        Modifier.fillMaxWidth().heightIn(min = 36.dp).clip(RoundedCornerShape(10.dp)).then(if (code == null) Modifier.clickable(onClick = onCode) else Modifier),
        Arrangement.spacedBy(8.dp), Alignment.CenterVertically,
    ) {
        Icon(Icons.Outlined.ConfirmationNumber, null, tint = c.ink, modifier = Modifier.size(20.dp))
        if (code == null) {
            T(if (codes == 0) "ใส่โค้ดส่วนลด" else "ใส่โค้ดส่วนลด มี $codes โค้ดให้เลือก", b(14, W6), modifier = Modifier.weight(1f), lines = 1)
            Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, null, tint = c.muted, modifier = Modifier.size(20.dp))
        } else {
            val bad = quote?.discountError
            T(bad ?: if ((quote?.discount ?: 0) > 0) "$code ลด ${baht(quote?.discount ?: 0)} แล้ว" else code, b(14, W6), if (bad == null) c.ok else c.bad, Modifier.weight(1f), 2)
            T("เอาออก", b(14, W6), c.muted, Modifier.clip(CircleShape).clickable(onClick = clear).padding(horizontal = 10.dp, vertical = 8.dp))
        }
    }
}

/** วิธีจ่าย: ปกติพร้อมเพย์ · ร้านที่รับเป๋าตังแตะเปลี่ยนได้ */
@Composable
private fun PayPicker(payshop: Boolean, pay: String, setPay: (String) -> Unit) {
    val c = K.colors
    if (!payshop) return T("จ่ายพร้อมเพย์เข้าร้าน", b(13), c.muted)
    var open by remember { mutableStateOf(false) }
    Box {
        Row(Modifier.heightIn(min = 32.dp).clip(RoundedCornerShape(8.dp)).clickable(onClickLabel = "เปลี่ยนวิธีจ่าย") { open = true }, Arrangement.spacedBy(4.dp), Alignment.CenterVertically) {
            T(if (pay == "payshop") "จ่ายในแอปเป๋าตัง" else "จ่ายพร้อมเพย์เข้าร้าน", b(13, W6), c.brandDark, lines = 1)
            Icon(Icons.Filled.UnfoldMore, null, tint = c.brandDark, modifier = Modifier.size(16.dp))
        }
        DropdownMenu(open, { open = false }, containerColor = c.surface) {
            listOf("promptpay" to "พร้อมเพย์ + แนบสลิป", "payshop" to "จ่ายตรงกับร้าน (เป๋าตัง)").forEach { (k, t) ->
                DropdownMenuItem(text = { T(t, b(15, if (pay == k) W6 else W5)) }, onClick = { setPay(k); open = false })
            }
        }
    }
}
