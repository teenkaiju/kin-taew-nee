import SwiftUI
import WidgetKit

/// กล่องที่แอปกับวิดเจ็ตใช้ร่วมกัน (App Group) · กติกาอยู่ที่ docs/WIDGETS.md
/// เก็บเฉพาะกุญแจอ่านอย่างเดียวของวิดเจ็ต ไม่ใช่ token ของแอป · ออกจากระบบแล้วหลังบ้านยกเลิกกุญแจให้เอง
enum WidgetBox {
    static let group = "group.com.kintaewnee.shop"
    /// nil = แอปถูกสร้างโดยไม่มีสิทธิ์ App Group วิดเจ็ตจะชวนเปิดแอปแทน
    private static let box: UserDefaults? = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group) == nil ? nil : UserDefaults(suiteName: group)

    static var available: Bool { box != nil }
    static var token: String? {
        get { box?.string(forKey: "token") }
        set { box?.set(newValue, forKey: "token") }
    }
    static var base: URL? {
        get { box?.string(forKey: "base").flatMap(URL.init(string:)) }
        set { box?.set(newValue?.absoluteString, forKey: "base") }
    }
    /// คำตอบล่าสุด ใช้ตอนเน็ตหลุด
    static var last: Data? {
        get { box?.data(forKey: "last") }
        set { box?.set(newValue, forKey: "last") }
    }

    static func clear() {
        for k in ["token", "base", "last"] { box?.removeObject(forKey: k) }
    }

    /// nil = ยังไม่ล็อกอิน หรือยังไม่เคยโหลดได้เลย
    static func fetch() async -> ShopSnap? {
        guard let token, let base else { return nil }
        var req = URLRequest(url: base.appendingPathComponent("widget"), cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 15)
        req.setValue(token, forHTTPHeaderField: "X-Widget-Token")
        if let (data, res) = try? await URLSession.shared.data(for: req), let http = res as? HTTPURLResponse {
            if http.statusCode == 401 {
                // กุญแจนี้ใช้ไม่ได้แล้ว (แอปอาจเพิ่งเปลี่ยนอันใหม่ อย่าลบของใหม่)
                if self.token == token { clear() }
                return nil
            }
            if http.statusCode == 200, let snap = try? JSONDecoder().decode(ShopSnap.self, from: data) {
                last = data
                return snap
            }
        }
        return last.flatMap { try? JSONDecoder().decode(ShopSnap.self, from: $0) }
    }
}

/// คำตอบของ GET /widget ฝั่งร้าน · board = เจ้าของและหน้าร้าน · jobs = คนส่ง · none = ยังไม่มีร้านที่เปิดใช้ได้
struct ShopSnap: Decodable {
    struct Job: Decodable, Identifiable { let id: String; let code: String; let out: Bool; let place: String; let m: Double? }
    let at: Int
    let kind: String
    var state: String?
    var wait: Int?
    var cooking: Int?
    var ready: Int?
    /// คนส่ง: กำลังส่งกี่จุด และงานทั้งหมด
    var out: Int?
    var total: Int?
    var jobs: [Job]?

    var isOpen: Bool { state == "open" }
    var stateText: String { isOpen ? "เปิดรับ" : state == "paused" ? "ปิดรับชั่วคราว" : "ปิดร้านอยู่" }

    var time: String {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_GB")
        f.timeZone = TimeZone(identifier: "Asia/Bangkok")
        f.dateFormat = "HH:mm"
        return f.string(from: Date(timeIntervalSince1970: TimeInterval(at)))
    }
}

extension ShopSnap.Job {
    var km: String? { m.map { String(format: "%.1f กม.", $0 / 1000) } }
}

/// วิดเจ็ตเดียวปรับตามบทบาท · แอปร้านใช้โหมดสว่างอย่างเดียว สีจึงคงที่
struct ShopWidgetView: View {
    static let ink = Color(red: 0x11 / 255, green: 0x11 / 255, blue: 0x11 / 255)
    static let muted = Color(red: 0x5A / 255, green: 0x5A / 255, blue: 0x5F / 255)
    static let green = Color(red: 0x16 / 255, green: 0xA3 / 255, blue: 0x4A / 255)
    static let red = Color(red: 0xDC / 255, green: 0x26 / 255, blue: 0x26 / 255)

