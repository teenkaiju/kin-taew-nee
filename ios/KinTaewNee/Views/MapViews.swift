import CoreLocation
import MapLibre
import SwiftUI
import UIKit
import UIKit.UIGestureRecognizerSubclass

/// แผนที่ MapLibre + OpenStreetMap ผ่าน OpenFreeMap (ฟรี ไม่ต้องมี key) เหมือนเว็บ (src/components/MapPicker.tsx) และ Android (ui/components/Maps.kt)
/// - PlaceMap: ดูตำแหน่งร้าน/ที่อยู่ · นิ้วเดียวเลื่อนหน้า สองนิ้วเลื่อน/ซูมแผนที่ มีปุ่ม + −
/// - PinPicker: เลื่อนแผนที่ให้หมุดกลางจอตรงจุดที่ต้องการ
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
    @State private var hint = false

    var body: some View {
        MapCanvas(center: point, zoom: 16, pinned: true, control: control, onHint: showHint)
            .overlay { if !control.styled { MapPinIcon().offset(y: -20) } }
            .overlay(alignment: .bottomTrailing) { MapZoomButtons(control: control) }
            .overlay { if hint { MapHint() } }
            .mapFrame(height: height, failed: control.failed)
            .accessibilityLabel(label)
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
    let onPick: (MapPoint) -> Void
    @StateObject private var control = MapControl()

    var body: some View {
        MapCanvas(center: point, zoom: point == nil ? 15 : 17, pinned: false, control: control, onPick: onPick)
            .overlay { MapPinIcon().offset(y: -20) }
            .overlay(alignment: .bottomTrailing) { MapZoomButtons(control: control) }
            .mapFrame(height: height, failed: control.failed)
            .accessibilityLabel("แผนที่ เลื่อนให้หมุดตรงจุดที่ต้องการ")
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
}

private struct MapZoomButtons: View {
    let control: MapControl
    var body: some View {
        VStack(spacing: 0) {
            button("plus", "ซูมเข้า", 1)
            Divider().frame(width: 40)
            button("minus", "ซูมออก", -1)
        }
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
        .shadow(color: .black.opacity(0.15), radius: 6, y: 2)
        .padding(10)
    }

    private func button(_ icon: String, _ label: String, _ by: Double) -> some View {
        Button { control.zoom(by) } label: {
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
