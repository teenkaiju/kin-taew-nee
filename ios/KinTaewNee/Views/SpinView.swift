import SwiftUI
import UIKit

/// สุ่มกินแบบการ์ดคว่ำ 3 ใบ: เขย่าเครื่องหรือแตะการ์ดเพื่อเปิด ไม่เห็นชื่อร้านก่อนเปิด
struct SpinView: View {
    enum Mode: String, CaseIterable { case shop = "สุ่มร้าน", menu = "สุ่มเมนู" }

    struct Slot: Identifiable, Equatable {
        let id: String
        let title: String
        let subtitle: String
        let shopId: String
        let imageUrl: String?
    }

    static let budgets = [0, 4000, 5000, 6000, 8000]
    static let cardCount = 3

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var mode: Mode = .shop
    @State private var openOnly = true
    @State private var budget = 0
    @State private var method = "all"
    @State private var shops: [ShopSummary] = []
    @State private var menus: [SpinMenu] = []
    @State private var skip: Set<String> = []
    @State private var slots: [Slot] = []
    @State private var flipped: Set<Int> = []
    @State private var picked: Int?
    @State private var shakeCount = 0
    @State private var loaded = false
    @State private var visible = false
    @State private var revealing = false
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

                if loaded && slots.isEmpty {
                    if skip.isEmpty {
                        ContentUnavailableView("ไม่มีตัวเลือกที่ตรงเงื่อนไข", systemImage: "fork.knife", description: Text("ลองปิด \"เปิดอยู่เท่านั้น\" หรือเพิ่มงบ"))
                    } else {
                        ContentUnavailableView {
                            Label("ข้ามครบทุกตัวเลือกแล้ว", systemImage: "rectangle.stack")
                        } description: {
                            Text("ล้างรายการที่ข้ามไว้เพื่อสุ่มใหม่")
                        } actions: {
                            Button("ล้างที่ข้ามไว้") {
                                skip = []
                                deal()
                            }
                            .tint(Theme.brand)
                        }
                    }
                } else {
                    hint
                    cards
                    if picked == nil {
                        Button { reveal(nil) } label: {
                            Label("เปิดการ์ดให้เลย", systemImage: "sparkles")
                        }
                        .buttonStyle(PrimaryButtonStyle(orange: true))
                        .disabled(slots.isEmpty)
                    }
                }

                if let i = picked, slots.indices.contains(i) { result(slots[i]) }
            }
            .padding()
        }
        .background(Theme.bgSoft)
        .navigationTitle("จับฉลาก")
        .navigationBarTitleDisplayMode(.inline)
        .task { if !loaded { await load() } }
        .onReceive(NotificationCenter.default.publisher(for: Safety.blocksChanged)) { _ in Task { await load() } }
        .onAppear { visible = true }
        .onDisappear { visible = false }
        .onReceive(NotificationCenter.default.publisher(for: .deviceDidShake)) { _ in shake() }
        .onChange(of: mode) { _, _ in
            skip = []
            deal()
        }
        .onChange(of: openOnly) { _, _ in deal() }
        .onChange(of: budget) { _, _ in deal() }
        .onChange(of: method) { _, _ in deal() }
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

    private var hint: some View {
        HStack(spacing: 8) {
            Image(systemName: "iphone.radiowaves.left.and.right")
                .foregroundStyle(Theme.brand)
            Text(picked == nil ? "เขย่าเครื่อง หรือแตะการ์ดใบไหนก็ได้" : "แตะใบอื่นเพื่อดูตัวเลือกเพิ่ม")
                .font(.kSubheadline)
                .foregroundStyle(Theme.muted)
        }
        .frame(maxWidth: .infinity)
    }

    private var cards: some View {
        HStack(spacing: 12) {
            ForEach(Array(slots.enumerated()), id: \.element.id) { i, s in
                FlipCard(slot: s, index: i, angle: flipped.contains(i) ? 180 : 0, reduceMotion: reduceMotion,
                         dimmed: picked != nil && picked != i && !flipped.contains(i))
                    .onTapGesture { reveal(i) }
                    .phaseAnimator([0.0, -5, 5, -3, 0], trigger: shakeCount) { content, deg in
                        content.rotationEffect(.degrees(reduceMotion ? 0 : deg))
                    }
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel(flipped.contains(i) ? "\(s.title) \(s.subtitle)" : "การ์ดใบที่ \(i + 1) คว่ำอยู่")
                    .accessibilityHint(flipped.contains(i) ? "" : "แตะสองครั้งเพื่อเปิด")
                    .accessibilityAddTraits(.isButton)
                    .accessibilityAction { reveal(i) }
            }
        }
        .frame(maxWidth: .infinity)
    }

    private func result(_ w: Slot) -> some View {
        VStack(spacing: 10) {
            Text("ได้แล้ว!").font(.kSubheadline).foregroundStyle(Theme.muted)
            Text(w.title).font(.kTitle2.bold()).multilineTextAlignment(.center).foregroundStyle(Theme.ink)
            if !w.subtitle.isEmpty { Text(w.subtitle).font(.kCallout).foregroundStyle(Theme.muted) }
            NavigationLink(value: Route.shop(w.shopId)) {
                Text("ไปที่ร้าน").frame(maxWidth: .infinity)
            }
            .buttonStyle(PrimaryButtonStyle(orange: true))
            HStack {
                Button("สับการ์ดใหม่") { deal() }
                Spacer()
                Button("ไม่เอาอันนี้") {
                    skip.insert(w.id)
                    deal()
                }
            }
            .font(.kSubheadline)
            .tint(Theme.brand)
        }
        .card()
        .transition(.move(edge: .bottom).combined(with: .opacity))
        .accessibilityElement(children: .contain)
    }

    // MARK: - ตรรกะ (ตัวกรองตาม shared/spin.ts)

    private func shopPasses(_ s: ShopSummary) -> Bool {
        (!openOnly || s.isOpen) && (method == "all" || s.methods.has(method))
    }

    private func candidates() -> [Slot] {
        switch mode {
        case .shop:
            let cheap = budget > 0 ? Set(menus.filter { $0.price <= budget }.map(\.shopId)) : nil
            return shops
                .filter { !skip.contains($0.id) && shopPasses($0) && (cheap?.contains($0.id) ?? true) }
                .map { Slot(id: $0.id, title: $0.name.replacingOccurrences(of: " [ตัวอย่าง]", with: ""),
                            subtitle: $0.cuisine ?? "", shopId: $0.id, imageUrl: $0.imageUrl) }
        case .menu:
            let ok = Set(shops.filter(shopPasses).map(\.id))
            return menus
                .filter { !skip.contains($0.id) && ok.contains($0.shopId) && (budget == 0 || $0.price <= budget) }
                .map { Slot(id: $0.id, title: $0.name,
                            subtitle: "\($0.shopName.replacingOccurrences(of: " [ตัวอย่าง]", with: "")) · \(baht($0.price))",
                            shopId: $0.shopId, imageUrl: $0.imageUrl) }
        }
    }

    /// แจกการ์ดใหม่ 3 ใบ (คว่ำทั้งหมด)
    private func deal() {
        withAnimation(.easeInOut(duration: 0.25)) {
            picked = nil
            flipped = []
            slots = Array(candidates().shuffled().prefix(Self.cardCount))
        }
    }

    /// เขย่า: การ์ดสั่นแล้วเปิดใบที่สุ่มได้
    private func shake() {
        guard visible, !revealing, !slots.isEmpty else { return }
        revealing = true
        if picked != nil { deal() }
        UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        shakeCount += 1
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) {
            revealing = false
            reveal(nil)
        }
    }

    /// เปิดการ์ด (nil = สุ่มเลือกใบที่ยังคว่ำ)
    private func reveal(_ index: Int?) {
        let closed = slots.indices.filter { !flipped.contains($0) }
        guard let i = index ?? closed.randomElement(), slots.indices.contains(i), !flipped.contains(i) else { return }
        withAnimation(reduceMotion ? .easeInOut(duration: 0.2) : .spring(response: 0.6, dampingFraction: 0.75)) {
            flipped.insert(i)
            picked = i
        }
        UINotificationFeedbackGenerator().notificationOccurred(.success)
    }

    private func load() async {
        do {
            async let s: ShopsResponse = APIClient.shared.get("/shops")
            async let m: SpinMenuResponse = APIClient.shared.get("/spin/menu")
            shops = try await s.shops
            menus = try await m.items
            error = nil
            deal()
        } catch {
            self.error = error.localizedDescription
        }
        loaded = true
    }
}

