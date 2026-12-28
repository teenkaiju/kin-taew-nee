import Photos
import PhotosUI
import SwiftUI

// ส่วนเสริมของหน้าออเดอร์ให้ตรงกับเว็บ (FEATURES.md): คืนเงิน · ข้อพิพาท · คิว · สลิปช้า · โทร/แชท · สั่งซ้ำ · โต๊ะ · ใบเสร็จ · บันทึก QR

/// สลิปค้างตรวจนานเท่านี้ (นาที) แสดงทางเลือกให้ลูกค้า
private let slipSlowMin = 15

let refundBanks = ["กสิกรไทย", "ไทยพาณิชย์", "กรุงเทพ", "กรุงไทย", "กรุงศรี", "ทหารไทยธนชาต", "ออมสิน", "ธ.ก.ส.", "อื่น ๆ"]

func queueLabel(_ no: Int) -> String { String(format: "%02d", no) }

/// บันทึกรูปลงคลังรูป (ขอสิทธิ์แบบเพิ่มรูปอย่างเดียว ไม่อ่านรูปอื่นในเครื่อง)
enum PhotoSaver {
    static func save(_ image: UIImage) async -> Bool {
        let status = await PHPhotoLibrary.requestAuthorization(for: .addOnly)
        guard status == .authorized || status == .limited else { return false }
        do {
            try await PHPhotoLibrary.shared().performChanges { _ = PHAssetChangeRequest.creationRequestForAsset(from: image) }
            return true
        } catch { return false }
    }
}

/// ปุ่มบันทึกรูป QR (แอปธนาคาร/เป๋าตังสแกนจากอัลบั้มได้)
struct SaveImageButton: View {
    let title: String
    let image: () async -> UIImage?
    @State private var note: String?
    var body: some View {
        VStack(spacing: 4) {
            Button(title) {
                Task {
                    guard let img = await image() else { note = "สร้างรูปไม่สำเร็จ แคปหน้าจอแทนได้"; return }
                    note = await PhotoSaver.save(img) ? "บันทึกรูปแล้ว เปิดแอปธนาคารแล้วสแกนจากรูปได้เลย" : "บันทึกไม่สำเร็จ เปิดสิทธิ์ได้ที่ การตั้งค่า > กินแถวนี้ > รูปภาพ หรือแคปหน้าจอแทน"
                }
            }
            .font(.kCallout.weight(.semibold))
            .foregroundStyle(Theme.brand)
            if let note { Text(note).font(.kFootnote).foregroundStyle(Theme.muted).multilineTextAlignment(.center) }
        }
    }
}

/// วาด view เป็นรูป (โหมดสว่างเสมอ ให้รูปอ่านง่ายบนพื้นขาว)
@MainActor
func snapshot<V: View>(_ view: V, width: CGFloat) -> UIImage? {
    let r = ImageRenderer(content: view.frame(width: width).environment(\.colorScheme, .light))
    r.scale = 3
    return r.uiImage
}

// MARK: - คืนเงิน

/// กรอกบัญชีรับเงินคืน → รอร้านโอน → ร้านแจ้งโอนแล้ว (ดูสลิป กดได้รับ/ยังไม่ได้รับ) → เสร็จ/แอดมินตรวจ
struct RefundBlock: View {
    let detail: OrderDetail
    let onChange: () -> Void
    @EnvironmentObject private var session: Session
    @State private var channel = "promptpay"
    @State private var accountNo = ""
    @State private var accountName = ""
    @State private var bank = refundBanks[0]
    @State private var save = false
    @State private var saved: SavedRefundAccount?
    @State private var useSaved = false
    @State private var disputeNote = ""
    @State private var askDispute = false
    @State private var busy = false
    @State private var error: String?
    @State private var slip: UIImage?

    private var refund: OrderDetail.Refund? { detail.refund }
    private var canSave: Bool { session.user != nil && session.user?.isDemo != true }
    private var orderId: String { detail.order.id }
    private func channelText(_ ch: String?) -> String { ch == "bank" ? "บัญชีธนาคาร" : "พร้อมเพย์" }

