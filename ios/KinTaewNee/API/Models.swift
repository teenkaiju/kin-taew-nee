import Foundation

// รูปแบบข้อมูลตาม API ของเว็บ (src/features/customer/*) · ชื่อ snake_case แปลงเป็น camelCase อัตโนมัติ
// เงินเป็นสตางค์ · เวลาเป็น Unix วินาที

struct Methods: Decodable, Hashable {
    let pickup: Bool
    let delivery: Bool
    let dinein: Bool

    func has(_ m: String) -> Bool {
        switch m {
        case "pickup": return pickup
        case "delivery": return delivery
        case "dinein": return dinein
        default: return true
        }
    }
}

struct DeliveryConfig: Decodable, Hashable {
    struct Tier: Decodable, Hashable { let upToKm: Double; let fee: Int }
    struct Rule: Decodable, Hashable { let type: String; let minSubtotal: Int?; let discount: Int? }
    let minOrder: Int?
    let feeTiers: [Tier]?
    let rules: [Rule]?

    /// "ส่ง 10฿ ใน 1 กม. · 20฿ ถึง 3 กม. · ส่งฟรีเมื่อซื้อครบ 200฿"
    var text: String {
        guard let tiers = feeTiers, !tiers.isEmpty else { return "" }
        var parts = tiers.sorted { $0.upToKm < $1.upToKm }.enumerated().map { i, x in
            i == 0 ? "ส่ง \(baht(x.fee)) ใน \(km(x.upToKm)) กม." : "\(baht(x.fee)) ถึง \(km(x.upToKm)) กม."
        }
        for r in rules ?? [] {
            if r.type == "free_over", let m = r.minSubtotal { parts.append("ส่งฟรีเมื่อซื้อครบ \(baht(m))") }
            if r.type == "discount_over", let m = r.minSubtotal, let d = r.discount { parts.append("ลดค่าส่ง \(baht(d)) เมื่อซื้อครบ \(baht(m))") }
        }
        return parts.joined(separator: " · ")
    }

    /// "10฿ ใน 1 กม. · 15฿ ถึง 3 กม."
    var tierText: String {
        (feeTiers ?? []).sorted { $0.upToKm < $1.upToKm }.enumerated()
            .map { i, x in i == 0 ? "\(baht(x.fee)) ใน \(km(x.upToKm)) กม." : "\(baht(x.fee)) ถึง \(km(x.upToKm)) กม." }
            .joined(separator: " · ")
    }
    var freeOver: Int? { rules?.first { $0.type == "free_over" }?.minSubtotal }
    /// บรรทัดสั้นใต้ชื่อร้าน: ค่าส่งเริ่มต้น กับโปรค่าส่ง 1 อย่าง
    var short: (fee: String, deal: String)? {
        guard let tiers = feeTiers, let low = tiers.map(\.fee).min() else { return nil }
        var deal = ""
        if let m = freeOver { deal = "ครบ \(baht(m)) ส่งฟรี" }
        else if let r = rules?.first, let m = r.minSubtotal, let d = r.discount { deal = "ครบ \(baht(m)) ลดค่าส่ง \(baht(d))" }
        return (low == 0 ? "ส่งฟรี" : tiers.count > 1 ? "ส่งเริ่ม \(baht(low))" : "ค่าส่ง \(baht(low))", deal)
    }

    private func km(_ v: Double) -> String { v == v.rounded() ? String(Int(v)) : String(v) }
}

struct ShopSummary: Decodable, Identifiable, Hashable {
    let id: String
    let imageUrl: String?
    let name: String
    let cuisine: String?
    let lat: Double?
    let lng: Double?
    let description: String
    let isOpen: Bool
    let sponsored: Bool?
    let methods: Methods
    let delivery: DeliveryConfig?
    let prepMinutes: Int
    let rating: Double?
    let ratingCount: Int?
    let queueCount: Int
    let queueMinutes: Double
    /// หมวดในหน้าแรก (ร้านเลือกเอง หรือระบบจัดจากเมนู)
    let groups: [String]?
    /// เมนูขายดีที่ยังสั่งได้ ไม่เกิน 3 อย่าง (การ์ดร้านหน้าแรกบนมือถือ)
    let topItems: [TopItem]?

