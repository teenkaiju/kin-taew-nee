import SwiftUI

/// หน้าที่ไปต่อได้ในแต่ละแท็บ
enum Route: Hashable {
    case shop(String)
    case checkout(String)
    case order(String)
    case receipt(String)
    case notifications
}

extension View {
    /// ปลายทางของ Route ใช้ร่วมกันทุกแท็บ
    func appDestinations() -> some View {
        navigationDestination(for: Route.self) { route in
            switch route {
            case .shop(let id): ShopView(shopId: id)
            case .checkout(let id): CheckoutView(shopId: id)
            case .order(let id): OrderView(orderId: id)
            case .receipt(let id): ReceiptView(orderId: id)
            case .notifications: NotificationsView()
            }
        }
    }
}

/// รูปจาก API (ไม่มีรูป = ไอคอนจานบนพื้นส้มอ่อน)
struct RemoteImage: View {
    let path: String?
    var placeholder: String = ""
    /// รูปอยู่ใน overlay ของพื้นสี เพื่อให้ขนาดเท่ากรอบที่ได้รับเสมอ
    /// (scaledToFill ใน ZStack ทำให้รูปกว้างกว่ากรอบ แล้วดันทั้งหน้าล้นขอบจอ)
    var body: some View {
        Theme.fill
            .overlay {
                if let url = imageURL(path) {
                    AsyncImage(url: url) { phase in
                        if let img = phase.image { img.resizable().scaledToFill() } else { initial }
                    }
                } else {
                    initial
                }
            }
            .clipped()
    }

    private var initial: some View {
        Image(systemName: "fork.knife")
            .font(.title3)
            .foregroundStyle(Theme.muted.opacity(0.7))
            .accessibilityHidden(true)
    }
}

/// ชิปกรอง (เปิด/ปิด)
struct Chip: View {
    let title: String
    let on: Bool
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            Text(title)
                .font(.kSubheadline.weight(on ? .semibold : .regular))
                .padding(.horizontal, 14)
                .frame(height: 36)
                .foregroundStyle(on ? Theme.onInk : Theme.ink)
                .background(on ? Theme.ink : Theme.surface, in: Capsule())
                .overlay(Capsule().stroke(on ? Color.clear : Theme.line))
        }
        .buttonStyle(.plain)
        .sensoryFeedback(.selection, trigger: on) { _, now in now }
        .accessibilityAddTraits(on ? .isSelected : [])
    }
}

/// กล่องแจ้งข้อผิดพลาด
struct ErrorBanner: View {
    let message: String?
    var body: some View {
        if let message {
            Text(message)
                .font(.kSubheadline)
                .foregroundStyle(Theme.bad)
                .padding(12)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(Theme.badBg, in: RoundedRectangle(cornerRadius: Theme.radius))
        }
    }
}

/// กล่องหมายเหตุ (เหลือง/เขียว)
struct NoteBox: View {
    enum Tone { case warn, ok, info }
    let text: String
    var tone: Tone = .info
    var body: some View {
        Text(text)
            .font(.kSubheadline)
            .foregroundStyle(tone == .warn ? Theme.warn : tone == .ok ? Theme.ok : Theme.ink)
            .padding(12)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(tone == .warn ? Theme.warnBg : tone == .ok ? Theme.okBg : Theme.fill, in: RoundedRectangle(cornerRadius: Theme.radius))
    }
}

/// ปุ่มหลักสีแบรนด์ เต็มความกว้าง
/// ปุ่มหลัก: ดำ (ขาวในโหมดมืด) · `orange: true` สำหรับปุ่มชวนทำสำคัญ เช่น ใส่ตะกร้า ไปจ่ายเงิน เปิดการ์ด
struct PrimaryButtonStyle: ButtonStyle {
    var orange = false
    @Environment(\.isEnabled) private var enabled
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.kHeadline)
            .frame(maxWidth: .infinity, minHeight: 52)
            .foregroundStyle(enabled && !orange ? Theme.onInk : .white)
            .background(enabled ? (orange ? Theme.brand : Theme.ink) : Theme.muted.opacity(0.5), in: Capsule())
            .opacity(configuration.isPressed ? 0.85 : 1)
            .sensoryFeedback(.impact(weight: .light), trigger: configuration.isPressed) { _, pressed in pressed }
    }
}

extension View {
    /// แผ่นเลื่อนขึ้นพื้นทึบ (iOS 26 ทำแผ่นครึ่งจอเป็นกระจกโปร่ง อ่านยาก)
    func solidSheet() -> some View {
        presentationBackground(Theme.bgSoft)
    }
}

/// การ์ดพื้นขาวมุมมน เงาบาง (โหมดมืดไม่มีเงา)
struct CardBackground: ViewModifier {
    @Environment(\.colorScheme) private var scheme
    func body(content: Content) -> some View {
        content
            .padding(14)
            .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.radius, style: .continuous))
            .shadow(color: .black.opacity(scheme == .dark ? 0 : 0.06), radius: 12, x: 0, y: 4)
    }
}

extension View {
    func card() -> some View { modifier(CardBackground()) }
}

/// แท็บที่ต้องล็อกอินก่อน
struct LoginRequiredView: View {
    let title: String
    let message: String
    @State private var showLogin = false
    var body: some View {
        ContentUnavailableView {
            Label(title, systemImage: "person.crop.circle")
        } description: {
            Text(message)
        } actions: {
            Button("เข้าสู่ระบบ") { showLogin = true }
                .buttonStyle(.borderedProminent)
        }
        .sheet(isPresented: $showLogin) { LoginView() }
    }
}

/// ดาว ★ 4.5 (12)
struct RatingLabel: View {
    let rating: Double?
    var count: Int? = nil
    var body: some View {
        if let rating {
            HStack(spacing: 2) {
                Text("★").foregroundStyle(Color(hex: 0xF59E0B))
                Text(String(format: "%.1f", rating))
                if let count, count > 0 { Text("(\(count))").foregroundStyle(Theme.muted) }
            }
            .font(.kSubheadline)
            .accessibilityLabel("คะแนน \(String(format: "%.1f", rating)) จาก 5")
        }
    }
}
