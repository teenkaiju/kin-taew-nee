import SwiftUI

/// แจ้งเตือน (เก็บย้อนหลังตามที่เซิร์ฟเวอร์กำหนด)
struct NotificationsView: View {
    @EnvironmentObject private var session: Session
    @Environment(\.screen) private var screen
    @State private var items: [AppNotification]?
    @State private var days: Int?
    @State private var error: String?
    @State private var markedAll = 0

    var body: some View {
        Group {
            if !session.isLoggedIn {
                LoginRequiredView(title: "ยังไม่ได้เข้าสู่ระบบ", message: "เข้าสู่ระบบเพื่อรับแจ้งเตือนออเดอร์")
            } else if let items, !screen.wide {
                PhoneNotifications(items: items, days: days) { ids in Task { await markRead(ids) } }
            } else if let items, items.isEmpty {
                ContentUnavailableView("ยังไม่มีแจ้งเตือน", systemImage: "bell")
            } else if let items {
                List {
                    ForEach(items) { n in
                        if let id = Self.orderId(n.url) {
                            NavigationLink(value: Route.order(id)) { row(n) }
                                .simultaneousGesture(TapGesture().onEnded { Task { await markRead([n.id]) } })
                        } else if let id = Self.askId(n.url) {
                            NavigationLink(value: Route.ask(shop: id, name: "")) { row(n) }
                                .simultaneousGesture(TapGesture().onEnded { Task { await markRead([n.id]) } })
                        } else if n.url == "/chat/team" {
                            NavigationLink(value: Route.teamChat) { row(n) }
                                .simultaneousGesture(TapGesture().onEnded { Task { await markRead([n.id]) } })
                        } else {
                            row(n)
                                .contentShape(Rectangle())
                                .onTapGesture { Task { await markRead([n.id]) } }
                        }
                    }
                    if let days { Text("เก็บแจ้งเตือนย้อนหลัง \(days) วัน").font(.kFootnote).foregroundStyle(Theme.muted) }
                }
                .listStyle(.plain)
            } else if let error {
                ErrorBanner(message: error).padding()
            } else {
                ProgressView()
            }
        }
        .navigationTitle("แจ้งเตือน")
        .toolbar {
            if !screen.wide, session.isLoggedIn {
                ToolbarItem(placement: .topBarTrailing) {
                    NavigationLink { AcctNotifyView() } label: { Label("ตั้งค่าการแจ้งเตือน", systemImage: "slider.horizontal.3").labelStyle(.iconOnly).foregroundStyle(Theme.ink) }
                }
            } else if items?.contains(where: { !$0.read }) == true {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("อ่านแล้วทั้งหมด") { Task { await markRead(nil) } }
                        .font(.kSubheadline.weight(.semibold))
                }
            }
        }
        .sensoryFeedback(.success, trigger: markedAll)
        .task(id: session.user?.id) { await load() }
        .refreshable { if screen.wide { await load() } else { await PintoPull.hold { await load() } } }
        .background(screen.wide ? Color.clear : Theme.bgSoft)
        .navigationBarTitleDisplayMode(screen.wide ? .automatic : .inline)
    }

    private func row(_ n: AppNotification) -> some View {
        HStack(alignment: .top, spacing: 10) {
            Circle().fill(n.read ? Color.clear : Theme.brand).frame(width: 8, height: 8).padding(.top, 6)
            VStack(alignment: .leading, spacing: 2) {
                Text(n.title).font(.kSubheadline.weight(n.read ? .regular : .semibold))
                Text(n.body).font(.kSubheadline).foregroundStyle(Theme.muted)
                Text(timeText(n.createdAt)).font(.kCaption).foregroundStyle(Theme.muted)
            }
        }
        .padding(.vertical, 4)
    }

    /// ids = nil คืออ่านแล้วทั้งหมด
    private func markRead(_ ids: [String]?) async {
        guard let list = items else { return }
        let targets = ids ?? list.filter { !$0.read }.map(\.id)
        if ids == nil { markedAll += 1 }
        guard !targets.isEmpty, list.contains(where: { targets.contains($0.id) && !$0.read }) else { return }
        withAnimation {
            items = list.map { n in
                targets.contains(n.id) ? AppNotification(id: n.id, kind: n.kind, title: n.title, body: n.body, url: n.url, createdAt: n.createdAt, read: true) : n
            }
        }
        var body: [String: Any?] = [:]
        if let ids { body["ids"] = ids }
        let _: EmptyResponse? = try? await APIClient.shared.post("/notifications/read", json: body)
        await session.reload()
    }

    /// "/o/<id>" → id ออเดอร์
    static func orderId(_ url: String) -> String? {
        let parts = url.split(separator: "/")
        guard parts.count >= 2, parts[0] == "o" else { return nil }
        return String(parts[1])
    }

    /// "/s/<id>" → id ร้าน (ร้านโปรดเปิดแล้ว)
    static func shopId(_ url: String) -> String? {
        let parts = url.split(separator: "/")
        guard parts.count == 2, parts[0] == "s" else { return nil }
        return String(parts[1])
    }

    /// "/s/<id>/ask" → id ร้าน (ร้านตอบคำถามก่อนสั่ง)
    static func askId(_ url: String) -> String? {
        let parts = url.split(separator: "/")
        guard parts.count == 3, parts[0] == "s", parts[2] == "ask" else { return nil }
        return String(parts[1])
    }

    private func load() async {
        guard session.isLoggedIn else { items = nil; return }
        do {
            let r = try await APIClient.shared.get("/notifications?lang=th", as: NotificationsResponse.self)
            items = r.notifications
            days = r.days
            error = nil
        } catch {
            self.error = error.localizedDescription
        }
    }
}
