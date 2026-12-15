package com.kintaewnee.customer.store

import com.kintaewnee.customer.api.Api
import kotlinx.coroutines.flow.MutableStateFlow

/** แจ้งแชทไม่เหมาะสม / บล็อกร้าน (ข้อกำหนดสโตร) · ดู docs/APP-API.md "แชทปลอดภัย" */
object Safety {
    const val CONTACT_EMAIL = "teenkaiju21@gmail.com"
    val reasons = listOf("ข้อความหยาบคายหรือคุกคาม", "สแปมหรือโฆษณา", "หลอกลวงหรือขอเงินนอกระบบ", "อื่น ๆ")

    /** เพิ่มทุกครั้งที่บล็อก/เลิกบล็อก (หน้าแรกโหลดรายชื่อร้านใหม่) */
    val blocksVersion = MutableStateFlow(0)

    suspend fun block(shopId: String) {
        Api.postUnit("/shops/$shopId/block")
        blocksVersion.value++
    }

    suspend fun unblock(shopId: String) {
        Api.delete("/shops/$shopId/block")
        blocksVersion.value++
    }

    suspend fun report(orderId: String, reason: String, messageId: String?) {
        Api.postUnit("/orders/$orderId/report", mapOf("reason" to reason, "message_id" to messageId))
    }
}
