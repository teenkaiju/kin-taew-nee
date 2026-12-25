package com.kintaewnee.customer.store

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.location.Geocoder
import android.location.Location
import androidx.core.content.ContextCompat
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import java.util.Locale
import kotlin.math.roundToInt

/** ตำแหน่งปัจจุบัน (ขอสิทธิ์ตอนผู้ใช้กดเท่านั้น · ตัวขอสิทธิ์อยู่ที่ rememberLocationRequest ใน ui/components) */
class LocationStore(private val context: Context) {
    val location = MutableStateFlow<Location?>(null)
    val error = MutableStateFlow<String?>(null)
    /** ชื่อย่าน/ถนนของตำแหน่งปัจจุบัน (ไว้แสดงที่ "สั่งจาก") */
    val placeName = MutableStateFlow<String?>(null)
    /** ผู้ใช้เคยปฏิเสธสิทธิ์ตำแหน่ง */
    val denied = MutableStateFlow(false)

    val hasPermission: Boolean
        get() = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
            ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED

    /** exact = ปักหมุด/ดูตำแหน่งบนแผนที่: ใช้ GPS (ถ้าให้สิทธิ์ตำแหน่งละเอียด) เหมือนเว็บและ iOS · ปกติแค่รู้ย่าน ประหยัดแบต */
    @SuppressLint("MissingPermission")
    suspend fun fetch(exact: Boolean = false) {
        if (!hasPermission) return
        error.value = null
        try {
            val client = LocationServices.getFusedLocationProviderClient(context)
            val loc = client.getCurrentLocation(if (exact) Priority.PRIORITY_HIGH_ACCURACY else Priority.PRIORITY_BALANCED_POWER_ACCURACY, null).await()
                ?: client.lastLocation.await()
            if (loc == null) {
                error.value = "หาตำแหน่งไม่ได้ ลองใหม่อีกครั้ง"
                return
            }
            location.value = loc
            placeName.value = lookUpPlace(loc)
        } catch (e: Exception) {
            error.value = "หาตำแหน่งไม่ได้ ลองใหม่อีกครั้ง"
        }
    }

    fun onDenied() {
        denied.value = true
        error.value = "ไม่ได้รับอนุญาตให้ใช้ตำแหน่ง เปิดได้ที่ การตั้งค่า > แอป > กินแถวนี้ > สิทธิ์"
    }

    @Suppress("DEPRECATION")
    private suspend fun lookUpPlace(loc: Location): String? = withContext(Dispatchers.IO) {
        runCatching {
            val p = Geocoder(context, Locale("th", "TH")).getFromLocation(loc.latitude, loc.longitude, 1)?.firstOrNull() ?: return@runCatching null
            val area = p.subLocality ?: p.thoroughfare ?: p.featureName
            listOfNotNull(area, p.locality ?: p.subAdminArea).filter { it.isNotBlank() }.distinct().joinToString(", ").ifEmpty { null }
        }.getOrNull()
    }

    fun distance(lat: Double?, lng: Double?): Double? {
        val l = location.value ?: return null
        if (lat == null || lng == null) return null
        val out = FloatArray(1)
        Location.distanceBetween(l.latitude, l.longitude, lat, lng, out)
        return out[0].toDouble()
    }

    /** ระยะทางไปจุดหนึ่ง เช่น "350 ม." / "1.2 กม." */
    fun distanceText(lat: Double?, lng: Double?): String? {
        val m = distance(lat, lng) ?: return null
        return if (m < 1000) "${m.roundToInt()} ม." else String.format(Locale.US, "%.1f กม.", m / 1000)
    }
}
