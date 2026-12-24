import SwiftUI

// ชิ้นส่วนหน้าเข้าสู่ระบบชุดใหม่ (แบบใน docs/design/login) · ชื่อตรงกับเว็บ AuthKit.tsx และ Android AuthKit.kt
// ไฟล์นี้เหมือนกันทั้งแอปลูกค้าและร้านค้า ต่างแค่บรรทัด authShop · แก้ที่หนึ่งต้องแก้อีกที่
// แต่ละหน้าเขียนแค่: AuthStage ครอบ → AuthHead → ช่องกรอก → ปุ่ม AuthButton แล้วต่อ API

private let authShop = false

private enum Ink {
    static let ground = Color(hex: authShop ? 0x7C2D12 : 0xC2410C)
    static let disc = Color(hex: authShop ? 0x6A240D : 0xB13A0A)
    static let sub = Color(hex: authShop ? 0xF3DDD3 : 0xFFE9DC)
}

private func noto(_ size: CGFloat, _ weight: Font.Weight = .regular, _ style: Font.TextStyle = .body) -> Font {
    .custom(Theme.fontName, size: size, relativeTo: style).weight(weight)
}

// MARK: - ท่าของปิ่นโต

/// open = ยกฝาตอนเปิดแอป · idle = ไอร้อนลอย · busy = เติมทีละชั้น · error = ส่ายแล้วชั้นบนเอียง · done = ชั้นหล่นครบ · wait = กะพริบรอ · still = นิ่ง
enum PintoMood { case open, idle, busy, error, done, wait, still }

/// ตำแหน่งของแต่ละชิ้น ณ วินาทีที่ t (หน่วยของแบบ สูง 302) · ชั้นเรียงบน กลาง ล่าง
struct PintoPose {
    var frameY: CGFloat = 0
    var tierY: [CGFloat] = [0, 0, 0]
    var tierAlpha: [Double] = [1, 1, 1]
    var frameAlpha: Double = 1
    var tilt = false
    var squash = CGSize(width: 1, height: 1)
    var shake: CGFloat = 0
    var spin: Double = 0
    var badge: CGFloat = 1
    /// ไอร้อน 3 เส้น: ระยะเส้นประ (nil = เส้นเต็ม) เลื่อนลง และความเข้ม
    var steam: [(phase: CGFloat?, y: CGFloat, alpha: Double)] = Array(repeating: (nil, 0, 0), count: 3)

    init(_ mood: PintoMood, _ t: Double) {
        switch mood {
        case .still: steam = Array(repeating: (nil, 0, 0.4), count: 3)
        case .open:
            frameY = Self.lift(t, 0.2, 0.55, -118)
            tierY = [Self.lift(t, 0.3, 0.6, -52), Self.lift(t, 0.35, 0.62, -26), 0]
            if t < 0.36 {
                let k = Self.span(t, 0.12, 0.22) - Self.span(t, 0.22, 0.36)
                squash = CGSize(width: 1 + 0.04 * k, height: 1 - 0.06 * k)
            } else {
                let k = Self.span(t, 0.98, 1.06) - Self.back(Self.span(t, 1.06, 1.3))
                squash = CGSize(width: 1 + 0.05 * k, height: 1 - 0.08 * k)
            }
            badge = max(0, t < 0.7 ? 1 - Self.out(Self.span(t, 0.18, 0.34)) : Self.back(Self.span(t, 1.06, 1.36)))
            let s = Self.out(Self.span(t, 1.05, 1.6))
            steam = Array(repeating: (nil, 60 * (1 - s), 0.45 * s), count: 3)
        case .idle:
            tierY = (0..<3).map { i in
                let p = Self.loop(t - Double(i) * 0.18, 3.6)
                return p < 0.7 ? -6 * sin(p / 0.7 * .pi) * sin(p / 0.7 * .pi) : 0
            }
            steam = Self.puff(t)
        case .busy, .wait:
            let period = mood == .busy ? 1.5 : 1.8
            tierAlpha = (0..<3).map { i in
                let p = Self.loop(t - Double(2 - i) * 0.22, period)
                return 0.28 + 0.72 * (Self.smooth(Self.span(p, 0, 0.35)) - Self.smooth(Self.span(p, 0.65, 1)))
            }
        case .error:
            tilt = true
            let p = Self.span(t, 0.1, 0.65)
            shake = 14 * sin(p * 3 * .pi) * (1 - p) * -1
            spin = -3 * sin(p * 3 * .pi) * (1 - p)
        case .done:
            let fall = [0.38, 0.24, 0.1].map { Self.span(t, $0, $0 + 0.55) }
            tierY = fall.map { -240 * (1 - Self.back($0)) }
            tierAlpha = fall.map { min(1, $0 * 2) }
            let f = Self.span(t, 0.75, 1.25)
            frameY = -240 * (1 - Self.back(f))
            frameAlpha = min(1, f * 2)
            badge = max(0, Self.back(Self.span(t, 1.15, 1.6)))
            steam = t > 1.3 ? Self.puff(t - 1.3) : steam
        }
    }

