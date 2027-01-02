import CoreLocation
import SwiftUI

/// "สั่งจาก" บนมือถือ: แผนที่เต็มจอ หมุดอยู่กลาง แผ่นล่างเปลี่ยนตามสถานการณ์ · กติกาเดียวกับเว็บ phone/PhonePlace.tsx
/// ใช้ที่นี่ = เก็บจุดไว้ในเครื่อง · บันทึกเข้าบัญชีเมื่อตั้งชื่อเรียก พิมพ์ชื่อเอง หรือบอกร้านเพิ่ม
struct PlacePinPage: View {
    @ObservedObject var loc: LocationProvider
    @EnvironmentObject private var session: Session
    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL

    /// ask = ยังไม่รู้ตำแหน่ง · find = กำลังหา · denied = หาไม่ได้ · saved = เลือกจากที่บันทึก · pin = ปักหมุด · names = เลือกชื่อ · type = พิมพ์ชื่อเอง
    private enum Step { case ask, find, denied, saved, pin, names, type }
    private enum Field { case place, note }
    private static let nicks = ["บ้าน", "คอนโด", "หอ", "ห้อง", "ที่ทำงาน"]
    /// ใกล้กว่านี้ = ตรงที่นั่น ไกลกว่า = "ใกล้ ..." (ตำแหน่งมือถือคลาดได้หลายสิบเมตร)
    private static let hereM = 25

    @State private var step: Step
    @State private var point: MapPoint?
    @State private var moving = false
    @State private var touched = false
    @State private var near: [SpotNames.Near] = []
    @State private var saved: [SavedAddress] = []
    @State private var chosen: String?
    @State private var picked: String?
    @State private var typed = ""
    @State private var note = ""
    @State private var nick: String?
    @State private var busy = false
    @State private var error: String?
    @State private var showLogin = false
    /// ระหว่างลาก แผ่นล่างสูงเท่าเดิม แผนที่จะได้ไม่เปลี่ยนขนาดใต้นิ้ว
    @State private var tall: CGFloat = 0
    @FocusState private var focus: Field?

    init(loc: LocationProvider) {
        self.loc = loc
        let here = loc.location.map { MapPoint(lat: $0.coordinate.latitude, lng: $0.coordinate.longitude) }
        _point = State(initialValue: here)
        _step = State(initialValue: here == nil ? .ask : .pin)
    }

    /// ไม่มีชื่อใกล้หมุด: เข้าสู่ระบบแล้วพิมพ์ชื่อไว้ให้ร้านหาเจอ · ยังไม่เข้าระบบใช้จุดนี้ได้เลย
    private var shownStep: Step { step == .pin && place == nil && session.isLoggedIn ? .type : step }
    private var typedName: String { typed.trimmingCharacters(in: .whitespaces) }
    private var place: String? { picked ?? (typedName.isEmpty ? near.first?.name : typedName) }
    private var gap: Int? { near.first { $0.name == place }?.m }
    private var far: Bool { typedName.isEmpty && (gap ?? 0) > Self.hereM }

