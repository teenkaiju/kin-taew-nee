import SwiftUI

/// บัญชี (ดีไซน์ใหม่ AccountNew): สรุปการกิน · ประวัติล่าสุด · ของฉัน · การจ่ายเงิน · ตั้งค่า · ช่วยเหลือ
/// แถวที่เซิร์ฟเวอร์ยังไม่เปิด (404) จะซ่อนไว้ ไม่โชว์ปุ่มที่กดแล้วใช้ไม่ได้
struct AccountView: View {
    @EnvironmentObject var session: Session
    @EnvironmentObject var favorites: FavoritesStore
    @EnvironmentObject var cart: CartStore
    @Environment(\.pane) private var pane
    @State var editing = false
    @State var confirmLogout = false
    @State var confirmDelete = false
    @State var deleting = false
    @State var deleteError: String?
    /// ลบเสร็จแล้วทั้งหน้าถูกสร้างใหม่ (ออกจากระบบ) จึงจำไว้นอก view
    static let deletedKey = "ktn.account.deleted"
    static let deleteWarning = "ชื่อ อีเมล ร้านโปรด การแจ้งเตือน แชท เบอร์โทร และจุดส่งในออเดอร์เก่าจะถูกลบ ออเดอร์ที่ยังไม่จ่ายจะถูกยกเลิก เข้าสู่ระบบด้วย Google หรือ Apple เดิมอีกครั้งจะได้บัญชีใหม่"
    @AppStorage(AccountView.deletedKey) var deleted = false
    @Environment(\.screen) private var screen

    @State var summary: EatingSummary?
    @State var recent: [OrderRow] = []
    @State var favCount: Int?
    @State var addresses: [SavedAddress]?
    @State var codes: [MyCode]?
    @State var reviews: MyReviews?
    @State var diet: DietInfo?
    @State var invite: InviteInfo?
    @State var savedRefund: SavedRefundAccount?
    @State var reordering: String?
    @State var goShop: String?

    var body: some View {
        Group {
            if !screen.wide {
                phone
            } else if let u = session.user {
                List {
                    profile(u)
                    summarySection
                    recentSection
                    mineSection
                    Section("การจ่ายเงิน") {
                        PaneLink(id: "payments") { PaymentsView() } label: { row("ประวัติการจ่าย", icon: "creditcard") }
                    }
                    SavedRefundAccountSection(saved: $savedRefund)
                    Section {
                        PaneLink(id: "more") { AcctMoreView() } label: {
                            row("ตั้งค่า", icon: "gearshape", detail: "แจ้งเตือน · ภาษา · บัญชีที่เชื่อม · ร้านที่บล็อก")
                        }
                    }
                    Section("ช่วยเหลือและความปลอดภัย") {
                        PaneLink(id: "problem") { AcctProblemView() } label: { row("แจ้งปัญหาออเดอร์", icon: "exclamationmark.bubble") }
                        PaneLink(id: "support") { SupportView() } label: { row("ติดต่อและช่วยเหลือ", icon: "questionmark.circle") }
                    }
                    Section {
                        Button("ออกจากระบบ", role: .destructive) { confirmLogout = true }
                        Button(deleting ? "กำลังลบบัญชี…" : "ลบบัญชี", role: .destructive) { checkDelete() }
                            .disabled(deleting || u.isDemo == true)
                        if let deleteError { ErrorBanner(message: deleteError) }
                    } footer: {
                        VStack(alignment: .leading, spacing: 6) {
                            Text("ลบบัญชีแล้วกู้คืนไม่ได้ ประวัติที่ร้านต้องใช้จะเก็บแบบไม่ระบุชื่อ")
                            Text("กินแถวนี้ เวอร์ชัน \(Self.version)")
                        }
                    }
                }
                .refreshable { await load() }
                .task(id: u.id) { await load() }
                .confirm("ลบบัญชีถาวร?", isPresented: $confirmDelete) {
                    Button("ลบบัญชี", role: .destructive) { Task { await deleteAccount() } }
                } message: {
                    Text(Self.deleteWarning)
                }
                .confirm("ออกจากระบบ?", isPresented: $confirmLogout) {
                    Button("ออกจากระบบ", role: .destructive) {
                        Task {
                            await session.logout()
                            favorites.reset()
                        }
                    }
                }
                .sheet(isPresented: $editing) { ProfileEditView(required: false) }
                .opensCheckout($goShop)
            } else {
                LoginRequiredView(title: "ยังไม่ได้เข้าสู่ระบบ", message: "เข้าสู่ระบบด้วย Google เพื่อสั่งอาหาร ดูออเดอร์ และเก็บร้านโปรด")
                    .safeAreaInset(edge: .bottom) {
                        HStack(spacing: 16) {
                            NavigationLink("ติดต่อเรา") { SupportView() }
                            Link("ข้อกำหนด", destination: Config.siteOrigin.appendingPathComponent("terms"))
                            Link("ความเป็นส่วนตัว", destination: Config.siteOrigin.appendingPathComponent("privacy"))
                        }
                        .font(.kFootnote)
                        .tint(Theme.brand)
                        .padding(.bottom, 12)
                    }
            }
        }
        .navigationTitle("บัญชี")
        .alert("ลบบัญชีแล้ว", isPresented: $deleted) {
            Button("ตกลง") {}
        } message: {
            Text("ข้อมูลบัญชีของคุณถูกลบแล้ว ขอบคุณที่ใช้กินแถวนี้")
        }
    }

