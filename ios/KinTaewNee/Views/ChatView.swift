import CoreImage.CIFilterBuiltins
import CoreLocation
import Network
import Photos
import PhotosUI
import SwiftUI

/// แชทกับร้านในออเดอร์ (ตามแคนวาส): หัวการ์ดออเดอร์ · ข้อความด่วน · แผง + (ส่งออเดอร์ ขอเพิ่มเมนู ถึงร้านแล้ว จุดรับของ)
/// · การ์ดขอเพิ่มเมนู + จ่ายส่วนเพิ่มผ่าน QR พร้อมเพย์ของร้าน · เมนู ⋯ (รูปและออเดอร์ในแชท แจ้ง บล็อก)
/// · ส่งรูปจากคลังรูปหรือกล้อง: ย่อเป็น WebP 1280px ในเครื่องก่อนส่ง (ImageEncoder) รูปลบพร้อมแชท 24 ชม. หลังออเดอร์จบ
struct ChatView: View {
    let orderId: String
    let shopId: String
    let shopName: String
    /// เปิดจากหน้าออเดอร์อยู่แล้ว: ปุ่ม "ดูออเดอร์" แค่ปิดแชท
    var fromOrder = false
    /// อยู่ในช่องขวาของหน้าสองช่อง (จอกว้าง): ไม่มีปุ่มปิด
    var beside = false
    /// มือถือ: เลื่อนเข้ามาจากหน้าก่อน (มีลูกศรกลับ) ไม่ใช่แผ่นลอย
    var pushed = false
    /// ฝังในหน้าออเดอร์บนจอกว้าง: หัวของตัวเอง (มีปุ่มโทรถ้าร้านให้เบอร์) และรายการอาหารเหนือช่องพิมพ์
    var order: OrderDetail?

    @Environment(\.dismiss) private var dismiss
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var blocked = false
    @State private var reporting: ChatMessage?
    @State private var reportAll = false
    @State private var confirmBlock = false
    @State private var confirmDelete = false
    @State private var messages: [ChatMessage] = []
    @State private var extras: [OrderExtra] = []
    @State private var info: ChatResponse.OrderInfo?
    @State private var open = true
    @State private var note: String?
    @State private var text = ""
    @State private var error: String?
    @State private var showAttach = false
    @State private var sheet: ChatSheet?
    @State private var sending = false
    @State private var swapping = false
    @State private var sentCount = 0
    /// ร้านยืนยันรับเงินส่วนเพิ่ม (สั่นแบบสำเร็จ เฉพาะตอนเปลี่ยนขณะเปิดแชท)
    @State private var paidCount: Int?
    @State private var paidPing = 0
    @State private var showPhotoPicker = false
    @State private var photoItem: PhotosPickerItem?
    @State private var showCamera = false
    @State private var sendingPhoto = false
    @State private var photoPing = 0
    @State private var viewing: ChatMessage?
    @State private var peerSeen = 0
    @State private var peerTyping = false
    @State private var muted = false
    @State private var events: [ChatEvent] = []
    @State private var deletesAt: Int?
    /// ข้อความที่ยังไม่ถึงร้าน (กำลังส่ง · เน็ตหลุด = รอส่งเอง · ส่งไม่สำเร็จ = แตะส่งใหม่)
    @State private var failed: [FailedText] = []
    @State private var typingSentAt = Date.distantPast
    @StateObject private var net = NetWatch()
    /// สายเรียลไทม์: อีกฝั่งส่ง/อ่าน/พิมพ์ → รู้ทันที
    @StateObject private var live = ChatSocket()
    @Environment(\.scenePhase) private var scenePhase
    @State private var typingUntil = Date.distantPast
    @State private var loading = false
    @State private var loadAgain = false
    @FocusState private var typing: Bool

    struct FailedText: Identifiable, Hashable {
        let id = UUID()
        let body: String
        let at: Int
        var waiting: Bool
        var sending = false
    }

    /// ข้อความ + บรรทัดสถานะ เรียงตามเวลา
    private enum Item: Identifiable {
        case msg(ChatMessage)
        case event(ChatEvent)
        var id: String {
            switch self {
            case .msg(let m): m.id
            case .event(let e): "e\(e.at)\(e.text)"
            }
        }
        var at: Int {
            switch self {
            case .msg(let m): m.createdAt
            case .event(let e): e.at
            }
        }
    }

    private var items: [Item] {
        let all = events.map(Item.event) + messages.map(Item.msg)
        return all.enumerated().sorted { a, b in
            a.element.at != b.element.at ? a.element.at < b.element.at : a.offset < b.offset
        }.map(\.element)
    }

    /// ข้อความด่วนตามวิธีรับ (ชุดเดียวกับ ChatPanel.tsx) · ร้านส่ง: ลูกค้ารออยู่ที่ห้อง ไม่ได้มาหน้าร้าน
    private var quickReplies: [String] {
        switch info?.method {
        case "delivery": ["ลงไปรับแล้ว", "วางหน้าห้องได้เลย", "รอแป๊บนึง", "ขอบคุณ", "ขอช้อนส้อม"]
        case "dinein": ["ขอน้ำเปล่า", "ขอช้อนส้อม", "ขอไม่ใส่ผัก", "ขอบคุณ"]
        default: ["ถึงหน้าร้านแล้ว", "ขอบคุณ", "อีก 5 นาทีถึง", "ขอไม่ใส่ผัก", "ขอช้อนส้อม"]
        }
    }

    /// เบอร์ร้าน (แชทไม่ส่งมา ดึงจากออเดอร์ครั้งเดียว)
    @State private var phone: URL?

    var body: some View {
        if let order {
            VStack(spacing: 0) {
                HStack(spacing: 8) {
                    Text("แชทกับร้าน").font(.b(17, .bold)).foregroundStyle(Theme.ink).accessibilityAddTraits(.isHeader)
                    Spacer()
                    options.font(.system(size: 17, weight: .semibold)).foregroundStyle(Theme.ink).frame(width: 44, height: 44)
                    if let url = order.shop.phoneURL {
                        Link(destination: url) { Image(systemName: "phone").round(44, fill: Theme.fill) }.accessibilityLabel("โทรหาร้าน")
                    }
                }
                .padding(.horizontal, 16).padding(.vertical, 12)
                Divider()
                room
            }
        } else if pushed {
            room.toolbarRole(.editor)
        } else {
            NavigationStack { room }
        }
    }

    private var options: some View {
        Menu {
            Button("รูปและออเดอร์ในแชทนี้", systemImage: "photo.on.rectangle") { sheet = .media }
            if open {
                Button(muted ? "เปิดเสียงแจ้งเตือนแชทนี้" : "ปิดเสียงแจ้งเตือนแชทนี้", systemImage: muted ? "bell" : "bell.slash") {
                    Task { await setMuted(!muted) }
                }
            }
            Button("แจ้งข้อความไม่เหมาะสม", systemImage: "exclamationmark.bubble") { reportAll = true }
            Button("ลบแชท", systemImage: "trash", role: .destructive) { confirmDelete = true }
            if blocked {
                Button("เลิกบล็อกร้านนี้", systemImage: "hand.raised.slash") { Task { await setBlocked(false) } }
            } else {
                Button("บล็อกร้านนี้", systemImage: "hand.raised", role: .destructive) { confirmBlock = true }
            }
        } label: {
            Image(systemName: pushed ? "ellipsis" : "ellipsis.circle").foregroundStyle(pushed || order != nil ? Theme.ink : Theme.brand)
        }
        .accessibilityLabel("ตัวเลือกแชท")
    }

