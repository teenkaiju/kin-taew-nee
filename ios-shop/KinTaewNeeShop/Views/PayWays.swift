import SwiftUI

/// ลูกค้าจ่ายแบบไหนได้ (เจ้าของสั่ง 2 ม.ค. 2570): สแกน QR · เลขพร้อมเพย์ · เลขบัญชีธนาคาร · บันทึกทันทีที่กด · คู่กับเว็บ PayWaysSettings.tsx
struct PayWaysCard: View {
    /// บัญชีเปลี่ยนแล้ว โหลดประวัติใหม่
    let changed: () async -> Void
    @EnvironmentObject private var store: ShopStore
    @StateObject private var banks = Loader<BanksResponse>("/banks")
    @State private var busy = false
    @State private var form = false

    private static let ways: [(id: String, title: String, sub: String)] = [
        ("qr", "สแกน QR", "ยอดขึ้นให้เอง ลูกค้าไม่ต้องพิมพ์"),
        ("number", "เลขพร้อมเพย์", "ลูกค้าเห็นเลขเต็ม คัดลอกไปโอน"),
        ("bank", "เลขบัญชีธนาคาร", "ลูกค้าเห็นเลขบัญชีเต็ม คัดลอกไปโอน"),
    ]

    var body: some View {
        if let shop = store.shop {
            let on = (shop.payWays ?? "qr").split(separator: ",").map(String.init)
            Section2(title: "ลูกค้าจ่ายแบบไหนได้", note: on.count > 1 ? "เปิดหลายแบบ ลูกค้าเลือกเองตอนจ่าย" : "เปิดแบบเดียว ลูกค้าเห็นแบบนี้เลย") {
                ForEach(Self.ways, id: \.id) { w in
                    SwitchRow(title: w.title, sub: w.sub, on: Binding(get: { on.contains(w.id) }, set: { set(w.id, $0, on, hasBank: shop.bankAccount != nil) }))
                }
                Divider()
                HStack(spacing: 12) {
                    let bank = banks.data?.banks.first { $0.code == shop.bankCode }
                    BankLogo(path: bank?.logoUrl)
                    VStack(alignment: .leading, spacing: 0) {
                        if let no = shop.bankAccount {
                            Text("\(bank?.name ?? "บัญชีธนาคาร") ลงท้าย \(no.suffix(4))").font(.b(16, .semibold)).foregroundStyle(Theme.ink)
                            Text(shop.bankHolder ?? "").hint()
                        } else {
                            Text("ยังไม่ได้ใส่บัญชีธนาคาร").font(.b(15)).foregroundStyle(Theme.muted)
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    Button(shop.bankAccount == nil ? "เพิ่มบัญชี" : "เปลี่ยน") { form = true }
                        .font(.b(15, .semibold)).foregroundStyle(Theme.ink).padding(.horizontal, 16).frame(minHeight: 44).background(Theme.fill, in: Capsule()).buttonStyle(.plain)
                }
            }
            .disabled(busy)
            .task { await banks.load() }
            .sheet(isPresented: $form) {
                NavigationStack { BankForm(shop: shop, banks: banks.data?.banks ?? [], on: on) { form = false; await changed() } }
            }
        }
    }

    private func set(_ id: String, _ turnOn: Bool, _ on: [String], hasBank: Bool) {
        if id == "bank", turnOn, !hasBank { form = true; return }
        let next = turnOn ? on + [id] : on.filter { $0 != id }
        guard !next.isEmpty else { Toast.show("ต้องเปิดอย่างน้อย 1 แบบ"); return }
        busy = true
        Task {
            do { try await store.patch(["pay_ways": next]) } catch { Toast.show(error) }
            busy = false
        }
    }
}

private struct BankForm: View {
    let shop: MyShop
    let banks: [BankInfo]
    let on: [String]
    let done: () async -> Void
    @EnvironmentObject private var store: ShopStore
    @Environment(\.dismiss) private var dismiss
    @State private var code = ""
    @State private var account = ""
    @State private var holder = ""
    @State private var asking = false
    @State private var busy = false
    @State private var error: String?

    private var digits: String { account.filter(\.isNumber) }
    private var bank: BankInfo? { banks.first { $0.code == code } }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                VStack(alignment: .leading, spacing: 5) {
                    Text("ธนาคาร").font(.b(14)).foregroundStyle(Theme.muted)
                    NavigationLink { BankList(banks: banks, code: $code) } label: {
                        HStack(spacing: 12) {
                            BankLogo(path: bank?.logoUrl)
                            Text(bank?.name ?? "เลือกธนาคาร").font(.b(16, .medium)).foregroundStyle(bank == nil ? Theme.muted : Theme.ink).frame(maxWidth: .infinity, alignment: .leading)
                            Image(systemName: "chevron.right").font(.system(size: 14, weight: .semibold)).foregroundStyle(Theme.muted)
                        }
                        .padding(.horizontal, 14).frame(minHeight: 60)
                        .background(Theme.surface, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                }
                Field(label: "เลขบัญชี", text: $account, keyboard: .numberPad)
                Field(label: "ชื่อบัญชี", text: $holder, hint: "ต้องตรงกับสมุดบัญชี ลูกค้าเทียบชื่อนี้ก่อนโอน และระบบใช้เทียบกับสลิป")
                ErrorBanner(message: error)
                Button(busy ? "กำลังบันทึก…" : "ตรวจก่อนบันทึก") { check() }.buttonStyle(PrimaryButtonStyle()).disabled(busy)
            }
            .padding(16)
        }
        .background(Theme.bgSoft)
        .navigationTitle("บัญชีธนาคาร")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar { ToolbarItem(placement: .cancellationAction) { Button("ปิด") { dismiss() } } }
        .onAppear {
            guard code.isEmpty, account.isEmpty else { return }
            code = shop.bankCode ?? ""
            account = shop.bankAccount ?? ""
            holder = shop.bankHolder ?? ""
        }
        .confirm(shop.bankAccount == nil ? "เพิ่มบัญชีนี้?" : "เปลี่ยนเลขรับเงิน?", isPresented: $asking) {
            Button(shop.bankAccount == nil ? "เพิ่มบัญชี" : "เปลี่ยนเป็นเลขใหม่") { Task { await save() } }
            Button("กลับไปแก้", role: .cancel) {}
        } message: {
            let old = shop.bankAccount.map { no in "เดิม \(banks.first { $0.code == shop.bankCode }?.name ?? "") \(no) \(shop.bankHolder ?? "")\n" } ?? ""
            Text("\(old)ใหม่ \(bank?.name ?? "") \(digits) \(holder)\nตรวจเลขกับสมุดบัญชีอีกครั้ง ลูกค้าเห็นเลขใหม่ทันที ระบบเก็บประวัติและแจ้งเตือนทุกเครื่องของคุณ")
        }
    }

    private func check() {
        error = bank == nil ? "เลือกธนาคารก่อน"
            : !(10...15).contains(digits.count) ? "เลขบัญชีต้องเป็นตัวเลข 10 ถึง 15 หลัก"
            : holder.trimmingCharacters(in: .whitespaces).isEmpty ? "ใส่ชื่อบัญชีให้ตรงกับสมุดบัญชี" : nil
        if error == nil { asking = true }
    }

    private func save() async {
        busy = true
        defer { busy = false }
        var json: [String: Any?] = ["bank_code": code, "bank_account": digits, "bank_holder": holder.trimmingCharacters(in: .whitespaces)]
        // เพิ่มบัญชีครั้งแรก = ตั้งใจเปิดแบบเลขบัญชี
        if shop.bankAccount == nil { json["pay_ways"] = on + ["bank"] }
        do {
            try await store.patch(json)
            Haptic.success()
            Toast.show("บันทึกบัญชีแล้ว")
            await done()
        } catch { self.error = userMessage(error) }
    }
}

/// เลือกธนาคาร: ที่ใช้บ่อยขึ้นก่อน ที่เหลือค้นหาเจอ
private struct BankList: View {
    let banks: [BankInfo]
    @Binding var code: String
    @State private var q = ""
    @Environment(\.dismiss) private var dismiss
    private var shown: [BankInfo] {
        let w = q.trimmingCharacters(in: .whitespaces)
        return w.isEmpty ? banks.filter(\.listed) : banks.filter { $0.name.localizedCaseInsensitiveContains(w) }
    }

