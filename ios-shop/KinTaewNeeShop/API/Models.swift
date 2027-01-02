import Foundation

// รูปแบบข้อมูลตาม API ของเว็บร้าน (src/features/shop/*) · snake_case แปลงเป็น camelCase อัตโนมัติ
// เงินเป็นสตางค์ · เวลาเป็น Unix วินาที

// MARK: - ผู้ใช้

struct Me: Decodable {
    struct User: Decodable {
        let id: String
        let email: String?
        let name: String
        let nickname: String?
        let via: String?
        @Flag var isDemo: Bool
    }
    struct Needs: Decodable {
        let terms: String?
        @Flag var shopTerms: Bool
        @Flag var profile: Bool
    }
    struct Place: Decodable { let id: String; let name: String }
    struct Removed: Decodable { let name: String; let at: Int }
    let user: User?
    let needs: Needs?
    let shop: Place?
    let staff: Place?
    let unread: Int?
    let removedFrom: Removed?

    static let signedOut = Me(user: nil, needs: nil, shop: nil, staff: nil, unread: 0, removedFrom: nil)
}

struct AuthConfig: Decodable {
    let demo: Bool?
    let app: App?
    struct App: Decodable { let email: Bool?; let apple: Bool? }
}

// MARK: - ร้าน

struct Hours: Decodable, Hashable {
    var auto: Bool
    /// days[0] = อาทิตย์ · ช่วงละ [เปิด, ปิด] เป็นนาทีจากเที่ยงคืนเวลาไทย
    var days: [[[Int]]]

    static let empty = Hours(auto: false, days: Array(repeating: [], count: 7))

    var json: [String: Any] { ["auto": auto, "days": days] }

    /// ช่วงที่กำลังเปิดอยู่
    func currentSlot(_ sec: Int) -> [Int]? {
        let (day, minute) = BKK.clock(sec)
        guard days.indices.contains(day) else { return nil }
        return days[day].first { $0.count == 2 && minute >= $0[0] && minute < $0[1] }
    }
}

/// วันหยุดร้าน (shared/closures.ts) · at = เฉพาะช่วงเวลา [นาทีเริ่ม, นาทีจบ] · only = งดเฉพาะบริการ · ไม่มีทั้งสอง = ทั้งวัน
struct Closure: Decodable, Hashable {
    let from: String
    let to: String
    var note: String?
    var at: [Int]?
    var only: [String]?
    /// ให้ลูกค้าเห็นล่วงหน้ากี่วัน · nil = 7
    var ahead: Int?

    /// ส่ง at/only เสมอ ให้เซิร์ฟเวอร์รู้ว่าแอปรุ่นนี้รู้จักสองช่องนี้
    var json: [String: Any] {
        var j: [String: Any] = ["from": from, "to": to, "at": orNull(at), "only": orNull(only)]
        if let note, !note.isEmpty { j["note"] = note }
        if let ahead { j["ahead"] = ahead }
        return j
    }

    var fullDay: Bool { at == nil && only == nil }
    func covers(_ day: String) -> Bool { from <= day && day <= to }

    static let methods = [("pickup", "รับที่ร้าน"), ("delivery", "ร้านส่ง"), ("dinein", "กินที่ร้าน")]

    /// "ทั้งวัน" · "13:00–15:00" · "งดร้านส่ง 13:00–15:00"
    var what: String {
        let time = at.flatMap { $0.count == 2 ? "\(Self.clock($0[0]))–\(Self.clock($0[1]))" : nil }
        guard let only else { return time ?? "ทั้งวัน" }
        let names = Self.methods.filter { only.contains($0.0) }.map(\.1).joined(separator: ", ")
        return ["งด\(names)", time].compactMap { $0 }.joined(separator: " ")
    }

    private static func clock(_ m: Int) -> String { String(format: "%02d:%02d", m / 60, m % 60) }

    func moved(from: String, to: String) -> Closure { Closure(from: from, to: to, note: note, at: at, only: only, ahead: ahead) }

    /// "24–26 ธ.ค." / "1 ม.ค."
    var text: String {
        guard let a = BKK.date(from), let b = BKK.date(to) else { return "\(from) – \(to)" }
        let s = Int(a.timeIntervalSince1970), e = Int(b.timeIntervalSince1970)
        if from == to { return BKK.day(s) }
        let start = from.prefix(7) == to.prefix(7) ? BKK.text(s, "d") : BKK.day(s)
        return "\(start)–\(BKK.day(e))"
    }
}

struct DeliveryConfig: Decodable, Hashable {
    struct Tier: Decodable, Hashable { let upToKm: Double; let fee: Int }
    struct Rule: Decodable, Hashable { let type: String; let minSubtotal: Int; let discount: Int? }
    let minOrder: Int
    let feeTiers: [Tier]
    let rules: [Rule]
}

enum ShopRole: String, Decodable {
    case owner, front, delivery, help

    var title: String {
        switch self {
        case .owner: return "เจ้าของร้าน"
        case .front: return "พนักงานหน้าร้าน/ครัว"
        case .delivery: return "พนักงานส่ง"
        case .help: return "ทีมงานช่วยตั้งค่า"
        }
    }
}

struct MyShop: Decodable, Hashable {
    struct Hold: Decodable, Hashable { let kind: String; let until: Int?; let reason: String? }
    let id: String
    let name: String
    let description: String?
    let phone: String?
    let cuisine: String?
    /// หมวดที่ร้านเลือกเอง · nil = ระบบจัดจากเมนู
    let foodGroups: [String]?
    var imageUrl: String?
    let lat: Double?
    let lng: Double?
    let promptpayId: String?
    let promptpayName: String?
    /// วิธีรับเงินที่เปิดไว้ qr,number,bank (shared/banks.ts) · เจ้าของเท่านั้น
    let payWays: String?
    let bankCode: String?
    let bankAccount: String?
    let bankHolder: String?
    let status: String
    let adminNote: String?
    @Flag var isOpen: Bool
    @Flag var acceptPickup: Bool
    @Flag var acceptDelivery: Bool
    @Flag var acceptDinein: Bool
    let prepMinutes: Int
    let busyExtraMin: Int?
    let busyUntil: Int?
    let deliveryPauseUntil: Int?
    let queueMinutes: Double?
    let slotCapacity: Int?
    let queueAuto: Int?
    let queueMinutesAuto: Double?
    let hours: Hours?
    let closedUntil: Int?
    /// open · paused (ปิดชั่วคราว ต้องกดเปิดเอง) · closed
    let openState: String?
    /// ร้านจะเปิดเองเมื่อไร (ตั้งเวลาอัตโนมัติไว้)
    let opensAt: Int?
    let closures: [Closure]?
    let hold: Hold?
    /// ปิดรับออเดอร์เพราะค้างค่าบริการเกินกำหนด
    let billClosed: Bool?
    let createdAt: Int?
    let deliveryConfig: DeliveryConfig?
    @Flag var payshopEnabled: Bool
    @Flag var payshopPickup: Bool
    @Flag var payshopDinein: Bool
    @Flag var payshopHasQr: Bool

