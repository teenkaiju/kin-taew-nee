import ActivityKit
import PhotosUI
import SwiftUI

/// เริ่ม อัปเดต และจบแจ้งเตือนสดของออเดอร์ (Dynamic Island และหน้าจอล็อก)
/// - แอปเปิดอยู่: อัปเดตจากออเดอร์ที่แอปโหลดอยู่แล้ว ไม่เรียก API เพิ่ม
/// - แอปปิด: หลังบ้านส่งผ่าน Apple Push ซึ่งต้องมีบัญชี Apple Developer และกุญแจ APNs (docs/LIVE-NOTIFICATIONS.md)
///   ยังไม่มี = การ์ดใช้ได้ตอนเปิดแอป และหยุดโชว์จำนวนคิวเมื่อข้อมูลเก่าเกิน 3 นาที
@MainActor
final class LiveOrders {
    static let shared = LiveOrders()

    private typealias Card = Activity<OrderLiveAttributes>
    private static let startedKey = "ktn.live.started"
    /// ต้องเท่ากับ LIVE_LINGER ใน shared/live.ts
    private static let linger: TimeInterval = 15 * 60
    private var listeners: [String: Task<Void, Never>] = [:]
    /// token ที่ส่งให้หลังบ้านแล้ว (รหัสการ์ด → token)
    private var tokens: [String: String] = [:]
    /// หลังบ้านส่งอัปเดตตอนแอปปิดได้จริงไหม
    private var pushed = false

    /// ออเดอร์ที่เคยขึ้นการ์ดแล้ว · ลูกค้าปัดทิ้งเอง = ไม่ขึ้นมาอีก
    private var started: [String] {
        get { UserDefaults.standard.stringArray(forKey: Self.startedKey) ?? [] }
        set { UserDefaults.standard.set(Array(newValue.suffix(30)), forKey: Self.startedKey) }
    }

    /// ปัดทิ้งตอนจ่ายเงิน ยังขึ้นใหม่ได้เมื่อร้านเริ่มทำ
    private static func key(_ id: String, unpaid: Bool) -> String { unpaid ? id + ":pay" : id }

    private var cards: [Card] { Card.activities.filter { $0.activityState == .active || $0.activityState == .stale } }

    /// ออเดอร์หนึ่งใบเปลี่ยน (เรียกซ้ำได้)
    func apply(_ d: OrderDetail) async {
        WidgetSync.shared.changed(d.order.id, d.live)
        let key = Self.key(d.order.id, unpaid: d.live?.unpaid == true)
        if let card = cards.first(where: { $0.attributes.orderId == d.order.id }) {
            // ไม่ต้องมีการ์ดแล้ว เช่น ทิ้งไว้ไม่จ่าย
            guard let state = d.live else { return await end(card, card.content.state, now: true) }
            listen(card)
            if !started.contains(key) { started.append(key) }
            // ยกเลิกเองก่อนจ่าย: หายเลย ไม่ต้องบอกซ้ำ
            if state.ended { return await end(card, state, now: card.content.state.unpaid) }
            await card.update(content(state))
            Self.trace("on")
            return
        }
        Self.trace("start enabled=\(ActivityAuthorizationInfo().areActivitiesEnabled) used=\(started.contains(key)) app=\(UIApplication.shared.applicationState.rawValue) phase=\(d.live?.phase ?? "-")")
        guard let state = d.live, !state.ended, ActivityAuthorizationInfo().areActivitiesEnabled, !started.contains(key),
              UIApplication.shared.applicationState == .active else { return }
        let info = OrderLiveAttributes(
            orderId: d.order.id, code: d.order.code, shopId: d.shop.id, shopName: d.shop.name, method: d.order.method, lat: d.shop.lat, lng: d.shop.lng
        )
        // แอปที่ไม่มีสิทธิ์ Push (ยังไม่มีบัญชี Apple Developer) ขอแบบมี token ไม่ได้ ให้เริ่มแบบอัปเดตในเครื่องแทน
        guard let card = (try? Card.request(attributes: info, content: content(state), pushType: .token))
            ?? (try? Card.request(attributes: info, content: content(state), pushType: nil)) else { return }
        started.append(key)
        listen(card)
        Self.trace("on")
    }

    /// ชุดทดสอบเท่านั้น: "on" = การ์ดขึ้นแล้ว ส่งสัญญาณให้ PhoneTests.testALive รอของจริงแทนรอเวลา
    private static func trace(_ make: @autoclosure () -> String) {
        #if DEBUG
        let what = make()
        NSLog("KTN-LIVE %@", what)
        if what == "on" { CFNotificationCenterPostNotification(CFNotificationCenterGetDarwinNotifyCenter(), CFNotificationName("com.kintaewnee.customer.live-on" as CFString), nil, nil, true) }
        #endif
    }