    private var room: some View {
        ScrollViewReader { proxy in
            ScrollView {
                LazyVStack(spacing: 10) {
                    if let info, order == nil { if pushed { orderPill(info) } else { orderHeader(info) } }
                    if blocked {
                        NoteBox(text: "คุณบล็อกร้านนี้แล้ว ร้านส่งข้อความหาคุณไม่ได้ และข้อความเดิมจากร้านถูกซ่อน", tone: .info)
                    }
                    if !net.online {
                        NoteBox(text: "ไม่มีอินเทอร์เน็ต · ข้อความจะส่งเมื่อกลับมาออนไลน์", tone: .info)
                    }
                    if messages.isEmpty && events.isEmpty {
                        Text("ยังไม่มีข้อความ · แชทนี้ลบเองหลังออเดอร์จบ 24 ชม.")
                            .font(.kFootnote).foregroundStyle(Theme.muted).padding(.top, 24)
                    }
                    let list = items
                    let marks = receiptMarks(messages, mine: \.mine) { peerSeen > $0.createdAt }
                    ForEach(Array(list.enumerated()), id: \.element.id) { i, it in
                        if i == 0 || !sameDay(list[i - 1].at, it.at) { dayDivider(it.at) }
                        switch it {
                        case .event(let e):
                            Text("\(clock(e.at)) · \(e.text)")
                                .font(.kCaption).foregroundStyle(Theme.muted)
                                .multilineTextAlignment(.center)
                                .frame(maxWidth: .infinity)
                        case .msg(let m):
                            let joined = isJoined(list, i, marks)
                            row(m, mark: marks[m.id], joined: joined)
                                .padding(.bottom, joined ? -8 : 0)
                                .id(m.id)
                                .transition(reduceMotion ? .opacity : .scale(scale: 0.92, anchor: m.mine ? .bottomTrailing : .bottomLeading).combined(with: .opacity))
                        }
                    }
                    ForEach(failed) { f in failedRow(f).id(f.id) }
                    if open && peerTyping {
                        HStack {
                            Text("กำลังพิมพ์…")
                                .font(.kBody).foregroundStyle(Theme.muted)
                                .padding(.horizontal, 14).padding(.vertical, 10)
                                .background(Theme.surface, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                                .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).stroke(Theme.line))
                                .accessibilityLabel("\(shopName) กำลังพิมพ์")
                            Spacer(minLength: 48)
                        }
                    }
                    if sendingPhoto {
                        HStack(spacing: 8) {
                            ProgressView()
                            Text("กำลังส่งรูป…").font(.kFootnote).foregroundStyle(Theme.muted)
                        }
                        .frame(maxWidth: .infinity, alignment: .trailing)
                    }
                    if let note { Text(note).font(.kFootnote).foregroundStyle(Theme.muted) }
                }
                .padding()
                .frame(maxWidth: 820)
                .frame(maxWidth: .infinity)
                .animation(reduceMotion ? nil : .spring(duration: 0.28), value: messages.count)
            }
            .scrollDismissesKeyboard(.interactively)
            .onChange(of: failed.count) { _, _ in
                if let last = failed.last { withAnimation { proxy.scrollTo(last.id, anchor: .bottom) } }
            }
            .onChange(of: messages.count) { _, _ in
                if let last = messages.last { withAnimation { proxy.scrollTo(last.id, anchor: .bottom) } }
            }
        }
        .background(order == nil ? Theme.bgSoft : Theme.surface)
        .safeAreaInset(edge: .bottom, spacing: 0) {
            VStack(spacing: 0) {
                if let order {
                    Divider()
                    OrderLines(detail: order).padding(.horizontal, 16).padding(.vertical, 12).background(Theme.surface)
                }
                composer
            }
        }
        .toolbar {
            if !beside && !pushed { ToolbarItem(placement: .cancellationAction) { Button("ปิด") { dismiss() } } }
            ToolbarItem(placement: .principal) {
                VStack(spacing: 0) {
                    Text(shopName).font(.kHeadline).lineLimit(1)
                    if let info, !pushed {
                        Text("ออเดอร์ #\(info.code) · \(Labels.status(info.status))").font(.kCaption).foregroundStyle(Theme.muted)
                    }
                }
            }
            ToolbarItemGroup(placement: .topBarTrailing) {
                if pushed, let phone {
                    Link(destination: phone) { Image(systemName: "phone").foregroundStyle(Theme.ink) }.accessibilityLabel("โทรหาร้าน")
                }
                options
            }
        }
        .navigationBarTitleDisplayMode(.inline)
        .modifier(DeleteChat(asking: $confirmDelete, path: "/orders/\(orderId)/chat", name: shopName) {
            messages = []
            events = []
            if !beside, order == nil { dismiss() }
        })
        .confirm("บล็อก\(shopName)?", isPresented: $confirmBlock) {
            Button("บล็อกร้านนี้", role: .destructive) { Task { await setBlocked(true) } }
        } message: {
            Text("ร้านจะส่งข้อความหาคุณไม่ได้ ข้อความเดิมจากร้านจะถูกซ่อน และร้านจะไม่แสดงในหน้าแรกกับการสุ่ม ออเดอร์นี้ยังดูได้ตามปกติ เลิกบล็อกได้ที่ บัญชี")
        }
        .sheet(item: $reporting) { m in
            ReportChatView(orderId: orderId, messageId: m.id, quoted: m.body, onBlock: blocked ? nil : { Task { await setBlocked(true) } })
        }
        .sheet(isPresented: $reportAll) {
            ReportChatView(orderId: orderId, messageId: nil, quoted: nil, onBlock: blocked ? nil : { Task { await setBlocked(true) } })
        }
        .sheet(item: $sheet) { s in sheetView(s) }
        .photosPicker(isPresented: $showPhotoPicker, selection: $photoItem, matching: .images)
        .onChange(of: photoItem) { _, item in
            guard let item else { return }
            Task { await sendPicked(item) }
        }
        .fullScreenCover(isPresented: $showCamera) {
            CameraPicker { image in Task { await sendPhoto(image) } }
                .ignoresSafeArea()
        }
        .fullScreenCover(item: $viewing) { m in
            PhotoViewer(orderId: orderId, messageId: m.id)
        }
        .sensoryFeedback(.success, trigger: photoPing)
        .sensoryFeedback(.impact(weight: .light), trigger: sentCount)
        .sensoryFeedback(.success, trigger: paidPing)
        .sensoryFeedback(.error, trigger: error) { _, new in new != nil }
        .sensoryFeedback(.warning, trigger: blocked) { _, now in now }
        .task {
            live.onSignal = { ev in
                switch ev {
                case .typing:
                    typingUntil = Date().addingTimeInterval(6)
                    peerTyping = true
                    Task {
                        try? await Task.sleep(nanoseconds: 6_100_000_000)
                        if Date() >= typingUntil { peerTyping = false }
                    }
                case .changed:
                    typingUntil = .distantPast
                    Task { await loadSoon() }
                case .seen:
                    Task { await loadSoon() }
                }
            }
            live.start(orderId: orderId)
            // สายต่ออยู่: ดึงสำรองทุก 20 วินาที · ไม่มีสาย: ทุก 2.5 วินาทีเหมือนเดิม
            var last = Date.distantPast
            while !Task.isCancelled {
                if !live.connected || Date().timeIntervalSince(last) >= 20 {
                    await loadSoon()
                    last = Date()
                }
                try? await Task.sleep(nanoseconds: 2_500_000_000)
            }
        }
        .task {
            guard pushed, let d = try? await APIClient.shared.get("/orders/\(orderId)", as: OrderDetail.self), let p = d.shop.phone, !p.isEmpty else { return }
            phone = URL(string: "tel:\(p.filter { $0.isNumber || $0 == "+" })")
        }
        .onDisappear { live.stop() }
        .onChange(of: scenePhase) { _, phase in
            if phase == .active {
                live.start(orderId: orderId)
                Task { await loadSoon() }
            } else if phase == .background {
                live.stop()
            }
        }
        .onChange(of: net.online) { _, on in
            if on { Task { await flushWaiting() } }
        }
    }

    // MARK: - หัวการ์ดออเดอร์

    /// มือถือ: ป้ายเล็กกลางจอ แตะแล้วไปหน้าออเดอร์
    @ViewBuilder private func orderPill(_ o: ChatResponse.OrderInfo) -> some View {
        let text = Text("ออเดอร์ #\(o.code) \(OrderWords.title(o.status, method: o.method))")
            .font(.noto(13, .footnote, .semibold)).foregroundStyle(Theme.muted)
            .padding(.horizontal, 12).frame(minHeight: 28)
            .background(Color(light: 0xEAEAED, dark: 0x1C1C1E), in: Capsule())
            .frame(minHeight: 40).contentShape(Rectangle())
        Group {
            if fromOrder { Button { dismiss() } label: { text } } else { NavigationLink(value: Route.order(orderId)) { text } }
        }
        .buttonStyle(.plain)
        .accessibilityHint("ดูออเดอร์")
    }

    private func orderHeader(_ o: ChatResponse.OrderInfo) -> some View {
        HStack(spacing: 12) {
            Image(systemName: "bag.fill")
                .foregroundStyle(Theme.brand)
                .frame(width: 40, height: 40)
                .background(Theme.brandTint, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
            VStack(alignment: .leading, spacing: 2) {
                Text("ออเดอร์ #\(o.code)").font(.kSubheadline.weight(.semibold))
                Text("\(Labels.method(o.method)) · \(baht(o.newTotal))").font(.kCaption).foregroundStyle(Theme.muted)
            }
            Spacer(minLength: 8)
            ChatStatusPill(status: o.status)
            if fromOrder {
                Button("ดูออเดอร์") { dismiss() }.font(.kSubheadline.weight(.semibold)).foregroundStyle(Theme.ink)
            } else {
                NavigationLink("ดูออเดอร์") { OrderView(orderId: orderId) }
                    .font(.kSubheadline.weight(.semibold)).foregroundStyle(Theme.ink)
            }
        }
        .padding(12)
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.radius, style: .continuous))
    }

    // MARK: - ข้อความ

    @ViewBuilder
    private func row(_ m: ChatMessage, mark: Bool?, joined: Bool) -> some View {
        switch m.kind ?? "text" {
        case "extra_update":
            Text(m.body)
                .font(.kCaption).foregroundStyle(Theme.muted)
                .padding(.horizontal, 12).padding(.vertical, 6)
                .background(Theme.fill, in: Capsule())
                .frame(maxWidth: .infinity)
        default:
            HStack(alignment: .bottom) {
                if m.mine { Spacer(minLength: 48) }
                VStack(alignment: m.mine ? .trailing : .leading, spacing: 4) {
                    bubble(m)
                    if !joined {
                        HStack(spacing: 6) {
                            Text((m.mine || (pushed && m.by?.role != "courier") ? "" : "\(m.who) · ") + clock(m.createdAt)).foregroundStyle(Theme.muted)
                            if let mark { Receipt(read: mark) }
                        }
                        .font(.kCaption)
                    }
                }
                if !m.mine { Spacer(minLength: 48) }
            }
            .contextMenu {
                if !m.mine { Button("แจ้งข้อความนี้", systemImage: "exclamationmark.bubble") { reporting = m } }
                if m.kind == "image" {
                    Button("ดูรูปเต็ม", systemImage: "arrow.up.left.and.arrow.down.right") { viewing = m }
                } else {
                    Button("คัดลอก", systemImage: "doc.on.doc") { UIPasteboard.general.string = m.body }
                }
            }
        }
    }

    /// ข้อความถัดไปเป็นของคนเดียวกันในนาทีเดียวกัน = ไม่ต้องโชว์เวลาซ้ำ
    private func isJoined(_ list: [Item], _ i: Int, _ marks: [String: Bool]) -> Bool {
        guard case .msg(let a) = list[i], a.kind != "extra_update", marks[a.id] == nil, i + 1 < list.count, case .msg(let b) = list[i + 1], b.kind != "extra_update" else { return false }
        return sameGroup(a.mine, a.createdAt, b.mine, b.createdAt) && a.who == b.who
    }

    @ViewBuilder
    private func bubble(_ m: ChatMessage) -> some View {
        switch m.kind ?? "text" {
        case "image":
            Button { viewing = m } label: { ChatPhotoBubble(orderId: orderId, messageId: m.id) }
                .buttonStyle(.plain)
                .accessibilityLabel(m.mine ? "รูปที่คุณส่ง" : "รูปจาก\(shopName)")
                .accessibilityHint("แตะเพื่อดูรูปเต็ม")
        case "order": OrderCardBubble(meta: m.meta)
        case "arrived": ArrivedCardBubble(meta: m.meta)
        case "pickup": PickupCardBubble(meta: m.meta)
        case "problem": ProblemCardBubble(message: m)
        case "swap": SwapCardBubble(meta: m.meta, orderStatus: info?.status ?? "", busy: swapping) { yes in Task { await answerSwap(m.id, yes) } }
        case "extra":
            if let ex = extras.first(where: { $0.id == m.meta?.extraId }) {
                ExtraCardBubble(extra: ex, code: info?.code ?? "", newTotal: info?.newTotal, mine: m.mine) { action in
                    switch action {
                    case .pay: sheet = .payExtra(ex)
                    case .cancel: Task { await cancelExtra(ex) }
                    }
                }
            } else {
                textBubble(m)
            }
        default: textBubble(m)
        }
    }

    /// ข้อความเราสีเข้ม มุมล่างขวาแหลม · ของร้านพื้นขาวมีเส้นขอบ มุมล่างซ้ายแหลม (ตามแคนวาส)
    private func textBubble(_ m: ChatMessage) -> some View {
        let shape = UnevenRoundedRectangle(
            topLeadingRadius: 18, bottomLeadingRadius: m.mine ? 18 : 4, bottomTrailingRadius: m.mine ? 4 : 18, topTrailingRadius: 18, style: .continuous
        )
        return Text(m.body)
            .font(.kBody)
            .padding(.horizontal, 14).padding(.vertical, 10)
            .foregroundStyle(m.mine ? mineInk : Theme.ink)
            .background(m.mine ? mineBack : Theme.surface, in: shape)
            .overlay(shape.stroke(m.mine || pushed ? Color.clear : Theme.line))
            .frame(maxWidth: 520, alignment: m.mine ? .trailing : .leading)
            .fixedSize(horizontal: false, vertical: true)
    }

    /// มือถือ: ข้อความเราสีส้ม · จอกว้าง: สีเข้มตามแบบแท็บเล็ต
    private var mineBack: Color { pushed ? Theme.brand : Theme.ink }
    private var mineInk: Color { pushed ? .white : Theme.onInk }

    private func sameDay(_ a: Int, _ b: Int) -> Bool {
        Calendar.current.isDate(Date(timeIntervalSince1970: TimeInterval(a)), inSameDayAs: Date(timeIntervalSince1970: TimeInterval(b)))
    }

    /// ป้ายวันคั่นข้อความ: วันนี้ · เมื่อวาน · วันที่
    private func dayDivider(_ sec: Int) -> some View {
        let d = Date(timeIntervalSince1970: TimeInterval(sec))
        let cal = Calendar.current
        let label: String
        if cal.isDateInToday(d) {
            label = "วันนี้"
        } else if cal.isDateInYesterday(d) {
            label = "เมื่อวาน"
        } else {
            let f = DateFormatter()
            f.locale = Locale(identifier: "th_TH")
            f.dateFormat = "d MMM"
            label = f.string(from: d)
        }
        return Text(label)
            .font(.kCaption).foregroundStyle(Theme.muted)
            .padding(.horizontal, 12).padding(.vertical, 4)
            .background(Theme.fill, in: Capsule())
            .frame(maxWidth: .infinity)
            .padding(.vertical, 4)
    }

    private func clock(_ sec: Int) -> String {
        let f = DateFormatter()
        f.locale = Locale(identifier: "th_TH")
        f.dateFormat = "HH:mm"
        return f.string(from: Date(timeIntervalSince1970: TimeInterval(sec)))
    }

    // MARK: - ช่องพิมพ์ + แผง +

    @ViewBuilder
    private var composer: some View {
        if !open && info != nil {
            closedBar
        } else {
            openComposer
        }
    }

    /// แชทปิดแล้ว (ออเดอร์จบเกิน 24 ชม.): รีวิวร้าน · ติดต่อทีมงาน
    private var closedBar: some View {
        VStack(spacing: 10) {
            Text(closedText).font(.kFootnote).foregroundStyle(Theme.muted).multilineTextAlignment(.center)
            HStack(spacing: 10) {
                if info?.status == "completed" {
                    NavigationLink { OrderView(orderId: orderId) } label: {
                        Text("รีวิวร้าน").font(.kSubheadline.weight(.semibold)).frame(maxWidth: .infinity, minHeight: 44)
                    }
                    .foregroundStyle(.white)
                    .background(Theme.brand, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                }
                NavigationLink { TeamChatView(about: info?.code) } label: {
                    Text("มีปัญหา? ติดต่อทีมงาน").font(.kSubheadline.weight(.semibold)).frame(maxWidth: .infinity, minHeight: 44)
                }
                .foregroundStyle(Theme.ink)
                .background(Theme.surface, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).stroke(Theme.line))
            }
        }
        .padding()
        .background(.bar)
    }

    private var closedText: String {
        note ?? "ส่งข้อความในแชทนี้ไม่ได้"
    }

    /// ออเดอร์จบแล้ว: คุยต่อได้อีกกี่ชั่วโมง
    private var leftText: String? {
        guard open, let d = deletesAt else { return nil }
        return "ออเดอร์จบแล้ว คุยต่อได้อีก \(max(1, Int(ceil((Double(d) - Date().timeIntervalSince1970) / 3600)))) ชม. แล้วแชทนี้ลบเอง"
    }

    private var openComposer: some View {
        VStack(spacing: 8) {
            ErrorBanner(message: error)
            if let leftText { Text(leftText).font(.kFootnote).foregroundStyle(Theme.muted).multilineTextAlignment(.center) }
            if open && !blocked && deletesAt == nil {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(quickReplies, id: \.self) { q in
                            Button(q) { Task { await sendText(q) } }
                                .font(.kSubheadline)
                                .padding(.horizontal, 16).frame(height: 40)
                                .foregroundStyle(Theme.ink)
                                .background(Theme.surface, in: Capsule())
                                .overlay(Capsule().stroke(Theme.line))
                        }
                    }
                    .padding(.horizontal)
                }
            }
            HStack(spacing: 10) {
                Button {
                    typing = false
                    withAnimation(reduceMotion ? nil : .spring(duration: 0.3)) { showAttach.toggle() }
                } label: {
                    Image(systemName: "plus")
                        .font(.title3.weight(.semibold))
                        .rotationEffect(.degrees(showAttach ? 45 : 0))
                        .frame(width: 48, height: 48)
                        .foregroundStyle(showAttach ? Theme.onInk : Theme.ink)
                        .background(showAttach ? Theme.ink : Theme.fill, in: Circle())
                }
                .disabled(!open)
                .sensoryFeedback(.impact(weight: .light), trigger: showAttach)
                .accessibilityLabel(showAttach ? "ปิดแผงส่งของ" : "ส่งรูป ออเดอร์ และอื่นๆ")
                TextField(open ? "พิมพ์ข้อความถึงร้าน" : "แชทปิดแล้ว", text: $text, axis: .vertical)
                    .font(.kBody)
                    .lineLimit(1...4)
                    .padding(.horizontal, 16).padding(.vertical, 13)
                    .background(Theme.fill, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
                    .focused($typing)
                    .disabled(!open)
                    .onChange(of: typing) { _, on in if on { withAnimation { showAttach = false } } }
                    .onChange(of: text) { _, v in pingTyping(v) }
                Button {
                    let body = text.trimmingCharacters(in: .whitespacesAndNewlines)
                    text = ""
                    Task { await sendText(body) }
                } label: {
                    Image(systemName: "arrow.up")
                        .font(.headline)
                        .frame(width: 48, height: 48)
                        .foregroundStyle(.white)
                        .background(canSend ? Theme.brand : Theme.muted.opacity(0.5), in: Circle())
                }
                .disabled(!canSend)
                .accessibilityLabel("ส่ง")
            }
            .padding(.horizontal)
            if showAttach { attachPanel.transition(.move(edge: .bottom).combined(with: .opacity)) }
        }
        .padding(.vertical, 8)
        .background(.bar)
    }

    private var canSend: Bool { open && !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }

    private var attachPanel: some View {
        let isDelivery = info?.method == "delivery"
        return VStack(alignment: .leading, spacing: 10) {
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 10), count: 3), spacing: 12) {
                AttachTile(title: "รูปภาพ", icon: "photo") { showPhotoPicker = true }
                    .disabled(sendingPhoto)
                AttachTile(title: "ถ่ายรูป", icon: "camera") {
                    if UIImagePickerController.isSourceTypeAvailable(.camera) {
                        showCamera = true
                    } else {
                        error = "เครื่องนี้ใช้กล้องไม่ได้ เลือกรูปจากคลังรูปแทน"
                    }
                }
                .disabled(sendingPhoto)
                AttachTile(title: "ส่งออเดอร์", icon: "bag") { sheet = .pickOrder }
                AttachTile(title: "ขอเพิ่มเมนู", icon: "plus.circle") { sheet = .addMenu }
                AttachTile(title: "ถึงร้านแล้ว", icon: "figure.walk.arrival") { Task { await send(["kind": "arrived"]) } }
                    .disabled(info?.method != "pickup" || deletesAt != nil)
                AttachTile(title: "ส่งจุดรับของ", icon: "mappin.and.ellipse") { sheet = .pickupPoint }
                    .disabled(!isDelivery || deletesAt != nil)
            }
            Text("ส่งจุดรับของใช้ได้เฉพาะออเดอร์ที่ร้านส่ง · ขอเพิ่มเมนูได้หลังจ่ายเงิน")
                .font(.kCaption).foregroundStyle(Theme.muted)
        }
        .padding(.horizontal)
        .padding(.top, 4)
    }

    // MARK: - แผ่นล่าง

    enum ChatSheet: Identifiable {
        case pickOrder, addMenu, pickupPoint, media, payExtra(OrderExtra)
        var id: String {
            switch self {
            case .pickOrder: "order"
            case .addMenu: "menu"
            case .pickupPoint: "pickup"
            case .media: "media"
            case .payExtra(let e): "pay-\(e.id)"
            }
        }
    }

    @ViewBuilder
    private func sheetView(_ s: ChatSheet) -> some View {
        switch s {
        case .pickOrder:
            OrderPickerSheet(orderId: orderId) { picked in
                Task { await send(["kind": "order", "order_id": picked]) }
            }
        case .addMenu:
            AddMenuSheet(orderId: orderId, shopId: shopId) { Task { await load() } }
        case .pickupPoint:
            PickupPointSheet { note, coord in
                Task { await send(["kind": "pickup", "note": note, "lat": coord?.latitude, "lng": coord?.longitude]) }
            }
        case .media:
            ChatMediaSheet(
                orderId: orderId,
                photos: messages.filter { $0.kind == "image" },
                messages: messages.filter { ["order", "arrived", "pickup", "extra", "swap"].contains($0.kind ?? "") }
            )
        case .payExtra(let ex):
            PayExtraSheet(orderId: orderId, extra: ex) { Task { await load() } }
        }
    }

    // MARK: - เครือข่าย

    /// หลายสัญญาณติดกัน = โหลดรอบเดียว (กำลังโหลดอยู่ = โหลดซ้ำอีกรอบหลังเสร็จ)
    private func loadSoon() async {
        if loading {
            loadAgain = true
            return
        }
        loading = true
        repeat {
            loadAgain = false
            await load()
        } while loadAgain
        loading = false
    }

    private func load() async {
        guard let r = try? await APIClient.shared.get("/orders/\(orderId)/messages" + (info == nil ? "?open=1" : ""), as: ChatResponse.self) else { return }
        // ร้านตอบระหว่างเปิดห้องอยู่ = เสียงแชท (ครั้งแรกที่โหลดและแชทที่ปิดเสียงไว้ ไม่ดัง)
        if info != nil, r.muted != true, let peer = r.messages.last(where: { !$0.mine }), !messages.contains(where: { $0.id == peer.id }) {
            Sounds.shared.play(.chat)
        }
        if r.messages != messages { messages = r.messages }
        extras = r.extras ?? []
        let paid = extras.filter { $0.status == "paid" }.count
        if let p = paidCount, paid > p { paidPing += 1 }
        paidCount = paid
        info = r.order
        open = r.open
        note = r.closesNote
        blocked = r.blocked ?? blocked
        peerSeen = r.peerSeenAt ?? 0
        peerTyping = (r.peerTyping ?? false) || Date() < typingUntil
        muted = r.muted ?? false
        events = r.events ?? []
        deletesAt = r.deletesAt
    }

    /// ส่งข้อความพิมพ์/ข้อความด่วน · ไม่สำเร็จ = เก็บไว้ให้แตะส่งใหม่ (เน็ตหลุด = รอส่งเองเมื่อกลับมาออนไลน์)
    private func sendText(_ body: String) async {
        let body = body.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !body.isEmpty else { return }
        if !net.online {
            failed.append(FailedText(body: body, at: Int(Date().timeIntervalSince1970), waiting: true))
            return
        }
        // ขึ้นในแชททันที (จาง ๆ "กำลังส่ง…") ไม่ต้องรอเซิร์ฟเวอร์
        let item = FailedText(body: body, at: Int(Date().timeIntervalSince1970), waiting: false, sending: true)
        failed.append(item)
        let ok = await send(["body": body])
        if ok {
            failed.removeAll { $0.id == item.id }
        } else if let i = failed.firstIndex(where: { $0.id == item.id }) {
            failed[i].sending = false
            failed[i].waiting = !net.online
            if !net.online { error = nil }
        }
    }

    private func retry(_ f: FailedText) async {
        failed.removeAll { $0.id == f.id }
        await sendText(f.body)
    }

    /// เน็ตกลับมา: ส่งที่รอไว้
    private func flushWaiting() async {
        let waiting = failed.filter(\.waiting)
        failed.removeAll(where: \.waiting)
        for f in waiting { await sendText(f.body) }
    }

    private func failedRow(_ f: FailedText) -> some View {
        HStack(alignment: .bottom) {
            Spacer(minLength: 48)
            VStack(alignment: .trailing, spacing: 4) {
                Text(f.body)
                    .font(.kBody)
                    .padding(.horizontal, 14).padding(.vertical, 10)
                    .foregroundStyle(mineInk)
                    .background(mineBack.opacity(f.waiting || f.sending ? 0.6 : 1), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                if f.sending {
                    Text("กำลังส่ง…").font(.kCaption).foregroundStyle(Theme.muted)
                } else if f.waiting {
                    Text("รอส่ง").font(.kCaption).foregroundStyle(Theme.muted)
                } else {
                    Button("ส่งไม่สำเร็จ · แตะเพื่อส่งใหม่") { Task { await retry(f) } }
                        .font(.kCaption.weight(.semibold)).foregroundStyle(Theme.bad)
                }
            }
        }
    }

    /// บอกร้านว่ากำลังพิมพ์ (ไม่เกินทุก 3 วินาที)
    private func pingTyping(_ v: String) {
        guard !v.trimmingCharacters(in: .whitespaces).isEmpty, Date().timeIntervalSince(typingSentAt) > 3 else { return }
        typingSentAt = Date()
        if live.sendTyping() { return }
        Task { let _: EmptyResponse? = try? await APIClient.shared.post("/orders/\(orderId)/typing") }
    }

    private func setMuted(_ on: Bool) async {
        do {
            let _: EmptyResponse = try await APIClient.shared.post("/orders/\(orderId)/chat/mute", json: ["muted": on])
            muted = on
            error = nil
        } catch {
            self.error = error.localizedDescription
        }
    }

    @discardableResult
    private func send(_ json: [String: Any?]) async -> Bool {
        sending = true
        defer { sending = false }
        do {
            let _: EmptyResponse = try await APIClient.shared.post("/orders/\(orderId)/messages", json: json)
            error = nil
            withAnimation { showAttach = false }
            sentCount += 1
            await load()
            return true
        } catch {
            self.error = error.localizedDescription
            return false
        }
    }

    private func sendPicked(_ item: PhotosPickerItem) async {
        defer { photoItem = nil }
        guard let raw = try? await item.loadTransferable(type: Data.self), let image = UIImage(data: raw) else {
            error = "เปิดรูปนี้ไม่ได้ ลองเลือกรูปอื่น"
            return
        }
        await sendPhoto(image)
    }

    /// ย่อเป็น WebP (นอกเธรดหลัก) แล้วส่งขึ้นแชท
    private func sendPhoto(_ image: UIImage) async {
        sendingPhoto = true
        withAnimation { showAttach = false }
        defer { sendingPhoto = false }
        do {
            let encoded = await Task.detached(priority: .userInitiated) { ImageEncoder.chatPhoto(image) }.value
            try await APIClient.shared.uploadPhoto(path: "/orders/\(orderId)/messages/photo", image: encoded)
            error = nil
            photoPing += 1
            await load()
        } catch {
            self.error = error.localizedDescription
        }
    }

    private func cancelExtra(_ ex: OrderExtra) async {
        do {
            let _: EmptyResponse = try await APIClient.shared.post("/orders/\(orderId)/extras/\(ex.id)/cancel")
            await load()
        } catch {
            self.error = error.localizedDescription
        }
    }

    private func answerSwap(_ id: String, _ accept: Bool) async {
        guard !swapping else { return }
        swapping = true
        do {
            let _: EmptyResponse = try await APIClient.shared.post("/orders/\(orderId)/swaps/\(id)/answer", json: ["accept": accept])
            error = nil
            await load()
        } catch {
            self.error = error.localizedDescription
            await load()
        }
        swapping = false
    }

    private func setBlocked(_ on: Bool) async {
        do {
            if on { try await Safety.block(shopId: shopId) } else { try await Safety.unblock(shopId: shopId) }
            blocked = on
            error = nil
        } catch {
            self.error = error.localizedDescription
        }
    }
}

