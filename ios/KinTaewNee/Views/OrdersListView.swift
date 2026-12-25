import SwiftUI

/// ออเดอร์ของฉัน (แบบ A): การ์ดใหญ่ออเดอร์ที่กำลังทำ + แถวย่อออเดอร์อื่นที่ยังไม่จบ + ก่อนหน้า
struct OrdersListView: View {
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var cart: CartStore
    @Environment(\.pane) private var pane
    @Environment(\.screen) private var screen
    @State private var orders: [OrderRow]?
    @State private var hero: OrderDetail?
    @State private var error: String?
    @State private var showAllPast = false
    @State private var reordering: String?
    @State private var goShop: String?

    static let done: Set<String> = ["completed", "cancelled", "rejected"]
    private static let unpaid: Set<String> = ["pending_payment", "awaiting_slip"]

    private var active: [OrderRow] { (orders ?? []).filter { !Self.done.contains($0.status) } }
    private var past: [OrderRow] { (orders ?? []).filter { Self.done.contains($0.status) } }
    /// ออเดอร์ที่ขึ้นการ์ดใหญ่: ตัวแรกที่จ่ายแล้ว ถ้าไม่มีใช้ตัวแรกที่ยังไม่จบ
    private var heroRow: OrderRow? { active.first { !Self.unpaid.contains($0.status) } ?? active.first }

    var body: some View {
        if screen.wide { wide } else { PhoneOrders() }
    }

    private var wide: some View {
        Group {
            if !session.isLoggedIn {
                LoginRequiredView(title: "ยังไม่ได้เข้าสู่ระบบ", message: "เข้าสู่ระบบเพื่อดูออเดอร์ของคุณ")
            } else if let orders, orders.isEmpty {
                ContentUnavailableView("ยังไม่มีออเดอร์", systemImage: "bag", description: Text("สั่งอาหารจากหน้าแรกได้เลย"))
            } else if orders != nil {
                content
            } else if let error {
                ErrorBanner(message: error).padding()
            } else {
                ProgressView()
            }
        }
        .navigationTitle("ออเดอร์ของฉัน")
        .task(id: session.user?.id) { await load() }
        .opensCheckout($goShop)
    }

