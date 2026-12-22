import SwiftUI

/// หน้าออเดอร์ (แท็บแรก): สรุปตัวเลข · แท็บ ใหม่ กำลังทำ พร้อม/ส่ง เสร็จ · โหมดยุ่ง · คิวหน้าร้าน · ของหมดกดเร็ว
/// จอกว้าง (iPad): ทุกขั้นขึ้นพร้อมกันเป็นบอร์ด 2–4 คอลัมน์ ไม่ต้องสลับแท็บ
struct OrdersView: View {
    @EnvironmentObject private var store: ShopStore
    @EnvironmentObject private var router: Router
    @Environment(\.scenePhase) private var phase
    @Environment(\.screen) private var screen
    @AppStorage(Chime.key) private var sound = true
    @AppStorage("ktn.shop.awake") private var awake = true
    @State private var tab: Tab = .new
    @State private var method = "all"
    @State private var showBusy = false
    @State private var sheet: OrderSheet?
    @State private var visible = false

    enum Tab: Hashable { case new, cooking, ready, done }

    var body: some View {
        TimelineView(.periodic(from: .now, by: 30)) { ctx in
            page(Int(ctx.date.timeIntervalSince1970))
        }
        .background(Theme.bgSoft)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar { toolbar }
        .orderSheets($sheet)
        .onAppear {
            visible = true
            store.watch = .orders
            keepAwake()
        }
        .onDisappear {
            visible = false
            if store.watch == .orders { store.watch = .badges }
            keepAwake()
        }
        .onChange(of: awake) { _, _ in keepAwake() }
        .task { await store.loadCouriers() }
    }

    private func keepAwake() { UIApplication.shared.isIdleTimerDisabled = visible && awake }

    @ToolbarContentBuilder
    private var toolbar: some ToolbarContent {
        ToolbarItem(placement: .topBarLeading) {
            HStack(spacing: 8) {
                if !screen.wide { RemoteImage(path: store.shop?.imageUrl, icon: "storefront").frame(width: 32, height: 32).clipShape(RoundedRectangle(cornerRadius: 8)) }
                Text(store.shop?.name ?? "").font(.kHeadline).lineLimit(1).frame(maxWidth: screen.wide ? 360 : 170, alignment: .leading)
            }
        }
        ToolbarItem(placement: .topBarTrailing) {
            if store.isOwner, let shop = store.shop {
                OpenButton(open: shop.isOpen) { Task { await store.toggleOpen() } }
            }
        }
        ToolbarItem(placement: .topBarTrailing) {
            Menu {
                Toggle("เสียงเตือนออเดอร์ใหม่", isOn: $sound)
                Toggle("เปิดหน้าจอค้างไว้", isOn: $awake)
                Button("ลองเสียงเตือน", systemImage: "speaker.wave.2") { Chime.shared.play(.newOrder, force: true) }
                if store.shop?.isOpen == true { Button("ร้านยุ่ง", systemImage: "flame") { withAnimation(Motion.move) { showBusy = true } } }
            } label: { Image(systemName: sound ? "bell.badge" : "bell.slash") }
                .accessibilityLabel("เสียงเตือนและตัวเลือกหน้าออเดอร์")
        }
    }

    // MARK: - เนื้อหา

