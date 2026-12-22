import SwiftUI

// แท็บเพิ่มเติม และหน้าอ่านข้อมูล: แจ้งเตือน คืนเงิน ปัญหา รีวิว ยอดโอนคืน รายงาน งานส่ง

struct RowLabel: View {
    let icon: String
    let title: String
    var sub: String?
    var badge = 0
    var body: some View {
        HStack(spacing: 12) {
            Image(systemName: icon).font(.system(size: 18)).foregroundStyle(Theme.brandDark).frame(width: 40, height: 40).background(Theme.brandTint, in: RoundedRectangle(cornerRadius: 11))
            VStack(alignment: .leading, spacing: 1) {
                Text(title).font(.kBody.weight(.semibold)).foregroundStyle(Theme.ink)
                if let sub { Text(sub).font(.kFootnote).foregroundStyle(Theme.muted).multilineTextAlignment(.leading) }
            }
            Spacer(minLength: 4)
            if badge > 0 {
                Text(badge > 99 ? "99+" : "\(badge)").font(.caption.bold()).foregroundStyle(.white).padding(.horizontal, 7).frame(minHeight: 22).background(Theme.brand, in: Capsule())
            }
            Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(Theme.muted)
        }
        .padding(12)
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(Theme.line))
        .contentShape(Rectangle())
    }
}

struct MoreRow: View {
    let route: Route
    let icon: String
    let title: String
    var sub: String?
    var badge = 0
    var body: some View {
        RouteLink(route: route) { RowLabel(icon: icon, title: title, sub: sub, badge: badge) }.buttonStyle(RowButtonStyle())
    }
}

struct MoreView: View {
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var store: ShopStore

    var body: some View {
        Page(title: "เพิ่มเติม", refresh: { await session.refreshUnread(); await store.loadBadges() }) {
            if store.isOwner { ownerRows } else { staffRows }
            SoundCard()
            AccountCard()
        }
        .task { await session.refreshUnread() }
    }

    @ViewBuilder
    private var ownerRows: some View {
        group("ลูกค้า")
        MoreRow(route: .notifications, icon: "bell", title: "แจ้งเตือน", sub: "ออเดอร์ใหม่ รีวิว Token ซัพพอร์ต ย้อนหลัง 7 วัน", badge: session.unread)
        MoreRow(route: .refunds, icon: "arrow.uturn.backward.circle", title: "คืนเงินลูกค้า", sub: "ออเดอร์ที่ต้องโอนคืนลูกค้า", badge: store.refundsPending)
        MoreRow(route: .problems, icon: "exclamationmark.bubble", title: "ลูกค้าแจ้งปัญหา", sub: "ตอบในแชทภายใน 24 ชม. ไม่อย่างนั้นทีมงานรับเรื่อง")
        MoreRow(route: .reviews, icon: "star", title: "รีวิว", sub: "ดาวและความเห็นลูกค้า ตอบกลับได้")
        group("เมนูและการขาย")
        MoreRow(route: .promos, icon: "gift", title: "ส่งเสริมการขาย", sub: "ชุดคอมโบ ลดราคาเมนู ซื้อครบลด ซื้อ 1 แถม 1")
        MoreRow(route: .codes, icon: "ticket", title: "โค้ดส่วนลด", sub: "สร้างโค้ดให้ลูกค้ากรอกตอนสั่ง ดูจำนวนที่ใช้")
        group("ยอดขายและโฆษณา")
        MoreRow(route: .report, icon: "chart.bar", title: "รายงานยอดขาย", sub: "ยอดรายวัน เมนูขายดี")
        MoreRow(route: .payback, icon: "banknote", title: "ยอดโอนคืนจากแอป", sub: "ส่วนลดโค้ดของแอปที่เราโอนคืนทุกวัน 11:00")
        MoreRow(route: .tokens, icon: "megaphone", title: "Token และโฆษณา", sub: "ยอด Token แบนเนอร์ ดันอันดับ")
        group("ร้านของฉัน")
        MoreRow(route: .staff, icon: "person.2", title: "พนักงานและรหัสเชิญ", sub: "ชวนพนักงานด้วยรหัสเชิญ กำหนดสิทธิ์")
        MoreRow(route: .settings, icon: "slider.horizontal.3", title: "ตั้งค่าร้าน", sub: "เวลาเปิด-ปิด · ค่าส่ง · แผนที่ · รูป")
        MoreRow(route: .holidays, icon: "calendar", title: "วันหยุดร้าน", sub: "หยุดวันนี้ · ตั้งวันหยุดล่วงหน้า ลูกค้าเห็นก่อน 7 วัน")
        MoreRow(route: .tables, icon: "qrcode", title: "พิมพ์ QR โต๊ะ", sub: "ให้ลูกค้าสแกนสั่งจากโต๊ะ")
        group("ช่วยเหลือ")
        MoreRow(route: .support, icon: "questionmark.circle", title: "ติดต่อทีมงาน", sub: "ตอบในเวลาทำการ 9:00–21:00", badge: store.supportUnread)
    }

