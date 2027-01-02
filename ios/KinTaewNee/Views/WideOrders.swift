import SwiftUI

// ออเดอร์บนจอกว้าง: แท็บออเดอร์ (รายการ | สถานะ | แผนที่หรือแชท) หน้าจ่ายเงินเต็มจอ และแถบออเดอร์ที่กำลังทำบนหน้าแรก
// แบบ: C2-Ready · C2-Delivering · C2-Pay (WidePay.swift)

/// ออเดอร์ 1 ใบ: รู้ทันทีผ่านสายสด ไม่มีสาย = โหลดซ้ำทุก 6 วินาทีจนจบ (เท่าหน้าออเดอร์บนมือถือ)
@MainActor
final class OrderWatch: ObservableObject {
    @Published private(set) var detail: OrderDetail?
    @Published private(set) var error: String?
    private let live = ChatSocket()

    func follow(_ id: String) async {
        if detail?.order.id != id { detail = nil; error = nil }
        // สายสดของออเดอร์: สถานะเปลี่ยน = โหลดทันที · ต่อสายอยู่ถามซ้ำแค่กันพลาด
        live.onSignal = { [weak self] ev in if ev == .changed { Task { await self?.load(id) } } }
        defer { live.stop() }
        while !Task.isCancelled {
            await load(id)
            if detail?.isSettled == true { break }
            live.start(orderId: id)
            let from = Date()
            repeat { try? await Task.sleep(nanoseconds: 1_000_000_000) } while !Task.isCancelled && Date().timeIntervalSince(from) < (live.connected ? 30 : 6)
        }
    }

    func load(_ id: String) async {
        do {
            let d: OrderDetail = try await APIClient.shared.get("/orders/\(id)")
            if !Task.isCancelled {
                // เสียงเดียวกับหน้าออเดอร์บนมือถือ · สลับไปดูใบอื่นไม่นับว่าสถานะเปลี่ยน
                if let old = detail?.order, old.id == d.order.id { Sounds.shared.status(from: old.status, to: d.order.status) }
                detail = d
                await LiveOrders.shared.apply(d)
                error = nil
            }
        } catch {
            if detail == nil, !Task.isCancelled { self.error = error.localizedDescription }
        }
    }
}

extension OrderDetail {
    var paying: Bool { ["pending_payment", "awaiting_slip"].contains(order.status) }
    var sum: Int { order.total + (extrasTotal ?? 0) }
    var shopPoint: MapPoint? {
        guard let lat = shop.lat, let lng = shop.lng else { return nil }
        return MapPoint(lat: lat, lng: lng)
    }
    var homePoint: MapPoint? {
        guard order.method == "delivery", let lat = order.deliveryLat, let lng = order.deliveryLng else { return nil }
        return MapPoint(lat: lat, lng: lng)
    }
}

/// ป้ายสถานะในรายการ
private func statusBadge(_ s: String) -> Badge {
    switch s {
    case "pending_payment": Badge("รอจ่ายเงิน", .warn)
    case "awaiting_slip": Badge("รอแนบสลิป", .warn)
    case "slip_review": Badge("รอร้านรับ", .warn)
    case "preparing": Badge("กำลังทำ", .brand)
    case "delivering": Badge("กำลังไปส่ง", .brand)
    case "ready": Badge("พร้อมรับ", .ok)
    case "delivered": Badge("ส่งถึงแล้ว", .ok)
    case "served": Badge("เสิร์ฟแล้ว", .ok)
    case "cancelled": Badge("ยกเลิกแล้ว", .bad)
    case "rejected": Badge("ร้านปฏิเสธออเดอร์", .bad)
    default: Badge("เสร็จสิ้น")
    }
}

