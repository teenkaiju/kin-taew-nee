package com.kintaewnee.customer.auth

import android.app.Activity
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.NoCredentialException
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import java.security.SecureRandom

/** ล็อกอิน Google บน Android ด้วย Credential Manager (ไม่ต้องเปิดเบราว์เซอร์)
 *  ได้ ID token ที่ aud = Client ID แบบ Web แล้วส่งให้ POST /auth/app/google (docs/APP-API.md)
 *  ต้องมี Client แบบ Android (ชื่อแพ็กเกจ + SHA-1) ในโปรเจกต์ Google Cloud เดียวกัน ไม่งั้น Google ตอบว่าไม่พบบัญชี */
object GoogleSignIn {
    class Cancelled : Exception("ยกเลิกแล้ว")

    data class Result(val idToken: String, val nonce: String)

    suspend fun signIn(activity: Activity, webClientId: String): Result {
        if (webClientId.isEmpty()) throw Exception("ยังไม่ได้ตั้ง Google บนเซิร์ฟเวอร์ (ไม่มี Client ID แบบ Web)")
        val nonce = randomString(24)
        val option = GetSignInWithGoogleOption.Builder(webClientId).setNonce(nonce).build()
        val request = GetCredentialRequest.Builder().addCredentialOption(option).build()
        val result = try {
            CredentialManager.create(activity).getCredential(activity, request)
        } catch (e: GetCredentialCancellationException) {
            throw Cancelled()
        } catch (e: NoCredentialException) {
            throw Exception("ไม่พบบัญชี Google ในเครื่อง หรือแอปนี้ยังไม่ได้ลงทะเบียนกับ Google (ต้องสร้าง Client แบบ Android ใน Google Cloud)")
        } catch (e: GetCredentialException) {
            throw Exception("เข้าสู่ระบบด้วย Google ไม่สำเร็จ: ${e.errorMessage ?: e.type}")
        }
        val cred = result.credential
        if (cred is CustomCredential && cred.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
            return Result(GoogleIdTokenCredential.createFrom(cred.data).idToken, nonce)
        }
        throw Exception("Google ไม่ส่งข้อมูลเข้าสู่ระบบกลับมา ลองใหม่")
    }

    private fun randomString(n: Int): String {
        val chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"
        val rnd = SecureRandom()
        return (1..n).map { chars[rnd.nextInt(chars.length)] }.joinToString("")
    }
}
