import SwiftUI

/// งานส่งบนจอกว้าง: งานของฉัน | แผนที่และปุ่มใหญ่ | แชทกับลูกค้า · แบบ: S2-Jobs
struct WideJobs: View {
    @ObservedObject var list: Loader<DeliveriesResponse>
    let busy: String?
    let step: (DeliveryJob, String) -> Void
    @Environment(\.screen) private var screen
    @Environment(\.openURL) private var openURL
    @State private var picked: String?
    @State private var closing: DeliveryJob?
    @State private var adding: DeliveryJob?

    static let quick = ["ถึงหน้าหอแล้ว", "วางไว้หน้าห้องให้แล้ว", "หาห้องไม่เจอ ช่วยบอกทางหน่อย"]

    var body: some View {
        VStack(spacing: 10) {
            TeamPinBar()
            if let jobs = list.data?.jobs {
                let active = jobs.filter(\.active).sorted { ($0.status == "delivering" ? 0 : 1, $0.queueNo ?? 0) < ($1.status == "delivering" ? 0 : 1, $1.queueNo ?? 0) }
                let job = active.first { $0.id == picked } ?? active.first
                HStack(alignment: .top, spacing: Screen.gap) {
                    side(active, jobs.filter { !$0.active }, job).frame(width: screen.list)
                    if let job {
                        if screen.roomy {
                            map(job).frame(maxWidth: .infinity)
                            talk(job).frame(width: 330)
                        } else {
                            VStack(spacing: Screen.gap) {
                                map(job)
                                talk(job)
                            }
                        }
                    } else {
                        VStack(spacing: 12) {
                            Image(systemName: "bicycle").font(.system(size: 40)).foregroundStyle(Theme.muted)
                            Text("ยังไม่มีงานส่ง").font(.b(20, .bold))
                            Text("ร้านมอบงานให้เมื่อไหร่จะขึ้นที่นี่พร้อมเสียงเตือน").font(.b(15)).foregroundStyle(Theme.muted)
                        }
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                        .panel()
                    }
                }
            } else {
                LoadingOrError(error: list.error) { await list.load() }.frame(maxHeight: .infinity)
            }
        }
        .foregroundStyle(Theme.ink)
        .padding(.horizontal, Screen.edge)
        .background(Theme.bgSoft)
        .sheet(item: $closing) { j in DeliverSheet(job: j) { await list.load() } }
        .sheet(item: $adding) { j in DeliverSheet(job: j, again: true) { await list.load() } }
        .toolbar(.hidden, for: .navigationBar)
        .dynamicTypeSize(...DynamicTypeSize.xxLarge)
    }

    private func place(_ j: DeliveryJob) -> String { (j.deliveryNote ?? "").isEmpty ? "ส่งตามหมุดบนแผนที่" : j.deliveryNote! }
    private func km(_ j: DeliveryJob) -> String? { j.distanceM.map { String(format: "%.1f กม.", $0 / 1000) } }
    private func who(_ j: DeliveryJob) -> String { "#\(j.code) \(j.customerName ?? "ลูกค้า")" }

    // MARK: รายการงาน