    var body: some View {
        GeometryReader { g in
            VStack(spacing: 0) {
                PinPicker(
                    point: point, height: nil, inset: EdgeInsets(top: g.safeAreaInsets.top - 3, leading: 50, bottom: 24, trailing: 0),
                    dim: step == .ask || step == .find,
                    onLocate: find, onSearch: { focus = nil },
                    onName: { name, at in
                        touched = true
                        picked = at == nil ? nil : name
                        typed = at == nil ? name : ""
                        if point == nil { point = Self.start }
                        step = .pin
                    },
                    onMoving: { on in
                        touched = true
                        moving = on
                        guard on else { return }
                        // หมุดไปที่ใหม่: ชื่อเดิมไม่ตรงแล้ว
                        picked = nil
                        typed = ""
                        focus = nil
                        step = .pin
                    }
                ) { point = $0 }
                sheet
            }
            .ignoresSafeArea(edges: .top)
        }
        .ignoresSafeArea(.keyboard, edges: focus == nil ? .bottom : [])
        .overlay(alignment: .topLeading) {
            Button { dismiss() } label: { RoundIcon(name: "xmark", size: 46, glyph: 18) }
                .buttonStyle(PressDown())
                .shadow(color: .black.opacity(0.12), radius: 5, y: 2)
                .padding(.leading, 8).padding(.top, 5)
                .accessibilityLabel("ปิด")
        }
        .background(Theme.surface)
        .task(id: session.isLoggedIn) { await loadSaved() }
        .task(id: point.map { "\($0.lat),\($0.lng)" }) {
            guard let point else { return }
            near = await SpotNames.shared.near(point)
        }
        .onChange(of: loc.location) { _, now in
            guard step == .find, let now else { return }
            point = MapPoint(lat: now.coordinate.latitude, lng: now.coordinate.longitude)
            step = .pin
        }
        .onChange(of: loc.refused) { _, no in if no, step == .find { step = .denied } }
        .onChange(of: loc.error) { _, e in if e != nil, step == .find { step = .denied } }
        .sheet(isPresented: $showLogin) { LoginView() }
    }

    private static let start = MapPoint(lat: MapStyle.kmutnb.latitude, lng: MapStyle.kmutnb.longitude)

    // MARK: - แผ่นล่าง

    private var sheet: some View {
        VStack(alignment: .leading, spacing: 12) {
            if moving { dragging } else {
                switch shownStep {
                case .ask: ask
                case .find: finding
                case .denied: denied
                case .saved: savedList
                case .names: nameList
                case .type: typing
                case .pin: pinned
                }
            }
        }
        .padding(.horizontal, 16).padding(.top, 20).padding(.bottom, 8)
        .frame(maxWidth: .infinity, alignment: .leading)
        .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { if !moving { tall = $0 } }
        .frame(height: moving && tall > 0 ? tall : nil, alignment: .top)
        .background(alignment: .top) {
            UnevenRoundedRectangle(topLeadingRadius: 26, topTrailingRadius: 26, style: .continuous).fill(Theme.surface).ignoresSafeArea(edges: .bottom)
        }
        .padding(.top, -26)
    }

