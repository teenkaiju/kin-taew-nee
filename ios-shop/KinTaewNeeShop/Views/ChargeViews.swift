import SwiftUI

/// ร้านเก็บเงินเพิ่มด้วย QR ในแชท (#211) · คู่กับ src/components/ChargeCard.tsx และ chat/ChargeSheet.tsx · คนส่งเก็บเงินและเช็กสลิปไม่ได้

/// เปิดหน้าใส่จำนวนเงิน (note = ข้อความของลูกค้าที่ขอเพิ่ม)
struct ChargeStart: Identifiable {
    let id = UUID()
    var note = ""
}

/// แป้นจำนวนเงิน · ตรงกับ src/lib/money-pad.ts · คิดสตางค์จากตัวหนังสือ ไม่คูณทศนิยม
enum MoneyPad {
    static let keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "back"]

    /// ทศนิยมไม่เกิน 2 ตำแหน่ง บาทไม่เกิน 4 หลัก
    static func press(_ text: String, _ key: String) -> String {
        if key == "back" { return String(text.dropLast()) }
        let parts = text.split(separator: ".", omittingEmptySubsequences: false).map(String.init)
        let whole = parts.first ?? ""
        let part = parts.count > 1 ? parts[1] : nil
        if key == "." { return part == nil ? "\(whole.isEmpty ? "0" : whole)." : text }
        if let part { return part.count < 2 ? text + key : text }
        if whole == "0" { return key }
        return whole.count < 4 ? text + key : text
    }

    static func satang(_ text: String) -> Int {
        let parts = text.split(separator: ".", omittingEmptySubsequences: false).map(String.init)
        let part = parts.count > 1 ? parts[1] : ""
        return (Int(parts.first ?? "") ?? 0) * 100 + (Int(part.padding(toLength: 2, withPad: "0", startingAt: 0)) ?? 0)
    }
}

/// ใส่จำนวนเงินแล้วส่ง QR ให้ลูกค้าจ่ายในแชท
struct ChargeSheet: View {
    let orderId: String
    let who: String
    let code: String
    let onSent: @MainActor () async -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var text = ""
    @State private var note: String
    @State private var busy = false
    @State private var error: String?
    @State private var done = 0
    @FocusState private var typing: Bool

    /// ตรงกับเซิร์ฟเวอร์ (CHARGE_MIN CHARGE_MAX)
    private static let least = 100
    private static let most = 50000

    init(orderId: String, who: String, code: String, note: String, onSent: @escaping @MainActor () async -> Void) {
        self.orderId = orderId
        self.who = who
        self.code = code
        self.onSent = onSent
        _note = State(initialValue: note)
    }

