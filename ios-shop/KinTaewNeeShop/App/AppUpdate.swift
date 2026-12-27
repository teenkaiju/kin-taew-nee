import SwiftUI

/// เวอร์ชันขั้นต่ำจากหลังบ้าน (`GET /app/version/shop` · แอดมินตั้งที่หน้า "สถานะระบบ" · ดู shared/app-version.ts)
struct AppVersionRule: Decodable, Equatable, Identifiable {
    var id: String { latestVersion ?? minVersion }
    let minVersion: String
    let storeUrl: String
    /// เวอร์ชันล่าสุดในสโตร์ (ไม่บังคับ) และสิ่งที่เปลี่ยน บรรทัดละเรื่อง
    var latestVersion: String? = nil
    var notes: String? = nil
}

struct AppVersionsResponse: Decodable {
    let ios: AppVersionRule
    let android: AppVersionRule
}

enum AppVersion {
    /// เวอร์ชันของแอปในเครื่อง (MARKETING_VERSION)
    static var current: String { Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "" }

    /// "1.2.3" → [1, 2, 3] · รูปแบบผิด = nil
    static func parts(_ s: String) -> [Int]? {
        let p = s.split(separator: ".", omittingEmptySubsequences: false)
        guard (1...3).contains(p.count), p.allSatisfy({ !$0.isEmpty && $0.count <= 5 && $0.allSatisfy(\.isASCII) && $0.allSatisfy(\.isNumber) }) else { return nil }
        return p.compactMap { Int($0) }
    }

    /// เก่ากว่าขั้นต่ำไหม · ขั้นต่ำว่างหรืออ่านไม่ออก = ไม่บังคับ (เหมือน needsUpdate ใน shared/app-version.ts)
    static func needsUpdate(current: String, min: String) -> Bool {
        guard !min.isEmpty, let c = parts(current), let m = parts(min) else { return false }
        for i in 0..<3 {
            let a = i < c.count ? c[i] : 0
            let b = i < m.count ? m[i] : 0
            if a != b { return a < b }
        }
        return false
    }
}

/// เช็กตอนเปิดแอปและตอนกลับเข้าแอป · เน็ตหลุด/เซิร์ฟเวอร์ตอบไม่ได้ = ไม่บล็อก (ใช้ต่อได้)
@MainActor
final class AppUpdateChecker: ObservableObject {
    @Published private(set) var required: AppVersionRule?
    /// มีเวอร์ชันใหม่ให้อัปเดต (ยังใช้ต่อได้) · กด "ไว้ทีหลัง" แล้วไม่ถามซ้ำจนกว่าจะมีเวอร์ชันใหม่กว่า
    @Published var offer: AppVersionRule? {
        // ปิดด้วยปุ่มหรือปัดลงก็จำเหมือนกัน
        didSet { if offer == nil, let v = oldValue?.latestVersion { UserDefaults.standard.set(v, forKey: Self.laterKey) } }
    }
    private static let laterKey = "ktn.update.later"

    func check() async {
        #if DEBUG
        // ภาพตรวจหน้าอัปเดต: -ktn.minVersion 99
        if let v = UserDefaults.standard.string(forKey: "ktn.minVersion") {
            required = AppVersion.needsUpdate(current: AppVersion.current, min: v) ? AppVersionRule(minVersion: v, storeUrl: "https://apps.apple.com/th/app/id0") : nil
            return
        }
        #endif
        guard let r: AppVersionsResponse = try? await APIClient.shared.get("/app/version/shop") else { return }
        required = AppVersion.needsUpdate(current: AppVersion.current, min: r.ios.minVersion) ? r.ios : nil
        let latest = r.ios.latestVersion ?? ""
        let store = URL(string: r.ios.storeUrl)
        guard required == nil, store?.scheme == "https", store?.host == "apps.apple.com",
              AppVersion.needsUpdate(current: AppVersion.current, min: latest),
              UserDefaults.standard.string(forKey: Self.laterKey) != latest else { return }
        offer = r.ios
    }
}

