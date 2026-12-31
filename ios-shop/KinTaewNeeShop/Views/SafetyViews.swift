import SwiftUI

// กฎสโตร์ในแอปร้านค้า: ลบบัญชี · แจ้งและบล็อกลูกค้า · แจ้งรีวิว (คู่กับ DeletePage / BlockedPage / CustomerActions ของเว็บ)

// MARK: - ลบบัญชี

struct DeleteCheck: Decodable {
    struct Block: Decodable { let code: String; let error: String }
    struct Shop: Decodable { let role: String; let name: String; let tokens: Int; let staff: Int; let payback: Int }
    let ok: Bool
    let block: Block?
    let shop: Shop?
}

/// เจ้าของ = ร้านปิดถาวร · พนักงาน = ออกจากร้านให้เอง · หลังบ้านตัดสินว่าลบได้ไหม
struct DeleteAccountPage: View {
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var store: ShopStore
    @StateObject private var check = Loader<DeleteCheck>("/account/delete-check?with_shop=1")
    @State private var typed = ""
    @State private var asking = false
    @State private var busy = false
    @State private var error: String?
    static let word = "ลบบัญชี"

    private var owner: Bool { check.data?.shop?.role == "owner" }

    var body: some View {
        Page(title: "ลบบัญชี", form: true, refresh: { await check.load() }) {
            if let c = check.data {
                Section2(title: owner ? "ร้าน \(c.shop?.name ?? "") จะปิดถาวร" : "สิ่งที่จะหายไป") {
                    ForEach(lost(c), id: \.self) { line in
                        HStack(alignment: .firstTextBaseline, spacing: 10) {
                            Circle().fill(Theme.muted).frame(width: 5, height: 5).alignmentGuide(.firstTextBaseline) { $0[.bottom] + 3 }
                            Text(line).font(.kSubheadline).fixedSize(horizontal: false, vertical: true)
                        }
                        .accessibilityElement(children: .combine)
                    }
                }
                if let b = c.block {
                    ErrorBanner(message: b.error)
                } else {
                    VStack(alignment: .leading, spacing: 12) {
                        Text("พิมพ์ \"\(Self.word)\" เพื่อยืนยัน").font(.kHeadline)
                        TextField("", text: $typed, prompt: Text(Self.word).foregroundStyle(Theme.muted)).font(.kBody)
                            .textInputAutocapitalization(.never).autocorrectionDisabled()
                            .padding(.horizontal, 14).frame(minHeight: 48)
                            .background(Theme.bgSoft, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                            .accessibilityLabel("พิมพ์คำว่าลบบัญชีเพื่อยืนยัน")
                            .accessibilityIdentifier("delete-word")
                        ErrorBanner(message: error)
                        Button { asking = true } label: {
                            if busy { ProgressView().tint(.white) } else { Text(owner ? "ปิดร้านและลบบัญชีถาวร" : "ลบบัญชีถาวร") }
                        }
                        .buttonStyle(PhoneButtonStyle(look: .red))
                        .disabled(busy || typed.trimmingCharacters(in: .whitespaces) != Self.word)
                    }
                    .card()
                }
            } else {
                LoadingOrError(error: check.error) { await check.load() }
            }
        }
        .task { await check.load() }
        .confirm(owner ? "ปิดร้านและลบบัญชี?" : "ลบบัญชี?", isPresented: $asking) {
            Button(owner ? "ปิดร้านและลบบัญชี" : "ลบบัญชี", role: .destructive) { remove() }
            Button("ยกเลิก", role: .cancel) {}
        } message: { Text("กู้คืนไม่ได้") }
    }

    private func lost(_ c: DeleteCheck) -> [String] {
        var out: [String] = []
        if let s = c.shop {
            if owner {
                out.append("ลูกค้าไม่เห็นร้านและสั่งไม่ได้อีก เมนู โปรโมชัน และโฆษณาหายทั้งหมด")
                if s.tokens > 0 { out.append("Token ที่เหลือ \(num(s.tokens)) Token หายไป ไม่คืนเป็นเงิน") }
                if s.staff > 0 { out.append("พนักงาน \(s.staff) คนออกจากร้านโดยอัตโนมัติ") }
                if s.payback > 0 { out.append("ยอดโอนคืนจากแอป \(baht(s.payback)) ยังโอนเข้าพร้อมเพย์เดิมตามรอบ") }
            } else {
                out.append("ออกจากร้าน \(s.name) ให้เอง งานส่งที่ถืออยู่กลับไปที่ร้าน")
            }
        }
        return out + ["ชื่อ อีเมล เบอร์ ประวัติ และแชทของบัญชีนี้ รวมถึงฝั่งสั่งอาหาร", "ออกจากระบบทุกเครื่อง กู้คืนไม่ได้"]
    }

    private func remove() {
        busy = true
        error = nil
        Task {
            do {
                try await session.deleteAccount()
                store.reset()
                Toast.show("ลบบัญชีแล้ว")
            } catch {
                Haptic.error()
                self.error = userMessage(error)
                await check.load()
            }
            busy = false
        }
    }
}

// MARK: - ลูกค้าที่บล็อก

struct BlockedCustomers: Decodable {
    struct Customer: Decodable, Identifiable { let id: String; let name: String; let createdAt: Int }
    let customers: [Customer]
}

struct BlockedPage: View {
    @StateObject private var list = Loader<BlockedCustomers>("/shop/blocked")

