package com.kintaewnee.customer.store

import com.kintaewnee.customer.api.Api
import com.kintaewnee.customer.api.OrderDetail
import com.kintaewnee.customer.api.OrderRow
import com.kintaewnee.customer.api.OrdersResponse
import com.kintaewnee.customer.ui.Labels
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update

/**
 * ออเดอร์ของฉันที่ใช้ร่วมกันหลายที่: แท็บออเดอร์ ตัวเลขบนแถบล่าง และแถบ "กำลังทำ" หน้าแรก (เหมือน iOS Store/OrdersStore.swift)
 * มีออเดอร์ค้าง = ดูใหม่ทุก 20 วินาที · ไม่มี = ดูเฉพาะตอนเปิดแอป สลับแท็บ หรือสั่งใหม่ (ไม่เปลืองโควตาเซิร์ฟเวอร์)
 */
object OrdersStore {
    data class State(
        val rows: List<OrderRow>? = null,
        /** รายละเอียดออเดอร์ที่ยังไม่จบ (คิว เวลารอ) · ไม่เกิน 3 ใบล่าสุด */
        val details: Map<String, OrderDetail> = emptyMap(),
        val error: String? = null,
    ) {
        val active get() = rows.orEmpty().filter { it.status !in DONE }
        val past get() = rows.orEmpty().filter { it.status in DONE }

        /** ออเดอร์ที่ขึ้นแถบหน้าแรก: พร้อมรับก่อน แล้วที่กำลังทำ แล้วที่ยังไม่จ่าย */
        val hero get() = active.minByOrNull { RANK[it.status] ?: 4 }
    }

    val DONE = setOf("completed", "cancelled", "rejected")
    val UNPAID = setOf("pending_payment", "awaiting_slip")
    private val RANK = mapOf("ready" to 0, "delivered" to 0, "served" to 0, "delivering" to 1, "preparing" to 2, "slip_review" to 3)

    private val _state = MutableStateFlow(State())
    val state: StateFlow<State> = _state
    private val _pokes = MutableStateFlow(0)
    /** เปลี่ยนเลข = มีเรื่องใหม่ ให้เริ่มดูรอบใหม่ทันที */
    val pokes: StateFlow<Int> = _pokes

    fun poke() = _pokes.update { it + 1 }
    fun reset() { _state.value = State() }

    suspend fun refresh() {
        try {
            val rows = Api.get<OrdersResponse>("/orders").orders
            _state.update { it.copy(rows = rows, error = null) }
            LiveOrders.settle(rows)
            val found = _state.value.active.filter { it.status !in UNPAID }.take(3).mapNotNull { o ->
                val d = try { Api.get<OrderDetail>("/orders/${o.id}") } catch (e: CancellationException) { throw e } catch (e: Exception) { _state.value.details[o.id] }
                d?.let { o.id to it }
            }.toMap()
            _state.update { it.copy(details = found) }
            found.values.forEach { LiveOrders.apply(it) }
        } catch (e: CancellationException) { throw e } catch (e: Exception) { _state.update { it.copy(error = e.message) } }
    }

    /** ดูต่อเนื่องจนไม่มีออเดอร์ค้าง */
    suspend fun watch() {
        while (true) {
            refresh()
            if (_state.value.active.isEmpty()) return
            delay(20_000)
        }
    }
}

val OrderRow.unpaid get() = status in OrdersStore.UNPAID
private val QTY = Regex(" x(\\d+)$")
/** "ข้าวมันไก่ต้ม x2 · น้ำเก๊กฮวย x1" → "ข้าวมันไก่ต้ม ×2, น้ำเก๊กฮวย ×1" */
val OrderRow.items get() = itemSummary.orEmpty().split(" · ").joinToString(", ") { it.replace(QTY, " ×$1") }

/** คำสั้นของสถานะที่ใช้ในแถบหน้าแรก การ์ดออเดอร์ และหน้าติดตาม */
object OrderWords {
    fun title(status: String, method: String) = when (status) {
        "pending_payment" -> "รอจ่ายเงิน"
        "awaiting_slip" -> "รอแนบสลิป"
        "slip_review" -> "รอร้านรับ"
        "preparing" -> "กำลังทำ"
        "ready" -> if (method == "pickup") "พร้อมรับ" else "อาหารพร้อมแล้ว"
        "delivering" -> "กำลังไปส่ง"
        "delivered" -> "ส่งถึงแล้ว"
        "served" -> "เสิร์ฟแล้ว"
        else -> Labels.status(status)
    }

    fun queue(no: Int?) = no?.let { "คิว $it" }
}
