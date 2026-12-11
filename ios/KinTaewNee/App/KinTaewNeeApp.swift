import SwiftUI

@main
struct KinTaewNeeApp: App {
    @StateObject private var session = Session()
    @StateObject private var cart = CartStore()
    @StateObject private var favorites = FavoritesStore()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(session)
                .environmentObject(cart)
                .environmentObject(favorites)
                .tint(Theme.brand)
                .task { await session.start() }
        }
    }
}