    static func span(_ t: Double, _ a: Double, _ b: Double) -> Double { min(1, max(0, (t - a) / (b - a))) }
    static func out(_ x: Double) -> Double { 1 - pow(1 - x, 3) }
    static func smooth(_ x: Double) -> Double { x * x * (3 - 2 * x) }
    /// เลยเป้านิดหนึ่งแล้วกลับ
    static func back(_ x: Double) -> Double { let u = x - 1; return 1 + 2.4 * u * u * u + 1.4 * u * u }
    private static func loop(_ t: Double, _ period: Double) -> Double { t < 0 ? 0 : t.truncatingRemainder(dividingBy: period) / period }
    /// ยกขึ้น ค้าง แล้วตกลงมาปิดที่ 0.8–1.0
    private static func lift(_ t: Double, _ a: Double, _ b: Double, _ y: Double) -> CGFloat { let d = span(t, 0.8, 1); return y * (out(span(t, a, b)) - d * d) }
    private static func puff(_ t: Double) -> [(phase: CGFloat?, y: CGFloat, alpha: Double)] {
        (0..<3).map { i in
            let s = t - Double(i) * 1.1
            guard s >= 0 else { return (62, 0, 0) }
            let p = loop(s, 3.4)
            return (62 - 184 * p, 0, p < 0.3 ? p / 0.3 * 0.5 : 0.5 * (1 - (p - 0.3) / 0.7))
        }
    }
}

/// ปิ่นโตโลโก้ที่ขยับได้ · ร้านค้ามีป้ายรูปร้าน
struct PintoMark: View {
    var mood: PintoMood = .idle
    let height: CGFloat
    @State private var start = Date()
    @Environment(\.accessibilityReduceMotion) private var still

    var body: some View {
        TimelineView(.animation(minimumInterval: mood == .open || mood == .done ? nil : 1 / 30, paused: still || mood == .still)) { line in
            Canvas { ctx, _ in
                draw(&ctx, still ? rest : PintoPose(mood, line.date.timeIntervalSince(start)))
            }
        }
        // ไอร้อนและฝาที่ยกขึ้นอยู่นอกกรอบ: วาดบนพื้นที่ใหญ่กว่า แต่กินที่เท่าตัวปิ่นโต
        .frame(width: height * 236 / 302 + 80, height: height * 1.5 + 20)
        .padding(EdgeInsets(top: -height * 0.5, leading: -40, bottom: -20, trailing: -40))
        .onChange(of: mood) { start = Date() }
        .accessibilityHidden(true)
    }

    /// ลดการเคลื่อนไหว: ภาพนิ่งของท่านั้น
    private var rest: PintoPose { mood == .error ? PintoPose(.error, 9) : PintoPose(.still, 0) }

    private func draw(_ ctx: inout GraphicsContext, _ p: PintoPose) {
        let k = height / 302
        ctx.translateBy(x: 40, y: height * 0.5)
        ctx.scaleBy(x: k, y: k)
        ctx.translateBy(x: -138, y: -119)
        let white = GraphicsContext.Shading.color(.white)
        for (i, x) in [206.0, 256, 306].enumerated() where p.steam[i].alpha > 0 {
            var c = ctx
            c.opacity = p.steam[i].alpha
            c.translateBy(x: 0, y: p.steam[i].y)
            let s = p.steam[i].phase.map { StrokeStyle(lineWidth: 11, lineCap: .round, dash: [62, 120], dashPhase: $0) } ?? StrokeStyle(lineWidth: 11, lineCap: .round)
            c.stroke(PintoShape.steam(x), with: white, style: s)
        }
        // ยุบและส่ายรอบจุดก้นปิ่นโต
        ctx.translateBy(x: 256 + p.shake, y: 410)
        ctx.rotate(by: .degrees(p.spin))
        ctx.scaleBy(x: p.squash.width, y: p.squash.height)
        ctx.translateBy(x: -256, y: -410)
        for (i, y) in PintoShape.tiers.enumerated() {
            var c = ctx
            c.opacity = p.tierAlpha[i]
            c.translateBy(x: 0, y: p.tierY[i])
            if i == 0 && p.tilt {
                c.translateBy(x: 260, y: 251)
                c.rotate(by: .degrees(5))
                c.translateBy(x: -256, y: -253)
            }
            c.fill(PintoShape.tier(y), with: white)
        }
        var f = ctx
        f.opacity = p.frameAlpha
        f.translateBy(x: 0, y: p.frameY)
        f.stroke(PintoShape.handle, with: white, lineWidth: 22)
        f.stroke(PintoShape.frame, with: white, style: StrokeStyle(lineWidth: 22, lineCap: .round))
        if authShop && p.badge > 0 {
            var b = ctx
            b.translateBy(x: 342, y: 392)
            b.scaleBy(x: p.badge, y: p.badge)
            b.fill(Path(ellipseIn: CGRect(x: -54, y: -54, width: 108, height: 108)), with: .color(Ink.disc))
            b.fill(Path(ellipseIn: CGRect(x: -43, y: -43, width: 86, height: 86)), with: white)
            b.translateBy(x: -26, y: -26)
            b.scaleBy(x: 2.17, y: 2.17)
            b.stroke(PintoShape.store, with: .color(Ink.ground), style: StrokeStyle(lineWidth: 2.2, lineCap: .round, lineJoin: .round))
        }
    }
}

