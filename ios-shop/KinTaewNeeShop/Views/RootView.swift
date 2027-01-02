import SwiftUI

/// ทางเข้าแอป: เข้าสู่ระบบ → ข้อกำหนด → ชื่อ → เลือกเปิดร้าน/เข้าร่วมร้าน → แท็บตามบทบาท
struct RootView: View {
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var store: ShopStore
    @EnvironmentObject private var router: Router
    @Environment(\.scenePhase) private var phase

    var body: some View {
        ScreenReader { content }
            .clearHeader()
            .background { IslandGuard() }
            .task(id: session.user?.id) {
                store.reset()
                guard session.isLoggedIn else {
                    router.reset()
                    return
                }
                await store.load()
                #if DEBUG
                router.openLaunchPage()
                #endif
            }
            .task(id: phase) {
                guard phase == .active else { return }
                if session.isLoggedIn, store.phase == .ready { await store.load() }
                await store.pollLoop()
            }
    }

    #if DEBUG
    /// เปิดหน้าก่อนเข้าร้านค้างไว้ถ่ายภาพ: -ktn.gate register
    private static let gate = UserDefaults.standard.string(forKey: "ktn.gate")
    #endif

    @ViewBuilder
    private var content: some View {
        #if DEBUG
        switch Self.gate {
        case "login": LoginView()
        case "terms": TermsView(kind: .both)
        case "profile": ProfileView()
        case "choose": ChooseView()
        case "register": RegisterView {}
        case "join": JoinView {}
        case "email": EmailAuthView {}
        case "done": AuthDone(title: "เข้าร่วมร้านแล้ว", sub: "ข้าวมันไก่ป้าแดง", button: "ไปหน้างานส่ง") {}
        default: pages
        }
        #else
        pages
        #endif
    }

    @ViewBuilder
    private var pages: some View {
        if !session.loaded {
            Splash()
        } else if session.offline {
            LoadingOrError(error: "เชื่อมต่ออินเทอร์เน็ตไม่ได้") { await session.reload() }.background(Theme.bgSoft)
        } else if !session.isLoggedIn {
            LoginView()
        } else if session.me?.needs?.terms != nil {
            TermsView(kind: session.me?.needs?.shopTerms == true ? .both : .customer)
        } else if session.me?.needs?.profile == true {
            ProfileView()
        } else if session.me?.needs?.shopTerms == true {
            TermsView(kind: .shop)
        } else {
            switch store.phase {
            case .loading: Splash()
            case .failed(let m): LoadingOrError(error: m) { await store.load() }.background(Theme.bgSoft)
            case .none: ChooseView()
            case .ready: ShopTabs()
            }
        }
    }
}

struct Splash: View {
    var body: some View {
        VStack(spacing: 20) {
            Image("Logo").resizable().scaledToFit().frame(width: 96).clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
            ProgressView()
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Theme.bgSoft)
    }
}

/// แท็บตามบทบาท: จอแคบ = แถบล่าง · จอกว้าง (iPad) = แถบบน แชทกับเพิ่มเติมเป็นสองช่อง ออเดอร์ใหม่และตรวจสลิปขึ้นเต็มจอ
/// เจ้าของ: ออเดอร์ แชท เมนู แจ้งเตือน เพิ่มเติม · หน้าร้าน: ออเดอร์ แชท ของหมด แจ้งเตือน บัญชี · พนักงานส่ง: งานส่ง แชท แจ้งเตือน บัญชี
/// ร้านรออนุมัติ: สถานะ เมนู ข้อมูลร้าน
struct ShopTabs: View {
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var store: ShopStore
    @EnvironmentObject private var router: Router
    @Environment(\.screen) private var screen
    @StateObject private var desk = MoreDesk()
    @StateObject private var lanes = PhoneDesk()
    @State private var sheet: OrderSheet?

    private var pending: Bool { store.shop?.approved != true }