    var body: some View {
        if let r = refund {
            Group {
                switch r.status {
                case "awaiting_info": infoForm(r)
                case "awaiting_transfer":
                    VStack(alignment: .leading, spacing: 10) {
                        header(r)
                        NoteBox(text: "ส่งข้อมูลแล้ว: \(channelText(r.channel)) \(r.accountHint ?? "") · รอร้านโอนและแนบสลิป")
                    }
                case "sent": sent(r)
                default:
                    VStack(alignment: .leading, spacing: 10) {
                        header(r)
                        NoteBox(text: r.status == "done" ? "คืนเงินเรียบร้อย" : "แอดมินกำลังตรวจสอบเรื่องคืนเงิน", tone: r.status == "done" ? .ok : .warn)
                    }
                }
            }
            .task(id: r.status) { await loadSaved(r) }
            .confirm("แจ้งแอดมินว่ายังไม่ได้รับเงินคืน?", isPresented: $askDispute) {
                Button("ส่งให้ทีมงาน") { run { let _: EmptyResponse = try await APIClient.shared.post("/orders/\(orderId)/refund-not-received", json: ["note": disputeNote]) } }
            }
        }
    }

    private func header(_ r: OrderDetail.Refund) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(r.reason).font(.kCallout).foregroundStyle(Theme.bad)
            Text("คืน \(baht(r.amount))").font(.kTitle.bold()).foregroundStyle(Theme.bad)
            if r.status == "awaiting_transfer", let dl = r.deadlineAt {
                Text("ร้านต้องโอนคืนภายใน \(max(0, Int(((Double(dl) - Date().timeIntervalSince1970) / 3600).rounded()))) ชม.").font(.kFootnote).foregroundStyle(Theme.bad)
            }
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Theme.badBg, in: RoundedRectangle(cornerRadius: Theme.radius))
    }

    @ViewBuilder
    private func infoForm(_ r: OrderDetail.Refund) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(r.reason).font(.kTitle3)
            Text("คุณจะได้เงินคืน \(baht(r.amount))").font(.kCallout).foregroundStyle(Theme.muted)
            Text("ร้านต้องโอนคืนภายใน 24 ชม. หลังได้ข้อมูล").font(.kFootnote).foregroundStyle(Theme.muted)
            Text("รับเงินคืนทางไหน").font(.kHeadline)
            if useSaved, let s = saved {
                VStack(alignment: .leading, spacing: 2) {
                    Text((s.channel == "bank" ? "บัญชีธนาคาร · \(s.bank ?? "")" : "พร้อมเพย์") + " " + (s.accountHint ?? "")).font(.kCallout)
                    Text(s.accountName).font(.kFootnote).foregroundStyle(Theme.muted)
                    Text("บัญชีที่บันทึกไว้").font(.kFootnote).foregroundStyle(Theme.muted)
                }
                .padding(12)
                .frame(maxWidth: .infinity, alignment: .leading)
                .overlay(RoundedRectangle(cornerRadius: 12).stroke(Theme.ink, lineWidth: 1.5))
                Button("ใช้บัญชีอื่น") { useSaved = false }.foregroundStyle(Theme.brand)
            } else {
                Picker("ช่องทางรับเงินคืน", selection: $channel) {
                    Text("พร้อมเพย์").tag("promptpay")
                    Text("บัญชีธนาคาร").tag("bank")
                }
                .pickerStyle(.segmented)
                if channel == "bank" {
                    Picker("ธนาคาร", selection: $bank) { ForEach(refundBanks, id: \.self) { Text($0).tag($0) } }
                }
                TextField(channel == "promptpay" ? "เบอร์โทรหรือเลขบัตรที่ผูกพร้อมเพย์" : "เลขบัญชี", text: $accountNo)
                    .keyboardType(.numberPad)
                    .textFieldStyle(.roundedBorder)
                Text("เข้ารหัสไว้ และลบเมื่อได้รับเงินแล้ว").font(.kFootnote).foregroundStyle(Theme.muted)
                TextField("ชื่อบัญชี (ชื่อ-นามสกุล ตามบัญชี)", text: $accountName).textFieldStyle(.roundedBorder)
                if canSave {
                    Toggle(saved != nil ? "บันทึกไว้ใช้ครั้งหน้า (แทนบัญชีเดิม)" : "บันทึกไว้ใช้ครั้งหน้า", isOn: $save).font(.kCallout)
                    if save { Text("เก็บแบบเข้ารหัสในบัญชีของคุณ ลบได้ที่หน้าบัญชี").font(.kFootnote).foregroundStyle(Theme.muted) }
                }
                if let s = saved { Button("ใช้บัญชีที่บันทึกไว้ \(s.accountHint ?? "")") { useSaved = true }.foregroundStyle(Theme.brand) }
            }
            NoteBox(text: "ร้านเห็นข้อมูลนี้เฉพาะตอนโอนคืนออเดอร์นี้ และระบบลบทิ้งเมื่อปิดเรื่อง")
            ErrorBanner(message: error)
            Button("ส่งให้ร้านโอนคืน") {
                run {
                    let body: [String: Any?] = useSaved && saved != nil ? ["use_saved": true]
                        : ["channel": channel, "account_no": accountNo, "account_name": accountName, "bank": bank, "save": canSave && save]
                    let _: EmptyResponse = try await APIClient.shared.post("/orders/\(orderId)/refund-info", json: body)
                }
            }
            .buttonStyle(PrimaryButtonStyle(orange: true))
            .disabled(busy || !((useSaved && saved != nil) || (!accountNo.isEmpty && !accountName.isEmpty)))
            NavigationLink(value: Route.shop(detail.shop.id)) { Text("เลือกเมนูอื่นจากร้านนี้").foregroundStyle(Theme.brand) }
                .frame(maxWidth: .infinity)
        }
        .card()
    }

    @ViewBuilder
    private func sent(_ r: OrderDetail.Refund) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("ร้านแจ้งว่าโอนคืนแล้ว").font(.kSubheadline).foregroundStyle(Theme.muted)
            Text(baht(r.amount)).font(.kLargeTitle)
            if r.bankCheck == "ok" { Label("ธนาคารยืนยันว่าโอนเข้าบัญชีที่คุณให้ไว้แล้ว", systemImage: "checkmark.circle.fill").font(.kFootnote).foregroundStyle(Theme.ok) }
            if r.bankCheck == "account" { NoteBox(text: "ธนาคารแจ้งว่าปลายทางไม่ตรงกับบัญชีที่คุณให้ไว้ เช็กเงินเข้าก่อนกดยืนยัน", tone: .warn) }
            if let hint = r.accountHint { Text("เข้า\(channelText(r.channel)) \(hint)").font(.kFootnote).foregroundStyle(Theme.muted) }
            if r.hasSlip == true {
                if let slip {
                    Image(uiImage: slip).resizable().scaledToFit().frame(maxHeight: 320).clipShape(RoundedRectangle(cornerRadius: 12))
                        .accessibilityLabel("สลิปโอนคืนจากร้าน")
                    SaveImageButton(title: "บันทึกรูปสลิป") { slip }
                } else {
                    ProgressView().frame(maxWidth: .infinity)
                        .task { if let (data, _) = try? await APIClient.shared.raw("/orders/\(orderId)/refund-slip") { slip = UIImage(data: data) } }
                }
            }
            NoteBox(text: "ถ้าไม่กดภายใน 3 วัน ระบบจะถือว่าได้รับแล้ว แล้วลบเลขบัญชีของคุณออกจากระบบ")
            Text("ยังไม่ได้รับเงิน?").font(.kHeadline)
            TextField("เล่าให้ทีมงานฟัง เช่น เช็กแอปธนาคารแล้วไม่มีเงินเข้า", text: $disputeNote, axis: .vertical)
                .lineLimit(3...6)
                .textFieldStyle(.roundedBorder)
                .onChange(of: disputeNote) { _, v in if v.count > 500 { disputeNote = String(v.prefix(500)) } }
            ErrorBanner(message: error)
            Button("ได้รับเงินคืนแล้ว") { run { let _: EmptyResponse = try await APIClient.shared.post("/orders/\(orderId)/refund-received") } }
                .buttonStyle(PrimaryButtonStyle())
                .disabled(busy)
            Button("ยังไม่ได้รับ ส่งให้ทีมงาน") { askDispute = true }
                .frame(maxWidth: .infinity)
                .disabled(busy)
        }
        .card()
    }

    private func loadSaved(_ r: OrderDetail.Refund) async {
        guard r.status == "awaiting_info", canSave, saved == nil,
              let s = try? await APIClient.shared.get("/account/refund-account", as: SavedRefundResponse.self).saved else { return }
        saved = s
        useSaved = true
        // เปลี่ยนไปกรอกบัญชีอื่น: เติมช่องทาง ธนาคาร ชื่อบัญชีไว้ให้ (เลขบัญชีกรอกใหม่)
        channel = s.channel
        if let b = s.bank { bank = b }
        accountName = s.accountName
    }

    private func run(_ block: @escaping () async throws -> Void) {
        Task {
            busy = true
            error = nil
            defer { busy = false }
            do { try await block(); onChange() } catch { self.error = error.localizedDescription }
        }
    }
}

