import AVFoundation
import SwiftUI
import UIKit

/// เสียงในแอปร้าน (ไฟล์ใน Sounds/ ชุดเดียวกับ Android และเว็บ) · ดังแม้เปิดโหมดเงียบ เพราะครัวต้องได้ยิน · ปิดได้ที่หน้าออเดอร์
@MainActor
final class Chime: NSObject, AVAudioPlayerDelegate {
    enum Name: String {
        /// ออเดอร์ใหม่ (ในไฟล์มีครบ 3 รอบ)
        case newOrder = "sound_new_order"
        /// ออเดอร์รอตรวจสลิปนาน
        case waiting = "sound_waiting"
        case chat = "sound_chat"
        /// กดรับออเดอร์หรือเลื่อนขั้นสำเร็จ
        case done = "sound_done"
        case error = "sound_error"

        /// เสียงที่ต้องได้ยิน: เบาเสียงแอปอื่นลงระหว่างดัง และแชทไม่ตัดเสียงนี้
        var alert: Bool { self == .newOrder || self == .waiting }
    }

    static let shared = Chime()
    static let key = "ktn.shop.sound"
    private var player: AVAudioPlayer?
    private var current: Name?

    static var enabled: Bool { UserDefaults.standard.object(forKey: key) as? Bool ?? true }

    func play(_ name: Name, force: Bool = false) {
        guard force || Self.enabled else { return }
        if name == .chat, player?.isPlaying == true, current?.alert == true { return }
        guard let url = Bundle.main.url(forResource: name.rawValue, withExtension: "wav") else { return }
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playback, options: name.alert ? [.mixWithOthers, .duckOthers] : [.mixWithOthers])
            try session.setActive(true)
            let p = try AVAudioPlayer(contentsOf: url)
            p.volume = 1
            p.delegate = self
            player?.stop()
            player = p
            current = name
            let started = p.play()
            #if DEBUG
            // ให้ CI เช็กว่าเสียงดังจริงตอนไหน (ci-phone.sh)
            NSLog("CHIME %@ %@", name.rawValue, started ? "playing" : "blocked")
            #else
            _ = started
            #endif
        } catch {
            #if DEBUG
            print("chime:", error)
            #endif
        }
    }

    /// หยุดเสียงเตือนที่กำลังดัง (กดดูทีหลัง)
    func stop() {
        guard player != nil else { return }
        player?.stop()
        player = nil
        current = nil
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }

    /// จบเสียงแล้วคืนเสียงให้แอปอื่น (เพลงที่เบาลงกลับมาดังเท่าเดิม)
    nonisolated func audioPlayerDidFinishPlaying(_ finished: AVAudioPlayer, successfully flag: Bool) {
        Task { @MainActor in
            guard self.player?.isPlaying != true else { return }
            self.player = nil
            self.current = nil
            try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
        }
    }
}

@MainActor
enum Haptic {
    static func success() { UINotificationFeedbackGenerator().notificationOccurred(.success) }
    static func warning() { UINotificationFeedbackGenerator().notificationOccurred(.warning) }
    static func error() { UINotificationFeedbackGenerator().notificationOccurred(.error) }
    static func tap() { UIImpactFeedbackGenerator(style: .light).impactOccurred() }
}

/// ข้อความสั้นด้านบนจอ หายเองใน 2.6 วินาที
@MainActor
final class Toast: ObservableObject {
    static let shared = Toast()
    @Published private(set) var message: String?
    /// ทำสำเร็จ: มีเครื่องหมายถูกข้างหน้า (มือถือ)
    private(set) var good = false
    /// ปุ่ม "เลิกทำ" ท้ายข้อความ (มี = ค้าง 5 วินาที)
    private(set) var undo: (() -> Void)?
    /// ยกข้อความให้พ้นแถบที่ลอยอยู่ด้านล่าง
    @Published var lift: CGFloat = 0
    private var hide: Task<Void, Never>?

    static func show(_ text: String, good: Bool = false, undo: (() -> Void)? = nil) {
        shared.good = good
        shared.undo = undo
        shared.message = text
        shared.hide?.cancel()
        shared.hide = Task {
            try? await Task.sleep(nanoseconds: undo == nil ? 2_600_000_000 : 5_000_000_000)
            if !Task.isCancelled { shared.message = nil }
        }
    }

    /// กดเลิกทำแล้วปิดข้อความทันที
    func runUndo() {
        let work = undo
        hide?.cancel()
        message = nil
        undo = nil
        work?()
    }

    static func show(_ error: Error) {
        if let m = userMessage(error) { show(m) }
    }
}

struct UndoButton: View {
    var body: some View {
        Button("เลิกทำ") { Toast.shared.runUndo() }
            .font(.b(15, .bold)).foregroundStyle(Color(hex: 0xFDBA74))
            .frame(minWidth: 52, minHeight: 32).contentShape(Rectangle())
    }
}

struct ToastOverlay: View {
    @ObservedObject private var toast = Toast.shared
    var body: some View {
        VStack {
            if let m = toast.message {
                HStack(spacing: 14) {
                    Text(m)
                    if toast.undo != nil { UndoButton() }
                }
                    .font(.kSubheadline.weight(.medium))
                    .foregroundStyle(.white)
                    .padding(.horizontal, 18).padding(.vertical, 12)
                    .background(Color(hex: 0x1C1917), in: Capsule())
                    .padding(.horizontal, 20).padding(.top, 6)
                    .transition(.move(edge: .top).combined(with: .opacity))
                    .accessibilityAddTraits(.isStaticText)
            }
            Spacer()
        }
        .animation(toast.message == nil ? Motion.move : Motion.toastIn, value: toast.message)
        .allowsHitTesting(toast.undo != nil)
    }
}