    var approved: Bool { status == "approved" }
    var isPaused: Bool { openState == "paused" }
    /// สถานะเต็มประโยค
    var openWords: String {
        if isOpen { return "เปิดรับออเดอร์อยู่" }
        if billClosed == true { return "ค้างค่าบริการ ร้านปิดชั่วคราว" }
        if isPaused { return "ปิดรับออเดอร์ชั่วคราว จนกว่าจะกดเปิดเอง" }
        return opensAt.map { "ร้านปิดอยู่ เปิดเอง \(BKK.isToday($0) ? "วันนี้ \(BKK.time($0))" : BKK.dayTime($0))" } ?? "ปิดร้านอยู่ ลูกค้าสั่งไม่ได้"
    }
    /// กดเปิดได้ตอนนี้ (นอกเวลาที่ตั้งไว้เฉย ๆ = รอเปิดเองตามเวลา)
    func canOpen(_ now: Int) -> Bool { !isOpen && billClosed != true && (isPaused || hours?.auto != true || (closedUntil ?? 0) > now) }
    func extraMinutes(_ now: Int) -> Int { (busyUntil ?? 0) > now ? (busyExtraMin ?? 0) : 0 }
    func deliveryPaused(_ now: Int) -> Bool { (deliveryPauseUntil ?? 0) > now }
    func busy(_ now: Int) -> Bool { extraMinutes(now) > 0 || deliveryPaused(now) }
}

/// ความคืบหน้าการตั้งร้าน (GET /shop/setup)
/// หน้าร้านที่ลูกค้าเห็น (GET /shop/front)
struct ShopFront: Decodable {
    struct Dish: Decodable, Identifiable { let id: String; let name: String; let price: Int; let imageUrl: String?; var sold: Int? = nil; var reviews: Int? = nil }
    struct Bare: Decodable, Identifiable { let id: String; let name: String; let first: Bool }
    struct Has: Decodable { let cover: Bool; let about: Bool; let pin: Bool; let hours: Bool
        var all: Bool { cover && about && pin && hours }
    }
    let listed: Bool
    var rating: Double? = nil
    var ratingCount: Int? = nil
    /// 3 เมนูในการ์ดหน้าแรก
    let top: [Dish]
    /// reviews 0 = ยังไม่มีรีวิว ใช้เมนูขายดีแทน
    let recommended: [Dish]
    let menus: Int
    let noPhoto: [Bare]
    let has: Has
}

struct ShopSetup: Decodable {
    struct Steps: Decodable { let cover: Bool; let menu: Bool; let photos: Bool; let hours: Bool; let groups: Bool }
    let menus: Int
    let photos: Int
    /// หมวดที่ระบบจัดให้จากชื่อเมนู
    let auto: [String]
    let steps: Steps
}

struct ShopResponse: Decodable { let shop: MyShop?; let role: ShopRole?; let onDuty: Bool? }
struct DutySaved: Decodable { let onDuty: Bool }
struct ShopSaved: Decodable { let shop: MyShop }
struct Badges: Decodable { let newOrders: Int?; let chatUnread: Int?; let askUnread: Int?; let supportUnread: Int?; let refundsPending: Int?; let alertsUnread: Int? }

// MARK: - ออเดอร์

struct SlipCheck: Decodable, Hashable {
    let qrRead: Bool?
    let bankCode: String?
    let bankName: String?
    let refTail: String?
    let slipDate: String?
    let verdict: String?
    let reasons: [String]?
    let uploadedAfterQrExpiry: Bool?
    let withinQrTime: Bool?
    let duplicate: Bool?
    let autoPassed: Bool?
    let amountRead: Int?
    let amountExpected: Int?
    let amountMatch: Bool?
    /// ตัวหนังสือบนรูปเทียบกับ QR ชื่อบัญชีร้าน และเวลาที่สั่ง: "match" "mismatch" หรือไม่มี = เทียบไม่ได้
    struct Cross: Decodable, Hashable { let ref: String?; let payee: String?; let time: String? }
    let cross: Cross?
    /// วันเวลาโอนบนรูปเทียบกับเวลาที่สั่ง: ok ใกล้กัน · far ห่างเกินไป (สลิปเก่า) · unread อ่านไม่ได้
    struct Transfer: Decodable, Hashable { let state: String; let at: Int?; let ordered: Int }
    let transfer: Transfer?
    /// ผลจากธนาคาร (shared/slip-bank.ts): ok · bad · unsure · not_found · off (ใช้ระบบเราแทน) · unsupported
    struct Bank: Decodable, Hashable { let state: String; let amount: Int?; let amountOk: Bool?; let payee: String?; let time: String?; let refOk: Bool? }
    let bank: Bank?
    /// โอนขาด ลูกค้าจ่ายส่วนที่เหลือในแอปได้ · state = ผลของสลิปใบที่สอง
    struct Rest: Decodable, Hashable { let paid: Int; let due: Int; let sent: Bool?; let state: String? }
    let rest: Rest?

    /// กดตรวจกับธนาคารอีกครั้งได้ (src/lib/slip-check.ts canRecheck)
    var canRecheck: Bool {
        let s = rest?.sent == true && rest?.state != "ok" ? rest?.state : bank?.state
        return s == "not_found" || s == "off"
    }

