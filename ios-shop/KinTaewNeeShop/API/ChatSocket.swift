import Foundation
import SwiftUI

/// สายแชทเรียลไทม์ของออเดอร์ (WebSocket ไปห้องแชทบน Cloudflare) · โปรโตคอล: docs/CHAT-REALTIME.md
/// - สายบอกว่า "มีของใหม่" แล้วหน้าแชทไปโหลดเอง
/// - ออกจากแอป = ปิดสาย · หลุด = ต่อใหม่ช้าลงเรื่อย ๆ 1→30 วินาที · ต่อไม่ติด 6 ครั้งติด = เหลือลองทุก 1 นาที (หน้าแชทยังดึงแบบเดิม)
/// - ถามว่าสายยังอยู่ไหมทุก 15 วินาที ไม่ตอบใน 5 วินาที = สายตายแล้ว ต่อใหม่ทันที (เปลี่ยน Wi-Fi เข้าลิฟต์ พักเครื่อง)
@MainActor
final class ChatSocket: ObservableObject {
    enum Signal: Equatable {
        case changed
        case seen
        case typing
    }

    @Published private(set) var connected = false
    var onSignal: (@MainActor (Signal) -> Void)?

    private var path: String?
    private var task: URLSessionWebSocketTask?
    private var loop: Task<Void, Never>?
    private var wait: UInt64 = 1
    private var fails = 0
    /// ได้ยินจากห้องล่าสุดเมื่อไร
    private var heard = Date.distantPast

    func start(orderId: String) { start(path: "/orders/\(orderId)/ws") }

    /// ห้องอื่นที่ไม่ใช่ออเดอร์ (แชททีมงาน ถามก่อนสั่ง) · path = ที่อยู่ของสายใต้ apiBase
    func start(path: String) {
        self.path = path
        guard loop == nil else { return }
        wait = 1
        loop = Task { [weak self] in await self?.run() }
    }

    func stop() {
        loop?.cancel()
        loop = nil
        task?.cancel(with: .normalClosure, reason: nil)
        task = nil
        connected = false
        // กลับเข้าแอปหรือเปิดหน้าใหม่ = ลองต่อใหม่ได้ แม้รอบก่อนต่อไม่ติดจนเลิก
        fails = 0
    }

    /// บอกอีกฝั่งว่ากำลังพิมพ์ · ยังไม่ต่อ = false (ใช้ทางเดิม POST /typing)
    func sendTyping() -> Bool {
        guard connected, let task else { return false }
        task.send(.string(#"{"t":"typing"}"#)) { _ in }
        return true
    }

    /// เน็ตกลับมาหรือเพิ่งกดส่งข้อความ: สายต้องพร้อมเดี๋ยวนี้ ไม่รอรอบ
    func nudge() {
        guard let path, loop != nil else { return }
        if connected, let task {
            Task { await check(task) }
        } else {
            stop()
            start(path: path)
        }
    }

    private func run() async {
        while !Task.isCancelled, let path {
            await connectOnce(path)
            if Task.isCancelled { break }
            try? await Task.sleep(nanoseconds: (fails >= 6 ? 60 : wait) * 1_000_000_000)
            wait = min(max(wait * 2, 1), 30)
        }
    }

    /// สายยังอยู่จริงไหม · ห้องตอบ "pong" เอง · เงียบเกิน 5 วินาที = ตัดแล้วต่อใหม่ทันที
    private func check(_ ws: URLSessionWebSocketTask) async {
        let asked = Date()
        ws.send(.string("ping")) { _ in }
        try? await Task.sleep(nanoseconds: 5_000_000_000)
        guard !Task.isCancelled, heard < asked, task === ws else { return }
        wait = 0
        ws.cancel(with: .goingAway, reason: nil)
    }

    private func connectOnce(_ path: String) async {
        let http = Config.apiBase.absoluteString + path
        guard let url = URL(string: http.replacingOccurrences(of: "https://", with: "wss://").replacingOccurrences(of: "http://", with: "ws://")) else { return }
        var req = URLRequest(url: url)
        if let token = await APIClient.shared.tokens.validAccessToken() {
            req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        }
        let ws = URLSession.shared.webSocketTask(with: req)
        task = ws
        ws.resume()
        var opened = false
        let ping = Task { [weak self, weak ws] in
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds: 15_000_000_000)
                guard !Task.isCancelled, let ws else { return }
                await self?.check(ws)
            }
        }
        defer {
            ping.cancel()
            ws.cancel(with: .goingAway, reason: nil)
            if task === ws { task = nil }
            connected = false
            if !opened { fails += 1 }
        }
        while !Task.isCancelled {
            guard let msg = try? await ws.receive() else { return }
            heard = Date()
            guard case let .string(text) = msg, text != "pong" else { continue }
            guard let data = text.data(using: .utf8),
                  let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                  let t = obj["t"] as? String else { continue }
            switch t {
            case "hello":
                // ห้องรับสายแล้ว
                opened = true
                fails = 0
                wait = 1
                connected = true
            case "changed": onSignal?(.changed)
            case "seen": onSignal?(.seen)
            case "typing": onSignal?(.typing)
            default: break
            }
        }
    }
}

