import SwiftUI
import UIKit

/// ข้อมูลร้านและออเดอร์ที่ใช้ร่วมกันทั้งแอป
/// - หน้าออเดอร์เปิดอยู่: ดึงทุก 5 วินาที · หน้าแชท: ทุก 8 วินาที · หน้าอื่น: ถามแค่ตัวเลขทุก 15 วินาที (เท่าเว็บร้าน)
/// - อัปเดตหน้าจอเฉพาะตอนข้อมูลเปลี่ยนจริง รายการจึงไม่กระตุก
@MainActor
final class ShopStore: ObservableObject {
    enum Phase: Equatable { case loading, none, ready, failed(String) }

    @Published private(set) var phase: Phase = .loading
    @Published private(set) var shop: MyShop?
    @Published private(set) var role: ShopRole = .owner
    @Published private(set) var orders: [ShopOrder]?
    @Published private(set) var stats: OrderStats?
    @Published private(set) var walkins: [Walkin] = []
    @Published private(set) var couriers: [Courier] = []
    @Published private(set) var newOrders = 0
    @Published private(set) var chatUnread = 0
    @Published private(set) var supportUnread = 0
    @Published private(set) var refundsPending = 0
    @Published var error: String?
    /// ออเดอร์ที่เพิ่งเข้า (ไฮไลต์การ์ดชั่วครู่)
    @Published private(set) var fresh: Set<String> = []

    /// หน้าที่ต้องการข้อมูลออเดอร์สด
    enum Watch { case orders, chats, badges }
    /// หน้าที่เปิดอยู่ตอนนี้ (ล่าสุดอยู่ท้าย) · จำเป็นรายการ เพราะตอนสลับแท็บ หน้าใหม่ขึ้นก่อนหรือหลังหน้าเก่าหายก็ได้
    private var watching: [Watch] = []
    var watch: Watch { watching.last ?? .badges }

    func opened(_ page: Watch) {
        watching.removeAll { $0 == page }
        watching.append(page)
        Task { await loadOrders() }
    }

    func closed(_ page: Watch) {
        watching.removeAll { $0 == page }
    }

    private let api = APIClient.shared
    private var seenNew: Set<String>?
    private var seenUnread: Int?
    private var loadingOrders = false

    var isOwner: Bool { role == .owner || role == .help }

    // MARK: - ร้าน

    func load() async {
        do {
            let r: ShopResponse = try await api.get("/shop")
            role = r.role ?? .owner
            if shop != r.shop { shop = r.shop }
            phase = r.shop == nil ? .none : .ready
        } catch {
            if shop == nil { phase = .failed(userMessage(error) ?? "โหลดข้อมูลร้านไม่ได้") }
        }
    }

    func set(_ s: MyShop) { shop = s }

    func reset() {
        shop = nil
        orders = nil
        stats = nil
        walkins = []
        couriers = []
        newOrders = 0
        chatUnread = 0
        supportUnread = 0
        refundsPending = 0
        seenNew = nil
        seenUnread = nil
        phase = .loading
    }

    /// แก้ข้อมูลร้าน (PATCH /shop) แล้วใช้ค่าที่เซิร์ฟเวอร์ส่งกลับ
    func patch(_ json: [String: Any?]) async throws {
        let r: ShopSaved = try await api.call("PATCH", "/shop", json)
        shop = r.shop
    }

    func toggleOpen() async {
        guard let s = shop else { return }
        do {
            try await patch(["is_open": !s.isOpen])
            Haptic.success()
            Toast.show(shop?.isOpen == true ? "เปิดรับออเดอร์แล้ว" : "ปิดรับออเดอร์แล้ว ลูกค้าเห็นร้านแต่สั่งไม่ได้")
        } catch { Toast.show(error) }
    }

    func busy(_ json: [String: Any?]) async {
        do {
            let r: ShopSaved = try await api.post("/shop/busy", json: json)
            shop = r.shop
            Toast.show(json["action"] as? String == "clear" ? "กลับเป็นปกติแล้ว" : "ลูกค้าเห็นแล้ว")
        } catch { Toast.show(error) }
    }

    // MARK: - ออเดอร์