    struct TopItem: Decodable, Identifiable, Hashable {
        let id: String
        let name: String
        let price: Int
        let imageUrl: String?
    }

    var kinds: [String] { groups ?? [cuisine].compactMap { $0 } }
    /// ไม่บอกเวลาคาดการณ์ บอกแค่จำนวนคิวจริง (เจ้าของตัดสิน 26 ธ.ค. 2569)
    var queueText: String { Queue.text(queueCount) }
}

enum Queue {
    /// คิวของร้านก่อนสั่ง · เหมือน src/lib/queue-text.ts
    static func text(_ n: Int) -> String { n > 0 ? "รอ \(n) คิว" : "ไม่มีคิว" }
}

struct ShopsResponse: Decodable { let shops: [ShopSummary] }

struct Banner: Decodable, Identifiable, Hashable {
    let id: String
    let shopId: String
    let shopName: String
    let imageUrl: String
    /// น้ำหนักสุ่มจากเซิร์ฟเวอร์ (งบต่อวัน) · ร้านใหม่ได้เพิ่มน้ำหนัก
    let weight: Double?
    let newShop: Bool?
}
struct BannersResponse: Decodable { let banners: [Banner] }

/// ผลค้นหาเป็นร้าน แต่ละร้านมีเมนูที่ตรงคำค้น (เซิร์ฟเวอร์จัดอันดับให้)
struct SearchResponse: Decodable {
    struct Query: Decodable, Hashable { let text: String; let fixed: Bool }
    struct Similar: Decodable, Hashable { let shopId: String }
    let query: Query
    let results: [FoundShop]
    let similar: [Similar]
    let suggest: [FoodSuggestion]
    /// การ์ดโฆษณาเหนือผลค้นหา (เซิร์ฟเวอร์เลือก)
    let ads: [Ad]?
    struct Ad: Decodable, Hashable { let shopId: String; let related: Bool }
}
struct FoundShop: Decodable, Hashable { let shopId: String; let count: Int; let items: [FoundMenu] }
struct FoundMenu: Decodable, Identifiable, Hashable {
    let id: String
    let name: String
    let price: Int
    let imageUrl: String?
    let available: Bool
}
/// คำแนะนำระหว่างพิมพ์: เมนูกลาง หมวด หรือชื่อร้าน
struct FoodSuggestion: Decodable, Identifiable, Hashable {
    let text: String
    let kind: String
    let shopId: String?
    let shops: Int
    var id: String { kind + text + (shopId ?? "") }
}

struct OptChoice: Decodable, Identifiable, Hashable {
    let id: String
    let name: String
    let price: Int
    let soldOut: Bool?
}

struct OptGroup: Decodable, Identifiable, Hashable {
    let id: String
    let name: String
    let min: Int
    let max: Int
    let choices: [OptChoice]
}

struct MenuItem: Decodable, Identifiable, Hashable {
    let id: String
    let categoryId: String?
    let name: String
    let description: String?
    let price: Int
    let available: Int
    let imageUrl: String?
    let options: [OptGroup]?

    var isAvailable: Bool { available != 0 }
    var hasOptions: Bool { !(options ?? []).isEmpty }
}

struct PublicPromo: Decodable, Identifiable, Hashable {
    let id: String
    let name: String
    let text: String?
    let available: Bool?
}

struct Deal: Decodable, Hashable {
    let kind: String
    let saving: Int
    let name: String?
}

struct ShopDetail: Decodable, Equatable {
    struct Shop: Decodable, Equatable {
        struct PayShop: Decodable, Equatable { let pickup: Bool; let dinein: Bool }
        let id: String
        let imageUrl: String?
        let name: String
        let description: String
        let lat: Double?
        let lng: Double?
        let cuisine: String?
        let isOpen: Bool
        let methods: Methods
        let delivery: DeliveryConfig?
        let prepMinutes: Int
        let rating: Double?
        let ratingCount: Int?
        let queueCount: Int
        let queueMinutes: Double
        let pickupSlots: Bool?
        let payshop: PayShop?
        let hours: Hours?
        let busy: Busy?
        let closure: ClosureNotice?
        /// หยุดบางช่วงหรืองดบางบริการ
        let closurePart: PartClosure?
        /// โหมดยุ่ง: นาทีที่บวก (รวมใน prepMinutes แล้ว) · พักการส่งถึงเมื่อไร
        struct Busy: Decodable, Equatable { let extraMin: Int?; let deliveryPausedUntil: Int?; let deliveryOffered: Bool? }

