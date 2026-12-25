import SwiftUI

/// พนักงานบนมือถือ: รายชื่อ รหัสเชิญ และสิทธิ์ของตำแหน่งที่เลือก · แบบ: MS-Staff
struct PhoneStaff: View {
    @EnvironmentObject private var store: ShopStore
    @StateObject private var staff = Loader<StaffResponse>("/shop/staff")
    @State private var role = "front"
    @State private var removing: StaffResponse.Person?
    @State private var changing: StaffResponse.Person?

    /// ทำอะไรได้ · หน้าร้าน/ครัว · พนักงานส่ง (ตรงกับสิทธิ์ในเซิร์ฟเวอร์)
    private static let can = [
        "front": (["ออเดอร์ และตรวจสลิป", "แชทกับลูกค้า", "กดของหมด และออกคิวหน้าร้าน"], "ไม่เห็นยอดขาย เงิน และแก้เมนูไม่ได้"),
        "delivery": (["งานที่ร้านมอบให้ และแผนที่", "แชทของออเดอร์นั้น", "กดออกไปส่ง และส่งถึงแล้ว", "โทรหาลูกค้าได้ตอนกำลังส่ง"], "ไม่เห็นเมนู เงิน และออเดอร์ของคนอื่น"),
    ]
    private func label(_ r: String) -> String { r == "front" ? "หน้าร้าน/ครัว" : "พนักงานส่ง" }

    var body: some View {
        PhoneScroll(refresh: { await staff.load() }) {
            if let d = staff.data {
                ErrorBanner(message: staff.error)
                if d.noRider(store.shop) { PhoneAlert(text: StaffResponse.noRiderText) }
                people(d)
                invite(d)
                rights
            } else {
                LoadingOrError(error: staff.error) { await staff.load() }
            }
        }
        .phonePage("พนักงาน")
        .task { await staff.load() }
        .confirm("เอา \(removing?.name ?? "") ออกจากร้าน?", isPresented: .init(get: { removing != nil }, set: { if !$0 { removing = nil } }), presenting: removing) { p in
            Button("เอาออก", role: .destructive) { run("POST", "/shop/staff/\(p.id)/remove") }
            Button("ยกเลิก", role: .cancel) {}
        }
        .confirm("\(changing?.name ?? "") มีงานส่งค้างอยู่ \(changing?.activeJobs ?? 0) งาน เปลี่ยนสิทธิ์แล้วงานจะกลับมาที่ร้าน", isPresented: .init(get: { changing != nil }, set: { if !$0 { changing = nil } }), presenting: changing) { p in
            Button("เปลี่ยนสิทธิ์") { change(p) }
            Button("ยกเลิก", role: .cancel) {}
        }
    }

    private func people(_ d: StaffResponse) -> some View {
        PhoneGroup {
            row(d.owner.name, "คุณ", "เจ้าของ", .dark, Theme.ink)
            ForEach(d.staff) { p in
                PhoneLine()
                Menu {
                    if let e = p.email { Section(e) { EmptyView() } }
                    Button("เปลี่ยนเป็น\(label(p.role == "front" ? "delivery" : "front"))", systemImage: "arrow.left.arrow.right") { if p.role == "delivery", (p.activeJobs ?? 0) > 0 { changing = p } else { change(p) } }
                    Button("เอาออกจากร้าน", systemImage: "person.badge.minus", role: .destructive) { removing = p }
                } label: {
                    row(p.name ?? "ผู้ใช้", p.status, label(p.role), p.role == "front" ? .brand : .ok, Theme.shop, p.online)
                }
                .accessibilityLabel("จัดการ \(p.name ?? "ผู้ใช้") \(label(p.role)) \(p.status)")
            }
        }
    }

