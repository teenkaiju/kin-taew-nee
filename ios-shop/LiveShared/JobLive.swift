import ActivityKit
import SwiftUI

/// แจ้งเตือนสดของคนส่ง: กำลังไปจุดไหน · แบบและกติกาอยู่ที่ docs/LIVE-NOTIFICATIONS.md
/// เจ้าของตัดสิน 26 ธ.ค. 2569: หน้าจอล็อกโชว์จุดส่งกับเลขออเดอร์ได้ ห้ามโชว์ชื่อ เบอร์ลูกค้า และยอดเงิน
struct JobLiveAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        var id: String
        var code: String
        var place: String
        var km: String?
        var lat: Double?
        var lng: Double?
        /// จุดที่ยังต้องส่ง รวมจุดนี้
        var left: Int
        /// เรียกลูกค้าออกมารับแล้ว
        var called: Bool
    }
}

/// ปุ่มบนแจ้งเตือนสด: เปิดงาน หรือเปิดแผนที่
struct JobLink {
    let id: String
    var map: URL?

    static func job(_ s: JobLiveAttributes.ContentState) -> URL { make("job", s) }
    static func way(_ s: JobLiveAttributes.ContentState) -> URL { make("way", s) }

    private static func make(_ what: String, _ s: JobLiveAttributes.ContentState) -> URL {
        var c = URLComponents()
        c.scheme = "kintaewnee-shop"
        c.host = "live"
        c.path = "/" + what
        c.queryItems = [URLQueryItem(name: "id", value: s.id)]
        if let lat = s.lat, let lng = s.lng { c.queryItems?.append(URLQueryItem(name: "at", value: "\(lat),\(lng)")) }
        return c.url!
    }

    init?(_ url: URL) {
        guard url.scheme == "kintaewnee-shop", url.host() == "live", let q = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems,
              let id = q.first(where: { $0.name == "id" })?.value else { return nil }
        self.id = id
        let at = (q.first { $0.name == "at" }?.value ?? "").split(separator: ",").compactMap { Double($0) }
        if url.lastPathComponent == "way", at.count == 2 { map = URL(string: "https://www.google.com/maps/dir/?api=1&destination=\(at[0]),\(at[1])") }
    }
}

enum JobColor {
    static let ground = Color(red: 0x7C / 255, green: 0x2D / 255, blue: 0x12 / 255)
    static let brand = Color(red: 0xC2 / 255, green: 0x41 / 255, blue: 0x0C / 255)
    static let soft = Color(red: 0xFF / 255, green: 0xE9 / 255, blue: 0xDC / 255)
    static let muted = Color(red: 0xA1 / 255, green: 0xA1 / 255, blue: 0xA6 / 255)
}

struct JobButtons: View {
    let state: JobLiveAttributes.ContentState
    /// บนเกาะ (พื้นดำ) ปุ่มที่สองเป็นสีส้ม · บนการ์ดเป็นเส้น
    var island = false
    var body: some View {
        HStack(spacing: 8) {
            if state.lat != nil, state.lng != nil {
                Link(destination: JobLink.way(state)) { face("นำทาง", fill: .white, ink: island ? .black : JobColor.ground) }
            }
            Link(destination: JobLink.job(state)) { face("เปิดงาน", fill: island ? JobColor.brand : JobColor.ground, ink: .white, line: !island) }
        }
    }

    private func face(_ t: String, fill: Color, ink: Color, line: Bool = false) -> some View {
        Text(t).font(.system(size: 15, weight: .semibold)).foregroundStyle(ink)
            .frame(maxWidth: .infinity, minHeight: 44)
            .background(fill, in: Capsule())
            .overlay { if line { Capsule().strokeBorder(.white, lineWidth: 1.5) } }
    }
}

/// การ์ดหน้าจอล็อก สูงไม่เกิน 160 พอยต์
struct JobLockCard: View {
    let state: JobLiveAttributes.ContentState
    var body: some View {
        VStack(spacing: 14) {
            HStack(spacing: 12) {
                Image(systemName: "bicycle").font(.system(size: 28, weight: .semibold)).frame(width: 44).accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 2) {
                    Text(state.place).font(.system(size: 18, weight: .bold)).lineLimit(1)
                    Text(sub).font(.system(size: 14)).foregroundStyle(JobColor.soft).lineLimit(1)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                if let km = state.km {
                    VStack(alignment: .trailing, spacing: 0) {
                        Text("ห่างจากร้าน").font(.system(size: 12)).foregroundStyle(JobColor.soft)
                        Text(km).font(.system(size: 22, weight: .bold)).monospacedDigit()
                    }
                    .fixedSize()
                }
            }
            .foregroundStyle(.white)
            .accessibilityElement(children: .combine)
            JobButtons(state: state)
        }
        .padding(16)
    }

    private var sub: String {
        ["#\(state.code)", state.called ? "เรียกลูกค้าแล้ว" : state.left > 1 ? "อีก \(state.left) จุด" : nil].compactMap { $0 }.joined(separator: " · ")
    }
}

/// คำสั้นข้างเกาะ
struct JobChip: View {
    let state: JobLiveAttributes.ContentState
    var body: some View {
        Text(state.left > 1 ? "อีก \(state.left) จุด" : state.km ?? "ไปส่ง").font(.system(size: 14, weight: .semibold)).monospacedDigit().foregroundStyle(.white).lineLimit(1)
    }
}
