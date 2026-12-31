import SwiftUI

/// แอปร้านค้า "กินแถวนี้ ร้านค้า": รับออเดอร์ แชท เมนู และหน้าจัดการร้านทั้งหมด (เจ้าของร้าน + พนักงาน)
@main
struct KinTaewNeeShopApp: App {
    @StateObject private var session = Session()
    @StateObject private var store = ShopStore()
    @StateObject private var router = Router()
    @StateObject private var updater = AppUpdateChecker()

    @Environment(\.openURL) private var openURL
    @Environment(\.scenePhase) private var scenePhase

    init() { AppFonts.register() }

    private var widgetKey: String { "\(store.shop?.isOpen ?? false)-\(store.newOrders)-\(store.activeJobs)-\(store.orders?.filter { $0.status == "preparing" }.count ?? 0)" }

    @ViewBuilder
    private var root: some View {
        // เวอร์ชันเก่ากว่าขั้นต่ำที่หลังบ้านตั้ง = หน้าให้อัปเดตแทนทั้งแอป
        if let rule = updater.required {
            UpdateRequiredView(rule: rule) { await updater.check() }
        } else {
            #if DEBUG
            if WidgetGallery.on { WidgetGallery() } else { RootView() }
            #else
            RootView()
            #endif
        }
    }

    var body: some Scene {
        WindowGroup {
            root
                // ต้องอยู่ก่อน environmentObject: แถบย้อนกลับใช้ store โหลดออเดอร์ใหม่
                .modifier(UndoPlace())
                .environmentObject(session)
                .environmentObject(store)
                .environmentObject(router)
                .tint(Theme.brand)
                .font(.kBody)
                .foregroundStyle(Theme.ink)
                .overlay { ToastPlace() }
                .task { await session.start() }
                .sheet(item: $updater.offer) { r in UpdateOfferView(rule: r) { updater.offer = nil } }
                .task { await updater.check() }
                // วิดเจ็ต: ขอกุญแจเมื่อมีร้านแล้ว และโหลดใหม่เมื่อจำนวนเปลี่ยน
                .onChange(of: store.shop?.approved) { _, ok in if ok == true { Task { await WidgetSync.shared.ensure() } } }
                .onChange(of: widgetKey) { _, k in WidgetSync.shared.changed(k) }
                .onChange(of: scenePhase) { _, phase in
                    if phase == .background { WidgetSync.shared.reload() }
                    if phase == .active { Task { await updater.check() } }
                    if phase == .active, store.shop?.approved == true { Task { await WidgetSync.shared.ensure() } }
                }
                // ปุ่มบน Dynamic Island และหน้าจอล็อกของคนส่ง
                .onOpenURL { url in
                    if ShopWidgetView.isBoard(url) { return router.reset() }
                    guard let link = JobLink(url) else { return }
                    if let map = link.map { openURL(map) } else { router.show(job: link.id) }
                }
        }
    }
}