// MARK: - ข้อพิพาท

/// ข้อพิพาทเรื่องเงิน: ให้เจ้าของสลิปกดยินยอมให้แอดมินดูสลิปเฉพาะเรื่องนี้
struct DisputeCard: View {
    let orderId: String
    let dispute: DisputeResponse.Dispute
    let reload: () async -> Void
    @State private var ask = false

    var body: some View {
        let d = dispute
        return VStack(alignment: .leading, spacing: 6) {
            Text(d.kind == "payment_not_received" ? "ร้านแจ้งว่าไม่ได้รับเงิน" : "ลูกค้าแจ้งว่ายังไม่ได้เงินคืน").font(.kHeadline).foregroundStyle(Theme.warn)
            Text("แอดมินกำลังตรวจเรื่องนี้ แอดมินมองไม่เห็นข้อมูลเงินของคุณ เว้นแต่คุณยินยอมให้ดูสลิปของออเดอร์นี้เท่านั้น").font(.kFootnote)
            if d.slipShared {
                Text("✓ ยินยอมให้แอดมินดูสลิปแล้ว (หมดสิทธิ์ดูเมื่อปิดเรื่อง)").font(.kFootnote).foregroundStyle(Theme.ok)
            } else if d.canShare {
                Button("ยินยอมให้แอดมินดูสลิป") { ask = true }.buttonStyle(.bordered)
            }
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Theme.warnBg, in: RoundedRectangle(cornerRadius: Theme.radius))
        .confirm("ให้แอดมินดูสลิปของออเดอร์นี้เพื่อตัดสินเรื่องนี้?", isPresented: $ask) {
            Button("ยินยอม") {
                Task {
                    let _: EmptyResponse? = try? await APIClient.shared.post("/orders/\(orderId)/dispute/share-slip")
                    await reload()
                }
            }
        }
    }
}

