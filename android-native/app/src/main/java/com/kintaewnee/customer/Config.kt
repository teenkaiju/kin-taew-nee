package com.kintaewnee.customer

import android.os.Build

/** ค่าตั้งของแอป (ไม่มีความลับ · repo เป็นสาธารณะ) */
object Config {
    /** เว็บลูกค้า (ใช้แปลงที่อยู่รูป "/api/img/..." และเปิดหน้าข้อกำหนด) */
    var SITE_ORIGIN = "https://kin-taew-nee.kintaewnee.workers.dev"
        private set

    /** แอป debug เปลี่ยนไปต่อเซิร์ฟเวอร์ในเครื่องตอนทดสอบ (MainActivity: ktn.origin) */
    fun useOrigin(origin: String) { if (BuildConfig.TEST_HOOKS) SITE_ORIGIN = origin }

    /** API กลาง (ตัวเดียวกับเว็บ ล็อกอินแบบ Bearer token · ดู docs/APP-API.md) */
    val API_BASE get() = "$SITE_ORIGIN/api"

    /** Client ID แบบ Web ของ Google (ตัวเดียวกับเว็บ) ใช้เป็น serverClientId ของ Credential Manager
     *  ตั้งใน gradle.properties ได้ (ktn.googleWebClientId) · ว่าง = ใช้ค่าจาก GET /auth/config */
    val googleWebClientId: String get() = BuildConfig.GOOGLE_WEB_CLIENT_ID

    const val PLATFORM = "android"

    /** ชื่อเครื่องที่แสดงในรายการเครื่องที่เข้าสู่ระบบ (≤ 60 ตัวอักษร) */
    val deviceLabel: String
        get() = "${Build.MANUFACTURER} ${Build.MODEL} · Android ${Build.VERSION.RELEASE}".take(60)
}