    /// หลังโหลดรายการออเดอร์: จบการ์ดของออเดอร์ที่ไม่ค้างแล้ว
    func settle(_ rows: [OrderRow]) async {
        for card in cards {
            // ไม่เจอในรายการ = รายการอาจโหลดก่อนสั่ง ปล่อยไว้รอบหน้า
            guard let row = rows.first(where: { $0.id == card.attributes.orderId }), OrdersStore.done.contains(row.status) else { continue }
            await end(card, OrderLive(phase: row.status == "completed" ? "done" : "cancelled"), now: card.content.state.unpaid)
        }
    }

    /// ออกจากระบบ: การ์ดของบัญชีเดิมต้องหายทันที
    func forget() async {
        WidgetSync.shared.forget()
        for t in tokens.values { try? await APIClient.shared.delete("/live/\(t)") }
        for card in Card.activities { await card.end(nil, dismissalPolicy: .immediate) }
        for l in listeners.values { l.cancel() }
        listeners = [:]
        tokens = [:]
    }

    private func content(_ s: OrderLive) -> ActivityContent<OrderLive> {
        // มีหลายออเดอร์: เกาะโชว์ใบที่กำลังจ่ายก่อน เพราะลูกค้าเพิ่งออกไปแอปธนาคารและต้องกดกลับมา
        // ตอนจ่าย: ถึงเวลา QR หมดอายุ เครื่องเปลี่ยนเป็นขั้นแนบสลิปเอง
        let stale = s.until.map { Date(timeIntervalSince1970: TimeInterval($0)) } ?? (pushed || s.ended ? nil : Date().addingTimeInterval(180))
        return ActivityContent(state: s, staleDate: stale, relevanceScore: s.unpaid ? 100 : s.phase == "ready" ? 80 : 50)
    }

    private func end(_ card: Card, _ s: OrderLive, now: Bool = false) async {
        await card.end(content(s), dismissalPolicy: now ? .immediate : .after(Date().addingTimeInterval(Self.linger)))
        listeners.removeValue(forKey: card.id)?.cancel()
        if let t = tokens.removeValue(forKey: card.id) { try? await APIClient.shared.delete("/live/\(t)") }
    }

    private struct Registered: Decodable { let push: Bool? }

    /// Apple เปลี่ยน token ของการ์ดได้ตลอด ต้องส่งตัวใหม่ให้หลังบ้านทุกครั้ง
    private func listen(_ card: Card) {
        guard listeners[card.id] == nil else { return }
        #if DEBUG
        let environment = "sandbox"
        #else
        let environment = "production"
        #endif
        listeners[card.id] = Task { [weak self] in
            for await data in card.pushTokenUpdates {
                let hex = data.map { String(format: "%02x", $0) }.joined()
                let r: Registered? = try? await APIClient.shared.post("/orders/\(card.attributes.orderId)/live", json: ["token": hex, "environment": environment])
                guard let self, r != nil else { continue }
                self.tokens[card.id] = hex
                self.pushed = r?.push == true
            }
        }
    }
}

/// กด "แนบสลิป" จากแจ้งเตือนสด: หน้าจ่ายเงินที่เปิดอยู่ขึ้นตัวเลือกรูปให้เลย
@MainActor
final class SlipAsk: ObservableObject {
    static let shared = SlipAsk()
    @Published var order: String?
    /// กด "ขอ QR ใหม่" จากแจ้งเตือนสด: ปุ่มในหน้าจ่ายเงินทำงานให้เลย
    @Published var renew: String?
    /// หน้าออเดอร์ที่เปิดค้างอยู่ (ออกไปแอปธนาคารจากหน้านี้) ไม่ต้องเปิดซ้อน
    var visible: [String] = []
}

private struct SlipAskPicker: ViewModifier {
    let id: String
    @Binding var pick: PhotosPickerItem?
    @ObservedObject private var ask = SlipAsk.shared
    @State private var open = false

    init(id: String, pick: Binding<PhotosPickerItem?>) {
        self.id = id
        _pick = pick
    }

    func body(content: Content) -> some View {
        content
            .photosPicker(isPresented: $open, selection: $pick, matching: .images)
            .onChange(of: ask.order, initial: true) { _, o in
                guard o == id else { return }
                ask.order = nil
                open = true
            }
    }
}

extension View {
    func slipAsk(_ id: String, _ pick: Binding<PhotosPickerItem?>) -> some View { modifier(SlipAskPicker(id: id, pick: pick)) }
}