// MARK: - คิว · สลิป · ติดต่อร้าน · สั่งซ้ำ · โต๊ะ

/// เลขคิวตัวใหญ่ + ก่อนหน้าอีกกี่คิว/รอสลิปมากี่นาที + คิวที่ร้านเรียกล่าสุด
struct QueueHero: View {
    let detail: OrderDetail
    var body: some View {
        let o = detail.order
        if let q = detail.queue, let no = q.no {
            let slipWaiting = o.status == "slip_review" && q.slipWaitMin != nil
            VStack(spacing: 4) {
                Text("เลขคิวของคุณ").font(.kFootnote).foregroundStyle(Theme.muted)
                Text(queueLabel(no)).font(.kLargeTitle)
                Text(line(o, q, slipWaiting)).font(.kCallout.weight(.semibold)).multilineTextAlignment(.center)
                if let c = q.calling { Text("ร้านเรียกคิวล่าสุด \(queueLabel(c))").font(.kFootnote).foregroundStyle(Theme.muted) }
            }
            .padding(16)
            .frame(maxWidth: .infinity)
            .background(slipWaiting ? Theme.warnBg : Theme.brandTint, in: RoundedRectangle(cornerRadius: Theme.radius))
            .accessibilityElement(children: .combine)
        }
    }

    private func line(_ o: OrderDetail.Order, _ q: OrderDetail.QueueInfo, _ slipWaiting: Bool) -> String {
        if o.status == "ready" || o.status == "served" { return "ถึงคิวคุณแล้ว" }
        if slipWaiting {
            let m = q.slipWaitMin ?? 0
            return o.slipCheck?.autoPassed == true ? "สลิปผ่านแล้ว · รอร้านรับออเดอร์ \(m) นาที" : "รอร้านตรวจสลิป · ส่งมาแล้ว \(m) นาที"
        }
        return q.aheadText
    }
}

