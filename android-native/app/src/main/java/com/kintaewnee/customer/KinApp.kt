package com.kintaewnee.customer

import android.app.Application
import com.kintaewnee.customer.api.Api
import com.kintaewnee.customer.api.BannersResponse
import com.kintaewnee.customer.api.ShopsResponse
import com.kintaewnee.customer.auth.Session
import com.kintaewnee.customer.store.Ads
import com.kintaewnee.customer.store.CartStore
import com.kintaewnee.customer.store.FavoritesStore
import com.kintaewnee.customer.store.Funnel
import com.kintaewnee.customer.store.LocationStore
import com.kintaewnee.customer.store.Outbox
import com.kintaewnee.customer.store.Push
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlin.concurrent.thread

/** ของที่ใช้ร่วมกันทั้งแอป (เหมือน EnvironmentObject ของ iOS) */
object AppState {
    val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    val session = Session()
    lateinit var cart: CartStore
        private set
    lateinit var location: LocationStore
        private set
    val favorites = FavoritesStore(scope)

    lateinit var context: Application
        private set

    fun init(app: Application) {
        context = app
        cart = CartStore(app)
        location = LocationStore(app)
    }
}

class KinApp : Application() {
    override fun onCreate() {
        super.onCreate()
        Api.init(this)
        // รายการร้านที่เห็นครั้งก่อน: อ่านขึ้นมารอระหว่างแอปกำลังเปิด หน้าแรกจะมีของแสดงทันที
        thread {
            Api.warm<ShopsResponse>("/shops")
            Api.warm<BannersResponse>("/banners")
        }
        Push.init(this)
        com.kintaewnee.customer.store.LiveOrders.init(this)
        com.kintaewnee.customer.store.HomeWidgets.init(this)
        AppState.init(this)
        Outbox.init(this, AppState.scope)
        Ads.init(this)
        Funnel.init(this)
        com.kintaewnee.customer.store.AppPrefs.init(this)
        com.kintaewnee.customer.store.Sounds.init(this)
    }
}
