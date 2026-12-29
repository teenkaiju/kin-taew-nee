import SwiftUI

/// หน้าที่เปิดต่อจากแท็บได้
enum Route: Hashable {
    case notifications, refunds, problems, reviews
    case promos, codes
    case report, payback, tokens, ads
    case staff, settings, holidays, tables
    /// เช็กเครื่องก่อนเปิดร้าน · ซ้อมรับออเดอร์ · โปสเตอร์ (ReadyViews.swift PosterView.swift)
    case ready, practice, poster
    case support, chatSettings
    case chat(String)
    /// ลูกค้าถามก่อนสั่ง
    case ask(String)
    /// จอกว้าง: คืนเงินทีละรายการ · บัญชี เสียง และหน้าจอ
    case refund(String), account
    /// กฎสโตร์ (SafetyViews.swift)
    case blocked, deleteAccount
    /// หน้าที่มีเฉพาะบนมือถือ (PhoneKit.swift)
    case phone(PhoneRoute)
}

enum AppTab: Hashable { case home, chat, menu, alerts, more }

@MainActor
final class Router: ObservableObject {
    @Published var tab: AppTab = .home
    @Published var home: [Route] = []
    @Published var chat: [Route] = []
    @Published var menu: [Route] = []
    @Published var alerts: [Route] = []
    @Published var more: [Route] = []
    /// จอกว้าง: ออเดอร์ที่กำลังตรวจสลิปเต็มจอ
    @Published var slip: String?

    #if DEBUG
    /// ถ่ายภาพหน้าจออัตโนมัติ: -ktn.open settings · เปิดหลังล็อกอินและโหลดร้านเสร็จ
    private var launchPage = UserDefaults.standard.string(forKey: "ktn.open")
    func openLaunchPage() {
        guard let s = launchPage else { return }
        launchPage = nil
        if s.hasPrefix("slip=") {
            slip = String(s.dropFirst(5))
            return
        }
        open(url: "/shop/" + (s == "orders" ? "" : s))
    }
    #endif

    /// งานส่งจากแจ้งเตือนสด: มือถือเปิดงานนั้นเต็มจอ · จอกว้างอยู่หน้างานส่ง
    func show(job id: String) {
        tab = .home
        home = UIDevice.current.userInterfaceIdiom == .pad ? [] : [.phone(.job(id))]
    }

    /// แตะแท็บเดิมซ้ำ = กลับหน้าแรกของแท็บ
    func pop(_ t: AppTab) {
        switch t {
        case .home: home = []
        case .chat: chat = []
        case .menu: menu = []
        case .alerts: alerts = []
        case .more: more = []
        }
    }

    func reset() {
        tab = .home
        home = []
        chat = []
        menu = []
        alerts = []
        more = []
        slip = nil
    }

    func openChat(_ orderId: String) {
        slip = nil
        tab = .chat
        chat = [.chat(orderId)]
    }

    /// เปิดหน้าตามลิงก์ของเว็บร้าน (แจ้งเตือนส่งมาเป็น "/shop/..." )
    func open(url: String) {
        if let q = url.range(of: "?ask=") {
            tab = .chat
            chat = [.ask(String(url[q.upperBound...].prefix { $0 != "&" }))]
            return
        }
        if let q = url.range(of: "chat="), url.contains("?") {
            let id = String(url[q.upperBound...].prefix { $0 != "&" })
            tab = .chat
            chat = [.chat(id)]
            return
        }
        let page = url.split(separator: "?").first.map(String.init)?.split(separator: "/").last.map(String.init) ?? "shop"
        switch page {
        case "chat": tab = .chat; chat = []
        case "menu": tab = .menu; menu = []
        case "more": tab = .more; more = []
        case "support": go(.support)
        case "refunds": go(.refunds)
        case "problems": go(.problems)
        case "reviews": go(.reviews)
        case "promos": go(.promos)
        case "discounts": go(.codes)
        case "report": go(.report)
        case "payback": go(.payback)
        case "tokens": go(.tokens)
        case "ads": go(.ads)
        case "staff": go(.staff)
        case "settings": go(.settings)
        case "holidays": go(.holidays)
        case "tables": go(.tables)
        case "ready": go(.ready)
        case "practice": go(.practice)
        case "poster": go(.poster)
        case "blocked": go(.blocked)
        case "delete": go(.deleteAccount)
        case "notifications": tab = .alerts; alerts = []
        default: tab = .home; home = []
        }
    }

    private func go(_ r: Route) {
        tab = .more
        more = [r]
    }
}

struct RoutePage: View {
    let route: Route
    @Environment(\.screen) private var screen
    @EnvironmentObject private var store: ShopStore

    var body: some View { if screen.wide { wide } else { phone } }

    /// มือถือ: หน้าที่ออกแบบใหม่ · ที่เหลือใช้หน้าเดียวกับจอกว้าง
    @ViewBuilder
    private var phone: some View {
        switch route {
        case .report: PhoneReport()
        case .reviews: PhoneReviews()
        case .refund(let id): PhoneRefund(id: id)
        case .account: PhoneMe()
        case .settings: if store.shop?.approved == true { PhoneSetup() } else { SettingsPage() }
        case .phone(.shopForm(let s)): SettingsPage(only: s).phoneBack(s.title)
        case .phone, .chat, .ask: wide
        default: wide.phoneBack()
        }
    }

    @ViewBuilder
    private var wide: some View {
        switch route {
        case .notifications: NotificationsPage()
        case .refunds: RefundsPage()
        case .problems: ProblemsPage()
        case .reviews: ReviewsPage()
        case .promos: DealsPage(tab: .promos)
        case .codes: DealsPage(tab: .codes)
        case .report: ReportPage()
        case .payback: PaybackPage()
        case .tokens: TokensPage()
        case .ads: AdsPage()
        case .staff: StaffPage()
        case .settings: SettingsPage()
        case .holidays: ClosuresPage()
        case .tables: TableQrPage()
        case .ready: ReadyPage()
        case .practice: PracticePage()
        case .poster: PosterPage()
        case .support: SupportPage()
        case .chatSettings: ChatSettingsPage()
        case .chat(let id): ChatRoom(orderId: id)
        case .ask(let id): AskRoom(id: id)
        case .refund(let id): RefundRoute(id: id)
        case .account: AccountPage()
        case .blocked: BlockedPage()
        case .deleteAccount: DeleteAccountPage()
        case .phone(let r):
            switch r {
            case .slip(let id): PhoneSlip(id: id)
            case .walkin: PhoneWalkin()
            case .item(let id): PhoneItem(id: id)
            case .shopForm(let s): SettingsPage(only: s)
            case .job(let id): PhoneJob(id: id)
            }
        }
    }
}

private extension View {
    /// หน้าเดิมบนมือถือ: ปุ่มย้อนกลับมีแต่ลูกศรเหมือนหน้าใหม่ · title = ชื่อที่ต่างจากจอกว้าง
    func phoneBack(_ title: String? = nil) -> some View {
        toolbarRole(.editor).toolbar { if let title { ToolbarItem(placement: .principal) { Text(title).font(.b(17, .bold)) } } }
    }
}

extension View {
    func shopDestinations() -> some View {
        navigationDestination(for: Route.self) { RoutePage(route: $0) }
    }
}
