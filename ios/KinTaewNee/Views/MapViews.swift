import CoreLocation
import MapLibre
import SwiftUI
import UIKit
import UIKit.UIGestureRecognizerSubclass

/// แผนที่ MapLibre + OpenStreetMap ผ่าน OpenFreeMap (ฟรี ไม่ต้องมี key) เหมือนเว็บ (src/components/MapPicker.tsx) และ Android (ui/components/Maps.kt)
/// - PlaceMap: ดูตำแหน่งร้าน/ที่อยู่ · นิ้วเดียวเลื่อนหน้า สองนิ้วเลื่อน/ซูมแผนที่ มีปุ่ม + −
/// - PinPicker: เลื่อนแผนที่ให้หมุดกลางจอตรงจุดที่ต้องการ · PlaceSearch: ค้นหาชื่อสถานที่แล้วแผนที่ไปที่นั่น
/// - ปุ่มตำแหน่งของฉันอยู่บนแผนที่ทุกอัน: ปักหมุด = ย้ายหมุดไปที่นั่น · ไว้ดู = จุดฟ้า หมุดเดิมไม่ขยับ ตำแหน่งไม่ออกจากเครื่อง
/// - PlaceThumb: ภาพนิ่งในรายการที่อยู่ (ไม่ต้องเปิดแผนที่จริงหลายอันพร้อมกัน)
enum MapStyle {
    /// หน้าตาแผนที่ เปลี่ยนที่ไฟล์นี้ที่เดียว (ไฟล์เดียวกับเว็บ public/map-style.json)
    static let url = Bundle.main.url(forResource: "map-style", withExtension: "json")!
    /// มจพ. (จุดเริ่มเมื่อยังไม่มีพิกัด)
    static let kmutnb = CLLocationCoordinate2D(latitude: 13.8196, longitude: 100.5145)
}

struct MapPoint: Equatable {
    var lat: Double
    var lng: Double
    var coordinate: CLLocationCoordinate2D { .init(latitude: lat, longitude: lng) }
    /// ปัด 6 ตำแหน่ง (ราว 10 ซม.) เหมือนเว็บ
    init(lat: Double, lng: Double) {
        self.lat = (lat * 1e6).rounded() / 1e6
        self.lng = (lng * 1e6).rounded() / 1e6
    }
}

// MARK: - ดูตำแหน่ง

struct PlaceMap: View {
    let point: MapPoint
    var label = "แผนที่ตำแหน่งร้าน"
    var height: CGFloat = 260
    @StateObject private var control = MapControl()
    @StateObject private var loc = LocationProvider()
    @State private var hint = false
    /// ขึ้นจุดฟ้าเมื่อกดปุ่มเท่านั้น
    @State private var wantsMe = false

    var body: some View {
        MapCanvas(center: point, zoom: 16, pinned: true, control: control, onHint: showHint)
            .overlay { if !control.styled { MapPinIcon().offset(y: -27) } }
            .overlay {
                MapTools(control: control, located: wantsMe && loc.location != nil) {
                    wantsMe = true
                    if let here = loc.location { control.showMe(here.coordinate) }
                    loc.request()
                }
            }
            .overlay { if hint { MapHint() } }
            .overlay(alignment: .topLeading) {
                if wantsMe, let e = loc.error {
                    Text(e).font(.kFootnote).foregroundStyle(Theme.bad).padding(.horizontal, 12).padding(.vertical, 8)
                        .background(Theme.surface, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                        .padding(10).padding(.trailing, 50)
                }
            }
            .mapFrame(height: height, failed: control.failed)
            .accessibilityElement(children: .contain)
            .accessibilityLabel(label)
            .onChange(of: loc.location) { _, now in if wantsMe, let now { control.showMe(now.coordinate) } }
    }

    private func showHint() {
        guard !hint else { return }
        withAnimation(Motion.enter) { hint = true }
        Task {
            try? await Task.sleep(nanoseconds: 1_200_000_000)
            withAnimation(Motion.exit) { hint = false }
        }
    }
}

/// ร้านกับจุดส่งในแผนที่เดียว (หมุดปิ่นโต = ร้าน หมุดบ้าน = จุดส่ง) ซูมให้เห็นครบทั้งคู่ · สูงตามที่ว่าง
struct TwoPinMap: View {
    let shop: MapPoint?
    let home: MapPoint?
    /// กันที่ด้านล่างให้การ์ดลอย
    var bottom: CGFloat = 0
    var radius: CGFloat = 16
    @StateObject private var control = MapControl()

