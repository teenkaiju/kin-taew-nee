package com.kintaewnee.customer.ui.screens

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kintaewnee.customer.api.MenuItem
import com.kintaewnee.customer.api.OptGroup
import com.kintaewnee.customer.ui.baht
import com.kintaewnee.customer.ui.components.*
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType
import com.kintaewnee.customer.ui.theme.bold
import com.kintaewnee.customer.ui.theme.semibold
import kotlinx.coroutines.launch

// หน้าเลือกเมนูบนมือถือ: มีรูป = เต็มจอ รูปเต็มความกว้าง · ไม่มีรูป = แผ่นล่างสูงเท่าเนื้อหา
// หัวข้อ ตัวเลือก ราคาที่บวก จำเป็นไหม และเลือกได้กี่อย่าง มาจากที่ร้านตั้งทั้งหมด (options[] ของเมนู)

/** คำที่สั่งร้านบ่อย ตามประเภทร้าน · แตะแล้วไปอยู่ในหมายเหตุถึงร้าน */
fun quickNotes(cuisine: String?) = when (cuisine) {
    "ชานม กาแฟ" -> listOf("หวานน้อย", "ไม่ใส่น้ำแข็ง", "แยกน้ำแข็ง")
    "ของหวาน" -> listOf("หวานน้อย", "แยกน้ำ")
    "ก๋วยเตี๋ยว" -> listOf("ไม่ใส่ผัก", "ไม่ใส่ถั่วงอก", "แยกน้ำ")
    else -> listOf("ไม่ใส่ผัก", "เผ็ดน้อย", "แยกน้ำจิ้ม")
}

/** ต้องเลือกและเลือกได้อย่างเดียว = วงกลม · นอกนั้น = ช่องติ๊ก */
private val OptGroup.one get() = min >= 1 && max == 1

