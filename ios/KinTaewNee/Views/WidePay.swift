import PhotosUI
import SwiftUI
import UniformTypeIdentifiers

/// จ่ายเงินบนจอกว้าง (แบบ C2-Pay): QR | ขั้นตอนและช่องแนบสลิป | ออเดอร์นี้
/// แนบสลิปจากมือถือที่ล็อกอินบัญชีเดียวกันก็ได้ จอนี้อัปเดตเองทุก 6 วินาที
struct WidePay: View {
    let detail: OrderDetail
    let reload: () async -> Void
    @Environment(\.screen) private var screen

    var body: some View {
        let shopPay = detail.order.payMethod == "payshop"
        // โครงเดียวกันทั้งสองแนว: หมุนจอแล้วช่อง QR ไม่ถูกสร้างใหม่ QR จึงไม่หายวูบ
        let roomy = screen.roomy
        let layout = roomy ? AnyLayout(HStackLayout(alignment: .top, spacing: Screen.gap)) : AnyLayout(VStackLayout(spacing: Screen.gap))
        layout {
            HStack(alignment: .top, spacing: Screen.gap) {
                pay(shopPay).frame(maxWidth: roomy && !shopPay ? 420 : .infinity)
                if !shopPay { SlipPanel(detail: detail, reload: reload).frame(maxWidth: .infinity) }
            }
            .frame(maxHeight: roomy ? .infinity : 640)
            OrderSummary(detail: detail, map: roomy)
                .frame(maxWidth: roomy ? 296 : .infinity, maxHeight: .infinity)
                .frame(width: roomy ? 296 : nil)
        }
    }

    @ViewBuilder
    private func pay(_ shopPay: Bool) -> some View {
        if shopPay {
            ScrollView {
                PayShopBlock(orderId: detail.order.id, total: detail.order.total, claimed: detail.order.paidClaimedAt != nil) { Task { await reload() } }
                    .frame(maxWidth: 520).padding(22).frame(maxWidth: .infinity)
            }
            .panel()
        } else { QRPanel(detail: detail, reload: reload) }
    }
}

/// นับถอยหลัง QR ที่หัวหน้า
struct QRClock: View {
    let until: Int
    var body: some View {
        TimelineView(.periodic(from: .now, by: 1)) { ctx in
            let left = max(0, until - Int(ctx.date.timeIntervalSince1970))
            Badge(left > 0 ? String(format: "QR ใช้ได้อีก %02d:%02d", left / 60, left % 60) : "QR หมดอายุแล้ว", left > 0 ? .brand : .bad, size: 14, icon: "clock")
                .monospacedDigit()
        }
    }
}

private struct QRPanel: View {
    let detail: OrderDetail
    let reload: () async -> Void
    @State private var svg: String?
    @State private var holder = WebHolder()
    @State private var now = Int(Date().timeIntervalSince1970)

    private var live: Bool { detail.order.status == "pending_payment" && (detail.order.qrExpiresAt ?? 0) > now }