    @ViewBuilder
    private var staffRows: some View {
        LeaveCard()
        MoreRow(route: .notifications, icon: "bell", title: "แจ้งเตือน", sub: "งานที่ได้รับมอบหมายและเรื่องของร้าน ย้อนหลัง 7 วัน", badge: session.unread)
    }

    private func group(_ s: String) -> some View {
        Text(s).font(.kSubheadline.weight(.semibold)).foregroundStyle(Theme.muted).padding(.top, 6).accessibilityAddTraits(.isHeader)
    }
}

/// เสียงเตือนและหน้าจอของเครื่องนี้
struct SoundCard: View {
    @AppStorage(Chime.key) private var sound = true
    @AppStorage("ktn.shop.awake") private var awake = true
    var body: some View {
        Section2(title: "เสียงและหน้าจอ") {
            SwitchRow(title: "เสียงเตือน", sub: "ออเดอร์ใหม่ ออเดอร์รอเกิน 5 นาที แชทใหม่ และเสียงสั้นตอนกดปุ่ม (ต้องเปิดแอปอยู่)", on: $sound)
            Button("ลองฟังเสียง") { Chime.shared.play(.newOrder, force: true) }.buttonStyle(SecondaryButtonStyle(full: false, height: 38))
            Divider()
            SwitchRow(title: "ไม่ให้หน้าจอดับ", sub: "ใช้ตอนวางเครื่องไว้หน้าร้าน", on: $awake)
        }
    }
}

/// พนักงาน: ร้านและบทบาทที่ใช้อยู่ + ออกจากร้าน
struct LeaveCard: View {
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var store: ShopStore
    @State private var leaving = false
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(store.shop?.name ?? "").font(.kHeadline)
            Text("คุณเป็น\(store.role.title) · เงิน พร้อมเพย์ Token รายงาน และการแก้เมนูเป็นของเจ้าของร้าน").hint()
            Button("ออกจากร้าน") { leaving = true }.buttonStyle(SecondaryButtonStyle(danger: true))
        }
        .card()
        .confirm("ออกจากร้าน \(store.shop?.name ?? "")?", isPresented: $leaving) {
            Button("ออกจากร้าน", role: .destructive) { leave() }
            Button("อยู่ต่อ", role: .cancel) {}
        } message: { Text("ต้องขอรหัสเชิญใหม่จากเจ้าของร้านถ้าจะกลับมา") }
    }

    private func leave() {
        Task {
            do {
                try await APIClient.shared.run("POST", "/staff/leave")
                store.reset()
                await session.reload()
                await store.load()
            } catch { Toast.show(error) }
        }
    }
}

/// บัญชีที่ใช้อยู่ + ออกจากระบบ
struct AccountCard: View {
    @EnvironmentObject private var session: Session
    @State private var asking = false
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(session.user?.name ?? "").font(.kHeadline)
            if let e = session.user?.email { Text(e).hint().privacySensitive() }
            TermsLinks()
            Button("ออกจากระบบ") { asking = true }.buttonStyle(SecondaryButtonStyle())
            Text("เวอร์ชัน \(Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "-")").font(.kCaption).foregroundStyle(Theme.muted)
        }
        .card()
        .confirm("ออกจากระบบ?", isPresented: $asking) {
            Button("ออกจากระบบ", role: .destructive) { Task { await session.logout() } }
            Button("ยกเลิก", role: .cancel) {}
        } message: { Text("ออเดอร์ใหม่จะไม่เตือนในเครื่องนี้จนกว่าจะเข้าใหม่") }
    }
}

struct NotificationsPage: View {
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var router: Router
    @StateObject private var list = Loader<NotificationsResponse>("/notifications?lang=th")