    let snap: ShopSnap?
    let family: WidgetFamily

    static let board = URL(string: "kintaewnee-shop://widget/board")!
    static func isBoard(_ url: URL) -> Bool { url.scheme == "kintaewnee-shop" && url.host() == "widget" }
    static func job(_ id: String) -> URL { URL(string: "kintaewnee-shop://live/job?id=\(id)")! }

    /// มีออเดอร์รอ = ทั้งใบเป็นสีเข้ม (ขนาดเล็ก)
    static func dark(_ s: ShopSnap?, _ family: WidgetFamily) -> Bool { family == .systemSmall && s?.kind == "board" && s?.isOpen == true && (s?.wait ?? 0) > 0 }

    /// ขนาดเล็กของคนส่งเปิดงานแรกเลย
    var url: URL { snap?.kind == "jobs" && family != .systemMedium ? (snap?.jobs?.first.map { Self.job($0.id) } ?? Self.board) : Self.board }

    var body: some View {
        switch family {
        case .accessoryCircular: circle
        case .accessoryRectangular: rectangle
        case .systemMedium: medium.foregroundStyle(Self.ink)
        default: small.foregroundStyle(Self.dark(snap, family) ? Color.white : Self.ink)
        }
    }

    private func status(_ s: ShopSnap, dark: Bool = false) -> some View {
        HStack(spacing: 6) {
            Circle().fill(!s.isOpen ? Self.red : dark ? Color(red: 0x86 / 255, green: 0xEF / 255, blue: 0xAC / 255) : Self.green).frame(width: 10, height: 10)
            Text(s.stateText).font(.system(size: 13, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.75)
        }
    }

    private func updated(_ s: ShopSnap) -> some View {
        Text(s.time).font(.system(size: 12)).monospacedDigit().foregroundStyle(Self.muted).accessibilityLabel("อัปเดต \(s.time)")
    }

    private var ask: some View {
        VStack(alignment: .leading, spacing: 0) {
            Spacer(minLength: 0)
            Text(snap == nil ? "กินแถวนี้ ร้านค้า" : "ยังไม่มีร้าน").font(.system(size: 17, weight: .bold)).lineLimit(1).minimumScaleFactor(0.75)
            Text("เปิดแอปเพื่อเริ่มใช้").font(.system(size: 13)).foregroundStyle(Self.muted)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    }

    // MARK: เล็ก

    @ViewBuilder
    private var small: some View {
        if let s = snap, s.kind == "board" {
            let dark = Self.dark(s, family)
            VStack(alignment: .leading, spacing: 0) {
                HStack {
                    status(s, dark: dark)
                    Spacer(minLength: 4)
                    // ปิดรับอยู่: คำยาว ให้ที่กับสถานะ
                    if !dark, s.isOpen { updated(s) }
                }
                Spacer(minLength: 4)
                if s.isOpen || (s.wait ?? 0) > 0 {
                    Text("\(s.wait ?? 0)").font(.system(size: 54, weight: .bold)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.6)
                    Text("ออเดอร์รอรับ").font(.system(size: 15, weight: .semibold)).foregroundStyle(dark ? Color.white : Self.muted)
                } else {
                    Text("ยังไม่รับออเดอร์").font(.system(size: 17, weight: .bold)).lineLimit(1).minimumScaleFactor(0.75)
                    Text("แตะเพื่อเปิดแอป").font(.system(size: 13)).foregroundStyle(Self.muted)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            .accessibilityElement(children: .combine)
        } else if let s = snap, s.kind == "jobs" {
            VStack(alignment: .leading, spacing: 0) {
                HStack {
                    Text("งานส่ง").font(.system(size: 13, weight: .semibold)).foregroundStyle(Self.muted)
                    Spacer(minLength: 4)
                    updated(s)
                }
                Spacer(minLength: 4)
                Text("\(s.total ?? 0)").font(.system(size: 54, weight: .bold)).monospacedDigit()
                Text(s.jobs?.first?.place ?? "ยังไม่มีงาน").font(.system(size: 15, weight: .semibold)).lineLimit(1)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            .accessibilityElement(children: .combine)
        } else { ask }
    }

    // MARK: กลาง

    @ViewBuilder
    private var medium: some View {
        if let s = snap, s.kind == "board" {
            VStack(alignment: .leading, spacing: 0) {
                HStack { status(s); Spacer(); updated(s) }
                Spacer(minLength: 8)
                HStack(alignment: .bottom, spacing: 8) {
                    count(s.wait, "รอรับ", (s.wait ?? 0) > 0 ? JobColor.brand : Self.ink)
                    count(s.cooking, "กำลังทำ", Self.ink)
                    count(s.ready, "พร้อมแล้ว", Self.ink)
                }
            }
        } else if let s = snap, s.kind == "jobs" {
            VStack(alignment: .leading, spacing: 0) {
                HStack {
                    Text("งานส่งของฉัน").font(.system(size: 13, weight: .semibold)).foregroundStyle(Self.muted)
                    Spacer()
                    updated(s)
                }
                if let jobs = s.jobs, !jobs.isEmpty {
                    ForEach(jobs) { j in
                        Link(destination: Self.job(j.id)) {
                            HStack {
                                Text(j.place).font(.system(size: 17, weight: .bold)).lineLimit(1)
                                Spacer(minLength: 8)
                                if let km = j.km { Text(km).font(.system(size: 15, weight: .semibold)).monospacedDigit() }
                            }
                            .frame(maxWidth: .infinity, maxHeight: .infinity).contentShape(Rectangle())
                        }
                        .accessibilityElement(children: .combine)
                    }
                    Text((s.out ?? 0) > 0 ? "กำลังส่ง \(s.out ?? 0) จุด" : "รอออกไปส่ง \(s.total ?? 0) จุด").font(.system(size: 14, weight: .semibold)).foregroundStyle(JobColor.brand)
                } else {
                    Spacer(minLength: 0)
                    Text("ยังไม่มีงาน").font(.system(size: 18, weight: .bold))
                    Text("งานใหม่จะขึ้นที่นี่").font(.system(size: 14)).foregroundStyle(Self.muted)
                }
            }
        } else { ask }
    }

    private func count(_ n: Int?, _ label: String, _ color: Color) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("\(n ?? 0)").font(.system(size: 34, weight: .bold)).monospacedDigit().foregroundStyle(color)
            Text(label).font(.system(size: 13)).lineLimit(1).minimumScaleFactor(0.8)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
    }

    // MARK: หน้าจอล็อก (ระบบเติมสีเอง)

    private var number: Int { (snap?.kind == "jobs" ? snap?.total : snap?.wait) ?? 0 }

    private var circle: some View {
        ZStack {
            AccessoryWidgetBackground()
            VStack(spacing: -2) {
                Text("\(number)").font(.system(size: 26, weight: .bold)).monospacedDigit()
                Text(snap?.kind == "jobs" ? "งานส่ง" : "รอรับ").font(.system(size: 11, weight: .semibold))
            }
        }
        .accessibilityElement(children: .combine)
    }

    private var rectangle: some View {
        VStack(alignment: .leading, spacing: 0) {
            if let s = snap, s.kind == "jobs" {
                Text(s.jobs?.first?.place ?? "ยังไม่มีงานส่ง").font(.system(size: 16, weight: .bold))
                Text("งานทั้งหมด \(s.total ?? 0)").font(.system(size: 14))
            } else if let s = snap, s.kind == "board" {
                Text(s.isOpen || number > 0 ? "รอรับ \(number) ออเดอร์" : s.stateText).font(.system(size: 16, weight: .bold))
                Text("กำลังทำ \(s.cooking ?? 0) · \(s.time)").font(.system(size: 14))
            } else {
                Text("กินแถวนี้ ร้านค้า").font(.system(size: 16, weight: .bold))
                Text("เปิดแอปเพื่อเริ่มใช้").font(.system(size: 14))
            }
        }
        .lineLimit(1).minimumScaleFactor(0.8)
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
    }
}
