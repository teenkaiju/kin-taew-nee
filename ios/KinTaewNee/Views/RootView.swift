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
    @StateObject private var orders = OrdersStore()
    @StateObject private var chrome = TabChrome()

    var body: some View {
        ScreenReader { MainTabs(tab: $tab, chatUnread: chatUnread) }
        .environmentObject(orders)
        .environmentObject(chrome)
        .sensoryFeedback(.selection, trigger: tab)
        .fullScreenCover(isPresented: Binding(get: { session.loaded && !session.isLoggedIn && !welcomeSeen }, set: { _ in })) {
            WelcomeView { welcomeSeen = true }
        }
        .sheet(isPresented: Binding(get: { session.needsTerms || session.needsProfile }, set: { _ in })) {
            Group {
                if session.needsTerms { TermsView() } else { ProfileEditView(required: true) }
            }
            .interactiveDismissDisabled()
        }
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
                    chatUnread = r.chats
                    let at = r.latest?.at ?? 0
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
/// จอแคบ = แถบล่าง · จอกว้าง (iPad) = แถบซ้าย ออเดอร์ แชท บัญชีเป็นสองช่อง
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
            RailItem(id: 2, title: "ออเดอร์", icon: Image(systemName: "receipt"), badge: orders.active.count),
            RailItem(id: 3, title: "แชท", icon: Image(systemName: "bubble.left.and.bubble.right"), badge: chatUnread),
            RailItem(id: 4, title: "บัญชี", icon: Image(systemName: "person")),
        ]
    }

    var body: some View {
        HStack(spacing: 0) {
            if screen.wide {
                SideRail(items: items, selected: tab, onTap: pick)
            }
            // TabView ตัวเดียวกันทั้งจอแคบและกว้าง: ย่อ/ขยายหน้าต่างแล้วยังอยู่แท็บเดิม
            TabView(selection: $tab) {
                ForEach(items) { i in
                    page(i.id)
                        .id(resets[i.id, default: 0])
                        .toolbar(.hidden, for: .tabBar)
                        .tabItem { Label { Text(i.title) } icon: { i.icon } }
                        .badge(i.badge)
                        .tag(i.id)
                }
            }
        }
        // มือถือ: แถบล่างวาดเอง (แผ่นเลื่อนตามแท็บ) ซ่อนเมื่อเปิดหน้าซ้อน
        .overlay(alignment: .bottom) {
            if !screen.wide {
                PhoneTabBar(items: items, selected: tab, hidden: chrome.hidden(tab), onTap: pick)
                    .ignoresSafeArea(.keyboard, edges: .bottom)
            }
        }
        .onChange(of: tab, initial: true) { _, t in chrome.current = t }
        .onAppear { chrome.select = { t in if t != tab { pick(t) } } }
    }

    /// แตะแท็บเดิมซ้ำ = กลับหน้าแรกของแท็บ
    private func pick(_ t: Int) {
        if t == tab { resets[t, default: 0] += 1 } else {
            chrome.current = t
            tab = t
        }
    }

    @ViewBuilder
    private func page(_ i: Int) -> some View {
        let user = session.user?.id
        switch i {
        case 0: NavigationStack { HomeView().tabRoot(0).appDestinations() }
        case 1: NavigationStack { SpinView(tab: true).tabRoot(1).appDestinations() }
        case 2: SplitStack(split: user != nil, empty: "เลือกออเดอร์จากรายการด้านซ้าย", icon: "receipt") { OrdersListView().tabRoot(2) }.id(user)
        case 3: SplitStack(split: user != nil, empty: "เลือกแชทจากรายการด้านซ้าย", icon: "bubble.left.and.bubble.right") { ChatsListView().tabRoot(3) }.id(user)
        default: SplitStack(split: user != nil, empty: "เลือกจากรายการด้านซ้าย", icon: "person") { AccountView().tabRoot(4) }.id(user)
        }
    }
}

/// หน้าต้อนรับครั้งแรก (เหมือน WelcomePage ของเว็บ)
struct WelcomeView: View {
    let onDone: () -> Void
    @State private var showLogin = false

    var body: some View {
        if UIDevice.current.userInterfaceIdiom == .pad { tablet } else { PhoneLogin(onBrowse: onDone, onDone: onDone) }
    }

    private var tablet: some View {
        VStack(spacing: 20) {
            Spacer()
            Image("Logo")
                .resizable()
                .frame(width: 112, height: 112)
                .clipShape(RoundedRectangle(cornerRadius: 28))
            Text("กินแถวนี้").font(.kLargeTitle.bold()).foregroundStyle(Theme.heroText)
            Text("สั่งอาหารร้านหลัง มจพ.\nรับที่ร้าน ให้ร้านส่ง หรือกินที่ร้าน")
                .multilineTextAlignment(.center)
                .foregroundStyle(Theme.heroText.opacity(0.8))
            VStack(alignment: .leading, spacing: 12) {
                feature("bag", "สั่งล่วงหน้า ไม่ต้องรอคิวหน้าร้าน")
                feature("qrcode", "จ่ายพร้อมเพย์ตรงกับร้าน แนบสลิปในแอป")
                feature("bell", "แจ้งเตือนเมื่ออาหารพร้อม")
            }
            .padding(.top, 8)
            Spacer()
            Button("เริ่มเลย") { showLogin = true }
                .buttonStyle(PrimaryButtonStyle(orange: true))
            Button("ดูร้านก่อน ไม่ต้องเข้าสู่ระบบ") { onDone() }
                .foregroundStyle(Theme.heroText)
                .padding(.bottom, 8)
        }
        .padding(24)
        .frame(maxWidth: 520)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Theme.heroBg)
        .sheet(isPresented: $showLogin, onDismiss: onDone) { LoginView() }
    }

    private func feature(_ icon: String, _ text: String) -> some View {
        Label(text, systemImage: icon)
            .foregroundStyle(Theme.heroText)
            .font(.kCallout)
    }
}
