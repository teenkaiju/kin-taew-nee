import MapKit
import SwiftUI

// ปักหมุดร้านเต็มจอ: เลื่อนแผนที่ให้หมุดกลางจอตรงหน้าร้าน ค้นหาสถานที่ได้ และบอกชื่อตรงหมุดให้เช็กก่อนใช้
// กติกาเดียวกับเว็บ components/MapPicker.tsx + features/shop/components/PinPlace.tsx

private struct NearAnswer: Decodable {
    struct Row: Decodable, Hashable { let name: String }
    let auto: String?
    let list: [Row]
    /// ตรงที่นั่น = ชื่อ · ใกล้ ๆ = "ใกล้ …"
    var text: String { auto ?? list.first.map { "ใกล้ \($0.name)" } ?? "ไม่มีชื่อสถานที่ตรงหมุด" }
}

extension Coord {
    func meters(to o: Coord) -> Int {
        Int(CLLocation(latitude: lat, longitude: lng).distance(from: CLLocation(latitude: o.lat, longitude: o.lng)).rounded())
    }
}

/// หมุดอยู่ตรงไหน และขยับจากที่บันทึกไว้เท่าไร
struct PinWhere: View {
    let point: Coord
    var saved: Coord?
    var onBack: (() -> Void)?
    @State private var near: NearAnswer?

    var body: some View {
        let moved = saved.map { $0.meters(to: point) } ?? 0
        HStack(spacing: 10) {
            Image(systemName: "mappin.circle.fill").font(.system(size: 22)).foregroundStyle(Theme.brand).accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 0) {
                Text(near?.text ?? "กำลังดูว่าหมุดอยู่ตรงไหน…").font(.b(16, .bold)).foregroundStyle(Theme.ink)
                Text(moved > 5 ? "ขยับจากที่บันทึกไว้ \(num(moved)) ม. กดบันทึกเพื่อใช้ที่ใหม่" : "ดูว่าหมุดตรงหน้าร้านไหม ค่าส่งและทางมาร้านคิดจากจุดนี้").font(.b(13)).foregroundStyle(Theme.muted)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .fixedSize(horizontal: false, vertical: true)
            .accessibilityElement(children: .combine)
            if moved > 5, let onBack {
                Button("กลับที่เดิม", action: onBack).font(.b(14, .bold)).foregroundStyle(Theme.brandDark).frame(minHeight: 44).buttonStyle(.plain)
            }
        }
        .task(id: point) {
            // รอให้เลื่อนแผนที่เสร็จก่อนค่อยถาม
            try? await Task.sleep(nanoseconds: 450_000_000)
            guard !Task.isCancelled else { return }
            let r = try? await APIClient.shared.post("/places/near", json: ["lat": point.lat, "lng": point.lng], as: NearAnswer.self)
            if !Task.isCancelled { near = r ?? NearAnswer(auto: nil, list: []) }
        }
    }
}

struct ShopPinPage: View {
    let start: Coord?
    let onUse: (Coord) -> Void
    @Environment(\.dismiss) private var dismiss
    @StateObject private var location = LocationProvider()
    @State private var center: Coord
    @State private var camera: MapCameraPosition
    @State private var moving = false
    @State private var locating = false
    /// ยังไม่เคยปักและยังไม่ได้เลื่อน: กดใช้ไม่ได้ กันบันทึกจุดเริ่มต้นของแผนที่เป็นที่ตั้งร้าน
    @State private var touched: Bool

    init(start: Coord?, onUse: @escaping (Coord) -> Void) {
        self.start = start
        self.onUse = onUse
        let at = start ?? .start
        _center = State(initialValue: at)
        _camera = State(initialValue: Self.look(at, start == nil ? 900 : 260))
        _touched = State(initialValue: start != nil)
    }

