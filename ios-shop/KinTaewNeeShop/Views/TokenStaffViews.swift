import SwiftUI

/// Token และโฆษณา: ยอด ค่าแพลตฟอร์ม ชวนร้านเพื่อน โฆษณา สมุดบัญชี
/// แอปไม่มีช่องเติม Token และไม่มีข้อความชวนไปเติมที่อื่น (เจ้าของเลือก 21 ธ.ค. 2026 · กฎร้านแอป) ห้ามเพิ่มลิงก์หรือคำว่าเติมที่เว็บในหน้านี้
struct TokensPage: View {
    @StateObject private var tokens = Loader<TokensResponse>("/shop/tokens")
    @StateObject private var referral = Loader<ReferralResponse>("/shop/referral")

    var body: some View {
        Page(title: "Token และโฆษณา", refresh: { await tokens.load(); await referral.load() }) {
            if let d = tokens.data {
                ErrorBanner(message: tokens.error)
                if d.feeOverdue { NoteBox(text: "ค้างค่าแพลตฟอร์มเกินกำหนด ร้านถูกซ่อนจากหน้าแรกชั่วคราว เมื่อมี Token พอ ระบบจะหักและแสดงร้านให้อัตโนมัติ", tone: .bad) }
                VStack(alignment: .leading, spacing: 4) {
                    Text("Token คงเหลือ").font(.kSubheadline).foregroundStyle(Theme.muted)
                    Text(num(d.balance)).font(.kLargeTitle).contentTransition(.numericText())
                    Text("คืนเป็นเงินไม่ได้ · ไม่มีวันหมดอายุ").hint()
                }
                .card()
                platform(d.platform)
                SearchAdCard(data: d, tokens: tokens)
                BannerAdCard(data: d, tokens: tokens)
                invite
                Section2(title: "ความเคลื่อนไหว Token") {
                    if d.ledger.isEmpty { Text("ยังไม่มีรายการ").hint() }
                    ForEach(Array(d.ledger.enumerated()), id: \.offset) { _, l in
                        HStack(alignment: .top) {
                            VStack(alignment: .leading, spacing: 1) {
                                Text(l.note ?? "").font(.kSubheadline)
                                Text(BKK.isToday(l.createdAt) ? "วันนี้ \(BKK.time(l.createdAt))" : BKK.day(l.createdAt)).hint()
                            }
                            Spacer()
                            Text((l.delta > 0 ? "+" : "−") + num(abs(l.delta))).font(.kSubheadline.weight(.semibold)).foregroundStyle(l.delta > 0 ? Theme.ok : Theme.bad)
                        }
                    }
                }
            } else {
                LoadingOrError(error: tokens.error) { await tokens.load() }
            }
        }
        .task {
            await tokens.load()
            await referral.load()
        }
    }

    private func platform(_ p: TokensResponse.Platform) -> some View {
        Section2(title: "ค่าแพลตฟอร์มเดือนนี้") {
            Text(p.firstMonth ? "เดือนแรก · \(num(p.estimate.fee))฿" : "ขั้น \(p.tier) · \(num(p.estimate.fee))฿").font(.kTitle3)
            Text("ออเดอร์สำเร็จ \(num(p.completed))" + (p.nextAt.map { " / \(num($0 - 1)) ก่อนขึ้นขั้น \(p.tier + 1) (\(num(p.nextFee ?? 0))฿)" } ?? " (ขั้นสูงสุด)")).font(.kSubheadline)
            if !p.firstMonth, let next = p.nextAt, next > 1 { ProgressView(value: Double(min(p.completed, next - 1)), total: Double(next - 1)).tint(Theme.brand) }
            Text("หักจาก Token วันที่ 1 ของเดือนถัดไป ถ้า Token ไม่พอมีเวลา 7 วัน").hint()
            ForEach(p.history) { f in
                HStack {
                    Text("\(month(f.month)) · \(num(f.fee))฿").font(.kSubheadline)
                    Spacer()
                    switch f.status {
                    case "paid": Pill(text: "หักแล้ว", tone: .ok)
                    case "unpaid": Pill(text: "รอหัก (Token ไม่พอ)", tone: .warn)
                    case "overdue": Pill(text: "เลยกำหนด", tone: .bad)
                    default: Pill(text: "ยกเว้น")
                    }
                }
            }
        }
    }

