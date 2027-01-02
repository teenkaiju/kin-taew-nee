import SwiftUI

/// หน้าที่ไปต่อได้ในแต่ละแท็บ
enum Route: Hashable, Identifiable {
    case shop(String)
    /// เข้าหน้าร้านแล้วเปิดเมนูนี้ให้เลือกเลย
    case menu(shop: String, item: String)
    case checkout(String)
    case order(String)
    case receipt(String)
    case notifications
    case chat(order: String, shop: String, name: String)
    case teamChat
    case ask(shop: String, name: String)
    /// หน้าเฉพาะของชุดการ์ด · ค้นหาคำนี้ (ว่าง = เปิดหน้าค้นหา)
    case group(String), find(String), codes, invite

    var id: String {
        switch self {
        case .shop(let id): "shop-" + id
        case .menu(let id, let item): "shop-\(id)-\(item)"
        case .checkout(let id): "checkout-" + id
        case .order(let id): "order-" + id
        case .receipt(let id): "receipt-" + id
        case .notifications: "notifications"
        case .chat(let id, _, _): "chat-" + id
        case .teamChat: "chat-team"
        case .ask(let id, _): "ask-" + id
        case .group(let id): "group-" + id
        case .find(let word): "find-" + word
        case .codes: "codes"
        case .invite: "invite"
        }
    }
}

struct RoutePage: View {
    let route: Route
    @Environment(\.screen) private var screen
    @Environment(\.inPane) private var inPane
    var body: some View {
        switch route {
        case .shop(let id): ShopView(shopId: id)
        case .menu(let id, let item): ShopView(shopId: id, open: item)
        // จอกว้าง: ตะกร้าและการสั่งอยู่ข้างเมนูในหน้าร้าน
        case .checkout(let id): if screen.wide && !inPane { ShopView(shopId: id) } else { CheckoutView(shopId: id).readable() }
        case .order(let id): OrderView(orderId: id)
        case .receipt(let id): ReceiptView(orderId: id)
        case .chat(let id, let shop, let name): ChatView(orderId: id, shopId: shop, shopName: name, pushed: true)
        case .teamChat: TeamChatView()
        case .ask(let id, let name): AskView(shopId: id, shopName: name)
        case .group(let id): GroupPage(id: id)
        case .find(let word): SearchPage(shops: APIClient.shared.last("/shops", as: ShopsResponse.self)?.shops ?? [], start: word)
        case .codes: AcctCodesView()
        case .invite: AcctInviteView()
        case .notifications: NotificationsView().readable(background: Color(uiColor: .systemBackground))
        }
    }
}

extension View {
    /// ปลายทางของ Route ใช้ร่วมกันทุกแท็บ
    func appDestinations() -> some View {
        navigationDestination(for: Route.self) { RoutePage(route: $0) }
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

/// หน้าโหลดไม่ขึ้น: บอกเหตุผลและปุ่มลองใหม่ (เหมือน LoadError ในเว็บ)
struct LoadError: View {
    let message: String
    let retry: () async -> Void
    @State private var busy = false

    @ObservedObject private var net = Outbox.shared

    var body: some View {
        let off = message == APIError.offline
        VStack(spacing: 8) {
            if off {
                Pinto(tiers: [.empty, .empty, .empty], height: 120).padding(.bottom, 10)
            } else {
                Image(systemName: "exclamationmark.circle").font(.system(size: 34)).foregroundStyle(Theme.muted).accessibilityHidden(true)
            }
            Text(off ? "ต่อเน็ตไม่ได้" : message).font(off ? .noto(22, .title2, .bold) : .kHeadline).foregroundStyle(Theme.ink)
            if off { Text("เช็กเน็ตแล้วลองใหม่ พอเน็ตกลับมาจะโหลดให้เอง").font(.kSubheadline).foregroundStyle(Theme.muted) }
            Button(busy ? "กำลังลองใหม่…" : "ลองใหม่", action: again)
                .buttonStyle(PillButton()).frame(maxWidth: 340).disabled(busy).padding(.top, 10)
        }
        .multilineTextAlignment(.center)
        .frame(maxWidth: .infinity)
        .padding(.vertical, 40).padding(.horizontal, 24)
        .onChange(of: net.online) { _, on in if on, off { again() } }
    }

    private func again() {
        guard !busy else { return }
        busy = true
        Task {
            await retry()
            busy = false
        }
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
            .cardSurface(radius: Theme.radius, shadow: scheme == .dark ? 0 : 0.06, blur: 12, y: 4)
    }
}

extension View {
    func card() -> some View { modifier(CardBackground()).columnItem() }

    /// พื้นการ์ดมุมมน + เงา · เงาอยู่ที่แผ่นพื้นอย่างเดียว (ไม่ใช่ทั้งการ์ด) หน้าตาเหมือนเดิมเพราะพื้นทึบ
    /// แต่เครื่องไม่ต้องคิดเงาจากตัวหนังสือและรูปทุกเฟรมตอนเลื่อน
    func cardSurface(radius: CGFloat, shadow: Double, blur: CGFloat, y: CGFloat) -> some View {
        background {
            RoundedRectangle(cornerRadius: radius, style: .continuous)
                .fill(Theme.surface)
                .shadow(color: .black.opacity(shadow), radius: blur, x: 0, y: y)
        }
    }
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
