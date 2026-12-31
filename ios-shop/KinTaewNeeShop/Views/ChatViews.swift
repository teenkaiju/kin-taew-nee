import SwiftUI

/// แท็บแชท: ลูกค้าทุกออเดอร์ คนที่ถามก่อนสั่ง และทีมงาน · ข้อความล่าสุดอยู่บน · รอเกิน 3 นาทีขึ้นป้ายแดง
struct ChatsView: View {
    @EnvironmentObject private var store: ShopStore
    @State private var tab = "all"
    @State private var peek: SupportPeek?
    @Environment(\.paneList) private var pane

    var body: some View {
        let list = store.chatEntries
        let reply = list.filter(\.needsReply)
        let shown = tab == "reply" ? reply : list
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 8) {
                HStack(spacing: 8) {
                    if store.isOwner { RouteLink(route: .support, ring: false) { AdminChatPill(unread: store.supportUnread) }.buttonStyle(RowButtonStyle()) }
                    if pane != nil { Text("แชท").font(.b(18, .bold)).lineLimit(1).fixedSize().accessibilityAddTraits(.isHeader) }
                    Spacer(minLength: 0)
                    if pane != nil, store.isOwner {
                        RouteLink(route: .chatSettings, ring: false) { Image(systemName: "text.badge.plus").font(.system(size: 17, weight: .semibold)).foregroundStyle(Theme.ink).frame(width: 36, height: 42) }
                            .accessibilityLabel("ตั้งค่าข้อความด่วน")
                    }
                }
                Segments(
                    options: [("reply", reply.isEmpty ? "ต้องตอบ" : "ต้องตอบ · \(reply.count)"), ("all", "ทั้งหมด")],
                    value: $tab
                )
                if store.isOwner, tab != "reply" {
                    RouteLink(route: .support) {
                        row(icon: "questionmark.circle.fill", letter: "", title: "แอดมินกินแถวนี้", time: peek?.last.map { BKK.relative($0.createdAt) } ?? "", last: peek?.last?.line, empty: peek?.last?.body ?? "ถามทีมงานได้ตลอด", unread: store.supportUnread)
                    }
                    .buttonStyle(RowButtonStyle())
                }
                if store.orders == nil {
                    LoadingOrError(error: store.error) { await store.loadOrders() }
                } else if shown.isEmpty {
                    Text(tab == "reply" ? "ตอบลูกค้าครบแล้ว" : "ยังไม่มีแชทจากลูกค้า").hint().padding(.vertical, 12)
                }
                TimelineView(.periodic(from: .now, by: 30)) { ctx in
                    let now = Int(ctx.date.timeIntervalSince1970)
                    LazyVStack(spacing: 0) {
                        ForEach(shown) { e in
                            RouteLink(route: e.route) {
                                switch e {
                                case .order(let o):
                                    row(icon: nil, letter: o.customer.initial, title: "\(o.customer) · #\(o.code)", time: BKK.relative(o.lastChatAt), last: o.chatLast?.line, empty: "ยังไม่มีข้อความ", unread: o.unread, status: o.status, wait: waiting(o.awaitingReply, now))
                                case .ask(let a):
                                    row(icon: nil, letter: a.customerName.initial, title: a.customerName, time: BKK.relative(e.at), last: a.last?.line, empty: "", unread: a.unread, ask: true, wait: waiting(a.awaiting, now))
                                }
                            }
                            .buttonStyle(RowButtonStyle())
                            .modifier(DeletableChat(entry: e))
                        }
                    }
                }
                Text(store.isOwner ? "แตะค้างที่แชทเพื่อลบ · ออเดอร์จบแล้วคุยต่อได้ 24 ชม. แล้วแชทลบเอง · ถามก่อนสั่งลบเมื่อเงียบ 3 วัน · แชทแอดมินเก็บไว้" : "แตะค้างที่แชทเพื่อลบ · ออเดอร์จบแล้วคุยต่อได้ 24 ชม. แล้วแชทลบเอง · ถามก่อนสั่งลบเมื่อเงียบ 3 วัน").hint()
            }
            .padding(pane == nil ? 16 : 12)
            .frame(maxWidth: 720)
            .frame(maxWidth: .infinity)
        }
        .background(pane == nil ? Theme.bgSoft : Theme.surface)
        .navigationTitle("แชท")
        .toolbar {
            if store.isOwner {
                ToolbarItem(placement: .topBarTrailing) {
                    RouteLink(route: .chatSettings, ring: false) { Image(systemName: "text.badge.plus") }.accessibilityLabel("ตั้งค่าข้อความด่วน")
                }
            }
        }
        .refreshable { await store.loadOrders(); await loadPeek() }
        .onAppear { store.opened(.chats) }
        .onDisappear { store.closed(.chats) }
        .task { await loadPeek() }
    }

    private func loadPeek() async {
        if store.isOwner { peek = try? await APIClient.shared.get("/shop/support?peek=1") }
    }

    /// ลูกค้าทักแล้วยังไม่ตอบกี่นาที (ไม่ถึง 3 นาที = 0)
    private func waiting(_ since: Int?, _ now: Int) -> Int {
        guard let at = since, now - at >= 180 else { return 0 }
        return (now - at) / 60
    }

    private func row(icon: String?, letter: String, title: String, time: String, last: LastLine?, empty: String, unread: Int, status: String? = nil, ask: Bool = false, wait: Int = 0) -> some View {
        HStack(alignment: .top, spacing: 12) {
            Group {
                if let icon { Image(systemName: icon).font(.title3) } else { Text(letter).font(.kHeadline) }
            }
            .foregroundStyle(icon == nil ? Theme.ink : Theme.brandDark)
            .frame(width: 44, height: 44)
            .background(icon == nil ? Theme.fill : Theme.brandTint, in: Circle())
            VStack(alignment: .leading, spacing: 3) {
                HStack {
                    Text(title).font(.kSubheadline.weight(.semibold)).lineLimit(1)
                    Spacer()
                    Text(time).font(.kCaption).foregroundStyle(Theme.muted)
                }
                Group { if let last { last } else { Text(empty).lineLimit(1) } }
                    .font(.kSubheadline.weight(unread > 0 ? .semibold : .regular)).foregroundStyle(unread > 0 ? Theme.ink : Theme.muted)
                if status != nil || ask {
                    HStack(spacing: 6) {
                        if let status { Pill.order(status) } else { Pill(text: "ยังไม่สั่ง") }
                        if wait > 0 { Pill(text: "รอตอบ \(waitText(wait))", tone: .bad) }
                    }
                }
            }
            if unread > 0 {
                Text(unread > 9 ? "9+" : "\(unread)").font(.caption.bold()).foregroundStyle(.white)
                    .frame(minWidth: 22, minHeight: 22).background(Theme.brand, in: Circle())
                    .accessibilityLabel("ยังไม่อ่าน \(unread)")
            }
        }
        .foregroundStyle(Theme.ink)
        .padding(.horizontal, 8).padding(.vertical, 12)
        .background(Theme.surface)
        .overlay(alignment: .bottom) { Rectangle().fill(Theme.line).frame(height: 0.5).padding(.leading, 64) }
        .contentShape(Rectangle())
    }
}

/// หัวห้องแชทบนมือถือ: ชื่อลูกค้ากลางบน โทรได้จากมุมขวา
struct PhoneRoomBar: ViewModifier {
    let on: Bool
    let title: String
    let sub: String?
    let tel: URL?
    @Environment(\.openURL) private var openURL
    func body(content: Content) -> some View {
        if on {
            content.phonePage(title, sub: sub).toolbar {
                if let tel {
                    ToolbarItem(placement: .topBarTrailing) {
                        Button { openURL(tel) } label: { Image(systemName: "phone").font(.system(size: 16, weight: .semibold)).foregroundStyle(Theme.ink) }.accessibilityLabel("โทรหา\(title)")
                    }
                }
            }
        } else { content }
    }
}