/// รายการอาหารและยอดรวม
struct OrderLines: View {
    let detail: OrderDetail
    var prices = true
    var body: some View {
        let o = detail.order
        VStack(spacing: 8) {
            ForEach(detail.items) { i in
                HStack(alignment: .top, spacing: 8) {
                    Text("\(i.qty)×").font(.b(15, .bold)).foregroundStyle(Theme.brandDark).frame(minWidth: 26, alignment: .leading)
                    VStack(alignment: .leading, spacing: 0) {
                        Text(i.name).font(.b(15, .semibold)).foregroundStyle(Theme.ink)
                        if let t = i.optionsText, !t.isEmpty { Text(t).font(.b(13)).foregroundStyle(Theme.muted) }
                        if let n = i.noted { Text(n).font(.b(13, .semibold)).foregroundStyle(Theme.brandDark) }
                    }
                    Spacer(minLength: 0)
                    Text(baht(i.price * i.qty)).font(.b(15, .medium)).foregroundStyle(Theme.ink)
                }
                .accessibilityElement(children: .combine)
            }
            if let n = detail.shopNotes.line { Text(n).font(.b(13, .semibold)).foregroundStyle(Theme.brandDark).frame(maxWidth: .infinity, alignment: .leading) }
            if prices {
                HStack(alignment: .firstTextBaseline) {
                    let off = (o.discount ?? 0) + (o.promoDiscount ?? 0)
                    Text("รวม" + ((o.deliveryFee ?? 0) > 0 ? "ค่าส่ง" : "") + (off > 0 ? " ลดแล้ว \(baht(off))" : "") + ((detail.extrasTotal ?? 0) > 0 ? " รวมที่ขอเพิ่มในแชท" : ""))
                        .font(.b(14)).foregroundStyle(Theme.muted)
                    Spacer(minLength: 8)
                    Text(baht(detail.sum)).font(.b(20, .bold)).foregroundStyle(Theme.ink)
                }
                .accessibilityElement(children: .combine)
            }
        }
    }
}

// MARK: - แท็บออเดอร์

struct WideOrders: View {
    @Environment(\.screen) private var screen
    @State private var orders: [OrderRow]?
    @State private var error: String?
    @State private var picked: String?
    @State private var pay: String?
    @StateObject private var watch = OrderWatch()

    private static let unpaid: Set<String> = ["pending_payment", "awaiting_slip"]

