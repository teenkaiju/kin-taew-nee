import SwiftUI

/// เวอร์ชันขั้นต่ำจากหลังบ้าน (`GET /app/version` · แอดมินตั้งที่หน้า "สถานะระบบ" · ดู shared/app-version.ts)
struct AppVersionRule: Decodable, Equatable {
    let minVersion: String
    let storeUrl: String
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

    func check() async {
        guard let r: AppVersionsResponse = try? await APIClient.shared.get("/app/version") else { return }
        required = AppVersion.needsUpdate(current: AppVersion.current, min: r.ios.minVersion) ? r.ios : nil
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
        VStack(spacing: 20) {
            Spacer()
            Image("Logo")
                .resizable()
                .frame(width: 96, height: 96)
                .clipShape(RoundedRectangle(cornerRadius: 24))
            Text("มีกินแถวนี้เวอร์ชันใหม่").font(.kTitle2).foregroundStyle(Theme.heroText)
            Text("เวอร์ชันที่ใช้อยู่ (\(AppVersion.current)) ใช้ต่อไม่ได้แล้ว\nอัปเดตเป็นเวอร์ชันล่าสุดเพื่อสั่งอาหารต่อ")
                .multilineTextAlignment(.center)
                .foregroundStyle(Theme.heroText.opacity(0.8))
            Spacer()
            if let url = storeURL {
                Button("อัปเดตใน App Store") { openURL(url) }
                    .buttonStyle(PrimaryButtonStyle(orange: true))
            } else {
                Text("ลิงก์ใน App Store จะมาเร็ว ๆ นี้")
                    .font(.kFootnote)
                    .foregroundStyle(Theme.heroText.opacity(0.7))
            }
            Button(checking ? "กำลังตรวจ…" : "ลองอีกครั้ง") {
                checking = true
                Task {
                    await onRetry()
                    checking = false
                }
            }
            .disabled(checking)
            .foregroundStyle(Theme.heroText)
            .padding(.bottom, 8)
        }
        .padding(24)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Theme.heroBg)
    }
}
