import SwiftUI
import WidgetKit

/// ฝั่งแอปของวิดเจ็ต: ขอกุญแจอ่านอย่างเดียวให้วิดเจ็ต สั่งโหลดใหม่เมื่อข้อมูลเปลี่ยน และล้างตอนออกจากระบบ
@MainActor
final class WidgetSync {
    static let shared = WidgetSync()
    private var asking = false
    private var seen = ""

    func ensure() async {
        guard WidgetBox.available, !asking, WidgetBox.token == nil || WidgetBox.base != Config.apiBase else { return }
        asking = true
        defer { asking = false }
        struct Reply: Decodable { let token: String }
        guard let r: Reply = try? await APIClient.shared.post("/widget/token", json: ["site": "shop"]) else { return }
        WidgetBox.last = nil
        WidgetBox.base = Config.apiBase
        WidgetBox.token = r.token
        reload()
    }

    /// จำนวนที่โชว์บนวิดเจ็ตเปลี่ยนระหว่างเปิดแอป
    func changed(_ key: String) {
        guard seen != key else { return }
        seen = key
        reload()
    }

    func reload() { WidgetCenter.shared.reloadAllTimelines() }

    func forget() {
        WidgetBox.clear()
        seen = ""
        reload()
    }
}

#if DEBUG
/// รวมทุกแบบในหน้าเดียวไว้ถ่ายภาพตรวจ: -ktn.widgets YES
struct WidgetGallery: View {
    static let on = UserDefaults.standard.string(forKey: "ktn.widgets") != nil

    private func board(_ wait: Int, _ state: String = "open") -> ShopSnap { ShopSnap(at: 1_798_283_760, kind: "board", state: state, wait: wait, cooking: 5, ready: 2) }
    private var jobs: ShopSnap {
        ShopSnap(at: 1_798_283_760, kind: "jobs", out: 2, total: 2, jobs: [.init(id: "1", code: "A1", out: true, place: "ตึกคณะวิศวะ ชั้น 1", m: 500), .init(id: "2", code: "A2", out: true, place: "หอพักซอย 7", m: 900)])
    }

    var body: some View {
        ScrollView {
            VStack(spacing: 12) {
                HStack(spacing: 12) { card(board(3), .systemSmall, 158); card(board(0), .systemSmall, 158) }
                HStack(spacing: 12) { card(board(0, "paused"), .systemSmall, 158); card(jobs, .systemSmall, 158) }
                card(board(3), .systemMedium, 338)
                card(jobs, .systemMedium, 338)
                card(ShopSnap(at: 1_798_283_760, kind: "jobs", out: 0, total: 0, jobs: []), .systemMedium, 338)
                card(nil, .systemMedium, 338)
                HStack(spacing: 16) { lock(board(3), .accessoryCircular, 72); lock(board(3), .accessoryRectangular, 160) }
                HStack(spacing: 16) { lock(jobs, .accessoryCircular, 72); lock(jobs, .accessoryRectangular, 160) }
            }
            .padding(14)
        }
        .background(Color(red: 0.29, green: 0.16, blue: 0.11).ignoresSafeArea())
    }

    private func card(_ s: ShopSnap?, _ f: WidgetFamily, _ w: CGFloat) -> some View {
        ShopWidgetView(snap: s, family: f).padding(16).frame(width: w, height: 158)
            .background(ShopWidgetView.dark(s, f) ? JobColor.ground : Color.white, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
    }

    private func lock(_ s: ShopSnap?, _ f: WidgetFamily, _ w: CGFloat) -> some View {
        ShopWidgetView(snap: s, family: f).foregroundStyle(Color.white).frame(width: w, height: 72)
            .background(f == .accessoryCircular ? Color.white.opacity(0.18) : Color.clear, in: Circle())
    }
}
#endif