    private var amount: Int { MoneyPad.satang(text) }
    private var over: Bool { amount > Self.most }
    private var ok: Bool { amount >= Self.least && !over }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 14) {
                    VStack(spacing: 4) {
                        Text("\(who) · ออเดอร์ #\(code)").font(.kSubheadline).foregroundStyle(Theme.muted).multilineTextAlignment(.center)
                        Text("\(text.isEmpty ? "0" : text)฿").font(.noto(56, .largeTitle, .bold)).monospacedDigit().foregroundStyle(Theme.ink).lineLimit(1).minimumScaleFactor(0.5)
                            .accessibilityLabel("จำนวนเงิน \(text.isEmpty ? "0" : text) บาท")
                        if over { warn("เก็บได้ไม่เกิน \(baht(Self.most)) ต่อครั้ง") } else if let error { warn(error) }
                    }
                    .frame(maxWidth: .infinity, minHeight: 150)
                    VStack(alignment: .leading, spacing: 6) {
                        Text("หมายเหตุ (ไม่ใส่ก็ได้)").font(.kFootnote.weight(.semibold)).foregroundStyle(Theme.ink)
                        TextField("เช่น ค่าส่งเพิ่ม", text: $note).font(.kBody).focused($typing).submitLabel(.done)
                            .padding(.horizontal, 14).frame(minHeight: 48).background(Theme.fill, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                            .accessibilityLabel("หมายเหตุ")
                            .onChange(of: note) { _, v in if v.count > 140 { note = String(v.prefix(140)) } }
                    }
                    if !typing { pad }
                }
                .padding(.horizontal, 20).padding(.bottom, 12)
                .frame(maxWidth: 460)
                .frame(maxWidth: .infinity)
            }
            .scrollBounceBehavior(.basedOnSize)
            .background(Theme.surface)
            .navigationTitle("เก็บเงินเพิ่ม")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button { dismiss() } label: { Image(systemName: "xmark") }.accessibilityLabel("ปิด")
                }
            }
            .safeAreaInset(edge: .bottom) {
                Button(ok ? "ส่ง QR \(baht(amount)) ในแชท" : "ส่ง QR ในแชท") { Task { await send() } }
                    .buttonStyle(PrimaryButtonStyle(height: 52))
                    .disabled(!ok || busy)
                    .frame(maxWidth: 460)
                    .padding(.horizontal, 20).padding(.vertical, 10)
                    .frame(maxWidth: .infinity)
                    .background(Theme.surface)
            }
        }
        .sensoryFeedback(.success, trigger: done)
    }

    private func warn(_ t: String) -> some View {
        Text(t).font(.kSubheadline).foregroundStyle(Theme.bad).multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true)
    }

    private var pad: some View {
        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: 3), spacing: 8) {
            ForEach(MoneyPad.keys, id: \.self) { k in
                Button {
                    Haptic.tap()
                    error = nil
                    text = MoneyPad.press(text, k)
                } label: {
                    Group { if k == "back" { Image(systemName: "delete.left") } else { Text(k) } }
                        .font(.noto(24, .title2, .semibold)).foregroundStyle(Theme.ink)
                        .frame(maxWidth: .infinity, minHeight: 54)
                        .background(Theme.fill, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                        .contentShape(Rectangle())
                }
                .buttonStyle(RowButtonStyle())
                .accessibilityLabel(k == "back" ? "ลบตัวท้าย" : k == "." ? "จุดทศนิยม" : k)
            }
        }
    }

    @MainActor
    private func send() async {
        guard ok, !busy else { return }
        busy = true
        error = nil
        defer { busy = false }
        do {
            try await APIClient.shared.run("POST", "/orders/\(orderId)/charges", ["amount": amount, "note": note.trimmingCharacters(in: .whitespacesAndNewlines)])
            done += 1
            await onSent()
            dismiss()
        } catch { self.error = error.localizedDescription }
    }
}

/// แผ่นใส่ในออเดอร์และแผ่นเก็บเงินเพิ่มของห้องแชท
struct NoteAndCharge: ViewModifier {
    let orderId: String
    let who: String
    let code: String
    let canCharge: Bool
    @Binding var noting: NoteStart?
    @Binding var charging: ChargeStart?
    let onReply: (ChatQuote) -> Void
    let reload: @MainActor () async -> Void
    /// เปิดหลังแผ่นหมายเหตุปิดสนิท (เปิดสองแผ่นพร้อมกันไม่ได้)
    @State private var next: ChargeStart?
    /// แผ่นหมายเหตุที่กำลังเปิด · noting เป็นแค่คำขอ รับแล้วล้างทันที แตะบรรทัดเดิมซ้ำจึงเปิดได้ทุกครั้ง
    @State private var sheet: NoteStart?
    /// แตะระหว่างที่แผ่นเดิมกำลังปิด: รอปิดสนิทแล้วค่อยเปิด ไม่อย่างนั้น iOS ไม่เปิดให้
    @State private var waiting: NoteStart?
    @State private var up = false

    @ViewBuilder
    func body(content: Content) -> some View {
        if UserDefaults.standard.bool(forKey: "ktn.oldNote") {
            content
                .sheet(item: $noting, onDismiss: follow) { s in
                    OrderNoteSheet(orderId: orderId, start: s, onReply: onReply, onSaved: reload, onCharge: canCharge ? { next = ChargeStart(note: $0) } : nil)
                }
                .sheet(item: $charging) { c in ChargeSheet(orderId: orderId, who: who, code: code, note: c.note, onSent: reload) }
        } else { fixed(content) }
    }

    private func fixed(_ content: Content) -> some View {
        content
            .sheet(item: $sheet, onDismiss: follow) { s in
                OrderNoteSheet(orderId: orderId, start: s, onReply: onReply, onSaved: reload, onCharge: canCharge ? { next = ChargeStart(note: $0) } : nil)
                    .onAppear { up = true }
            }
            .sheet(item: $charging) { c in ChargeSheet(orderId: orderId, who: who, code: code, note: c.note, onSent: reload) }
            .onChange(of: noting?.id) { _, id in
                guard id != nil, let n = noting else { return }
                noting = nil
                if up { waiting = n } else { show(n) }
            }
    }