// MARK: - ปุ่มในแผง +

private struct AttachTile: View {
    let title: String
    let icon: String
    let action: () -> Void
    @Environment(\.isEnabled) private var enabled
    @State private var taps = 0

    var body: some View {
        Button {
            taps += 1
            action()
        } label: {
            VStack(spacing: 6) {
                Image(systemName: icon)
                    .font(.title3)
                    .frame(width: 52, height: 52)
                    .foregroundStyle(enabled ? Theme.ink : Theme.muted)
                    .background(Theme.fill, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                Text(title).font(.kCaption).foregroundStyle(enabled ? Theme.ink : Theme.muted)
            }
            .frame(maxWidth: .infinity)
        }
        .buttonStyle(.plain)
        .opacity(enabled ? 1 : 0.5)
        .sensoryFeedback(.selection, trigger: taps)
    }
}

// MARK: - การ์ดในแชท

private struct CardShell<Content: View>: View {
    let title: String
    let icon: String
    @ViewBuilder let content: Content
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Label(title, systemImage: icon).font(.kSubheadline.weight(.semibold)).foregroundStyle(Theme.ink)
            content
        }
        .padding(12)
        .frame(width: 260, alignment: .leading)
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).stroke(Theme.line))
    }
}

struct OrderCardBubble: View {
    let meta: ChatMessage.Meta?
    var body: some View {
        CardShell(title: "ออเดอร์ #\(meta?.code ?? "")", icon: "bag") {
            ForEach(Array((meta?.items ?? []).prefix(4).enumerated()), id: \.offset) { _, l in
                Text("\(l.name) ×\(l.qty)").font(.kSubheadline).foregroundStyle(Theme.ink)
            }
            HStack {
                Text(Labels.status(meta?.status ?? "")).font(.kCaption).foregroundStyle(Theme.muted)
                Spacer()
                Text(baht(meta?.total ?? 0)).font(.kSubheadline.bold())
            }
            if let pc = meta?.pickupCode { Text("รหัสรับ \(pc)").font(.kCaption.bold()).foregroundStyle(Theme.brand) }
            if let id = meta?.orderId {
                NavigationLink("ดูออเดอร์") { OrderView(orderId: id) }.font(.kSubheadline.weight(.semibold)).foregroundStyle(Theme.ink)
            }
        }
    }
}

