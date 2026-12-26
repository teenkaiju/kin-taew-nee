import SwiftUI

// หน้ารายการบนมือถือ: ออเดอร์ (M-Orders, M-Past) · แชท (M-Chats) · แจ้งเตือน (M-Noti)

/// โครงหน้าแรกของแท็บ: ชื่อใหญ่ พื้นเทาอ่อน ดึงลงเพื่อโหลดใหม่
struct TabPage<Trailing: View, Content: View>: View {
    let title: String
    var reload: (() async -> Void)?
    @ViewBuilder var trailing: () -> Trailing
    @ViewBuilder var content: () -> Content
    var body: some View {
        ScrollView {
            VStack(spacing: 14) {
                BigTitle(text: title, trailing: trailing).padding(.bottom, -6)
                content()
            }
            // ซ้อนไว้ ไม่ให้กินช่องไฟของกอง หัวข้อทุกแท็บจะได้สูงเท่ากัน
            .overlay(alignment: .top) { if reload != nil { PintoPull() } }
            .padding(.horizontal, 16).padding(.top, 8).padding(.bottom, 24)
        }
        .modifier(Reloads(work: reload))
        .background(Theme.bgSoft)
        .toolbar(.hidden, for: .navigationBar)
    }
}

private struct Reloads: ViewModifier {
    let work: (() async -> Void)?
    func body(content: Content) -> some View {
        if let work { content.refreshable { await PintoPull.hold(work) } } else { content }
    }
}

extension TabPage where Trailing == EmptyView {
    init(title: String, reload: (() async -> Void)? = nil, @ViewBuilder content: @escaping () -> Content) {
        self.init(title: title, reload: reload, trailing: { EmptyView() }, content: content)
    }
}

/// ยังไม่ได้เข้าระบบ: บอกว่าได้อะไร แล้วปุ่มเดียว
struct PhoneGate: View {
    let title: String
    let text: String
    @State private var login = false
    var body: some View {
        EmptyPinto(title: title, text: text) {
            Button("เข้าสู่ระบบ") { login = true }
                .buttonStyle(PillButton(kind: .ink, height: 50, size: 16, full: false, pad: 28))
        }
        .sheet(isPresented: $login) { LoginView() }
    }
}

// MARK: - ออเดอร์

struct PhoneOrders: View {
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var orders: OrdersStore
    @EnvironmentObject private var chrome: TabChrome
    @EnvironmentObject private var cart: CartStore
    /// nil = ยังไม่ได้เลือกเอง: มีของกำลังทำ = เปิดช่องนั้น ไม่มี = ที่ผ่านมา
    @State private var chosen: Int?
    @State private var rating: OrderRow?
    @State private var pending: Set<String> = []
    @State private var filling: String?
    @State private var goShop: String?

    private var tab: Int { chosen ?? (orders.active.isEmpty && !orders.past.isEmpty ? 1 : 0) }

    var body: some View {
        TabPage(title: "ออเดอร์", reload: session.isLoggedIn ? { await reload() } : nil) {
            if !session.isLoggedIn {
                PhoneGate(title: "ยังไม่ได้เข้าสู่ระบบ", text: "เข้าระบบแล้วดูออเดอร์ของคุณได้ที่นี่")
            } else if orders.rows != nil {
                Segments(items: [(0, orders.active.isEmpty ? "กำลังทำ" : "กำลังทำ \(orders.active.count)"), (1, "ที่ผ่านมา")], selection: Binding(get: { tab }, set: { chosen = $0 }))
                if tab == 0 { now } else { past }
                ErrorBanner(message: orders.error)
            } else if let e = orders.error {
                ErrorBanner(message: e)
            } else {
                ProgressView().frame(maxWidth: .infinity).padding(.top, 100)
            }
        }
        .sheet(item: $rating, onDismiss: { Task { await loadPending() } }) { o in ReviewSheet(orderId: o.id, shopName: o.shopName) }
        .opensCheckout($goShop)
        .task(id: orders.rows?.first?.id) { await loadPending() }
        .onAppear { orders.poke() }
    }