/// ห้องที่โหลดใหม่ทันทีเมื่อมีของใหม่: สายสด + ดึงสำรอง (ต่อสายอยู่ 20 วินาที · ไม่มีสาย 4 วินาที) · ออกจากหน้า/แอป = ปิดสาย
private struct LiveRoom: ViewModifier {
    let path: String
    let enabled: Bool
    /// อีกฝั่งกำลังพิมพ์ (หายเองใน 6 วินาที)
    let peerTyping: Binding<Bool>?
    /// ข้อความในช่องพิมพ์: เปลี่ยน = บอกอีกฝั่งว่ากำลังพิมพ์ ไม่เกินทุก 3 วินาที
    let draft: String
    let load: @MainActor () async -> Void
    @State private var typingUntil = Date.distantPast
    @State private var sentAt = Date.distantPast
    @StateObject private var live = ChatSocket()
    @State private var signals = 0
    @Environment(\.scenePhase) private var phase

    private var on: Bool { enabled && phase != .background }

    func body(content: Content) -> some View {
        content
            .task(id: "\(path)|\(on)") {
                guard on else { return }
                live.onSignal = { ev in
                    if ev == .typing { peerIsTyping() } else {
                        peerTyping?.wrappedValue = false
                        if ev == .changed { sentAt = .distantPast }
                        signals += 1
                    }
                }
                live.start(path: path)
                defer { live.stop() }
                while !Task.isCancelled {
                    await load()
                    let from = Date()
                    let seen = signals
                    while !Task.isCancelled, signals == seen, Date().timeIntervalSince(from) < (live.connected ? 60 : 4) {
                        try? await Task.sleep(nanoseconds: 150_000_000)
                    }
                }
            }
            .onReceive(Outbox.shared.$online.dropFirst()) { on in if on { live.nudge() } }
            .onReceive(Outbox.shared.sent) { _ in sentAt = .distantPast; live.nudge() }
            .onChange(of: draft) { _, v in
                guard !v.trimmingCharacters(in: .whitespaces).isEmpty, Date().timeIntervalSince(sentAt) > 3 else { return }
                if live.sendTyping() { sentAt = Date() }
            }
    }

    private func peerIsTyping() {
        guard let peerTyping else { return }
        typingUntil = Date().addingTimeInterval(6)
        peerTyping.wrappedValue = true
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 6_100_000_000)
            if Date() >= typingUntil { peerTyping.wrappedValue = false }
        }
    }
}

/// ฟองข้อความ "กำลังพิมพ์…" ของอีกฝั่ง
struct TypingBubble: View {
    let name: String
    var body: some View {
        HStack {
            Text("กำลังพิมพ์…").font(.kBody).foregroundStyle(Theme.muted)
                .padding(.horizontal, 14).padding(.vertical, 10)
                .background(Theme.surface, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                .accessibilityLabel("\(name) กำลังพิมพ์")
            Spacer(minLength: 48)
        }
    }
}

/// หน้าที่โหลดข้อมูลของตัวเอง (งานส่ง แชทคนส่ง): มีสัญญาณจากสายสดของร้าน = โหลดใหม่ทันที
private struct OnShopLive: ViewModifier {
    @EnvironmentObject private var store: ShopStore
    let load: @MainActor () async -> Void
    func body(content: Content) -> some View {
        content.onChange(of: store.liveTick) { _, _ in Task { await load() } }
    }
}

extension View {
    func onShopLive(_ load: @escaping @MainActor () async -> Void) -> some View { modifier(OnShopLive(load: load)) }
    func liveRoom(_ path: String, enabled: Bool = true, peerTyping: Binding<Bool>? = nil, draft: String = "", load: @escaping @MainActor () async -> Void) -> some View {
        modifier(LiveRoom(path: path, enabled: enabled, peerTyping: peerTyping, draft: draft, load: load))
    }
}