private fun rule(g: OptGroup) = when {
    g.min >= 1 && g.max > g.min -> "เลือก ${g.min} ถึง ${g.max} อย่าง"
    g.min >= 1 -> "เลือก ${g.min} อย่าง"
    g.max > 1 -> "ไม่บังคับ เลือกได้ถึง ${g.max} อย่าง"
    else -> "ไม่บังคับ เลือกได้ 1 อย่าง"
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
fun BoxScope.ItemPage(rise: Rise, item: MenuItem, cuisine: String?, open: Boolean, fav: Boolean, onFav: () -> Unit, onAdd: (List<String>, String, Int) -> Unit) = RiseLayer(rise, item.name) {
    val c = K.colors
    val haptic = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()
    var picked by remember(item.id) { mutableStateOf(setOf<String>()) }
    var quick by remember(item.id) { mutableStateOf(listOf<String>()) }
    var note by remember(item.id) { mutableStateOf("") }
    var qty by remember(item.id) { mutableIntStateOf(1) }
    val groups = item.options.orEmpty().filter { it.choices.isNotEmpty() }
    val spots = remember(item.id) { groups.associate { it.id to BringIntoViewRequester() } }
    fun count(g: OptGroup) = g.choices.count { "${g.id}:${it.id}" in picked }
    val extra = groups.flatMap { g -> g.choices.filter { "${g.id}:${it.id}" in picked } }.sumOf { it.price }
    val missing = groups.firstOrNull { count(it) < it.min }
    fun pick(g: OptGroup, key: String) {
        haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
        val mine = picked.filter { it.startsWith("${g.id}:") }.toSet()
        picked = when {
            key in picked -> if (g.one) picked else picked - key
            g.max <= 1 -> picked - mine + key
            mine.size >= g.max -> picked
            else -> picked + key
        }
    }
    val scroll = rememberScrollState()
    // เผื่อที่ให้แถบชื่อด้านบนที่ลอยทับอยู่
    val clear = with(LocalDensity.current) { 96.dp.toPx() }
    val photo = item.imageUrl != null
    val body: @Composable ColumnScope.() -> Unit = {
        Row(Modifier.fillMaxWidth().padding(start = 16.dp, end = 8.dp, bottom = 14.dp)) {
            Column(Modifier.weight(1f).padding(top = 8.dp)) {
                Text(item.name, style = KType.title2, color = c.ink, modifier = Modifier.semantics { heading() })
                Text(baht(item.price), style = KType.headline.copy(fontSize = 17.sp, lineHeight = 24.sp), color = c.ink)
                if (!item.description.isNullOrBlank()) Text(item.description, style = KType.subheadline, color = c.muted)
            }
            Box(Modifier.size(48.dp).pressable(onClick = onFav), Alignment.Center) { HeartIcon(fav, if (fav) "เอาออกจากเมนูโปรด" else "เก็บเป็นเมนูโปรด", off = c.ink) }
        }
        groups.forEach { g ->
            val n = count(g)
            OptCard(g.name, rule(g), Modifier.bringIntoViewRequester(spots.getValue(g.id)), badge = if (g.min < 1) null else n >= g.min) {
                g.choices.forEachIndexed { i, ch ->
                    val key = "${g.id}:${ch.id}"
                    val on = key in picked
                    val sold = ch.soldOut == true
                    OptRow(ch.name, if (sold) "หมด" else if (ch.price > 0) "+${baht(ch.price)}" else "", on, g.one, enabled = !sold && (on || g.max <= 1 || n < g.max), last = i == g.choices.lastIndex) { pick(g, key) }
                }
            }
        }
        OptCard("บอกร้านเพิ่ม", "ไม่บังคับ") {
            Column(Modifier.padding(top = 10.dp, bottom = 10.dp), Arrangement.spacedBy(12.dp)) {
                Chips(quickNotes(cuisine), quick) { w -> quick = if (w in quick) quick - w else quick + w }
                BareField(note, { note = it }, "พิมพ์ถึงร้าน", Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(P.tile).padding(horizontal = 14.dp, vertical = 12.dp))
            }
        }
    }
    val foot: @Composable () -> Unit = {
        val can = open && item.isAvailable
        val lack = missing?.let { g -> val left = g.min - count(g); if (left < g.min || g.min > 1) "เลือก${g.name}อีก $left" else "เลือก${g.name}ก่อน" }
        BuyBar(
            qty, { qty = it }, item.name, if (!open) "ร้านปิดอยู่" else if (!item.isAvailable) "วันนี้หมดแล้ว" else lack ?: "ใส่ตะกร้า", (item.price + extra) * qty, ready = can && missing == null, enabled = can,
        ) {
            // ยังเลือกไม่ครบ: พาไปหัวข้อที่ขาด
            if (missing != null) scope.launch { spots[missing.id]?.bringIntoView(Rect(0f, -clear, 1f, clear * 2)) }
            else onAdd(picked.toList(), (quick + note.trim()).filter { it.isNotEmpty() }.joinToString(" "), qty)
        }
    }
    if (photo) {
        val off = with(LocalDensity.current) { 190.dp.toPx() }
        val past by remember { derivedStateOf { scroll.value > off } }
        val bar by animateFloatAsState(if (past) 1f else 0f, tween(200), label = "bar")
        StatusIcons(white = !past)
        Column(Modifier.fillMaxSize().background(c.bgSoft)) {
            Box(Modifier.weight(1f)) {
                Column(Modifier.fillMaxSize().verticalScroll(scroll)) {
                    Box(Modifier.height(256.dp)) {
                        RemoteImage(item.imageUrl, Modifier.fillMaxSize(), full = true)
                        Box(Modifier.fillMaxWidth().height(110.dp).background(Brush.verticalGradient(listOf(Color.Black.copy(alpha = 0.45f), Color.Transparent))))
                        Box(Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(27.dp).offset(y = 1.dp).clip(RoundedCornerShape(topStart = 26.dp, topEnd = 26.dp)).background(c.bgSoft))
                    }
                    body()
                }
                Row(Modifier.fillMaxWidth().drawBehind { drawRect(c.bgSoft.copy(alpha = bar)) }.statusBarsPadding().padding(horizontal = 10.dp, vertical = 2.dp), verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(48.dp).pressable { rise.hide() }, Alignment.Center) {
                        Box(Modifier.size(44.dp).shadow(2.dp * (1f - bar), CircleShape).background(c.surface, CircleShape), Alignment.Center) { Icon(Icons.Filled.Close, "ปิด", Modifier.size(20.dp), tint = c.ink) }
                    }
                    Text(item.name, style = KType.headline.copy(fontSize = 17.sp), color = c.ink, textAlign = TextAlign.Center, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f).padding(end = 48.dp).graphicsLayer { alpha = bar }.clearAndSetSemantics {})
                }
            }
            foot()
        }
    } else Column(
        Modifier.align(Alignment.BottomCenter).fillMaxWidth().statusBarsPadding().padding(top = 24.dp).onSizeChanged { rise.tall = it.height }
            .clip(RoundedCornerShape(topStart = 26.dp, topEnd = 26.dp)).background(c.bgSoft),
    ) {
        Box(Modifier.fillMaxWidth().riseHandle(rise).padding(bottom = 2.dp)) {
            Grip()
            IconRound(Icons.Filled.Close, "ปิด", { rise.hide() }, Modifier.align(Alignment.TopEnd).padding(top = 10.dp, end = 10.dp), size = 48.dp, glyph = 20.dp)
        }
        Column(Modifier.weight(1f, fill = false).verticalScroll(scroll), content = body)
        foot()
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Chips(words: List<String>, on: List<String>, onTap: (String) -> Unit) =
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) { words.forEach { w -> NoteChip(w, w in on, height = 48.dp) { onTap(w) } } }

