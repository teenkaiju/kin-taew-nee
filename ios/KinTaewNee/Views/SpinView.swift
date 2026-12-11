import SwiftUI

/// วงล้อสุ่มร้าน/สุ่มเมนู (เหมือนหน้า /spin บนเว็บ)
struct SpinView: View {
    enum Mode: String, CaseIterable { case shop = "สุ่มร้าน", menu = "สุ่มเมนู" }

    struct Slot: Identifiable, Equatable {
        let id: String
        let title: String
        let subtitle: String
        let shopId: String
    }

    static let budgets = [0, 4000, 5000, 6000, 8000]
    static let maxSlots = 8
    static let colors: [(Color, Color)] = [
        (Color(hex: 0xC2410C), .white), (Color(hex: 0xFBBF24), Color(hex: 0x1C1917)),
        (Color(hex: 0x9A3412), .white), (Color(hex: 0xFFF4ED), Color(hex: 0x9A3412)),
        (Color(hex: 0xEA580C), .white), (Color(hex: 0xFDE68A), Color(hex: 0x1C1917)),
        (Color(hex: 0x7C2D12), .white), (Color(hex: 0xFED7AA), Color(hex: 0x7C2D12)),
    ]

    @State private var mode: Mode = .shop
    @State private var openOnly = true
    @State private var budget = 0
    @State private var method = "all"
    @State private var shops: [ShopSummary] = []
    @State private var menus: [SpinMenu] = []
    @State private var skip: Set<String> = []
    @State private var slots: [Slot] = []
    @State private var rotation: Double = 0
    @State private var spinning = false
    @State private var winner: Slot?
    @State private var error: String?

    var body: some View {
        ScrollView {
            VStack(spacing: 16) {
                Picker("โหมด", selection: $mode) {
                    ForEach(Mode.allCases, id: \.self) { Text($0.rawValue).tag($0) }
                }
                .pickerStyle(.segmented)

                filters

                ErrorBanner(message: error)

                if slots.isEmpty {
                    ContentUnavailableView("ไม่มีตัวเลือกที่ตรงเงื่อนไข", systemImage: "fork.knife", description: Text("ลองปิด \"เปิดอยู่เท่านั้น\" หรือเพิ่มงบ"))
                } else {
                    wheel
                    Button(spinning ? "กำลังหมุน…" : "หมุนเลย") { spin() }
                        .buttonStyle(PrimaryButtonStyle())
                        .disabled(spinning)
                }

                if let w = winner, !spinning { result(w) }
            }
            .padding()
        }
        .background(Theme.bgSoft)
        .navigationTitle("วงล้อสุ่มกิน")
        .navigationBarTitleDisplayMode(.inline)
        .task { await load() }
        .onChange(of: mode) { _, _ in reset() }
        .onChange(of: openOnly) { _, _ in reset() }
        .onChange(of: budget) { _, _ in reset() }
        .onChange(of: method) { _, _ in reset() }
    }

