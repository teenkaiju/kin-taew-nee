import SwiftUI
import UIKit

// ชิ้นส่วนของหน้ามือถือ (หน้าต่างแคบกว่า 700) ตามแบบ MS-* / SR-* ในแคนวาสแอปชุดสมบูรณ์
// จังหวะการเคลื่อนไหวตาม transitions.dev ชุดเดียวกับแบบ (ไฟล์ motion)

extension Theme {
    static let phoneHead = Color(hex: 0xEFEFF1)
    static let segs = Color(hex: 0xEAEAED)
    static let red = Color(hex: 0x991B1B)
    static let dim = Color(hex: 0xC9C9CE)
}

extension Motion {
    /// เม็ดเลื่อนใต้แท็บและช่องเลือก
    static var slide: Animation { reduced ? .easeInOut(duration: 0.15) : .timingCurve(0.2, 0.8, 0.2, 1, duration: 0.24) }
    /// ปุ่มเปลี่ยนสถานะ: คำ → หมุน → ติ๊ก
    static var swap: Animation { .easeInOut(duration: reduced ? 0.15 : 0.2) }
    /// ตัวเลขเปลี่ยนนุ่ม ๆ
    static var number: Animation { reduced ? .easeInOut(duration: 0.15) : curve(0.45) }
}

/// หน้าที่มีเฉพาะบนมือถือ (จอกว้างอยู่ในช่องข้างๆ หรือเต็มจอแทน)
enum PhoneRoute: Hashable {
    case slip(String), walkin
    /// แก้เมนู (nil = เพิ่มใหม่)
    case item(String?)
    case shopForm(ShopSection)
    case job(String)
}

/// ช่องของออเดอร์บนมือถือ: จำไว้ข้างนอกหน้า เพราะรับออเดอร์จากหน้าเต็มจอแล้วต้องพาไปช่องกำลังทำ
@MainActor
final class PhoneDesk: ObservableObject {
    enum Lane: Hashable { case new, cooking, ready, done }
    @Published var lane: Lane = .new
}

// MARK: - ปิ่นโต

/// ปิ่นโตสามชั้นจากโลโก้ · tiers = ชั้นที่เต็ม
struct Pinto: View {
    var size: CGFloat = 80
    var color = Theme.dim
    var tiers = 0

    var body: some View {
        // พื้นที่วาดในแบบ 236 × 302 เริ่มที่ (138, 119)
        Canvas { ctx, box in
            let k = min(box.width / 236, box.height / 302)
            ctx.scaleBy(x: k, y: k)
            ctx.translateBy(x: -138, y: -119)
            var frame = Path()
            frame.move(to: CGPoint(x: 220, y: 200))
            frame.addLine(to: CGPoint(x: 220, y: 166))
            frame.addArc(center: CGPoint(x: 256, y: 166), radius: 36, startAngle: .degrees(180), endAngle: .degrees(0), clockwise: false)
            frame.addLine(to: CGPoint(x: 292, y: 200))
            frame.move(to: CGPoint(x: 149, y: 399))
            frame.addLine(to: CGPoint(x: 149, y: 215))
            frame.addQuadCurve(to: CGPoint(x: 166, y: 198), control: CGPoint(x: 149, y: 198))
            frame.addLine(to: CGPoint(x: 346, y: 198))
            frame.addQuadCurve(to: CGPoint(x: 363, y: 215), control: CGPoint(x: 363, y: 198))
            frame.addLine(to: CGPoint(x: 363, y: 399))
            ctx.stroke(frame, with: .color(color), style: StrokeStyle(lineWidth: 22, lineCap: .round, lineJoin: .round))
            for (i, y) in [356.0, 291, 226].enumerated() {
                if i < tiers {
                    ctx.fill(Path(roundedRect: CGRect(x: 172, y: y, width: 168, height: 54), cornerRadius: 12), with: .color(color))
                } else {
                    ctx.stroke(Path(roundedRect: CGRect(x: 175, y: y + 3, width: 162, height: 48), cornerRadius: 10), with: .color(color), lineWidth: 6)
                }
            }
        }
        .frame(width: size * 236 / 302, height: size)
        .accessibilityHidden(true)
    }
}

