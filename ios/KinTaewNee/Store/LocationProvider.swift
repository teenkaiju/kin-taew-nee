import CoreLocation

/// ตำแหน่งปัจจุบัน (ขอสิทธิ์ตอนผู้ใช้กดเท่านั้น)
@MainActor
final class LocationProvider: NSObject, ObservableObject, CLLocationManagerDelegate {
    @Published private(set) var location: CLLocation?
    @Published private(set) var error: String?
    /// ชื่อย่าน/ถนนของตำแหน่งปัจจุบัน (ไว้แสดงที่ "สั่งจาก")
    @Published private(set) var placeName: String?
    /// ที่อยู่ที่บันทึกไว้ หอ หรือตึกตรงนี้ (มาก่อนชื่อย่าน) · หาในเครื่อง ไม่ส่งตำแหน่งไปเซิร์ฟเวอร์
    @Published private(set) var spotName: String?
    private let manager = CLLocationManager()
    private let geocoder = CLGeocoder()

    /// หน้าต้อนรับหรือข้อตกลงบังอยู่: จำไว้ก่อน ค่อยถามตอนเห็นหน้าแรกแล้ว
    var held: Bool {
        didSet {
            guard !held, waiting else { return }
            waiting = false
            requestIfAllowed()
        }
    }
    private var waiting = false
    /// เพิ่งถามสิทธิ์แล้วไม่ได้ (หน้าปักหมุดเปลี่ยนเป็นให้เลือกเอง)
    @Published private(set) var refused = false
    private var asked = false

    init(held: Bool = false) {
        self.held = held
        super.init()
        manager.delegate = self
        manager.desiredAccuracy = kCLLocationAccuracyNearestTenMeters
    }

    func request() {
        error = nil
        switch manager.authorizationStatus {
        case .notDetermined:
            asked = true
            manager.requestWhenInUseAuthorization()
        case .denied, .restricted: error = "ไม่ได้รับอนุญาตให้ใช้ตำแหน่ง เปิดได้ที่ การตั้งค่า > กินแถวนี้"
        default: manager.requestLocation()
        }
    }

    /// ชื่อหอหรือตึกใกล้ ๆ และที่อยู่ที่บันทึกไว้ตรงนี้ (แผ่นตั้งชื่อ "สั่งจาก")
    @Published private(set) var nearNames: [String] = []
    @Published private(set) var savedHere: SavedAddress?
    func refreshSpot() async {
        guard let here = location else { return }
        let spot = await SpotNames.shared.look(at: here)
        savedHere = spot.saved
        nearNames = spot.near
        spotName = spot.text
    }

    /// ใช้จุดที่ปักหมุดเองเป็น "สั่งจาก" จนปิดแอป · อยู่ในเครื่องเท่านั้น
    func use(_ p: MapPoint) {
        error = nil
        placeName = nil
        spotName = nil
        let here = CLLocation(latitude: p.lat, longitude: p.lng)
        location = here
        lookUpPlace(here)
        Task { await refreshSpot() }
    }

    /// ขอตำแหน่งตอนเปิดหน้า: ถ้าเคยอนุญาตแล้วหรือยังไม่เคยถาม (ถ้าเคยปฏิเสธจะไม่ขึ้นข้อความเตือน)
    func requestIfAllowed() {
        guard !held else { waiting = true; return }
        switch manager.authorizationStatus {
        case .denied, .restricted: return
        default: if location == nil { request() }
        }
    }

    var isDenied: Bool {
        let s = manager.authorizationStatus
        return s == .denied || s == .restricted
    }

    private func lookUpPlace(_ loc: CLLocation) {
        geocoder.cancelGeocode()
        geocoder.reverseGeocodeLocation(loc, preferredLocale: Locale(identifier: "th_TH")) { [weak self] marks, _ in
            guard let p = marks?.first else { return }
            let area = p.subLocality ?? p.thoroughfare ?? p.name
            let parts = [area, p.locality].compactMap { $0 }.filter { !$0.isEmpty }
            let text = parts.reduce(into: [String]()) { if !$0.contains($1) { $0.append($1) } }.joined(separator: ", ")
            Task { @MainActor in self?.placeName = text.isEmpty ? nil : text }
        }
    }

