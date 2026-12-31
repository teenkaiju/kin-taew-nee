import CoreImage.CIFilterBuiltins
import CoreLocation
import Photos
import PhotosUI
import SwiftUI

// MARK: - ปุ่มในแผง +

struct AttachTile: View {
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

// MARK: - เลือกออเดอร์ที่จะส่ง

struct OrderPickerSheet: View {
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

struct AddMenuSheet: View {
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

struct PickupPointSheet: View {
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

// MARK: - จ่ายส่วนเพิ่ม

struct PayExtraSheet: View {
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

    /// ออเดอร์จบแล้ว: ไม่มี QR ให้จ่าย มีแต่แนบสลิปของที่โอนไปแล้ว
    private var late: Bool { extra.canSlip == true }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 14) {
                    Text(baht(extra.amount)).font(.kLargeTitle.monospacedDigit())
                    if late {
                        NoteBox(text: "ออเดอร์จบแล้ว แนบสลิปเฉพาะที่โอนไปแล้ว ถ้ายังไม่ได้โอน ไม่ต้องจ่ายเพิ่ม")
                    } else {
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
                    }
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
            .navigationTitle(late ? "แนบสลิปส่วนเพิ่ม" : "จ่ายส่วนเพิ่ม")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("ปิด") { dismiss() } } }
            .safeAreaInset(edge: .bottom) {
                HStack(spacing: 10) {
                    if !late {
                        Button { Task { await saveQR() } } label: { Label("บันทึก QR", systemImage: "square.and.arrow.down") }
                            .buttonStyle(PrimaryButtonStyle())
                            .disabled(qr == nil)
                    }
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
            .task { if !late { await loadQR() } }
        }
        .solidSheet()
    }

    private func loadQR() async {
        do {
            let r = try await PayQR.load(orderId, extra.id)
            name = r.name
            qr = r.image
        } catch {
            self.error = error.localizedDescription
        }
    }

    private func saveQR() async {
        guard let qr else { return }
        switch await PayQR.save(qr) {
        case .saved: (saved, photoDenied) = (true, false)
        case .denied: photoDenied = true
        case .failed: error = "บันทึกรูปไม่สำเร็จ ลองแคปหน้าจอแทน"
        }
    }

    private func upload(_ item: PhotosPickerItem) async {
        error = nil
        busy = "กำลังอ่านสลิป…"
        defer { busy = nil; pick = nil }
        do {
            try await ExtraSlip.send(item, orderId, extra.id) { busy = "กำลังส่งสลิป…" }
            onDone()
            dismiss()
        } catch {
            self.error = error.localizedDescription
        }
    }
}

/// แนบสลิปของส่วนเพิ่ม: อ่าน QR บนสลิปในเครื่องก่อนส่ง · sending = อ่านผ่านแล้ว กำลังส่ง
enum ExtraSlip {
    @MainActor
    static func send(_ item: PhotosPickerItem, _ orderId: String, _ extraId: String, sending: () -> Void) async throws {
        guard let raw = try await item.loadTransferable(type: Data.self), let image = UIImage(data: raw) else {
            throw APIError(status: 0, message: "เปิดรูปไม่ได้", code: nil, needs: false)
        }
        guard let code = SlipReader.readQR(image) else {
            throw APIError(status: 0, message: "อ่าน QR บนสลิปไม่ได้ ใช้รูปสลิปเต็มที่บันทึกจากแอปธนาคาร (ไม่ครอป ไม่ถ่ายจากจอ)", code: nil, needs: false)
        }
        sending()
        try await APIClient.shared.uploadSlip(path: "/orders/\(orderId)/extras/\(extraId)/slip", image: ImageEncoder.slip(image), qr: code)
    }
}

/// วาด QR พร้อมเพย์จากข้อความที่เซิร์ฟเวอร์ส่งมา (ส่วนเพิ่มในแชท และส่วนที่โอนขาด)
enum PayQR {
    private struct Response: Decodable { let payload: String; let promptpayName: String? }
    enum Saved { case saved, denied, failed }

    /// QR ยอดส่วนเพิ่ม เข้าพร้อมเพย์ปัจจุบันของร้าน
    static func load(_ orderId: String, _ extraId: String) async throws -> (image: UIImage?, name: String?) {
        let r = try await APIClient.shared.get("/orders/\(orderId)/extras/\(extraId)/qr", as: Response.self)
        return (image(r.payload), r.promptpayName)
    }

    /// บันทึก QR ลงคลังรูป (ขอสิทธิ์แบบเพิ่มรูปอย่างเดียว ไม่อ่านรูปอื่นในเครื่อง)
    static func save(_ qr: UIImage) async -> Saved {
        let status = await PHPhotoLibrary.requestAuthorization(for: .addOnly)
        guard status == .authorized || status == .limited else { return .denied }
        do {
            try await PHPhotoLibrary.shared().performChanges { _ = PHAssetChangeRequest.creationRequestForAsset(from: qr) }
            return .saved
        } catch { return .failed }
    }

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