/// สลิปค้างตรวจนาน / ยอดในสลิปไม่ตรง / รอร้านยืนยันรับเงิน (เป๋าตัง)
struct SlipNotices: View {
    let detail: OrderDetail
    let onCancel: () -> Void
    var body: some View {
        let o = detail.order
        if o.status == "slip_review" {
            VStack(spacing: 10) {
                if o.payMethod != "payshop", let w = detail.queue?.slipWaitMin, w >= slipSlowMin {
                    VStack(alignment: .leading, spacing: 6) {
                        Text("ร้านยังไม่ได้ตรวจสลิป").font(.kHeadline).foregroundStyle(Theme.warn)
                        Text("เราแจ้งเตือนร้านซ้ำให้แล้ว · ทักร้านในแชท หรือยกเลิกเพื่อขอเงินคืนได้").font(.kFootnote)
                        Button("ยกเลิกและขอเงินคืน", action: onCancel).buttonStyle(.bordered)
                    }
                    .padding(14)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(Theme.warnBg, in: RoundedRectangle(cornerRadius: Theme.radius))
                }
                if let rest = o.slipCheck?.rest {
                    if rest.done != true { PayRestCard(orderId: o.id, rest: rest) }
                } else if let sc = o.slipCheck, sc.amountMatch == false, let read = sc.amountRead {
                    NoteBox(text: "ยอดในสลิปไม่ตรงกับยอดออเดอร์: สลิป \(baht(read)) · ต้องจ่าย \(baht(o.total)) ร้านจะเช็กแอปธนาคารแล้วตอบภายในไม่กี่นาที ถ้าโอนไม่ครบ โอนส่วนที่ขาดแล้วส่งรูปสลิปในแชท", tone: .warn)
                }
                if o.payMethod == "payshop" { NoteBox(text: "รอร้านยืนยันรับเงิน · ร้านเช็กยอดในแอปถุงเงิน แล้วกดยืนยัน") }
            }
        }
    }
}

/// โอนขาด: จ่ายเฉพาะส่วนที่เหลือแล้วแนบสลิปใบที่สอง (เว็บ: PayRest.tsx)
struct PayRestCard: View {
    let orderId: String
    let rest: OrderDetail.SlipCheck.Rest
    @State private var qr: UIImage?
    @State private var name: String?
    @State private var pick: PhotosPickerItem?
    @State private var busy: String?
    @State private var sentNow = false
    @State private var saved = false
    @State private var error: String?

    private struct QRResponse: Decodable { let payload: String; let promptpayName: String? }
    private var sent: Bool { sentNow || rest.sent == true }

