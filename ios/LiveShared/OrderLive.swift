import ActivityKit
import Foundation

/// สถานะของแจ้งเตือนสด ตรงกับ shared/live.ts ของหลังบ้านทุกช่อง
/// มาจาก 2 ทาง: ช่อง live ของ GET /orders/:id และ content-state ที่ Apple Push ส่งเข้าเครื่อง
/// ชื่อช่องเป็นคำเดียวทั้งหมด เพราะ Apple ใช้ตัวอ่าน JSON แบบไม่แปลงขีดล่าง
struct OrderLive: Codable, Hashable {
    /// pay · payshop · slip · waiting · answer · cooking · next · ready · out · here · done · cancelled (คำที่ไม่รู้จัก = โชว์แบบกลางๆ)
    var phase: String
    var ahead: Int?
    var pin: String?
    var left: Int?
    var waited: Int?
    /// QR ใช้ได้ถึงเมื่อไหร่ (เฉพาะ pay)
    var until: Int?
    /// ยอดที่ต้องจ่าย สตางค์ (เฉพาะก่อนจ่าย)
    var total: Int?
    /// QR หมดอายุแล้วขอใหม่ได้
    var renew: Bool?

    /// ยังไม่จ่ายหรือยังไม่แนบสลิป
    var unpaid: Bool { ["pay", "payshop", "slip"].contains(phase) }
    var ended: Bool { phase == "done" || phase == "cancelled" }
}

/// ข้อมูลที่ไม่เปลี่ยนตลอดออเดอร์ · ห้ามใส่ที่อยู่หรือเบอร์โทร เพราะคนอื่นเห็นหน้าจอล็อกได้ (ยอดเงินอยู่ใน OrderLive.total และมีเฉพาะก่อนจ่าย)
struct OrderLiveAttributes: ActivityAttributes {
    typealias ContentState = OrderLive
    var orderId: String
    var code: String
    var shopId: String
    var shopName: String
    /// pickup · delivery · dinein
    var method: String
    var lat: Double?
    var lng: Double?
}

/// ปุ่มบนแจ้งเตือนสด เปิดแอปแล้วพาไปหน้านั้น (รับที่ LiveLink)
enum LiveAction: String {
    case order, chat, way
    /// เปิดหน้าจ่ายเงินพร้อมเลือกรูปสลิป
    case slip
    /// เปิดหน้าจ่ายเงินดู QR
    case qr
    /// QR หมดอายุและยังไม่ได้โอน: เปิดหน้าจ่ายเงินแล้วขอ QR ใหม่ให้เลย
    case renew

    var label: String {
        switch self {
        case .order: "ดูออเดอร์"
        case .chat: "แชท"
        case .way: "นำทางไปร้าน"
        case .slip: "แนบสลิป"
        case .qr: "ดู QR"
        case .renew: "ขอ QR ใหม่"
        }
    }

    /// คำบนปุ่มตามขั้น ใช้ทั้งเกาะและหน้าจอล็อก
    func label(_ phase: String) -> String {
        switch (phase, self) {
        case ("payshop", .order): "จ่ายแล้ว"
        case ("waiting", .chat): "แชทถามร้าน"
        case ("answer", .chat): "ดูและตอบ"
        case ("done", .order): "ให้คะแนนร้าน"
        case ("cancelled", .order): "ดูรายละเอียด"
        default: label
        }
    }

    func url(_ a: OrderLiveAttributes) -> URL {
        var c = URLComponents()
        c.scheme = "kintaewnee"
        c.host = "live"
        c.path = "/" + rawValue
        c.queryItems = [URLQueryItem(name: "order", value: a.orderId), URLQueryItem(name: "shop", value: a.shopId), URLQueryItem(name: "name", value: a.shopName)]
        if let lat = a.lat, let lng = a.lng {
            c.queryItems?.append(URLQueryItem(name: "at", value: "\(lat),\(lng)"))
        }
        return c.url!
    }
}

/// คำทั้งหมดของแต่ละขั้น · ที่เดียวที่ใช้ทั้งเกาะ หน้าจอล็อก และหน้ารวมภาพสำหรับทดสอบ
struct LiveWords {
    let title: String
    let sub: String
    /// ค่าเดียวที่สำคัญที่สุดตอนนี้ และคำกำกับ
    var cap = ""
    var big = ""
    /// นับถอยหลังถึงเวลานี้แทน big และคำสั้น (อายุ QR เป็นเวลาจริง ไม่ใช่เวลาคาดการณ์)
    var until: Date?
    /// คำสั้นบนเกาะแบบย่อ
    let chip: String
    /// ปิ่นโตเต็มกี่ชั้น (0–3)
    let tiers: Int
    /// ถึงตาลูกค้าทำอะไรแล้ว = การ์ดส้มทั้งใบ
    var hot = false
    /// เกาะแบบย่อใช้สีเหลืองเรียกสายตา
    var near = false
    var actions: [LiveAction] = []

