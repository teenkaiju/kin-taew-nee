import Observation
import SwiftUI

// จัดหน้าสำหรับ iPad (และหน้าต่างกว้างใน Split View / Stage Manager)
// ดูจากความกว้างหน้าต่างจริง ไม่ดูจากรุ่นเครื่อง: หน้าต่างแคบกว่า 700 ใช้หน้าตามือถือเดิมทุกอย่าง

struct Screen: Equatable {
    /// ความกว้างหน้าต่าง
    var window: CGFloat = 390
    /// ความกว้างของช่องที่หน้านี้อยู่ (หักขอบและรายการด้านข้างแล้ว)
    var pane: CGFloat = 390

    static let edge: CGFloat = 16
    static let gap: CGFloat = 12
    var wide: Bool { window >= 700 }
    /// กว้างพอสำหรับสามช่อง (แท็บเล็ตแนวนอน)
    var roomy: Bool { window >= 1000 }
    /// ความกว้างรายการด้านซ้าย (ออเดอร์ แชท บัญชี)
    var list: CGFloat { roomy ? 300 : 270 }

    init() {}

    init(window: CGFloat) {
        self.window = window
        pane = window >= 700 ? window - Self.edge * 2 : window
    }

    func resized(_ w: CGFloat) -> Screen {
        var s = self
        s.pane = w
        return s
    }
}

private struct ScreenKey: EnvironmentKey { static let defaultValue = Screen() }
private struct PaneKey: EnvironmentKey { static let defaultValue: Pane? = nil }
private struct InPaneKey: EnvironmentKey { static let defaultValue = false }

extension EnvironmentValues {
    var screen: Screen {
        get { self[ScreenKey.self] }
        set { self[ScreenKey.self] = newValue }
    }
    /// อยู่ในช่องขวาของหน้าสองช่อง: ใช้หน้าแบบคอลัมน์เดียว ไม่แบ่งช่องซ้อนอีก
    var inPane: Bool {
        get { self[InPaneKey.self] }
        set { self[InPaneKey.self] = newValue }
    }
    /// มีค่า = หน้านี้เป็นรายการด้านซ้าย แตะแล้วเปิดในช่องขวา
    var pane: Pane? {
        get { self[PaneKey.self] }
        set { self[PaneKey.self] = newValue }
    }
}

/// อ่านความกว้างหน้าต่างแล้วบอกทุกหน้าข้างใน
struct ScreenReader<Content: View>: View {
    @ViewBuilder let content: () -> Content
    @Environment(\.horizontalSizeClass) private var sizeClass
    var body: some View {
        GeometryReader { g in
            content()
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .environment(\.screen, Screen(window: g.size.width))
                // iPadOS 18 ยกแถบแท็บขึ้นไปบนหัวเมื่อหน้าต่างกว้างแบบ regular (เช่น ครึ่งจอ 13 นิ้ว): หน้าแบบมือถือต้องได้แถบล่างเสมอ
                .environment(\.horizontalSizeClass, g.size.width < 700 ? .compact : sizeClass)
        }
        #if DEBUG
        .frame(maxWidth: testWidth)
        #endif
    }

    #if DEBUG
    /// ลองหน้าต่างแคบแบบแบ่งครึ่งจอในเครื่องจำลอง: -ktn.window 507
    private var testWidth: CGFloat? { UserDefaults.standard.object(forKey: "ktn.window") == nil ? nil : UserDefaults.standard.double(forKey: "ktn.window") }
    #endif
}

extension View {
    /// หน้าอ่านหรือกรอกข้อมูลบนจอกว้าง: อยู่กลางช่อง บรรทัดไม่ยาวเกินอ่าน · จอแคบเต็มจอเหมือนเดิม
    func readable(_ width: CGFloat = 720, background: Color = Color(uiColor: .systemGroupedBackground)) -> some View {
        modifier(Readable(width: width, background: background))
    }
}

private struct Readable: ViewModifier {
    let width: CGFloat
    let background: Color
    @Environment(\.screen) private var screen
    func body(content: Content) -> some View {
        content
            .frame(maxWidth: screen.wide ? width : .infinity)
            .frame(maxWidth: .infinity)
            .background { if screen.wide { background.ignoresSafeArea() } }
    }
}

// MARK: - ช่อง (มุมบนโค้ง ยาวถึงขอบล่างจอ)

