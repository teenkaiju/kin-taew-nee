import NaturalLanguage
import SwiftUI
import UIKit

// โปสเตอร์และ QR ของร้าน วาดในเครื่อง (เว็บ: src/lib/poster.ts · pages/PosterPage.tsx)

enum Poster {
    enum Kind: String, CaseIterable {
        case a4, table, social
        var title: String { self == .a4 ? "A4 ติดหน้าร้าน" : self == .table ? "ป้ายตั้งโต๊ะ" : "โพสต์โซเชียล" }
        /// พิกเซล: A4 และ A6 ที่ 300 dpi · จัตุรัส
        var size: CGSize {
            switch self {
            case .a4: return CGSize(width: 2480, height: 3508)
            case .table: return CGSize(width: 1240, height: 1748)
            case .social: return CGSize(width: 1080, height: 1080)
            }
        }
    }

    struct Words: Hashable {
        let headline: String
        var sub: String?
    }

    /// ลิงก์บนป้าย (shared/table.ts shopQrUrl)
    static func url(_ shopId: String) -> String { "\(Config.customerOrigin.absoluteString)/s/\(shopId)?qr=1" }

    private struct Block {
        let lines: [NSAttributedString]
        let px: CGFloat
        var height: CGFloat { px * 1.35 * CGFloat(lines.count) }
    }

    private static func font(_ size: CGFloat, _ weight: UIFont.Weight) -> UIFont {
        let base = UIFont(name: Theme.fontName, size: size) ?? .systemFont(ofSize: size)
        return UIFont(descriptor: base.fontDescriptor.addingAttributes([.traits: [UIFontDescriptor.TraitKey.weight: weight]]), size: size)
    }

    /// คำของข้อความ (ไทยไม่มีเว้นวรรค)
    private static func words(_ s: String) -> [String] {
        let t = NLTokenizer(unit: .word)
        t.string = s
        var cuts = t.tokens(for: s.startIndex ..< s.endIndex).map(\.lowerBound).filter { $0 > s.startIndex }
        cuts.append(s.endIndex)
        var from = s.startIndex
        return cuts.map { to in
            defer { from = to }
            return String(s[from ..< to])
        }
    }

    /// แบ่งไม่เกิน max บรรทัด ให้ยาวใกล้กัน · ตัดที่เว้นวรรคก่อน · ไม่พอดี = nil
    static func wrap(_ text: String, room: CGFloat, max count: Int, width: (String) -> CGFloat) -> [String]? {
        let whole = text.trimmingCharacters(in: .whitespaces)
        if width(whole) <= room { return [whole] }
        guard count > 1 else { return nil }
        let spaced = whole.split(separator: " ").map { String($0) + " " }
        for parts in [spaced, words(whole)] where parts.count > 1 {
            var best: (lines: [String], widest: CGFloat)?
            for i in 1 ..< parts.count {
                let first = parts[..<i].joined().trimmingCharacters(in: .whitespaces)
                guard !first.isEmpty, width(first) <= room, let rest = wrap(parts[i...].joined(), room: room, max: count - 1, width: width) else { continue }
                let widest = ([first] + rest).map(width).max() ?? 0
                if widest < (best?.widest ?? .infinity) { best = ([first] + rest, widest) }
            }
            if let best { return best.lines }
        }
        return nil
    }

    private static func fit(_ s: String, _ size: CGFloat, _ weight: UIFont.Weight, _ max: Int, unit: CGFloat) -> Block {
        var px = size * unit
        while true {
            let attrs: [NSAttributedString.Key: Any] = [.font: font(px, weight), .foregroundColor: UIColor.white]
            let lines = wrap(s, room: 88 * unit, max: max) { ($0 as NSString).size(withAttributes: attrs).width }
            if lines != nil || px < unit { return Block(lines: (lines ?? [s]).map { NSAttributedString(string: $0, attributes: attrs) }, px: px) }
            px *= 0.92
        }
    }

