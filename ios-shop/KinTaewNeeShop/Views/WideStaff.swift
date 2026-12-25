import SwiftUI

/// พนักงานบนจอกว้าง: รายชื่อและรหัสเชิญ | ตารางสิทธิ์ | คนที่เลือก · แบบ: S2-Staff
struct WideStaff: View {
    @EnvironmentObject private var store: ShopStore
    @EnvironmentObject private var router: Router
    @Environment(\.screen) private var screen
    @StateObject private var staff = Loader<StaffResponse>("/shop/staff")
    /// คนที่เลือก ("" = เจ้าของ)
    @State private var picked: String?
    @State private var inviteRole = "front"
    @State private var removing: StaffResponse.Person?
    @State private var changing: StaffResponse.Person?

    /// ทำอะไรได้ · เจ้าของ หน้าร้าน/ครัว พนักงานส่ง (ตรงกับสิทธิ์ในเซิร์ฟเวอร์)
    private static let rights: [(String, Bool, Bool, Bool)] = [
        ("ออเดอร์และตรวจสลิป", true, true, false),
        ("งานที่มอบให้ไปส่ง", true, true, true),
        ("แชทกับลูกค้า", true, true, true),
        ("โทรหาลูกค้า (คนส่ง: ตอนกำลังส่ง)", true, true, true),
        ("กดของหมด", true, true, false),
        ("แก้เมนูและราคา", true, false, false),
        ("ยอดขาย บัญชี คืนเงิน", true, false, false),
        ("ตั้งค่าร้านและพนักงาน", true, false, false),
    ]

    private func label(_ r: String) -> String { r == "owner" ? "เจ้าของ" : r == "front" ? "หน้าร้าน/ครัว" : "พนักงานส่ง" }

    var body: some View {
        Group {
            if let d = staff.data {
                let person = d.staff.first { $0.id == picked }
                HStack(spacing: Screen.gap) {
                    people(d).panel().frame(width: screen.roomy ? 330 : 300)
                    if screen.roomy {
                        ScrollView { matrix(person?.role ?? "owner").padding(20) }.panel()
                        detail(d, person).panel().frame(width: 318)
                    } else {
                        ScrollView {
                            VStack(spacing: 20) {
                                detail(d, person)
                                Rectangle().fill(Theme.line).frame(height: 1)
                                matrix(person?.role ?? "owner").padding([.horizontal, .bottom], 18)
                            }
                        }
                        .panel()
                    }
                }
            } else {
                LoadingOrError(error: staff.error) { await staff.load() }.frame(maxHeight: .infinity)
            }
        }
        .foregroundStyle(Theme.ink)
        .background(Theme.bgSoft)
        .toolbar(.hidden, for: .navigationBar)
        .dynamicTypeSize(...DynamicTypeSize.xxLarge)
        .task {
            if store.orders == nil { await store.loadOrders() }
            await staff.load()
            if picked == nil { picked = staff.data?.staff.first?.id ?? "" }
        }
        .confirm("เอา \(removing?.name ?? "") ออกจากร้าน?", isPresented: .init(get: { removing != nil }, set: { if !$0 { removing = nil } }), presenting: removing) { p in
            Button("เอาออก", role: .destructive) {
                picked = ""
                run("POST", "/shop/staff/\(p.id)/remove")
            }
            Button("ยกเลิก", role: .cancel) {}
        }
        .confirm("\(changing?.name ?? "") มีงานส่งค้างอยู่ \(changing?.activeJobs ?? 0) งาน เปลี่ยนตำแหน่งแล้วงานจะกลับมาที่ร้าน", isPresented: .init(get: { changing != nil }, set: { if !$0 { changing = nil } }), presenting: changing) { p in
            Button("เปลี่ยนตำแหน่ง") { change(p) }
            Button("ยกเลิก", role: .cancel) {}
        }
    }

    // MARK: รายชื่อและรหัสเชิญ