    private func title(_ text: String, _ sub: String? = nil) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(text).font(.noto(21, .title2, .bold)).foregroundStyle(Theme.ink).accessibilityAddTraits(.isHeader)
            if let sub { Text(sub).font(.kSubheadline).foregroundStyle(Theme.muted).fixedSize(horizontal: false, vertical: true) }
        }
    }

    private var dragging: some View {
        VStack(spacing: 2) {
            Text("ปล่อยนิ้วตรงที่คุณอยู่").font(.noto(21, .title2, .bold)).foregroundStyle(Theme.ink)
            Text("ปล่อยแล้วชื่อสถานที่จะขึ้นเอง").font(.kSubheadline).foregroundStyle(Theme.muted)
            Spacer(minLength: 12)
            Button("ใช้ที่นี่") {}.buttonStyle(PillButton()).disabled(true)
        }
        .frame(maxWidth: .infinity)
    }

    @ViewBuilder private var ask: some View {
        title("คุณอยู่ที่ไหน", "ใช้ตำแหน่งเพื่อเรียงร้านใกล้คุณก่อน และบอกร้านว่าไปส่งที่ไหน")
        Button("ใช้ตำแหน่งของฉัน", action: find).buttonStyle(PillButton())
        Button("เลือกบนแผนที่เอง", action: byHand).buttonStyle(PillButton(kind: .soft, height: 50, size: 16))
        Text("ตอนนี้แสดงร้านแถวหลัง มจพ.").font(.kFootnote).foregroundStyle(Theme.muted).frame(maxWidth: .infinity)
    }

    @ViewBuilder private var finding: some View {
        title("กำลังหาตำแหน่ง")
        HStack(spacing: 12) {
            ProgressView().tint(Theme.brand)
            twoLines("รอสักครู่", "อยู่ในตึกอาจใช้เวลานานขึ้น")
        }
        .modifier(SoftBox())
        .accessibilityElement(children: .combine)
        Button("เลือกบนแผนที่เอง", action: byHand).buttonStyle(PillButton(kind: .soft, height: 50, size: 16))
    }

    @ViewBuilder private var denied: some View {
        title("หาตำแหน่งไม่ได้", loc.isDenied ? "ตำแหน่งของแอปนี้ปิดอยู่ในเครื่อง เลือกบนแผนที่เองได้เลย" : "เครื่องยังหาตำแหน่งไม่เจอ เลือกบนแผนที่เองได้เลย หรือลองใหม่")
        Button("เลือกบนแผนที่เอง", action: byHand).buttonStyle(PillButton())
        if loc.isDenied {
            Button("เปิดตำแหน่งในการตั้งค่า") { if let u = URL(string: UIApplication.openSettingsURLString) { openURL(u) } }
                .buttonStyle(PillButton(kind: .soft, height: 50, size: 16))
        } else {
            Button("ลองใหม่", action: find).buttonStyle(PillButton(kind: .soft, height: 50, size: 16))
        }
    }

    @ViewBuilder private var savedList: some View {
        title("สั่งจากที่ไหน")
        scrolling(saved.count + 1) {
            ForEach(saved) { a in
                Button {
                    chosen = a.id
                    point = MapPoint(lat: a.lat, lng: a.lng)
                } label: {
                    row(a.label == "ที่ทำงาน" ? "briefcase" : "house", a.label, [a.placeName == a.label ? nil : a.placeName, a.note].compactMap { $0 }.joined(separator: " "), on: chosen == a.id, round: true)
                }
                .accessibilityAddTraits(chosen == a.id ? .isSelected : [])
                RowLine()
            }
            Button(action: find) { row("scope", "ตำแหน่งตอนนี้", "หาใหม่จากที่คุณอยู่", on: false, round: true) }
        }
        Button("ปักหมุดที่ใหม่", action: byHand).buttonStyle(PillButton(kind: .soft, height: 50, size: 16))
        Button("ใช้ที่นี่") { if let a = saved.first(where: { $0.id == chosen }) { use(MapPoint(lat: a.lat, lng: a.lng)) } }
            .buttonStyle(PillButton())
            .disabled(chosen == nil)
    }

    @ViewBuilder private var nameList: some View {
        title("เลือกชื่อสถานที่", "ที่อยู่ใกล้หมุด")
        scrolling(near.count) {
            ForEach(near) { n in
                Button {
                    picked = n.name
                    typed = ""
                } label: {
                    row("mappin.and.ellipse", n.name, n.m <= Self.hereM ? "ตรงหมุด" : "\(n.m) ม.", on: n.name == place)
                }
                .accessibilityAddTraits(n.name == place ? .isSelected : [])
                if n.id != near.last?.id { RowLine() }
            }
        }
        Button {
            picked = nil
            step = .type
            focus = .place
        } label: { Label("พิมพ์ชื่อเอง", systemImage: "plus").foregroundStyle(Theme.brandDark).frame(maxWidth: .infinity, alignment: .leading) }
            .buttonStyle(PillButton(kind: .line, height: 50, size: 16))
        Button("เลือกชื่อนี้") { step = .pin }.buttonStyle(PillButton())
    }

    @ViewBuilder private var typing: some View {
        title("ที่นี่ชื่ออะไร", near.isEmpty ? "ยังไม่มีชื่อสถานที่ใกล้หมุด พิมพ์ให้ร้านหาเจอ" : "พิมพ์ให้ร้านหาเจอ")
        box("ชื่อสถานที่", "ร้านเห็นตอนส่ง", text: $typed, .place, prompt: "เช่น หอพักสีฟ้า ซอย 2")
            // เริ่มพิมพ์แล้วอยู่หน้านี้จนกดใช้ ไม่สลับหน้าระหว่างพิมพ์
            .onChange(of: focus) { _, f in if f == .place { step = .type } }
        box("บอกร้านเพิ่ม", "(ไม่บังคับ)", text: $note, .note, prompt: "ชั้น ห้อง หรือจุดสังเกต")
        ErrorBanner(message: error)
        confirm.disabled(typedName.isEmpty)
    }

    @ViewBuilder private var pinned: some View {
        title("คุณอยู่ที่ไหน", "เลื่อนแผนที่ให้หมุดตรงกับที่คุณอยู่")
        HStack(spacing: 12) {
            Image(systemName: "mappin.and.ellipse").font(.system(size: 20)).foregroundStyle(Theme.brand).accessibilityHidden(true)
            twoLines(place.map { far ? "ใกล้ \($0)" : $0 } ?? "จุดที่ปักหมุดไว้", under)
            if place != nil {
                Button("เปลี่ยน") { step = near.isEmpty ? .type : .names }
                    .font(.noto(15, .callout, .semibold)).foregroundStyle(Theme.brandDark)
                    .frame(minWidth: 44, minHeight: 44)
                    .buttonStyle(PressDown())
                    .accessibilityLabel("เปลี่ยนชื่อสถานที่")
            }
        }
        .modifier(SoftBox())
        if session.isLoggedIn {
            box("บอกร้านเพิ่ม", "(ไม่บังคับ)", text: $note, .note, prompt: "ชั้น ห้อง หรือจุดสังเกต")
            if nick == nil {
                Button { nick = "" } label: {
                    Label("ตั้งชื่อเรียก เช่น บ้าน หอ", systemImage: "plus").font(.noto(15, .callout, .semibold)).foregroundStyle(Theme.brandDark).frame(minHeight: 44)
                }
                .buttonStyle(PressDown())
            } else {
                VStack(alignment: .leading, spacing: 6) {
                    label("ชื่อเรียก", "คุณเห็นคนเดียว")
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) { ForEach(Self.nicks, id: \.self) { n in Chip(title: n, on: nick == n) { nick = nick == n ? "" : n } } }.padding(.vertical, 4)
                    }
                }
            }
        } else {
            Button { showLogin = true } label: {
                HStack(spacing: 12) {
                    VStack(alignment: .leading, spacing: 1) {
                        Text("จำที่นี่ไว้ใช้ครั้งหน้า").font(.noto(15, .callout, .semibold))
                        Text("เข้าสู่ระบบแล้วไม่ต้องปักใหม่").font(.kFootnote)
                    }
                    Spacer(minLength: 8)
                    Text("เข้าสู่ระบบ").font(.noto(15, .callout, .semibold))
                }
                .foregroundStyle(Theme.brandDark)
                .padding(.horizontal, 14).frame(minHeight: 64)
                .background(Theme.brandSoft, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            }
            .buttonStyle(PressDown())
        }
        ErrorBanner(message: error)
        confirm
    }

    private var under: String {
        if place == nil { return "ยังไม่มีชื่อสถานที่ใกล้หมุด" }
        if far, let gap { return "ห่างจากหมุดราว \(gap) ม." }
        if !typedName.isEmpty { return "ชื่อที่คุณพิมพ์" }
        return gap == nil ? "ที่ที่คุณเลือก" : "สถานที่ใกล้หมุดที่สุด"
    }

    private var confirm: some View {
        Button(busy ? "กำลังบันทึก…" : "ใช้ที่นี่") { Task { await done() } }.buttonStyle(PillButton()).disabled(busy || point == nil)
    }

    // MARK: - ชิ้นส่วน

    private func twoLines(_ a: String, _ b: String) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(a).font(.noto(16, .body, .semibold)).foregroundStyle(Theme.ink)
            if !b.isEmpty { Text(b).font(.kFootnote).foregroundStyle(Theme.muted) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func row(_ icon: String, _ a: String, _ b: String, on: Bool, round: Bool = false) -> some View {
        HStack(spacing: 12) {
            Image(systemName: icon).font(.system(size: 18)).foregroundStyle(on ? Theme.brand : Theme.ink)
                .frame(width: round ? 42 : 22, height: round ? 42 : 22)
                .background { if round { Circle().fill(on ? Theme.brandSoft : Theme.fill) } }
            twoLines(a, b)
            if on { Image(systemName: "checkmark").font(.system(size: 17, weight: .bold)).foregroundStyle(Theme.brand) }
        }
        .frame(minHeight: 60)
        .contentShape(Rectangle())
    }

    /// รายการยาวเกิน 5 แถวเลื่อนในแผ่นได้ แผนที่ยังเห็นอยู่
    private func scrolling<C: View>(_ count: Int, @ViewBuilder _ content: () -> C) -> some View {
        let rows = VStack(spacing: 0) { content() }.buttonStyle(.plain)
        return Group { if count > 5 { ScrollView { rows }.frame(height: 310) } else { rows } }
    }

    private func label(_ a: String, _ b: String) -> some View {
        (Text(a).font(.noto(14, .subheadline, .semibold)).foregroundStyle(Theme.ink) + Text(" " + b).font(.kSubheadline).foregroundStyle(Theme.muted))
    }

    private func box(_ a: String, _ b: String, text: Binding<String>, _ f: Field, prompt: String) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            label(a, b)
            TextField("", text: text, prompt: Text(prompt).foregroundStyle(Theme.muted))
                .font(.noto(16, .body)).foregroundStyle(Theme.ink)
                .focused($focus, equals: f)
                .submitLabel(.done)
                .accessibilityLabel(a)
                .padding(.horizontal, 14).frame(minHeight: 50)
                .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).strokeBorder(focus == f ? Theme.ink : Color(light: 0xC9C9CE, dark: 0x48484A), lineWidth: focus == f ? 2 : 1))
                .contentShape(Rectangle())
                .onTapGesture { focus = f }
        }
    }

    // MARK: - ทำงาน

    private func loadSaved() async {
        guard session.isLoggedIn else { return }
        let list = (try? await APIClient.shared.get("/account/addresses", as: AddressesResponse.self))?.addresses ?? []
        saved = list
        // ระหว่างโหลด ผู้ใช้เริ่มทำอย่างอื่นแล้ว = ไม่แย่งหน้า
        guard !list.isEmpty, !touched, step == .ask || step == .pin else { return }
        chosen = loc.savedHere?.id
        step = .saved
    }

    private func find() {
        touched = true
        step = .find
        loc.request()
        if loc.isDenied { step = .denied }
    }

    private func byHand() {
        touched = true
        if point == nil { point = Self.start }
        step = .pin
    }

    private func use(_ p: MapPoint) {
        loc.use(p)
        dismiss()
    }

    private func done() async {
        guard let point else { return }
        let more = note.trimmingCharacters(in: .whitespaces)
        guard session.isLoggedIn, let place, nick?.isEmpty == false || !more.isEmpty || (picked == nil && !typedName.isEmpty) else { return use(point) }
        busy = true
        error = nil
        defer { busy = false }
        let names = SavedAddress.names(nick: nick ?? "", place: place)
        let body = names.merging(["note": more, "lat": point.lat, "lng": point.lng]) { $1 }
        do {
            // ชื่อเรียกเดิม = ย้ายที่เดิม ไม่สร้างซ้ำ
            if let old = saved.first(where: { $0.label == names["label"] as? String }) {
                try await APIClient.shared.send("/account/addresses/\(old.id)", method: "PATCH", json: body)
            } else {
                try await APIClient.shared.send("/account/addresses", method: "POST", json: body)
            }
            use(point)
        } catch {
            self.error = error.localizedDescription
        }
    }
}

private struct SoftBox: ViewModifier {
    func body(content: Content) -> some View {
        content.padding(.horizontal, 14).padding(.vertical, 8).frame(maxWidth: .infinity, minHeight: 64)
            .background(Theme.bgSoft, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
    }
}