struct ArrivedCardBubble: View {
    let meta: ChatMessage.Meta?
    var body: some View {
        CardShell(title: "ถึงร้านแล้ว", icon: "figure.walk.arrival") {
            if let pc = meta?.pickupCode {
                Text("รหัสรับ").font(.kCaption).foregroundStyle(Theme.muted)
                Text(pc).font(.kTitle2.monospacedDigit()).foregroundStyle(Theme.brand)
            } else {
                Text("ออเดอร์ #\(meta?.code ?? "")").font(.kSubheadline)
            }
        }
    }
}

struct PickupCardBubble: View {
    let meta: ChatMessage.Meta?
    var body: some View {
        CardShell(title: "จุดรับของ", icon: "mappin.and.ellipse") {
            if let n = meta?.note, !n.isEmpty { Text(n).font(.kSubheadline) }
            if let lat = meta?.lat, let lng = meta?.lng, let url = URL(string: "https://maps.apple.com/?ll=\(lat),\(lng)&q=%E0%B8%88%E0%B8%B8%E0%B8%94%E0%B8%A3%E0%B8%B1%E0%B8%9A%E0%B8%82%E0%B8%AD%E0%B8%87") {
                Link("เปิดแผนที่", destination: url).font(.kSubheadline.weight(.semibold)).foregroundStyle(Theme.ink)
            }
        }
    }
}

