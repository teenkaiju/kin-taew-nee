package com.kintaewnee.customer.store

import android.content.Context
import com.kintaewnee.customer.api.Api
import com.kintaewnee.customer.AppState
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

/** นับขั้นของลูกค้าแบบไม่ระบุตัวตน (เหมือน src/lib/funnel.ts): เครื่องละ 1 ครั้งต่อขั้นต่อวัน · ส่งพลาดไม่เป็นไร */
object Funnel {
    private var prefs: android.content.SharedPreferences? = null
    fun init(ctx: Context) { prefs = ctx.getSharedPreferences("ktn.funnel", Context.MODE_PRIVATE) }

    /** step: "view_shop" | "add_cart" */
    fun track(step: String) {
        val p = prefs ?: return
        val today = SimpleDateFormat("yyyy-MM-dd", Locale.US).apply { timeZone = TimeZone.getTimeZone("Asia/Bangkok") }.format(Date())
        if (p.getString(step, null) == today) return
        p.edit().putString(step, today).apply()
        AppState.scope.launch { runCatching { Api.postUnit("/funnel", mapOf("step" to step)) } }
    }
}
