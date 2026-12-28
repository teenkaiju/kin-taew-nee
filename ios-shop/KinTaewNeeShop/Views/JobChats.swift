import SwiftUI

/// แชทของพนักงานส่ง: ลูกค้าของงานที่ร้านมอบให้เท่านั้น ข้อความล่าสุดอยู่บน · คู่กับ CourierChatPage.tsx
struct JobChats: View {
    @EnvironmentObject private var store: ShopStore
    @StateObject private var list = Loader<DeliveriesResponse>("/shop/deliveries")

    var body: some View {
        VStack(spacing: 0) {
            PhoneTitle(text: "แชท") { EmptyView() }
            PhoneScroll(spacing: 0, refresh: { await list.load() }) {
                if let jobs = list.data?.jobs {
                    ErrorBanner(message: list.error)
                    if jobs.isEmpty { PintoEmpty(title: "ยังไม่มีแชท", sub: "ร้านมอบงานให้แล้วจะคุยกับลูกค้าได้ที่นี่") }
                    LazyVStack(spacing: 0) {
                        ForEach(jobs.sorted { $0.lastChatAt > $1.lastChatAt }) { j in
                            RouteLink(route: .chat(j.id)) { row(j) }.buttonStyle(RowButtonStyle())
                            Rectangle().fill(Theme.line).frame(height: 0.5).padding(.leading, 76)
                        }
                        if !jobs.isEmpty {
                            Text("คุยได้เฉพาะลูกค้าของงานที่ร้านมอบให้คุณ เจ้าของร้านเห็นแชทนี้ด้วย")
                                .font(.b(13)).foregroundStyle(Theme.muted).padding(16).frame(maxWidth: .infinity, alignment: .leading)
                        }
                    }
                    .background(Theme.surface)
                    .padding(.horizontal, -16)
                } else { LoadingOrError(error: list.error) { await list.load() } }
            }
        }
        .phoneRoot()
        .task {
            while !Task.isCancelled {
                await list.load()
                try? await Task.sleep(nanoseconds: 8_000_000_000)
            }
        }
        .onShopLive { await list.load() }
        .onChange(of: list.data?.jobs) { _, jobs in if let jobs { store.show(jobs: jobs) } }
    }

    private func row(_ j: DeliveryJob) -> some View {
        let unread = j.chatUnread ?? 0
        let name = j.customerName ?? "ลูกค้า"
        return HStack(spacing: 12) {
            Text(name.initial).font(.b(19, .bold))
                .foregroundStyle(unread > 0 ? .white : Theme.ink)
                .frame(width: 48, height: 48).background(unread > 0 ? Theme.shop : Color(hex: 0xE4E4E8), in: Circle())
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 1) {
                HStack(spacing: 8) {
                    Text(name).font(.b(16, .bold)).lineLimit(1)
                    Text("#\(j.code)").font(.b(13, .semibold)).foregroundStyle(Theme.brandDark).padding(.horizontal, 9).padding(.vertical, 1).background(Theme.brandTint, in: Capsule()).fixedSize()
                    Pill.order(j.status).fixedSize()
                    Spacer(minLength: 0)
                    Text(BKK.relative(j.lastChatAt)).font(.b(13)).foregroundStyle(Theme.muted).fixedSize()
                }
                HStack(spacing: 8) {
                    Group { if let last = j.chatLast?.line { last } else { Text("ยังไม่มีข้อความ").lineLimit(1) } }
                        .font(.b(14, unread > 0 ? .semibold : .regular)).foregroundStyle(unread > 0 ? Theme.ink : Theme.muted)
                    Spacer(minLength: 0)
                    PopBadge(count: unread)
                }
            }
        }
        .foregroundStyle(Theme.ink)
        .padding(.vertical, 10).padding(.horizontal, 16)
        .frame(minHeight: 76)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
        .accessibilityLabel([name, "#\(j.code)", Labels.status(j.status), j.chatLast?.line.spoken ?? "ยังไม่มีข้อความ", unread > 0 ? "ยังไม่อ่าน \(unread)" : nil].compactMap { $0 }.joined(separator: " "))
    }
}

/// ลูกค้าทักล่าสุดและยังไม่ได้ตอบ: เห็นในการ์ดงาน แตะแล้วเปิดห้องแชท
struct JobSaid: View {
    let job: DeliveryJob
    var body: some View {
        if let last = job.chatLast, !last.mine {
            NavigationLink(value: Route.chat(job.id)) {
                HStack(spacing: 8) {
                    Image(systemName: "bubble.left").font(.system(size: 15, weight: .semibold))
                    Text("ลูกค้า: \(last.body)").font(.b(15, .semibold)).lineLimit(3).multilineTextAlignment(.leading)
                    Spacer(minLength: 0)
                    Text(BKK.time(last.at)).font(.b(13)).foregroundStyle(Theme.muted).fixedSize()
                }
                .foregroundStyle(Theme.ink)
                .padding(.horizontal, 12).padding(.vertical, 10)
                .frame(minHeight: 48)
                .background((job.chatUnread ?? 0) > 0 ? Theme.brandTint : Theme.fill, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                .contentShape(Rectangle())
            }
            .buttonStyle(RowButtonStyle())
            .accessibilityHint("แตะเพื่อเปิดแชท")
        }
    }
}