    var body: some View {
        if let center = home ?? shop {
            MapCanvas(center: shop ?? center, zoom: 16, pinned: true, control: control, home: home, bottom: bottom, hidesShop: shop == nil)
                .overlay(alignment: .bottomLeading) { if bottom == 0 { credit } }
                .overlay(alignment: .topLeading) { if bottom > 0 { credit } }
                .background(Theme.fill)
                .overlay {
                    if control.failed {
                        Text("โหลดแผนที่ไม่ได้").font(.kFootnote).foregroundStyle(Theme.muted).frame(maxWidth: .infinity, maxHeight: .infinity).background(Theme.fill)
                    }
                }
                .clipShape(RoundedRectangle(cornerRadius: radius, style: .continuous))
                .accessibilityElement()
                .accessibilityLabel(home == nil ? "แผนที่ตำแหน่งร้าน" : shop == nil ? "แผนที่จุดส่ง" : "แผนที่ร้านและจุดส่ง")
        }
    }

    private var credit: some View {
        Text("© OpenMapTiles © OpenStreetMap")
            .font(.system(size: 10)).foregroundStyle(Color(hex: 0x44403C))
            .padding(.horizontal, 7).padding(.vertical, 2)
            .background(.white.opacity(0.82), in: RoundedRectangle(cornerRadius: 6))
            .padding(bottom > 0 ? 10 : 0)
            .allowsHitTesting(false)
    }
}

// MARK: - ปักหมุด

struct PinPicker: View {
    static let row = "pin-picker"
    let point: MapPoint?
    /// nil = เต็มพื้นที่ที่ได้ ไม่มีมุมมน (หน้าปักหมุดเต็มจอของมือถือ)
    var height: CGFloat? = 320
    /// เว้นที่บนซ้ายให้ปุ่มกลับ และใต้แถบสถานะ (เต็มจอ)
    var inset = EdgeInsets()
    /// ยังไม่เลือกที่: แผนที่จาง ไม่มีหมุด
    var dim = false
    /// กดปุ่มตำแหน่งของฉัน (หน้าที่ใช้เป็นคนขอตำแหน่งและย้ายหมุด)
    let onLocate: () -> Void
    /// แตะช่องค้นหา (หน้าที่ใช้เลื่อนแผนที่ขึ้นบนสุดด้วย showsPicker ผลค้นหาจะได้ไม่อยู่ใต้แป้นพิมพ์)
    var onSearch: () -> Void = {}
    /// ชื่อที่เลือกจากผลค้นหา (มีพิกัด) หรือชื่อที่พิมพ์แล้วไม่เจอ (nil) · nil ทั้งตัว = หน้านี้ไม่มีช่องชื่อ
    var onName: ((String, MapPoint?) -> Void)?
    /// ผู้ใช้กำลังลากแผนที่เอง
    var onMoving: (Bool) -> Void = { _ in }
    let onPick: (MapPoint) -> Void
    @StateObject private var control = MapControl()
    @State private var located = false
    /// เปลี่ยนเลข = เริ่มช่องค้นหาใหม่ (ล้างคำค้น)
    @State private var search = 0

    var body: some View {
        MapCanvas(center: point, zoom: point == nil ? 15 : 17, pinned: false, control: control, onPick: onPick)
            .opacity(dim ? 0.45 : 1)
            .overlay { Ellipse().fill(.black.opacity(dim ? 0 : 0.3)).frame(width: 10, height: 5).allowsHitTesting(false) }
            .overlay { MapPinIcon().offset(y: control.lifted ? -37 : -27).animation(Motion.exit, value: control.lifted).opacity(dim ? 0 : 1) }
            .overlay {
                MapTools(control: control, located: located, top: 60 + inset.top, bottom: inset.bottom) {
                    located = true
                    search += 1
                    onLocate()
                }
            }
            .overlay(alignment: .top) {
                PlaceSearch(onFocus: onSearch, onName: onName) { located = false; onPick($0) }.id(search).padding(8).padding(inset)
            }
            // ลากแผนที่เอง: ล้างคำค้นหา (ไม่ใช่ที่ที่ค้นแล้ว)
            .onChange(of: control.lifted) { _, up in
                if up { located = false; search += 1 }
                onMoving(up)
            }
            .mapFrame(height: height, failed: control.failed)
            .accessibilityElement(children: .contain)
            .accessibilityLabel("แผนที่ เลื่อนให้หมุดตรงจุดที่ต้องการ")
    }
}

/// บรรทัดใต้แผนที่ปักหมุด
func pinStatus(set: Bool) -> some View {
    Label(set ? "ปักหมุดแล้ว · ค้นหาหรือเลื่อนแผนที่เพื่อเปลี่ยน" : "ค้นหาหรือเลื่อนแผนที่ให้หมุดตรงจุด", systemImage: set ? "checkmark.circle.fill" : "mappin.and.ellipse")
        .font(.kSubheadline)
        .foregroundStyle(set ? Theme.ok : Theme.muted)
}

// MARK: - ชื่อตรงหมุด

struct NearPlace: Decodable, Hashable, Identifiable {
    let name: String
    let lat: Double
    let lng: Double
    var id: String { "\(name)|\(lat)|\(lng)" }
}

/// ชื่อจุดส่ง: ลากหมุดไปตรงไหนขึ้นชื่อตรงนั้น · ไม่ทับชื่อที่ลูกค้าพิมพ์เอง (กติกาเดียวกับเว็บ CheckoutPage)
@MainActor
final class PlaceNamer: ObservableObject {
    enum Source: String { case typed, search, near }
    @Published var near: [NearPlace] = []
    private(set) var by: Source?
    private var at: MapPoint?
    private var given = ""