/// ช่องว่างเปล่า: ปิ่นโตเปล่ากับคำสั้น ๆ
struct PintoEmpty: View {
    let title: String
    var sub: String?
    var body: some View {
        VStack(spacing: 6) {
            Pinto(size: 84).padding(.bottom, 10)
            Text(title).font(.b(17, .bold))
            if let sub { Text(sub).font(.b(14)).foregroundStyle(Theme.muted).multilineTextAlignment(.center) }
        }
        .padding(.horizontal, 24).padding(.vertical, 56)
        .frame(maxWidth: .infinity)
        .accessibilityElement(children: .combine)
    }
}

// MARK: - เลื่อนได้ ดึงลงแล้วปิ่นโตเขย่า

private final class Pull: ObservableObject {
    @Published var y: CGFloat = 0
    @Published var busy = false
}

/// ScrollView ของหน้ามือถือ: ดึงลงเพื่อโหลดใหม่ เห็นปิ่นโตเขย่าแทนวงหมุน
struct PhoneScroll<Content: View>: View {
    var spacing: CGFloat = 14
    let refresh: () async -> Void
    @ViewBuilder let content: () -> Content
    @StateObject private var pull = Pull()

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: spacing) { content() }
                .padding(.horizontal, 16).padding(.top, 2).padding(.bottom, 24)
                .frame(maxWidth: 640)
                .frame(maxWidth: .infinity)
                .background(alignment: .top) { HideSpinner().frame(width: 1, height: 1) }
                .onGeometryChange(for: CGFloat.self) { max(0, $0.frame(in: .named("phone-scroll")).minY) } action: { if abs(pull.y - $0) > 0.5 { pull.y = $0 } }
        }
        .coordinateSpace(.named("phone-scroll"))
        .refreshable {
            pull.busy = true
            async let least: ()? = try? Task.sleep(nanoseconds: 900_000_000)
            await refresh()
            _ = await least
            pull.busy = false
        }
        .scrollDismissesKeyboard(.interactively)
        .overlay(alignment: .top) { PullPinto(pull: pull) }
    }
}

private struct PullPinto: View {
    @ObservedObject var pull: Pull
    var body: some View {
        if pull.busy || pull.y > 6 {
            Group {
                if pull.busy, !Motion.reduced {
                    // รอบละ 900 ms: -10° 9° -7° 5°
                    TimelineView(.animation) { ctx in
                        let t = ctx.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 0.9) / 0.9
                        mark.rotationEffect(.degrees(Self.angle(t)), anchor: .top)
                    }
                } else { mark }
            }
            .opacity(pull.busy ? 1 : min(1, pull.y / 60))
            .scaleEffect(pull.busy ? 1 : min(1, 0.6 + pull.y / 150))
            .padding(.top, 10)
            .allowsHitTesting(false)
            .accessibilityHidden(true)
        }
    }

    private var mark: some View { Pinto(size: 38, color: Theme.brand, tiers: pull.busy ? 3 : min(3, Int(pull.y / 26))) }

    static func angle(_ t: Double) -> Double {
        let stops: [(Double, Double)] = [(0, 0), (0.2, -10), (0.4, 9), (0.6, -7), (0.8, 5), (1, 0)]
        guard let i = stops.lastIndex(where: { $0.0 <= t }), i + 1 < stops.count else { return 0 }
        let (a, b) = (stops[i], stops[i + 1])
        let p = (t - a.0) / (b.0 - a.0)
        return a.1 + (b.1 - a.1) * (0.5 - cos(p * .pi) / 2)
    }
}

