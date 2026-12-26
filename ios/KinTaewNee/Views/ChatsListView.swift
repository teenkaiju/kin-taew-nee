import SwiftUI

/// แท็บแชท: แชทกับร้านของแต่ละออเดอร์ (ออเดอร์ที่ยังเปิด หรือปิดไม่เกิน 24 ชม.)
struct ChatsListView: View {
    @EnvironmentObject private var session: Session
    @Environment(\.pane) private var pane
    @Environment(\.screen) private var screen
    @State private var chats: [ChatRow]?
    @State private var asks: [AskRow] = []
    @State private var team: TeamChatRow?
    @State private var error: String?
    @State private var opened: ChatRow?

    var body: some View {
        Group {
            if !screen.wide {
                PhoneChats(chats: chats, asks: asks, team: team, error: error) { await load() }
            } else if !session.isLoggedIn {
                LoginRequiredView(title: "ยังไม่ได้เข้าสู่ระบบ", message: "เข้าสู่ระบบเพื่อคุยกับร้านเรื่องออเดอร์")
            } else if let chats {
                List {
                    if chats.isEmpty, asks.isEmpty {
                        ContentUnavailableView("ยังไม่มีแชท", systemImage: "bubble.left.and.bubble.right",
                                               description: Text("สั่งอาหารแล้วคุยกับร้านได้ที่นี่\nเช่น ขอไม่ใส่ผัก หรือบอกว่าใกล้ถึงแล้ว"))
                            .listRowSeparator(.hidden)
                    }
                    ForEach(ChatEntry.all(chats, asks, team)) { e in link(e).modifier(DeletableChat(entry: e) { Task { await load() } }) }
                    if !chats.isEmpty || !asks.isEmpty {
                        Text("แตะค้างที่แชทเพื่อลบ\nออเดอร์จบแล้วคุยต่อได้ 24 ชั่วโมง แล้วแชทลบเอง\nถามก่อนสั่งลบเมื่อเงียบ 3 วัน").multilineTextAlignment(.center)
                            .font(.kFootnote).foregroundStyle(Theme.muted)
                            .frame(maxWidth: .infinity)
                            .listRowSeparator(.hidden)
                    }
                }
                .listStyle(.plain)
                .animation(.default, value: ChatEntry.all(chats, asks, team))
            } else if let error {
                ErrorBanner(message: error).padding()
            } else {
                ProgressView()
            }
        }
        .navigationTitle("แชท")
        .task(id: session.user?.id) {
            await load()
            // จอกว้าง: รายการค้างอยู่ข้างแชทตลอด จึงต้องดึงข้อความล่าสุดเอง
            while pane != nil, !Task.isCancelled {
                try? await Task.sleep(nanoseconds: 15_000_000_000)
                if !Task.isCancelled { await load() }
            }
        }
        .modifier(RefreshIf(on: screen.wide) { await load() })
        // กลับจากห้องแชท: ตัวเลขยังไม่อ่านต้องหาย
        .onAppear { if !screen.wide, chats != nil { Task { await load() } } }
        .sensoryFeedback(.selection, trigger: opened) { _, new in new != nil }
        .sheet(item: $opened, onDismiss: { Task { await load() } }) { c in
            ChatView(orderId: c.orderId, shopId: c.shopId, shopName: c.shopName)
        }
    }

    @ViewBuilder
    private func link(_ e: ChatEntry) -> some View {
        if let pane {
            Button {
                show(e, in: pane)
                // เปิดอ่านแล้ว: ตัวเลขยังไม่อ่านในรายการหายตาม
                Task {
                    try? await Task.sleep(nanoseconds: 1_500_000_000)
                    await load()
                }
            } label: { row(e) }
                .buttonStyle(.plain)
                .listRowBackground(pane.id == e.id ? Theme.brandTint : Color(uiColor: .systemBackground))
                .accessibilityAddTraits(pane.id == e.id ? .isSelected : [])
        } else {
            switch e {
            case .order(let c): Button { opened = c } label: { row(e) }.buttonStyle(.plain)
            case .ask(let a): NavigationLink(value: Route.ask(shop: a.shopId, name: a.shopName)) { row(e) }
            case .team: NavigationLink(value: Route.teamChat) { row(e) }
            }
        }
    }

