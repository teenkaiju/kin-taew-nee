import SwiftUI

/// สีของแจ้งเตือนสด · คงที่ทั้งโหมดสว่างและมืด (เกาะดำเสมอ การ์ดขาวหรือส้ม)
enum LiveColor {
    static let brand = Color(red: 0xC2 / 255, green: 0x41 / 255, blue: 0x0C / 255)
    static let brandDeep = Color(red: 0x9A / 255, green: 0x34 / 255, blue: 0x12 / 255)
    static let amber = Color(red: 0xFB / 255, green: 0xBF / 255, blue: 0x24 / 255)
    static let ink = Color(red: 0x11 / 255, green: 0x11 / 255, blue: 0x11 / 255)
    static let muted = Color(red: 0x6E / 255, green: 0x6E / 255, blue: 0x73 / 255)
    static let mutedDark = Color(red: 0xA1 / 255, green: 0xA1 / 255, blue: 0xA6 / 255)
    static let onBrand = Color(red: 0xFF / 255, green: 0xE9 / 255, blue: 0xDC / 255)
    static let offLight = Color(red: 0xD9 / 255, green: 0xD9 / 255, blue: 0xDE / 255)
    static let offDark = Color(red: 0x4A / 255, green: 0x4A / 255, blue: 0x4E / 255)
    static let offBrand = Color(red: 0xE0 / 255, green: 0x8A / 255, blue: 0x62 / 255)
    static let ok = Color(red: 0x16 / 255, green: 0x65 / 255, blue: 0x34 / 255)
    static let bad = Color(red: 0x99 / 255, green: 0x1B / 255, blue: 0x1B / 255)
    static let button = Color(red: 0x2C / 255, green: 0x2C / 255, blue: 0x2E / 255)
}

/// ปิ่นโต 3 ชั้น เต็มขึ้นตามขั้นของออเดอร์ · รูปเดียวกับโลโก้
struct LivePinto: View {
    let tiers: Int
    var frame: Color
    var full: Color
    var empty: Color
    /// สีของชั้นที่กำลังทำอยู่
    var now: Color
    var size: CGFloat

    var body: some View {
        Canvas { ctx, box in
            let k = min(box.width / 132, box.height / 158)
            ctx.translateBy(x: (box.width - 132 * k) / 2 - 62 * k, y: (box.height - 158 * k) / 2 - 54 * k)
            ctx.scaleBy(x: k, y: k)
            var rail = Path()
            rail.move(to: CGPoint(x: 74, y: 200))
            rail.addLine(to: CGPoint(x: 74, y: 106))
            rail.addQuadCurve(to: CGPoint(x: 80, y: 100), control: CGPoint(x: 74, y: 100))
            rail.addLine(to: CGPoint(x: 176, y: 100))
            rail.addQuadCurve(to: CGPoint(x: 182, y: 106), control: CGPoint(x: 182, y: 100))
            rail.addLine(to: CGPoint(x: 182, y: 200))
            rail.move(to: CGPoint(x: 110, y: 98))
            rail.addLine(to: CGPoint(x: 110, y: 82))
            rail.addArc(center: CGPoint(x: 128, y: 82), radius: 18, startAngle: .degrees(180), endAngle: .degrees(0), clockwise: false)
            rail.addLine(to: CGPoint(x: 146, y: 98))
            ctx.stroke(rail, with: .color(frame), style: StrokeStyle(lineWidth: 9, lineCap: .round))
            for (i, y) in [177.0, 149, 120].enumerated() {
                let color = i < tiers ? (i == tiers - 1 ? now : full) : empty
                ctx.fill(Path(roundedRect: CGRect(x: 81, y: y, width: 94, height: 8), cornerRadius: 4), with: .color(color))
                ctx.fill(Path(roundedRect: CGRect(x: 85, y: y + 4, width: 86, height: 21), cornerRadius: 7), with: .color(color))
            }
        }
        .frame(width: size, height: size)
        .accessibilityHidden(true)
    }
}

/// แถบ 3 ท่อนใต้การ์ด
struct LiveBar: View {
    let tiers: Int
    var full: Color
    var empty: Color
    var now: Color

