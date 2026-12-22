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
    /// หน้าตาแผนที่ เปลี่ยนที่เดียวจบ · ใส่ลิงก์ไฟล์สไตล์ หรือไฟล์ในแอป: Bundle.main.url(forResource: "map-style", withExtension: "json")!
    static let url = URL(string: "https://tiles.openfreemap.org/styles/liberty")!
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
    var height: CGFloat = 180
    @StateObject private var control = MapControl()
    @StateObject private var loc = LocationProvider()
    @State private var hint = false

    var body: some View {
        MapCanvas(center: point, zoom: 16, pinned: true, control: control, onHint: showHint)
            .overlay { if !control.styled { MapPinIcon().offset(y: -20) } }
            .overlay(alignment: .topTrailing) {
                MapTools(control: control) {
                    if let here = loc.location { control.showMe(here.coordinate) }
                    loc.request()
                }
            }
            .overlay { if hint { MapHint() } }
            .overlay(alignment: .topLeading) {
                if let e = loc.error {
                    Text(e).font(.kFootnote).foregroundStyle(Theme.bad).padding(.horizontal, 12).padding(.vertical, 8)
                        .background(Theme.surface, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                        .padding(10).padding(.trailing, 50)
                }
            }
            .mapFrame(height: height, failed: control.failed)
            .accessibilityElement(children: .contain)
            .accessibilityLabel(label)
            .onChange(of: loc.location) { _, now in if let now { control.showMe(now.coordinate) } }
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

// MARK: - ปักหมุด

struct PinPicker: View {
    let point: MapPoint?
    var height: CGFloat = 240
    /// กดปุ่มตำแหน่งของฉัน (หน้าที่ใช้เป็นคนขอตำแหน่งและย้ายหมุด)
    let onLocate: () -> Void
    let onPick: (MapPoint) -> Void
    @StateObject private var control = MapControl()

    var body: some View {
        MapCanvas(center: point, zoom: point == nil ? 15 : 17, pinned: false, control: control, onPick: onPick)
            .overlay { MapPinIcon().offset(y: -20) }
            .overlay(alignment: .topTrailing) { MapTools(control: control, onLocate: onLocate) }
            .mapFrame(height: height, failed: control.failed)
            .accessibilityElement(children: .contain)
            .accessibilityLabel("แผนที่ เลื่อนให้หมุดตรงจุดที่ต้องการ")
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

/// พิมพ์ชื่อ → เลือก → แผนที่ไปที่นั่น แล้วเลื่อนหมุดต่อเองได้ (ค้นผ่านเซิร์ฟเวอร์เรา ส่งไปแค่คำที่พิมพ์)
struct PlaceSearch: View {
    let onPick: (MapPoint) -> Void
    @State private var text = ""
    @State private var picked = ""
    @State private var found: [FoundPlace]?
    @State private var busy = false
    @State private var error: String?
    @FocusState private var focused: Bool

    private var query: String { text.trimmingCharacters(in: .whitespacesAndNewlines) }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 8) {
                Image(systemName: "magnifyingglass").foregroundStyle(Theme.muted)
                TextField("ค้นหาสถานที่ เช่น หอพัก ตึก ซอย", text: $text)
                    .focused($focused)
                    .submitLabel(.search)
                    .autocorrectionDisabled()
                    .onSubmit { if let p = found?.first { pick(p) } }
                if busy { ProgressView() } else if !text.isEmpty {
                    Button { text = ""; picked = "" } label: { Image(systemName: "xmark.circle.fill").foregroundStyle(Theme.muted) }
                        .buttonStyle(.plain)
                        .accessibilityLabel("ล้างคำค้นหา")
                }
            }
            .frame(minHeight: 36)
            if let error { note(error) }
            if let found {
                if found.isEmpty { note("ไม่เจอชื่อนี้ ลองคำอื่น หรือเลื่อนแผนที่ปักหมุดเอง") }
                ForEach(found, id: \.self) { p in
                    Divider()
                    Button { pick(p) } label: {
                        VStack(alignment: .leading, spacing: 1) {
                            Text(p.name).foregroundStyle(Theme.ink)
                            if !p.detail.isEmpty { Text(p.detail).font(.kFootnote).foregroundStyle(Theme.muted).lineLimit(1) }
                        }
                        .frame(maxWidth: .infinity, minHeight: 48, alignment: .leading)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                }
            }
        }
        .task(id: query) { await search() }
    }

    private func note(_ s: String) -> some View { Text(s).font(.kFootnote).foregroundStyle(Theme.muted).padding(.vertical, 6) }

    private func pick(_ p: FoundPlace) {
        picked = p.name
        text = p.name
        found = nil
        focused = false
        onPick(MapPoint(lat: p.lat, lng: p.lng))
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
                MapPinIcon().offset(y: -20)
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

/// ปุ่มบนแผนที่: ตำแหน่งของฉัน · ซูม
private struct MapTools: View {
    let control: MapControl
    let onLocate: () -> Void
    var body: some View {
        VStack(spacing: 8) {
            button("location", "ไปตำแหน่งของฉัน", onLocate).toolSurface()
            VStack(spacing: 0) {
                button("plus", "ซูมเข้า") { control.zoom(1) }
                Divider().frame(width: 40)
                button("minus", "ซูมออก") { control.zoom(-1) }
            }
            .toolSurface()
        }
        .padding(10)
    }

    private func button(_ icon: String, _ label: String, _ act: @escaping () -> Void) -> some View {
        Button(action: act) {
            Image(systemName: icon).font(.system(size: 15, weight: .semibold)).foregroundStyle(Theme.ink).frame(width: 40, height: 40).contentShape(Rectangle())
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

    func mapFrame(height: CGFloat, failed: Bool) -> some View {
        frame(maxWidth: .infinity)
            .frame(height: height)
            .background(Theme.fill)
            .overlay {
                if failed {
                    Text("โหลดแผนที่ไม่ได้").font(.kFootnote).foregroundStyle(Theme.muted).frame(maxWidth: .infinity, maxHeight: .infinity).background(Theme.fill)
                }
            }
            .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
    }
}

/// หมุดรูปเดียวกับเว็บ (30 × 40 ปลายหมุดอยู่กลางขอบล่าง)
private enum MapPin {
    static let image: UIImage = {
        let size = CGSize(width: 30, height: 40)
        return UIGraphicsImageRenderer(size: size).image { ctx in
            let g = ctx.cgContext
            g.scaleBy(x: size.width / 24, y: size.height / 32)
            let p = UIBezierPath()
            p.move(to: CGPoint(x: 12, y: 31))
            p.addCurve(to: CGPoint(x: 22, y: 12), controlPoint1: CGPoint(x: 12, y: 31), controlPoint2: CGPoint(x: 22, y: 19.7))
            p.addArc(withCenter: CGPoint(x: 12, y: 12), radius: 10, startAngle: 0, endAngle: .pi, clockwise: false)
            p.addCurve(to: CGPoint(x: 12, y: 31), controlPoint1: CGPoint(x: 2, y: 19.7), controlPoint2: CGPoint(x: 12, y: 31))
            p.close()
            UIColor(Theme.brand).setFill()
            p.fill()
            UIColor.white.setStroke()
            p.lineWidth = 1.5
            p.stroke()
            UIColor.white.setFill()
            UIBezierPath(ovalIn: CGRect(x: 8.4, y: 8.4, width: 7.2, height: 7.2)).fill()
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
    var onHint: () -> Void = {}
    var onPick: (MapPoint) -> Void = { _ in }

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    func makeUIView(context: Context) -> MLNMapView {
        let map = MLNMapView(frame: CGRect(x: 0, y: 0, width: 300, height: 200), styleURL: MapStyle.url)
        map.delegate = context.coordinator
        map.setCenter(center?.coordinate ?? MapStyle.kmutnb, zoomLevel: zoom, animated: false)
        // ไม่หมุน ไม่เอียง · ชื่อเจ้าของข้อมูลแผนที่ต้องแสดงไว้ (ปุ่ม i)
        map.isRotateEnabled = false
        map.isPitchEnabled = false
        map.compassView.isHidden = true
        map.logoView.isHidden = true
        map.attributionButtonPosition = .bottomLeft
        map.attributionButton.tintColor = UIColor(Theme.muted)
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
        guard let center, center != c.shown else { return }
        let first = c.shown == nil
        c.shown = center
        map.setCenter(center.coordinate, zoomLevel: first ? zoom : max(map.zoomLevel, 16), animated: true)
        if pinned { c.movePin(map) }
    }

    static func dismantleUIView(_ map: MLNMapView, coordinator: Coordinator) { map.delegate = nil }

    @MainActor
    final class Coordinator: NSObject, MLNMapViewDelegate {
        var parent: MapCanvas
        var shown: MapPoint?
        private var source: MLNShapeSource?
        init(_ parent: MapCanvas) { self.parent = parent }

        func mapView(_ mapView: MLNMapView, didFinishLoading style: MLNStyle) {
            if parent.pinned, let p = parent.center, style.source(withIdentifier: "ktn-pin") == nil {
                style.setImage(MapPin.image, forName: "ktn-pin")
                let dot = MLNPointFeature()
                dot.coordinate = p.coordinate
                let s = MLNShapeSource(identifier: "ktn-pin", shape: dot, options: nil)
                style.addSource(s)
                let layer = MLNSymbolStyleLayer(identifier: "ktn-pin", source: s)
                layer.iconImageName = NSExpression(forConstantValue: "ktn-pin")
                layer.iconAnchor = NSExpression(forConstantValue: "bottom")
                layer.iconAllowsOverlap = NSExpression(forConstantValue: true)
                layer.iconIgnoresPlacement = NSExpression(forConstantValue: true)
                style.addLayer(layer)
                source = s
            }
            parent.control.styled = true
            parent.control.failed = false
        }

        func mapViewDidFailLoadingMap(_ mapView: MLNMapView, withError error: Error) {
            if !parent.control.styled { parent.control.failed = true }
        }

        func mapView(_ mapView: MLNMapView, regionDidChangeWith reason: MLNCameraChangeReason, animated: Bool) {
            // เฉพาะที่นิ้วเลื่อน/ซูมเอง
            guard !parent.pinned, !reason.isEmpty, !reason.contains(.programmatic) else { return }
            let p = MapPoint(lat: mapView.centerCoordinate.latitude, lng: mapView.centerCoordinate.longitude)
            guard p != shown else { return }
            shown = p
            parent.onPick(p)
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