    private func show(_ e: ChatEntry, in pane: Pane) {
        switch e {
        case .order(let c): pane.open(e.id, ownStack: true) { ChatView(orderId: c.orderId, shopId: c.shopId, shopName: c.shopName, beside: true) }
        case .ask(let a): pane.open(e.id, ownStack: true) { NavigationStack { AskView(shopId: a.shopId, shopName: a.shopName) } }
        case .team: pane.open(e.id, ownStack: true) { NavigationStack { TeamChatView() } }
        }
    }

    /// จอกว้าง: เพิ่มบรรทัดสถานะออเดอร์และเวลาที่จะลบ
    private func row(_ e: ChatEntry) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            ChatLine(entry: e, tags: false)
            if case .order(let c) = e {
                HStack {
                    ChatStatusPill(status: c.status, prefix: "#\(c.code)")
                    Spacer(minLength: 8)
                    if c.unread == 0, let at = c.deletesAt { Text("ลบใน \(hoursLeft(at)) ชม.").font(.kCaption).foregroundStyle(Theme.muted) }
                }
                .padding(.leading, 62)
            } else if case .ask = e {
                Text("ยังไม่สั่ง").font(.kCaption.weight(.medium)).foregroundStyle(Theme.muted)
                    .padding(.horizontal, 8).padding(.vertical, 3).background(Theme.fill, in: Capsule())
                    .padding(.leading, 62)
            }
        }
        .padding(.vertical, 6)
        .contentShape(Rectangle())
    }

    /// ชั่วโมงที่เหลือก่อนแชทลบเอง (อย่างน้อย 1)
    private func hoursLeft(_ at: Int) -> Int {
        max(1, Int(ceil((Double(at) - Date().timeIntervalSince1970) / 3600)))
    }

    private func load() async {
        guard session.isLoggedIn else { chats = nil; return }
        do {
            let r = try await APIClient.shared.get("/chats", as: ChatsResponse.self)
            chats = r.chats
            asks = r.asks ?? []
            team = r.team
            error = nil
        } catch {
            self.error = error.localizedDescription
        }
    }
}

/// ป้ายสถานะออเดอร์ในแชท (ตามแคนวาส): รอ/กำลังทำ = เหลือง · พร้อม/สำเร็จ = เขียว · ยกเลิก/ปฏิเสธ = แดง
struct ChatStatusPill: View {
    let status: String
    var prefix: String?

    var body: some View {
        Text(prefix.map { "\($0) · \(Labels.status(status))" } ?? Labels.status(status))
            .font(.kCaption.weight(.medium))
            .lineLimit(1)
            .padding(.horizontal, 8).padding(.vertical, 3)
            .foregroundStyle(fg)
            .background(bg, in: Capsule())
    }

    private var tone: Int {
        if ["cancelled", "rejected"].contains(status) { return 2 }
        if ["ready", "delivered", "served", "completed"].contains(status) { return 1 }
        return 0
    }
    private var fg: Color { tone == 1 ? Theme.ok : tone == 2 ? Theme.bad : Theme.warn }
    private var bg: Color { tone == 1 ? Theme.okBg : tone == 2 ? Theme.badBg : Theme.warnBg }
}

/// ดึงลงเพื่อโหลดใหม่ของระบบ (มือถือใช้ปิ่นโตใน TabPage แทน)
struct RefreshIf: ViewModifier {
    let on: Bool
    let work: () async -> Void
    func body(content: Content) -> some View {
        if on { content.refreshable { await work() } } else { content }
    }
}
