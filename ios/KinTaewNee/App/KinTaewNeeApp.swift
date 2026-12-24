import SwiftUI

@main
struct KinTaewNeeApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate
    @Environment(\.scenePhase) private var scenePhase
    @StateObject private var session = Session()
    @StateObject private var cart = CartStore()
    @StateObject private var favorites = FavoritesStore()
    @AppStorage(AppTheme.storageKey) private var theme = AppTheme.system.rawValue

    init() { AppFonts.register() }

    var body: some Scene {
        WindowGroup {
            KitDemo(shop: false).frame(width: ProcessInfo.processInfo.environment["KITLAND"] != nil ? 1194 : nil, height: ProcessInfo.processInfo.environment["KITLAND"] != nil ? 834 : nil).scaleEffect(ProcessInfo.processInfo.environment["KITLAND"] != nil ? 0.66 : 1)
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
                .onChange(of: scenePhase) { _, phase in
                    if phase == .active { Task { await PushManager.shared.refresh() } }
                }
                .onChange(of: session.user?.id) { _, id in
                    if id != nil { Task { await PushManager.shared.upload() } }
                }
        }
    }
}
