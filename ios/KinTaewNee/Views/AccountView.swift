import SwiftUI

/// บัญชี: ข้อมูลผู้ใช้ แก้โปรไฟล์ ข้อกำหนด ออกจากระบบ
struct AccountView: View {
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var favorites: FavoritesStore
    @State private var editing = false
    @State private var confirmLogout = false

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
                    Section("เกี่ยวกับ") {
                        Link("ข้อกำหนดการใช้งาน", destination: Config.siteOrigin.appendingPathComponent("terms"))
                        Link("นโยบายความเป็นส่วนตัว", destination: Config.siteOrigin.appendingPathComponent("privacy"))
                        Link("เปิดเว็บกินแถวนี้", destination: Config.siteOrigin)
                    }
                    Section {
                        Button("ออกจากระบบ", role: .destructive) { confirmLogout = true }
                    }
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
            }
        }
        .navigationTitle("บัญชี")
    }
}
