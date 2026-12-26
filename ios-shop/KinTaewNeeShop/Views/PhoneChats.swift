import SwiftUI

/// แชทบนมือถือ: รายการเดียว ข้อความล่าสุดอยู่บน · แบบ: MS-Chats
struct PhoneChats: View {
    @EnvironmentObject private var store: ShopStore
    @State private var peek: SupportPeek?

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 12) {
                if store.isOwner { NavigationLink(value: Route.support) { AdminChatPill(unread: store.supportUnread) }.buttonStyle(RowButtonStyle()) }
                Text("แชท").font(.b(28, .bold)).lineLimit(1).fixedSize().accessibilityAddTraits(.isHeader)
                Spacer(minLength: 0)
                if store.isOwner {
                    NavigationLink(value: Route.chatSettings) { RoundIcon(icon: "text.badge.plus") }.buttonStyle(RowButtonStyle()).accessibilityLabel("ตั้งค่าข้อความด่วน")
                }
            }
            .padding(.horizontal, 16).frame(height: 54).frame(maxWidth: 640)
            PhoneScroll(spacing: 0, refresh: { await store.loadOrders(); await loadPeek() }) {
                if store.orders == nil {
                    LoadingOrError(error: store.error) { await store.loadOrders() }
                } else {
                    TimelineView(.periodic(from: .now, by: 30)) { ctx in
                        let now = Int(ctx.date.timeIntervalSince1970)
                        let list = store.chatEntries
                        // เต็มกว้าง ชิดบน แบบแอปแชททั่วไป: ห้องแอดมินปักบนสุด แล้วตามด้วยลูกค้า
                        LazyVStack(spacing: 0) {
                            if store.isOwner {
                                NavigationLink(value: Route.support) { team }.buttonStyle(RowButtonStyle())
                                divider
                            }
                            ForEach(list) { e in
                                NavigationLink(value: e.route) { row(e, now) }.buttonStyle(RowButtonStyle()).modifier(DeletableChat(entry: e))
                                divider
                            }
                            Text((list.isEmpty ? "ยังไม่มีแชทจากลูกค้า\n" : "") + (store.isOwner ? "แตะค้างที่แชทเพื่อลบ ออเดอร์จบแล้วคุยต่อได้ 24 ชม. แล้วแชทลบเอง ถามก่อนสั่งลบเมื่อเงียบ 3 วัน แชทแอดมินเก็บไว้" : "แตะค้างที่แชทเพื่อลบ ออเดอร์จบแล้วคุยต่อได้ 24 ชม. แล้วแชทลบเอง ถามก่อนสั่งลบเมื่อเงียบ 3 วัน"))
                                .font(.b(13)).foregroundStyle(Theme.muted).padding(16).frame(maxWidth: .infinity, alignment: .leading)
                        }
                        .background(Theme.surface)
                        .padding(.horizontal, -16)
                    }
                }
            }
        }
        .phoneRoot()
        .onAppear { store.opened(.chats) }
        .onDisappear { store.closed(.chats) }
        .task { await loadPeek() }
    }

    private func loadPeek() async { if store.isOwner { peek = try? await APIClient.shared.get("/shop/support?peek=1") } }

    @ViewBuilder
    private func row(_ e: ChatEntry, _ now: Int) -> some View {
        switch e {
        case .order(let o):
            line(name: o.customer, code: "#\(o.code)", time: BKK.relative(o.lastChatAt), last: o.chatLast?.line, empty: "ยังไม่มีข้อความ", unread: o.unread, wait: waited(o.awaitingReply, now), status: o.unpaid || o.status == "cancelled" ? o.status : nil)
        case .ask(let a):
            line(name: a.customerName, code: nil, time: BKK.relative(e.at), last: a.last?.line, empty: "", unread: a.unread, wait: waited(a.awaiting, now), ask: true)
        }
    }

    private func waited(_ since: Int?, _ now: Int) -> Int { since.map { now - $0 >= 180 ? (now - $0) / 60 : 0 } ?? 0 }

    private var divider: some View { Rectangle().fill(Theme.line).frame(height: 0.5).padding(.leading, 76) }

    private var team: some View {
        line(name: "แอดมินกินแถวนี้", icon: "questionmark.bubble.fill", code: nil, time: peek?.last.map { BKK.relative($0.createdAt) } ?? "", last: peek?.last?.line, empty: peek?.last?.body ?? "ถามทีมงานได้ตลอด", unread: store.supportUnread, wait: 0)
    }

    private func line(name: String, icon: String? = nil, code: String?, time: String, last: LastLine?, empty: String, unread: Int, wait: Int, status: String? = nil, ask: Bool = false) -> some View {
        HStack(spacing: 12) {
            Group {
                if let icon { Image(systemName: icon).font(.system(size: 21, weight: .semibold)) } else { Text(String(name.first { $0.isLetter && !"เแโใไ".contains($0) } ?? "ล")).font(.b(19, .bold)) }
            }
                .foregroundStyle(icon != nil ? Theme.brandDark : unread > 0 ? .white : Theme.ink)
                .frame(width: 48, height: 48).background(icon != nil ? Theme.brandTint : unread > 0 ? Theme.shop : Color(hex: 0xE4E4E8), in: Circle())
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 1) {
                HStack(spacing: 8) {
                    Text(name).font(.b(16, .bold)).lineLimit(1)
                    if icon != nil { Image(systemName: "pin.fill").font(.system(size: 11)).foregroundStyle(Theme.muted).accessibilityLabel("ปักหมุด") }
                    if let code { Text(code).font(.b(13, .semibold)).foregroundStyle(Theme.brandDark).padding(.horizontal, 9).padding(.vertical, 1).background(Theme.brandTint, in: Capsule()).fixedSize() }
                    if let status { Pill.order(status).fixedSize() }
                    if ask { Pill(text: "ยังไม่สั่ง").fixedSize() }
                    Spacer(minLength: 0)
                    Text(time).font(.b(13)).foregroundStyle(Theme.muted).fixedSize()
                }
                HStack(spacing: 8) {
                    Group { if let last { last } else { Text(empty).lineLimit(1) } }
                        .font(.b(14, unread > 0 ? .semibold : .regular)).foregroundStyle(unread > 0 ? Theme.ink : Theme.muted)
                    Spacer(minLength: 0)
                    if wait > 0 { Text("รอตอบ \(waitText(wait))").font(.b(12, .bold)).foregroundStyle(Theme.bad).fixedSize() }
                    PopBadge(count: unread)
                }
            }
        }
        .padding(.vertical, 10).padding(.horizontal, 16)
        .frame(minHeight: 76)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
        .accessibilityLabel([name, code, ask ? "ยังไม่สั่ง" : nil, status.map(Labels.status), last?.spoken ?? empty, unread > 0 ? "ยังไม่อ่าน \(unread)" : nil, wait > 0 ? "รอตอบ \(waitText(wait))" : nil].compactMap { $0 }.joined(separator: " "))
    }
}

/// ปุ่ม "แชทกับแอดมิน" บนหัวหน้าแชท
struct AdminChatPill: View {
    let unread: Int
    var body: some View {
        HStack(spacing: 7) {
            Image(systemName: "questionmark.bubble").font(.system(size: 15, weight: .semibold))
            Text("แชทกับแอดมิน").font(.b(14, .semibold)).lineLimit(1)
            PopBadge(count: unread)
        }
        .foregroundStyle(Theme.ink)
        .padding(.horizontal, 13).frame(height: 42)
        .background(Theme.surface, in: Capsule())
        .overlay(Capsule().stroke(Theme.line))
        .fixedSize()
        .contentShape(Capsule())
        .accessibilityElement(children: .combine)
        .accessibilityLabel("แชทกับแอดมิน" + (unread > 0 ? " ยังไม่อ่าน \(unread)" : ""))
    }
}
