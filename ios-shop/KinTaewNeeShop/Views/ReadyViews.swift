import AVFoundation
import Combine
import SwiftUI

// พร้อมรับออเดอร์ไหม + ซ้อมรับออเดอร์ (เว็บ: src/features/shop/pages/ReadyPage.tsx PracticePage.tsx)

/// เรื่องที่ทำให้ออเดอร์เข้าแล้วไม่รู้ · แอปนี้ยังเตือนตอนปิดแอปไม่ได้ จอดับ = ไม่ได้ยิน จึงนับเรื่องจอด้วย (เว็บไม่นับ)
@MainActor
enum ReadyCheck {
    enum Problem: String { case sound, volume, screen, net }
    static let quiet: Float = 0.1
    private static let known = "ktn.shop.ready.known"

    /// ระดับเสียงของเครื่อง 0–1 (อ่านได้ถูกเมื่อเปิดช่องเสียงของแอปแล้ว · ไม่ตัดเพลงที่เปิดอยู่)
    static func volume() -> Float {
        let s = AVAudioSession.sharedInstance()
        try? s.setCategory(.playback, options: [.mixWithOthers])
        try? s.setActive(true)
        return s.outputVolume
    }

    static func problems() -> [Problem] {
        var out: [Problem] = []
        if !Chime.enabled { out.append(.sound) } else if volume() < quiet { out.append(.volume) }
        if !(UserDefaults.standard.object(forKey: "ktn.shop.awake") as? Bool ?? true) { out.append(.screen) }
        if !Outbox.shared.online { out.append(.net) }
        return out
    }

    /// เปิดร้านทั้งที่ยังมีเรื่องเหลือ = รับทราบแล้ว ครั้งหน้าไม่ขึ้นเรื่องเดิมซ้ำ (เน็ตหลุดขึ้นทุกครั้ง)
    static func accept(_ list: [Problem]) { UserDefaults.standard.set(list.filter { $0 != .net }.map(\.rawValue), forKey: known) }

    static func fresh() -> [Problem] {
        let seen = UserDefaults.standard.stringArray(forKey: known) ?? []
        return problems().filter { !seen.contains($0.rawValue) }
    }
}

extension ShopStore {
    /// ปุ่มเปิดร้าน: เช็กเครื่องก่อน · ผ่านหมดเปิดเลย ไม่ผ่านพาไปหน้าเช็ก (เปิดต่อจากหน้านั้นได้เสมอ)
    func openShop(_ router: Router) async {
        if ReadyCheck.fresh().isEmpty { await setOpen("open") } else { router.open(url: "/shop/ready") }
    }
}

struct ReadyPage: View {
    @EnvironmentObject private var store: ShopStore
    @EnvironmentObject private var router: Router
    @ObservedObject private var outbox = Outbox.shared
    @AppStorage(Chime.key) private var sound = true
    @AppStorage("ktn.shop.awake") private var awake = true
    @Environment(\.scenePhase) private var phase
    @State private var level: Float = 1
    @State private var reply: Double?
    @State private var left: [ReadyCheck.Problem]?
    @State private var busy = false

    var body: some View {
        Page(title: "เช็กก่อนเปิดร้าน", form: true, refresh: { await look() }) {
            summary
            PhoneGroup {
                soundRow
                PhoneLine()
                screenRow
                PhoneLine()
                netRow
                PhoneLine()
                row("bell.slash", .none, "แจ้งเตือนตอนปิดแอป", "แอปนี้ยังทำไม่ได้ เปิดหน้าออเดอร์ค้างไว้") { EmptyView() }
            }
            if store.shop?.isOpen == false, store.shop?.billClosed != true, store.shop?.canOpen(nowSec) == true {
                Button("เปิดร้านเลย") { start() }.buttonStyle(PhoneButtonStyle()).disabled(busy || left == nil)
            }
            NavigationLink(value: Route.practice) { Text("ซ้อมรับออเดอร์ก่อน") }.buttonStyle(PhoneButtonStyle(look: .line))
            Text("เช็กให้เองทุกครั้งที่กดเปิดร้าน ถ้าผ่านหมดจะไม่ขึ้นหน้านี้").hint()
        }
        .task { await look() }
        .onChange(of: sound) { _, _ in Task { await look() } }
        .onChange(of: awake) { _, _ in Task { await look() } }
        .onChange(of: outbox.online) { _, _ in Task { await look() } }
        .onChange(of: phase) { _, now in if now == .active { Task { await look() } } }
        // กดปุ่มเสียงข้างเครื่องระหว่างอยู่หน้านี้
        .onReceive(AVAudioSession.sharedInstance().publisher(for: \.outputVolume).receive(on: DispatchQueue.main)) { v in
            guard left != nil, abs(v - level) > 0.01 else { return }
            level = v
            left = ReadyCheck.problems()
        }
    }

