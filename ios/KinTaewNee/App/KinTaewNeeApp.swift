import SwiftUI

@main
struct KinTaewNeeApp: App {
    @StateObject private var session = Session()
    @StateObject private var cart = CartStore()
    @StateObject private var favorites = FavoritesStore()

    init() { AppFonts.register() }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(session)
                .environmentObject(cart)
                .environmentObject(favorites)
                .tint(Theme.ink)
                .font(.kBody)
                .task { await session.start() }
        }
    }
}