/// ซ่อนวงหมุนของระบบเฉพาะหน้านี้ (จอกว้างยังใช้ของเดิม)
private struct HideSpinner: UIViewRepresentable {
    final class Probe: UIView {
        override func layoutSubviews() {
            super.layoutSubviews()
            var v: UIView? = superview
            while let x = v, !(x is UIScrollView) { v = x.superview }
            (v as? UIScrollView)?.refreshControl?.tintColor = .clear
        }
    }
    func makeUIView(context: Context) -> Probe {
        let v = Probe()
        v.isUserInteractionEnabled = false
        return v
    }
    func updateUIView(_ view: Probe, context: Context) { DispatchQueue.main.async { view.setNeedsLayout() } }
}

// MARK: - แถบล่าง

/// แท็บล่าง: เม็ดสีเลื่อนไปใต้แท็บที่เลือก ตัวเลขเด้งตอนเพิ่ม
struct PhoneBar: View {
    let items: [RailItem]
    @Binding var tab: AppTab
    let again: (AppTab) -> Void
    @Namespace private var mark

    var body: some View {
        HStack(spacing: 0) {
            ForEach(items) { i in
                let on = tab == i.tab
                Button {
                    if on { again(i.tab) } else { withAnimation(Motion.slide) { tab = i.tab } }
                } label: {
                    VStack(spacing: 2) {
                        Image(systemName: i.icon).font(.system(size: 19, weight: .semibold))
                            .frame(width: 60, height: 34)
                            .background { if on { Capsule().fill(Theme.brandTint).matchedGeometryEffect(id: "mark", in: mark) } }
                            .overlay(alignment: .top) { PopBadge(count: i.badge).offset(x: 14, y: -1) }
                        Text(i.title).font(.b(11, on ? .semibold : .medium)).lineLimit(1)
                    }
                    .foregroundStyle(on ? Theme.brand : Theme.muted)
                    .frame(maxWidth: .infinity)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(i.title)
                .accessibilityValue(i.badge > 0 ? "\(i.badge) รายการใหม่" : "")
                .accessibilityAddTraits(on ? [.isSelected, .isButton] : .isButton)
                .accessibilityIdentifier("tab-\(i.title)")
            }
        }
        .padding(.top, 6)
        .frame(height: 56, alignment: .top)
        .frame(maxWidth: 640)
        .frame(maxWidth: .infinity)
        .background { Theme.surface.ignoresSafeArea(edges: .bottom) }
        .overlay(alignment: .top) { Rectangle().fill(Theme.line).frame(height: 0.5) }
        .accessibilityElement(children: .contain)
        .accessibilityAddTraits(.isTabBar)
    }
}

/// หัวใหญ่ของหน้าแรกแต่ละแท็บ (ไม่ใช้แถบนำทาง)
struct PhoneTitle<Trailing: View>: View {
    let text: String
    @ViewBuilder var trailing: () -> Trailing
    var body: some View {
        HStack(spacing: 8) {
            Text(text).font(.b(28, .bold)).lineLimit(1).minimumScaleFactor(0.7).accessibilityAddTraits(.isHeader)
            Spacer(minLength: 8)
            trailing()
        }
        .padding(.horizontal, 16)
        .frame(height: 54)
        .frame(maxWidth: 640)
    }
}

extension PhoneTitle where Trailing == EmptyView {
    init(_ text: String) { self.init(text: text) { EmptyView() } }
}

struct RoundIcon: View {
    let icon: String
    var size: CGFloat = 42
    var body: some View {
        Image(systemName: icon).font(.system(size: 17, weight: .semibold)).foregroundStyle(Theme.ink)
            .frame(width: size, height: size).background(Theme.surface, in: Circle()).contentShape(Circle())
    }
}

/// หน้าแรกของแท็บ: หัวใหญ่ + เนื้อหา ไม่มีแถบนำทาง
extension View {
    func phoneRoot() -> some View {
        frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
            .foregroundStyle(Theme.ink)
            .background(Theme.bgSoft.ignoresSafeArea())
            .toolbar(.hidden, for: .navigationBar)
            .dynamicTypeSize(...DynamicTypeSize.xxLarge)
    }

