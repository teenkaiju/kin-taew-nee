package com.kintaewnee.customer.store

import com.kintaewnee.customer.api.AccountFavorites
import com.kintaewnee.customer.api.Api
import com.kintaewnee.customer.api.FavoritesResponse
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

/** ร้านโปรด (GET /favorites · PUT/DELETE /favorites/:shopId) ต้องล็อกอิน */
class FavoritesStore(private val scope: CoroutineScope) {
    private val _ids = MutableStateFlow<Set<String>>(emptySet())
    val ids: StateFlow<Set<String>> = _ids.asStateFlow()

    suspend fun load() {
        runCatching { Api.get<FavoritesResponse>("/favorites") }.getOrNull()?.let { _ids.value = it.shopIds.toSet() }
    }

    fun toggle(shopId: String) {
        val on = shopId !in _ids.value
        _ids.value = if (on) _ids.value + shopId else _ids.value - shopId
        scope.launch {
            try {
                if (on) Api.put("/favorites/$shopId") else Api.delete("/favorites/$shopId")
            } catch (e: Exception) {
                _ids.value = if (on) _ids.value - shopId else _ids.value + shopId
            }
        }
    }

    // ---- เมนูโปรด (GET /account/favorites · PUT/DELETE /account/favorite-menus/:menuId) ----
    private val _menuIds = MutableStateFlow<Set<String>>(emptySet())
    val menuIds: StateFlow<Set<String>> = _menuIds.asStateFlow()

    suspend fun loadMenus() {
        runCatching { Api.get<AccountFavorites>("/account/favorites") }.getOrNull()?.let { r -> _menuIds.value = r.menus.map { it.id }.toSet() }
    }

    fun toggleMenu(menuId: String) {
        val on = menuId !in _menuIds.value
        _menuIds.value = if (on) _menuIds.value + menuId else _menuIds.value - menuId
        scope.launch {
            try {
                if (on) Api.put("/account/favorite-menus/$menuId") else Api.delete("/account/favorite-menus/$menuId")
            } catch (e: Exception) {
                _menuIds.value = if (on) _menuIds.value - menuId else _menuIds.value + menuId
            }
        }
    }

    fun reset() {
        _ids.value = emptySet()
        _menuIds.value = emptySet()
    }
}