    var body: some View {
        GeometryReader { g in
            let side = max(160, min(300, min(g.size.width - 76, g.size.height - 330)))
            ScrollView {
                VStack(spacing: 16) {
                    VStack(spacing: 0) {
                        Text("ยอดที่ต้องโอน").font(.b(14)).foregroundStyle(Theme.muted)
                        Text(baht(detail.order.total)).font(.b(40, .bold)).foregroundStyle(Theme.ink)
                    }
                    .accessibilityElement(children: .combine)
                    if live {
                        ZStack { if let svg { SVGView(svg: svg, holder: holder) } else { ProgressView() } }
                            .frame(width: side, height: side)
                            .padding(14)
                            .background(.white, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
                            .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous).stroke(Theme.hair))
                            .accessibilityElement()
                            .accessibilityLabel("QR พร้อมเพย์ ยอด \(baht(detail.order.total))")
                    } else {
                        NoteBox(text: "QR หมดอายุแล้ว ถ้าโอนไปแล้วแนบสลิปได้เลย ระบบดูจากเวลาโอนบนสลิป", tone: .warn)
                        NewQRButton(detail: detail) { Task { await reload() } }
                    }
                    VStack(spacing: 0) {
                        Text(detail.shop.promptpayName ?? detail.shop.name).font(.b(17, .bold)).foregroundStyle(Theme.ink)
                        Text([detail.shop.promptpayName == nil ? nil : detail.shop.name, detail.promptpayHint.map { "พร้อมเพย์ลงท้าย \($0.suffix(4))" }].compactMap { $0 }.joined(separator: " "))
                            .font(.b(14)).foregroundStyle(Theme.muted).multilineTextAlignment(.center)
                    }
                    if live {
                        HStack(alignment: .top, spacing: 8) {
                            if svg != nil { SaveImageButton(title: "บันทึก QR") { await holder.snapshot() }.buttonStyle(WideButton(kind: .soft, height: 46, size: 15)) }
                            CopyButton(text: String(format: detail.order.total % 100 == 0 ? "%.0f" : "%.2f", Double(detail.order.total) / 100), title: "คัดลอกยอด").buttonStyle(WideButton(kind: .soft, height: 46, size: 15))
                        }
                    }
                }
                .padding(22)
                .frame(maxWidth: .infinity, minHeight: g.size.height)
            }
            .scrollBounceBehavior(.basedOnSize)
        }
        .panel()
        .task(id: live) {
            guard live else { svg = nil; return }
            guard svg == nil else { return }
            if let (data, _) = try? await APIClient.shared.raw("/orders/\(detail.order.id)/qr.svg") { svg = String(data: data, encoding: .utf8) }
        }
        .task {
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds: 1_000_000_000)
                now = Int(Date().timeIntervalSince1970)
            }
        }
    }
}

private struct SlipPanel: View {
    let detail: OrderDetail
    let reload: () async -> Void
    @State private var pick: PhotosPickerItem?
    @State private var dropping = false
    @State private var busy: String?
    @State private var error: String?
    @State private var sent = 0

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            step(1, "สแกนจอนี้ด้วยมือถือ", "เปิดแอปธนาคารแล้วส่อง QR ได้เลย")
            step(2, "เช็กชื่อและยอด แล้วโอน", [detail.shop.promptpayName, baht(detail.order.total), "ชื่อไม่ตรงอย่าโอน"].compactMap { $0 }.joined(separator: " "))
            step(3, "แนบสลิป", "ที่จอนี้ หรือจากกินแถวนี้ในมือถือ บัญชีเดียวกัน")
            PhotosPicker(selection: $pick, matching: .images) {
                VStack(spacing: 6) {
                    if busy != nil { ProgressView().controlSize(.large) } else {
                        Image(systemName: "paperclip").font(.system(size: 28, weight: .semibold)).foregroundStyle(Theme.brand)
                    }
                    Text(busy ?? "แตะเพื่อแนบสลิป").font(.b(17, .bold)).foregroundStyle(Theme.ink)
                    if busy == nil { Text("หรือลากรูปสลิปมาวางที่นี่").font(.b(14)).foregroundStyle(Theme.muted) }
                }
                .frame(maxWidth: .infinity, minHeight: 130, maxHeight: .infinity)
                .background(dropping ? Theme.brandTint : Color(light: 0xFFF7F2, dark: 0x2A1C15), in: RoundedRectangle(cornerRadius: 20, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous).stroke(Theme.brand, style: StrokeStyle(lineWidth: 2, dash: [7, 6])))
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .disabled(busy != nil)
            .accessibilityLabel("แนบสลิป")
            .onDrop(of: [.image], isTargeted: $dropping, perform: drop)
            ErrorBanner(message: error)
            Text("แนบแล้วแอปตรวจยอดให้ และส่งออเดอร์ให้ร้านทันที").font(.b(13)).foregroundStyle(Theme.muted).frame(maxWidth: .infinity)
        }
        .padding(22)
        .panel()
        .sensoryFeedback(.success, trigger: sent)
        .slipAsk(detail.order.id, $pick)
        .onChange(of: pick) { _, item in
            guard let item else { return }
            Task {
                await send { try await item.loadTransferable(type: Data.self) }
                pick = nil
            }
        }
    }

    private func step(_ n: Int, _ title: String, _ sub: String) -> some View {
        HStack(spacing: 12) {
            Text("\(n)").font(.b(16, .bold)).foregroundStyle(Theme.onInk).frame(width: 34, height: 34).background(Theme.ink, in: Circle())
            VStack(alignment: .leading, spacing: 0) {
                Text(title).font(.b(17, .bold)).foregroundStyle(Theme.ink)
                Text(sub).font(.b(14)).foregroundStyle(Theme.muted)
            }
        }
        .accessibilityElement(children: .combine)
    }

    private func drop(_ items: [NSItemProvider]) -> Bool {
        guard busy == nil, let item = items.first(where: { $0.hasItemConformingToTypeIdentifier(UTType.image.identifier) }) else { return false }
        _ = item.loadDataRepresentation(forTypeIdentifier: UTType.image.identifier) { data, _ in
            Task { @MainActor in await send { data } }
        }
        return true
    }

    private func send(_ read: () async throws -> Data?) async {
        error = nil
        busy = "กำลังอ่านสลิป…"
        defer { busy = nil }
        do {
            guard let raw = try await read() else { throw SlipReader.unreadable }
            try await SlipReader.send(raw, orderId: detail.order.id) { busy = "กำลังส่งสลิป…" }
            sent += 1
            await reload()
        } catch {
            self.error = error.localizedDescription
            Sounds.shared.play(.error)
        }
    }
}

