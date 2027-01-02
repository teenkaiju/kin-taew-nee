import SwiftUI
import UIKit

// ชิ้นส่วนของหน้ามือถือชุดใหม่ (แบบ M-* 22 ธ.ค.) · ใช้เมื่อหน้าต่างแคบกว่า 700 เท่านั้น จอกว้างมีหน้าตาของตัวเอง (Wide.swift)
// ระยะและขนาดตามแบบ 390 × 844 หน่วย px = pt · สีใช้ชุดใน Theme จึงได้โหมดมืดด้วย

// MARK: - ปิ่นโตลายเส้น (ทรงโลโก้)

/// ปิ่นโต 3 ชั้น บอกความคืบหน้าของออเดอร์ เติมจากชั้นล่าง · viewBox 138 119 236 302
struct Pinto: View {
    enum Tier { case empty, fill, done }
    /// บนลงล่าง
    var tiers: [Tier] = [.fill, .fill, .fill]
    var ink: Color = Theme.ink
    var fill: Color = Theme.brand
    var done: Color? = nil
    var empty: Color = Color(light: 0xD4D4D8, dark: 0x48484A)
    let height: CGFloat

    var body: some View {
        Canvas { ctx, size in
            let k = size.height / 302
            ctx.scaleBy(x: k, y: k)
            ctx.translateBy(x: -138, y: -119)
            var handle = Path()
            handle.move(to: CGPoint(x: 220, y: 200))
            handle.addLine(to: CGPoint(x: 220, y: 166))
            handle.addArc(center: CGPoint(x: 256, y: 166), radius: 36, startAngle: .degrees(180), endAngle: .degrees(0), clockwise: false)
            handle.addLine(to: CGPoint(x: 292, y: 200))
            ctx.stroke(handle, with: .color(ink), lineWidth: 22)
            var frame = Path()
            frame.move(to: CGPoint(x: 149, y: 399))
            frame.addLine(to: CGPoint(x: 149, y: 215))
            frame.addQuadCurve(to: CGPoint(x: 166, y: 198), control: CGPoint(x: 149, y: 198))
            frame.addLine(to: CGPoint(x: 346, y: 198))
            frame.addQuadCurve(to: CGPoint(x: 363, y: 215), control: CGPoint(x: 363, y: 198))
            frame.addLine(to: CGPoint(x: 363, y: 399))
            ctx.stroke(frame, with: .color(ink), style: StrokeStyle(lineWidth: 22, lineCap: .round))
            for (y, t) in zip([226.0, 291, 356], tiers) {
                if t == .empty {
                    ctx.stroke(Path(roundedRect: CGRect(x: 175, y: y + 3, width: 162, height: 48), cornerRadius: 10), with: .color(empty), lineWidth: 6)
                } else {
                    ctx.fill(Path(roundedRect: CGRect(x: 172, y: y, width: 168, height: 54), cornerRadius: 12), with: .color(t == .done ? (done ?? ink) : fill))
                }
            }
        }
        .frame(width: height * 236 / 302, height: height)
        .accessibilityHidden(true)
    }

    /// ชั้นที่เติมแล้วตามสถานะออเดอร์
    static func tiers(_ status: String) -> [Tier] {
        switch status {
        case "slip_review": [.empty, .empty, .fill]
        case "preparing": [.empty, .fill, .done]
        case "delivering": [.fill, .done, .done]
        case "ready", "delivered", "served", "completed": [.fill, .fill, .fill]
        default: [.empty, .empty, .empty]
        }
    }
}

// MARK: - รูปร้าน

/// รูปร้านที่รู้แล้วจากรายการร้านหน้าแรก (/shops) · รายการออเดอร์และแชทไม่ส่งรูปมา
enum ShopImages {
    /// จำแยกไว้ต่างหาก: เข้าหรือออกจากระบบแล้วคำตอบเก่าถูกลืม แต่หน้าแรกไม่ได้โหลดใหม่ รูปร้านในหน้าอื่นจะหายไป
    private static var known: [String: ShopSummary] = [:]
    static func remember(_ shops: [ShopSummary]) { for s in shops { known[s.id] = s } }

    static func shop(_ shopId: String?) -> ShopSummary? {
        guard let shopId else { return nil }
        return known[shopId] ?? APIClient.shared.last("/shops", as: ShopsResponse.self)?.shops.first { $0.id == shopId }
    }

