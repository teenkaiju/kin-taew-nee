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

/// ตำแหน่งร้านในฟอร์ม: แผนที่ย่อ ชื่อตรงหมุด และปุ่มเปิดหน้าปักหมุดเต็มจอ (ShopPin.swift) · วงกลม = ระยะส่ง (ใช้ระยะตรง = ระยะถนน ÷ 1.3 เท่าเว็บ)
struct PinMap: View {
    @Binding var value: Coord?
    /// จุดที่บันทึกไว้แล้ว ไว้บอกว่าขยับไปเท่าไร
    var saved: Coord?
    var radiiKm: [Double] = []
    var height: CGFloat = 200
    @State private var picking = false

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            if let value {
                Button { picking = true } label: { small(value) }
                    .buttonStyle(.plain)
                    .accessibilityLabel("แผนที่ร้าน แตะเพื่อแก้ตำแหน่ง")
                PinWhere(point: value, saved: saved) { self.value = saved }
            } else {
                Text("ยังไม่ได้ปักหมุด ลูกค้าจึงยังไม่เห็นระยะทางและทางมาร้าน").hint()
            }
            Button { picking = true } label: { Label(value == nil ? "ปักหมุดร้านบนแผนที่" : "แก้ตำแหน่งบนแผนที่", systemImage: "mappin.and.ellipse") }
                .buttonStyle(SecondaryButtonStyle(height: 48))
        }
        .fullScreenCover(isPresented: $picking) { ShopPinPage(start: value) { value = $0 } }
    }

    private func small(_ at: Coord) -> some View {
        let meters = max(500, (radiiKm.max() ?? 0) * 1000 / 1.3 * 2.4)
        return Map(initialPosition: .region(MKCoordinateRegion(center: at.point, latitudinalMeters: meters, longitudinalMeters: meters)), interactionModes: []) {
            Marker("ร้าน", systemImage: "storefront", coordinate: at.point).tint(Theme.brand)
            ForEach(Array(radiiKm.enumerated()), id: \.offset) { i, km in
                MapCircle(center: at.point, radius: km * 1000 / 1.3)
                    .foregroundStyle(Theme.brand.opacity(0.06))
                    .stroke(Theme.brand.opacity(i == radiiKm.count - 1 ? 0.8 : 0.45), lineWidth: 1.5)
            }
        }
        // ย้ายหมุดหรือเปลี่ยนระยะแล้ววาดใหม่
        .id("\(at.lat),\(at.lng),\(radiiKm)")
        .allowsHitTesting(false)
        .frame(height: height)
        .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
        .contentShape(Rectangle())
    }
}
