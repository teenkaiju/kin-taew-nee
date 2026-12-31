package com.kintaewnee.shop

import android.app.Application
import android.content.Context
import com.kintaewnee.shop.api.Api
import com.kintaewnee.shop.api.ApiError
import com.kintaewnee.shop.auth.Session
import com.kintaewnee.shop.store.Feedback
import com.kintaewnee.shop.store.JobsLive
import com.kintaewnee.shop.store.Outbox
import com.kintaewnee.shop.store.ShopStore
import com.kintaewnee.shop.store.ShopWidgets
import com.kintaewnee.shop.store.Toast
import com.kintaewnee.shop.ui.Router
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.launch

/** แอปร้านค้า "กินแถวนี้ ร้านค้า": รับออเดอร์ แชท เมนู และหน้าจัดการร้านทั้งหมด (เจ้าของร้าน + พนักงาน) */
class ShopApp : Application() {
    override fun onCreate() {
        super.onCreate()
        App.context = this
        Api.init(this)
        Outbox.init(this, App.scope)
        Feedback.init(this)
        ShopWidgets.init(this)
        JobsLive.init(this)
        // แผนที่ OpenFreeMap ไม่ใช้กุญแจ
        org.maplibre.android.MapLibre.getInstance(this)
    }
}

/** ของที่ใช้ร่วมกันทั้งแอป (อยู่ต่อเมื่อหมุนจอ) · ใช้บน main thread เท่านั้น */
object App {
    lateinit var context: Context
    val scope: CoroutineScope = MainScope()
    val session by lazy { Session() }
    val store by lazy { ShopStore() }
    val router by lazy { Router() }
}

/** ทำงานเบื้องหลังที่ต้องจบแม้ออกจากหน้า (เช่น กดรับออเดอร์) · ผิดพลาด = ขึ้นข้อความด้านบน */
fun launchApp(onError: ((Throwable) -> Unit)? = null, block: suspend () -> Unit): Job = App.scope.launch {
    try {
        block()
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        if (onError != null) onError(e) else Toast.show(e)
    }
}

/** ข้อความไทยของข้อผิดพลาด */
fun userMessage(e: Throwable): String {
    if (e !is ApiError) android.util.Log.w("KTN", "KTN-UNEXPECTED ${e.javaClass.simpleName}: ${e.message}", e)
    return e.message?.ifEmpty { null } ?: "เกิดข้อผิดพลาด ลองใหม่อีกครั้ง"
}