    private func people(_ d: StaffResponse) -> some View {
        GeometryReader { g in
            ScrollView {
                VStack(alignment: .leading, spacing: 10) {
                    HStack(spacing: 4) {
                        Button { router.more = [] } label: { Image(systemName: "chevron.left").font(.system(size: 17, weight: .semibold)).frame(width: 36, height: 40, alignment: .leading).contentShape(Rectangle()) }
                            .accessibilityLabel("กลับไปรายการเพิ่มเติม")
                        Text("พนักงาน \(d.staff.count + 1) คน").font(.b(18, .bold)).accessibilityAddTraits(.isHeader)
                    }
                    row(id: "", name: d.owner.name, sub: "คุณ", role: "owner")
                    ForEach(d.staff) { p in
                        row(id: p.id, name: p.name ?? "ผู้ใช้", sub: p.status, role: p.role, online: p.online)
                    }
                    if d.noRider(store.shop) { NoteBox(text: StaffResponse.noRiderText, tone: .warn) }
                    ErrorBanner(message: staff.error)
                    Spacer(minLength: 16)
                    invite(d)
                }
                .buttonStyle(RowButtonStyle())
                .padding(.horizontal, 16).padding(.top, 16).padding(.bottom, 32)
                .frame(minHeight: g.size.height, alignment: .top)
            }
            .refreshable { await staff.load() }
        }
    }