    var body: some View {
        Group {
            if let orders, orders.isEmpty {
                ContentUnavailableView("ยังไม่มีออเดอร์", systemImage: "bag", description: Text("สั่งอาหารจากหน้าแรกได้เลย"))
            } else if let orders {
                HStack(alignment: .top, spacing: Screen.gap) {
                    list(orders).frame(width: screen.roomy ? 262 : 230)
                    Group {
                        if let d = watch.detail, d.order.id == picked {
                            OrderStage(detail: d, width: screen.pane - (screen.roomy ? 262 : 230) - Screen.gap) { await watch.load(d.order.id) }.id(d.order.id)
                        } else if let e = watch.error {
                            ErrorBanner(message: e).padding().frame(maxHeight: .infinity, alignment: .top).panel()
                        } else {
                            ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity).panel()
                        }
                    }
                    .frame(maxWidth: .infinity)
                }
                .padding(.horizontal, Screen.edge)
            } else if let error {
                ErrorBanner(message: error).padding().frame(maxHeight: .infinity, alignment: .top)
            } else {
                ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .task {
            while !Task.isCancelled {
                await load()
                try? await Task.sleep(nanoseconds: 15_000_000_000)
            }
        }
        .task(id: picked) { if let picked { await watch.follow(picked) } }
        .onChange(of: watch.detail?.order.status) { _, _ in Task { await load() } }
        .navigationDestination(item: $pay) { id in WideOrderPage(orderId: id) }
        .sensoryFeedback(.selection, trigger: picked)
    }

    private func list(_ all: [OrderRow]) -> some View {
        let now = all.filter { !OrdersListView.done.contains($0.status) }, past = all.filter { OrdersListView.done.contains($0.status) }
        return ScrollView(showsIndicators: false) {
            VStack(alignment: .leading, spacing: 8) {
                if !now.isEmpty { head("ตอนนี้") }
                ForEach(now) { o in row(o, "#\(o.code) \(baht(o.total)) \(Labels.method(o.method))") }
                if !past.isEmpty { head("ก่อนหน้านี้").padding(.top, now.isEmpty ? 0 : 6) }
                ForEach(past) { o in row(o, "\(Self.day(o.createdAt)) \(baht(o.total))") }
            }
            .padding(1)
            .padding(.bottom, 32)
        }
        .refreshable { await load() }
    }

    private func head(_ t: String) -> some View {
        Text(t).font(.b(14, .bold)).foregroundStyle(Theme.muted).padding(.horizontal, 4).accessibilityAddTraits(.isHeader)
    }

    private func row(_ o: OrderRow, _ sub: String) -> some View {
        let on = picked == o.id
        return Button {
            // ยังไม่จ่าย = ไปหน้าจ่ายเงินเต็มจอ
            if Self.unpaid.contains(o.status) { pay = o.id } else { picked = o.id }
        } label: {
            VStack(alignment: .leading, spacing: 4) {
                HStack(spacing: 6) {
                    Text(o.shopName).font(.b(15, .bold)).foregroundStyle(Theme.ink).lineLimit(1)
                    Spacer(minLength: 0)
                    statusBadge(o.status)
                }
                Text(sub).font(.b(13)).foregroundStyle(Theme.muted).lineLimit(1)
            }
            .padding(.horizontal, 14).padding(.vertical, 11)
            .background(on ? Theme.brandTint : Theme.surface, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).stroke(on ? Theme.brand : Theme.hair, lineWidth: on ? 2 : 1))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(on ? [.isButton, .isSelected] : .isButton)
    }

    private static let dayFormat: DateFormatter = {
        let f = DateFormatter()
        f.locale = Locale(identifier: "th_TH")
        f.dateFormat = "d MMM"
        return f
    }()
    private static func day(_ sec: Int) -> String { dayFormat.string(from: Date(timeIntervalSince1970: TimeInterval(sec))) }

    private func load() async {
        do {
            let next = try await APIClient.shared.get("/orders", as: OrdersResponse.self).orders
            if orders != next { orders = next }
            error = nil
            // เปิดมาเจอออเดอร์ที่ใกล้ได้ของที่สุดก่อน
            if picked == nil || !next.contains(where: { $0.id == picked }) {
                let rank = ["ready", "delivered", "served", "delivering", "preparing", "slip_review"]
                picked = (rank.lazy.compactMap { s in next.first { $0.status == s } }.first ?? next.first { !Self.unpaid.contains($0.status) })?.id
            }
        } catch { self.error = error.localizedDescription }
    }
}

// MARK: - หน้าออเดอร์เต็มจอ (จ่ายเงิน หรือเปิดจากหน้าอื่น)

struct WideOrderPage: View {
    let orderId: String
    @Environment(\.screen) private var screen
    @StateObject private var watch = OrderWatch()
    @State private var cancelling = false