    static var version: String {
        Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "1.0.0"
    }

    // MARK: - ส่วนต่าง ๆ

    private func profile(_ u: Me.User) -> some View {
        Section {
            HStack(spacing: 14) {
                RemoteImage(path: u.avatarUrl, placeholder: String(u.name.prefix(1)))
                    .frame(width: 56, height: 56)
                    .clipShape(Circle())
                VStack(alignment: .leading, spacing: 2) {
                    Text(u.name).font(.kHeadline)
                    if let n = u.nickname, !n.isEmpty { Text("ชื่อเล่น: \(n)").font(.kSubheadline) }
                    Text(u.email).font(.kFootnote).foregroundStyle(Theme.muted)
                }
            }
            if u.isDemo == true {
                NoteBox(text: "บัญชีทดลอง: ใช้ข้อมูลร้านทดลองเท่านั้น", tone: .info)
            }
            Button("แก้ไขโปรไฟล์") { editing = true }
        }
    }

    @ViewBuilder private var summarySection: some View {
        if let s = summary {
            Section {
                PaneLink(id: "summary") { AcctSummaryView() } label: {
                    VStack(alignment: .leading, spacing: 8) {
                        HStack {
                            Text("สรุปการกิน\(AcctFormat.monthName(s.month))").font(.kHeadline)
                            Spacer()
                            Text("ดูสรุป").font(.kSubheadline).foregroundStyle(Theme.brand)
                        }
                        HStack(spacing: 18) {
                            stat("\(s.orders)", "ออเดอร์")
                            stat(baht(s.spent), "ใช้ไป")
                            if let top = s.topShops?.first { stat(top.name, "ร้านที่สั่งบ่อย") }
                        }
                    }
                    .padding(.vertical, 4)
                }
            }
        }
    }