    var body: some View {
        VStack(spacing: 10) {
            Text(sent ? "ส่งสลิปส่วนที่ขาดแล้ว" : "โอนมา \(baht(rest.paid)) ยังขาดอีก \(baht(rest.due))").font(.kHeadline).foregroundStyle(Theme.warn)
            Text(sent ? "ร้านกำลังเช็กยอดที่เหลือ ถ้าส่งผิดใบแนบใหม่ได้" : "จ่ายเฉพาะส่วนที่ขาด แล้วแนบสลิปใบใหม่").font(.kFootnote).multilineTextAlignment(.center)
            if !sent {
                if let qr {
                    Image(uiImage: qr).resizable().interpolation(.none).scaledToFit().frame(width: 200, height: 200).background(.white)
                        .clipShape(RoundedRectangle(cornerRadius: 12))
                        .accessibilityLabel("QR พร้อมเพย์ ยอด \(baht(rest.due))")
                    if let name { Text("ชื่อในแอปธนาคารต้องเป็น \(name) ไม่ตรงอย่าโอน").font(.kFootnote).multilineTextAlignment(.center) }
                    Button(saved ? "บันทึก QR แล้ว" : "บันทึก QR") { Task { await save(qr) } }.buttonStyle(.bordered)
                } else if error == nil {
                    ProgressView().frame(height: 200)
                }
            }
            PhotosPicker(selection: $pick, matching: .images) {
                Text(busy ?? (sent ? "แนบสลิปใหม่" : "แนบสลิปส่วนที่ขาด")).frame(maxWidth: .infinity)
            }
            .buttonStyle(PrimaryButtonStyle(orange: true))
            .disabled(busy != nil)
            ErrorBanner(message: error)
        }
        .padding(14)
        .frame(maxWidth: .infinity)
        .background(Theme.warnBg, in: RoundedRectangle(cornerRadius: Theme.radius))
        .task { await load() }
        .onChange(of: pick) { _, item in
            guard let item else { return }
            Task { await upload(item) }
        }
    }

    private func load() async {
        guard !sent, qr == nil else { return }
        do {
            let r = try await APIClient.shared.get("/orders/\(orderId)/rest-qr", as: QRResponse.self)
            name = r.promptpayName
            qr = PayQR.image(r.payload)
        } catch {
            self.error = error.localizedDescription
        }
    }

    private func save(_ image: UIImage) async {
        let status = await PHPhotoLibrary.requestAuthorization(for: .addOnly)
        guard status == .authorized || status == .limited else {
            error = "แอปยังไม่ได้รับอนุญาตให้บันทึกรูป แคปหน้าจอแทนได้"
            return
        }
        do {
            try await PHPhotoLibrary.shared().performChanges { _ = PHAssetChangeRequest.creationRequestForAsset(from: image) }
            saved = true
        } catch {
            self.error = "บันทึกรูปไม่สำเร็จ ลองแคปหน้าจอแทน"
        }
    }

    private func upload(_ item: PhotosPickerItem) async {
        error = nil
        busy = "กำลังอ่านสลิป…"
        defer { busy = nil; pick = nil }
        do {
            guard let raw = try await item.loadTransferable(type: Data.self) else { throw SlipReader.unreadable }
            try await SlipReader.send(raw, orderId: orderId, path: "/orders/\(orderId)/rest-slip") { busy = "กำลังส่งสลิป…" }
            sentNow = true
        } catch {
            self.error = error.localizedDescription
        }
    }
}

/// ปุ่มโทรหาร้าน + แชทกับร้าน
struct ContactRow: View {
    let detail: OrderDetail
    let onChat: () -> Void
    var body: some View {
        HStack(spacing: 8) {
            if let phone = detail.shop.phone, !phone.isEmpty, let url = URL(string: "tel:\(phone.filter { $0.isNumber || $0 == "+" })") {
                Link(destination: url) { Label("โทรหาร้าน", systemImage: "phone").frame(maxWidth: .infinity, minHeight: 44) }
                    .buttonStyle(.bordered)
            }
            Button(action: onChat) {
                let n = detail.chatUnread ?? 0
                Label(n > 0 ? "แชทกับร้าน (\(n))" : "แชทกับร้าน", systemImage: "bubble.left.and.bubble.right").frame(maxWidth: .infinity, minHeight: 44)
            }
            .buttonStyle(.bordered)
        }
        .tint(Theme.ink)
    }
}