    var body: some View {
        Page(title: "ลูกค้าที่บล็อก", form: true, refresh: { await list.load() }) {
            if let d = list.data {
                ErrorBanner(message: list.error)
                if d.customers.isEmpty { EmptyNote(text: "ยังไม่ได้บล็อกใคร บล็อกได้จากปุ่มธงในห้องแชทของลูกค้า") }
                ForEach(d.customers) { u in
                    HStack(spacing: 12) {
                        Initial(name: u.name, size: 44)
                        VStack(alignment: .leading, spacing: 0) {
                            Text(u.name).font(.kHeadline)
                            Text("บล็อกเมื่อ \(BKK.day(u.createdAt))").hint()
                        }
                        Spacer(minLength: 8)
                        Button("เลิกบล็อก") { Task { await list.run { try await APIClient.shared.run("DELETE", "/shop/blocked/\(u.id)") } } }
                            .buttonStyle(SecondaryButtonStyle(full: false))
                            .disabled(list.busy)
                    }
                    .card()
                }
                Text("ลูกค้าที่บล็อกสั่งร้านนี้ใหม่ไม่ได้ ออเดอร์ที่ค้างอยู่ยังทำต่อตามปกติ").hint()
            } else {
                LoadingOrError(error: list.error) { await list.load() }
            }
        }
        .task { await list.load() }
    }
}

// MARK: - ลบแชทฝั่งร้าน

extension ChatEntry {
    var deletePath: String {
        switch self {
        case .order(let o): "/orders/\(o.id)/chat"
        case .ask(let a): "/shop/asks/\(a.id)"
        }
    }

    var customer: String {
        switch self {
        case .order(let o): o.customer
        case .ask(let a): a.customerName
        }
    }
}

/// ถามก่อนลบ แล้วลบ · หายจากร้านทุกเครื่อง ลูกค้ายังเห็น · ลูกค้าทักใหม่ = แชทกลับมา
struct DeleteChat: ViewModifier {
    @Binding var asking: Bool
    let path: String
    let name: String
    let done: () -> Void

    func body(content: Content) -> some View {
        content.confirm("ลบแชทกับ \(name)?", isPresented: $asking) {
            Button("ลบแชท", role: .destructive) {
                Task {
                    do {
                        try await APIClient.shared.run("DELETE", path)
                        Toast.show("ลบแชทแล้ว", good: true)
                        done()
                    } catch { Toast.show(error) }
                }
            }
            Button("ยกเลิก", role: .cancel) {}
        } message: { Text("ข้อความจะหายจากร้านทุกเครื่องและเอากลับมาไม่ได้ ลูกค้ายังเห็นข้อความเดิม ถ้าลูกค้าทักมาใหม่ แชทจะกลับมา") }
    }
}

/// แตะค้างที่แถวในหน้ารวมแชทแล้วลบได้
struct DeletableChat: ViewModifier {
    let entry: ChatEntry
    @EnvironmentObject private var store: ShopStore
    @State private var asking = false

