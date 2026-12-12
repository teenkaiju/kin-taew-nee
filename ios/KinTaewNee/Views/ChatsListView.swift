import SwiftUI

/// แท็บแชท: แชทกับร้านของแต่ละออเดอร์ (ออเดอร์ที่ยังเปิด หรือปิดไม่เกิน 24 ชม.)
struct ChatsListView: View {
    @EnvironmentObject private var session: Session
    @State private var chats: [ChatRow]?
    @State private var error: String?
    @State private var opened: ChatRow?

    var body: some View {
        Group {
            if !session.isLoggedIn {
                LoginRequiredView(title: "ยังไม่ได้เข้าสู่ระบบ", message: "เข้าสู่ระบบเพื่อคุยกับร้านเรื่องออเดอร์")
            } else if let chats, chats.isEmpty {
                ContentUnavailableView("ยังไม่มีแชท", systemImage: "bubble.left.and.bubble.right",
                                       description: Text("คุยกับร้านได้เมื่อมีออเดอร์ แชทจะหายไป 24 ชม. หลังออเดอร์ปิด"))
            } else if let chats {
                List {
                    ForEach(chats) { c in
                        Button { opened = c } label: { row(c) }
                            .buttonStyle(.plain)
                    }
                    Text("แชทผูกกับออเดอร์ และจะถูกลบอัตโนมัติ 24 ชั่วโมงหลังออเดอร์จบ")
                        .font(.kFootnote).foregroundStyle(Theme.muted)
                        .frame(maxWidth: .infinity)
                        .listRowSeparator(.hidden)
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
        .task(id: session.user?.id) { await load() }
        .refreshable { await load() }
        .sensoryFeedback(.selection, trigger: opened) { _, new in new != nil }
        .sheet(item: $opened, onDismiss: { Task { await load() } }) { c in
            ChatView(orderId: c.orderId, shopId: c.shopId, shopName: c.shopName)
        }
    }

    private func row(_ c: ChatRow) -> some View {
        HStack(spacing: 12) {
            Image(systemName: "storefront")
                .font(.title3)
                .foregroundStyle(Theme.ink)
                .frame(width: 48, height: 48)
                .background(Theme.fill, in: Circle())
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
                Text("ออเดอร์ #\(c.code) · \(Labels.status(c.status))\(c.open ? "" : " · ปิดแล้ว")")
                    .font(.kCaption).foregroundStyle(Theme.muted)
            }
        }
        .padding(.vertical, 6)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
        .accessibilityHint("เปิดแชทกับร้าน")
    }

    private func preview(_ c: ChatRow) -> String {
        guard let body = c.lastBody else { return "ยังไม่มีข้อความ แตะเพื่อทักร้าน" }
        return c.lastMine ? "คุณ: \(body)" : body
    }

    private func load() async {
        guard session.isLoggedIn else { chats = nil; return }
        do {
            chats = try await APIClient.shared.get("/chats", as: ChatsResponse.self).chats
            error = nil
        } catch {
            self.error = error.localizedDescription
        }
    }
}