    private static func look(_ c: Coord, _ meters: Double = 260) -> MapCameraPosition {
        .region(MKCoordinateRegion(center: c.point, latitudinalMeters: meters, longitudinalMeters: meters))
    }

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 8) {
                Button { dismiss() } label: { RoundIcon(icon: "xmark", size: 44) }.buttonStyle(RowButtonStyle()).accessibilityLabel("ปิด ไม่เปลี่ยนตำแหน่ง")
                Text("ร้านอยู่ตรงไหน").font(.b(18, .bold)).frame(maxWidth: .infinity).accessibilityAddTraits(.isHeader)
                Color.clear.frame(width: 44, height: 44)
            }
            .padding(.horizontal, 12).padding(.vertical, 6)
            map
            panel
        }
        .foregroundStyle(Theme.ink)
        .background(Theme.bgSoft.ignoresSafeArea())
        // แป้นพิมพ์ขึ้นแล้วแผนที่ไม่เปลี่ยนขนาด หมุดจึงอยู่ที่เดิม
        .ignoresSafeArea(.keyboard, edges: .bottom)
        .dynamicTypeSize(...DynamicTypeSize.xxLarge)
        .onReceive(location.$location) { l in
            guard locating, let l else { return }
            locating = false
            go(Coord(lat: l.coordinate.latitude, lng: l.coordinate.longitude))
        }
        .onReceive(location.$error) { e in if e != nil { locating = false } }
    }

    private func go(_ c: Coord) {
        touched = true
        center = c
        withAnimation(Motion.move) { camera = Self.look(c) }
    }

    private var map: some View {
        Map(position: $camera, interactionModes: [.pan, .zoom]) { UserAnnotation() }
            .mapStyle(.standard(pointsOfInterest: .all))
            .onMapCameraChange(frequency: .continuous) { _ in if !moving { moving = true } }
            .onMapCameraChange(frequency: .onEnd) { ctx in
                moving = false
                let c = Coord(lat: ctx.region.center.latitude, lng: ctx.region.center.longitude)
                // กล้องตั้งค่าครั้งแรกก็เรียกมาที่นี่ ไม่นับว่าผู้ใช้เลื่อน
                if c.meters(to: center) > 2 { touched = true }
                center = c
            }
            // ปลายหมุดอยู่กลางแผนที่พอดี · ยกขึ้นระหว่างเลื่อน
            .overlay { Ellipse().fill(.black.opacity(0.3)).frame(width: 10, height: 5).allowsHitTesting(false).accessibilityHidden(true) }
            .overlay {
                Image(systemName: "mappin").font(.system(size: 44, weight: .bold)).foregroundStyle(Theme.brand)
                    .shadow(color: .black.opacity(0.25), radius: 3, y: 2)
                    .frame(height: 48, alignment: .bottom)
                    .offset(y: moving ? -34 : -24)
                    .animation(Motion.quick, value: moving)
                    .allowsHitTesting(false).accessibilityHidden(true)
            }
            .overlay(alignment: .bottomTrailing) {
                Button {
                    locating = true
                    location.request()
                } label: {
                    Group { if locating { ProgressView() } else { Image(systemName: "location").font(.system(size: 18, weight: .semibold)) } }
                        .frame(width: 48, height: 48).background(Theme.surface, in: Circle()).shadow(color: .black.opacity(0.15), radius: 5, y: 2)
                }
                .buttonStyle(.plain).padding(14)
                .accessibilityLabel("ใช้ตำแหน่งปัจจุบัน")
            }
            .overlay(alignment: .top) { PlaceFinder { go($0) }.padding(12) }
            .accessibilityElement(children: .contain)
            .accessibilityLabel("แผนที่ เลื่อนให้หมุดตรงหน้าร้าน")
    }

    private var panel: some View {
        VStack(alignment: .leading, spacing: 12) {
            if touched { PinWhere(point: center) } else {
                Text("เลื่อนแผนที่ให้หมุดตรงหน้าร้าน").font(.b(16, .bold))
                Text("หรือค้นหาชื่อสถานที่ใกล้ร้าน").font(.b(14)).foregroundStyle(Theme.muted)
            }
            if let e = location.error { Text(e).font(.b(13)).foregroundStyle(Theme.bad) }
            Button("ใช้ตำแหน่งนี้") {
                Haptic.success()
                onUse(Coord(lat: (center.lat * 1e6).rounded() / 1e6, lng: (center.lng * 1e6).rounded() / 1e6))
                dismiss()
            }
            .buttonStyle(PhoneButtonStyle(height: 54, size: 17))
            .disabled(!touched || moving)
        }
        .padding(.horizontal, 16).padding(.top, 16).padding(.bottom, 10)
        .frame(maxWidth: 640, alignment: .leading)
        .frame(maxWidth: .infinity)
        .background(Theme.surface.ignoresSafeArea(edges: .bottom))
    }
}

