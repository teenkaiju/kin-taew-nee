package com.kintaewnee.shop

import android.os.Build

/** ค่าตั้งของแอปร้านค้า (ไม่มีความลับ · repo เป็นสาธารณะ) */
object Config {
    /** เว็บลูกค้า (QR โต๊ะ หน้าข้อกำหนด และรูปตัวอย่าง) */
    const val CUSTOMER_ORIGIN = "https://kin-taew-nee.kintaewnee.workers.dev"

    /** เว็บร้านค้า (ลิงก์ชวนร้านเพื่อน) */
    const val SHOP_ORIGIN = "https://kin-taew-nee-shop.kintaewnee.workers.dev"

    /** API เรียกผ่านเว็บร้าน (ส่งต่อไป API กลางตัวเดียวกัน) เพื่อให้แจ้งเตือนนับเฉพาะเรื่องของร้าน
     *  แอป debug เปลี่ยนเป็นเซิร์ฟเวอร์ในเครื่องได้ (MainActivity: ktn.api_base) */
    var apiBase: String = "$SHOP_ORIGIN/api"

    /** ที่อยู่ของ API ใช้แปลงรูป "/api/img/..." */
    val apiOrigin: String get() = apiBase.removeSuffix("/api")

    /** Client ID แบบ Web ของ Google (ตัวเดียวกับเว็บ) ใช้เป็น serverClientId ของ Credential Manager */
    val googleWebClientId: String get() = BuildConfig.GOOGLE_WEB_CLIENT_ID

    const val PLATFORM = "android"

    /** ชื่อเครื่องที่แสดงในรายการเครื่องที่เข้าสู่ระบบ (≤ 60 ตัวอักษร) */
    val deviceLabel: String
        get() = "${Build.MANUFACTURER} ${Build.MODEL} · Android ${Build.VERSION.RELEASE}".take(60)
}