/// ร้านเสนอเมนูราคาเท่ากันแทนของที่หมด ลูกค้าตอบเอง
/// แจ้งปัญหา: เรื่องอะไร และตอนนี้ถึงขั้นไหน
struct ProblemCardBubble: View {
    let message: ChatMessage
    private var lines: [String] { message.body.split(separator: "\n", maxSplits: 1).map(String.init) }
    private var state: (String, Color) {
        switch message.meta?.status ?? "open" {
        case "closed": ("จบแล้ว", Theme.ok)
        case "escalated", "following": ("แอดมินช่วยดูอยู่", Theme.brand)
        default: message.meta?.replied == true ? ("ร้านตอบแล้ว", Theme.brand) : ("รอร้านตอบ", Theme.muted)
        }
    }

    var body: some View {
        CardShell(title: "แจ้งปัญหา", icon: "exclamationmark.bubble") {
            Text(message.meta?.title ?? (lines.first ?? "").replacingOccurrences(of: "แจ้งปัญหา: ", with: "")).font(.kSubheadline.weight(.semibold)).foregroundStyle(Theme.ink)
            let note = message.meta?.note ?? (lines.count > 1 ? lines[1] : "")
            if !note.isEmpty { Text(note).font(.kSubheadline).foregroundStyle(Theme.ink).fixedSize(horizontal: false, vertical: true) }
            Text(state.0).font(.kCaption.weight(.semibold)).foregroundStyle(state.1)
        }
    }
}

struct SwapCardBubble: View {
    let meta: ChatMessage.Meta?
    let orderStatus: String
    let busy: Bool
    let answer: (Bool) -> Void