/// สั่งซ้ำ: ใส่เมนูเดิมพร้อมตัวเลือกเดิมลงตะกร้า แล้วไปหน้ายืนยัน
struct ReorderBlock: View {
    let detail: OrderDetail
    @EnvironmentObject private var cart: CartStore
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            NavigationLink(value: Route.checkout(detail.shop.id)) {
                Text("สั่งซ้ำ").frame(maxWidth: .infinity, minHeight: 48)
            }
            .buttonStyle(.bordered)
            .tint(Theme.ink)
            .simultaneousGesture(TapGesture().onEnded { Self.fill(cart, detail) })
            Text("สั่งซ้ำ = ใส่เมนูเดิมพร้อมตัวเลือกเดิมลงตะกร้า ราคาคิดใหม่ตามเมนูปัจจุบัน").font(.kFootnote).foregroundStyle(Theme.muted)
        }
    }

    @MainActor
    static func fill(_ cart: CartStore, _ d: OrderDetail) {
        for i in d.items where !i.menuItemId.isEmpty {
            cart.addLine(shopId: d.shop.id, itemId: i.menuItemId, name: i.name, unitPrice: i.price, choices: i.choices ?? [],
                         choiceText: i.optionsText ?? "", note: i.note ?? "", qty: i.qty)
        }
    }
}

/// กินที่ร้านเป็นรอบ: ทุกรอบของโต๊ะนี้ แต่ละรอบจ่ายแยก + ยอดรวมทั้งโต๊ะ · สั่งเพิ่ม
struct TableRoundsCard: View {
    let detail: OrderDetail
    var body: some View {
        let rounds = detail.rounds ?? []
        if detail.order.method == "dinein", !rounds.isEmpty {
            let idx = rounds.firstIndex { $0.id == detail.order.id } ?? 0
            let total = rounds.filter { !["cancelled", "rejected"].contains($0.status) }.reduce(0) { $0 + $1.total }
            VStack(alignment: .leading, spacing: 8) {
                HStack {
                    Text("ที่สั่งไปแล้วในโต๊ะนี้").font(.kHeadline)
                    Spacer()
                    Text("รอบที่ \(idx + 1) จาก \(rounds.count)").font(.kFootnote).foregroundStyle(Theme.muted)
                }
                ForEach(Array(rounds.enumerated()), id: \.element.id) { i, r in
                    let current = r.id == detail.order.id
                    let row = HStack {
                        VStack(alignment: .leading) {
                            Text("รอบที่ \(i + 1) · #\(r.code)").font(.kCallout.weight(.semibold))
                            Text(Labels.status(r.status)).font(.kFootnote).foregroundStyle(Theme.muted)
                        }
                        Spacer()
                        Text(baht(r.total)).font(.kCallout)
                    }
                    .padding(12)
                    .overlay(RoundedRectangle(cornerRadius: 12).stroke(current ? Theme.ink : Theme.line, lineWidth: current ? 1.5 : 1))
                    if current { row } else { NavigationLink(value: Route.order(r.id)) { row }.buttonStyle(.plain) }
                }
                HStack { Text("รวมทั้งโต๊ะ").font(.kHeadline); Spacer(); Text(baht(total)).font(.kHeadline) }
                NoteBox(text: "สั่งเพิ่มแต่ละรอบจ่ายแยกกันด้วยพร้อมเพย์ ร้านเห็นทุกรอบในออเดอร์เดียวของโต๊ะนี้")
                if !detail.isTerminal {
                    NavigationLink(value: Route.shop(detail.shop.id)) { Text("สั่งเพิ่ม") }.buttonStyle(PrimaryButtonStyle())
                }
            }
            .card()
        }
    }
}

// MARK: - ใบเสร็จ