/// เส้นของโลโก้ · viewBox 138 119 236 302 (ตัวเดียวกับ Pinto ใน PhoneKit)
private enum PintoShape {
    static let tiers: [CGFloat] = [226, 291, 356]
    static func tier(_ y: CGFloat) -> Path { Path(roundedRect: CGRect(x: 172, y: y, width: 168, height: 54), cornerRadius: 12) }
    static let handle = Path { p in
        p.move(to: CGPoint(x: 220, y: 200))
        p.addLine(to: CGPoint(x: 220, y: 166))
        p.addArc(center: CGPoint(x: 256, y: 166), radius: 36, startAngle: .degrees(180), endAngle: .degrees(0), clockwise: false)
        p.addLine(to: CGPoint(x: 292, y: 200))
    }
    static let frame = Path { p in
        p.move(to: CGPoint(x: 149, y: 399))
        p.addLine(to: CGPoint(x: 149, y: 215))
        p.addQuadCurve(to: CGPoint(x: 166, y: 198), control: CGPoint(x: 149, y: 198))
        p.addLine(to: CGPoint(x: 346, y: 198))
        p.addQuadCurve(to: CGPoint(x: 363, y: 215), control: CGPoint(x: 363, y: 198))
        p.addLine(to: CGPoint(x: 363, y: 399))
    }
    static func steam(_ x: CGFloat) -> Path {
        Path { p in
            p.move(to: CGPoint(x: x, y: 104))
            p.addCurve(to: CGPoint(x: x, y: 58), control1: CGPoint(x: x - 15, y: 87), control2: CGPoint(x: x + 13, y: 77))
            p.addCurve(to: CGPoint(x: x + 2, y: 12), control1: CGPoint(x: x - 13, y: 39), control2: CGPoint(x: x + 15, y: 29))
        }
    }
    /// รูปร้านในกรอบ 24
    static let store = Path { p in
        p.move(to: CGPoint(x: 4, y: 9.5))
        for q in [CGPoint(x: 5.5, y: 4), CGPoint(x: 18.5, y: 4), CGPoint(x: 20, y: 9.5)] { p.addLine(to: q) }
        for x in [4.0, 9.3, 14.7] {
            p.move(to: CGPoint(x: x, y: 9.5))
            p.addQuadCurve(to: CGPoint(x: x + 5.3, y: 9.5), control: CGPoint(x: x + 2.65, y: 14.9))
        }
        p.move(to: CGPoint(x: 5.5, y: 12))
        for q in [CGPoint(x: 5.5, y: 20), CGPoint(x: 18.5, y: 20), CGPoint(x: 18.5, y: 12)] { p.addLine(to: q) }
        p.move(to: CGPoint(x: 10, y: 20))
        for q in [CGPoint(x: 10, y: 15.5), CGPoint(x: 14, y: 15.5), CGPoint(x: 14, y: 20)] { p.addLine(to: q) }
    }
}

// MARK: - ปิ่นโตบอกขั้นตอน

/// ชื่อขั้น ล่าง → บน และขั้นที่กำลังทำ (1–3)
struct AuthSteps {
    let names: [String]
    let now: Int
}

/// ปิ่นโตใหญ่ที่เขียนชื่อขั้นบนแต่ละชั้น (จอกว้าง)
struct PintoSteps: View {
    let steps: AuthSteps
    let height: CGFloat
    @State private var landed = false
    @Environment(\.accessibilityReduceMotion) private var still