    private func month(_ m: String) -> String { BKK.date(m + "-01").map { BKK.text(Int($0.timeIntervalSince1970), "MMM") } ?? m }

    /// ชวนร้านเพื่อนมาเปิด (ซ่อนเมื่อแอดมินปิดรางวัล)
    @ViewBuilder
    private var invite: some View {
        if let r = referral.data, let code = r.code, r.reward > 0 {
            Section2(title: "ชวนร้านเพื่อนมาเปิด", note: "ได้ \(num(r.reward)) Token เมื่อร้านที่ชวนได้รับอนุมัติและขายสำเร็จครบ \(num(r.orders)) ออเดอร์") {
                VStack(spacing: 2) {
                    Text("รหัสชวนของร้าน").hint()
                    Text(code).font(.system(size: 28, weight: .bold, design: .monospaced)).textSelection(.enabled)
                    Text("ร้านใหม่ใส่รหัสนี้ตอนสมัครเปิดร้าน").hint()
                }
                .frame(maxWidth: .infinity)
                .padding(12)
                .background(Theme.bgSoft, in: RoundedRectangle(cornerRadius: 12))
                ShareLink(item: URL(string: "\(Config.shopOrigin.absoluteString)/shop/register?ref=\(code)")!, message: Text("มาเปิดร้านบนกินแถวนี้ด้วยกัน ใส่รหัสชวน \(code) ตอนสมัคร")) { Text("ส่งลิงก์ชวน") }.buttonStyle(PrimaryButtonStyle())
                ForEach(r.invited, id: \.self) { i in
                    HStack {
                        Text(i.name).font(.kSubheadline)
                        Spacer()
                        if i.paid { Pill(text: "ได้ Token แล้ว", tone: .ok) } else if i.status == "approved" { Pill(text: "ขายแล้ว \(num(min(i.completed, r.orders)))/\(num(r.orders))", tone: .brand) } else { Pill(text: "รออนุมัติ", tone: .warn) }
                    }
                }
            }
        }
    }
}

private struct BudgetField: View {
    @Binding var text: String
    let minimum: Int
    var body: some View {
        HStack {
            Text("งบต่อวันสูงสุด").font(.kSubheadline)
            Spacer()
            SmallNumber(label: "งบต่อวันสูงสุด", text: $text)
            Text("token").font(.kSubheadline)
        }
        Text("งบต่อวันขั้นต่ำ \(num(minimum)) token").font(.kFootnote).foregroundStyle((Int(text) ?? 0) < minimum ? Theme.bad : Theme.muted)
    }
}

/// ขึ้นอันดับต้นในหน้าแรกและการค้นหา
private struct SearchAdCard: View {
    let data: TokensResponse
    @ObservedObject var tokens: Loader<TokensResponse>
    @State private var budget: String

    init(data: TokensResponse, tokens: Loader<TokensResponse>) {
        self.data = data
        self.tokens = tokens
        _budget = State(initialValue: String(data.ads.search.dailyBudget))
    }

