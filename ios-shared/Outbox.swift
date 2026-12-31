import Combine
import Network
import SwiftUI
import UIKit

/// คิวข้อความแชทที่รอส่ง ใช้ร่วมกันทุกห้อง · กติกาเดียวกับเว็บ (src/lib/outbox-core.ts) และ Android (Outbox.kt) · ดู docs/CHAT-REALTIME.md "ส่งแล้วไม่ซ้ำ ไม่หาย"
/// - ส่งทีละข้อความตามลำดับที่กด · เน็ตหลุดหรือเซิร์ฟเวอร์สะดุด = ลองใหม่เอง นานสุด 10 นาที แล้วค่อยให้คนกดส่งใหม่
/// - ลองใหม่ด้วยรหัสเดิม (X-Send-Id) เซิร์ฟเวอร์จึงไม่บันทึกซ้ำ · ออกจากห้องหรือปิดแอปก็ยังส่งต่อ (รูปส่งต่อเฉพาะตอนแอปยังเปิดอยู่)
/// - ออกจากระบบหรือเปลี่ยนบัญชี = ทิ้งทั้งข้อความรอส่งและร่าง
@MainActor
final class Outbox: ObservableObject {
    static let shared = Outbox()

    struct Item: Identifiable, Codable, Equatable {
        enum State: String, Codable { case sending, queued, failed, sent }
        /// รหัสที่แอปตั้ง ใช้ตัวเดิมทุกครั้งที่ลองใหม่
        let id: String
        let path: String
        let body: String
        var at: Int
        var state: State
        var tries = 0
        /// หัวข้อเคส (ห้องทีมงาน)
        var topic: String?
        /// ตอบข้อความไหน (เก็บแค่รหัส ไม่เก็บสำเนาข้อความเดิมในเครื่อง)
        var replyTo: String?
        /// รหัสสติกเกอร์ (body = ชื่อ)
        var sticker: String?
        /// เซิร์ฟเวอร์ไม่รับ: เหตุผล
        var error: String?
        /// ส่งถึงแล้ว: รหัสในห้อง (รอให้รายการที่โหลดมีข้อความนี้แล้วค่อยเอาออก ข้อความจึงไม่กระพริบ)
        var serverId: String?
    }

    @Published private(set) var items: [Item] = []
    @Published private(set) var online = true
    /// ส่งถึงแล้ว: ห้องที่เปิดอยู่โหลดใหม่ทันที
    let sent = PassthroughSubject<String, Never>()

    private var images: [String: UIImage] = [:]
    private var running: Set<String> = []
    private var owner: String?
    private var background = UIBackgroundTaskIdentifier.invalid
    private let monitor = NWPathMonitor()
    private let disk = UserDefaults.standard
    private static let giveUp = 600

    private init() {
        monitor.pathUpdateHandler = { path in
            let on = path.status == .satisfied
            Task { @MainActor in
                Outbox.shared.online = on
                if on { Outbox.shared.resume() }
            }
        }
        monitor.start(queue: DispatchQueue(label: "ktn.outbox"))
    }

    // MARK: - ใช้จากห้องแชท

    func pending(_ path: String) -> [Item] { items.filter { $0.path == path } }
    func image(_ id: String) -> UIImage? { images[id] }

    func send(_ path: String, _ body: String, topic: String? = nil, image: UIImage? = nil, replyTo: String? = nil, sticker: Sticker? = nil) {
        let text = body.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty else { return }
        let item = Item(id: UUID().uuidString, path: path, body: text, at: Self.now, state: online ? .sending : .queued, topic: topic, replyTo: replyTo, sticker: sticker?.rawValue)
        if let image { images[item.id] = image }
        items.append(item)
        save()
        run(path)
    }

    func retry(_ id: String) {
        guard let i = items.firstIndex(where: { $0.id == id }) else { return }
        items[i].state = .queued
        items[i].error = nil
        items[i].at = Self.now
        save()
        run(items[i].path)
    }

    func drop(_ id: String) {
        items.removeAll { $0.id == id }
        images[id] = nil
        save()
    }

    /// ห้องโหลดรายการล่าสุดแล้ว: ข้อความที่ส่งถึงและอยู่ในรายการแล้ว ไม่ต้องโชว์ซ้ำ
    func settle(_ path: String, _ loaded: some Sequence<String>) {
        let ids = Set(loaded)
        let done = items.filter { $0.path == path && $0.state == .sent && ($0.serverId.map(ids.contains) ?? true) }
        for d in done { images[d.id] = nil }
        if !done.isEmpty { items.removeAll { d in done.contains { $0.id == d.id } } }
    }

    // MARK: - ห้องที่เพิ่งเปิด (เปิดซ้ำเห็นข้อความเดิมทันที แล้วของใหม่มาแทน)

    private var rooms: [String: Any] = [:]
    func recall<T>(_ path: String, as type: T.Type = T.self) -> T? { rooms[path] as? T }
    func remember(_ path: String, _ response: Any) {
        if rooms.count >= 30 { rooms.removeAll() }
        rooms[path] = response
    }

    // MARK: - ร่าง (ออกจากห้องแล้วกลับมายังอยู่ 24 ชม.)

    func draft(_ path: String) -> String {
        guard let d = drafts[path], let text = d["t"] as? String, let at = d["at"] as? Int, Self.now - at < 86400 else { return "" }
        return text
    }

