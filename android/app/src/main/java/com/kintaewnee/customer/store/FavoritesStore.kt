package com.kintaewnee.customer.store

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

    fun reset() {
        _ids.value = emptySet()
    }
}
