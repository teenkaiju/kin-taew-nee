package com.kintaewnee.shop.store

import android.Manifest
import android.annotation.SuppressLint
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.core.content.ContextCompat
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.google.android.gms.tasks.CancellationTokenSource
import com.kintaewnee.shop.App
import com.kintaewnee.shop.launchApp
import kotlinx.coroutines.tasks.await

/** ตำแหน่งปัจจุบัน (ขอสิทธิ์ตอนผู้ใช้กดเท่านั้น) */
@Stable
class LocationRequester {
    var busy by mutableStateOf(false)
        internal set
    var denied by mutableStateOf(false)
        internal set
    internal var ask: () -> Unit = {}
    internal var onFound: (Double, Double) -> Unit = { _, _ -> }

    fun request() {
        if (busy) return
        if (granted()) find() else ask()
    }

    internal fun answered(ok: Boolean) {
        denied = !ok
        if (ok) find()
    }

    private fun granted() = listOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)
        .any { ContextCompat.checkSelfPermission(App.context, it) == PackageManager.PERMISSION_GRANTED }

    @SuppressLint("MissingPermission")
    private fun find() {
        busy = true
        launchApp(onError = { busy = false; Toast.show("หาตำแหน่งไม่ได้ ลองใหม่อีกครั้ง") }) {
            val loc = LocationServices.getFusedLocationProviderClient(App.context)
                .getCurrentLocation(Priority.PRIORITY_HIGH_ACCURACY, CancellationTokenSource().token).await()
            busy = false
            if (loc == null) Toast.show("หาตำแหน่งไม่ได้ ลองใหม่อีกครั้ง") else onFound(loc.latitude, loc.longitude)
        }
    }
}

@Composable
fun rememberLocationRequester(onFound: (Double, Double) -> Unit): LocationRequester {
    val r = remember { LocationRequester() }
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { r.answered(it.values.any { ok -> ok }) }
    r.onFound = onFound
    r.ask = { launcher.launch(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)) }
    return r
}