    func keepDraft(_ path: String, _ text: String) {
        var all = drafts.filter { Self.now - (($0.value["at"] as? Int) ?? 0) < 86400 }
        all[path] = text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? nil : ["t": text, "at": Self.now]
        disk.set(all, forKey: "ktn.drafts")
    }

    private var drafts: [String: [String: Any]] { disk.dictionary(forKey: "ktn.drafts") as? [String: [String: Any]] ?? [:] }

    // MARK: - บัญชี

    /// รู้แล้วว่าใครเข้าสู่ระบบอยู่ (Session.me เปลี่ยน)
    func bind(_ userId: String?) {
        if owner == userId, owner != nil { return }
        owner = userId
        rooms = [:]
        if disk.string(forKey: "ktn.outboxOwner") != userId {
            items = []
            images = [:]
            disk.set(userId, forKey: "ktn.outboxOwner")
            disk.removeObject(forKey: "ktn.outbox")
            disk.removeObject(forKey: "ktn.drafts")
        } else if userId != nil, items.isEmpty, let data = disk.data(forKey: "ktn.outbox"), let kept = try? JSONDecoder().decode([Item].self, from: data) {
            items = kept.map { k in
                var i = k
                i.state = k.state == .failed || Self.now - k.at > Self.giveUp ? .failed : .queued
                return i
            }
        }
        if userId != nil { resume() }
    }

    /// ส่งทุกห้องที่ค้างอยู่ (เปิดแอป เน็ตกลับมา)
    func resume() {
        guard owner != nil else { return }
        for path in Set(items.map(\.path)) { run(path) }
    }

    // MARK: - ส่ง

    private static var now: Int { Int(Date().timeIntervalSince1970) }

    private func save() {
        let keep = items.filter { $0.state != .sent && images[$0.id] == nil }
        if keep.isEmpty { disk.removeObject(forKey: "ktn.outbox") } else { disk.set(try? JSONEncoder().encode(keep), forKey: "ktn.outbox") }
    }

    private func patch(_ id: String, _ change: (inout Item) -> Void) {
        guard let i = items.firstIndex(where: { $0.id == id }) else { return }
        change(&items[i])
        save()
    }

    private func run(_ path: String) {
        guard !running.contains(path) else { return }
        running.insert(path)
        holdBackground()
        Task {
            await drain(path)
            running.remove(path)
            if running.isEmpty { releaseBackground() }
            // มีข้อความเข้ามาตอนกำลังจะจบรอบพอดี
            if online, items.contains(where: { $0.path == path && $0.state == .sending && $0.tries == 0 }) { run(path) }
        }
    }

    /// เพิ่งกดส่งแล้วปิดแอปทันที: ขอเวลาระบบส่งให้จบ
    private func holdBackground() {
        guard background == .invalid else { return }
        background = UIApplication.shared.beginBackgroundTask(withName: "ktn.outbox") { [weak self] in
            MainActor.assumeIsolated { self?.releaseBackground() }
        }
    }

    private func releaseBackground() {
        guard background != .invalid else { return }
        UIApplication.shared.endBackgroundTask(background)
        background = .invalid
    }

    private func drain(_ path: String) async {
        while let item = items.first(where: { $0.path == path && ($0.state == .sending || $0.state == .queued) }) {
            guard online else { return patch(item.id) { $0.state = .queued } }
            patch(item.id) { $0.state = .sending; $0.tries += 1 }
            do {
                let said = try await post(item, attempt: item.tries + 1)
                patch(item.id) { $0.state = .sent; $0.serverId = said.id }
                sent.send(path)
            } catch {
                let e = error as? APIError
                // เซิร์ฟเวอร์ไม่รับข้อความนี้ = ลองซ้ำก็ไม่ผ่าน · นอกนั้น (เน็ต รอนาน เซิร์ฟเวอร์สะดุด) ลองใหม่
                let refused = e.map { $0.status >= 400 && $0.status < 500 && $0.status != 429 } ?? false
                if refused || Self.now - item.at > Self.giveUp {
                    patch(item.id) { $0.state = .failed; $0.error = refused ? e?.message : nil }
                    continue
                }
                patch(item.id) { $0.state = .queued }
                guard online else { return }
                let wait = min(0.5 * pow(2, Double(item.tries)), 30) * Double.random(in: 0.8...1.2)
                try? await Task.sleep(nanoseconds: UInt64(wait * 1_000_000_000))
            }
        }
    }

    private func post(_ item: Item, attempt: Int) async throws -> Said {
        if let image = images[item.id] {
            let file = await Task.detached(priority: .userInitiated) { ImageEncoder.chatPhoto(image) }.value
            let photo = item.path.hasPrefix("/orders/") ? item.path + "/photo" : item.path.replacingOccurrences(of: "/messages", with: "/photo")
            let said = try await APIClient.shared.sayPhoto(photo + (item.topic.map { "?topic=\($0)" } ?? ""), file, key: item.id, attempt: attempt)
            ChatPhotoStore.keep(image, item.path.hasPrefix("/orders/") ? "\(item.path)/\(said.id)/photo" : photo + "s/\(said.id)")
            return said
        }
        return try await APIClient.shared.say(item.path, ["body": item.body, "topic": item.topic, "reply_to": item.replyTo, "kind": item.sticker.map { _ in "sticker" }, "sticker": item.sticker], key: item.id, attempt: attempt)
    }
}

/// คำตอบของการส่งข้อความ
struct Said: Decodable { let id: String; let createdAt: Int? }