    var body: some View {
        VStack(spacing: 0) {
            let d = watch.detail
            PageHeader(title: d.map { ($0.paying ? "จ่ายเงิน #" : "ออเดอร์ #") + $0.order.code } ?? "ออเดอร์") {
                if let d, d.paying, d.order.payMethod != "payshop" { QRClock(until: d.order.qrExpiresAt ?? 0) }
                if let d, !d.paying { Badge(Labels.status(d.order.status), d.order.status == "cancelled" || d.order.status == "rejected" ? .bad : .brand, size: 14) }
            } actions: {
                if d?.paying == true {
                    Button("ยกเลิก") { cancelling = true }
                        .font(.b(15, .semibold)).foregroundStyle(Theme.bad)
                        .padding(.horizontal, 16).frame(height: 48)
                        .background(Theme.surface, in: Capsule()).overlay(Capsule().stroke(Theme.line))
                }
            }
            Group {
                if let d {
                    if d.paying { WidePay(detail: d) { await watch.load(orderId) } } else { OrderStage(detail: d, width: screen.pane) { await watch.load(orderId) } }
                } else if let e = watch.error {
                    ErrorBanner(message: e).frame(maxHeight: .infinity, alignment: .top)
                } else {
                    ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
                }
            }
            .padding(.horizontal, Screen.edge)
        }
        .background(Theme.bgSoft.ignoresSafeArea())
        .toolbar(.hidden, for: .navigationBar)
        .toolbar(.hidden, for: .tabBar)
        .task(id: orderId) { await watch.follow(orderId) }
        .sheet(isPresented: $cancelling) { CancelOrderView(orderId: orderId) { Task { await watch.load(orderId) } } }
        .sensoryFeedback(.success, trigger: watch.detail?.paying) { old, new in old == true && new == false }
    }
}

// MARK: - ออเดอร์ที่กำลังทำ: สถานะตรงกลาง แผนที่หรือแชททางขวา

struct OrderStage: View {
    let detail: OrderDetail
    /// ความกว้างที่ได้จริง
    let width: CGFloat
    let reload: () async -> Void
    @State private var cancelling = false
    @State private var chatting = false
    @State private var problem = false
    @StateObject private var press = Press()
    @State private var error: String?
    /// ร้านแจ้งว่าไม่ได้รับเงินได้ตั้งแต่ยังทำอาหารอยู่ · ออเดอร์ที่จบแล้วมีกล่องนี้ใน OrderView
    @State private var dispute: DisputeResponse.Dispute?

    private var o: OrderDetail.Order { detail.order }
    private var done: Bool { ["ready", "delivered", "served"].contains(o.status) }
    private var live: Bool { !detail.isTerminal && detail.refund == nil && !detail.paying }

    var body: some View {
        Group {
            if live {
                VStack(spacing: Screen.gap) {
                    if let dispute { DisputeCard(orderId: o.id, dispute: dispute) { await loadDispute() } }
                    if width >= 720 {
                        HStack(alignment: .top, spacing: Screen.gap) {
                            center.frame(maxWidth: .infinity, maxHeight: .infinity)
                            side.frame(width: 330)
                        }
                    } else {
                        VStack(spacing: Screen.gap) {
                            center.frame(maxWidth: .infinity, maxHeight: .infinity)
                            side.frame(maxWidth: .infinity, maxHeight: .infinity)
                        }
                    }
                }
            } else {
                // จบแล้ว คืนเงิน หรือยังไม่จ่าย: หน้าการ์ดเดิม (รีวิว สั่งซ้ำ ใบเสร็จ)
                OrderView(orderId: o.id, plain: true).id("\(o.id)-\(o.status)").panel(Theme.bgSoft)
            }
        }
        .task(id: "\(o.id)-\(o.status)") { if live { await loadDispute() } }
        .sheet(isPresented: $cancelling) { CancelOrderView(orderId: o.id) { Task { await reload() } } }
        .sheet(isPresented: $chatting) { ChatView(orderId: o.id, shopId: detail.shop.id, shopName: detail.shop.name, fromOrder: true) }
        .sheet(isPresented: $problem) {
            NavigationStack { AcctProblemView(orderId: o.id).toolbar { ToolbarItem(placement: .cancellationAction) { Button("ปิด") { problem = false } } } }
        }
    }

    private func loadDispute() async {
        if let r = try? await APIClient.shared.get("/orders/\(o.id)/dispute", as: DisputeResponse.self) { dispute = r.dispute }
    }

    // MARK: กลาง

    @ViewBuilder
    private var center: some View {
        if o.status == "delivering", detail.homePoint != nil || detail.shopPoint != nil {
            TwoPinMap(shop: detail.shopPoint, home: detail.homePoint, bottom: 130, radius: 0)
                .ignoresSafeArea(edges: .bottom)
                .overlay(alignment: .bottom) { floating.padding(14) }
                .panel(Theme.fill)
        } else if done { readyCard } else { cooking }
    }

