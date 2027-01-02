import SwiftUI

// งานส่งบนมือถือ (พนักงานส่ง) · แบบ: SR-Jobs SR-Job
// เห็นเฉพาะงานที่ร้านมอบให้ เบอร์ลูกค้ามาเฉพาะตอนกำลังไปส่ง · ไม่มีเมนูหรือยอดขาย

extension DeliveryJob {
    var place: String { (deliveryNote ?? "").isEmpty ? "ส่งตามหมุดบนแผนที่" : deliveryNote! }
    var km: String? { distanceM.map { String(format: "%.1f กม.", $0 / 1000) } }
    var who: String { "#\(code) \(customerName ?? "ลูกค้า")" }
    var spot: Coord? { deliveryLat.flatMap { la in deliveryLng.map { Coord(lat: la, lng: $0) } } }
    var list: String { items.map { [$0.name, $0.optionsText ?? "", "\($0.qty)"].filter { !$0.isEmpty }.joined(separator: " ") }.joined(separator: ", ") }
    var callURL: URL? { phone.flatMap { p in URL(string: "tel:" + p.filter { $0.isNumber || $0 == "+" }) } }
    var navURL: URL? { spot.flatMap { URL(string: "https://www.google.com/maps/dir/?api=1&destination=\($0.lat),\($0.lng)") } }
    /// กำลังส่งก่อน แล้วเรียงตามคิว
    var rank: (Int, Int) { (status == "delivering" ? 0 : 1, queueNo ?? 0) }
}

/// จ่ายแล้วหรือยัง: คนส่งต้องรู้ก่อนถึงหน้าห้อง
struct JobPaid: View {
    let job: DeliveryJob
    var body: some View {
        if job.paid {
            Label("ลูกค้าจ่ายแล้ว ไม่ต้องเก็บเงิน", systemImage: "checkmark").font(.b(15, .bold)).foregroundStyle(Theme.ok)
        } else {
            PhoneAlert(text: "ยังไม่จ่าย \(baht(job.total))")
        }
    }
}

struct PhoneJobs: View {
    @ObservedObject var list: Loader<DeliveriesResponse>
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var store: ShopStore
    @EnvironmentObject private var router: Router
    @Environment(\.openURL) private var openURL
    @State private var showDone = false
    @State private var adding: DeliveryJob?

    private var shop: Coord? { list.data?.shop.flatMap { s in s.lat.flatMap { la in s.lng.map { Coord(lat: la, lng: $0) } } } }
    private var name: String { [session.user?.nickname, session.user?.name].compactMap { $0 }.first { !$0.isEmpty } ?? "คนส่ง" }

    var body: some View {
        VStack(spacing: 0) {
            PhoneTitle(text: "งานส่งของฉัน") {
                Button { router.tab = .more } label: {
                    HStack(spacing: 8) {
                        Initial(name: name, size: 34)
                        VStack(alignment: .leading, spacing: 0) {
                            Text(name).font(.b(14, .bold)).lineLimit(1)
                            Text(store.shop?.name ?? "").font(.b(12)).foregroundStyle(Theme.muted).lineLimit(1)
                        }
                        .frame(maxWidth: 96, alignment: .leading)
                    }
                    .padding(.leading, 6).padding(.trailing, 12).frame(height: 46).background(Theme.surface, in: Capsule()).fixedSize()
                }
                .buttonStyle(RowButtonStyle())
                .accessibilityLabel("บัญชี \(name)")
            }
            PhoneScroll(refresh: { await list.load() }) {
                TeamPinBar()
                DutyCard()
                if let jobs = list.data?.jobs {
                    ErrorBanner(message: list.error)
                    let active = jobs.filter(\.active).sorted { $0.rank < $1.rank }
                    let going = active.filter { $0.status == "delivering" }, waiting = active.filter { $0.status != "delivering" }
                    if active.isEmpty { PintoEmpty(title: "ยังไม่มีงานส่ง", sub: store.onDuty ? "ร้านมอบงานให้เมื่อไหร่จะขึ้นที่นี่พร้อมเสียงเตือน" : "เปิดรับงานก่อน ร้านจึงจะมอบงานให้ได้") }
                    if active.filter({ $0.spot != nil }).count > 1 {
                        NavigationLink(value: Route.phone(.jobs)) { Label("ดูทุกงานในแผนที่เดียว", systemImage: "map") }.buttonStyle(PhoneButtonStyle(look: .line, height: 50))
                    }
                    ForEach(going) { big($0) }
                    if !waiting.isEmpty {
                        Text("รอออกไปส่ง \(waiting.count)").font(.b(17, .bold)).padding(.horizontal, 4).accessibilityAddTraits(.isHeader)
                        ForEach(waiting) { small($0) }
                    }
                    done(jobs.filter { !$0.active })
                } else { LoadingOrError(error: list.error) { await list.load() } }
            }
        }
        .phoneRoot()
        .sheet(item: $adding) { j in DeliverSheet(job: j, again: true) { await list.load() } }
    }