/// ห้องแชทของออเดอร์ (ฝั่งร้าน): แผงเมนู ＋ (ChatPanel.swift) การ์ดขอเพิ่มเมนู ปุ่มขั้นถัดไปของออเดอร์ · เรียลไทม์ผ่าน WebSocket
struct ChatRoom: View {
    let orderId: String
    /// อยู่ในช่องของหน้าอื่นที่บอกออเดอร์ให้แล้ว (งานส่งบนจอกว้าง): ไม่ต้องมีหัวซ้ำ ข้อความด่วนเรียงลงมา
    var quick: [String]?

    @EnvironmentObject private var store: ShopStore
    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL
    @Environment(\.scenePhase) private var phase
    @StateObject private var live = ChatSocket()
    @ObservedObject private var box = Outbox.shared
    @State private var atEnd = true
    /// โหลดรอบแรกของการเปิดห้องครั้งนี้แล้ว
    @State private var opened = false
    @State private var data: ChatResponse?
    @State private var messages: [ChatMessage] = []
    @State private var text = ""
    @State private var error: String?
    @State private var peerTyping = false
    @State private var typingUntil = Date.distantPast
    @State private var typingSentAt = Date.distantPast
    @State private var loading = false
    @State private var again = false
    @State private var busy = false
    @State private var viewing: PhotoStart?
    @State private var allPhotos = false
    @State private var picking = false
    @State private var slipPath: SlipPath?
    @State private var camera = false
    /// แผงเมนู ＋ เปิดอยู่
    @State private var plus = false
    @State private var sheet: OrderSheet?
    @Environment(\.screen) private var screen
    @FocusState private var typing: Bool
    private var path: String { "/orders/\(orderId)/messages" }
    private var pending: [Outbox.Item] { box.pending(path) }

    struct SlipPath: Identifiable { let id: String }

    private enum Row: Identifiable {
        case day(Int), event(ChatEvent), message(ChatMessage)
        /// การ์ดออเดอร์ที่ขึ้นเองตอนลูกค้าจ่าย และเรื่องคืนเงิน (อ่านจากออเดอร์ ไม่ใช่ข้อความ)
        case placed(ChatResponse.OrderInfo), refund(ChatResponse.Refund)
        var id: String {
            switch self {
            case .day(let s): return "d\(s / 86400)-\(s)"
            case .event(let e): return "e\(e.at)\(e.text)"
            case .message(let m): return m.id
            case .placed: return "placed"
            case .refund: return "refund"
            }
        }
    }

    private static let defaults = ["รอสักครู่นะ", "อาหารพร้อมแล้ว", "ของหมด ขอเปลี่ยนได้ไหม", "ขอบคุณ"]

    private var order: ShopOrder? { store.chatOrders?.first { $0.id == orderId } }

    private var rows: [Row] {
        let events = data?.events ?? []
        var items: [(Int, Int, Row)] = events.map { ($0.at, 1, .event($0)) }
        if let o = data?.order {
            if let at = o.placedAt { items.append((at, 0, .placed(o))) }
            if let r = o.refund, let e = events.last(where: { $0.key == "cancelled" || $0.key == "rejected" }) { items.append((e.at, 2, .refund(r))) }
        }
        items += messages.map { ($0.createdAt, 3, .message($0)) }
        items.sort { ($0.0, $0.1) < ($1.0, $1.1) }
        var out: [Row] = []
        var last = ""
        for i in items {
            let d = BKK.text(i.0, "yyyyMMdd")
            if d != last { out.append(.day(i.0)) }
            last = d
            out.append(i.2)
        }
        return out
    }

    /// ห้องกว้างพอ: การ์ดออเดอร์เต็มอยู่ข้างแชท ทำต่อได้โดยไม่ต้องกลับหน้าออเดอร์
    private var sideOrder: ShopOrder? {
        guard screen.pane >= 720, store.role != .delivery, let o = order, o.active else { return nil }
        return o
    }

    var body: some View {
        HStack(spacing: 0) {
            room
            if let o = sideOrder {
                Rectangle().fill(Theme.line).frame(width: 1).ignoresSafeArea()
                TimelineView(.periodic(from: .now, by: 30)) { ctx in
                    ScrollView {
                        OrderCard(order: o, now: Int(ctx.date.timeIntervalSince1970), prep: store.shop?.prepMinutes ?? 15, couriers: store.couriers, inChat: true) { sheet = $0 }
                            .padding(14)
                    }
                }
                .frame(width: 320)
                .background(Theme.bgSoft)
            }
        }
        .background(Theme.bgSoft)
        .orderSheets($sheet)
        .outbox(path, text: $text) { await loadSoon() }
        .onAppear {
            guard !opened, let r: ChatResponse = box.recall(path) else { return }
            data = r
            messages = r.messages
        }
        .navigationTitle(order.map { "#\($0.code) · \($0.customer)" } ?? data?.order.map { "#\($0.code)" } ?? "แชท")
        .navigationBarTitleDisplayMode(.inline)
        .modifier(PhoneRoomBar(on: phone, title: order?.customer ?? data?.order.map { "#\($0.code)" } ?? "แชท", sub: phoneSub, tel: store.role == .delivery ? nil : telURL(order?.phone)))
        .toolbar(.hidden, for: .tabBar)
        .toolbar {
            if store.role != .delivery, let o = order {
                ToolbarItem(placement: .topBarTrailing) { CustomerFlag(path: "/shop/orders/\(orderId)", name: o.customer, owner: store.isOwner, chat: "/orders/\(orderId)/chat", photos: { allPhotos = true }, deleted: deleted) }
            }
            // ปิดเสียงห้องมีผลทั้งร้าน: คนส่งปิดเองไม่ได้
            if store.role != .delivery, let d = data, d.open {
                ToolbarItem(placement: .topBarTrailing) {
                    Button { mute(!d.muted) } label: { Image(systemName: d.muted ? "bell.slash" : "bell") }
                        .accessibilityLabel(d.muted ? "เปิดเสียงแจ้งเตือนแชทนี้" : "ปิดเสียงแจ้งเตือนแชทนี้")
                }
            }
        }
    }

    private func deleted() {
        messages = []
        Task { await store.loadOrders() }
        dismiss()
    }

    /// มือถือ: หัวเหลือชื่อกับเลขออเดอร์ รายการอยู่ในป้ายที่แตะดูได้ บอลลูนส้ม
    private var phone: Bool { !screen.wide }
    private var phoneSub: String? {
        guard let o = order else { return data?.order.map { Labels.method($0.method) } }
        return "#\(o.code) \(Labels.method(o.method))" + (o.unpaid ? " · \(Labels.status(o.status))" : "")
    }
    /// พนักงานส่ง: ข้อความด่วนเรียงลงมา แตะแล้วส่งเลย
    private var stacked: [String]? { quick ?? (phone && store.role == .delivery ? WideJobs.quick : nil) }

    @ViewBuilder
    private var orderChip: some View {
        if phone, quick == nil, data?.order?.placedAt == nil, let o = order {
            Button { if o.active { sheet = .detail(o.id) } } label: {
                HStack(spacing: 5) {
                    Text("#\(o.code) " + o.items.map { "\($0.name) \($0.qty)" }.joined(separator: ", ")).lineLimit(1)
                    if o.active { Image(systemName: "chevron.right").font(.system(size: 10, weight: .bold)) }
                }
                .font(.b(13, .semibold)).foregroundStyle(Theme.muted)
                .padding(.horizontal, 14).frame(minHeight: 32).background(Theme.segs, in: Capsule())
            }
            .buttonStyle(RowButtonStyle())
            .accessibilityHint(o.active ? "แตะเพื่อดูออเดอร์และทำขั้นต่อไป" : "")
        }
    }