        var queueText: String { Queue.text(queueCount) }
        func payshopAllowed(_ method: String) -> Bool {
            guard let payshop else { return false }
            return method == "pickup" ? payshop.pickup : method == "dinein" ? payshop.dinein : false
        }
    }
    struct Category: Decodable, Identifiable, Hashable { let id: String; let name: String }
    let shop: Shop
    let categories: [Category]
    let items: [MenuItem]
    let promos: [PublicPromo]?
    let deals: [String: Deal]?
}

struct Quote: Decodable, Equatable {
    struct Applied: Decodable, Equatable { let id: String; let name: String; let amount: Int }
    let subtotal: Int
    let deliveryFee: Int
    let discount: Int
    let discountCode: String?
    let discountError: String?
    let total: Int
    let distanceM: Double?
    let promoDiscount: Int?
    let promos: [Applied]?
    let freeDelivery: Bool?
}

struct PublicCode: Decodable, Identifiable, Hashable {
    var id: String { code }
    let code: String
    let description: String
    let audience: String
    let endsAt: Int?
    let left: Int?
}
struct CodesResponse: Decodable { let codes: [PublicCode] }

struct CreatedOrder: Decodable { let id: String }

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

struct OrderDetail: Decodable {
    struct Order: Decodable {
        let id: String
        let code: String
        let method: String
        let status: String
        let subtotal: Int?
        let deliveryFee: Int?
        let total: Int
        let discount: Int?
        let discountCode: String?
        let promoDiscount: Int?
        let promoText: String?
        let payMethod: String
        let paidClaimedAt: Int?
        let deliveryNote: String?
        let deliveryLat: Double?
        let deliveryLng: Double?
        let distanceM: Double?
        let tableLabel: String?
        let pickupCode: String?
        let qrExpiresAt: Int?
        let qrActive: Bool?
        let hasSlip: Bool?
        let rejectReason: String?
        let cancelReason: String?
        let createdAt: Int
        let paidAt: Int?
        let pickupAt: Int?
        let tableSession: String?
        let slipCheck: SlipCheck?
        let queueNo: Int?
        /// เวลาที่แนบสลิป และเวลาที่อาหารพร้อม/ออกไปส่ง
        var slipUploadedAt: Int? = nil
        var readyAt: Int? = nil
        /// คนส่งถึงจุดส่งแล้ว เรียกให้ออกมารับ
        var arrivedAt: Int? = nil
        /// รูปตอนส่งถึง (รหัสข้อความรูปในแชท)
        var deliveredPhoto: String? = nil