    private func stat(_ value: String, _ label: String) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(value).font(.kTitle3).lineLimit(1).minimumScaleFactor(0.7)
            Text(label).font(.kCaption).foregroundStyle(Theme.muted)
        }
    }

    @ViewBuilder private var recentSection: some View {
        if !recent.isEmpty {
            Section {
                ForEach(recent) { o in
                    HStack {
                        PaneLink(.order(o.id)) {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(o.shopName).font(.kBody)
                                Text("\(o.itemSummary ?? "#\(o.code)") · \(baht(o.total))")
                                    .font(.kFootnote).foregroundStyle(Theme.muted).lineLimit(1)
                            }
                        }
                        Button(reordering == o.id ? "…" : "สั่งอีก") {
                            reordering = o.id
                            Task {
                                goShop = await Reorder.fill(cart, orderId: o.id)
                                reordering = nil
                            }
                        }
                        .buttonStyle(.bordered)
                        .font(.kSubheadline.weight(.semibold))
                        .disabled(reordering != nil)
                    }
                }
                PaneLink(id: "history") { AcctHistoryView() } label: {
                    Text("ดูประวัติทั้งหมด").foregroundStyle(Theme.brand)
                }
            } header: {
                Text("ประวัติการสั่งล่าสุด")
            }
        }
    }

    private var mineSection: some View {
        Section("ของฉัน") {
            PaneLink(id: "favorites") { AcctFavoritesView() } label: {
                row("ร้านและเมนูโปรด", icon: "heart", detail: "\(favCount ?? favorites.ids.count)")
            }
            PaneLink(id: "addresses") { AcctAddressesView() } label: {
                row("ที่อยู่ที่บันทึกไว้", icon: "mappin.and.ellipse", detail: addressDetail)
            }
            if let codes {
                PaneLink(id: "codes") { AcctCodesView() } label: {
                    row("โค้ดส่วนลดของฉัน", icon: "ticket", detail: "\(codes.filter { $0.tab == "available" }.count) ใช้ได้")
                }
            }
            if let reviews {
                PaneLink(id: "reviews") { AcctReviewsView() } label: {
                    row("รีวิวของฉัน", icon: "star", detail: reviews.pending.isEmpty ? "\(reviews.written.count)" : "รอให้คะแนน \(reviews.pending.count)")
                }
            }
            if let diet {
                PaneLink(id: "diet") { AcctDietView() } label: {
                    row("ข้อมูลการกิน", icon: "leaf", detail: diet.isEmpty ? "ยังไม่ได้ตั้ง" : diet.text)
                }
            }
            if let invite, invite.enabled {
                PaneLink(id: "invite") { AcctInviteView() } label: {
                    row("ชวนเพื่อนมาสั่ง", icon: "gift", detail: (invite.invitedCount ?? 0) > 0 ? "ชวนแล้ว \(invite.invitedCount ?? 0) คน" : "ได้ส่วนลดทั้งคู่")
                }
            }
        }
    }

    private var addressDetail: String {
        if let addresses { return "\(addresses.count)" }
        return (session.user?.homeNote ?? "").isEmpty ? "ยังไม่มี" : "1"
    }

    private func row(_ title: String, icon: String, detail: String? = nil) -> some View {
        HStack {
            Label(title, systemImage: icon).font(.kBody)
            Spacer()
            if let detail {
                Text(detail).font(.kSubheadline).foregroundStyle(Theme.muted).lineLimit(1)
            }
        }
    }

    // MARK: - โหลด

    func load() async {
        async let s = AcctSummaryView.fetch(month: nil)
        async let o = try? APIClient.shared.get("/orders", as: OrdersResponse.self).orders
        async let fi = try? APIClient.shared.getIfAvailable("/account/favorites", as: AccountFavorites.self)
        async let a = try? APIClient.shared.getIfAvailable("/account/addresses", as: AddressesResponse.self)
        async let c = try? APIClient.shared.getIfAvailable("/account/codes", as: MyCodesResponse.self)
        async let r = try? APIClient.shared.getIfAvailable("/account/reviews", as: MyReviews.self)
        async let d = DietStore.load()
        async let i = try? APIClient.shared.getIfAvailable("/account/invite", as: InviteInfo.self)
        async let rf = try? APIClient.shared.get("/account/refund-account", as: SavedRefundResponse.self).saved
        summary = await s
        let orders = await o ?? []
        recent = Array(orders.filter { $0.status == "completed" }.prefix(3))
        favCount = (await fi).map { $0.shops.count + $0.menus.count }
        addresses = (await a)?.addresses
        codes = (await c)?.codes
        reviews = await r
        diet = await d
        invite = await i
        savedRefund = await rf
        // จอกว้าง: เปิดประวัติการสั่งไว้ในช่องขวาก่อน
        pane?.first("history") { AcctHistoryView().readable() }
        await favorites.load()
    }

    private func checkDelete() {
        // เช็กก่อนว่าลบได้ไหม (เป็นเจ้าของร้าน/พนักงาน/มีออเดอร์หรือคืนเงินค้าง = ลบไม่ได้)
        Task {
            if let c = try? await APIClient.shared.get("/account/delete-check", as: DeleteCheck.self), !c.ok {
                deleteError = c.block?.error ?? "ยังลบบัญชีไม่ได้"
            } else {
                deleteError = nil
                confirmDelete = true
            }
        }
    }

    private func deleteAccount() async {
        deleting = true
        defer { deleting = false }
        do {
            try await session.deleteAccount()
            favorites.reset()
            deleteError = nil
            deleted = true
        } catch {
            deleteError = error.localizedDescription
        }
    }
}