    var body: some View {
        let k = height / 302
        ZStack(alignment: .topLeading) {
            Canvas { ctx, _ in
                ctx.scaleBy(x: k, y: k)
                ctx.translateBy(x: -138, y: -119)
                ctx.stroke(PintoShape.handle, with: .color(.white), lineWidth: 22)
                ctx.stroke(PintoShape.frame, with: .color(.white), style: StrokeStyle(lineWidth: 22, lineCap: .round))
            }
            ForEach(Array(steps.names.enumerated()), id: \.offset) { i, name in
                let on = i < steps.now, now = i + 1 == steps.now
                Text(name)
                    .font(noto(16 * k, .semibold)).lineLimit(1).minimumScaleFactor(0.6)
                    .foregroundStyle(on ? Ink.ground : Color(hex: 0xFFE3D4))
                    .frame(width: 168 * k, height: 54 * k)
                    .background { if on { RoundedRectangle(cornerRadius: 12 * k).fill(.white) } }
                    .overlay { if !on { RoundedRectangle(cornerRadius: 12 * k).strokeBorder(Color(hex: 0xFFC9AE), style: StrokeStyle(lineWidth: 2, dash: [6, 5])) } }
                    .offset(x: 34 * k, y: (PintoShape.tiers[2 - i] - 119) * k + (now && !landed ? -150 : 0))
                    .opacity(now && !landed ? 0 : 1)
            }
        }
        .frame(width: 236 * k, height: height)
        .dropIn($landed, still, id: steps.now)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("ขั้นที่ \(steps.now) จาก 3")
    }
}

/// ปิ่นโตเล็กมุมขวาบน บอกว่าอยู่ขั้นไหน (มือถือ)
struct PintoMini: View {
    let now: Int
    @State private var landed = false
    @Environment(\.accessibilityReduceMotion) private var still

    var body: some View {
        let k: CGFloat = 66 / 302
        ZStack(alignment: .topLeading) {
            ForEach(1...3, id: \.self) { n in
                let y = (PintoShape.tiers[3 - n] - 119) * k
                if n <= now {
                    RoundedRectangle(cornerRadius: 12 * k).fill(Theme.brand)
                        .frame(width: 168 * k, height: 54 * k)
                        .offset(x: 34 * k, y: y + (n == now && !landed ? -40 : 0))
                        .opacity(n == now && !landed ? 0 : 1)
                } else {
                    RoundedRectangle(cornerRadius: 9 * k).strokeBorder(Theme.muted.opacity(0.35), lineWidth: 1.7)
                        .frame(width: 164 * k, height: 50 * k).offset(x: 36 * k, y: y + 2 * k)
                }
            }
            Canvas { ctx, _ in
                ctx.scaleBy(x: k, y: k)
                ctx.translateBy(x: -138, y: -119)
                let ink = authShop ? Ink.ground : Theme.ink
                ctx.stroke(PintoShape.handle, with: .color(ink), lineWidth: 22)
                ctx.stroke(PintoShape.frame, with: .color(ink), style: StrokeStyle(lineWidth: 22, lineCap: .round))
            }
        }
        .frame(width: 236 * k, height: 66)
        .dropIn($landed, still, id: now)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("ขั้นที่ \(now) จาก 3")
    }
}

private extension View {
    /// ชั้นของขั้นปัจจุบันหล่นลงที่หลังหน้าขึ้น 0.35 วินาที
    func dropIn(_ landed: Binding<Bool>, _ still: Bool, id: Int) -> some View {
        task(id: id) {
            if still { landed.wrappedValue = true; return }
            landed.wrappedValue = false
            withAnimation(.spring(duration: 0.6, bounce: 0.3).delay(0.35)) { landed.wrappedValue = true }
        }
    }
}

// MARK: - โครงหน้า

private struct AuthWideKey: EnvironmentKey { static let defaultValue = false }
extension EnvironmentValues {
    /// หน้าต่างกว้าง 700 ขึ้นไป (AuthStage ตั้งให้)
    var authWide: Bool {
        get { self[AuthWideKey.self] }
        set { self[AuthWideKey.self] = newValue }
    }
}