    private var summary: some View {
        let n = left?.count ?? 0
        return PhoneCard {
            HStack(spacing: 14) {
                mark(left == nil ? "clock" : n > 0 ? "exclamationmark.triangle" : "checkmark", left == nil ? .none : n > 0 ? .warn : .ok, 52)
                VStack(alignment: .leading, spacing: 0) {
                    Text(left == nil ? "กำลังเช็ก" : n > 0 ? "เหลือ \(n) อย่าง" : "พร้อมแล้ว").font(.b(20, .bold))
                    Text(left == nil ? "เสียง จอ และอินเทอร์เน็ต" : n > 0 ? "ออเดอร์อาจเข้าแล้วไม่รู้" : "ออเดอร์เข้าแล้วจะได้ยินและเห็นทันที").font(.b(14)).foregroundStyle(Theme.muted)
                }
            }
            .accessibilityElement(children: .combine)
        }
    }

    private enum Tone { case ok, warn, none }

    private func mark(_ icon: String, _ tone: Tone, _ size: CGFloat) -> some View {
        Image(systemName: icon).font(.system(size: size * 0.42, weight: .semibold))
            .foregroundStyle(tone == .ok ? Theme.ok : tone == .warn ? Theme.warn : Theme.muted)
            .frame(width: size, height: size)
            .background(tone == .ok ? Theme.okBg : tone == .warn ? Theme.warnBg : Theme.fill, in: Circle())
            .accessibilityHidden(true)
    }

    private func row<B: View>(_ icon: String, _ tone: Tone, _ title: String, _ sub: String, @ViewBuilder _ action: () -> B) -> some View {
        HStack(spacing: 12) {
            mark(icon, tone, 40)
            VStack(alignment: .leading, spacing: 0) {
                Text(title).font(.b(16, .semibold))
                Text(sub).font(.b(14)).foregroundStyle(Theme.muted).fixedSize(horizontal: false, vertical: true)
            }
            .accessibilityElement(children: .combine)
            Spacer(minLength: 6)
            action()
        }
        .padding(.vertical, 10)
        .frame(minHeight: 72)
    }

    private func small(_ title: String, _ look: PhoneButtonStyle.Look, _ action: @escaping () -> Void) -> some View {
        Button(title, action: action).buttonStyle(PhoneButtonStyle(look: look, height: 44, size: 15, radius: 14, full: false)).fixedSize()
    }

    private var soundRow: some View {
        let low = level < ReadyCheck.quiet
        let sub = !sound ? "ปิดเสียงในแอปนี้อยู่" : low ? "เสียงเครื่องเบาเกินไป กดปุ่มเพิ่มเสียงข้างเครื่อง" : "เปิดแล้ว ระดับเสียง \(Int((level * 100).rounded()))%"
        return row("speaker.wave.2", sound && !low ? .ok : .warn, "เสียงเตือน", sub) {
            small(sound ? "ฟังเสียง" : "เปิดเสียง", sound ? .line : .brand) {
                sound = true
                Chime.shared.play(.newOrder, force: true)
            }
        }
    }

