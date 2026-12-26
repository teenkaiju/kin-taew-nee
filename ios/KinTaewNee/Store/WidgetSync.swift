import SwiftUI
import WidgetKit

/// ฝั่งแอปของวิดเจ็ต: ขอกุญแจอ่านอย่างเดียวให้วิดเจ็ต สั่งโหลดใหม่เมื่อข้อมูลเปลี่ยน และล้างตอนออกจากระบบ
@MainActor
final class WidgetSync {
    static let shared = WidgetSync()
    private var asking = false
    private var seen: [String: String] = [:]

    /// ล็อกอินอยู่และยังไม่มีกุญแจ (หรือกุญแจถูกยกเลิก)
    func ensure() async {
        guard WidgetBox.available, !asking, WidgetBox.token == nil || WidgetBox.base != Config.apiBase else { return }
        asking = true
        defer { asking = false }
        struct Reply: Decodable { let token: String }
        guard let r: Reply = try? await APIClient.shared.post("/widget/token", json: ["site": "customer"]) else { return }
        WidgetBox.last = nil
        WidgetBox.base = Config.apiBase
        WidgetBox.token = r.token
        reload()
    }

    /// ขั้นหรือคิวของออเดอร์เปลี่ยนระหว่างเปิดแอป
    func changed(_ order: String, _ live: OrderLive?) {
        let now = live.map { "\($0.phase)\($0.ahead ?? -1)" } ?? ""
        guard seen[order] != now else { return }
        seen[order] = now
        reload()
    }

    func reload() { WidgetCenter.shared.reloadAllTimelines() }

    func forget() {
        WidgetBox.clear()
        seen = [:]
        reload()
    }
}

#if DEBUG
/// รวมทุกแบบในหน้าเดียวไว้ถ่ายภาพตรวจ: -ktn.widgets YES
struct WidgetGallery: View {
    static let on = UserDefaults.standard.string(forKey: "ktn.widgets") != nil

    private func order(_ live: OrderLive, _ method: String = "pickup", more: Int = 0) -> WidgetSnap {
        WidgetSnap(at: 0, order: .init(id: "x", code: "A113", shop: "ข้าวมันไก่ป้าแดง", method: method, live: live), more: more, again: nil, favs: [])
    }

    private var again: WidgetSnap { .init(at: 0, order: nil, more: 0, again: .init(id: "x", shop: "ข้าวมันไก่ป้าแดง", items: "ข้าวมันไก่ต้ม 2, น้ำเก๊กฮวย 1"), favs: []) }
    private var favs: WidgetSnap {
        .init(at: 0, order: nil, more: 0, again: nil, favs: [.init(id: "1", name: "ข้าวมันไก่ป้าแดง", queue: 4), .init(id: "2", name: "กะเพราครัวแม่ศรี", queue: 0), .init(id: "3", name: "ก๋วยเตี๋ยวเรือลุงชัย", queue: 12)])
    }

    var body: some View {
        ScrollView {
            VStack(spacing: 12) {
                HStack(spacing: 12) { small(order(OrderLive(phase: "cooking", ahead: 2))); small(order(OrderLive(phase: "ready", pin: "4821"))) }
                HStack(spacing: 12) { small(again); card(158, WidgetColor.night) { SpinWidgetView() } }
                HStack(spacing: 12) { small(order(OrderLive(phase: "waiting"))); small(nil) }
                medium(order(OrderLive(phase: "cooking", ahead: 12), more: 1))
                medium(order(OrderLive(phase: "ready", pin: "4821")))
                medium(order(OrderLive(phase: "out", left: 1_798_284_480), "delivery"))
                medium(favs)
                HStack(spacing: 16) {
                    lock(order(OrderLive(phase: "cooking", ahead: 2)), .accessoryCircular, 72)
                    lock(order(OrderLive(phase: "cooking", ahead: 2)), .accessoryRectangular, 160)
                }
                HStack(spacing: 16) {
                    lock(nil, .accessoryCircular, 72)
                    lock(order(OrderLive(phase: "ready", pin: "4821")), .accessoryRectangular, 160)
                }
            }
            .padding(14)
        }
        .background(Color(red: 0.29, green: 0.16, blue: 0.11).ignoresSafeArea())
    }

    private func card<V: View>(_ w: CGFloat, _ bg: Color, @ViewBuilder _ v: () -> V) -> some View {
        v().padding(16).frame(width: w, height: 158).background(bg, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
    }

    private func small(_ s: WidgetSnap?) -> some View { card(158, OrderWidgetView.hot(s, .systemSmall) ? LiveColor.brand : WidgetColor.card) { OrderWidgetView(snap: s, family: .systemSmall) } }
    private func medium(_ s: WidgetSnap?) -> some View { card(338, OrderWidgetView.hot(s, .systemMedium) ? LiveColor.brand : WidgetColor.card) { OrderWidgetView(snap: s, family: .systemMedium) } }
    private func lock(_ s: WidgetSnap?, _ f: WidgetFamily, _ w: CGFloat) -> some View {
        OrderWidgetView(snap: s, family: f).foregroundStyle(Color.white).frame(width: w, height: 72).background(f == .accessoryCircular ? Color.white.opacity(0.18) : Color.clear, in: Circle())
    }
}
#endif
