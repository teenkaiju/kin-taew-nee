import SwiftUI

/// Token และโฆษณา: 3 การ์ด (คงเหลือ · ค่าบริการ · โปรโมทร้าน) ชวนร้านเพื่อน และสมุดบัญชี
/// ค่าบริการเป็นบิลเงินบาท ไม่หักจาก Token · ในแอปบอกแค่สถานะบิล (ลิงก์จ่ายส่งทางอีเมล)
/// แอปไม่มีช่องเติม Token และไม่มีข้อความชวนไปเติมที่อื่น (เจ้าของเลือก 21 ธ.ค. 2026 · กฎร้านแอป) ห้ามเพิ่มลิงก์หรือคำว่าเติมที่เว็บในหน้านี้
struct TokensPage: View {
    @StateObject private var tokens = Loader<TokensResponse>("/shop/tokens")
    @StateObject private var referral = Loader<ReferralResponse>("/shop/referral")
    @State private var how = false
    @State private var inviting = false

    var body: some View {
        Page(title: "Token และโฆษณา", refresh: { await tokens.load(); await referral.load() }) {
            if let d = tokens.data {
                ErrorBanner(message: tokens.error)
                if d.feeOverdue { NoteBox(text: "ค้างค่าบริการ ร้านปิดชั่วคราว ออเดอร์ที่รับไว้แล้วทำต่อได้", tone: .bad) }
                box("คงเหลือ", "\(num(d.balance)) Token", "1 Token = 1 บาท ไม่มีวันหมดอายุ คืนเป็นเงินไม่ได้")
                box("ค่าบริการเดือนนี้", d.platform.free == true ? "ฟรี" : "\(num(d.platform.estimate.fee)) บาท", feeLine(d.platform)) {
                    ForEach(d.platform.history.filter { $0.status == "unpaid" || $0.status == "overdue" }) { f in
                        Text(billLine(f)).font(.kSubheadline).foregroundStyle(f.slipStatus != "pending" && f.status == "overdue" ? Theme.bad : Theme.ink)
                    }
                    if d.platform.free != true, !d.platform.firstMonth, let next = d.platform.nextAt, next > 0 { ProgressView(value: Double(min(d.platform.completed, next)), total: Double(next)).tint(Theme.brand) }
                    Button("คิดเงินยังไง") { how = true }.buttonStyle(SecondaryButtonStyle())
                }
                promote(d)
                if let r = referral.data, r.code != nil, r.reward > 0 {
                    Button { inviting = true } label: {
                        HStack(spacing: 12) {
                            Image(systemName: "person.2").frame(width: 24)
                            VStack(alignment: .leading, spacing: 1) {
                                Text("ชวนร้านเพื่อนมาเปิด").font(.kBody)
                                Text("ได้ \(num(r.reward)) Token ต่อร้าน").hint()
                            }
                            Spacer()
                            Image(systemName: "chevron.right").font(.footnote).foregroundStyle(Theme.muted)
                        }
                        .foregroundStyle(Theme.ink)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(RowButtonStyle())
                    .card()
                }
                Section2(title: "ความเคลื่อนไหว Token") {
                    if d.ledger.isEmpty { Text("ยังไม่มีรายการ").hint() }
                    ForEach(Array(d.ledger.enumerated()), id: \.offset) { _, l in
                        HStack(alignment: .top) {
                            VStack(alignment: .leading, spacing: 1) {
                                Text(l.note ?? "").font(.kSubheadline)
                                Text(BKK.isToday(l.createdAt) ? "วันนี้ \(BKK.time(l.createdAt))" : BKK.day(l.createdAt)).hint()
                            }
                            Spacer()
                            Text((l.delta > 0 ? "+" : "−") + num(abs(l.delta))).font(.kSubheadline.weight(.semibold)).foregroundStyle(l.delta > 0 ? Theme.ok : Theme.ink)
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
        .sheet(isPresented: $how) { if let p = tokens.data?.platform { FeeSheet(platform: p).solidSheet().presentationDetents([.medium, .large]) } }
        .sheet(isPresented: $inviting) { if let r = referral.data, let code = r.code { InviteSheet(data: r, code: code).solidSheet().presentationDetents([.medium, .large]) } }
    }

    private func box(_ title: String, _ value: String, _ sub: String) -> some View { box(title, value, sub) { EmptyView() } }

    private func box<C: View>(_ title: String, _ value: String, _ sub: String, @ViewBuilder _ more: () -> C) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(title).font(.kSubheadline).foregroundStyle(Theme.muted).accessibilityAddTraits(.isHeader)
            Text(value).font(.kTitle).contentTransition(.numericText())
            Text(sub).hint()
            more()
        }
        .card()
    }

    private func billLine(_ f: TokensResponse.Fee) -> String {
        let bill = "บิล \(monthName(f.month)) \(num(f.fee)) บาท"
        if f.slipStatus == "pending" { return "\(bill) รอทีมงานตรวจสลิป" }
        if f.status == "overdue" { return "\(bill) เลยกำหนดแล้ว" }
        return f.dueAt.map { "\(bill) ครบกำหนด \(BKK.day($0))" } ?? "\(bill) ยังไม่ได้ชำระ"
    }

    private func feeLine(_ p: TokensResponse.Platform) -> String {
        if p.free == true, p.freeUntil == nil { return "ตอนนี้ยังไม่คิดค่าบริการ · ขายสำเร็จ \(num(p.completed)) ออเดอร์" }
        if p.free == true, let until = p.freeUntil { return "ใช้ฟรีถึงสิ้นเดือน \(monthName(until)) · ขายสำเร็จ \(num(p.completed)) ออเดอร์" }
        if p.firstMonth { return "เดือนแรก · ขายสำเร็จ \(num(p.completed)) ออเดอร์" }
        guard let next = p.nextAt else { return "ขายสำเร็จ \(num(p.completed)) ออเดอร์ · ขั้นสูงสุดแล้ว" }
        return "ขายสำเร็จ \(num(p.completed)) ออเดอร์ · ครบ \(num(next)) เป็น \(num(p.nextFee ?? 0)) บาท"
    }

    private func promote(_ d: TokensResponse) -> some View {
        let running = (d.ads.search.active ? 1 : 0) + (d.ads.banner.mine?.review == "approved" ? 1 : 0)
        let spent = d.ads.search.todaySpent + (d.ads.banner.mine?.stats?.todayCost ?? 0)
        return box("โปรโมทร้าน", running > 0 ? "กำลังแสดง \(running) แบบ" : "ยังไม่ได้โปรโมท", running > 0 ? "วันนี้ใช้ไป \(num(spent)) Token" : "ให้ร้านขึ้นก่อนในหน้าแรกและการค้นหา") {
            NavigationLink(value: Route.ads) { Text(running > 0 ? "ดูผลและปรับงบ" : "เลือกวิธีโปรโมท") }.buttonStyle(SecondaryButtonStyle())
        }
    }
}

private func monthName(_ m: String) -> String { BKK.date(m + "-01").map { BKK.text(Int($0.timeIntervalSince1970), "MMM") } ?? m }

/// กติกาค่าบริการและบิลเก่า
private struct FeeSheet: View {
    let platform: TokensResponse.Platform
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        NavigationStack {
            Page(title: "ค่าบริการคิดเงินยังไง", form: true) {
                VStack(alignment: .leading, spacing: 10) {
                    Text("คิดเป็นขั้นตามจำนวนออเดอร์ที่ขายสำเร็จในเดือนนั้น ออเดอร์ที่ยกเลิกไม่นับ")
                    Text("ออกบิลวันที่ 1 ของเดือนถัดไป มีเวลาจ่าย 7 วัน ไม่หักจาก Token")
                    Text("เกินกำหนด ร้านปิดรับออเดอร์จนกว่าจะจ่าย")
                }
                .font(.kBody)
                .fixedSize(horizontal: false, vertical: true)
                .card()
                if !platform.history.isEmpty {
                    Section2(title: "เดือนก่อน ๆ") {
                        ForEach(platform.history) { f in
                            HStack {
                                Text("\(monthName(f.month)) · " + (f.free == 1 ? "ฟรี" : "\(num(f.fee)) บาท")).font(.kSubheadline)
                                Spacer()
                                switch f.status {
                                case "paid": Pill(text: "จ่ายแล้ว", tone: .ok)
                                case "unpaid": Pill(text: "ยังไม่ได้ชำระ", tone: .warn)
                                case "overdue": Pill(text: "เลยกำหนด", tone: .bad)
                                default: if f.free != 1 { Pill(text: "ยกเว้น") }
                                }
                            }
                        }
                    }
                }
            }
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("ปิด") { dismiss() } } }
        }
    }

}

/// ชวนร้านเพื่อนมาเปิด (ซ่อนเมื่อแอดมินปิดรางวัล)
private struct InviteSheet: View {
    let data: ReferralResponse
    let code: String
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        NavigationStack {
            Page(title: "ชวนร้านเพื่อนมาเปิด", form: true) {
                VStack(alignment: .leading, spacing: 12) {
                    Text("ได้ \(num(data.reward)) Token เมื่อร้านที่ชวนได้รับอนุมัติและขายสำเร็จครบ \(num(data.orders)) ออเดอร์").font(.kSubheadline)
                    VStack(spacing: 2) {
                        Text("รหัสชวนของร้าน").hint()
                        Text(code).font(.system(size: 28, weight: .bold, design: .monospaced)).textSelection(.enabled)
                        Text("ร้านใหม่ใส่รหัสนี้ตอนสมัครเปิดร้าน").hint()
                    }
                    .frame(maxWidth: .infinity)
                    .padding(12)
                    .background(Theme.bgSoft, in: RoundedRectangle(cornerRadius: 12))
                    ShareLink(item: URL(string: "\(Config.shopOrigin.absoluteString)/shop/register?ref=\(code)")!, message: Text("มาเปิดร้านบนกินแถวนี้ด้วยกัน ใส่รหัสชวน \(code) ตอนสมัคร")) { Text("ส่งลิงก์ชวน") }.buttonStyle(PrimaryButtonStyle())
                    ForEach(data.invited, id: \.self) { i in
                        HStack {
                            Text(i.name).font(.kSubheadline)
                            Spacer()
                            if i.paid { Pill(text: "ได้ Token แล้ว", tone: .ok) } else if i.status == "approved" { Pill(text: "ขายแล้ว \(num(min(i.completed, data.orders)))/\(num(data.orders))", tone: .brand) } else { Pill(text: "รออนุมัติ", tone: .warn) }
                        }
                    }
                }
                .card()
            }
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("ปิด") { dismiss() } } }
        }
    }
}