    /// ผลจากธนาคารสำหรับร้าน (src/lib/slip-check.ts bankLine) · nil = ไม่ได้ถาม หรือถามไม่ได้
    var bankLine: (String, Tone)? {
        guard let b = bank, b.state != "off" else { return nil }
        if let r = rest, r.state != "ok" {
            if r.sent != true { return ("โอนมา \(baht(r.paid)) ขาด \(baht(r.due)) ลูกค้าจ่ายส่วนที่เหลือในแอปได้", .warn) }
            if r.state == "bad" { return ("ก้อนแรก \(baht(r.paid)) เข้าแล้ว สลิปใบที่สองไม่ตรง เช็กเงินเข้าอีก \(baht(r.due))", .bad) }
            return ("ก้อนแรก \(baht(r.paid)) เข้าแล้ว รอเช็กอีก \(baht(r.due))", .warn)
        }
        if b.state == "not_found" { return ("ธนาคารไม่พบรายการโอนนี้ เช็กเงินเข้าก่อนรับ", .bad) }
        if b.state == "unsupported" { return ("สลิปทรูมันนี่ ตรวจกับธนาคารไม่ได้ เช็กเงินเข้าเอง", .warn) }
        guard let real = b.amount else { return ("ธนาคารตอบข้อมูลไม่ครบ เช็กเงินเข้าเอง", .warn) }
        if b.state == "ok" { return ("ธนาคารยืนยัน \(baht(real)) เข้าบัญชีถูกต้อง", .ok) }
        let parts: [String?] = [
            b.amountOk == true ? "ธนาคารพบรายการโอน \(baht(real))" : "ยอดจริง \(baht(real)) ไม่ตรงกับ \(baht(amountExpected ?? 0))",
            b.payee == "mismatch" ? "เงินไม่ได้เข้าบัญชีของร้าน" : nil,
            b.time == "mismatch" ? "เวลาโอนจริงไม่ตรงกับรายการ" : nil,
            b.payee == nil ? "เทียบบัญชีผู้รับไม่ได้" : nil,
            b.time == nil ? "ไม่รู้เวลาโอนจริง" : nil,
            b.refOk == false ? "เลขอ้างอิงไม่ตรงกับธนาคาร" : nil,
        ]
        let why = parts.compactMap { $0 }
        return (why.joined(separator: " · "), b.state == "bad" ? .bad : .warn)
    }

    /// บรรทัดเวลาโอน (src/lib/slip-check.ts slipTimeLine)
    var timeLine: (String, Tone)? {
        guard let x = transfer else { return nil }
        if x.state == "unread" { return ("อ่านเวลาโอนในรูปไม่ได้ ดูวันเวลาบนสลิป", .warn) }
        guard let sec = x.at else { return ("วันที่โอนในรูปไม่ตรงกับตอนสั่ง", .bad) }
        let at = BKK.day(sec) == BKK.day(x.ordered) ? BKK.time(sec) : BKK.dayTime(sec)
        if x.state == "ok" { return ("โอน \(at)", .ok) }
        return ("โอน \(at) · สั่ง \(BKK.time(x.ordered))", .bad)
    }

    /// ข้อที่ขัดกัน ร้านต้องตรวจเพิ่ม (src/lib/slip-check.ts slipCrossLines)
    var crossLines: [String] {
        [
            cross?.payee == "mismatch" ? "ชื่อผู้รับในรูปไม่ตรงกับบัญชีร้าน" : nil,
            cross?.ref == "mismatch" ? "เลขอ้างอิงในรูปไม่ตรงกับ QR" : nil,
            cross?.time == "mismatch" ? (timeLine?.0 ?? "เวลาโอนในรูปไม่ตรงกับตอนสั่ง") : nil,
        ].compactMap { $0 }
    }

    enum Tone { case ok, warn, bad, plain }

    /// ยอดเงินบนสลิป (src/lib/slip-check.ts slipAmountLine)
    var amountLine: (String, Tone)? {
        guard let want = amountExpected else { return nil }
        if amountMatch == true, let got = amountRead { return ("ยอดในสลิป \(baht(got)) ตรงกับออเดอร์", .ok) }
        if amountMatch == false, let got = amountRead {
            let diff = want - got
            return diff > 0
                ? ("ยอดไม่ตรง: สลิป \(baht(got)) · ออเดอร์ \(baht(want)) (ขาด \(baht(diff))) เช็กแอปธนาคารก่อนรับ", .bad)
                : ("ยอดไม่ตรง: สลิป \(baht(got)) · ออเดอร์ \(baht(want)) (เกิน \(baht(-diff)))", .bad)
        }
        return ("อ่านยอดในสลิปไม่ได้ เช็กยอดในแอปธนาคาร", .warn)
    }

    /// ผลตรวจ QR บนสลิป (src/lib/slip-check.ts slipCheckLine)
    var checkLine: (String, Tone) {
        if duplicate == true { return ("สลิปซ้ำ", .bad) }
        guard let verdict else {
            if qrRead != true { return ("อ่าน QR บนสลิปไม่ได้ ตรวจรูปให้ละเอียด", .warn) }
            if uploadedAfterQrExpiry == true || withinQrTime == false { return ("แนบหลัง QR หมดอายุ ดูเวลาโอนในแอปธนาคาร", .warn) }
            return ("อ่าน QR บนสลิปได้ ไม่ซ้ำ", .ok)
        }
        var parts = ["QR สลิปถูกต้อง ไม่ซ้ำ", "โอนจาก \(bankName ?? "รหัสธนาคาร \(bankCode ?? "-")")"]
        if let slipDate, let d = BKK.date(slipDate) { parts.append("โอนวันที่ \(BKK.day(Int(d.timeIntervalSince1970))) ตรงกับรายการ") }
        if transfer?.state == "ok", let timeLine { parts.append(timeLine.0) }
        if let refTail, !refTail.isEmpty { parts.append("เลขอ้างอิงลงท้าย \(refTail)") }
        if verdict == "pass" { return (parts.joined(separator: " · "), .ok) }
        parts += crossLines
        if transfer?.state == "unread", let timeLine { parts.append(timeLine.0) }
        for r in reasons ?? [] {
            switch r {
            case "bank_unknown": parts.append("ธนาคารที่ระบบไม่รู้จัก")
            case "date_unknown": parts.append("QR ธนาคารนี้ไม่มีวันที่ ดูวันที่โอนในแอปธนาคาร")
            default: parts.append("แนบหลัง QR หมดอายุ ดูเวลาโอนในแอปธนาคาร")
            }
        }
        return (parts.joined(separator: " · "), .warn)
    }
}

extension [ShopOrder] {
    /// เตือนก่อนรับหลายใบพร้อมกัน: ยอดรวมที่ต้องเห็นในแอปธนาคาร
    var moneyAsk: String? {
        let paid = filter { $0.moneyAsk != nil }
        guard paid.count > 1 else { return paid.first?.moneyAsk }
        return "เงินเข้าครบ \(paid.count) ใบ รวม \(baht(paid.reduce(0) { $0 + $1.total })) แล้วหรือยัง? เช็กแอปธนาคารก่อนกดรับ"
    }
}

/// หมายเหตุที่ร้านใส่ในออเดอร์จากแชท (#213) · แสดงต่อจากหมายเหตุที่ลูกค้าเขียนตอนสั่ง
struct ShopNote: Decodable, Hashable, Identifiable { let id: String; let body: String }
protocol Noted {
    var note: String? { get }
    var shopNotes: [ShopNote]? { get }
}
extension Noted {
    /// หมายเหตุทั้งหมดเป็นบรรทัดเดียว · nil = ไม่มี
    var noted: String? { [note, shopNotes.line].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " · ").nonEmpty }
}
extension Optional where Wrapped == [ShopNote] {
    /// หมายเหตุของทั้งออเดอร์ · nil = ไม่มี
    var line: String? { (self ?? []).map(\.body).joined(separator: " · ").nonEmpty }
}
private extension String { var nonEmpty: String? { isEmpty ? nil : self } }