struct PanelShape: ViewModifier {
    var fill = Theme.surface
    var border = true
    private var shape: UnevenRoundedRectangle { UnevenRoundedRectangle(topLeadingRadius: 22, topTrailingRadius: 22, style: .continuous) }
    func body(content: Content) -> some View {
        content
            .background { shape.fill(fill).ignoresSafeArea(edges: .bottom) }
            .mask { shape.ignoresSafeArea(edges: .bottom) }
            .overlay { if border { shape.stroke(Theme.hair, lineWidth: 1).ignoresSafeArea(edges: .bottom).allowsHitTesting(false) } }
    }
}

extension View {
    func panel(_ fill: Color = Theme.surface, border: Bool = true) -> some View { modifier(PanelShape(fill: fill, border: border)) }

    /// ปุ่มวงกลมบนแถบบน 48
    func round(_ size: CGFloat = 48, fill: Color = Theme.surface) -> some View {
        font(.system(size: 17, weight: .semibold)).foregroundStyle(Theme.ink)
            .frame(width: size, height: size)
            .background(fill, in: Circle())
            .overlay(Circle().stroke(Theme.hair))
            .contentShape(Circle())
    }
}

// MARK: - แถบบน (แทนแถบล่างของมือถือ): สั่งจาก · ค้นหา · เมนูหลักเป็นแคปซูลเดียว · แจ้งเตือน

/// คำค้นหน้าแรก ใช้ร่วมกันระหว่างแถบบนกับหน้าแรก
@MainActor
final class Finder: ObservableObject {
    @Published var q = ""
    /// เปลี่ยนเลข = ให้ช่องค้นหาหน้าแรกพร้อมพิมพ์ (แตะช่องค้นหาจากแท็บอื่น)
    @Published var asks = 0
}

struct RailItem: Identifiable {
    let id: Int
    let title: String
    let icon: Image
    var badge = 0
}

/// ตัวเลขบนแท็บ: เด้งตอนเพิ่ม
struct PopBadge: View {
    let count: Int
    @State private var scale: CGFloat = 1
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    var body: some View {
        if count > 0 {
            Text(count > 99 ? "99+" : "\(count)").font(.b(12, .semibold)).foregroundStyle(.white)
                .padding(.horizontal, 5).frame(minWidth: 20, minHeight: 20)
                .background(Theme.brand, in: Capsule()).fixedSize()
                .scaleEffect(scale)
                .onAppear(perform: pop)
                .onChange(of: count) { old, new in if new > old { pop() } }
        }
    }

    private func pop() {
        guard !reduceMotion else { return }
        scale = 0.3
        withAnimation(.timingCurve(0.34, 1.56, 0.64, 1, duration: 0.35)) { scale = 1 }
    }
}

struct TopBar: View {
    let items: [RailItem]
    let selected: Int
    let onTap: (Int) -> Void
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var finder: Finder
    @EnvironmentObject private var loc: LocationProvider
    @Environment(\.screen) private var screen
    @FocusState private var typing: Bool
    @State private var bell = false
    @State private var login = false
    @State private var naming = false

    var body: some View {
        HStack(spacing: 8) {
            Image("Logo").resizable().scaledToFit().frame(width: 48, height: 48)
                .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                .accessibilityHidden(true)
            if screen.window >= 780 { place }
            search
            HStack(spacing: 2) { ForEach(items) { i in tab(i) } }
                .padding(2)
                .background(Theme.surface, in: Capsule())
                .overlay(Capsule().stroke(Theme.hair))
                .accessibilityElement(children: .contain)
                .accessibilityLabel("เมนูหลัก")
            if session.isLoggedIn {
                Button { bell = true } label: {
                    Image(systemName: "bell").round(52)
                        .overlay(alignment: .topTrailing) {
                            if session.unread > 0 { Circle().fill(Theme.brand).frame(width: 10, height: 10).offset(x: -12, y: 12) }
                        }
                }
                .accessibilityLabel(session.unread > 0 ? "การแจ้งเตือน ยังไม่อ่าน \(session.unread)" : "การแจ้งเตือน")
            } else {
                Button("เข้าสู่ระบบ") { login = true }
                    .font(.b(15, .semibold)).foregroundStyle(Theme.onInk).lineLimit(1).fixedSize()
                    .padding(.horizontal, 16).frame(height: 48)
                    .background(Theme.ink, in: Capsule())
            }
        }
        .buttonStyle(.plain)
        .frame(height: 52)
        .padding(.horizontal, Screen.edge)
        .padding(.top, 4).padding(.bottom, 10)
        .dynamicTypeSize(...DynamicTypeSize.large)
        .sheet(isPresented: $bell) {
            NavigationStack {
                NotificationsView().appDestinations()
                    .toolbar { ToolbarItem(placement: .cancellationAction) { Button("ปิด") { bell = false } } }
            }
            .environment(\.screen, Screen())
        }
        .sheet(isPresented: $login) { LoginView() }
        .sheet(isPresented: $naming) { PlaceNameSheet(loc: loc) }
        .onChange(of: finder.asks) { _, _ in if selected == 0 { typing = true } }
    }