/// ลิงก์จากปุ่มบนแจ้งเตือนสด → หน้าในแอป
enum LiveLink {
    case page(Route)
    /// แนบสลิปของออเดอร์นี้
    case slip(String)
    /// ดู QR หรือขอ QR ใหม่ของออเดอร์นี้
    case qr(String, renew: Bool)
    case outside(URL)

    init?(_ url: URL) {
        guard url.scheme == "kintaewnee", url.host() == "live", let q = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems else { return nil }
        func v(_ k: String) -> String? { q.first { $0.name == k }?.value }
        guard let order = v("order"), !order.isEmpty else { return nil }
        switch LiveAction(rawValue: url.lastPathComponent) {
        case .chat: self = .page(.chat(order: order, shop: v("shop") ?? "", name: v("name") ?? "ร้าน"))
        case .slip: self = .slip(order)
        case .qr: self = .qr(order, renew: false)
        case .renew: self = .qr(order, renew: true)
        case .way:
            let at = (v("at") ?? "").split(separator: ",").compactMap { Double($0) }
            guard at.count == 2, let maps = URL(string: "http://maps.apple.com/?daddr=\(at[0]),\(at[1])") else { self = .page(.order(order)); return }
            self = .outside(maps)
        default: self = .page(.order(order))
        }
    }
}

/// หน้าที่เปิดจากแจ้งเตือนสด ลอยทับแท็บเดิม ปิดแล้วกลับที่เดิม
struct LiveLinkPage: View {
    let route: Route
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        NavigationStack {
            RoutePage(route: route)
                .appDestinations()
                .toolbar {
                    ToolbarItem(placement: .topBarLeading) {
                        Button("ปิด") { dismiss() }
                    }
                }
        }
        .tint(Theme.ink)
    }
}

#if DEBUG
/// รวมทุกขั้นในหน้าเดียวไว้ถ่ายภาพตรวจ: -ktn.live YES (หน้าจอล็อก) หรือ -ktn.live island
struct LiveGallery: View {
    static let kind = UserDefaults.standard.string(forKey: "ktn.live")
    private let pickup = OrderLiveAttributes(orderId: "x", code: "A113", shopId: "s", shopName: "ข้าวมันไก่ป้าแดง", method: "pickup", lat: 13.8, lng: 100.5)
    private let delivery = OrderLiveAttributes(orderId: "x", code: "A118", shopId: "s", shopName: "ก๋วยเตี๋ยวเรือลุงชัย", method: "delivery", lat: nil, lng: nil)

    private var all: [(OrderLiveAttributes, OrderLive)] {
        [
            (pickup, OrderLive(phase: "pay", until: Int(Date().timeIntervalSince1970) + 560, total: 10000)), (pickup, OrderLive(phase: "slip", total: 10000, renew: true)),
            (pickup, OrderLive(phase: "payshop", total: 10000)),
            (pickup, OrderLive(phase: "waiting")), (pickup, OrderLive(phase: "waiting", waited: 10)), (pickup, OrderLive(phase: "answer")),
            (pickup, OrderLive(phase: "cooking", ahead: 12)), (pickup, OrderLive(phase: "next")), (pickup, OrderLive(phase: "ready", pin: "4821")),
            (delivery, OrderLive(phase: "out", left: 1_798_284_480)), (delivery, OrderLive(phase: "here")), (delivery, OrderLive(phase: "done")), (delivery, OrderLive(phase: "cancelled")),
        ]
    }

    var body: some View {
        ScrollView {
            VStack(spacing: 14) {
                ForEach(Array(all.enumerated()), id: \.offset) { _, x in
                    if Self.kind == "island" { island(x.0, x.1) } else {
                        LiveLockCard(info: x.0, state: x.1)
                            .background(LiveLockCard.background(x.1), in: RoundedRectangle(cornerRadius: 24, style: .continuous))
                    }
                }
            }
            .padding(14)
        }
        .background(Color(red: 0.29, green: 0.16, blue: 0.11).ignoresSafeArea())
    }

    private func island(_ a: OrderLiveAttributes, _ s: OrderLive) -> some View {
        let w = LiveWords(a, s)
        return VStack(spacing: 6) {
            HStack { LiveIslandPinto(words: w, size: 24); Spacer(); LiveIslandChip(words: w) }
                .padding(.horizontal, 12).frame(width: 250, height: 37).background(.black, in: Capsule())
            VStack(spacing: 6) {
                HStack { LiveIslandPinto(words: w, size: 40); Spacer(); LiveIslandValue(words: w) }
                LiveIslandBottom(info: a, words: w, phase: s.phase)
            }
            .padding(.horizontal, 22).padding(.vertical, 14).background(.black, in: RoundedRectangle(cornerRadius: 42, style: .continuous))
        }
    }
}
#endif
