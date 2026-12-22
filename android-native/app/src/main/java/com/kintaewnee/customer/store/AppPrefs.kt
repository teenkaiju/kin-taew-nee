package com.kintaewnee.customer.store

import android.content.Context
import android.content.SharedPreferences
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

/** ตั้งค่าในเครื่อง (หน้า ตั้งค่าแอป): ธีม การสั่น เสียง · ร้านที่ "ไม่เอาวันนี้" ในจับฉลาก */
object AppPrefs {
    private lateinit var prefs: SharedPreferences

    /** system · light · dark */
    private val _theme = MutableStateFlow("system")
    val theme: StateFlow<String> = _theme.asStateFlow()
    private val _haptics = MutableStateFlow(true)
    val haptics: StateFlow<Boolean> = _haptics.asStateFlow()
    private val _sound = MutableStateFlow(true)
    val sound: StateFlow<Boolean> = _sound.asStateFlow()

    fun init(context: Context) {
        prefs = context.getSharedPreferences("ktn.app", Context.MODE_PRIVATE)
        _theme.value = prefs.getString("theme", "system") ?: "system"
        _haptics.value = prefs.getBoolean("haptics", true)
        _sound.value = prefs.getBoolean("sound", true)
    }

    fun setTheme(v: String) { _theme.value = v; prefs.edit().putString("theme", v).apply() }
    fun setHaptics(v: Boolean) { _haptics.value = v; prefs.edit().putBoolean("haptics", v).apply() }
    fun setSound(v: Boolean) { _sound.value = v; prefs.edit().putBoolean("sound", v).apply() }

    /** วันนี้ตามเวลาไทย เช่น 2026-12-16 */
    private fun today(): String = SimpleDateFormat("yyyy-MM-dd", Locale.US).apply { timeZone = TimeZone.getTimeZone("Asia/Bangkok") }.format(Date())

    /** ร้านที่กด "ไม่เอาร้านนี้วันนี้" · ล้างเองเมื่อขึ้นวันใหม่ */
    fun skippedToday(): Set<String> {
        if (prefs.getString("spin_skip_day", null) != today()) return emptySet()
        return prefs.getStringSet("spin_skip", emptySet()).orEmpty()
    }

    fun skipToday(shopId: String) {
        val set = skippedToday() + shopId
        prefs.edit().putString("spin_skip_day", today()).putStringSet("spin_skip", set).apply()
    }

    fun clearSkipped() { prefs.edit().remove("spin_skip").remove("spin_skip_day").apply() }

    /** ข้อมูลการกิน (JSON) เก็บในเครื่อง ใช้เมื่อเซิร์ฟเวอร์ยังไม่มี /account/diet */
    var dietJson: String?
        get() = prefs.getString("diet", null)
        set(v) { prefs.edit().putString("diet", v).apply() }
}
