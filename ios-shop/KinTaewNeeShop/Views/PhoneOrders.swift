import SwiftUI

// หน้าออเดอร์บนมือถือ: ใหม่ กำลังทำ พร้อม เสร็จ · การ์ด 3 โซน ปุ่มหลักปุ่มเดียว
// แบบ: MS-Orders MS-Cooking MS-Ready MS-Done · หน้าร้าน/ครัวใช้การ์ดเดียวกันแต่ไม่เห็นยอดขาย

extension ShopStore {
    /// สั่งงานออเดอร์อย่างเดียว ยังไม่ดึงรายการใหม่ (ให้ปุ่มขึ้นเครื่องหมายถูกก่อนการ์ดหาย)
    func post(_ order: ShopOrder, _ action: String, _ json: [String: Any?] = [:], quiet: Bool = false) async -> Bool {
        do {
            try await order.command(action, json)
            if !quiet {
                Haptic.success()
                Chime.shared.play(.done)
            }
            return true
        } catch {
            #if DEBUG
            NSLog("KTN-FAIL %@ #%@ %@", action, order.code, String(describing: error)) // ชุดทดสอบพิมพ์ให้ดูว่าไม่ผ่านเพราะอะไร (ci-phone.sh)
            #endif
            if !quiet {
                Haptic.error()
                Chime.shared.play(.error)
                Toast.show(error)
                await resync()
            }
            return false
        }
    }

    /// ดึงออเดอร์ใหม่หลังกดปุ่ม: คำขอที่กำลังวิ่งอยู่อาจเก่ากว่าปุ่มที่เพิ่งกด รอให้จบก่อน
    func resync() async {
        while loadingOrders { try? await Task.sleep(nanoseconds: 80_000_000) }
        await loadOrders()
    }
}

extension ShopOrder {
    /// รับออเดอร์และเลื่อนสถานะย้อนกลับได้ 10 วินาที (UndoStep.swift) · คำสั่งอื่นมีผลทันที
    @MainActor
    func command(_ action: String, _ json: [String: Any?]) async throws {
        let path = "/shop/orders/\(id)"
        guard action == "confirm-payment" || action == "advance" else { return try await APIClient.shared.run("POST", "\(path)/\(action)", json) }
        try await UndoStep.shared.send("\(path)/\(action)", order: id, code: code, from: status, back: "\(path)/undo")
    }

    /// คำบนปุ่มหลักของการ์ดมือถือ
    var phoneNext: String? { status == "slip_review" ? (payshop ? "เงินเข้าแล้ว เริ่มทำ" : "รับ เริ่มทำ") : boardNext }
    var mustCheckSlip: Bool { status == "slip_review" && !slipOK && !payshop }
}

/// แผ่นที่เปิดจากหน้าออเดอร์มือถือ
enum PhoneAsk: Identifiable {
    case problem(ShopOrder), assign(ShopOrder), closed(ShopOrder), unpaid(ShopOrder), detail(String)
    var id: String {
        switch self {
        case .problem(let o): return "p" + o.id
        case .assign(let o): return "a" + o.id
        case .closed(let o): return "c" + o.id
        case .unpaid(let o): return "u" + o.id
        case .detail(let id): return "d" + id
        }
    }
}

extension View {
    func phoneAsks(_ ask: Binding<PhoneAsk?>) -> some View {
        sheet(item: ask) { a in
            switch a {
            case .problem(let o): PhoneProblem(order: o)
            case .assign(let o): PhoneAssign(order: o)
            case .closed(let o): PhoneClosed(order: o) { ask.wrappedValue = .unpaid(o) }
            case .unpaid(let o): ReportUnpaidSheet(order: o)
            case .detail(let id): OrderDetailSheet(id: id)
            }
        }
    }
}

struct PhoneOrders: View {
    let now: Int
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var store: ShopStore
    @EnvironmentObject private var router: Router
    @EnvironmentObject private var desk: PhoneDesk
    @State private var ask: PhoneAsk?

    private enum Item: Identifiable {
        case order(ShopOrder), walkin(Walkin)
        var id: String { switch self { case .order(let o): return o.id; case .walkin(let w): return "w" + w.id } }
        var at: Int { switch self { case .order(let o): return o.clockStart; case .walkin(let w): return w.status == "ready" ? w.updatedAt ?? 0 : w.createdAt ?? 0 } }
    }