// MARK: - ค้นหาสถานที่

private struct PlaceFinder: View {
    private struct Found: Decodable { let places: [Place] }
    private struct Place: Decodable, Hashable { let name: String; let detail: String; let lat: Double; let lng: Double }
    let onPick: (Coord) -> Void
    @State private var text = ""
    @State private var picked = ""
    @State private var found: [Place]?
    @State private var busy = false
    @State private var error: String?
    @FocusState private var focused: Bool

    private var query: String { text.trimmingCharacters(in: .whitespacesAndNewlines) }

    var body: some View {
        VStack(spacing: 6) {
            HStack(spacing: 8) {
                Image(systemName: "magnifyingglass").foregroundStyle(Theme.muted).accessibilityHidden(true)
                TextField("ค้นหาชื่อสถานที่", text: $text).focused($focused).submitLabel(.search).autocorrectionDisabled()
                    .onSubmit { if let p = found?.first { pick(p) } }
                if busy { ProgressView() } else if !text.isEmpty {
                    Button { text = "" } label: { Image(systemName: "xmark").foregroundStyle(Theme.muted).frame(width: 32, height: 44).contentShape(Rectangle()) }
                        .buttonStyle(.plain).accessibilityLabel("ล้างคำค้นหา")
                }
            }
            .padding(.horizontal, 14).frame(height: 48)
            .background(box)
            if let error { note(error) } else if let found {
                if found.isEmpty { note("ไม่เจอชื่อนี้ ลองคำอื่น หรือเลื่อนแผนที่เอง") } else { list(found) }
            }
        }
        .font(.b(16))
        .frame(maxWidth: 640)
        .task(id: query) { await search() }
    }

    private var box: some View { RoundedRectangle(cornerRadius: 16, style: .continuous).fill(Theme.surface).shadow(color: .black.opacity(0.14), radius: 8, y: 3) }

    private func note(_ s: String) -> some View {
        Text(s).font(.b(14)).foregroundStyle(Theme.muted).padding(14).frame(maxWidth: .infinity, alignment: .leading).background(box)
    }

    private func list(_ rows: [Place]) -> some View {
        ScrollView {
            VStack(spacing: 0) {
                ForEach(rows, id: \.self) { p in
                    Button { pick(p) } label: {
                        VStack(alignment: .leading, spacing: 1) {
                            Text(p.name).font(.b(16, .medium)).lineLimit(1)
                            if !p.detail.isEmpty { Text(p.detail).font(.b(13)).foregroundStyle(Theme.muted).lineLimit(1) }
                        }
                        .padding(.horizontal, 14)
                        .frame(maxWidth: .infinity, minHeight: 54, alignment: .leading)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    if p != rows.last { PhoneLine().padding(.horizontal, 14) }
                }
            }
        }
        .scrollBounceBehavior(.basedOnSize)
        .frame(maxHeight: 230)
        .fixedSize(horizontal: false, vertical: true)
        .background(box)
    }

    private func pick(_ p: Place) {
        picked = p.name
        text = p.name
        found = nil
        focused = false
        onPick(Coord(lat: p.lat, lng: p.lng))
    }

    private func search() async {
        error = nil
        guard query.count >= 2, query != picked else {
            found = nil
            busy = false
            return
        }
        try? await Task.sleep(nanoseconds: 450_000_000)
        guard !Task.isCancelled else { return }
        busy = true
        do {
            let r: Found = try await APIClient.shared.post("/places", json: ["q": query])
            if !Task.isCancelled { found = r.places; busy = false }
        } catch {
            if !Task.isCancelled { found = nil; busy = false; self.error = userMessage(error) ?? "ค้นหาไม่ได้ตอนนี้ เลื่อนแผนที่เองได้เลย" }
        }
    }
}
