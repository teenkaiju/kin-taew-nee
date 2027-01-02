import SwiftUI

// หน้าออเดอร์บนจอกว้าง: สามขั้นพร้อมกัน แต่ละช่องเลื่อนแยก การ์ดบอกครบในตัว ปุ่มหลักปุ่มเดียว
// แบบ: S2-Orders / S2-OrdersP ในแคนวาสแอปชุดสมบูรณ์

extension Font {
    /// ขนาดตามแบบบอร์ด (ขยายตามขนาดตัวอักษรของเครื่อง)
    static func b(_ size: CGFloat, _ weight: Font.Weight = .regular) -> Font { .noto(size, .body, weight) }
}

extension ShopOrder {
    var methodIcon: String { method == "delivery" ? "bicycle" : method == "dinein" ? "fork.knife" : "bag" }

    /// ใต้รหัส: โต๊ะ 3 · มินท์ รับเอง · ฟ้า 0.6 กม.
    var boardSub: String {
        switch method {
        case "dinein": return (tableLabel ?? "").isEmpty ? "\(customer) กินที่ร้าน" : TableQR.title(tableLabel!)
        case "delivery": return [customer, km].compactMap { $0 }.joined(separator: " ")
        default: return "\(customer) รับเอง"
        }
    }

    /// กินที่ร้าน โต๊ะ 3 · ร้านส่ง 0.6 กม. · รับที่ร้าน
    var placeText: String {
        switch method {
        case "delivery": return ["ร้านส่ง", km].compactMap { $0 }.joined(separator: " ")
        case "dinein": return ["กินที่ร้าน", (tableLabel ?? "").isEmpty ? nil : TableQR.title(tableLabel!)].compactMap { $0 }.joined(separator: " ")
        default: return "รับที่ร้าน"
        }
    }

    var km: String? { distanceM.map { String(format: "%.1f กม.", $0 / 1000) } }

    func boardClock(_ now: Int) -> String {
        let m = minutes(now)
        switch status {
        case "ready": return m < 1 ? "เพิ่งพร้อม" : "รอ \(waitText(m))"
        case "delivering": return m < 1 ? "เพิ่งออก" : "ออกไป \(waitText(m))"
        default: return m < 1 ? "เมื่อกี้" : waitText(m)
        }
    }

    /// สลิปผ่านครบ: กดรับได้เลยจากการ์ด · ไม่ผ่านหรืออ่านไม่ได้ต้องเปิดดูสลิปก่อน
    var slipOK: Bool {
        if autoPassed { return true }
        guard let c = slipCheck else { return false }
        return c.amountMatch == true && c.duplicate != true && c.verdict == "pass"
    }

    /// ยอดขาด (บวก) หรือเกิน (ลบ) จากที่อ่านได้ในสลิป
    var slipGap: Int? {
        guard let c = slipCheck, c.amountMatch == false, let got = c.amountRead, let want = c.amountExpected else { return nil }
        return want - got
    }

    /// บรรทัดเตือนเหนือปุ่มของออเดอร์ใหม่
    var slipIssue: String? {
        guard status == "slip_review", !slipOK else { return nil }
        if payshop { return "จ่ายผ่านเป๋าตัง เช็กในแอปถุงเงิน" }
        if slipCheck?.duplicate == true { return "สลิปซ้ำ" }
        if let b = slipCheck?.bankLine, b.1 != .ok { return b.0 }
        if let gap = slipGap, let got = slipCheck?.amountRead { return "สลิป \(baht(got)) \(gap > 0 ? "ขาด" : "เกิน") \(baht(abs(gap)))" }
        if let odd = slipCheck?.crossLines, !odd.isEmpty { return "ตรวจเพิ่ม: " + odd.joined(separator: " · ") }
        return slipCheck?.amountMatch == nil ? "อ่านยอดในสลิปไม่ได้" : "ยอดตรง เช็กในแอปธนาคารก่อนรับ"
    }