// MARK: - โปรโมทร้าน

/// โฆษณา 2 แบบ: เห็นตัวอย่างก่อน แตะเลือกงบ แล้วรู้ว่าได้อะไร (เว็บ: AdsPage.tsx)
struct AdsPage: View {
    @StateObject private var tokens = Loader<TokensResponse>("/shop/tokens")
    var body: some View {
        Page(title: "โปรโมทร้าน", refresh: { await tokens.load() }) {
            if let d = tokens.data {
                ErrorBanner(message: tokens.error)
                Text("เหลือ \(num(d.balance)) Token").font(.kSubheadline).foregroundStyle(Theme.muted)
                SearchAdCard(data: d, tokens: tokens)
                BannerAdCard(data: d, tokens: tokens)
            } else {
                LoadingOrError(error: tokens.error) { await tokens.load() }
            }
        }
        .task { await tokens.load() }
    }
}

/// ตัวอย่างที่ลูกค้าเห็น
private struct AdPreview: View {
    let banner: Bool
    @EnvironmentObject private var store: ShopStore

    private var tag: some View { Text("โฆษณา").font(.kCaption2).foregroundStyle(Theme.muted).padding(.horizontal, 8).padding(.vertical, 2) }

    var body: some View {
        let name = store.shop?.name ?? "", photo = store.shop?.imageUrl
        Group {
            if banner {
                RemoteImage(path: photo)
                    .frame(maxWidth: .infinity).frame(height: 116).clipped()
                    .overlay(alignment: .bottomLeading) {
                        Text(name).font(.kBody.weight(.bold)).foregroundStyle(.white).lineLimit(1).padding(12).frame(maxWidth: .infinity, alignment: .leading)
                            .background(LinearGradient(colors: [.clear, .black.opacity(0.65)], startPoint: .top, endPoint: .bottom))
                    }
                    .overlay(alignment: .topLeading) { tag.background(.white, in: Capsule()).padding(8) }
                    .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
            } else {
                HStack(spacing: 12) {
                    RemoteImage(path: thumb(photo)).frame(width: 60, height: 60).clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                    VStack(alignment: .leading, spacing: 4) {
                        Text(name).font(.kBody.weight(.bold)).lineLimit(1)
                        tag.background(Theme.fill, in: Capsule())
                    }
                    Spacer(minLength: 0)
                }
                .padding(10)
                .background(Theme.surface, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            }
        }
        .padding(12)
        .background(Theme.bgSoft, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(banner ? "ตัวอย่างแบนเนอร์ที่ลูกค้าเห็น" : "ตัวอย่างการ์ดโฆษณาที่ลูกค้าเห็น")
    }
}

/// ราคาสั้น ๆ กับปุ่ม ⓘ เปิดกติกาเต็ม
private struct PriceLine: View {
    let text: String
    let title: String
    let rules: String
    @State private var open = false
    var body: some View {
        HStack(spacing: 0) {
            Text(text).hint()
            Button { open = true } label: { Image(systemName: "info.circle").font(.system(size: 16)).foregroundStyle(Theme.muted).frame(width: 44, height: 32) }.accessibilityLabel(title)
        }
        .alert(title, isPresented: $open) { Button("เข้าใจแล้ว") {} } message: { Text(rules) }
    }
}

/// งบต่อวัน: แตะเลือกหรือพิมพ์เอง แล้วบอกว่าได้อะไร
private struct BudgetField: View {
    @Binding var text: String
    let minimum: Int
    let result: (Int) -> String
    var body: some View {
        let value = Int(text) ?? 0
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text("งบต่อวันสูงสุด").font(.kSubheadline)
                Spacer()
                SmallNumber(label: "งบต่อวันสูงสุด", text: $text)
                Text("Token").font(.kSubheadline)
            }
            FlowLayout {
                ForEach(Array(Set([minimum, 50, 100, 200])).filter { $0 >= minimum }.sorted(), id: \.self) { v in
                    Chip(title: num(v), on: value == v) { text = String(v) }
                }
            }
            Text(value < minimum ? "งบต่อวันขั้นต่ำ \(num(minimum)) Token" : result(value)).font(.kSubheadline.weight(.semibold)).foregroundStyle(value < minimum ? Theme.bad : Theme.ink)
        }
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
        Section2(title: "ขึ้นอันดับต้นในหน้าแรกและการค้นหา") {
            AdPreview(banner: false)
            PriceLine(text: "จ่ายเฉพาะเมื่อขายได้ \(num(data.ads.orderPrice)) Token ต่อออเดอร์", title: "ขึ้นอันดับต้นคิดเงินยังไง", rules: "ร้านได้การ์ดโฆษณาแยกด้านบนรายการร้าน และยังอยู่ตำแหน่งปกติด้วย\n\nหัก \(num(data.ads.orderPrice)) Token ต่อออเดอร์ที่ลูกค้าสั่งจากการ์ดโฆษณาแล้วสำเร็จ ออเดอร์ที่ยกเลิกไม่คิด\n\nครบงบของวันแล้วหยุดเอง พรุ่งนี้กลับมาแสดงใหม่")
            BudgetField(text: $budget, minimum: minimum) { "ได้สูงสุดราว \(num($0 / max(1, data.ads.orderPrice))) ออเดอร์ต่อวัน" }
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
    private func views(_ budget: Int) -> String { "แสดงได้สูงสุดราว \(num(budget / max(1, data.ads.banner.viewTokens) * data.ads.banner.viewCount)) ครั้งต่อวัน" }

    var body: some View {
        let b = data.ads.banner
        let price = "\(num(b.viewTokens)) Token ต่อการแสดง \(num(b.viewCount)) ครั้ง"
        Section2(title: "แบนเนอร์หน้าแรก", note: b.mine?.billing == "flat" ? "เหมาจ่าย \(b.days) วัน · \(num(b.price)) Token" : nil) {
            AdPreview(banner: true)
            if b.mine?.billing != "flat" {
                PriceLine(text: price, title: "แบนเนอร์คิดเงินยังไง", rules: "หักตามการแสดงจริง \(price) (1 คนนับครั้งเดียวในครึ่งชั่วโมง)\n\nแบนเนอร์หลายร้านสลับกันขึ้นเป็นรูปแรกแบบสุ่ม ร้านที่ตั้งงบเท่ากันได้โอกาสเท่ากัน\n\nแอดมินตรวจรูปก่อนขึ้น ยังไม่หัก Token จนกว่าแบนเนอร์จะแสดงจริง")
            }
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
                }
                if perView {
                    BudgetField(text: $budget, minimum: b.minDailyBudget, result: views)
                    if budget != String(m.dailyBudget ?? 0) {
                        Button("บันทึกงบใหม่") { Task { if await tokens.run({ try await APIClient.shared.run("PUT", "/shop/ads/banner/budget", ["daily_budget": Int(budget) ?? 0]) }) { Toast.show("บันทึกงบแล้ว") } } }
                            .buttonStyle(PrimaryButtonStyle(height: 44)).disabled(low || tokens.busy)
                    }
                    Button(m.review == "pending" ? "ยกเลิกแบนเนอร์" : "หยุดแบนเนอร์") { stopping = true }.buttonStyle(SecondaryButtonStyle(danger: true)).disabled(tokens.busy)
                }
            } else {
                if let r = b.rejected { NoteBox(text: "แบนเนอร์ล่าสุดไม่ผ่านการตรวจ: \(r.reviewNote ?? "")" + ((r.price ?? 0) > 0 ? " · คืน \(num(r.price!)) Token แล้ว" : ""), tone: .warn) }
                BudgetField(text: $budget, minimum: b.minDailyBudget, result: views)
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

extension StaffResponse.Invite {
    var expiresText: String {
        let left = max(0, expiresAt - nowSec)
        return left >= 3600 ? "หมดอายุใน \(left / 3600) ชม." : "หมดอายุใน \((left + 59) / 60) นาที"
    }
}
