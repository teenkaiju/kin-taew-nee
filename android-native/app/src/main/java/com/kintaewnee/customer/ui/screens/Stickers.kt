package com.kintaewnee.customer.ui.screens

import android.content.Context
import androidx.activity.compose.BackHandler
import androidx.annotation.DrawableRes
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.SentimentSatisfied
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.kintaewnee.customer.R
import com.kintaewnee.customer.api.ChatQuote
import com.kintaewnee.customer.ui.theme.K
import com.kintaewnee.customer.ui.theme.KType
import com.kintaewnee.customer.ui.theme.semibold

// สติกเกอร์ปิ่นโตและข้อความด่วนในแชท (docs/CHAT-UI.md ข้อ 9–10) · คู่กับ Stickers.swift และ Stickers.tsx
// ไฟล์นี้เหมือนกันทั้งแอปลูกค้าและแอปร้าน · รูปใน res/drawable/sticker_* สร้างจาก android-native/stickers.py

/** รหัสและชื่อตรงกับ shared/stickers.ts */
enum class Sticker(val title: String, @DrawableRes val art: Int) {
    Hello("สวัสดี", R.drawable.sticker_hello),
    Thanks("ขอบคุณนะ", R.drawable.sticker_thanks),
    Ok("โอเค", R.drawable.sticker_ok),
    Wait("รอแป๊บนะ", R.drawable.sticker_wait),
    Cooking("กำลังทำ", R.drawable.sticker_cooking),
    Done("เสร็จแล้ว", R.drawable.sticker_done),
    Coming("กำลังไป", R.drawable.sticker_coming),
    Here("ถึงแล้ว", R.drawable.sticker_here),
    Yummy("อร่อยมาก", R.drawable.sticker_yummy),
    Hungry("หิวแล้ว", R.drawable.sticker_hungry),
    Sorry("ขอโทษนะ", R.drawable.sticker_sorry),
    Nevermind("ไม่เป็นไร", R.drawable.sticker_nevermind);

    val code: String get() = name.lowercase(java.util.Locale.ROOT)
    /** ข้อความที่รายการแชท แอปรุ่นเก่า และโปรแกรมอ่านจออ่านได้ */
    val text: String get() = "สติกเกอร์ $title"

    companion object {
        /** รหัสที่แอปรุ่นนี้ไม่รู้จัก = null ห้องแสดงชื่อเป็นข้อความธรรมดา */
        fun of(code: String?): Sticker? = code?.let { c -> entries.firstOrNull { it.code == c } }
    }
}

/** รูปสติกเกอร์ · said = false เมื่อมีคำบอกอยู่แล้วข้าง ๆ */
@Composable
fun StickerArt(sticker: Sticker, width: Dp = 116.dp, said: Boolean = true) =
    Image(painterResource(sticker.art), if (said) sticker.text else null, Modifier.width(width).aspectRatio(168f / 184f))

/** สติกเกอร์ในห้อง ไม่มีกรอบข้อความ · quote = ข้อความเดิมที่ตอบ */
@Composable
fun StickerSaid(sticker: Sticker, mine: Boolean, quote: ChatQuote?, actions: ChatActions, who: (ChatQuote) -> String) =
    Column(verticalArrangement = Arrangement.spacedBy(6.dp), horizontalAlignment = if (mine) Alignment.End else Alignment.Start) {
        if (quote != null) QuoteBox(quote, who(quote), null, actions)
        StickerArt(sticker)
    }

/** ปุ่มหน้ายิ้มท้ายช่องพิมพ์: เปิดแผงสติกเกอร์แทนแป้นพิมพ์ */
@Composable
fun StickerButton(open: Boolean, modifier: Modifier = Modifier, onOpen: (Boolean) -> Unit) {
    val keys = LocalFocusManager.current
    BackHandler(open) { onOpen(false) }
    Box(
        modifier.size(46.dp).clip(CircleShape).clickable(role = Role.Button) {
            if (!open) keys.clearFocus()
            onOpen(!open)
        },
        Alignment.Center,
    ) { Icon(Icons.Outlined.SentimentSatisfied, if (open) "ปิดสติกเกอร์" else "สติกเกอร์", Modifier.size(24.dp), if (open) K.colors.brand else K.colors.muted) }
}