    /// หัวการ์ดส้ม: รอนานเกินที่ตั้งไว้ หรือสลิปมีปัญหา
    func hot(_ now: Int, prep: Int) -> Bool {
        isLate(now, prep: prep) || (status == "slip_review" && (slipGap != nil || slipCheck?.bank?.state == "not_found" || slipCheck?.duplicate == true || slipCheck?.crossLines.isEmpty == false))
    }

    /// ปุ่มหลักบนการ์ด (คำสั้น) · ขั้นถัดไปตัวเดียวกับ Labels.next
    var boardNext: String? {
        switch (method, status) {
        case (_, "slip_review"): return "รับออเดอร์"
        case ("dinein", "preparing"): return "เสิร์ฟแล้ว"
        case ("pickup", "preparing"): return "เรียกลูกค้า"
        case ("delivery", "preparing"): return "ออกไปส่ง"
        case ("pickup", "ready"): return "รับแล้ว"
        case ("delivery", "delivering"): return "ส่งถึงแล้ว"
        default: return next == nil ? nil : "ปิดออเดอร์"
        }
    }
}

extension ShopOrder.Item {
    /// ชื่อพร้อมตัวเลือกในบรรทัดเดียว: ข้าวมันไก่ผสม พิเศษ
    var line: String { [name, optionsText ?? ""].filter { !$0.isEmpty }.joined(separator: " ") }
}

struct WideOrders: View {
    @Binding var sheet: OrderSheet?
    let now: Int
    @EnvironmentObject private var store: ShopStore
    @Environment(\.screen) private var screen

    private enum Item: Identifiable {
        case order(ShopOrder), walkin(Walkin)
        var id: String { switch self { case .order(let o): return o.id; case .walkin(let w): return "w" + w.id } }
        var at: Int { switch self { case .order(let o): return o.clockStart; case .walkin(let w): return w.status == "ready" ? w.updatedAt ?? 0 : w.createdAt ?? 0 } }
    }

    private func lane(_ keep: (ShopOrder) -> Bool, _ walkin: String? = nil) -> [Item] {
        let a = (store.orders ?? []).filter(keep).map(Item.order)
        let b = store.walkins.filter { $0.status == walkin }.map(Item.walkin)
        return (a + b).sorted { $0.at < $1.at }
    }

    var body: some View {
        let done = store.closedOrders.count
        VStack(spacing: 10) {
            TeamPinBar()
            WideNotices(now: now)
            if let orders = store.orders, !orders.contains(where: { $0.status == "slip_review" }) { SetupCard() }
            if store.orders == nil {
                LoadingOrError(error: store.error) { await store.loadOrders() }
                Spacer()
            } else {
                GeometryReader { g in
                    // แนวนอน ใหม่ 1 : กำลังทำ 1.97 : พร้อม 1 · แนวตั้งเท่ากันสามช่อง
                    let side = (g.size.width - Screen.gap * 2) / (screen.roomy ? 3.97 : 3)
                    HStack(spacing: Screen.gap) {
                        Lane(title: "ใหม่", items: lane { $0.status == "slip_review" }, fill: Theme.laneNew, count: Theme.brandDark, empty: "ออเดอร์ใหม่จะขึ้นที่นี่พร้อมเสียงเตือน", refresh: refresh, card: card)
                            .frame(width: side)
                        Lane(title: "กำลังทำ", items: lane({ $0.status == "preparing" }, "waiting"), fill: Theme.laneCook, columns: screen.roomy ? 2 : 1, empty: "กดรับออเดอร์แล้วจะย้ายมาที่นี่", refresh: refresh, card: card)
                            .frame(maxWidth: .infinity)
                        Lane(title: "พร้อมแล้ว", items: lane({ $0.isLater }, "ready"), fill: Theme.laneReady, action: done > 0 ? ("เสร็จแล้ว \(done)", { sheet = .done }) : nil, empty: "ยังไม่มีออเดอร์ที่ทำเสร็จ", refresh: refresh, card: card)
                            .frame(width: side)
                    }
                }
            }
        }
        .padding(.horizontal, Screen.edge)
        .task(id: store.doneKey) { await store.loadDone() }
    }

    private func refresh() async {
        await store.load()
        await store.loadOrders()
        await store.loadCouriers()
    }

