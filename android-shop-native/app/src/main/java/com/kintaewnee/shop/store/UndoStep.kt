package com.kintaewnee.shop.store

import android.os.SystemClock
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.kintaewnee.shop.App
import com.kintaewnee.shop.api.Api
import com.kintaewnee.shop.api.ApiError
import com.kintaewnee.shop.api.DeliveryJob
import com.kintaewnee.shop.api.ShopOrder
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable

/** ร้านเลื่อนสถานะแล้วย้อนกลับได้ 10 วินาที (docs/CHAT-UI.md ข้อ 13) · เซิร์ฟเวอร์เป็นคนนับและแจ้งลูกค้า แอปแค่แสดงเวลาที่เหลือ
 *  คู่กับ UndoStep.swift และ src/features/shop/undo.ts · เรียกจาก main thread อย่างเดียว */
object UndoStep {
    class Held(
        /** รหัสของขั้นนี้: ย้อนได้เฉพาะขั้นที่กด */
        val id: String,
        val order: String,
        val code: String,
        private val to: String,
        /** ครบเวลาเมื่อไหร่ (elapsedRealtime) */
        val ends: Long,
        val path: String,
    ) {
        val done: String get() = when (to) {
            "preparing" -> "รับออเดอร์แล้ว"
            "delivering" -> "ออกไปส่งแล้ว"
            "served" -> "เสิร์ฟแล้ว"
            else -> "พร้อมรับแล้ว"
        }
        /** บอกลูกค้าเมื่อย้อนไม่ทัน */
        val sorry: String get() = when (to) {
            "preparing" -> "ขอโทษ ขอตรวจสลิปอีกครั้งก่อน"
            "delivering" -> "ขอโทษ ยังไม่ได้ออกไปส่ง"
            else -> "ขอโทษ ยังไม่เสร็จ"
        }
    }

    @Serializable
    internal data class Answer(val undo: Undo? = null) {
        @Serializable data class Undo(val id: String, val to: String, val leftMs: Long)
    }

    var held by mutableStateOf<List<Held>>(emptyList())
        private set
    /** ออเดอร์ที่เพิ่งย้อนกลับ: ห้องแชทบอกว่ายังไม่ได้แจ้งลูกค้า */
    var undone by mutableStateOf<String?>(null)
        private set
    /** ย้อนไม่ทัน: ลูกค้าได้รับแจ้งแล้ว */
    var late by mutableStateOf<Held?>(null)
    /** ห้องแชทที่เปิดอยู่แสดงแถบเอง แถบลอยไม่ขึ้นซ้อน */
    var rooms by mutableIntStateOf(0)
    /** เปลี่ยนทุกครั้งที่ย้อน: หน้าที่เปิดอยู่โหลดของตัวเองใหม่ */
    var stamp by mutableIntStateOf(0)
        private set
    /** แถบลอยอยู่เหนือแถบล่างตอนนี้ */
    val floating: Boolean get() = rooms == 0 && held.isNotEmpty()

    /** ส่งคำสั่งเลื่อนสถานะ · from = สถานะบนจอ: อีกเครื่องกดไปก่อนแล้วจะไม่ข้ามขั้น */
    suspend fun send(path: String, order: String, code: String, from: String, back: String) {
        val u = Api.post<Answer>(path, mapOf("undo" to true, "from" to from)).undo
        held = held.filter { it.order != order }
        undone = null
        if (u == null) return
        held = held + Held(u.id, order, code, u.to, SystemClock.elapsedRealtime() + u.leftMs, back)
        App.scope.launch {
            delay(u.leftMs)
            held = held.filter { it.id != u.id }
        }
    }

    /** ย้อนกลับ 1 ออเดอร์หรือทั้งชุด */
    fun undo(list: List<Held>) {
        val ids = list.map { it.id }
        held = held.filter { it.id !in ids }
        App.scope.launch {
            val back = mutableListOf<Held>()
            for (h in list) try {
                Api.run("POST", h.path, mapOf("id" to h.id))
                back += h
            } catch (e: CancellationException) { throw e } catch (e: Exception) { if ((e as? ApiError)?.code == "too_late") late = h else Toast.show(e) }
            back.firstOrNull()?.let { first ->
                Feedback.success()
                undone = first.order
                Toast.show(if (back.size == 1) "ย้อน #${first.code} แล้ว ยังไม่ได้แจ้งลูกค้า" else "ย้อน ${back.size} ออเดอร์แล้ว ยังไม่ได้แจ้งลูกค้า")
            }
            stamp++
            App.store.resync()
        }
    }

    fun tell(h: Held) {
        App.scope.launch {
            try {
                Api.run("POST", "/orders/${h.order}/messages", mapOf("body" to h.sorry))
                Toast.show("ส่งข้อความแล้ว", good = true)
            } catch (e: CancellationException) { throw e } catch (e: Exception) { Toast.show(e) }
        }
    }

    /** ออกจากระบบหรือเปลี่ยนร้าน */
    fun reset() {
        held = emptyList()
        undone = null
        late = null
    }
}

/** รับออเดอร์และเลื่อนสถานะย้อนกลับได้ 10 วินาที · คำสั่งอื่นมีผลทันที */
suspend fun ShopOrder.command(action: String, body: Map<String, Any?>) {
    val path = "/shop/orders/$id"
    if (action == "confirm-payment" || action == "advance") UndoStep.send("$path/$action", id, code, status, "$path/undo")
    else Api.run("POST", "$path/$action", body)
}

/** คนส่งออกจากร้าน: ย้อนกลับได้ 10 วินาที */
suspend fun DeliveryJob.goOut() {
    val path = "/shop/deliveries/$id"
    UndoStep.send("$path/out", id, code, status, "$path/undo")
}