/// หน้าต่าง "มีเวอร์ชันใหม่" (ไม่บังคับ): สิ่งที่เปลี่ยน ปุ่มไป App Store และปิดไว้ทีหลัง
struct UpdateOfferView: View {
    let rule: AppVersionRule
    let later: () -> Void
    @Environment(\.openURL) private var openURL

    private var notes: [String] { (rule.notes ?? "").split(separator: "\n").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty } }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                HStack(spacing: 14) {
                    Image("Logo").resizable().frame(width: 60, height: 60)
                        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                        .accessibilityHidden(true)
                    VStack(alignment: .leading, spacing: 2) {
                        Text("มีเวอร์ชันใหม่ \(rule.latestVersion ?? "")").font(.kTitle2).accessibilityAddTraits(.isHeader)
                        Text("ตอนนี้ใช้ \(AppVersion.current) อยู่").font(.kSubheadline).foregroundStyle(Theme.muted)
                    }
                }
                ForEach(notes, id: \.self) { n in
                    Label { Text(n).font(.kBody) } icon: { Image(systemName: "checkmark.circle.fill").foregroundStyle(Theme.brand) }
                }
                Button("ไปอัปเดตที่ App Store") {
                    if let u = URL(string: rule.storeUrl) { openURL(u) }
                    later()
                }
                .buttonStyle(PrimaryButtonStyle(cap: 420))
                Button("ไว้ทีหลัง", action: later)
                    .font(.kHeadline)
                    .frame(maxWidth: .infinity, minHeight: 48)
                    .foregroundStyle(Theme.ink)
            }
            .padding(24)
        }
        .presentationDetents([.medium, .large])
        .presentationDragIndicator(.visible)
    }
}

/// หน้าบังคับอัปเดต (แทนทั้งแอปจนกว่าจะอัปเดต)
struct UpdateRequiredView: View {
    let rule: AppVersionRule
    let onRetry: () async -> Void
    @Environment(\.openURL) private var openURL
    @State private var checking = false

    /// เปิดเฉพาะหน้าแอปบน App Store (กันลิงก์แปลก)
    private var storeURL: URL? {
        guard let u = URL(string: rule.storeUrl), u.scheme == "https", u.host == "apps.apple.com" else { return nil }
        return u
    }

    var body: some View {
        VStack(spacing: 16) {
            Spacer()
            Image("Logo")
                .resizable()
                .frame(width: 88, height: 88)
                .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
                .accessibilityHidden(true)
            Text("มีแอปร้านค้าเวอร์ชันใหม่").font(.kTitle2).padding(.top, 8).accessibilityAddTraits(.isHeader)
            Text("เวอร์ชัน \(AppVersion.current) ใช้ต่อไม่ได้แล้ว อัปเดตก่อนเพื่อรับออเดอร์ต่อ")
                .multilineTextAlignment(.center)
                .foregroundStyle(Theme.muted)
            Spacer()
            if let url = storeURL {
                Button("อัปเดตใน App Store") { openURL(url) }.buttonStyle(PrimaryButtonStyle(cap: 420))
            } else {
                Text("ลิงก์ App Store ยังไม่พร้อม ใช้เว็บร้านค้ารับออเดอร์ไปก่อนได้").font(.kSubheadline).multilineTextAlignment(.center).foregroundStyle(Theme.muted)
                Button("เปิดเว็บร้านค้า") { openURL(Config.shopOrigin) }.buttonStyle(PrimaryButtonStyle(cap: 420))
            }
            Button(checking ? "กำลังตรวจ" : "ลองอีกครั้ง") {
                checking = true
                Task {
                    await onRetry()
                    checking = false
                }
            }
            .font(.kHeadline)
            .frame(maxWidth: 420, minHeight: 48)
            .disabled(checking)
        }
        .foregroundStyle(Theme.ink)
        .padding(24)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Theme.surface)
    }
}
