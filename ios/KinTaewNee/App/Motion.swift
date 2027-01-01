import SwiftUI
import UIKit

/// ท่าเคลื่อนไหวของส่วนประกอบเล็ก ๆ ให้เหมือนเว็บ (src/lib/transitions.tsx) และ Android (ui/components/Motion.kt)
/// ดัดแปลงจาก transitions.dev (Copyright 2026 Jakub Antalik) เฉพาะท่าที่ใช้จริง · แถบแท็บ ตัวเลือกแบ่งช่อง สวิตช์ และเมนูตัวกรองใช้ของระบบ iOS ซึ่งเลื่อนอยู่แล้ว
/// จังหวะ: เปิด 250 ปิด 150 · โค้งเดียวกัน (0.22, 1, 0.36, 1) · เครื่องตั้ง "ลดการเคลื่อนไหว" = จางอย่างเดียว
enum Motion {
    static func out(_ seconds: Double) -> Animation { .timingCurve(0.22, 1, 0.36, 1, duration: seconds) }
    static let enter = out(0.25)
    static let exit = out(0.15)
    static let swap = Animation.easeInOut(duration: 0.2)
    static let pop = Animation.timingCurve(0.34, 1.36, 0.64, 1, duration: 0.35)
}

// MARK: - ปุ่มสั่ง/จ่าย: ข้อความ → วงหมุน → เครื่องหมายถูก

@MainActor
final class Press: ObservableObject {
    enum Phase { case idle, busy, loading, done }
    @Published private(set) var phase: Phase = .idle
    var busy: Bool { phase != .idle }

    /// เสร็จเร็วกว่า 0.3 วิ ไม่ต้องขึ้นวงหมุน · ขึ้นแล้วค้างอย่างน้อย 0.5 วิ · เครื่องหมายถูกค้าง 0.6 วิแล้วค่อยไปต่อ
    /// งานพลาด = กลับเป็นข้อความเดิมและโยน error ต่อ · กดซ้ำระหว่างทำ = nil
    func run<T>(_ task: () async throws -> T) async throws -> T? {
        guard phase == .idle else { return nil }
        phase = .busy
        var shownAt: Date?
        let reveal = Task { @MainActor in
            try await Task.sleep(nanoseconds: 300_000_000)
            shownAt = Date()
            phase = .loading
        }
        do {
            let result = try await task()
            reveal.cancel()
            if let shownAt { await Self.wait(0.5 - Date().timeIntervalSince(shownAt)) }
            phase = .done
            await Self.wait(0.6)
            // ปกติหน้าเปลี่ยนไปแล้ว · ถ้ายังอยู่หน้าเดิมค่อยคืนข้อความ
            Task { @MainActor in await Self.wait(1.2); if phase == .done { phase = .idle } }
            return result
        } catch {
            reveal.cancel()
            phase = .idle
            throw error
        }
    }

    private static func wait(_ seconds: Double) async {
        if seconds > 0 { try? await Task.sleep(nanoseconds: UInt64(seconds * 1_000_000_000)) }
    }
}

/// เนื้อในปุ่ม · ข้อความเดิมยังกินที่อยู่ ปุ่มจึงไม่เปลี่ยนขนาด
struct PressLabel: View {
    let title: String
    let busyText: String
    let phase: Press.Phase
    var icon: String? = nil
    /// ราคารวมชิดขวา (ปุ่มจ่ายในตะกร้า)
    var price: Int? = nil
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        let covered = phase == .loading || phase == .done
        ZStack {
            HStack(spacing: 8) {
                if let icon { Image(systemName: icon) }
                Text(title)
                if let price { Spacer(minLength: 8); SoftPrice(value: price) }
            }
            .modifier(Swap(shown: !covered, still: reduceMotion))
            ProgressView().tint(.white).modifier(Swap(shown: phase == .loading, still: reduceMotion))
            Image(systemName: "checkmark").font(.title3.weight(.bold)).modifier(Swap(shown: phase == .done, still: reduceMotion))
        }
        .animation(Motion.swap, value: phase)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(phase == .busy || phase == .loading ? busyText : phase == .done ? "เสร็จแล้ว" : price.map { "\(title) \(baht($0))" } ?? title)
        .sensoryFeedback(.success, trigger: phase) { _, now in now == .done }
    }

    private struct Swap: ViewModifier {
        let shown: Bool
        let still: Bool
        func body(content: Content) -> some View {
            content
                .opacity(shown ? 1 : 0)
                .scaleEffect(shown || still ? 1 : 0.6)
                .blur(radius: shown || still ? 0 : 2)
        }
    }
}

