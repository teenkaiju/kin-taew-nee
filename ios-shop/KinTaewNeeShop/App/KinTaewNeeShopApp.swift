import SwiftUI

/// แอปร้านค้า "กินแถวนี้ ร้านค้า": รับออเดอร์ แชท เมนู และหน้าจัดการร้านทั้งหมด (เจ้าของร้าน + พนักงาน)
@main
struct KinTaewNeeShopApp: App {
    @StateObject private var session = Session()
    @StateObject private var store = ShopStore()
    @StateObject private var router = Router()

    init() { AppFonts.register() }

    var body: some Scene {
        WindowGroup {
            KitDemo(shop: true).frame(width: ProcessInfo.processInfo.environment["KITLAND"] != nil ? 1194 : nil, height: ProcessInfo.processInfo.environment["KITLAND"] != nil ? 834 : nil).scaleEffect(ProcessInfo.processInfo.environment["KITLAND"] != nil ? 0.66 : 1)
                .environmentObject(session)
                .environmentObject(store)
                .environmentObject(router)
                .tint(Theme.brand)
                .font(.kBody)
                .foregroundStyle(Theme.ink)
                .overlay { ToastPlace() }
                .task { await session.start() }
        }
    }
}