    private var floating: some View {
        HStack(spacing: 16) {
            WidePinto(level: 3, color: Theme.ink, mark: Theme.brand).frame(width: 62, height: 76)
            VStack(alignment: .leading, spacing: 0) {
                Text(o.arrivedAt == nil ? "ร้านกำลังไปส่ง" : "คนส่งมาถึงแล้ว").font(.b(24, .bold)).foregroundStyle(Theme.ink)
                if let n = o.deliveryNote, !n.isEmpty { Text(n).font(.b(15)).foregroundStyle(Theme.muted).lineLimit(2) }
            }
            Spacer(minLength: 0)
            if let left = o.readyAt {
                VStack(alignment: .leading, spacing: 0) {
                    Text("ออกจากร้าน").font(.b(14)).foregroundStyle(Theme.muted)
                    Text(timeText(left)).font(.b(34, .bold)).foregroundStyle(Theme.brandDark)
                }
                .fixedSize()
            }
        }
        .padding(.horizontal, 20).padding(.vertical, 16)
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
        .shadow(color: .black.opacity(0.12), radius: 14, y: 4)
        .accessibilityElement(children: .combine)
    }

    /// อาหารพร้อม: รหัสรับตัวใหญ่ ยื่นจอให้ร้านดูได้
    private var readyCard: some View {
        VStack(spacing: 0) {
            Spacer(minLength: 0)
            WidePinto(level: 3, color: .white, mark: .white).frame(maxWidth: 160, maxHeight: 196).padding(.bottom, 24).layoutPriority(-1)
            Text(o.status == "ready" ? "อาหารพร้อมแล้ว" : o.status == "served" ? "เสิร์ฟแล้ว" : "ส่งถึงแล้ว").font(.b(38, .bold)).minimumScaleFactor(0.6).lineLimit(1)
            if o.status == "ready", let code = o.pickupCode {
                Text("บอกรหัสนี้ที่หน้าร้าน").font(.b(19))
                Text(code).font(.custom(Theme.fontName, fixedSize: 188).weight(.bold)).kerning(8).lineLimit(1).minimumScaleFactor(0.3)
                    .accessibilityLabel("รหัสรับอาหาร \(code.map { String($0) }.joined(separator: " "))")
            } else {
                Text(o.status == "delivered" ? (o.deliveryNote ?? "ลองดูที่จุดส่งได้เลย") : o.tableLabel.map { "โต๊ะ \($0)" } ?? "ทานให้อร่อยนะ").font(.b(19)).padding(.top, 4).multilineTextAlignment(.center)
            }
            if let id = o.deliveredPhoto { DeliveredPhoto(orderId: o.id, photoId: id).padding(.top, 14) }
            if let no = detail.queue?.no ?? o.queueNo {
                Text("คิว \(queueLabel(no))" + (o.status == "ready" ? " ถึงคิวคุณแล้ว" : "")).font(.b(18, .semibold))
                    .padding(.horizontal, 20).frame(height: 44).background(Theme.brandDeep, in: Capsule()).padding(.top, 8)
            }
            Spacer(minLength: 16)
            if let error { Text(error).font(.b(14, .semibold)).padding(.bottom, 8) }
            HStack(spacing: 10) {
                Button { Task { await received() } } label: {
                    PressLabel(title: "ได้รับอาหารแล้ว", busyText: "กำลังบันทึก…", phase: press.phase)
                        .font(.b(18, .semibold)).foregroundStyle(Color(hex: 0x111111))
                        .frame(maxWidth: .infinity, minHeight: 60).background(.white, in: Capsule()).contentShape(Capsule())
                }
                Button { problem = true } label: {
                    Text("มีปัญหา").font(.b(16, .semibold)).lineLimit(1).fixedSize().padding(.horizontal, 34).frame(minHeight: 60)
                        .background(.white.opacity(0.16), in: Capsule()).overlay(Capsule().stroke(.white.opacity(0.3))).contentShape(Capsule())
                }
            }
            .buttonStyle(.plain)
        }
        .foregroundStyle(.white)
        .padding(.horizontal, 24).padding(.top, 26).padding(.bottom, 20)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .panel(Theme.brand, border: false)
    }