struct ShopOrder: Decodable, Identifiable, Hashable {
    struct Item: Decodable, Hashable, Noted { let menuItemId: String?; let name: String; let qty: Int; let optionsText: String?; let note: String?
        /// ราคาต่อหน่วยรวมตัวเลือก · หลังบ้านส่งให้เจ้าของเท่านั้น (พนักงานไม่มีช่องนี้)
        let price: Int?
        var shopNotes: [ShopNote]? = nil
    }
    struct LastChat: Decodable, Hashable { let body: String; @Flag var mine: Bool; var read: Bool? = nil; let at: Int }
    let id: String
    let code: String
    let method: String
    let status: String
    let subtotal: Int?
    let deliveryFee: Int?
    let deliveryLat: Double?
    let deliveryLng: Double?
    let total: Int
    /// จ่ายเพิ่มในแชทแล้ว: ร้านยกเลิกต้องคืนรวมยอดนี้
    let extrasPaid: Int?
    /// ร้านแจ้งว่าไม่ได้รับเงินแล้ว: "open" รอแอดมินตรวจ · "closed" แอดมินปิดเรื่องแล้ว แจ้งซ้ำไม่ได้
    let notPaidReport: String?
    let discount: Int?
    let discountCode: String?
    let promoDiscount: Int?
    let platformDiscount: Int?
    let dietNote: String?
    /// หมายเหตุทั้งออเดอร์ที่ร้านใส่จากแชท
    var shopNotes: [ShopNote]? = nil
    let promoText: String?
    let cancelReason: String?
    let payMethod: String?
    let deliveryNote: String?
    let tableLabel: String?
    let phone: String?
    let distanceM: Double?
    let pickupCode: String?
    @Flag var hasSlip: Bool
    let slipCheck: SlipCheck?
    let hasRestSlip: Bool?
    let slipUploadedAt: Int?
    let createdAt: Int
    let updatedAt: Int?
    let customerName: String?
    @Flag var customerFlagged: Bool
    let paidAt: Int?
    var chatUnread: Int?
    let chatLast: LastChat?
    /// ร้านลบแชทนี้แล้วและยังไม่มีข้อความใหม่
    let chatHidden: Bool?
    let queueNo: Int?
    let pickupAt: Int?
    let courierId: String?
    let courierName: String?
    let items: [Item]

    /// ยอด 0 บาท: ไม่มีสลิป ไม่มีเงินให้คืน
    var free: Bool { total == 0 }
    /// แจ้งว่าไม่ได้รับเงินได้: ออเดอร์จบแล้ว และยังไม่เคยแจ้ง (เฉพาะเจ้าของ)
    var canReportUnpaid: Bool { paidAt != nil && status == "completed" && notPaidReport == nil }
    /// ขึ้นแทนปุ่มหลังแจ้งไปแล้ว
    var unpaidNote: String? { notPaidReport.map { $0 == "open" ? "แจ้งแอดมินว่าไม่ได้รับเงินแล้ว รอตรวจ" : "แอดมินตรวจเรื่องไม่ได้รับเงินแล้ว" } }
    /// ยอดที่ต้องคืนถ้ายกเลิกตอนนี้
    var refundDue: Int { total + (extrasPaid ?? 0) }
    /// สลิปบอกแค่ว่ารูปถูก ไม่ได้บอกว่าเงินเข้า: เตือนทุกใบที่มีเงินก่อนกดรับ
    /// ธนาคารยืนยันสลิปแล้ว
    var bankOK: Bool { slipCheck?.bank?.state == "ok" }
    var moneyAsk: String? {
        guard status == "slip_review", !free, !payshop else { return nil }
        if bankOK, let b = slipCheck?.bankLine { return b.0 }
        return "เงินเข้า \(baht(total)) แล้วหรือยัง? เช็กแอปธนาคารก่อนกดรับ"
    }
    var paidText: String { free ? "ฟรี ไม่ต้องเก็บเงิน" : "สลิปตรง" }

    /// สลิปค้างตรวจนานเท่านี้ (วินาที) นับว่าลูกค้ารอนาน
    static let staleSlip = 5 * 60
    /// แล้วเตือนซ้ำทุกเท่านี้ (ตรงกับ shared/order-sounds.ts และ Push ของเซิร์ฟเวอร์)
    static let staleRepeat = 10 * 60

    var unread: Int { chatUnread ?? 0 }
    var customer: String { (customerName ?? "").isEmpty ? "ลูกค้า" : customerName! }
    var payshop: Bool { payMethod == "payshop" }
    var autoPassed: Bool { slipCheck?.autoPassed == true }
    var isLater: Bool { ["ready", "delivering", "delivered", "served"].contains(status) }
    var isClosed: Bool { ["completed", "rejected"].contains(status) }
    /// ลูกค้าเขียนมาก่อนจ่าย: คุยได้ แต่ยังไม่มีอะไรให้ร้านทำ
    var unpaid: Bool { ["pending_payment", "awaiting_slip"].contains(status) }
    /// อยู่หน้าออเดอร์และยังทำขั้นต่อไปได้ (ยังไม่จ่าย ยกเลิก หรือจบแล้ว = คุยได้อย่างเดียว)
    var active: Bool { !isClosed && !unpaid && status != "cancelled" }
    var needsReply: Bool { unread > 0 || awaitingReply != nil }
    /// ลูกค้าทักล่าสุดเมื่อไร ถ้ายังไม่ได้ตอบ · ออเดอร์จบแล้วนับเฉพาะที่ทักมาหลังจบ (คุยต่อได้ 24 ชม.)
    var awaitingReply: Int? {
        guard let last = chatLast, !last.mine else { return nil }
        return isClosed || status == "cancelled" ? (last.at > (updatedAt ?? last.at) ? last.at : nil) : last.at
    }
    var lastChatAt: Int { chatLast?.at ?? createdAt }
    var next: String? { Labels.next(method: method, status: status) }

    /// จุดเริ่มจับเวลา: รอตรวจสลิป = ตั้งแต่ส่งสลิป · กำลังทำ = ตั้งแต่รับออเดอร์ · ขั้นหลัง = ตั้งแต่เปลี่ยนสถานะ
    var clockStart: Int {
        switch status {
        case "slip_review": return slipUploadedAt ?? createdAt
        case "preparing": return paidAt ?? createdAt
        default: return updatedAt ?? createdAt
        }
    }

