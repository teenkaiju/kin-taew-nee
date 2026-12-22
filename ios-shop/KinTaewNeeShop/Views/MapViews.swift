import CoreLocation
import MapKit
import SwiftUI

struct Coord: Equatable, Hashable {
    var lat: Double
    var lng: Double
    var point: CLLocationCoordinate2D { CLLocationCoordinate2D(latitude: lat, longitude: lng) }
    /// หลัง มจพ (จุดเริ่มต้นเมื่อยังไม่ปักหมุด)
    static let start = Coord(lat: 13.8196, lng: 100.5145)
}

/// ปักหมุดร้าน: แตะแผนที่เพื่อวาง หรือใช้ตำแหน่งปัจจุบัน · วงกลม = ระยะส่ง (ใช้ระยะตรง = ระยะถนน ÷ 1.3 เท่าเว็บ)
struct PinMap: View {
    @Binding var value: Coord?
    var radiiKm: [Double] = []
    var height: CGFloat = 260

    @StateObject private var location = LocationProvider()
    @State private var camera: MapCameraPosition = .automatic
    @State private var waiting = false

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            MapReader { proxy in
                Map(position: $camera) {
                    if let value {
                        Marker("ร้าน", systemImage: "storefront", coordinate: value.point).tint(Theme.brand)
                        ForEach(Array(radiiKm.enumerated()), id: \.offset) { i, km in
                            MapCircle(center: value.point, radius: km * 1000 / 1.3)
                                .foregroundStyle(Theme.brand.opacity(0.06))
                                .stroke(Theme.brand.opacity(i == radiiKm.count - 1 ? 0.8 : 0.45), lineWidth: 1.5)
                        }
                    }
                    UserAnnotation()
                }
                .onTapGesture { p in
                    guard let c = proxy.convert(p, from: .local) else { return }
                    Haptic.tap()
                    value = Coord(lat: c.latitude, lng: c.longitude)
                }
            }
            .frame(height: height)
            .clipShape(RoundedRectangle(cornerRadius: 14))
            .accessibilityLabel("แผนที่ร้าน แตะเพื่อปักหมุด")
            HStack {
                Text(value == nil ? "แตะแผนที่เพื่อปักหมุดร้าน" : "แตะที่ใหม่เพื่อย้ายหมุด").hint()
                Spacer()
                Button(waiting ? "กำลังหา…" : "ใช้ตำแหน่งปัจจุบัน") {
                    waiting = true
                    location.request()
                }
                .font(.kSubheadline.weight(.semibold))
                .disabled(waiting)
            }
            if location.isDenied { Text("เปิดสิทธิ์ตำแหน่งได้ในการตั้งค่าของเครื่อง หรือแตะแผนที่เพื่อปักหมุดเอง").hint() }
        }
        .onAppear { focus(value ?? .start) }
        .onChange(of: radiiKm) { _, _ in if let value { focus(value) } }
        .onReceive(location.$location) { l in
            guard waiting, let l else { return }
            waiting = false
            let c = Coord(lat: l.coordinate.latitude, lng: l.coordinate.longitude)
            value = c
            focus(c)
        }
        .onReceive(location.$error) { e in if e != nil { waiting = false } }
    }

    private func focus(_ c: Coord) {
        let meters = max(700, (radiiKm.max() ?? 0) * 1000 / 1.3 * 2.4)
        camera = .region(MKCoordinateRegion(center: c.point, latitudinalMeters: meters, longitudinalMeters: meters))
    }
}

/// แผนที่จุดส่ง (ดูอย่างเดียว)
struct SpotMap: View {
    let point: Coord
    var body: some View {
        Map(initialPosition: .region(MKCoordinateRegion(center: point.point, latitudinalMeters: 600, longitudinalMeters: 600))) {
            Marker("จุดส่ง", coordinate: point.point).tint(Theme.brand)
            UserAnnotation()
        }
        .frame(height: 200)
        .clipShape(RoundedRectangle(cornerRadius: 14))
        .accessibilityLabel("แผนที่จุดส่ง")
    }
}