    var body: some View {
        List {
            ForEach(shown) { b in
                Button { code = b.code; dismiss() } label: {
                    HStack(spacing: 12) {
                        BankLogo(path: b.logoUrl, size: 36)
                        Text(b.name).font(.b(16)).foregroundStyle(Theme.ink).frame(maxWidth: .infinity, alignment: .leading)
                        if b.code == code { Image(systemName: "checkmark").foregroundStyle(Theme.brand) }
                    }
                    .frame(minHeight: 48).contentShape(Rectangle())
                }
                .accessibilityAddTraits(b.code == code ? .isSelected : [])
            }
            if shown.isEmpty { Text(banks.isEmpty ? "โหลดรายชื่อไม่ได้ ปิดแล้วเปิดใหม่" : "ไม่พบธนาคารนี้").foregroundStyle(Theme.muted) }
        }
        .searchable(text: $q, placement: .navigationBarDrawer(displayMode: .always), prompt: "ค้นหาธนาคาร")
        .navigationTitle("เลือกธนาคาร")
        .navigationBarTitleDisplayMode(.inline)
    }
}

struct BankInfo: Decodable, Identifiable, Hashable { let code: String; let name: String; let listed: Bool; let logoUrl: String?; var id: String { code } }
struct BanksResponse: Decodable { let banks: [BankInfo] }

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
