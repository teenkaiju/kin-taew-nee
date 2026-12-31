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
    /// พนักงาน: เปิดรับงานอยู่ไหม
    @Published private(set) var onDuty = true
    @Published private(set) var orders: [ShopOrder]?
    /// มีแชทแต่ไม่อยู่หน้าออเดอร์ (ยังไม่จ่าย ยกเลิก หรือจบเกิน 6 ชม.) · ขึ้นเฉพาะเมนูแชท
    @Published private(set) var chats: [ShopOrder] = []
    /// ลูกค้าถามก่อนสั่ง
    @Published private(set) var asks: [ShopAskRow] = []
    @Published private(set) var stats: OrderStats?
    /// ออเดอร์ที่ปิดแล้วทั้งวัน · ดึงเฉพาะตอนเปิดดู (nil = ยังไม่ได้ดึง ใช้ 6 ชม. ล่าสุดจาก orders ไปก่อน)
    @Published private(set) var doneDay: DoneResponse?
    @Published private(set) var walkins: [Walkin] = []
    @Published private(set) var couriers: [Courier] = []
    @Published private(set) var newOrders = 0
    @Published private(set) var chatUnread = 0
    @Published private(set) var supportUnread = 0
    /// แจ้งเตือนของร้านที่ยังไม่อ่าน (nil = ยังไม่รู้ ใช้ค่าจาก /me)
    @Published var alertsUnread: Int?
    @Published private(set) var refundsPending = 0
    /// พนักงานส่ง: งานที่ยังส่งไม่เสร็จ (หน้างานส่งเป็นคนบอก)
    @Published private(set) var activeJobs = 0
    /// พนักงานส่ง: ข้อความลูกค้าที่ยังไม่อ่านในงานของตัวเอง
    @Published private(set) var jobsUnread = 0
    private var jobsSeen = false
    func show(jobs: [DeliveryJob]) {
        let active = jobs.filter(\.active).count, unread = jobs.reduce(0) { $0 + ($1.chatUnread ?? 0) }
        if activeJobs != active { activeJobs = active }
        // เปิดแอปมาเจอของค้างไม่ต้องดัง ดังเฉพาะข้อความที่เพิ่งเข้า
        if jobsSeen, unread > jobsUnread { Chime.shared.play(.chat) }
        jobsSeen = true
        if jobsUnread != unread { jobsUnread = unread }
    }
    @Published var error: String?
    /// ออเดอร์ที่เพิ่งเข้า (ไฮไลต์การ์ดชั่วครู่)
    @Published private(set) var fresh: Set<String> = []
    /// ออเดอร์ใหม่ขึ้นเต็มจอจนกว่าจะกดรับหรือกดดูทีหลัง (ว่าง = ไม่ขึ้น)
    @Published private(set) var incoming: Set<String> = []
    /// คนที่ดูแลออเดอร์ได้ (เจ้าของ หน้าร้าน) ใช้หน้าออเดอร์ใหม่เต็มจอ
    var takeover = false { didSet { if !takeover, !incoming.isEmpty { incoming = [] } } }
    /// ต่อเซิร์ฟเวอร์ไม่ได้ตั้งแต่กี่โมง (nil = ต่อได้) · นับเมื่อพลาดติดกัน 2 ครั้ง กันขึ้นเพราะสัญญาณสะดุดแวบเดียว
    @Published private(set) var offlineSince: Int?
    private var misses = 0
    private var lastContact = nowSec

    /// หน้าที่ต้องการข้อมูลออเดอร์สด
    /// สายสดของร้าน (docs/CHAT-REALTIME.md) · เปลี่ยนทุกครั้งที่ร้านมีของใหม่ หน้าที่โหลดเองใช้ onShopLive
    @Published private(set) var liveTick = 0
    private let live = ChatSocket()
    private var gather: Task<Void, Never>?

    enum Watch { case orders, chats, badges }
    /// หน้าที่เปิดอยู่ตอนนี้ (ล่าสุดอยู่ท้าย) · จำเป็นรายการ เพราะตอนสลับแท็บ หน้าใหม่ขึ้นก่อนหรือหลังหน้าเก่าหายก็ได้
    private var watching: [Watch] = []
    var watch: Watch { watching.last ?? .badges }

    func opened(_ page: Watch) {
        watching.removeAll { $0 == page }
        watching.append(page)
        Task { await loadOrders() }
        // เห็นออเดอร์แล้ว แจ้งเตือนหมวดออเดอร์ถือว่าอ่าน
        if page == .orders { Task { try? await api.run("POST", "/notifications/read", ["category": "order"]) } }
    }

    func closed(_ page: Watch) {
        watching.removeAll { $0 == page }
    }

    private let api = APIClient.shared
    private var seenNew: Set<String>?
    private var seenUnread: Int?
    /// เวลาที่เตือนออเดอร์รอนานครั้งล่าสุด (ต่อออเดอร์)
    private var remindedAt: [String: Int] = [:]
    private(set) var loadingOrders = false

    /// ทุกแชทในเมนูแชท (nil = ยังโหลดไม่เสร็จ)
    var chatOrders: [ShopOrder]? { orders.map { $0 + chats } }
    /// รายการในหน้าแชท: ข้อความล่าสุดอยู่บน
    var chatEntries: [ChatEntry] { ((chatOrders ?? []).filter { $0.chatHidden != true }.map(ChatEntry.order) + asks.map(ChatEntry.ask)).sorted { $0.at > $1.at } }
    private func countUnread() -> Int { (chatOrders ?? []).reduce(0) { $0 + $1.unread } + asks.reduce(0) { $0 + $1.unread } }
    var isOwner: Bool { role == .owner || role == .help }

    // MARK: - ร้าน

    func load() async {
        do {
            let stamp = dutyStamp
            let r: ShopResponse = try await api.get("/shop")
            role = r.role ?? .owner
            set(duty: r.onDuty ?? true, asked: stamp)
            if shop != r.shop { shop = r.shop }
            phase = r.shop == nil ? .none : .ready
        } catch {
            if shop == nil { phase = .failed(userMessage(error) ?? "โหลดข้อมูลร้านไม่ได้") }
        }
    }

    func set(_ s: MyShop) { shop = s }

    /// เปลี่ยนทุกครั้งที่กดสวิตช์และตอนบันทึกเสร็จ · คำตอบที่ถามไว้ก่อนหน้านั้นเป็นของเก่า ห้ามเอามาทับ
    private(set) var dutyStamp = 0

    /// ค่าจากการรีเฟรช · asked = dutyStamp ตอนเริ่มถาม
    func set(duty: Bool, asked: Int) { if asked == dutyStamp, onDuty != duty { onDuty = duty } }

    /// พนักงานเปิด/ปิดรับงานเอง · ค้างตามที่กดแม้ปิดแอป
    func setDuty(_ on: Bool) async {
        dutyStamp += 1
        defer { dutyStamp += 1 }
        do {
            let r: DutySaved = try await api.post("/shop/duty", json: ["on": on])
            onDuty = r.onDuty
            Haptic.success()
        } catch { Toast.show(error) }
    }

    func reset() {
        alertsUnread = nil
        shop = nil
        orders = nil
        chats = []
        asks = []
        doneDay = nil
        stats = nil
        walkins = []
        couriers = []
        newOrders = 0
        chatUnread = 0
        supportUnread = 0
        refundsPending = 0
        activeJobs = 0
        jobsUnread = 0
        jobsSeen = false
        incoming = []
        offlineSince = nil
        misses = 0
        seenNew = nil
        seenUnread = nil
        phase = .loading
    }

    /// แก้ข้อมูลร้าน (PATCH /shop) แล้วใช้ค่าที่เซิร์ฟเวอร์ส่งกลับ
    func patch(_ json: [String: Any?]) async throws {
        let r: ShopSaved = try await api.call("PATCH", "/shop", json)
        shop = r.shop
    }

    /// open · paused (ปิดรับชั่วคราว ต้องกดเปิดเอง) · closed (ปิดร้าน ตั้งเวลาไว้ = เปิดเองวันถัดไป)
    func setOpen(_ state: String) async {
        do {
            try await patch(["open_state": state])
            Haptic.success()
            if let s = shop { Toast.show(s.isOpen ? "เปิดรับออเดอร์แล้ว" : s.openWords) }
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
        live.onSignal = { [weak self] ev in if ev == .changed { self?.changed() } }
        defer { live.stop() }
        while !Task.isCancelled {
            if shop?.approved == true { live.start(path: "/shop/live/ws") }
            if shop?.approved == true, role != .delivery {
                // มีสายสด: ถามซ้ำแค่กันพลาด (ร้านเปิดแท็บเล็ตทิ้งไว้ทั้งวัน ประหยัดโควตา)
                let every: TimeInterval = live.connected ? 60 : watch == .orders ? 5 : 8
                if watch != .badges, Date().timeIntervalSince(lastOrders) >= every - 0.3 {
                    lastOrders = Date()
                    await loadOrders()
                }
                if Date().timeIntervalSince(lastBadges) >= (live.connected ? 60 : 15) {
                    lastBadges = Date()
                    await loadBadges()
                }
            }
            try? await Task.sleep(nanoseconds: 1_000_000_000)
        }
    }

    /// สายสดบอกว่าร้านมีของใหม่ (ออเดอร์ แชท งานส่ง เมนู) · สัญญาณติดกันรวมเป็นรอบเดียว
    private func changed() {
        gather?.cancel()
        gather = Task { [weak self] in
            try? await Task.sleep(nanoseconds: 150_000_000)
            guard !Task.isCancelled, let self else { return }
            self.liveTick += 1
            guard self.role != .delivery else { return }
            // รอบที่วิ่งอยู่อาจเก่ากว่าสัญญาณนี้ รอให้จบแล้วดึงใหม่
            while self.loadingOrders { try? await Task.sleep(nanoseconds: 80_000_000) }
            await self.loadOrders()
            await self.loadBadges()
        }
    }

    func loadOrders() async {
        guard !loadingOrders, shop?.approved == true, role != .delivery else { return }
        loadingOrders = true
        defer { loadingOrders = false }
        do {
            let r: OrdersResponse = try await api.get("/shop/orders")
            connected()
            let waiting = Set(r.orders.filter { $0.status == "slip_review" }.map(\.id))
            let chatOnly = r.chats ?? []
            let asked = r.asks ?? []
            let unread = (r.orders + chatOnly).reduce(0) { $0 + $1.unread } + asked.reduce(0) { $0 + $1.unread }
            let late = dueReminders(r.orders)
            remindedAt = remindedAt.filter { waiting.contains($0.key) }
            for id in late { remindedAt[id] = Int(Date().timeIntervalSince1970) }
            // ออเดอร์ใหม่รอตรวจสลิป = ดัง 3 รอบ · รอนาน = เสียงเร่ง · ข้อความแชทใหม่ = ดังครั้งเดียว
            var rang = false
            if let seenNew {
                let added = r.orders.filter { waiting.contains($0.id) && !seenNew.contains($0.id) }
                if !added.isEmpty {
                    rang = true
                    Chime.shared.play(.newOrder)
                    Haptic.warning()
                    if !takeover { Toast.show(added.count == 1 ? "ออเดอร์ใหม่ #\(added[0].code) · รอตรวจสลิป" : "ออเดอร์ใหม่ \(added.count) รายการ · รอตรวจสลิป") }
                    fresh = Set(added.map(\.id))
                    if takeover { incoming = waiting }
                } else if late.isEmpty, let seenUnread, unread > seenUnread, !NotePrefs.muted("chat") {
                    Chime.shared.play(.chat)
                }
            }
            if !late.isEmpty, !rang {
                Chime.shared.play(.waiting)
                Haptic.warning()
            }
            #if DEBUG
            if seenNew == nil, takeover, UserDefaults.standard.bool(forKey: "ktn.newOrder") { incoming = waiting }
            #endif
            seenNew = waiting
            seenUnread = unread
            if !incoming.isSubset(of: waiting) { incoming.formIntersection(waiting) }
            if orders != r.orders { withAnimation(Motion.move) { orders = r.orders } }
            if chats != chatOnly { chats = chatOnly }
            if asks != asked { asks = asked }
            if stats != r.stats { stats = r.stats }
            if walkins != (r.walkins ?? []) { walkins = r.walkins ?? [] }
            if newOrders != waiting.count { newOrders = waiting.count }
            if chatUnread != unread { chatUnread = unread }
            if error != nil { error = nil }
        } catch {
            missed(error)
            if let m = userMessage(error) { self.error = m }
        }
    }

    /// ออเดอร์ที่ปิดแล้ว ใหม่สุดก่อน: ทั้งวันจาก loadDone + ที่เพิ่งปิดจากหน้าออเดอร์
    var closedOrders: [ShopOrder] {
        let recent = (orders ?? []).filter(\.isClosed)
        let ids = Set(recent.map(\.id))
        return (recent + (doneDay?.orders ?? []).filter { !ids.contains($0.id) }).sorted { ($0.updatedAt ?? 0) > ($1.updatedAt ?? 0) }
    }

    /// เปลี่ยนเมื่อมีออเดอร์ปิดเพิ่มหรือขึ้นวันใหม่ = ต้องดึงทั้งวันใหม่ (ไม่ดึงซ้ำทุก 5 วินาที)
    var doneKey: String {
        "\(BKK.today) \((orders ?? []).filter(\.isClosed).compactMap(\.updatedAt).max() ?? 0)"
    }

    /// "ตั้งแต่เที่ยงคืน" · ร้านที่ขายข้ามคืนเห็นย้อนหลังอย่างน้อย 6 ชม.
    var doneNote: String {
        guard let since = doneDay?.since else { return "ย้อนหลัง 6 ชม." }
        return BKK.clock(since).minute == 0 && BKK.isToday(since) ? "ทั้งวันนี้ ตั้งแต่เที่ยงคืน" : "ตั้งแต่เมื่อวาน \(BKK.time(since))"
    }

    func loadDone() async {
        guard shop?.approved == true, role == .owner || role == .front else { return }
        guard let r: DoneResponse = try? await api.get("/shop/orders/done") else { return }
        doneDay = r
    }

    /// กด "หยุดเสียง ดูทีหลัง" หรือไปตรวจสลิป
    func silence() {
        incoming = []
        Chime.shared.stop()
    }

    func connected() {
        misses = 0
        lastContact = nowSec
        #if DEBUG
        if UserDefaults.standard.bool(forKey: "ktn.offline") {
            offlineSince = offlineSince ?? nowSec
            return
        }
        #endif
        if offlineSince != nil { offlineSince = nil }
    }

    func missed(_ error: Error) {
        guard let e = error as? URLError, e.code != .cancelled else { return }
        misses += 1
        if misses >= 2, offlineSince == nil { offlineSince = lastContact }
    }

    /// ออเดอร์รอตรวจสลิปที่ถึงเวลาเตือน (ครบ 5 นาที แล้วทุก 10 นาที)
    private func dueReminders(_ list: [ShopOrder]) -> [String] {
        let now = Int(Date().timeIntervalSince1970)
        return list.filter {
            $0.status == "slip_review" && now - $0.clockStart >= ShopOrder.staleSlip && now - (remindedAt[$0.id] ?? 0) >= ShopOrder.staleRepeat
        }.map(\.id)
    }

    func loadBadges() async {
        let b: Badges
        do { b = try await api.get("/shop/badges") } catch {
            missed(error)
            return
        }
        connected()
        let n = b.newOrders ?? 0
        let talk = (b.chatUnread ?? 0) + (b.askUnread ?? 0)
        // อยู่หน้าอื่น: มีออเดอร์ใหม่เข้า → ไปดึงรายการมา (เสียงและข้อความดังจากที่เดียวกัน)
        // หรือมีออเดอร์ที่ถึงเวลาเตือนซ้ำ
        if watch == .badges, n > newOrders || talk > chatUnread || (n > 0 && !dueReminders(orders ?? []).isEmpty) { await loadOrders() }
        if watch == .badges {
            newOrders = n
            chatUnread = talk
        }
        supportUnread = b.supportUnread ?? 0
        refundsPending = b.refundsPending ?? 0
        alertsUnread = b.alertsUnread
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
            if action == "confirm-payment" || action == "advance" { Chime.shared.play(.done) }
            // คำขอที่กำลังวิ่งอยู่อาจเก่ากว่าปุ่มที่เพิ่งกด รอให้จบแล้วดึงใหม่
            while loadingOrders { try? await Task.sleep(nanoseconds: 80_000_000) }
            await loadOrders()
            if action == "not-paid" { await loadDone() } // ออเดอร์ที่ปิดนานแล้วมาจากรายการทั้งวัน
            return true
        } catch {
            Haptic.error()
            Chime.shared.play(.error)
            Toast.show(error)
            await loadOrders()
            if action == "not-paid" { await loadDone() }
            return false
        }
    }

    func markRead(_ id: String) {
        if let i = orders?.firstIndex(where: { $0.id == id && $0.unread > 0 }) {
            orders?[i].chatUnread = 0
        } else if let i = chats.firstIndex(where: { $0.id == id && $0.unread > 0 }) {
            chats[i].chatUnread = 0
        } else { return }
        recount()
    }

    /// เปิดห้องถามก่อนสั่งแล้ว: ตัวเลขยังไม่อ่านหายทันที
    func askRead(_ id: String) {
        guard let i = asks.firstIndex(where: { $0.id == id && $0.unread > 0 }) else { return }
        asks[i].unread = 0
        recount()
    }

    private func recount() {
        let unread = countUnread()
        chatUnread = unread
        seenUnread = unread
    }

    func supportSeen() { supportUnread = 0 }
}