    @ViewBuilder
    private func page(_ now: Int) -> some View {
        let all = store.orders ?? []
        let list = all.filter { method == "all" || $0.method == method }.sorted { $0.clockStart < $1.clockStart }
        let new = list.filter { $0.status == "slip_review" }
        let cooking = list.filter { $0.status == "preparing" }
        let ready = list.filter(\.isLater)
        let done = all.filter(\.isClosed).sorted { ($0.updatedAt ?? 0) > ($1.updatedAt ?? 0) }
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 12) {
                notices(all, now)
                stats(all, now)
                ChipRow {
                    ForEach([("all", "ทั้งหมด"), ("pickup", "รับที่ร้าน"), ("delivery", "ร้านส่ง"), ("dinein", "กินที่ร้าน")], id: \.0) { m in
                        Chip(title: m.1, on: method == m.0) { method = m.0 }
                    }
                }
                if screen.wide {
                    if store.orders == nil {
                        LoadingOrError(error: store.error) { await store.loadOrders() }
                    } else {
                        board(new, cooking, ready, done, now)
                    }
                } else {
                    Segments(options: [
                        (Tab.new, "ใหม่ \(new.count)"), (.cooking, "กำลังทำ \(cooking.count)"), (.ready, "พร้อม/ส่ง \(ready.count)"), (.done, "เสร็จ"),
                    ], value: $tab)
                    if store.orders == nil {
                        LoadingOrError(error: store.error) { await store.loadOrders() }
                    } else {
                        switch tab {
                        case .new: cards(new, now, empty: "ออเดอร์ใหม่จะขึ้นที่นี่พร้อมเสียงเตือน")
                        case .cooking: cards(cooking, now, empty: "กด \"รับออเดอร์ · เริ่มทำ\" แล้วออเดอร์จะย้ายมาที่นี่")
                        case .ready: cards(ready, now, empty: "ยังไม่มีออเดอร์ที่ทำเสร็จ")
                        case .done: doneList(done)
                        }
                    }
                    WalkinCard { sheet = .walkin }
                    if store.isOwner { SoldOutCard() }
                    refundCard
                }
            }
            .padding(16)
            .frame(maxWidth: screen.wide ? .infinity : 720)
            .frame(maxWidth: .infinity)
        }
        .refreshable {
            await store.load()
            await store.loadOrders()
            await store.loadCouriers()
        }
    }

    @ViewBuilder
    private var refundCard: some View {
        if store.isOwner, store.refundsPending > 0 || (store.stats?.refundsPending ?? 0) > 0 {
            Section2(title: "ต้องโอนเงินคืน", note: "โอนคืนภายใน 24 ชม. หลังลูกค้าส่งบัญชีรับเงินคืน แล้วแนบสลิปโอนคืน") {
                Button("ไปหน้าคืนเงิน · \(max(store.refundsPending, store.stats?.refundsPending ?? 0)) รายการ") { router.open(url: "/shop/refunds") }
                    .buttonStyle(PrimaryButtonStyle())
            }
        }
    }

    // MARK: - บอร์ด (จอกว้าง)

    /// กว้าง ≥1160: ใหม่ | กำลังทำ | พร้อม/ส่ง | หน้าร้าน+เสร็จ · ≥880: 3 ขั้น แล้วหน้าร้าน+เสร็จอยู่แถวล่าง · แคบกว่านั้น: 2 คอลัมน์
    @ViewBuilder
    private func board(_ new: [ShopOrder], _ cooking: [ShopOrder], _ ready: [ShopOrder], _ done: [ShopOrder], _ now: Int) -> some View {
        let newColumn = column("ใหม่ · รอตรวจสลิป", new, now, hot: !new.isEmpty, empty: "ออเดอร์ใหม่จะขึ้นที่นี่พร้อมเสียงเตือน")
        let cookColumn = column("กำลังทำ", cooking, now, empty: "กด \"รับออเดอร์ · เริ่มทำ\" แล้วออเดอร์จะย้ายมาที่นี่")
        let readyColumn = column("พร้อม / กำลังส่ง", ready, now, empty: "ยังไม่มีออเดอร์ที่ทำเสร็จ")
        if screen.pane >= 1160 {
            HStack(alignment: .top, spacing: 14) {
                newColumn
                cookColumn
                readyColumn
                VStack(spacing: 12) {
                    refundCard
                    WalkinCard { sheet = .walkin }
                    if store.isOwner { SoldOutCard() }
                    doneCard(done)
                }
                .frame(maxWidth: .infinity)
            }
        } else if screen.pane >= 880 {
            HStack(alignment: .top, spacing: 14) {
                newColumn
                cookColumn
                readyColumn
            }
            lower(done)
        } else {
            HStack(alignment: .top, spacing: 12) {
                VStack(spacing: 12) {
                    newColumn
                    readyColumn
                }
                cookColumn
            }
            lower(done)
        }
    }

    private func lower(_ done: [ShopOrder]) -> some View {
        HStack(alignment: .top, spacing: 14) {
            VStack(spacing: 12) {
                refundCard
                WalkinCard { sheet = .walkin }
                if store.isOwner { SoldOutCard() }
            }
            .frame(maxWidth: .infinity)
            doneCard(done).frame(maxWidth: .infinity)
        }
    }

    private func column(_ title: String, _ list: [ShopOrder], _ now: Int, hot: Bool = false, empty: String) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text(title).font(.kHeadline).accessibilityAddTraits(.isHeader)
                Spacer()
                Text("\(list.count)").font(.kSubheadline.weight(.bold)).foregroundStyle(hot ? .white : Theme.ink)
                    .padding(.horizontal, 9).frame(minWidth: 28, minHeight: 28)
                    .background(hot ? Theme.brand : Theme.surface, in: Capsule())
                    .contentTransition(.numericText())
            }
            .padding(.horizontal, 4)
            cards(list, now, empty: empty)
        }
        .padding(10)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Theme.fill, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
    }

    private func doneCard(_ done: [ShopOrder]) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("เสร็จแล้ว").font(.kHeadline).padding(.horizontal, 4).accessibilityAddTraits(.isHeader)
            doneList(done)
        }
    }

    @ViewBuilder
    private func notices(_ all: [ShopOrder], _ now: Int) -> some View {
        if let shop = store.shop {
            if let h = shop.hold {
                NoteBox(text: (h.kind == "suspended" ? "ร้านถูกระงับชั่วคราว" : "ร้านถูกซ่อนจากลูกค้า") + (h.until.map { " ถึง \(BKK.dayTime($0))" } ?? "") + (h.reason.map { " · \($0)" } ?? ""), tone: .bad)
            }
            if !shop.isOpen {
                VStack(alignment: .leading, spacing: 10) {
                    Label("ร้านปิดรับออเดอร์อยู่ ลูกค้าเห็นร้านแต่สั่งไม่ได้ ออเดอร์ที่รับไว้แล้วยังทำต่อได้ตามปกติ", systemImage: "lock").font(.kSubheadline)
                    if store.isOwner { Button("เปิดรับออเดอร์") { Task { await store.toggleOpen() } }.buttonStyle(PrimaryButtonStyle(height: 44)) }
                }
                .card()
            } else if let slot = shop.hours?.auto == true ? shop.hours?.currentSlot(now) : nil {
                Text("รับออเดอร์ใหม่ได้จนถึง \(hhmm(slot[1] % 1440)) แล้วปิดอัตโนมัติ").hint()
            }
            BusyBar(shop: shop, now: now, open: $showBusy)
        }
        if store.orders != nil { ErrorBanner(message: store.error) }
        let stale = all.filter { $0.status == "slip_review" && now - $0.clockStart >= ShopOrder.staleSlip }
        if let oldest = stale.map(\.clockStart).min() {
            Button {
                method = "all"
                tab = .new
            } label: {
                HStack {
                    Image(systemName: "doc.text.magnifyingglass")
                    Text("สลิปค้างตรวจ \(stale.count) ออเดอร์ · นานสุด \((now - oldest) / 60) นาที ลูกค้ากำลังรอ").font(.kSubheadline.weight(.semibold)).multilineTextAlignment(.leading)
                    Spacer()
                    Text("ตรวจเลย").font(.kSubheadline.weight(.bold))
                }
                .foregroundStyle(.white)
                .padding(14)
                .background(Theme.brand, in: RoundedRectangle(cornerRadius: 14))
            }
            .buttonStyle(.plain)
        }
    }

    private func stats(_ all: [ShopOrder], _ now: Int) -> some View {
        let new = all.filter { $0.status == "slip_review" }
        let cook = all.filter { $0.status == "preparing" }
        let walk = store.walkins.filter { $0.status == "waiting" }.count
        let oldest = (new + cook).min { $0.clockStart < $1.clockStart }
        let prep = store.shop?.prepMinutes ?? 15
        return HStack(spacing: 8) {
            if store.isOwner {
                StatBox(label: "ยอดวันนี้", value: baht(store.stats?.salesToday ?? 0), sub: "\(store.stats?.today ?? 0) ออเดอร์")
            } else {
                StatBox(label: "ออเดอร์วันนี้", value: "\(store.stats?.today ?? 0)", sub: "นับทุกวิธีรับ")
            }
            StatBox(label: "กำลังรอ", value: "\(new.count + cook.count + walk)", sub: "ใหม่ \(new.count) · ครัว \(cook.count)" + (walk > 0 ? " · ร้าน \(walk)" : ""))
            StatBox(
                label: "รอนานสุด",
                value: oldest.map { "\($0.minutes(now)) นาที" } ?? "–",
                sub: oldest.map { "#\($0.code)" } ?? "ไม่มีออเดอร์ในครัว",
                hot: oldest?.isLate(now, prep: prep) ?? false
            )
        }
    }

    @ViewBuilder
    private func cards(_ list: [ShopOrder], _ now: Int, empty: String) -> some View {
        if list.isEmpty { EmptyNote(text: empty) }
        ForEach(list) { o in
            OrderCard(order: o, now: now, prep: store.shop?.prepMinutes ?? 15, couriers: store.couriers, fresh: store.fresh.contains(o.id)) { sheet = $0 }
                .transition(.asymmetric(insertion: .opacity, removal: .move(edge: .trailing).combined(with: .opacity)))
        }
    }

    @ViewBuilder
    private func doneList(_ list: [ShopOrder]) -> some View {
        if list.isEmpty {
            EmptyNote(text: "ยังไม่มีออเดอร์ที่ปิดใน 6 ชม. ล่าสุด")
        } else {
            VStack(spacing: 0) {
                ForEach(list) { o in
                    HStack(alignment: .top) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text("#\(o.code) · \(o.customer)").font(.kSubheadline.weight(.semibold))
                            Text("\(Labels.method(o.method)) · \(Labels.status(o.status)) \(BKK.time(o.updatedAt ?? o.createdAt))").hint()
                            if store.isOwner, o.paidAt != nil, o.status == "completed" {
                                Button("แจ้งว่าไม่ได้รับเงิน") { sheet = .reportUnpaid(o) }.font(.kFootnote.weight(.semibold)).foregroundStyle(Theme.bad).frame(minHeight: 32)
                            }
                        }
                        Spacer()
                        Text(baht(o.total)).font(.kSubheadline.weight(.semibold))
                    }
                    .padding(.vertical, 10)
                    if o.id != list.last?.id { Divider() }
                }
            }
            .card()
        }
    }
}

