import Foundation

// ข้อมูลของหน้าบัญชีใหม่ (แคนวาส iOS แถว "บัญชี · ใหม่") · รูปแบบตาม docs/APP-API.md
// หัวข้อ "หน้าบัญชีใหม่ ชวนเพื่อน แจ้งปัญหา" (migration 0039) · เงินเป็นสตางค์ · เวลาเป็นวินาที
// endpoint ที่เซิร์ฟเวอร์ยังไม่มี (404) = ซ่อนแถวนั้น

/// สรุปการกินรายเดือน (GET /account/summary?month=YYYY-MM) · เห็นแค่เจ้าของบัญชี
struct EatingSummary: Decodable {
    struct TopShop: Decodable, Hashable { let id: String; let name: String; let orders: Int; var spent: Int? = nil }
    struct TopMenu: Decodable, Hashable { let name: String; let qty: Int }
    let month: String
    let orders: Int
    let spent: Int
    var avg: Int? = nil
    var prevSpent: Int? = nil
    /// ยอดรายสัปดาห์ นับทีละ 7 วันจากวันที่ 1
    var weekly: [Int]? = nil
    var topShops: [TopShop]? = nil
    var topMenu: TopMenu? = nil
    /// ชั่วโมงที่สั่งบ่อย 0–23
    var usualHour: Int? = nil

    var average: Int { avg ?? (orders > 0 ? spent / orders : 0) }

    /// ป้ายสัปดาห์ "1–7" "8–14" … ช่วงสุดท้ายจบที่วันสิ้นเดือน
    var weekLabels: [String] {
        let days = AcctFormat.daysIn(month)
        return (weekly ?? []).indices.map { i in "\(i * 7 + 1)–\(min((i + 1) * 7, days))" }
    }

    var usualHourText: String? { usualHour.map { String(format: "%02d:00–%02d:00 น.", $0, ($0 + 1) % 24) } }
}

/// ที่อยู่ที่บันทึกไว้ (GET /account/addresses) · ใช้กับร้านที่ส่งเอง · ต้องปักหมุด
struct SavedAddress: Decodable, Identifiable, Hashable {
    let id: String
    /// ชื่อเรียกที่เจ้าของเห็นคนเดียว เช่น บ้าน คอนโด
    let label: String
    /// ชื่อสถานที่ที่ร้านเห็น · nil = แถวเดิม ใช้ label
    var place: String? = nil
    var note: String? = nil
    let lat: Double
    let lng: Double
    var isDefault: Bool? = nil

    var placeName: String { place.flatMap { $0.isEmpty ? nil : $0 } ?? label }
    var nick: String { placeName == label ? "" : label }
    /// ค่าที่บันทึก: ไม่ตั้งชื่อเรียก = ใช้ชื่อสถานที่ (เหมือน savedBody ใน shared/drop-note.ts)
    static func names(nick: String, place: String) -> [String: Any?] {
        let n = nick.trimmingCharacters(in: .whitespaces), p = place.trimmingCharacters(in: .whitespaces)
        return ["label": String((n.isEmpty ? p : n).prefix(40)), "place": p]
    }
}
struct AddressesResponse: Decodable { let addresses: [SavedAddress]; var max: Int? = nil }

/// โค้ดของฉัน (GET /account/codes)
struct MyCode: Decodable, Identifiable, Hashable {
    let id: String
    let code: String
    /// invite · platform · shop
    var source: String? = nil
    var shopId: String? = nil
    var shopName: String? = nil
    var description: String? = nil
    var discount: Discount? = nil
    var expiresAt: Int? = nil
    /// available · used · expired
    var state: String? = nil

    /// ยอดลดแยกช่อง · baht: value = สตางค์ · percent: value = 1–100, maxDiscount = ลดสูงสุด (สตางค์)
    struct Discount: Decodable, Hashable {
        let kind: String
        let value: Int
        var minOrder: Int? = nil
        var maxDiscount: Int? = nil
    }

    private static func baht(_ satang: Int) -> String {
        let f = NumberFormatter()
        f.numberStyle = .decimal
        f.maximumFractionDigits = 2
        return (f.string(from: NSNumber(value: Double(satang) / 100)) ?? "\(satang / 100)") + "฿"
    }

    /// ยอดลดตัวใหญ่ เช่น 20฿ หรือ 15% (nil = เซิร์ฟเวอร์เก่าไม่มีช่องนี้)
    var amountText: String? {
        guard let d = discount, d.value > 0 else { return nil }
        return d.kind == "percent" ? "\(d.value)%" : Self.baht(d.value)
    }

