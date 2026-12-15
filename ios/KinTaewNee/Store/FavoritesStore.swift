import Foundation

/// ร้านโปรด (GET /favorites · PUT/DELETE /favorites/:shopId) + เมนูโปรด (GET /account/favorites · PUT/DELETE /account/favorite-menus/:id) ต้องล็อกอิน
@MainActor
final class FavoritesStore: ObservableObject {
    @Published private(set) var ids: Set<String> = []
    @Published private(set) var menuIds: Set<String> = []
    /// false = เซิร์ฟเวอร์ยังไม่มี API เมนูโปรด → ซ่อนปุ่มหัวใจที่เมนู
    @Published private(set) var menusAvailable = false

    func load() async {
        if let r: FavoritesResponse = try? await APIClient.shared.get("/favorites") { ids = Set(r.shopIds) }
        if let f = try? await APIClient.shared.getIfAvailable("/account/favorites", as: AccountFavorites.self) {
            menuIds = Set(f.menus.map(\.id))
            menusAvailable = true
        }
    }

    /// เก็บ/เอาออกเมนูโปรด เห็นผลทันที บันทึกไม่สำเร็จก็คืนค่าเดิม
    func toggleMenu(_ menuId: String) {
        let on = !menuIds.contains(menuId)
        if on { menuIds.insert(menuId) } else { menuIds.remove(menuId) }
        Task {
            do {
                let path = "/account/favorite-menus/\(menuId)"
                if on { try await APIClient.shared.put(path) } else { try await APIClient.shared.delete(path) }
            } catch {
                if on { menuIds.remove(menuId) } else { menuIds.insert(menuId) }
            }
        }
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

    func reset() { ids = []; menuIds = []; menusAvailable = false }
}