    /// หน้าย่อย: ชื่อกลางบน บรรทัดรองใต้ชื่อ
    func phonePage(_ title: String, sub: String? = nil) -> some View {
        frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
            .foregroundStyle(Theme.ink)
            .background(Theme.bgSoft.ignoresSafeArea())
            .navigationTitle(title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .principal) {
                    VStack(spacing: 0) {
                        Text(title).font(.b(17, .bold)).lineLimit(1)
                        if let sub { Text(sub).font(.b(12)).foregroundStyle(Theme.muted).lineLimit(1) }
                    }
                    .accessibilityElement(children: .combine)
                    .accessibilityAddTraits(.isHeader)
                }
            }
            .toolbarRole(.editor)
            .dynamicTypeSize(...DynamicTypeSize.xxLarge)
    }
}

/// ช่องเลือกแบบเม็ดเลื่อน
struct PhoneSegs<T: Hashable>: View {
    let options: [(T, String)]
    @Binding var value: T
    @Namespace private var pill
    var body: some View {
        HStack(spacing: 0) {
            ForEach(options, id: \.0) { o in
                let on = value == o.0
                Button { withAnimation(Motion.slide) { value = o.0 } } label: {
                    Text(o.1).font(.b(15, on ? .bold : .medium)).foregroundStyle(on ? Theme.ink : Theme.muted)
                        .lineLimit(1).minimumScaleFactor(0.7).contentTransition(.numericText())
                        .frame(maxWidth: .infinity, minHeight: 40)
                        .background { if on { RoundedRectangle(cornerRadius: 10, style: .continuous).fill(.white).shadow(color: .black.opacity(0.1), radius: 2, y: 1).matchedGeometryEffect(id: "pill", in: pill) } }
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(on ? .isSelected : [])
            }
        }
        .padding(3)
        .background(Theme.segs, in: RoundedRectangle(cornerRadius: 13, style: .continuous))
    }
}

// MARK: - กลุ่มแถว

/// กล่องขาวมุม 20
struct PhoneCard<Content: View>: View {
    var pad: CGFloat = 16
    var spacing: CGFloat = 10
    @ViewBuilder let content: () -> Content
    var body: some View {
        VStack(alignment: .leading, spacing: spacing) { content() }
            .padding(pad)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Theme.surface, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
    }
}

/// แถวเรียงกันในกล่องเดียว เส้นคั่นไม่ชนขอบ
struct PhoneRows<Data: RandomAccessCollection, Row: View>: View where Data.Element: Identifiable {
    let data: Data
    @ViewBuilder let row: (Data.Element) -> Row
    var body: some View {
        LazyVStack(spacing: 0) {
            ForEach(data) { x in
                row(x)
                    .padding(.horizontal, 16)
                    .overlay(alignment: .bottom) { if x.id != data.last?.id { Rectangle().fill(Theme.hair).frame(height: 1).padding(.horizontal, 16) } }
            }
        }
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
    }
}

struct PhoneHead: View {
    let text: String
    init(_ text: String) { self.text = text }
    var body: some View {
        Text(text).font(.b(14, .semibold)).foregroundStyle(Theme.muted).padding(.horizontal, 4).padding(.top, 4).padding(.bottom, -6).accessibilityAddTraits(.isHeader)
    }
}

/// ไอคอน ชื่อ บรรทัดรอง ค่าขวา
struct PhoneRow: View {
    var icon: String?
    let title: String
    var sub: String?
    var value: String?
    var hot = false
    var chevron = true
    var ink = Theme.ink
    var body: some View {
        HStack(spacing: 12) {
            if let icon { Image(systemName: icon).font(.system(size: 17, weight: .medium)).frame(width: 24) }
            VStack(alignment: .leading, spacing: 0) {
                Text(title).font(.b(16, .medium)).multilineTextAlignment(.leading)
                if let sub { Text(sub).font(.b(13)).foregroundStyle(Theme.muted).multilineTextAlignment(.leading) }
            }
            Spacer(minLength: 6)
            if let value { Text(value).font(.b(15, hot ? .bold : .regular)).foregroundStyle(hot ? Theme.brandDark : Theme.muted).lineLimit(1).contentTransition(.numericText()) }
            if chevron { Image(systemName: "chevron.right").font(.system(size: 13, weight: .semibold)).foregroundStyle(Theme.dim) }
        }
        .foregroundStyle(ink)
        .padding(.vertical, 8)
        .frame(maxWidth: .infinity, minHeight: 54)
        .contentShape(Rectangle())
    }
}

/// หลายแถวต่างชนิดในกล่องเดียว
struct PhoneGroup<Content: View>: View {
    @ViewBuilder let content: () -> Content
    var body: some View {
        VStack(spacing: 0) { content() }
            .padding(.horizontal, 16)
            .background(Theme.surface, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
            .buttonStyle(RowButtonStyle())
    }
}

struct PhoneLine: View { var body: some View { Rectangle().fill(Theme.hair).frame(height: 1) } }

/// แถวสวิตช์
struct PhoneSwitch: View {
    var icon: String?
    let title: String
    var sub: String?
    @Binding var on: Bool
    var busy = false
    var body: some View {
        HStack(spacing: 12) {
            if let icon { Image(systemName: icon).font(.system(size: 17, weight: .medium)).frame(width: 24) }
            VStack(alignment: .leading, spacing: 0) {
                Text(title).font(.b(16, .medium))
                if let sub { Text(sub).font(.b(13)).foregroundStyle(Theme.muted).fixedSize(horizontal: false, vertical: true) }
            }
            .accessibilityHidden(true)
            Spacer(minLength: 6)
            Toggle(title, isOn: $on).labelsHidden().tint(Theme.brand).disabled(busy).accessibilityHint(sub ?? "")
        }
        .padding(.vertical, 8)
        .frame(minHeight: 60)
        .opacity(busy ? 0.6 : 1)
    }
}

// MARK: - ปุ่ม

/// หน้าตาปุ่มบนมือถือ
struct PhoneButtonStyle: ButtonStyle {
    enum Look { case brand, dark, red, soft, line }
    var look = Look.brand
    var height: CGFloat = 52
    var size: CGFloat = 16
    var radius: CGFloat = 15
    var full = true
    @Environment(\.isEnabled) private var enabled

