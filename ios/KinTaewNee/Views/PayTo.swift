import SwiftUI

// ช่องทางโอนให้ร้าน (เจ้าของสั่ง 2 ม.ค. 2570 · #313) · ใช้กับ QR ออเดอร์ เก็บเงินเพิ่ม และโอนส่วนที่ขาด (ไม่ใช่ QR ถุงเงิน)
// กรอบ QR ตามมาตรฐานพร้อมเพย์: แถบน้ำเงิน Thai QR Payment โลโก้พร้อมเพย์ ชื่อบัญชี ยอด · ไอคอนกลาง QR 16% ขอบขาว · คู่กับเว็บ components/PayTo.tsx

/// วิธีที่ร้านเปิดไว้ · ไม่ส่งมา = QR อย่างเดียว · วิธีที่แอปรุ่นนี้ไม่รู้จักไม่แสดง
struct PayToInfo: Decodable {
    struct Number: Decodable { let no: String; let show: String; let name: String }
    struct Bank: Decodable { let bank: String; let logoUrl: String?; let no: String; let show: String; let name: String }
    let ways: [String]
    var qrName: String? = nil
    var promptpay: Number? = nil
    var bank: Bank? = nil
    static let onlyQR = PayToInfo(ways: ["qr"])
}

enum PayWay: String, CaseIterable, Identifiable {
    case qr, number, bank
    var id: String { rawValue }
    var title: String { switch self { case .qr: "QR"; case .number: "พร้อมเพย์"; case .bank: "เลขบัญชี" } }
}

/// เครื่องหมายบนกรอบ QR จากเซิร์ฟเวอร์ (แอดมินเปลี่ยนได้) · ยังไม่มีหรือโหลดไม่ได้ = ตัวหนังสือ
@MainActor
final class PayMarks: ObservableObject {
    static let shared = PayMarks()
    @Published private(set) var images: [String: UIImage] = [:]
    private struct Reply: Decodable { let marks: [String: String?] }
    private var loading = false

    func load() async {
        guard !loading, images.count < 3 else { return }
        loading = true
        defer { loading = false }
        guard let r = try? await APIClient.shared.fetch("/banks", as: Reply.self) else { return }
        for (k, path) in r.marks where images[k] == nil {
            guard let url = imageURL(path ?? nil) else { continue }
            let req = URLRequest(url: url, cachePolicy: .returnCacheDataElseLoad, timeoutInterval: 15)
            if let (data, _) = try? await URLSession.shared.data(for: req), let img = UIImage(data: data) { images[k] = img }
        }
    }
}

struct QRFrame: View {
    let qr: UIImage
    let amount: Int
    var name: String?
    var hint: String?
    /// บรรทัดล่างของรูปที่บันทึก: ชื่อร้านกับเลขออเดอร์
    var foot: String?
    var side: CGFloat = 236
    var marks: [String: UIImage]

    var body: some View {
        VStack(spacing: 0) {
            Group {
                if let m = marks["thaiqr"] { Image(uiImage: m).resizable().scaledToFit().frame(height: 32) } else {
                    Text("THAI QR PAYMENT").font(.noto(17, .headline, .bold)).foregroundStyle(.white)
                }
            }
            .frame(maxWidth: .infinity).frame(height: 54).background(Color(hex: 0x00427A))
            .accessibilityHidden(true)
            Group {
                if let m = marks["promptpay"] { Image(uiImage: m).resizable().scaledToFit().frame(height: 38) } else {
                    Text("พร้อมเพย์ PromptPay").font(.noto(17, .headline, .bold)).foregroundStyle(Color(hex: 0x00427A))
                }
            }
            .padding(.top, 12).padding(.bottom, 4)
            .accessibilityHidden(true)
            Image(uiImage: qr).interpolation(.none).resizable().scaledToFit().frame(width: side, height: side)
                .overlay {
                    if let m = marks["qricon"] {
                        // พื้นที่ QR จริงเล็กกว่ารูป (มีขอบขาว) · ไอคอน 16% ของรูปจึงไม่เกิน 7% ของพื้นที่ QR ที่ระดับ M กู้คืนได้
                        Image(uiImage: m).resizable().scaledToFit().frame(width: side * 0.14, height: side * 0.14).padding(3).background(.white)
                    }
                }
                .accessibilityLabel("QR พร้อมเพย์ ยอด \(baht(amount))")
            VStack(spacing: 0) {
                if let name, !name.isEmpty {
                    Text("ชื่อบัญชี").font(.kSubheadline).foregroundStyle(Self.soft)
                    Text(name).font(.noto(18, .headline, .bold)).multilineTextAlignment(.center)
                }
                if let hint { Text("พร้อมเพย์ลงท้าย \(hint.suffix(4))").font(.kSubheadline).foregroundStyle(Self.soft) }
                Text(Self.two(amount)).font(.noto(34, .largeTitle, .bold)).monospacedDigit().accessibilityLabel("ยอดชำระ \(baht(amount))")
                if let foot { Text(foot).font(.kSubheadline).foregroundStyle(Self.soft).padding(.top, 6) }
            }
            .foregroundStyle(Color(hex: 0x111111))
            .padding(.horizontal, 16).padding(.bottom, 14)
        }
        .frame(maxWidth: .infinity)
        .background(.white)
    }