    var body: some View {
        let state = meta?.status ?? ""
        let open = state == "pending" && ["slip_review", "preparing"].contains(orderStatus)
        CardShell(title: "เสนอเมนูแทน", icon: "arrow.left.arrow.right") {
            Text("\(meta?.from ?? "") หมด เปลี่ยนเป็น \(meta?.to ?? "") ×\(meta?.qty ?? 1)").font(.kSubheadline).fixedSize(horizontal: false, vertical: true)
            HStack {
                Text("ราคาเท่าเดิม \(baht((meta?.price ?? 0) * (meta?.qty ?? 1)))").font(.kSubheadline.weight(.semibold))
                Spacer(minLength: 4)
                if state == "accepted" { Text("ตกลงแล้ว").font(.kCaption.weight(.semibold)).foregroundStyle(Theme.ok) }
                else if state == "rejected" { Text("ไม่เปลี่ยน").font(.kCaption.weight(.semibold)).foregroundStyle(Theme.muted) }
                else if open { Text("รอคุณตอบ").font(.kCaption.weight(.semibold)).foregroundStyle(Theme.brand) }
                else { Text("หมดเวลาตอบ").font(.kCaption.weight(.semibold)).foregroundStyle(Theme.muted) }
            }
            if open {
                Button("ตกลงเปลี่ยน") { answer(true) }.buttonStyle(PrimaryButtonStyle(orange: true)).disabled(busy)
                Button("ไม่เปลี่ยน") { answer(false) }.font(.kSubheadline.weight(.semibold)).foregroundStyle(Theme.ink).frame(maxWidth: .infinity, minHeight: 44).disabled(busy)
            }
        }
    }
}

struct ExtraCardBubble: View {
    enum Action { case pay, cancel }
    let extra: OrderExtra
    let code: String
    let newTotal: Int?
    let mine: Bool
    let act: (Action) -> Void

    var body: some View {
        CardShell(title: "ขอเพิ่มเมนู · #\(code) · \(extra.statusText)", icon: "plus.circle") {
            ForEach(extra.items, id: \.itemId) { l in
                HStack {
                    Text("\(l.name) ×\(l.qty)").font(.kSubheadline)
                    Spacer()
                    Text(baht(l.price * l.qty)).font(.kSubheadline)
                }
            }
            if !extra.note.isEmpty { Text(extra.note).font(.kCaption).foregroundStyle(Theme.muted) }
            Divider()
            HStack {
                Text("ส่วนเพิ่ม").font(.kCaption).foregroundStyle(Theme.muted)
                Spacer()
                Text(baht(extra.amount)).font(.kSubheadline.bold())
            }
            if let newTotal, ["accepted", "paid_review", "paid"].contains(extra.status) {
                HStack {
                    Text("ยอดใหม่ของออเดอร์").font(.kCaption).foregroundStyle(Theme.muted)
                    Spacer()
                    Text(baht(newTotal)).font(.kSubheadline.bold())
                }
            }
            if mine && extra.status == "accepted" {
                Button("สแกนจ่ายเพิ่ม \(baht(extra.amount))") { act(.pay) }
                    .buttonStyle(PrimaryButtonStyle(orange: true))
            }
            if mine && (extra.status == "pending" || extra.status == "accepted") {
                Button("ยกเลิกคำขอ", role: .destructive) { act(.cancel) }.font(.kSubheadline)
            }
            if extra.ended == true { Text("ออเดอร์จบก่อนตกลงกัน ไม่ต้องจ่ายเพิ่ม").font(.kCaption).foregroundStyle(Theme.muted) }
            if extra.status == "paid" {
                Label("ร้านได้รับเงินส่วนเพิ่มแล้ว", systemImage: "checkmark.circle.fill").font(.kCaption).foregroundStyle(Theme.ok)
            }
        }
    }
}

// MARK: - เลือกออเดอร์ที่จะส่ง

private struct OrderPickerSheet: View {
    let orderId: String
    let onPick: (String) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var orders: [ShareableOrder]?
    @State private var picked: String?
    @State private var error: String?

    var body: some View {
        NavigationStack {
            List {
                Section {
                    if let orders {
                        ForEach(orders) { o in
                            Button { picked = o.id } label: {
                                HStack {
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text("#\(o.code) · \(Labels.status(o.status))").font(.kSubheadline.weight(.semibold))
                                        if let s = o.itemSummary { Text(s).font(.kCaption).foregroundStyle(Theme.muted).lineLimit(1) }
                                    }
                                    Spacer()
                                    Text(baht(o.total)).font(.kSubheadline)
                                    Image(systemName: picked == o.id ? "checkmark.circle.fill" : "circle")
                                        .foregroundStyle(picked == o.id ? Theme.brand : Theme.line)
                                }
                            }
                            .foregroundStyle(Theme.ink)
                        }
                    } else if error == nil {
                        ProgressView()
                    }
                } footer: {
                    Text("ร้านจะเห็นรายการ ยอดเงิน สถานะ และรหัสรับ ไม่เห็นเบอร์โทรหรือข้อมูลอื่นของคุณ")
                }
                ErrorBanner(message: error)
            }
            .navigationTitle("ส่งออเดอร์")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("ยกเลิก") { dismiss() } } }
            .safeAreaInset(edge: .bottom) {
                Button("ส่งเข้าแชท") {
                    if let picked { onPick(picked) }
                    dismiss()
                }
                .buttonStyle(PrimaryButtonStyle(orange: true))
                .disabled(picked == nil)
                .padding()
            }
            .task {
                do {
                    let r = try await APIClient.shared.get("/orders/\(orderId)/chat/shareable", as: ShareableResponse.self)
                    orders = r.orders
                    picked = r.orders.first(where: { $0.id == orderId })?.id ?? r.orders.first?.id
                } catch {
                    self.error = error.localizedDescription
                }
            }
        }
        .presentationDetents([.medium, .large])
        .solidSheet()
    }
}

// MARK: - ขอเพิ่มเมนู

private struct AddMenuSheet: View {
    let orderId: String
    let shopId: String
    let onSent: () -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var items: [MenuItem]?
    @State private var qty: [String: Int] = [:]
    @State private var note = ""
    @State private var busy = false
    @State private var error: String?

    private var total: Int { (items ?? []).reduce(0) { $0 + $1.price * (qty[$1.id] ?? 0) } }

    var body: some View {
        NavigationStack {
            List {
                Section {
                    if let items {
                        ForEach(items.filter(\.isAvailable)) { it in
                            HStack {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(it.name).font(.kSubheadline)
                                    Text(baht(it.price)).font(.kCaption).foregroundStyle(Theme.muted)
                                }
                                Spacer()
                                Stepper(value: Binding(get: { qty[it.id] ?? 0 }, set: { qty[it.id] = $0 }), in: 0...20) {
                                    Text("\(qty[it.id] ?? 0)").font(.kSubheadline.monospacedDigit())
                                }
                                .fixedSize()
                                .sensoryFeedback(.impact(weight: .light), trigger: qty[it.id] ?? 0)
                            }
                        }
                    } else if error == nil {
                        ProgressView()
                    }
                } footer: {
                    Text("ตัวเลือกพิเศษ เช่น ไม่ใส่ผัก พิมพ์ในหมายเหตุ ร้านจะตอบรับก่อน แล้วคุณค่อยสแกนจ่ายส่วนเพิ่มเข้าพร้อมเพย์ของร้าน")
                }
                Section("หมายเหตุถึงร้าน") {
                    TextField("เช่น ไข่ดาวไม่สุก", text: $note).font(.kBody)
                }
                ErrorBanner(message: error)
            }
            .navigationTitle("ขอเพิ่มเมนู")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("ยกเลิก") { dismiss() } } }
            .safeAreaInset(edge: .bottom) {
                Button(busy ? "กำลังส่ง…" : (total > 0 ? "ส่งคำขอ · \(baht(total))" : "เลือกเมนูก่อน")) { Task { await submit() } }
                    .buttonStyle(PrimaryButtonStyle(orange: true))
                    .disabled(total == 0 || busy)
                    .padding()
            }
            .task {
                do {
                    let d: ShopDetail = try await APIClient.shared.get("/shops/\(shopId)")
                    items = d.items
                } catch {
                    self.error = error.localizedDescription
                }
            }
        }
        .presentationDetents([.large])
        .solidSheet()
    }

    private func submit() async {
        busy = true
        defer { busy = false }
        let lines = qty.filter { $0.value > 0 }.map { ["item_id": $0.key, "qty": $0.value] as [String: Any] }
        do {
            let _: EmptyResponse = try await APIClient.shared.post("/orders/\(orderId)/extras", json: ["items": lines, "note": note])
            onSent()
            dismiss()
        } catch {
            self.error = error.localizedDescription
        }
    }
}

// MARK: - จุดรับของ (ร้านส่ง)

