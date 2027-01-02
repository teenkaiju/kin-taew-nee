import SwiftUI

// ของเสริมหน้าแรกที่แอดมินตั้ง (#313): แถบปักหมุด ชุดการ์ด และหน้าต่างตอนเปิดแอป · กติกาเดียวกับ shared/home-extras.ts
// ชนิด ตำแหน่ง หรือปลายทางที่แอปรุ่นนี้ไม่รู้จัก = ข้ามไป · โหลดไม่ได้ = ไม่แสดง ไม่ขึ้นข้อความผิดพลาด

struct HomePin: Decodable, Equatable {
    let id: String
    let level: String
    let title: String
    let body: String
    let target: String
    let closable: Bool
}

struct HomeTile: Decodable, Hashable {
    let title: String
    let sub: String
    let icon: String
    let imageUrl: String?
    let target: String
}

struct HomeGroup: Decodable, Identifiable, Hashable {
    let id: String
    let kind: String
    let title: String
    let sub: String
    let cover: String
    let imageUrl: String?
    let color: String
    let page: String
    let spot: String
    let ad: Bool
    let endsAt: Int?
    let tag: String?
    let shopIds: [String]
    let tiles: [HomeTile]

    /// ร้านที่สั่งได้ตอนนี้ตามลำดับของชุด · น้อยกว่า 2 = ซ่อนทั้งชุด
    func open(_ shops: [ShopSummary]) -> [ShopSummary] {
        let list = all(shops).filter(\.isOpen)
        return list.count < 2 ? [] : list
    }
    func all(_ shops: [ShopSummary]) -> [ShopSummary] {
        let by = Dictionary(shops.map { ($0.id, $0) }) { a, _ in a }
        return shopIds.compactMap { by[$0] }
    }

    private var rgb: (Double, Double, Double) {
        let n = UInt32(color.dropFirst(), radix: 16) ?? 0xFFE4D6
        return (Double((n >> 16) & 0xFF) / 255, Double((n >> 8) & 0xFF) / 255, Double(n & 0xFF) / 255)
    }
    var bg: Color { let c = rgb; return Color(red: c.0, green: c.1, blue: c.2) }
    /// ตัวหนังสือดำหรือขาว เลือกอันที่อ่านชัดกว่า
    private var dark: Bool {
        func l(_ v: Double) -> Double { v <= 0.03928 ? v / 12.92 : pow((v + 0.055) / 1.055, 2.4) }
        let c = rgb, lum = 0.2126 * l(c.0) + 0.7152 * l(c.1) + 0.0722 * l(c.2)
        return (lum + 0.05) / (l(17.0 / 255) + 0.05) >= 1.05 / (lum + 0.05)
    }
    var ink: Color { dark ? Color(hex: 0x111111) : .white }
    var onInk: Color { dark ? .white : Color(hex: 0x111111) }
}

struct HomeExtrasReply: Decodable { let pin: HomePin?; let groups: [HomeGroup] }

struct HomePopup: Decodable, Identifiable {
    let id: String
    let kind: String
    let layout: String
    let imageUrl: String?
    let title: String
    let body: String
    let cta: String
    let target: String
    let often: String
}

/// ปลายทางเมื่อกด
enum HomeTarget {
    case route(Route), tab(Int), none

    init(_ raw: String) {
        let p = raw.split(separator: ":", maxSplits: 1).map(String.init)
        switch (p.first ?? "", p.count > 1 ? p[1] : nil) {
        case ("shop", let id?): self = .route(.shop(id))
        case ("group", let id?): self = .route(.group(id))
        case ("find", let word?): self = .route(.find(word))
        case ("search", nil): self = .route(.find(""))
        case ("codes", nil): self = .route(.codes)
        case ("invite", nil): self = .route(.invite)
        case ("spin", nil): self = .tab(1)
        case ("orders", nil): self = .tab(2)
        default: self = .none
        }
    }
    var exists: Bool { if case .none = self { false } else { true } }
}

@MainActor
final class HomeExtras: ObservableObject {
    static let shared = HomeExtras()
    @Published private(set) var groups: [HomeGroup]
    @Published private(set) var pin: HomePin?
    private var sent: Set<String> = []

    private struct Status: Decodable { let maintenance: Maintenance }
    private struct Maintenance: Decodable { let on: Bool; let note: String; let until: Int? }

    private init() {
        let old = APIClient.shared.last("/home/extras", as: HomeExtrasReply.self)
        groups = old?.groups ?? []
        pin = old?.pin
    }

    func load() async {
        async let status = try? APIClient.shared.get("/status", as: Status.self)
        if let r = try? await APIClient.shared.fetch("/home/extras", as: HomeExtrasReply.self, keep: true) {
            if groups != r.groups { groups = r.groups }
            let next = await status.flatMap { Self.pin($0.maintenance) } ?? r.pin
            if pin != next { pin = next }
        } else if let m = await status, let p = Self.pin(m.maintenance) { pin = p }
    }