    func minutes(_ now: Int) -> Int { max(0, (now - clockStart) / 60) }

    func clockText(_ now: Int) -> String {
        let m = minutes(now)
        switch status {
        case "slip_review": return m < 1 ? "เพิ่งเข้า" : "รอ \(m) นาที"
        case "preparing": return "ทำมา \(m) นาที"
        default:
            if method == "pickup" { return "รอรับ \(m) นาที" }
            if method == "delivery" { return "ส่งมา \(m) นาที" }
            return "\(m) นาที"
        }
    }

    func isLate(_ now: Int, prep: Int) -> Bool {
        (status == "preparing" && minutes(now) > prep) || (status == "slip_review" && now - clockStart >= Self.staleSlip)
    }

    var whereText: String {
        let m = Labels.method(method)
        if method == "delivery", let d = distanceM { return "\(m) · \(String(format: "%.1f", d / 1000)) กม." }
        if method == "dinein", let t = tableLabel, !t.isEmpty { return "\(m) · \(t)" }
        if method == "pickup", let c = pickupCode, !c.isEmpty { return "\(m) · รหัส \(c)" }
        return m
    }
}

struct OrderStats: Decodable, Hashable {
    let today: Int
    let salesToday: Int?
    let monthCompleted: Int?
    let refundsPending: Int?
}

struct Walkin: Decodable, Identifiable, Hashable {
    struct Item: Decodable, Hashable { let name: String; let qty: Int }
    let id: String
    let queueNo: Int
    @Flag var dineIn: Bool
    let items: [Item]
    let total: Int?
    let note: String?
    let status: String
    let createdAt: Int?
    let updatedAt: Int?
}

/// chats = มีแชทแต่ไม่อยู่หน้าออเดอร์ (ยังไม่จ่าย ยกเลิก หรือจบเกิน 6 ชม.)
/// ลูกค้าถามก่อนสั่ง: ไม่มีออเดอร์ เห็นแค่ชื่อเล่น · เงียบ 3 วันลบเอง
struct ShopAskRow: Decodable, Identifiable, Hashable {
    let id: String
    let createdAt: Int
    let customerName: String
    let last: ShopOrder.LastChat?
    var unread: Int
    var awaiting: Int? { last.flatMap { $0.mine ? nil : $0.at } }
}
/// ห้องถามก่อนสั่ง (GET /shop/asks/:id)
struct AskResponse: Decodable, Hashable {
    let customerName: String
    let blocked: Bool
    let messages: [AskMessage]
    let peerSeenAt: Int
}
struct OrdersResponse: Decodable { let orders: [ShopOrder]; let chats: [ShopOrder]?; let asks: [ShopAskRow]?; let stats: OrderStats; let walkins: [Walkin]? }
/// ออเดอร์ที่ปิดแล้วทั้งวัน (GET /shop/orders/done)
struct DoneResponse: Decodable { let since: Int; let orders: [ShopOrder] }
struct WalkinCreated: Decodable { let walkin: Walkin? }
struct Courier: Decodable, Identifiable, Hashable {
    let id: String
    let name: String
    let activeJobs: Int?
    /// 0 = ปิดรับงานอยู่ มอบงานใหม่ไม่ได้
    let onDuty: Int?
    var off: Bool { onDuty == 0 }
}
struct CouriersResponse: Decodable { let couriers: [Courier] }

struct DeliveryJob: Decodable, Identifiable, Hashable {
    struct Item: Decodable, Hashable { let name: String; let qty: Int; let optionsText: String? }
    let id: String
    let code: String
    let status: String
    let total: Int
    @Flag var paid: Bool
    let customerName: String?
    let deliveryLat: Double?
    let deliveryLng: Double?
    let deliveryNote: String?
    let distanceM: Double?
    let queueNo: Int?
    let updatedAt: Int?
    let items: [Item]
    /// มีเฉพาะตอนกำลังไปส่ง
    let phone: String?
    /// เรียกลูกค้ามารับแล้วเมื่อไหร่
    var arrivedAt: Int? = nil
    /// แชทกับลูกค้า: ข้อความล่าสุด และที่ร้านยังไม่อ่าน
    var chatUnread: Int? = nil
    var chatLast: ShopOrder.LastChat? = nil
    /// รูปตอนส่งถึง (รหัสข้อความรูปในแชท)
    var photo: String? = nil
    var active: Bool { status == "preparing" || status == "delivering" }
    var lastChatAt: Int { chatLast?.at ?? updatedAt ?? 0 }
    var photoPath: String? { photo.map { "/orders/\(id)/messages/\($0)/photo" } }
}
struct DeliveriesResponse: Decodable {
    struct Shop: Decodable, Hashable { let name: String; let lat: Double?; let lng: Double? }
    let shop: Shop?
    let jobs: [DeliveryJob]
    let onDuty: Bool?
}

// MARK: - เมนู

struct OptChoice: Codable, Hashable { let id: String; let name: String; let price: Int; let ingredients: [String]? }
struct OptGroup: Codable, Hashable { let id: String; let name: String; let min: Int; let max: Int; let choices: [OptChoice] }

struct MenuItem: Decodable, Identifiable, Hashable {
    let id: String
    let name: String
    let price: Int
    @Flag var available: Bool
    @Flag var sellable: Bool
    let stockOut: [String]?
    let ingredients: [String]?
    let categoryId: String?
    let imageUrl: String?
    let description: String?
    let options: [OptGroup]?
    var optionGroups: [OptGroup] { options ?? [] }
}
struct MenuCategory: Decodable, Identifiable, Hashable { let id: String; let name: String }
struct Ingredient: Decodable, Identifiable, Hashable { let id: String; let name: String; @Flag var available: Bool }
/// รายชื่อวัตถุดิบสำเร็จรูป (shared/ingredient-names.ts)
struct IngredientNames: Decodable {
    struct Name: Decodable, Hashable { let name: String; let also: [String] }
    struct Group: Decodable, Hashable { let title: String; let names: [Name] }
    let groups: [Group]
    let suggest: [String]
}
struct ItemCreated: Decodable { let id: String }
struct MenuResponse: Decodable { let items: [MenuItem]; let categories: [MenuCategory]?; let ingredients: [Ingredient]?
    /// หมวดสำเร็จรูปที่ร้านยังไม่มี เรียงตามเมนูของร้าน
    let categoryIdeas: [String]?
}

// MARK: - แชท