    @ViewBuilder
    private func card(_ i: Item) -> some View {
        switch i {
        case .order(let o): BoardCard(order: o, now: now, prep: store.shop?.prepMinutes ?? 15, fresh: store.fresh.contains(o.id)) { sheet = $0 }
        case .walkin(let w): WalkinTicket(ticket: w, now: now)
        }
    }

    /// หนึ่งช่องของบอร์ด: หัวบอกจำนวนและที่ซ่อนอยู่ข้างล่าง · เลื่อนแยกจากช่องอื่น
    private struct Lane<Card: View>: View {
        let title: String
        let items: [Item]
        let fill: Color
        var count = Theme.ink
        var columns = 1
        var action: (String, () -> Void)?
        let empty: String
        let refresh: () async -> Void
        @ViewBuilder let card: (Item) -> Card
        @State private var below: Set<String> = []

        var body: some View {
            let hidden = items.filter { below.contains($0.id) }.count
            VStack(spacing: 4) {
                HStack(spacing: 8) {
                    Text(title).font(.b(19, .bold))
                    Text("\(items.count)").font(.b(19, .bold)).foregroundStyle(count).contentTransition(.numericText())
                    Spacer(minLength: 0)
                    if let action {
                        Button(action.0, action: action.1).foregroundStyle(Theme.ink).frame(minHeight: 36)
                    } else if hidden > 0 {
                        Text("เลื่อนดูอีก \(hidden)").contentTransition(.numericText())
                    }
                }
                .font(.b(14, .semibold))
                .lineLimit(1)
                .minimumScaleFactor(0.8)
                .padding(.horizontal, 6)
                .frame(height: 36)
                .accessibilityElement(children: .contain)
                ScrollView(showsIndicators: false) {
                    if items.isEmpty {
                        Text(empty).font(.b(15)).foregroundStyle(Theme.muted).multilineTextAlignment(.center).padding(.horizontal, 12).padding(.top, 40).frame(maxWidth: .infinity)
                    }
                    CardColumns(columns: columns, spacing: 8) {
                        ForEach(items) { i in
                            card(i)
                                .onGeometryChange(for: Bool.self) { g in
                                    guard let seen = g.bounds(of: .scrollView(axis: .vertical)) else { return false }
                                    return seen.maxY < 48
                                } action: { off in
                                    if off { below.insert(i.id) } else { below.remove(i.id) }
                                }
                                .transition(.asymmetric(insertion: .opacity, removal: .scale(scale: 0.96).combined(with: .opacity)))
                                .columnItem()
                        }
                    }
                    .padding(.bottom, 12)
                }
                .refreshable { await refresh() }
            }
            .padding(.horizontal, 8)
            .padding(.top, 6)
            .panel(fill, radius: 20, border: false)
            .accessibilityElement(children: .contain)
            .accessibilityLabel("\(title) \(items.count) ใบ")
        }
    }
}

/// เรื่องที่ต้องรู้ก่อนดูบอร์ด (ขึ้นเฉพาะตอนมี): ร้านถูกระงับ ปิดรับอยู่ โหมดยุ่ง
struct WideNotices: View {
    let now: Int
    @EnvironmentObject private var store: ShopStore

    var body: some View {
        if let shop = store.shop {
            if let h = shop.hold {
                bar("exclamationmark.octagon", (h.kind == "suspended" ? "ร้านถูกระงับชั่วคราว" : "ร้านถูกซ่อนจากลูกค้า") + (h.until.map { " ถึง \(BKK.dayTime($0))" } ?? "") + (h.reason.map { " \($0)" } ?? ""), Theme.bad, Theme.badBg)
            }
            if !shop.isOpen {
                let alert = shop.isPaused || shop.billClosed == true
                bar(shop.billClosed == true ? "exclamationmark.octagon" : shop.isPaused ? "pause.circle" : "lock", shop.openWords + " ออเดอร์ที่รับไว้แล้วทำต่อได้", alert ? Theme.bad : Theme.ink, alert ? Theme.badBg : Theme.surface,
                    store.isOwner && shop.canOpen(now) ? ("เปิดรับออเดอร์", { await store.setOpen("open") }) : nil)
            }
            if shop.busy(now) {
                let extra = shop.extraMinutes(now)
                let text = [
                    extra > 0 ? "ลูกค้าเห็นเวลารอ +\(extra) นาที ถึง \(BKK.time(shop.busyUntil ?? now))" : nil,
                    shop.deliveryPaused(now) ? "พักร้านส่งถึง \(BKK.time(shop.deliveryPauseUntil ?? now))" : nil,
                ].compactMap { $0 }.joined(separator: " และ")
                bar("clock", text, Theme.warn, Theme.warnBg, ("กลับเป็นปกติ", { await store.busy(["action": "clear"]) }))
            }
        }
    }