private struct OrderSummary: View {
    let detail: OrderDetail
    let map: Bool
    var body: some View {
        let o = detail.order
        ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                HStack {
                    Text("ออเดอร์นี้").font(.b(17, .bold)).foregroundStyle(Theme.ink)
                    Spacer()
                    Badge(Labels.method(o.method), .brand)
                }
                OrderLines(detail: detail, prices: false)
                Divider()
                if map { TwoPinMap(shop: detail.shopPoint, home: detail.homePoint).frame(height: 220) }
                HStack(spacing: 8) {
                    Image(systemName: o.method == "delivery" ? "mappin.and.ellipse" : o.method == "dinein" ? "fork.knife" : "bag").frame(width: 20)
                    VStack(alignment: .leading, spacing: 0) {
                        Text(o.method == "delivery" ? (o.deliveryNote ?? "จุดที่ปักหมุดไว้") : o.tableLabel.map { "โต๊ะ \($0)" } ?? "รับที่ร้าน").font(.b(15, .semibold)).foregroundStyle(Theme.ink)
                        Text(o.method == "delivery" ? (o.distanceM.map { String(format: "%.1f กม. จากร้าน", $0 / 1000) } ?? detail.shop.name) : detail.shop.name).font(.b(13)).foregroundStyle(Theme.muted)
                    }
                }
                Divider()
                if let s = o.subtotal { line("ค่าอาหาร", baht(s)) }
                if let f = o.deliveryFee, f > 0 { line("ค่าส่ง", baht(f)) }
                if let p = o.promoDiscount, p > 0 { line(o.promoText ?? "โปรร้าน", "-\(baht(p))") }
                if let c = o.discount, c > 0 { line(o.discountCode ?? "ส่วนลด", "-\(baht(c))") }
                HStack(alignment: .firstTextBaseline) {
                    Text("รวม").font(.b(16, .bold))
                    Spacer()
                    Text(baht(o.total)).font(.b(20, .bold))
                }
                .foregroundStyle(Theme.ink)
            }
            .padding(16).padding(.bottom, 12)
        }
        .scrollBounceBehavior(.basedOnSize)
        .panel()
    }

    private func line(_ a: String, _ b: String) -> some View {
        HStack { Text(a).foregroundStyle(Theme.muted); Spacer(); Text(b).fontWeight(.medium).foregroundStyle(Theme.ink) }.font(.b(14))
    }
}
