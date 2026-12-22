import SwiftUI

/// แท็บแชท: แชทกับร้านของแต่ละออเดอร์ (ออเดอร์ที่ยังเปิด หรือปิดไม่เกิน 24 ชม.)
struct ChatsListView: View {
    @EnvironmentObject private var session: Session
    @Environment(\.pane) private var pane
    @Environment(\.screen) private var screen
    @State private var chats: [ChatRow]?
    @State private var team: TeamChatRow?
    @State private var error: String?
    @State private var opened: ChatRow?

    var body: some View {
        Group {
            if !screen.wide {
                PhoneChats(chats: chats, team: team, error: error) { await load() }
            } else if !session.isLoggedIn {
                LoginRequiredView(title: "ยังไม่ได้เข้าสู่ระบบ", message: "เข้าสู่ระบบเพื่อคุยกับร้านเรื่องออเดอร์")
            } else if let chats {
                let live = chats.filter(\.open)
                let done = chats.filter { !$0.open }
                List {
                    if chats.isEmpty {
                        ContentUnavailableView("ยังไม่มีแชท", systemImage: "bubble.left.and.bubble.right",
                                               description: Text("สั่งอาหารแล้วคุยกับร้านได้ที่นี่\nเช่น ขอไม่ใส่ผัก หรือบอกว่าใกล้ถึงแล้ว"))
                            .listRowSeparator(.hidden)
                    }
                    if !live.isEmpty {
                        Section("กำลังคุย · \(live.count) ออเดอร์") {
                            ForEach(live) { c in link(c) }
                        }
                    }
                    if !done.isEmpty {
                        Section("ออเดอร์จบแล้ว · ลบเองใน 24 ชม.") {
                            ForEach(done) { c in link(c) }
                        }
                    }
                    Section("ช่วยเหลือ") { teamLink }
                    if !chats.isEmpty {
                        Text("แชทผูกกับออเดอร์ และจะถูกลบอัตโนมัติ 24 ชั่วโมงหลังออเดอร์จบ")
                            .font(.kFootnote).foregroundStyle(Theme.muted)
                            .frame(maxWidth: .infinity)
                            .listRowSeparator(.hidden)
                    }
                }
                .listStyle(.plain)
                .animation(.default, value: chats)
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
    private func link(_ c: ChatRow) -> some View {
        if let pane {
            let id = "chat-" + c.orderId
            Button {
                pane.open(id, ownStack: true) { ChatView(orderId: c.orderId, shopId: c.shopId, shopName: c.shopName, beside: true) }
                // เปิดอ่านแล้ว: ตัวเลขยังไม่อ่านในรายการหายตาม
                Task {
                    try? await Task.sleep(nanoseconds: 1_500_000_000)
                    await load()
                }
            } label: { row(c) }
                .buttonStyle(.plain)
                .listRowBackground(pane.id == id ? Theme.brandTint : Color(uiColor: .systemBackground))
                .accessibilityAddTraits(pane.id == id ? .isSelected : [])
        } else {
            Button { opened = c } label: { row(c) }
                .buttonStyle(.plain)
        }
    }

    /// แถวทีมงาน: อยู่ท้ายรายการเสมอบนจอกว้าง
    @ViewBuilder
    private var teamLink: some View {
        let unread = team?.unread ?? 0
        let label = HStack(spacing: 12) {
            Thumb(path: nil, size: 48, radius: 24)
            VStack(alignment: .leading, spacing: 3) {
                HStack {
                    Text(TeamChatView.name).font(.kHeadline).foregroundStyle(Theme.ink).lineLimit(1)
                    Spacer(minLength: 8)
                    if let at = team?.last?.at { Text(whenText(at)).font(.kCaption).foregroundStyle(Theme.muted) }
                }
                HStack {
                    Text(team?.words ?? "มีปัญหาหรือสงสัยอะไร ทักทีมงานได้")
                        .font(.kSubheadline.weight(unread > 0 ? .semibold : .regular))
                        .foregroundStyle(unread > 0 ? Theme.ink : Theme.muted).lineLimit(1)
                    Spacer(minLength: 8)
                    if unread > 0 {
                        Text("\(unread)").font(.kCaption2.bold()).foregroundStyle(.white)
                            .padding(.horizontal, 7).padding(.vertical, 2).background(Theme.brand, in: Capsule())
                    }
                }
            }
        }
        .padding(.vertical, 6)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
        if let pane {
            Button {
                pane.open("chat-team", ownStack: true) { NavigationStack { TeamChatView() } }
                Task {
                    try? await Task.sleep(nanoseconds: 1_500_000_000)
                    await load()
                }
            } label: { label }
                .buttonStyle(.plain)
                .listRowBackground(pane.id == "chat-team" ? Theme.brandTint : Color(uiColor: .systemBackground))
                .accessibilityAddTraits(pane.id == "chat-team" ? .isSelected : [])
        } else {
            NavigationLink(value: Route.teamChat) { label }
        }
    }

    private func row(_ c: ChatRow) -> some View {
        HStack(spacing: 12) {
            Text(String(c.shopName.prefix(1)))
                .font(.kHeadline)
                .foregroundStyle(Theme.ink)
                .frame(width: 48, height: 48)
                .background(Theme.fill, in: Circle())
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 3) {
                HStack {
                    Text(c.shopName).font(.kHeadline).foregroundStyle(Theme.ink).lineLimit(1)
                    Spacer(minLength: 8)
                    Text(timeText(c.lastAt ?? c.createdAt)).font(.kCaption).foregroundStyle(Theme.muted)
                }
                HStack {
                    Text(preview(c))
                        .font(.kSubheadline.weight(c.unread > 0 ? .semibold : .regular))
                        .foregroundStyle(c.unread > 0 ? Theme.ink : Theme.muted)
                        .lineLimit(1)
                    Spacer(minLength: 8)
                    if c.unread > 0 {
                        Text("\(c.unread)")
                            .font(.kCaption2.bold())
                            .foregroundStyle(.white)
                            .padding(.horizontal, 7).padding(.vertical, 2)
                            .background(Theme.brand, in: Capsule())
                    }
                }
                HStack {
                    ChatStatusPill(status: c.status, prefix: "#\(c.code)")
                    Spacer(minLength: 8)
                    if c.unread == 0, let at = c.deletesAt {
                        Text("ลบใน \(hoursLeft(at)) ชม.")
                            .font(.kCaption).foregroundStyle(Theme.muted)
                    }
                }
            }
        }
        .padding(.vertical, 6)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
        .accessibilityHint("เปิดแชทกับร้าน")
    }

    /// ชั่วโมงที่เหลือก่อนแชทลบเอง (อย่างน้อย 1)
    private func hoursLeft(_ at: Int) -> Int {
        max(1, Int(ceil((Double(at) - Date().timeIntervalSince1970) / 3600)))
    }

    private func preview(_ c: ChatRow) -> String {
        guard let body = c.lastBody else { return "ยังไม่มีข้อความ แตะเพื่อทักร้าน" }
        return c.lastMine ? "คุณ: \(body)" : body
    }

    private func load() async {
        guard session.isLoggedIn else { chats = nil; return }
        do {
            let r = try await APIClient.shared.get("/chats", as: ChatsResponse.self)
            chats = r.chats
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