    private static let soft = Color(hex: 0x55555A)
    static func two(_ satang: Int) -> String {
        let f = NumberFormatter()
        f.numberStyle = .decimal
        f.minimumFractionDigits = 2
        f.maximumFractionDigits = 2
        return (f.string(from: NSNumber(value: Double(satang) / 100)) ?? "") + "฿"
    }
}

/// ช่องทางโอน · ร้านเปิดหลายแบบ = เลือกจากแถบด้านบน
struct PayToView<Expired: View>: View {
    var to: PayToInfo?
    /// คำสั่งที่คืนข้อความ QR เช่น /orders/:id/qr · nil = QR หมดอายุ
    let qrPath: String?
    let amount: Int
    var name: String?
    var hint: String?
    var shopName: String?
    var code: String?
    var side: CGFloat = 236
    @Binding var way: PayWay
    @ViewBuilder var expired: () -> Expired

    @ObservedObject private var marks = PayMarks.shared
    @State private var qr: UIImage?
    @State private var failed = false
    @State private var note: String?
    private struct Payload: Decodable { let payload: String }

    private var info: PayToInfo { to ?? .onlyQR }
    private var ways: [PayWay] {
        let list = PayWay.allCases.filter { info.ways.contains($0.rawValue) && ($0 != .number || info.promptpay != nil) && ($0 != .bank || info.bank != nil) }
        return list.isEmpty ? [.qr] : list
    }
    private var now: PayWay { ways.contains(way) ? way : ways[0] }

    var body: some View {
        VStack(spacing: 10) {
            if ways.count > 1 { picker }
            VStack(spacing: 14) {
                switch now {
                case .qr: if qrPath != nil { code_ } else { expired() }
                case .number: if let p = info.promptpay { account("เลขพร้อมเพย์", p.show, p.no, p.name) }
                case .bank: if let b = info.bank { account("เลขบัญชี", b.show, b.no, b.name, bank: b) }
                }
            }
            .frame(maxWidth: .infinity)
            .background(now == .qr && qrPath != nil ? .white : Theme.surface)
            .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
        }
        .task { await marks.load() }
        .task(id: qrPath) { await load() }
        .onAppear { if way != now { way = now } }
        .onChange(of: info.ways) { _, _ in if way != now { way = now } }
    }