    private var screenRow: some View {
        row("sun.max", awake ? .ok : .warn, "จอไม่ดับเอง", awake ? "จอเปิดค้างเมื่ออยู่หน้าออเดอร์" : "จอดับแล้วแอปไม่เตือน") {
            if !awake { small("เปิด", .brand) { awake = true } }
        }
    }

    private var netRow: some View {
        let on = outbox.online
        let sub = !on ? "ต่อไม่ได้ ออเดอร์จะไม่เข้า เช็ก Wi-Fi หรือเน็ตมือถือ" : reply.map { "ต่ออยู่ ตอบใน \(String(format: "%.1f", max(0.1, $0))) วินาที" } ?? "ต่ออยู่"
        return row("wifi", on ? .ok : .warn, "อินเทอร์เน็ต", sub) {
            if !on { small("ลองใหม่", .line) { Task { await look() } } }
        }
    }

    private func look() async {
        level = ReadyCheck.volume()
        left = ReadyCheck.problems()
        let from = Date()
        let r: EmptyResponse? = try? await APIClient.shared.get("/shop/badges")
        reply = r == nil ? nil : Date().timeIntervalSince(from)
    }

    private func start() {
        busy = true
        ReadyCheck.accept(left ?? [])
        Task {
            await store.setOpen("open")
            busy = false
            if store.shop?.isOpen == true { router.open(url: "/shop") }
        }
    }
}

/// ซ้อมรับออเดอร์: การ์ดหน้าตาเดียวกับของจริง อยู่ในเครื่องอย่างเดียว ไม่ส่งอะไรไปเซิร์ฟเวอร์ ไม่นับยอด
struct PracticePage: View {
    @EnvironmentObject private var store: ShopStore
    @EnvironmentObject private var router: Router
    @State private var step = 0

    private static let steps: [(title: String, sub: String)] = [
        ("ออเดอร์ใหม่เข้า", "ออเดอร์จริงมีเสียงเตือน แล้วการ์ดแบบนี้จะขึ้น แตะตรวจสลิป"),
        ("เช็กเงินเข้า", "เปิดแอปธนาคารดูว่ายอดตรง แล้วกดรับออเดอร์"),
        ("ทำอาหาร", "ทำเสร็จแล้วกดเรียกลูกค้า มือถือลูกค้าจะเตือนเอง"),
        ("ส่งให้ลูกค้า", "ดูรหัสบนมือถือลูกค้าให้ตรงกับการ์ด แล้วกดรับแล้ว"),
    ]
    private var done: Bool { step >= Self.steps.count }

    var body: some View {
        Page(title: "ซ้อมรับออเดอร์", form: true) {
            if done { finished } else { practice }
        }
        .onAppear { if step == 0 { Chime.shared.play(.newOrder) } }
        .onDisappear { Chime.shared.stop() }
        .onChange(of: step) { _, now in Chime.shared.play(now == 0 ? .newOrder : .done) }
    }