struct ChatMessage: Decodable, Identifiable, Hashable {
    struct Meta: Decodable, Hashable {
        struct Line: Decodable, Hashable { let name: String; let qty: Int }
        let code: String?
        let status: String?
        let total: Int?
        let pickupCode: String?
        let items: [Line]?
        let note: String?
        let lat: Double?
        let lng: Double?
        let extraId: String?
        /// เสนอเมนูแทน (kind = swap)
        let from: String?
        let to: String?
        let price: Int?
        let qty: Int?
        /// แจ้งปัญหา (kind = problem): เรื่องอะไร และร้านตอบหรือยัง
        let title: String?
        let replied: Bool?
        /// รูป (kind = image): ขนาด · รูปเก่าไม่มี
        var w: Int? = nil
        var h: Int? = nil
    }
    /// ใครในร้านเป็นคนพิมพ์ (owner · front · courier)
    struct Author: Decodable, Hashable { let role: String; let name: String?; let me: Bool? }
    let id: String
    let body: String
    let createdAt: Int
    @Flag var mine: Bool
    var by: Author? = nil
    /// ชื่อคนในทีมที่ตอบ (ไม่ใช่เรา)
    var teamName: String? {
        guard mine, let by, by.me != true, let name = by.name, !name.isEmpty else { return nil }
        return by.role == "courier" ? "\(name) คนส่ง" : name
    }
    /// ข้อความนี้ตอบข้อความไหน
    var reply: ChatQuote? = nil
    /// เรายกเลิกข้อความนี้ได้ถึงเวลานี้
    var unsendUntil: Int? = nil
    /// รหัสสติกเกอร์ (kind = sticker)
    var sticker: String? = nil
    var quote: ChatQuote { ChatQuote(id: id, body: body, kind: kind, mine: mine, by: by.map { .init(role: $0.role, name: $0.name, me: $0.me) }, sticker: sticker) }
    /// text · image · order · arrived (ถึงร้านแล้ว) · pickup (จุดรับของ) · extra (ขอเพิ่มเมนู) · extra_update · swap (เสนอเมนูแทน)
    let kind: String?
    let meta: Meta?
}

struct OrderExtra: Decodable, Identifiable, Hashable {
    struct Line: Decodable, Hashable { let name: String; let qty: Int; let price: Int? }
    let id: String
    let items: [Line]
    let note: String?
    let amount: Int
    let status: String
    /// ออเดอร์จบก่อนตกลงกัน: การ์ดปิดเอง
    var ended: Bool? = nil
    var hasSlip: Bool? = nil
    var slipUploadedAt: Int? = nil
    var updatedAt: Int? = nil
}

struct ChatEvent: Decodable, Hashable {
    let at: Int
    let text: String
    var key: String? = nil
    /// key = note: หมายเหตุที่ร้านใส่ในออเดอร์
    var noteId: String? = nil
    var note: String? = nil
}

struct ChatResponse: Decodable {
    struct Place: Decodable, Hashable { let lat: Double?; let lng: Double? }
    struct OrderInfo: Decodable, Hashable { let code: String; let status: String; let method: String; let total: Int; let newTotal: Int?; let pickupCode: String?
        /// การ์ดออเดอร์ที่ขึ้นเอง: เวลาที่ลูกค้าจ่าย รายการ เหตุผลที่ยกเลิก และเรื่องคืนเงิน (คนส่งไม่เห็นเงินคืน)
        var placedAt: Int? = nil
        var items: [Line]? = nil
        var reason: String? = nil
        var refund: Refund? = nil
        /// หมายเหตุทั้งออเดอร์
        var shopNotes: [ShopNote]? = nil
        struct Line: Decodable, Hashable, Noted { let name: String; let qty: Int; var note: String? = nil; var shopNotes: [ShopNote]? = nil }
    }
    struct Refund: Decodable, Hashable { let amount: Int; let status: String }
    let messages: [ChatMessage]
    @Flag var open: Bool
    let closesNote: String?
    let extras: [OrderExtra]?
    let order: OrderInfo?
    let peerSeenAt: Int?
    @Flag var peerTyping: Bool
    @Flag var muted: Bool
    let events: [ChatEvent]?
    let quick: [String]?
    /// ข้อความด่วนของคนที่เปิดอยู่ ตามสถานะตอนนี้ (ของร้านขึ้นก่อน)
    var quickNow: [String]? = nil
    /// เก็บเงินเพิ่มด้วย QR ในออเดอร์นี้ได้
    var canCharge: Bool? = nil
    let deletesAt: Int?
    let shop: Place?
    /// คนส่งของออเดอร์นี้: ไม่เห็นสลิปและยืนยันเงินไม่ได้
    var courier: Bool? = nil
}

/// รายการในออเดอร์กับเมนูราคาเท่ากันที่เสนอแทนได้ (GET /orders/:id/swaps)
struct SwapOptions: Decodable {
    struct Choice: Decodable, Identifiable, Hashable { let id: String; let name: String }
    struct Line: Decodable, Identifiable, Hashable { let id: String; let name: String; let price: Int; let qty: Int; let choices: [Choice] }
    let lines: [Line]
}

struct ChatSettings: Decodable { let quick: [String]; let autoReply: String?; let defaults: [String]?; let max: Int? }

struct SupportMessage: Decodable, Identifiable, Hashable {
    /// รายละเอียดในการ์ด (order | problem | setup | callback | grant)
    struct Meta: Decodable, Hashable {
        struct Line: Decodable, Hashable { let name: String; let qty: Int }
        let code: String?
        let method: String?
        let status: String?
        let items: [Line]?
        let title: String?
        let note: String?
        let phone: String?
        let when: String?
        /// การ์ดขอสิทธิ์ช่วยตั้งค่า: รหัสคำขอ หมดเวลาเมื่อไร และตอบ/ปิดเมื่อไร
        let grant: String?
        let expiresAt: Int?
        let at: Int?
        /// จุดที่แอดมินแก้ในรอบนี้
        struct Edit: Decodable, Hashable { let summary: String; let at: Int }
        var edits: [Edit]? = nil
        /// ขอให้ช่วยตั้งค่า: waiting · asked · allowed · done · declined · closed
        var state: String? = nil
        /// ขอให้โทรกลับ: แอดมินโทรแล้วเมื่อไร
        var calledAt: Int? = nil
        /// รูป (kind = image): ขนาด · รูปเก่าไม่มี
        var w: Int? = nil
        var h: Int? = nil
    }
    let kind: String?
    let meta: Meta?
    let id: String
    let sender: String
    let authorName: String?
    let body: String
    let createdAt: Int
    @Flag var mine: Bool
    var reply: ChatQuote? = nil
    var sticker: String? = nil
    var quote: ChatQuote { ChatQuote(id: id, body: body, kind: kind, mine: mine, authorName: authorName, sticker: sticker) }
}
struct HelpGrant: Decodable, Hashable { let id: String; let status: String; let expiresAt: Int? }
struct HelpEdit: Decodable, Identifiable, Hashable { let id: String; let area: String; let summary: String; let createdAt: Int; let adminName: String? }
/// เคสล่าสุดของห้องแอดมิน · ให้ดาวได้ภายใน 7 วันหลังปิด
struct SupportCase: Decodable, Hashable { let no: Int; let title: String; let open: Bool; let canRate: Bool; let stars: Int?; var deletesAt: Int? = nil }
/// เมนูช่วยเหลือ (ข้อความมาจากเซิร์ฟเวอร์ shared/help-topics.ts)
struct HelpTopic: Decodable, Identifiable, Hashable {
    struct Answer: Decodable, Identifiable, Hashable { let q: String; let steps: [String]; let url: String?; let go: String?; var id: String { q } }
    let id: String
    let icon: String
    let title: String
    let answers: [Answer]
}
struct SupportResponse: Decodable { let `case`: SupportCase?; let help: [HelpTopic]?; let messages: [SupportMessage]; let grant: HelpGrant?; let edits: [HelpEdit]?; let now: Int?; let peerSeenAt: Int? }
struct SupportPeek: Decodable { struct Last: Decodable { let body: String; let createdAt: Int; let mine: Bool?; let read: Bool?; let system: Bool? }; let unread: Int?; let last: Last? }