    private func bar(_ icon: String, _ text: String, _ ink: Color, _ fill: Color, _ action: (String, () async -> Void)? = nil) -> some View {
        HStack(spacing: 10) {
            Image(systemName: icon).font(.system(size: 16, weight: .semibold))
            Text(text).font(.b(15, .semibold)).lineLimit(3)
            Spacer(minLength: 0)
            if let action {
                Button(action.0) { Task { await action.1() } }
                    .font(.b(15, .semibold)).foregroundStyle(Theme.ink)
                    .padding(.horizontal, 14).frame(height: 36).background(.white, in: Capsule()).overlay(Capsule().stroke(Theme.line))
                    .buttonStyle(RowButtonStyle())
            }
        }
        .foregroundStyle(ink)
        .padding(.leading, 14).padding(.trailing, 8).padding(.vertical, 6)
        .frame(minHeight: 48)
        .background(fill, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(Theme.hair))
    }
}

// MARK: - การ์ด 3 โซน

/// ปุ่มบนการ์ดและหน้าเต็มจอ: ส้ม = ทำต่อ · ดำ = ต้องดูก่อน
struct BoardButtonStyle: ButtonStyle {
    var dark = false
    var height: CGFloat = 44
    var size: CGFloat = 17
    @Environment(\.isEnabled) private var enabled
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.b(size, .semibold)).lineLimit(1).minimumScaleFactor(0.75)
            .padding(.horizontal, 8)
            .frame(maxWidth: .infinity, minHeight: height)
            .foregroundStyle(enabled ? .white : Theme.muted)
            .background(!enabled ? Theme.fill : dark ? Theme.ink : Theme.brand, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
            .opacity(configuration.isPressed ? 0.85 : 1)
            .modifier(PressEffect(pressed: configuration.isPressed))
            .contentShape(Rectangle())
    }
}

/// โครงการ์ด: หัว · รายการ · ปุ่ม
struct ZoneCard<Head: View, Lines: View, Foot: View>: View {
    var hot = false
    var fresh = false
    @ViewBuilder let head: () -> Head
    @ViewBuilder let lines: () -> Lines
    @ViewBuilder let foot: () -> Foot
    private var shape: RoundedRectangle { RoundedRectangle(cornerRadius: 16, style: .continuous) }
    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            head()
                .padding(.horizontal, 12).padding(.top, 6).padding(.bottom, 7)
                .frame(maxWidth: .infinity, alignment: .leading)
                .foregroundStyle(hot ? .white : Theme.ink)
                .background(hot ? Theme.brand : Theme.cardHead)
            VStack(alignment: .leading, spacing: 5) { lines() }
                .padding(.horizontal, 12).padding(.top, 9).padding(.bottom, 2)
            VStack(alignment: .leading, spacing: 7) { foot() }
                .padding(.horizontal, 12).padding(.top, 7).padding(.bottom, 10)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Theme.surface)
        .clipShape(shape)
        .overlay(shape.stroke(hot || fresh ? Theme.brand : Theme.hair, lineWidth: fresh ? 2 : 1))
    }
}

