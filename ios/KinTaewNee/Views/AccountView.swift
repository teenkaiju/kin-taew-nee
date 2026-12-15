import SwiftUI

/// บัญชี: ข้อมูลผู้ใช้ แก้โปรไฟล์ ข้อกำหนด ออกจากระบบ
struct AccountView: View {
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var favorites: FavoritesStore
    @State private var editing = false
    @State private var confirmLogout = false
    @State private var confirmDelete = false
    @State private var deleting = false
    @State private var deleteError: String?
    @State private var deleted = false

    var body: some View {
        Group {
            if let u = session.user {
                List {
                    Section {
                        HStack(spacing: 14) {
                            RemoteImage(path: u.avatarUrl, placeholder: String(u.name.prefix(1)))
                                .frame(width: 56, height: 56)
                                .clipShape(Circle())
                            VStack(alignment: .leading, spacing: 2) {
                                Text(u.name).font(.kHeadline)
                                if let n = u.nickname, !n.isEmpty { Text("ชื่อเล่น: \(n)").font(.kSubheadline) }
                                Text(u.email).font(.kFootnote).foregroundStyle(Theme.muted)
                            }
                        }
                        if u.isDemo == true {
                            NoteBox(text: "บัญชีทดลอง: ใช้ข้อมูลร้านทดลองเท่านั้น", tone: .info)
                        }
                        Button("แก้ไขโปรไฟล์") { editing = true }
                    }
                    if let home = u.homeNote, !home.isEmpty {
                        Section("ที่ส่งประจำ") { Text(home) }
                    }
                    Section("การจ่ายเงิน") {
                        NavigationLink("ประวัติการจ่าย") { PaymentsView() }
                    }
                    SavedRefundAccountSection()
                    Section {
                        PushSettingRow()
                    } header: {
                        Text("การแจ้งเตือน")
                    } footer: {
                        Text("แจ้งเตือนทุกอย่างดูย้อนหลังได้ที่กระดิ่งหน้าแรก")
                    }
                    Section("ช่วยเหลือและความปลอดภัย") {
                        NavigationLink("ติดต่อและช่วยเหลือ") { SupportView() }
                        NavigationLink("ร้านที่บล็อกไว้") { BlockedShopsView() }
                    }
                    Section("เกี่ยวกับ") {
                        Link("ข้อกำหนดการใช้งาน", destination: Config.siteOrigin.appendingPathComponent("terms"))
                        Link("นโยบายความเป็นส่วนตัว", destination: Config.siteOrigin.appendingPathComponent("privacy"))
                        Link("เปิดเว็บกินแถวนี้", destination: Config.siteOrigin)
                    }
                    Section {
                        Button("ออกจากระบบ", role: .destructive) { confirmLogout = true }
                    }
                    Section {
                        Button(deleting ? "กำลังลบบัญชี…" : "ลบบัญชี", role: .destructive) {
                            // เช็กก่อนว่าลบได้ไหม (เป็นเจ้าของร้าน/พนักงาน/มีออเดอร์หรือคืนเงินค้าง = ลบไม่ได้)
                            Task {
                                if let c = try? await APIClient.shared.get("/account/delete-check", as: DeleteCheck.self), !c.ok {
                                    deleteError = c.block?.error ?? "ยังลบบัญชีไม่ได้"
                                } else {
                                    deleteError = nil
                                    confirmDelete = true
                                }
                            }
                        }
                            .disabled(deleting || u.isDemo == true)
                        if let deleteError { ErrorBanner(message: deleteError) }
                    } footer: {
                        Text("ลบบัญชีและข้อมูลส่วนตัวถาวร กู้คืนไม่ได้ ประวัติออเดอร์ที่ร้านต้องใช้จะเก็บแบบไม่ระบุชื่อ")
                    }
                }
                .confirmationDialog("ลบบัญชีถาวร?", isPresented: $confirmDelete, titleVisibility: .visible) {
                    Button("ลบบัญชี", role: .destructive) { Task { await deleteAccount() } }
                } message: {
                    Text("ชื่อ อีเมล ร้านโปรด การแจ้งเตือน แชท เบอร์โทร และจุดส่งในออเดอร์เก่าจะถูกลบ ออเดอร์ที่ยังไม่จ่ายจะถูกยกเลิก เข้าสู่ระบบด้วย Google หรือ Apple เดิมอีกครั้งจะได้บัญชีใหม่")
                }
                .confirmationDialog("ออกจากระบบ?", isPresented: $confirmLogout, titleVisibility: .visible) {
                    Button("ออกจากระบบ", role: .destructive) {
                        Task {
                            await session.logout()
                            favorites.reset()
                        }
                    }
                }
                .sheet(isPresented: $editing) { ProfileEditView(required: false) }
            } else {
                LoginRequiredView(title: "ยังไม่ได้เข้าสู่ระบบ", message: "เข้าสู่ระบบด้วย Google เพื่อสั่งอาหาร ดูออเดอร์ และเก็บร้านโปรด")
                    .safeAreaInset(edge: .bottom) {
                        HStack(spacing: 16) {
                            NavigationLink("ติดต่อเรา") { SupportView() }
                            Link("ข้อกำหนด", destination: Config.siteOrigin.appendingPathComponent("terms"))
                            Link("ความเป็นส่วนตัว", destination: Config.siteOrigin.appendingPathComponent("privacy"))
                        }
                        .font(.kFootnote)
                        .tint(Theme.brand)
                        .padding(.bottom, 12)
                    }
            }
        }
        .navigationTitle("บัญชี")
        .alert("ลบบัญชีแล้ว", isPresented: $deleted) {
            Button("ตกลง") {}
        } message: {
            Text("ข้อมูลบัญชีของคุณถูกลบแล้ว ขอบคุณที่ใช้กินแถวนี้")
        }
    }

    private func deleteAccount() async {
        deleting = true
        defer { deleting = false }
        do {
            try await session.deleteAccount()
            favorites.reset()
            deleteError = nil
            deleted = true
        } catch {
            deleteError = error.localizedDescription
        }
    }
}

/// แถวสถานะการแจ้งเตือนในบัญชี
private struct PushSettingRow: View {
    @ObservedObject private var push = PushManager.shared
    @State private var taps = 0
    var body: some View {
        HStack {
            Label("แจ้งเตือนออเดอร์และแชท", systemImage: "bell")
            Spacer()
            if push.isOn {
                Text("เปิดอยู่").foregroundStyle(Theme.muted)
            } else if push.isDenied {
                SettingsLinkButton()
            } else {
                Button("เปิด") { taps += 1; Task { await push.request() } }.foregroundStyle(Theme.brand)
                    .sensoryFeedback(.impact(weight: .light), trigger: taps)
            }
        }
        .font(.kBody)
        .task { await push.refresh() }
    }
}