    private func items(_ lane: PhoneDesk.Lane) -> [Item] {
        let all = store.orders ?? []
        let orders: [ShopOrder]
        var walk: [Walkin] = []
        switch lane {
        case .new: orders = all.filter { $0.status == "slip_review" }
        case .cooking:
            orders = all.filter { $0.status == "preparing" }
            walk = store.walkins.filter { $0.status == "waiting" }
        case .ready:
            orders = all.filter(\.isLater)
            walk = store.walkins.filter { $0.status == "ready" }
        case .done: orders = []
        }
        return (orders.map(Item.order) + walk.map(Item.walkin)).sorted { $0.at < $1.at }
    }

    var body: some View {
        let new = items(.new), cook = items(.cooking), ready = items(.ready)
        VStack(spacing: 0) {
            head
            PhoneSegs(options: [(.new, "ใหม่ \(new.count)"), (.cooking, "กำลังทำ \(cook.count)"), (.ready, "พร้อม \(ready.count)"), (.done, "เสร็จ")], value: $desk.lane)
                .padding(.horizontal, 16).padding(.top, 6).padding(.bottom, 10)
                .frame(maxWidth: 640)
            PhoneScroll(spacing: 12, refresh: refresh) {
                if let since = store.offlineSince { PhoneOffline(since: since) }
                WideNotices(now: now)
                // เฉพาะตอนว่าง ไม่ดันการ์ดออเดอร์
                if desk.lane == .new, store.orders != nil, new.isEmpty { SetupCard() }
                if store.orders == nil {
                    LoadingOrError(error: store.error) { await store.loadOrders() }
                } else {
                    switch desk.lane {
                    case .new: lane(new, "ไม่มีออเดอร์ในช่องนี้", "ออเดอร์ใหม่เข้าจะดังและเด้งขึ้นมา")
                    case .cooking: lane(cook, "ไม่มีออเดอร์ในช่องนี้", "กดรับออเดอร์แล้วจะย้ายมาที่นี่")
                    case .ready: lane(ready, "ไม่มีออเดอร์ในช่องนี้", "ทำเสร็จแล้วจะย้ายมาที่นี่")
                    case .done: done
                    }
                }
            }
        }
        .phoneRoot()
        .phoneAsks($ask)
    }

    private func refresh() async {
        await store.load()
        await store.loadOrders()
        if desk.lane == .done { await store.loadDone() }
        await store.loadCouriers()
    }

    // MARK: หัว

    /// พนักงาน: ชื่อตัวเองใต้ชื่อร้าน
    private var me: String { [session.user?.nickname ?? session.user?.name, "หน้าร้าน/ครัว"].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " ") }

    /// ชื่อร้านกับปุ่มขายหน้าร้านแถวบน · สถานะกับยอดวันนี้แถวล่าง
    private var head: some View {
        VStack(spacing: 8) {
            HStack(spacing: 10) {
                RemoteImage(path: thumb(store.shop?.imageUrl), icon: "storefront").frame(width: 42, height: 42).clipShape(RoundedRectangle(cornerRadius: 13, style: .continuous))
                VStack(alignment: .leading, spacing: 0) {
                    Text(store.shop?.name ?? "").font(.b(18, .bold)).lineLimit(1)
                    if !store.isOwner { Text(me).font(.b(13)).foregroundStyle(Theme.muted).lineLimit(1) }
                }
                .accessibilityElement(children: .combine)
                Spacer(minLength: 0)
                NavigationLink(value: Route.phone(.walkin)) { RoundIcon(icon: "plus") }
                    .buttonStyle(RowButtonStyle())
                    .accessibilityLabel("ขายหน้าร้าน ออกคิว")
            }
            HStack(spacing: 10) {
                PhoneStatus(now: now)
                Spacer(minLength: 0)
                if store.isOwner, let s = store.stats {
                    Text("วันนี้ \(num(s.today)) ออเดอร์ \(baht(s.salesToday ?? 0))").font(.b(14, .semibold)).foregroundStyle(Theme.muted)
                        .lineLimit(1).minimumScaleFactor(0.8).contentTransition(.numericText())
                }
            }
        }
        .padding(.horizontal, 16).padding(.top, 4)
        .frame(maxWidth: 640)
    }

    // MARK: ช่อง

    @ViewBuilder
    private func lane(_ list: [Item], _ title: String, _ sub: String) -> some View {
        if list.isEmpty { PintoEmpty(title: title, sub: sub) }
        LazyVStack(spacing: 12) {
            ForEach(list) { i in
                Group {
                    switch i {
                    case .order(let o): PhoneOrderCard(order: o, now: now, prep: store.shop?.prepMinutes ?? 15, fresh: store.fresh.contains(o.id)) { ask = $0 }
                    case .walkin(let w): PhoneWalkinCard(ticket: w, now: now)
                    }
                }
                .transition(.asymmetric(insertion: .opacity, removal: Motion.reduced ? .opacity : .opacity.combined(with: .offset(y: -4))))
            }
        }
    }

    @ViewBuilder
    private var done: some View {
        let list = store.closedOrders
        VStack(alignment: .leading, spacing: 12) {
            if list.isEmpty {
                PintoEmpty(title: "ไม่มีออเดอร์ในช่องนี้", sub: "ออเดอร์ที่ปิดแล้ววันนี้จะอยู่ที่นี่")
            } else {
                PhoneRows(data: list) { o in
                    Button { ask = .closed(o) } label: {
                        HStack(spacing: 12) {
                            Text("#\(o.code)").font(.b(16, .bold)).lineLimit(1).frame(minWidth: 62, alignment: .leading)
                            VStack(alignment: .leading, spacing: 0) {
                                Text(o.method == "delivery" ? "\(o.customer) ร้านส่ง" : o.boardSub).font(.b(15, .medium)).lineLimit(1)
                                Text(closedTime(o) + (o.status == "rejected" ? " ร้านยกเลิก" : "")).font(.b(13)).foregroundStyle(o.status == "rejected" ? Theme.bad : Theme.muted)
                            }
                            Spacer(minLength: 0)
                            if store.isOwner { Text(baht(o.total)).font(.b(16, .bold)).strikethrough(o.status == "rejected") }
                        }
                        .frame(minHeight: 62)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(RowButtonStyle())
                }
                Text(store.doneNote).font(.b(13)).foregroundStyle(Theme.muted).padding(.horizontal, 4)
            }
        }
        .frame(maxWidth: .infinity)
        .task(id: store.doneKey) { await store.loadDone() }
    }
}