    private func row(id: String, name: String, sub: String, role: String, online: Bool? = nil) -> some View {
        let on = picked == id
        return Button { picked = id } label: {
            HStack(spacing: 12) {
                Initial(name: name, size: 44, color: role == "owner" ? Theme.ink : Theme.shop).overlay(alignment: .bottomTrailing) { if let online { OnlineDot(on: online) } }
                VStack(alignment: .leading, spacing: 0) {
                    Text(name).font(.b(16, .bold)).lineLimit(1)
                    Text(sub).font(.b(13)).foregroundStyle(Theme.muted).lineLimit(2).multilineTextAlignment(.leading)
                }
                Spacer(minLength: 0)
                Pill(text: label(role), tone: role == "owner" ? .dark : role == "front" ? .brand : .ok).fixedSize()
            }
            .padding(.horizontal, 12).padding(.vertical, 8)
            .frame(maxWidth: .infinity, minHeight: 68)
            .background(on ? Theme.brandTint : Theme.surface, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).strokeBorder(on ? Theme.brand : Theme.hair, lineWidth: on ? 2 : 1))
            .contentShape(Rectangle())
        }
        .accessibilityAddTraits(on ? .isSelected : [])
    }

    @ViewBuilder
    private func invite(_ d: StaffResponse) -> some View {
        Text("เชิญคนใหม่").font(.b(15, .bold)).accessibilityAddTraits(.isHeader)
        Segments(options: [("front", "หน้าร้าน/ครัว"), ("delivery", "พนักงานส่ง")], value: $inviteRole)
        VStack(alignment: .leading, spacing: 6) {
            Text("รหัสเชิญ\(label(inviteRole))").font(.b(14, .semibold)).foregroundStyle(Theme.muted)
            if let i = d.invites.first(where: { $0.role == inviteRole }) {
                HStack(spacing: 8) {
                    Text(i.code).font(.b(34, .bold)).kerning(2).lineLimit(1).minimumScaleFactor(0.5).textSelection(.enabled)
                    Spacer(minLength: 0)
                    Button {
                        UIPasteboard.general.string = i.code
                        Toast.show("คัดลอกแล้ว")
                    } label: { Text("คัดลอก").font(.b(14, .semibold)).foregroundStyle(.white).padding(.horizontal, 16).frame(height: 44).background(Theme.ink, in: Capsule()).fixedSize() }
                }
                HStack(spacing: 4) {
                    Text("ใช้ได้ครั้งเดียว \(i.expiresText)").font(.b(13)).foregroundStyle(Theme.muted)
                    Spacer(minLength: 0)
                    Menu {
                        Button("สร้างรหัสใหม่", systemImage: "arrow.clockwise") { run("POST", "/shop/staff/invites", ["role": inviteRole]) }
                        Button("ยกเลิกรหัส", systemImage: "xmark", role: .destructive) { run("POST", "/shop/staff/invites/\(i.code)/revoke") }
                    } label: { Image(systemName: "ellipsis").font(.system(size: 15, weight: .semibold)).foregroundStyle(Theme.ink).frame(width: 40, height: 32) }
                        .accessibilityLabel("จัดการรหัสเชิญ")
                }
            } else {
                Button("สร้างรหัสเชิญ") { run("POST", "/shop/staff/invites", ["role": inviteRole]) }.buttonStyle(BoardButtonStyle(dark: true, height: 48, size: 15)).disabled(staff.busy)
                Text("ใช้ได้ครั้งเดียว ภายใน \(d.inviteHours ?? 48) ชม. พนักงานเลือก \"เข้าร่วมร้าน\" ในแอปนี้แล้วใส่รหัส").font(.b(13)).foregroundStyle(Theme.muted)
            }
        }
        .padding(.horizontal, 16).padding(.vertical, 14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Theme.bgSoft, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
    }

    // MARK: ตารางสิทธิ์

    private func matrix(_ role: String) -> some View {
        let w: CGFloat = screen.roomy ? 92 : 74
        let cols: [(String, String)] = [("owner", "เจ้าของ"), ("front", "หน้าร้าน\n/ครัว"), ("delivery", "พนักงาน\nส่ง")]
        return VStack(alignment: .leading, spacing: 12) {
            VStack(alignment: .leading, spacing: 0) {
                Text("สิทธิ์ของแต่ละแบบ").font(.b(18, .bold)).accessibilityAddTraits(.isHeader)
                Text("ส่วนที่ไม่มีสิทธิ์จะไม่ขึ้นในแอปของคนนั้นเลย").font(.b(14)).foregroundStyle(Theme.muted)
            }
            VStack(spacing: 0) {
                HStack(spacing: 0) {
                    Text("ทำอะไรได้").font(.b(14, .semibold)).foregroundStyle(Theme.muted).frame(maxWidth: .infinity, alignment: .leading)
                    ForEach(cols, id: \.0) { c in
                        Text(c.1).font(.b(13, .bold)).multilineTextAlignment(.center).foregroundStyle(c.0 == role ? Theme.brandDark : Theme.ink)
                            .frame(width: w, height: 56)
                            .background(c.0 == role ? Theme.brandTint : .clear, in: UnevenRoundedRectangle(topLeadingRadius: 14, topTrailingRadius: 14, style: .continuous))
                    }
                }
                ForEach(Self.rights, id: \.0) { r in
                    HStack(spacing: 0) {
                        Text(r.0).font(.b(screen.roomy ? 16 : 15, .medium)).frame(maxWidth: .infinity, alignment: .leading)
                        ForEach(Array(zip(cols, [r.1, r.2, r.3])), id: \.0.0) { c, ok in
                            mark(ok).frame(width: w, height: 66).background(c.0 == role ? Theme.brandTint : .clear)
                                .accessibilityLabel("\(label(c.0)) \(ok ? "ทำได้" : "ทำไม่ได้")")
                        }
                    }
                    .overlay(alignment: .top) { Rectangle().fill(Theme.line).frame(height: 1) }
                    .accessibilityElement(children: .combine)
                }
            }
        }
    }

    @ViewBuilder
    private func mark(_ ok: Bool) -> some View {
        if ok {
            Image(systemName: "checkmark").font(.system(size: 13, weight: .bold)).foregroundStyle(Theme.ok).frame(width: 28, height: 28).background(Theme.okBg, in: Circle())
        } else {
            Capsule().fill(Color(hex: 0x8E8E93)).frame(width: 12, height: 2).frame(width: 28, height: 28)
        }
    }

    // MARK: คนที่เลือก

    @ViewBuilder
    private func detail(_ d: StaffResponse, _ person: StaffResponse.Person?) -> some View {
        let content = VStack(alignment: .leading, spacing: 12) {
            if let p = person {
                HStack(spacing: 12) {
                    Initial(name: p.name ?? "ผู้ใช้", size: 56)
                    VStack(alignment: .leading, spacing: 0) {
                        Text(p.name ?? "ผู้ใช้").font(.b(20, .bold))
                        if let at = p.createdAt { Text("เข้าร้านเมื่อ \(BKK.day(at))").font(.b(14)).foregroundStyle(Theme.muted) }
                        if let e = p.email { Text(e).font(.b(13)).foregroundStyle(Theme.muted).lineLimit(1).truncationMode(.middle).privacySensitive() }
                    }
                }
                Text("ตำแหน่ง").font(.b(15, .bold))
                option(p, "front", "ออเดอร์ แชท ของหมด")
                option(p, "delivery", "เฉพาะงานที่ร้านมอบให้")
                if p.role == "delivery" {
                    let jobs = (store.orders ?? []).filter { $0.courierId != nil && $0.courierId == p.userId && ["preparing", "ready", "delivering"].contains($0.status) }
                    if (p.activeJobs ?? 0) > 0 { Text("มีงานค้าง \(p.activeJobs!) งาน ถ้าเปลี่ยนตำแหน่ง งานจะกลับมาที่ร้าน").font(.b(13)).foregroundStyle(Theme.muted) }
                    Rectangle().fill(Theme.line).frame(height: 1)
                    Text("งานที่ถืออยู่").font(.b(15, .bold))
                    if jobs.isEmpty { Text("ไม่มีงานค้าง").font(.b(14)).foregroundStyle(Theme.muted) }
                    ForEach(jobs) { o in
                        HStack(spacing: 8) {
                            Text("#\(o.code)").font(.b(16, .bold)).fixedSize()
                            Text(o.boardSub).font(.b(14)).foregroundStyle(Theme.muted).lineLimit(1)
                            Spacer(minLength: 0)
                            Pill(text: o.status == "delivering" ? "กำลังส่ง" : "รอไปส่ง", tone: o.status == "delivering" ? .brand : .gray).fixedSize()
                        }
                    }
                }
                if screen.roomy { Spacer(minLength: 16) }
                Button("เอาออกจากร้าน") { removing = p }.buttonStyle(OutlineButtonStyle(danger: true)).disabled(staff.busy)
            } else {
                HStack(spacing: 12) {
                    Initial(name: d.owner.name, size: 56, color: Theme.ink)
                    VStack(alignment: .leading, spacing: 0) {
                        Text(d.owner.name).font(.b(20, .bold))
                        Text("เจ้าของร้าน (คุณ)").font(.b(14)).foregroundStyle(Theme.muted)
                    }
                }
                Text(d.staff.isEmpty ? "ยังไม่มีพนักงาน สร้างรหัสเชิญแล้วส่งให้พนักงานได้เลย" : "เจ้าของร้านทำได้ทุกอย่าง").font(.b(15)).foregroundStyle(Theme.muted)
            }
        }
        .padding(18)
        .frame(maxWidth: .infinity, alignment: .leading)
        if screen.roomy {
            GeometryReader { g in ScrollView { content.padding(.bottom, 14).frame(minHeight: g.size.height, alignment: .top) } }
        } else { content }
    }

    private func option(_ p: StaffResponse.Person, _ role: String, _ sub: String) -> some View {
        let on = p.role == role
        return Button {
            guard !on else { return }
            if p.role == "delivery", (p.activeJobs ?? 0) > 0 { changing = p } else { change(p) }
        } label: {
            HStack(spacing: 10) {
                Circle().strokeBorder(on ? Theme.brand : Color(hex: 0xC9C9CE), lineWidth: on ? 7 : 2).background(Circle().fill(.white)).frame(width: 24, height: 24)
                VStack(alignment: .leading, spacing: 0) {
                    Text(label(role)).font(.b(16, .bold))
                    Text(sub).font(.b(13)).foregroundStyle(Theme.muted)
                }
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 14).padding(.vertical, 8)
            .frame(maxWidth: .infinity, minHeight: 68)
            .background(on ? Theme.brandTint : Theme.surface, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).strokeBorder(on ? Theme.brand : Theme.line, lineWidth: on ? 2 : 1))
            .contentShape(Rectangle())
        }
        .buttonStyle(RowButtonStyle())
        .disabled(staff.busy)
        .accessibilityAddTraits(on ? .isSelected : [])
    }

    private func change(_ p: StaffResponse.Person) { run("PATCH", "/shop/staff/\(p.id)", ["role": p.role == "front" ? "delivery" : "front"]) }

    private func run(_ method: String, _ path: String, _ json: [String: Any?] = [:]) {
        Task { if await staff.run({ try await APIClient.shared.run(method, path, json) }) { Haptic.success() } }
    }
}