    /// รอร้านตรวจสลิป หรือกำลังทำ
    private var cooking: some View {
        // จอตั้ง: สถานะกับแผนที่แบ่งบนล่าง ย่อรูปและเลขคิวให้ปุ่มแจ้งเตือนกับปุ่มยกเลิกอยู่ในช่อง
        let tight = width < 720
        return GeometryReader { g in
            ScrollView {
                VStack(spacing: tight ? 8 : 14) {
                    Spacer(minLength: 0)
                    WidePinto(level: o.status == "slip_review" ? 1 : 2, color: Theme.ink, mark: Theme.brand).frame(width: tight ? 78 : 112, height: tight ? 96 : 138)
                    Text(o.status == "slip_review" ? (o.free ? "รอร้านรับออเดอร์" : "รอร้านตรวจสลิป") : "ร้านกำลังทำ").font(.b(tight ? 26 : 32, .bold)).foregroundStyle(Theme.ink)
                    if let no = detail.queue?.no ?? o.queueNo {
                        VStack(spacing: 0) {
                            Text("เลขคิวของคุณ").font(.b(15)).foregroundStyle(Theme.muted)
                            Text(queueLabel(no)).font(.b(tight ? 52 : 72, .bold)).foregroundStyle(Theme.brandDark).lineLimit(1)
                        }
                        .accessibilityElement(children: .combine)
                    }
                    Text(waitText).font(.b(17, .semibold)).foregroundStyle(Theme.ink).multilineTextAlignment(.center)
                    if let code = o.pickupCode, o.method == "pickup" { Text("รหัสรับอาหาร \(code)").font(.b(17)).foregroundStyle(Theme.muted) }
                    SlipNotices(detail: detail) { cancelling = true }
                    PushPromptCard(text: "เปิดแจ้งเตือนเพื่อรู้ทันทีเมื่ออาหารพร้อม หรือร้านตอบแชท")
                    TableRoundsCard(detail: detail)
                    Spacer(minLength: 0)
                    if o.status == "slip_review", o.payMethod != "payshop" {
                        Button(o.free ? "ยกเลิกออเดอร์" : "ยกเลิกและขอเงินคืน") { cancelling = true }.font(.b(15, .semibold)).foregroundStyle(Theme.bad).frame(minHeight: 44)
                    } else {
                        Text("ถ้าอยากเปลี่ยนหรือยกเลิก คุยกับร้านในแชทได้").font(.b(13)).foregroundStyle(Theme.muted)
                    }
                }
                .padding(tight ? 16 : 24)
                .frame(maxWidth: .infinity, minHeight: g.size.height)
            }
            .scrollBounceBehavior(.basedOnSize)
        }
        .panel()
    }

    private var waitText: String {
        if o.status == "slip_review" {
            if o.free { return "ออเดอร์ฟรี ไม่ต้องจ่าย" }
            let m = detail.queue?.slipWaitMin ?? 0
            return (o.slipCheck?.autoPassed == true ? "สลิปผ่านแล้ว รอร้านรับออเดอร์" : "ร้านกำลังเช็กยอดเงิน") + (m > 0 ? " \(m) นาทีแล้ว" : "")
        }
        if let at = o.pickupAt { return "นัดรับ \(timeText(at))" }
        if o.status == "delivering" { return o.arrivedAt != nil ? "คนส่งมาถึงแล้ว ออกมารับได้เลย" : o.readyAt.map { "ออกจากร้าน \(timeText($0)) น." } ?? "" }
        return detail.queue?.aheadText ?? ""
    }

    // MARK: ขวา

