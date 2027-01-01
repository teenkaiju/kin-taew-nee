package com.kintaewnee.customer.store

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.location.Geocoder
import android.location.Location
import android.location.LocationManager
import androidx.core.content.ContextCompat
import androidx.core.location.LocationManagerCompat
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.kintaewnee.customer.AppState
import com.kintaewnee.customer.api.Address
import com.kintaewnee.customer.api.AddressesResponse
import com.kintaewnee.customer.api.Api
import com.kintaewnee.customer.ui.components.NearPlace
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.jsonPrimitive
import java.util.Locale
import kotlin.math.abs
import kotlin.math.roundToInt

/** ตำแหน่งปัจจุบัน (ขอสิทธิ์ตอนผู้ใช้กดเท่านั้น · ตัวขอสิทธิ์อยู่ที่ rememberLocationRequest ใน ui/components) */
class LocationStore(private val context: Context) {
    /** ที่ที่ "สั่งจาก": ใช้เรียงร้านและบอกระยะ · เป็นตำแหน่งเครื่อง หรือจุดที่ลูกค้าปักเอง */
    val location = MutableStateFlow<Location?>(null)
    /** ตำแหน่งเครื่องล่าสุดจริง ๆ (ปุ่มตำแหน่งของฉันบนแผนที่ แนบตำแหน่งในแชท) */
    val gps = MutableStateFlow<Location?>(null)
    /** ลูกค้าเลือก "สั่งจาก" เองแล้ว: หาตำแหน่งเครื่องอีกกี่ครั้งก็ไม่ทับ */
    var chosen = false
        private set
    private var chosenName: String? = null
    val error = MutableStateFlow<String?>(null)
    /** ชื่อย่าน/ถนนของตำแหน่งปัจจุบัน (ไว้แสดงที่ "สั่งจาก") */
    val placeName = MutableStateFlow<String?>(null)
    /** ที่อยู่ที่บันทึกไว้ หอ หรือตึกตรงนี้ (มาก่อนชื่อย่าน) · หาในเครื่อง ไม่ส่งตำแหน่งไปเซิร์ฟเวอร์ */
    val spotName = MutableStateFlow<String?>(null)
    /** ชื่อหอหรือตึกใกล้ ๆ และที่อยู่ที่บันทึกไว้ตรงนี้ (แผ่นตั้งชื่อ "สั่งจาก") */
    val nearNames = MutableStateFlow<List<String>>(emptyList())
    val savedHere = MutableStateFlow<Address?>(null)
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
            val loc = locate(exact)
            if (loc == null) {
                error.value = "หาตำแหน่งไม่ได้ ลองใหม่อีกครั้ง"
                return
            }
            if (chosen) return
            location.value = loc
            placeName.value = lookUpPlace(loc)
            refreshSpot()
        } catch (e: Exception) {
            error.value = "หาตำแหน่งไม่ได้ ลองใหม่อีกครั้ง"
        }
    }

    /** อ่านตำแหน่งเครื่อง ไม่เปลี่ยน "สั่งจาก" · null = หาไม่ได้ */
    @SuppressLint("MissingPermission")
    suspend fun locate(exact: Boolean = true): Location? {
        if (!hasPermission) return null
        val client = LocationServices.getFusedLocationProviderClient(context)
        val loc = client.getCurrentLocation(if (exact) Priority.PRIORITY_HIGH_ACCURACY else Priority.PRIORITY_BALANCED_POWER_ACCURACY, null).await() ?: client.lastLocation.await()
        if (loc != null) gps.value = loc
        return loc
    }

    /** เครื่องเปิดตำแหน่งอยู่ไหม (สวิตช์ของทั้งเครื่อง ไม่ใช่สิทธิ์ของแอป) */
    val serviceOn: Boolean
        get() = (context.getSystemService(Context.LOCATION_SERVICE) as? LocationManager)?.let { LocationManagerCompat.isLocationEnabled(it) } ?: true

    /** ลูกค้าเลือกที่ "สั่งจาก" เอง (ปักหมุด หรือที่อยู่ที่บันทึก) · อยู่จนปิดแอปหรือเลือกใหม่ */
    fun use(lat: Double, lng: Double, name: String?) {
        chosen = true
        chosenName = name?.takeIf { it.isNotBlank() }
        error.value = null
        placeName.value = null
        spotName.value = chosenName
        location.value = Location("ktn").apply { latitude = lat; longitude = lng }
    }

    /** "สั่งจาก": รู้ย่านก่อนแบบเร็ว แล้วหาให้แม่นขึ้นพอจะรู้ชื่อหอ · รอบไหนหาไม่ได้ก็ใช้อีกรอบ (เครื่องที่ไม่มีตำแหน่งจากเน็ตต้องใช้ GPS) */
    suspend fun here() {
        chosen = false
        chosenName = null
        fetch()
        fetch(exact = true)
        if (location.value != null) error.value = null
    }

    /** ออกจากระบบ: ไม่ค้างที่อยู่ของบัญชีเดิมไว้ */
    fun forget() {
        SpotNames.forget()
        savedHere.value = null
        if (chosen) { chosen = false; chosenName = null; spotName.value = null; location.value = gps.value }
    }

    suspend fun refreshSpot() {
        val here = location.value ?: return
        val spot = SpotNames.look(here)
        savedHere.value = spot.saved
        nearNames.value = spot.near
        spotName.value = chosenName ?: spot.saved?.label ?: spot.text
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

/** ชื่อที่ขึ้นตรง "สั่งจาก" (กติกาเดียวกับเว็บ shared/spot-name.ts): ที่อยู่ที่บันทึก 100 ม. → หอหรือตึกใกล้สุด 80 ม. */
object SpotNames {
    class Spot(val text: String?, val near: List<String>, val saved: Address?)

    /** แต่ละแถวเป็น [ชื่อ, lat, lng] */
    @Serializable
    private data class Rows(val names: List<JsonArray> = emptyList())
    private class Row(val name: String, val lat: Double, val lng: Double)

    private var rows: List<Row> = emptyList()

    /** ที่อยู่ที่บันทึกที่โหลดล่าสุด · null = ยังไม่เคยโหลด */
    var saved: List<Address>? = null
        private set

    /** ชื่อหอและตึกทั้งหมด (เก็บไว้ในเครื่อง) · ว่าง = โหลดไม่ได้ */
    private suspend fun names(): List<Row> {
        if (rows.isEmpty()) rows = runCatching {
            Api.get<Rows>("/places/names").names.map { Row(it[0].jsonPrimitive.content, it[1].jsonPrimitive.content.toDouble(), it[2].jsonPrimitive.content.toDouble()) }
        }.getOrDefault(emptyList())
        return rows
    }

    suspend fun addresses(): List<Address> = Api.get<AddressesResponse>("/account/addresses").addresses.also { saved = it }
    fun forget() { saved = null }
    /** มีรายชื่อสถานที่ในเครื่องแล้ว */
    val ready: Boolean get() = rows.isNotEmpty()

    /** ชื่อรอบหมุด ใกล้ก่อน หาในเครื่อง ไม่ส่งพิกัดไปเซิร์ฟเวอร์ · null = ยังไม่มีรายชื่อ (เน็ตหลุด) */
    suspend fun around(lat: Double, lng: Double, within: Int): List<NearPlace>? {
        val all = names().ifEmpty { return null }
        return all.filter { abs(it.lat - lat) < 0.002 && abs(it.lng - lng) < 0.002 }.map { it to apart(lat, lng, it.lat, it.lng) }
            .filter { it.second <= within }.sortedBy { it.second }.distinctBy { it.first.name }.map { (r, _) -> NearPlace(r.name, r.lat, r.lng) }
    }

    fun apart(aLat: Double, aLng: Double, bLat: Double, bLng: Double): Double {
        val out = FloatArray(1)
        Location.distanceBetween(aLat, aLng, bLat, bLng, out)
        return out[0].toDouble()
    }

    suspend fun look(here: Location): Spot {
        fun meters(lat: Double, lng: Double) = apart(here.latitude, here.longitude, lat, lng)
        val saved = if (AppState.session.me.value?.user == null) emptyList() else runCatching { addresses() }.getOrDefault(emptyList())
        val near = names().filter { abs(it.lat - here.latitude) < 0.001 && abs(it.lng - here.longitude) < 0.001 }
            .map { it.name to meters(it.lat, it.lng) }.filter { it.second <= 80 }.sortedBy { it.second }
        val names = near.map { it.first }.distinct().take(3)
        val mine = saved.minByOrNull { meters(it.lat, it.lng) }?.takeIf { meters(it.lat, it.lng) <= 100 }
        if (mine != null) return Spot(mine.label, names, mine)
        // ตำแหน่งมือถือคลาดได้หลายสิบเมตร ไกลหน่อยจึงบอกว่า "ใกล้"
        return Spot(near.firstOrNull()?.let { (name, m) -> if (m > 25) "ใกล้ $name" else name }, names, null)
    }
}