    /// เงื่อนไขจากช่อง discount เช่น "ลดสูงสุด 30฿ · เมื่อซื้อครบ 100฿" · ไม่มีช่องนี้ใช้คำอธิบายของเซิร์ฟเวอร์
    var conditionText: String? {
        guard let d = discount, d.value > 0 else { return description }
        var parts: [String] = []
        if d.kind == "percent", let m = d.maxDiscount, m > 0 { parts.append("ลดสูงสุด \(Self.baht(m))") }
        if let min = d.minOrder, min > 0 { parts.append("เมื่อซื้อครบ \(Self.baht(min))") }
        return parts.isEmpty ? "ไม่มีขั้นต่ำ" : parts.joined(separator: " · ")
    }

    var tab: String { state == "used" ? "used" : state == "expired" ? "expired" : "available" }
    var sourceText: String {
        switch source {
        case "invite": return "ได้จากชวนเพื่อน · ใช้ได้ทุกร้าน"
        case "platform": return "จากกินแถวนี้ · ใช้ได้ทุกร้าน"
        default: return shopName.map { "ใช้ได้ที่ \($0)" } ?? ""
        }
    }
}
struct MyCodesResponse: Decodable { let codes: [MyCode] }

/// ข้อมูลการกิน (GET/PUT /account/diet → { diet }) · ตอนสั่งลูกค้าเลือกเองว่าจะส่งให้ร้านไหม (sendDiet)
/// ตัวเลือกตรงกับ shared/diet.ts
struct DietInfo: Codable, Hashable {
    var allergies: [String] = []
    /// none · mild · normal · hot
    var spice: String? = nil
    var diets: [String] = []
    var note: String = ""

    static let spiceLabels: [(String, String)] = [("none", "ไม่เผ็ด"), ("mild", "เผ็ดน้อย"), ("normal", "ปกติ"), ("hot", "เผ็ดมาก")]
    private static let spiceText = ["none": "ไม่เผ็ด", "mild": "เผ็ดน้อย", "normal": "เผ็ดปกติ", "hot": "เผ็ดมาก"]
    static let allergyPresets = ["ถั่วลิสง", "อาหารทะเล", "นมวัว", "ไข่", "แป้งสาลี"]
    static let dietPresets = ["มังสวิรัติ", "เจ", "ไม่ทานหมู", "ไม่ใส่ผักชี"]

    var isEmpty: Bool { allergies.isEmpty && spice == nil && diets.isEmpty && note.isEmpty }

    init() {}

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        allergies = try c.decodeIfPresent([String].self, forKey: .allergies) ?? []
        spice = try c.decodeIfPresent(String.self, forKey: .spice)
        diets = try c.decodeIfPresent([String].self, forKey: .diets) ?? []
        note = try c.decodeIfPresent(String.self, forKey: .note) ?? ""
    }

    /// ข้อความแบบที่ร้านเห็น (เหมือน dietNote ใน shared/diet.ts) เช่น "แพ้: ถั่วลิสง · ไม่เผ็ด · ไม่ใส่ผักชี"
    var text: String {
        var parts: [String] = []
        if !allergies.isEmpty { parts.append("แพ้: " + allergies.joined(separator: ", ")) }
        if let spice, let t = Self.spiceText[spice] { parts.append(t) }
        if !diets.isEmpty { parts.append(diets.joined(separator: ", ")) }
        if !note.isEmpty { parts.append(note) }
        return parts.joined(separator: " · ")
    }

    var json: [String: Any?] { ["allergies": allergies, "spice": spice ?? NSNull(), "diets": diets, "note": note] }
}
struct DietResponse: Decodable { let diet: DietInfo }

/// รีวิวของฉัน (GET /account/reviews)
struct MyReviews: Decodable {
    struct Pending: Decodable, Identifiable, Hashable {
        var id: String { orderId }
        let orderId: String
        let code: String
        var completedAt: Int? = nil
        var shopId: String? = nil
        let shopName: String
        var items: String? = nil
    }
    struct Written: Decodable, Identifiable, Hashable {
        var id: String { orderId }
        let orderId: String
        let rating: Int
        var body: String? = nil
        var tags: [String]? = nil
        var reply: String? = nil
        /// ทีมงานกินแถวนี้ตอบ (คนละช่องกับร้าน)
        var teamReply: String? = nil
        let createdAt: Int
        var editedAt: Int? = nil
        var shopId: String? = nil
        let shopName: String
        var items: String? = nil
        /// แก้หรือลบได้ภายใน 7 วันหลังรีวิว
        var editable: Bool? = nil
    }
    var pending: [Pending] = []
    var written: [Written] = []
    var shownAs: String? = nil

    private enum CodingKeys: String, CodingKey { case pending, written, shownAs }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        pending = try c.decodeIfPresent([Pending].self, forKey: .pending) ?? []
        written = try c.decodeIfPresent([Written].self, forKey: .written) ?? []
        shownAs = try c.decodeIfPresent(String.self, forKey: .shownAs)
    }
}