    var body: some View {
        let s = data.ads.search
        let minimum = s.minDailyBudget ?? 1
        Section2(title: "ขึ้นอันดับต้นในหน้าแรกและการค้นหา", note: "มีการ์ดโฆษณาแยกด้านบนรายการร้าน (ร้านยังอยู่ตำแหน่งปกติด้วย) · หัก \(num(data.ads.orderPrice)) token ต่อออเดอร์ที่ลูกค้าสั่งจากการ์ดโฆษณาแล้วสำเร็จ · ออเดอร์ยกเลิกไม่คิด") {
            BudgetField(text: $budget, minimum: minimum)
            Text("วันนี้: กดการ์ด \(num(s.todayClicks)) ครั้ง · ออเดอร์จากโฆษณา \(num(s.todayOrders)) · ใช้ไป \(num(s.todaySpent)) token").font(.kSubheadline)
            if s.active {
                Pill(text: "กำลังแสดง", tone: .ok)
                if budget != String(s.dailyBudget) { Button("บันทึกงบใหม่") { save(true) }.buttonStyle(PrimaryButtonStyle(height: 44)).disabled((Int(budget) ?? 0) < minimum || tokens.busy) }
                Button("หยุดโฆษณา") { save(false) }.buttonStyle(SecondaryButtonStyle()).disabled(tokens.busy)
            } else {
                Button("เริ่มโฆษณา") { save(true) }.buttonStyle(PrimaryButtonStyle(height: 44)).disabled((Int(budget) ?? 0) < minimum || tokens.busy)
            }
        }
    }

    private func save(_ active: Bool) {
        Task { if await tokens.run({ try await APIClient.shared.run("PUT", "/shop/ads/search", ["active": active, "daily_budget": Int(budget) ?? 0]) }) { Toast.show(active ? "เริ่มโฆษณาแล้ว" : "หยุดโฆษณาแล้ว") } }
    }
}

/// แบนเนอร์หน้าแรก 3:1 (แอดมินตรวจก่อนขึ้น)
private struct BannerAdCard: View {
    let data: TokensResponse
    @ObservedObject var tokens: Loader<TokensResponse>
    @State private var budget: String
    @State private var crop: CropJob?
    @State private var ready: ImageReady?
    @State private var stopping = false

    struct ImageReady: Identifiable { let id = UUID(); let image: UIImage }

    init(data: TokensResponse, tokens: Loader<TokensResponse>) {
        self.data = data
        self.tokens = tokens
        let b = data.ads.banner
        _budget = State(initialValue: String((b.mine?.dailyBudget).flatMap { $0 > 0 ? $0 : nil } ?? b.minDailyBudget))
    }

    private var low: Bool { (Int(budget) ?? 0) < data.ads.banner.minDailyBudget }