    private struct Answer: Decodable { let auto: String?; let list: [NearPlace] }

    /// เลือกจากช่องค้นหา (มีพิกัด) หรือใช้ชื่อที่พิมพ์ (nil)
    func choose(_ name: String, at point: MapPoint?) {
        given = name
        at = point
        by = point == nil ? .typed : .search
    }

    /// ชื่อในช่องเปลี่ยนไปจากที่ระบบใส่ = ลูกค้าพิมพ์เอง
    func source(of name: String) -> Source? {
        if name.trimmingCharacters(in: .whitespaces).isEmpty { return nil }
        return name == given ? by ?? .typed : .typed
    }

    /// คืนชื่อที่ควรใส่ในช่อง · nil = ไม่ต้องเปลี่ยน
    func moved(to point: MapPoint, name: String) async -> String? {
        try? await Task.sleep(nanoseconds: 450_000_000)
        if Task.isCancelled { return nil }
        guard let r = try? await APIClient.shared.post("/places/near", json: ["lat": point.lat, "lng": point.lng], as: Answer.self), !Task.isCancelled else { return nil }
        near = r.list
        let now = source(of: name)
        let far = now == .search && at.map { Self.meters($0, point) > 100 } == true
        guard now == nil || now == .near || far else { return nil }
        given = r.auto ?? ""
        at = nil
        by = r.auto == nil ? nil : .near
        return given
    }

    private static func meters(_ a: MapPoint, _ b: MapPoint) -> Double {
        let y = (a.lat - b.lat) * 111_200
        let x = (a.lng - b.lng) * 111_200 * cos(a.lat * .pi / 180)
        return (x * x + y * y).squareRoot()
    }
}

/// ชื่อใกล้หมุดให้แตะเลือก
struct NearNames: View {
    let list: [NearPlace]
    let name: String
    let onPick: (NearPlace) -> Void

    var body: some View {
        let others = list.filter { $0.name != name.trimmingCharacters(in: .whitespaces) }
        if !others.isEmpty {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    Text("ใกล้หมุด").font(.kFootnote).foregroundStyle(Theme.muted)
                    ForEach(others) { p in Chip(title: p.name, on: false) { onPick(p) } }
                }
                .padding(.vertical, 1)
            }
        }
    }
}

// MARK: - ค้นหาสถานที่

private struct FoundPlace: Decodable, Hashable {
    let name: String
    let detail: String
    let lat: Double
    let lng: Double
}
private struct FoundPlaces: Decodable { let places: [FoundPlace] }

extension View {
    /// ติดที่ Form ที่มี PinPicker (แถวต้องมี .id(PinPicker.row)) · searches เปลี่ยน = เลื่อนแผนที่ขึ้นบนสุดเมื่อแป้นพิมพ์ขึ้นแล้ว
    func showsPicker(on searches: Int) -> some View {
        ScrollViewReader { proxy in
            onChange(of: searches) {
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { withAnimation { proxy.scrollTo(PinPicker.row, anchor: .top) } }
            }
        }
    }
}

private struct PlaceSearch: View {
    let onFocus: () -> Void
    let onName: ((String, MapPoint?) -> Void)?
    let onPick: (MapPoint) -> Void
    @State private var text = ""
    @State private var picked = ""
    @State private var found: [FoundPlace]?
    @State private var busy = false
    @State private var error: String?
    @FocusState private var focused: Bool

