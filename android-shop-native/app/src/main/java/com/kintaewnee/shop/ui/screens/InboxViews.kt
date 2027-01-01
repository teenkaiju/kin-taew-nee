package com.kintaewnee.shop.ui.screens

import android.content.Context
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Tune
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.dp
import com.kintaewnee.shop.App
import com.kintaewnee.shop.api.Api
import com.kintaewnee.shop.api.InboxPrefs
import com.kintaewnee.shop.api.ShopInbox
import com.kintaewnee.shop.auth.quiet
import com.kintaewnee.shop.launchApp
import com.kintaewnee.shop.store.Toast
import com.kintaewnee.shop.ui.BKK
import com.kintaewnee.shop.ui.components.Chip
import com.kintaewnee.shop.ui.components.CircleButton
import com.kintaewnee.shop.ui.components.EmptyNote
import com.kintaewnee.shop.ui.components.Flow
import com.kintaewnee.shop.ui.components.Hint
import com.kintaewnee.shop.ui.components.LazyPage
import com.kintaewnee.shop.ui.components.Line
import com.kintaewnee.shop.ui.components.LoadingOrError
import com.kintaewnee.shop.ui.components.PhoneTitle
import com.kintaewnee.shop.ui.components.Sheet
import com.kintaewnee.shop.ui.components.SwitchRow
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.card
import com.kintaewnee.shop.ui.components.rememberLoader
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.KType
import com.kintaewnee.shop.ui.theme.semibold

// แจ้งเตือนของร้าน (iOS: Views/InboxViews.swift · เว็บ: NotificationsPage.tsx · shared/shop-notes.ts)

/** หมวดที่ปิดเสียงไว้ จำในเครื่องให้เสียงแชทเงียบตาม */
object NotePrefs {
    private const val KEY = "muted_notes"
    private val prefs get() = App.context.getSharedPreferences("ktn.shop", Context.MODE_PRIVATE)
    fun remember(p: Map<String, Boolean>) = prefs.edit().putStringSet(KEY, p.filterValues { !it }.keys).apply()
    fun muted(category: String) = category in prefs.getStringSet(KEY, null).orEmpty()

    val labels = mapOf(
        "order" to ("ออเดอร์" to "เปิดไว้เสมอ กันพลาดออเดอร์"),
        "money" to ("การเงิน" to "คืนเงิน ยอดโอนคืน Token"),
        "chat" to ("แชท" to "ลูกค้าและแอดมินทักมา"),
        "problem" to ("ปัญหา" to "ลูกค้าแจ้งปัญหา ข้อพิพาท"),
        "promote" to ("โปรโมท" to "แบนเนอร์ โค้ด ชวนร้านเพื่อน"),
        "shop" to ("ร้าน" to "รีวิว พนักงาน วันหยุด"),
    )
    fun label(category: String) = labels[category]?.first ?: category
}

/** เรื่องเดียวกันยุบเป็นแถวเดียว */
private data class NoteRow(val note: ShopInbox.Note, val count: Int, val unread: Boolean)

private fun noteRows(notes: List<ShopInbox.Note>, category: String, fresh: Set<String>) =
    notes.filter { category == "all" || it.category == category }.groupBy { it.thread }
        .map { (_, l) -> NoteRow(l.first(), l.size, l.any { !it.read || it.id in fresh }) }

/** สิ่งที่ต้องทำปักบน · แยกหมวด · เรื่องเดียวกันยุบแถว · ตั้งการเด้งรายหมวด · root = แท็บบนมือถือ (หัวใหญ่แบบแท็บอื่น) */
@Composable
fun NotificationsPage(root: Boolean = false) {
    val inbox = rememberLoader<ShopInbox>("/shop/inbox?lang=th")
    val d = inbox.data
    var category by rememberSaveable { mutableStateOf("all") }
    var setup by remember { mutableStateOf(false) }
    // จุด "ใหม่" ยังอยู่ระหว่างเปิดหน้านี้ แม้เซิร์ฟเวอร์นับว่าอ่านแล้ว
    var fresh by remember { mutableStateOf(emptySet<String>()) }
    // เปิดดูแล้ว = อ่านแล้วทั้งหมด
    LaunchedEffect(d) {
        if (d == null) return@LaunchedEffect
        NotePrefs.remember(d.prefs)
        val new = d.notes.filter { !it.read }.map { it.id }
        if (new.isEmpty()) return@LaunchedEffect
        fresh = fresh + new
        quiet { Api.run("POST", "/notifications/read") }
        App.store.alertsSeen()
        App.session.refreshUnread()
    }
    // มีเรื่องใหม่เข้ามาระหว่างเปิดหน้านี้ค้างไว้
    LaunchedEffect(App.store.alertsUnread) { if ((App.store.alertsUnread ?: 0) > 0 && d != null) inbox.load() }

    LazyPage("แจ้งเตือนของร้าน", refresh = { inbox.load() }, gap = 0.dp, header = if (root) ({ PhoneTitle("แจ้งเตือน") }) else null) {
        if (d == null) return@LazyPage item { LoadingOrError(inbox.error) { inbox.load() } }
        if (d.todo.isNotEmpty()) item(key = "todo") { Box(Modifier.padding(bottom = 14.dp)) { TodoCard(d.todo) } }
        item(key = "chips") {
            Row(Modifier.fillMaxWidth().padding(bottom = 14.dp), Arrangement.spacedBy(8.dp)) {
                Box(Modifier.weight(1f)) {
                    Flow {
                        (listOf("all") + d.categories.filter { c -> d.notes.any { it.category == c } }).forEach { c ->
                            val new = noteRows(d.notes, c, fresh).count { it.unread }
                            Chip((if (c == "all") "ทั้งหมด" else NotePrefs.label(c)) + if (new > 0) " $new" else "", category == c) { category = c }
                        }
                    }
                }
                CircleButton(Icons.Filled.Tune, "ตั้งค่าการเด้งเตือน", 44.dp) { setup = true }
            }
        }
        val list = noteRows(d.notes, category, fresh)
        if (list.isEmpty()) item(key = "empty") { EmptyNote("ยังไม่มีแจ้งเตือน") }
        itemsIndexed(list, key = { _, r -> r.note.thread }) { i, r -> NoteLine(r, i == 0, i == list.lastIndex) }
        item(key = "keep") { Hint("เก็บไว้ ${d.days} วัน · แชท 7 วัน", Modifier.padding(top = 14.dp)) }
    }
    if (setup && d != null) InboxSetup(d, { inbox.data = inbox.data?.copy(prefs = it) }) { setup = false }
}

