import SwiftUI

/// 5 แท็บล่าง (หน้าแรก · จับฉลาก · ออเดอร์ · แชท · บัญชี) แจ้งเตือนอยู่ที่ปุ่มกระดิ่งหน้าแรก
struct RootView: View {
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var favorites: FavoritesStore
    @AppStorage("ktn.welcome") private var welcomeSeen = false
    @State private var tab = 0
    /// จำนวนแชทที่ร้านตอบแล้วยังไม่ได้อ่าน (ตัวเลขบนแท็บแชท)
    @State private var chatUnread = 0

    var body: some View {
        TabView(selection: $tab) {
            NavigationStack { HomeView().appDestinations() }
                .tabItem { Label("หน้าแรก", systemImage: "house") }
                .tag(0)
            NavigationStack { SpinView().appDestinations() }
                .tabItem { Label("จับฉลาก", systemImage: "rectangle.on.rectangle.angled") }
                .tag(1)
            NavigationStack { OrdersListView().appDestinations() }
                .tabItem { Label("ออเดอร์", systemImage: "receipt") }
                .tag(2)
            NavigationStack { ChatsListView().appDestinations() }
                .tabItem { Label("แชท", systemImage: "bubble.left.and.bubble.right") }
                .badge(chatUnread)
                .tag(3)
            NavigationStack { AccountView().appDestinations() }
                .tabItem { Label("บัญชี", systemImage: "person") }
                .tag(4)
        }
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
        .task(id: "\(session.user?.id ?? "")-\(tab)") {
            // ดูแชทที่ยังไม่อ่านทุก 20 วินาที (ออกจากระบบ = ไม่แสดง)
            while !Task.isCancelled {
                if session.isLoggedIn,
                   let r: ChatUnreadResponse = try? await APIClient.shared.get("/chats/unread") {
                    chatUnread = r.chats
                } else if !session.isLoggedIn {
                    chatUnread = 0
                }
                try? await Task.sleep(nanoseconds: 20_000_000_000)
            }
        }
        .onReceive(NotificationCenter.default.publisher(for: UIApplication.willEnterForegroundNotification)) { _ in
            Task { await session.reload() }
        }
    }
}

/// หน้าต้อนรับครั้งแรก (เหมือน WelcomePage ของเว็บ)
struct WelcomeView: View {
    let onDone: () -> Void
    @State private var showLogin = false

    var body: some View {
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