    private var query: String { text.trimmingCharacters(in: .whitespacesAndNewlines) }

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 8) {
                Image(systemName: "magnifyingglass").foregroundStyle(Theme.muted)
                TextField("ค้นหาชื่อสถานที่", text: $text)
                    .focused($focused)
                    .submitLabel(.search)
                    .autocorrectionDisabled()
                    .onSubmit { if let p = found?.first { pick(p) } }
                if busy { ProgressView() } else if !text.isEmpty {
                    Button { text = ""; picked = "" } label: { Image(systemName: "xmark").foregroundStyle(Theme.muted).frame(width: 32, height: 44).contentShape(Rectangle()) }
                        .buttonStyle(.plain)
                        .accessibilityLabel("ล้างคำค้นหา")
                }
            }
            .padding(.horizontal, 12)
            .frame(height: 44)
            .toolSurface()
            if let error, onName == nil { results { note(error) } }
            // ค้นหาล่มก็ยังใช้ชื่อที่พิมพ์ได้
            if let found = found ?? (error != nil && onName != nil ? [] : nil) {
                results {
                    if found.isEmpty && onName == nil { note("ไม่เจอชื่อนี้ ลองคำอื่น หรือเลื่อนแผนที่ปักหมุดเอง") }
                    ForEach(Array(found.enumerated()), id: \.element) { i, p in
                        if i > 0 { Divider() }
                        Button { pick(p) } label: {
                            VStack(alignment: .leading, spacing: 1) {
                                Text(p.name).foregroundStyle(Theme.ink).lineLimit(1)
                                if !p.detail.isEmpty { Text(p.detail).font(.kFootnote).foregroundStyle(Theme.muted).lineLimit(1) }
                            }
                            .padding(.horizontal, 14)
                            .frame(maxWidth: .infinity, minHeight: 52, alignment: .leading)
                            .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                    }
                    if let onName {
                        if !found.isEmpty { Divider() }
                        Button { useTyped(onName) } label: {
                            VStack(alignment: .leading, spacing: 1) {
                                Text("ใช้ชื่อ “\(query)”").foregroundStyle(Theme.brandDark).lineLimit(1)
                                Text(error ?? (found.isEmpty ? "ไม่มีในรายชื่อ เลื่อนแผนที่ปักหมุดเอง" : "ไม่ใช่ที่เหล่านี้ เลื่อนแผนที่ปักหมุดเอง")).font(.kFootnote).foregroundStyle(Theme.muted).lineLimit(1)
                            }
                            .padding(.horizontal, 14)
                            .frame(maxWidth: .infinity, minHeight: 52, alignment: .leading)
                            .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
        }
        .font(.kBody)
        .task(id: query) { await search() }
        .onChange(of: focused) { _, on in if on { onFocus() } }
    }

    private func note(_ s: String) -> some View { Text(s).font(.kFootnote).foregroundStyle(Theme.muted).padding(.horizontal, 14).padding(.vertical, 12) }

    /// ผลค้นหาลอยอยู่บนแผนที่ ยาวเกินเลื่อนได้
    private func results<C: View>(@ViewBuilder _ content: () -> C) -> some View {
        ScrollView { VStack(alignment: .leading, spacing: 0) { content() }.frame(maxWidth: .infinity, alignment: .leading) }
            .scrollBounceBehavior(.basedOnSize)
            .frame(maxHeight: 210)
            .fixedSize(horizontal: false, vertical: true)
            .toolSurface()
    }

    /// ไม่เจอที่ต้องการ: เก็บชื่อที่พิมพ์ไว้ แล้วให้ปักหมุดเอง
    private func useTyped(_ onName: (String, MapPoint?) -> Void) {
        let name = query
        picked = name
        text = name
        found = nil
        error = nil
        focused = false
        onName(name, nil)
    }

    private func pick(_ p: FoundPlace) {
        picked = p.name
        text = p.name
        found = nil
        focused = false
        onPick(MapPoint(lat: p.lat, lng: p.lng))
        onName?(p.name, MapPoint(lat: p.lat, lng: p.lng))
    }

    private func search() async {
        error = nil
        guard query.count >= 2, query != picked else { found = nil; busy = false; return }
        // รอให้หยุดพิมพ์ก่อนค่อยถาม (พิมพ์ต่อ = task เดิมถูกยกเลิก)
        try? await Task.sleep(nanoseconds: 450_000_000)
        guard !Task.isCancelled else { return }
        busy = true
        do {
            let r: FoundPlaces = try await APIClient.shared.post("/places", json: ["q": query])
            if !Task.isCancelled { found = r.places; busy = false }
        } catch {
            if !Task.isCancelled { found = nil; busy = false; self.error = error.localizedDescription }
        }
    }
}

// MARK: - ภาพนิ่ง

struct PlaceThumb: View {
    let point: MapPoint
    var height: CGFloat = 110
    @State private var image: UIImage?
    @Environment(\.displayScale) private var scale

    var body: some View {
        GeometryReader { box in
            ZStack {
                Theme.fill
                if let image { Image(uiImage: image).resizable().scaledToFill().transition(.opacity) }
                MapPinIcon().offset(y: -27)
            }
            .frame(width: box.size.width, height: box.size.height)
            .clipped()
            .task(id: "\(point.lat),\(point.lng),\(box.size.width)") { await draw(box.size) }
        }
        .frame(height: height)
        .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
        .accessibilityHidden(true)
    }

    private func draw(_ size: CGSize) async {
        guard size.width > 1 else { return }
        let key = "\(point.lat),\(point.lng),\(Int(size.width))x\(Int(size.height))" as NSString
        if let hit = Self.cache.object(forKey: key) { image = hit; return }
        let camera = MLNMapCamera()
        camera.centerCoordinate = point.coordinate
        let options = MLNMapSnapshotOptions(styleURL: MapStyle.url, camera: camera, size: size)
        options.zoomLevel = 16
        options.showsLogo = false
        options.scale = scale
        let maker = MLNMapSnapshotter(options: options)
        let shot: UIImage? = await withCheckedContinuation { done in
            maker.start { snapshot, _ in done.resume(returning: snapshot?.image) }
        }
        guard let shot else { return }
        Self.cache.setObject(shot, forKey: key)
        withAnimation(Motion.enter) { image = shot }
    }

    private static let cache: NSCache<NSString, UIImage> = {
        let c = NSCache<NSString, UIImage>()
        c.countLimit = 30
        return c
    }()
}

// MARK: - ชิ้นส่วน

/// ปุ่ม + − และสถานะ ให้ SwiftUI คุยกับแผนที่
@MainActor
final class MapControl: ObservableObject {
    @Published var styled = false
    @Published var failed = false
    /// กำลังลากแผนที่ปักหมุด: หมุดยกขึ้นเล็กน้อย
    @Published var lifted = false
    weak var map: MLNMapView?
    func zoom(_ by: Double) {
        guard let map else { return }
        map.setZoomLevel(map.zoomLevel + by, animated: true)
    }

    /// จุดฟ้า + เลื่อนไปดูว่าเราอยู่ตรงไหน
    func showMe(_ at: CLLocationCoordinate2D) {
        guard let map, let style = map.style else { return }
        let dot = MLNPointFeature()
        dot.coordinate = at
        if let s = style.source(withIdentifier: "ktn-me") as? MLNShapeSource {
            s.shape = dot
        } else {
            let s = MLNShapeSource(identifier: "ktn-me", shape: dot, options: nil)
            style.addSource(s)
            for (id, radius, alpha, stroke) in [("ktn-me-halo", 15.0, 0.18, 0.0), ("ktn-me", 7.0, 1.0, 3.0)] {
                let l = MLNCircleStyleLayer(identifier: id, source: s)
                l.circleRadius = NSExpression(forConstantValue: radius)
                l.circleColor = NSExpression(forConstantValue: UIColor(red: 0.145, green: 0.388, blue: 0.922, alpha: 1))
                l.circleOpacity = NSExpression(forConstantValue: alpha)
                l.circleStrokeWidth = NSExpression(forConstantValue: stroke)
                l.circleStrokeColor = NSExpression(forConstantValue: UIColor.white)
                style.addLayer(l)
            }
        }
        map.setCenter(at, zoomLevel: max(map.zoomLevel, 16), animated: true)
    }
}

/// ปุ่มบนแผนที่: ซูม (มุมบนขวา) · ตำแหน่งของฉัน (มุมล่างขวา) · เครดิตข้อมูลแผนที่ (ต้องแสดงเสมอ)
private struct MapTools: View {
    let control: MapControl
    let located: Bool
    var top: CGFloat = 8
    var bottom: CGFloat = 0
    let onLocate: () -> Void
    var body: some View {
        ZStack(alignment: .topTrailing) {
            Color.clear.allowsHitTesting(false)
            VStack(spacing: 0) {
                button("plus", "ซูมเข้า") { control.zoom(1) }
                Divider().frame(width: 44)
                button("minus", "ซูมออก") { control.zoom(-1) }
            }
            .toolSurface()
            .padding(.top, top).padding(.trailing, 8)
        }
        .overlay(alignment: .bottomTrailing) {
            button("dot.scope", "ไปตำแหน่งของฉัน", tint: located ? Color(hex: 0x2563EB) : Theme.ink, onLocate)
                .background(Theme.surface, in: Circle())
                .shadow(color: .black.opacity(0.2), radius: 3, y: 1)
                .padding(8).padding(.bottom, bottom)
        }
        .overlay(alignment: .bottomLeading) {
            Text("© OpenMapTiles © OpenStreetMap")
                .font(.system(size: 10)).foregroundStyle(Color(hex: 0x44403C))
                .padding(.horizontal, 7).padding(.vertical, 2)
                .background(.white.opacity(0.82), in: UnevenRoundedRectangle(topTrailingRadius: 8))
                .padding(.bottom, bottom)
                .allowsHitTesting(false)
        }
    }

    private func button(_ icon: String, _ label: String, tint: Color = Theme.ink, _ act: @escaping () -> Void) -> some View {
        Button(action: act) {
            Image(systemName: icon).font(.system(size: 17, weight: .medium)).foregroundStyle(tint).frame(width: 44, height: 44).contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(label)
    }
}

private struct MapHint: View {
    var body: some View {
        Text("ใช้ 2 นิ้วเลื่อนแผนที่")
            .font(.kSubheadline.weight(.semibold)).foregroundStyle(.white)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(.black.opacity(0.45))
            .allowsHitTesting(false)
            .transition(.opacity)
    }
}

private struct MapPinIcon: View {
    var body: some View { Image(uiImage: MapPin.image).allowsHitTesting(false).accessibilityHidden(true) }
}

private extension View {
    func toolSurface() -> some View {
        background(Theme.surface, in: RoundedRectangle(cornerRadius: 12, style: .continuous)).shadow(color: .black.opacity(0.15), radius: 6, y: 2)
    }

    func mapFrame(height: CGFloat?, failed: Bool) -> some View {
        frame(maxWidth: .infinity, maxHeight: height == nil ? .infinity : nil)
            .frame(height: height)
            .background(Theme.fill)
            .overlay {
                if failed {
                    Text("โหลดแผนที่ไม่ได้").font(.kFootnote).foregroundStyle(Theme.muted).frame(maxWidth: .infinity, maxHeight: .infinity).background(Theme.fill)
                }
            }
            .clipShape(RoundedRectangle(cornerRadius: height == nil ? 0 : 14, style: .continuous))
    }
}

/// หมุดปิ่นโต 44 × 56 รูปเดียวกับเว็บ (ปลายหมุดอยู่ที่ 22, 55)
private enum MapPin {
    /// หมุดบ้านสีดำ (จุดส่ง) ทรงเดียวกับหมุดร้าน
    static let home: UIImage = {
        UIGraphicsImageRenderer(size: CGSize(width: 44, height: 56)).image { _ in
            let drop = UIBezierPath()
            drop.move(to: CGPoint(x: 22, y: 54.5))
            drop.addCurve(to: CGPoint(x: 42, y: 21.5), controlPoint1: CGPoint(x: 22, y: 54.5), controlPoint2: CGPoint(x: 42, y: 36.6))
            drop.addArc(withCenter: CGPoint(x: 22, y: 21.5), radius: 20, startAngle: 0, endAngle: .pi, clockwise: false)
            drop.addCurve(to: CGPoint(x: 22, y: 54.5), controlPoint1: CGPoint(x: 2, y: 36.6), controlPoint2: CGPoint(x: 22, y: 54.5))
            drop.close()
            drop.lineWidth = 2.5
            drop.lineJoinStyle = .round
            UIColor(Color(hex: 0x111111)).setFill()
            UIColor.white.setStroke()
            drop.fill()
            drop.stroke()
            let icon = UIImage(systemName: "house.fill", withConfiguration: UIImage.SymbolConfiguration(pointSize: 17, weight: .semibold))?.withTintColor(.white, renderingMode: .alwaysOriginal)
            if let icon { icon.draw(at: CGPoint(x: 22 - icon.size.width / 2, y: 21 - icon.size.height / 2)) }
        }
    }()
    static let image: UIImage = {
        UIGraphicsImageRenderer(size: CGSize(width: 44, height: 56)).image { ctx in
            let g = ctx.cgContext
            let drop = UIBezierPath()
            drop.move(to: CGPoint(x: 22, y: 54.5))
            drop.addCurve(to: CGPoint(x: 42, y: 21.5), controlPoint1: CGPoint(x: 22, y: 54.5), controlPoint2: CGPoint(x: 42, y: 36.6))
            drop.addArc(withCenter: CGPoint(x: 22, y: 21.5), radius: 20, startAngle: 0, endAngle: .pi, clockwise: false)
            drop.addCurve(to: CGPoint(x: 22, y: 54.5), controlPoint1: CGPoint(x: 2, y: 36.6), controlPoint2: CGPoint(x: 22, y: 54.5))
            drop.close()
            drop.lineWidth = 2.5
            drop.lineJoinStyle = .round
            UIColor(Theme.brand).setFill()
            UIColor.white.setStroke()
            drop.fill()
            drop.stroke()
            // ปิ่นโต
            g.translateBy(x: 9.4, y: 7.6)
            g.scaleBy(x: 0.0985, y: 0.0985)
            g.translateBy(x: -128, y: -112)
            let handle = UIBezierPath()
            handle.move(to: CGPoint(x: 220, y: 200))
            handle.addLine(to: CGPoint(x: 220, y: 166))
            handle.addArc(withCenter: CGPoint(x: 256, y: 166), radius: 36, startAngle: .pi, endAngle: 0, clockwise: true)
            handle.addLine(to: CGPoint(x: 292, y: 200))
            let frame = UIBezierPath()
            frame.move(to: CGPoint(x: 149, y: 399))
            frame.addLine(to: CGPoint(x: 149, y: 215))
            frame.addQuadCurve(to: CGPoint(x: 166, y: 198), controlPoint: CGPoint(x: 149, y: 198))
            frame.addLine(to: CGPoint(x: 346, y: 198))
            frame.addQuadCurve(to: CGPoint(x: 363, y: 215), controlPoint: CGPoint(x: 363, y: 198))
            frame.addLine(to: CGPoint(x: 363, y: 399))
            frame.lineCapStyle = .round
            for p in [handle, frame] { p.lineWidth = 22; p.stroke() }
            UIColor.white.setFill()
            for y in [226, 291, 356] { UIBezierPath(roundedRect: CGRect(x: 172, y: y, width: 168, height: 54), cornerRadius: 12).fill() }
        }
    }()
}

// MARK: - แผนที่จริง (UIKit)

private struct MapCanvas: UIViewRepresentable {
    let center: MapPoint?
    let zoom: Double
    /// true = ไว้ดู หมุดติดพิกัด นิ้วเดียวเลื่อนหน้า · false = เลื่อนแผนที่เพื่อปักหมุด
    let pinned: Bool
    let control: MapControl
    /// หมุดที่สอง (จุดส่ง): ซูมให้เห็นทั้งสองหมุด
    var home: MapPoint?
    var bottom: CGFloat = 0
    var hidesShop = false
    var onHint: () -> Void = {}
    var onPick: (MapPoint) -> Void = { _ in }

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    func makeUIView(context: Context) -> MLNMapView {
        let map = MLNMapView(frame: CGRect(x: 0, y: 0, width: 300, height: 200), styleURL: MapStyle.url)
        map.delegate = context.coordinator
        map.setCenter(center?.coordinate ?? MapStyle.kmutnb, zoomLevel: zoom, animated: false)
        // ไม่หมุน ไม่เอียง
        map.isRotateEnabled = false
        map.isPitchEnabled = false
        map.compassView.isHidden = true
        // จุดกลางแผนที่ = จุดกลางกรอบเสมอ (หน้าปักหมุดเต็มจออยู่ใต้แถบสถานะ)
        map.automaticallyAdjustsContentInset = false
        map.logoView.isHidden = true
        // เครดิตเขียนเองที่มุมล่างซ้าย (MapTools) เห็นตลอดไม่ต้องกด
        map.attributionButton.isHidden = true
        if pinned {
            for case let g as UIPanGestureRecognizer in map.gestureRecognizers ?? [] {
                g.minimumNumberOfTouches = 2
                g.maximumNumberOfTouches = 2
            }
        }
        let hold = PageHold(fingers: pinned ? 2 : 1)
        if pinned { hold.onHint = { [weak c = context.coordinator] in c?.parent.onHint() } }
        map.addGestureRecognizer(hold)
        control.map = map
        context.coordinator.shown = center
        return map
    }

    func updateUIView(_ map: MLNMapView, context: Context) {
        let c = context.coordinator
        c.parent = self
        // จุดเปลี่ยนจากข้างนอก (กดตำแหน่งปัจจุบัน / เปลี่ยนที่อยู่) → แผนที่ตามไป · จุดที่มาจากการเลื่อนแผนที่เองไม่ต้องขยับ
        if home != c.shownHome || (home != nil && map.bounds.size != c.fitted) {
            c.shownHome = home
            c.moveHome(map)
        }
        guard let center, center != c.shown else { return }
        let first = c.shown == nil
        c.shown = center
        map.setCenter(center.coordinate, zoomLevel: first ? zoom : max(map.zoomLevel, 16), animated: true)
        if pinned { c.movePin(map) }
        if home != nil { c.fit(map) }
    }

    static func dismantleUIView(_ map: MLNMapView, coordinator: Coordinator) { map.delegate = nil }

    @MainActor
    final class Coordinator: NSObject, MLNMapViewDelegate {
        var parent: MapCanvas
        var shown: MapPoint?
        var shownHome: MapPoint?
        var fitted: CGSize = .zero
        private var source: MLNShapeSource?
        private var homeSource: MLNShapeSource?
        init(_ parent: MapCanvas) { self.parent = parent }

        func mapView(_ mapView: MLNMapView, didFinishLoading style: MLNStyle) {
            if parent.pinned, !parent.hidesShop, let p = parent.center, style.source(withIdentifier: "ktn-pin") == nil {
                style.setImage(MapPin.image, forName: "ktn-pin")
                let dot = MLNPointFeature()
                dot.coordinate = p.coordinate
                let s = MLNShapeSource(identifier: "ktn-pin", shape: dot, options: nil)
                style.addSource(s)
                let layer = MLNSymbolStyleLayer(identifier: "ktn-pin", source: s)
                layer.iconImageName = NSExpression(forConstantValue: "ktn-pin")
                layer.iconAnchor = NSExpression(forConstantValue: "bottom")
                layer.iconOffset = NSExpression(forConstantValue: NSValue(cgVector: CGVector(dx: 0, dy: 1)))
                layer.iconAllowsOverlap = NSExpression(forConstantValue: true)
                layer.iconIgnoresPlacement = NSExpression(forConstantValue: true)
                style.addLayer(layer)
                source = s
            }
            if parent.pinned, style.source(withIdentifier: "ktn-home") == nil {
                style.setImage(MapPin.home, forName: "ktn-home")
                let s = MLNShapeSource(identifier: "ktn-home", shape: nil, options: nil)
                style.addSource(s)
                let layer = MLNSymbolStyleLayer(identifier: "ktn-home", source: s)
                layer.iconImageName = NSExpression(forConstantValue: "ktn-home")
                layer.iconAnchor = NSExpression(forConstantValue: "bottom")
                layer.iconAllowsOverlap = NSExpression(forConstantValue: true)
                layer.iconIgnoresPlacement = NSExpression(forConstantValue: true)
                style.addLayer(layer)
                homeSource = s
                if parent.home != nil { moveHome(mapView) }
            }
            parent.control.styled = true
            parent.control.failed = false
        }

        func mapViewDidFailLoadingMap(_ mapView: MLNMapView, withError error: Error) {
            if !parent.control.styled { parent.control.failed = true }
        }

        func mapView(_ mapView: MLNMapView, regionWillChangeWith reason: MLNCameraChangeReason, animated: Bool) {
            guard !parent.pinned, !reason.isEmpty, !reason.contains(.programmatic), !parent.control.lifted else { return }
            parent.control.lifted = true
        }

        func mapView(_ mapView: MLNMapView, regionDidChangeWith reason: MLNCameraChangeReason, animated: Bool) {
            // เฉพาะที่นิ้วเลื่อน/ซูมเอง
            if parent.control.lifted { parent.control.lifted = false }
            guard !parent.pinned, !reason.isEmpty, !reason.contains(.programmatic) else { return }
            let p = MapPoint(lat: mapView.centerCoordinate.latitude, lng: mapView.centerCoordinate.longitude)
            guard p != shown else { return }
            shown = p
            parent.onPick(p)
        }

        func moveHome(_ map: MLNMapView) {
            if let p = parent.home {
                let dot = MLNPointFeature()
                dot.coordinate = p.coordinate
                homeSource?.shape = dot
            } else { homeSource?.shape = nil }
            fit(map)
        }

        /// ให้เห็นทั้งร้านและจุดส่ง
        func fit(_ map: MLNMapView) {
            fitted = map.bounds.size
            guard let home = parent.home, map.bounds.width > 120, map.bounds.height > 120 + parent.bottom else { return }
            guard !parent.hidesShop, let shop = parent.center else { map.setCenter(home.coordinate, zoomLevel: 15.5, animated: false); return }
            let box = MLNCoordinateBounds(
                sw: .init(latitude: min(shop.lat, home.lat), longitude: min(shop.lng, home.lng)),
                ne: .init(latitude: max(shop.lat, home.lat), longitude: max(shop.lng, home.lng)))
            let side = min(48, map.bounds.width / 5)
            map.setVisibleCoordinateBounds(box, edgePadding: UIEdgeInsets(top: 68, left: side, bottom: 20 + parent.bottom, right: side), animated: false, completionHandler: nil)
            if map.zoomLevel > 16.5 { map.setZoomLevel(16.5, animated: false) }
        }

        func movePin(_ map: MLNMapView) {
            guard let p = parent.center else { return }
            let dot = MLNPointFeature()
            dot.coordinate = p.coordinate
            source?.shape = dot
        }
    }
}

/// พักการเลื่อนหน้าระหว่างที่นิ้วใช้แผนที่อยู่ (ไว้ดู = 2 นิ้ว · ปักหมุด = 1 นิ้ว) · แผนที่ไว้ดูลากนิ้วเดียวแนวนอน → บอกให้ใช้สองนิ้ว
/// ไม่เคย "จับท่า" สำเร็จ จึงไม่แย่งท่าของแผนที่หรือของหน้า
private final class PageHold: UIGestureRecognizer {
    var onHint: (() -> Void)?
    private let need: Int
    private var fingers = Set<UITouch>()
    private var start: CGPoint?
    private weak var page: UIScrollView?

    init(fingers: Int) {
        need = fingers
        super.init(target: nil, action: nil)
        cancelsTouchesInView = false
        delaysTouchesEnded = false
    }

    override func canPrevent(_ other: UIGestureRecognizer) -> Bool { false }
    override func canBePrevented(by other: UIGestureRecognizer) -> Bool { false }

    override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent) {
        fingers.formUnion(touches)
        start = onHint != nil && fingers.count == 1 ? touches.first?.location(in: view) : nil
        if fingers.count >= need, page == nil {
            var v = view?.superview
            while let x = v, !(x is UIScrollView) { v = x.superview }
            page = v as? UIScrollView
            page?.isScrollEnabled = false
        }
    }

    override func touchesMoved(_ touches: Set<UITouch>, with event: UIEvent) {
        guard fingers.count == 1, let start, let now = touches.first?.location(in: view) else { return }
        if abs(now.x - start.x) > 24 { self.start = nil; onHint?() }
    }

    override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent) { lift(touches) }
    override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent) { lift(touches) }

    private func lift(_ touches: Set<UITouch>) {
        fingers.subtract(touches)
        if fingers.isEmpty { state = .failed }
    }

    override func reset() {
        super.reset()
        fingers.removeAll()
        start = nil
        page?.isScrollEnabled = true
        page = nil
    }
}
