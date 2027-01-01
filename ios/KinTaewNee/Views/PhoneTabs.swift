import SwiftUI

/// แถบล่างของมือถือ: มีอันเดียวอยู่นอกเนื้อหา แผ่นส้มอ่อนจึงเลื่อนไปหาแท็บที่แตะได้ · ตัวเลขเด้งเฉพาะตอนเพิ่ม
struct PhoneTabBar: View {
    static let height: CGFloat = 60
    let items: [RailItem]
    let selected: Int
    let hidden: Bool
    let onTap: (Int) -> Void
    @Environment(\.accessibilityReduceMotion) private var still

    var body: some View {
        HStack(spacing: 0) { ForEach(items) { i in button(i) } }
            .background(alignment: .topLeading) {
                GeometryReader { g in
                    let w = g.size.width / CGFloat(max(1, items.count))
                    Capsule().fill(Theme.brandTint)
                        .frame(width: 60, height: 34)
                        .offset(x: w * CGFloat(items.firstIndex { $0.id == selected } ?? 0) + (w - 60) / 2, y: 6)
                        .animation(still ? nil : Motion.slide, value: selected)
                }
            }
            .frame(height: Self.height)
            .overlay(alignment: .top) { RowLine() }
            .background { Theme.surface.ignoresSafeArea(edges: .bottom) }
            .offset(y: hidden && !still ? Self.height + 60 : 0)
            .opacity(hidden && still ? 0 : 1)
            .animation(Motion.slide, value: hidden)
            .allowsHitTesting(!hidden)
            .accessibilityHidden(hidden)
            .accessibilityElement(children: .contain)
            .accessibilityLabel("เมนูหลัก")
    }

    private func button(_ i: RailItem) -> some View {
        let on = i.id == selected
        return Button { onTap(i.id) } label: {
            VStack(spacing: 5) {
                i.icon.font(.system(size: 20, weight: .medium)).frame(width: 26, height: 26)
                    .overlay(alignment: .topLeading) { TabBadge(count: i.badge).offset(x: 17, y: -6) }
                Text(i.title).font(.noto(11, .caption2, .semibold)).lineLimit(1).minimumScaleFactor(0.8)
            }
            .foregroundStyle(on ? Theme.brandText : Theme.muted)
            .padding(.top, 10)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(i.title + (i.badge > 0 ? " \(i.badge) รายการ" : ""))
        .accessibilityAddTraits(on ? .isSelected : [])
    }
}

/// ตัวเลขบนแท็บ: เพิ่มขึ้น = เด้งจาก .3 · ลดลงหรือหมด = เปลี่ยนเฉย ๆ
private struct TabBadge: View {
    let count: Int
    @State private var shown: CGFloat = 1
    @Environment(\.accessibilityReduceMotion) private var still
    var body: some View {
        if count > 0 {
            Text(count > 99 ? "99+" : "\(count)")
                .font(.system(size: 11, weight: .bold)).monospacedDigit().foregroundStyle(.white)
                .padding(.horizontal, 5).frame(minWidth: 18, minHeight: 18)
                .background(Theme.brand, in: Capsule())
                .fixedSize()
                .scaleEffect(shown)
                .onAppear { pop() }
                .onChange(of: count) { old, now in if now > old { pop() } }
        }
    }

    private func pop() {
        guard !still else { return }
        shown = 0.3
        withAnimation(Motion.spring) { shown = 1 }
    }
}

extension Theme {
    /// ส้มสำหรับตัวหนังสือและไอคอน (โหมดมืดสว่างขึ้นให้อ่านออก)
    static let brandText = Color(light: 0xC2410C, dark: 0xFB923C)
}

// MARK: - ซ่อนแถบล่างเมื่อเปิดหน้าซ้อน

@MainActor
final class TabChrome: ObservableObject {
    /// แท็บที่กำลังเปิดหน้าซ้อนอยู่
    @Published private var pushed: Set<Int> = []
    private var shown: [Int: UUID] = [:]
    var current = 0
    /// สลับแท็บจากในหน้า (เช่น การ์ดเขย่าปิ่นโตในหน้าแรก)
    var select: ((Int) -> Void)?
    /// หน้าแรกมีอะไรให้ดูแล้ว (ร้านมาแล้วหรือบอกว่าโหลดไม่ได้) · หน้าเปิดแอปรออันนี้
    @Published var homeReady = false
    func hidden(_ tab: Int) -> Bool { pushed.contains(tab) }