        /// ยอด 0 บาท: ไม่ต้องจ่าย ไม่มีสลิป ไม่มีเงินให้คืน
        var free: Bool { total == 0 }
    }
    struct SlipCheck: Decodable {
        let autoPassed: Bool?
        let amountRead: Int?
        let amountMatch: Bool?
        /// โอนขาด: จ่ายเฉพาะส่วนที่เหลือได้ (ธนาคารยืนยันก้อนแรกแล้ว)
        struct Rest: Decodable { let paid: Int; let due: Int; let sent: Bool?; let done: Bool? }
        var rest: Rest? = nil
    }
    struct QueueInfo: Decodable {
        let no: Int?
        let ahead: Int?
        let waitMin: Int?
        let calling: Int?
        let slipWaitMin: Int?
        /// "ก่อนหน้าคุณอีก 2 คิว" หรือ "คิวถัดไปคือคุณ"
        var aheadText: String { (ahead ?? 0) > 0 ? "ก่อนหน้าคุณอีก \(ahead ?? 0) คิว" : "คิวถัดไปคือคุณ" }
    }
    /// เรื่องคืนเงิน: awaiting_info · awaiting_transfer · sent · done · disputed
    struct Refund: Decodable {
        let id: String
        let amount: Int
        let reason: String
        let status: String
        let channel: String?
        let accountHint: String?
        let hasSlip: Bool?
        /// ok = ธนาคารยืนยันว่าเข้าบัญชีที่ให้ไว้ · account = ปลายทางไม่ตรง
        var bankCheck: String? = nil
        let deadlineAt: Int?
    }
    struct Round: Decodable, Identifiable {
        let id: String
        let code: String
        let status: String
        let total: Int
    }
    struct Item: Decodable, Identifiable, Noted {
        let id: String
        let menuItemId: String
        let name: String
        let price: Int
        let qty: Int
        let optionsText: String?
        let note: String?
        let choices: [String]?
        var shopNotes: [ShopNote]? = nil
    }
    struct ShopInfo: Decodable {
        let id: String
        let name: String
        let phone: String?
        let promptpayName: String?
        let lat: Double?
        let lng: Double?
        var phoneURL: URL? {
            guard let phone, !phone.isEmpty else { return nil }
            return URL(string: "tel:\(phone.filter { $0.isNumber || $0 == "+" })")
        }
    }
    let order: Order
    let queue: QueueInfo?
    let items: [Item]
    let chatUnread: Int?
    /// ส่วนเพิ่มจากคำขอเพิ่มเมนูที่ร้านรับแล้ว
    let extrasTotal: Int?
    /// หมายเหตุทั้งออเดอร์ที่ร้านใส่จากแชท
    var shopNotes: [ShopNote]? = nil
    let shop: ShopInfo
    let promptpayHint: String?
    /// ช่องทางโอนที่ร้านเปิดไว้ (มีเฉพาะตอนยังมียอดต้องจ่าย)
    var payTo: PayToInfo? = nil
    let refund: Refund?
    /// กินที่ร้าน: ทุกรอบของโต๊ะนี้
    let rounds: [Round]?
    /// แจ้งเตือนสด (Dynamic Island และหน้าจอล็อก) · nil = ไม่ต้องมี
    var live: OrderLive? = nil
    /// ใบเสร็จ (หลังบ้านคิดยอดให้ ใช้ชุดเดียวกับเว็บ) · nil = ร้านยังไม่ยืนยันเงิน หรือไม่เคยได้รับเงิน
    var receipt: OrderReceipt? = nil
    /// คลังออเดอร์เก่าเปิดไม่ได้ชั่วคราว: ยังบอกยอดส่วนเพิ่มไม่ได้
    var receiptDown: Bool? = nil

    var isTerminal: Bool { ["completed", "cancelled", "rejected"].contains(order.status) }
    /// หยุดโหลดใหม่เมื่อจบแล้วและไม่มีเรื่องคืนเงินค้าง
    var isSettled: Bool { isTerminal && (refund == nil || refund?.status == "done") }
}

/// ใบเสร็จ 1 ใบ (shared/receipt.ts) · ยอดเป็นสตางค์
struct OrderReceipt: Decodable {
    struct Line: Decodable { let name: String; let qty: Int; let price: Int }
    /// paid · free (0 บาท) · refunding · refunded
    let state: String
    /// จ่ายจริงทั้งหมด รวมส่วนเพิ่มในแชท
    let paid: Int
    /// จ่ายจริงของออเดอร์ (ไม่รวมส่วนเพิ่ม)
    let orderPaid: Int
    let extras: [Line]
    let paidAt: Int
    let refundAmount: Int?
    let refundedAt: Int?
    /// shop · customer · nil = ไม่ได้ยกเลิก
    let cancelledBy: String?
    let reason: String?
}

/// บัญชีรับเงินคืนที่บันทึกไว้ (API ส่งแค่เลขแบบปิดบางส่วน)
struct SavedRefundAccount: Decodable {
    let channel: String
    let bank: String?
    let accountName: String
    let accountHint: String?
}
struct SavedRefundResponse: Decodable { let saved: SavedRefundAccount? }
struct DisputeResponse: Decodable {
    struct Dispute: Decodable { let kind: String; let slipShared: Bool; let canShare: Bool }
    let dispute: Dispute?
}