    private func big(_ j: DeliveryJob) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            NavigationLink(value: Route.phone(.job(j.id))) {
                VStack(alignment: .leading, spacing: 12) {
                    HStack(spacing: 8) {
                        Pill(text: "กำลังส่ง", tone: .brand).fixedSize()
                        Text(j.who).font(.b(16, .bold)).lineLimit(1)
                        Spacer(minLength: 0)
                        if let km = j.km { Text(km).font(.b(16, .bold)).fixedSize() }
                    }
                    if let spot = j.spot {
                        RouteMap(shop: shop, spot: spot).frame(height: 150).clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous)).allowsHitTesting(false)
                    }
                    Text(j.place).font(.b(22, .bold)).multilineTextAlignment(.leading)
                    Text(j.list).font(.b(15)).foregroundStyle(Theme.muted).multilineTextAlignment(.leading)
                }
                .foregroundStyle(Theme.ink)
                .contentShape(Rectangle())
            }
            .buttonStyle(RowButtonStyle())
            .accessibilityHint("แตะเพื่อดูแผนที่เต็มจอ")
            JobPaid(job: j)
            JobSaid(job: j)
            JobCall(job: j, list: list)
            JobStep(job: j, list: list, height: 60)
            HStack(spacing: 8) {
                if let url = j.navURL { Button { openURL(url) } label: { Label("นำทาง", systemImage: "location.north") }.buttonStyle(PhoneButtonStyle(look: .dark, height: 50)) }
                NavigationLink(value: Route.chat(j.id)) { Label("แชท", systemImage: "bubble.left") }.buttonStyle(PhoneButtonStyle(look: .line, height: 50))
                if let call = j.callURL { PhoneIconButton(icon: "phone", label: "โทรหาลูกค้า") { openURL(call) } }
            }
        }
        .padding(16)
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous).strokeBorder(Theme.brand, lineWidth: 2))
    }

    private func small(_ j: DeliveryJob) -> some View {
        PhoneCard {
            NavigationLink(value: Route.phone(.job(j.id))) {
                VStack(alignment: .leading, spacing: 4) {
                    HStack {
                        Text(j.who).font(.b(16, .bold)).lineLimit(1)
                        Spacer(minLength: 0)
                        if let km = j.km { Text(km).font(.b(16, .bold)).fixedSize() }
                    }
                    Text(j.place).font(.b(19, .bold)).multilineTextAlignment(.leading)
                    Text(j.list).font(.b(15)).foregroundStyle(Theme.muted).multilineTextAlignment(.leading)
                }
                .foregroundStyle(Theme.ink)
                .contentShape(Rectangle())
            }
            .buttonStyle(RowButtonStyle())
            if !j.paid { JobPaid(job: j) }
            JobSaid(job: j)
            HStack(spacing: 8) {
                JobStep(job: j, list: list, height: 52)
                if let url = j.navURL { PhoneIconButton(icon: "location.north", label: "นำทางไป \(j.place)") { openURL(url) } }
                PhoneIconButton(icon: "bubble.left", label: "แชทกับลูกค้า") { router.home.append(.chat(j.id)) }
            }
        }
    }

    private func done(_ jobs: [DeliveryJob]) -> some View {
        PhoneGroup {
            Button { withAnimation(Motion.move) { showDone.toggle() } } label: {
                HStack {
                    VStack(alignment: .leading, spacing: 0) {
                        Text("ส่งแล้ว").font(.b(16, .bold))
                        Text("ย้อนหลัง 6 ชม.").font(.b(13)).foregroundStyle(Theme.muted)
                    }
                    Spacer()
                    Text("\(jobs.count)").font(.b(22, .bold)).contentTransition(.numericText())
                    Image(systemName: "chevron.right").font(.system(size: 13, weight: .semibold)).foregroundStyle(Theme.dim).rotationEffect(.degrees(showDone ? 90 : 0))
                }
                .frame(minHeight: 70)
                .contentShape(Rectangle())
            }
            .disabled(jobs.isEmpty)
            if showDone {
                ForEach(jobs) { j in
                    PhoneLine()
                    HStack(spacing: 8) {
                        HStack {
                            Text(j.who).font(.b(15, .medium)).lineLimit(1)
                            Spacer(minLength: 0)
                            if let at = j.updatedAt { Text(BKK.time(at)).font(.b(14)).foregroundStyle(Theme.muted) }
                        }
                        .accessibilityElement(children: .combine)
                        JobDoneTools(job: j) { adding = j }
                    }
                    .frame(minHeight: 58)
                }
            }
        }
    }
}

