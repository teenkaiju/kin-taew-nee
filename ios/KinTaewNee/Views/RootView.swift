import SwiftUI

/// ทางเข้าแอป: แท็บ + หน้าต้อนรับ ข้อกำหนด และตัวเลขแชทที่ยังไม่อ่าน
struct RootView: View {
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var favorites: FavoritesStore
    @AppStorage("ktn.welcome") private var welcomeSeen = false
    @State private var tab = 0
    /// จำนวนแชทที่ร้านตอบแล้วยังไม่ได้อ่าน (ตัวเลขบนแท็บแชท)
    @State private var chatUnread = 0
    /// เวลาข้อความล่าสุดที่รู้แล้ว · nil = เพิ่งเปิดแอป (ไม่ดังย้อนหลัง)
    @State private var chatSeenAt: Int?
    /// ชื่อเล่นที่เพิ่งกรอกครั้งแรก · มีค่า = ขึ้นหน้า "พร้อมแล้ว" ก่อนเข้าแอป
    @State private var hello: String?
    /// หน้าที่บังไว้ล่าสุด (ใช้วาดต่อระหว่างเลื่อนปิด)
    @State private var lastGate: Gate = .welcome
    @StateObject private var orders = OrdersStore()
    @StateObject private var chrome = TabChrome()
    @StateObject private var finder = Finder()
    @StateObject private var loc = LocationProvider(held: true)
    /// หน้าเปิดแอป: รู้ว่าใครใช้อยู่และร้านหน้าแรกมาแล้ว หรือครบ 5 วินาที
    @State private var waited = false
    private var opening: Bool { !waited && !(session.loaded && (chrome.homeReady || gate != nil || tab != 0)) }
    /// หน้าที่เปิดจากปุ่มบนแจ้งเตือนสด
    @State private var linked: Route?
    /// หน้าต่างกลางจอหลังเปิดแอป (HomeExtras.popup)
    @State private var popup: (HomePopup, UIImage?)?
    /// อยู่หน้าแรกจริง ๆ ไม่มีหน้าอื่นบังหรือซ้อน
    private var atHome: Bool { session.loaded && gate == nil && !opening && tab == 0 && linked == nil && !chrome.hidden(0) }
    @Environment(\.openURL) private var openURL
    @EnvironmentObject private var cart: CartStore

    /// หน้าที่ต้องผ่านก่อนใช้แอป อยู่ในฉากเดียวกันทั้งหมด จึงสลับต่อกันได้ไม่กระพริบ
    private var gate: Gate? {
        #if DEBUG
        if let g = Gate.forced { return g }
        #endif
        guard session.loaded else { return nil }
        if !session.isLoggedIn { return welcomeSeen ? nil : .welcome }
        if session.needsTerms { return .terms }
        if session.needsProfile { return .profile }
        return hello == nil ? nil : .done
    }

    /// แตะวิดเจ็ต
    private func open(_ link: WidgetLink) {
        HomeExtras.shared.fromLink = true
        switch link {
        case .home: linked = nil; tab = 0
        case .spin: linked = nil; tab = 1
        case .shop(let id): linked = .shop(id)
        case .again(let order):
            guard session.isLoggedIn else { return }
            Task { if let shop = await Reorder.fill(cart, orderId: order) { linked = .checkout(shop) } }
        }
    }

    private var base: some View {
        ScreenReader { MainTabs(tab: $tab, chatUnread: chatUnread) }
        .clearHeader()
        .environmentObject(orders)
        .environmentObject(chrome)
        .environmentObject(finder)
        .environmentObject(loc)
        .sensoryFeedback(.selection, trigger: tab)
        .overlay {
            if let (p, image) = popup {
                HomePopupView(popup: p, image: image) { target in
                    switch target {
                    case .route(let r): linked = r
                    case .tab(let i): tab = i
                    case .none: break
                    }
                } close: { withAnimation(.easeIn(duration: 0.18)) { popup = nil } }
                .transition(.opacity)
            }
        }
        .task(id: atHome) {
            guard atHome, let got = await HomeExtras.shared.popup(), atHome else { return }
            HomeExtras.shared.shown(got.0)
            popup = got
        }
        .overlay { if opening { SplashView().transition(.opacity) } }
        .animation(.easeOut(duration: 0.25), value: opening)
        .task {
            try? await Task.sleep(nanoseconds: SlowNetBar.after)
            waited = true
        }
        .onChange(of: opening) { _, on in if !on { waited = true } }
    }

