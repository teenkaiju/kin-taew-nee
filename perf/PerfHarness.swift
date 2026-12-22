import SwiftUI
import UIKit

/// วัดความลื่นตอนเลื่อนหน้าแรก (branch perf-lab เท่านั้น): หา UIScrollView แนวตั้งแล้วเลื่อนเอง จับเวลาทุกเฟรม
@MainActor
final class PerfHarness: NSObject {
    static let shared = PerfHarness()
    private var link: CADisplayLink?
    private weak var scroll: UIScrollView?
    private var gaps: [Double] = []
    private var last: CFTimeInterval = 0
    private var dir: CGFloat = 1
    private var laps = 0
    private var cpu0 = 0.0
    private var t0 = 0.0
    private var label = ""
    private var done: (() -> Void)?

    static func start() {
        guard ProcessInfo.processInfo.arguments.contains("-ktnPerf") else { return }
        DispatchQueue.main.asyncAfter(deadline: .now() + 9) {
            shared.run("แรก") { DispatchQueue.main.asyncAfter(deadline: .now() + 2) { shared.run("ซ้ำ") { print("PERF done"); exit(0) } } }
        }
    }

    private func run(_ name: String, _ done: @escaping () -> Void) {
        self.done = done; label = name; gaps = []; last = 0; laps = 0; dir = 1
        let window = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.flatMap(\.windows).first
        var best: UIScrollView?
        func walk(_ v: UIView) {
            if let s = v as? UIScrollView, s.contentSize.height > s.bounds.height + 200, s.contentSize.height > (best?.contentSize.height ?? 0) { best = s }
            v.subviews.forEach(walk)
        }
        if let window { walk(window) }
        guard let best else { print("PERF no scroll view"); done(); return }
        scroll = best
        cpu0 = Self.mainCPU(); t0 = CACurrentMediaTime()
        let l = CADisplayLink(target: self, selector: #selector(tick))
        l.add(to: .main, forMode: .common); link = l
    }

    @objc private func tick(_ l: CADisplayLink) {
        guard let s = scroll else { return }
        let now = CACurrentMediaTime()
        if last > 0 {
            let gap = now - last
            gaps.append(gap * 1000)
            let maxY = s.contentSize.height - s.bounds.height + s.adjustedContentInset.bottom
            var y = s.contentOffset.y + dir * 2400 * min(gap, 0.1)
            if y >= maxY { y = maxY; dir = -1 }
            if y <= -s.adjustedContentInset.top { y = -s.adjustedContentInset.top; dir = 1; laps += 1 }
            s.setContentOffset(CGPoint(x: s.contentOffset.x, y: y), animated: false)
        }
        last = now
        if laps >= 2 {
            l.invalidate()
            let secs = now - t0, cpu = Self.mainCPU() - cpu0
            let g = gaps.sorted()
            let hitch = gaps.reduce(0) { $0 + max(0, $1 - 16.7) }
            print(String(format: "PERF %@ height=%.0f frames=%d secs=%.1f p95=%.1f p99=%.1f max=%.1f over25=%d hitch_ms_per_s=%.1f main_cpu_ms_per_s=%.0f mem_mb=%.0f",
                         label, s.contentSize.height, gaps.count, secs, g[Int(Double(g.count) * 0.95)], g[Int(Double(g.count) * 0.99)], g.last ?? 0,
                         gaps.filter { $0 > 25 }.count, hitch / secs, cpu * 1000 / secs, Self.memory()))
            done?()
        }
    }

    private static func mainCPU() -> Double {
        var info = thread_basic_info(); var count = mach_msg_type_number_t(MemoryLayout<thread_basic_info>.size / MemoryLayout<integer_t>.size)
        _ = withUnsafeMutablePointer(to: &info) { $0.withMemoryRebound(to: integer_t.self, capacity: Int(count)) { thread_info(mach_thread_self(), thread_flavor_t(THREAD_BASIC_INFO), $0, &count) } }
        return Double(info.user_time.seconds + info.system_time.seconds) + Double(info.user_time.microseconds + info.system_time.microseconds) / 1e6
    }
    private static func memory() -> Double {
        var info = task_vm_info_data_t(); var count = mach_msg_type_number_t(MemoryLayout<task_vm_info_data_t>.size / MemoryLayout<natural_t>.size)
        _ = withUnsafeMutablePointer(to: &info) { $0.withMemoryRebound(to: integer_t.self, capacity: Int(count)) { task_info(mach_task_self_, task_flavor_t(TASK_VM_INFO), $0, &count) } }
        return Double(info.phys_footprint) / 1048576
    }
}