private struct PickupPointSheet: View {
    let onSend: (String, CLLocationCoordinate2D?) -> Void
    @Environment(\.dismiss) private var dismiss
    @StateObject private var loc = LocationProvider()
    @State private var note = ""
    @State private var withLocation = false

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField("เช่น หน้าตึก 81 ประตูฝั่งลานจอด", text: $note, axis: .vertical).font(.kBody)
                } header: {
                    Text("บอกจุดรับของให้ร้าน")
                }
                Section {
                    Toggle("แนบตำแหน่งปัจจุบัน", isOn: $withLocation)
                        .tint(Theme.brand)
                        .onChange(of: withLocation) { _, on in if on { loc.request() } }
                    if withLocation {
                        if let e = loc.error {
                            Text(e).font(.kCaption).foregroundStyle(Theme.warn)
                            if loc.isDenied { SettingsLinkButton() }
                        } else if loc.location == nil {
                            HStack { ProgressView(); Text("กำลังหาตำแหน่ง…").font(.kCaption) }
                        } else {
                            Text(loc.placeName ?? "ได้ตำแหน่งแล้ว").font(.kCaption).foregroundStyle(Theme.muted)
                        }
                    }
                } footer: {
                    Text("ร้านจะเห็นตำแหน่งนี้ในแชทของออเดอร์นี้เท่านั้น และแชทจะถูกลบ 24 ชั่วโมงหลังออเดอร์จบ")
                }
            }
            .navigationTitle("ส่งจุดรับของ")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("ยกเลิก") { dismiss() } } }
            .safeAreaInset(edge: .bottom) {
                Button("ส่งเข้าแชท") {
                    onSend(note.trimmingCharacters(in: .whitespacesAndNewlines), withLocation ? loc.location?.coordinate : nil)
                    dismiss()
                }
                .buttonStyle(PrimaryButtonStyle(orange: true))
                .disabled(note.trimmingCharacters(in: .whitespaces).isEmpty && !(withLocation && loc.location != nil))
                .padding()
            }
        }
        .presentationDetents([.medium, .large])
        .solidSheet()
    }
}

// MARK: - รูปและออเดอร์ในแชทนี้

private struct ChatMediaSheet: View {
    let orderId: String
    let photos: [ChatMessage]
    let messages: [ChatMessage]
    @Environment(\.dismiss) private var dismiss
    @State private var viewing: ChatMessage?
    var body: some View {
        NavigationStack {
            List {
                Section("รูป") {
                    if photos.isEmpty {
                        Text("ยังไม่มีรูปในแชทนี้").font(.kSubheadline).foregroundStyle(Theme.muted)
                    } else {
                        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 6), count: 3), spacing: 6) {
                            ForEach(photos.reversed()) { m in
                                Button { viewing = m } label: {
                                    ChatPhotoBubble(orderId: orderId, messageId: m.id, side: 100)
                                }
                                .buttonStyle(.plain)
                                .accessibilityLabel("รูปเวลา \(timeText(m.createdAt))")
                            }
                        }
                        .padding(.vertical, 4)
                    }
                }
                Section("ออเดอร์และการ์ด") {
                    if messages.isEmpty {
                        Text("ยังไม่มี").font(.kSubheadline).foregroundStyle(Theme.muted)
                    }
                    ForEach(messages.reversed()) { m in
                        VStack(alignment: .leading, spacing: 2) {
                            Text(m.body).font(.kSubheadline)
                            Text(timeText(m.createdAt)).font(.kCaption).foregroundStyle(Theme.muted)
                        }
                    }
                }
            }
            .fullScreenCover(item: $viewing) { m in PhotoViewer(orderId: orderId, messageId: m.id) }
            .navigationTitle("รูปและออเดอร์ในแชทนี้")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("เสร็จ") { dismiss() } } }
        }
    }
}

// MARK: - จ่ายส่วนเพิ่ม

private struct PayExtraSheet: View {
    let orderId: String
    let extra: OrderExtra
    let onDone: () -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var qr: UIImage?
    @State private var name: String?
    @State private var pick: PhotosPickerItem?
    @State private var busy: String?
    @State private var error: String?
    @State private var saved = false
    @State private var photoDenied = false

    private struct QRResponse: Decodable { let payload: String; let amount: Int; let promptpayName: String? }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 14) {
                    Text("ยอดส่วนเพิ่ม").font(.kSubheadline).foregroundStyle(Theme.muted)
                    Text(baht(extra.amount)).font(.kLargeTitle.monospacedDigit())
                    ZStack {
                        RoundedRectangle(cornerRadius: Theme.radius, style: .continuous).fill(.white)
                        if let qr {
                            Image(uiImage: qr).interpolation(.none).resizable().scaledToFit().padding(16)
                                .accessibilityLabel("QR พร้อมเพย์ของร้าน ยอด \(baht(extra.amount))")
                        } else if error == nil {
                            ProgressView()
                        }
                    }
                    .frame(width: 250, height: 250)
                    if let name { Text("ชื่อบัญชี: \(name)").font(.kSubheadline) }
                    Label("พร้อมเพย์ของร้าน เงินเข้าร้านโดยตรง", systemImage: "building.columns")
                        .font(.kFootnote).foregroundStyle(Theme.muted)
                    Text("บันทึก QR แล้วสแกนจ่ายในแอปธนาคาร จากนั้นแนบสลิปที่นี่").font(.kFootnote).foregroundStyle(Theme.muted).multilineTextAlignment(.center)
                    if saved { Label("บันทึก QR ลงคลังรูปแล้ว", systemImage: "checkmark.circle.fill").font(.kFootnote).foregroundStyle(Theme.ok) }
                    if photoDenied {
                        NoteBox(text: "แอปยังไม่ได้รับอนุญาตให้บันทึกรูป เปิดได้ที่ การตั้งค่า > กินแถวนี้ > รูปภาพ หรือแคปหน้าจอแทนได้", tone: .warn)
                        SettingsLinkButton()
                    }
                    ErrorBanner(message: error)
                }
                .padding()
            }
            .background(Theme.bgSoft)
            .navigationTitle("จ่ายส่วนเพิ่ม")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("ปิด") { dismiss() } } }
            .safeAreaInset(edge: .bottom) {
                HStack(spacing: 10) {
                    Button { Task { await saveQR() } } label: { Label("บันทึก QR", systemImage: "square.and.arrow.down") }
                        .buttonStyle(PrimaryButtonStyle())
                        .disabled(qr == nil)
                    PhotosPicker(selection: $pick, matching: .images) {
                        Label(busy ?? "แนบสลิป", systemImage: "paperclip").frame(maxWidth: .infinity)
                    }
                    .buttonStyle(PrimaryButtonStyle(orange: true))
                    .disabled(busy != nil)
                }
                .padding()
                .background(.bar)
            }
            .sensoryFeedback(.success, trigger: saved) { _, now in now }
            .onChange(of: pick) { _, item in
                guard let item else { return }
                Task { await upload(item) }
            }
            .task { await loadQR() }
        }
        .solidSheet()
    }

    private func loadQR() async {
        do {
            let r = try await APIClient.shared.get("/orders/\(orderId)/extras/\(extra.id)/qr", as: QRResponse.self)
            name = r.promptpayName
            qr = PayQR.image(r.payload)
        } catch {
            self.error = error.localizedDescription
        }
    }

    /// บันทึก QR ลงคลังรูป (ขอสิทธิ์แบบเพิ่มรูปอย่างเดียว ไม่อ่านรูปอื่นในเครื่อง)
    private func saveQR() async {
        guard let qr else { return }
        let status = await PHPhotoLibrary.requestAuthorization(for: .addOnly)
        guard status == .authorized || status == .limited else { photoDenied = true; return }
        do {
            try await PHPhotoLibrary.shared().performChanges { _ = PHAssetChangeRequest.creationRequestForAsset(from: qr) }
            saved = true
            photoDenied = false
        } catch {
            self.error = "บันทึกรูปไม่สำเร็จ ลองแคปหน้าจอแทน"
        }
    }

    private func upload(_ item: PhotosPickerItem) async {
        error = nil
        busy = "กำลังอ่านสลิป…"
        defer { busy = nil; pick = nil }
        do {
            guard let raw = try await item.loadTransferable(type: Data.self), let image = UIImage(data: raw) else {
                throw APIError(status: 0, message: "เปิดรูปไม่ได้", code: nil, needs: false)
            }
            guard let code = SlipReader.readQR(image) else {
                throw APIError(status: 0, message: "อ่าน QR บนสลิปไม่ได้ ใช้รูปสลิปเต็มที่บันทึกจากแอปธนาคาร (ไม่ครอป ไม่ถ่ายจากจอ)", code: nil, needs: false)
            }
            busy = "กำลังส่งสลิป…"
            try await APIClient.shared.uploadSlip(path: "/orders/\(orderId)/extras/\(extra.id)/slip", image: ImageEncoder.slip(image), qr: code)
            onDone()
            dismiss()
        } catch {
            self.error = error.localizedDescription
        }
    }
}