    var body: some View {
        Page(title: "แจ้งเตือนของร้าน", refresh: { await list.load() }) {
            if let d = list.data {
                if d.notifications.isEmpty { EmptyNote(text: "ยังไม่มีแจ้งเตือน") }
                CardGrid(spacing: 8) {
                    ForEach(d.notifications) { n in
                        Button { if let u = n.url { router.open(url: u) } } label: {
                            HStack(alignment: .top, spacing: 10) {
                                Circle().fill(n.read ? Color.clear : Theme.brand).frame(width: 8, height: 8).padding(.top, 7)
                                VStack(alignment: .leading, spacing: 3) {
                                    Text(n.title).font(.kBody.weight(n.read ? .regular : .semibold)).foregroundStyle(Theme.ink)
                                    if let b = n.body, !b.isEmpty { Text(b).font(.kSubheadline).foregroundStyle(Theme.muted) }
                                    Text(BKK.isToday(n.createdAt) ? BKK.time(n.createdAt) : BKK.dayTime(n.createdAt)).font(.kCaption).foregroundStyle(Theme.muted)
                                }
                                .multilineTextAlignment(.leading)
                                Spacer(minLength: 0)
                            }
                            .card()
                        }
                        .buttonStyle(RowButtonStyle())
                    }
                }
                Text("เก็บย้อนหลัง \(d.days ?? 7) วัน").hint()
            } else {
                LoadingOrError(error: list.error) { await list.load() }
            }
        }
        .task {
            await list.load()
            guard list.data?.notifications.contains(where: { !$0.read }) == true else { return }
            try? await APIClient.shared.run("POST", "/notifications/read")
            await session.refreshUnread()
        }
    }
}

// MARK: - คืนเงิน

struct RefundsPage: View {
    @EnvironmentObject private var store: ShopStore
    @StateObject private var refunds = Loader<RefundsResponse>("/shop/refunds")
    @State private var sending: String?

    private static func status(_ s: String) -> Pill {
        switch s {
        case "awaiting_info": return Pill(text: "รอลูกค้าส่งข้อมูลบัญชี")
        case "awaiting_transfer": return Pill(text: "ต้องโอนคืน", tone: .brand)
        case "sent": return Pill(text: "โอนแล้ว · รอลูกค้ายืนยัน", tone: .warn)
        case "done": return Pill(text: "คืนเงินแล้ว", tone: .ok)
        default: return Pill(text: "ลูกค้าแจ้งยังไม่ได้รับ · แอดมินตรวจ", tone: .bad)
        }
    }

    var body: some View {
        Page(title: "คืนเงินลูกค้า", refresh: { await refunds.load() }) {
            ErrorBanner(message: refunds.data == nil ? nil : refunds.error)
            if let list = refunds.data?.refunds {
                let active = list.filter { $0.status == "awaiting_transfer" }
                let rest = list.filter { $0.status != "awaiting_transfer" }
                ForEach(active) { r in due(r) }
                if active.isEmpty { EmptyNote(text: "ไม่มีรายการที่ต้องโอนคืนตอนนี้") }
                ForEach(rest.filter { $0.status == "disputed" }) { r in DisputeCard(refund: r) }
                if !rest.isEmpty {
                    Section2(title: "รายการอื่น") {
                        ForEach(rest) { r in
                            VStack(alignment: .leading, spacing: 4) {
                                HStack {
                                    Text("#\(r.code) · \(baht(r.amount))").font(.kSubheadline.weight(.semibold))
                                    Spacer()
                                    Self.status(r.status)
                                }
                                if let x = r.reason, !x.isEmpty { Text(x).hint() }
                            }
                            if r.id != rest.last?.id { Divider() }
                        }
                    }
                }
            } else {
                LoadingOrError(error: refunds.error) { await refunds.load() }
            }
        }
        .task { await refunds.load() }
    }