    private func row(_ name: String, _ sub: String, _ tag: String, _ tone: Pill.Tone, _ color: Color, _ online: Bool? = nil) -> some View {
        HStack(spacing: 12) {
            Initial(name: name, size: 46, color: color).overlay(alignment: .bottomTrailing) { if let online { OnlineDot(on: online) } }
            VStack(alignment: .leading, spacing: 0) {
                Text(name).font(.b(16, .bold)).lineLimit(1)
                Text(sub).font(.b(14)).foregroundStyle(Theme.muted).lineLimit(1)
            }
            Spacer(minLength: 0)
            Pill(text: tag, tone: tone).fixedSize()
        }
        .foregroundStyle(Theme.ink)
        .frame(minHeight: 71)
        .contentShape(Rectangle())
    }

    private func invite(_ d: StaffResponse) -> some View {
        PhoneCard(spacing: 12) {
            Text("เชิญคนใหม่").font(.b(17, .bold)).accessibilityAddTraits(.isHeader)
            PhoneSegs(options: [("front", "หน้าร้าน/ครัว"), ("delivery", "พนักงานส่ง")], value: $role)
            if let i = d.invites.first(where: { $0.role == role }) {
                HStack(spacing: 8) {
                    VStack(alignment: .leading, spacing: 0) {
                        Text("รหัสเชิญ\(label(role))").font(.b(14, .medium)).foregroundStyle(Theme.muted)
                        Text(i.code).font(.b(32, .bold)).kerning(1.5).lineLimit(1).minimumScaleFactor(0.5).textSelection(.enabled)
                    }
                    Spacer(minLength: 0)
                    CopyButton(text: i.code)
                }
                .padding(.horizontal, 16).padding(.vertical, 12)
                .background(Theme.bgSoft, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                HStack {
                    Text("ใช้ได้ครั้งเดียว \(i.expiresText)").font(.b(13)).foregroundStyle(Theme.muted)
                    Spacer(minLength: 0)
                    Menu {
                        Button("สร้างรหัสใหม่", systemImage: "arrow.clockwise") { run("POST", "/shop/staff/invites", ["role": role]) }
                        Button("ยกเลิกรหัส", systemImage: "xmark", role: .destructive) { run("POST", "/shop/staff/invites/\(i.code)/revoke") }
                    } label: { Image(systemName: "ellipsis").font(.system(size: 16, weight: .semibold)).foregroundStyle(Theme.ink).frame(width: 44, height: 32) }
                        .accessibilityLabel("จัดการรหัสเชิญ")
                }
            } else {
                ActButton(title: "สร้างรหัสเชิญ", look: .dark, height: 50, radius: 25) { await staff.run { try await APIClient.shared.run("POST", "/shop/staff/invites", ["role": role]) } }
                Text("ใช้ได้ครั้งเดียว ภายใน \(d.inviteHours ?? 48) ชม.").font(.b(13)).foregroundStyle(Theme.muted)
            }
            Text("พนักงานเปิดแอปนี้ เลือกเข้าร่วมร้าน แล้วใส่รหัส").font(.b(13)).foregroundStyle(Theme.muted)
        }
    }

    private var rights: some View {
        let r = Self.can[role]
        return PhoneCard(spacing: 12) {
            Text("\(label(role))เห็น").font(.b(17, .bold)).accessibilityAddTraits(.isHeader)
            ForEach(r?.0 ?? [], id: \.self) { t in
                HStack(spacing: 11) {
                    Image(systemName: "checkmark").font(.system(size: 13, weight: .bold)).foregroundStyle(Theme.ok).frame(width: 28, height: 28).background(Theme.okBg, in: Circle())
                    Text(t).font(.b(15, .medium))
                }
                .accessibilityElement(children: .combine)
            }
            Text(r?.1 ?? "").font(.b(14)).foregroundStyle(Theme.muted)
        }
    }

    private func change(_ p: StaffResponse.Person) { run("PATCH", "/shop/staff/\(p.id)", ["role": p.role == "front" ? "delivery" : "front"]) }

    private func run(_ method: String, _ path: String, _ json: [String: Any?] = [:]) {
        Task { await staff.run { try await APIClient.shared.run(method, path, json) } }
    }
}
