import Observation
import SwiftUI

// จัดหน้าสำหรับ iPad (และหน้าต่างกว้างใน Split View / Stage Manager)
// ดูจากความกว้างหน้าต่างจริง ไม่ดูจากรุ่นเครื่อง: หน้าต่างแคบกว่า 700 ใช้หน้าตามือถือเดิมทุกอย่าง

struct Screen: Equatable {
    /// ความกว้างหน้าต่าง
    var window: CGFloat = 390
    /// ความกว้างของช่องที่หน้านี้อยู่ (หักแถบซ้ายและรายการด้านข้างแล้ว)
    var pane: CGFloat = 390

    static let rail: CGFloat = 88
    var wide: Bool { window >= 700 }
    /// ความกว้างรายการด้านซ้ายของหน้าแบบสองช่อง (ออเดอร์ แชท บัญชี)
    var list: CGFloat { window < 800 ? 300 : window < 1200 ? 340 : 380 }

    init() {}

    init(window: CGFloat) {
        self.window = window
        pane = window >= 700 ? window - Self.rail : window
    }

    func resized(_ w: CGFloat) -> Screen {
        var s = self
        s.pane = w
        return s
    }
}

private struct ScreenKey: EnvironmentKey { static let defaultValue = Screen() }
private struct PaneKey: EnvironmentKey { static let defaultValue: Pane? = nil }

extension EnvironmentValues {
    var screen: Screen {
        get { self[ScreenKey.self] }
        set { self[ScreenKey.self] = newValue }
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
    var body: some View {
        GeometryReader { g in
            content()
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .environment(\.screen, Screen(window: g.size.width))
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

// MARK: - แถบซ้าย (แทนแถบล่างของมือถือ)

struct RailItem: Identifiable {
    let id: Int
    let title: String
    let icon: Image
    var badge = 0
}

struct SideRail: View {
    let items: [RailItem]
    let selected: Int
    let onTap: (Int) -> Void

    var body: some View {
        ScrollView(showsIndicators: false) {
            VStack(spacing: 8) {
                Image("Logo").resizable().scaledToFit().frame(width: 48, height: 48)
                    .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                    .padding(.top, 8).padding(.bottom, 10)
                    .accessibilityHidden(true)
                ForEach(items) { i in button(i) }
            }
            .frame(width: Screen.rail)
        }
        .scrollBounceBehavior(.basedOnSize)
        .frame(width: Screen.rail)
        .background(Theme.surface.ignoresSafeArea())
        .overlay(alignment: .trailing) { Rectangle().fill(Theme.line).frame(width: 1).ignoresSafeArea() }
        .accessibilityElement(children: .contain)
        .accessibilityLabel("เมนูหลัก")
    }

    private func button(_ i: RailItem) -> some View {
        let on = selected == i.id
        return Button { onTap(i.id) } label: {
            VStack(spacing: 4) {
                i.icon.font(.system(size: 22, weight: on ? .semibold : .regular)).frame(height: 28)
                    .overlay(alignment: .topTrailing) {
                        if i.badge > 0 {
                            Text(i.badge > 99 ? "99+" : "\(i.badge)").font(.caption2.bold()).foregroundStyle(.white)
                                .padding(.horizontal, 5).frame(minWidth: 18, minHeight: 18)
                                .background(Theme.brand, in: Capsule()).fixedSize().offset(x: 13, y: -7)
                        }
                    }
                Text(i.title).font(.kCaption.weight(on ? .semibold : .medium)).lineLimit(1).minimumScaleFactor(0.8)
            }
            .foregroundStyle(on ? Theme.brandDark : Theme.muted)
            .frame(width: 72, height: 64)
            .background(on ? Theme.brandTint : .clear, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(i.title + (i.badge > 0 ? " \(i.badge) รายการใหม่" : ""))
        .accessibilityAddTraits(on ? .isSelected : [])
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
            HStack(spacing: 0) {
                NavigationStack { root() }
                    .environment(\.pane, pane)
                    .environment(\.screen, screen.resized(screen.list))
                    .frame(width: screen.list)
                Rectangle().fill(Theme.line).frame(width: 1).ignoresSafeArea()
                PaneDetail(pane: pane, empty: empty, icon: icon)
                    .environment(\.screen, screen.resized(screen.pane - screen.list - 1))
                    .frame(maxWidth: .infinity)
            }
        } else {
            NavigationStack { root().appDestinations() }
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
            .background(Theme.bgSoft.ignoresSafeArea())
        }
    }
}

/// ลิงก์เปิดหน้าอื่น: อยู่ในรายการซ้ายของหน้าสองช่อง = เปิดในช่องขวา · ที่อื่น = NavigationLink ตามปกติ
struct PaneLink<Destination: View, Label: View>: View {
    let id: String
    @ViewBuilder let destination: () -> Destination
    @ViewBuilder let label: () -> Label
    @Environment(\.pane) private var pane

    var body: some View {
        if let pane {
            PaneButton(pane: pane, id: id, destination: destination, label: label)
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
    let destination: () -> Destination
    let label: () -> Label

    var body: some View {
        let on = pane.id == id
        Button { pane.open(id) { destination().readable() } } label: {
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
        let w = proposal.replacingUnspecifiedDimensions(by: CGSize(width: minWidth, height: 0)).width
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
            let w = (width - spacing * CGFloat(n - 1)) / CGFloat(n)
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