// MARK: - หน้าอื่น

struct ShopRefund: Decodable, Identifiable, Hashable {
    let id: String
    let code: String
    let amount: Int
    let reason: String?
    let orderId: String
    let status: String
    let channel: String?
    let accountNo: String?
    let accountName: String?
    let bank: String?
    /// ok = ธนาคารยืนยันว่าเข้าบัญชีลูกค้า · account = ปลายทางไม่ตรง
    let bankCheck: String?
    let deadlineAt: Int?

    var bankNote: String {
        switch bankCheck {
        case "ok": return " · ธนาคารยืนยันแล้ว"
        case "account": return " · ปลายทางไม่ตรงกับบัญชีลูกค้า"
        default: return ""
        }
    }
}
/// ประวัติการเปลี่ยนบัญชีรับเงิน (GET /shop/payout-history) · เลขมาแค่ 4 ตัวท้าย
/// GET, POST /shop/slip-bank
struct SlipBankUse: Decodable {
    let available: Bool
    let on: Bool
    let used: Int
    let cap: Int
}

/// POST /shop/orders/:id/recheck-slip
struct SlipRecheckResponse: Decodable { let found: Bool }

struct PayoutHistoryResponse: Decodable {
    struct Change: Decodable, Identifiable {
        let id: String
        let kind: String
        let oldName: String?
        let newName: String?
        let oldTail: String?
        let newTail: String?
        let device: String?
        let createdAt: Int

        var line: String {
            if kind == "payshop_qr" { return "เปลี่ยนรูป QR ถุงเงิน" }
            func side(_ name: String?, _ tail: String?) -> String {
                let s = [name, tail.map { "ลงท้าย \($0)" }].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " ")
                return s.isEmpty ? "—" : s
            }
            return (kind == "bank" ? "บัญชีธนาคาร " : "") + "\(side(oldName, oldTail)) → \(side(newName, newTail))"
        }
    }
    let changes: [Change]
}

struct RefundsResponse: Decodable { let refunds: [ShopRefund] }
struct DisputeResponse: Decodable {
    struct Dispute: Decodable { let kind: String; @Flag var slipShared: Bool; @Flag var canShare: Bool }
    let dispute: Dispute?
}

struct ProblemsResponse: Decodable {
    struct Problem: Decodable, Identifiable, Hashable {
        let id: String
        let orderId: String
        let code: String
        let categoryText: String?
        let body: String?
        let status: String
        let createdAt: Int
        let shopRepliedAt: Int?
    }
    let problems: [Problem]
}

struct PaybackResponse: Decodable {
    struct Due: Decodable, Hashable { let code: String; let platformDiscount: Int; let discountCode: String?; @Flag var isInvite: Bool; let createdAt: Int }
    struct Paid: Decodable, Identifiable, Hashable { let id: String; let amount: Int; let orderCount: Int; let slipRef: String?; let paidAt: Int }
    let nextRoundAt: Int
    let dueAmount: Int
    let todayAmount: Int
    let orders: [Due]
    let history: [Paid]
}

struct ReviewsResponse: Decodable {
    struct Review: Decodable, Hashable {
        let orderId: String; let code: String?; let rating: Int; let body: String?; let reply: String?; var teamReply: String? = nil; let createdAt: Int; let name: String?
        let tags: [String]?
        /// ป้ายที่ลูกค้าแตะตอนรีวิว (ตรงกับ shared/review-tags.ts) · ป้ายที่แอปรุ่นนี้ไม่รู้จักไม่แสดง
        var tagLabels: [String] { (tags ?? []).compactMap { k in ReviewsResponse.tagNames.first { $0.0 == k }?.1 } }
        /// เมนูแรกในออเดอร์ และมีเมนูอื่นอีกกี่อย่าง
        var menu: String? = nil
        var menuMore: Int? = nil
        var ordered: String? { menu.map { (menuMore ?? 0) > 0 ? "สั่ง \($0) และอีก \(menuMore ?? 0) เมนู" : "สั่ง \($0)" } }
    }
    /// stars[0] = 1 ดาว … stars[4] = 5 ดาว · นับจากรีวิวทั้งหมดที่แสดงอยู่
    struct Summary: Decodable { let stars: [Int]; let tags: [String: Int] }
    static let tagNames: [(String, String)] = [("tasty", "อร่อย"), ("generous", "ได้เยอะ"), ("fast", "เร็ว"), ("kind", "ใจดี")]
    var summary: Summary? = nil
    /// รีวิวนี้ร้านยังตอบได้และยังไม่ได้ตอบ
    func waits(_ r: Review) -> Bool { canReply != false && (r.reply ?? "").isEmpty }
    let rating: Double?
    let ratingCount: Int?
    let reviews: [Review]
    /// แอดมินปิดการตอบของร้านอยู่ไหม (ไม่ส่งมา = ตอบได้)
    var canReply: Bool? = nil
}

struct ReportResponse: Decodable {
    struct Day: Decodable, Hashable { let d: String; let orders: Int; let revenue: Int }
    struct Month: Decodable, Hashable { let m: String; let orders: Int; let revenue: Int }
    struct Top: Decodable, Hashable { let name: String; let qty: Int; let revenue: Int }
    struct Method: Decodable, Hashable { let method: String; let orders: Int }
    let today: String
    let month: String
    let days: [Day]
    let months: [Month]
    let topItems: [Top]
    let methods: [Method]
    let rejectedThisMonth: Int
    /// ของวันนี้ (หลังบ้านรุ่นก่อนยังไม่ส่ง)
    struct Hour: Decodable, Hashable, Identifiable { let h: Int; let orders: Int; let revenue: Int; var id: Int { h } }
    let hoursToday: [Hour]?
    let topToday: [Top]?
    let rejectedToday: Int?