    @ViewBuilder private var now: some View {
        if orders.active.isEmpty {
            EmptyPinto(title: "ยังไม่มีออเดอร์ที่กำลังทำ", text: "สั่งแล้วดูได้ที่นี่ว่าร้านทำถึงไหน") {
                Button("เลือกร้าน") { chrome.select?(0) }
                    .buttonStyle(PillButton(kind: .ink, height: 50, size: 16, full: false, pad: 28))
            }
        } else {
            ForEach(orders.active) { o in
                NavigationLink(value: Route.order(o.id)) { ActiveCard(row: o, detail: orders.details[o.id]) }.buttonStyle(PressDown())
            }
        }
    }

    @ViewBuilder private var past: some View {
        if orders.past.isEmpty {
            EmptyPinto(title: "ยังไม่มีออเดอร์ที่ผ่านมา", text: "ออเดอร์ที่รับแล้วจะมาอยู่ตรงนี้")
        } else {
            RowGroup {
                LazyVStack(spacing: 0) {
                    let list = orders.past
                    ForEach(Array(list.enumerated()), id: \.element.id) { i, o in
                        if i > 0 { RowLine() }
                        row(o)
                    }
                }
            }
            NavigationLink { AcctHistoryView() } label: { Text("ค้นหาในประวัติทั้งหมด") }
                .font(.noto(15, .callout, .semibold)).foregroundStyle(Theme.brandDark).frame(minHeight: 44)
        }
    }

