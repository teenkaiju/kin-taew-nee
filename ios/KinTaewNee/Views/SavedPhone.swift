import SwiftUI

/// เบอร์ที่ลูกค้าให้จำไว้ใช้ครั้งหน้า (/account/phone · เข้ารหัสก่อนจัดเก็บ)
enum SavedPhone {
    private struct Reply: Decodable { let phone: String? }
    static func load() async -> String? { (try? await APIClient.shared.getIfAvailable("/account/phone", as: Reply.self))?.phone }
    static func save(_ phone: String) async throws {
        if phone.isEmpty { try await APIClient.shared.delete("/account/phone") } else { try await APIClient.shared.send("/account/phone", method: "PUT", json: ["phone": phone]) }
    }
    /// ถามว่าจะจำไหม: เบอร์มือถือครบ 10 หลัก และไม่ใช่เบอร์ที่จำไว้แล้ว
    static func asks(_ phone: String, saved: String?) -> Bool {
        let d = phone.filter(\.isNumber)
        return d.count == 10 && ["06", "08", "09"].contains(String(d.prefix(2))) && d != saved
    }
}

/// ช่องติ๊กไม่เลือกไว้ก่อน ลูกค้าติ๊กเอง (เจ้าของสั่ง 2 ม.ค. 2570)
struct KeepPhone: View {
    let phone: String
    let saved: String?
    @Binding var on: Bool
    @EnvironmentObject private var session: Session
    var body: some View {
        if session.isLoggedIn, session.user?.isDemo != true, SavedPhone.asks(phone, saved: saved) {
            Button { on.toggle() } label: {
                HStack(spacing: 10) {
                    RoundedRectangle(cornerRadius: 7, style: .continuous)
                        .strokeBorder(on ? Theme.brand : Color(hex: 0x8E8E93), lineWidth: on ? 12 : 1.5)
                        .overlay { if on { Image(systemName: "checkmark").font(.system(size: 12, weight: .heavy)).foregroundStyle(.white) } }
                        .frame(width: 24, height: 24)
                    VStack(alignment: .leading, spacing: 0) {
                        Text("จำเบอร์นี้ไว้ใช้ครั้งหน้า").font(.noto(15, .subheadline, .medium)).foregroundStyle(Theme.ink)
                        Text("แก้หรือลบได้ในหน้าบัญชี").font(.kFootnote).foregroundStyle(Theme.muted)
                    }
                    Spacer(minLength: 0)
                }
                .frame(minHeight: 44)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityAddTraits(on ? .isSelected : [])
        }
    }
}
