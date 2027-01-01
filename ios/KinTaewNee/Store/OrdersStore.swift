import Foundation

/// ออเดอร์ของฉันที่ใช้ร่วมกันหลายที่: แท็บออเดอร์ ตัวเลขบนแถบล่าง และแถบ "กำลังทำ" หน้าแรก
/// มีออเดอร์ค้าง = ดูใหม่ทุก 20 วินาที · ไม่มี = ดูเฉพาะตอนเปิดแอป สลับแท็บ หรือสั่งใหม่ (ไม่เปลืองโควตาเซิร์ฟเวอร์)
@MainActor
final class OrdersStore: ObservableObject {
    @Published private(set) var rows: [OrderRow]?
    /// รายละเอียดออเดอร์ที่ยังไม่จบ (คิว เวลารอ) · ไม่เกิน 3 ใบล่าสุด
    @Published private(set) var details: [String: OrderDetail] = [:]
    @Published private(set) var error: String?
    /// เปลี่ยนเลข = มีเรื่องใหม่ ให้เริ่มดูรอบใหม่ทันที
    @Published private(set) var pokes = 0

    static let done: Set<String> = ["completed", "cancelled", "rejected"]
    nonisolated static let unpaid: Set<String> = ["pending_payment", "awaiting_slip"]

    var active: [OrderRow] { (rows ?? []).filter { !Self.done.contains($0.status) } }
    var past: [OrderRow] { (rows ?? []).filter { Self.done.contains($0.status) } }

    /// ออเดอร์ที่ขึ้นแถบหน้าแรก: พร้อมรับก่อน แล้วที่กำลังทำ แล้วที่ยังไม่จ่าย
    var hero: OrderRow? {
        let rank = ["ready": 0, "delivered": 0, "served": 0, "delivering": 1, "preparing": 2, "slip_review": 3]
        return active.min { (rank[$0.status] ?? 4) < (rank[$1.status] ?? 4) }
    }

    func poke() { pokes += 1 }

    func reset() {
        rows = nil
        details = [:]
        error = nil
    }

    func refresh() async {
        do {
            let next = try await APIClient.shared.get("/orders", as: OrdersResponse.self).orders
            if Task.isCancelled { return }
            if rows != next { rows = next }
            error = nil
            var found: [String: OrderDetail] = [:]
            for o in active.filter({ !Self.unpaid.contains($0.status) }).prefix(3) {
                found[o.id] = (try? await APIClient.shared.get("/orders/\(o.id)", as: OrderDetail.self)) ?? details[o.id]
            }
            if Task.isCancelled { return }
            details = found
            await LiveOrders.shared.settle(next)
            for d in found.values { await LiveOrders.shared.apply(d) }
        } catch {
            if !Task.isCancelled { self.error = error.localizedDescription }
        }
    }

    /// ดูต่อเนื่องจนไม่มีออเดอร์ค้าง
    func watch() async {
        while !Task.isCancelled {
            await refresh()
            if active.isEmpty { return }
            try? await Task.sleep(nanoseconds: 20_000_000_000)
        }
    }
}

extension OrderRow {
    var unpaid: Bool { OrdersStore.unpaid.contains(status) }
    /// "ข้าวมันไก่ต้ม x2 · น้ำเก๊กฮวย x1" → "ข้าวมันไก่ต้ม ×2, น้ำเก๊กฮวย ×1"
    var items: String {
        (itemSummary ?? "").components(separatedBy: " · ").map { $0.replacingOccurrences(of: #" x(\d+)$"#, with: " ×$1", options: .regularExpression) }.joined(separator: ", ")
    }
}

/// คำสั้นของสถานะที่ใช้ในแถบหน้าแรก การ์ดออเดอร์ และหน้าติดตาม
enum OrderWords {
    static func title(_ status: String, method: String) -> String {
        switch status {
        case "pending_payment": "รอจ่ายเงิน"
        case "awaiting_slip": "รอแนบสลิป"
        case "slip_review": "รอร้านรับ"
        case "preparing": "กำลังทำ"
        case "ready": method == "pickup" ? "พร้อมรับ" : "อาหารพร้อมแล้ว"
        case "delivering": "กำลังไปส่ง"
        case "delivered": "ส่งถึงแล้ว"
        case "served": "เสิร์ฟแล้ว"
        default: Labels.status(status)
        }
    }

    static func queue(_ no: Int?) -> String? { no.map { "คิว \($0)" } }
}