    static func path(_ shopId: String?) -> String? {
        shop(shopId)?.imageUrl
    }
}

/// รูปสี่เหลี่ยมมุมมน (หรือวงกลม) · ไม่มีรูป = ปิ่นโตบนพื้นส้มอ่อน
struct Thumb: View {
    let path: String?
    let size: CGFloat
    var radius: CGFloat = 13
    var body: some View {
        Group {
            if let path, !path.isEmpty {
                RemoteImage(path: path)
            } else {
                ZStack {
                    Theme.brandTint
                    Pinto(ink: Theme.brand, height: size * 0.6)
                }
            }
        }
        .frame(width: size, height: size)
        .clipShape(RoundedRectangle(cornerRadius: radius, style: .continuous))
        .accessibilityHidden(true)
    }
}

// MARK: - ปุ่ม

/// กดแล้วหดนิดเดียว (.97)
struct PressDown: ButtonStyle {
    @Environment(\.accessibilityReduceMotion) private var still
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed && !still ? 0.97 : 1)
            .opacity(configuration.isPressed && still ? 0.8 : 1)
            .animation(Motion.out(configuration.isPressed ? 0.08 : 0.15), value: configuration.isPressed)
    }
}

/// แถวในกลุ่ม: กดแล้วพื้นเข้มขึ้น
struct RowPress: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .contentShape(Rectangle())
            .background { if configuration.isPressed { Theme.fill.padding(.horizontal, -16) } }
    }
}

/// ปุ่มแคปซูลของหน้ามือถือ · brand = ส้ม · ink = ดำ · line = ขาวมีขอบ · soft = เทาอ่อน
struct PillButton: ButtonStyle {
    enum Kind { case brand, ink, line, soft }
    var kind: Kind = .brand
    var height: CGFloat = 54
    var size: CGFloat = 17
    var full = true
    var pad: CGFloat = 16
    @Environment(\.isEnabled) private var enabled
    @Environment(\.accessibilityReduceMotion) private var still

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.noto(size, .headline, .semibold))
            .lineLimit(1).minimumScaleFactor(0.8)
            .padding(.horizontal, pad)
            .frame(maxWidth: full ? .infinity : nil, minHeight: height)
            .foregroundStyle(kind == .brand ? .white : kind == .ink ? Theme.onInk : Theme.ink)
            .background(back, in: Capsule())
            .overlay { if kind == .line { Capsule().strokeBorder(Theme.line) } }
            .contentShape(Capsule())
            .opacity(enabled ? (configuration.isPressed && still ? 0.8 : 1) : 0.45)
            .scaleEffect(configuration.isPressed && !still ? 0.97 : 1)
            .animation(Motion.out(configuration.isPressed ? 0.08 : 0.15), value: configuration.isPressed)
            .sensoryFeedback(.impact(weight: .light), trigger: configuration.isPressed) { _, on in on }
    }

    private var back: Color {
        switch kind {
        case .brand: Theme.brand
        case .ink: Theme.ink
        case .line: Theme.surface
        case .soft: Theme.fill
        }
    }
}

/// ปุ่มกลมไอคอนเดียว
struct RoundIcon: View {
    let name: String
    var size: CGFloat = 44
    var glyph: CGFloat = 19
    var fill: Color = Theme.surface
    var tint: Color = Theme.ink
    var body: some View {
        Image(systemName: name)
            .font(.system(size: glyph, weight: .medium))
            .foregroundStyle(tint)
            .frame(width: size, height: size)
            .background(fill, in: Circle())
            .contentShape(Circle())
    }
}

/// ปุ่ม − จำนวน +
struct QtyPill: View {
    let qty: Int
    var name = ""
    var width: CGFloat = 42
    var height: CGFloat = 42
    let onMinus: () -> Void
    let onPlus: () -> Void
    var body: some View {
        HStack(spacing: 0) {
            Button(action: onMinus) { icon("minus") }.accessibilityLabel("ลด \(name)")
            Text("\(qty)").font(.noto(16, .headline, .bold)).monospacedDigit().foregroundStyle(Theme.ink).frame(minWidth: 24)
                .accessibilityLabel("จำนวน \(qty)")
            Button(action: onPlus) { icon("plus") }.accessibilityLabel("เพิ่มจำนวน \(name)")
        }
        .buttonStyle(PressDown())
        .background(Theme.fill, in: Capsule())
        .sensoryFeedback(.selection, trigger: qty)
    }