    // แบ่งสองช่วง: ต่อกันยาวเกินแล้ว Xcode ตรวจชนิดไม่ทัน
    var body: some View {
        base
        .fullScreenCover(isPresented: Binding(get: { gate != nil }, set: { _ in })) {
            GateView(gate: gate ?? lastGate, nick: hello ?? "") { welcomeSeen = true } onSave: { hello = $0 } onDone: { hello = nil }
        }
        .onChange(of: gate, initial: true) { _, g in if let g { lastGate = g } }
        // ปุ่มบน Dynamic Island และหน้าจอล็อก
        .onOpenURL { url in
            HomeExtras.shared.fromLink = true
            if let link = WidgetLink(url) { return open(link) }
            switch LiveLink(url) {
            case .page(let route)?: linked = route
            case .outside(let maps)?: openURL(maps)
            case .slip(let id)?:
                SlipAsk.shared.order = id
                if !SlipAsk.shared.visible.contains(id) { linked = .order(id) }
            case .qr(let id, let renew)?:
                if renew { SlipAsk.shared.renew = id }
                if !SlipAsk.shared.visible.contains(id) { linked = .order(id) }
            case nil: break
            }
        }
        .fullScreenCover(item: $linked) { LiveLinkPage(route: $0).environmentObject(orders).environmentObject(chrome).environmentObject(finder).environmentObject(loc) }
        // กล่องขอตำแหน่งของ iOS ต้องไม่เด้งทับหน้าต้อนรับหรือข้อตกลง
        .onChange(of: session.loaded && gate == nil && !opening, initial: true) { _, open in loc.held = !open }
        .task(id: session.user?.id) {
            if session.isLoggedIn { await favorites.load() } else { favorites.reset() }
        }
        .onChange(of: session.user?.id) { _, _ in orders.reset() }
        .task(id: "\(session.user?.id ?? "")-\(tab)-\(orders.pokes)") {
            // ออเดอร์ที่กำลังทำ: ตัวเลขบนแท็บและแถบหน้าแรก
            if session.isLoggedIn { await orders.watch() }
        }
        .task(id: "\(session.user?.id ?? "")-\(tab)") {
            // ดูแชทที่ยังไม่อ่านทุก 20 วินาที (ออกจากระบบ = ไม่แสดง)
            while !Task.isCancelled {
                if session.isLoggedIn,
                   let r: ChatUnreadResponse = try? await APIClient.shared.get("/chats/unread") {
                    chatUnread = r.chats + (r.asks ?? 0) + ((r.team ?? 0) > 0 ? 1 : 0) // ห้องทีมงานนับเป็นหนึ่งแชท
                    let at = max(r.latest?.at ?? 0, r.latestAsk?.at ?? 0)
                    if let seen = chatSeenAt, at > seen { Sounds.shared.play(.chat) }
                    chatSeenAt = max(chatSeenAt ?? 0, at)
                } else if !session.isLoggedIn {
                    chatUnread = 0
                    chatSeenAt = nil
                }
                try? await Task.sleep(nanoseconds: 20_000_000_000)
            }
        }
        .onReceive(NotificationCenter.default.publisher(for: UIApplication.willEnterForegroundNotification)) { _ in
            orders.poke()
            Task { await session.reload() }
        }
    }
}

/// 5 แท็บ (หน้าแรก · จับฉลาก · ออเดอร์ · แชท · บัญชี) แจ้งเตือนอยู่ที่ปุ่มกระดิ่งหน้าแรก
/// จอแคบ = แถบล่าง · จอกว้าง (iPad) = แถบบน (TopBar) ในทุกแท็บ หน้าร้านและหน้าจ่ายเงินเลื่อนทับทั้งจอ
private struct MainTabs: View {
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var orders: OrdersStore
    @EnvironmentObject private var chrome: TabChrome
    @Environment(\.screen) private var screen
    @Binding var tab: Int
    let chatUnread: Int
    @State private var resets: [Int: Int] = [:]

    private var items: [RailItem] {
        [
            RailItem(id: 0, title: "หน้าแรก", icon: Image(systemName: "house")),
            RailItem(id: 1, title: "จับฉลาก", icon: Image("PintoTab")),
            RailItem(id: 2, title: "ออเดอร์", icon: Image(systemName: "receipt"), badge: screen.wide ? 0 : orders.active.count),
            RailItem(id: 3, title: "แชท", icon: Image(systemName: "bubble.left.and.bubble.right"), badge: chatUnread),
            RailItem(id: 4, title: "บัญชี", icon: Image(systemName: "person")),
        ]
    }