    /// โหมดปิดปรับปรุงขึ้นเป็นแถบด่วนก่อนแถบอื่น
    private static func pin(_ m: Maintenance) -> HomePin? {
        guard m.on else { return nil }
        let until = m.until.map { "ถึง " + Date(timeIntervalSince1970: TimeInterval($0)).formatted(.dateTime.hour().minute().locale(Locale(identifier: "th_TH"))) + " " } ?? ""
        return HomePin(id: "maintenance", level: "urgent", title: "ปิดปรับปรุงชั่วคราว", body: "ยังสั่งออเดอร์ใหม่ไม่ได้\(until.isEmpty ? " " : until)ออเดอร์เดิมทำต่อได้" + (m.note.isEmpty ? "" : " · \(m.note)"), target: "", closable: false)
    }

    func at(_ page: String, _ spot: String? = nil) -> [HomeGroup] { groups.filter { $0.page == page && (spot == nil || $0.spot == spot) } }

    /// คนเห็น/คนกด · เซิร์ฟเวอร์นับคนละครั้งต่ออัน
    func note(_ id: String, tap: Bool = false) {
        guard sent.insert("\(id)\(tap)").inserted else { return }
        struct Empty: Decodable {}
        Task { _ = try? await APIClient.shared.post("/home/seen", json: ["id": id, "tap": tap], as: Empty.self) }
    }

    // MARK: หน้าต่างตอนเปิดแอป

    /// เปิดแอปจากแจ้งเตือน ลิงก์ หรือวิดเจ็ต = ไม่ขึ้นรอบนี้
    var fromLink = false
    private var asked = false
    private static let keys = (day: "ktn.popup.day", seen: "ktn.popup.seen", done: "ktn.popup.done", opened: "ktn.opened")
    /// เปิดแอปครั้งแรก = ไม่ขึ้น
    private let firstOpen: Bool = {
        let was = UserDefaults.standard.bool(forKey: "ktn.opened")
        UserDefaults.standard.set(true, forKey: "ktn.opened")
        return !was
    }()

    /// อันที่จะขึ้นตอนนี้ พร้อมรูปที่โหลดแล้ว · คนละไม่เกิน 1 อันต่อวัน · รูปโหลดไม่ทัน 3 วินาที = ไม่ขึ้นรอบนี้
    func popup() async -> (HomePopup, UIImage?)? {
        guard !asked, !firstOpen, !fromLink else { return nil }
        asked = true
        // ผู้ใช้เปลี่ยนหน้าระหว่างโหลด = ยังไม่นับว่าถามแล้ว กลับมาหน้าแรกค่อยถามใหม่
        defer { if Task.isCancelled { asked = false } }
        struct Reply: Decodable { let popups: [HomePopup] }
        let store = UserDefaults.standard, day = Self.today
        guard store.string(forKey: Self.keys.day) != day, let r = try? await APIClient.shared.get("/home/popups", as: Reply.self) else { return nil }
        let seen = store.stringArray(forKey: Self.keys.seen) ?? [], done = store.stringArray(forKey: Self.keys.done) ?? []
        let rank = ["news": 0, "ours": 1, "ad": 2]
        let list = r.popups.enumerated().filter { _, p in rank[p.kind] != nil && !done.contains(p.id) && !(p.often == "once" && seen.contains(p.id)) }
        guard let p = list.min(by: { (rank[$0.element.kind]!, $0.offset) < (rank[$1.element.kind]!, $1.offset) })?.element else { return nil }
        guard let url = imageURL(p.imageUrl) else { return (p, nil) }
        let req = URLRequest(url: url, cachePolicy: .returnCacheDataElseLoad, timeoutInterval: 3)
        guard let (data, _) = try? await URLSession.shared.data(for: req), let img = UIImage(data: data) else { return nil }
        return (p, img)
    }

    func shown(_ p: HomePopup) {
        UserDefaults.standard.set(Self.today, forKey: Self.keys.day)
        keep(p.id, Self.keys.seen)
        note(p.id)
    }
    func finish(_ p: HomePopup) { keep(p.id, Self.keys.done) }

    private func keep(_ id: String, _ key: String) {
        let old = UserDefaults.standard.stringArray(forKey: key) ?? []
        UserDefaults.standard.set(Array(([id] + old.filter { $0 != id }).prefix(100)), forKey: key)
    }
    private static var today: String {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX"); f.timeZone = TimeZone(identifier: "Asia/Bangkok"); f.dateFormat = "yyyy-MM-dd"
        return f.string(from: Date())
    }
}
