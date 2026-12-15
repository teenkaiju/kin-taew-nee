package com.kintaewnee.customer

import android.os.Build

/** ค่าตั้งของแอป (ไม่มีความลับ · repo เป็นสาธารณะ) */
object Config {
    /** เว็บลูกค้า (ใช้แปลงที่อยู่รูป "/api/img/..." และเปิดหน้าข้อกำหนด) */
    const val SITE_ORIGIN = "https://kin-taew-nee.kintaewnee.workers.dev"

    /** API กลาง (ตัวเดียวกับเว็บ ล็อกอินแบบ Bearer token · ดู docs/APP-API.md) */
    const val API_BASE = "$SITE_ORIGIN/api"

    /** Client ID แบบ Web ของ Google (ตัวเดียวกับเว็บ) ใช้เป็น serverClientId ของ Credential Manager
     *  ตั้งใน gradle.properties ได้ (ktn.googleWebClientId) · ว่าง = ใช้ค่าจาก GET /auth/config */
    val googleWebClientId: String get() = BuildConfig.GOOGLE_WEB_CLIENT_ID

    const val PLATFORM = "android"

    /** ชื่อเครื่องที่แสดงในรายการเครื่องที่เข้าสู่ระบบ (≤ 60 ตัวอักษร) */
    val deviceLabel: String
        get() = "${Build.MANUFACTURER} ${Build.MODEL} · Android ${Build.VERSION.RELEASE}".take(60)
}