    private var items: [RailItem] {
        let more = RailItem(tab: .more, title: "เพิ่มเติม", icon: "ellipsis", badge: !pending && store.isOwner ? store.supportUnread + store.refundsPending : 0)
        let alerts = RailItem(tab: .alerts, title: "แจ้งเตือน", icon: "bell", badge: store.alertsUnread ?? session.unread)
        if store.role == .delivery {
            return [
                RailItem(tab: .home, title: screen.wide ? "งานส่งของฉัน" : "งานส่ง", icon: "bicycle", badge: store.activeJobs),
                RailItem(tab: .chat, title: "แชท", icon: "bubble.left.and.bubble.right", badge: store.jobsUnread),
                alerts,
                RailItem(tab: .more, title: "บัญชี", icon: "person"),
            ]
        }
        let front = store.role == .front
        if pending {
            return [RailItem(tab: .home, title: "สถานะ", icon: "doc.text"), RailItem(tab: .menu, title: "เมนู", icon: "fork.knife"), more]
        }
        return [
            RailItem(tab: .home, title: "ออเดอร์", icon: "list.clipboard", badge: store.newOrders),
            RailItem(tab: .chat, title: "แชท", icon: "bubble.left.and.bubble.right", badge: store.chatUnread + (store.isOwner ? store.supportUnread : 0)),
            RailItem(tab: .menu, title: front ? "ของหมด" : "เมนู", icon: "fork.knife"),
            alerts,
            front && !screen.wide ? RailItem(tab: .more, title: "บัญชี", icon: "person") : more,
        ]
    }

    var body: some View {
        if store.shop != nil {
            VStack(spacing: screen.wide ? 10 : 0) {
                if screen.wide {
                    TopBar(items: items) { sheet = .walkin }.padding(.top, 4)
                    if let since = store.offlineSince { OfflineBanner(since: since).transition(.move(edge: .top).combined(with: .opacity)) }
                }
                // TabView ตัวเดียวกันทั้งจอแคบและกว้าง: ย่อ/ขยายหน้าต่างแล้วทุกแท็บยังอยู่ที่เดิม
                TabView(selection: $router.tab) {
                    ForEach(items) { i in
                        page(i.tab)
                            .toolbar(GlassBar.system && !screen.wide && atRoot(i.tab) ? .visible : .hidden, for: .tabBar)
                            .tabItem { Label(i.title, systemImage: i.icon) }
                            .badge(i.badge)
                            .tag(i.tab)
                    }
                }
            }
            // มือถือก่อน iOS 26: แถบกระจกลอยทับเนื้อหา หน้าแรกของแท็บเว้นท้ายหน้าไว้ให้แล้ว (barRoom)
            .overlay {
                if showBar && !GlassBar.system {
                    PhoneBar(items: items, tab: $router.tab) { router.pop($0) }.glassDock()
                        .transition(Motion.reduced ? .opacity : .offset(y: 120).combined(with: .opacity))
                }
            }
            // แถบล่างอยู่ที่เดิมตอนแป้นพิมพ์ขึ้น (หน้าแรกของแท็บไม่มีช่องพิมพ์)
            .ignoresSafeArea(showBar ? .keyboard : [], edges: .bottom)
            .animation(Motion.quick, value: showBar)
            .accessibilityHidden(covered)
            .overlay { cover }
            .background(Theme.bgSoft.ignoresSafeArea())
            .animation(Motion.move, value: store.offlineSince)
            .orderSheets($sheet)
            .environmentObject(lanes)
            .onAppear {
                store.takeover = takesOrders
                pushSlip()
                fixTab()
            }
            .onChange(of: router.tab) { _, _ in fixTab() }
            .onChange(of: takesOrders) { _, on in store.takeover = on }
            .onChange(of: wideOrders) { _, _ in pushSlip() }
            .onChange(of: router.slip) { _, _ in pushSlip() }
            .onChange(of: store.incoming.isEmpty) { _, none in if !none { sheet = nil } }
        }
    }

    /// จอกว้างและดูแลออเดอร์ของร้านได้: ออเดอร์ใหม่และตรวจสลิปขึ้นเต็มจอ
    private var takesOrders: Bool { store.role != .delivery && !pending }
    private var wideOrders: Bool { screen.wide && takesOrders }
    private var covered: Bool { takesOrders && (!store.incoming.isEmpty || (wideOrders && router.slip != nil)) }

    /// มือถือ: แถบล่างอยู่เฉพาะหน้าแรกของแท็บ
    private var showBar: Bool {
        !screen.wide && atRoot(router.tab)
    }