    /// ระยะทางไปจุดหนึ่ง เช่น "350 ม." / "1.2 กม."
    func distanceText(lat: Double?, lng: Double?) -> String? {
        guard let location, let lat, let lng else { return nil }
        let m = location.distance(from: CLLocation(latitude: lat, longitude: lng))
        return m < 1000 ? "\(Int(m.rounded())) ม." : String(format: "%.1f กม.", m / 1000)
    }

    func distance(lat: Double?, lng: Double?) -> Double? {
        guard let location, let lat, let lng else { return nil }
        return location.distance(from: CLLocation(latitude: lat, longitude: lng))
    }

    nonisolated func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        Task { @MainActor in
            let s = manager.authorizationStatus
            self.refused = self.asked && (s == .denied || s == .restricted)
            if s == .authorizedWhenInUse || s == .authorizedAlways { manager.requestLocation() }
        }
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        Task { @MainActor in
            guard let last = locations.last else { return }
            self.location = last
            self.lookUpPlace(last)
            await self.refreshSpot()
        }
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        Task { @MainActor in self.error = "หาตำแหน่งไม่ได้ ลองใหม่อีกครั้ง" }
    }
}

/// ชื่อที่ขึ้นตรง "สั่งจาก" (กติกาเดียวกับเว็บ shared/spot-name.ts): ที่อยู่ที่บันทึก 100 ม. → หอหรือตึกใกล้สุด 80 ม.
@MainActor
final class SpotNames {
    static let shared = SpotNames()
    private struct Row: Decodable {
        let name: String, lat: Double, lng: Double
        init(from decoder: Decoder) throws {
            var c = try decoder.unkeyedContainer()
            name = try c.decode(String.self)
            lat = try c.decode(Double.self)
            lng = try c.decode(Double.self)
        }
    }
    private struct Answer: Decodable { let names: [Row] }
    private var rows: [Row] = []

    struct Near: Identifiable { let name: String, m: Int; var id: String { name } }
    /// ชื่อใกล้หมุดพร้อมระยะ ใกล้สุดก่อน ไม่เกิน 150 ม. (namesNear ใน shared/spot-name.ts)
    func near(_ p: MapPoint, most: Int = 5) async -> [Near] {
        await load()
        let here = CLLocation(latitude: p.lat, longitude: p.lng)
        var best: [String: Double] = [:]
        for r in rows where abs(r.lat - p.lat) < 0.0016 && abs(r.lng - p.lng) < 0.0016 {
            let m = here.distance(from: CLLocation(latitude: r.lat, longitude: r.lng))
            if m <= 150, m < best[r.name] ?? .infinity { best[r.name] = m }
        }
        return best.sorted { $0.value < $1.value }.prefix(most).map { Near(name: $0.key, m: Int($0.value.rounded())) }
    }

    private func load() async {
        if rows.isEmpty { rows = (try? await APIClient.shared.get("/places/names", as: Answer.self))?.names ?? [] }
    }

    func look(at here: CLLocation) async -> (text: String?, near: [String], saved: SavedAddress?) {
        let saved = (try? await APIClient.shared.getIfAvailable("/account/addresses", as: AddressesResponse.self))?.addresses ?? []
        await load()
        func meters(_ lat: Double, _ lng: Double) -> Double { here.distance(from: CLLocation(latitude: lat, longitude: lng)) }
        let near = rows
            .filter { abs($0.lat - here.coordinate.latitude) < 0.001 && abs($0.lng - here.coordinate.longitude) < 0.001 }
            .map { (name: $0.name, m: meters($0.lat, $0.lng)) }
            .filter { $0.m <= 80 }
            .sorted { $0.m < $1.m }
        var names: [String] = []
        for p in near where !names.contains(p.name) && names.count < 3 { names.append(p.name) }
        if let mine = saved.min(by: { meters($0.lat, $0.lng) < meters($1.lat, $1.lng) }), meters(mine.lat, mine.lng) <= 100 {
            return (mine.label, names, mine)
        }
        // ตำแหน่งมือถือคลาดได้หลายสิบเมตร ไกลหน่อยจึงบอกว่า "ใกล้"
        return (near.first.map { $0.m > 25 ? "ใกล้ \($0.name)" : $0.name }, names, nil)
    }
}
