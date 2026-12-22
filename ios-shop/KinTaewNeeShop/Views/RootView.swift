import SwiftUI

/// ทางเข้าแอป: เข้าสู่ระบบ → ข้อกำหนด → ชื่อ → เลือกเปิดร้าน/เข้าร่วมร้าน → แท็บตามบทบาท
struct RootView: View {
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var store: ShopStore
    @EnvironmentObject private var router: Router
    @Environment(\.scenePhase) private var phase

    var body: some View {
        content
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

/// แท็บล่างตามบทบาท
/// เจ้าของ: ออเดอร์ แชท เมนู เพิ่มเติม · หน้าร้าน: ออเดอร์ แชท ของหมด เพิ่มเติม · พนักงานส่ง: งานส่ง เพิ่มเติม
/// ร้านรออนุมัติ: สถานะ เมนู ข้อมูลร้าน
struct ShopTabs: View {
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var store: ShopStore
    @EnvironmentObject private var router: Router

    var body: some View {
        if let shop = store.shop {
            TabView(selection: $router.tab) {
                if store.role == .delivery {
                    stack($router.home) { DeliveriesView() }
                        .tabItem { Label("งานส่ง", systemImage: "bicycle") }.tag(AppTab.home)
                    more
                } else if !shop.approved {
                    stack($router.home) { PendingView() }
                        .tabItem { Label("สถานะ", systemImage: "doc.text") }.tag(AppTab.home)
                    stack($router.menu) { MenuView() }
                        .tabItem { Label("เมนู", systemImage: "fork.knife") }.tag(AppTab.menu)
                    stack($router.more) { PendingMore() }
                        .tabItem { Label("เพิ่มเติม", systemImage: "ellipsis") }.tag(AppTab.more)
                } else {
                    stack($router.home) { OrdersView() }
                        .tabItem { Label("ออเดอร์", systemImage: "list.clipboard") }.tag(AppTab.home)
                        .badge(store.newOrders)
                    stack($router.chat) { ChatsView() }
                        .tabItem { Label("แชท", systemImage: "bubble.left.and.bubble.right") }.tag(AppTab.chat)
                        .badge(store.chatUnread + (store.isOwner ? store.supportUnread : 0))
                    if store.role == .front {
                        stack($router.menu) { SoldOutPage() }
                            .tabItem { Label("ของหมด", systemImage: "fork.knife") }.tag(AppTab.menu)
                    } else {
                        stack($router.menu) { MenuView() }
                            .tabItem { Label("เมนู", systemImage: "fork.knife") }.tag(AppTab.menu)
                    }
                    more
                }
            }
        }
    }

    private var more: some View {
        stack($router.more) { MoreView() }
            .tabItem { Label("เพิ่มเติม", systemImage: "ellipsis") }.tag(AppTab.more)
            .badge(session.unread + (store.isOwner ? store.supportUnread + store.refundsPending : 0))
    }

    private func stack<V: View>(_ path: Binding<[Route]>, @ViewBuilder _ root: () -> V) -> some View {
        NavigationStack(path: path) { root().shopDestinations() }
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
