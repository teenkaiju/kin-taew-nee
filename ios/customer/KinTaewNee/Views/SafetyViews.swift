import SwiftUI

/// ข้อกำหนด App Store: แจ้งข้อความไม่เหมาะสม · บล็อกร้าน · ติดต่อเรา · ลบบัญชี
enum Safety {
    static let contactEmail = "teenkaiju21@gmail.com"
    static let reasons = ["ข้อความหยาบคายหรือคุกคาม", "สแปมหรือโฆษณา", "หลอกลวงหรือขอเงินนอกระบบ", "อื่น ๆ"]

    static func block(shopId: String) async throws {
        let _: EmptyResponse = try await APIClient.shared.post("/shops/\(shopId)/block")
        NotificationCenter.default.post(name: blocksChanged, object: nil)
    }

    static func unblock(shopId: String) async throws {
        try await APIClient.shared.delete("/shops/\(shopId)/block")
        NotificationCenter.default.post(name: blocksChanged, object: nil)
    }

    /// ร้านที่บล็อกเปลี่ยน → หน้าแรกและสุ่มโหลดใหม่
    static let blocksChanged = Notification.Name("ktn.blocksChanged")
}

/// แจ้งข้อความแชทที่ไม่เหมาะสม (POST /orders/:id/report) ผู้ดูแลจะตรวจ
struct ReportChatView: View {
    let orderId: String
    let messageId: String?
    let quoted: String?
    var onBlock: (() -> Void)?
    @Environment(\.dismiss) private var dismiss
    @State private var reason = Safety.reasons[0]
    @State private var detail = ""
    @State private var sending = false
    @State private var sent = false
    @State private var error: String?

    var body: some View {
        NavigationStack {
            Form {
                if let quoted {
                    Section("ข้อความที่แจ้ง") { Text(quoted).foregroundStyle(Theme.muted) }
                }
                Section("เหตุผล") {
                    Picker("เหตุผล", selection: $reason) {
                        ForEach(Safety.reasons, id: \.self) { Text($0).tag($0) }
                    }
                    .pickerStyle(.inline)
                    .labelsHidden()
                    TextField("รายละเอียดเพิ่มเติม (ไม่บังคับ)", text: $detail, axis: .vertical)
                        .lineLimit(2...5)
                }
                Section {
                    Text("ผู้ดูแลจะได้รับเรื่องและตรวจข้อความล่าสุดในแชทนี้ ถ้าไม่อยากคุยกับร้านนี้อีก บล็อกร้านได้ทันที")
                        .font(.kFootnote).foregroundStyle(Theme.muted)
                    if let onBlock {
                        Button("ส่งเรื่องและบล็อกร้านนี้", role: .destructive) {
                            Task {
                                if await send(showDone: false) {
                                    onBlock()
                                    dismiss()
                                }
                            }
                        }
                    }
                }
                if let error { Section { ErrorBanner(message: error) } }
            }
            .navigationTitle("แจ้งข้อความไม่เหมาะสม")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("ยกเลิก") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button(sending ? "กำลังส่ง…" : "ส่ง") { Task { await send(showDone: true) } }.disabled(sending)
                }
            }
            .alert("ส่งเรื่องแล้ว", isPresented: $sent) {
                Button("ตกลง") { dismiss() }
            } message: {
                Text("ขอบคุณที่แจ้ง ผู้ดูแลจะตรวจข้อความนี้")
            }
        }
        .tint(Theme.brand)
    }

    @discardableResult
    private func send(showDone: Bool) async -> Bool {
        sending = true
        defer { sending = false }
        let extra = detail.trimmingCharacters(in: .whitespacesAndNewlines)
        let text = String((extra.isEmpty ? reason : "\(reason): \(extra)").prefix(500))
        do {
            let _: EmptyResponse = try await APIClient.shared.post("/orders/\(orderId)/report", json: ["reason": text, "message_id": messageId])
            error = nil
            if showDone { sent = true }
            return true
        } catch {
            self.error = error.localizedDescription
            return false
        }
    }
}

/// ร้านที่บล็อกไว้ (GET /blocks) เลิกบล็อกได้
struct BlockedShopsView: View {
    @State private var ids: [String] = []
    @State private var names: [String: String] = [:]
    @State private var loaded = false
    @State private var error: String?