    private var room: some View {
        ScrollViewReader { proxy in
            ScrollView {
                // VStack ธรรมดา (ข้อความไม่เกิน 200): ความสูงแน่นอน เปิดห้องแล้วอยู่ที่ข้อความล่าสุดพอดี
                VStack(spacing: 10) {
                    orderChip
                    if data == nil {
                        LoadingOrError(error: error) { await loadSoon() }
                    } else if messages.isEmpty, pending.isEmpty, (data?.events ?? []).isEmpty {
                        Text("ยังไม่มีข้อความ\nแชทนี้ลบเองหลังออเดอร์จบ 24 ชม.").hint().multilineTextAlignment(.center).padding(.top, 40)
                    }
                    let list = rows
                    let marks = receiptMarks(messages, mine: \.mine) { (data?.peerSeenAt ?? 0) > $0.createdAt }
                    let runs = PhotoRuns(list, photo: photoKey)
                    let queue = WaitingPhotos(pending)
                    let join = photosJoin(list)
                    ForEach(Array(list.enumerated()), id: \.element.id) { i, r in
                        if let n = runs.starts[i] {
                            photoLine(list, i, n, marks, i + n == list.count && join ? queue : nil)
                        } else if !runs.inside.contains(i) {
                            let joined = isJoined(list, i, marks)
                            rowView(r, marks, joined).padding(.bottom, joined ? -8 : 0)
                        }
                    }
                    if !join { SendingPhotos(waiting: queue) }
                    ForEach(Array(queue.rest.enumerated()), id: \.element.id) { i, p in pendingRow(p, next: i + 1 < queue.rest.count ? queue.rest[i + 1] : nil) }
                    if peerTyping, data?.open == true {
                        HStack {
                            Text("กำลังพิมพ์…").font(.kSubheadline).foregroundStyle(Theme.muted)
                                .padding(.horizontal, 14).padding(.vertical, 10).background(Theme.surface, in: RoundedRectangle(cornerRadius: 18))
                            Spacer()
                        }
                    }
                    ChatEnd(atEnd: $atEnd)
                }
                .padding(16)
                .frame(maxWidth: 720)
                .frame(maxWidth: .infinity)
            }
            .defaultScrollAnchor(.bottom)
            .scrollDismissesKeyboard(.interactively)
            .modifier(FollowChat(
                proxy: proxy, count: messages.count + pending.count + (peerTyping ? 1 : 0),
                newest: messages.last { !$0.mine }?.id, pending: pending.count, focused: typing, atEnd: $atEnd
            ))
            .onChange(of: typing) { _, on in if on { withAnimation(Motion.move) { plus = false } } }
            .onChange(of: plus) { _, on in if on { DispatchQueue.main.async { withAnimation(Motion.move) { proxy.scrollTo("end", anchor: .bottom) } } } }
        }
        .background(Theme.bgSoft)
        .safeAreaInset(edge: .top, spacing: 0) { header }
        .safeAreaInset(edge: .bottom, spacing: 0) { composer }
        .chatPhotos(photos, viewing: $viewing, all: $allPhotos, picking: $picking) { sendPhotos($0, $1) }
        .fullScreenCover(isPresented: $camera) { CameraPicker { img in sendPhotos([img], "") }.ignoresSafeArea() }
        .sheet(item: $slipPath) { s in
            NavigationStack {
                ScrollView { ZoomImage(path: s.id).padding(16) }
                    .background(Theme.bgSoft).navigationTitle("สลิปส่วนเพิ่ม").navigationBarTitleDisplayMode(.inline)
                    .toolbar { ToolbarItem(placement: .confirmationAction) { Button("ปิด") { slipPath = nil } } }
            }
        }
        .task { await watch() }
        .onDisappear { live.stop() }
        .onChange(of: phase) { _, p in
            if p == .active {
                live.start(orderId: orderId)
                Task { await loadSoon() }
            } else if p == .background {
                live.stop()
            }
        }
        .onChange(of: box.online) { _, on in
            guard on else { return }
            live.nudge()
            Task { await loadSoon() }
        }
    }

    // MARK: - หัวและแถวข้อความ

    private var header: some View {
        VStack(spacing: 0) {
            if quick == nil, !phone, let o = data?.order {
                HStack(spacing: 10) {
                    VStack(alignment: .leading, spacing: 4) {
                        Text("\(Labels.method(o.method)) · \(baht(o.newTotal ?? o.total))" + ((o.pickupCode ?? "").isEmpty ? "" : " · รหัส \(o.pickupCode!)")).font(.kSubheadline.weight(.semibold))
                        Pill.order(o.status)
                    }
                    Spacer()
                    if sideOrder == nil, let ord = order, let next = ord.next, store.role != .delivery {
                        Button(next) {
                            busy = true
                            Task {
                                await store.act(ord, "advance")
                                await loadSoon()
                                busy = false
                            }
                        }
                        .buttonStyle(PrimaryButtonStyle(full: false, height: 40))
                        .disabled(busy)
                    }
                }
                .padding(.horizontal, 16).padding(.vertical, 10)
            }
            if !box.online {
                Text("ไม่มีอินเทอร์เน็ต · ข้อความจะส่งเมื่อกลับมาออนไลน์").font(.kCaption).foregroundStyle(Theme.warn)
                    .frame(maxWidth: .infinity).padding(.vertical, 6).background(Theme.warnBg)
            }
            if quick == nil, !phone { Divider() }
        }
        .background(Theme.surface)
    }

    /// ข้อความถัดไปเป็นของคนเดียวกันในนาทีเดียวกัน = ไม่ต้องโชว์เวลาซ้ำ
    private func isJoined(_ list: [Row], _ i: Int, _ marks: [String: Bool]) -> Bool {
        guard case .message(let a) = list[i], a.kind != "extra_update", marks[a.id] == nil, i + 1 < list.count, case .message(let b) = list[i + 1], b.kind != "extra_update" else { return false }
        return sameGroup(a.mine, a.createdAt, b.mine, b.createdAt) && a.teamName == b.teamName
    }

    // MARK: - รูป

    private var photos: [ChatPic] { messages.filter { $0.kind == "image" }.map(pic) }
    private func pic(_ m: ChatMessage) -> ChatPic {
        ChatPic(id: m.id, path: "\(path)/\(m.id)/photo", who: m.mine ? (m.teamName ?? "คุณ") : (order?.customer ?? "ลูกค้า"), at: m.createdAt, w: m.meta?.w, h: m.meta?.h)
    }

    private func photoKey(_ r: Row) -> (who: String, at: Int)? {
        guard case .message(let m) = r, m.kind == "image" else { return nil }
        return (m.mine ? "me\(m.teamName ?? "")" : "", m.createdAt)
    }

    /// รูปที่กำลังส่งต่อท้ายแถวรูปล่าสุดของเรา
    private func photosJoin(_ list: [Row]) -> Bool {
        guard let last = list.last, case .message(let m) = last, m.mine, m.teamName == nil, m.kind == "image", let first = pending.first, box.image(first.id) != nil else { return false }
        return first.at - m.createdAt <= photoGap
    }

    /// รูปติดกันของคนเดียวกันอยู่แถวเดียว
    private func photoLine(_ list: [Row], _ i: Int, _ n: Int, _ marks: [String: Bool], _ queue: WaitingPhotos?) -> some View {
        let run: [ChatMessage] = list[i..<(i + n)].compactMap { r -> ChatMessage? in
            if case .message(let m) = r { return m }
            return nil
        }
        let last = run[run.count - 1]
        let joined = isJoined(list, i + n - 1, marks)
        return HStack(alignment: .bottom) {
            if last.mine { Spacer(minLength: 48) }
            VStack(alignment: last.mine ? .trailing : .leading, spacing: 4) {
                PhotoRow(pics: run.map(pic) + (queue?.pics ?? [])) { viewing = PhotoStart(pics: photos, first: $0.id) }
                if let queue { PhotoSendNote(items: queue.photos) } else if !joined { caption(last, marks[last.id]) }
            }
            if !last.mine { Spacer(minLength: 48) }
        }
        .padding(.bottom, joined ? -8 : 0)
    }