    static func image(_ kind: Kind, shopId: String, shop: String, words: Words) -> UIImage {
        let size = kind.size, u = size.width / 100, square = kind == .social
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = true
        return UIGraphicsImageRenderer(size: size, format: format).image { ctx in
            UIColor(Theme.brand).setFill()
            ctx.fill(CGRect(origin: .zero, size: size))
            /// เขียนกลางหน้า เริ่มที่ top · คืนตำแหน่งท้ายข้อความ
            func write(_ b: Block, _ top: CGFloat) -> CGFloat {
                for (i, l) in b.lines.enumerated() {
                    let s = l.size()
                    l.draw(at: CGPoint(x: (size.width - s.width) / 2, y: top + b.px * 1.35 * CGFloat(i) + (b.px * 1.35 - s.height) / 2))
                }
                return top + b.height
            }
            // วัดท้ายป้ายก่อน แล้ว QR ใช้ที่ที่เหลือตรงกลาง (ชื่อร้านยาวไม่ทับบรรทัดล่าง)
            let name = fit(shop, square ? 6 : 8, .semibold, 2, unit: u)
            let hint = fit("สแกนเพื่อดูเมนูและสั่ง", square ? 3.6 : 4.4, .regular, 1, unit: u)
            let app = square ? nil : fit("กินแถวนี้", 3.4, .medium, 1, unit: u)
            let foot = name.height + hint.height + (square ? 4 : 7) * u + (app.map { $0.height + 3 * u } ?? 0)
            var y = write(fit(words.headline, square ? 8 : 11, .semibold, 2, unit: u), (square ? 4 : 8) * u)
            if let sub = words.sub { y = write(fit(sub, square ? 4 : 5, .medium, 1, unit: u), y + u) }
            let side = min((square ? 50 : 68) * u, size.height - y - foot - 4 * u)
            let box = CGRect(x: (size.width - side) / 2, y: y + (size.height - foot - y - side) / 2, width: side, height: side)
            UIColor.white.setFill()
            UIBezierPath(roundedRect: box, cornerRadius: 4 * u).fill()
            ctx.cgContext.interpolationQuality = .none
            // ขอบขาวรอบ QR อย่างน้อย 4 ช่อง จึงสแกนติดง่าย
            TableQR.image(url(shopId))?.draw(in: box.insetBy(dx: side * 0.09, dy: side * 0.09))
            y = write(hint, write(name, size.height - foot + u) + u)
            if let app { _ = write(app, y + 3 * u) }
        }
    }

    /// รูปสำหรับแผ่นแชร์
    struct File: Transferable {
        let png: Data
        static var transferRepresentation: some TransferRepresentation {
            DataRepresentation(exportedContentType: .png) { $0.png }.suggestedFileName("kin-taew-nee-poster.png")
        }
    }
}

struct PosterPage: View {
    @EnvironmentObject private var store: ShopStore
    @State private var kind = Poster.Kind.a4
    @State private var pick = 0
    @State private var codes: [PublicCode] = []
    @State private var image: UIImage?
    /// ไฟล์ของรูปที่เห็นอยู่ (แปลงนอกคิวหลัก รูป A4 ใหญ่)
    @State private var png: Data?

    private struct PublicCode: Decodable, Hashable { let code: String; let description: String; let audience: String? }
    private struct Codes: Decodable { let codes: [PublicCode] }

    private var words: [Poster.Words] {
        [Poster.Words(headline: "สั่งก่อน ไม่ต้องต่อคิว"), Poster.Words(headline: "สแกนดูเมนู สั่งได้เลย")]
            + codes.map { Poster.Words(headline: $0.audience == "new" ? "สั่งครั้งแรก \($0.description)" : $0.description, sub: "ใส่โค้ด \($0.code) ตอนสั่ง") }
    }
    private var now: Poster.Words { words[min(pick, words.count - 1)] }

