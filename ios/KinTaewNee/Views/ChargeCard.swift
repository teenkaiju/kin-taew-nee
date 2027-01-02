import PhotosUI
import SwiftUI

/// ร้านขอเก็บเงินเพิ่มในแชท (#211): QR อยู่ในการ์ด แนบสลิป หรือไม่จ่าย · จบแล้วเหลือบรรทัดเดียว · คู่กับ src/components/ChargeCard.tsx
struct ChargeCardBubble: View {
    let orderId: String
    let extra: OrderExtra
    let shopName: String
    let reload: @MainActor () async -> Void

    @State private var pick: PhotosPickerItem?
    @State private var asking = false
    /// เปิดดู QR อีกครั้งหลังร้านเช็กแล้วไม่พบเงิน
    @State private var again = false
    @State private var busy: String?
    @State private var error: String?

    /// ปิดไปแล้ว แต่โอนก่อนหน้านั้นยังแนบสลิปได้
    private var late: Bool { extra.status == "cancelled" && extra.canSlip == true }
    private var status: (String, Color)? {
        if late { return ("ปิดแล้ว", Theme.muted) }
        if extra.status == "paid_review" { return ("กำลังตรวจ", Theme.warn) }
        return extra.hasSlip ? ("ยังไม่ผ่าน", Theme.bad) : nil
    }

    var body: some View {
        if extra.status == "paid" {
            DoneCard(title: "จ่ายเพิ่มแล้ว \(baht(extra.amount))", time: extra.updatedAt.map(timeText))
        } else if extra.status == "rejected" {
            DoneCard(title: "คุณไม่จ่าย \(baht(extra.amount))", ok: false)
        } else if extra.status == "cancelled", !late {
            DoneCard(title: extra.ended == true ? "ปิดการเก็บเงินเพิ่มแล้ว" : "ร้านยกเลิกการเก็บเงินเพิ่ม", ok: false)
        } else {
            ChatCard(title: "ขอเก็บเงินเพิ่ม", status: status) {
                content
                if let error { Text(error).font(.kFootnote).foregroundStyle(Theme.bad).fixedSize(horizontal: false, vertical: true) }
            }
            .onChange(of: pick) { _, item in if let item { Task { await upload(item) } } }
            .sheet(isPresented: $asking) {
                ChatAskSheet(
                    title: "ไม่จ่าย \(baht(extra.amount)) ใช่ไหม", note: "ร้านจะเห็นว่าคุณไม่จ่ายรายการนี้ ออเดอร์เดิมยังทำต่อตามปกติ",
                    yes: "ไม่จ่ายรายการนี้", no: "กลับไปหน้า QR", stack: true
                ) { Task { await decline() } }
            }
        }
    }

    @ViewBuilder
    private var content: some View {
        if late {
            CardAmount(label: "ยอด", value: extra.amount)
            Text("ถ้ายังไม่ได้โอน ไม่ต้องจ่าย").foregroundStyle(Theme.muted)
            slip("โอนไปแล้ว แนบสลิป", main: false)
        } else if extra.status == "paid_review" {
            CardAmount(label: "ยอด", value: extra.amount)
        } else if extra.hasSlip {
            if again { payBox } else { CardAmount(label: "ยอด", value: extra.amount) }
            slip("แนบสลิปใหม่", main: true)
            Button(again ? "ซ่อน QR" : "ดู QR อีกครั้ง") { withAnimation(Motion.swap) { again.toggle() } }.buttonStyle(CardButtonStyle())
        } else {
            if !extra.note.isEmpty { NoteLine(text: extra.note) }
            payBox
            slip("แนบสลิป", main: true)
            Button("ไม่จ่าย") { asking = true }.buttonStyle(CardButtonStyle()).disabled(busy != nil)
        }
    }

    private var payBox: some View {
        OrderPayBox(orderId: orderId, qrPath: "/orders/\(orderId)/extras/\(extra.id)/qr", amount: extra.amount, shopName: shopName)
    }

    private func slip(_ title: String, main: Bool) -> some View {
        PhotosPicker(selection: $pick, matching: .images) { Text(busy ?? title) }
            .buttonStyle(CardButtonStyle(main: main))
            .disabled(busy != nil)
    }

    private func upload(_ item: PhotosPickerItem) async {
        error = nil
        busy = "กำลังอ่านสลิป…"
        do {
            try await ExtraSlip.send(item, orderId, extra.id) { busy = "กำลังส่งสลิป…" }
        } catch { self.error = error.localizedDescription }
        await reload()
        busy = nil
        pick = nil
    }

    private func decline() async {
        error = nil
        busy = "กำลังส่ง…"
        do {
            let _: EmptyResponse = try await APIClient.shared.post("/orders/\(orderId)/extras/\(extra.id)/cancel")
        } catch { self.error = error.localizedDescription }
        await reload()
        busy = nil
    }
}

/// เหตุผลที่ร้านใส่มา
private struct NoteLine: View {
    let text: String
    var body: some View {
        Text(text).fixedSize(horizontal: false, vertical: true)
            .padding(.horizontal, 12).padding(.vertical, 8)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Theme.fill, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
    }
}