    private func caption(_ m: ChatMessage, _ read: Bool?) -> some View {
        HStack(spacing: 6) {
            Text([m.teamName, BKK.time(m.createdAt)].compactMap { $0 }.joined(separator: " · ")).foregroundStyle(Theme.muted)
            if let read { Receipt(read: read) }
        }
        .font(.kCaption2)
    }

    @ViewBuilder
    private func rowView(_ r: Row, _ marks: [String: Bool], _ joined: Bool) -> some View {
        switch r {
        case .day(let s):
            Text(BKK.isToday(s) ? "วันนี้" : BKK.day(s)).font(.kCaption).foregroundStyle(Theme.muted)
                .padding(.horizontal, 12).padding(.vertical, 4).background(Theme.fill, in: Capsule())
        case .placed(let o):
            HStack {
                let mine = store.role != .delivery && data?.courier != true
                if o.status == "slip_review", mine {
                    PlacedCard(o: o) { if let ord = order { sheet = .slip(ord) } }
                } else if phone, quick == nil, let ord = order, ord.active {
                    // แตะการ์ดเพื่อดูออเดอร์และทำขั้นต่อไป
                    Button { sheet = .detail(ord.id) } label: { PlacedCard(o: o) }.buttonStyle(RowButtonStyle()).accessibilityHint("ดูออเดอร์และทำขั้นต่อไป")
                } else {
                    PlacedCard(o: o)
                }
                Spacer(minLength: 48)
            }
        case .refund(let r):
            HStack { RefundCard(refund: r); Spacer(minLength: 48) }
        case .event(let e):
            Text("\(BKK.time(e.at)) · \(e.text)").font(.kCaption).foregroundStyle(Theme.muted).multilineTextAlignment(.center)
        case .message(let m):
            if m.kind == "extra_update" {
                Text(m.body).font(.kCaption).foregroundStyle(Theme.muted).multilineTextAlignment(.center)
            } else {
                HStack(alignment: .bottom) {
                    if m.mine { Spacer(minLength: 48) }
                    VStack(alignment: m.mine ? .trailing : .leading, spacing: 4) {
                        bubble(m)
                        if !joined { caption(m, marks[m.id]) }
                    }
                    if !m.mine { Spacer(minLength: 48) }
                }
            }
        }
    }

    @ViewBuilder
    private func bubble(_ m: ChatMessage) -> some View {
        switch m.kind ?? "text" {
        case "order":
            let st = m.meta?.status ?? ""
            ChatCard(title: "ออเดอร์ #\(m.meta?.code ?? "")", status: (Labels.status(st), CardTone.status(st))) {
                CardLines(items: (m.meta?.items ?? []).map { .init(name: $0.name, qty: $0.qty) })
                CardAmount(label: "รวม", value: m.meta?.total ?? 0)
                if let c = m.meta?.pickupCode, !c.isEmpty { CardCode(code: c) }
            }
        case "pickup":
            ChatCard(title: "จุดรับของ") {
                if let n = m.meta?.note, !n.isEmpty { Text(n) }
                if let lat = m.meta?.lat, let lng = m.meta?.lng, let url = URL(string: "https://www.google.com/maps?q=\(lat),\(lng)") {
                    Button("เปิดแผนที่") { openURL(url) }.buttonStyle(CardButtonStyle())
                }
            }
        case "arrived":
            ChatCard(title: "ลูกค้าถึงร้านแล้ว") {
                if let c = m.meta?.pickupCode, !c.isEmpty { CardCode(code: c) }
            }
        case "extra":
            if let ex = data?.extras?.first(where: { $0.id == m.meta?.extraId }) { extraCard(ex) } else { textBubble(m.body, mine: m.mine) }
        case "problem": problemCard(m)
        case "swap": swapCard(m.meta)
        default:
            textBubble(m.body, mine: m.mine)
                .contextMenu { Button("คัดลอก", systemImage: "doc.on.doc") { UIPasteboard.general.string = m.body } }
        }
    }

    @ViewBuilder
    private func textBubble(_ body: String, mine: Bool) -> some View {
        if phone {
            // หางบอลลูน = มุมล่างฝั่งคนพูด
            let shape = UnevenRoundedRectangle(topLeadingRadius: 20, bottomLeadingRadius: mine ? 20 : 6, bottomTrailingRadius: mine ? 6 : 20, topTrailingRadius: 20, style: .continuous)
            Text(richText(body)).font(.b(16)).tint(mine ? .white : Theme.ink).padding(.horizontal, 14).padding(.vertical, 9).foregroundStyle(mine ? .white : Theme.ink).background(mine ? Theme.brand : Theme.surface, in: shape)
        } else { wideBubble(body, mine: mine) }
    }