/// ปุ่มขั้นต่อไปของงานส่ง: ออกไปส่ง (ดำ) → ส่งถึงแล้ว (ส้ม เปิดแผ่นถ่ายรูปก่อนจบงาน)
struct JobStep: View {
    let job: DeliveryJob
    @ObservedObject var list: Loader<DeliveriesResponse>
    var height: CGFloat = 60
    var then: () -> Void = {}
    @State private var asking = false
    var body: some View {
        if job.status == "preparing" { out } else {
            Button { asking = true } label: { Label("ส่งถึงแล้ว", systemImage: "camera") }
                .buttonStyle(PhoneButtonStyle(look: .brand, height: height, size: height > 55 ? 20 : 16, radius: 16))
                .sheet(isPresented: $asking) {
                    DeliverSheet(job: job) {
                        await list.load()
                        then()
                    }
                }
        }
    }

    private var out: some View {
        ActButton(title: "ออกไปส่ง", look: .dark, height: height, size: height > 55 ? 20 : 16, radius: 16) {
            do {
                try await job.goOut()
                Haptic.success()
                Chime.shared.play(.done)
                return true
            } catch {
                Haptic.error()
                Chime.shared.play(.error)
                Toast.show(error)
                await list.load()
                return false
            }
        } then: {
            await list.load()
            then()
        }
    }
}

/// ถึงจุดส่งแล้ว: เรียกลูกค้าออกมารับ (ลูกค้าได้แจ้งเตือนครั้งเดียว) · ไม่กดก็ส่งต่อได้
struct JobCall: View {
    let job: DeliveryJob
    @ObservedObject var list: Loader<DeliveriesResponse>
    var body: some View {
        if job.status == "delivering" {
            if let at = job.arrivedAt {
                Label("เรียกลูกค้าแล้ว \(BKK.time(at)) น.", systemImage: "bell.badge").font(.b(15, .bold)).foregroundStyle(Theme.ok).frame(minHeight: 44)
            } else {
                Button { Task { if await list.run({ try await APIClient.shared.run("POST", "/shop/deliveries/\(job.id)/here") }) { Haptic.success() } } } label: {
                    Label("ถึงแล้ว เรียกลูกค้ามารับ", systemImage: "bell")
                }
                .buttonStyle(PhoneButtonStyle(look: .line, height: 50))
                .disabled(list.busy)
            }
        }
    }
}