    var body: some View {
        let b = data.ads.banner
        let price = "\(num(b.viewTokens)) Token ต่อการแสดง \(num(b.viewCount)) ครั้ง"
        Section2(title: "แบนเนอร์หน้าแรก", note: b.mine?.billing == "flat" ? "เหมาจ่าย \(b.days) วัน · \(num(b.price)) token" : "หักตามการแสดงจริง · \(price) (1 คนนับครั้งเดียวในครึ่งชั่วโมง)") {
            if let m = b.mine {
                let perView = m.billing == "per_view"
                if m.review == "pending" {
                    Pill(text: "รอแอดมินตรวจแบนเนอร์", tone: .warn)
                    Text(perView ? "ผ่านแล้วขึ้นหน้าแรกทันที ยังไม่หัก Token จนกว่าแบนเนอร์จะแสดงจริง" : "ผ่านแล้วจะขึ้นหน้าแรกและเริ่มนับ \(b.days) วัน ถ้าไม่ผ่าน ร้านได้ Token คืนเต็มจำนวน").hint()
                } else {
                    Pill(text: perView ? "แบนเนอร์ของร้านกำลังแสดง" : "แบนเนอร์ของร้านแสดงถึง \(m.endsAt.map(BKK.day) ?? "-")", tone: .ok)
                    if let s = m.stats {
                        Text("วันนี้: แสดง \(num(s.todayViews)) ครั้ง · กด \(num(s.todayTaps)) ครั้ง" + (perView ? " · ใช้ไป \(num(s.todayCost))/\(num(m.dailyBudget ?? 0)) Token" : "")).font(.kSubheadline)
                        Text("ทั้งแคมเปญ: แสดง \(num(s.views)) ครั้ง · กด \(num(s.taps)) ครั้ง" + (perView ? " · ใช้ไป \(num(s.cost)) Token" : "")).font(.kSubheadline)
                        if perView, s.todayCost >= (m.dailyBudget ?? 0) { Text("งบวันนี้ครบแล้ว แบนเนอร์จะกลับมาแสดงพรุ่งนี้").hint() }
                    }
                    if perView, data.balance <= 0 { Text("Token หมด แบนเนอร์หยุดแสดง").font(.kSubheadline).foregroundStyle(Theme.bad) }
                    Text("แบนเนอร์หลายร้านสลับกันขึ้นเป็นรูปแรกแบบสุ่ม ร้านที่ตั้งงบเท่ากันได้โอกาสเท่ากัน").hint()
                }
                if perView {
                    BudgetField(text: $budget, minimum: b.minDailyBudget)
                    if budget != String(m.dailyBudget ?? 0) {
                        Button("บันทึกงบใหม่") { Task { if await tokens.run({ try await APIClient.shared.run("PUT", "/shop/ads/banner/budget", ["daily_budget": Int(budget) ?? 0]) }) { Toast.show("บันทึกงบแล้ว") } } }
                            .buttonStyle(PrimaryButtonStyle(height: 44)).disabled(low || tokens.busy)
                    }
                    Button(m.review == "pending" ? "ยกเลิกแบนเนอร์" : "หยุดแบนเนอร์") { stopping = true }.buttonStyle(SecondaryButtonStyle(danger: true)).disabled(tokens.busy)
                }
            } else {
                if let r = b.rejected { NoteBox(text: "แบนเนอร์ล่าสุดไม่ผ่านการตรวจ: \(r.reviewNote ?? "")" + ((r.price ?? 0) > 0 ? " · คืน \(num(r.price!)) Token แล้ว" : ""), tone: .warn) }
                BudgetField(text: $budget, minimum: b.minDailyBudget)
                Text("รูปแบนเนอร์ 1200×400 (3:1) ปรับกรอบได้หลังเลือกรูป").hint()
                if data.balance < b.minDailyBudget {
                    Text("Token ไม่พอ (ต้องมีอย่างน้อย \(num(b.minDailyBudget)))").font(.kSubheadline).foregroundStyle(Theme.muted)
                } else {
                    PickImageButton { img in crop = CropJob(image: img) } label: {
                        Text(tokens.busy ? "กำลังส่ง…" : "เลือกรูปแล้วส่งแบนเนอร์ให้ตรวจ").font(.kSubheadline.weight(.semibold)).foregroundStyle(Theme.ink)
                            .frame(maxWidth: .infinity, minHeight: 44).overlay(RoundedRectangle(cornerRadius: 12).stroke(Theme.line))
                    }
                    .disabled(low || tokens.busy)
                }
            }
        }
        .sheet(item: $crop) { job in CropView(image: job.image, ratio: 3, title: "รูปแบนเนอร์") { img in ready = ImageReady(image: img) } }
        .alert("ส่งแบนเนอร์ให้แอดมินตรวจ?", isPresented: .init(get: { ready != nil && crop == nil }, set: { if !$0 { ready = nil } }), presenting: ready) { r in
            Button("ส่งให้ตรวจ") { send(r.image) }
            Button("ยกเลิก", role: .cancel) {}
        } message: { _ in Text("ผ่านแล้วจะหัก \(price) ไม่เกินวันละ \(num(Int(budget) ?? 0)) Token") }
        .confirm(b.mine?.review == "pending" ? "ยกเลิกแบนเนอร์ที่รอตรวจ?" : "หยุดแสดงแบนเนอร์ตอนนี้? ถ้าจะลงอีกต้องส่งรูปให้ตรวจใหม่", isPresented: $stopping) {
            Button("หยุดแบนเนอร์", role: .destructive) { Task { await tokens.run { try await APIClient.shared.run("POST", "/shop/ads/banner/stop") } } }
            Button("ไม่", role: .cancel) {}
        }
    }