struct OrderRow: Decodable, Identifiable, Hashable {
    let id: String
    let code: String
    let status: String
    let method: String
    let total: Int
    let shopName: String
    let createdAt: Int
    let pickupCode: String?
    let itemCount: Int?
    let itemSummary: String?
    var shopId: String? = nil
    var queueNo: Int? = nil
    /// awaiting_info · awaiting_transfer · sent · done · disputed
    var refundStatus: String? = nil
    /// ดาวที่เราให้ไว้
    var myRating: Int? = nil
}
struct OrdersResponse: Decodable { let orders: [OrderRow] }

struct ChatMessage: Decodable, Identifiable, Hashable {
    /// ข้อมูลการ์ดในแชท (ใช้เฉพาะช่องที่การ์ดแต่ละแบบมี)
    struct Meta: Decodable, Hashable {
        struct Line: Decodable, Hashable { let name: String; let qty: Int }
        let orderId: String?
        let code: String?
        let status: String?
        let method: String?
        let total: Int?
        let pickupCode: String?
        let items: [Line]?
        let note: String?
        let lat: Double?
        let lng: Double?
        let extraId: String?
        /// เสนอเมนูแทน (kind swap): เมนูที่หมด → เมนูราคาเท่ากัน
        let from: String?
        let to: String?
        let price: Int?
        let qty: Int?
        /// รูปในแชท (kind image): ชื่อไฟล์ในเซิร์ฟเวอร์ · ดูรูปผ่าน /orders/:id/messages/:mid/photo
        let photo: String?
        /// ขนาดรูป (รูปเก่าไม่มี)
        var w: Int? = nil
        var h: Int? = nil
        /// แจ้งปัญหา (kind problem): เรื่องอะไร และร้านตอบหรือยัง
        let title: String?
        let replied: Bool?
    }
    /// ใครในร้านเป็นคนพิมพ์: ลูกค้าเห็นแค่ร้านหรือคนส่ง ไม่เห็นชื่อ
    struct Author: Decodable, Hashable { let role: String }
    let id: String
    let body: String
    let createdAt: Int
    let mine: Bool
    var by: Author? = nil
    /// ชื่อฝั่งร้านใต้ข้อความ
    var who: String { by?.role == "courier" ? "คนส่ง" : "ร้าน" }
    /// ข้อความนี้ตอบข้อความไหน
    var reply: ChatQuote? = nil
    /// เรายกเลิกข้อความนี้ได้ถึงเวลานี้
    var unsendUntil: Int? = nil
    /// รหัสสติกเกอร์ (kind = sticker)
    var sticker: String? = nil
    var quote: ChatQuote { ChatQuote(id: id, body: body, kind: kind, mine: mine, by: by.map { .init(role: $0.role) }, sticker: sticker) }
    /// text · image (รูป) · order (ส่งออเดอร์) · arrived (ถึงร้านแล้ว) · pickup (จุดรับของ) · extra (ขอเพิ่มเมนู) · extra_update (สถานะคำขอ) · swap (ร้านเสนอเมนูแทน)
    let kind: String?
    let meta: Meta?
}

/// คำขอเพิ่มเมนูในออเดอร์เดิม
struct OrderExtra: Decodable, Identifiable, Hashable {
    struct Line: Decodable, Hashable { let itemId: String; let name: String; let qty: Int; let price: Int }
    let id: String
    let items: [Line]
    let note: String
    let amount: Int
    /// pending · accepted · rejected · paid_review · paid · cancelled
    let status: String
    let hasSlip: Bool
    let createdAt: Int
    /// ออเดอร์จบก่อนตกลงกัน: การ์ดปิดเอง
    var ended: Bool? = nil
    /// ร้านรับคำขอไปแล้วก่อนออเดอร์จบ: โอนไปแล้วยังแนบสลิปได้
    var canSlip: Bool? = nil
    var updatedAt: Int? = nil
}