    private func due(_ r: ShopRefund) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .top) {
                Text("#\(r.code) · ต้องโอนคืน \(baht(r.amount))").font(.kHeadline)
                Spacer()
                TimelineView(.periodic(from: .now, by: 30)) { ctx in
                    Text(left(r.deadlineAt, Int(ctx.date.timeIntervalSince1970))).font(.kFootnote.weight(.semibold)).foregroundStyle(Theme.bad)
                }
            }
            if let x = r.reason, !x.isEmpty { Text("เหตุผล: \(x)").font(.kSubheadline) }
            VStack(spacing: 8) {
                KV(key: "ช่องทาง", value: r.channel == "bank" ? "บัญชี \(r.bank ?? "")" : "พร้อมเพย์")
                KV(key: r.channel == "bank" ? "เลขบัญชี" : "เบอร์/เลขพร้อมเพย์", value: r.accountNo ?? "-")
                KV(key: "ชื่อบัญชี", value: r.accountName ?? "-")
            }
            .padding(12)
            .background(Theme.bgSoft, in: RoundedRectangle(cornerRadius: 12))
            Text("ข้อมูลนี้จะถูกลบเมื่อลูกค้ายืนยันว่าได้รับเงินแล้ว").hint()
            PickImageButton { img in await send(r, img) } label: {
                Text(sending == r.id ? "กำลังส่ง…" : "แนบสลิปโอนคืน").font(.kHeadline).foregroundStyle(.white)
                    .frame(maxWidth: .infinity, minHeight: 48).background(Theme.brand, in: RoundedRectangle(cornerRadius: 12))
            }
            .disabled(sending != nil)
            Button(r.channel == "bank" ? "คัดลอกเลขบัญชี" : "คัดลอกเบอร์พร้อมเพย์") {
                UIPasteboard.general.string = r.accountNo ?? ""
                Toast.show("คัดลอกแล้ว")
            }
            .buttonStyle(SecondaryButtonStyle())
        }
        .card()
    }

    private func left(_ deadline: Int?, _ now: Int) -> String {
        guard let deadline else { return "" }
        let s = deadline - now
        return s <= 0 ? "เลยกำหนดแล้ว" : "เหลือ \(s / 3600) ชม. \((s % 3600) / 60) นาที"
    }

    private func send(_ r: ShopRefund, _ img: UIImage) async {
        sending = r.id
        let file = await Task.detached(priority: .userInitiated) { ImageEncoder.slip(img) }.value
        if await refunds.run({ try await APIClient.shared.upload("/shop/refunds/\(r.id)/slip", file: file, as: EmptyResponse.self) }) {
            Toast.show("ส่งสลิปแล้ว รอลูกค้ายืนยัน")
            await store.loadBadges()
        }
        sending = nil
    }
}

/// ข้อพิพาทเรื่องเงิน: เจ้าของสลิปกดยินยอมให้แอดมินดูสลิปเฉพาะเรื่องนี้
struct DisputeCard: View {
    let refund: ShopRefund
    @StateObject private var info: Loader<DisputeResponse>
    @State private var asking = false

    init(refund: ShopRefund) {
        self.refund = refund
        _info = StateObject(wrappedValue: Loader("/orders/\(refund.orderId)/dispute"))
    }

    var body: some View {
        Group {
            if let d = info.data?.dispute {
                VStack(alignment: .leading, spacing: 8) {
                    Text("#\(refund.code) · \(d.kind == "payment_not_received" ? "ร้านแจ้งว่าไม่ได้รับเงิน" : "ลูกค้าแจ้งว่ายังไม่ได้เงินคืน")").font(.kSubheadline.weight(.semibold)).foregroundStyle(Theme.warn)
                    Text("แอดมินกำลังตรวจเรื่องนี้ แอดมินมองไม่เห็นข้อมูลเงินของคุณ เว้นแต่คุณยินยอมให้ดูสลิปของออเดอร์นี้เท่านั้น").font(.kSubheadline)
                    if d.slipShared {
                        Text("✓ ยินยอมให้แอดมินดูสลิปแล้ว (หมดสิทธิ์ดูเมื่อปิดเรื่อง)").font(.kSubheadline).foregroundStyle(Theme.ok)
                    } else if d.canShare {
                        Button("ยินยอมให้แอดมินดูสลิป") { asking = true }.buttonStyle(SecondaryButtonStyle()).disabled(info.busy)
                    }
                    ErrorBanner(message: info.error)
                }
                .padding(14)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(Theme.warnBg, in: RoundedRectangle(cornerRadius: 16))
            }
        }
        .task { await info.load() }
        .confirm("ให้แอดมินดูสลิปของออเดอร์นี้เพื่อตัดสินเรื่องนี้?", isPresented: $asking) {
            Button("ยินยอม") { Task { await info.run { try await APIClient.shared.run("POST", "/orders/\(refund.orderId)/dispute/share-slip") } } }
            Button("ยกเลิก", role: .cancel) {}
        }
    }
}