enum OrderSheet: Identifiable {
    case slip(ShopOrder), notPaid(ShopOrder), refund(ShopOrder), reportUnpaid(ShopOrder), walkin
    var id: String {
        switch self {
        case .slip(let o): return "s" + o.id
        case .notPaid(let o): return "n" + o.id
        case .refund(let o): return "r" + o.id
        case .reportUnpaid(let o): return "u" + o.id
        case .walkin: return "walkin"
        }
    }
}

extension View {
    /// แผ่นของการ์ดออเดอร์ (หน้าออเดอร์และข้างห้องแชท)
    func orderSheets(_ sheet: Binding<OrderSheet?>) -> some View {
        self.sheet(item: sheet) { s in
            switch s {
            case .slip(let o): SlipSheet(order: o)
            case .notPaid(let o): NotPaidSheet(order: o)
            case .refund(let o): RefundSheet(order: o)
            case .reportUnpaid(let o): ReportUnpaidSheet(order: o)
            case .walkin: WalkinSheet()
            }
        }
    }
}

/// ปุ่มเปิด/ปิดรับออเดอร์บนหัว
struct OpenButton: View {
    let open: Bool
    let action: () -> Void
    @State private var confirm = false
    var body: some View {
        Button {
            if open { confirm = true } else { action() }
        } label: {
            HStack(spacing: 6) {
                Circle().fill(open ? Color(hex: 0x22C55E) : Theme.muted).frame(width: 8, height: 8)
                Text(open ? "เปิดรับ" : "ปิดอยู่").font(.kSubheadline.weight(.semibold)).foregroundStyle(Theme.ink)
            }
            .padding(.horizontal, 10).frame(height: 32)
            .background(Theme.fill, in: Capsule())
        }
        .accessibilityLabel(open ? "ร้านเปิดรับออเดอร์อยู่ แตะเพื่อปิด" : "ร้านปิดอยู่ แตะเพื่อเปิดรับออเดอร์")
        .confirm("ปิดรับออเดอร์ชั่วคราว?", isPresented: $confirm) {
            Button("ปิดรับออเดอร์", role: .destructive, action: action)
            Button("ยกเลิก", role: .cancel) {}
        } message: { Text("ลูกค้าเห็นร้านแต่สั่งไม่ได้ ออเดอร์ที่รับไว้แล้วยังทำต่อได้") }
    }
}