    private func wideBubble(_ body: String, mine: Bool) -> some View {
        Text(richText(body))
            .font(.kBody)
            .tint(mine ? .white : Theme.ink)
            .padding(.horizontal, 14).padding(.vertical, 10)
            .foregroundStyle(mine ? .white : Theme.ink)
            .background(mine ? Theme.shop : Theme.surface, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).stroke(mine ? Color.clear : Theme.line))
    }

    @ViewBuilder
    private func problemCard(_ m: ChatMessage) -> some View {
        let lines = m.body.split(separator: "\n", maxSplits: 1).map(String.init)
        let state = m.meta?.status ?? "open"
        if state == "closed" {
            DoneCard(title: "จบเรื่องที่แจ้งแล้ว")
        } else {
            // ไม่ตอบทันแอดมินจะเข้ามา จึงต้องบอกเวลา
            let label = ["escalated", "following"].contains(state) ? "แอดมินช่วยดูอยู่" : m.meta?.replied == true ? "ร้านตอบแล้ว" : "ตอบใน 24 ชม."
            ChatCard(title: m.meta?.title ?? (lines.first ?? "").replacingOccurrences(of: "แจ้งปัญหา: ", with: ""), status: (label, Theme.warn)) {
                let note = m.meta?.note ?? (lines.count > 1 ? lines[1] : "")
                if !note.isEmpty { Text(note) }
            }
        }
    }

    @ViewBuilder
    private func swapCard(_ m: ChatMessage.Meta?) -> some View {
        let answer = m?.status ?? ""
        if answer == "accepted" {
            DoneCard(title: "เปลี่ยนเป็น\(m?.to ?? "")แล้ว")
        } else if answer == "rejected" {
            DoneCard(title: "ลูกค้าขอไม่เปลี่ยนเมนู", ok: false)
        } else if !ShopChatPanel.swapOk.contains(data?.order?.status ?? "") {
            DoneCard(title: "หมดเวลาตอบเมนูแทน", ok: false)
        } else {
            ChatCard(title: "เสนอเมนูแทน", status: ("รอลูกค้าตอบ", Theme.warn)) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(m?.from ?? "").strikethrough().foregroundStyle(Theme.muted).accessibilityLabel("เดิม \(m?.from ?? "")")
                    Text("\(m?.to ?? "") ×\(m?.qty ?? 1)")
                }
            }
        }
    }

    /// ลูกค้าขอเพิ่มเมนู: ร้านรับ/ไม่รับ แล้วลูกค้าจ่ายส่วนเพิ่ม ร้านเช็กเงินแล้วยืนยัน
    @ViewBuilder
    private func extraCard(_ ex: OrderExtra) -> some View {
        if ex.status == "paid" {
            DoneCard(title: "ได้รับเงินส่วนเพิ่มแล้ว \(baht(ex.amount))")
        } else if ex.status == "rejected" {
            DoneCard(title: "ไม่รับคำขอเพิ่มเมนู", ok: false)
        } else if ex.status == "cancelled" || ex.ended == true {
            DoneCard(title: "ยกเลิกคำขอเพิ่มเมนูแล้ว", ok: false)
        } else {
            ChatCard(title: "ลูกค้าขอเพิ่มเมนู", status: counting(ex) ? ("หน้าร้านกำลังเช็ก", Theme.warn) : ex.status == "accepted" ? ("รอลูกค้าจ่าย", Theme.warn) : nil) {
                CardLines(items: ex.items.enumerated().map { i, l in
                    .init(name: l.name, qty: l.qty, note: i == ex.items.count - 1 ? ex.note : nil)
                })
                CardAmount(label: "ส่วนเพิ่ม", value: ex.amount)
                if ex.status == "pending" {
                    HStack(spacing: 8) {
                        Button("ไม่รับ") { extra("\(ex.id)/answer", ["accept": false]) }.buttonStyle(CardButtonStyle())
                        Button("รับคำขอ") { extra("\(ex.id)/answer", ["accept": true]) }.buttonStyle(CardButtonStyle(main: true))
                    }
                    .disabled(busy)
                } else if ex.status == "paid_review", !counting(ex) {
                    Button("ดูสลิป") { slipPath = SlipPath(id: "/orders/\(orderId)/extras/\(ex.id)/slip") }
                        .fontWeight(.semibold).foregroundStyle(Theme.brand).frame(minHeight: 44).padding(.vertical, -8)
                    HStack(spacing: 8) {
                        Button("ไม่พบเงินเข้า") { extra("\(ex.id)/confirm", ["ok": false]) }.buttonStyle(CardButtonStyle())
                        Button("ได้รับเงินแล้ว") { extra("\(ex.id)/confirm", ["ok": true]) }.buttonStyle(CardButtonStyle(main: true))
                    }
                    .disabled(busy)
                }
            }
        }
    }

    /// คนส่งไม่เห็นสลิปและยืนยันเงินไม่ได้: เห็นแค่ว่าหน้าร้านกำลังเช็ก
    private func counting(_ ex: OrderExtra) -> Bool { ex.status == "paid_review" && (data?.courier == true || store.role == .delivery) }

    private func pendingRow(_ p: Outbox.Item, next: Outbox.Item?) -> some View {
        HStack {
            Spacer(minLength: 48)
            VStack(alignment: .trailing, spacing: 4) {
                Group {
                    if let img = box.image(p.id) {
                        PhotoRow(pics: [ChatPic(p, image: img)]) { _ in }
                    } else {
                        textBubble(p.body, mine: true)
                    }
                }
                .opacity(p.state == .sent || p.state == .failed ? 1 : 0.6)
                PendingNote(item: p, next: next) { text = $0 }
            }
        }
    }

    // MARK: - ช่องพิมพ์

    @ViewBuilder
    private var composer: some View {
        if let d = data {
            VStack(spacing: 8) {
                if let error { Text(error).font(.kFootnote).foregroundStyle(Theme.bad).padding(.horizontal, 16) }
                if d.open {
                    if let at = d.deletesAt { Text("ออเดอร์จบแล้ว คุยต่อได้อีก \(max(1, (at - nowSec + 3599) / 3600)) ชม. แล้วแชทนี้ลบเอง").hint().multilineTextAlignment(.center).padding(.horizontal, 16) }
                    if plus {
                        ShopChatPanel(
                            orderId: orderId, status: d.order?.status ?? "", quick: d.quick ?? Self.defaults, place: d.shop, busy: busy,
                            onPhoto: { picking = true }, onCamera: { camera = true }, onText: { send($0) }, onSpot: spot, onSwap: swap
                        )
                    } else if let quick = stacked {
                        VStack(alignment: .leading, spacing: 8) {
                            Text("แตะเพื่อส่งเลย").font(.b(13, .semibold)).foregroundStyle(Theme.muted)
                            ForEach(quick, id: \.self) { q in Button(q) { send(q) }.buttonStyle(OutlineButtonStyle(height: 46)) }
                        }
                        .padding(.horizontal, 12)
                    }
                    HStack(alignment: .bottom, spacing: 8) {
                        Button {
                            typing = false
                            withAnimation(Motion.move) { plus.toggle() }
                        } label: {
                            Image(systemName: "plus").font(.headline).rotationEffect(.degrees(plus ? 45 : 0)).frame(width: 46, height: 46)
                                .foregroundStyle(plus ? Theme.onInk : Theme.ink).background(plus ? Theme.ink : Theme.fill, in: Circle())
                        }
                        .buttonStyle(RowButtonStyle())
                        .accessibilityLabel(plus ? "ปิดเมนู" : "เปิดเมนู")
                        TextField("พิมพ์ข้อความถึงลูกค้า", text: $text, axis: .vertical)
                            .font(.kBody).lineLimit(1...4)
                            .padding(.horizontal, 14).padding(.vertical, 11)
                            .background(Theme.fill, in: RoundedRectangle(cornerRadius: 22))
                            .focused($typing)
                            .onChange(of: text) { _, v in
                                if v.count > 500 { text = String(v.prefix(500)) }
                                pingTyping(v)
                            }
                        Button {
                            let body = text
                            text = ""
                            send(body)
                        } label: {
                            Image(systemName: "arrow.up").font(.headline).foregroundStyle(.white).frame(width: 46, height: 46)
                                .background(text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? Theme.muted.opacity(0.5) : Theme.brand, in: Circle())
                        }
                        .disabled(text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                        .accessibilityLabel("ส่งข้อความ")
                    }
                    .padding(.horizontal, 12)
                } else {
                    Text(d.closesNote ?? "ส่งข้อความในแชทนี้ไม่ได้").hint().multilineTextAlignment(.center).padding(.horizontal, 16)
                }
            }
            .padding(.vertical, 10)
            .frame(maxWidth: .infinity)
            .background(.bar)
        }
    }

    // MARK: - ข้อมูล

    private func watch() async {
        live.onSignal = { s in
            switch s {
            case .typing:
                typingUntil = Date().addingTimeInterval(6)
                peerTyping = true
                Task {
                    try? await Task.sleep(nanoseconds: 6_100_000_000)
                    if Date() >= typingUntil { peerTyping = false }
                }
            case .changed:
                typingUntil = .distantPast
                peerTyping = false
                Task { await loadSoon() }
            case .seen:
                Task { await loadSoon() }
            }
        }
        live.start(orderId: orderId)
        if store.orders == nil { await store.loadOrders() }
        // สายเรียลไทม์ต่ออยู่: ดึงสำรองทุก 20 วินาที · ไม่มีสาย: ทุก 3 วินาที
        var last = Date.distantPast
        while !Task.isCancelled {
            if !live.connected || Date().timeIntervalSince(last) >= 20 {
                await loadSoon()
                last = Date()
            }
            try? await Task.sleep(nanoseconds: 3_000_000_000)
        }
    }

    /// หลายสัญญาณติดกัน = โหลดรอบเดียว
    private func loadSoon() async {
        if loading {
            again = true
            return
        }
        loading = true
        repeat {
            again = false
            await load()
        } while again
        loading = false
    }

    private func load() async {
        do {
            // open=1 เฉพาะรอบแรก: เปิดห้องแล้ว แจ้งเตือนของห้องนี้ถือว่าอ่าน
            let r: ChatResponse = try await APIClient.shared.get(path + (opened ? "" : "?open=1"))
            opened = true
            data = r
            if messages != r.messages { messages = r.messages }
            box.remember(path, r)
            box.settle(path, r.messages.map(\.id))
            peerTyping = r.peerTyping || Date() < typingUntil
            if pending.isEmpty { error = nil }
            store.markRead(orderId)
        } catch {
            if box.online, let m = userMessage(error) { self.error = m }
        }
    }

    /// เข้าคิวส่ง: ขึ้นในห้องทันที เน็ตหลุดหรือออกจากห้องก็ส่งให้เอง (Store/Outbox.swift) · ส่งจากแผงเมนู = พับแผง
    private func send(_ body: String) { sendPhotos([], body) }

    /// รูปไปก่อน แล้วตามด้วยข้อความ
    private func sendPhotos(_ images: [UIImage], _ body: String) {
        error = nil
        withAnimation(Motion.move) { plus = false }
        for image in images { box.send(path, "รูปภาพ", image: image) }
        if !body.isEmpty { box.send(path, body) }
        Haptic.tap()
    }

    private func spot(_ note: String, _ pin: Bool) {
        var json: [String: Any?] = ["kind": "pickup", "note": note]
        if pin, let lat = data?.shop?.lat, let lng = data?.shop?.lng {
            json["lat"] = lat
            json["lng"] = lng
        }
        card("/orders/\(orderId)/messages", json)
    }

    private func swap(_ line: String, _ item: String) { card("/orders/\(orderId)/swaps", ["line_id": line, "menu_item_id": item]) }

    private func card(_ path: String, _ json: [String: Any?]) {
        guard !busy else { return }
        busy = true
        Task {
            do {
                try await APIClient.shared.run("POST", path, json)
                Haptic.success()
                withAnimation(Motion.move) { plus = false }
            } catch { Toast.show(error) }
            await loadSoon()
            busy = false
        }
    }

    private func pingTyping(_ v: String) {
        guard !v.trimmingCharacters(in: .whitespaces).isEmpty, Date().timeIntervalSince(typingSentAt) > 3 else { return }
        typingSentAt = Date()
        if !live.sendTyping() { Task { try? await APIClient.shared.run("POST", "/orders/\(orderId)/typing") } }
    }

    private func extra(_ path: String, _ json: [String: Any?]) {
        busy = true
        Task {
            do {
                try await APIClient.shared.run("POST", "/orders/\(orderId)/extras/\(path)", json)
                Haptic.success()
            } catch { Toast.show(error) }
            await loadSoon()
            busy = false
        }
    }

    private func mute(_ on: Bool) {
        Task {
            do {
                try await APIClient.shared.run("POST", "/orders/\(orderId)/chat/mute", ["muted": on])
                await loadSoon()
            } catch { Toast.show(error) }
        }
    }
}

