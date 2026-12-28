package com.kintaewnee.customer.store

import com.kintaewnee.customer.BuildConfig
import com.kintaewnee.customer.api.Api
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.serialization.Serializable
import android.content.Context
import android.net.Uri
import com.kintaewnee.customer.AppState

/** เวอร์ชันขั้นต่ำจากหลังบ้าน (`GET /app/version` · แอดมินตั้งที่หน้า "สถานะระบบ" · ดู shared/app-version.ts) */
@Serializable
data class AppVersionRule(
    val minVersion: String = "", val storeUrl: String = "",
    /** เวอร์ชันล่าสุดในสโตร์ (ไม่บังคับ) และสิ่งที่เปลี่ยน บรรทัดละเรื่อง */
    val latestVersion: String? = null, val notes: String? = null,
) {
    /** เปิดเฉพาะหน้าแอปบน Google Play (กันลิงก์แปลก) */
    val store: Uri? get() = runCatching { Uri.parse(storeUrl) }.getOrNull()?.takeIf { it.scheme == "https" && it.host == "play.google.com" }
}

@Serializable
data class AppVersionsResponse(val ios: AppVersionRule = AppVersionRule(), val android: AppVersionRule = AppVersionRule())

object AppUpdate {
    /** เวอร์ชันของแอปในเครื่อง (versionName) */
    val current: String get() = BuildConfig.VERSION_NAME

    private val _required = MutableStateFlow<AppVersionRule?>(null)
    /** ไม่ใช่ null = เวอร์ชันนี้เก่ากว่าขั้นต่ำ ต้องอัปเดตก่อนใช้ต่อ */
    val required: StateFlow<AppVersionRule?> = _required

    private val _offer = MutableStateFlow<AppVersionRule?>(null)
    /** มีเวอร์ชันใหม่ให้อัปเดต (ยังใช้ต่อได้) · ปิดแล้วไม่ถามซ้ำจนกว่าจะมีเวอร์ชันใหม่กว่า */
    val offer: StateFlow<AppVersionRule?> = _offer
    private val prefs get() = AppState.context.getSharedPreferences("ktn.update", Context.MODE_PRIVATE)

    fun later() {
        _offer.value?.latestVersion?.let { prefs.edit().putString("later", it).apply() }
        _offer.value = null
    }

    /** "1.2.3" → [1, 2, 3] · รูปแบบผิด = null */
    fun parts(s: String): List<Int>? {
        val p = s.split(".")
        if (p.size !in 1..3 || p.any { it.isEmpty() || it.length > 5 || !it.all { ch -> ch in '0'..'9' } }) return null
        return p.map { it.toInt() }
    }

    /** เก่ากว่าขั้นต่ำไหม · ขั้นต่ำว่างหรืออ่านไม่ออก = ไม่บังคับ (เหมือน needsUpdate ใน shared/app-version.ts) */
    fun needsUpdate(current: String, min: String): Boolean {
        if (min.isEmpty()) return false
        val c = parts(current) ?: return false
        val m = parts(min) ?: return false
        for (i in 0 until 3) {
            val a = c.getOrElse(i) { 0 }
            val b = m.getOrElse(i) { 0 }
            if (a != b) return a < b
        }
        return false
    }

    /** เช็กตอนเปิดแอปและตอนกลับเข้าแอป · เน็ตหลุด/เซิร์ฟเวอร์ตอบไม่ได้ = ไม่บล็อก (ใช้ต่อได้) */
    suspend fun check() {
        val r = runCatching { Api.get<AppVersionsResponse>("/app/version") }.getOrNull() ?: return
        _required.value = if (needsUpdate(current, r.android.minVersion)) r.android else null
        val latest = r.android.latestVersion.orEmpty()
        if (_required.value == null && r.android.store != null && needsUpdate(current, latest) && prefs.getString("later", null) != latest) _offer.value = r.android
    }
}
