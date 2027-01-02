package com.kintaewnee.customer.auth

import android.app.Activity
import com.kintaewnee.customer.AppState
import com.kintaewnee.customer.Config
import com.kintaewnee.customer.api.Api
import com.kintaewnee.customer.api.ApiError
import com.kintaewnee.customer.api.AuthConfig
import com.kintaewnee.customer.api.Me
import com.kintaewnee.customer.api.TokenPair
import com.kintaewnee.customer.store.HomeWidgets
import com.kintaewnee.customer.store.LiveOrders
import com.kintaewnee.customer.store.Outbox
import com.kintaewnee.customer.store.Push
import kotlinx.serialization.decodeFromString
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody

/** สถานะผู้ใช้ทั้งแอป (เหมือน src/app/session.tsx และ Session.swift) · อ่านจาก GET /me */
class Session {
    private val _me = MutableStateFlow<Me?>(null)
    val me: StateFlow<Me?> = _me.asStateFlow()
    val loaded = MutableStateFlow(false)
    val config = MutableStateFlow<AuthConfig?>(null)
    val loginError = MutableStateFlow<String?>(null)
    val busy = MutableStateFlow(false)

    val user: Me.User? get() = _me.value?.user
    val isLoggedIn: Boolean get() = _me.value?.user != null

    suspend fun start() = coroutineScope {
        val cfg = async { runCatching { Api.get<AuthConfig>("/auth/config") }.getOrNull() }
        reload()
        config.value = cfg.await()
    }

    /** เน็ตสะดุดไม่ถือว่าออกจากระบบ: ลองใหม่ก่อน */
    suspend fun reload() {
        repeat(3) { attempt ->
            val m = runCatching { Api.get<Me>("/me") }.getOrNull()
            if (m != null) {
                _me.value = m
                Outbox.bind(m.user?.id)
                loaded.value = true
                return
            }
            delay(800L * (attempt + 1))
        }
        loaded.value = true
    }

    // MARK: ล็อกอิน

    suspend fun signInWithGoogle(activity: Activity) {
        loginError.value = null
        busy.value = true
        try {
            var clientId = Config.googleWebClientId.ifEmpty { config.value?.app?.googleWebClientId.orEmpty() }
            if (clientId.isEmpty()) {
                // ตอนเปิดแอปเน็ตอาจยังไม่พร้อม ทำให้โหลด /auth/config ไม่ได้: ลองโหลดใหม่ก่อนกดล็อกอิน
                runCatching { Api.get<AuthConfig>("/auth/config") }.getOrNull()?.let { config.value = it }
                clientId = config.value?.app?.googleWebClientId.orEmpty()
            }
            val google = GoogleSignIn.signIn(activity, clientId)
            val pair = Api.post<TokenPair>(
                "/auth/app/google",
                mapOf("id_token" to google.idToken, "nonce" to google.nonce, "device_name" to Config.deviceLabel, "platform" to Config.PLATFORM),
            )
            Api.tokens.store(pair)
            Api.forgetRecent()
            reload()
        } catch (e: GoogleSignIn.Cancelled) {
            // ผู้ใช้กดยกเลิกเอง ไม่ต้องแจ้ง
        } catch (e: Exception) {
            loginError.value = e.message ?: "เข้าสู่ระบบไม่สำเร็จ"
        } finally {
            busy.value = false
        }
    }

    /** บัญชีทดลอง (เมื่อเซิร์ฟเวอร์เปิด DEMO_LOGIN เท่านั้น) · ส่ง X-Client: app ให้ได้ token แทนคุกกี้ */
    suspend fun signInDemo(email: String, password: String) {
        loginError.value = null
        busy.value = true
        try {
            val body = Api.toJson(mapOf("as" to "customer", "email" to email, "password" to password)).toString()
            val (code, text) = withContext(Dispatchers.IO) {
                val req = Request.Builder().url(Api.url("/auth/demo"))
                    .post(body.toRequestBody("application/json".toMediaType()))
                    .header("X-Client", "app").build()
                Api.http.newCall(req).execute().use { it.code to it.body?.string().orEmpty() }
            }
            if (code != 200) throw Api.error(code, text)
            Api.tokens.store(Api.json.decodeFromString<TokenPair>(text))
            Api.forgetRecent()
            reload()
        } catch (e: ApiError) {
            loginError.value = e.message
        } catch (e: Exception) {
            loginError.value = "เชื่อมต่อไม่ได้ ลองใหม่"
        } finally {
            busy.value = false
        }
    }