/// วาด QR พร้อมเพย์จากข้อความที่เซิร์ฟเวอร์ส่งมา (ส่วนเพิ่มในแชท และส่วนที่โอนขาด)
enum PayQR {
    static func image(_ text: String) -> UIImage? {
        let f = CIFilter.qrCodeGenerator()
        f.message = Data(text.utf8)
        f.correctionLevel = "M"
        guard let out = f.outputImage?.transformed(by: CGAffineTransform(scaleX: 12, y: 12)),
              let cg = CIContext().createCGImage(out, from: out.extent) else { return nil }
        // ใส่ขอบขาวรอบ QR ให้แอปธนาคารสแกนง่าย
        let pad: CGFloat = 48
        let size = CGSize(width: out.extent.width + pad * 2, height: out.extent.height + pad * 2)
        return UIGraphicsImageRenderer(size: size).image { ctx in
            UIColor.white.setFill()
            ctx.fill(CGRect(origin: .zero, size: size))
            UIImage(cgImage: cg).draw(in: CGRect(x: pad, y: pad, width: out.extent.width, height: out.extent.height))
        }
    }
}

/// ปุ่มเปิดหน้าตั้งค่าของแอป (เมื่อผู้ใช้เคยปฏิเสธสิทธิ์)
struct SettingsLinkButton: View {
    var body: some View {
        if let url = URL(string: UIApplication.openSettingsURLString) {
            Link("เปิดการตั้งค่า", destination: url).font(.kSubheadline.weight(.semibold)).foregroundStyle(Theme.ink)
        }
    }
}

// MARK: - รูปในแชท

/// โหลดรูปแชทพร้อม token แล้วเก็บไว้ในหน่วยความจำ (รูปไม่เปลี่ยน ใช้ซ้ำได้ทั้งในแชทและหน้ารวมรูป)
enum ChatPhotoCache {
    private static let cache: NSCache<NSString, UIImage> = {
        let c = NSCache<NSString, UIImage>()
        c.countLimit = 60
        return c
    }()

    static func cached(_ orderId: String, _ messageId: String) -> UIImage? {
        cache.object(forKey: "\(orderId)/\(messageId)" as NSString)
    }

    static func load(_ orderId: String, _ messageId: String) async -> UIImage? {
        if let hit = cached(orderId, messageId) { return hit }
        guard let r = try? await APIClient.shared.raw(orderId == teamRoom ? "/team-chat/photos/\(messageId)" : "/orders/\(orderId)/messages/\(messageId)/photo"),
              let image = UIImage(data: r.0) else { return nil }
        cache.setObject(image, forKey: "\(orderId)/\(messageId)" as NSString)
        return image
    }
}

/// รูปในห้องทีมงาน (/team-chat) ใช้ตัวโหลดและหน้าดูรูปเดียวกับแชทออเดอร์
let teamRoom = "team"

struct ChatPhotoBubble: View {
    let orderId: String
    let messageId: String
    /// ด้านยาวในแชท (หน้ารวมรูปใช้สี่เหลี่ยมจัตุรัสเล็ก)
    var side: CGFloat = 220
    @State private var image: UIImage?
    @State private var failed = false

    /// ในแชทเห็นเต็มรูปทั้งแนวตั้งและแนวนอน ไม่ตัดขอบ (ไม่เกิน 220×300)
    private var box: CGSize {
        guard side == 220 else { return CGSize(width: side, height: side) }
        guard let s = image?.size, s.width > 0, s.height > 0 else { return CGSize(width: 220, height: 220) }
        let k = min(220 / s.width, 300 / s.height)
        return CGSize(width: max(80, s.width * k), height: max(60, s.height * k))
    }

    var body: some View {
        ZStack {
            RoundedRectangle(cornerRadius: 16, style: .continuous).fill(Theme.fill)
            if let image, side == 220 {
                Image(uiImage: image).resizable().scaledToFit()
            } else if let image {
                Image(uiImage: image).resizable().scaledToFill()
            } else if failed {
                Image(systemName: "photo").foregroundStyle(Theme.muted)
            } else {
                ProgressView()
            }
        }
        .frame(width: box.width, height: box.height)
        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
        .task(id: messageId) {
            image = ChatPhotoCache.cached(orderId, messageId)
            if image == nil {
                image = await ChatPhotoCache.load(orderId, messageId)
                failed = image == nil
            }
        }
    }
}

/// ดูรูปเต็มจอ: ซูมด้วยสองนิ้ว · แตะสองครั้งซูม/คืน
struct PhotoViewer: View {
    let orderId: String
    let messageId: String
    @Environment(\.dismiss) private var dismiss
    @State private var image: UIImage?
    @State private var zoom: CGFloat = 1
    @State private var base: CGFloat = 1
    @State private var saved = false

    var body: some View {
        ZStack(alignment: .topTrailing) {
            Color.black.ignoresSafeArea()
            if let image {
                Image(uiImage: image)
                    .resizable()
                    .scaledToFit()
                    .scaleEffect(zoom)
                    .gesture(
                        MagnifyGesture()
                            .onChanged { zoom = min(4, max(1, base * $0.magnification)) }
                            .onEnded { _ in base = zoom }
                    )
                    .onTapGesture(count: 2) {
                        withAnimation(.spring(duration: 0.25)) { zoom = zoom > 1 ? 1 : 2; base = zoom }
                    }
                    .accessibilityLabel("รูปในแชท")
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
            } else {
                ProgressView().tint(.white).frame(maxWidth: .infinity, maxHeight: .infinity)
            }
            Button { dismiss() } label: {
                Image(systemName: "xmark")
                    .font(.headline)
                    .frame(width: 44, height: 44)
                    .foregroundStyle(.white)
                    .background(.white.opacity(0.18), in: Circle())
            }
            .accessibilityLabel("ปิด")
            .padding()
        }
        .safeAreaInset(edge: .bottom) {
            if image != nil {
                VStack(spacing: 10) {
                    Text(saved ? "บันทึกรูปแล้ว" : "รูปในแชทลบพร้อมแชท 24 ชม. หลังออเดอร์จบ · บันทึกเก็บไว้ได้")
                        .font(.kCaption).foregroundStyle(.white.opacity(0.8)).multilineTextAlignment(.center)
                    Button(saved ? "บันทึกแล้ว" : "บันทึกรูปลงเครื่อง") { Task { await save() } }
                        .font(.kSubheadline.weight(.semibold))
                        .frame(maxWidth: .infinity, minHeight: 48)
                        .foregroundStyle(.white)
                        .background(Theme.brand, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                        .disabled(saved)
                }
                .padding()
            }
        }
        .sensoryFeedback(.success, trigger: saved)
        .task { image = await ChatPhotoCache.load(orderId, messageId) }
    }

    /// บันทึกลงคลังรูป (สิทธิ์เพิ่มรูปอย่างเดียว เหมือนบันทึก QR)
    private func save() async {
        guard let image else { return }
        let status = await PHPhotoLibrary.requestAuthorization(for: .addOnly)
        guard status == .authorized || status == .limited else { return }
        do {
            try await PHPhotoLibrary.shared().performChanges { _ = PHAssetChangeRequest.creationRequestForAsset(from: image) }
            saved = true
        } catch {
            saved = false
        }
    }
}

/// ดูว่าเครื่องต่อเน็ตอยู่ไหม (แถบ "ไม่มีอินเทอร์เน็ต" · เน็ตกลับมาแล้วส่งข้อความที่รอ)
@MainActor
final class NetWatch: ObservableObject {
    @Published var online = true
    private let monitor = NWPathMonitor()

    init() {
        monitor.pathUpdateHandler = { [weak self] path in
            let on = path.status == .satisfied
            Task { @MainActor in self?.online = on }
        }
        monitor.start(queue: DispatchQueue(label: "ktn.netwatch"))
    }

    deinit { monitor.cancel() }
}

/// กล้องถ่ายรูป (UIImagePickerController) · ขอสิทธิ์กล้องตอนเปิดครั้งแรกโดยระบบ
struct CameraPicker: UIViewControllerRepresentable {
    let onPick: (UIImage) -> Void
    @Environment(\.dismiss) private var dismiss

    func makeUIViewController(context: Context) -> UIImagePickerController {
        let picker = UIImagePickerController()
        picker.sourceType = .camera
        picker.delegate = context.coordinator
        return picker
    }

    func updateUIViewController(_ controller: UIImagePickerController, context: Context) {}

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    final class Coordinator: NSObject, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
        let parent: CameraPicker
        init(_ parent: CameraPicker) { self.parent = parent }

        func imagePickerController(_ picker: UIImagePickerController, didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) {
            if let image = info[.originalImage] as? UIImage { parent.onPick(image) }
            parent.dismiss()
        }

        func imagePickerControllerDidCancel(_ picker: UIImagePickerController) {
            parent.dismiss()
        }
    }
}