    private func atRoot(_ tab: AppTab) -> Bool {
        switch tab {
        case .home: return router.home.isEmpty
        case .chat: return router.chat.isEmpty
        case .menu: return router.menu.isEmpty
        case .alerts: return router.alerts.isEmpty
        case .more: return router.more.isEmpty
        }
    }

    /// ร้านที่ยังไม่อนุมัติไม่มีแท็บแจ้งเตือน: เปิดเป็นหน้าในเพิ่มเติมแทน
    private func fixTab() {
        guard router.tab == .alerts, !items.contains(where: { $0.tab == .alerts }) else { return }
        router.tab = .more
        router.more = [.notifications]
    }

    /// มือถือตรวจสลิปเป็นหน้าที่เลื่อนเข้ามาในแท็บออเดอร์ (จอกว้างขึ้นเต็มจอ)
    private func pushSlip() {
        guard !screen.wide, let id = router.slip else { return }
        router.slip = nil
        router.tab = .home
        router.home = [.phone(.slip(id))]
    }

    @ViewBuilder
    private var cover: some View {
        if takesOrders, !store.incoming.isEmpty {
            if screen.wide { NewOrderScreen().transition(.opacity) } else { PhoneIncoming().environmentObject(lanes).transition(Motion.reduced ? .opacity : .move(edge: .bottom)) }
        } else if wideOrders, let id = router.slip { SlipScreen(id: id).id(id).transition(.opacity) }
    }

    @ViewBuilder
    private func page(_ tab: AppTab) -> some View {
        switch tab {
        case .home:
            NavigationStack(path: $router.home) {
                Group {
                    if store.role == .delivery { DeliveriesView() } else if pending { PendingView() } else { OrdersView() }
                }
                .barRoom()
                .shopDestinations()
            }
        case .chat:
            SplitStack(path: $router.chat, empty: "เลือกแชทจากรายการด้านซ้าย", icon: "bubble.left.and.bubble.right") {
                Group { if store.role == .delivery { JobChats() } else if screen.wide { ChatsView() } else { PhoneChats() } }.barRoom()
            }
        case .menu:
            NavigationStack(path: $router.menu) {
                Group {
                    if screen.wide { if store.role == .front { WideSoldOut() } else { WideMenu() } } else { PhoneMenu(edit: store.isOwner) }
                }
                .barRoom()
                .shopDestinations()
            }
        case .alerts:
            NavigationStack(path: $router.alerts) {
                Group { if screen.wide { NotificationsPage() } else { PhoneAlerts() } }.barRoom().shopDestinations()
            }
        case .more:
            SplitStack(path: $router.more, first: store.isOwner ? (pending ? .settings : desk.first ?? .report) : .account) {
                Group {
                    if pending, store.role != .delivery { PendingMore() } else if screen.wide { WideMore(desk: desk) } else if store.isOwner { PhoneMore(desk: desk) } else { PhoneMe(root: true) }
                }
                .barRoom()
            }
        }
    }
}

private extension View {
    /// หน้าแรกของแท็บบนมือถือ: เว้นท้ายหน้าให้แถบกระจกที่ลอยทับอยู่
    func barRoom() -> some View { modifier(BarRoom()) }
}

private struct BarRoom: ViewModifier {
    @Environment(\.screen) private var screen
    func body(content: Content) -> some View {
        content.safeAreaInset(edge: .bottom, spacing: 0) { Color.clear.frame(height: screen.wide ? 0 : GlassBar.room) }
    }
}

/// ร้านยังไม่อนุมัติ: หน้าเพิ่มเติมแบบสั้น
struct PendingMore: View {
    @EnvironmentObject private var session: Session
    var body: some View {
        Page(title: "เพิ่มเติม") {
            MoreRow(route: .settings, icon: "slider.horizontal.3", title: "ข้อมูลร้าน", sub: "เวลาเปิด-ปิด · ค่าส่ง · แผนที่ · รูป")
            MoreRow(route: .notifications, icon: "bell", title: "แจ้งเตือน", sub: "ผลการตรวจและข้อความจากทีมงาน", badge: session.unread)
            MoreRow(route: .support, icon: "questionmark.circle", title: "ติดต่อทีมงาน", sub: "ตอบในเวลาทำการ 9:00–21:00")
            AccountCard()
        }
    }
}
