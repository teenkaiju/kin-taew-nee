import CoreLocation

/// ตำแหน่งปัจจุบัน (ขอสิทธิ์ตอนผู้ใช้กดเท่านั้น)
@MainActor
final class LocationProvider: NSObject, ObservableObject, CLLocationManagerDelegate {
    @Published private(set) var location: CLLocation?
    @Published private(set) var error: String?
    /// ชื่อย่าน/ถนนของตำแหน่งปัจจุบัน (ไว้แสดงที่ "สั่งจาก")
    @Published private(set) var placeName: String?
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

    init(held: Bool = false) {
        self.held = held
        super.init()
        manager.delegate = self
        manager.desiredAccuracy = kCLLocationAccuracyNearestTenMeters
    }

    func request() {
        error = nil
        switch manager.authorizationStatus {
        case .notDetermined: manager.requestWhenInUseAuthorization()
        case .denied, .restricted: error = "ไม่ได้รับอนุญาตให้ใช้ตำแหน่ง เปิดได้ที่ การตั้งค่า > กินแถวนี้"
        default: manager.requestLocation()
        }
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
            if s == .authorizedWhenInUse || s == .authorizedAlways { manager.requestLocation() }
        }
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        Task { @MainActor in
            guard let last = locations.last else { return }
            self.location = last
            self.lookUpPlace(last)
        }
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        Task { @MainActor in self.error = "หาตำแหน่งไม่ได้ ลองใหม่อีกครั้ง" }
    }
}