/// ข้อความด่วน (สูงสุด 8) + ตอบอัตโนมัติเมื่อร้านปิด — เจ้าของร้านเท่านั้น
struct ChatSettingsPage: View {
    @StateObject private var settings = Loader<ChatSettings>("/shop/chat-settings")
    @Environment(\.dismiss) private var dismiss
    @State private var quick: [String] = []
    @State private var draft = ""
    @State private var auto = false
    @State private var reply = "ร้านปิดแล้ว จะตอบพรุ่งนี้ 10:00 นะคะ"
    @State private var ready = false
    @State private var busy = false
    @State private var error: String?

    private var max: Int { settings.data?.max ?? 8 }

    var body: some View {
        Page(title: "ข้อความด่วน", form: true) {
            if !ready {
                LoadingOrError(error: settings.error) { await load() }
            } else {
                Text("ข้อความที่กดส่งได้ทันทีในห้องแชท เรียงตามที่จัดไว้ สูงสุด \(max) ข้อความ").hint()
                VStack(spacing: 0) {
                    ForEach(Array(quick.enumerated()), id: \.element) { i, q in
                        HStack(spacing: 4) {
                            Text(q).font(.kBody).frame(maxWidth: .infinity, alignment: .leading)
                            iconButton("arrow.up", "เลื่อนขึ้น: \(q)", i == 0) { quick.swapAt(i, i - 1) }
                            iconButton("arrow.down", "เลื่อนลง: \(q)", i == quick.count - 1) { quick.swapAt(i, i + 1) }
                            iconButton("xmark", "ลบ: \(q)", quick.count <= 1) { quick.remove(at: i) }
                        }
                        if i < quick.count - 1 { Divider() }
                    }
                }
                .card()
                HStack(alignment: .bottom, spacing: 8) {
                    Field(label: "เพิ่มข้อความใหม่", text: $draft, placeholder: quick.count >= max ? "ครบ \(max) ข้อความแล้ว" : "")
                    Button("เพิ่ม") {
                        let v = String(draft.trimmingCharacters(in: .whitespaces).prefix(60))
                        if !v.isEmpty, !quick.contains(v) { quick.append(v) }
                        draft = ""
                    }
                    .buttonStyle(SecondaryButtonStyle(full: false))
                    .disabled(quick.count >= max || draft.trimmingCharacters(in: .whitespaces).isEmpty)
                }
                if let d = settings.data?.defaults { Button("ใช้ชุดเริ่มต้น") { quick = d }.font(.kSubheadline) }
                VStack(alignment: .leading, spacing: 12) {
                    SwitchRow(title: "ตอบอัตโนมัติเมื่อร้านปิด", sub: "ลูกค้าทักตอนร้านปิด ระบบตอบให้ ชั่วโมงละครั้งต่อออเดอร์", on: $auto)
                    if auto { Field(label: "ข้อความตอบอัตโนมัติ", text: $reply, multiline: true) }
                }
                .card()
                ErrorBanner(message: error)
                Button(busy ? "กำลังบันทึก…" : "บันทึก") { save() }
                    .buttonStyle(PrimaryButtonStyle())
                    .disabled(busy || quick.isEmpty || (auto && reply.trimmingCharacters(in: .whitespaces).isEmpty))
            }
        }
        .task { await load() }
    }

    private func iconButton(_ icon: String, _ label: String, _ disabled: Bool, _ action: @escaping () -> Void) -> some View {
        Button { withAnimation(Motion.move, action) } label: { Image(systemName: icon).frame(width: 38, height: 44) }
            .disabled(disabled).foregroundStyle(disabled ? Theme.line : Theme.muted).accessibilityLabel(label)
    }

    private func load() async {
        guard !ready else { return }
        await settings.load()
        guard let d = settings.data else { return }
        quick = d.quick
        auto = d.autoReply != nil
        if let r = d.autoReply { reply = r }
        ready = true
    }

    private func save() {
        busy = true
        Task {
            do {
                try await APIClient.shared.run("PUT", "/shop/chat-settings", ["quick": quick, "auto_reply": orNull(auto ? String(reply.prefix(200)) : nil)])
                Toast.show("บันทึกการตั้งค่าแชทแล้ว")
                dismiss()
            } catch { self.error = userMessage(error) }
            busy = false
        }
    }
}

/// ซัพพอร์ต: คุยกับทีมงาน · อนุญาตให้ช่วยตั้งค่า 1 ชม. · ดูทุกการแก้ของทีมงาน
struct SupportPage: View {
    @EnvironmentObject private var store: ShopStore
    @StateObject private var support = Loader<SupportResponse>("/shop/support")
    @State private var text = ""
    @State private var busy = false
    /// เรื่องที่เลือกในเมนูช่วยเหลือ (ส่งไปกับข้อความแรก = หัวข้อเคส)
    @State private var topic: String?
    @State private var plus = false
    @State private var peerTyping = false
    @State private var camera = false
    @ObservedObject private var box = Outbox.shared
    @State private var atEnd = true
    @FocusState private var typing: Bool
    private static let path = "/shop/support/messages"
    private var pending: [Outbox.Item] { box.pending(Self.path) }
    @State private var form: AdminForm?
    @State private var viewing: PhotoStart?
    @State private var allPhotos = false
    @State private var picking = false
    /// ยังไม่มีเคสเปิดอยู่: ต้องเลือกเรื่องก่อนถึงพิมพ์ได้
    private var asking: Bool { support.data?.help != nil && topic == nil }

