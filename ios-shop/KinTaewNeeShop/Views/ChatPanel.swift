import SwiftUI
import UIKit

/// แผงเมนู ＋ ในห้องแชทลูกค้า: เก็บเงินเพิ่ม เสนอเมนูแทน จุดรับของ แจ้งเวลา รูปภาพ ถ่ายรูป ข้อความด่วน (ไม่มีปุ่มคืนเงินหรือยกเลิกออเดอร์) · คู่กับ ShopChatMenu.tsx และ ChatPanel.kt
struct ShopChatPanel: View {
    private enum Page { case quick, eta, swap, spot
        var title: String {
            switch self {
            case .quick: return "ข้อความด่วน"
            case .eta: return "แจ้งเวลา"
            case .swap: return "เสนอเมนูแทน"
            case .spot: return "จุดรับของ"
            }
        }
    }

    @EnvironmentObject private var store: ShopStore
    let orderId: String
    let status: String
    let quick: [String]
    let place: ChatResponse.Place?
    let busy: Bool
    let onPhoto: () -> Void
    let onCamera: () -> Void
    /// เก็บเงินเพิ่มด้วย QR · nil = ออเดอร์นี้เก็บเพิ่มไม่ได้
    let onCharge: (() -> Void)?
    let onText: (String) -> Void
    /// จุดรับของ (ข้อความ, แนบแผนที่ร้าน)
    let onSpot: (String, Bool) -> Void
    /// (รายการในออเดอร์, เมนูที่เสนอ)
    let onSwap: (String, String) -> Void

    @State private var page: Page?
    @State private var note = ""
    @State private var pin = false
    @State private var lines: [SwapOptions.Line]?
    @State private var line: SwapOptions.Line?
    @State private var error: String?