/// จำนวนในกล่อง + ชื่อ + โน้ตลูกค้าเป็นป้ายส้มใต้รายการ
struct ItemLine: View {
    let qty: Int
    let name: String
    var note: String?
    var size: CGFloat = 17
    var box: CGFloat = 28
    var body: some View {
        HStack(alignment: .top, spacing: size > 20 ? 12 : 9) {
            Text("\(qty)").font(.b(size > 20 ? 22 : 17, .bold)).frame(minWidth: box, minHeight: box).background(Theme.fill, in: RoundedRectangle(cornerRadius: box * 0.29, style: .continuous))
            VStack(alignment: .leading, spacing: 3) {
                Text(name).font(.b(size, size > 20 ? .bold : .semibold)).fixedSize(horizontal: false, vertical: true)
                if let note, !note.isEmpty { NoteTag(text: note, size: size > 20 ? 17 : 14) }
            }
            .padding(.top, max(0, (box - size * 1.55) / 2))
        }
        .foregroundStyle(Theme.ink)
        .accessibilityElement(children: .combine)
    }
}

struct NoteTag: View {
    let text: String
    var size: CGFloat = 14
    var bad = false
    var body: some View {
        Text(text).font(.b(size, .bold)).foregroundStyle(bad ? Theme.bad : Theme.brandDark)
            .fixedSize(horizontal: false, vertical: true)
            .padding(.horizontal, size > 15 ? 10 : 8).padding(.vertical, size > 15 ? 2 : 1)
            .background(bad ? Theme.badBg : Theme.brandTint, in: RoundedRectangle(cornerRadius: size > 15 ? 8 : 6, style: .continuous))
    }
}

struct BoardCard: View {
    let order: ShopOrder
    let now: Int
    let prep: Int
    var fresh = false
    let onSheet: (OrderSheet) -> Void
    @EnvironmentObject private var store: ShopStore
    @EnvironmentObject private var router: Router
    @State private var busy = false