    private var fill: Color {
        switch look {
        case .brand: return Theme.brand
        case .dark: return Theme.ink
        case .red: return Theme.red
        case .soft: return Theme.fill
        case .line: return .white
        }
    }

    func makeBody(configuration: Configuration) -> some View {
        let shape = RoundedRectangle(cornerRadius: radius, style: .continuous)
        let light = look == .soft || look == .line
        configuration.label
            .font(.b(size, .semibold)).lineLimit(1).minimumScaleFactor(0.75)
            .foregroundStyle(light ? (enabled ? Theme.ink : Theme.muted) : (enabled ? .white : Theme.muted))
            .padding(.horizontal, full ? 8 : 18)
            .frame(maxWidth: full ? .infinity : nil, minHeight: height)
            .background(enabled || light ? fill : Theme.fill, in: shape)
            .overlay { if look == .line { shape.stroke(Theme.line, lineWidth: 1) } }
            .modifier(PressEffect(pressed: configuration.isPressed))
            .contentShape(shape)
    }
}

/// ปุ่มสั่งงาน: คำ → หมุน → ติ๊ก แล้วค่อยทำขั้นต่อ (การ์ดหาย เปิดหน้าอื่น)
struct ActButton: View {
    let title: String
    var icon: String?
    var look = PhoneButtonStyle.Look.brand
    var height: CGFloat = 52
    var size: CGFloat = 16
    var radius: CGFloat = 15
    /// คืน true = สำเร็จ (ติ๊ก) · false = กลับเป็นปุ่มเดิม
    let action: () async -> Bool
    var then: () async -> Void = {}