    init(_ a: OrderLiveAttributes, _ s: OrderLive, stale: Bool = false) {
        let tagged = "\(a.shopName) · #\(a.code)"
        // QR หมดเวลาแล้ว (เครื่องรู้เองจาก staleDate) = ขั้นแนบสลิป
        let money = s.total.map { LiveWords.money($0) }
        let ends = s.until.map { Date(timeIntervalSince1970: TimeInterval($0)) }
        switch s.phase == "pay" && (stale || (ends ?? .distantPast) <= Date()) ? "slip" : s.phase {
        case "pay":
            title = money.map { "โอน \($0)" } ?? "จ่ายแล้วกลับมาแนบสลิป"
            sub = tagged
            cap = "QR ใช้ได้อีก"
            until = ends
            chip = "แนบสลิป"
            tiers = 0
            hot = true
            actions = [.slip, .qr]
        case "slip":
            title = "จ่ายแล้วแนบสลิปได้เลย"
            sub = money.map { "\($0) · \(a.shopName)" } ?? a.shopName
            chip = "แนบสลิป"
            tiers = 0
            hot = true
            actions = s.renew == true ? [.slip, .renew] : [.slip]
        case "payshop":
            title = money.map { "จ่าย \($0) ในเป๋าตัง" } ?? "จ่ายในเป๋าตัง"
            sub = "จ่ายแล้วกลับมากดยืนยัน"
            chip = "รอจ่าย"
            tiers = 0
            hot = true
            actions = [.order]
        case "waiting":
            let slow = s.waited.map { !stale && $0 > 0 } ?? false
            title = slow ? "ร้านยังไม่รับออเดอร์" : "รอร้านรับออเดอร์"
            sub = slow ? "รอมา \(s.waited ?? 0) นาทีแล้ว" : tagged
            chip = "รอร้าน"
            tiers = 1
            if slow { actions = [.chat] }
        case "answer":
            title = "ร้านรอคำตอบจากคุณ"
            sub = "ร้านเสนอเปลี่ยนเมนู"
            chip = "ตอบร้าน"
            tiers = 2
            hot = true
            actions = [.chat]
        case "next":
            title = "คิวถัดไปคือคุณ"
            sub = tagged
            chip = "คิวถัดไป"
            tiers = 2
            near = true
        case "ready":
            title = a.method == "pickup" ? "พร้อมรับแล้ว" : "อาหารพร้อมแล้ว"
            sub = a.shopName
            cap = s.pin == nil ? "" : "รหัสรับ"
            big = s.pin ?? ""
            chip = s.pin ?? "พร้อมแล้ว"
            tiers = 3
            hot = true
            actions = a.lat == nil ? [.order, .chat] : [.way, .chat]
        case "out":
            title = "กำลังไปส่ง"
            sub = a.shopName
            if let left = s.left {
                cap = "ออกจากร้าน"
                big = LiveWords.clock(left)
            }
            chip = "ไปส่งแล้ว"
            tiers = 3
            actions = [.chat, .order]
        case "here":
            title = "คนส่งมาถึงแล้ว"
            sub = "ออกมารับได้เลย"
            chip = "ถึงแล้ว"
            tiers = 3
            hot = true
            actions = [.chat, .order]
        case "done":
            title = a.method == "delivery" ? "ส่งถึงแล้ว" : a.method == "dinein" ? "เสิร์ฟแล้ว" : "รับของแล้ว"
            sub = a.shopName
            chip = "เรียบร้อย"
            tiers = 3
            actions = [.order]
        case "cancelled":
            title = "ออเดอร์ถูกยกเลิก"
            sub = tagged
            chip = "ยกเลิก"
            tiers = 1
            actions = [.order]
        default:
            title = "ร้านกำลังทำ"
            sub = tagged
            // ข้อมูลเก่าเกินไป: ไม่โชว์จำนวนคิวที่อาจไม่จริงแล้ว
            if let n = s.ahead, n > 0, !stale {
                cap = "ก่อนหน้าคุณ"
                big = "\(n) คิว"
                chip = "อีก \(n) คิว"
            } else {
                chip = "กำลังทำ"
            }
            tiers = 2
        }
    }

    static func steps(_ method: String) -> [String] {
        ["ร้านรับ", "กำลังทำ", method == "delivery" ? "ไปส่ง" : method == "dinein" ? "เสิร์ฟ" : "พร้อมรับ"]
    }

    /// สตางค์ → "100฿" หรือ "100.50฿"
    static func money(_ satang: Int) -> String {
        (satang % 100 == 0 ? "\(satang / 100)" : String(format: "%.2f", Double(satang) / 100)) + "฿"
    }

    static func clock(_ epoch: Int) -> String {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_GB")
        f.timeZone = TimeZone(identifier: "Asia/Bangkok")
        f.dateFormat = "HH:mm"
        return f.string(from: Date(timeIntervalSince1970: TimeInterval(epoch)))
    }
}
