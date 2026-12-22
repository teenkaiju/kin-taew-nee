import SwiftUI
import UIKit

/// จับฉลาก: เขย่าปิ่นโต แล้วได้ร้านเดียวไปเลย (แคนวาส iOS หน้า Spin / SpinResult)
/// ตัวกรองตาม shared/spin.ts (เปิดอยู่ · งบต่อเมนู · วิธีรับ) · "ไม่เอาร้านนี้วันนี้" จำไว้ถึงเที่ยงคืนเวลาไทย
struct SpinView: View {
    static let budgets = [0, 4000, 5000, 8000]

    /// เปิดจากแถบล่าง (ไม่มีลูกศรกลับ)
    var tab = false

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.screen) private var screen
    var still: Bool { reduceMotion }
    @State var filterOpen = false
    @StateObject var loc = LocationProvider()
    @State var openOnly = true
    @State var budget = 0
    @State var method = "all"
    @State var shops: [ShopSummary] = []
    @State var menus: [SpinMenu] = []
    @State var skipToday = SkipToday.load()
    @State var winner: ShopSummary?
    @State var poolCount = 0
    @State var wobble = 0
    @State var shaking = false
    @State var loaded = false
    @State var visible = false
    @State var error: String?

    init(tab: Bool = false) { self.tab = tab }

    var body: some View {
        Group { if screen.wide { wide } else { phone } }
        .navigationTitle("จับฉลาก")
        .navigationBarTitleDisplayMode(.inline)
        .task { if !loaded { await load() } }
        .onReceive(NotificationCenter.default.publisher(for: Safety.blocksChanged)) { _ in Task { await load() } }
        .onAppear { visible = true; loc.requestIfAllowed() }
        .onDisappear { visible = false }
        .onReceive(NotificationCenter.default.publisher(for: .deviceDidShake)) { _ in shake() }
    }

    private var wide: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                if let w = winner {
                    result(w)
                } else {
                    picker
                }
            }
            .padding()
            .frame(maxWidth: 640)
            .frame(maxWidth: .infinity)
        }
        .background(Theme.bgSoft)
    }

    // MARK: - หน้าเลือก

    private var picker: some View {
        VStack(alignment: .leading, spacing: 16) {
            VStack(alignment: .leading, spacing: 4) {
                Text("จับฉลาก").font(.kTitle.bold()).foregroundStyle(Theme.ink)
                Text("เขย่าปิ่นโต แล้วได้ร้านเดียวไปเลย").font(.kCallout).foregroundStyle(Theme.muted)
            }
            filters
            ErrorBanner(message: error)
            Button { shake() } label: {
                VStack(spacing: 12) {
                    PintoDrawing()
                        .frame(width: 132, height: 165)
                        .phaseAnimator([0.0, -7, 7, -5, 5, 0], trigger: wobble) { content, deg in
                            content.rotationEffect(.degrees(reduceMotion ? 0 : deg), anchor: .top)
                        }
                    Text(loaded ? (pool.isEmpty ? "ไม่มีร้านที่ตรงเงื่อนไข" : "ในปิ่นโตมี \(pool.count) ร้านที่ตรงเงื่อนไข") : "กำลังโหลดร้าน…")
                        .font(.kSubheadline).foregroundStyle(Theme.muted)
                }
                .frame(maxWidth: .infinity)
                .padding(.vertical, 24)
                .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.radius, style: .continuous))
            }
            .buttonStyle(.plain)
            .disabled(pool.isEmpty)
            .accessibilityLabel("แตะปิ่นโตเพื่อสุ่มร้าน")

            if loaded && pool.isEmpty {
                VStack(spacing: 8) {
                    Text(skipToday.ids.isEmpty ? "ลองปิด \"เปิดอยู่เท่านั้น\" หรือเพิ่มงบ" : "ร้านที่ตรงเงื่อนไขถูกข้ามไว้วันนี้ทั้งหมด")
                        .font(.kSubheadline).foregroundStyle(Theme.muted)
                    if !skipToday.ids.isEmpty {
                        Button("ล้างร้านที่ข้ามไว้วันนี้") { skipToday.clear() }.tint(Theme.brand)
                    }
                }
                .frame(maxWidth: .infinity)
            } else {
                Label("เขย่าเครื่อง หรือแตะที่ปิ่นโต", systemImage: UIDevice.current.userInterfaceIdiom == .pad ? "ipad" : "iphone.radiowaves.left.and.right")
                    .font(.kSubheadline).foregroundStyle(Theme.muted)
                    .frame(maxWidth: .infinity)
                Button { shake() } label: { Label("เปิดปิ่นโตให้เลย", systemImage: "sparkles") }
                    .buttonStyle(PrimaryButtonStyle(orange: true))
                    .disabled(pool.isEmpty || shaking)
            }
        }
    }

    private var filters: some View {
        VStack(alignment: .leading, spacing: 10) {
            Toggle("เปิดอยู่เท่านั้น", isOn: $openOnly).tint(Theme.brand)
            ScrollView(.horizontal, showsIndicators: false) {
                HStack {
                    ForEach(Self.budgets, id: \.self) { b in
                        Chip(title: b == 0 ? "ไม่จำกัดงบ" : "≤ \(baht(b))", on: budget == b) { budget = b }
                    }
                }
            }
            ScrollView(.horizontal, showsIndicators: false) {
                HStack {
                    ForEach(["all", "pickup", "delivery", "dinein"], id: \.self) { m in
                        Chip(title: m == "all" ? "ทุกแบบ" : Labels.method(m), on: method == m) { method = m }
                    }
                }
            }
        }
        .card()
    }

    // MARK: - ผลที่ได้

    var filterText: String {
        [openOnly ? "เปิดอยู่" : "ทุกร้าน", budget == 0 ? "ไม่จำกัดงบ" : "≤ \(baht(budget))", method == "all" ? "ทุกแบบ" : Labels.method(method)]
            .joined(separator: " · ")
    }

    private func result(_ s: ShopSummary) -> some View {
        let shopMenus = menus.filter { $0.shopId == s.id && (budget == 0 || $0.price <= budget) }.sorted { $0.price < $1.price }
        let from = menus.filter { $0.shopId == s.id }.map(\.price).min()
        let info: [String?] = [s.cuisine, loc.distanceText(lat: s.lat, lng: s.lng), from.map { "เริ่ม \(baht($0))" }]
        return VStack(alignment: .leading, spacing: 14) {
            Text(filterText).font(.kFootnote).foregroundStyle(Theme.muted)
            VStack(spacing: 2) {
                Text("ได้ร้านนี้!").font(.kTitle2.bold()).foregroundStyle(Theme.ink)
                Text("สุ่มจาก \(poolCount) ร้านแถวนี้").font(.kSubheadline).foregroundStyle(Theme.muted)
            }
            .frame(maxWidth: .infinity)

            VStack(alignment: .leading, spacing: 10) {
                RemoteImage(path: s.imageUrl, placeholder: s.name, size: .full)
                    .frame(maxWidth: .infinity)
                    .frame(height: 150)
                    .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                HStack(alignment: .firstTextBaseline) {
                    Text(Self.clean(s.name)).font(.kTitle3).foregroundStyle(Theme.ink)
                    Spacer()
                    RatingLabel(rating: s.rating)
                }
                Text(info.compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " · "))
                    .font(.kFootnote).foregroundStyle(Theme.muted)
                HStack(spacing: 6) {
                    InfoChip(icon: "clock", text: s.isOpen ? "เปิดอยู่ · รอ ~\(s.waitMinutes) นาที" : "ปิดอยู่", tone: s.isOpen ? .ok : .neutral)
                    Text(["pickup", "delivery", "dinein"].filter { s.methods.has($0) }.map { Labels.method($0) }.joined(separator: " · "))
                        .font(.kCaption).foregroundStyle(Theme.muted)
                }
                if !shopMenus.isEmpty {
                    Divider()
                    Text(budget > 0 ? "เมนูในงบ" : "เมนูน่าลอง").font(.kSubheadline.weight(.semibold))
                    ForEach(shopMenus.prefix(3)) { m in
                        HStack {
                            Text(m.name).font(.kCallout).lineLimit(1)
                            Spacer()
                            Text(baht(m.price)).font(.kCallout.weight(.semibold))
                        }
                    }
                }
            }
            .card()

            NavigationLink(value: Route.shop(s.id)) { Text("ไปที่ร้านนี้").frame(maxWidth: .infinity) }
                .buttonStyle(PrimaryButtonStyle(orange: true))
            HStack {
                Button { again() } label: { Label("เขย่าใหม่", systemImage: "arrow.clockwise") }
                Spacer()
                Button("ไม่เอาร้านนี้วันนี้") {
                    skipToday.add(s.id)
                    again()
                }
            }
            .font(.kSubheadline)
            .tint(Theme.brand)
        }
        .transition(.move(edge: .bottom).combined(with: .opacity))
    }

    // MARK: - ตรรกะ

    static func clean(_ name: String) -> String { name.replacingOccurrences(of: " [ตัวอย่าง]", with: "") }

    /// ร้านในปิ่นโต (ตรงตัวกรอง ไม่รวมร้านที่ข้ามวันนี้)
    var pool: [ShopSummary] {
        let cheap: Set<String>? = budget > 0 ? Set(menus.filter { $0.price <= budget }.map(\.shopId)) : nil
        return shops.filter { s in
            !skipToday.ids.contains(s.id) && (!openOnly || s.isOpen) && (method == "all" || s.methods.has(method)) && (cheap?.contains(s.id) ?? true)
        }
    }

    /// เขย่า: ปิ่นโตสั่นแล้วเปิดได้ร้านเดียว (อยู่หน้าผลแล้วเขย่า = กลับไปเขย่าใหม่)
    func shake() {
        guard visible, !shaking else { return }
        // จอกว้าง: อยู่หน้าผลแล้วเขย่า = กลับไปหน้าเลือก · มือถือ: เขย่าต่อได้เลย
        if winner != nil, screen.wide { again(); return }
        let p = pool
        guard !p.isEmpty else { return }
        shaking = true
        UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        if !reduceMotion { Sounds.shared.play(.shake) }
        wobble += 1
        DispatchQueue.main.asyncAfter(deadline: .now() + (reduceMotion ? 0.1 : 0.7)) {
            poolCount = p.count
            withAnimation(reduceMotion ? .easeInOut(duration: 0.2) : .spring(response: 0.5, dampingFraction: 0.8)) {
                // เขย่าอีกที ไม่ให้ได้ร้านเดิมซ้ำทันที
                winner = (p.count > 1 ? p.filter { $0.id != winner?.id } : p).randomElement()
            }
            UINotificationFeedbackGenerator().notificationOccurred(.success)
            shaking = false
        }
    }

    private func again() {
        withAnimation(.easeInOut(duration: 0.25)) { winner = nil }
    }

    private func load() async {
        do {
            async let s: ShopsResponse = APIClient.shared.get("/shops")
            async let m: SpinMenuResponse = APIClient.shared.get("/spin/menu")
            shops = try await s.shops
            menus = try await m.items
            error = nil
        } catch {
            self.error = error.localizedDescription
        }
        loaded = true
    }
}