// MARK: - ปัญหา รีวิว ยอดโอนคืน

struct ProblemsPage: View {
    @StateObject private var list = Loader<ProblemsResponse>("/shop/problems")

    private func pill(_ s: String) -> Pill {
        switch s {
        case "open": return Pill(text: "รอร้านตอบ", tone: .brand)
        case "escalated": return Pill(text: "ทีมงานรับเรื่องแล้ว", tone: .bad)
        case "following": return Pill(text: "ทีมงานกำลังติดตาม", tone: .warn)
        default: return Pill(text: "ปิดแล้ว")
        }
    }

    var body: some View {
        Page(title: "ลูกค้าแจ้งปัญหา", refresh: { await list.load() }) {
            Text("ตอบลูกค้าในแชทออเดอร์ภายใน 24 ชม. ถ้าร้านไม่ตอบ ทีมงานจะรับเรื่องต่อ").hint()
            if let ps = list.data?.problems {
                if ps.isEmpty { EmptyNote(text: "ยังไม่มีลูกค้าแจ้งปัญหา") }
                ForEach(ps) { p in
                    VStack(alignment: .leading, spacing: 8) {
                        HStack(alignment: .top) {
                            Text("#\(p.code) · \(p.categoryText ?? "")").font(.kHeadline)
                            Spacer()
                            pill(p.status)
                        }
                        if let b = p.body, !b.isEmpty { Text("\"\(b)\"").font(.kSubheadline) }
                        Text(BKK.dayTime(p.createdAt) + (p.status == "open" && p.shopRepliedAt == nil ? " · เหลือ \(max(0, (p.createdAt + 86400 - nowSec + 3599) / 3600)) ชม. ก่อนทีมงานรับเรื่อง" : "")).hint()
                        if p.status != "closed" {
                            NavigationLink(value: Route.chat(p.orderId)) { Text("ตอบในแชท") }.buttonStyle(PrimaryButtonStyle(height: 44))
                        }
                    }
                    .card()
                }
            } else {
                LoadingOrError(error: list.error) { await list.load() }
            }
        }
        .task { await list.load() }
    }
}

struct ReviewsPage: View {
    @StateObject private var list = Loader<ReviewsResponse>("/shop/reviews")
    @State private var draft: [String: String] = [:]

    var body: some View {
        Page(title: "รีวิวจากลูกค้า", refresh: { await list.load() }) {
            if let d = list.data {
                if let r = d.rating {
                    HStack(spacing: 8) {
                        Text(String(format: "%.1f", r)).font(.kTitle)
                        Stars(value: r, size: 20)
                        Text("\(d.ratingCount ?? 0) รีวิว").hint()
                    }
                }
                ErrorBanner(message: list.error)
                if d.reviews.isEmpty { EmptyNote(text: "ยังไม่มีรีวิว ลูกค้ารีวิวได้หลังได้รับอาหาร") }
                ForEach(d.reviews, id: \.orderId) { r in
                    VStack(alignment: .leading, spacing: 8) {
                        HStack {
                            Stars(value: Double(r.rating))
                            Spacer()
                            Text("\(r.name ?? "ลูกค้า") · #\(r.code ?? "") · \(BKK.day(r.createdAt))").font(.kCaption).foregroundStyle(Theme.muted)
                        }
                        if let b = r.body, !b.isEmpty { Text(b).font(.kBody) } else { Text("ไม่มีข้อความ").hint() }
                        if let a = r.reply, !a.isEmpty {
                            Text("**ร้านตอบ:** \(a)").font(.kSubheadline).padding(10).frame(maxWidth: .infinity, alignment: .leading).background(Theme.bgSoft, in: RoundedRectangle(cornerRadius: 10))
                        } else {
                            HStack(alignment: .bottom, spacing: 8) {
                                TextField("ตอบลูกค้า (ทุกคนเห็น)", text: text(r.orderId), axis: .vertical).font(.kBody).lineLimit(1...4)
                                    .padding(.horizontal, 12).padding(.vertical, 10).background(Theme.bgSoft, in: RoundedRectangle(cornerRadius: 10))
                                Button("ตอบ") { reply(r.orderId) }
                                    .buttonStyle(SecondaryButtonStyle(full: false))
                                    .disabled(list.busy || (draft[r.orderId] ?? "").trimmingCharacters(in: .whitespaces).isEmpty)
                            }
                        }
                    }
                    .card()
                }
                Text("ลูกค้ารีวิวได้หลังได้รับอาหาร ภายใน 7 วัน · 1 ออเดอร์ 1 รีวิว · ร้านตอบได้ 1 ครั้ง").hint()
            } else {
                LoadingOrError(error: list.error) { await list.load() }
            }
        }
        .task { await list.load() }
    }