    func body(content: Content) -> some View {
        content
            .contextMenu { Button("ลบแชท", systemImage: "trash", role: .destructive) { asking = true } }
            .accessibilityAction(named: "ลบแชท") { asking = true }
            .modifier(DeleteChat(asking: $asking, path: entry.deletePath, name: entry.customer) { Task { await store.loadOrders() } })
    }
}

// MARK: - แจ้ง / บล็อกลูกค้าในห้องแชท

/// ปุ่ม ⋯ บนหัวห้องแชท: แจ้งทีมงานและลบแชท (เจ้าของและหน้าร้าน) · บล็อก (เจ้าของร้าน)
struct CustomerFlag: View {
    /// ห้องของออเดอร์ "/shop/orders/:id" หรือถามก่อนสั่ง "/shop/asks/:id"
    let path: String
    var report = "report-customer"
    var block = "block-customer"
    let name: String
    let owner: Bool
    /// ที่อยู่ API สำหรับลบแชทห้องนี้ (DELETE)
    let chat: String
    /// ดูรูปทั้งหมดในห้อง (nil = ห้องที่ส่งรูปไม่ได้)
    var photos: (() -> Void)?
    let deleted: () -> Void
    var done: () -> Void = {}
    @State private var reporting = false
    @State private var deleting = false
    @State private var blocking = false
    static let reasons = ["ข้อความหยาบคายหรือคุกคาม", "สั่งแล้วไม่จ่ายหรือไม่มารับ", "สลิปปลอมหรือหลอกลวง", "สแปมหรือโฆษณา"]

    var body: some View {
        Menu {
            if let photos { Button("รูปในแชท", systemImage: "photo.on.rectangle", action: photos) }
            Button("แจ้งทีมงาน", systemImage: "exclamationmark.bubble") { reporting = true }
            Button("ลบแชท", systemImage: "trash", role: .destructive) { deleting = true }
            if owner { Button("บล็อกลูกค้า", systemImage: "hand.raised", role: .destructive) { blocking = true } }
        // ชื่อปุ่มอยู่ในตัวปุ่มเอง: ใส่ครอบข้างนอกแล้วระบบเห็นเป็นปุ่มซ้อนปุ่ม VoiceOver กดไม่ติด
        } label: { Label("ตัวเลือกแชท", systemImage: "ellipsis").labelStyle(.iconOnly) }
            .modifier(DeleteChat(asking: $deleting, path: chat, name: name, done: deleted))
            .confirm("แจ้งทีมงานเรื่อง \(name)", isPresented: $reporting) {
                ForEach(Self.reasons, id: \.self) { r in Button(r) { send(report, ["reason": r], "ส่งแล้ว ทีมงานจะตรวจ") } }
                Button("ยกเลิก", role: .cancel) {}
            } message: { Text("ทีมงานจะเห็นเหตุผลและแชท 20 ข้อความล่าสุดของห้องนี้ ลูกค้าไม่รู้ว่าร้านแจ้ง") }
            .confirm("บล็อก \(name)?", isPresented: $blocking) {
                Button("บล็อกลูกค้า", role: .destructive) { send(block, [:], "บล็อก \(name) แล้ว") }
                Button("ยกเลิก", role: .cancel) {}
            } message: { Text("สั่งร้านนี้ใหม่ไม่ได้ ออเดอร์ที่ค้างอยู่ยังทำต่อตามปกติ เลิกบล็อกได้ในเพิ่มเติม") }
    }

    private func send(_ to: String, _ json: [String: Any?], _ said: String) {
        Task {
            do {
                try await APIClient.shared.run("POST", "\(path)/\(to)", json)
                Toast.show(said, good: true)
                done()
            } catch { Toast.show(error) }
        }
    }
}

// MARK: - แจ้งรีวิว

struct ReviewFlag: View {
    let orderId: String
    let name: String
    @State private var asking = false
    static let reasons = ["ข้อความหยาบคายหรือคุกคาม", "ไม่เกี่ยวกับร้านนี้", "มีข้อมูลส่วนตัว"]

    var body: some View {
        Button("แจ้งรีวิวนี้") { asking = true }
            .font(.kFootnote).foregroundStyle(Theme.muted)
            .frame(minHeight: 44).contentShape(Rectangle())
            .confirm("แจ้งรีวิวของ \(name)", isPresented: $asking) {
                ForEach(Self.reasons, id: \.self) { r in
                    Button(r) {
                        Task {
                            do {
                                try await APIClient.shared.run("POST", "/reviews/\(orderId)/report", ["reason": r])
                                Toast.show("ส่งแล้ว ทีมงานจะตรวจ", good: true)
                            } catch { Toast.show(error) }
                        }
                    }
                }
                Button("ยกเลิก", role: .cancel) {}
            } message: { Text("แจ้งได้เฉพาะรีวิวที่หยาบคาย ไม่เกี่ยวกับร้าน หรือมีข้อมูลส่วนตัว ทีมงานตรวจก่อนซ่อน") }
    }
}