    var body: some View {
        Page(title: "โปสเตอร์และ QR ร้าน", form: true) {
            if let shop = store.shop {
                Text("ลูกค้าสแกนแล้วเปิดหน้าร้านคุณ ดูเมนูได้ก่อนสมัคร").font(.b(15)).foregroundStyle(Theme.muted)
                PhoneSegs(options: Poster.Kind.allCases.map { ($0, $0.title) }, value: $kind)
                paper(shop)
                choices
                actions(shop)
                NavigationLink(value: Route.tables) { Text("QR ติดแต่ละโต๊ะ อยู่ที่พิมพ์ QR โต๊ะ").font(.b(14, .semibold)).foregroundStyle(Theme.brandDark).frame(minHeight: 44) }
            }
        }
        .task {
            draw()
            guard let id = store.shop?.id, let r: Codes = try? await APIClient.shared.get("/shops/\(id)/codes") else { return }
            codes = Array(r.codes.prefix(3))
        }
        .onChange(of: kind) { _, _ in draw() }
        .onChange(of: pick) { _, _ in draw() }
    }

    private func draw() {
        guard let shop = store.shop else { return }
        let made = Poster.image(kind, shopId: shop.id, shop: shop.name, words: now)
        image = made
        png = nil
        Task {
            let data = await Task.detached(priority: .userInitiated) { made.pngData() }.value
            if image === made { png = data }
        }
    }

    private func paper(_ shop: MyShop) -> some View {
        Group {
            if let image { Image(uiImage: image).resizable().scaledToFit() } else { Rectangle().fill(Theme.brand).aspectRatio(kind.size.width / kind.size.height, contentMode: .fit) }
        }
        .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
        .shadow(color: .black.opacity(0.14), radius: 9, y: 4)
        .frame(maxWidth: kind == .social ? 340 : 300)
        .frame(maxWidth: .infinity)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(now.headline) \(shop.name)")
    }

    private var choices: some View {
        PhoneCard(spacing: 8) {
            Text("ข้อความบนป้าย").font(.b(17, .bold)).accessibilityAddTraits(.isHeader)
            ForEach(Array(words.enumerated()), id: \.offset) { i, w in
                let on = i == pick
                Button { pick = i } label: {
                    HStack(spacing: 12) {
                        VStack(alignment: .leading, spacing: 0) {
                            Text(w.headline).font(.b(16, .semibold)).multilineTextAlignment(.leading)
                            if w.sub != nil { Text("ปิดโค้ดแล้วต้องเปลี่ยนป้าย").font(.b(13)).foregroundStyle(Theme.muted) }
                        }
                        Spacer(minLength: 0)
                        if on { Image(systemName: "checkmark").font(.system(size: 15, weight: .bold)).foregroundStyle(Theme.brand) }
                    }
                    .foregroundStyle(Theme.ink)
                    .padding(.horizontal, 14).padding(.vertical, 8)
                    .frame(maxWidth: .infinity, minHeight: 56)
                    .background(on ? Theme.brandTint : Theme.surface, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(on ? Theme.brand : Theme.line))
                }
                .buttonStyle(RowButtonStyle())
                .accessibilityAddTraits(on ? .isSelected : [])
            }
            if codes.isEmpty { NavigationLink(value: Route.codes) { Text("อยากใส่ส่วนลดบนป้าย สร้างโค้ดส่วนลดก่อน").font(.b(14, .semibold)).foregroundStyle(Theme.brandDark).frame(minHeight: 44) } }
        }
    }

    private func actions(_ shop: MyShop) -> some View {
        HStack(spacing: 10) {
            if let image, let png {
                ShareLink(item: Poster.File(png: png), preview: SharePreview("โปสเตอร์ \(shop.name)", image: Image(uiImage: image))) { Label("บันทึกหรือส่งรูป", systemImage: "square.and.arrow.down") }
                    .buttonStyle(PhoneButtonStyle())
            } else {
                Button("กำลังเตรียมรูป") {}.buttonStyle(PhoneButtonStyle()).disabled(true)
            }
            Button { printIt(shop) } label: { Label("พิมพ์", systemImage: "printer") }.buttonStyle(PhoneButtonStyle(look: .line)).disabled(image == nil)
        }
    }

    private func printIt(_ shop: MyShop) {
        guard let image else { return }
        let info = UIPrintInfo(dictionary: nil)
        info.outputType = .general
        info.jobName = "โปสเตอร์ \(shop.name)"
        let c = UIPrintInteractionController.shared
        c.printInfo = info
        c.printingItem = image
        c.present(animated: true)
    }
}