    private func text(_ id: String) -> Binding<String> {
        Binding(get: { draft[id] ?? "" }, set: { draft[id] = String($0.prefix(300)) })
    }

    private func reply(_ id: String) {
        let body = (draft[id] ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        Task { if await list.run({ try await APIClient.shared.run("POST", "/shop/reviews/\(id)/reply", ["reply": body]) }) { draft[id] = nil } }
    }
}

struct PaybackPage: View {
    @StateObject private var info = Loader<PaybackResponse>("/shop/payback")

    var body: some View {
        Page(title: "ยอดโอนคืนจากแอป", refresh: { await info.load() }) {
            Text("ลูกค้าใช้โค้ดของกินแถวนี้ (ชวนเพื่อน หรือโค้ดจากแอป) ร้านรับเงินน้อยลงเท่าส่วนลด เราโอนส่วนนี้คืนเข้าพร้อมเพย์ร้านทุกวัน 11:00").hint()
            if let d = info.data {
                VStack(alignment: .leading, spacing: 10) {
                    HStack {
                        Text("รอบ \(BKK.day(d.nextRoundAt)) 11:00").font(.kSubheadline).foregroundStyle(Theme.muted)
                        Spacer()
                        Text(baht(d.dueAmount)).font(.kTitle2)
                    }
                    if d.todayAmount > 0 { Text("ของวันนี้ \(baht(d.todayAmount)) จะโอนในรอบถัดไป").hint() }
                    if d.orders.isEmpty { Text("ยังไม่มีออเดอร์ที่ใช้โค้ดของแอป").hint() }
                    ForEach(d.orders, id: \.code) { o in
                        KV(key: "#\(o.code) · \(o.isInvite ? "ชวนเพื่อน" : o.discountCode ?? "โค้ดจากแอป") · \(BKK.dayTime(o.createdAt))", value: baht(o.platformDiscount))
                    }
                }
                .card()
                Text("โค้ดที่ร้านสร้างเองไม่อยู่ในยอดนี้ ร้านออกส่วนลดเอง").hint()
                Section2(title: "โอนแล้ว") {
                    if d.history.isEmpty { Text("ยังไม่มีการโอนคืน").hint() }
                    ForEach(d.history) { h in
                        VStack(alignment: .leading, spacing: 2) {
                            KV(key: BKK.dayTime(h.paidAt), value: "\(baht(h.amount)) (\(h.orderCount) ออเดอร์)")
                            if let s = h.slipRef, !s.isEmpty { Text("เลขอ้างอิง \(s)").hint() }
                        }
                    }
                }
            } else {
                LoadingOrError(error: info.error) { await info.load() }
            }
        }
        .task { await info.load() }
    }
}

// MARK: - รายงาน

struct ReportPage: View {
    @StateObject private var report = Loader<ReportResponse>("/shop/report")
    @State private var period = "today"
    @State private var list = "day"

    private struct Row: Identifiable { let id: String; let orders: Int; let revenue: Int }

    var body: some View {
        Page(title: "รายงานยอดขาย", refresh: { await report.load() }) {
            if let r = report.data { content(r) } else { LoadingOrError(error: report.error) { await report.load() } }
        }
        .task { await report.load() }
    }

    /// เติมวันที่ไม่มีออเดอร์ให้เป็น 0 (30 วันล่าสุด)
    private func days(_ r: ReportResponse) -> [Row] {
        let hit = Dictionary(r.days.map { ($0.d, $0) }, uniquingKeysWith: { a, _ in a })
        return (0..<30).reversed().map { i in
            let d = BKK.addDays(r.today, -i)
            return Row(id: d, orders: hit[d]?.orders ?? 0, revenue: hit[d]?.revenue ?? 0)
        }
    }

