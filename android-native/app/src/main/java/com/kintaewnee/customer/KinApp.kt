package com.kintaewnee.customer

import android.app.Application
import com.kintaewnee.customer.api.Api
import com.kintaewnee.customer.auth.Session
import com.kintaewnee.customer.store.Ads
import com.kintaewnee.customer.store.CartStore
import com.kintaewnee.customer.store.FavoritesStore
import com.kintaewnee.customer.store.Funnel
import com.kintaewnee.customer.store.LocationStore
import com.kintaewnee.customer.store.Push
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob

/** ของที่ใช้ร่วมกันทั้งแอป (เหมือน EnvironmentObject ของ iOS) */
object AppState {
    val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    val session = Session()
    lateinit var cart: CartStore
        private set
    lateinit var location: LocationStore
        private set
    val favorites = FavoritesStore(scope)

    fun init(app: Application) {
        cart = CartStore(app)
        location = LocationStore(app)
    }
}

class KinApp : Application() {
    override fun onCreate() {
        super.onCreate()
        Api.init(this)
        Push.init(this)
        AppState.init(this)
        Ads.init(this)
        Funnel.init(this)
        com.kintaewnee.customer.store.AppPrefs.init(this)
    }
}