    var body: some View {
        let o = order
        let hot = o.hot(now, prep: prep)
        ZoneCard(hot: hot, fresh: fresh) {
            Button { onSheet(.detail(o.id)) } label: {
                HStack(spacing: 8) {
                    VStack(alignment: .leading, spacing: 0) {
                        Text("#\(o.code)").font(.b(20, .bold))
                        HStack(spacing: 5) {
                            Image(systemName: o.methodIcon).font(.system(size: 13, weight: .semibold)).opacity(hot ? 1 : 0.65)
                            Text(o.boardSub).font(.b(15, .semibold)).lineLimit(1)
                        }
                    }
                    Spacer(minLength: 4)
                    Text(o.boardClock(now)).font(.b(16, .bold)).lineLimit(1).fixedSize().contentTransition(.numericText())
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(RowButtonStyle())
            .accessibilityHint("แตะเพื่อดูรายละเอียดและตัวเลือกอื่น")
        } lines: {
            ForEach(Array(o.items.enumerated()), id: \.offset) { _, i in ItemLine(qty: i.qty, name: i.line, note: i.noted) }
            if let d = o.shopNotes.line { NoteTag(text: d) }
            if let d = o.dietNote, !d.isEmpty { NoteTag(text: d, bad: true) }
            if o.method != "delivery", let n = o.deliveryNote, !n.isEmpty { NoteTag(text: n) }
            if let at = o.pickupAt, ["slip_review", "preparing"].contains(o.status) { NoteTag(text: "นัดรับ \(slotText(at))") }
        } foot: {
            if o.customerFlagged, o.status == "slip_review" { warning("ลูกค้าเคยมีปัญหาเรื่องเงิน") }
            if let issue = o.slipIssue { warning(issue, soft: o.payshop) } else if let ask = o.moneyAsk { MoneyAsk(text: ask, ok: o.bankOK) }
            if o.method == "delivery", ["preparing", "delivering"].contains(o.status) { CourierLine(order: o) }
            if o.status == "ready", let c = o.pickupCode, !c.isEmpty {
                HStack {
                    Text("รหัสรับอาหาร").font(.b(14)).foregroundStyle(Theme.muted)
                    Spacer()
                    Text(c).font(.b(22, .bold)).monospacedDigit()
                }
                .accessibilityElement(children: .combine)
            }
            HStack(spacing: 7) {
                if store.offlineSince != nil {
                    Button("ต่อเน็ตก่อน") {}.buttonStyle(BoardButtonStyle()).disabled(true)
                } else {
                    main
                    ChatSquare(unread: o.unread) { router.openChat(o.id) }
                }
            }
        }
        .opacity(busy ? 0.6 : 1)
        .disabled(busy)
    }

    private func warning(_ text: String, soft: Bool = false) -> some View {
        HStack(alignment: .top, spacing: 5) {
            Image(systemName: soft ? "wallet.pass" : "exclamationmark.triangle").font(.system(size: 13, weight: .bold)).padding(.top, 4)
            Text(text).font(.b(15, .bold)).fixedSize(horizontal: false, vertical: true)
        }
        .foregroundStyle(soft ? Theme.brandDark : Theme.bad)
        .accessibilityElement(children: .combine)
    }

    @ViewBuilder
    private var main: some View {
        let o = order
        if o.status == "slip_review", !o.slipOK, !o.payshop {
            Button("ตรวจสลิป") { router.slip = o.id }.buttonStyle(BoardButtonStyle(dark: true))
        } else if o.status == "slip_review" {
            Button(busy ? "กำลังรับ…" : o.payshop ? "เงินเข้าแล้ว เริ่มทำ" : "รับออเดอร์") { go("confirm-payment") }.buttonStyle(BoardButtonStyle(dark: o.payshop))
        } else if let next = o.boardNext {
            Button(busy ? "กำลังบันทึก…" : next) { go("advance") }.buttonStyle(BoardButtonStyle())
        } else {
            Spacer(minLength: 0)
        }
    }

    private func go(_ action: String) {
        busy = true
        Task {
            await store.act(order, action)
            busy = false
        }
    }
}

struct ChatSquare: View {
    var unread = 0
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            Image(systemName: "bubble.left").font(.system(size: 17, weight: .semibold)).foregroundStyle(Theme.ink)
                .frame(width: 44, height: 44).background(Theme.fill, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                .overlay(alignment: .topTrailing) { PopBadge(count: unread).offset(x: 6, y: -6) }
        }
        .buttonStyle(RowButtonStyle())
        .accessibilityLabel("แชทกับลูกค้า" + (unread > 0 ? " ยังไม่อ่าน \(unread)" : ""))
    }
}

/// "เจ เป็นคนส่ง · เปลี่ยน"
struct CourierLine: View {
    let order: ShopOrder
    @EnvironmentObject private var store: ShopStore
    private var name: String? {
        guard let id = order.courierId else { return nil }
        return store.couriers.first { $0.id == id }?.name ?? order.courierName ?? "พนักงานส่ง"
    }

    var body: some View {
        HStack(spacing: 6) {
            Text(name.map { "\($0) เป็นคนส่ง" } ?? "ร้านส่งเอง").font(.b(14, .semibold)).lineLimit(1)
            Spacer(minLength: 0)
            if !store.couriers.isEmpty, store.offlineSince == nil {
                Menu {
                    Button("ร้านส่งเอง") { assign(nil) }
                    ForEach(store.couriers) { c in
                        Button(c.name + (c.off ? " ปิดรับงาน" : (c.activeJobs ?? 0) > 0 ? " งานค้าง \(c.activeJobs ?? 0)" : "")) { assign(c.id) }.disabled(c.off && c.id != order.courierId)
                    }
                } label: { Text(name == nil ? "เลือกคนส่ง" : "เปลี่ยน").font(.b(14, .semibold)).foregroundStyle(Theme.brandDark).frame(minHeight: 32).contentShape(Rectangle()) }
            }
        }
        .frame(minHeight: 24)
    }

    private func assign(_ id: String?) {
        guard id != order.courierId else { return }
        Task {
            await store.act(order, "assign", ["courier_id": orNull(id)])
            await store.loadCouriers()
        }
    }
}

/// คิวลูกค้าหน้าร้านบนบอร์ดเดียวกับออนไลน์
struct WalkinTicket: View {
    let ticket: Walkin
    let now: Int
    @EnvironmentObject private var store: ShopStore
    @State private var asking = false
    @State private var busy = false