    enum Step { case idle, busy, done }
    @State private var step = Step.idle

    var body: some View {
        Button {
            guard step == .idle else { return }
            step = .busy
            Task {
                let ok = await action()
                if ok {
                    step = .done
                    try? await Task.sleep(nanoseconds: 600_000_000)
                    await then()
                }
                step = .idle
            }
        } label: { ActLabel(title: title, icon: icon, step: step, tint: look == .line || look == .soft ? Theme.ink : .white) }
            .buttonStyle(PhoneButtonStyle(look: look, height: height, size: size, radius: radius))
            .accessibilityLabel(step == .busy ? "กำลังบันทึก" : step == .done ? "เรียบร้อย" : title)
    }
}

struct ActLabel: View {
    let title: String
    var icon: String?
    let step: ActButton.Step
    var tint = Color.white
    var body: some View {
        ZStack {
            HStack(spacing: 8) {
                if let icon { Image(systemName: icon).font(.system(size: 16, weight: .semibold)) }
                Text(title)
            }
            .modifier(Swap(on: step == .idle))
            if step == .busy { ProgressView().tint(tint).modifier(Swap(on: true)).transition(.opacity) }
            Image(systemName: "checkmark").font(.system(size: 20, weight: .bold)).modifier(Swap(on: step == .done))
        }
        .animation(Motion.swap, value: step)
    }

    private struct Swap: ViewModifier {
        let on: Bool
        func body(content: Content) -> some View {
            content.opacity(on ? 1 : 0).scaleEffect(on || Motion.reduced ? 1 : 0.6).blur(radius: on || Motion.reduced ? 0 : 2)
        }
    }
}

/// ปุ่มลอยติดล่างจอ (พื้นขาว เส้นบาง)
struct PhoneFoot<Content: View>: View {
    @ViewBuilder let content: () -> Content
    var body: some View {
        VStack(spacing: 10) { content() }
            .padding(.horizontal, 16).padding(.top, 12).padding(.bottom, 8)
            .frame(maxWidth: 640)
            .frame(maxWidth: .infinity)
            .background { Theme.surface.ignoresSafeArea(edges: .bottom) }
            .overlay(alignment: .top) { Rectangle().fill(Theme.line).frame(height: 0.5) }
    }
}

/// คัดลอก → คัดลอกแล้ว (สลับในที่เดิม)
struct CopyButton: View {
    let text: String
    var title = "คัดลอก"
    var dark = true
    @State private var done = false
    var body: some View {
        Button {
            UIPasteboard.general.string = text
            Haptic.tap()
            done = true
            Task {
                try? await Task.sleep(nanoseconds: 1_600_000_000)
                done = false
            }
        } label: {
            ZStack {
                Text(title).opacity(done ? 0 : 1).blur(radius: done && !Motion.reduced ? 2 : 0)
                Label("แล้ว", systemImage: "checkmark").labelStyle(.titleAndIcon).opacity(done ? 1 : 0).blur(radius: done || Motion.reduced ? 0 : 2)
            }
            .font(.b(14, .semibold)).foregroundStyle(dark ? .white : Theme.ink)
            .padding(.horizontal, 16).frame(height: 42).background(dark ? Theme.ink : Theme.fill, in: Capsule()).fixedSize()
            .animation(Motion.swap, value: done)
        }
        .buttonStyle(RowButtonStyle())
        .accessibilityLabel(done ? "คัดลอกแล้ว" : title)
    }
}

// MARK: - แผ่นเลือกหนึ่งอย่าง

/// แผ่นจากล่างจอสูงเท่าเนื้อหา
struct PhoneSheet<Content: View>: View {
    let title: String
    var sub: String?
    @ViewBuilder let content: () -> Content
    @State private var height: CGFloat = 380
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                Text(title).font(.b(22, .bold)).accessibilityAddTraits(.isHeader)
                if let sub { Text(sub).font(.b(14)).foregroundStyle(Theme.muted) }
                content()
            }
            .foregroundStyle(Theme.ink)
            .padding(.horizontal, 16).padding(.top, 26).padding(.bottom, 12)
            .frame(maxWidth: .infinity, alignment: .leading)
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { height = $0 }
        }
        .scrollBounceBehavior(.basedOnSize)
        .scrollDismissesKeyboard(.interactively)
        .presentationDetents([.height(height)])
        .presentationDragIndicator(.visible)
        .presentationCornerRadius(28)
        .presentationBackground(.white)
        .dynamicTypeSize(...DynamicTypeSize.xxLarge)
    }
}

