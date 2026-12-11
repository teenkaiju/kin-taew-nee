import CoreLocation

/// ตำแหน่งปัจจุบัน (ขอสิทธิ์ตอนผู้ใช้กดเท่านั้น)
@MainActor
final class LocationProvider: NSObject, ObservableObject, CLLocationManagerDelegate {
    @Published private(set) var location: CLLocation?
    @Published private(set) var error: String?
    private let manager = CLLocationManager()

    override init() {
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
        Task { @MainActor in self.location = locations.last }
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        Task { @MainActor in self.error = "หาตำแหน่งไม่ได้ ลองใหม่อีกครั้ง" }
    }
}