    var body: some View {
        HStack(spacing: 5) {
            ForEach(0 ..< 3, id: \.self) { i in
                Capsule().fill(i < tiers ? (i == tiers - 1 ? now : full) : empty).frame(height: 6)
            }
        }
        .accessibilityHidden(true)
    }
}

/// นับถอยหลัง ระบบเดินเลขเองแม้แอปปิด · ต้องกำหนดความกว้าง ไม่งั้นกินที่เต็มแถว
struct LiveTimer: View {
    let until: Date
    var width: CGFloat
    var body: some View {
        Text(timerInterval: min(Date(), until) ... until, countsDown: true)
            .monospacedDigit().multilineTextAlignment(.trailing).lineLimit(1).frame(width: width, alignment: .trailing)
    }
}

/// ปุ่มแคปซูล · เป็นลิงก์เปิดแอป ไม่ใช่คำสั่งที่ทำงานเบื้องหลัง
struct LiveButton: View {
    let label: String
    let url: URL
    var fill: Color
    var ink: Color
    var outlined = false

    var body: some View {
        Link(destination: url) {
            Text(label)
                .font(.system(size: 15, weight: .semibold))
                .foregroundStyle(ink)
                .lineLimit(1).minimumScaleFactor(0.8)
                .padding(.horizontal, 8)
                .frame(maxWidth: .infinity, minHeight: 44)
                .background(fill, in: Capsule())
                .overlay { if outlined { Capsule().strokeBorder(ink, lineWidth: 1.5) } }
        }
    }
}

/// การ์ดบนหน้าจอล็อก · สูงไม่เกิน 160 พอยต์ (เกินนี้ iOS ตัดทิ้ง)
struct LiveLockCard: View {
    let info: OrderLiveAttributes
    let state: OrderLive
    var stale = false

    static func background(_ s: OrderLive) -> Color { (s.unpaid || ["ready", "answer", "here"].contains(s.phase)) ? LiveColor.brand : .white }