/// งานเดียวเต็มจอ: แผนที่เป็นพื้น การ์ดอยู่ล่าง · แบบ: SR-Job
struct PhoneJob: View {
    let id: String
    @StateObject private var list = Loader<DeliveriesResponse>("/shop/deliveries")
    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL
    @State private var tall: CGFloat = 340

    private var job: DeliveryJob? { list.data?.jobs.first { $0.id == id } }
    private var shop: Coord? { list.data?.shop.flatMap { s in s.lat.flatMap { la in s.lng.map { Coord(lat: la, lng: $0) } } } }

    var body: some View {
        ZStack(alignment: .bottom) {
            if let j = job {
                if let spot = j.spot { RouteMap(shop: shop, spot: spot, bottom: tall).ignoresSafeArea() } else {
                    Text("ลูกค้าไม่ได้ปักหมุด ดูที่อยู่ด้านล่าง").font(.b(15)).foregroundStyle(Theme.muted).frame(maxWidth: .infinity, maxHeight: .infinity)
                }
                panel(j)
            } else if list.data != nil { PintoEmpty(title: "งานนี้จบแล้ว").frame(maxHeight: .infinity) } else { LoadingOrError(error: list.error) { await list.load() }.frame(maxHeight: .infinity) }
        }
        .foregroundStyle(Theme.ink)
        .background(Theme.bgSoft.ignoresSafeArea())
        .toolbar(.hidden, for: .navigationBar)
        .overlay(alignment: .topLeading) {
            Button { dismiss() } label: { RoundIcon(icon: "chevron.left", size: 48).shadow(color: .black.opacity(0.12), radius: 6, y: 2) }
                .buttonStyle(RowButtonStyle()).padding(.leading, 16).padding(.top, 6).accessibilityLabel("กลับ")
        }
        .dynamicTypeSize(...DynamicTypeSize.xxLarge)
        .task {
            while !Task.isCancelled {
                await list.load()
                try? await Task.sleep(nanoseconds: 15_000_000_000)
            }
        }
        .onShopLive { await list.load() }
        .onChange(of: list.data?.jobs) { _, jobs in if let jobs { JobsLive.shared.apply(jobs) } }
    }

    private func panel(_ j: DeliveryJob) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(j.place).font(.b(25, .bold)).lineLimit(3)
            HStack(alignment: .center) {
                VStack(alignment: .leading, spacing: 0) {
                    Text(j.who).font(.b(16, .bold))
                    Text(j.list).font(.b(15)).foregroundStyle(Theme.muted).lineLimit(3)
                }
                Spacer(minLength: 8)
                if let km = j.km { Text(km).font(.b(24, .bold)).fixedSize() }
            }
            JobPaid(job: j)
            JobSaid(job: j)
            HStack(spacing: 8) {
                if let url = j.navURL { Button { openURL(url) } label: { Label("เปิดแอปแผนที่", systemImage: "location.north") }.buttonStyle(PhoneButtonStyle(look: .dark)) }
                NavigationLink(value: Route.chat(j.id)) { Label("แชท", systemImage: "bubble.left") }.buttonStyle(PhoneButtonStyle(look: .line)).frame(maxWidth: j.navURL == nil ? .infinity : 120)
                if let call = j.callURL { PhoneIconButton(icon: "phone", label: "โทรหาลูกค้า") { openURL(call) } }
            }
            JobCall(job: j, list: list)
            if j.active { JobStep(job: j, list: list, height: 62) { if job?.active != true { dismiss() } } } else { Pill(text: "ส่งแล้ว", tone: .ok) }
        }
        .padding(.horizontal, 18).padding(.top, 22).padding(.bottom, 10)
        .frame(maxWidth: 640, alignment: .leading)
        .frame(maxWidth: .infinity)
        .background { UnevenRoundedRectangle(topLeadingRadius: 28, topTrailingRadius: 28, style: .continuous).fill(.white).shadow(color: .black.opacity(0.1), radius: 12, y: -2).ignoresSafeArea(edges: .bottom) }
        .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { tall = $0 }
    }
}