    private var place: some View {
        Button { if loc.location == nil { loc.request() } else { naming = true } } label: {
            VStack(alignment: .leading, spacing: 0) {
                Text("สั่งจาก").font(.b(12)).foregroundStyle(Theme.muted)
                Text(loc.placeText).font(.b(15, .bold)).foregroundStyle(Theme.ink).lineLimit(1).truncationMode(.tail)
            }
            .frame(width: 128, alignment: .leading)
            .contentShape(Rectangle())
        }
        .accessibilityLabel("สั่งจาก \(loc.placeText)")
        .accessibilityHint(loc.location == nil ? "แตะเพื่อใช้ตำแหน่งปัจจุบัน" : "แตะเพื่อตั้งชื่อที่นี่")
    }

    /// หน้าแรก = พิมพ์ได้เลย · แท็บอื่น = พาไปค้นที่หน้าแรก
    private var search: some View {
        HStack(spacing: 8) {
            Image(systemName: "magnifyingglass").foregroundStyle(Theme.muted)
            if selected == 0 {
                TextField("", text: $finder.q, prompt: Text("ค้นหาร้านหรือเมนู").foregroundStyle(Theme.muted))
                    .focused($typing)
                    .submitLabel(.search)
                    .foregroundStyle(Theme.ink)
                if !finder.q.isEmpty {
                    Button { finder.q = "" } label: { Image(systemName: "xmark.circle.fill").foregroundStyle(Theme.muted).frame(width: 32, height: 44).contentShape(Rectangle()) }
                        .accessibilityLabel("ล้างคำค้นหา")
                }
            } else {
                Text("ค้นหาร้านหรือเมนู").foregroundStyle(Theme.muted).lineLimit(1)
                Spacer(minLength: 0)
            }
        }
        .font(.b(16))
        .padding(.horizontal, 18)
        .frame(maxWidth: .infinity).frame(height: 52)
        .background(Theme.surface, in: Capsule())
        .overlay(Capsule().stroke(Theme.hair))
        .contentShape(Capsule())
        .onTapGesture {
            if selected == 0 { typing = true } else {
                onTap(0)
                Task { @MainActor in
                    try? await Task.sleep(nanoseconds: 250_000_000)
                    finder.asks += 1
                }
            }
        }
    }

    private func tab(_ i: RailItem) -> some View {
        let on = selected == i.id
        return Button { onTap(i.id) } label: {
            HStack(spacing: 7) {
                i.icon.renderingMode(.template).font(.system(size: 16, weight: .semibold)).frame(width: 20)
                // ที่ไม่พอ: เหลือชื่อเฉพาะแท็บที่เปิดอยู่
                if screen.window >= 1100 || on { Text(i.title).font(.b(15, .semibold)).lineLimit(1).fixedSize() }
                PopBadge(count: i.badge)
            }
            .foregroundStyle(on ? Theme.onInk : Theme.ink)
            .padding(.horizontal, 14)
            .frame(height: 48)
            .background { if on { Capsule().fill(Theme.ink) } }
            .contentShape(Capsule())
        }
        .accessibilityLabel(i.title + (i.badge > 0 ? " \(i.badge) รายการใหม่" : ""))
        .accessibilityAddTraits(on ? .isSelected : [])
    }
}

extension LocationProvider {
    /// ข้อความ "สั่งจาก": ชื่อย่านของตำแหน่งปัจจุบัน
    var placeText: String {
        if let name = spotName ?? placeName { return name }
        if location != nil { return "ตำแหน่งปัจจุบัน" }
        // ยังไม่อนุญาตตำแหน่ง: ใช้ย่านร้านหลัง มจพ. (แตะเพื่อเปลี่ยนเป็นตำแหน่งปัจจุบัน)
        return "ร้านหลัง มจพ."
    }
}