    var body: some View {
        let w = LiveWords(info, state, stale: stale)
        let ink: Color = w.hot ? .white : LiveColor.ink
        let soft: Color = w.hot ? LiveColor.onBrand : LiveColor.muted
        VStack(spacing: 14) {
            HStack(spacing: 12) {
                pinto(w)
                VStack(alignment: .leading, spacing: 2) {
                    Text(w.title).font(.system(size: 18, weight: .bold)).foregroundStyle(ink).lineLimit(1).minimumScaleFactor(0.75)
                    Text(w.sub).font(.system(size: 14)).foregroundStyle(soft).lineLimit(1)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                if let until = w.until {
                    VStack(alignment: .trailing, spacing: 0) {
                        Text(w.cap).font(.system(size: 12)).foregroundStyle(soft)
                        LiveTimer(until: until, width: 72).font(.system(size: 26, weight: .bold)).foregroundStyle(ink)
                    }
                    .fixedSize()
                } else if !w.big.isEmpty {
                    VStack(alignment: .trailing, spacing: 0) {
                        Text(w.cap).font(.system(size: 12)).foregroundStyle(soft)
                        Text(w.big).font(.system(size: w.hot ? 32 : 26, weight: .bold)).monospacedDigit().foregroundStyle(ink)
                    }
                    .fixedSize()
                }
            }
            .accessibilityElement(children: .combine)
            if w.actions.isEmpty {
                VStack(spacing: 5) {
                    LiveBar(tiers: w.tiers, full: LiveColor.ink, empty: LiveColor.offLight, now: LiveColor.brand)
                    HStack(spacing: 5) {
                        ForEach(Array(LiveWords.steps(info.method).enumerated()), id: \.offset) { i, name in
                            Text(name)
                                .font(.system(size: 12, weight: i == w.tiers - 1 ? .semibold : .regular))
                                .foregroundStyle(i == w.tiers - 1 ? LiveColor.ink : LiveColor.muted)
                                .frame(maxWidth: .infinity, alignment: .leading)
                        }
                    }
                    .accessibilityHidden(true)
                }
            } else {
                HStack(spacing: 8) {
                    ForEach(Array(w.actions.enumerated()), id: \.offset) { i, a in
                        LiveButton(
                            label: label(a), url: a.url(info),
                            fill: w.hot ? (i == 0 ? .white : LiveColor.brand) : i == 0 ? (state.phase == "cancelled" ? LiveColor.bad : LiveColor.ink) : LiveColor.offLight,
                            ink: w.hot ? (i == 0 ? LiveColor.brandDeep : .white) : i == 0 ? .white : LiveColor.ink,
                            outlined: w.hot && i > 0
                        )
                    }
                }
            }
        }
        .padding(16)
    }

    private func label(_ a: LiveAction) -> String {
        switch (state.phase, a) {
        case ("payshop", .order): "เปิดหน้าจ่ายเงิน"
        case ("waiting", .chat): "แชทถามร้าน"
        case ("answer", .chat): "ดูและตอบ"
        case ("done", .order): "ให้คะแนนร้าน"
        case ("cancelled", .order): "ดูรายละเอียด"
        default: a.label
        }
    }

    private func pinto(_ w: LiveWords) -> LivePinto {
        if state.phase == "done" { return LivePinto(tiers: 3, frame: LiveColor.ok, full: LiveColor.ok, empty: LiveColor.ok, now: LiveColor.ok, size: 48) }
        if w.hot { return LivePinto(tiers: w.tiers, frame: .white, full: .white, empty: LiveColor.offBrand, now: .white, size: 48) }
        return LivePinto(tiers: w.tiers, frame: LiveColor.ink, full: LiveColor.ink, empty: LiveColor.offLight, now: state.phase == "cancelled" ? LiveColor.bad : LiveColor.brand, size: 48)
    }
}

/// ปิ่นโตบนเกาะ (พื้นดำ)
struct LiveIslandPinto: View {
    let words: LiveWords
    var size: CGFloat
    var body: some View {
        LivePinto(tiers: words.tiers, frame: .white, full: .white, empty: LiveColor.offDark, now: LiveColor.amber, size: size)
    }
}

/// คำสั้นข้างเกาะแบบย่อ
struct LiveIslandChip: View {
    let words: LiveWords
    var body: some View {
        Group {
            if let until = words.until { LiveTimer(until: until, width: 42) } else { Text(words.chip) }
        }
            .font(.system(size: 14, weight: .semibold)).monospacedDigit()
            .foregroundStyle(words.hot || words.near ? LiveColor.amber : .white)
            .lineLimit(1)
    }
}

/// ค่ามุมขวาของเกาะแบบขยาย
struct LiveIslandValue: View {
    let words: LiveWords
    var body: some View {
        if let until = words.until {
            VStack(alignment: .trailing, spacing: 0) {
                Text(words.cap).font(.system(size: 12)).foregroundStyle(LiveColor.mutedDark)
                LiveTimer(until: until, width: 68).font(.system(size: 24, weight: .bold)).foregroundStyle(LiveColor.amber)
            }
            .fixedSize()
            .accessibilityElement(children: .combine)
        } else if !words.big.isEmpty {
            VStack(alignment: .trailing, spacing: 0) {
                Text(words.cap).font(.system(size: 12)).foregroundStyle(LiveColor.mutedDark)
                Text(words.big).font(.system(size: 24, weight: .bold)).monospacedDigit().foregroundStyle(LiveColor.amber)
            }
            .fixedSize()
            .accessibilityElement(children: .combine)
        }
    }
}

/// แถวล่างของเกาะแบบขยาย: ชื่อขั้น แล้วเป็นปุ่มหรือแถบ 3 ท่อน
struct LiveIslandBottom: View {
    let info: OrderLiveAttributes
    let words: LiveWords
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                Text(words.title).font(.system(size: 17, weight: .bold)).foregroundStyle(.white).layoutPriority(1)
                Text(words.sub).font(.system(size: 14)).foregroundStyle(LiveColor.mutedDark)
            }
            .lineLimit(1)
            .accessibilityElement(children: .combine)
            if words.actions.isEmpty {
                LiveBar(tiers: words.tiers, full: .white, empty: LiveColor.offDark, now: LiveColor.amber)
            } else {
                HStack(spacing: 8) {
                    ForEach(Array(words.actions.enumerated()), id: \.offset) { i, a in
                        LiveButton(label: a.label, url: a.url(info), fill: i == 0 ? LiveColor.brand : LiveColor.button, ink: .white)
                    }
                }
            }
        }
    }
}
