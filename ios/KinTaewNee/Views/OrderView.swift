import PhotosUI
import SwiftUI
import Vision
import WebKit

/// หน้าออเดอร์: สถานะ (อัปเดตทุก 6 วินาที) · จ่ายเงิน (QR พร้อมเพย์ + แนบสลิป / เป๋าตัง) · คิว · แชท · รีวิว
struct OrderView: View {
    let orderId: String
    @State private var data: OrderDetail?
    @State private var error: String?
    @State private var now = Int(Date().timeIntervalSince1970)
    @State private var showChat = false
    @State private var showCancel = false
    @State private var busy = false
    private let tick = Timer.publish(every: 1, on: .main, in: .common).autoconnect()

    private static let flow: [String: [String]] = [
        "pickup": ["slip_review", "preparing", "ready", "completed"],
        "delivery": ["slip_review", "preparing", "delivering", "delivered", "completed"],
        "dinein": ["slip_review", "preparing", "served", "completed"],
    ]
    private static let stepLabel: [String: String] = [
        "slip_review": "จ่ายเงิน · ร้านตรวจสลิป",
        "preparing": "ร้านกำลังทำ",
        "ready": "อาหารพร้อม มารับได้เลย",
        "delivering": "ร้านกำลังไปส่ง",
        "delivered": "ส่งถึงแล้ว",
        "served": "เสิร์ฟแล้ว",
        "completed": "ได้รับอาหารแล้ว",
    ]

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                ErrorBanner(message: error)
                if let d = data { content(d) } else if error == nil { ProgressView().frame(maxWidth: .infinity).padding(.top, 60) }
            }
            .padding()
        }
        .background(Theme.bgSoft)
        .navigationTitle(data.map { "ออเดอร์ #\($0.order.code)" } ?? "ออเดอร์")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if let d = data, !d.isTerminal {
                ToolbarItem(placement: .topBarTrailing) {
                    Button { showChat = true } label: {
                        Image(systemName: (d.chatUnread ?? 0) > 0 ? "bubble.left.and.exclamationmark.bubble.right.fill" : "bubble.left.and.bubble.right")
                    }
                    .accessibilityLabel("แชทกับร้าน")
                }
            }
        }
        .task {
            // อัปเดตทุก 6 วินาทีจนออเดอร์จบ
            while !Task.isCancelled {
                await load()
                if data?.isTerminal == true { break }
                try? await Task.sleep(nanoseconds: 6_000_000_000)
            }
        }
        .onReceive(tick) { _ in now = Int(Date().timeIntervalSince1970) }
        .sheet(isPresented: $showChat) {
            if let d = data { ChatView(orderId: orderId, shopId: d.shop.id, shopName: d.shop.name) }
        }
        .sheet(isPresented: $showCancel) {
            CancelOrderView(orderId: orderId) { Task { await load() } }
        }
        .refreshable { await load() }
    }

    @ViewBuilder
    private func content(_ d: OrderDetail) -> some View {
        let o = d.order
        VStack(alignment: .leading, spacing: 6) {
            Text(d.shop.name).font(.kHeadline)
            Text(Labels.status(o.status)).font(.kTitle2.bold()).foregroundStyle(statusColor(o.status))
            Text("\(Labels.method(o.method)) · สั่งเมื่อ \(timeText(o.createdAt))").font(.kSubheadline).foregroundStyle(Theme.muted)
            if let code = o.pickupCode, ["preparing", "ready", "slip_review"].contains(o.status) {
                Text("รหัสรับอาหาร \(code)").font(.kTitle3.bold()).padding(.top, 4)
            }
            if let r = o.rejectReason { NoteBox(text: "เหตุผลจากร้าน: \(r)", tone: .warn) }
            if let r = o.cancelReason { NoteBox(text: "เหตุผลที่ยกเลิก: \(r)", tone: .warn) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .card()

        if o.status == "pending_payment" || o.status == "awaiting_slip" {
            if o.payMethod == "payshop" {
                PayShopBlock(orderId: orderId, total: o.total, claimed: o.paidClaimedAt != nil) { Task { await load() } }
            } else {
                PromptPayBlock(detail: d, left: max(0, (o.qrExpiresAt ?? 0) - now)) { Task { await load() } }
            }
            Button("ยกเลิกออเดอร์") { showCancel = true }
                .frame(maxWidth: .infinity)
                .foregroundStyle(Theme.bad)
        }

        if let steps = Self.flow[o.method], !["pending_payment", "awaiting_slip", "cancelled", "rejected"].contains(o.status) {
            let current = steps.firstIndex(of: o.status) ?? -1
            VStack(alignment: .leading, spacing: 10) {
                ForEach(Array(steps.enumerated()), id: \.offset) { i, s in
                    HStack(spacing: 10) {
                        Image(systemName: i < current || o.status == "completed" ? "checkmark.circle.fill" : i == current ? "circle.inset.filled" : "circle")
                            .foregroundStyle(i <= current ? Theme.brand : Theme.line)
                        Text(Self.stepLabel[s] ?? s)
                            .fontWeight(i == current ? .semibold : .regular)
                            .foregroundStyle(i <= current ? Theme.ink : Theme.muted)
                    }
                }
                if let q = d.queue, let no = q.no, ["slip_review", "preparing"].contains(o.status) {
                    Divider()
                    Text("คิวที่ \(no)" + ((q.ahead ?? 0) > 0 ? " · รออีก \(q.ahead ?? 0) คิว · ~\(q.waitMin ?? 0) นาที" : "")).font(.kSubheadline)
                    if let c = q.calling { Text("ร้านกำลังเรียกคิว \(c)").font(.kFootnote).foregroundStyle(Theme.muted) }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .card()
        }

        if ["ready", "delivered", "served"].contains(o.status) {
            Button(busy ? "กำลังบันทึก…" : "ได้รับอาหารแล้ว") {
                Task {
                    busy = true
                    defer { busy = false }
                    do {
                        let _: EmptyResponse = try await APIClient.shared.post("/orders/\(orderId)/received")
                        await load()
                    } catch { self.error = error.localizedDescription }
                }
            }
            .buttonStyle(PrimaryButtonStyle())
            .disabled(busy)
        }

        if o.status == "completed" { ReviewBlock(orderId: orderId) }

        VStack(alignment: .leading, spacing: 8) {
            Text("รายการ").font(.kHeadline)
            ForEach(d.items) { it in
                HStack(alignment: .top) {
                    Text("\(it.qty)×").foregroundStyle(Theme.muted)
                    VStack(alignment: .leading) {
                        Text(it.name)
                        if let t = it.optionsText, !t.isEmpty { Text(t).font(.kFootnote).foregroundStyle(Theme.muted) }
                        if let n = it.note, !n.isEmpty { Text("หมายเหตุ: \(n)").font(.kFootnote).foregroundStyle(Theme.muted) }
                    }
                    Spacer()
                    Text(baht(it.price * it.qty))
                }
            }
            Divider()
            if (o.deliveryFee ?? 0) > 0 { line("ค่าส่ง", baht(o.deliveryFee ?? 0)) }
            if let p = o.promoDiscount, p > 0 { line(o.promoText ?? "โปรร้าน", "-\(baht(p))") }
            if let disc = o.discount, disc > 0 { line("ส่วนลด \(o.discountCode ?? "")", "-\(baht(disc))") }
            HStack {
                Text("รวม").font(.kHeadline)
                Spacer()
                Text(baht(o.total)).font(.kHeadline).foregroundStyle(Theme.ink)
            }
            if let note = o.deliveryNote, !note.isEmpty { Text("ที่ส่ง: \(note)").font(.kFootnote).foregroundStyle(Theme.muted) }
            if let t = o.tableLabel { Text("โต๊ะ \(t)").font(.kFootnote).foregroundStyle(Theme.muted) }
        }
        .card()

        if let lat = d.shop.lat, let lng = d.shop.lng, o.method != "delivery",
           let url = URL(string: "http://maps.apple.com/?daddr=\(lat),\(lng)") {
            Link(destination: url) { Label("นำทางไปร้าน", systemImage: "map") }
                .frame(maxWidth: .infinity)
        }
    }

    private func line(_ a: String, _ b: String) -> some View {
        HStack { Text(a); Spacer(); Text(b) }.font(.kSubheadline)
    }

    private func statusColor(_ s: String) -> Color {
        switch s {
        case "cancelled", "rejected": return Theme.bad
        case "completed", "ready", "delivered", "served": return Theme.ok
        default: return Theme.brandDark
        }
    }

    private func load() async {
        do {
            data = try await APIClient.shared.get("/orders/\(orderId)")
            error = nil
        } catch {
            if data == nil { self.error = error.localizedDescription }
        }
    }
}

// MARK: - จ่ายพร้อมเพย์

/// QR พร้อมเพย์ของออเดอร์ (SVG จาก /orders/:id/qr.svg ต้องแนบ token) + นับถอยหลัง + แนบสลิป
struct PromptPayBlock: View {
    let detail: OrderDetail
    let left: Int
    let onDone: () -> Void
    @State private var svg: String?
    @State private var pick: PhotosPickerItem?
    @State private var busy: String?
    @State private var error: String?

    private var qrLive: Bool { detail.order.status == "pending_payment" && left > 0 }

    var body: some View {
        VStack(spacing: 12) {
            if qrLive {
                HStack {
                    Text("QR หมดอายุใน").font(.kSubheadline).foregroundStyle(Theme.warn)
                    Spacer()
                    Text(String(format: "%02d:%02d", left / 60, left % 60)).font(.kTitle2.monospacedDigit().bold()).foregroundStyle(Theme.warn)
                }
                .padding(12)
                .background(Theme.warnBg, in: RoundedRectangle(cornerRadius: Theme.radius))
                Text("ยอดชำระ \(baht(detail.order.total))").font(.kTitle3.bold())
                ZStack {
                    if let svg { SVGView(svg: svg) } else { ProgressView() }
                }
                .frame(width: 240, height: 240)
                .accessibilityLabel("QR พร้อมเพย์ ยอด \(baht(detail.order.total))")
                if let name = detail.shop.promptpayName { Text("ชื่อบัญชี: \(name)").font(.kSubheadline) }
                if let hint = detail.promptpayHint { Text("พร้อมเพย์ \(hint)").font(.kFootnote).foregroundStyle(Theme.muted) }
                Text("แคปหน้าจอ QR แล้วสแกนจ่ายในแอปธนาคาร จากนั้นแนบสลิปที่นี่").font(.kFootnote).foregroundStyle(Theme.muted).multilineTextAlignment(.center)
            } else {
                NoteBox(text: "QR หมดอายุแล้ว ถ้าโอนไปแล้วแนบสลิปได้เลย ระบบดูจากเวลาโอนบนสลิป", tone: .warn)
            }
            PhotosPicker(selection: $pick, matching: .images) {
                Label(busy ?? "แนบสลิป", systemImage: "paperclip")
                    .frame(maxWidth: .infinity, minHeight: 52)
            }
            .buttonStyle(.borderedProminent)
            .disabled(busy != nil)
            ErrorBanner(message: error)
        }
        .frame(maxWidth: .infinity)
        .card()
        .task(id: qrLive) {
            guard qrLive, svg == nil else { return }
            if let (data, _) = try? await APIClient.shared.raw("/orders/\(detail.order.id)/qr.svg") { svg = String(data: data, encoding: .utf8) }
        }
        .onChange(of: pick) { _, item in
            guard let item else { return }
            Task { await upload(item) }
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
            // ต้องอ่าน QR บนสลิปได้ (เซิร์ฟเวอร์ใช้ข้อมูล QR อ้างอิง)
            guard let qr = SlipReader.readQR(image) else {
                throw APIError(status: 0, message: "อ่าน QR บนสลิปไม่ได้ ใช้รูปสลิปเต็มที่บันทึกจากแอปธนาคาร (ไม่ครอป ไม่ถ่ายจากจอ)", code: nil, needs: false)
            }
            busy = "กำลังส่งสลิป…"
            try await APIClient.shared.uploadSlip(orderId: detail.order.id, jpeg: SlipReader.compress(image), qr: qr)
            onDone()
        } catch {
            self.error = error.localizedDescription
        }
    }
}

/// อ่าน QR บนสลิปด้วย Vision + ย่อรูปก่อนส่ง
enum SlipReader {
    static func readQR(_ image: UIImage) -> String? {
        guard let cg = image.cgImage else { return nil }
        let request = VNDetectBarcodesRequest()
        request.symbologies = [.qr]
        try? VNImageRequestHandler(cgImage: cg, options: [:]).perform([request])
        return request.results?.compactMap(\.payloadStringValue).first
    }

    /// ด้านยาวไม่เกิน 1600px · JPEG 0.8
    static func compress(_ image: UIImage) -> Data {
        let maxSide: CGFloat = 1600
        let scale = min(1, maxSide / max(image.size.width, image.size.height))
        let size = CGSize(width: image.size.width * scale, height: image.size.height * scale)
        let resized = UIGraphicsImageRenderer(size: size).image { _ in image.draw(in: CGRect(origin: .zero, size: size)) }
        return resized.jpegData(compressionQuality: 0.8) ?? Data()
    }
}

/// แสดง SVG (QR) ด้วย WKWebView
struct SVGView: UIViewRepresentable {
    let svg: String
    func makeUIView(context: Context) -> WKWebView {
        let v = WKWebView()
        v.isOpaque = false
        v.backgroundColor = .clear
        v.scrollView.isScrollEnabled = false
        return v
    }
    func updateUIView(_ view: WKWebView, context: Context) {
        let html = "<html><head><meta name='viewport' content='width=device-width,initial-scale=1'><style>html,body{margin:0;background:#fff}svg{width:100%;height:100%}</style></head><body>\(svg)</body></html>"
        view.loadHTMLString(html, baseURL: nil)
    }
}

// MARK: - จ่ายตรงกับร้าน (เป๋าตัง)

struct PayShopBlock: View {
    let orderId: String
    let total: Int
    let claimed: Bool
    let onDone: () -> Void
    @State private var image: UIImage?
    @State private var busy = false
    @State private var error: String?

    var body: some View {
        VStack(spacing: 12) {
            Text("จ่ายในแอปเป๋าตัง \(baht(total))").font(.kTitle3.bold())
            if let image {
                Image(uiImage: image).resizable().scaledToFit().frame(maxHeight: 260)
            } else {
                ProgressView().frame(height: 120)
            }
            Text("สแกน QR ถุงเงินของร้านในแอปเป๋าตัง (ใช้สิทธิรัฐได้) แล้วกดปุ่มด้านล่าง ร้านจะเช็กยอดก่อนเริ่มทำ")
                .font(.kFootnote).foregroundStyle(Theme.muted).multilineTextAlignment(.center)
            Button(busy ? "กำลังแจ้งร้าน…" : "จ่ายในเป๋าตังแล้ว") {
                Task {
                    busy = true
                    defer { busy = false }
                    do {
                        let _: EmptyResponse = try await APIClient.shared.post("/orders/\(orderId)/paid-at-shop")
                        onDone()
                    } catch { self.error = error.localizedDescription }
                }
            }
            .buttonStyle(PrimaryButtonStyle())
            .disabled(busy || claimed)
            ErrorBanner(message: error)
        }
        .card()
        .task {
            if let (data, _) = try? await APIClient.shared.raw("/orders/\(orderId)/payshop-qr") { image = UIImage(data: data) }
        }
    }
}

// MARK: - ยกเลิก

struct CancelOrderView: View {
    let orderId: String
    let onDone: () -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var reason = ""
    @State private var busy = false
    @State private var error: String?
    private let reasons = ["สั่งผิด", "เปลี่ยนใจ", "รอนานเกินไป", "จ่ายเงินไม่ได้"]

    var body: some View {
        NavigationStack {
            Form {
                Section("เหตุผล (ไม่บังคับ)") {
                    ForEach(reasons, id: \.self) { r in
                        Button { reason = r } label: {
                            HStack { Text(r).foregroundStyle(Theme.ink); Spacer(); if reason == r { Image(systemName: "checkmark") } }
                        }
                    }
                    TextField("อื่น ๆ", text: $reason)
                }
                if let error { Section { ErrorBanner(message: error) } }
            }
            .navigationTitle("ยกเลิกออเดอร์")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("ปิด") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("ยกเลิกออเดอร์", role: .destructive) {
                        Task {
                            busy = true
                            defer { busy = false }
                            do {
                                let _: EmptyResponse = try await APIClient.shared.post("/orders/\(orderId)/cancel", json: ["reason": reason.isEmpty ? nil : reason])
                                onDone()
                                dismiss()
                            } catch { self.error = error.localizedDescription }
                        }
                    }
                    .disabled(busy)
                }
            }
        }
        .presentationDetents([.medium])
        .solidSheet()
    }
}

// MARK: - รีวิว

struct ReviewBlock: View {
    let orderId: String
    @State private var rating = 0
    @State private var text = ""
    @State private var sent = false
    @State private var error: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(sent ? "ขอบคุณสำหรับรีวิว" : "ให้คะแนนร้านนี้").font(.kHeadline)
            HStack {
                ForEach(1...5, id: \.self) { i in
                    Button { if !sent { rating = i } } label: {
                        Image(systemName: i <= rating ? "star.fill" : "star").font(.kTitle2).foregroundStyle(Color(hex: 0xF59E0B))
                    }
                    .accessibilityLabel("\(i) ดาว")
                }
            }
            if !sent {
                TextField("เล่าให้ร้านฟังหน่อย (ไม่บังคับ)", text: $text, axis: .vertical).lineLimit(2...4)
                Button("ส่งรีวิว") {
                    Task {
                        do {
                            let _: EmptyResponse = try await APIClient.shared.post("/orders/\(orderId)/review", json: ["rating": rating, "body": text])
                            sent = true
                        } catch { self.error = error.localizedDescription }
                    }
                }
                .disabled(rating == 0)
            }
            ErrorBanner(message: error)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .card()
        .task {
            struct Existing: Decodable { struct R: Decodable { let rating: Int; let body: String? }; let review: R? }
            if let r = try? await APIClient.shared.get("/orders/\(orderId)/review", as: Existing.self).review {
                rating = r.rating
                text = r.body ?? ""
                sent = true
            }
        }
    }
}