    private static let can = ["เมนู ตัวเลือก วัตถุดิบ", "รูป", "เวลาเปิด-ปิด", "ค่าส่ง แผนที่"]
    private static let cannot = ["พร้อมเพย์ สลิป ยอดเงิน", "Token", "ออเดอร์ของลูกค้า"]
    private static let areas = ["menu": "เมนู", "options": "ตัวเลือก", "photo": "รูป", "hours": "เวลาเปิด", "delivery": "ค่าส่ง", "ingredients": "วัตถุดิบ", "info": "ข้อมูลร้าน"]

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    if let d = support.data {
                        grant(d)
                        access
                        if let edits = d.edits, !edits.isEmpty {
                            Section2(title: "บันทึกการแก้ไขโดยแอดมิน") {
                                ForEach(edits) { e in
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text("\(Self.areas[e.area] ?? e.area): \(e.summary)").font(.kSubheadline)
                                        Text("\(BKK.dayTime(e.createdAt)) · \(e.adminName ?? "ทีมงาน")").hint()
                                    }
                                }
                            }
                        }
                        if d.messages.isEmpty, pending.isEmpty, !asking { Text("ยังไม่มีข้อความ ทักทีมงานได้เลย").hint().frame(maxWidth: .infinity) }
                        if let k = d.case, k.open { Text("เคส #\(k.no) · \(k.title)").hint().frame(maxWidth: .infinity) }
                        let marks = receiptMarks(d.messages.filter { $0.sender != "system" }, mine: \.mine) { (d.peerSeenAt ?? 0) >= $0.createdAt }
                        let runs = PhotoRuns(d.messages) { m in m.kind == "image" ? (who: m.mine ? "me" : m.authorName ?? "", at: m.createdAt) : nil }
                        ForEach(Array(d.messages.enumerated()), id: \.element.id) { i, m in
                            if let n = runs.starts[i] {
                                let run = d.messages[i..<(i + n)]
                                message(run[run.endIndex - 1], marks[run[run.endIndex - 1].id], photos: run.map(pic))
                            } else if !runs.inside.contains(i) {
                                message(m, marks[m.id])
                            }
                        }
                        let queue = WaitingPhotos(pending)
                        SendingPhotos(waiting: queue)
                        ForEach(Array(queue.rest.enumerated()), id: \.element.id) { i, p in pendingRow(p, next: i + 1 < queue.rest.count ? queue.rest[i + 1] : nil) }
                        if peerTyping, !asking { TypingBubble(name: "แอดมิน") }
                        if let k = d.case, !k.open, !d.messages.isEmpty { ClosedChatRow(deletesAt: k.deletesAt, busy: busy) { clearChat() } }
                        if let k = d.case, !k.open { RateCaseCard(info: k, send: { rate(k.no, $0, $1) }, busy: busy).id(k.no) }
                        if asking, let help = d.help { HelpMenuView(topics: help) { topic = $0 } }
                    } else {
                        LoadingOrError(error: support.error) { await support.load() }
                    }
                    ChatEnd(atEnd: $atEnd)
                }
                .padding(16)
                .frame(maxWidth: 720)
                .frame(maxWidth: .infinity)
            }
            .defaultScrollAnchor(.bottom)
            .scrollDismissesKeyboard(.interactively)
            .modifier(FollowChat(
                proxy: proxy, count: (support.data?.messages.count ?? 0) + pending.count + (peerTyping ? 1 : 0),
                newest: support.data?.messages.last { !$0.mine && $0.sender != "system" }?.id, pending: pending.count, focused: typing, atEnd: $atEnd
            ))
        }
        .background(Theme.bgSoft)
        .safeAreaInset(edge: .bottom, spacing: 0) { if support.data != nil, !asking { composer } }
        .fullScreenCover(isPresented: $camera) { CameraPicker { img in sendPhotos([img], "") }.ignoresSafeArea() }
        .chatPhotos(photos, viewing: $viewing, all: $allPhotos, picking: $picking) { sendPhotos($0, $1) }
        .toolbar {
            if !photos.isEmpty {
                ToolbarItem(placement: .topBarTrailing) { Button { allPhotos = true } label: { Image(systemName: "photo.on.rectangle") }.accessibilityLabel("รูปในแชท") }
            }
        }
        .sheet(item: $form) { f in AdminFormSheet(form: f) { json in post(json) } }
        .onChange(of: support.data?.case) { _, k in if k?.open == true { topic = nil } }
        .navigationTitle("แอดมินกินแถวนี้")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar(.hidden, for: .tabBar)
        .liveRoom("/shop/support/ws", peerTyping: $peerTyping, draft: text) {
            await refresh()
        }
        .outbox(Self.path, text: $text) { await refresh() }
    }

    private var composer: some View {
        VStack(spacing: 8) {
            if let error = support.error { Text(error).font(.kFootnote).foregroundStyle(Theme.bad) }
            if plus {
                AdminPanel(busy: busy, onPhoto: { picking = true }, onCamera: { camera = true }, onForm: { form = $0 })
            }
            HStack(alignment: .bottom, spacing: 8) {
                Button { withAnimation(Motion.move) { plus.toggle() } } label: {
                    Image(systemName: "plus").font(.headline).rotationEffect(.degrees(plus ? 45 : 0)).frame(width: 46, height: 46)
                        .foregroundStyle(plus ? Theme.onInk : Theme.ink).background(plus ? Theme.ink : Theme.fill, in: Circle())
                }
                .buttonStyle(RowButtonStyle())
                .accessibilityLabel(plus ? "ปิดเมนู" : "เปิดเมนู")
                TextField("ข้อความถึงทีมงาน", text: $text, axis: .vertical).font(.kBody).lineLimit(1...4)
                    .padding(.horizontal, 14).padding(.vertical, 11).background(Theme.fill, in: RoundedRectangle(cornerRadius: 22))
                    .focused($typing)
                    .onChange(of: text) { _, v in if v.count > 1000 { text = String(v.prefix(1000)) } }
                Button("ส่ง") { send() }.buttonStyle(PrimaryButtonStyle(full: false, height: 46)).disabled(text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
            }
        }
        .padding(12)
        .background(.bar)
    }

    private var access: some View {
        DisclosureGroup("ทีมงานช่วยตั้งค่าร้านได้แค่ไหน") {
            VStack(alignment: .leading, spacing: 6) {
                Text("ครั้งละ 1 ชั่วโมง ยกเลิกได้ทุกเมื่อ ทุกการแก้ถูกบันทึกไว้ในหน้านี้ ทีมงานจะส่งคำขอมาในแชท คุณกดอนุญาตเองเท่านั้น").hint()
                scope
            }
            .padding(.top, 8)
        }
        .font(.kSubheadline.weight(.semibold))
        .tint(Theme.ink)
        .card()
    }

    private var scope: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text("แก้ได้: " + Self.can.joined(separator: ", "))
            Text("ไม่เห็น: " + Self.cannot.joined(separator: ", "))
        }
        .font(.kSubheadline).fixedSize(horizontal: false, vertical: true)
    }

    @ViewBuilder
    private func grant(_ d: SupportResponse) -> some View {
        if let g = d.grant, g.status == "granted", (g.expiresAt ?? 0) > nowSec {
            VStack(alignment: .leading, spacing: 10) {
                Text("แอดมินกำลังช่วยตั้งค่าร้าน").font(.kHeadline)
                if let e = g.expiresAt { Text("เหลือเวลา \(Swift.max(0, (e - (d.now ?? nowSec) + 59) / 60)) นาที · หมดแล้วสิทธิ์ปิดเอง (ถึง \(BKK.time(e)))").font(.kSubheadline) }
                Button("ยกเลิกสิทธิ์ตอนนี้") { act("/shop/support/grants/revoke") }.buttonStyle(SecondaryButtonStyle(danger: true)).disabled(busy)
            }
            .foregroundStyle(Theme.warn)
            .padding(14)
            .background(Theme.warnBg, in: RoundedRectangle(cornerRadius: 16))
        } else if let g = d.grant, g.status == "requested", !d.messages.contains(where: { $0.meta?.grant == g.id }) {
            // คำขอที่ส่งก่อนมีการ์ดในแชทยังต้องตอบได้
            Section2(title: "คำขอเข้าช่วยตั้งค่าร้าน", note: "ทีมกินแถวนี้ขอสิทธิ์แก้การตั้งค่าร้านของคุณ 1 ชั่วโมง") {
                scope
                HStack(spacing: 8) {
                    Button("อนุญาต 1 ชั่วโมง") { act("/shop/support/grants/\(g.id)/accept") }.buttonStyle(PrimaryButtonStyle(height: 44))
                    Button("ไม่อนุญาต") { act("/shop/support/grants/\(g.id)/decline") }.buttonStyle(SecondaryButtonStyle())
                }
                .disabled(busy)
            }
        }
    }

    /// แอดมินขอสิทธิ์ช่วยตั้งค่า: ร้านกดตอบในการ์ดได้เลย (คู่กับ GrantCard ใน SupportPage.tsx)
    @ViewBuilder
    private func grantCard(_ g: SupportMessage.Meta) -> some View {
        let edits = g.edits ?? []
        if let done = g.grantResult, g.status != "granted", edits.isEmpty {
            DoneCard(title: done, ok: false)
        } else {
            ChatCard(title: "คำขอเข้าช่วยตั้งค่าร้าน") {
                Text(g.grantResult ?? "ใช้ได้ 1 ชั่วโมงหลังอนุญาต").foregroundStyle(Theme.muted)
                if g.grantResult == nil {
                    scope
                    HStack(spacing: 8) {
                        Button("ไม่อนุญาต") { act("/shop/support/grants/\(g.grant ?? "")/decline") }.buttonStyle(CardButtonStyle())
                        Button("อนุญาต") { act("/shop/support/grants/\(g.grant ?? "")/accept") }.buttonStyle(CardButtonStyle(main: true))
                    }
                    .disabled(busy)
                } else {
                    Text(edits.isEmpty ? "ยังไม่ได้แก้อะไร" : "แก้ไปแล้ว \(edits.count) จุด").fontWeight(.semibold)
                    ForEach(Array(edits.enumerated()), id: \.offset) { _, e in
                        HStack(alignment: .firstTextBaseline, spacing: 10) {
                            Text(BKK.time(e.at)).foregroundStyle(Theme.muted).monospacedDigit()
                            Text(e.summary).fixedSize(horizontal: false, vertical: true)
                        }
                    }
                }
            }
        }
    }

    @ViewBuilder
    private func message(_ m: SupportMessage, _ read: Bool?, photos run: [ChatPic] = []) -> some View {
        if m.kind == "grant", let g = m.meta {
            HStack {
                VStack(alignment: .leading, spacing: 3) {
                    grantCard(g)
                    Text(BKK.relative(m.createdAt)).foregroundStyle(Theme.muted).font(.kCaption2)
                }
                .frame(maxWidth: 340, alignment: .leading)
                Spacer(minLength: 24)
            }
        } else if m.sender == "system" {
            Text("\(m.body) · \(BKK.time(m.createdAt))").hint().multilineTextAlignment(.center).frame(maxWidth: .infinity)
        } else {
            HStack {
                if m.mine { Spacer(minLength: 48) }
                VStack(alignment: m.mine ? .trailing : .leading, spacing: 3) {
                    if !m.mine, let n = m.authorName { Text(n).font(.kCaption.weight(.semibold)) }
                    if !run.isEmpty {
                        PhotoRow(pics: run) { viewing = PhotoStart(pics: photos, first: $0.id) }
                    } else if let meta = m.meta { SupportCard(kind: m.kind ?? "", meta: meta) } else { Text(richText(m.body)).font(.kBody).tint(m.mine ? .white : Theme.ink)
                        .padding(.horizontal, 14).padding(.vertical, 10)
                        .foregroundStyle(m.mine ? .white : Theme.ink)
                        .background(m.mine ? Theme.shop : Theme.surface, in: RoundedRectangle(cornerRadius: 18))
                        .textSelection(.enabled)
                    }
                    HStack(spacing: 6) {
                        Text(BKK.relative(m.createdAt)).foregroundStyle(Theme.muted)
                        if let read { Receipt(read: read) }
                    }
                    .font(.kCaption2)
                }
                if !m.mine { Spacer(minLength: 48) }
            }
        }
    }

    private func act(_ path: String) {
        busy = true
        Task {
            await support.run { try await APIClient.shared.run("POST", path) }
            busy = false
        }
    }

    private func send() {
        box.send(Self.path, text, topic: topic)
        text = ""
        Haptic.tap()
    }

    private func refresh() async {
        await support.load()
        guard let d = support.data else { return }
        box.settle(Self.path, d.messages.map(\.id))
        store.supportSeen()
    }

    private func pendingRow(_ p: Outbox.Item, next: Outbox.Item?) -> some View {
        HStack {
            Spacer(minLength: 48)
            VStack(alignment: .trailing, spacing: 3) {
                Group {
                    if let img = box.image(p.id) {
                        PhotoRow(pics: [ChatPic(p, image: img)]) { _ in }
                    } else {
                        Text(p.body).font(.kBody).padding(.horizontal, 14).padding(.vertical, 10).foregroundStyle(.white)
                            .background(Theme.shop, in: RoundedRectangle(cornerRadius: 18))
                    }
                }
                .opacity(p.state == .sent || p.state == .failed ? 1 : 0.6)
                PendingNote(item: p, next: next) { text = $0 }
            }
        }
    }

    /// ข้อความหรือการ์ดจากแผงเมนู
    private func post(_ json: [String: Any?], done: @escaping () -> Void = {}) {
        busy = true
        Task {
            var j = json
            if j["topic"] == nil { j["topic"] = topic }
            if await support.run({ try await APIClient.shared.run("POST", "/shop/support/messages", j) }) {
                plus = false
                done()
            } else { Toast.show(support.error ?? "ส่งไม่สำเร็จ") }
            busy = false
        }
    }

    private var photos: [ChatPic] { (support.data?.messages ?? []).filter { $0.kind == "image" }.map(pic) }
    private func pic(_ m: SupportMessage) -> ChatPic {
        ChatPic(id: m.id, path: "/shop/support/photos/\(m.id)", who: m.mine ? "คุณ" : "แอดมิน", at: m.createdAt, w: m.meta?.w, h: m.meta?.h)
    }

    /// รูปไปก่อน แล้วตามด้วยข้อความ
    private func sendPhotos(_ images: [UIImage], _ body: String) {
        withAnimation(Motion.move) { plus = false }
        for image in images { box.send(Self.path, "รูปภาพ", topic: topic, image: image) }
        if !body.isEmpty { box.send(Self.path, body, topic: topic) }
    }

    private func clearChat() {
        busy = true
        Task {
            if !(await support.run({ try await APIClient.shared.run("DELETE", "/shop/support/chat") })) { Toast.show(support.error ?? "ลบแชทไม่สำเร็จ") }
            busy = false
        }
    }

    private func rate(_ no: Int, _ stars: Int, _ note: String) {
        busy = true
        Task {
            if !(await support.run({ try await APIClient.shared.run("POST", "/shop/support/cases/\(no)/rate", ["stars": stars, "note": note]) })) { Toast.show(support.error ?? "ส่งคะแนนไม่สำเร็จ") }
            busy = false
        }
    }
}