/// เวลาที่ออเดอร์ปิด: วันนี้ = "11:52" · ข้ามคืน = "22 ธ.ค. 22:10"
func closedTime(_ o: ShopOrder) -> String {
    let at = o.updatedAt ?? o.createdAt
    return BKK.isToday(at) ? BKK.time(at) : BKK.dayTime(at)
}

/// ต่อเน็ตไม่ได้ (แบบแคบของ OfflineBanner)
struct PhoneOffline: View {
    let since: Int
    @EnvironmentObject private var store: ShopStore
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Label("เน็ตหลุดตั้งแต่ \(BKK.time(since))", systemImage: "wifi.slash").font(.b(17, .bold))
            Text("ออเดอร์ใหม่ยังไม่เข้าเครื่องนี้ ลองเปิดเน็ตมือถือ หรือใช้เครื่องอื่นรับแทน").font(.b(14))
            ActButton(title: "ลองต่อใหม่", look: .line, height: 46) {
                await store.loadOrders()
                return store.offlineSince == nil
            }
        }
        .foregroundStyle(.white)
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Theme.red, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
    }
}

/// เปิดรับ / ยุ่งอยู่ / ปิดชั่วคราว / ปิดร้าน ในปุ่มเดียว · แตะแล้วเปิดแผ่นจากล่าง
struct PhoneStatus: View {
    let now: Int
    @EnvironmentObject private var store: ShopStore
    @State private var open = false

    var body: some View {
        if let shop = store.shop {
            Button { open = true } label: {
                HStack(spacing: 9) {
                    StatusDot(shop: shop, now: now)
                    Text(StatusDot.word(shop, now)).font(.b(15, .semibold))
                    Image(systemName: "chevron.down").font(.system(size: 11, weight: .bold)).foregroundStyle(Theme.muted)
                }
                .foregroundStyle(Theme.ink)
                .padding(.horizontal, 14).frame(height: 42)
                .background(Theme.surface, in: Capsule()).fixedSize()
                .contentShape(Capsule())
            }
            .buttonStyle(RowButtonStyle())
            .accessibilityLabel("สถานะร้าน \(StatusDot.word(shop, now))")
            .accessibilityHint("แตะเพื่อเปลี่ยน")
            .accessibilityIdentifier("shop-status")
            .sheet(isPresented: $open) { StatusSheet(now: now) }
        }
    }
}

/// จุดสีของสถานะร้าน: เขียว เปิดรับ · เหลือง ยุ่งอยู่ · แดง ปิดชั่วคราว · เทาเข้ม ปิดร้าน
struct StatusDot: View {
    let shop: MyShop
    let now: Int