/** ที่ใช้ล่าสุด 8 แบบ เก็บในเครื่อง */
private object Recent {
    private fun prefs(ctx: Context) = ctx.getSharedPreferences("ktn.stickers", Context.MODE_PRIVATE)
    fun list(ctx: Context): List<Sticker> = prefs(ctx).getString("recent", null).orEmpty().split(",").mapNotNull { Sticker.of(it) }
    fun add(ctx: Context, s: Sticker) = prefs(ctx).edit().putString("recent", (listOf(s) + list(ctx).filter { it != s }).take(8).joinToString(",") { it.code }).apply()
}

/** แตะแล้วส่งทันที แผงยังเปิดอยู่ */
@Composable
fun StickerPanel(onPick: (Sticker) -> Unit) {
    val ctx = LocalContext.current
    val haptic = LocalHapticFeedback.current
    var recent by remember { mutableStateOf(false) }
    // จำไว้ตอนเปิดแผง: แตะแล้วปุ่มไม่สลับที่ใต้นิ้ว
    val used = remember { Recent.list(ctx) }
    val list = if (recent) used else Sticker.entries
    Column(Modifier.widthIn(max = 820.dp).fillMaxWidth().padding(horizontal = 12.dp), Arrangement.spacedBy(4.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            Tab("ทั้งหมด", !recent) { recent = false }
            Tab("ใช้ล่าสุด", recent) { recent = true }
        }
        if (list.isEmpty()) Box(Modifier.fillMaxWidth().height(80.dp), Alignment.Center) { Text("สติกเกอร์ที่ส่งจะขึ้นที่นี่", style = KType.footnote, color = K.colors.muted) }
        else LazyVerticalGrid(GridCells.Adaptive(72.dp), Modifier.fillMaxWidth().heightIn(max = 264.dp), verticalArrangement = Arrangement.spacedBy(4.dp), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            items(list, key = { it.code }) { s ->
                Box(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).clickable(role = Role.Button) {
                        haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                        Recent.add(ctx, s)
                        onPick(s)
                    }.padding(vertical = 6.dp),
                    Alignment.Center,
                ) { StickerArt(s, 68.dp) }
            }
        }
    }
}

@Composable
private fun Tab(title: String, on: Boolean, onClick: () -> Unit) = Box(Modifier.height(48.dp).clip(CircleShape).selectable(on, role = Role.Tab, onClick = onClick), Alignment.Center) {
    Box(Modifier.height(36.dp).clip(CircleShape).then(if (on) Modifier.background(K.colors.brandTint) else Modifier).padding(horizontal = 14.dp), Alignment.Center) {
        Text(title, style = KType.subheadline.semibold(), color = if (on) K.colors.brand else K.colors.muted)
    }
}

/** ข้อความด่วนตามสถานะออเดอร์ (เซิร์ฟเวอร์เลือกให้ shared/chat-quick.ts) · แตะแล้วส่งทันที · จอแคบขึ้นแถวใหม่ เกิน 3 แถวเลื่อนในกล่อง */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun QuickChips(list: List<String>, onPick: (String) -> Unit) {
    val c = K.colors
    FlowRow(
        Modifier.widthIn(max = 820.dp).fillMaxWidth().heightIn(max = 148.dp).verticalScroll(rememberScrollState()).padding(horizontal = 16.dp).semantics { contentDescription = "ข้อความด่วน" },
        Arrangement.spacedBy(8.dp), Arrangement.spacedBy(8.dp),
    ) {
        list.forEach { q ->
            Box(Modifier.height(44.dp).clip(CircleShape).clickable(role = Role.Button) { onPick(q) }, Alignment.Center) {
                Box(Modifier.height(40.dp).clip(CircleShape).background(c.surface).border(1.dp, c.line, CircleShape).padding(horizontal = 16.dp), Alignment.Center) {
                    Text(q, style = KType.subheadline, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
        }
    }
}