    /// ตรงกับเซิร์ฟเวอร์ (SWAP_OK)
    static let swapOk = ["slip_review", "preparing"]
    private static let minutes = [5, 10, 15, 20]
    /// คนส่งเสนอเมนูแทนไม่ได้ (เป็นงานของหน้าร้าน)
    private var rider: Bool { store.role == .delivery }
    private var canSwap: Bool { Self.swapOk.contains(status) }
    private var spot: String { note.trimmingCharacters(in: .whitespacesAndNewlines) }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            if let page {
                HStack {
                    Text(page.title).font(.kHeadline).accessibilityAddTraits(.isHeader)
                    Spacer()
                    Button { self.page = nil } label: { Image(systemName: "chevron.left").font(.headline).foregroundStyle(Theme.ink).frame(width: 44, height: 44).contentShape(Rectangle()) }
                        .accessibilityLabel("ย้อนกลับ")
                }
                ScrollView { VStack(alignment: .leading, spacing: 10) { content(page) }.padding(1) }.frame(maxHeight: 260).fixedSize(horizontal: false, vertical: true)
            } else { tiles }
        }
        .padding(.horizontal, 12).padding(.top, 4)
        .frame(maxWidth: 520)
        .frame(maxWidth: .infinity)
    }

    private var tiles: some View {
        VStack(spacing: 10) {
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: 3), spacing: 12) {
                if let onCharge { Button(action: onCharge) { PanelTile(icon: "qrcode", title: "เก็บเงินเพิ่ม") } }
                if !rider { Button { page = .swap } label: { PanelTile(icon: "arrow.left.arrow.right", title: "เสนอเมนูแทน") }.disabled(!canSwap).opacity(canSwap ? 1 : 0.4) }
                Button { page = .spot } label: { PanelTile(icon: "mappin.and.ellipse", title: "จุดรับของ") }
                Button { page = .eta } label: { PanelTile(icon: "clock", title: "แจ้งเวลา") }
                Button(action: onPhoto) { PanelTile(icon: "photo", title: "รูปภาพ") }
                Button(action: onCamera) { PanelTile(icon: "camera", title: "ถ่ายรูป") }.disabled(!UIImagePickerController.isSourceTypeAvailable(.camera))
                Button { page = .quick } label: { PanelTile(icon: "text.bubble", title: "ข้อความด่วน") }
            }
            .buttonStyle(RowButtonStyle())
            .disabled(busy)
            if !rider, !canSwap { Text("เสนอเมนูแทนได้หลังลูกค้าจ่าย และก่อนอาหารพร้อม").hint() }
        }
    }

    @ViewBuilder
    private func content(_ page: Page) -> some View {
        switch page {
        case .quick:
            ForEach(quick, id: \.self) { q in Button(q) { onText(q) }.buttonStyle(OutlineButtonStyle(height: 46)) }
        case .eta:
            Text("แตะแล้วส่งบอกลูกค้าทันที").hint()
            HStack(spacing: 8) {
                ForEach(Self.minutes, id: \.self) { n in Button("\(n) นาที") { onText("อาหารเสร็จในอีกประมาณ \(n) นาที") }.buttonStyle(OutlineButtonStyle(height: 48)) }
            }
        case .swap: swap
        case .spot:
            TextField("เช่น รับที่เคาน์เตอร์หน้าร้าน", text: $note).font(.kBody)
                .padding(.horizontal, 14).frame(minHeight: 46).background(Theme.fill, in: RoundedRectangle(cornerRadius: 12))
                .accessibilityLabel("จุดรับของ")
                .onChange(of: note) { _, v in if v.count > 140 { note = String(v.prefix(140)) } }
            if place?.lat != nil, place?.lng != nil { SwitchRow(title: "แนบแผนที่ร้าน", on: $pin) }
            Button("ส่งจุดรับของ") { onSpot(spot, pin) }.buttonStyle(PrimaryButtonStyle(height: 46)).disabled(busy || (spot.isEmpty && !pin))
        }
    }

    /// เลือกรายการที่หมด แล้วเลือกเมนูราคาเท่ากัน
    @ViewBuilder
    private var swap: some View {
        if let line {
            Text(line.choices.isEmpty ? "ไม่มีเมนูราคาเท่ากับ \(line.name) ให้เสนอแทน" : "ใช้อะไรแทน \(line.name) (ราคาเท่ากัน) ลูกค้าต้องกดตกลงก่อน").hint()
            ForEach(line.choices) { c in Button(c.name) { onSwap(line.id, c.id) }.buttonStyle(OutlineButtonStyle(height: 46)).disabled(busy) }
            if (lines ?? []).count > 1 { Button("เลือกรายการอื่น") { self.line = nil }.font(.kSubheadline.weight(.semibold)).foregroundStyle(Theme.brandDark).frame(minHeight: 44) }
        } else if let lines {
            Text("รายการไหนหมด").hint()
            ForEach(lines) { l in Button("\(l.name) ×\(l.qty)") { line = l }.buttonStyle(OutlineButtonStyle(height: 46)) }
        } else {
            LoadingOrError(error: error) { await load() }.task { await load() }
        }
    }

    private func load() async {
        do {
            let r: SwapOptions = try await APIClient.shared.get("/orders/\(orderId)/swaps")
            line = r.lines.count == 1 ? r.lines[0] : nil
            lines = r.lines
            error = nil
        } catch { if let m = userMessage(error) { self.error = m } }
    }
}

/// ปุ่มไอคอนในแผงเมนู ＋ (ห้องลูกค้าและห้องแอดมิน)
struct PanelTile: View {
    let icon: String
    let title: String
    var body: some View {
        VStack(spacing: 6) {
            Image(systemName: icon).font(.title2).frame(width: 56, height: 56).background(Theme.fill, in: RoundedRectangle(cornerRadius: 18))
            Text(title).font(.kFootnote.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.8)
        }
        .foregroundStyle(Theme.ink)
        .frame(maxWidth: .infinity)
        .contentShape(Rectangle())
    }
}