/// ใบเสร็จ: ดูในแอป · บันทึกเป็นรูป (วาดในเครื่อง) · แชร์
struct ReceiptView: View {
    let orderId: String
    @State private var data: OrderDetail?
    @State private var error: String?
    @State private var image: UIImage?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                ErrorBanner(message: error)
                if let d = data {
                    if d.order.hasReceipt {
                        ReceiptPaper(detail: d).card()
                        HStack(spacing: 8) {
                            SaveImageButton(title: "บันทึกเป็นรูป") { image }
                                .frame(maxWidth: .infinity)
                            if let img = image {
                                ShareLink(item: Image(uiImage: img), preview: SharePreview("ใบเสร็จ #\(d.order.code)", image: Image(uiImage: img))) {
                                    Label("แชร์", systemImage: "square.and.arrow.up").frame(maxWidth: .infinity)
                                }
                            }
                        }
                        Text("ใบเสร็จนี้ไม่ใช่ใบกำกับภาษี · ออกโดยแอปจากข้อมูลออเดอร์").font(.kFootnote).foregroundStyle(Theme.muted)
                    } else {
                        NoteBox(text: "ใบเสร็จออกได้หลังร้านยืนยันเงินเข้า")
                    }
                } else if error == nil {
                    ProgressView().frame(maxWidth: .infinity).padding(.top, 60)
                }
            }
            .padding()
            .frame(maxWidth: 520)
            .frame(maxWidth: .infinity)
        }
        .background(Theme.bgSoft)
        .navigationTitle(data.map { "ใบเสร็จ #\($0.order.code)" } ?? "ใบเสร็จ")
        .navigationBarTitleDisplayMode(.inline)
        .task {
            do {
                let d: OrderDetail = try await APIClient.shared.get("/orders/\(orderId)")
                data = d
                if d.order.hasReceipt { image = snapshot(ReceiptPaper(detail: d).padding(20).background(Color.white), width: 360) }
            } catch { self.error = error.localizedDescription }
        }
    }
}

/// เนื้อใบเสร็จ (ใช้ทั้งแสดงในแอปและวาดเป็นรูป · สีคงที่ให้รูปอ่านได้ทั้งโหมดสว่าง/มืด เมื่อวาดบนพื้นขาว)
struct ReceiptPaper: View {
    let detail: OrderDetail

    private static func when(_ s: Int) -> String {
        let f = DateFormatter()
        f.locale = Locale(identifier: "th_TH")
        f.dateFormat = "d MMM yyyy HH:mm"
        return f.string(from: Date(timeIntervalSince1970: TimeInterval(s)))
    }

    var body: some View {
        let o = detail.order
        VStack(alignment: .leading, spacing: 6) {
            Text(detail.shop.name).font(.kTitle3)
            if let p = detail.shop.phone { Text(p).font(.kFootnote).foregroundStyle(Theme.muted) }
            Divider()
            ForEach(detail.items) { i in
                HStack(alignment: .top) {
                    Text("\(i.name)\(i.optionsText.map { $0.isEmpty ? "" : " (\($0))" } ?? "") ×\(i.qty)")
                    Spacer()
                    Text(baht(i.price * i.qty))
                }
                .font(.kCallout)
            }
            if let f = o.deliveryFee, f > 0 { row("ค่าส่ง", baht(f)) }
            if let x = o.discount, x > 0 { row("ส่วนลดโค้ด", "−" + baht(x)) }
            if let x = o.promoDiscount, x > 0 { row("ส่วนลดโปรโมชัน", "−" + baht(x)) }
            Divider()
            HStack { Text("รวม"); Spacer(); Text(baht(o.total)) }.font(.kHeadline)
            Group {
                Text((o.payMethod == "payshop" ? "จ่ายผ่านเป๋าตัง" : "จ่ายด้วยพร้อมเพย์") + " · ร้านยืนยันเงินเข้า " + Self.when(o.paidAt ?? 0))
                Text(Labels.method(o.method) + ((o.queueNo ?? detail.queue?.no).map { " · คิว \(queueLabel($0))" } ?? "") + " · " + Labels.status(o.status))
                if let r = detail.refund { Text("คืนเงิน \(baht(r.amount)) · " + (r.status == "done" ? "คืนแล้ว" : "กำลังดำเนินการ")) }
                Text("สั่ง \(Self.when(o.createdAt))")
                Text("ไม่ใช่ใบกำกับภาษี · ออกโดยแอปกินแถวนี้จากข้อมูลออเดอร์")
            }
            .font(.kFootnote)
            .foregroundStyle(Theme.muted)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func row(_ a: String, _ b: String) -> some View { HStack { Text(a); Spacer(); Text(b) }.font(.kCallout) }
}