/// ชวนเพื่อน (GET /account/invite) · กินแถวนี้ออกส่วนลด แอดมินเปิด/ปิดและตั้งยอด · enabled=false = ซ่อน
struct InviteInfo: Decodable {
    struct Friend: Decodable, Hashable { let name: String; let state: String; let at: Int }
    let enabled: Bool
    var code: String? = nil
    var friendAmount: Int? = nil
    var rewardAmount: Int? = nil
    var minOrder: Int? = nil
    var rewardDays: Int? = nil
    var invitedCount: Int? = nil
    var invited: [Friend]? = nil
}

/// ตั้งค่าแจ้งเตือนรายหมวด (GET/PUT /account/notify-prefs → { prefs }) · ปิด = ไม่ส่ง Push หมวดนั้น
struct NotifySettings: Codable, Hashable {
    var order = true
    var chat = true
    var dailySpin = true
    var review = true
    var favOpen = true
    var promo = true

    init() {}

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        order = try c.decodeIfPresent(Bool.self, forKey: .order) ?? true
        chat = try c.decodeIfPresent(Bool.self, forKey: .chat) ?? true
        dailySpin = try c.decodeIfPresent(Bool.self, forKey: .dailySpin) ?? true
        review = try c.decodeIfPresent(Bool.self, forKey: .review) ?? true
        favOpen = try c.decodeIfPresent(Bool.self, forKey: .favOpen) ?? true
        promo = try c.decodeIfPresent(Bool.self, forKey: .promo) ?? true
    }

    /// ข้อความตรงกับ NOTIFY_LABEL ใน shared/notify-prefs.ts
    static let rows: [(WritableKeyPath<NotifySettings, Bool>, String, String)] = [
        (\.order, "สถานะออเดอร์", "ร้านรับออเดอร์ อาหารพร้อม ร้านยกเลิก"),
        (\.chat, "ข้อความแชท", "ร้านตอบในแชทออเดอร์"),
        (\.favOpen, "ร้านโปรดเปิดร้าน", "ร้านที่กดหัวใจไว้เปิดแล้ว"),
        (\.dailySpin, "จับฉลากรายวัน", "ชวนเขย่าปิ่นโตตอนเที่ยง"),
        (\.review, "ให้คะแนนหลังกิน", "ชวนรีวิวหลังรับอาหาร"),
        (\.promo, "โค้ดส่วนลดและโปรโมชัน", "โค้ดใหม่ ประกาศจากแอป"),
    ]

    var onCount: Int { Self.rows.filter { self[keyPath: $0.0] }.count }

    var json: [String: Any?] {
        ["order": order, "chat": chat, "daily_spin": dailySpin, "review": review, "fav_open": favOpen, "promo": promo]
    }
}
struct NotifyResponse: Decodable { let prefs: NotifySettings }

/// ร้านและเมนูโปรด (GET /account/favorites)
struct AccountFavorites: Decodable {
    struct Shop: Decodable, Identifiable, Hashable { let id: String; let name: String; var imageUrl: String? = nil; var rating: Double? = nil }
    struct Menu: Decodable, Identifiable, Hashable {
        let id: String
        let name: String
        let price: Int
        var available: Bool? = nil
        var imageUrl: String? = nil
        let shopId: String
        let shopName: String
    }
    let shops: [Shop]
    let menus: [Menu]
}

/// แจ้งปัญหาออเดอร์ (POST {category, body} / GET /orders/:id/problem)
struct OrderProblem: Decodable, Hashable {
    var id: String? = nil
    let category: String
    var categoryText: String? = nil
    var body: String? = nil
    /// open · escalated · following · closed
    var status: String? = nil
    let createdAt: Int
    var shopRepliedAt: Int? = nil
    var escalatedAt: Int? = nil

    /// ตรงกับ PROBLEM_CATEGORIES ใน shared/problems.ts
    static let kinds: [(String, String)] = [
        ("missing", "ได้ของไม่ครบ"),
        ("wrong", "ได้ผิดเมนู"),
        ("food", "อาหารมีปัญหา"),
        ("not_confirmed", "จ่ายแล้ว แต่ร้านยังไม่ยืนยัน"),
        ("no_refund", "ร้านยกเลิก แต่ยังไม่ได้เงินคืน"),
        ("other", "อื่น ๆ"),
    ]
    var label: String { categoryText ?? Self.kinds.first { $0.0 == category }?.1 ?? category }

    var statusText: String {
        switch status {
        case "escalated": return "ร้านยังไม่ตอบ ส่งถึงทีมงานแล้ว"
        case "following": return "ทีมงานกำลังตามเรื่อง"
        case "closed": return "ปิดเรื่องแล้ว"
        default: return shopRepliedAt != nil ? "ร้านตอบในแชทแล้ว" : "รอร้านตอบในแชท"
        }
    }
}
struct OrderProblemResponse: Decodable { let problem: OrderProblem? }