/// โหมดยุ่ง: บวกเวลารอ 1 ชม. หรือพักร้านส่งชั่วคราว แล้วกลับปกติเอง
struct BusyBar: View {
    let shop: MyShop
    let now: Int
    @Binding var open: Bool
    @EnvironmentObject private var store: ShopStore

    var body: some View {
        if shop.busy(now) {
            VStack(alignment: .leading, spacing: 10) {
                Text(["โหมดยุ่ง", extra, paused].compactMap { $0 }.joined(separator: " · ")).font(.kSubheadline.weight(.semibold)).foregroundStyle(Theme.warn)
                Button("กลับเป็นปกติ") { send(["action": "clear"]) }.buttonStyle(SecondaryButtonStyle())
            }
            .padding(14)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Theme.warnBg, in: RoundedRectangle(cornerRadius: 14))
        } else if open, shop.isOpen {
            VStack(alignment: .leading, spacing: 10) {
                HStack {
                    Text("ร้านยุ่ง").font(.kHeadline)
                    Spacer()
                    Button("ปิด") { withAnimation(Motion.move) { open = false } }.font(.kSubheadline)
                }
                Text("บวกเวลารอให้ลูกค้าเห็น 1 ชม. หรือพักร้านส่งชั่วคราว แล้วกลับปกติเอง").hint()
                HStack(spacing: 8) {
                    ForEach([10, 20], id: \.self) { m in
                        Button("+\(m) นาที") { send(["action": "extra", "minutes": m]) }.buttonStyle(SecondaryButtonStyle())
                    }
                }
                if shop.acceptDelivery {
                    HStack(spacing: 8) {
                        ForEach([15, 30], id: \.self) { m in
                            Button("พักส่ง \(m) นาที") { send(["action": "pause_delivery", "minutes": m]) }.buttonStyle(SecondaryButtonStyle())
                        }
                    }
                }
            }
            .card()
        }
    }

    private var extra: String? {
        let m = shop.extraMinutes(now)
        return m > 0 ? "ลูกค้าเห็นเวลารอ +\(m) นาที ถึง \(BKK.time(shop.busyUntil ?? now))" : nil
    }
    private var paused: String? { shop.deliveryPaused(now) ? "พักร้านส่งถึง \(BKK.time(shop.deliveryPauseUntil ?? now))" : nil }

    private func send(_ json: [String: Any?]) {
        Task {
            await store.busy(json)
            open = false
        }
    }
}

