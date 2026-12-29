package com.kintaewnee.shop.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ChatBubbleOutline
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.NotificationsNone
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import com.kintaewnee.shop.App
import com.kintaewnee.shop.api.Api
import com.kintaewnee.shop.api.DeliveriesResponse
import com.kintaewnee.shop.api.DeliveryJob
import com.kintaewnee.shop.store.Feedback
import com.kintaewnee.shop.ui.BKK
import com.kintaewnee.shop.ui.Route
import com.kintaewnee.shop.ui.components.Ic
import com.kintaewnee.shop.ui.components.Loader
import com.kintaewnee.shop.ui.components.LoadingOrError
import com.kintaewnee.shop.ui.components.Look
import com.kintaewnee.shop.ui.components.PhoneButton
import com.kintaewnee.shop.ui.components.PhonePull
import com.kintaewnee.shop.ui.components.PhoneRoot
import com.kintaewnee.shop.ui.components.PintoEmpty
import com.kintaewnee.shop.ui.components.T
import com.kintaewnee.shop.ui.components.box
import com.kintaewnee.shop.ui.components.rememberLoader
import com.kintaewnee.shop.ui.tap
import com.kintaewnee.shop.ui.theme.K
import com.kintaewnee.shop.ui.theme.W6
import com.kintaewnee.shop.ui.theme.W7
import com.kintaewnee.shop.ui.theme.b
import kotlinx.coroutines.delay
import com.kintaewnee.shop.ui.components.LocalBarRoom
import androidx.compose.foundation.layout.PaddingValues

/** แชทของพนักงานส่ง: ลูกค้าของงานที่ร้านมอบให้เท่านั้น ข้อความล่าสุดอยู่บน · คู่กับ JobChats.swift และ CourierChatPage.tsx */
@Composable
fun JobChats() {
    val list = rememberLoader<DeliveriesResponse>("/shop/deliveries")
    val owner = LocalLifecycleOwner.current
    LaunchedEffect(owner) {
        owner.repeatOnLifecycle(Lifecycle.State.STARTED) {
            while (true) {
                delay(10_000)
                list.load()
            }
        }
    }
    OnShopLive { list.load() }
    val jobs = list.data?.jobs
    LaunchedEffect(jobs) { if (jobs != null) App.store.show(jobs) }
    PhoneRoot("แชท") {
        PhonePull({ list.load() }, Modifier.weight(1f)) {
            LazyColumn(Modifier.fillMaxSize().background(K.colors.surface), contentPadding = PaddingValues(bottom = LocalBarRoom.current)) {
                if (jobs == null) item("load") { LoadingOrError(list.error) { list.load() } }
                else {
                    if (jobs.isEmpty()) item("empty") { PintoEmpty("ยังไม่มีแชท", "ร้านมอบงานให้แล้วจะคุยกับลูกค้าได้ที่นี่") }
                    items(jobs.sortedByDescending { it.lastChatAt }, key = { it.id }) { j ->
                        ChatLine(j.customerName ?: "ลูกค้า", "#${j.code}", if (j.lastChatAt > 0) BKK.relative(j.lastChatAt) else "", j.chatLast, "ยังไม่มีข้อความ", j.chatUnread, 0, j.status) { App.router.push(Route.Chat(j.id)) }
                    }
                    if (jobs.isNotEmpty()) item("note") { T("คุยได้เฉพาะลูกค้าของงานที่ร้านมอบให้คุณ เจ้าของร้านเห็นแชทนี้ด้วย", b(13), K.colors.muted, Modifier.padding(16.dp)) }
                }
            }
        }
    }
}

/** ลูกค้าทักล่าสุดและยังไม่ได้ตอบ: เห็นในการ์ดงาน แตะแล้วเปิดห้องแชท */
@Composable
fun JobSaid(j: DeliveryJob) {
    val last = j.chatLast?.takeIf { !it.mine } ?: return
    Row(
        Modifier.fillMaxWidth().heightIn(min = 48.dp).tap(scale = 0.99f, label = "เปิดแชท") { App.router.push(Route.Chat(j.id)) }.semantics(mergeDescendants = true) {}
            .box(if (j.chatUnread > 0) K.colors.brandTint else K.colors.fill, 14.dp).padding(horizontal = 12.dp, vertical = 10.dp),
        Arrangement.spacedBy(8.dp), Alignment.CenterVertically,
    ) {
        Ic(Icons.Filled.ChatBubbleOutline, 18.dp, K.colors.ink)
        T("ลูกค้า: ${last.body}", b(15, W6), modifier = Modifier.weight(1f), maxLines = 3)
        T(BKK.time(last.at), b(13), K.colors.muted, maxLines = 1)
    }
}

/** ถึงจุดส่งแล้ว: เรียกลูกค้าออกมารับ (ลูกค้าได้แจ้งเตือนครั้งเดียว) · ไม่กดก็ส่งต่อได้ */
@Composable
fun JobCall(j: DeliveryJob, list: Loader<DeliveriesResponse>) {
    if (j.status != "delivering") return
    val at = j.arrivedAt
    if (at != null) Row(Modifier.heightIn(min = 44.dp).semantics(mergeDescendants = true) {}, Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
        Ic(Icons.Filled.Check, 19.dp, K.colors.ok)
        T("เรียกลูกค้าแล้ว ${BKK.time(at)} น.", b(15, W7), K.colors.ok)
    } else PhoneButton("ถึงแล้ว เรียกลูกค้ามารับ", look = Look.Line, icon = Icons.Filled.NotificationsNone, height = 50.dp, enabled = !list.busy) {
        list.go({ Feedback.success() }) { Api.run("POST", "/shop/deliveries/${j.id}/here") }
    }
}
