import Foundation

/// ร้านโปรด (GET /favorites · PUT/DELETE /favorites/:shopId) ต้องล็อกอิน
@MainActor
final class FavoritesStore: ObservableObject {
    @Published private(set) var ids: Set<String> = []

    func load() async {
        if let r: FavoritesResponse = try? await APIClient.shared.get("/favorites") { ids = Set(r.shopIds) }
    }

    func toggle(_ shopId: String) {
        let on = !ids.contains(shopId)
        if on { ids.insert(shopId) } else { ids.remove(shopId) }
        Task {
            do {
                if on { try await APIClient.shared.put("/favorites/\(shopId)") } else { try await APIClient.shared.delete("/favorites/\(shopId)") }
            } catch {
                if on { ids.remove(shopId) } else { ids.insert(shopId) }
            }
        }
    }

    func reset() { ids = [] }
}
