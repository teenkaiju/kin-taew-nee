import SwiftUI

/// ทางเข้าแอป: เข้าสู่ระบบ → ข้อกำหนด → ชื่อ → เลือกเปิดร้าน/เข้าร่วมร้าน → แท็บตามบทบาท
struct RootView: View {
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var store: ShopStore
    @EnvironmentObject private var router: Router
    @Environment(\.scenePhase) private var phase

    var body: some View {
        ScreenReader { content }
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

    @ViewBuilder
    private var content: some View {
        if !session.loaded {
            Splash()
        } else if session.offline {
            LoadingOrError(error: "เชื่อมต่ออินเทอร์เน็ตไม่ได้") { await session.reload() }.background(Theme.bgSoft)
        } else if !session.isLoggedIn {
            LoginView()
        } else if session.me?.needs?.terms != nil {
            TermsView(kind: .customer)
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

/// แท็บตามบทบาท: จอแคบ = แถบล่าง · จอกว้าง (iPad) = แถบซ้าย แชทกับเพิ่มเติมเป็นสองช่อง
/// เจ้าของ: ออเดอร์ แชท เมนู เพิ่มเติม · หน้าร้าน: ออเดอร์ แชท ของหมด เพิ่มเติม · พนักงานส่ง: งานส่ง เพิ่มเติม
/// ร้านรออนุมัติ: สถานะ เมนู ข้อมูลร้าน
struct ShopTabs: View {
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var store: ShopStore
    @EnvironmentObject private var router: Router
    @Environment(\.screen) private var screen

    private var pending: Bool { store.shop?.approved != true }

    private var items: [RailItem] {
        let more = RailItem(tab: .more, title: "เพิ่มเติม", icon: "ellipsis", badge: pending ? 0 : session.unread + (store.isOwner ? store.supportUnread + store.refundsPending : 0))
        if store.role == .delivery { return [RailItem(tab: .home, title: "งานส่ง", icon: "bicycle"), more] }
        let front = store.role == .front
        if pending {
            return [RailItem(tab: .home, title: "สถานะ", icon: "doc.text"), RailItem(tab: .menu, title: "เมนู", icon: "fork.knife"), more]
        }
        return [
            RailItem(tab: .home, title: "ออเดอร์", icon: "list.clipboard", badge: store.newOrders),
            RailItem(tab: .chat, title: "แชท", icon: "bubble.left.and.bubble.right", badge: store.chatUnread + (store.isOwner ? store.supportUnread : 0)),
            RailItem(tab: .menu, title: front ? "ของหมด" : "เมนู", icon: "fork.knife"),
            more,
        ]
    }

    var body: some View {
        if store.shop != nil {
            HStack(spacing: 0) {
                if screen.wide { SideRail(items: items) }
                // TabView ตัวเดียวกันทั้งจอแคบและกว้าง: ย่อ/ขยายหน้าต่างแล้วทุกแท็บยังอยู่ที่เดิม
                TabView(selection: $router.tab) {
                    ForEach(items) { i in
                        page(i.tab)
                            .toolbar(screen.wide ? .hidden : .automatic, for: .tabBar)
                            .tabItem { Label(i.title, systemImage: i.icon) }
                            .tag(i.tab)
                            .badge(i.badge)
                    }
                }
            }
        }
    }

    @ViewBuilder
    private func page(_ tab: AppTab) -> some View {
        switch tab {
        case .home:
            NavigationStack(path: $router.home) {
                Group {
                    if store.role == .delivery { DeliveriesView() } else if pending { PendingView() } else { OrdersView() }
                }
                .shopDestinations()
            }
        case .chat:
            SplitStack(path: $router.chat, empty: "เลือกแชทจากรายการด้านซ้าย", icon: "bubble.left.and.bubble.right") { ChatsView() }
        case .menu:
            NavigationStack(path: $router.menu) {
                Group { if store.role == .front { SoldOutPage() } else { MenuView() } }.shopDestinations()
            }
        case .more:
            SplitStack(path: $router.more, first: store.isOwner ? (pending ? .settings : .report) : .notifications) {
                if pending, store.role != .delivery { PendingMore() } else { MoreView() }
            }
        }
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
