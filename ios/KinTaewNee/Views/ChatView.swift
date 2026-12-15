import CoreImage.CIFilterBuiltins
import CoreLocation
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

    @Environment(\.dismiss) private var dismiss
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var blocked = false
    @State private var reporting: ChatMessage?
    @State private var reportAll = false
    @State private var confirmBlock = false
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
    @FocusState private var typing: Bool

    private static let quickReplies = ["อีก 5 นาทีถึง", "ขอไม่ใส่ผัก", "ขอช้อนส้อม", "ขอบคุณ"]

    var body: some View {
        NavigationStack {
            ScrollViewReader { proxy in
                ScrollView {
                    LazyVStack(spacing: 10) {
                        if let info { orderHeader(info) }
                        if blocked {
                            NoteBox(text: "คุณบล็อกร้านนี้แล้ว ร้านส่งข้อความหาคุณไม่ได้ และข้อความเดิมจากร้านถูกซ่อน", tone: .info)
                        }
                        if messages.isEmpty {
                            Text("ยังไม่มีข้อความ · แชทนี้ลบเองหลังออเดอร์จบ 24 ชม.")
                                .font(.kFootnote).foregroundStyle(Theme.muted).padding(.top, 24)
                        }
                        ForEach(Array(messages.enumerated()), id: \.element.id) { i, m in
                            if i == 0 || !sameDay(messages[i - 1].createdAt, m.createdAt) { dayDivider(m.createdAt) }
                            row(m)
                                .id(m.id)
                                .transition(reduceMotion ? .opacity : .scale(scale: 0.92, anchor: m.mine ? .bottomTrailing : .bottomLeading).combined(with: .opacity))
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
                    .animation(reduceMotion ? nil : .spring(duration: 0.28), value: messages.count)
                }
                .scrollDismissesKeyboard(.interactively)
                .onChange(of: messages.count) { _, _ in
                    if let last = messages.last { withAnimation { proxy.scrollTo(last.id, anchor: .bottom) } }
                }
            }
            .background(Theme.bgSoft)
            .safeAreaInset(edge: .bottom, spacing: 0) { composer }
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("ปิด") { dismiss() } }
                ToolbarItem(placement: .principal) {
                    VStack(spacing: 0) {
                        Text(shopName).font(.kHeadline).lineLimit(1)
                        if let info {
                            Text("ออเดอร์ #\(info.code) · \(Labels.status(info.status))").font(.kCaption).foregroundStyle(Theme.muted)
                        }
                    }
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Menu {
                        Button("รูปและออเดอร์ในแชทนี้", systemImage: "photo.on.rectangle") { sheet = .media }
                        Button("แจ้งข้อความไม่เหมาะสม", systemImage: "exclamationmark.bubble") { reportAll = true }
                        if blocked {
                            Button("เลิกบล็อกร้านนี้", systemImage: "hand.raised.slash") { Task { await setBlocked(false) } }
                        } else {
                            Button("บล็อกร้านนี้", systemImage: "hand.raised", role: .destructive) { confirmBlock = true }
                        }
                    } label: {
                        Image(systemName: "ellipsis.circle")
                    }
                    .accessibilityLabel("ตัวเลือกแชท")
                }
            }
            .navigationBarTitleDisplayMode(.inline)
            .confirmationDialog("บล็อก\(shopName)?", isPresented: $confirmBlock, titleVisibility: .visible) {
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
                while !Task.isCancelled {
                    await load()
                    try? await Task.sleep(nanoseconds: 4_000_000_000)
                }
            }
        }
    }

    // MARK: - หัวการ์ดออเดอร์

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
    private func row(_ m: ChatMessage) -> some View {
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
                    Text(m.mine ? clock(m.createdAt) : "ร้าน · \(clock(m.createdAt))").font(.kCaption).foregroundStyle(Theme.muted)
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
            .foregroundStyle(m.mine ? Theme.onInk : Theme.ink)
            .background(m.mine ? Theme.ink : Theme.surface, in: shape)
            .overlay(shape.stroke(m.mine ? Color.clear : Theme.line))
    }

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

    private var composer: some View {
        VStack(spacing: 8) {
            ErrorBanner(message: error)
            if open && !blocked {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(Self.quickReplies, id: \.self) { q in
                            Button(q) { Task { await send(["body": q]) } }
                                .font(.kSubheadline)
                                .padding(.horizontal, 16).frame(height: 40)
                                .foregroundStyle(Theme.ink)
                                .background(Theme.surface, in: Capsule())
                                .overlay(Capsule().stroke(Theme.line))
                                .disabled(sending)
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
                Button {
                    let body = text.trimmingCharacters(in: .whitespacesAndNewlines)
                    Task { if await send(["body": body]) { text = "" } }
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

    private var canSend: Bool { open && !sending && !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }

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
                    .disabled(info?.method != "pickup")
                AttachTile(title: "ส่งจุดรับของ", icon: "mappin.and.ellipse") { sheet = .pickupPoint }
                    .disabled(!isDelivery)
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
                messages: messages.filter { ["order", "arrived", "pickup", "extra"].contains($0.kind ?? "") }
            )
        case .payExtra(let ex):
            PayExtraSheet(orderId: orderId, extra: ex) { Task { await load() } }
        }
    }

    // MARK: - เครือข่าย

    private func load() async {
        guard let r = try? await APIClient.shared.get("/orders/\(orderId)/messages", as: ChatResponse.self) else { return }
        if r.messages != messages { messages = r.messages }
        extras = r.extras ?? []
        let paid = extras.filter { $0.status == "paid" }.count
        if let p = paidCount, paid > p { paidPing += 1 }
        paidCount = paid
        info = r.order
        open = r.open
        note = r.closesNote
        blocked = r.blocked ?? blocked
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
            qr = Self.qrImage(r.payload)
        } catch {
            self.error = error.localizedDescription
        }
    }

    static func qrImage(_ text: String) -> UIImage? {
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
        guard let r = try? await APIClient.shared.raw("/orders/\(orderId)/messages/\(messageId)/photo"),
              let image = UIImage(data: r.0) else { return nil }
        cache.setObject(image, forKey: "\(orderId)/\(messageId)" as NSString)
        return image
    }
}

struct ChatPhotoBubble: View {
    let orderId: String
    let messageId: String
    /// ด้านยาวในแชท (หน้ารวมรูปใช้สี่เหลี่ยมจัตุรัสเล็ก)
    var side: CGFloat = 220
    @State private var image: UIImage?
    @State private var failed = false

    var body: some View {
        ZStack {
            RoundedRectangle(cornerRadius: 16, style: .continuous).fill(Theme.fill)
            if let image {
                Image(uiImage: image).resizable().scaledToFill()
            } else if failed {
                Image(systemName: "photo").foregroundStyle(Theme.muted)
            } else {
                ProgressView()
            }
        }
        .frame(width: side, height: side == 220 ? 260 : side)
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
        .task { image = await ChatPhotoCache.load(orderId, messageId) }
    }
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
