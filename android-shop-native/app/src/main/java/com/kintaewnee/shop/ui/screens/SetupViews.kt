package com.kintaewnee.shop.ui.screens

import android.content.Context
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.kintaewnee.shop.App
import com.kintaewnee.shop.api.Api
import com.kintaewnee.shop.api.ShopSetup
import com.kintaewnee.shop.auth.quiet
import com.kintaewnee.shop.ui.Route
import com.kintaewnee.shop.ui.Tab
import com.kintaewnee.shop.ui.components.Chip
import com.kintaewnee.shop.ui.components.Dim
import com.kintaewnee.shop.ui.components.Flow
import com.kintaewnee.shop.ui.components.Hint
import com.kintaewnee.shop.ui.components.Ic
import com.kintaewnee.shop.ui.components.LocalScreen
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.TextBtn
import com.kintaewnee.shop.ui.components.box
import com.kintaewnee.shop.ui.foodGroups
import com.kintaewnee.shop.ui.groupsMax
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.KType
import com.kintaewnee.shop.ui.theme.W6
import com.kintaewnee.shop.ui.theme.W7
import com.kintaewnee.shop.ui.theme.b
import com.kintaewnee.shop.ui.theme.medium

// ตั้งร้านให้ครบ และหมวดในหน้าแรกของลูกค้า (คู่กับ ios-shop/.../SetupViews.swift · เว็บ SetupCard.tsx GroupPicker.tsx)

private class SetupStep(val done: Boolean, val title: String, val why: String, val menu: Boolean)

private val ShopSetup.list: List<SetupStep>
    get() = listOf(
        SetupStep(steps.menu, "เพิ่มเมนูแรก", "ลูกค้าสั่งได้เมื่อมีเมนู", true),
        SetupStep(steps.cover, "ใส่รูปหน้าร้าน", "ขึ้นในหน้าแรกของลูกค้า", false),
        SetupStep(steps.photos, "ใส่รูปเมนูอย่างน้อยครึ่งหนึ่ง", "มีรูปแล้ว $photos จาก $menus เมนู", true),
        SetupStep(steps.hours, "ตั้งเวลาเปิด-ปิด", "ร้านเปิดและปิดเองตามเวลา", false),
        SetupStep(steps.groups, "เลือกหมวดอาหาร", "ลูกค้าแตะหมวดแล้วเจอร้านนี้", false),
    )

private fun prefs() = App.context.getSharedPreferences("ktn.shop", Context.MODE_PRIVATE)

/** การ์ดบนหน้าออเดอร์ (เจ้าของร้านเท่านั้น): บอกว่าเหลืออะไร แตะแล้วไปหน้านั้น · ครบหรือกดซ่อนแล้วหายไป
 *  จอกว้างบอกทีละข้อ ไม่ให้บอร์ดถูกดันลง */
@Composable
fun SetupCard() {
    val shop = App.store.shop ?: return
    if (!App.store.isOwner) return
    var hidden by remember(shop.id) { mutableStateOf(prefs().getString("setupHidden", null) == shop.id) }
    var data by remember(shop.id) { mutableStateOf<ShopSetup?>(null) }
    LaunchedEffect(shop.id, hidden) { if (!hidden) quiet { data = Api.get("/shop/setup") } }
    val all = data?.list ?: return
    val left = all.filter { !it.done }
    if (hidden || left.isEmpty()) return
    val done = all.size - left.size
    Column(Modifier.fillMaxWidth().box(K.colors.surface, 18.dp).padding(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 6.dp)) {
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
            T("ตั้งร้านให้ครบ", b(17, W7), modifier = Modifier.weight(1f).semantics { heading() }, maxLines = 1)
            T("$done จาก ${all.size}", b(14), K.colors.muted)
            Box(
                Modifier.heightIn(min = 44.dp).widthIn(min = 44.dp).tap(label = "ซ่อนการ์ดตั้งร้านให้ครบ") {
                    prefs().edit().putString("setupHidden", shop.id).apply()
                    hidden = true
                },
                Alignment.Center,
            ) { T("ซ่อน", b(14, W6), K.colors.muted) }
        }
        Box(Modifier.fillMaxWidth().height(5.dp).background(K.colors.brandTint, CircleShape).clearAndSetSemantics {}) {
            if (done > 0) Box(Modifier.fillMaxWidth(done / all.size.toFloat()).fillMaxHeight().background(K.colors.brand, CircleShape))
        }
        (if (LocalScreen.current.wide) left.take(1) else left).forEach { s ->
            Row(
                Modifier.fillMaxWidth().heightIn(min = 54.dp).tap(scale = 0.99f) { if (s.menu) App.router.select(Tab.Menu) else App.router.push(Route.Settings) }.padding(vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(Modifier.weight(1f)) {
                    T(s.title, b(16, W6))
                    T(s.why, b(14), K.colors.muted)
                }
                Ic(Icons.AutoMirrored.Filled.KeyboardArrowRight, 20.dp, Dim)
            }
        }
    }
}

/** หมวดในหน้าแรกของลูกค้า: ปกติระบบจัดให้จากชื่อเมนู (null) · แตะเลือกเองได้ไม่เกิน groupsMax หมวด */
@Composable
fun GroupPicker(value: List<String>?, onChange: (List<String>?) -> Unit) {
    var auto by remember { mutableStateOf(emptyList<String>()) }
    LaunchedEffect(Unit) { quiet { auto = Api.get<ShopSetup>("/shop/setup").auto } }
    val now = value ?: auto
    Column(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp)) {
        T("หมวดในหน้าแรกของลูกค้า", KType.subheadline.medium())
        Flow {
            foodGroups.forEach { g ->
                Chip(g, g in now) { onChange((if (g in now) now - g else (now + g).takeLast(groupsMax)).ifEmpty { null }) }
            }
        }
        Hint(
            if (value != null) "ร้านเลือกเอง ไม่เกิน $groupsMax หมวด"
            else if (auto.isEmpty()) "ยังไม่มีเมนูที่เข้าหมวดไหน แตะเลือกหมวดของร้าน"
            else "ระบบจัดให้จากชื่อเมนู แตะเพื่อเปลี่ยนเอง",
        )
        if (value != null) TextBtn("ให้ระบบจัดให้") { onChange(null) }
    }
}