    private func side(_ active: [DeliveryJob], _ done: [DeliveryJob], _ job: DeliveryJob?) -> some View {
        VStack(spacing: 10) {
            DutyCard()
            if active.filter({ $0.spot != nil }).count > 1 {
                NavigationLink(value: Route.phone(.jobs)) { Label("ดูทุกงานในแผนที่เดียว", systemImage: "map") }.buttonStyle(PhoneButtonStyle(look: .line, height: 48))
            }
            if !active.isEmpty {
                ScrollView(showsIndicators: false) {
                    VStack(spacing: 10) { ForEach(active) { j in card(j, on: j.id == job?.id) } }
                }
                .refreshable { await list.load() }
                .fixedSize(horizontal: false, vertical: active.count < 4)
            }
            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    Text("ส่งแล้ว 6 ชม. ล่าสุด").font(.b(15, .bold)).accessibilityAddTraits(.isHeader)
                    if done.isEmpty { Text("ยังไม่มีงานที่ส่งแล้ว").font(.b(14)).foregroundStyle(Theme.muted).frame(minHeight: 42) }
                    ForEach(done) { j in
                        HStack(spacing: 8) {
                            HStack(spacing: 8) {
                                Text("#\(j.code)").font(.b(15, .bold))
                                Text(j.customerName ?? "ลูกค้า").font(.b(14)).foregroundStyle(Theme.muted).lineLimit(1)
                                Spacer(minLength: 0)
                                if let at = j.updatedAt { Text(BKK.time(at)).font(.b(14)).foregroundStyle(Theme.muted) }
                            }
                            .accessibilityElement(children: .combine)
                            JobDoneTools(job: j) { adding = j }
                        }
                        .frame(minHeight: 54)
                    }
                    Text("เห็นเฉพาะออเดอร์ที่ร้านมอบให้คุณ").font(.b(13)).foregroundStyle(Theme.muted).padding(.top, 8)
                }
                .padding(.horizontal, 16).padding(.vertical, 14)
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .refreshable { await list.load() }
            .panel()
            .frame(minHeight: 120)
        }
    }

    private func card(_ j: DeliveryJob, on: Bool) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Button { withAnimation(Motion.move) { picked = j.id } } label: {
                VStack(alignment: .leading, spacing: 6) {
                    HStack(spacing: 8) {
                        Text(who(j)).font(.b(16, .bold)).lineLimit(1)
                        Spacer(minLength: 0)
                        Pill(text: j.status == "delivering" ? "กำลังส่ง" : "รอไปส่ง", tone: j.status == "delivering" ? .brand : .gray).fixedSize()
                    }
                    Text(place(j)).font(.b(17, .semibold)).lineLimit(2).multilineTextAlignment(.leading)
                    if let km = km(j) { Text(km).font(.b(14)).foregroundStyle(Theme.muted) }
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(RowButtonStyle())
            .accessibilityAddTraits(on ? .isSelected : [])
            if j.status == "preparing" {
                Button("ออกไปส่ง") {
                    picked = j.id
                    step(j, "out")
                }
                .buttonStyle(BoardButtonStyle(dark: true, height: 48, size: 16)).disabled(busy == j.id)
            }
        }
        .padding(.horizontal, 16).padding(.vertical, 14)
        .background(on ? Theme.brandTint : Theme.surface, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).strokeBorder(on ? Theme.brand : Theme.hair, lineWidth: on ? 2 : 1))
    }

    // MARK: แผนที่

    private func map(_ j: DeliveryJob) -> some View {
        ZStack(alignment: .bottom) {
            if let lat = j.deliveryLat, let lng = j.deliveryLng {
                RouteMap(shop: shop, spot: Coord(lat: lat, lng: lng), bottom: 170).id(j.id)
            } else {
                Text("ลูกค้าไม่ได้ปักหมุด ดูที่อยู่ด้านล่าง").font(.b(15)).foregroundStyle(Theme.muted).frame(maxWidth: .infinity, maxHeight: .infinity).background(Theme.fill)
            }
            VStack(spacing: 12) {
                HStack(alignment: .top, spacing: 8) {
                    Text(place(j)).font(.b(screen.roomy ? 26 : 20, .bold)).lineLimit(3).frame(maxWidth: .infinity, alignment: .leading)
                    if let km = km(j) { Text(km).font(.b(screen.roomy ? 26 : 20, .bold)).fixedSize() }
                }
                HStack(spacing: 8) {
                    if let lat = j.deliveryLat, let lng = j.deliveryLng {
                        Button { openURL(URL(string: "https://www.google.com/maps/dir/?api=1&destination=\(lat),\(lng)")!) } label: { Label("นำทาง", systemImage: "location.north.fill") }
                            .buttonStyle(BoardButtonStyle(dark: true, height: 60, size: 18)).frame(maxWidth: screen.roomy ? 190 : 150)
                    }
                    Button(j.status == "preparing" ? "ออกไปส่ง" : "ส่งถึงแล้ว") { if j.status == "preparing" { step(j, "out") } else { closing = j } }
                        .buttonStyle(BoardButtonStyle(height: 60, size: 20)).disabled(busy == j.id)
                }
                JobCall(job: j, list: list)
            }
            .padding(.horizontal, 20).padding(.vertical, 18)
            .background(.white, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
            .shadow(color: .black.opacity(0.14), radius: 14, y: 4)
            .padding(.horizontal, 14).padding(.bottom, 14)
        }
        .panel()
    }

    private var shop: Coord? {
        guard let s = list.data?.shop, let lat = s.lat, let lng = s.lng else { return nil }
        return Coord(lat: lat, lng: lng)
    }

    // MARK: แชท

    private func talk(_ j: DeliveryJob) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            VStack(alignment: .leading, spacing: 8) {
                HStack(spacing: 8) {
                    Text(who(j)).font(.b(18, .bold)).lineLimit(1)
                    Spacer(minLength: 0)
                    if let q = j.queueNo { Pill(text: "คิว \(queueLabel(q))", tone: .dark).fixedSize() }
                    if let call = j.callURL { PhoneIconButton(icon: "phone", label: "โทรหาลูกค้า") { openURL(call) } }
                }
                ForEach(Array(j.items.enumerated()), id: \.offset) { _, i in
                    HStack(alignment: .top, spacing: 8) {
                        Text("\(i.qty)×").font(.b(17, .bold)).foregroundStyle(Theme.brandDark).frame(minWidth: 26, alignment: .leading)
                        Text([i.name, i.optionsText ?? ""].filter { !$0.isEmpty }.joined(separator: " ")).font(.b(17, .semibold))
                    }
                }
                if j.paid { Label("ลูกค้าจ่ายแล้ว ไม่ต้องเก็บเงิน", systemImage: "checkmark").font(.b(15, .semibold)).foregroundStyle(Theme.ok) } else { Label("ยังไม่จ่าย \(baht(j.total))", systemImage: "exclamationmark.triangle").font(.b(15, .semibold)).foregroundStyle(Theme.bad) }
            }
            .padding(16)
            Rectangle().fill(Theme.line).frame(height: 1)
            ChatRoom(orderId: j.id, quick: Self.quick).id(j.id)
        }
        .panel()
    }
}