    var body: some View {
        // TabView ตัวเดียวกันทั้งจอแคบและกว้าง: ย่อ/ขยายหน้าต่างแล้วยังอยู่แท็บเดิม
        TabView(selection: $tab) {
            ForEach(items) { i in
                page(i.id)
                    .id(resets[i.id, default: 0])
                    .tint(Theme.ink)
                    .toolbar(systemBar && !chrome.hidden(i.id) ? .visible : .hidden, for: .tabBar)
                    .tabItem { Label { Text(i.title) } icon: { i.icon } }
                    .badge(i.badge)
                    .tag(i.id)
            }
        }
        .tint(Theme.brandText)
        // มือถือก่อน iOS 26: แถบล่างวาดเอง (แผ่นเลื่อนตามแท็บ) ซ่อนเมื่อเปิดหน้าซ้อน
        .overlay(alignment: .bottom) {
            if !screen.wide && !GlassBar.system {
                PhoneTabBar(items: items, selected: tab, hidden: chrome.hidden(tab), onTap: pick)
                    .ignoresSafeArea(.keyboard, edges: .bottom)
            }
        }
        .onChange(of: tab, initial: true) { _, t in chrome.current = t }
        .onAppear { chrome.select = { t in if t != tab { pick(t) } } }
    }

    /// iPhone iOS 26 ขึ้นไป: แถบแก้วของระบบ
    private var systemBar: Bool { GlassBar.system && !screen.wide }

    /// แตะแท็บเดิมซ้ำ = กลับหน้าแรกของแท็บ
    private func pick(_ t: Int) {
        if t == tab { resets[t, default: 0] += 1 } else {
            chrome.current = t
            tab = t
        }
    }

    private func bar(_ i: Int) -> TopBar {
        TopBar(items: items, selected: i, onTap: pick)
    }

    /// จอกว้าง: แถบบนอยู่ในหน้าแรกของแต่ละแท็บ หน้าที่เลื่อนต่อไปมีหัวของตัวเอง
    private func stack<C: View>(_ i: Int, @ViewBuilder _ content: () -> C) -> some View {
        NavigationStack {
            if screen.wide {
                VStack(spacing: 0) { bar(i); content() }
                    .background(Theme.bgSoft.ignoresSafeArea())
                    .toolbar(.hidden, for: .navigationBar)
                    .appDestinations()
            } else {
                content().tabRoot(i).appDestinations()
            }
        }
    }

    private func split<C: View>(_ i: Int, _ empty: String, _ icon: String, @ViewBuilder _ root: @escaping () -> C) -> some View {
        VStack(spacing: 0) {
            if screen.wide { bar(i) }
            SplitStack(split: session.user != nil, empty: empty, icon: icon) { root().tabRoot(i) }.id(session.user?.id)
        }
        .background { if screen.wide { Theme.bgSoft.ignoresSafeArea() } }
    }

    @ViewBuilder
    private func page(_ i: Int) -> some View {
        switch i {
        case 0: stack(0) { HomeView() }
        case 1: stack(1) { SpinView(tab: true) }
        case 2: stack(2) { if screen.wide && session.isLoggedIn { WideOrders() } else { OrdersListView() } }.id(session.user?.id)
        case 3: split(3, "เลือกแชทจากรายการด้านซ้าย", "bubble.left.and.bubble.right") { ChatsListView() }
        default: split(4, "เลือกจากรายการด้านซ้าย", "person") { AccountView() }
        }
    }
}

private enum Gate: String {
    case welcome, terms, profile, done
    #if DEBUG
    /// เปิดหน้านั้นค้างไว้ถ่ายภาพ: -ktn.gate terms
    static let forced = UserDefaults.standard.string(forKey: "ktn.gate").flatMap { Gate(rawValue: $0) }
    #endif
}

private struct GateView: View {
    let gate: Gate
    let nick: String
    let onBrowse: () -> Void
    let onSave: (String) -> Void
    let onDone: () -> Void

    var body: some View {
        Group {
            switch gate {
            case .welcome: LoginView(onBrowse: onBrowse)
            case .terms: TermsView()
            case .profile: HelloView(onSave: onSave)
            case .done: AuthDone(title: nick.isEmpty ? "พร้อมแล้ว" : "พร้อมแล้ว \(nick)", sub: "วันนี้กินอะไรดี", button: "ไปหน้าแรก", action: onDone)
            }
        }
        .transition(.opacity)
        .animation(.easeOut(duration: 0.2), value: gate)
    }
}