struct ChatResponse: Decodable {
    struct OrderInfo: Decodable, Hashable {
        let code: String
        let status: String
        let method: String
        let total: Int
        let newTotal: Int
        let pickupCode: String?
        /// การ์ดออเดอร์ที่ขึ้นเอง: เวลาที่จ่าย รายการ จำนวนคิวที่เหลือ เหตุผลที่ยกเลิก และเรื่องคืนเงิน
        var placedAt: Int? = nil
        var items: [Line]? = nil
        var ahead: Int? = nil
        var reason: String? = nil
        var refund: Refund? = nil
        /// หมายเหตุทั้งออเดอร์
        var shopNotes: [ShopNote]? = nil
        struct Line: Decodable, Hashable, Noted { let name: String; let qty: Int; var note: String? = nil; var shopNotes: [ShopNote]? = nil }
        /// ออเดอร์จบแล้วและมีใบเสร็จ
        var receipt: Bool? = nil
    }
    struct Refund: Decodable, Hashable { let amount: Int; let status: String }
    let messages: [ChatMessage]
    let open: Bool
    let closesNote: String?
    /// ลูกค้าบล็อกร้านนี้ไว้ (ร้านส่งข้อความหาไม่ได้)
    let blocked: Bool?
    let extras: [OrderExtra]?
    let order: OrderInfo?
    /// ร้านเปิดดูแชทล่าสุด (ข้อความเราก่อนเวลานี้ = อ่านแล้ว)
    var peerSeenAt: Int? = nil
    /// ร้านกำลังพิมพ์
    var peerTyping: Bool? = nil
    /// ปิดเสียงแจ้งเตือนแชทนี้อยู่
    var muted: Bool? = nil
    /// ข้อความด่วนตามสถานะตอนนี้
    var quickNow: [String]? = nil
    /// บรรทัดสถานะออเดอร์ในแชท
    var events: [ChatEvent]? = nil
    /// ออเดอร์จบแล้ว: แชทลบเองเวลานี้
    var deletesAt: Int? = nil
}

/// บรรทัดสถานะออเดอร์ในแชท เช่น "ร้านรับออเดอร์แล้ว เริ่มทำอาหาร"
struct ChatEvent: Decodable, Hashable {
    let at: Int
    let text: String
    /// เรื่องอะไร เช่น ready · out · arrived (เซิร์ฟเวอร์รุ่นเก่าไม่ส่ง)
    var key: String? = nil
    /// key = note: หมายเหตุที่ร้านใส่ในออเดอร์
    var noteId: String? = nil
    var note: String? = nil
}

/// GET /chats/unread: จำนวนแชทที่ยังไม่อ่าน (ตัวเลขบนแท็บแชท)
struct ChatUnreadResponse: Decodable {
    struct Latest: Decodable { let at: Int }
    let chats: Int
    /// ข้อความจากทีมงานที่ยังไม่อ่าน
    let team: Int?
    /// ข้อความล่าสุดที่ยังไม่อ่าน (ใช้รู้ว่ามีข้อความใหม่)
    let latest: Latest?
    /// ห้องถามก่อนสั่งที่ร้านตอบแล้วยังไม่อ่าน
    let asks: Int?
    let latestAsk: Latest?
}

/// ออเดอร์ของฉันที่ร้านนี้ (เลือกส่งเข้าแชท)
struct ShareableOrder: Decodable, Identifiable, Hashable {
    let id: String
    let code: String
    let status: String
    let method: String
    let total: Int
    let createdAt: Int
    let itemSummary: String?
}
struct ShareableResponse: Decodable { let orders: [ShareableOrder] }

/// แถวในแท็บแชท (GET /chats)
struct ChatRow: Decodable, Identifiable, Hashable {
    let orderId: String
    let code: String
    let status: String
    let shopId: String
    let shopName: String
    let createdAt: Int
    let lastBody: String?
    let lastMine: Bool
    /// ข้อความล่าสุดเป็นของเราและร้านอ่านแล้ว
    var lastRead: Bool? = nil
    let lastAt: Int?
    let unread: Int
    let open: Bool
    /// ออเดอร์จบแล้ว: เวลาที่แชทจะลบเอง (unix วินาที) · ยังเปิด = nil
    var deletesAt: Int? = nil
    var id: String { orderId }
}
/// แถว "ทีมงานกินแถวนี้" ในรายการแชท · last ว่าง = ยังไม่เคยคุย
struct TeamChatRow: Decodable, Hashable {
    struct Last: Decodable, Hashable { let body: String; let mine: Bool; var read: Bool? = nil; let at: Int }
    let unread: Int
    let last: Last?
}
/// ถามร้านก่อนสั่ง (ไม่มีออเดอร์) · เงียบ 3 วันลบเอง
struct AskRow: Decodable, Identifiable, Hashable {
    let shopId: String
    let shopName: String
    let lastAt: Int
    let last: TeamChatRow.Last?
    let unread: Int
    let deletesAt: Int
    var id: String { shopId }
}
/// ห้องถามก่อนสั่ง (GET /shops/:id/ask)
struct AskResponse: Decodable, Hashable {
    struct Shop: Decodable, Hashable { let id: String; let name: String; let open: Bool }
    let shop: Shop
    let blocked: Bool
    let messages: [AskMessage]
    let peerSeenAt: Int
}