    private var content: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                if !active.isEmpty {
                    Text("กำลังดำเนินการ · \(active.count)").font(.kTitle3)
                    if let h = heroRow {
                        if let hero, hero.order.id == h.id {
                            ActiveOrderCard(detail: hero)
                        } else {
                            compact(h)
                        }
                    }
                    ForEach(active.filter { $0.id != heroRow?.id }) { o in
                        compact(o)
                    }
                }
                if !past.isEmpty {
                    HStack {
                        Text("ก่อนหน้า").font(.kTitle3)
                        Spacer()
                        if past.count > 5 {
                            Button(showAllPast ? "ย่อ" : "ดูทั้งหมด") { withAnimation { showAllPast.toggle() } }
                                .font(.kSubheadline.weight(.semibold))
                        }
                    }
                    .padding(.top, active.isEmpty ? 0 : 6)
                    VStack(spacing: 0) {
                        let list = showAllPast ? past : Array(past.prefix(5))
                        ForEach(Array(list.enumerated()), id: \.element.id) { i, o in
                            if i > 0 { Divider() }
                            pastRow(o)
                        }
                    }
                    .card()
                }
                ErrorBanner(message: error)
            }
            .padding()
        }
        .background(Theme.bgSoft)
        .refreshable { await load() }
    }

    private func compact(_ o: OrderRow) -> some View {
        PaneLink(.order(o.id)) { CompactOrderRow(order: o).ring(pane?.id == Route.order(o.id).id) }
            .buttonStyle(.plain)
    }

    private func pastRow(_ o: OrderRow) -> some View {
        HStack(alignment: .center, spacing: 10) {
            PaneLink(.order(o.id)) {
                VStack(alignment: .leading, spacing: 3) {
                    Text(o.shopName).font(.kHeadline).foregroundStyle(pane?.id == Route.order(o.id).id ? Theme.brandDark : Theme.ink)
                    if let s = o.itemSummary {
                        Text(s).font(.kSubheadline).foregroundStyle(Theme.muted).lineLimit(1)
                    }
                    Text("\(baht(o.total)) · \(Labels.status(o.status)) · \(timeText(o.createdAt))")
                        .font(.kCaption).foregroundStyle(Theme.muted)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            if o.status == "completed" {
                Button(reordering == o.id ? "กำลังใส่ตะกร้า…" : "สั่งอีกครั้ง") {
                    reordering = o.id
                    Task {
                        goShop = await Reorder.fill(cart, orderId: o.id)
                        reordering = nil
                    }
                }
                .font(.kSubheadline.weight(.semibold))
                .buttonStyle(.bordered)
                .disabled(reordering != nil)
            }
        }
        .padding(.vertical, 10)
    }

    private func load() async {
        guard session.isLoggedIn else { orders = nil; hero = nil; return }
        do {
            orders = try await APIClient.shared.get("/orders", as: OrdersResponse.self).orders
            error = nil
            // จอกว้าง: เปิดออเดอร์ล่าสุดไว้ในช่องขวาเลย
            if let first = heroRow ?? past.first { pane?.first(Route.order(first.id).id) { OrderView(orderId: first.id) } }
            if let h = heroRow {
                hero = try? await APIClient.shared.get("/orders/\(h.id)", as: OrderDetail.self)
            } else {
                hero = nil
            }
        } catch {
            self.error = error.localizedDescription
        }
    }
}

/// สั่งอีกครั้ง: เอาเมนูและตัวเลือกเดิมใส่ตะกร้า คืนค่า id ร้านเพื่อไปหน้าจ่าย
enum Reorder {
    @MainActor
    static func fill(_ cart: CartStore, orderId: String) async -> String? {
        guard let d = try? await APIClient.shared.get("/orders/\(orderId)", as: OrderDetail.self) else { return nil }
        ReorderBlock.fill(cart, d)
        return d.shop.id
    }
}

/// การ์ดใหญ่ของออเดอร์ที่กำลังทำ
struct ActiveOrderCard: View {
    let detail: OrderDetail
    @Environment(\.pane) private var pane
    @State private var openChat = false

    private var o: OrderDetail.Order { detail.order }
    private var lastLabel: String {
        switch o.method {
        case "delivery": return "กำลังไปส่ง"
        case "dinein": return "เสิร์ฟแล้ว"
        default: return "พร้อมรับ"
        }
    }
    /// 0 = ยังไม่จ่าย · 1 = กำลังทำ · 2 = พร้อม/ส่ง/เสิร์ฟ
    private var step: Int {
        switch o.status {
        case "pending_payment", "awaiting_slip", "slip_review": return 0
        case "preparing": return 1
        default: return 2
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            VStack(alignment: .leading, spacing: 2) {
                Text(detail.shop.name).font(.kTitle3)
                Text("\(Labels.method(o.method)) · #\(o.code) · สั่ง \(Self.clock(o.createdAt))")
                    .font(.kSubheadline).foregroundStyle(Theme.muted)
            }
            if let code = o.pickupCode, o.method == "pickup" {
                HStack(alignment: .firstTextBaseline) {
                    Text("รหัสรับ").font(.kSubheadline).foregroundStyle(Theme.muted)
                    Text(code).font(.kTitle2.monospacedDigit()).foregroundStyle(Theme.brand)
                }
            }
            steps
            if step == 0 {
                Text(Labels.status(o.status)).font(.kSubheadline.weight(.semibold)).foregroundStyle(Theme.warn)
            } else if step == 1, let no = detail.queue?.no ?? o.queueNo {
                Text(queueText(no: no, ahead: detail.queue?.ahead, wait: detail.queue?.waitMin))
                    .font(.kSubheadline.weight(.semibold)).foregroundStyle(Theme.brandDark)
            }
            Divider()
            VStack(alignment: .leading, spacing: 6) {
                ForEach(detail.items) { it in
                    HStack(alignment: .top) {
                        Text("\(it.qty)×").font(.kSubheadline.monospacedDigit()).foregroundStyle(Theme.muted)
                        VStack(alignment: .leading, spacing: 1) {
                            Text(it.name).font(.kSubheadline)
                            if let t = it.optionsText, !t.isEmpty {
                                Text(t).font(.kCaption).foregroundStyle(Theme.muted)
                            }
                        }
                        Spacer()
                        Text(baht(it.price * it.qty)).font(.kSubheadline)
                    }
                }
                HStack {
                    Text("รวม").font(.kHeadline)
                    Spacer()
                    Text(baht(o.total + (detail.extrasTotal ?? 0))).font(.kHeadline)
                }
            }
            HStack(spacing: 10) {
                Button {
                    if let pane {
                        pane.open("chat-" + o.id, ownStack: true) { ChatView(orderId: o.id, shopId: detail.shop.id, shopName: detail.shop.name, beside: true) }
                    } else { openChat = true }
                } label: {
                    Label("แชทกับร้าน", systemImage: "bubble.left.and.bubble.right")
                        .frame(maxWidth: .infinity, minHeight: 40)
                }
                .buttonStyle(.bordered)
                if let pane {
                    Button { pane.open(Route.order(o.id).id) { OrderView(orderId: o.id) } } label: {
                        Text("ดูรายละเอียด").frame(maxWidth: .infinity, minHeight: 40)
                    }
                    .buttonStyle(.borderedProminent)
                    .tint(Theme.brand)
                } else {
                    NavigationLink(value: Route.order(o.id)) {
                        Text("ดูรายละเอียด").frame(maxWidth: .infinity, minHeight: 40)
                    }
                    .buttonStyle(.borderedProminent)
                    .tint(Theme.brand)
                }
            }
            .font(.kSubheadline.weight(.semibold))
        }
        .card()
        .ring(pane?.id == Route.order(o.id).id)
        .navigationDestination(isPresented: $openChat) {
            ChatView(orderId: o.id, shopId: detail.shop.id, shopName: detail.shop.name)
        }
    }

    private var steps: some View {
        let labels = ["จ่ายแล้ว", "กำลังทำ", lastLabel]
        return HStack(spacing: 6) {
            ForEach(0..<3, id: \.self) { i in
                VStack(spacing: 4) {
                    Capsule()
                        .fill(i < step || (i == step && step > 0) ? Theme.brand : Theme.line)
                        .frame(height: 5)
                    Text(labels[i])
                        .font(.kCaption.weight(i == step ? .semibold : .regular))
                        .foregroundStyle(i <= step ? Theme.ink : Theme.muted)
                }
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Labels.status(o.status))
    }

    private func queueText(no: Int, ahead: Int?, wait: Int?) -> String {
        var s = "คิวที่ \(no)"
        if let ahead, ahead > 0 { s += " · รออีก \(ahead) คิว" }
        if let wait, wait > 0 { s += " · ~\(wait) นาที" }
        return s
    }

    static func clock(_ sec: Int) -> String {
        let f = DateFormatter()
        f.locale = Locale(identifier: "th_TH")
        f.timeZone = TimeZone(identifier: "Asia/Bangkok")
        f.dateFormat = "HH:mm"
        return f.string(from: Date(timeIntervalSince1970: TimeInterval(sec)))
    }
}

/// แถวย่อของออเดอร์ที่ยังไม่จบ
struct CompactOrderRow: View {
    let order: OrderRow
    private var unpaid: Bool { order.status == "pending_payment" || order.status == "awaiting_slip" }
    var body: some View {
        HStack(spacing: 10) {
            VStack(alignment: .leading, spacing: 3) {
                Text("\(order.shopName) · \(baht(order.total))").font(.kHeadline).foregroundStyle(Theme.ink)
                Text(Labels.status(order.status))
                    .font(.kCaption.weight(.semibold))
                    .foregroundStyle(unpaid ? Theme.warn : Theme.brandDark)
                if let s = order.itemSummary {
                    Text(s).font(.kCaption).foregroundStyle(Theme.muted).lineLimit(1)
                }
            }
            Spacer()
            if unpaid {
                Text("จ่ายเงิน")
                    .font(.kSubheadline.weight(.semibold))
                    .padding(.horizontal, 14).frame(height: 34)
                    .foregroundStyle(.white)
                    .background(Theme.brand, in: Capsule())
            } else {
                Image(systemName: "chevron.right").foregroundStyle(Theme.muted)
            }
        }
        .card()
    }
}
