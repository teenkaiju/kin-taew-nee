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
    /// ความกว้างรายการด้านซ้ายของหน้าแบบสองช่อง (แชท เพิ่มเติม)
    var list: CGFloat { window < 800 ? 292 : window < 1200 ? 330 : 370 }

    init() {}

    init(window: CGFloat) {
        self.window = window
        pane = window >= 700 ? window - Self.rail : window
    }
}

/// รายการด้านซ้ายของหน้าสองช่อง: แตะแล้วเปิดในช่องขวาแทนการเลื่อนหน้าใหม่ทับ
struct PaneList {
    let selected: Route?
    let open: (Route) -> Void
}

private struct ScreenKey: EnvironmentKey { static let defaultValue = Screen() }
private struct PaneListKey: EnvironmentKey { static let defaultValue: PaneList? = nil }

extension EnvironmentValues {
    var screen: Screen {
        get { self[ScreenKey.self] }
        set { self[ScreenKey.self] = newValue }
    }
    var paneList: PaneList? {
        get { self[PaneListKey.self] }
        set { self[PaneListKey.self] = newValue }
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

// MARK: - แถบซ้าย (แทนแถบล่างของมือถือ)

struct RailItem: Identifiable {
    let tab: AppTab
    let title: String
    let icon: String
    var badge = 0
    var id: AppTab { tab }
}

struct SideRail: View {
    let items: [RailItem]
    @EnvironmentObject private var store: ShopStore
    @EnvironmentObject private var router: Router

    var body: some View {
        ScrollView(showsIndicators: false) {
            VStack(spacing: 8) {
                RemoteImage(path: store.shop?.imageUrl, icon: "storefront")
                    .frame(width: 48, height: 48)
                    .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                    .overlay(alignment: .bottomTrailing) {
                        if store.shop?.approved == true {
                            Circle().fill(store.shop?.isOpen == true ? Color(hex: 0x22C55E) : Theme.muted)
                                .frame(width: 12, height: 12)
                                .overlay(Circle().stroke(Theme.surface, lineWidth: 2.5))
                                .offset(x: 3, y: 3)
                        }
                    }
                    .padding(.top, 8).padding(.bottom, 10)
                ForEach(items) { i in button(i) }
            }
            .frame(width: Screen.rail)
        }
        .scrollBounceBehavior(.basedOnSize)
        .frame(width: Screen.rail)
        .background(Theme.surface.ignoresSafeArea())
        .overlay(alignment: .trailing) { Rectangle().fill(Theme.line).frame(width: 1).ignoresSafeArea() }
        .accessibilityElement(children: .contain)
        .accessibilityLabel("เมนูร้าน")
    }

    private func button(_ i: RailItem) -> some View {
        let on = router.tab == i.tab
        return Button {
            if on { router.pop(i.tab) } else { router.tab = i.tab }
        } label: {
            VStack(spacing: 4) {
                Image(systemName: i.icon).font(.system(size: 22, weight: on ? .semibold : .regular)).frame(height: 26)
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
        .buttonStyle(RowButtonStyle())
        .accessibilityLabel(i.title + (i.badge > 0 ? " \(i.badge) รายการใหม่" : ""))
        .accessibilityAddTraits(on ? .isSelected : [])
    }
}

// MARK: - หน้าสองช่อง: รายการซ้าย รายละเอียดขวา

/// จอแคบ = NavigationStack ธรรมดา · จอกว้าง = รายการค้างไว้ซ้าย เปิดหน้าย่อยในช่องขวา (path ตัวเดียวกัน หมุนจอแล้วยังอยู่หน้าเดิม)
struct SplitStack<Root: View>: View {
    @Binding var path: [Route]
    /// หน้าที่เปิดไว้ในช่องขวาเมื่อยังไม่ได้เลือก (nil = บอกให้เลือกจากรายการ)
    var first: Route?
    var empty = "เลือกจากรายการด้านซ้าย"
    var icon = "sidebar.left"
    @ViewBuilder let root: () -> Root
    @Environment(\.screen) private var screen

    var body: some View {
        if screen.wide {
            HStack(spacing: 0) {
                NavigationStack { root() }
                    .environment(\.paneList, PaneList(selected: path.first ?? first) { path = [$0] })
                    .environment(\.screen, resized(screen.list))
                    .frame(width: screen.list)
                Rectangle().fill(Theme.line).frame(width: 1).ignoresSafeArea()
                detail
                    .environment(\.screen, resized(screen.pane - screen.list - 1))
                    .frame(maxWidth: .infinity)
            }
        } else {
            NavigationStack(path: $path) { root().shopDestinations() }
        }
    }

    @ViewBuilder
    private var detail: some View {
        if let r = path.first ?? first {
            NavigationStack(path: Binding(get: { Array(path.dropFirst()) }, set: { path = [r] + $0 })) {
                RoutePage(route: r).shopDestinations()
            }
            .id(r)
        } else {
            VStack(spacing: 12) {
                Image(systemName: icon).font(.system(size: 34)).foregroundStyle(Theme.muted)
                Text(empty).font(.kSubheadline).foregroundStyle(Theme.muted)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(Theme.bgSoft.ignoresSafeArea())
        }
    }

    private func resized(_ w: CGFloat) -> Screen {
        var s = screen
        s.pane = w
        return s
    }
}

/// แถวที่เปิดหน้าอื่น: อยู่ในรายการซ้าย = เปิดช่องขวาและขึ้นกรอบว่าเลือกอยู่ · ที่อื่น = เลื่อนหน้าใหม่ตามปกติ
struct RouteLink<Label: View>: View {
    let route: Route
    var ring = true
    @ViewBuilder let label: () -> Label
    @Environment(\.paneList) private var pane

    var body: some View {
        if let pane {
            let on = pane.selected == route
            Button { pane.open(route) } label: {
                label().overlay { if on, ring { RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(Theme.brand, lineWidth: 2) } }
            }
            .accessibilityAddTraits(on ? .isSelected : [])
        } else {
            NavigationLink(value: route, label: label)
        }
    }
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
        let fit = max(1, Int((width + spacing) / (minWidth + spacing)))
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
            LazyVGrid(columns: [GridItem(.adaptive(minimum: minWidth), spacing: spacing, alignment: .top)], alignment: .leading, spacing: spacing, content: content)
        } else {
            LazyVStack(alignment: .leading, spacing: spacing, content: content)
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

    @ViewBuilder
    func confirm<T, A: View>(_ title: String, isPresented: Binding<Bool>, presenting: T?, @ViewBuilder actions: @escaping (T) -> A) -> some View {
        if UIDevice.current.userInterfaceIdiom == .pad {
            alert(title, isPresented: isPresented, presenting: presenting, actions: actions)
        } else {
            confirmationDialog(title, isPresented: isPresented, titleVisibility: .visible, presenting: presenting, actions: actions)
        }
    }
}
