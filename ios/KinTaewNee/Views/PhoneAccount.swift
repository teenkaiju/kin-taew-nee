import SwiftUI

// บัญชี (M-Me) และตั้งค่า (M-Settings) บนมือถือ · การโหลดข้อมูลอยู่ใน AccountView

extension AccountView {
    var phone: some View {
        TabPage(title: "บัญชี", reload: session.isLoggedIn ? { await load() } : nil, trailing: {
            NavigationLink { PhoneSettings() } label: { RoundIcon(name: "slider.horizontal.3") }
                .buttonStyle(PressDown())
                .accessibilityLabel("ตั้งค่า")
        }) {
            if let u = session.user {
                profileCard(u)
                if u.isDemo == true { NoteBox(text: "บัญชีทดลอง: ใช้ข้อมูลร้านทดลองเท่านั้น", tone: .info) }
                if let invite, invite.enabled, let code = invite.code { inviteCard(code) }
                mine
                money
                helpGroup
            } else {
                PhoneGate(title: "ยังไม่ได้เข้าสู่ระบบ", text: "เข้าระบบแล้วสั่งอาหาร ดูออเดอร์ และเก็บร้านโปรดได้")
                helpGroup
            }
        }
        .task(id: session.user?.id) { if session.isLoggedIn { await load() } }
        .onAppear { if summary != nil { Task { await load() } } }
        .sheet(isPresented: $editing) { ProfileEditView(required: false) }
    }