/// โครงหน้า · มือถือ: hero = พื้นสีกับปิ่นโตบน แผ่นขาวล่าง · ไม่ใส่ hero = หน้าขาวล้วน (หน้าฟอร์ม)
/// จอกว้าง: พื้นสีกับปิ่นโตอยู่ด้านซ้ายเสมอ (แนวตั้งอยู่ด้านบน) · steps = เขียนชื่อขั้นบนปิ่นโต · roomy = ฟอร์มกว้าง 580
/// mood .open เล่น 1.6 วินาทีแล้วเป็น .idle เอง แตะจอ = ข้าม
struct AuthStage<Content: View>: View {
    var hero = false
    var mood: PintoMood = .idle
    var title: String? = nil
    var sub: String? = nil
    var steps: AuthSteps? = nil
    var roomy = false
    @ViewBuilder let content: () -> Content

    @State private var opened = false
    @State private var home = false
    @State private var discOn = false
    @Environment(\.accessibilityReduceMotion) private var still

    private var playing: Bool { mood == .open && !opened && !still }

    var body: some View {
        GeometryReader { g in
            let wide = g.size.width >= 700, land = wide && g.size.width > g.size.height
            let away = playing && !home
            Group {
                if land {
                    HStack(spacing: 0) {
                        stage(wide, land, away ? CGSize(width: g.size.width * 0.29, height: 0) : .zero).frame(width: g.size.width * 0.42)
                        sheet(wide, land).offset(x: away ? g.size.width * 0.58 : 0)
                    }
                } else if wide || hero {
                    VStack(spacing: 0) {
                        stage(wide, land, away ? CGSize(width: 0, height: g.size.height * (wide ? 0.3 : 0.18)) : .zero)
                            .frame(height: wide ? 440 : nil)
                        sheet(wide, land).layoutPriority(wide ? 0 : 1).offset(y: away ? g.size.height * 0.7 : 0)
                    }
                    .background(Ink.ground.ignoresSafeArea())
                } else {
                    ScrollView { column(wide).frame(minHeight: g.size.height - 24, alignment: .top) }
                        .scrollBounceBehavior(.basedOnSize)
                }
            }
            .environment(\.authWide, wide)
        }
        .background((hero ? Ink.ground : Theme.surface).ignoresSafeArea())
        .contentShape(Rectangle())
        .simultaneousGesture(TapGesture().onEnded { if playing { opened = true } })
        .task {
            guard mood == .open, !still else { return }
            withAnimation(.easeOut(duration: 0.6).delay(0.35)) { discOn = true }
            withAnimation(.timingCurve(0.2, 0.7, 0.2, 1, duration: 0.45).delay(0.95)) { home = true }
            try? await Task.sleep(for: .seconds(1.65))
            opened = true
        }
    }

    /// จอเตี้ยหรือตัวหนังสือใหญ่: ปิ่นโตเล็กลงก่อน
    private func stage(_ wide: Bool, _ land: Bool, _ shift: CGSize) -> some View {
        let h: CGFloat = wide ? (land || title == nil ? 320 : 230) : authShop ? 176 : 240
        return ViewThatFits(in: .vertical) {
            mark(h, wide, land, shift)
            mark(h * 0.7, wide, land, shift)
            mark(h * 0.45, wide, land, shift)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Ink.ground.ignoresSafeArea())
    }

    private func mark(_ h: CGFloat, _ wide: Bool, _ land: Bool, _ shift: CGSize) -> some View {
        let d = wide ? h + 90 : authShop ? h * 1.48 : h * 1.42
        return VStack(spacing: land ? 60 : wide ? 34 : 48) {
            ZStack {
                Circle().fill(Ink.disc).frame(width: d, height: d)
                    .scaleEffect(playing && !discOn ? 0.2 : 1).opacity(playing && !discOn ? 0 : 1)
                if let steps, wide { PintoSteps(steps: steps, height: h) } else { PintoMark(mood: mood == .open && !playing ? .idle : mood, height: h) }
            }
            .frame(height: h)
            .offset(shift)
            if let title {
                VStack(spacing: 2) {
                    Text(title).font(noto(authShop ? 32 : 40, .bold, .largeTitle)).foregroundStyle(.white).accessibilityAddTraits(.isHeader)
                    if let sub { Text(sub).font(noto(17)).foregroundStyle(Ink.sub) }
                }
                .multilineTextAlignment(.center)
                .opacity(playing && !home ? 0 : 1)
            }
        }
        .padding(.horizontal, 20).padding(.vertical, 12)
    }