    private var picker: some View {
        HStack(spacing: 4) {
            ForEach(ways) { w in
                let on = w == now
                Button { way = w } label: {
                    Text(w.title).font(.noto(15, .subheadline, .semibold)).foregroundStyle(on ? Theme.onInk : Theme.ink)
                        .frame(maxWidth: .infinity, minHeight: 44).background(on ? Theme.ink : .clear, in: Capsule()).contentShape(Capsule())
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(on ? .isSelected : [])
            }
        }
        .padding(4)
        .background(Color(light: 0xE9E9EC, dark: 0x2C2C2E), in: Capsule())
        .sensoryFeedback(.selection, trigger: way)
        .accessibilityElement(children: .contain)
        .accessibilityLabel("เลือกวิธีโอน")
    }

    /// QR อยู่บนพื้นขาวเสมอ แม้โหมดมืด (แอปธนาคารสแกนได้)
    private var code_: some View {
        VStack(spacing: 6) {
            if let qr {
                QRFrame(qr: qr, amount: amount, name: name, hint: hint, side: side, marks: marks.images)
            } else if failed {
                Button("โหลด QR ไม่ได้ ลองใหม่") { Task { await load() } }.frame(maxWidth: .infinity, minHeight: side)
            } else {
                ProgressView().tint(.black).frame(maxWidth: .infinity, minHeight: side + 120)
            }
            HStack(spacing: 10) {
                Button { Task { await save() } } label: { Label("บันทึก QR", systemImage: "arrow.down.to.line") }.disabled(qr == nil)
                CopyButton(text: Self.raw(amount), title: "คัดลอกยอด")
            }
            .buttonStyle(PayTool(light: true))
            .padding(.horizontal, 16)
            if let note { Text(note).font(.kFootnote).foregroundStyle(.black.opacity(0.7)).multilineTextAlignment(.center).padding(.horizontal, 16) }
        }
        .padding(.bottom, 16)
    }

    private func account(_ label: String, _ show: String, _ no: String, _ holder: String, bank: PayToInfo.Bank? = nil) -> some View {
        VStack(spacing: 14) {
            VStack(spacing: 0) {
                Text("ยอดที่ต้องโอน").font(.kSubheadline).foregroundStyle(Theme.muted)
                Text(baht(amount)).font(.noto(40, .largeTitle, .bold)).foregroundStyle(Theme.ink).accessibilityLabel("ยอดชำระ \(baht(amount))")
            }
            VStack(alignment: .leading, spacing: 10) {
                if let bank {
                    HStack(spacing: 10) {
                        BankLogo(path: bank.logoUrl)
                        Text(bank.bank).font(.noto(16, .body, .semibold)).foregroundStyle(Theme.ink)
                    }
                }
                VStack(alignment: .leading, spacing: 0) {
                    Text(label).font(.kSubheadline).foregroundStyle(Theme.muted)
                    Text(show).font(.noto(25, .title2, .bold)).monospacedDigit().foregroundStyle(Theme.ink).minimumScaleFactor(0.7).lineLimit(1).textSelection(.enabled)
                        .accessibilityLabel(no.map(String.init).joined(separator: " "))
                }
                VStack(alignment: .leading, spacing: 0) {
                    Text("ชื่อบัญชี").font(.kSubheadline).foregroundStyle(Theme.muted)
                    Text(holder).font(.noto(17, .headline, .semibold)).foregroundStyle(Theme.ink)
                }
            }
            .padding(16)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Theme.bgSoft, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            HStack(spacing: 10) {
                CopyButton(text: no, title: "คัดลอกเลข")
                CopyButton(text: Self.raw(amount), title: "คัดลอกยอด")
            }
            .buttonStyle(PayTool())
        }
        .padding(16)
    }

    private static func raw(_ satang: Int) -> String { satang % 100 == 0 ? String(satang / 100) : String(format: "%.2f", Double(satang) / 100) }

    private func load() async {
        guard let qrPath else { qr = nil; return }
        failed = false
        if let r = try? await APIClient.shared.get(qrPath, as: Payload.self) { qr = PayQR.image(r.payload) } else if !Task.isCancelled { failed = qr == nil }
    }

    private func save() async {
        guard let qr else { return }
        let foot = [shopName.flatMap { $0.isEmpty ? nil : $0 }, code.map { "#\($0)" }].compactMap { $0 }.joined(separator: " · ")
        let view = QRFrame(qr: qr, amount: amount, name: name, foot: foot.isEmpty ? nil : foot, side: 300, marks: marks.images)
        guard let img = snapshot(view, width: 390) else { note = "สร้างรูปไม่สำเร็จ แคปหน้าจอแทนได้"; return }
        switch await PayQR.save(img) {
        case .saved: note = "บันทึกรูปแล้ว เปิดแอปธนาคารแล้วสแกนจากรูปได้เลย"
        case .denied: note = "บันทึกไม่ได้ เปิดสิทธิ์ที่ การตั้งค่า > กินแถวนี้ > รูปภาพ หรือแคปหน้าจอแทน"
        case .failed: note = "บันทึกรูปไม่สำเร็จ ลองแคปหน้าจอแทน"
        }
    }
}

/// การ์ดในแชทและส่วนที่ขาด: ไม่มีสถานะหมดอายุ
struct PayToBox: View {
    var to: PayToInfo?
    let qrPath: String
    let amount: Int
    var name: String?
    var shopName: String?
    var code: String?
    var side: CGFloat = 196
    @State private var way = PayWay.qr
    var body: some View {
        PayToView(to: to, qrPath: qrPath, amount: amount, name: name ?? to?.qrName, shopName: shopName, code: code, side: side, way: $way) { EmptyView() }
    }
}

/// ช่องทางโอนของออเดอร์ (ห้องแชทไม่มีข้อมูลนี้ติดมา) · โหลดไม่ได้ = QR อย่างเดียว
struct OrderPayBox: View {
    let orderId: String
    let qrPath: String
    let amount: Int
    let shopName: String
    @State private var to: PayToInfo?
    private struct Reply: Decodable { let payTo: PayToInfo? }
    var body: some View {
        PayToBox(to: to, qrPath: qrPath, amount: amount, shopName: shopName)
            .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous).stroke(Theme.line))
            .task { to = (try? await APIClient.shared.get("/orders/\(orderId)/pay-to", as: Reply.self))?.payTo }
    }
}

struct BankLogo: View {
    let path: String?
    var size: CGFloat = 40
    var body: some View {
        AsyncImage(url: imageURL(path)) { phase in
            if let image = phase.image { image.resizable().scaledToFit() } else {
                Image(systemName: "building.columns").font(.system(size: size * 0.45)).foregroundStyle(Theme.muted)
            }
        }
        .frame(width: size, height: size).background(Theme.fill).clipShape(Circle())
        .accessibilityHidden(true)
    }
}

private struct PayTool: ButtonStyle {
    /// อยู่บนพื้นขาวของกรอบ QR
    var light = false
    func makeBody(configuration: Configuration) -> some View {
        configuration.label.font(.noto(15, .subheadline, .semibold)).lineLimit(1).minimumScaleFactor(0.8)
            .foregroundStyle(light ? Color(hex: 0x111111) : Theme.ink)
            .frame(maxWidth: .infinity, minHeight: 46).padding(.horizontal, 8)
            .background(light ? Color(hex: 0xF0F0F0) : Theme.fill, in: Capsule())
            .opacity(configuration.isPressed ? 0.7 : 1)
    }
}