    private var filters: some View {
        VStack(alignment: .leading, spacing: 10) {
            Toggle("เปิดอยู่เท่านั้น", isOn: $openOnly)
            ScrollView(.horizontal, showsIndicators: false) {
                HStack {
                    ForEach(Self.budgets, id: \.self) { b in
                        Chip(title: b == 0 ? "ไม่จำกัดงบ" : "ไม่เกิน \(baht(b))", on: budget == b) { budget = b }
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

    private var wheel: some View {
        let count = slots.count
        let slice = 360.0 / Double(count)
        return ZStack {
            ZStack {
                ForEach(Array(slots.enumerated()), id: \.offset) { i, s in
                    let c = Self.colors[i % Self.colors.count]
                    WedgeShape(start: Double(i) * slice, end: Double(i + 1) * slice)
                        .fill(c.0)
                    Text(s.title)
                        .font(.kCaption.bold())
                        .foregroundStyle(c.1)
                        .lineLimit(1)
                        .frame(width: 100, alignment: .trailing)
                        .offset(x: 62)
                        .rotationEffect(.degrees(Double(i) * slice + slice / 2 - 90))
                }
                Circle().stroke(Color.white, lineWidth: 4)
                Circle().fill(Color.white).frame(width: 46).shadow(radius: 2)
                Image("Logo").resizable().scaledToFit().frame(width: 34)
            }
            .rotationEffect(.degrees(rotation))
            // ตัวชี้ด้านบน
            Image(systemName: "arrowtriangle.down.fill")
                .font(.system(size: 30))
                .foregroundStyle(Theme.heroBg)
                .offset(y: -150)
        }
        .frame(width: 290, height: 310)
        .accessibilityElement()
        .accessibilityLabel("วงล้อ \(count) ช่อง")
    }

    private func result(_ w: Slot) -> some View {
        VStack(spacing: 10) {
            Text("ได้แล้ว!").font(.kSubheadline).foregroundStyle(Theme.muted)
            Text(w.title).font(.kTitle2.bold()).multilineTextAlignment(.center)
            if !w.subtitle.isEmpty { Text(w.subtitle).foregroundStyle(Theme.muted) }
            NavigationLink(value: Route.shop(w.shopId)) {
                Text("ไปที่ร้าน").frame(maxWidth: .infinity)
            }
            .buttonStyle(PrimaryButtonStyle())
            HStack {
                Button("หมุนอีกครั้ง") { spin() }
                Spacer()
                Button("ไม่เอาอันนี้") {
                    skip.insert(w.id)
                    reset()
                }
            }
            .font(.kSubheadline)
        }
        .card()
        .accessibilityElement(children: .contain)
    }

    // MARK: - ตรรกะ (ตาม shared/spin.ts)

    private func shopPasses(_ s: ShopSummary) -> Bool {
        (!openOnly || s.isOpen) && (method == "all" || s.methods.has(method))
    }

    private func candidates() -> [Slot] {
        switch mode {
        case .shop:
            let cheap = budget > 0 ? Set(menus.filter { $0.price <= budget }.map(\.shopId)) : nil
            return shops
                .filter { !skip.contains($0.id) && shopPasses($0) && (cheap?.contains($0.id) ?? true) }
                .map { Slot(id: $0.id, title: $0.name, subtitle: $0.cuisine ?? "", shopId: $0.id) }
        case .menu:
            let ok = Set(shops.filter(shopPasses).map(\.id))
            return menus
                .filter { !skip.contains($0.id) && ok.contains($0.shopId) && (budget == 0 || $0.price <= budget) }
                .map { Slot(id: $0.id, title: $0.name, subtitle: "\($0.shopName) · \(baht($0.price))", shopId: $0.shopId) }
        }
    }

    private func reset() {
        winner = nil
        slots = Array(candidates().shuffled().prefix(Self.maxSlots))
    }

    private func spin() {
        guard !slots.isEmpty, !spinning else { return }
        winner = nil
        let index = Int.random(in: 0..<slots.count)
        let slice = 360.0 / Double(slots.count)
        let jitter = Double.random(in: -1...1) * slice * 0.35
        // ตัวชี้อยู่ด้านบน (0°): หมุนให้กลางช่องที่ชนะมาอยู่ใต้ตัวชี้
        let want = ((-(Double(index) + 0.5) * slice + jitter).truncatingRemainder(dividingBy: 360) + 360).truncatingRemainder(dividingBy: 360)
        let now = (rotation.truncatingRemainder(dividingBy: 360) + 360).truncatingRemainder(dividingBy: 360)
        var delta = want - now
        if delta < 0 { delta += 360 }
        spinning = true
        withAnimation(.timingCurve(0.12, 0.8, 0.2, 1, duration: 4.2)) {
            rotation += 5 * 360 + delta
        }
        let picked = slots[index]
        DispatchQueue.main.asyncAfter(deadline: .now() + 4.3) {
            spinning = false
            winner = picked
            UINotificationFeedbackGenerator().notificationOccurred(.success)
        }
    }

    private func load() async {
        do {
            async let s: ShopsResponse = APIClient.shared.get("/shops")
            async let m: SpinMenuResponse = APIClient.shared.get("/spin/menu")
            shops = try await s.shops
            menus = try await m.items
            error = nil
            reset()
        } catch {
            self.error = error.localizedDescription
        }
    }
}

/// ชิ้นวงล้อ: มุม 0° = 12 นาฬิกา เรียงตามเข็มนาฬิกา
struct WedgeShape: Shape {
    let start: Double
    let end: Double
    func path(in rect: CGRect) -> Path {
        let c = CGPoint(x: rect.midX, y: rect.midY)
        let r = min(rect.width, rect.height) / 2
        var p = Path()
        p.move(to: c)
        p.addArc(center: c, radius: r, startAngle: .degrees(start - 90), endAngle: .degrees(end - 90), clockwise: false)
        p.closeSubpath()
        return p
    }
}