/** การ์ดหัวข้อตัวเลือก · badge: null = ไม่บังคับ false = ยังเลือกไม่ครบ true = ครบแล้ว */
@Composable
private fun OptCard(title: String, rule: String, modifier: Modifier = Modifier, badge: Boolean? = null, content: @Composable ColumnScope.() -> Unit) {
    val c = K.colors
    Column(modifier.padding(start = 16.dp, end = 16.dp, bottom = 12.dp).fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(c.surface).padding(start = 16.dp, end = 16.dp, top = 14.dp, bottom = 6.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Column(Modifier.weight(1f).semantics(mergeDescendants = true) { heading() }) {
                Text(title, style = KType.headline.copy(fontSize = 17.sp, lineHeight = 24.sp), color = c.ink)
                Text(rule, style = KType.footnote, color = c.muted)
            }
            if (badge == false) StatePill("ต้องเลือก", PillTone.Brand)
            if (badge == true) Box(Modifier.size(24.dp).clip(CircleShape).background(c.okBg), Alignment.Center) { Icon(Icons.Filled.Check, "เลือกแล้ว", Modifier.size(16.dp), tint = c.ok) }
        }
        content()
    }
}

@Composable
private fun OptRow(name: String, price: String, on: Boolean, one: Boolean, enabled: Boolean, last: Boolean, onTap: () -> Unit) {
    val c = K.colors
    Column {
        Row(
            Modifier.fillMaxWidth().then(if (one) Modifier.selectable(on, enabled, Role.RadioButton, onTap) else Modifier.toggleable(on, enabled, Role.Checkbox) { onTap() }).heightIn(min = 50.dp).alpha(if (enabled) 1f else 0.45f),
            Arrangement.spacedBy(12.dp), Alignment.CenterVertically,
        ) {
            PickMark(on, one)
            Text(name, style = KType.body, color = c.ink, modifier = Modifier.weight(1f).padding(vertical = 8.dp))
            if (price.isNotEmpty()) Text(price, style = KType.callout, color = c.muted)
        }
        if (!last) Box(Modifier.padding(start = 36.dp).fillMaxWidth().height(1.dp).background(P.rule))
    }
}

/** จำนวน + ปุ่มใส่ตะกร้าที่บอกราคารวม · ready = กดแล้วใส่ได้เลย */
@Composable
private fun BuyBar(qty: Int, onQty: (Int) -> Unit, name: String, text: String, total: Int, ready: Boolean, enabled: Boolean, onTap: () -> Unit) {
    val c = K.colors
    val bg by animateColorAsState(if (ready) c.brand else c.line, tween(Motion.CLOSE), label = "buy")
    val fg = if (ready) Color.White else c.ink.copy(alpha = 0.72f)
    val style = KType.headline.bold().copy(fontSize = 17.sp)
    val count = @Composable { QtyPill(qty, { onQty(maxOf(1, qty - 1)) }, { onQty(minOf(50, qty + 1)) }, name, width = 48.dp, height = 54.dp, soft = true, min = 1) }
    val buy: @Composable (Modifier) -> Unit = { m ->
        Row(
            m.pressable(enabled, onClick = onTap).heightIn(min = 54.dp).clip(CircleShape).drawBehind { drawRect(bg) }.padding(horizontal = 20.dp),
            Arrangement.spacedBy(8.dp), Alignment.CenterVertically,
        ) {
            Text(text, style = style, color = fg, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
            SoftPrice(total, style, fg)
        }
    }
    val box = Modifier.fillMaxWidth().shadow(8.dp, ambientColor = Color.Transparent).background(c.surface).navigationBarsPadding().imePadding().padding(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 12.dp)
    // ตัวอักษรใหญ่มาก: ปุ่มลงบรรทัดใหม่เต็มความกว้าง จะได้อ่านคำในปุ่มครบ
    if (LocalDensity.current.fontScale > 1.4f) Column(box, Arrangement.spacedBy(8.dp), Alignment.CenterHorizontally) { count(); buy(Modifier.fillMaxWidth()) }
    else Row(box, Arrangement.spacedBy(10.dp), Alignment.CenterVertically) { count(); buy(Modifier.weight(1f)) }
}

/** วงกลม = เลือกอย่างเดียว ขอบส้มหนา 7 · สี่เหลี่ยมมุมมน = ติ๊กได้หลายอย่าง พื้นส้มเครื่องหมายถูก */
@Composable
fun PickMark(on: Boolean, round: Boolean = true) {
    val c = K.colors
    val rim = Color(0xFF8E8E93)
    if (round) {
        val w by animateDpAsState(if (on) 7.dp else 1.5.dp, Motion.close(), label = "mark")
        Box(Modifier.size(24.dp).border(w, if (on) c.brand else rim, CircleShape))
    } else Box(Modifier.size(24.dp).clip(RoundedCornerShape(7.dp)).then(if (on) Modifier.background(c.brand) else Modifier.border(1.5.dp, rim, RoundedCornerShape(7.dp))), Alignment.Center) {
        if (on) Icon(Icons.Filled.Check, null, Modifier.size(18.dp), tint = Color.White)
    }
}
