import Foundation

/// กล่องที่แอปกับวิดเจ็ตใช้ร่วมกัน (App Group) · กติกาอยู่ที่ docs/WIDGETS.md
/// เก็บเฉพาะกุญแจอ่านอย่างเดียวของวิดเจ็ต ไม่ใช่ token ของแอป · ออกจากระบบแล้วหลังบ้านยกเลิกกุญแจให้เอง
enum WidgetBox {
    static let group = "group.com.kintaewnee.customer"
    /// nil = แอปถูกสร้างโดยไม่มีสิทธิ์ App Group วิดเจ็ตจะชวนเปิดแอปแทน
    private static let box: UserDefaults? = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group) == nil ? nil : UserDefaults(suiteName: group)

    static var available: Bool { box != nil }
    static var token: String? {
        get { box?.string(forKey: "token") }
        set { box?.set(newValue, forKey: "token") }
    }
    static var base: URL? {
        get { box?.string(forKey: "base").flatMap(URL.init(string:)) }
        set { box?.set(newValue?.absoluteString, forKey: "base") }
    }
    /// คำตอบล่าสุด ใช้ตอนเน็ตหลุด
    static var last: Data? {
        get { box?.data(forKey: "last") }
        set { box?.set(newValue, forKey: "last") }
    }

    static func clear() {
        for k in ["token", "base", "last"] { box?.removeObject(forKey: k) }
    }

    /// nil = ยังไม่ล็อกอิน หรือยังไม่เคยโหลดได้เลย
    static func fetch() async -> WidgetSnap? {
        guard let token, let base else { return nil }
        var req = URLRequest(url: base.appendingPathComponent("widget"), cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 15)
        req.setValue(token, forHTTPHeaderField: "X-Widget-Token")
        if let (data, res) = try? await URLSession.shared.data(for: req), let http = res as? HTTPURLResponse {
            if http.statusCode == 401 {
                // กุญแจนี้ใช้ไม่ได้แล้ว (แอปอาจเพิ่งเปลี่ยนอันใหม่ อย่าลบของใหม่)
                if self.token == token { clear() }
                return nil
            }
            if http.statusCode == 200, let snap = try? JSONDecoder().decode(WidgetSnap.self, from: data) {
                last = data
                return snap
            }
        }
        return last.flatMap { try? JSONDecoder().decode(WidgetSnap.self, from: $0) }
    }
}

/// คำตอบของ GET /widget ฝั่งลูกค้า · ไม่มียอดเงิน ที่อยู่ หรือเบอร์โทร
struct WidgetSnap: Decodable {
    struct Order: Decodable { let id: String; let code: String; let shop: String; let method: String; let live: OrderLive }
    struct Again: Decodable { let id: String; let shop: String; let items: String }
    struct Fav: Decodable, Identifiable { let id: String; let name: String; let queue: Int }
    /// เวลาที่หลังบ้านตอบ
    let at: Int
    let order: Order?
    /// ออเดอร์อื่นที่ยังไม่จบ
    let more: Int
    let again: Again?
    let favs: [Fav]
}

/// ลิงก์จากวิดเจ็ต → หน้าในแอป (RootView)
enum WidgetLink: Equatable {
    case home, spin
    case shop(String)
    /// สั่งเหมือนเดิม: ใส่ตะกร้าจากออเดอร์นี้แล้วไปหน้ายืนยัน
    case again(String)

    var url: URL {
        var c = URLComponents()
        c.scheme = "kintaewnee"
        c.host = "widget"
        switch self {
        case .home: c.path = "/home"
        case .spin: c.path = "/spin"
        case .shop(let id): c.path = "/shop"; c.queryItems = [URLQueryItem(name: "id", value: id)]
        case .again(let id): c.path = "/again"; c.queryItems = [URLQueryItem(name: "id", value: id)]
        }
        return c.url!
    }

    init?(_ url: URL) {
        guard url.scheme == "kintaewnee", url.host() == "widget" else { return nil }
        let id = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.first { $0.name == "id" }?.value
        switch (url.lastPathComponent, id) {
        case ("spin", _): self = .spin
        case ("shop", let id?): self = .shop(id)
        case ("again", let id?): self = .again(id)
        default: self = .home
        }
    }
}
