import SwiftUI

/// ประกาศจากทีมงานในแอปร้าน (แอดมินเปิดเอง #313) และโหมดปิดปรับปรุง · คู่กับเว็บ PinBar.tsx
/// กดไปที่อื่นไม่ได้ (ห้ามมีทางไปเติม Token) · เจ้าของ พนักงาน และคนส่งเห็นเหมือนกัน
struct TeamPin: Decodable, Equatable { let id: String; let level: String; let title: String; let body: String; let closable: Bool }

@MainActor
final class TeamNotice: ObservableObject {
    static let shared = TeamNotice()
    @Published private(set) var pin: TeamPin?
    private var at = Date.distantPast
    private struct Status: Decodable { let maintenance: Maintenance; let pin: TeamPin? }
    private struct Maintenance: Decodable { let on: Bool; let note: String }

    /// ถามซ้ำไม่ถี่กว่า 1 นาที · โหลดไม่ได้ = คงของเดิม
    func load() async {
        guard at.timeIntervalSinceNow < -60 else { return }
        at = Date()
        guard let r = try? await APIClient.shared.get("/status?app=shop", as: Status.self) else { at = .distantPast; return }
        let next = r.maintenance.on
            ? TeamPin(id: "maintenance", level: "urgent", title: "ปิดปรับปรุงชั่วคราว", body: "ลูกค้ายังสั่งใหม่ไม่ได้ ออเดอร์เดิมทำต่อได้" + (r.maintenance.note.isEmpty ? "" : " · \(r.maintenance.note)"), closable: false)
            : r.pin
        if pin != next { pin = next }
    }
}

/// ระดับทั่วไป = บรรทัดเดียว ไม่ดันออเดอร์ลง · ควรรู้และด่วน = 2 บรรทัด
struct TeamPinBar: View {
    @ObservedObject private var notice = TeamNotice.shared
    @AppStorage("ktn.pin.closed") private var closed = ""
    @Environment(\.scenePhase) private var phase

    var body: some View {
        Group { if let pin = notice.pin, closed != pin.id { Bar(pin: pin, closed: $closed) } }
            .task(id: phase) {
                while phase == .active, !Task.isCancelled {
                    await notice.load()
                    try? await Task.sleep(nanoseconds: 300_000_000_000)
                }
            }
    }
}

private struct Bar: View {
    let pin: TeamPin
    @Binding var closed: String
    private var one: Bool { level == "info" }
    private var level: String { ["warn", "urgent"].contains(pin.level) ? pin.level : "info" }
    private var bg: Color { level == "urgent" ? Color(hex: 0xB91C1C) : level == "warn" ? Color(hex: 0xFEF3C7) : Theme.surface }
    private var ink: Color { level == "urgent" ? .white : level == "warn" ? Color(hex: 0x451A03) : Theme.ink }
    private var soft: Color { level == "urgent" ? .white : level == "warn" ? Color(hex: 0x78350F) : Theme.muted }
    private var iconBg: Color { level == "urgent" ? .white.opacity(0.18) : level == "warn" ? Color(hex: 0xFDE68A) : Theme.brandTint }
    private var iconInk: Color { level == "urgent" ? .white : level == "warn" ? Color(hex: 0x78350F) : Theme.brandDark }

    private func words(chevron: Bool) -> some View {
        HStack(spacing: one ? 10 : 12) {
            Image(systemName: level == "info" ? "pin" : "exclamationmark.triangle").font(.system(size: one ? 14 : 16, weight: .semibold))
                .foregroundStyle(iconInk).frame(width: one ? 32 : 38, height: one ? 32 : 38).background(iconBg, in: Circle())
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 0) {
                Text(pin.title).font(.noto(one ? 15 : 16, .headline, one ? .semibold : .bold)).foregroundStyle(ink).lineLimit(one ? 1 : nil)
                if !one, !pin.body.isEmpty { Text(pin.body).font(.noto(14, .subheadline)).foregroundStyle(soft) }
            }
            .multilineTextAlignment(.leading)
            .frame(maxWidth: .infinity, alignment: .leading)
            if chevron { Image(systemName: "chevron.right").font(.system(size: 14, weight: .semibold)).foregroundStyle(ink).accessibilityHidden(true) }
        }
        .padding(.leading, one ? 8 : 14).padding(.trailing, 14).padding(.vertical, one ? 8 : 12)
        .contentShape(Rectangle())
    }

    private var closeButton: some View {
        Button { closed = pin.id } label: {
            Image(systemName: "xmark").font(.system(size: 14, weight: .bold)).foregroundStyle(ink).frame(width: 44, height: 44).contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("ปิดประกาศ")
    }

    var body: some View {
        HStack(spacing: 0) {
            words(chevron: false).accessibilityElement(children: .combine)
            if pin.closable { closeButton.padding(.trailing, 6) }
        }
        .background(bg, in: RoundedRectangle(cornerRadius: one ? 24 : 18, style: .continuous))
        .shadow(color: .black.opacity(0.05), radius: 3, y: 1)
    }
}