// MARK: - การ์ดออเดอร์

struct OrderCard: View {
    let order: ShopOrder
    let now: Int
    let prep: Int
    let couriers: [Courier]
    var fresh = false
    /// อยู่ข้างห้องแชทของออเดอร์นี้แล้ว: ไม่ต้องมีปุ่มแชท
    var inChat = false
    let onSheet: (OrderSheet) -> Void

    @EnvironmentObject private var store: ShopStore
    @State private var busy = false

    private var late: Bool { order.isLate(now, prep: prep) }

    var body: some View {
        let o = order
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 2) {
                    HStack(spacing: 8) {
                        Text("#\(o.code)").font(.kTitle3)
                        if let q = o.queueNo { Pill(text: "คิว \(queueLabel(q))", tone: .dark) }
                    }
                    Text("\(o.customer) · \(BKK.time(o.createdAt))").hint()
                }
                Spacer()
                Text(o.clockText(now))
                    .font(.kSubheadline.weight(.bold))
                    .foregroundStyle(late ? .white : Theme.ink)
                    .padding(.horizontal, 10).padding(.vertical, 5)
                    .background(late ? Theme.brand : Theme.fill, in: Capsule())
                    .accessibilityHint(late ? "เกินเวลาที่ตั้งไว้" : "")
            }
            FlowLayout(spacing: 6) {
                Pill(text: o.whereText, tone: o.method == "delivery" ? .brand : .gray)
                if let at = o.pickupAt { Pill(text: "นัด \(slotText(at))", tone: .warn) }
                if let p = pay { Pill(text: p.0, tone: p.1) }
            }
            if o.customerFlagged, o.status == "slip_review" {
                NoteBox(text: "ลูกค้าเคยมีปัญหาเรื่องเงิน ตรวจในแอปธนาคารให้แน่ใจ", tone: .bad)
            }
            VStack(alignment: .leading, spacing: 8) {
                ForEach(Array(o.items.enumerated()), id: \.offset) { _, i in
                    HStack(alignment: .top, spacing: 8) {
                        Text("\(i.qty)×").font(.kHeadline).foregroundStyle(Theme.brandDark).frame(minWidth: 28, alignment: .leading)
                        VStack(alignment: .leading, spacing: 1) {
                            Text(i.name).font(.kHeadline)
                            if let t = i.optionsText, !t.isEmpty { Text(t).font(.kSubheadline).foregroundStyle(Theme.muted) }
                            if let n = i.note, !n.isEmpty { Text("↳ \(n)").font(.kSubheadline.weight(.semibold)).foregroundStyle(Theme.brandDark) }
                        }
                    }
                    .accessibilityElement(children: .combine)
                }
            }
            if let d = o.dietNote, !d.isEmpty { note("ข้อมูลการกิน", d) }
            if let d = o.deliveryNote, !d.isEmpty { note("โน้ตจากลูกค้า", d) }
            if o.method == "delivery" { deliveryRow }
            Divider()
            HStack(alignment: .firstTextBaseline) {
                Text("ยอดรวม").hint()
                Spacer()
                Text(baht(o.total)).font(.kTitle3)
            }
            if let d = discounts { Text(d).hint() }
            actions
        }
        .card()
        .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).stroke(late || fresh ? Theme.brand : .clear, lineWidth: 2))
        .opacity(busy ? 0.6 : 1)
        .disabled(busy)
    }

    private func note(_ title: String, _ text: String) -> some View {
        Text("\(title): \(text)")
            .font(.kSubheadline)
            .padding(10)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Theme.fill, in: RoundedRectangle(cornerRadius: 10))
    }

    private var pay: (String, Pill.Tone)? {
        if order.payshop { return ("จ่ายที่ร้าน · เป๋าตัง", .gray) }
        if order.autoPassed { return ("สลิปผ่านอัตโนมัติ", .ok) }
        if order.status == "slip_review" { return order.slipCheck?.amountMatch == false ? ("ยอดไม่ตรง", .bad) : ("รอเช็กยอด", .warn) }
        return order.paidAt != nil ? ("ร้านยืนยันเงินเข้าแล้ว", .gray) : nil
    }

    private var discounts: String? {
        var parts: [String] = []
        if let p = order.promoDiscount, p > 0 { parts.append("โปร \(order.promoText ?? "") −\(baht(p))") }
        if let d = order.discount, d > 0 { parts.append("โค้ด \(order.discountCode ?? "") −\(baht(d))") }
        if let p = order.platformDiscount, p > 0 { parts.append("แอปออกส่วนลด โอนคืนร้านรอบ 11:00") }
        return parts.isEmpty ? nil : parts.joined(separator: " · ")
    }

    @ViewBuilder
    private var deliveryRow: some View {
        if ["preparing", "delivering"].contains(order.status), !couriers.isEmpty || order.courierId != nil {
            HStack {
                Label("คนส่ง", systemImage: "bicycle").font(.kSubheadline).foregroundStyle(Theme.muted)
                Spacer()
                Menu {
                    Button("ร้านส่งเอง") { assign(nil) }
                    ForEach(couriers) { c in
                        Button(c.name + ((c.activeJobs ?? 0) > 0 ? " · งานค้าง \(c.activeJobs ?? 0)" : "")) { assign(c.id) }
                    }
                } label: {
                    HStack(spacing: 6) {
                        Text(courierName).font(.kSubheadline.weight(.semibold))
                        Image(systemName: "chevron.up.chevron.down").font(.caption)
                    }
                    .foregroundStyle(Theme.ink)
                    .padding(.horizontal, 12).frame(minHeight: 40)
                    .background(Theme.fill, in: RoundedRectangle(cornerRadius: 10))
                }
            }
        }
        if let phone = order.phone, !phone.isEmpty, let url = URL(string: "tel:" + phone.filter { $0.isNumber || $0 == "+" }) {
            Link(destination: url) { Label("โทร \(phone)", systemImage: "phone").font(.kSubheadline.weight(.semibold)).frame(minHeight: 36) }
        }
    }

    private var courierName: String {
        guard let id = order.courierId else { return "ร้านส่งเอง" }
        return couriers.first { $0.id == id }?.name ?? order.courierName ?? "พนักงานส่ง"
    }

    private func assign(_ id: String?) {
        guard id != order.courierId else { return }
        go("assign", ["courier_id": orNull(id)])
    }

    private func go(_ action: String, _ json: [String: Any?] = [:]) {
        busy = true
        Task {
            await store.act(order, action, json)
            busy = false
        }
    }

    // MARK: ปุ่ม

    @ViewBuilder
    private var actions: some View {
        let o = order
        if o.status == "slip_review" {
            if o.payshop {
                Text("ลูกค้าแจ้งว่าจ่ายผ่านเป๋าตัง \(baht(o.total)) แล้ว เช็กยอดในแอปถุงเงินก่อนกดยืนยัน").hint()
            } else {
                slip
                if !o.autoPassed { Text("เช็กในแอปธนาคารว่าเงิน \(baht(o.total)) เข้าจริงก่อนกดยืนยัน").hint() }
            }
            Button(o.autoPassed ? "รับออเดอร์ · เริ่มทำ" : "เงินเข้าแล้ว · เริ่มทำ") { go("confirm-payment") }.buttonStyle(PrimaryButtonStyle())
            HStack(spacing: 8) {
                Button(o.payshop ? "ไม่พบเงินเข้า · ยกเลิก" : "เงินไม่เข้า · ยกเลิก") { onSheet(.notPaid(o)) }.buttonStyle(SecondaryButtonStyle(danger: true))
                chat
            }
            if !o.payshop {
                Button("ทำให้ไม่ได้ · คืนเงิน") { onSheet(.refund(o)) }
                    .font(.kSubheadline.weight(.semibold)).foregroundStyle(Theme.muted).frame(maxWidth: .infinity, minHeight: 40)
            }
        } else {
            if o.status == "preparing", o.autoPassed { slip }
            if let next = o.next { Button(next) { go("advance") }.buttonStyle(PrimaryButtonStyle()) }
            HStack(spacing: 8) {
                if o.status == "preparing", o.autoPassed {
                    Button("เงินไม่เข้า") { onSheet(.notPaid(o)) }.buttonStyle(SecondaryButtonStyle(danger: true))
                }
                if o.status == "preparing" || o.status == "ready" {
                    Button("ทำให้ไม่ได้ · คืนเงิน") { onSheet(.refund(o)) }.buttonStyle(SecondaryButtonStyle(danger: true))
                } else {
                    Spacer()
                }
                chat
            }
        }
    }

    @ViewBuilder
    private var chat: some View {
        if !inChat { chatLink }
    }

    private var chatLink: some View {
        NavigationLink(value: Route.chat(order.id)) {
            Image(systemName: "bubble.left.and.bubble.right")
                .font(.body.weight(.semibold))
                .foregroundStyle(Theme.ink)
                .frame(width: 52, height: 44)
                .background(Theme.surface, in: RoundedRectangle(cornerRadius: 12))
                .overlay(RoundedRectangle(cornerRadius: 12).stroke(Theme.line))
                .overlay(alignment: .topTrailing) {
                    if order.unread > 0 {
                        Text("\(order.unread)").font(.caption2.bold()).foregroundStyle(.white)
                            .padding(.horizontal, 6).frame(minWidth: 20, minHeight: 20).background(Theme.brand, in: Capsule()).offset(x: 6, y: -6)
                    }
                }
        }
        .buttonStyle(.plain)
        .accessibilityLabel("แชทกับลูกค้า" + (order.unread > 0 ? " ยังไม่อ่าน \(order.unread)" : ""))
    }

    private var slip: some View {
        Button { onSheet(.slip(order)) } label: {
            HStack(alignment: .top, spacing: 12) {
                AuthImage(path: "/orders/\(order.id)/slip").frame(width: 56, height: 76).clipShape(RoundedRectangle(cornerRadius: 8))
                SlipText(check: order.slipCheck)
                Spacer(minLength: 0)
                Image(systemName: "arrow.up.left.and.arrow.down.right").font(.footnote).foregroundStyle(Theme.muted)
            }
            .padding(10)
            .background(Theme.bgSoft, in: RoundedRectangle(cornerRadius: 12))
        }
        .buttonStyle(.plain)
        .accessibilityHint("แตะเพื่อดูสลิปเต็ม")
    }
}

struct SlipText: View {
    let check: SlipCheck?
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            if let a = check?.amountLine { Text(a.0).font(.kFootnote.weight(a.1 == .bad ? .bold : .medium)).foregroundStyle(color(a.1)) }
            let line = check?.checkLine ?? ("ยังไม่ได้ตรวจ", .plain)
            Text(line.0).font(.kFootnote).foregroundStyle(color(line.1))
            if check?.autoPassed == true { Text("เช็กยอดในแอปธนาคารได้ภายหลัง ถ้าไม่เข้ากดยกเลิกได้").hint() }
        }
        .multilineTextAlignment(.leading)
    }

    private func color(_ t: SlipCheck.Tone) -> Color {
        switch t {
        case .ok: return Theme.ok
        case .warn: return Theme.warn
        case .bad: return Theme.bad
        case .plain: return Theme.muted
        }
    }
}
