import SwiftUI

/// แชทบนมือถือ: รายการเดียว ยังไม่อ่านขึ้นก่อน · แบบ: MS-Chats
struct PhoneChats: View {
    @EnvironmentObject private var store: ShopStore
    @State private var peek: SupportPeek?

    private var list: [ShopOrder] {
        (store.chatOrders ?? []).sorted { ($0.unread > 0) != ($1.unread > 0) ? $0.unread > 0 : $0.lastChatAt > $1.lastChatAt }
    }

    var body: some View {
        VStack(spacing: 0) {
            PhoneTitle(text: "แชท") {
                if store.isOwner {
                    NavigationLink(value: Route.chatSettings) { RoundIcon(icon: "text.badge.plus") }.buttonStyle(RowButtonStyle()).accessibilityLabel("ตั้งค่าข้อความด่วน")
                }
            }
            PhoneScroll(refresh: { await store.loadOrders(); await loadPeek() }) {
                if store.orders == nil {
                    LoadingOrError(error: store.error) { await store.loadOrders() }
                } else {
                    TimelineView(.periodic(from: .now, by: 30)) { ctx in
                        let now = Int(ctx.date.timeIntervalSince1970)
                        VStack(spacing: 14) {
                            if list.isEmpty { PintoEmpty(title: "ยังไม่มีแชทลูกค้า", sub: "มีออเดอร์แล้วคุยกับลูกค้าได้ที่นี่") } else {
                                PhoneRows(data: list) { o in NavigationLink(value: Route.chat(o.id)) { row(o, now) }.buttonStyle(RowButtonStyle()) }
                            }
                            if store.isOwner {
                                PhoneGroup { NavigationLink(value: Route.support) { team } }
                            }
                        }
                    }
                }
                Text(store.isOwner ? "แชทลูกค้าลบเอง 24 ชม. หลังออเดอร์จบ แชททีมงานเก็บไว้" : "แชทลูกค้าลบเอง 24 ชม. หลังออเดอร์จบ").font(.b(13)).foregroundStyle(Theme.muted).padding(.horizontal, 4)
            }
        }
        .phoneRoot()
        .onAppear { store.opened(.chats) }
        .onDisappear { store.closed(.chats) }
        .task { await loadPeek() }
    }

    private func loadPeek() async { if store.isOwner { peek = try? await APIClient.shared.get("/shop/support?peek=1") } }

    private func row(_ o: ShopOrder, _ now: Int) -> some View {
        let wait = o.chatLast.map { !$0.mine && now - $0.at >= 180 ? (now - $0.at) / 60 : 0 } ?? 0
        return line(name: o.customer, code: "#\(o.code)", time: BKK.relative(o.lastChatAt), text: o.chatLast.map { ($0.mine ? "คุณ: " : "") + $0.body } ?? "ยังไม่มีข้อความ", unread: o.unread, wait: wait, status: o.unpaid || o.status == "cancelled" ? o.status : nil)
    }

    private var team: some View {
        line(name: "ทีมงานกินแถวนี้", code: nil, time: peek?.last.map { BKK.relative($0.createdAt) } ?? "", text: peek?.last?.body ?? "ถามทีมงานได้ตลอด", unread: store.supportUnread, wait: 0)
    }

    private func line(name: String, code: String?, time: String, text: String, unread: Int, wait: Int, status: String? = nil) -> some View {
        HStack(spacing: 12) {
            Text(String(name.first { $0.isLetter && !"เแโใไ".contains($0) } ?? "ล")).font(.b(19, .bold))
                .foregroundStyle(unread > 0 ? .white : Theme.ink)
                .frame(width: 48, height: 48).background(unread > 0 ? Theme.shop : Color(hex: 0xE4E4E8), in: Circle())
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 1) {
                HStack(spacing: 8) {
                    Text(name).font(.b(16, .bold)).lineLimit(1)
                    if let code { Text(code).font(.b(13, .semibold)).foregroundStyle(Theme.brandDark).padding(.horizontal, 9).padding(.vertical, 1).background(Theme.brandTint, in: Capsule()).fixedSize() }
                    Spacer(minLength: 0)
                    Text(time).font(.b(13)).foregroundStyle(Theme.muted).fixedSize()
                }
                HStack(spacing: 8) {
                    Text(text).font(.b(14, unread > 0 ? .semibold : .regular)).foregroundStyle(unread > 0 ? Theme.ink : Theme.muted).lineLimit(1)
                    Spacer(minLength: 0)
                    if let status { Pill.order(status).fixedSize() }
                    if wait > 0 { Text("รอตอบ \(wait) นาที").font(.b(12, .bold)).foregroundStyle(Theme.bad).fixedSize() }
                    PopBadge(count: unread)
                }
            }
        }
        .padding(.vertical, 10)
        .frame(minHeight: 76)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
        .accessibilityLabel([name, code, status.map(Labels.status), text, unread > 0 ? "ยังไม่อ่าน \(unread)" : nil, wait > 0 ? "รอตอบ \(wait) นาที" : nil].compactMap { $0 }.joined(separator: " "))
    }
}
