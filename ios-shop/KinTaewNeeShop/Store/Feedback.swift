import AVFoundation
import SwiftUI
import UIKit

/// เสียงกริ่งออเดอร์ใหม่ (สร้างเสียงเอง ไม่ใช้ไฟล์) · ดังแม้เปิดโหมดเงียบ เพราะครัวต้องได้ยิน · ปิดได้ที่หน้าออเดอร์
@MainActor
final class Chime {
    static let shared = Chime()
    static let key = "ktn.shop.sound"
    private var player: AVAudioPlayer?

    static var enabled: Bool { UserDefaults.standard.object(forKey: key) as? Bool ?? true }

    func play(times: Int, force: Bool = false) {
        guard force || Self.enabled else { return }
        do {
            try AVAudioSession.sharedInstance().setCategory(.playback, options: [.mixWithOthers, .duckOthers])
            try AVAudioSession.sharedInstance().setActive(true)
            let p = try AVAudioPlayer(data: Self.wav(times: times))
            p.volume = 1
            p.play()
            player = p
        } catch {
            #if DEBUG
            print("chime:", error)
            #endif
        }
    }

    /// กริ่งสองโน้ต (A5 → E6) ต่อรอบ 0.7 วินาที เป็นไฟล์ WAV 16-bit ในหน่วยความจำ
    private static func wav(times: Int) -> Data {
        let rate = 22050
        let round = Int(Double(rate) * 0.7)
        var samples = [Int16](repeating: 0, count: round * times)
        for r in 0..<times {
            for (start, freq) in [(0.0, 880.0), (0.18, 1318.5)] {
                let from = Int(start * Double(rate))
                for i in from..<round {
                    let t = Double(i - from) / Double(rate)
                    let v = sin(2 * .pi * freq * t) * exp(-t * 7) * 0.6
                    let k = r * round + i
                    let sum = Double(samples[k]) + v * 32000
                    samples[k] = Int16(max(-32000, min(32000, sum)))
                }
            }
        }
        var d = Data()
        func u32(_ v: Int) { withUnsafeBytes(of: UInt32(v).littleEndian) { d.append(contentsOf: $0) } }
        func u16(_ v: Int) { withUnsafeBytes(of: UInt16(v).littleEndian) { d.append(contentsOf: $0) } }
        let bytes = samples.count * 2
        d.append(contentsOf: Array("RIFF".utf8)); u32(36 + bytes); d.append(contentsOf: Array("WAVEfmt ".utf8))
        u32(16); u16(1); u16(1); u32(rate); u32(rate * 2); u16(2); u16(16)
        d.append(contentsOf: Array("data".utf8)); u32(bytes)
        samples.withUnsafeBytes { d.append(contentsOf: $0) }
        return d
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
    private var hide: Task<Void, Never>?

    static func show(_ text: String) {
        shared.message = text
        shared.hide?.cancel()
        shared.hide = Task {
            try? await Task.sleep(nanoseconds: 2_600_000_000)
            if !Task.isCancelled { shared.message = nil }
        }
    }

    static func show(_ error: Error) {
        if let m = userMessage(error) { show(m) }
    }
}

struct ToastOverlay: View {
    @ObservedObject private var toast = Toast.shared
    var body: some View {
        VStack {
            if let m = toast.message {
                Text(m)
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
        .allowsHitTesting(false)
    }
}
