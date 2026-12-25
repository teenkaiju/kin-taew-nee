package com.kintaewnee.shop.ui.components

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import com.kintaewnee.shop.App
import com.kintaewnee.shop.api.Api
import com.kintaewnee.shop.store.Chime
import com.kintaewnee.shop.store.Feedback
import com.kintaewnee.shop.userMessage
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

/** ข้อมูลของหน้าเดียวจาก path เดียว · จำไว้ในหน่วยความจำ กลับมาหน้าเดิมจึงขึ้นทันทีแล้วค่อยอัปเดต */
@Stable
class Loader<T : Any>(private val fetch: suspend () -> T) {
    var data by mutableStateOf<T?>(null)
    var error by mutableStateOf<String?>(null)
    var busy by mutableStateOf(false)
        private set

    suspend fun load() {
        try {
            data = fetch()
            error = null
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            error = userMessage(e)
        }
    }

    /** ทำคำสั่งแล้วโหลดใหม่ · ผิดพลาด = แสดงข้อความในหน้า · คืน true เมื่อสำเร็จ */
    suspend fun run(work: suspend () -> Unit): Boolean {
        busy = true
        return try {
            work()
            error = null
            load()
            true
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Feedback.error()
            Chime.play(Chime.Name.Error)
            error = userMessage(e)
            false
        } finally {
            busy = false
        }
    }

    /** เหมือน run แต่เรียกจากปุ่มได้เลย (จบงานแม้ออกจากหน้า) */
    fun go(done: () -> Unit = {}, work: suspend () -> Unit) {
        if (busy) return
        App.scope.launch { if (run(work)) done() }
    }
}

object LoaderCache {
    private val map = HashMap<String, Loader<*>>()

    @Suppress("UNCHECKED_CAST")
    fun <T : Any> of(key: String, fetch: suspend () -> T): Loader<T> = map.getOrPut(key) { Loader(fetch) } as Loader<T>
    fun clear() = map.clear()
}

@Composable
inline fun <reified T : Any> rememberLoader(path: String): Loader<T> {
    val loader = remember(path) { LoaderCache.of<T>("${T::class.simpleName} $path") { Api.get(path) } }
    LaunchedEffect(loader) { loader.load() }
    return loader
}