    var body: some View {
        List {
            if let error { ErrorBanner(message: error) }
            if loaded && ids.isEmpty {
                ContentUnavailableView("ยังไม่ได้บล็อกร้านไหน", systemImage: "hand.raised", description: Text("บล็อกร้านได้จากแชทออเดอร์หรือหน้าร้าน ร้านที่บล็อกจะไม่แสดงในหน้าแรกกับการสุ่ม และส่งข้อความหาคุณไม่ได้"))
            }
            ForEach(ids, id: \.self) { id in
                HStack {
                    Text(names[id] ?? "ร้าน \(id.prefix(8))").font(.kBody)
                    Spacer()
                    Button("เลิกบล็อก") { Task { await unblock(id) } }
                        .font(.kSubheadline)
                        .tint(Theme.brand)
                }
            }
        }
        .navigationTitle("ร้านที่บล็อกไว้")
        .task { await load() }
    }

    private func load() async {
        do {
            let r: BlocksResponse = try await APIClient.shared.get("/blocks")
            ids = r.shopIds
            for id in r.shopIds where names[id] == nil {
                if let d = try? await APIClient.shared.get("/shops/\(id)", as: ShopNameOnly.self) { names[id] = d.shop.name }
            }
            error = nil
        } catch {
            self.error = error.localizedDescription
        }
        loaded = true
    }

    private func unblock(_ id: String) async {
        do {
            try await Safety.unblock(shopId: id)
            ids.removeAll { $0 == id }
        } catch {
            self.error = error.localizedDescription
        }
    }
}

private struct ShopNameOnly: Decodable {
    struct S: Decodable { let name: String }
    let shop: S
}

/// ติดต่อเราและช่วยเหลือ
struct SupportView: View {
    var body: some View {
        List {
            Section {
                NavigationLink { TeamChatView() } label: { Label("แชทกับทีมงาน", systemImage: "bubble.left") }
            } footer: {
                Text("ทีมงานตอบแล้วจะมีแจ้งเตือน เรื่องออเดอร์ให้บอกเลขออเดอร์มาด้วย")
            }
            Section {
                Link(destination: URL(string: "mailto:\(Safety.contactEmail)?subject=%E0%B8%95%E0%B8%B4%E0%B8%94%E0%B8%95%E0%B9%88%E0%B8%AD%E0%B8%81%E0%B8%B4%E0%B8%99%E0%B9%81%E0%B8%96%E0%B8%A7%E0%B8%99%E0%B8%B5%E0%B9%89")!) {
                    Label("อีเมลถึงทีมกินแถวนี้", systemImage: "envelope")
                }
                Text(Safety.contactEmail).font(.kFootnote).foregroundStyle(Theme.muted).textSelection(.enabled)
            } footer: {
                Text("ตอบภายใน 1-2 วันทำการ เรื่องออเดอร์ให้แนบเลขออเดอร์มาด้วย")
            }
            Section("เรื่องที่พบบ่อย") {
                FAQ(q: "อยากยกเลิกออเดอร์", a: "เปิดออเดอร์แล้วกด ยกเลิก ได้ก่อนร้านเริ่มทำ ถ้าร้านรับแล้วให้แชทคุยกับร้าน")
                FAQ(q: "จ่ายแล้วแต่ร้านยังไม่ยืนยัน", a: "แนบสลิปในหน้าออเดอร์ ร้านจะตรวจและยืนยัน ถ้าเกิน 15 นาทีให้แชทหาร้าน")
                FAQ(q: "เจอข้อความไม่เหมาะสมจากร้าน", a: "ในแชทกดปุ่ม ... มุมขวาบน แล้วเลือก แจ้งข้อความไม่เหมาะสม หรือ บล็อกร้านนี้")
                FAQ(q: "อยากลบบัญชี", a: "ไปที่ บัญชี แล้วกด ลบบัญชี ด้านล่างสุด")
            }
            Section("เอกสาร") {
                Link("ข้อกำหนดการใช้งาน", destination: Config.siteOrigin.appendingPathComponent("terms"))
                Link("นโยบายความเป็นส่วนตัว", destination: Config.siteOrigin.appendingPathComponent("privacy"))
            }
        }
        .tint(Theme.brand)
        .navigationTitle("ติดต่อและช่วยเหลือ")
    }
}

private struct FAQ: View {
    let q: String
    let a: String
    var body: some View {
        DisclosureGroup {
            Text(a).font(.kSubheadline).foregroundStyle(Theme.muted)
        } label: {
            Text(q).font(.kBody).foregroundStyle(Theme.ink)
        }
    }
}