    // MARK: อีเมล + รหัสผ่าน (POST /auth/email/* พร้อม X-Client: app → ได้ token · docs/APP-API.md)

    /** ส่งคำขอแบบแอป · ไม่ใช่ 200 = throw ApiError ข้อความจากเซิร์ฟเวอร์ */
    private suspend fun appPost(path: String, body: Map<String, Any?>): String {
        val json = Api.toJson(body).toString()
        val (code, text) = withContext(Dispatchers.IO) {
            val req = Request.Builder().url(Api.url(path))
                .post(json.toRequestBody("application/json".toMediaType()))
                .header("X-Client", "app").build()
            Api.http.newCall(req).execute().use { it.code to it.body?.string().orEmpty() }
        }
        if (code != 200) throw Api.error(code, text)
        return text
    }

    private suspend fun storeTokens(text: String) {
        Api.tokens.store(Api.json.decodeFromString<TokenPair>(text))
        reload()
    }

    private val device get() = mapOf("device_name" to Config.deviceLabel, "platform" to Config.PLATFORM)

    suspend fun emailLogin(email: String, password: String) =
        storeTokens(appPost("/auth/email/login", device + mapOf("email" to email, "password" to password)))

    /** ขั้นแรกของการสมัคร: ส่งรหัส 6 หลักไปที่อีเมล */
    suspend fun emailSignup(email: String, password: String, name: String) {
        appPost("/auth/email/signup", mapOf("email" to email, "password" to password, "name" to name))
    }

    suspend fun emailVerify(email: String, code: String) =
        storeTokens(appPost("/auth/email/verify", device + mapOf("email" to email, "code" to code)))

    suspend fun emailForgot(email: String) {
        appPost("/auth/email/reset", mapOf("email" to email))
    }

    suspend fun emailReset(email: String, code: String, password: String) =
        storeTokens(appPost("/auth/email/reset/confirm", device + mapOf("email" to email, "code" to code, "password" to password)))

    suspend fun logout() {
        Push.forget()
        LiveOrders.forget()
        HomeWidgets.forget()
        runCatching { Api.postUnit("/auth/app/logout") }
        Api.tokens.clear()
        // ระหว่างรอหลังบ้าน หน้าที่เปิดอยู่อาจโหลดออเดอร์แล้วขึ้นใบใหม่
        LiveOrders.forget()
        HomeWidgets.forget()
        Api.forgetRecent()
        AppState.location.forget()
        _me.value = Me(user = null, needs = null, unread = 0)
        Outbox.bind(null)
    }

    /** ลบบัญชีถาวร (DELETE /account) แล้วล้าง token ในเครื่อง */
    suspend fun deleteAccount() {
        Api.delete("/account")
        Api.tokens.clear()
        LiveOrders.forget()
        HomeWidgets.forget()
        Api.forgetRecent()
        AppState.location.forget()
        _me.value = Me(user = null, needs = null, unread = 0)
        Outbox.bind(null)
    }

    // MARK: ข้อกำหนด / โปรไฟล์

    suspend fun acceptTerms(promo: Boolean) {
        Api.postUnit("/account/terms", mapOf("accept" to true, "privacy" to true, "promo" to promo))
        reload()
    }

    suspend fun saveProfile(name: String, nickname: String, homeNote: String) {
        Api.postUnit("/account/profile", mapOf("name" to name, "nickname" to nickname, "home_note" to homeNote))
        reload()
    }
}

/** ต้องยอมรับข้อกำหนด หรือกรอกชื่อก่อนสั่ง */
val Me?.needsTerms: Boolean get() = this?.needs?.terms != null
val Me?.needsProfile: Boolean get() = !needsTerms && (this?.needs?.profile ?: false)