/// ร้านที่ไม่เอาวันนี้ (จำในเครื่อง ล้างเองเมื่อขึ้นวันใหม่ตามเวลาไทย)
struct SkipToday {
    private static let key = "ktn.spin.skip"
    private(set) var day: String
    private(set) var ids: Set<String>

    static func today() -> String {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.timeZone = TimeZone(identifier: "Asia/Bangkok")
        f.dateFormat = "yyyy-MM-dd"
        return f.string(from: Date())
    }

    static func load() -> SkipToday {
        let d = UserDefaults.standard.dictionary(forKey: key)
        let day = d?["day"] as? String ?? ""
        let ids = d?["ids"] as? [String] ?? []
        return day == today() ? SkipToday(day: day, ids: Set(ids)) : SkipToday(day: today(), ids: [])
    }

    mutating func add(_ id: String) {
        if day != Self.today() { day = Self.today(); ids = [] }
        ids.insert(id)
        save()
    }

    mutating func clear() {
        ids = []
        save()
    }

    private func save() { UserDefaults.standard.set(["day": day, "ids": Array(ids)], forKey: Self.key) }
}

/// ปิ่นโต 3 ชั้น (ภาพเดียวกับไอคอนแอปและแคนวาส · viewBox 160×200)
struct PintoDrawing: View {
    var body: some View {
        Canvas { ctx, size in
            let k = min(size.width / 160, size.height / 200)
            let dx = (size.width - 160 * k) / 2
            func r(_ x: Double, _ y: Double, _ w: Double, _ h: Double, _ rad: Double) -> Path {
                Path(roundedRect: CGRect(x: dx + x * k, y: y * k, width: w * k, height: h * k), cornerRadius: rad * k)
            }
            let handle = Color(hex: 0x7C2D12)
            let lid = Color(hex: 0x9A3412)
            let tier = Color(hex: 0xC2410C)
            var arc = Path()
            arc.move(to: CGPoint(x: dx + 19.5 * k, y: 50 * k))
            arc.addCurve(to: CGPoint(x: dx + 140.5 * k, y: 50 * k),
                         control1: CGPoint(x: dx + 19.5 * k, y: 4 * k),
                         control2: CGPoint(x: dx + 140.5 * k, y: 4 * k))
            ctx.stroke(arc, with: .color(handle), style: StrokeStyle(lineWidth: 7 * k, lineCap: .round))
            ctx.fill(r(16, 46, 7, 146, 3.5), with: .color(handle))
            ctx.fill(r(137, 46, 7, 146, 3.5), with: .color(handle))
            for y in [66.0, 108.0, 150.0] {
                ctx.fill(r(24, y, 112, 40, 9), with: .color(tier))
                ctx.fill(r(24, y, 112, 7, 3.5), with: .color(lid.opacity(0.55)))
                ctx.fill(r(34, y + 11, 7, 22, 3.5), with: .color(.white.opacity(0.28)))
                ctx.fill(Path(ellipseIn: CGRect(x: dx + 77 * k, y: (y + 19) * k, width: 6 * k, height: 6 * k)), with: .color(Color(hex: 0xFED7AA)))
            }
            ctx.fill(r(22, 44, 116, 20, 10), with: .color(lid))
            ctx.fill(r(70, 36, 20, 10, 5), with: .color(handle))
        }
        .accessibilityHidden(true)
    }
}

extension Notification.Name {
    static let deviceDidShake = Notification.Name("ktn.deviceDidShake")
}

/// ส่งสัญญาณเมื่อเขย่าเครื่อง (SwiftUI ไม่มีตัวจับเขย่าให้ตรงๆ)
extension UIWindow {
    open override func motionEnded(_ motion: UIEvent.EventSubtype, with event: UIEvent?) {
        if motion == .motionShake {
            NotificationCenter.default.post(name: .deviceDidShake, object: nil)
        }
        super.motionEnded(motion, with: event)
    }
}