/// หัวหน้าย่อยบนจอกว้าง (หน้าร้าน จ่ายเงิน ออเดอร์): ปุ่มกลับ ชื่อ ป้าย และปุ่มทางขวา
struct PageHeader<Chips: View, Actions: View>: View {
    let title: String
    @ViewBuilder let chips: () -> Chips
    @ViewBuilder let actions: () -> Actions
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        HStack(spacing: 8) {
            Button { dismiss() } label: { Image(systemName: "chevron.left").round() }
                .accessibilityLabel("กลับ")
            HStack(spacing: 8) {
                Text(title).font(.b(22, .bold)).foregroundStyle(Theme.ink).lineLimit(1).accessibilityAddTraits(.isHeader)
                chips()
            }
            .padding(.leading, 4)
            Spacer(minLength: 0)
            actions()
        }
        .buttonStyle(.plain)
        .frame(height: 52)
        .padding(.horizontal, Screen.edge)
        .padding(.top, 4).padding(.bottom, 10)
        .dynamicTypeSize(...DynamicTypeSize.xLarge)
    }
}

/// ป้ายเล็กบนจอกว้าง
struct Badge: View {
    enum Tone { case ok, warn, brand, bad, plain }
    let text: String
    var tone: Tone = .plain
    var size: CGFloat = 12
    var icon: String? = nil
    init(_ text: String, _ tone: Tone = .plain, size: CGFloat = 12, icon: String? = nil) {
        self.text = text
        self.tone = tone
        self.size = size
        self.icon = icon
    }
    var body: some View {
        HStack(spacing: 4) {
            if let icon { Image(systemName: icon).font(.system(size: size - 1, weight: .semibold)) }
            Text(text).font(.b(size, .semibold))
        }
        .lineLimit(1).fixedSize()
        .padding(.horizontal, 9).frame(minHeight: 24)
        .foregroundStyle(tone == .ok ? Theme.ok : tone == .warn ? Theme.warn : tone == .brand ? Theme.brandDark : tone == .bad ? Theme.bad : Theme.muted)
        .background(tone == .ok ? Theme.okBg : tone == .warn ? Theme.warnBg : tone == .brand ? Theme.brandTint : tone == .bad ? Theme.badBg : Theme.fill, in: Capsule())
    }
}

/// ปุ่มแคปซูลเต็มแถวบนจอกว้าง
struct WideButton: ButtonStyle {
    enum Kind { case brand, ink, line, soft }
    var kind: Kind = .ink
    var height: CGFloat = 52
    var size: CGFloat = 16
    @Environment(\.isEnabled) private var enabled
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.b(size, .semibold)).lineLimit(1).minimumScaleFactor(0.8)
            .padding(.horizontal, 12)
            .frame(maxWidth: .infinity, minHeight: height)
            .foregroundStyle(kind == .brand ? .white : kind == .ink ? Theme.onInk : Theme.ink)
            .background(!enabled && kind != .line && kind != .soft ? Theme.muted.opacity(0.5) : kind == .brand ? Theme.brand : kind == .ink ? Theme.ink : kind == .soft ? Theme.fill : Theme.surface, in: Capsule())
            .overlay { if kind == .line { Capsule().stroke(Theme.line) } }
            .opacity(configuration.isPressed ? 0.85 : 1)
            .contentShape(Capsule())
    }
}

// MARK: - หน้าสองช่อง: รายการซ้าย รายละเอียดขวา

/// ช่องขวาของหน้าสองช่อง: จำว่าเปิดหน้าไหนอยู่
@MainActor @Observable
final class Pane {
    private(set) var id: String?
    /// true = หน้านั้นมี NavigationStack ของตัวเองแล้ว (แชท)
    private(set) var ownStack = false
    private(set) var view: AnyView?

    func open(_ id: String, ownStack: Bool = false, @ViewBuilder _ view: () -> some View) {
        self.view = AnyView(view())
        self.ownStack = ownStack
        self.id = id
    }

    /// หน้าที่เปิดไว้ให้ก่อนผู้ใช้เลือกเอง
    func first(_ id: String, @ViewBuilder _ view: () -> some View) {
        if self.id == nil { open(id, view) }
    }
}

/// จอแคบ = NavigationStack ธรรมดา · จอกว้าง = รายการค้างไว้ซ้าย เปิดหน้าย่อยในช่องขวา
/// split: false = หน้านี้ยังไม่มีอะไรให้แบ่งช่อง (เช่น ยังไม่ได้เข้าสู่ระบบ)
struct SplitStack<Root: View>: View {
    var split = true
    let empty: String
    let icon: String
    @ViewBuilder let root: () -> Root
    @Environment(\.screen) private var screen
    @State private var pane = Pane()

