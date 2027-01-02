package com.kintaewnee.shop.auth

import android.app.Activity
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.kintaewnee.shop.App
import com.kintaewnee.shop.Config
import com.kintaewnee.shop.api.Api
import com.kintaewnee.shop.api.AuthConfig
import com.kintaewnee.shop.api.Me
import com.kintaewnee.shop.api.TokenPair
import com.kintaewnee.shop.store.JobsLive
import com.kintaewnee.shop.store.Outbox
import com.kintaewnee.shop.store.ShopWidgets
import com.kintaewnee.shop.ui.components.LoaderCache
import com.kintaewnee.shop.userMessage
import java.io.IOException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody

/** สถานะผู้ใช้ทั้งแอป (เหมือน src/app/session.tsx) · อ่านจาก GET /me */
class Session {
    var me by mutableStateOf<Me?>(null)
        private set
    var loaded by mutableStateOf(false)
        private set
    var config by mutableStateOf<AuthConfig?>(null)
        private set

    /** ตัวเลือกที่กดไว้ในหน้าเข้าสู่ระบบ ("register" เปิดร้าน / "join" ใส่รหัสเชิญ) · เข้าแล้ว ChooseView เปิดหน้านั้นให้เลย */
    var intent by mutableStateOf("")

    var loginError by mutableStateOf<String?>(null)
    var busy by mutableStateOf(false)
        private set

    /** เปิดแอปแล้วติดต่อเซิร์ฟเวอร์ไม่ได้ (ไม่ถือว่าออกจากระบบ) */
    var offline by mutableStateOf(false)
        private set
    private var started = false

    val user: Me.User? get() = me?.user
    val isLoggedIn: Boolean get() = user != null
    val unread: Int get() = me?.unread ?: 0

    fun start(demoEmail: String? = null, demoPassword: String? = null) {
        if (started) return
        started = true
        App.scope.launch {
            if (demoEmail != null && demoPassword != null) {
                Api.tokens.clear()
                signInDemo(demoEmail, demoPassword)
                loginError?.let { android.util.Log.w("KTN", "KTN-LOGIN $it") }
            }
            launch { config = quiet { Api.get<AuthConfig>("/auth/config") } }
            reload()
        }
    }

    /** เน็ตสะดุดไม่ถือว่าออกจากระบบ: ลองใหม่ก่อน */
    suspend fun reload() {
        for (attempt in 0 until 3) {
            val m = quiet { Api.get<Me>("/me") }
            if (m != null) {
                me = m
                Outbox.bind(m.user?.id)
                offline = false
                loaded = true
                return
            }
            delay(800L * (attempt + 1))
        }
        offline = me == null
        loaded = true
    }

    /** อัปเดตแค่ตัวเลขแจ้งเตือน */
    suspend fun refreshUnread() {
        quiet { Api.get<Me>("/me") }?.let { me = it }
    }

    // MARK: ล็อกอิน

    fun signInWithGoogle(activity: Activity) = signIn {
        val google = GoogleSignIn.signIn(activity, Config.googleWebClientId)
        Api.post(
            "/auth/app/google",
            mapOf("id_token" to google.idToken, "nonce" to google.nonce, "device_name" to Config.deviceLabel, "platform" to Config.PLATFORM),
        )
    }

    fun demo(email: String, password: String) {
        App.scope.launch { signInDemo(email, password) }
    }

    /** บัญชีทดลอง (เมื่อเซิร์ฟเวอร์เปิด DEMO_LOGIN เท่านั้น) · ส่ง X-Client: app ให้ได้ token แทนคุกกี้ */
    private suspend fun signInDemo(email: String, password: String) = attempt {
        withContext(Dispatchers.IO) {
            val body = Api.toJson(mapOf("as" to "shop", "email" to email, "password" to password)).toString().toRequestBody("application/json".toMediaType())
            val req = Request.Builder().url(Api.url("/auth/demo")).header("X-Client", "app").post(body).build()
            try {
                Api.http.newCall(req).execute().use { res ->
                    val text = res.body?.string().orEmpty()
                    if (!res.isSuccessful) throw Api.error(res.code, text)
                    Api.json.decodeFromString(TokenPair.serializer(), text)
                }
            } catch (e: IOException) {
                throw Exception("เชื่อมต่อไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่")
            }
        }
    }

    private fun signIn(work: suspend () -> TokenPair) {
        App.scope.launch { attempt(work) }
    }

    private suspend fun attempt(work: suspend () -> TokenPair) {
        if (busy) return
        loginError = null
        busy = true
        try {
            Api.tokens.store(work())
            reload()
        } catch (e: CancellationException) {
            throw e
        } catch (e: GoogleSignIn.Cancelled) {
            // ผู้ใช้กดยกเลิกเอง ไม่ต้องแจ้ง
        } catch (e: Exception) {
            loginError = userMessage(e)
        } finally {
            busy = false
        }
    }

    // ---------- อีเมล + รหัสผ่าน (POST /auth/email/* พร้อม X-Client: app → ได้ token · docs/APP-API.md) ----------
    // แต่ละฟังก์ชัน throw ข้อความจากเซิร์ฟเวอร์ ให้ EmailAuthCard แสดงเอง

    private suspend fun appPost(path: String, body: Map<String, Any?>): String = withContext(Dispatchers.IO) {
        val req = Request.Builder().url(Api.url(path)).header("X-Client", "app")
            .post(Api.toJson(body).toString().toRequestBody("application/json".toMediaType())).build()
        try {
            Api.http.newCall(req).execute().use { res ->
                val text = res.body?.string().orEmpty()
                if (!res.isSuccessful) throw Api.error(res.code, text)
                text
            }
        } catch (e: IOException) {
            throw Exception("เชื่อมต่อไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่")
        }
    }

    private suspend fun storeTokens(text: String) {
        Api.tokens.store(Api.json.decodeFromString(TokenPair.serializer(), text))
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
        quiet { Api.run("POST", "/auth/app/logout") }
        Api.tokens.clear()
        LoaderCache.clear()
        ShopWidgets.forget()
        JobsLive.forget()
        App.router.reset()
        intent = ""
        me = Me()
        Outbox.bind(null)
    }

    /** ลบบัญชีถาวร (เจ้าของ = ปิดร้านด้วย) แล้วล้างข้อมูลในเครื่อง */
    suspend fun deleteAccount() {
        Api.run("DELETE", "/account?with_shop=1")
        Api.tokens.clear()
        LoaderCache.clear()
        ShopWidgets.forget()
        JobsLive.forget()
        App.router.reset()
        intent = ""
        me = Me()
        Outbox.bind(null)
    }

    // MARK: ข้อกำหนด / โปรไฟล์

    suspend fun acceptTerms(promo: Boolean?) {
        Api.run("POST", "/account/terms", mapOf("accept" to true, "privacy" to true, "promo" to promo))
        reload()
    }

    suspend fun acceptShopTerms() {
        Api.run("POST", "/account/terms", mapOf("kind" to "shop", "accept" to true, "customer_data" to true))
        reload()
    }

    suspend fun saveProfile(name: String, nickname: String) {
        Api.run("POST", "/account/profile", mapOf("name" to name, "nickname" to nickname))
        reload()
    }
}

/** เรียกแบบเงียบ: ผิดพลาด = null (ยังส่งต่อการยกเลิกของ coroutine) */
suspend fun <T> quiet(block: suspend () -> T): T? = try {
    block()
} catch (e: CancellationException) {
    throw e
} catch (e: Exception) {
    null
}
