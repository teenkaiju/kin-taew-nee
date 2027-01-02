import SwiftUI
import UIKit
import UserNotifications

/// การแจ้งเตือนของแอป: ขอสิทธิ์ (ถามเมื่อผู้ใช้กดเท่านั้น) · ลงทะเบียน Apple Push · ส่ง device token ให้เซิร์ฟเวอร์
/// การส่งแจ้งเตือนนอกแอปจริงต้องมีบัญชี Apple Developer แบบเสียเงิน (เปิด Push Notifications + คีย์ APNs) — ยังไม่มี
/// ระหว่างนี้: ขอสิทธิ์ได้ ลงทะเบียนไม่สำเร็จก็ไม่เป็นไร แจ้งเตือนยังดูได้ในแอป (กระดิ่งหน้าแรก)
@MainActor
final class PushManager: ObservableObject {
    static let shared = PushManager()

    @Published private(set) var status: UNAuthorizationStatus = .notDetermined
    @Published private(set) var registered = false
    private var token: String?

    func refresh() async {
        status = await UNUserNotificationCenter.current().notificationSettings().authorizationStatus
        if status == .authorized || status == .provisional || status == .ephemeral {
            UIApplication.shared.registerForRemoteNotifications()
        }
    }

    /// ขอสิทธิ์แจ้งเตือน (ขึ้นกล่องของระบบครั้งเดียว ถ้าเคยปฏิเสธต้องไปเปิดที่การตั้งค่า)
    func request() async {
        _ = try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .badge, .sound])
        await refresh()
    }

    var isDenied: Bool { status == .denied }
    var isOn: Bool { status == .authorized || status == .provisional || status == .ephemeral }

    func didRegister(_ deviceToken: Data) {
        let hex = deviceToken.map { String(format: "%02x", $0) }.joined()
        token = hex
        registered = true
        Task { await upload() }
    }

    func didFail() { registered = false }

    /// ส่ง token หลังเข้าสู่ระบบ (เรียกซ้ำได้)
    func upload() async {
        guard let token else { return }
        #if DEBUG
        let environment = "sandbox"
        #else
        let environment = "production"
        #endif
        let _: EmptyResponse? = try? await APIClient.shared.post("/push/apns", json: ["token": token, "environment": environment])
    }

    /// ออกจากระบบ: ไม่ให้เครื่องนี้ได้แจ้งเตือนของบัญชีเดิม
    func forget() async {
        guard let token else { return }
        try? await APIClient.shared.delete("/push/apns/\(token)")
    }
}

final class AppDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        return true
    }

    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        Task { @MainActor in PushManager.shared.didRegister(deviceToken) }
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        Task { @MainActor in PushManager.shared.didFail() }
    }

    /// เปิดแอปอยู่ก็ยังแสดงแบนเนอร์
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async -> UNNotificationPresentationOptions {
        [.banner, .sound, .list]
    }

    /// เปิดแอปจากแจ้งเตือน: รอบนี้ไม่ขึ้นหน้าต่างโปรโมชัน
    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse) async {
        await MainActor.run { HomeExtras.shared.fromLink = true }
    }
}

/// การ์ดชวนเปิดแจ้งเตือน (ถามก่อนขึ้นกล่องของระบบ) · ถูกปฏิเสธแล้วมีปุ่มไปการตั้งค่า
struct PushPromptCard: View {
    @ObservedObject private var push = PushManager.shared
    var text = "เปิดแจ้งเตือนเพื่อรู้ทันทีเมื่อร้านรับออเดอร์ อาหารพร้อม หรือร้านตอบแชท"
    @State private var taps = 0

    var body: some View {
        if !push.isOn {
            HStack(alignment: .top, spacing: 12) {
                Image(systemName: "bell.badge").font(.title3).foregroundStyle(Theme.brand)
                VStack(alignment: .leading, spacing: 8) {
                    Text(push.isDenied ? "การแจ้งเตือนปิดอยู่" : "รับแจ้งเตือนออเดอร์").font(.kSubheadline.weight(.semibold))
                    Text(push.isDenied ? "เปิดได้ที่ การตั้งค่า > กินแถวนี้ > การแจ้งเตือน ระหว่างนี้ดูแจ้งเตือนได้ที่กระดิ่งหน้าแรก" : text)
                        .font(.kFootnote).foregroundStyle(Theme.muted)
                    if push.isDenied {
                        SettingsLinkButton()
                    } else {
                        Button("เปิดแจ้งเตือน") { taps += 1; Task { await push.request() } }
                            .sensoryFeedback(.impact(weight: .light), trigger: taps)
                            .font(.kSubheadline.weight(.semibold)).foregroundStyle(Theme.brand)
                    }
                }
                Spacer(minLength: 0)
            }
            .card()
            .task { await push.refresh() }
        }
    }
}
