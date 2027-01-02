import MapKit
import SwiftUI

/// คนส่ง: ทุกงานที่ยังไม่จบในแผนที่เดียว · แตะหมุดหรือแถวเพื่อดูที่อยู่แล้วนำทาง · เว็บ: JobsMap ใน DeliveriesPage.tsx
struct JobsMap: View {
    @StateObject private var list = Loader<DeliveriesResponse>("/shop/deliveries")
    @Environment(\.openURL) private var openURL
    @State private var picked: String?
    @State private var camera: MapCameraPosition = .automatic

    private var shop: Coord? { list.data?.shop.flatMap { s in s.lat.flatMap { la in s.lng.map { Coord(lat: la, lng: $0) } } } }
    private var jobs: [DeliveryJob] { (list.data?.jobs ?? []).filter { $0.active && $0.spot != nil }.sorted { $0.rank < $1.rank } }

    var body: some View {
        VStack(spacing: 0) {
            if list.data == nil { LoadingOrError(error: list.error) { await list.load() }.frame(maxHeight: .infinity) } else if jobs.isEmpty { PintoEmpty(title: "ไม่มีงานที่ต้องส่งแล้ว").frame(maxHeight: .infinity) } else {
                map
                panel
            }
        }
        .phonePage("งานทั้งหมด \(jobs.count) ที่", sub: "ส้ม = กำลังส่ง · ดำ = รอออกไปส่ง")
        // แผนที่อยู่ใต้หัวพอดี ตัวหนังสือจึงไม่ทับชื่อถนน
        .toolbarBackground(Theme.bgSoft, for: .navigationBar)
        .toolbarBackground(.visible, for: .navigationBar)
        .task { await list.load() }
        .onShopLive { await list.load() }
    }

    private var map: some View {
        Map(position: $camera, selection: $picked) {
            if let shop { Marker("ร้าน", systemImage: "storefront.fill", coordinate: shop.point).tint(Theme.shop) }
            ForEach(jobs) { j in
                if let at = j.spot { Marker("#\(j.code)", systemImage: "house.fill", coordinate: at.point).tint(j.status == "delivering" ? Theme.brand : Theme.ink).tag(j.id) }
            }
            UserAnnotation()
        }
        .mapStyle(.standard(pointsOfInterest: .excludingAll))
        .clipped()
        .accessibilityLabel("แผนที่งานส่งทั้งหมด")
    }

    private var panel: some View {
        ScrollView {
            VStack(spacing: 12) {
                if let j = jobs.first(where: { $0.id == picked }) { chosen(j) }
                PhoneGroup {
                    ForEach(jobs.filter { $0.id != picked }) { j in
                        Button { withAnimation(Motion.move) { picked = j.id } } label: { PhoneRow(icon: "mappin", title: j.place, sub: [j.who, j.km].compactMap { $0 }.joined(separator: " · "), chevron: false) }
                        if j.id != jobs.last(where: { $0.id != picked })?.id { PhoneLine() }
                    }
                }
            }
            .padding(16)
            .frame(maxWidth: 640).frame(maxWidth: .infinity)
        }
        .frame(maxHeight: 320)
        .fixedSize(horizontal: false, vertical: true)
    }

    private func chosen(_ j: DeliveryJob) -> some View {
        PhoneCard {
            HStack(alignment: .firstTextBaseline) {
                Text(j.place).font(.b(19, .bold)).multilineTextAlignment(.leading)
                Spacer(minLength: 8)
                if let km = j.km { Text(km).font(.b(17, .bold)).fixedSize() }
            }
            Text(j.who).font(.b(15)).foregroundStyle(Theme.muted)
            HStack(spacing: 8) {
                if let url = j.navURL { Button { openURL(url) } label: { Label("นำทาง", systemImage: "location.north") }.buttonStyle(PhoneButtonStyle(look: .dark, height: 50)) }
                NavigationLink(value: Route.phone(.job(j.id))) { Text("เปิดงานนี้") }.buttonStyle(PhoneButtonStyle(look: .line, height: 50))
            }
        }
    }
}

/// จุดส่งของออเดอร์ให้เจ้าของร้านและหน้าร้านดู (ในรายละเอียดออเดอร์)
struct OrderSpot: View {
    let order: ShopOrder
    @EnvironmentObject private var store: ShopStore
    @Environment(\.openURL) private var openURL

    var body: some View {
        if order.method == "delivery", let lat = order.deliveryLat, let lng = order.deliveryLng {
            PhoneCard {
                RouteMap(shop: store.shop.flatMap { s in s.lat.flatMap { la in s.lng.map { Coord(lat: la, lng: $0) } } }, spot: Coord(lat: lat, lng: lng))
                    .frame(height: 220)
                    .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                Text((order.deliveryNote ?? "").isEmpty ? "ส่งตามหมุดบนแผนที่" : order.deliveryNote!).font(.b(18, .bold))
                if let km = order.km { Text("\(km) จากร้าน").font(.b(14)).foregroundStyle(Theme.muted) }
                if let url = URL(string: "https://www.google.com/maps/dir/?api=1&destination=\(lat),\(lng)") {
                    Button { openURL(url) } label: { Label("นำทาง", systemImage: "location.north") }.buttonStyle(PhoneButtonStyle(look: .line, height: 48))
                }
            }
        }
    }
}