    static func word(_ s: MyShop, _ now: Int) -> String { s.isPaused ? "ปิดชั่วคราว" : !s.isOpen ? "ปิดร้าน" : s.busy(now) ? "ยุ่งอยู่" : "เปิดรับ" }

    var body: some View {
        let c = shop.isPaused ? Color(hex: 0xDC2626) : !shop.isOpen ? Color(hex: 0x52525B) : shop.busy(now) ? Color(hex: 0xF59E0B) : Color(hex: 0x16A34A)
        Circle().fill(c).frame(width: 13, height: 13).padding(3).background(c.opacity(0.2), in: Circle()).accessibilityHidden(true)
    }
}

/// แผ่นสถานะร้าน: เปิด · ปิดรับชั่วคราว · ปิดร้าน · โหมดยุ่ง (หน้าร้านเห็นเฉพาะโหมดยุ่ง)
struct StatusSheet: View {
    let now: Int
    @EnvironmentObject private var store: ShopStore
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        if let shop = store.shop {
            PhoneSheet(title: "สถานะร้าน", sub: shop.openWords) {
                VStack(alignment: .leading, spacing: 0) {
                    if store.isOwner {
                        if !shop.isOpen {
                            row("lock.open", shop.isPaused ? "เปิดรับออเดอร์" : "เปิดร้าน", shop.canOpen(now) ? nil : "ตอนนี้อยู่นอกเวลาที่ตั้งไว้") { await store.setOpen("open") }
                                .disabled(!shop.canOpen(now)).opacity(shop.canOpen(now) ? 1 : 0.5)
                        } else {
                            row("pause.circle", "ปิดรับออเดอร์ชั่วคราว", "ปิดจนกว่าคุณจะกดเปิดเอง ออเดอร์ที่รับไว้แล้วทำต่อได้") { await store.setOpen("paused") }
                        }
                        if shop.isOpen || shop.isPaused {
                            PhoneLine()
                            row("lock", "ปิดร้าน", shop.hours?.auto == true ? "ปิดถึงหมดวัน แล้วเปิดเองตามเวลาที่ตั้งไว้" : "ปิดจนกว่าคุณจะกดเปิดร้าน", Theme.bad) { await store.setOpen("closed") }
                        }
                    }
                    if shop.busy(now) {
                        if store.isOwner { PhoneLine() }
                        row("arrow.uturn.backward", "กลับเป็นปกติ", "เลิกโหมดยุ่ง") { await store.busy(["action": "clear"]) }
                    } else if shop.isOpen {
                        head("ร้านยุ่ง บวกเวลารอให้ลูกค้าเห็น 1 ชม.")
                        choices([10, 20], "+") { ["action": "extra", "minutes": $0] }
                        if shop.acceptDelivery {
                            head("พักร้านส่งชั่วคราว")
                            choices([15, 30], "พักส่ง ") { ["action": "pause_delivery", "minutes": $0] }
                        }
                    }
                }
                .padding(.top, 10)
            }
        }
    }

    private func head(_ s: String) -> some View { Text(s).font(.b(14, .semibold)).foregroundStyle(Theme.muted).padding(.top, 14).padding(.bottom, 8) }

    private func row(_ icon: String, _ title: String, _ sub: String? = nil, _ ink: Color = Theme.ink, _ action: @escaping () async -> Void) -> some View {
        Button { go(action) } label: { PhoneRow(icon: icon, title: title, sub: sub, chevron: false, ink: ink) }.buttonStyle(RowButtonStyle())
    }

    private func choices(_ list: [Int], _ word: String, _ json: @escaping (Int) -> [String: Any?]) -> some View {
        HStack(spacing: 8) {
            ForEach(list, id: \.self) { m in
                Button("\(word)\(m) นาที") { go { await store.busy(json(m)) } }.buttonStyle(PhoneButtonStyle(look: .soft, height: 48))
            }
        }
    }

    private func go(_ action: @escaping () async -> Void) {
        dismiss()
        Task { await action() }
    }
}

// MARK: - การ์ด 3 โซน

