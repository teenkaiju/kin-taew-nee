import SwiftUI

/// ออเดอร์ของฉัน
struct OrdersListView: View {
    @EnvironmentObject private var session: Session
    @State private var orders: [OrderRow]?
    @State private var error: String?
    @State private var tab = Tab.active

    enum Tab: Hashable { case active, all }
    private static let done: Set<String> = ["completed", "cancelled", "rejected"]
    private var activeCount: Int { (orders ?? []).filter { !Self.done.contains($0.status) }.count }
    private var shown: [OrderRow] {
        let all = orders ?? []
        return tab == .all ? all : all.filter { !Self.done.contains($0.status) }
    }

    var body: some View {
        Group {
            if !session.isLoggedIn {
                LoginRequiredView(title: "ยังไม่ได้เข้าสู่ระบบ", message: "เข้าสู่ระบบเพื่อดูออเดอร์ของคุณ")
            } else if let orders, orders.isEmpty {
                ContentUnavailableView("ยังไม่มีออเดอร์", systemImage: "bag", description: Text("สั่งอาหารจากหน้าแรกได้เลย"))
            } else if orders != nil {
                VStack(spacing: 0) {
                    Picker("แสดง", selection: $tab) {
                        Text("กำลังดำเนินการ (\(activeCount))").tag(Tab.active)
                        Text("ทั้งหมด").tag(Tab.all)
                    }
                    .pickerStyle(.segmented)
                    .padding(.horizontal).padding(.vertical, 8)
                    if shown.isEmpty {
                        ContentUnavailableView("ไม่มีออเดอร์ที่กำลังดำเนินการ", systemImage: "checkmark.circle",
                                               description: Text("ดูออเดอร์ที่จบแล้วได้ที่ ทั้งหมด"))
                    } else {
                        List(shown) { o in
                            NavigationLink(value: Route.order(o.id)) { OrderRowView(order: o) }
                        }
                        .listStyle(.plain)
                        .animation(.default, value: tab)
                    }
                }
                .sensoryFeedback(.selection, trigger: tab)
            } else if let error {
                ErrorBanner(message: error).padding()
            } else {
                ProgressView()
            }
        }
        .navigationTitle("ออเดอร์ของฉัน")
        .task(id: session.user?.id) { await load() }
        .refreshable { await load() }
    }

    private func load() async {
        guard session.isLoggedIn else { orders = nil; return }
        do {
            orders = try await APIClient.shared.get("/orders", as: OrdersResponse.self).orders
            error = nil
        } catch {
            self.error = error.localizedDescription
        }
    }
}

struct OrderRowView: View {
    let order: OrderRow
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack {
                Text(order.shopName).font(.kHeadline)
                Spacer()
                Text(baht(order.total)).font(.kSubheadline.bold())
            }
            if let s = order.itemSummary { Text(s).font(.kSubheadline).foregroundStyle(Theme.muted).lineLimit(1) }
            HStack {
                Text(Labels.status(order.status))
                    .font(.kCaption.bold())
                    .padding(.horizontal, 8).padding(.vertical, 3)
                    .background(Theme.fill, in: Capsule())
                    .foregroundStyle(Theme.ink)
                Text("\(Labels.method(order.method)) · #\(order.code) · \(timeText(order.createdAt))")
                    .font(.kCaption).foregroundStyle(Theme.muted)
            }
        }
        .padding(.vertical, 4)
    }
}