    private func icon(_ n: String) -> some View {
        Image(systemName: n).font(.system(size: 15, weight: .semibold)).foregroundStyle(Theme.ink).frame(width: width, height: height).contentShape(Rectangle())
    }
}

/// สวิตช์: ปุ่มกลมเด้งเข้าที่ 350ms พื้นเปลี่ยนสี 200ms
struct SpringSwitch: ToggleStyle {
    @Environment(\.accessibilityReduceMotion) private var still
    func makeBody(configuration: Configuration) -> some View {
        Button { configuration.isOn.toggle() } label: {
            HStack(spacing: 12) {
                configuration.label.frame(maxWidth: .infinity, alignment: .leading)
                Capsule().fill(configuration.isOn ? Theme.brand : Color(light: 0x8E8E93, dark: 0x48484A))
                    .animation(.easeOut(duration: 0.2), value: configuration.isOn)
                    .frame(width: 52, height: 32)
                    .overlay(alignment: .leading) {
                        Circle().fill(.white).shadow(color: .black.opacity(0.25), radius: 1.5, y: 1)
                            .frame(width: 26, height: 26)
                            .offset(x: configuration.isOn ? 23 : 3)
                            .animation(still ? nil : Motion.spring, value: configuration.isOn)
                    }
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .sensoryFeedback(.selection, trigger: configuration.isOn)
        .accessibilityRepresentation { Toggle(isOn: configuration.$isOn) { configuration.label } }
    }
}

// MARK: - แถบเลือก

/// แถบเลือกแบ่งช่อง: แผ่นขาวเลื่อนไปหาช่องที่แตะ 240ms
struct Segments<ID: Hashable>: View {
    let items: [(id: ID, title: String)]
    @Binding var selection: ID
    var height: CGFloat = 40
    @Namespace private var space
    @Environment(\.accessibilityReduceMotion) private var still

    var body: some View {
        HStack(spacing: 0) {
            ForEach(items, id: \.id) { i in
                let on = i.id == selection
                Button { withAnimation(still ? nil : Motion.slide) { selection = i.id } } label: {
                    Text(i.title)
                        .font(.noto(15, .callout, .semibold))
                        .foregroundStyle(on ? Theme.ink : Theme.muted)
                        .lineLimit(1).minimumScaleFactor(0.8)
                        .frame(maxWidth: .infinity, minHeight: height)
                        .background {
                            if on {
                                RoundedRectangle(cornerRadius: 10, style: .continuous)
                                    .fill(Color(light: 0xFFFFFF, dark: 0x48484A))
                                    .shadow(color: .black.opacity(0.12), radius: 1.5, y: 1)
                                    .matchedGeometryEffect(id: "mark", in: space)
                            }
                        }
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(on ? .isSelected : [])
            }
        }
        .padding(3)
        .background(Color(light: 0xEAEAED, dark: 0x1C1C1E), in: RoundedRectangle(cornerRadius: 13, style: .continuous))
        .sensoryFeedback(.selection, trigger: selection)
    }
}

// MARK: - โครงหน้า

/// ชื่อหน้าใหญ่ของแท็บ (28 ตัวหนา) + ปุ่มขวา
struct BigTitle<Trailing: View>: View {
    let text: String
    @ViewBuilder var trailing: () -> Trailing
    var body: some View {
        HStack(spacing: 8) {
            Text(text).font(.noto(28, .largeTitle, .bold)).foregroundStyle(Theme.ink).accessibilityAddTraits(.isHeader)
            Spacer(minLength: 0)
            trailing()
        }
        .frame(minHeight: 48)
    }
}

extension BigTitle where Trailing == EmptyView {
    init(text: String) { self.init(text: text) { EmptyView() } }
}

/// กลุ่มแถวพื้นขาวมุมมน 18
struct RowGroup<Content: View>: View {
    @ViewBuilder let content: () -> Content
    var body: some View {
        VStack(spacing: 0) { content() }
            .padding(.horizontal, 16).padding(.vertical, 2)
            .frame(maxWidth: .infinity)
            .background(Theme.surface, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
            .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
    }
}

/// เส้นคั่นแถว
struct RowLine: View {
    var body: some View { Rectangle().fill(Color(light: 0xECECEE, dark: 0x2C2C2E)).frame(height: 1) }
}

/// แถว: ไอคอน ชื่อ คำรอง ของทางขวา
struct InfoRow<Trailing: View>: View {
    var icon: String? = nil
    let title: String
    var sub: String? = nil
    var tint: Color = Theme.ink
    @ViewBuilder var trailing: () -> Trailing
    var body: some View {
        HStack(spacing: 12) {
            if let icon { Image(systemName: icon).font(.system(size: 19)).foregroundStyle(tint).frame(width: 24) }
            VStack(alignment: .leading, spacing: 0) {
                Text(title).font(.noto(16, .body, .medium)).foregroundStyle(tint)
                if let sub, !sub.isEmpty { Text(sub).font(.kFootnote).foregroundStyle(Theme.muted).lineLimit(2) }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            trailing()
        }
        .padding(.vertical, 7)
        .frame(minHeight: 54)
        .contentShape(Rectangle())
    }
}

/// ของทางขวาของแถวที่เปิดหน้าต่อ: ค่า (ถ้ามี) + ลูกศร
struct RowNext: View {
    var value: String? = nil
    var body: some View {
        HStack(spacing: 6) {
            if let value { Text(value).font(.kCallout).foregroundStyle(Theme.muted).lineLimit(1) }
            Image(systemName: "chevron.right").font(.system(size: 13, weight: .semibold)).foregroundStyle(Color(light: 0xA1A1A6, dark: 0x6E6E73))
        }
    }
}

/// ป้ายหัวกลุ่ม
struct GroupLabel: View {
    let text: String
    var body: some View {
        Text(text).font(.noto(14, .subheadline, .semibold)).foregroundStyle(Theme.muted)
            .padding(.horizontal, 4).padding(.top, 4).padding(.bottom, -6)
            .frame(maxWidth: .infinity, alignment: .leading)
            .accessibilityAddTraits(.isHeader)
    }
}

/// ป้ายสีเล็ก (จ่ายแล้ว · หมด · ใช้ได้ 2)
struct StatePill: View {
    enum Tone { case ok, warn, bad, brand, gray }
    let text: String
    var tone: Tone = .ok
    var body: some View {
        Text(text).font(.noto(13, .footnote, .semibold)).lineLimit(1)
            .padding(.horizontal, 9).frame(minHeight: 24)
            .foregroundStyle(tone == .ok ? Theme.ok : tone == .warn ? Theme.warn : tone == .bad ? Theme.bad : tone == .brand ? Theme.brandDark : Theme.muted)
            .background(tone == .ok ? Theme.okBg : tone == .warn ? Theme.warnBg : tone == .bad ? Theme.badBg : tone == .brand ? Theme.brandTint : Theme.fill, in: Capsule())
            .fixedSize()
    }
}

/// แถบล่างของหน้าที่มีปุ่มหลัก: พื้นขาว เส้นบน
struct Footer<Content: View>: View {
    @ViewBuilder let content: () -> Content
    var body: some View {
        VStack(spacing: 10) { content() }
            .padding(.horizontal, 16).padding(.top, 12).padding(.bottom, 6)
            .frame(maxWidth: .infinity)
            .overlay(alignment: .top) { RowLine() }
            .background { Theme.surface.ignoresSafeArea(edges: .bottom) }
    }
}

/// หน้าว่าง: ปิ่นโตเปล่า หัวข้อ คำอธิบาย ปุ่ม
struct EmptyPinto<Action: View>: View {
    let title: String
    var text = ""
    @ViewBuilder var action: () -> Action
    var body: some View {
        VStack(spacing: 14) {
            Pinto(tiers: [.empty, .empty, .empty], ink: Color(light: 0xA1A1A6, dark: 0x6E6E73), height: 180)
            Text(title).font(.kTitle2).foregroundStyle(Theme.ink)
            if !text.isEmpty { Text(text).font(.kCallout).foregroundStyle(Theme.muted) }
            action()
        }
        .multilineTextAlignment(.center)
        .padding(.horizontal, 40)
        .frame(maxWidth: .infinity)
        .padding(.vertical, 60)
    }
}

extension EmptyPinto where Action == EmptyView {
    init(title: String, text: String = "") { self.init(title: title, text: text) { EmptyView() } }
}

extension View {
    /// แถบบนของหน้าที่เปิดซ้อน: ชื่อกลาง คำรองใต้ชื่อ ลูกศรกลับไม่มีคำ
    func phoneBar(_ title: String, sub: String? = nil) -> some View {
        navigationTitle(title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbarRole(.editor)
            .toolbar {
                ToolbarItem(placement: .principal) {
                    VStack(spacing: 0) {
                        Text(title).font(.noto(17, .headline, .semibold)).foregroundStyle(Theme.ink).lineLimit(1)
                        if let sub, !sub.isEmpty { Text(sub).font(.kCaption).monospacedDigit().foregroundStyle(Theme.muted).lineLimit(1) }
                    }
                    .accessibilityElement(children: .combine)
                    .accessibilityAddTraits(.isHeader)
                }
            }
            .toolbarBackground(Theme.bgSoft, for: .navigationBar)
    }

    /// แผ่นเลื่อนขึ้นสูงเท่าเนื้อหา มุมมน 26 มีขีดจับ
    func fitSheet(background: Color = Theme.surface) -> some View { modifier(FitSheet(background: background)) }

    /// ข้อความสั้นลอยล่างจอ 1.8 วิ แล้วหายเอง
    func toast(_ text: Binding<String?>) -> some View { modifier(ToastLayer(text: text)) }
}

private struct FitSheet: ViewModifier {
    let background: Color
    @State private var height: CGFloat = 420
    func body(content: Content) -> some View {
        ScrollView {
            content.onGeometryChange(for: CGFloat.self) { $0.size.height } action: { height = $0 }
        }
        .scrollBounceBehavior(.basedOnSize)
        .presentationDetents([.height(height)])
        .presentationDragIndicator(.visible)
        .presentationCornerRadius(26)
        .presentationBackground(background)
    }
}

private struct ToastLayer: ViewModifier {
    @Binding var text: String?
    @Environment(\.accessibilityReduceMotion) private var still
    func body(content: Content) -> some View {
        content.overlay(alignment: .bottom) {
            if let text {
                HStack(spacing: 8) {
                    Image(systemName: "checkmark").font(.system(size: 14, weight: .heavy)).foregroundStyle(Color(hex: 0x86EFAC))
                    Text(text).font(.noto(15, .callout, .semibold)).foregroundStyle(.white)
                }
                .padding(.horizontal, 18).padding(.vertical, 11)
                .background(Theme.heroBg, in: Capsule())
                .shadow(color: .black.opacity(0.2), radius: 10, y: 6)
                .padding(.horizontal, 24).padding(.bottom, 20)
                .transition(still ? .opacity : .move(edge: .bottom).combined(with: .opacity))
                .accessibilityAddTraits(.isStaticText)
            }
        }
        .animation(Motion.slide, value: text)
        .task(id: text) {
            guard text != nil else { return }
            try? await Task.sleep(nanoseconds: 1_800_000_000)
            if !Task.isCancelled { text = nil }
        }
    }
}

// MARK: - ดึงลงเพื่อโหลดใหม่: ปิ่นโตเขย่าแทนวงหมุน

/// วางเป็นชิ้นแรกในเนื้อหาของ ScrollView ที่ใช้ .refreshable · ใช้ท่าดึงของระบบ แค่ซ่อนวงหมุนแล้ววาดปิ่นโตแทน
/// ทำงานเฉพาะตอนดึงเลยขอบบน ไม่ยุ่งกับการเลื่อนปกติ
struct PintoPull: UIViewRepresentable {
    func makeUIView(context: Context) -> PullView { PullView() }
    func updateUIView(_ v: PullView, context: Context) {}
    func sizeThatFits(_ p: ProposedViewSize, uiView: PullView, context: Context) -> CGSize? { CGSize(width: p.width ?? 0, height: 0) }

    /// โหลดเร็วแค่ไหนก็ให้เห็นปิ่นโตเขย่าจบรอบ
    static func hold(_ work: () async -> Void) async {
        let start = Date()
        await work()
        let left = 0.9 - Date().timeIntervalSince(start)
        if left > 0 { try? await Task.sleep(nanoseconds: UInt64(left * 1e9)) }
    }

    final class PullView: UIView {
        private let art = UIImageView()
        private weak var scroll: UIScrollView?
        private var watch: NSKeyValueObservation?
        private var shaking = false

        init() {
            super.init(frame: .zero)
            isUserInteractionEnabled = false
            isAccessibilityElement = false
            art.alpha = 0
            art.contentMode = .scaleAspectFit
            art.bounds = CGRect(x: 0, y: 0, width: 38 * 236 / 302, height: 38)
            art.layer.anchorPoint = CGPoint(x: 0.5, y: 0)
            addSubview(art)
            registerForTraitChanges([UITraitUserInterfaceStyle.self]) { (v: PullView, _: UITraitCollection) in v.draw() }
        }

        required init?(coder: NSCoder) { nil }

        override func didMoveToWindow() {
            super.didMoveToWindow()
            guard window != nil else { return }
            var v = superview
            while let u = v, !(u is UIScrollView) { v = u.superview }
            guard let s = v as? UIScrollView, s !== scroll else { return }
            scroll = s
            draw()
            watch = s.observe(\.contentOffset) { [weak self] s, _ in
                // ปกติไม่ทำอะไรเลย: เฉพาะตอนเลยขอบบน หรือปิ่นโตยังโชว์อยู่
                MainActor.assumeIsolated { self?.moved(s) }
            }
        }

        private func moved(_ s: UIScrollView) {
            let busy = s.refreshControl?.isRefreshing == true
            if !busy { rest = s.adjustedContentInset.top }
            // ระยะที่ดึงเลยขอบบน (ระหว่างโหลดระบบค้างไว้ราว 60)
            let pull = -(s.contentOffset.y + rest)
            guard pull > 1 || art.alpha > 0 else { return }
            s.refreshControl?.tintColor = .clear
            // ท่าเดียวกับแอปร้าน: เต็มทีละชั้นและขยายตามแรงดึง อยู่กับที่ใต้ขอบบน แล้วเขย่าตอนโหลด
            let tier = busy ? 3 : max(0, min(3, Int(pull / 26)))
            if tier != shown { shown = tier; art.image = arts.indices.contains(tier) ? arts[tier] : nil }
            art.alpha = busy ? 1 : pull > 6 ? min(1, pull / 60) : 0
            art.center = CGPoint(x: bounds.midX, y: s.convert(CGPoint(x: 0, y: s.contentOffset.y + rest + 10), to: self).y)
            let k = busy ? 1 : min(1, 0.6 + max(0, pull) / 150)
            art.transform = CGAffineTransform(scaleX: k, y: k)
            if busy != shaking { if busy { shake() } else { settle() } }
        }

        /// รูปปิ่นโต 0 ถึง 3 ชั้น วาดไว้ก่อน ตอนดึงแค่สลับรูป
        private var arts: [UIImage?] = []
        private var shown = -1

        /// ขอบบนตอนอยู่นิ่ง
        private var rest: CGFloat = 0

        private func shake() {
            shaking = true
            guard !UIAccessibility.isReduceMotionEnabled else { return }
            let a = CAKeyframeAnimation(keyPath: "transform.rotation.z")
            a.values = [0, -10, 9, -7, 5, 0].map { $0 * Double.pi / 180 }
            a.keyTimes = [0, 0.15, 0.35, 0.55, 0.75, 1]
            a.duration = 0.9
            a.repeatCount = .infinity
            art.layer.add(a, forKey: "shake")
        }

        private func settle() {
            shaking = false
            art.layer.removeAnimation(forKey: "shake")
        }

        private func draw() {
            let scheme: ColorScheme = traitCollection.userInterfaceStyle == .dark ? .dark : .light
            arts = (0...3).map { n in
                let tiers: [Pinto.Tier] = [3, 2, 1].map { n >= $0 ? .fill : .empty }
                let r = ImageRenderer(content: Pinto(tiers: tiers, ink: Theme.brand, empty: Theme.brand, height: 38).environment(\.colorScheme, scheme))
                r.scale = 3
                return r.uiImage
            }
            shown = -1
        }
    }
}

// MARK: - ท่าเคลื่อนไหวของชุดนี้

extension Motion {
    /// แถบเลือก แผงกรอง: 240ms (.2, .8, .2, 1)
    static let slide = Animation.timingCurve(0.2, 0.8, 0.2, 1, duration: 0.24)
    /// เด้ง: 350ms (.34, 1.56, .64, 1)
    static let spring = Animation.timingCurve(0.34, 1.56, 0.64, 1, duration: 0.35)
}