    private func sheet(_ wide: Bool, _ land: Bool) -> some View {
        let r: CGFloat = wide ? 40 : 30
        return Group {
            if wide {
                // แป้นพิมพ์ขึ้นหรือตัวหนังสือใหญ่: เลื่อนได้
                ViewThatFits(in: .vertical) {
                    column(wide)
                    ScrollView { column(wide) }
                }
                .frame(maxHeight: .infinity, alignment: land ? .center : .top)
            } else {
                column(wide).fixedSize(horizontal: false, vertical: true)
            }
        }
        .frame(maxWidth: .infinity)
        .background {
            UnevenRoundedRectangle(topLeadingRadius: r, bottomLeadingRadius: land ? r : 0, topTrailingRadius: land ? 0 : r, style: .continuous)
                .fill(Theme.surface).ignoresSafeArea(edges: land ? [.vertical, .trailing] : [.bottom, .horizontal])
        }
        .background { if land { Ink.ground.ignoresSafeArea() } }
    }

    private func column(_ wide: Bool) -> some View {
        VStack(alignment: .leading, spacing: hero && !wide ? 12 : 20) { content() }
            .frame(maxWidth: wide ? (roomy ? 580 : 440) : .infinity)
            .padding(.horizontal, 20).padding(.top, wide ? 48 : hero ? 28 : 8).padding(.bottom, wide ? 48 : 16)
            .frame(maxWidth: .infinity)
    }
}

/// หัวหน้าฟอร์ม: ปุ่มกลับ ชื่อหน้า คำอธิบาย และปิ่นโตเล็ก (จอกว้างไม่แสดง เพราะมีปิ่นโตใหญ่แล้ว)
struct AuthHead: View {
    let title: String
    var sub: String? = nil
    var step: Int? = nil
    var onBack: (() -> Void)? = nil
    @Environment(\.authWide) private var wide

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            VStack(alignment: .leading, spacing: 4) {
                if let onBack {
                    Button(action: onBack) {
                        Image(systemName: "chevron.left").font(.system(size: 20, weight: .medium)).frame(width: 44, height: 44).contentShape(Rectangle())
                    }
                    .foregroundStyle(Theme.ink).padding(.leading, -14).accessibilityLabel("กลับ")
                }
                Text(title).font(noto(wide ? 34 : 28, .bold, .title)).foregroundStyle(Theme.ink).accessibilityAddTraits(.isHeader)
                if let sub { Text(sub).font(noto(15, .regular, .callout)).foregroundStyle(Theme.muted) }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            if let step, !wide { PintoMini(now: step).padding(.top, 6) }
        }
    }
}

/// กลุ่มปุ่มท้ายฟอร์ม: มือถืออยู่ล่างจอ จอกว้างต่อจากฟอร์ม
struct AuthFoot<Content: View>: View {
    @ViewBuilder let content: () -> Content
    @Environment(\.authWide) private var wide
    var body: some View {
        if !wide { Spacer(minLength: 0) }
        VStack(spacing: 6) { content() }.padding(.top, wide ? 8 : 0)
    }
}

// MARK: - ปุ่มและช่องกรอก

/// main = ปุ่มหลัก (ลูกค้าดำแคปซูล ร้านค้าส้ม) · line = ขาวมีขอบ · text = ตัวหนังสือล้วน
struct AuthButton: ButtonStyle {
    enum Kind { case main, line, text }
    var kind: Kind = .main
    var busy = false
    @Environment(\.isEnabled) private var enabled
    @Environment(\.accessibilityReduceMotion) private var still

    func makeBody(configuration: Configuration) -> some View {
        let shape = RoundedRectangle(cornerRadius: authShop ? 16 : 27, style: .continuous)
        let off = !enabled && !busy
        return HStack(spacing: 10) {
            if busy { ProgressView().tint(text(off)) }
            configuration.label
        }
        .font(noto(kind == .text ? 15 : 17, .semibold, .headline))
        .foregroundStyle(text(off))
        .padding(.horizontal, 16)
        .frame(maxWidth: .infinity, minHeight: kind == .text ? 48 : 54)
        .background { if kind != .text { shape.fill(kind == .line ? Theme.surface : off ? Theme.fill : authShop ? Theme.brand : Theme.ink) } }
        .overlay { if kind == .line { shape.strokeBorder(Theme.line) } }
        .contentShape(shape)
        .scaleEffect(configuration.isPressed && !still ? 0.97 : 1)
        .animation(.easeOut(duration: 0.12), value: configuration.isPressed)
    }

    private func text(_ off: Bool) -> Color {
        if off { return Theme.muted }
        return kind != .main ? Theme.ink : authShop ? .white : Theme.onInk
    }
}