    /// วนดึงข้อมูลตลอดที่แอปเปิดอยู่หน้าจอ (หยุดเมื่อออกจากแอป)
    func pollLoop() async {
        var lastOrders = Date.distantPast
        var lastBadges = Date.distantPast
        while !Task.isCancelled {
            if shop?.approved == true, role != .delivery {
                let every: TimeInterval = watch == .orders ? 5 : 8
                if watch != .badges, Date().timeIntervalSince(lastOrders) >= every - 0.3 {
                    lastOrders = Date()
                    await loadOrders()
                }
                if Date().timeIntervalSince(lastBadges) >= 15 {
                    lastBadges = Date()
                    await loadBadges()
                }
            }
            try? await Task.sleep(nanoseconds: 1_000_000_000)
        }
    }

    func loadOrders() async {
        guard !loadingOrders, shop?.approved == true, role != .delivery else { return }
        loadingOrders = true
        defer { loadingOrders = false }
        do {
            let r: OrdersResponse = try await api.get("/shop/orders")
            let waiting = Set(r.orders.filter { $0.status == "slip_review" }.map(\.id))
            let unread = r.orders.reduce(0) { $0 + $1.unread }
            // ออเดอร์ใหม่รอตรวจสลิป = ดัง 3 รอบ · ข้อความแชทใหม่ = ดัง 1 รอบ
            if let seenNew {
                let added = r.orders.filter { waiting.contains($0.id) && !seenNew.contains($0.id) }
                if !added.isEmpty {
                    Chime.shared.play(times: 3)
                    Haptic.warning()
                    Toast.show(added.count == 1 ? "ออเดอร์ใหม่ #\(added[0].code) · รอตรวจสลิป" : "ออเดอร์ใหม่ \(added.count) รายการ · รอตรวจสลิป")
                    fresh = Set(added.map(\.id))
                } else if let seenUnread, unread > seenUnread {
                    Chime.shared.play(times: 1)
                }
            }
            seenNew = waiting
            seenUnread = unread
            if orders != r.orders { withAnimation(Motion.move) { orders = r.orders } }
            if stats != r.stats { stats = r.stats }
            if walkins != (r.walkins ?? []) { walkins = r.walkins ?? [] }
            if newOrders != waiting.count { newOrders = waiting.count }
            if chatUnread != unread { chatUnread = unread }
            if error != nil { error = nil }
        } catch {
            if let m = userMessage(error) { self.error = m }
        }
    }

    func loadBadges() async {
        guard let b: Badges = try? await api.get("/shop/badges") else { return }
        let n = b.newOrders ?? 0
        // อยู่หน้าอื่น: มีออเดอร์ใหม่เข้า → ไปดึงรายการมา (เสียงและข้อความดังจากที่เดียวกัน)
        if watch == .badges, n > newOrders || (b.chatUnread ?? 0) > chatUnread { await loadOrders() }
        if watch == .badges {
            newOrders = n
            chatUnread = b.chatUnread ?? 0
        }
        supportUnread = b.supportUnread ?? 0
        refundsPending = b.refundsPending ?? 0
    }

    func loadCouriers() async {
        guard let r: CouriersResponse = try? await api.get("/shop/staff/couriers") else { return }
        if couriers != r.couriers { couriers = r.couriers }
    }

    /// ปุ่มบนการ์ดออเดอร์: confirm-payment · advance · reject · assign · not-paid
    @discardableResult
    func act(_ order: ShopOrder, _ action: String, _ json: [String: Any?] = [:]) async -> Bool {
        do {
            try await api.run("POST", "/shop/orders/\(order.id)/\(action)", json)
            Haptic.success()
            // คำขอที่กำลังวิ่งอยู่อาจเก่ากว่าปุ่มที่เพิ่งกด รอให้จบแล้วดึงใหม่
            while loadingOrders { try? await Task.sleep(nanoseconds: 80_000_000) }
            await loadOrders()
            return true
        } catch {
            Haptic.error()
            Toast.show(error)
            await loadOrders()
            return false
        }
    }

    func markRead(_ id: String) {
        guard let i = orders?.firstIndex(where: { $0.id == id }), orders?[i].unread ?? 0 > 0 else { return }
        orders?[i].chatUnread = 0
        let unread = orders?.reduce(0) { $0 + $1.unread } ?? 0
        chatUnread = unread
        seenUnread = unread
    }

    func supportSeen() { supportUnread = 0 }
}