/// แถวในหน้ารวมแชท: ทุกชนิดปนกัน ล่าสุดอยู่บน เหมือนแอปแชททั่วไป
enum ChatEntry: Identifiable, Hashable {
    case order(ChatRow), ask(AskRow), team(TeamChatRow?)
    var id: String {
        switch self {
        case .order(let c): "chat-" + c.orderId
        case .ask(let a): "ask-" + a.shopId
        case .team: "chat-team"
        }
    }
    var at: Int {
        switch self {
        case .order(let c): c.lastAt ?? c.createdAt
        case .ask(let a): a.lastAt
        case .team(let t): t?.last?.at ?? 0
        }
    }
    static func all(_ chats: [ChatRow], _ asks: [AskRow], _ team: TeamChatRow?) -> [ChatEntry] {
        (chats.map(ChatEntry.order) + asks.map(ChatEntry.ask) + [.team(team)]).sorted { $0.at > $1.at }
    }
}
struct ChatsResponse: Decodable { let chats: [ChatRow]; let team: TeamChatRow?; let asks: [AskRow]? }

/// แชทกับทีมงาน (GET /team-chat)
struct TeamMessage: Decodable, Identifiable, Hashable { let id: String; let authorName: String?; let body: String; let createdAt: Int; let mine: Bool; let kind: String?; var reply: ChatQuote? = nil; var sticker: String? = nil
    var quote: ChatQuote { ChatQuote(id: id, body: body, kind: kind, mine: mine, authorName: authorName, sticker: sticker) }
}
struct TeamChatResponse: Decodable { let messages: [TeamMessage]; let `case`: TeamCase?; let help: [HelpTopic]?; let peerSeenAt: Int? }
/// เคสล่าสุดกับทีมงาน · ให้ดาวได้ภายใน 7 วันหลังปิด
struct TeamCase: Decodable, Hashable { let no: Int; let title: String; let open: Bool; let canRate: Bool; let stars: Int?; var deletesAt: Int? = nil }
/// เมนูช่วยเหลือ (ข้อความมาจากเซิร์ฟเวอร์ shared/help-topics.ts)
struct HelpTopic: Decodable, Identifiable, Hashable {
    struct Answer: Decodable, Identifiable, Hashable { let q: String; let steps: [String]; let url: String?; let go: String?; var id: String { q } }
    let id: String
    let icon: String
    let title: String
    let answers: [Answer]
}

struct BlocksResponse: Decodable { let shopIds: [String] }

struct AppNotification: Decodable, Identifiable, Hashable {
    let id: String
    let kind: String
    let title: String
    let body: String
    let url: String
    let createdAt: Int
    let read: Bool
    /// ไว้ขึ้นรูปร้าน · ไม่เกี่ยวกับร้าน = nil
    var shopId: String? = nil
}
struct NotificationsResponse: Decodable {
    let notifications: [AppNotification]
    let days: Int?
}

struct SpinMenu: Decodable, Identifiable, Hashable {
    let id: String
    let name: String
    let price: Int
    let imageUrl: String?
    let shopId: String
    let shopName: String
}
struct SpinMenuResponse: Decodable { let items: [SpinMenu] }

