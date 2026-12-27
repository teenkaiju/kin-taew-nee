import SwiftUI

@main
struct KinTaewNeeApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate
    @Environment(\.scenePhase) private var scenePhase
    @StateObject private var session = Session()
    @StateObject private var cart = CartStore()
    @StateObject private var favorites = FavoritesStore()
    @AppStorage(AppTheme.storageKey) private var theme = AppTheme.system.rawValue
    @StateObject private var updater = AppUpdateChecker()

    init() { AppFonts.register() }

    var body: some Scene {
        WindowGroup {
            Group {
                // เวอร์ชันเก่ากว่าขั้นต่ำที่หลังบ้านตั้ง = หน้าให้อัปเดตแทนทั้งแอป
                if let rule = updater.required {
                    UpdateRequiredView(rule: rule) { await updater.check() }
                } else {
                    #if DEBUG
                    if SlipReadCheck.on { SlipReadCheck() } else if WidgetGallery.on { WidgetGallery() } else if LiveGallery.kind != nil { LiveGallery() } else { RootView() }
                    #else
                    RootView()
                    #endif
                }
            }
            .environmentObject(session)
            .environmentObject(cart)
            .environmentObject(favorites)
            .tint(Theme.ink)
            .font(.kBody)
            .preferredColorScheme(AppTheme(rawValue: theme)?.scheme)
            .task {
                await session.start()
                await PushManager.shared.refresh()
            }
            .sheet(item: $updater.offer) { r in UpdateOfferView(rule: r) { updater.offer = nil } }
            .task { await updater.check() }
            .onChange(of: scenePhase) { _, phase in
                if phase == .active {
                    Task { await PushManager.shared.refresh() }
                    Task { await updater.check() }
                    if session.isLoggedIn { Task { await WidgetSync.shared.ensure() } }
                } else if phase == .background {
                    WidgetSync.shared.reload()
                }
            }
            .onChange(of: session.user?.id) { _, id in
                if id != nil {
                    Task { await PushManager.shared.upload() }
                    Task { await WidgetSync.shared.ensure() }
                }
            }
        }
    }
}