    @ViewBuilder
    private var side: some View {
        if o.status == "delivering" {
            ChatView(orderId: o.id, shopId: detail.shop.id, shopName: detail.shop.name, order: detail).panel()
        } else {
            VStack(alignment: .leading, spacing: 12) {
                TwoPinMap(shop: detail.shopPoint, home: detail.homePoint).frame(maxWidth: .infinity, minHeight: 100, maxHeight: .infinity)
                VStack(alignment: .leading, spacing: 2) {
                    Text(detail.shop.name).font(.b(18, .bold)).foregroundStyle(Theme.ink).lineLimit(2)
                    if let line = placeLine { Text(line).font(.b(14)).foregroundStyle(Theme.muted).lineLimit(2) }
                }
                if o.method != "delivery", let p = detail.shopPoint, let url = URL(string: "http://maps.apple.com/?daddr=\(p.lat),\(p.lng)") {
                    Link(destination: url) { Label("นำทางไปร้าน", systemImage: "location") }.buttonStyle(WideButton(kind: .ink))
                }
                HStack(spacing: 8) {
                    Button { chatting = true } label: { Label((detail.chatUnread ?? 0) > 0 ? "แชท (\(detail.chatUnread ?? 0))" : "แชท", systemImage: "bubble.left") }
                        .buttonStyle(WideButton(kind: .line, height: 48, size: 15))
                    if let url = detail.shop.phoneURL {
                        Link(destination: url) { Label("โทร", systemImage: "phone") }.buttonStyle(WideButton(kind: .line, height: 48, size: 15))
                    }
                }
                Divider()
                OrderLines(detail: detail)
            }
            .padding(16).padding(.bottom, 4)
            .panel()
        }
    }

    private var placeLine: String? {
        if o.method == "delivery" { return ["ส่งที่ \(o.deliveryNote ?? "หมุดที่ปักไว้")", o.distanceM.map { String(format: "%.1f กม.", $0 / 1000) }].compactMap { $0 }.joined(separator: " ") }
        if let t = o.tableLabel { return "กินที่ร้าน โต๊ะ \(t)" }
        return "รับที่ร้าน"
    }

    private func received() async {
        error = nil
        do {
            guard try await press.run({ try await APIClient.shared.post("/orders/\(o.id)/received", as: EmptyResponse.self) }) != nil else { return }
            await reload()
        } catch { self.error = error.localizedDescription }
    }
}

/// ปิ่นโต 3 ชั้นแบบเส้น (ทรงเดียวกับโลโก้) · level = ชั้นที่เติมแล้ว
struct WidePinto: View {
    let level: Int
    let color: Color
    let mark: Color
    var body: some View {
        Canvas { ctx, size in
            let k = min(size.width / 110, size.height / 136)
            ctx.translateBy(x: (size.width - 110 * k) / 2, y: (size.height - 136 * k) / 2)
            ctx.scaleBy(x: k, y: k)
            var handle = Path()
            handle.move(to: CGPoint(x: 37, y: 34)); handle.addLine(to: CGPoint(x: 37, y: 24))
            handle.addArc(center: CGPoint(x: 55, y: 24), radius: 18, startAngle: .degrees(180), endAngle: .degrees(0), clockwise: false)
            handle.addLine(to: CGPoint(x: 73, y: 34))
            var frame = Path()
            frame.move(to: CGPoint(x: 5, y: 131)); frame.addLine(to: CGPoint(x: 5, y: 42))
            frame.addQuadCurve(to: CGPoint(x: 13, y: 34), control: CGPoint(x: 5, y: 34))
            frame.addLine(to: CGPoint(x: 97, y: 34))
            frame.addQuadCurve(to: CGPoint(x: 105, y: 42), control: CGPoint(x: 105, y: 34))
            frame.addLine(to: CGPoint(x: 105, y: 131))
            for p in [handle, frame] { ctx.stroke(p, with: .color(color), style: StrokeStyle(lineWidth: 10, lineCap: .round, lineJoin: .round)) }
            for i in 0 ..< 3 {
                let y = 108 - Double(i) * 30
                ctx.fill(Path(roundedRect: CGRect(x: 16, y: y, width: 78, height: 25), cornerRadius: 6), with: .color(i + 1 == level ? mark : i < level ? color : color.opacity(0.18)))
            }
        }
        .accessibilityHidden(true)
    }
}

// MARK: - แถบออเดอร์ที่กำลังทำบนหน้าแรก

/// ออเดอร์ของฉันบนหน้าแรก: ใบที่ต้องสนใจที่สุดตอนนี้ และรายการสั่งอีกครั้ง
@MainActor @Observable
final class HomeOrders {
    private(set) var again: [AgainOrder] = []
    private(set) var live: OrderDetail?