    private func profileCard(_ u: Me.User) -> some View {
        VStack(spacing: 14) {
            HStack(spacing: 14) {
                Group {
                    if let a = u.avatarUrl, !a.isEmpty {
                        RemoteImage(path: a, placeholder: String(u.name.prefix(1)))
                    } else {
                        Text(String((u.nickname.flatMap { $0.isEmpty ? nil : $0 } ?? u.name).prefix(1))).font(.kTitle2).foregroundStyle(.white)
                            .frame(maxWidth: .infinity, maxHeight: .infinity).background(Theme.brand)
                    }
                }
                .frame(width: 58, height: 58)
                .clipShape(Circle())
                .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 0) {
                    Text(u.nickname.flatMap { $0.isEmpty ? nil : $0 } ?? u.name).font(.kTitle3).foregroundStyle(Theme.ink).lineLimit(1)
                    Text(Self.via(u)).font(.noto(14, .subheadline)).foregroundStyle(Theme.muted).lineLimit(1)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                Button("แก้ไข") { editing = true }
                    .font(.noto(15, .callout, .semibold)).foregroundStyle(Theme.brandDark).frame(minWidth: 44, minHeight: 44)
                    .accessibilityLabel("แก้ไขโปรไฟล์")
            }
            RowLine()
            NavigationLink { AcctSummaryView() } label: {
                HStack(spacing: 0) {
                    stat("\(summary?.orders ?? 0)", "มื้อเดือนนี้")
                    stat(baht(summary?.spent ?? 0), "จ่ายไป")
                    stat("\(favorites.ids.count)", "ร้านโปรด")
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(PressDown())
            .accessibilityElement(children: .combine)
            .accessibilityHint("ดูสรุปการกิน")
        }
        .padding(16)
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
    }

    private func stat(_ v: String, _ l: String) -> some View {
        VStack(spacing: 0) {
            Text(v).font(.noto(20, .title3, .bold)).monospacedDigit().foregroundStyle(Theme.ink).lineLimit(1).minimumScaleFactor(0.6)
            Text(l).font(.kFootnote).foregroundStyle(Theme.muted)
        }
        .frame(maxWidth: .infinity)
    }

    static func via(_ u: Me.User) -> String {
        switch u.via {
        case "google": "เข้าด้วย Google"
        case "apple": "เข้าด้วย Apple"
        case "line": "เข้าด้วย LINE"
        default: u.email
        }
    }

    private func inviteCard(_ code: String) -> some View {
        HStack(spacing: 12) {
            NavigationLink { AcctInviteView() } label: {
                VStack(alignment: .leading, spacing: 0) {
                    Text("ชวนเพื่อนด้วยรหัส").font(.noto(14, .subheadline)).foregroundStyle(Theme.brandDark)
                    Text(code).font(.system(size: 22, weight: .heavy)).kerning(0.8).foregroundStyle(Theme.ink).lineLimit(1).minimumScaleFactor(0.6)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityHint("ดูรายละเอียดการชวนเพื่อน")
            CopyButton(text: code).buttonStyle(PillButton(kind: .line, height: 42, size: 15, full: false))
        }
        .padding(16)
        .background(Theme.brandTint, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
    }

    private var mine: some View {
        RowGroup {
            link("heart", "ร้านและเมนูโปรด", value: "\(favCount ?? favorites.ids.count)") { AcctFavoritesView() }
            RowLine()
            link("mappin.and.ellipse", "ที่อยู่ของฉัน", value: addressValue) { AcctAddressesView() }
            if let diet {
                RowLine()
                link("fork.knife", "แพ้อาหาร", sub: diet.isEmpty ? "เลือกใส่ทีละออเดอร์" : diet.text) { AcctDietView() }
            }
            if let reviews {
                RowLine()
                NavigationLink { AcctReviewsView() } label: {
                    InfoRow(icon: "star", title: "รีวิวของฉัน") {
                        if reviews.pending.isEmpty { RowNext(value: "\(reviews.written.count)") } else { StatePill(text: "รอให้คะแนน \(reviews.pending.count)", tone: .brand) }
                    }
                }
                .buttonStyle(RowPress())
            }
        }
    }

    private var money: some View {
        RowGroup {
            if let codes {
                let n = codes.filter { $0.tab == "available" }.count
                NavigationLink { AcctCodesView() } label: {
                    InfoRow(icon: "ticket", title: "โค้ดส่วนลด") { if n > 0 { StatePill(text: "ใช้ได้ \(n)", tone: .brand) } else { RowNext() } }
                }
                .buttonStyle(RowPress())
                RowLine()
            }
            link("creditcard", "ประวัติการจ่าย") { PaymentsView() }
            RowLine()
            link("clock.arrow.circlepath", "ประวัติการสั่ง") { AcctHistoryView() }
        }
    }

    private var helpGroup: some View {
        RowGroup {
            if session.isLoggedIn {
                link("exclamationmark.bubble", "แจ้งปัญหา") { AcctProblemView() }
                RowLine()
            }
            link("questionmark.circle", "ติดต่อและช่วยเหลือ") { SupportView() }
        }
    }

    private var addressValue: String {
        if let addresses {
            return (addresses.first { $0.isDefault == true } ?? addresses.first)?.label ?? "ยังไม่มี"
        }
        return (session.user?.homeNote ?? "").isEmpty ? "ยังไม่มี" : "1"
    }

    private func link<D: View>(_ icon: String, _ title: String, sub: String? = nil, value: String? = nil, @ViewBuilder to: @escaping () -> D) -> some View {
        NavigationLink { to() } label: { InfoRow(icon: icon, title: title, sub: sub) { RowNext(value: value) } }.buttonStyle(RowPress())
    }
}

// MARK: - ตั้งค่า

struct PhoneSettings: View {
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var favorites: FavoritesStore
    @ObservedObject private var push = PushManager.shared
    @AppStorage(AppTheme.storageKey) private var theme = AppTheme.system.rawValue
    @AppStorage(Sounds.key) private var sound = true
    @AppStorage(AccountView.deletedKey) private var deleted = false
    @State private var notify: NotifySettings?
    @State private var blocked: Int?
    @State private var refund: SavedRefundAccount?
    @State private var askRefund = false
    @State private var askLogout = false
    @State private var askDelete = false
    @State private var deleting = false
    @State private var error: String?

    var body: some View {
        ScrollView {
            VStack(spacing: 14) {
                ErrorBanner(message: error)
                GroupLabel(text: session.isLoggedIn ? "แจ้งเตือน" : "เสียง")
                RowGroup {
                    if session.isLoggedIn {
                        if !push.isOn {
                            PushSettingRow().frame(minHeight: 54)
                            RowLine()
                        }
                        if notify != nil {
                            toggle("bell", "สถานะออเดอร์", \.order)
                            RowLine()
                            toggle("bubble.left", "แชทจากร้าน", \.chat)
                            RowLine()
                            toggle("tag", "โปรโมชัน", \.promo)
                            RowLine()
                        }
                    }
                    Toggle(isOn: $sound) { InfoRow(icon: "speaker.wave.2", title: "เสียงในแอป") { EmptyView() } }
                        .toggleStyle(SpringSwitch())
                        .onChange(of: sound) { _, on in if on { Sounds.shared.play(.chat) } }
                    if session.isLoggedIn {
                        RowLine()
                        link("ellipsis.circle", "แจ้งเตือนเรื่องอื่น") { AcctNotifyView() }
                    }
                }
                GroupLabel(text: "หน้าจอ")
                Segments(items: AppTheme.allCases.map { ($0.rawValue, $0.label) }, selection: $theme)
                RowGroup { link("globe", "ภาษา ตำแหน่ง และรูปในเครื่อง") { AcctAppSettingsView() } }
                GroupLabel(text: "บัญชี")
                RowGroup {
                    if session.isLoggedIn {
                        link("person", "บัญชีที่เชื่อมไว้", value: viaName) { AcctLinkedView() }
                        RowLine()
                        link("hand.raised", "ร้านที่บล็อก", value: blocked.map { $0 == 0 ? "ไม่มี" : "\($0)" }) { BlockedShopsView() }
                        RowLine()
                        if let r = refund {
                            Button { askRefund = true } label: {
                                InfoRow(icon: "arrow.uturn.backward", title: "บัญชีรับเงินคืน", sub: (r.channel == "promptpay" ? "พร้อมเพย์" : r.bank ?? "") + " \(r.accountHint ?? "")") {
                                    Text("ลบ").font(.noto(15, .callout, .semibold)).foregroundStyle(Theme.bad)
                                }
                            }
                            .buttonStyle(RowPress())
                            RowLine()
                        }
                    }
                    Menu {
                        Link("ข้อกำหนดการใช้งาน", destination: Config.siteOrigin.appendingPathComponent("terms"))
                        Link("นโยบายความเป็นส่วนตัว", destination: Config.siteOrigin.appendingPathComponent("privacy"))
                        Link("เปิดเว็บกินแถวนี้", destination: Config.siteOrigin)
                    } label: {
                        InfoRow(icon: "questionmark.circle", title: "ข้อกำหนดและความเป็นส่วนตัว") { RowNext() }
                    }
                    if session.isLoggedIn {
                        RowLine()
                        Button { askLogout = true } label: { InfoRow(icon: "rectangle.portrait.and.arrow.right", title: "ออกจากระบบ") { RowNext() } }.buttonStyle(RowPress())
                    }
                }
                if let u = session.user {
                    Button(deleting ? "กำลังลบบัญชี…" : "ลบบัญชี") { checkDelete() }
                        .font(.noto(15, .callout, .semibold)).foregroundStyle(Theme.bad).frame(minHeight: 44)
                        .disabled(deleting || u.isDemo == true)
                }
                Text("กินแถวนี้ \(AccountView.version)").font(.kFootnote).foregroundStyle(Theme.muted)
            }
            .padding(.horizontal, 16).padding(.top, 4).padding(.bottom, 24)
        }
        .background(Theme.bgSoft)
        .phoneBar("ตั้งค่า")
        .task(id: session.user?.id) { await load() }
        .confirm("ออกจากระบบ?", isPresented: $askLogout) {
            Button("ออกจากระบบ", role: .destructive) {
                Task {
                    await session.logout()
                    favorites.reset()
                }
            }
        }
        .confirm("ลบบัญชีถาวร?", isPresented: $askDelete) {
            Button("ลบบัญชี", role: .destructive) { Task { await deleteAccount() } }
        } message: {
            Text(AccountView.deleteWarning)
        }
        .confirm("ลบบัญชีรับเงินคืน?", isPresented: $askRefund) {
            Button("ลบ", role: .destructive) {
                Task {
                    do { try await APIClient.shared.delete("/account/refund-account"); refund = nil } catch { self.error = error.localizedDescription }
                }
            }
        } message: { Text("ครั้งหน้าที่ต้องรับเงินคืนจะต้องกรอกใหม่") }
    }

    private var viaName: String? {
        ["google": "Google", "apple": "Apple", "line": "LINE", "email": "อีเมล"][session.user?.via ?? ""]
    }

    private func toggle(_ icon: String, _ title: String, _ key: WritableKeyPath<NotifySettings, Bool>) -> some View {
        Toggle(isOn: Binding(get: { notify?[keyPath: key] ?? true }, set: { v in
            guard var n = notify else { return }
            let before = n
            n[keyPath: key] = v
            notify = n
            Task {
                do { try await APIClient.shared.send("/account/notify-prefs", method: "PUT", json: n.json); error = nil } catch {
                    notify = before
                    self.error = error.localizedDescription
                }
            }
        })) { InfoRow(icon: icon, title: title) { EmptyView() } }
            .toggleStyle(SpringSwitch())
    }

    private func link<D: View>(_ icon: String, _ title: String, value: String? = nil, @ViewBuilder to: @escaping () -> D) -> some View {
        NavigationLink { to() } label: { InfoRow(icon: icon, title: title) { RowNext(value: value) } }.buttonStyle(RowPress())
    }

    private func load() async {
        await push.refresh()
        guard session.isLoggedIn else { return }
        async let n = try? APIClient.shared.getIfAvailable("/account/notify-prefs", as: NotifyResponse.self)
        async let b = try? APIClient.shared.get("/blocks", as: BlocksResponse.self)
        async let r = try? APIClient.shared.get("/account/refund-account", as: SavedRefundResponse.self)
        notify = (await n)?.prefs
        blocked = (await b)?.shopIds.count
        refund = (await r)?.saved
    }

    /// เช็กก่อนว่าลบได้ไหม (เป็นเจ้าของร้าน พนักงาน หรือมีออเดอร์/คืนเงินค้าง = ลบไม่ได้)
    private func checkDelete() {
        Task {
            if let c = try? await APIClient.shared.get("/account/delete-check", as: DeleteCheck.self), !c.ok {
                error = c.block?.error ?? "ยังลบบัญชีไม่ได้"
            } else {
                error = nil
                askDelete = true
            }
        }
    }

    private func deleteAccount() async {
        deleting = true
        defer { deleting = false }
        do {
            try await session.deleteAccount()
            favorites.reset()
            deleted = true
        } catch { self.error = error.localizedDescription }
    }
}
