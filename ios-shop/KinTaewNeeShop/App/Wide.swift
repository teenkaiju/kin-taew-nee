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
    /// ความกว้างรายการด้านซ้ายของหน้าแบบสองช่อง (แชท เพิ่มเติม)
    var list: CGFloat { window < 800 ? 270 : 290 }

    init() {}

    init(window: CGFloat) {
        self.window = window
        pane = window >= 700 ? window - Self.edge * 2 : window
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

// MARK: - ช่อง (พื้นขาว มุมบนโค้ง ยาวถึงขอบล่างจอ)

struct PanelShape: ViewModifier {
    var fill = Theme.surface
    var radius: CGFloat = 22
    var border = true
    private var shape: UnevenRoundedRectangle { UnevenRoundedRectangle(topLeadingRadius: radius, topTrailingRadius: radius, style: .continuous) }
    func body(content: Content) -> some View {
        content
            .background { shape.fill(fill).ignoresSafeArea(edges: .bottom) }
            .mask { shape.ignoresSafeArea(edges: .bottom) }
            .overlay { if border { shape.stroke(Theme.hair, lineWidth: 1).ignoresSafeArea(edges: .bottom).allowsHitTesting(false) } }
    }
}

extension View {
    func panel(_ fill: Color = Theme.surface, radius: CGFloat = 22, border: Bool = true) -> some View { modifier(PanelShape(fill: fill, radius: radius, border: border)) }
}

// MARK: - แถบบน (แทนแถบล่างของมือถือ): เมนูหลักเป็นแคปซูลเดียว ข้างๆ เป็นยอดวันนี้และปุ่มของร้าน

struct RailItem: Identifiable {
    let tab: AppTab
    let title: String
    let icon: String
    var badge = 0
    var id: AppTab { tab }
}

/// ตัวเลขบนแท็บ: เด้งตอนเพิ่ม
struct PopBadge: View {
    let count: Int
    @State private var scale: CGFloat = 1
    var body: some View {
        if count > 0 {
            Text(count > 99 ? "99+" : "\(count)").font(.noto(12, .caption, .semibold)).foregroundStyle(.white)
                .padding(.horizontal, 5).frame(minWidth: 20, minHeight: 20)
                .background(Theme.brand, in: Capsule()).fixedSize()
                .scaleEffect(scale)
                .onAppear(perform: pop)
                .onChange(of: count) { old, new in if new > old { pop() } }
        }
    }

    private func pop() {
        guard !Motion.reduced else { return }
        scale = 0.3
        withAnimation(.timingCurve(0.34, 1.56, 0.64, 1, duration: 0.35)) { scale = 1 }
    }
}

struct TopBar: View {
    let items: [RailItem]
    let onWalkin: () -> Void
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var store: ShopStore
    @EnvironmentObject private var router: Router
    @AppStorage(Chime.key) private var sound = true
    @AppStorage("ktn.shop.awake") private var awake = true
    @Namespace private var pill

    /// เต็ม → ตัดยอดวันนี้และย่อปุ่ม → เหลือชื่อเฉพาะแท็บที่เปิดอยู่
    private enum Fit: String { case full, medium, tight }

    private var approved: Bool { store.shop?.approved == true }
    private var staff: Bool { store.role == .front || store.role == .delivery }
    /// พนักงานหน้าร้านเข้าหน้าบัญชีจากชื่อตัวเองทางขวา
    private var tabs: [RailItem] { store.role == .front && approved ? items.filter { $0.tab != .more } : items }

    var body: some View {
        ViewThatFits(in: .horizontal) {
            row(.full)
            row(.medium)
            row(.tight)
        }
        .frame(height: 52)
        .padding(.horizontal, Screen.edge)
        .dynamicTypeSize(...DynamicTypeSize.large)
    }

    private func row(_ fit: Fit) -> some View {
        HStack(spacing: 8) {
            RemoteImage(path: store.shop?.imageUrl, icon: "storefront")
                .frame(width: 44, height: 44)
                .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
            HStack(spacing: 2) { ForEach(tabs) { i in tab(i, fit) } }
                .padding(2)
                .background(Theme.surface, in: Capsule())
                .overlay(Capsule().stroke(Theme.hair))
                .accessibilityElement(children: .contain)
                .accessibilityLabel("เมนูร้าน")
            if approved, fit == .full { today.padding(.leading, 8) }
            Spacer(minLength: 0)
            if approved, store.role != .delivery {
                if store.role == .front, store.shop?.isOpen == true { ShopMenu(front: true, compact: fit == .tight) }
                Button(action: onWalkin) {
                    HStack(spacing: 8) {
                        Image(systemName: "plus").font(.system(size: 16, weight: .semibold))
                        if fit == .full { Text("ขายหน้าร้าน") }
                    }
                    .capsule(width: fit == .full ? nil : 48)
                }
                .accessibilityLabel("ขายหน้าร้าน ออกเลขคิว")
                if store.isOwner { ShopMenu(front: false, compact: fit == .tight) }
            }
            if approved { soundMenu }
            if staff { person(fit) }
        }
        .buttonStyle(RowButtonStyle())
    }

    private func tab(_ i: RailItem, _ fit: Fit) -> some View {
        let on = router.tab == i.tab
        return Button {
            if on { router.pop(i.tab) } else { withAnimation(Motion.move) { router.tab = i.tab } }
        } label: {
            HStack(spacing: 7) {
                Image(systemName: i.icon).font(.system(size: 16, weight: .semibold))
                if fit != .tight || on { Text(i.title).font(.noto(15, .subheadline, .semibold)).lineLimit(1).fixedSize() }
                PopBadge(count: i.badge)
            }
            .foregroundStyle(on ? .white : Theme.ink)
            .padding(.horizontal, 14)
            .frame(height: 48)
            .background { if on { Capsule().fill(Theme.ink).matchedGeometryEffect(id: fit.rawValue, in: pill) } }
            .contentShape(Capsule())
        }
        .accessibilityLabel(i.title + (i.badge > 0 ? " \(i.badge) รายการใหม่" : ""))
        .accessibilityAddTraits(on ? .isSelected : [])
    }

    @ViewBuilder
    private var today: some View {
        if store.isOwner {
            if let s = store.stats {
                VStack(alignment: .leading, spacing: 0) {
                    Text("วันนี้ \(num(s.today)) ออเดอร์").font(.noto(14, .footnote, .medium)).foregroundStyle(Theme.muted)
                    Text(baht(s.salesToday ?? 0)).font(.noto(17, .headline, .bold)).contentTransition(.numericText())
                }
                .fixedSize()
                .accessibilityElement(children: .combine)
            }
        } else if store.role == .front {
            HStack(spacing: 7) {
                Circle().fill(store.shop?.isOpen == true ? Theme.online : Theme.muted).frame(width: 9, height: 9)
                Text(store.shop?.isOpen == true ? "ร้านเปิดอยู่" : "ร้านปิดอยู่").font(.noto(14, .footnote, .semibold))
            }
            .fixedSize()
        }
    }

    private var soundMenu: some View {
        Menu {
            Toggle(store.role == .delivery ? "เสียงเตือนงานใหม่" : "เสียงเตือนออเดอร์ใหม่", isOn: $sound)
            if store.role != .delivery { Toggle("เปิดหน้าจอค้างไว้", isOn: $awake) }
            Button("ลองเสียงเตือน", systemImage: "speaker.wave.2") { Chime.shared.play(.newOrder, force: true) }
        } label: {
            Image(systemName: sound ? "speaker.wave.2" : "speaker.slash").font(.system(size: 17, weight: .semibold))
                .foregroundStyle(sound ? Theme.ink : Theme.bad)
                .frame(width: 48, height: 48).background(Theme.surface, in: Circle())
        }
        .accessibilityLabel(sound ? "เสียงเตือนเปิดอยู่" : "เสียงเตือนปิดอยู่")
    }

    private func person(_ fit: Fit) -> some View {
        let name = session.user?.nickname ?? session.user?.name ?? "พนักงาน"
        return Button { router.tab = .more } label: {
            HStack(spacing: 8) {
                Initial(name: name, size: 34)
                if fit == .full {
                    VStack(alignment: .leading, spacing: 0) {
                        Text(name).font(.noto(14, .footnote, .bold)).lineLimit(1)
                        Text(store.role == .front ? "หน้าร้าน/ครัว" : "พนักงานส่ง").font(.noto(12, .caption)).foregroundStyle(Theme.muted)
                    }
                    .fixedSize()
                }
                if store.role == .front { PopBadge(count: session.unread) }
            }
            .foregroundStyle(Theme.ink)
            .padding(.leading, 7).padding(.trailing, fit == .full ? 16 : 7)
            .frame(height: 48)
            .background(Theme.surface, in: Capsule())
            .overlay(Capsule().stroke(router.tab == .more ? Theme.ink : Theme.hair))
        }
        .accessibilityLabel("บัญชีของ \(name)")
    }
}

extension View {
    /// ปุ่มแคปซูลขาวบนแถบบน สูง 48
    func capsule(width: CGFloat? = nil) -> some View {
        font(.noto(15, .subheadline, .semibold)).foregroundStyle(Theme.ink).lineLimit(1)
            .padding(.horizontal, width == nil ? 16 : 0)
            .frame(width: width, height: 48)
            .background(Theme.surface, in: Capsule())
            .overlay(Capsule().stroke(Theme.line))
            .fixedSize()
            .contentShape(Capsule())
    }
}

struct Initial: View {
    let name: String
    var size: CGFloat = 44
    var color = Theme.shop
    var body: some View {
        Text(String(name.first { $0.isLetter && !"เแโใไ".contains($0) } ?? name.first ?? "?"))
            .font(.noto(size * 0.42, .headline, .bold)).foregroundStyle(.white)
            .frame(width: size, height: size).background(color, in: Circle())
            .accessibilityHidden(true)
    }
}

/// เจ้าของ: เปิด/ปิดรับ + โหมดยุ่งในปุ่มเดียว · หน้าร้าน: โหมดยุ่งอย่างเดียว
struct ShopMenu: View {
    let front: Bool
    let compact: Bool
    @EnvironmentObject private var store: ShopStore
    @State private var closing = false

    var body: some View {
        if let shop = store.shop {
            TimelineView(.periodic(from: .now, by: 30)) { ctx in
                let now = Int(ctx.date.timeIntervalSince1970)
                let busy = shop.busy(now)
                Menu {
                    if !front {
                        if shop.isOpen {
                            Button("ปิดรับออเดอร์", systemImage: "lock") { closing = true }
                        } else {
                            Button("เปิดรับออเดอร์", systemImage: "lock.open") { Task { await store.toggleOpen() } }
                        }
                    }
                    if busy {
                        Button("เลิกโหมดยุ่ง กลับเป็นปกติ", systemImage: "arrow.uturn.backward") { send(["action": "clear"]) }
                    } else if shop.isOpen {
                        Section("ร้านยุ่ง บวกเวลาให้ลูกค้าเห็น 1 ชม.") {
                            Button("+10 นาที") { send(["action": "extra", "minutes": 10]) }
                            Button("+20 นาที") { send(["action": "extra", "minutes": 20]) }
                        }
                        if shop.acceptDelivery {
                            Section("พักร้านส่งชั่วคราว") {
                                Button("พักส่ง 15 นาที") { send(["action": "pause_delivery", "minutes": 15]) }
                                Button("พักส่ง 30 นาที") { send(["action": "pause_delivery", "minutes": 30]) }
                            }
                        }
                    }
                } label: {
                    HStack(spacing: 7) {
                        if front { Image(systemName: "clock").font(.system(size: 16, weight: .semibold)) } else {
                            Circle().fill(!shop.isOpen ? Theme.muted : busy ? Theme.amber : Theme.online).frame(width: 9, height: 9)
                        }
                        if !compact { Text(front ? (busy ? "ยุ่งอยู่" : "ร้านยุ่ง") : !shop.isOpen ? "ปิดอยู่" : busy ? "ร้านยุ่ง" : "เปิดรับ") }
                    }
                    .capsule(width: compact ? 48 : nil)
                }
                .accessibilityLabel(front ? "โหมดร้านยุ่ง" : shop.isOpen ? "ร้านเปิดรับออเดอร์อยู่ แตะเพื่อปิดหรือตั้งโหมดยุ่ง" : "ร้านปิดอยู่ แตะเพื่อเปิดรับออเดอร์")
            }
            .confirm("ปิดรับออเดอร์ชั่วคราว?", isPresented: $closing) {
                Button("ปิดรับออเดอร์", role: .destructive) { Task { await store.toggleOpen() } }
                Button("ยกเลิก", role: .cancel) {}
            } message: { Text("ลูกค้าเห็นร้านแต่สั่งไม่ได้ ออเดอร์ที่รับไว้แล้วยังทำต่อได้") }
        }
    }

    private func send(_ json: [String: Any?]) { Task { await store.busy(json) } }
}

/// เน็ตหลุด: บอกตั้งแต่กี่โมงและทำอะไรได้
struct OfflineBanner: View {
    let since: Int
    @EnvironmentObject private var store: ShopStore
    @Environment(\.screen) private var screen
    @State private var trying = false
    var body: some View {
        HStack(spacing: 14) {
            Image(systemName: "wifi.slash").font(.system(size: 24, weight: .semibold)).accessibilityHidden(true)
            (screen.roomy ? AnyLayout(HStackLayout(spacing: 16)) : AnyLayout(VStackLayout(alignment: .leading, spacing: 0))) {
                Text("เน็ตหลุดตั้งแต่ \(BKK.time(since))").font(.noto(20, .title3, .bold)).lineLimit(1).fixedSize()
                Text("ออเดอร์ใหม่ยังไม่เข้าเครื่องนี้ ลองเปิดเน็ตมือถือ หรือใช้เครื่องอื่นรับแทน").font(.noto(screen.roomy ? 15 : 13, .subheadline)).lineLimit(2)
            }
            Spacer(minLength: 0)
            Button {
                trying = true
                Task {
                    await store.loadOrders()
                    trying = false
                }
            } label: {
                Label(trying ? "กำลังลอง…" : "ลองต่อใหม่", systemImage: "arrow.clockwise").font(.noto(15, .subheadline, .semibold)).foregroundStyle(Theme.ink)
                    .padding(.horizontal, 16).frame(height: 46).background(.white, in: Capsule()).fixedSize()
            }
            .buttonStyle(RowButtonStyle())
            .disabled(trying)
        }
        .foregroundStyle(.white)
        .padding(.leading, 18).padding(.trailing, 10)
        .frame(minHeight: 64)
        .background(Theme.bad, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .padding(.horizontal, Screen.edge)
        .dynamicTypeSize(...DynamicTypeSize.xLarge)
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
            HStack(spacing: Screen.gap) {
                if !full {
                    NavigationStack { root().toolbar(.hidden, for: .navigationBar) }
                        .environment(\.paneList, PaneList(selected: path.first ?? first) { path = [$0] })
                        .environment(\.screen, resized(screen.list))
                        .panel()
                        .frame(width: screen.list)
                }
                Group { if ownPanels { detail } else { detail.panel(Theme.bgSoft) } }
                    .environment(\.screen, resized(full ? screen.pane : screen.pane - screen.list - Screen.gap))
                    .frame(maxWidth: .infinity)
            }
            .padding(.horizontal, Screen.edge)
        } else {
            NavigationStack(path: $path) { root().shopDestinations() }
        }
    }

    private var shown: Route? { path.first ?? first }
    /// หน้าพนักงานใช้ทั้งจอ (รายชื่อเป็นรายการซ้ายของตัวเอง)
    private var full: Bool { shown == .staff && path.count == 1 }
    /// หน้าที่แบ่งช่องเอง ไม่ต้องครอบอีกชั้น
    private var ownPanels: Bool {
        guard path.count <= 1 else { return false }
        if case .refund = shown { return true }
        return shown == .staff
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
    /// จำนวนคอลัมน์ตายตัว (nil = ตามที่ว่าง และการ์ดน้อยกว่าคอลัมน์จะขยายเต็มแถว)
    var columns: Int?
    var spacing: CGFloat = 14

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
        let fit = max(1, Int((width + spacing) / (minWidth + spacing)))
        // จำนวนคอลัมน์ตายตัว = ทุกชิ้นเป็นการ์ด
        let isCard = subviews.map { columns != nil || $0[ColumnItem.self] }
        var out = [CGRect](repeating: .zero, count: subviews.count)
        var y: CGFloat = 0
        var i = 0
        while i < subviews.count {
            if !isCard[i] {
                let h = subviews[i].sizeThatFits(ProposedViewSize(width: width, height: nil)).height
                out[i] = CGRect(x: 0, y: y, width: width, height: h)
                // ชิ้นที่ว่างเปล่า (เช่น ไม่มีข้อผิดพลาด) ไม่เว้นช่อง
                if h > 0 { y += h + spacing }
                i += 1
                continue
            }
            var end = i
            while end < subviews.count, isCard[end] { end += 1 }
            let n = columns ?? min(fit, end - i)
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