    @ViewBuilder
    private func content(_ r: ReportResponse) -> some View {
        let days = days(r)
        let week = Array(days.suffix(7))
        let month = r.months.first { $0.m == r.month }
        let picked = period == "today" ? Array(days.suffix(1)) : week
        let revenue = period == "month" ? (month?.revenue ?? 0) : picked.reduce(0) { $0 + $1.revenue }
        let orders = period == "month" ? (month?.orders ?? 0) : picked.reduce(0) { $0 + $1.orders }
        Segments(options: [("today", "วันนี้"), ("week", "7 วัน"), ("month", "เดือนนี้")], value: $period)
        LazyVGrid(columns: [GridItem(.adaptive(minimum: 150), spacing: 10)], spacing: 10) {
            StatBox(label: "ยอดขาย", value: baht(revenue), hot: true)
            StatBox(label: "ออเดอร์", value: num(orders))
            StatBox(label: "เฉลี่ยต่อออเดอร์", value: orders > 0 ? baht(revenue / orders) : "–")
            StatBox(label: "ยกเลิก/ปฏิเสธ (เดือนนี้)", value: num(r.rejectedThisMonth))
        }
        Section2(title: "ยอดรายวัน 7 วันล่าสุด") {
            let top = max(1, week.map(\.revenue).max() ?? 1)
            HStack(alignment: .bottom, spacing: 8) {
                ForEach(week) { d in
                    VStack(spacing: 4) {
                        Text(d.revenue > 0 ? num(d.revenue / 100) : " ").font(.kCaption2).foregroundStyle(Theme.muted).lineLimit(1).minimumScaleFactor(0.6)
                        RoundedRectangle(cornerRadius: 6)
                            .fill(d.id == r.today ? Theme.brand : Theme.brand.opacity(0.35))
                            .frame(height: max(3, 110 * CGFloat(d.revenue) / CGFloat(top)))
                        Text(BKK.date(d.id).map { dayShort[BKK.clock(Int($0.timeIntervalSince1970)).day] } ?? "").font(.kCaption).foregroundStyle(Theme.muted)
                    }
                    .frame(maxWidth: .infinity)
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel("\(label(d.id)) \(baht(d.revenue)) \(d.orders) ออเดอร์")
                }
            }
            .frame(height: 150, alignment: .bottom)
            Text("นับเฉพาะออเดอร์สำเร็จ · เวลาไทย").hint()
        }
        Section2(title: "เมนูขายดีเดือนนี้") {
            if r.topItems.isEmpty { Text("ยังไม่มีข้อมูล").hint() }
            ForEach(Array(r.topItems.enumerated()), id: \.offset) { i, t in KV(key: "\(i + 1). \(t.name)", value: "\(num(t.qty)) จาน · \(baht(t.revenue))") }
        }
        Section2(title: "วิธีรับอาหาร (เดือนนี้)") {
            if r.methods.isEmpty { Text("ยังไม่มีข้อมูล").hint() }
            ForEach(r.methods, id: \.method) { m in KV(key: Labels.method(m.method), value: "\(num(m.orders)) ออเดอร์") }
        }
        Section2(title: list == "day" ? "ยอดขาย 30 วันล่าสุด" : "ยอดขายรายเดือน") {
            Segments(options: [("day", "รายวัน"), ("month", "รายเดือน")], value: $list)
            let rows = (list == "day" ? days : r.months.map { Row(id: $0.m, orders: $0.orders, revenue: $0.revenue) }.sorted { $0.id < $1.id }).reversed().filter { $0.orders > 0 }
            if rows.isEmpty { Text("ยังไม่มีออเดอร์สำเร็จ").hint() }
            ForEach(rows) { d in KV(key: label(d.id), value: "\(num(d.orders)) ออเดอร์ · \(baht(d.revenue))") }
        }
    }

    private func label(_ d: String) -> String {
        guard let date = BKK.date(d.count == 7 ? d + "-01" : d) else { return d }
        return BKK.text(Int(date.timeIntervalSince1970), d.count == 7 ? "MMM yyyy" : "d MMM")
    }
}

// MARK: - งานส่ง (พนักงานส่ง)

struct DeliveriesView: View {
    @StateObject private var list = Loader<DeliveriesResponse>("/shop/deliveries")
    @Environment(\.openURL) private var openURL
    @EnvironmentObject private var store: ShopStore
    @Environment(\.screen) private var screen
    @State private var mapFor: String?
    @State private var busy: String?