/// แถวสถานะการแจ้งเตือนของเครื่อง
struct PushSettingRow: View {
    /// แถวในหน้าตั้งค่าบนมือถือ: ไอคอนและตัวหนังสือตรงกับแถวอื่น
    var phone = false
    @ObservedObject private var push = PushManager.shared
    @State private var taps = 0
    var body: some View {
        if phone {
            InfoRow(icon: "bell.badge", title: "แจ้งเตือนในเครื่อง") { state }
                .task { await push.refresh() }
        } else {
            HStack {
                Label("แจ้งเตือนในเครื่อง", systemImage: "bell")
                Spacer()
                state
            }
            .font(.kBody)
            .task { await push.refresh() }
        }
    }

    @ViewBuilder private var state: some View {
        Group {
            if push.isOn {
                Text("เปิดอยู่").foregroundStyle(Theme.muted)
            } else if push.isDenied {
                SettingsLinkButton()
            } else {
                Button("เปิด") { taps += 1; Task { await push.request() } }.foregroundStyle(Theme.brand)
                    .sensoryFeedback(.impact(weight: .light), trigger: taps)
            }
        }
        .font(.kBody)
    }
}

/// รูปแบบวันที่/เดือนที่หน้าบัญชีใช้ร่วมกัน
enum AcctFormat {
    static let bangkok = TimeZone(identifier: "Asia/Bangkok")!

    /// "2026-12" → "เดือนธันวาคม"
    static func monthName(_ m: String, withYear: Bool = false) -> String {
        let p = DateFormatter()
        p.locale = Locale(identifier: "en_US_POSIX"); p.timeZone = TimeZone(identifier: "UTC"); p.dateFormat = "yyyy-MM"
        guard let d = p.date(from: m) else { return m }
        let f = DateFormatter()
        f.locale = Locale(identifier: "th_TH"); f.timeZone = TimeZone(identifier: "UTC")
        f.dateFormat = withYear ? "MMMM yyyy" : "MMMM"
        return (withYear ? "" : "เดือน") + f.string(from: d)
    }

    /// จำนวนวันในเดือน "2026-02" → 28
    static func daysIn(_ m: String) -> Int {
        let p = m.split(separator: "-").compactMap { Int($0) }
        guard p.count == 2 else { return 31 }
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = bangkok
        guard let d = cal.date(from: DateComponents(year: p[0], month: p[1], day: 1)) else { return 31 }
        return cal.range(of: .day, in: .month, for: d)?.count ?? 31
    }

    static func monthKey(_ sec: Int) -> String {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX"); f.timeZone = bangkok; f.dateFormat = "yyyy-MM"
        return f.string(from: Date(timeIntervalSince1970: TimeInterval(sec)))
    }

    static func day(_ sec: Int) -> String {
        let f = DateFormatter()
        f.locale = Locale(identifier: "th_TH"); f.timeZone = bangkok; f.dateFormat = "d MMM"
        return f.string(from: Date(timeIntervalSince1970: TimeInterval(sec)))
    }
}