    /// ชั่วโมงแรกที่ขายได้ถึงชั่วโมงล่าสุด · ชั่วโมงที่ไม่มีออเดอร์สำเร็จคั่นกลาง = 0
    var hours: [Hour] {
        guard let list = hoursToday, let a = list.map(\.h).min(), let b = list.map(\.h).max() else { return [] }
        return (a...b).map { h in list.first { $0.h == h } ?? Hour(h: h, orders: 0, revenue: 0) }
    }
}

/// กล่องแจ้งเตือนของร้าน (GET /shop/inbox · shared/shop-notes.ts)
struct ShopInbox: Decodable {
    struct Todo: Decodable, Identifiable, Hashable { let kind: String; let title: String; let action: String; let url: String; var id: String { kind } }
    struct Note: Decodable, Identifiable, Hashable { let id: String; let kind: String; let category: String; let thread: String; let title: String; let body: String?; let url: String; let createdAt: Int; @Flag var read: Bool }
    let todo: [Todo]
    let notes: [Note]
    let categories: [String]
    let prefs: [String: Bool]
    let days: Int
}
struct InboxPrefs: Decodable { let prefs: [String: Bool] }

struct PromoSchedule: Decodable, Hashable { let days: [Int]; let from: Int; let to: Int }
struct PromoConfig: Decodable, Hashable {
    struct Line: Decodable, Hashable { let id: String; let qty: Int }
    let items: [Line]?
    let price: Int?
    let itemIds: [String]?
    let mode: String?
    let value: Int?
    let max: Int?
    let min: Int?
    let itemId: String?
}
struct Promo: Decodable, Identifiable, Hashable {
    let id: String
    let name: String
    let kind: String
    @Flag var active: Bool
    let startsAt: Int
    let endsAt: Int?
    let schedule: PromoSchedule?
    let config: PromoConfig

    /// ใช้ได้ตอนนี้ไหม (shared/promo.ts promoLive)
    func live(_ now: Int) -> Bool {
        guard active, now >= startsAt else { return false }
        if let endsAt, now > endsAt { return false }
        guard let s = schedule else { return true }
        let (d, m) = BKK.clock(now)
        return s.days.contains(d) && m >= s.from && m < s.to
    }
}
struct PromosResponse: Decodable {
    struct Month: Decodable { let orders: Int; let saving: Int }
    let promotions: [Promo]
    let month: Month
    let max: Int
}

struct DiscountCode: Decodable, Identifiable, Hashable {
    let id: String
    let code: String
    let kind: String
    let value: Int
    let minOrder: Int
    let maxDiscount: Int?
    let totalLimit: Int?
    let perUserLimit: Int?
    let audience: String
    let startsAt: Int
    let endsAt: Int?
    @Flag var showPublic: Bool
    @Flag var active: Bool
    let adminSuspendedAt: Int?
    let adminSuspendReason: String?
    let used: Int
    let description: String?
    @Flag var expired: Bool
}
struct CodesResponse: Decodable {
    struct Month: Decodable { let uses: Int; let discountTotal: Int }
    let codes: [DiscountCode]
    let month: Month
}

/// ผลของโค้ดหนึ่งตัว (GET /shop/discount-codes/:id/stats)
struct CodeStats: Decodable {
    struct Day: Decodable, Identifiable { let d: String; let uses: Int; var id: String { d } }
    struct Total: Decodable { let uses: Int; let discount: Int; let sales: Int }
    struct Use: Decodable, Hashable { let code: String; let total: Int; let discount: Int; let paidAt: Int }
    let days: [Day]
    let total: Total
    let orders: [Use]
}

struct TokensResponse: Decodable {
    struct Ledger: Decodable, Hashable { let delta: Int; let note: String?; let createdAt: Int }
    struct Fee: Decodable, Identifiable, Hashable { let id: String; let month: String; let fee: Int; let status: String; let dueAt: Int?; let free: Int?; let slipStatus: String? }
    struct Estimate: Decodable { let tier: Int?; let fee: Int }
    struct Platform: Decodable {
        let completed: Int
        @Flag var firstMonth: Bool
        /// ช่วงใช้ฟรี · freeUntil = เดือนสุดท้าย "YYYY-MM"
        let free: Bool?
        let freeUntil: String?
        let estimate: Estimate
        let tier: Int
        let nextAt: Int?
        let nextFee: Int?
        let history: [Fee]
    }
    struct Search: Decodable { @Flag var active: Bool; let dailyBudget: Int; let minDailyBudget: Int?; let todayClicks: Int; let todayOrders: Int; let todaySpent: Int }
    struct BannerStats: Decodable { let views: Int; let taps: Int; let cost: Int; let todayViews: Int; let todayTaps: Int; let todayCost: Int }
    struct MyBanner: Decodable { let id: String; let endsAt: Int?; let review: String; let billing: String; let dailyBudget: Int?; let stats: BannerStats? }
    struct Rejected: Decodable { let reviewNote: String?; let price: Int? }
    struct Banner: Decodable { let price: Int; let days: Int; let viewTokens: Int; let viewCount: Int; let minDailyBudget: Int; let mine: MyBanner?; let rejected: Rejected? }
    struct Ads: Decodable { let orderPrice: Int; let search: Search; let banner: Banner }
    let balance: Int
    @Flag var feeOverdue: Bool
    let ledger: [Ledger]
    let platform: Platform
    let ads: Ads
}
struct ReferralResponse: Decodable {
    struct Invited: Decodable, Hashable { let name: String; let status: String; let completed: Int; @Flag var paid: Bool }
    let code: String?
    let reward: Int
    let orders: Int
    let invited: [Invited]
}

struct StaffResponse: Decodable {
    struct Owner: Decodable { let name: String }
    struct Person: Decodable, Identifiable, Hashable { let id: String; let userId: String?; let role: String; let name: String?; let email: String?; let activeJobs: Int?; let createdAt: Int?; let onDuty: Int?; var online: Bool { onDuty != 0 } }
    struct Invite: Decodable, Hashable { let code: String; let role: String; let expiresAt: Int }
    let owner: Owner
    let staff: [Person]
    let invites: [Invite]
    let inviteHours: Int?
}
struct InvitePreview: Decodable {
    struct Shop: Decodable { let name: String; let imageUrl: String? }
    let shop: Shop
    let role: String
}
struct ImageSaved: Decodable { let imageUrl: String? }