struct RadioRow: View {
    let title: String
    var sub: String?
    let on: Bool
    let action: () -> Void
    var body: some View {
        Button {
            Haptic.tap()
            withAnimation(Motion.quick, action)
        } label: {
            HStack(spacing: 13) {
                Circle().strokeBorder(on ? Theme.brand : Color(hex: 0x8E8E93), lineWidth: on ? 7 : 1.5).frame(width: 24, height: 24)
                VStack(alignment: .leading, spacing: 0) {
                    Text(title).font(.b(16, .semibold))
                    if let sub { Text(sub).font(.b(13)).foregroundStyle(Theme.muted).multilineTextAlignment(.leading) }
                }
                Spacer(minLength: 0)
            }
            .padding(.vertical, 8)
            .frame(minHeight: 59)
            .contentShape(Rectangle())
            .overlay(alignment: .bottom) { PhoneLine() }
        }
        .buttonStyle(RowButtonStyle())
        .accessibilityAddTraits(on ? .isSelected : [])
    }
}

// MARK: - ข้อความสั้น

/// ข้อความแจ้งผลเหนือแถบล่าง (มือถือ) · จอกว้างใช้ด้านบนแบบเดิม
struct PhoneToast: View {
    @ObservedObject private var toast = Toast.shared
    var body: some View {
        VStack {
            Spacer()
            if let m = toast.message {
                HStack(spacing: 8) {
                    if toast.good { Image(systemName: "checkmark").font(.system(size: 14, weight: .bold)).foregroundStyle(Color(hex: 0x86EFAC)) }
                    Text(m).font(.b(15, .semibold)).multilineTextAlignment(.leading)
                    if toast.undo != nil { UndoButton() }
                }
                .foregroundStyle(.white)
                .padding(.horizontal, 18).padding(.vertical, 12)
                .background(Theme.heroBg, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
                .padding(.horizontal, 20).padding(.bottom, 70 + toast.lift)
                // ขยับสั้น ๆ เหนือแถบล่าง ไม่เลื่อนผ่านปุ่มแท็บ
                .transition(.offset(y: 12).combined(with: .opacity))
                .accessibilityAddTraits(.isStaticText)
            }
        }
        .frame(maxWidth: .infinity)
        .animation(toast.message == nil ? Motion.move : Motion.toastIn, value: toast.message)
        .allowsHitTesting(toast.undo != nil)
    }
}

/// จอกว้างแจ้งด้านบน มือถือแจ้งเหนือแถบล่าง
struct ToastPlace: View {
    @ObservedObject private var toast = Toast.shared
    var body: some View {
        GeometryReader { g in if g.size.width >= 700 { ToastOverlay() } else { PhoneToast() } }.allowsHitTesting(toast.undo != nil)
    }
}