    @ViewBuilder
    private var practice: some View {
        HStack(spacing: 10) {
            Text("กำลังซ้อม ลูกค้าไม่เห็น ไม่นับยอด").font(.b(15, .semibold)).foregroundStyle(.white)
            Spacer(minLength: 0)
            Button("เลิกซ้อม") { leave() }.font(.b(15, .bold)).foregroundStyle(.white).underline().frame(minHeight: 44).buttonStyle(RowButtonStyle())
        }
        .padding(.horizontal, 16).padding(.vertical, 4)
        .background(Color(hex: 0x1E4F8F), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        HStack(spacing: 6) {
            ForEach(0 ..< Self.steps.count, id: \.self) { i in Capsule().fill(i <= step ? Theme.brand : Theme.line).frame(height: 6) }
        }
        .accessibilityHidden(true)
        VStack(alignment: .leading, spacing: 2) {
            Text("ขั้น \(step + 1) จาก \(Self.steps.count) \(Self.steps[step].title)").font(.b(22, .bold)).accessibilityAddTraits(.isHeader)
            Text(Self.steps[step].sub).font(.b(15)).foregroundStyle(Theme.muted)
        }
        card
        HStack(spacing: 10) {
            Button("ย้อนกลับ") { step -= 1 }.buttonStyle(PhoneButtonStyle(look: .line)).disabled(step == 0)
            Button("ข้ามขั้นนี้") { step += 1 }.buttonStyle(PhoneButtonStyle(look: .line))
        }
    }

    private var card: some View {
        PhoneZone(fresh: step == 0) {
            HStack(spacing: 8) {
                VStack(alignment: .leading, spacing: 0) {
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        Text("#ซ้อม1").font(.b(21, .bold))
                        Text("คิว 1").font(.b(14, .semibold)).opacity(0.7)
                    }
                    HStack(spacing: 7) {
                        Image(systemName: "bag").font(.system(size: 14, weight: .semibold)).opacity(0.65).frame(width: 18)
                        Text("ลูกค้าซ้อม รับที่ร้าน").font(.b(15, .semibold))
                    }
                }
                Spacer(minLength: 4)
                Text("เมื่อกี้").font(.b(17, .bold))
            }
            .accessibilityElement(children: .combine)
        } lines: {
            ItemLine(qty: 1, name: "ข้าวมันไก่ผสม", note: "ไม่เอาแตงกวา", box: 32)
        } foot: {
            foot
        }
    }

    @ViewBuilder
    private var foot: some View {
        switch step {
        case 0:
            Button("ตรวจสลิป") { step = 1 }.buttonStyle(PhoneButtonStyle(look: .dark))
        case 1:
            slip
            MoneyAsk(text: "เงินเข้า 50฿ แล้วหรือยัง เช็กแอปธนาคารก่อนกดรับ")
            Button("รับ เริ่มทำ") { step = 2 }.buttonStyle(PhoneButtonStyle())
        case 2:
            Button("เรียกลูกค้า") { step = 3 }.buttonStyle(PhoneButtonStyle())
        default:
            HStack {
                Text("รหัสรับอาหาร").font(.b(14)).foregroundStyle(Theme.muted)
                Spacer()
                Text("4821").font(.b(28, .bold)).monospacedDigit()
            }
            .accessibilityElement(children: .combine)
            Button("รับแล้ว") { step = 4 }.buttonStyle(PhoneButtonStyle())
        }
    }

    private var slip: some View {
        VStack(spacing: 4) {
            Image(systemName: "checkmark").font(.system(size: 13, weight: .bold)).foregroundStyle(.white).frame(width: 40, height: 24).background(Theme.ok, in: Capsule())
            Text("โอนเงินสำเร็จ ตัวอย่าง").font(.b(14)).foregroundStyle(Theme.muted)
            Text("50฿").font(.b(28, .bold))
        }
        .frame(maxWidth: .infinity)
        .padding(16)
        .background(Color(hex: 0xEEF2F7), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        .accessibilityElement(children: .combine)
    }

    @ViewBuilder
    private var finished: some View {
        PhoneCard {
            HStack(spacing: 14) {
                Image(systemName: "checkmark").font(.system(size: 22, weight: .bold)).foregroundStyle(Theme.ok).frame(width: 52, height: 52).background(Theme.okBg, in: Circle())
                VStack(alignment: .leading, spacing: 0) {
                    Text("ซ้อมครบแล้ว").font(.b(20, .bold))
                    Text("ออเดอร์จริงหน้าตาและปุ่มเหมือนกันทุกอย่าง").font(.b(14)).foregroundStyle(Theme.muted)
                }
            }
            .accessibilityElement(children: .combine)
        }
        Button(store.shop?.isOpen == true ? "ไปหน้าออเดอร์" : "เช็กเครื่องแล้วเปิดร้าน") { router.open(url: store.shop?.isOpen == true ? "/shop" : "/shop/ready") }.buttonStyle(PhoneButtonStyle())
        Button("ซ้อมอีกครั้ง") { step = 0 }.buttonStyle(PhoneButtonStyle(look: .line))
    }

    private func leave() { router.open(url: "/shop") }
}