// MARK: - แชท

struct ChatView: View {
    let orderId: String
    let shopId: String
    let shopName: String
    @Environment(\.dismiss) private var dismiss
    @State private var blocked = false
    @State private var reporting: ChatMessage?
    @State private var reportAll = false
    @State private var confirmBlock = false
    @State private var messages: [ChatMessage] = []
    @State private var open = true
    @State private var note: String?
    @State private var text = ""
    @State private var error: String?

    var body: some View {
        NavigationStack {
            ScrollViewReader { proxy in
                ScrollView {
                    LazyVStack(spacing: 8) {
                        if let note { Text(note).font(.kFootnote).foregroundStyle(Theme.muted) }
                        if blocked {
                            NoteBox(text: "คุณบล็อกร้านนี้แล้ว ร้านส่งข้อความหาคุณไม่ได้ และข้อความเดิมจากร้านถูกซ่อน", tone: .info)
                        }
                        ForEach(messages) { m in
                            HStack {
                                if m.mine { Spacer(minLength: 40) }
                                Text(m.body)
                                    .padding(10)
                                    .foregroundStyle(m.mine ? Theme.onInk : Theme.ink)
                                    .background(m.mine ? Theme.ink : Theme.surface, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                                if !m.mine { Spacer(minLength: 40) }
                            }
                            .contextMenu {
                                if !m.mine {
                                    Button("แจ้งข้อความนี้", systemImage: "exclamationmark.bubble") { reporting = m }
                                }
                            }
                            .id(m.id)
                        }
                    }
                    .padding()
                }
                .onChange(of: messages.count) { _, _ in
                    if let last = messages.last { proxy.scrollTo(last.id, anchor: .bottom) }
                }
            }
            .background(Theme.bgSoft)
            .safeAreaInset(edge: .bottom) {
                VStack(spacing: 4) {
                    ErrorBanner(message: error)
                    HStack {
                        TextField(open ? "พิมพ์ข้อความถึงร้าน" : "แชทปิดแล้ว", text: $text)
                            .textFieldStyle(.roundedBorder)
                            .disabled(!open)
                        Button("ส่ง") { Task { await send() } }
                            .disabled(!open || text.trimmingCharacters(in: .whitespaces).isEmpty)
                    }
                }
                .padding()
                .background(.bar)
            }
            .navigationTitle(shopName)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("ปิด") { dismiss() } }
                ToolbarItem(placement: .topBarTrailing) {
                    Menu {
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
            .task {
                while !Task.isCancelled {
                    await load()
                    try? await Task.sleep(nanoseconds: 4_000_000_000)
                }
            }
        }
    }

    private func load() async {
        guard let r = try? await APIClient.shared.get("/orders/\(orderId)/messages", as: ChatResponse.self) else { return }
        messages = r.messages
        open = r.open
        note = r.closesNote
        blocked = r.blocked ?? blocked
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

    private func send() async {
        let body = text.trimmingCharacters(in: .whitespacesAndNewlines)
        do {
            let _: EmptyResponse = try await APIClient.shared.post("/orders/\(orderId)/messages", json: ["body": body])
            text = ""
            error = nil
            await load()
        } catch {
            self.error = error.localizedDescription
        }
    }
}