// MARK: - ราคา

/// ราคาที่เปลี่ยน: เฉพาะตัวเลขที่ต่างจากเดิมสลับแบบนุ่ม ขึ้นหรือลงตามค่า
struct SoftPrice: View {
    let value: Int
    var prefix = ""
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    var body: some View {
        Text(prefix + baht(value))
            .monospacedDigit()
            .contentTransition(reduceMotion ? .opacity : .numericText(value: Double(value)))
            .animation(Motion.out(0.45), value: value)
    }
}

// MARK: - หัวใจ

/// หัวใจ: กดเก็บแล้วเติมสีและเด้ง · เอาออก = เปลี่ยนกลับเฉย ๆ
struct HeartIcon: View {
    let on: Bool
    var off: Color = Theme.muted
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var pops = 0
    var body: some View {
        Image(systemName: on ? "heart.fill" : "heart")
            .foregroundStyle(on ? Theme.brand : off)
            .contentTransition(.symbolEffect(.replace.offUp))
            .symbolEffect(.bounce, options: .speed(1.4), value: pops)
            .animation(Motion.exit, value: on)
            .onChange(of: on) { _, now in if now && !reduceMotion { pops += 1 } }
    }
}

// MARK: - คัดลอก

/// ปุ่มคัดลอก: ไอคอนเปลี่ยนเป็นเครื่องหมายถูก แล้วกลับเองใน 1.5 วิ
struct CopyButton: View {
    let text: String
    var title = "คัดลอก"
    @State private var copied = false
    @State private var count = 0
    var body: some View {
        Button {
            UIPasteboard.general.string = text
            copied = true
            count += 1
        } label: {
            Label {
                Text(copied ? "คัดลอกแล้ว" : title)
            } icon: {
                Image(systemName: copied ? "checkmark" : "doc.on.doc").contentTransition(.symbolEffect(.replace))
            }
        }
        .animation(Motion.enter, value: copied)
        .sensoryFeedback(.success, trigger: count)
        .task(id: count) {
            guard count > 0 else { return }
            try? await Task.sleep(nanoseconds: 1_500_000_000)
            if !Task.isCancelled { copied = false }
        }
    }
}

// MARK: - ดาวรีวิว

/// เลือกดาว: เพิ่มคะแนน = ดาวใหม่เติมทีละดวง · ลดคะแนน = ดับพร้อมกันทันที
struct StarPicker: View {
    @Binding var rating: Int
    var enabled = true
    var font: Font = .kTitle2
    var spacing: CGFloat? = nil
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var before = 0

    var body: some View {
        HStack(spacing: spacing) {
            ForEach(1...5, id: \.self) { i in
                let on = i <= rating
                Button {
                    guard enabled else { return }
                    before = rating
                    rating = i
                } label: {
                    ZStack {
                        Image(systemName: "star").opacity(on ? 0 : 1)
                        Image(systemName: "star.fill")
                            .opacity(on ? 1 : 0)
                            .scaleEffect(on || reduceMotion ? 1 : 0.6)
                    }
                    .font(font)
                    .foregroundStyle(Color(hex: 0xF59E0B))
                    .animation(on && !reduceMotion ? Motion.spring.delay(Double(max(0, i - before - 1)) * 0.06) : nil, value: on)
                }
                .buttonStyle(.plain)
                .accessibilityLabel("\(i) ดาว")
                .accessibilityAddTraits(rating == i ? .isSelected : [])
            }
        }
        .sensoryFeedback(.selection, trigger: rating)
    }
}