    private func show(_ n: NoteStart) {
        sheet = nil
        DispatchQueue.main.async { sheet = n }
    }

    private func follow() {
        up = false
        if let n = waiting {
            waiting = nil
            show(n)
        } else if let n = next {
            next = nil
            charging = n
        }
    }
}

/// การ์ด "ขอเก็บเงินเพิ่ม" ฝั่งร้าน
struct ShopChargeCard: View {
    let extra: OrderExtra
    let courier: Bool
    let busy: Bool
    let onSlip: () -> Void
    /// (คำสั่งท้ายที่อยู่, ข้อมูล)
    let act: (String, [String: Any?]) -> Void
    @State private var asking = false

    private var checking: Bool { extra.status == "paid_review" }
    private var status: String {
        if checking { return courier ? "หน้าร้านกำลังเช็ก" : "รอเช็กเงิน" }
        return extra.hasSlip == true ? "รอสลิปใหม่" : "รอลูกค้าจ่าย"
    }

    var body: some View {
        if extra.status == "paid" {
            DoneCard(title: "จ่ายเพิ่มแล้ว \(baht(extra.amount))", time: extra.updatedAt.map(BKK.time))
        } else if extra.status == "rejected" {
            DoneCard(title: "ลูกค้าไม่จ่าย \(baht(extra.amount))", ok: false)
        } else if extra.status == "cancelled" {
            DoneCard(title: extra.ended == true ? "ปิดการเก็บเงินเพิ่มแล้ว" : "ร้านยกเลิกการเก็บเงินเพิ่ม", ok: false)
        } else {
            ChatCard(title: "ขอเก็บเงินเพิ่ม", status: (status, Theme.warn)) {
                if let n = extra.note, !n.isEmpty {
                    Text(n).fixedSize(horizontal: false, vertical: true)
                        .padding(.horizontal, 12).padding(.vertical, 8).frame(maxWidth: .infinity, alignment: .leading)
                        .background(Theme.fill, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                }
                CardAmount(label: "ยอด", value: extra.amount)
                if !courier { actions.disabled(busy) }
            }
            .sheet(isPresented: $asking) {
                ChatAskSheet(title: "ไม่พบเงิน \(baht(extra.amount)) ใช่ไหม", note: "เช็กในแอปธนาคารก่อน ลูกค้าจะต้องแนบสลิปใหม่", yes: "ไม่พบเงินเข้า", no: "กลับไปเช็ก") {
                    act("confirm", ["ok": false])
                }
            }
        }
    }

    @ViewBuilder
    private var actions: some View {
        if checking {
            Button(action: onSlip) {
                HStack(spacing: 10) {
                    Image(systemName: "doc.text").font(.system(size: 18)).frame(width: 38, height: 40).background(Theme.surface, in: RoundedRectangle(cornerRadius: 8, style: .continuous))
                    VStack(alignment: .leading, spacing: 0) {
                        Text("สลิปของลูกค้า").font(.kSubheadline.weight(.medium))
                        if let at = extra.slipUploadedAt { Text("แนบเมื่อ \(BKK.time(at))").font(.kFootnote).foregroundStyle(Theme.muted) }
                    }
                    Spacer(minLength: 4)
                    Text("ดูสลิป").font(.kSubheadline.weight(.semibold)).foregroundStyle(Theme.brand)
                }
                .foregroundStyle(Theme.ink)
                .padding(.leading, 8).padding(.trailing, 12).padding(.vertical, 8).frame(minHeight: 56)
                .background(Theme.fill, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            HStack(spacing: 8) {
                Button("ไม่พบเงินเข้า") { asking = true }.buttonStyle(CardButtonStyle())
                Button("ได้รับเงินแล้ว") { act("confirm", ["ok": true]) }.buttonStyle(CardButtonStyle(main: true))
            }
        } else if extra.hasSlip == true {
            HStack(spacing: 8) {
                Button("ยกเลิก") { act("cancel", [:]) }.buttonStyle(CardButtonStyle())
                Button("ได้รับเงินแล้ว") { act("confirm", ["ok": true]) }.buttonStyle(CardButtonStyle())
            }
        } else {
            Button("ยกเลิก") { act("cancel", [:]) }.buttonStyle(CardButtonStyle())
        }
    }
}