struct PhoneZone<Head: View, Lines: View, Foot: View>: View {
    var hot = false
    var fresh = false
    @ViewBuilder let head: () -> Head
    @ViewBuilder let lines: () -> Lines
    @ViewBuilder let foot: () -> Foot
    var body: some View {
        let shape = RoundedRectangle(cornerRadius: 20, style: .continuous)
        VStack(alignment: .leading, spacing: 0) {
            head()
                .padding(.horizontal, 16).padding(.vertical, 10)
                .frame(maxWidth: .infinity, alignment: .leading)
                .foregroundStyle(hot ? .white : Theme.ink)
                .background(hot ? Theme.brand : Theme.phoneHead)
            VStack(alignment: .leading, spacing: 9) { lines() }.padding(.horizontal, 16).padding(.top, 13)
            VStack(alignment: .leading, spacing: 10) { foot() }.padding(16)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Theme.surface)
        .clipShape(shape)
        .overlay { if fresh { shape.strokeBorder(Theme.brand, lineWidth: 2) } }
    }
}

struct PhoneIconButton: View {
    let icon: String
    let label: String
    var badge = 0
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            Image(systemName: icon).font(.system(size: 18, weight: .semibold)).foregroundStyle(Theme.ink)
                .frame(width: 52, height: 52).background(Theme.fill, in: RoundedRectangle(cornerRadius: 15, style: .continuous))
                .overlay(alignment: .topTrailing) { PopBadge(count: badge).offset(x: 5, y: -5) }
        }
        .buttonStyle(RowButtonStyle())
        .accessibilityLabel(label + (badge > 0 ? " ยังไม่อ่าน \(badge)" : ""))
    }
}

/// คำเตือนสีแดงเหนือปุ่ม
struct PhoneAlert: View {
    let text: String
    var soft = false
    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 7) {
            Image(systemName: soft ? "wallet.pass" : "exclamationmark.triangle").font(.system(size: 14, weight: .bold))
            Text(text).font(.b(15, .bold)).fixedSize(horizontal: false, vertical: true)
        }
        .foregroundStyle(soft ? Theme.brandDark : Theme.bad)
        .accessibilityElement(children: .combine)
    }
}

/// เตือนให้เช็กเงินเข้าก่อนรับออเดอร์
struct MoneyAsk: View {
    let text: String
    /// ธนาคารยืนยันแล้ว = สีเขียว ไม่ใช่คำเตือน
    var ok = false
    var body: some View {
        Text(text).font(.b(14, .semibold)).foregroundStyle(Theme.ink)
            .fixedSize(horizontal: false, vertical: true)
            .padding(.horizontal, 12).padding(.vertical, 9)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(ok ? Theme.okBg : Theme.warnBg, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
    }
}

struct PhoneOrderCard: View {
    let order: ShopOrder
    let now: Int
    let prep: Int
    var fresh = false
    let ask: (PhoneAsk) -> Void
    @EnvironmentObject private var store: ShopStore
    @EnvironmentObject private var router: Router