    private func send(_ img: UIImage) {
        Task {
            let file = await Task.detached(priority: .userInitiated) { ImageEncoder.banner(img) }.value
            if await tokens.run({ try await APIClient.shared.upload("/shop/ads/banner?daily_budget=\(Int(budget) ?? 0)", file: file, as: EmptyResponse.self) }) { Toast.show("ส่งแบนเนอร์แล้ว รอแอดมินตรวจ") }
        }
    }
}

// MARK: - พนักงาน

struct StaffPage: View {
    @Environment(\.screen) private var screen
    var body: some View { if screen.wide { WideStaff() } else { PhoneStaff() } }
}

private struct PhoneStaff: View {
    @StateObject private var staff = Loader<StaffResponse>("/shop/staff")
    @State private var role = "front"
    @State private var removing: StaffResponse.Person?
    @State private var changing: StaffResponse.Person?

    private static let can = ["front": "ออเดอร์ · เมนูหมด · แชท", "delivery": "เฉพาะออเดอร์ที่มอบให้"]
    private static let rights: [(String, String, String)] = [
        ("ดูและอัปเดตออเดอร์", "✓", "เฉพาะที่มอบให้"),
        ("กดเมนูหมด / ตอบแชท", "✓", "—"),
        ("แผนที่และปุ่มส่งถึงแล้ว", "—", "✓"),
        ("เงิน พร้อมเพย์ Token รายงาน", "—", "—"),
        ("แก้เมนู ราคา ตั้งค่าร้าน", "—", "—"),
    ]
    private func label(_ r: String) -> String { r == "front" ? "หน้าร้าน/ครัว" : "พนักงานส่ง" }