@Composable
private fun TodoCard(items: List<ShopInbox.Todo>) = Column(
    Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(K.colors.brandTint).padding(16.dp), Arrangement.spacedBy(10.dp),
) {
    T("ต้องทำ", KType.subheadline.semibold())
    items.forEach { t ->
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(10.dp), Alignment.CenterVertically) {
            T(t.title, KType.body.semibold(), modifier = Modifier.weight(1f))
            Box(Modifier.heightIn(min = 44.dp).tap { App.router.open(t.url) }.clip(CircleShape).background(K.colors.brand).padding(horizontal = 18.dp), Alignment.Center) {
                T(t.action, KType.subheadline.semibold(), Color.White, maxLines = 1)
            }
        }
    }
}

@Composable
private fun NoteLine(r: NoteRow, first: Boolean, last: Boolean) {
    val n = r.note
    val top = if (first) 20.dp else 0.dp
    val end = if (last) 20.dp else 0.dp
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(top, top, end, end)).background(K.colors.surface).tap { App.router.open(n.url) }.semantics(mergeDescendants = true) { if (r.unread) stateDescription = "ยังไม่อ่าน" }) {
        if (!first) Line(Modifier.padding(horizontal = 16.dp))
        Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 12.dp), Arrangement.spacedBy(10.dp)) {
            Box(Modifier.padding(top = 8.dp).size(8.dp).clip(CircleShape).background(if (r.unread) K.colors.brand else Color.Transparent))
            Column(Modifier.weight(1f), Arrangement.spacedBy(3.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                    T(n.title, if (r.unread) KType.body.semibold() else KType.body, modifier = Modifier.weight(1f, fill = false))
                    if (r.count > 1) T("${r.count} เรื่อง", KType.footnote.semibold(), K.colors.brandDark, maxLines = 1)
                }
                if (!n.body.isNullOrEmpty()) T(n.body, KType.subheadline, K.colors.muted)
                T(if (BKK.isToday(n.createdAt)) BKK.time(n.createdAt) else BKK.dayTime(n.createdAt), KType.caption, K.colors.muted)
            }
        }
    }
}

/** สวิตช์เด้งรายหมวด · ออเดอร์ปิดไม่ได้ */
@Composable
private fun InboxSetup(d: ShopInbox, saved: (Map<String, Boolean>) -> Unit, onClose: () -> Unit) {
    val prefs = remember { mutableStateMapOf<String, Boolean>().apply { putAll(d.prefs) } }
    fun save(k: String, on: Boolean) {
        prefs[k] = on
        launchApp {
            try {
                val r = Api.call<InboxPrefs>("PUT", "/shop/inbox/prefs", mapOf(k to on))
                prefs.putAll(r.prefs)
                NotePrefs.remember(r.prefs)
                saved(r.prefs)
            } catch (e: Exception) {
                prefs[k] = !on
                Toast.show(e)
            }
        }
    }
    Sheet(onClose, "เด้งเตือนเรื่องไหนบ้าง") {
        Hint("ปิดแล้วไม่เด้งและไม่มีเสียง ยังดูย้อนหลังได้ในหน้านี้")
        Column(Modifier.fillMaxWidth().card(), Arrangement.spacedBy(12.dp)) {
            d.categories.forEach { k -> SwitchRow(NotePrefs.label(k), prefs[k] ?: true, NotePrefs.labels[k]?.second, enabled = k != "order") { save(k, it) } }
        }
    }
}
