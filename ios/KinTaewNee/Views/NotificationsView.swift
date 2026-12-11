import SwiftUI

/// แจ้งเตือน (เก็บย้อนหลังตามที่เซิร์ฟเวอร์กำหนด)
struct NotificationsView: View {
    @EnvironmentObject private var session: Session
    @State private var items: [AppNotification]?
    @State private var days: Int?
    @State private var error: String?

    var body: some View {
        Group {
            if !session.isLoggedIn {
                LoginRequiredView(title: "ยังไม่ได้เข้าสู่ระบบ", message: "เข้าสู่ระบบเพื่อรับแจ้งเตือนออเดอร์")
            } else if let items, items.isEmpty {
                ContentUnavailableView("ยังไม่มีแจ้งเตือน", systemImage: "bell")
            } else if let items {
                List {
                    ForEach(items) { n in
                        if let id = Self.orderId(n.url) {
                            NavigationLink(value: Route.order(id)) { row(n) }
                        } else {
                            row(n)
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
        .task(id: session.user?.id) { await load() }
        .refreshable { await load() }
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

    /// "/o/<id>" → id ออเดอร์
    static func orderId(_ url: String) -> String? {
        let parts = url.split(separator: "/")
        guard parts.count >= 2, parts[0] == "o" else { return nil }
        return String(parts[1])
    }

    private func load() async {
        guard session.isLoggedIn else { items = nil; return }
        do {
            let r = try await APIClient.shared.get("/notifications?lang=th", as: NotificationsResponse.self)
            items = r.notifications
            days = r.days
            error = nil
            if r.notifications.contains(where: { !$0.read }) {
                let _: EmptyResponse? = try? await APIClient.shared.post("/notifications/read")
                await session.reload()
            }
        } catch {
            self.error = error.localizedDescription
        }
    }
}
