import SwiftUI

/// ออเดอร์ของฉัน
struct OrdersListView: View {
    @EnvironmentObject private var session: Session
    @State private var orders: [OrderRow]?
    @State private var error: String?

    var body: some View {
        Group {
            if !session.isLoggedIn {
                LoginRequiredView(title: "ยังไม่ได้เข้าสู่ระบบ", message: "เข้าสู่ระบบเพื่อดูออเดอร์ของคุณ")
            } else if let orders, orders.isEmpty {
                ContentUnavailableView("ยังไม่มีออเดอร์", systemImage: "bag", description: Text("สั่งอาหารจากหน้าแรกได้เลย"))
            } else if let orders {
                List(orders) { o in
                    NavigationLink(value: Route.order(o.id)) { OrderRowView(order: o) }
                }
                .listStyle(.plain)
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
                    .background(Theme.brandTint, in: Capsule())
                    .foregroundStyle(Theme.brandDark)
                Text("\(Labels.method(order.method)) · #\(order.code) · \(timeText(order.createdAt))")
                    .font(.kCaption).foregroundStyle(Theme.muted)
            }
        }
        .padding(.vertical, 4)
    }
}
