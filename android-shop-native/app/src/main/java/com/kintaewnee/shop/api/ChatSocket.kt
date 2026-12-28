package com.kintaewnee.shop.api

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.kintaewnee.shop.Config
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener

/** สายสด (WebSocket ไปห้องบน Cloudflare): ห้องออเดอร์ ห้องแอดมิน ห้องถามก่อนสั่ง และสายของทั้งร้าน · โปรโตคอล: docs/CHAT-REALTIME.md
 *  - สายบอกว่า "มีของใหม่" แล้วหน้าแชทไปโหลดเอง
 *  - ออกจากแอป = ปิดสาย · หลุด = ต่อใหม่ช้าลงเรื่อย ๆ 1→30 วินาที
 *  - ต่อไม่ติด 6 ครั้งติด = เหลือลองทุก 1 นาที · เซิร์ฟเวอร์ตอบ 404/409/426/503 = เลิก (หน้าแชทยังดึงแบบเดิม)
 *  - ถามว่าสายยังอยู่ไหมทุก 10 วินาที ไม่ตอบก่อนรอบถัดไป = สายตายแล้ว ต่อใหม่ทันที (เปลี่ยน Wi-Fi เข้าลิฟต์ พักเครื่อง)
 *  เหมือน ios-shop/KinTaewNeeShop/API/ChatSocket.swift */
class ChatSocket(private val scope: CoroutineScope) {
    enum class Signal { Changed, Seen, Typing }

    /** ห้องรับสายแล้ว (ได้ hello) */
    var connected by mutableStateOf(false)
        private set
    var onSignal: ((Signal) -> Unit)? = null

    private var path: String? = null
    private var job: Job? = null
    private var socket: WebSocket? = null
    private var fails = 0
    private var gaveUp = false

    private companion object {
        /** สายเงียบได้นาน ๆ (ไม่ตัดเพราะ readTimeout) · ping ของโปรโตคอลเอง Cloudflare ตอบให้โดยไม่ปลุกห้อง (ไม่เสียโควตา) */
        val wsHttp by lazy { Api.http.newBuilder().readTimeout(0, TimeUnit.SECONDS).pingInterval(10, TimeUnit.SECONDS).build() }
    }

    /** path = ที่อยู่ของสายใต้ apiBase เช่น /orders/<รหัส>/ws */
    fun start(path: String) {
        this.path = path
        if (job?.isActive == true) return
        job = scope.launch { run() }
    }

    fun stop() {
        job?.cancel()
        job = null
        socket?.close(1000, null)
        socket = null
        connected = false
        // กลับเข้าแอปหรือเปิดหน้าใหม่ = ลองต่อใหม่ได้ แม้รอบก่อนต่อไม่ติดจนเลิก
        fails = 0
        gaveUp = false
    }

    /** ได้เครือข่ายใหม่ (เน็ตกลับมา หรือสลับ Wi-Fi กับเน็ตมือถือ): สายเดิมใช้ต่อไม่ได้ ต่อใหม่ทันที */
    fun restart() {
        val p = path ?: return
        if (job == null) return
        stop()
        start(p)
    }

    /** บอกอีกฝั่งว่ากำลังพิมพ์ · ยังไม่ต่อ = false (ใช้ทางเดิม POST /typing) */
    fun sendTyping(): Boolean {
        val s = socket ?: return false
        if (!connected) return false
        return s.send("""{"t":"typing"}""")
    }

    private suspend fun run() {
        var wait = 1L
        while (currentCoroutineContext().isActive && !gaveUp) {
            val p = path ?: return
            if (connectOnce(p)) wait = 1
            if (gaveUp) break
            delay((if (fails >= 6) 60L else wait) * 1000)
            wait = (wait * 2).coerceAtMost(30)
        }
    }

    /** ต่อ 1 รอบจนสายปิด · คืนค่า true ถ้าห้องรับสาย (ได้ hello) */
    private suspend fun connectOnce(path: String): Boolean {
        val base = Config.apiBase.replaceFirst("https://", "wss://").replaceFirst("http://", "ws://")
        val token = runCatching { Api.tokens.validAccessToken() }.getOrNull()
        val req = Request.Builder().url("$base$path").apply {
            if (token != null) header("Authorization", "Bearer $token")
        }.build()
        val done = CompletableDeferred<Int?>()
        var opened = false
        val listener = object : WebSocketListener() {
            override fun onMessage(webSocket: WebSocket, text: String) {
                if (text == "pong") return
                val t = runCatching { Json.parseToJsonElement(text).jsonObject["t"]?.jsonPrimitive?.content }.getOrNull() ?: return
                scope.launch {
                    if (socket !== webSocket) return@launch // สายเก่าที่ปิดไปแล้ว
                    when (t) {
                        "hello" -> { opened = true; fails = 0; connected = true }
                        "changed" -> onSignal?.invoke(Signal.Changed)
                        "seen" -> onSignal?.invoke(Signal.Seen)
                        "typing" -> onSignal?.invoke(Signal.Typing)
                        else -> Unit // ชนิดใหม่ในอนาคต = ข้าม
                    }
                }
            }

            override fun onClosing(webSocket: WebSocket, code: Int, reason: String) {
                webSocket.close(1000, null)
            }

            override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
                done.complete(null)
            }

            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                done.complete(response?.code)
            }
        }
        val ws = wsHttp.newWebSocket(req, listener)
        socket = ws
        try {
            when (done.await()) {
                401 -> runCatching { Api.tokens.refresh(force = true) } // โทเค็นหมดอายุ: ต่ออายุแล้วต่อใหม่
                404, 409, 426, 503 -> gaveUp = true
            }
        } finally {
            ws.cancel()
            if (socket === ws) {
                socket = null
                connected = false
                if (!opened) fails += 1
            }
        }
        return opened
    }
}
