import SwiftUI

/// แอปร้านค้า "กินแถวนี้ ร้านค้า": รับออเดอร์ แชท เมนู และหน้าจัดการร้านทั้งหมด (เจ้าของร้าน + พนักงาน)
@main
struct KinTaewNeeShopApp: App {
    @StateObject private var session = Session()
    @StateObject private var store = ShopStore()
    @StateObject private var router = Router()

    @Environment(\.openURL) private var openURL

    init() { AppFonts.register() }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(session)
                .environmentObject(store)
                .environmentObject(router)
                .tint(Theme.brand)
                .font(.kBody)
                .foregroundStyle(Theme.ink)
                .overlay { ToastPlace() }
                .task { await session.start() }
                // ปุ่มบน Dynamic Island และหน้าจอล็อกของคนส่ง
                .onOpenURL { url in
                    guard let link = JobLink(url) else { return }
                    if let map = link.map { openURL(map) } else { router.show(job: link.id) }
                }
        }
    }
}