/// ช่องกรอกพร้อมป้ายชื่อ คำใต้ช่อง และข้อความผิดพลาด
struct AuthField: View {
    let label: String
    @Binding var text: String
    var hint = ""
    var note: String? = nil
    var error: String? = nil
    var optional = false
    var secret = false
    @FocusState private var focused: Bool
    @State private var seen = false

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            (Text(label).fontWeight(.semibold) + Text(optional ? " ไม่บังคับ" : "").foregroundStyle(Theme.muted))
                .font(noto(15, .regular, .callout)).foregroundStyle(Theme.ink).accessibilityHidden(true)
            HStack(spacing: 0) {
                Group {
                    if secret && !seen { SecureField(hint, text: $text) } else { TextField(hint, text: $text) }
                }
                .focused($focused).accessibilityLabel(optional ? "\(label) ไม่บังคับ" : label).accessibilityHint(error ?? note ?? "")
                if secret {
                    Button { seen.toggle() } label: {
                        Image(systemName: seen ? "eye.slash" : "eye").frame(width: 44, height: 44).contentShape(Rectangle())
                    }
                    .foregroundStyle(seen ? Theme.brand : Theme.muted).padding(.trailing, -10)
                    .accessibilityLabel(seen ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน")
                }
            }
            .font(noto(17)).foregroundStyle(Theme.ink)
            .padding(.horizontal, 16).frame(minHeight: 56)
            .background(Theme.surface, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            .overlay {
                RoundedRectangle(cornerRadius: 16, style: .continuous)
                    .strokeBorder(focused ? Theme.brand : error != nil ? Theme.bad : Theme.muted.opacity(0.4), lineWidth: focused ? 2 : 1)
            }
            .contentShape(Rectangle())
            .onTapGesture { focused = true }
            if let below = error ?? note { Text(below).font(noto(13, .regular, .footnote)).foregroundStyle(error != nil ? Theme.bad : Theme.muted) }
        }
    }
}

/// กติการหัสผ่าน ติ๊กให้ทันทีที่ครบ (เซิร์ฟเวอร์ตรวจซ้ำด้วย shared/email-auth.ts)
struct PasswordRules: View {
    let text: String
    static func long(_ s: String) -> Bool { s.count >= 8 }
    static func mixed(_ s: String) -> Bool {
        s.range(of: "[A-Za-z\u{0E00}-\u{0E7F}]", options: .regularExpression) != nil && s.range(of: "[0-9]", options: .regularExpression) != nil
    }

    var body: some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: 8) { chips }
            VStack(alignment: .leading, spacing: 8) { chips }
        }
    }

    @ViewBuilder private var chips: some View {
        chip("8 ตัวขึ้นไป", Self.long(text))
        chip("มีตัวอักษรและตัวเลข", Self.mixed(text))
    }

    private func chip(_ t: String, _ ok: Bool) -> some View {
        HStack(spacing: 6) {
            Image(systemName: "checkmark").font(.system(size: 11, weight: .bold))
            Text(t).font(noto(13, .medium, .footnote))
        }
        .foregroundStyle(ok ? Theme.ok : Theme.muted)
        .padding(.leading, 10).padding(.trailing, 12).padding(.vertical, 7)
        .background(ok ? Theme.okBg : Theme.fill, in: Capsule())
        .animation(.easeOut(duration: 0.2), value: ok)
        .accessibilityElement(children: .ignore).accessibilityLabel("\(t) \(ok ? "ครบแล้ว" : "ยังไม่ครบ")")
    }
}

/// ช่องรหัส 6 ตัว: ตัวเลข = รหัสยืนยันจากอีเมล · letters = รหัสเชิญ · เป็นช่องพิมพ์จริงช่องเดียว วางรหัสและเติมจากอีเมลได้
struct CodeBoxes: View {
    let label: String
    @Binding var code: String
    var letters = false
    @FocusState private var focused: Bool

    static func clean(_ s: String, letters: Bool) -> String {
        String(s.uppercased().unicodeScalars.filter { ("0"..."9").contains($0) || (letters && ("A"..."Z").contains($0)) }.map(Character.init).prefix(6))
    }