    private func row(_ o: OrderRow) -> some View {
        HStack(spacing: 12) {
            NavigationLink(value: Route.order(o.id)) {
                HStack(spacing: 12) {
                    Thumb(path: ShopImages.path(o.shopId), size: 52)
                    VStack(alignment: .leading, spacing: 0) {
                        Text(o.shopName).font(.kHeadline).foregroundStyle(Theme.ink).lineLimit(1)
                        Text("\(dayText(o.createdAt)) \(words(o))").font(.kFootnote).foregroundStyle(Theme.muted).lineLimit(1)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            if o.refundStatus == "awaiting_info" {
                NavigationLink(value: Route.order(o.id)) { Text("รับเงินคืน") }.buttonStyle(small)
            } else if o.status == "completed", pending.contains(o.id) {
                Button("ให้คะแนน") { rating = o }.buttonStyle(small)
            } else {
                Button(filling == o.id ? "กำลังใส่…" : "สั่งอีก") {
                    filling = o.id
                    Task {
                        goShop = await Reorder.fill(cart, orderId: o.id)
                        filling = nil
                    }
                }
                .buttonStyle(small)
                .disabled(filling != nil)
                .accessibilityLabel("สั่งอีกจาก\(o.shopName)")
            }
        }
        .padding(.vertical, 12)
    }

    private var small: PillButton { PillButton(kind: .soft, height: 40, size: 14, full: false, pad: 15) }

    private func words(_ o: OrderRow) -> String {
        switch o.refundStatus {
        case "awaiting_info": return "ยกเลิก รอเลขบัญชีรับเงินคืน"
        case "awaiting_transfer": return "รอร้านคืนเงิน \(baht(o.total))"
        case "sent": return "ร้านแจ้งว่าคืนแล้ว \(baht(o.total))"
        case "done": return "คืนเงินแล้ว \(baht(o.total))"
        case "disputed": return "ทีมงานกำลังตรวจเรื่องคืนเงิน"
        default: return o.status == "completed" ? baht(o.total) : "\(Labels.status(o.status)) \(baht(o.total))"
        }
    }

    private func reload() async {
        await orders.refresh()
        await loadPending()
    }

    private func loadPending() async {
        guard session.isLoggedIn else { return }
        if let r = try? await APIClient.shared.getIfAvailable("/account/reviews", as: MyReviews.self) { pending = Set(r.pending.map(\.orderId)) }
    }
}

/// การ์ดออเดอร์ที่ยังไม่จบ
private struct ActiveCard: View {
    let row: OrderRow
    let detail: OrderDetail?

    var body: some View {
        VStack(spacing: 14) {
            HStack(spacing: 14) {
                Pinto(tiers: Pinto.tiers(row.status), height: 70)
                VStack(alignment: .leading, spacing: 0) {
                    Text(OrderWords.title(row.status, method: row.method)).font(.noto(20, .title3, .bold)).foregroundStyle(Theme.ink)
                    Text([row.shopName, OrderWords.queue(detail?.queue?.no ?? row.queueNo)].compactMap { $0 }.joined(separator: " "))
                        .font(.noto(14, .subheadline)).foregroundStyle(Theme.muted).lineLimit(1)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                side
            }
            RowLine()
            HStack(alignment: .firstTextBaseline) {
                Text(row.items.isEmpty ? "#\(row.code)" : row.items).font(.noto(14, .subheadline)).foregroundStyle(Theme.muted).lineLimit(1)
                Spacer(minLength: 10)
                Text(baht(row.total)).font(.noto(16, .headline, .bold)).foregroundStyle(Theme.ink)
            }
        }
        .padding(16)
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
        .accessibilityHint("เปิดออเดอร์")
    }

    @ViewBuilder private var side: some View {
        if row.unpaid {
            Text("จ่ายเงิน").font(.noto(14, .subheadline, .semibold)).foregroundStyle(.white)
                .padding(.horizontal, 15).frame(minHeight: 40).background(Theme.brand, in: Capsule())
        } else if row.status == "slip_review" {
            StatePill(text: detail?.order.payMethod == "payshop" ? "แจ้งจ่ายแล้ว" : "จ่ายแล้ว")
        } else if row.status == "ready", row.method == "pickup", let c = row.pickupCode {
            pair("รหัสรับ", c)
        } else if row.status == "preparing", let q = detail?.queue {
            if let n = q.ahead, n > 0 { pair("ก่อนหน้าคุณ", "\(n) คิว") } else { StatePill(text: "คิวถัดไป") }
        }
    }

    private func pair(_ a: String, _ b: String) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(a).font(.kCaption).foregroundStyle(Theme.muted)
            Text(b).font(.noto(20, .title3, .bold)).monospacedDigit().foregroundStyle(Theme.brandDark)
        }
        .fixedSize()
    }
}

// MARK: - แชท

struct PhoneChats: View {
    let chats: [ChatRow]?
    let asks: [AskRow]
    let team: TeamChatRow?
    let error: String?
    let reload: () async -> Void
    @EnvironmentObject private var session: Session

    var body: some View {
        TabPage(title: "แชท", reload: session.isLoggedIn ? reload : nil) {
            if !session.isLoggedIn {
                PhoneGate(title: "ยังไม่ได้เข้าสู่ระบบ", text: "เข้าระบบแล้วคุยกับร้านเรื่องออเดอร์ได้ที่นี่")
            } else if let chats {
                if chats.isEmpty, asks.isEmpty {
                    EmptyPinto(title: "ยังไม่มีแชท", text: "สั่งอาหารแล้วคุยกับร้านได้ที่นี่\nเช่น ขอไม่ใส่ผัก หรือบอกว่าใกล้ถึงแล้ว")
                }
                RowGroup {
                    ForEach(Array(ChatEntry.all(chats, asks, team).enumerated()), id: \.element.id) { i, e in
                        if i > 0 { RowLine() }
                        NavigationLink(value: route(e)) { ChatLine(entry: e).padding(.vertical, 12) }
                            .buttonStyle(RowPress())
                            .modifier(DeletableChat(entry: e) { Task { await reload() } })
                    }
                }
                if !chats.isEmpty || !asks.isEmpty {
                    Text("แตะค้างที่แชทเพื่อลบ\nออเดอร์จบแล้วคุยต่อได้ 24 ชั่วโมง แล้วแชทลบเอง\nถามก่อนสั่งลบเมื่อเงียบ 3 วัน").font(.kFootnote).foregroundStyle(Theme.muted).multilineTextAlignment(.center)
                }
                ErrorBanner(message: error)
            } else if let error {
                ErrorBanner(message: error)
            } else {
                ProgressView().frame(maxWidth: .infinity).padding(.top, 100)
            }
        }
    }

    private func route(_ e: ChatEntry) -> Route {
        switch e {
        case .order(let c): .chat(order: c.orderId, shop: c.shopId, name: c.shopName)
        case .ask(let a): .ask(shop: a.shopId, name: a.shopName)
        case .team: .teamChat
        }
    }
}

/// หนึ่งแถวในหน้ารวมแชท: ชื่อ ป้าย เวลา · ใครพิมพ์ล่าสุด · จำนวนที่ยังไม่อ่าน
struct ChatLine: View {
    let entry: ChatEntry
    /// จอกว้าง: ช่องแคบ ป้ายไปอยู่บรรทัดล่างแทน ชื่อร้านจะได้ไม่โดนตัด
    var tags = true

    var body: some View {
        switch entry {
        case .order(let c):
            line(c.shopName, shop: c.shopId, tag: "#\(c.code)", at: c.lastAt ?? c.createdAt, unread: c.unread,
                 last: c.lastBody.map { LastLine(text: $0, mine: c.lastMine, read: c.lastRead, peer: "ร้าน") }, empty: "แตะเพื่อทักร้าน")
                .accessibilityHint("เปิดแชทกับร้าน")
        case .ask(let a):
            line(a.shopName, shop: a.shopId, tag: "ยังไม่สั่ง", at: a.lastAt, unread: a.unread, last: a.last.map { LastLine(text: $0.body, mine: $0.mine, read: $0.read, peer: "ร้าน") }, empty: "")
                .accessibilityHint("เปิดแชทกับร้าน")
        case .team(let t):
            line(TeamChatView.name, shop: nil, tag: nil, at: t?.last?.at, unread: t?.unread ?? 0, last: t?.last.map { LastLine(text: $0.body, mine: $0.mine, read: $0.read, peer: "ทีมงาน") }, empty: "มีปัญหาหรือสงสัยอะไร ทักทีมงานได้")
                .accessibilityHint("เปิดแชทกับทีมงาน")
        }
    }

    private func line(_ name: String, shop: String?, tag: String?, at: Int?, unread: Int, last: LastLine?, empty: String) -> some View {
        HStack(spacing: 12) {
            Thumb(path: shop.flatMap { ShopImages.path($0) }, size: 50, radius: 25)
            VStack(alignment: .leading, spacing: 1) {
                HStack(spacing: 8) {
                    Text(name).font(.kHeadline).foregroundStyle(Theme.ink).lineLimit(1)
                    if tags, let tag {
                        Text(tag).font(.kCaption).foregroundStyle(Theme.muted).padding(.horizontal, 7).padding(.vertical, 1)
                            .background(Theme.fill, in: Capsule()).fixedSize()
                    }
                    Spacer(minLength: 0)
                    if let at { Text(whenText(at)).font(.kFootnote).foregroundStyle(Theme.muted).fixedSize() }
                }
                Group { if let last { last } else { Text(empty).lineLimit(1) } }
                    .font(.noto(14, .subheadline, unread > 0 ? .semibold : .regular))
                    .foregroundStyle(unread > 0 ? Theme.ink : Theme.muted)
            }
            if unread > 0 {
                Text("\(unread)").font(.system(size: 12, weight: .bold)).monospacedDigit().foregroundStyle(.white)
                    .padding(.horizontal, 5).frame(minWidth: 20, minHeight: 20).background(Theme.brand, in: Capsule())
                    .accessibilityLabel("ยังไม่อ่าน \(unread)")
            }
        }
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }
}

// MARK: - แจ้งเตือน

struct PhoneNotifications: View {
    let items: [AppNotification]
    let days: Int?
    let read: ([String]?) -> Void

    var body: some View {
        ScrollView {
            VStack(spacing: 14) {
                if items.isEmpty {
                    EmptyPinto(title: "ยังไม่มีแจ้งเตือน", text: "ออเดอร์ขยับเมื่อไร จะบอกที่นี่")
                } else {
                    let today = items.filter { Calendar.current.isDateInToday(Date(timeIntervalSince1970: TimeInterval($0.createdAt))) }
                    let before = items.filter { n in !today.contains { $0.id == n.id } }
                    if !today.isEmpty { group("วันนี้", today) }
                    if !before.isEmpty { group("ก่อนหน้านี้", before) }
                    if let days { Text("เก็บย้อนหลัง \(days) วัน").font(.kFootnote).foregroundStyle(Theme.muted) }
                }
            }
            .overlay(alignment: .top) { PintoPull() }
            .padding(.horizontal, 16).padding(.top, 4).padding(.bottom, 24)
        }
    }

    @ViewBuilder private func group(_ title: String, _ list: [AppNotification]) -> some View {
        GroupLabel(text: title)
        RowGroup {
            ForEach(Array(list.enumerated()), id: \.element.id) { i, n in
                if i > 0 { RowLine() }
                if let id = NotificationsView.orderId(n.url) {
                    NavigationLink(value: Route.order(id)) { row(n) }.buttonStyle(RowPress())
                        .simultaneousGesture(TapGesture().onEnded { read([n.id]) })
                } else if let id = NotificationsView.shopId(n.url) {
                    NavigationLink(value: Route.shop(id)) { row(n) }.buttonStyle(RowPress())
                        .simultaneousGesture(TapGesture().onEnded { read([n.id]) })
                } else if let id = NotificationsView.askId(n.url) {
                    NavigationLink(value: Route.ask(shop: id, name: "")) { row(n) }.buttonStyle(RowPress())
                        .simultaneousGesture(TapGesture().onEnded { read([n.id]) })
                } else if n.url == "/chat/team" {
                    NavigationLink(value: Route.teamChat) { row(n) }.buttonStyle(RowPress())
                        .simultaneousGesture(TapGesture().onEnded { read([n.id]) })
                } else {
                    Button { read([n.id]) } label: { row(n) }.buttonStyle(RowPress())
                }
            }
        }
    }

    private func row(_ n: AppNotification) -> some View {
        let look = Self.look(n.kind)
        return HStack(alignment: .top, spacing: 12) {
            Group {
                if let icon = look.icon {
                    Image(systemName: icon).font(.system(size: 17, weight: .medium)).foregroundStyle(look.ink)
                } else {
                    Pinto(ink: Theme.brandText, height: 21)
                }
            }
            .frame(width: 42, height: 42)
            .background(look.back, in: Circle())
            VStack(alignment: .leading, spacing: 0) {
                HStack(alignment: .firstTextBaseline, spacing: 10) {
                    Text(n.title).font(.noto(16, .headline, n.read ? .medium : .semibold)).foregroundStyle(Theme.ink)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    Text(whenText(n.createdAt)).font(.kFootnote).foregroundStyle(Theme.muted)
                    Circle().fill(n.read ? .clear : Theme.brand).frame(width: 9, height: 9)
                }
                if !n.body.isEmpty { Text(n.body).font(.noto(14, .subheadline)).foregroundStyle(Theme.muted).lineLimit(2).padding(.trailing, 19) }
            }
        }
        .padding(.vertical, 13)
        .accessibilityElement(children: .combine)
        .accessibilityValue(n.read ? "" : "ยังไม่อ่าน")
    }

    /// ไอคอนตามเรื่อง · ไม่มีไอคอน = ปิ่นโต (เรื่องอาหารของออเดอร์)
    private static func look(_ kind: String) -> (icon: String?, ink: Color, back: Color) {
        switch kind {
        case "chat", "team_chat": ("bubble.left", Theme.ink, Theme.fill)
        case "order_completed", "slip_passed": ("checkmark", Theme.ok, Theme.okBg)
        case "order_cancelled", "order_rejected", "refund_sent": ("arrow.uturn.backward", Theme.ink, Theme.fill)
        case "review_ask": ("star", Theme.warn, Theme.warnBg)
        case "fav_open": ("heart", Theme.brandText, Theme.brandTint)
        case "broadcast", "promo": ("tag", Theme.brandText, Theme.brandTint)
        default: (nil, Theme.brandText, Theme.brandTint)
        }
    }
}

// MARK: - วันเวลา

private let shortDay: DateFormatter = {
    let f = DateFormatter()
    f.locale = Locale(identifier: "th_TH")
    f.dateFormat = "d MMM"
    return f
}()

/// วันนี้ · เมื่อวาน · 18 ธ.ค.
func dayText(_ sec: Int) -> String {
    let d = Date(timeIntervalSince1970: TimeInterval(sec))
    if Calendar.current.isDateInToday(d) { return "วันนี้" }
    if Calendar.current.isDateInYesterday(d) { return "เมื่อวาน" }
    return shortDay.string(from: d)
}

/// วันนี้ = เวลา · ก่อนหน้านั้น = วัน
func whenText(_ sec: Int) -> String {
    Calendar.current.isDateInToday(Date(timeIntervalSince1970: TimeInterval(sec))) ? timeText(sec) : dayText(sec)
}