    /// เรียกซ้ำทุก 15 วินาทีขณะหน้าแรกเปิดอยู่ · ออกจากระบบ = ล้าง
    func run(_ userId: String?, live watch: Bool) async {
        guard userId != nil else { again = []; live = nil; return }
        if again.isEmpty { again = APIClient.shared.last("/orders/again", as: AgainResponse.self)?.orders ?? [] }
        if let r = try? await APIClient.shared.fetch("/orders/again", as: AgainResponse.self) { again = r.orders }
        while watch, !Task.isCancelled {
            await loadLive()
            try? await Task.sleep(nanoseconds: 15_000_000_000)
        }
    }

    private func loadLive() async {
        guard let rows = try? await APIClient.shared.get("/orders", as: OrdersResponse.self).orders else { return }
        let rank = ["ready", "delivering", "delivered", "served", "pending_payment", "preparing", "slip_review", "awaiting_slip"]
        guard let row = rank.lazy.compactMap({ s in rows.first { $0.status == s } }).first else { live = nil; return }
        if let d = try? await APIClient.shared.get("/orders/\(row.id)", as: OrderDetail.self), !Task.isCancelled { live = d }
    }
}

struct LiveOrderBar: View {
    let detail: OrderDetail

    var body: some View {
        let d = detail
        return NavigationLink(value: Route.order(d.order.id)) {
            HStack(spacing: 12) {
                WidePinto(level: ["ready", "delivering", "delivered", "served"].contains(d.order.status) ? 3 : d.order.status == "preparing" ? 2 : 1, color: .white, mark: Color(hex: 0xFB923C)).frame(width: 36, height: 44)
                VStack(alignment: .leading, spacing: 0) {
                    Text(title(d)).font(.b(15, .bold)).foregroundStyle(.white).lineLimit(1)
                    Text(sub(d)).font(.b(13)).foregroundStyle(Color(hex: 0xE7E5E4)).lineLimit(1)
                }
                Spacer(minLength: 0)
                Text(d.paying ? "จ่ายเงิน" : "ดู").font(.b(15, .bold)).foregroundStyle(Color(hex: 0xFDBA74))
            }
            .padding(.leading, 14).padding(.trailing, 18)
            .frame(maxWidth: .infinity, minHeight: 60)
            .background(Color(hex: 0x1C1917), in: Capsule())
            .overlay(Capsule().stroke(.white.opacity(0.12)))
            .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isButton)
    }

    private func title(_ d: OrderDetail) -> String {
        let shop = d.shop.name.replacingOccurrences(of: " [ตัวอย่าง]", with: "")
        switch d.order.status {
        case "pending_payment", "awaiting_slip": return "\(shop) รอจ่ายเงิน"
        case "slip_review": return "\(shop) กำลังตรวจสลิป"
        case "preparing": return "\(shop) กำลังทำ"
        case "delivering": return "\(shop) กำลังไปส่ง"
        case "delivered": return "\(shop) ส่งถึงแล้ว"
        case "served": return "\(shop) เสิร์ฟแล้ว"
        default: return "\(shop) อาหารพร้อมแล้ว"
        }
    }

    private func sub(_ d: OrderDetail) -> String {
        if d.paying { return "ออเดอร์ #\(d.order.code) \(baht(d.order.total))" }
        if d.order.status == "ready", let c = d.order.pickupCode { return "รหัสรับ \(c)" }
        var parts = (d.queue?.no ?? d.order.queueNo).map { ["คิว \(queueLabel($0))"] } ?? ["#\(d.order.code)"]
        if d.order.status == "preparing", let q = d.queue { parts.append(q.aheadText) }
        return parts.joined(separator: " ")
    }
}