struct Me: Decodable {
    struct User: Decodable {
        let id: String
        let email: String
        let name: String
        let nickname: String?
        let homeNote: String?
        let promoOptIn: Bool?
        let avatarUrl: String?
        let role: String
        let isDemo: Bool?
        let via: String?
    }
    struct Needs: Decodable {
        let terms: String?
        let shopTerms: Bool?
        let profile: Bool?
    }
    let user: User?
    let needs: Needs?
    let unread: Int?
}

struct AuthConfig: Decodable {
    struct App: Decodable { let google: Bool; let line: Bool; let apple: Bool?; let email: Bool? }
    let demo: Bool?
    let app: App?
}

struct FavoritesResponse: Decodable { let shopIds: [String] }

/// เวลาเปิดร้าน: นาทีนับจากเที่ยงคืนเวลาไทย · days[0] = อาทิตย์ (ตรงกับ shared/hours.ts)
struct Hours: Decodable, Equatable { let auto: Bool; let days: [[[Int]]] }

/// วันหยุดร้าน (วันนี้ หรือที่จะถึงภายใน 7 วัน) วันที่ "YYYY-MM-DD"
/// at = [นาทีเริ่ม, นาทีจบ] · only = บริการที่งด (shared/closures.ts partNotice)
struct PartClosure: Decodable, Equatable { let from: String; let to: String; let note: String?; let at: [Int]?; let only: [String]?; let now: Bool }
struct ClosureNotice: Decodable, Equatable { let from: String; let to: String; let note: String?; let now: Bool; let reopen: String }

struct Review: Decodable, Hashable { let id: String?; let rating: Int; let body: String?; let tags: [String]?; let reply: String?; var teamReply: String? = nil; let createdAt: Int; let name: String
    /// เมนูหลักที่สั่ง และจำนวนเมนูที่เหลือ
    var menu: String? = nil; var menuMore: Int? = nil
}
struct ReviewsResponse: Decodable {
    /// stars[0] = 1 ดาว … stars[4] = 5 ดาว · นับจากทุกรีวิวที่แสดง
    struct Summary: Decodable { let stars: [Int]; let tags: [String: Int] }
    struct Best: Decodable { let id: String; let reviews: Int }
    let reviews: [Review]
    let summary: Summary?
    let recommended: [Best]?
}

/// สั่งอีกครั้ง (/orders/again): ออเดอร์ล่าสุดที่สำเร็จ ร้านละ 1
struct AgainOrder: Decodable, Identifiable {
    struct ShopInfo: Decodable { let id: String; let name: String; let isOpen: Bool; let prepMinutes: Int; let queueMinutes: Double; let queueCount: Int }
    struct Item: Decodable { let name: String; let qty: Int }
    let id: String
    let total: Int
    let shop: ShopInfo
    let items: [Item]
}
struct AgainResponse: Decodable { let orders: [AgainOrder] }

/// ประวัติการจ่ายรายเดือน (/orders/history?month=YYYY-MM)
struct PaymentsHistory: Decodable {
    struct Row: Decodable, Identifiable {
        let id: String; let code: String; let status: String; let total: Int; let createdAt: Int
        let paidAt: Int?; let shopName: String; let refundStatus: String?; let refundAmount: Int?
        /// เวลาที่จ่าย ยอดที่จ่ายจริง และสถานะใบเสร็จ (nil = ยังไม่มีใบเสร็จ)
        var payAt: Int? = nil; var paidTotal: Int? = nil; var receiptState: String? = nil
    }
    let month: String
    let months: [String]
    let orders: [Row]
    let paid: Int
    let refunded: Int
    let spent: Int
    /// คลังออเดอร์เก่าเปิดไม่ได้ชั่วคราว: ใบเก่าและยอดยังไม่ครบ
    var partial: Bool? = nil
}

/// /account/delete-check: ok = ลบได้ · block.error = เหตุผลที่ยังลบไม่ได้
struct DeleteCheck: Decodable { struct Block: Decodable { let code: String?; let error: String? }; let ok: Bool; let block: Block? }

/// ช่วงนัดรับ (/shops/:id/slots): at = เวลา (วินาที) · left = เหลือกี่ที่
struct PickupSlot: Decodable, Hashable { let at: Int; let left: Int }
struct SlotsResponse: Decodable { let slots: [PickupSlot] }