/// การ์ดหนึ่งใบ: มุม 0 = ด้านหลัง (คว่ำ), 180 = ด้านหน้า
struct FlipCard: View, Animatable {
    let slot: SpinView.Slot
    let index: Int
    var angle: Double
    let reduceMotion: Bool
    let dimmed: Bool
    @Environment(\.colorScheme) private var scheme

    var animatableData: Double {
        get { angle }
        set { angle = newValue }
    }

    var body: some View {
        ZStack {
            if angle < 90 { back } else { front.rotation3DEffect(.degrees(reduceMotion ? 0 : 180), axis: (0, 1, 0)) }
        }
        .aspectRatio(0.68, contentMode: .fit)
        .frame(maxWidth: .infinity)
        .rotation3DEffect(.degrees(reduceMotion ? 0 : angle), axis: (0, 1, 0), perspective: 0.5)
        .opacity(dimmed ? 0.55 : 1)
        .shadow(color: .black.opacity(scheme == .dark ? 0 : 0.12), radius: 10, x: 0, y: 6)
    }

    private var shape: RoundedRectangle { RoundedRectangle(cornerRadius: Theme.radius, style: .continuous) }

    private var back: some View {
        ZStack {
            shape.fill(LinearGradient(colors: [Theme.brand, Theme.brandDeep], startPoint: .topLeading, endPoint: .bottomTrailing))
            shape.inset(by: 6).stroke(.white.opacity(0.35), style: StrokeStyle(lineWidth: 1.5, dash: [5, 4]))
            VStack(spacing: 6) {
                Image(systemName: "questionmark")
                    .font(.system(size: 34, weight: .bold))
                Text("ใบที่ \(index + 1)").font(.kCaption)
            }
            .foregroundStyle(.white)
        }
    }

    private var front: some View {
        VStack(spacing: 0) {
            RemoteImage(path: slot.imageUrl)
                .frame(maxWidth: .infinity)
                .frame(height: 70)
                .clipped()
            VStack(spacing: 4) {
                Text(slot.title)
                    .font(.kCallout.bold())
                    .foregroundStyle(Theme.ink)
                    .multilineTextAlignment(.center)
                    .lineLimit(3)
                    .minimumScaleFactor(0.8)
                if !slot.subtitle.isEmpty {
                    Text(slot.subtitle)
                        .font(.kCaption2)
                        .foregroundStyle(Theme.muted)
                        .multilineTextAlignment(.center)
                        .lineLimit(2)
                }
            }
            .padding(8)
            .frame(maxHeight: .infinity)
        }
        .background(Theme.surface)
        .clipShape(shape)
        .overlay(shape.stroke(Theme.brand, lineWidth: 2))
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