    func root(_ tab: Int, _ view: UUID, visible: Bool) {
        if visible {
            shown[tab] = view
            if pushed.contains(tab) { pushed.remove(tab) }
        } else if tab == current, shown[tab] == view {
            // สลับแท็บก็ทำให้หน้าแรกของแท็บเดิมหายจากจอ แต่ไม่ใช่การเปิดหน้าซ้อน
            pushed.insert(tab)
        }
    }
}

extension View {
    /// หน้าแรกของแต่ละแท็บ: เว้นที่ให้แถบล่าง และบอกแถบล่างเมื่อมีหน้าอื่นมาซ้อน
    func tabRoot(_ id: Int) -> some View { modifier(TabRoot(id: id)) }
}

private struct TabRoot: ViewModifier {
    let id: Int
    @Environment(\.screen) private var screen
    @EnvironmentObject private var chrome: TabChrome
    func body(content: Content) -> some View {
        content
            .safeAreaInset(edge: .bottom, spacing: 0) {
                Color.clear.frame(height: screen.wide ? 0 : PhoneTabBar.height)
            }
            .background { RootWatch { [chrome, id] view, on in chrome.root(id, view, visible: on) } }
    }
}

/// รู้ตั้งแต่เริ่มเลื่อน (ไม่ใช่หลังเลื่อนจบแบบ onDisappear)
private struct RootWatch: UIViewControllerRepresentable {
    let onChange: (UUID, Bool) -> Void
    func makeUIViewController(context: Context) -> Watcher { Watcher() }
    func updateUIViewController(_ c: Watcher, context: Context) { c.onChange = onChange }

    final class Watcher: UIViewController {
        var onChange: ((UUID, Bool) -> Void)?
        private let id = UUID()
        private func tell(_ on: Bool) { DispatchQueue.main.async { [self] in onChange?(id, on) } }
        override func viewDidLoad() {
            super.viewDidLoad()
            view.isUserInteractionEnabled = false
            view.backgroundColor = .clear
        }
        override func viewWillAppear(_ animated: Bool) {
            super.viewWillAppear(animated)
            tell(true)
        }
        override func viewWillDisappear(_ animated: Bool) {
            super.viewWillDisappear(animated)
            tell(false)
        }
    }
}

// MARK: - แถบออเดอร์ที่กำลังทำ (หน้าแรก)

/// ลอยเหนือแถบล่างเมื่อมีออเดอร์ค้าง · แยกเป็น view ของตัวเอง ออเดอร์อัปเดตแล้วรายการร้านไม่ต้องวาดใหม่
struct OrderStatusBar: View {
    @EnvironmentObject private var orders: OrdersStore

    var body: some View {
        if let o = orders.hero {
            let d = orders.details[o.id]
            NavigationLink(value: Route.order(o.id)) {
                HStack(spacing: 12) {
                    Pinto(tiers: Pinto.tiers(o.status), ink: .white, fill: Color(hex: 0xFB923C), done: Color(hex: 0x78716C), empty: Color(hex: 0x57534E), height: 44)
                    VStack(alignment: .leading, spacing: 0) {
                        Text(title(o)).font(.noto(15, .callout, .bold)).foregroundStyle(.white).lineLimit(1)
                        if let s = sub(o, d) { Text(s).font(.kFootnote).foregroundStyle(Color(hex: 0xE7E5E4)).lineLimit(1) }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    Text(o.unpaid ? "จ่ายเงิน" : "ดู").font(.noto(15, .callout, .bold)).foregroundStyle(Color(hex: 0xFDBA74))
                }
                .padding(.leading, 14).padding(.trailing, 18)
                .frame(minHeight: 60)
                .background(Theme.heroBg, in: Capsule())
                .overlay(Capsule().strokeBorder(.white.opacity(0.12)))
                .shadow(color: .black.opacity(0.2), radius: 11, y: 8)
            }
            .buttonStyle(PressDown())
            .padding(.horizontal, 12).padding(.bottom, 10)
            .transition(.move(edge: .bottom).combined(with: .opacity))
            .accessibilityElement(children: .combine)
            .accessibilityHint("เปิดออเดอร์")
        }
    }

    private func title(_ o: OrderRow) -> String {
        switch o.status {
        case "pending_payment", "awaiting_slip": "\(o.shopName) \(OrderWords.title(o.status, method: o.method))"
        case "slip_review": "รอ\(o.shopName)รับออเดอร์"
        case "ready": "อาหารพร้อมแล้ว"
        default: "\(o.shopName)\(OrderWords.title(o.status, method: o.method))"
        }
    }

    private func sub(_ o: OrderRow, _ d: OrderDetail?) -> String? {
        if o.unpaid { return baht(o.total) }
        if o.status == "ready", let code = o.pickupCode { return "รหัส \(code) ที่\(o.shopName)" }
        var parts = [OrderWords.queue(d?.queue?.no ?? o.queueNo)]
        if o.status == "preparing", let q = d?.queue { parts.append(q.aheadText) }
        let s = parts.compactMap { $0 }.joined(separator: " ")
        return s.isEmpty ? nil : s
    }
}