    var body: some View {
        if screen.wide && split {
            HStack(spacing: Screen.gap) {
                NavigationStack { root().toolbar(.hidden, for: .navigationBar) }
                    .environment(\.pane, pane)
                    .environment(\.screen, screen.resized(screen.list))
                    .panel()
                    .frame(width: screen.list)
                PaneDetail(pane: pane, empty: empty, icon: icon)
                    .environment(\.inPane, true)
                    .environment(\.screen, screen.resized(screen.pane - screen.list - Screen.gap))
                    .panel(Theme.bgSoft)
                    .frame(maxWidth: .infinity)
            }
            .padding(.horizontal, Screen.edge)
        } else {
            NavigationStack { root().appDestinations().toolbar(.hidden, for: .navigationBar) }
        }
    }
}

private struct PaneDetail: View {
    let pane: Pane
    let empty: String
    let icon: String
    var body: some View {
        if let id = pane.id, let view = pane.view {
            Group {
                if pane.ownStack { view } else { NavigationStack { view.appDestinations() } }
            }
            .id(id)
        } else {
            VStack(spacing: 12) {
                Image(systemName: icon).font(.system(size: 34)).foregroundStyle(Theme.muted)
                Text(empty).font(.kSubheadline).foregroundStyle(Theme.muted)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
    }
}

/// ลิงก์เปิดหน้าอื่น: อยู่ในรายการซ้ายของหน้าสองช่อง = เปิดในช่องขวา · ที่อื่น = NavigationLink ตามปกติ
struct PaneLink<Destination: View, Label: View>: View {
    let id: String
    /// ใช้ช่องขวาเต็มความกว้าง (หน้าที่แบ่งช่องเอง) · false = คอลัมน์อ่านกลางช่อง
    var full = false
    @ViewBuilder let destination: () -> Destination
    @ViewBuilder let label: () -> Label
    @Environment(\.pane) private var pane

    var body: some View {
        if let pane {
            PaneButton(pane: pane, id: id, full: full, destination: destination, label: label)
        } else {
            NavigationLink(destination: destination, label: label)
        }
    }
}

extension PaneLink where Destination == RoutePage {
    init(_ route: Route, @ViewBuilder label: @escaping () -> Label) {
        self.init(id: route.id, destination: { RoutePage(route: route) }, label: label)
    }
}

private struct PaneButton<Destination: View, Label: View>: View {
    let pane: Pane
    let id: String
    let full: Bool
    let destination: () -> Destination
    let label: () -> Label

    var body: some View {
        let on = pane.id == id
        Button {
            pane.open(id) { if full { destination() } else { destination().readable() } }
        } label: {
            label()
                .frame(maxWidth: .infinity, alignment: .leading)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .paneRow(on)
        .accessibilityAddTraits(on ? .isSelected : [])
    }
}

extension View {
    /// กรอบรอบการ์ดที่กำลังเปิดอยู่ในช่องขวา
    func ring(_ on: Bool) -> some View {
        overlay { if on { RoundedRectangle(cornerRadius: Theme.radius, style: .continuous).stroke(Theme.brand, lineWidth: 2) } }
    }

    /// แถวใน List ที่กำลังเปิดอยู่ในช่องขวา
    func paneRow(_ on: Bool) -> some View {
        listRowBackground(on ? Theme.brandTint : Color(uiColor: .secondarySystemGroupedBackground))
    }
}

private struct CheckoutPush: ViewModifier {
    @Binding var shop: String?
    @Environment(\.pane) private var pane
    func body(content: Content) -> some View {
        content
            .onChange(of: shop) { _, id in
                guard let pane, let id else { return }
                pane.open(Route.checkout(id).id) { CheckoutView(shopId: id) }
                shop = nil
            }
            .navigationDestination(isPresented: Binding(get: { pane == nil && shop != nil }, set: { if !$0 { shop = nil } })) {
                if let shop { CheckoutView(shopId: shop) }
            }
    }
}

extension View {
    /// สั่งอีกครั้งแล้วไปหน้าจ่าย: ในรายการซ้าย = เปิดช่องขวา · ที่อื่น = เลื่อนหน้าใหม่
    func opensCheckout(_ shop: Binding<String?>) -> some View { modifier(CheckoutPush(shop: shop)) }
}

// MARK: - การ์ดหลายคอลัมน์

private struct ColumnItem: LayoutValueKey { static let defaultValue = false }

extension View {
    /// ชิ้นที่วางเรียงเป็นคอลัมน์ได้บนจอกว้าง (การ์ด) · ชิ้นอื่นกว้างเต็มแถว
    func columnItem() -> some View { layoutValue(key: ColumnItem.self, value: true) }
}

/// เรียงการ์ดลงคอลัมน์ที่สั้นที่สุด · ชิ้นที่ไม่ใช่การ์ด (คำอธิบาย ปุ่ม ตัวกรอง) กินเต็มแถวและคั่นชุดการ์ด
struct CardColumns: Layout {
    var minWidth: CGFloat = 320
    var spacing: CGFloat = 14
    var most = 4

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        // HStack ลองถามด้วยความกว้างอนันต์ด้วย: ต้องได้เลขจริงเสมอ
        let w = min(max(proposal.replacingUnspecifiedDimensions(by: CGSize(width: minWidth, height: 0)).width, 1), 10_000)
        return CGSize(width: w, height: frames(w, subviews).map(\.maxY).max() ?? 0)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        for (v, f) in zip(subviews, frames(bounds.width, subviews)) {
            v.place(at: CGPoint(x: bounds.minX + f.minX, y: bounds.minY + f.minY), proposal: ProposedViewSize(width: f.width, height: f.height))
        }
    }

    private func frames(_ width: CGFloat, _ subviews: Subviews) -> [CGRect] {
        let fit = min(most, max(1, Int((width + spacing) / (minWidth + spacing))))
        var out = [CGRect](repeating: .zero, count: subviews.count)
        var y: CGFloat = 0
        var i = 0
        while i < subviews.count {
            if !subviews[i][ColumnItem.self] {
                let h = subviews[i].sizeThatFits(ProposedViewSize(width: width, height: nil)).height
                out[i] = CGRect(x: 0, y: y, width: width, height: h)
                // ชิ้นที่ว่างเปล่า (เช่น ไม่มีข้อผิดพลาด) ไม่เว้นช่อง
                if h > 0 { y += h + spacing }
                i += 1
                continue
            }
            var end = i
            while end < subviews.count, subviews[end][ColumnItem.self] { end += 1 }
            let n = min(fit, end - i)
            let w = max(1, (width - spacing * CGFloat(n - 1)) / CGFloat(n))
            var tops = [CGFloat](repeating: y, count: n)
            for k in i ..< end {
                let c = tops.indices.min { tops[$0] < tops[$1] - 0.5 } ?? 0
                let h = subviews[k].sizeThatFits(ProposedViewSize(width: w, height: nil)).height
                out[k] = CGRect(x: CGFloat(c) * (w + spacing), y: tops[c], width: w, height: h)
                tops[c] += h + spacing
            }
            y = tops.max() ?? y
            i = end
        }
        return out
    }
}

/// รายการการ์ดยาว ๆ ที่สร้างเฉพาะแถวที่เห็น: จอแคบเรียงลงมา จอกว้างเป็นตาราง
struct CardGrid<Content: View>: View {
    var minWidth: CGFloat = 320
    var spacing: CGFloat = 12
    @ViewBuilder let content: () -> Content
    @Environment(\.screen) private var screen
    var body: some View {
        if screen.wide {
            LazyVGrid(columns: [GridItem(.adaptive(minimum: minWidth), spacing: spacing, alignment: .top)], spacing: spacing, content: content)
        } else {
            LazyVStack(spacing: spacing, content: content)
        }
    }
}

// MARK: - ถามก่อนทำ

/// iPhone = แผ่นเลือกจากล่างจอ · iPad = กล่องกลางจอ (แผ่นเลือกบน iPad จะลอยชี้กลางหน้าและไม่มีปุ่มยกเลิก)
extension View {
    @ViewBuilder
    func confirm<A: View, M: View>(_ title: String, isPresented: Binding<Bool>, @ViewBuilder actions: @escaping () -> A, @ViewBuilder message: @escaping () -> M) -> some View {
        if UIDevice.current.userInterfaceIdiom == .pad {
            alert(title, isPresented: isPresented, actions: actions, message: message)
        } else {
            confirmationDialog(title, isPresented: isPresented, titleVisibility: .visible, actions: actions, message: message)
        }
    }

    @ViewBuilder
    func confirm<A: View>(_ title: String, isPresented: Binding<Bool>, @ViewBuilder actions: @escaping () -> A) -> some View {
        if UIDevice.current.userInterfaceIdiom == .pad {
            alert(title, isPresented: isPresented, actions: actions)
        } else {
            confirmationDialog(title, isPresented: isPresented, titleVisibility: .visible, actions: actions)
        }
    }
}