    var body: some View {
        let o = order
        let hot = o.hot(now, prep: prep)
        PhoneZone(hot: hot, fresh: fresh) {
            Button { ask(.detail(o.id)) } label: {
                HStack(spacing: 8) {
                    VStack(alignment: .leading, spacing: 0) {
                        HStack(alignment: .firstTextBaseline, spacing: 8) {
                            Text("#\(o.code)").font(.b(21, .bold))
                            if let q = o.queueNo { Text("คิว \(q)").font(.b(14, .semibold)).opacity(hot ? 1 : 0.7) }
                        }
                        HStack(spacing: 7) {
                            Image(systemName: o.methodIcon).font(.system(size: 14, weight: .semibold)).opacity(hot ? 1 : 0.65).frame(width: 18)
                            Text(o.boardSub).font(.b(15, .semibold)).lineLimit(1)
                        }
                    }
                    Spacer(minLength: 4)
                    Text(o.boardClock(now)).font(.b(17, .bold)).lineLimit(1).fixedSize().contentTransition(.numericText())
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(RowButtonStyle())
            .accessibilityHint("แตะเพื่อดูรายละเอียด")
        } lines: {
            ForEach(Array(o.items.enumerated()), id: \.offset) { _, i in ItemLine(qty: i.qty, name: i.line, note: i.noted, box: 32) }
            if let d = o.shopNotes.line { NoteTag(text: d) }
            if let d = o.dietNote, !d.isEmpty { NoteTag(text: d, bad: true) }
            if o.method != "delivery", let n = o.deliveryNote, !n.isEmpty { NoteTag(text: n) }
            if let at = o.pickupAt, ["slip_review", "preparing"].contains(o.status) { NoteTag(text: "นัดรับ \(slotText(at))") }
        } foot: {
            if o.customerFlagged, o.status == "slip_review" { PhoneAlert(text: "ลูกค้าเคยมีปัญหาเรื่องเงิน") }
            if let issue = o.slipIssue { PhoneAlert(text: issue, soft: o.payshop) } else if let ask = o.moneyAsk { MoneyAsk(text: ask, ok: o.bankOK) }
            if o.method == "delivery", ["preparing", "delivering"].contains(o.status) { courier }
            if o.status == "ready", let c = o.pickupCode, !c.isEmpty {
                HStack {
                    Text("รหัสรับอาหาร").font(.b(14)).foregroundStyle(Theme.muted)
                    Spacer()
                    Text(c).font(.b(28, .bold)).monospacedDigit()
                }
                .accessibilityElement(children: .combine)
            }
            HStack(spacing: 8) {
                if store.offlineSince != nil {
                    Button("ต่อเน็ตก่อน") {}.buttonStyle(PhoneButtonStyle()).disabled(true)
                } else {
                    main
                }
                PhoneIconButton(icon: "bubble.left", label: "แชทกับ\(o.customer)", badge: o.unread) { router.openChat(o.id) }
                PhoneIconButton(icon: "ellipsis", label: "ตัวเลือกอื่นของ #\(o.code)") {
                    ask(["slip_review", "preparing", "ready"].contains(o.status) && store.offlineSince == nil ? .problem(o) : .detail(o.id))
                }
            }
        }
        .accessibilityElement(children: .contain)
    }

    private var courier: some View {
        let o = order
        let name = o.courierId.map { id in store.couriers.first { $0.id == id }?.name ?? o.courierName ?? "พนักงานส่ง" }
        return HStack {
            Text(name.map { "\($0) เป็นคนส่ง" } ?? "ร้านส่งเอง").font(.b(15, .semibold)).lineLimit(1)
            Spacer(minLength: 0)
            if !store.couriers.isEmpty, store.offlineSince == nil {
                Button(name == nil ? "เลือกคนส่ง" : "เปลี่ยน") { ask(.assign(o)) }
                    .font(.b(15, .bold)).foregroundStyle(Theme.brandDark).frame(minHeight: 36).buttonStyle(RowButtonStyle())
            }
        }
    }

    @ViewBuilder
    private var main: some View {
        let o = order
        if o.mustCheckSlip {
            Button("ตรวจสลิป") { router.slip = o.id }.buttonStyle(PhoneButtonStyle(look: .dark))
        } else if let next = o.phoneNext {
            ActButton(title: next, look: o.status == "slip_review" && o.payshop ? .dark : .brand) {
                await store.post(o, o.status == "slip_review" ? "confirm-payment" : "advance")
            } then: { await store.resync() }
                .id(o.status)
        } else { Spacer(minLength: 0) }
    }
}

/// คิวลูกค้าหน้าร้าน อยู่ช่องเดียวกับออเดอร์ออนไลน์
struct PhoneWalkinCard: View {
    let ticket: Walkin
    let now: Int
    @EnvironmentObject private var store: ShopStore
    @State private var asking = false

    var body: some View {
        let w = ticket
        PhoneZone {
            HStack(spacing: 8) {
                VStack(alignment: .leading, spacing: 0) {
                    Text("คิว \(w.queueNo)").font(.b(21, .bold))
                    HStack(spacing: 7) {
                        Image(systemName: "storefront").font(.system(size: 14, weight: .semibold)).opacity(0.65).frame(width: 18)
                        Text(w.dineIn ? "หน้าร้าน กินที่ร้าน" : "หน้าร้าน กลับบ้าน").font(.b(15, .semibold)).lineLimit(1)
                    }
                }
                Spacer(minLength: 4)
                if let at = w.status == "ready" ? w.updatedAt : w.createdAt { Text(now - at < 60 ? "เมื่อกี้" : "\((now - at) / 60) นาที").font(.b(17, .bold)).fixedSize() }
            }
            .accessibilityElement(children: .combine)
        } lines: {
            ForEach(Array(w.items.enumerated()), id: \.offset) { _, i in ItemLine(qty: i.qty, name: i.name, box: 32) }
            if let n = w.note, !n.isEmpty { NoteTag(text: n) }
        } foot: {
            HStack(spacing: 8) {
                ActButton(title: w.status == "waiting" ? "เรียกคิว" : "รับแล้ว") { await act("advance") } then: { await store.resync() }.id(w.status)
                PhoneIconButton(icon: "xmark", label: "ยกเลิกคิว \(w.queueNo)") { asking = true }
            }
            .disabled(store.offlineSince != nil)
        }
        .alert("ยกเลิกคิว \(w.queueNo)?", isPresented: $asking) {
            Button("ยกเลิกคิว", role: .destructive) { Task { if await act("cancel") { await store.resync() } } }
            Button("ไม่ยกเลิก", role: .cancel) {}
        }
    }

    private func act(_ action: String) async -> Bool {
        do {
            try await APIClient.shared.run("POST", "/shop/walkins/\(ticket.id)/\(action)")
            Haptic.success()
            if action == "advance" { Chime.shared.play(.done) }
            return true
        } catch {
            Haptic.error()
            Chime.shared.play(.error)
            Toast.show(error)
            await store.resync()
            return false
        }
    }
}

// MARK: - แผ่น

/// มีปัญหาอะไร: เหตุผลเดียว แล้วยกเลิก · แบบ: MS-Problem
struct PhoneProblem: View {
    let order: ShopOrder
    @EnvironmentObject private var store: ShopStore
    @Environment(\.dismiss) private var dismiss
    @State private var why: Why?
    @State private var out: Set<String> = []
    @State private var other = ""

    private enum Why { case unpaid, soldOut, slow, silent, other }

    init(order: ShopOrder) {
        self.order = order
        _why = State(initialValue: order.status == "slip_review" && order.slipGap.map { $0 > 0 } == true ? .unpaid : nil)
    }

    /// บอกว่าเงินไม่เข้าได้เฉพาะตอนยังไม่มีคนยืนยันเงิน (ตรงกับเซิร์ฟเวอร์)
    private var canUnpaid: Bool { !order.free && (order.status == "slip_review" || (order.status == "preparing" && order.autoPassed)) }
    private var items: [(id: String, name: String)] {
        var seen = Set<String>()
        return order.items.compactMap { i in i.menuItemId.flatMap { seen.insert($0).inserted ? (id: $0, name: i.name) : nil } }
    }
    private var ready: Bool { why != nil && (why != .other || !other.trimmingCharacters(in: .whitespaces).isEmpty) }

    var body: some View {
        PhoneSheet(title: "มีปัญหาอะไร", sub: "ลูกค้าจะเห็นเหตุผลที่เลือก") {
            VStack(alignment: .leading, spacing: 0) {
                if canUnpaid { RadioRow(title: "เงินไม่เข้า หรือไม่ครบ", sub: "เช็ก\(order.payshop ? "แอปถุงเงิน" : "แอปธนาคาร")แล้ว ระบบแจ้งทีมงานให้", on: why == .unpaid) { why = .unpaid } }
                RadioRow(title: "ของหมด", sub: items.isEmpty ? nil : "ปิดเมนูให้ด้วย", on: why == .soldOut) {
                    why = .soldOut
                    if items.count == 1 { out = [items[0].id] }
                }
                if why == .soldOut, items.count > 1 {
                    FlowLayout { ForEach(items, id: \.id) { i in Chip(title: i.name, on: out.contains(i.id)) { if out.remove(i.id) == nil { out.insert(i.id) } } } }
                        .padding(.vertical, 10)
                }
                RadioRow(title: "ทำไม่ทัน", on: why == .slow) { why = .slow }
                RadioRow(title: "ติดต่อลูกค้าไม่ได้", on: why == .silent) { why = .silent }
                RadioRow(title: "อื่นๆ", on: why == .other) { why = .other }
                if why == .other {
                    TextField("บอกลูกค้าสั้น ๆ", text: $other, axis: .vertical).font(.b(16)).lineLimit(1...3)
                        .padding(.horizontal, 14).padding(.vertical, 12).background(Theme.bgSoft, in: RoundedRectangle(cornerRadius: 12, style: .continuous)).padding(.top, 10)
                }
                if let why { Text(note(why)).font(.b(14)).foregroundStyle(Theme.muted).fixedSize(horizontal: false, vertical: true).padding(.top, 12) }
                ActButton(title: "ยกเลิกออเดอร์", look: .red, height: 54, size: 17, radius: 27) { await send() } then: {
                    dismiss()
                    Toast.show("ยกเลิก #\(order.code) แล้ว" + (why == .unpaid || order.free ? "" : " เรื่องคืนเงินอยู่ในเพิ่มเติม"), good: true)
                    await store.resync()
                }
                .disabled(!ready)
                .padding(.top, 14)
                Button("กลับไปทำต่อ") { dismiss() }.font(.b(16, .medium)).foregroundStyle(Theme.muted).frame(maxWidth: .infinity, minHeight: 50)
            }
            .padding(.top, 8)
        }
    }

    private func note(_ w: Why) -> String {
        if order.refundDue == 0 { return "ออเดอร์ฟรี ไม่ต้องคืนเงิน" }
        guard w == .unpaid else { return "ลูกค้าจ่ายแล้ว ร้านต้องโอนคืน \(baht(order.refundDue)) ภายใน 24 ชม. หลังลูกค้าส่งบัญชีมา" }
        if let gap = order.slipGap, gap > 0 { return "ถ้ามีเงินเข้ามาบางส่วน ตกลงคืนกับลูกค้าในแชท ระบบไม่เปิดเรื่องคืนเงินให้" }
        return "ใช้เมื่อไม่พบเงินเข้า \(baht(order.total)) ร้านไม่ต้องโอนคืน"
    }

    private func send() async -> Bool {
        switch why {
        case .unpaid: return await store.post(order, "reject", ["not_paid": true])
        case .soldOut: return await store.post(order, "reject", ["reason": "ของหมด", "sold_out": out.isEmpty ? nil : Array(out)])
        case .slow: return await store.post(order, "reject", ["reason": "ทำไม่ทัน"])
        case .silent: return await store.post(order, "reject", ["reason": "ติดต่อลูกค้าไม่ได้"])
        case .other: return await store.post(order, "reject", ["reason": other.trimmingCharacters(in: .whitespacesAndNewlines)])
        case nil: return false
        }
    }
}

/// ใครไปส่ง · แบบ: MS-Assign
struct PhoneAssign: View {
    let order: ShopOrder
    @EnvironmentObject private var store: ShopStore
    @Environment(\.dismiss) private var dismiss
    @State private var pick: String?

    init(order: ShopOrder) {
        self.order = order
        _pick = State(initialValue: order.courierId)
    }

    var body: some View {
        PhoneSheet(title: "ใครไปส่ง #\(order.code)", sub: order.deliveryNote) {
            VStack(alignment: .leading, spacing: 0) {
                ForEach(store.couriers) { c in RadioRow(title: c.name, sub: c.off ? "ปิดรับงานอยู่" : (c.activeJobs ?? 0) > 0 ? "มีงานอยู่ \(c.activeJobs ?? 0)" : "ว่าง", on: pick == c.id) { pick = c.id }.disabled(c.off && c.id != order.courierId).opacity(c.off ? 0.5 : 1) }
                RadioRow(title: "ร้านส่งเอง", on: pick == nil) { pick = nil }
                ActButton(title: pick == nil ? "ร้านส่งเอง" : "มอบงาน", height: 54, size: 17, radius: 27) { await store.post(order, "assign", ["courier_id": orNull(pick)]) } then: {
                    dismiss()
                    await store.resync()
                    await store.loadCouriers()
                }
                .disabled(pick == order.courierId)
                .padding(.vertical, 14)
            }
            .padding(.top, 8)
        }
        .task { await store.loadCouriers() }
    }
}

/// ออเดอร์ที่ปิดแล้ว: ดูรายการย้อนหลัง
struct PhoneClosed: View {
    let order: ShopOrder
    let unpaid: () -> Void
    @EnvironmentObject private var store: ShopStore
    @EnvironmentObject private var router: Router
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        let o = order
        PhoneSheet(title: "#\(o.code)", sub: "\(o.customer) \(o.placeText) \(Labels.status(o.status)) \(BKK.time(o.updatedAt ?? o.createdAt))") {
            VStack(alignment: .leading, spacing: 12) {
                ForEach(Array(o.items.enumerated()), id: \.offset) { _, i in ItemLine(qty: i.qty, name: i.line, note: i.noted, box: 32) }
                if let n = o.shopNotes.line { NoteTag(text: n) }
                PhoneLine()
                HStack {
                    Text("รวม").font(.b(16, .bold))
                    Spacer()
                    Text(baht(o.total)).font(.b(22, .bold))
                }
                Button {
                    dismiss()
                    router.openChat(o.id)
                } label: { Label("แชทกับ\(o.customer)", systemImage: "bubble.left") }
                    .buttonStyle(PhoneButtonStyle(look: .line, height: 48, size: 15, radius: 24))
                if store.isOwner, let note = o.unpaidNote {
                    Text(note).font(.b(15)).foregroundStyle(Theme.muted).frame(maxWidth: .infinity, minHeight: 44)
                } else if store.isOwner, o.canReportUnpaid {
                    Button("แจ้งว่าไม่ได้รับเงิน", action: unpaid).font(.b(15, .semibold)).foregroundStyle(Theme.bad).frame(maxWidth: .infinity, minHeight: 44)
                }
            }
            .padding(.vertical, 16)
        }
    }
}