    var body: some View {
        let w = ticket
        ZoneCard {
            HStack(spacing: 8) {
                VStack(alignment: .leading, spacing: 0) {
                    Text("คิว \(queueLabel(w.queueNo))").font(.b(20, .bold))
                    HStack(spacing: 5) {
                        Image(systemName: "storefront").font(.system(size: 13, weight: .semibold)).opacity(0.65)
                        Text(w.dineIn ? "หน้าร้าน กินที่ร้าน" : "หน้าร้าน กลับบ้าน").font(.b(15, .semibold)).lineLimit(1)
                    }
                }
                Spacer(minLength: 4)
                if let at = w.status == "ready" ? w.updatedAt : w.createdAt { Text(now - at < 60 ? "เมื่อกี้" : "\((now - at) / 60) นาที").font(.b(16, .bold)).fixedSize() }
            }
        } lines: {
            ForEach(Array(w.items.enumerated()), id: \.offset) { _, i in ItemLine(qty: i.qty, name: i.name) }
            if let n = w.note, !n.isEmpty { NoteTag(text: n) }
        } foot: {
            HStack(spacing: 7) {
                Button(w.status == "waiting" ? "เรียกคิว" : "รับแล้ว") { act("advance") }.buttonStyle(BoardButtonStyle())
                Button { asking = true } label: {
                    Image(systemName: "xmark").font(.system(size: 16, weight: .semibold)).foregroundStyle(Theme.ink).frame(width: 44, height: 44).background(Theme.fill, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                }
                .buttonStyle(RowButtonStyle())
                .accessibilityLabel("ยกเลิกคิว \(queueLabel(w.queueNo))")
            }
            .disabled(busy || store.offlineSince != nil)
        }
        .opacity(busy ? 0.6 : 1)
        .alert("ยกเลิกคิว \(queueLabel(w.queueNo))?", isPresented: $asking) {
            Button("ยกเลิกคิว", role: .destructive) { act("cancel") }
            Button("ไม่ยกเลิก", role: .cancel) {}
        }
    }

    private func act(_ action: String) {
        busy = true
        Task {
            do {
                try await APIClient.shared.run("POST", "/shop/walkins/\(ticket.id)/\(action)")
                Haptic.success()
            } catch { Toast.show(error) }
            await store.loadOrders()
            busy = false
        }
    }
}

// MARK: - แผ่นที่เปิดจากบอร์ด

/// รายละเอียดเต็มของออเดอร์ (การ์ดเดียวกับมือถือ): ยอดรวม โทร ปัญหา คืนเงิน
struct OrderDetailSheet: View {
    let id: String
    @EnvironmentObject private var store: ShopStore
    @Environment(\.dismiss) private var dismiss
    @State private var sheet: OrderSheet?

    var body: some View {
        NavigationStack {
            Group {
                if let o = store.orders?.first(where: { $0.id == id }), !o.isClosed {
                    TimelineView(.periodic(from: .now, by: 30)) { ctx in
                        ScrollView {
                            VStack(spacing: 14) {
                                OrderCard(order: o, now: Int(ctx.date.timeIntervalSince1970), prep: store.shop?.prepMinutes ?? 15, couriers: store.couriers) { sheet = $0 }
                                OrderSpot(order: o)
                            }
                            .padding(16)
                        }
                    }
                } else {
                    EmptyNote(text: "ออเดอร์นี้จบแล้ว").padding(16).frame(maxHeight: .infinity, alignment: .top)
                }
            }
            .background(Theme.bgSoft)
            .navigationTitle("รายละเอียดออเดอร์")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("ปิด") { dismiss() } } }
            .shopDestinations()
        }
        .orderSheets($sheet)
    }
}

struct DoneSheet: View {
    @EnvironmentObject private var store: ShopStore
    @Environment(\.dismiss) private var dismiss
    @State private var sheet: OrderSheet?
    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 10) {
                    DoneList(orders: store.closedOrders) { sheet = $0 }
                    Text(store.doneNote).hint()
                }
                .padding(16)
            }
            .background(Theme.bgSoft)
            .navigationTitle("เสร็จแล้ววันนี้")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("ปิด") { dismiss() } } }
        }
        .orderSheets($sheet)
    }
}