    var body: some View {
        Page(title: "พนักงาน", refresh: { await staff.load() }) {
            if let d = staff.data {
                ErrorBanner(message: staff.error)
                VStack(alignment: .leading, spacing: 12) {
                    HStack {
                        Text("\(d.owner.name) (คุณ)").font(.kBody.weight(.semibold))
                        Spacer()
                        Pill(text: "เจ้าของร้าน", tone: .dark)
                    }
                    ForEach(d.staff) { p in
                        Divider()
                        HStack(alignment: .top) {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(p.name ?? "ผู้ใช้").font(.kBody.weight(.semibold))
                                if let e = p.email { Text(e).hint() }
                                Text((Self.can[p.role] ?? "") + (p.role == "delivery" && (p.activeJobs ?? 0) > 0 ? " · งานค้าง \(p.activeJobs!)" : "")).hint()
                            }
                            Spacer()
                            Menu {
                                Button("เปลี่ยนเป็น\(label(p.role == "front" ? "delivery" : "front"))") { if p.role == "delivery", (p.activeJobs ?? 0) > 0 { changing = p } else { change(p) } }
                                Button("เอาออกจากร้าน", role: .destructive) { removing = p }
                            } label: {
                                HStack(spacing: 4) {
                                    Pill(text: label(p.role), tone: .brand)
                                    Image(systemName: "chevron.down").font(.caption)
                                }
                                .frame(minHeight: 40)
                            }
                            .accessibilityLabel("จัดการ \(p.name ?? "ผู้ใช้")")
                        }
                    }
                    if d.staff.isEmpty { Text("ยังไม่มีพนักงาน สร้างรหัสเชิญด้านล่างแล้วส่งให้พนักงาน").hint() }
                }
                .card()
                invite(d)
                Section2(title: "สิทธิ์ของแต่ละบทบาท", note: "เจ้าของร้านทำได้ทุกอย่าง") {
                    Grid(alignment: .leading, horizontalSpacing: 10, verticalSpacing: 10) {
                        GridRow {
                            Text("สิทธิ์")
                            Text("หน้าร้าน/ครัว")
                            Text("พนักงานส่ง")
                        }
                        .font(.kCaption.weight(.semibold)).foregroundStyle(Theme.muted)
                        ForEach(Self.rights, id: \.0) { r in
                            GridRow {
                                Text(r.0)
                                Text(r.1)
                                Text(r.2)
                            }
                            .font(.kFootnote)
                        }
                    }
                }
            } else {
                LoadingOrError(error: staff.error) { await staff.load() }
            }
        }
        .task { await staff.load() }
        .confirm("เอา \(removing?.name ?? "") ออกจากร้าน?", isPresented: .init(get: { removing != nil }, set: { if !$0 { removing = nil } }), presenting: removing) { p in
            Button("เอาออก", role: .destructive) { run("POST", "/shop/staff/\(p.id)/remove") }
            Button("ยกเลิก", role: .cancel) {}
        }
        .confirm("\(changing?.name ?? "") มีงานส่งค้างอยู่ \(changing?.activeJobs ?? 0) งาน เปลี่ยนสิทธิ์แล้วงานจะกลับมาที่ร้าน", isPresented: .init(get: { changing != nil }, set: { if !$0 { changing = nil } }), presenting: changing) { p in
            Button("เปลี่ยนสิทธิ์") { change(p) }
            Button("ยกเลิก", role: .cancel) {}
        }
    }

    private func invite(_ d: StaffResponse) -> some View {
        Section2(title: "ชวนพนักงานเข้าร้าน") {
            Segments(options: [("front", "หน้าร้าน/ครัว"), ("delivery", "พนักงานส่ง")], value: $role)
            if let i = d.invites.first(where: { $0.role == role }) {
                VStack(spacing: 2) {
                    Text("รหัสเชิญ").hint()
                    Text(i.code).font(.system(size: 30, weight: .bold, design: .monospaced)).textSelection(.enabled)
                    Text("ใช้ได้ครั้งเดียว · \(i.expiresText)").hint()
                }
                .frame(maxWidth: .infinity)
                .padding(12)
                .background(Theme.bgSoft, in: RoundedRectangle(cornerRadius: 12))
                Button("คัดลอกรหัส") {
                    UIPasteboard.general.string = i.code
                    Toast.show("คัดลอกแล้ว")
                }
                .buttonStyle(PrimaryButtonStyle(height: 46))
                HStack(spacing: 8) {
                    Button("สร้างรหัสใหม่") { run("POST", "/shop/staff/invites", ["role": role]) }.buttonStyle(SecondaryButtonStyle())
                    Button("ยกเลิกรหัส") { run("POST", "/shop/staff/invites/\(i.code)/revoke") }.buttonStyle(SecondaryButtonStyle(danger: true))
                }
                .disabled(staff.busy)
            } else {
                Button("สร้างรหัสเชิญ") { run("POST", "/shop/staff/invites", ["role": role]) }.buttonStyle(PrimaryButtonStyle(height: 46)).disabled(staff.busy)
                Text("รหัสใช้ได้ครั้งเดียว อายุ \(d.inviteHours ?? 48) ชม.").hint()
            }
            Text("พนักงานเปิดแอปร้านค้า เลือก \"เข้าร่วมร้าน (พนักงาน)\" แล้วใส่รหัสนี้").hint()
        }
    }

    private func change(_ p: StaffResponse.Person) { run("PATCH", "/shop/staff/\(p.id)", ["role": p.role == "front" ? "delivery" : "front"]) }

    private func run(_ method: String, _ path: String, _ json: [String: Any?] = [:]) {
        Task { await staff.run { try await APIClient.shared.run(method, path, json) } }
    }
}

extension StaffResponse.Invite {
    var expiresText: String {
        let left = max(0, expiresAt - nowSec)
        return left >= 3600 ? "หมดอายุใน \(left / 3600) ชม." : "หมดอายุใน \((left + 59) / 60) นาที"
    }
}