    var body: some View {
        let chars = Array(code)
        ZStack {
            HStack(spacing: 9) {
                ForEach(0..<6, id: \.self) { i in
                    let on = i < chars.count, next = focused && i == chars.count
                    Text(on ? String(chars[i]) : " ")
                        .font(noto(28, .bold, .title)).minimumScaleFactor(0.5).foregroundStyle(Theme.ink)
                        .frame(maxWidth: .infinity, minHeight: 64)
                        .background(on ? Theme.surface : Theme.fill.opacity(0.4), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                        .overlay {
                            RoundedRectangle(cornerRadius: 16, style: .continuous)
                                .strokeBorder(next ? Theme.brand : on ? Theme.ink : Theme.muted.opacity(0.4), lineWidth: on || next ? 2 : 1)
                        }
                }
            }
            .accessibilityHidden(true)
            TextField("", text: Binding(get: { code }, set: { code = Self.clean($0, letters: letters) }))
                .focused($focused)
                .keyboardType(letters ? .asciiCapable : .numberPad)
                .textContentType(letters ? nil : .oneTimeCode)
                .textInputAutocapitalization(.characters).autocorrectionDisabled()
                .foregroundStyle(.clear).tint(.clear)
                .frame(maxWidth: .infinity, minHeight: 64)
                .contentShape(Rectangle())
                .accessibilityLabel(label)
        }
    }
}

// MARK: - ตัวเลือกและกล่องข้อความ

struct AuthChoice<ID: Hashable>: Identifiable {
    let id: ID
    /// ชื่อ SF Symbol
    let icon: String
    let label: String
}

/// ตัวเลือกแบบการ์ดแถวเดียว (เข้าในฐานะอะไร · วิธีรับอาหาร) เลือกได้หลายอันเมื่อ picked มีหลายค่า
struct ChoiceTiles<ID: Hashable>: View {
    let items: [AuthChoice<ID>]
    let picked: Set<ID>
    let onPick: (ID) -> Void
    @Environment(\.authWide) private var wide

    var body: some View {
        HStack(spacing: 10) {
            ForEach(items) { c in
                let on = picked.contains(c.id)
                Button { onPick(c.id) } label: {
                    VStack(spacing: 6) {
                        Image(systemName: c.icon).font(.system(size: 22))
                        Text(c.label).font(noto(14, .semibold, .subheadline)).multilineTextAlignment(.center).minimumScaleFactor(0.8)
                    }
                    .foregroundStyle(on ? Theme.brandDark : Theme.ink)
                    .padding(.horizontal, 4).padding(.vertical, 6)
                    .frame(maxWidth: .infinity, minHeight: wide ? 100 : 88)
                    .background(on ? Theme.brandTint : Theme.surface, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
                    .overlay { RoundedRectangle(cornerRadius: 20, style: .continuous).strokeBorder(on ? Theme.brand : Theme.line, lineWidth: on ? 2 : 1) }
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(on ? .isSelected : [])
            }
        }
        .sensoryFeedback(.selection, trigger: picked)
    }
}

/// กล่องบอกข้อมูล
struct AuthNote: View {
    var icon: String? = nil
    let text: String
    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            if let icon { Image(systemName: icon).font(.system(size: 18)).foregroundStyle(Theme.brandDark) }
            Text(text).font(noto(14, .regular, .subheadline)).foregroundStyle(Theme.muted).frame(maxWidth: .infinity, alignment: .leading)
        }
        .padding(.horizontal, 16).padding(.vertical, 14)
        .background(Theme.bgSoft, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
    }
}

/// กล่องแจ้งว่าไม่สำเร็จ (VoiceOver อ่านทันที)
struct AuthAlert: View {
    let text: String
    var body: some View {
        Text(text).font(noto(15, .regular, .callout)).foregroundStyle(Theme.bad).multilineTextAlignment(.center)
            .padding(.horizontal, 16).padding(.vertical, 13).frame(maxWidth: .infinity)
            .background(Theme.badBg, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            .onAppear { AccessibilityNotification.Announcement(text).post() }
    }
}

// MARK: - ดูในหน้าต่าง Preview ของ Xcode

#Preview("เปิดแอป") {
    AuthStage(hero: true, mood: .open, title: "กินแถวนี้", sub: "ข้าวหลังมอ สั่งก่อน ไปถึงได้เลย") {
        Button("เข้าด้วย Google") {}.buttonStyle(AuthButton())
        Button("ใช้อีเมล") {}.buttonStyle(AuthButton(kind: .line))
        Button("ดูร้านก่อน") {}.buttonStyle(AuthButton(kind: .text))
    }
}

#Preview("ฟอร์ม") {
    @Previewable @State var pass = "khao1234"
    @Previewable @State var code = "4829"
    AuthStage(steps: AuthSteps(names: ["กรอกอีเมล", "ใส่รหัส", "ตกลงกัน"], now: 2)) {
        AuthHead(title: "ใส่รหัส 6 หลัก", sub: "ส่งไปที่อีเมลแล้ว", step: 2) {}
        CodeBoxes(label: "รหัส 6 หลักจากอีเมล", code: $code)
        AuthField(label: "รหัสผ่านใหม่", text: $pass, secret: true)
        PasswordRules(text: pass)
        AuthNote(icon: "envelope", text: "ดูในกล่องจดหมายขยะด้วย")
        AuthFoot { Button("ยืนยัน") {}.buttonStyle(AuthButton()) }
    }
}