    var body: some View {
        Group { if screen.wide { WideJobs(list: list, busy: busy, step: step) } else { phone } }
            .task {
                while !Task.isCancelled {
                    await list.load()
                    if list.error == nil { store.connected() }
                    try? await Task.sleep(nanoseconds: 10_000_000_000)
                }
            }
            .onChange(of: list.data?.jobs.filter(\.active).map(\.id)) { old, new in
                store.activeJobs = new?.count ?? 0
                guard let old, let new, !Set(new).subtracting(old).isEmpty else { return }
                Chime.shared.play(.newOrder)
                Toast.show("มีงานส่งใหม่")
            }
    }

    private var phone: some View {
        Page(title: "งานส่งของฉัน", refresh: { await list.load() }) {
            if let jobs = list.data?.jobs {
                ErrorBanner(message: list.error)
                let active = jobs.filter(\.active)
                let done = jobs.filter { !$0.active }
                if active.isEmpty { EmptyNote(text: "ยังไม่มีงานส่ง ร้านมอบงานให้เมื่อไหร่จะขึ้นที่นี่") }
                ForEach(active) { j in card(j) }
                if !done.isEmpty {
                    Section2(title: "ส่งแล้ว (6 ชม. ล่าสุด)") {
                        ForEach(done) { j in
                            HStack {
                                Text("#\(j.code) · \(j.customerName ?? "ลูกค้า")").font(.kSubheadline)
                                Spacer()
                                Pill.order(j.status)
                            }
                        }
                    }
                }
                Text("เห็นเฉพาะออเดอร์ที่ร้านมอบให้คุณ").hint()
            } else {
                LoadingOrError(error: list.error) { await list.load() }
            }
        }
    }

    private func card(_ j: DeliveryJob) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text("#\(j.code)").font(.kHeadline)
                Spacer()
                Pill(text: j.status == "delivering" ? "กำลังส่ง" : "รอออกไปส่ง", tone: j.status == "delivering" ? .brand : .ok)
            }
            Text(j.items.map { $0.name + (($0.optionsText ?? "").isEmpty ? "" : " \($0.optionsText!)") + " x\($0.qty)" }.joined(separator: ", ")).font(.kBody)
            if j.distanceM != nil || !(j.deliveryNote ?? "").isEmpty {
                Label([j.distanceM.map { String(format: "%.1f กม.", $0 / 1000) }, j.deliveryNote].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " · "), systemImage: "mappin.and.ellipse")
                    .font(.kSubheadline).padding(10).frame(maxWidth: .infinity, alignment: .leading).background(Theme.bgSoft, in: RoundedRectangle(cornerRadius: 10))
            }
            Text("\(j.customerName ?? "ลูกค้า") · \(j.paid ? "จ่ายแล้ว" : "ยังไม่จ่าย") \(baht(j.total))").hint()
            if mapFor == j.id, let lat = j.deliveryLat, let lng = j.deliveryLng { SpotMap(point: Coord(lat: lat, lng: lng)) }
            HStack(spacing: 8) {
                Button(j.status == "preparing" ? "ออกไปส่ง" : "ส่งถึงแล้ว") { step(j, j.status == "preparing" ? "out" : "done") }
                    .buttonStyle(PrimaryButtonStyle(height: 48, cap: .infinity)).disabled(busy == j.id)
                NavigationLink(value: Route.chat(j.id)) { square("bubble.left") }.accessibilityLabel("แชทกับลูกค้า")
                if let lat = j.deliveryLat, let lng = j.deliveryLng {
                    Button { withAnimation(Motion.move) { mapFor = mapFor == j.id ? nil : j.id } } label: { square("map") }.accessibilityLabel(mapFor == j.id ? "ซ่อนแผนที่" : "ดูแผนที่")
                    Button { openURL(URL(string: "https://www.google.com/maps/dir/?api=1&destination=\(lat),\(lng)")!) } label: { square("location.north.line") }.accessibilityLabel("นำทางด้วย Google Maps")
                }
            }
        }
        .card()
    }

    private func square(_ icon: String) -> some View {
        Image(systemName: icon).font(.system(size: 18)).foregroundStyle(Theme.ink).frame(width: 48, height: 48)
            .background(Theme.surface, in: RoundedRectangle(cornerRadius: 12)).overlay(RoundedRectangle(cornerRadius: 12).stroke(Theme.line))
    }

    private func step(_ j: DeliveryJob, _ s: String) {
        busy = j.id
        Task {
            if await list.run({ try await APIClient.shared.run("POST", "/shop/deliveries/\(j.id)/\(s)") }) {
                Haptic.success()
                Chime.shared.play(.done)
            }
            busy = nil
        }
    }
}
