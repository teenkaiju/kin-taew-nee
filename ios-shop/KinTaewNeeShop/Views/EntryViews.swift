import SwiftUI

// หน้าก่อนเข้าร้าน: เข้าสู่ระบบ · ข้อกำหนด · ชื่อ · เลือกเปิดร้าน/เข้าร่วมร้าน · ใส่รหัสเชิญ · สมัครเปิดร้าน

struct LoginView: View {
    @EnvironmentObject private var session: Session
    @State private var email = ""
    @State private var password = ""
    @State private var showEmail = false

    @Environment(\.screen) private var screen

    var body: some View {
        // จอกว้างแนวนอน: แนะนำแอปครึ่งซ้าย เข้าสู่ระบบครึ่งขวา
        if screen.window >= 900 {
            HStack(spacing: 0) {
                hero.frame(maxWidth: .infinity, maxHeight: .infinity).background(Theme.shop.ignoresSafeArea())
                GeometryReader { g in
                    ScrollView { form.padding(32).frame(maxWidth: 520).frame(maxWidth: .infinity, minHeight: g.size.height) }
                }
            }
            .background(Theme.bgSoft)
        } else {
            ScrollView {
                VStack(spacing: 16) {
                    hero.frame(maxWidth: .infinity).background(Theme.shop, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
                    form
                }
                .padding(16)
                .frame(maxWidth: 520)
                .frame(maxWidth: .infinity)
            }
            .background(Theme.bgSoft)
        }
    }

    private var hero: some View {
        VStack(spacing: 14) {
            Image("Logo").resizable().scaledToFit().frame(width: 92)
                .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: 22, style: .continuous).stroke(.white.opacity(0.25)))
                .accessibilityHidden(true)
            Text("กินแถวนี้ ร้านค้า").font(.kTitle).foregroundStyle(.white)
            Text("รับออเดอร์ ตอบแชทลูกค้า ดูยอดขาย\nเงินเข้าพร้อมเพย์ร้านโดยตรง")
                .font(.kSubheadline).foregroundStyle(.white.opacity(0.85)).multilineTextAlignment(.center)
        }
        .padding(.vertical, 36)
    }

    private var form: some View {
        VStack(spacing: 16) {
            Text("เจ้าของร้านและพนักงานเข้าที่นี่ ใช้บัญชีเดียวกับตอนสั่งอาหารได้")
                .hint().multilineTextAlignment(.center)
            Button {
                Task { await session.signInWithGoogle() }
            } label: {
                Label(session.busy ? "กำลังเข้าสู่ระบบ…" : "ดำเนินการต่อด้วย Google", systemImage: "g.circle.fill")
            }
            .buttonStyle(PrimaryButtonStyle())
            .disabled(session.busy)

            ErrorBanner(message: session.loginError)

            // สมัคร/เข้าด้วยอีเมล + รหัสผ่าน (เมื่อเซิร์ฟเวอร์ตั้งผู้ส่งอีเมลแล้ว)
            if session.config?.app?.email == true {
                if showEmail {
                    EmailAuthView()
                } else {
                    Button {
                        showEmail = true
                    } label: {
                        Label("ใช้อีเมลและรหัสผ่าน", systemImage: "envelope.fill")
                    }
                    .buttonStyle(SecondaryButtonStyle())
                    .disabled(session.busy)
                }
            }

            if session.config?.demo == true {
                Section2(title: "บัญชีทดลอง") {
                    Field(label: "อีเมล", text: $email, caps: .never)
                    SecureField("รหัสผ่าน", text: $password).textFieldStyle(.roundedBorder)
                    Button("เข้าแบบทดลอง") { Task { await session.signInDemo(email: email, password: password) } }
                        .buttonStyle(SecondaryButtonStyle())
                        .disabled(session.busy || email.isEmpty || password.isEmpty)
                }
            }

            // กดเลือกก่อนเข้าสู่ระบบได้ · เข้าแล้ว ChooseView เปิดหน้าที่เลือกให้ทันที
            VStack(alignment: .leading, spacing: 12) {
                Text(session.intent == nil ? "เลือกก่อนก็ได้ เข้าสู่ระบบแล้วไปต่อทันที" : "เลือกแล้ว เข้าสู่ระบบด้านบน แล้วไปต่อให้ทันที")
                    .font(.kFootnote.weight(.semibold)).foregroundStyle(session.intent == nil ? Theme.muted : Theme.brandDark)
                choice("storefront", "ยังไม่มีร้าน", "สมัครเปิดร้าน ทีมงานตรวจก่อนเปิดรับออเดอร์", "register")
                choice("key", "เป็นพนักงานร้าน", "ใส่รหัสเชิญ 6 ตัวที่เจ้าของร้านส่งให้", "join")
            }
            .card()
            TermsLinks()
        }
    }

    private func choice(_ icon: String, _ title: String, _ sub: String, _ key: String) -> some View {
        let on = session.intent == key
        return Button {
            session.intent = on ? nil : key
        } label: {
            HStack(spacing: 12) {
                Image(systemName: icon).frame(width: 40, height: 40).foregroundStyle(Theme.brandDark).background(Theme.brandTint, in: Circle())
                VStack(alignment: .leading, spacing: 1) {
                    Text(title).font(.kSubheadline.weight(.semibold)).foregroundStyle(Theme.ink)
                    Text(sub).hint().multilineTextAlignment(.leading)
                }
                Spacer(minLength: 0)
                Image(systemName: on ? "checkmark.circle.fill" : "circle").foregroundStyle(on ? Theme.brand : Theme.muted)
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(on ? .isSelected : [])
        .accessibilityHint("เข้าสู่ระบบแล้วไปหน้านี้ต่อทันที")
    }
}

struct TermsLinks: View {
    var body: some View {
        let terms = Config.customerOrigin.appendingPathComponent("terms").absoluteString
        let privacy = Config.customerOrigin.appendingPathComponent("privacy").absoluteString
        let md = "ครั้งแรกที่เข้าใช้ จะให้อ่านและกดยอมรับ[ข้อกำหนดการใช้งาน](\(terms))และ[นโยบายความเป็นส่วนตัว](\(privacy))"
        Text((try? AttributedString(markdown: md)) ?? AttributedString(md))
            .font(.kCaption).foregroundStyle(Theme.muted).multilineTextAlignment(.center)
    }
}

/// ยอมรับข้อกำหนด: ลูกค้า (บัญชีใหม่/ฉบับใหม่) และร้านค้า (เจ้าของร้านและพนักงาน ครั้งเดียว)
struct TermsView: View {
    enum Kind { case customer, shop }
    let kind: Kind
    @EnvironmentObject private var session: Session
    @State private var accept = false
    @State private var second = false
    @State private var promo = false
    @State private var busy = false
    @State private var error: String?

    private var update: Bool { kind == .customer && session.me?.needs?.terms == "update" }
    private var ready: Bool { accept && (update || second) }

    private var points: [(String, String)] {
        kind == .shop
            ? [
                ("ร้านรับผิดชอบอะไร", "คุณภาพและความสะอาดของอาหาร ราคาในเมนู และการส่งตามที่รับออเดอร์"),
                ("การรับเงิน", "ร้านรับเงินจากลูกค้าเองผ่านบัญชีของร้าน แอปไม่ได้รับเงินแทน"),
                ("ข้อมูลลูกค้า", "ชื่อและที่ส่งของลูกค้า ใช้ทำและส่งออเดอร์นั้นเท่านั้น ติดต่อลูกค้าผ่านแชตออเดอร์ในแอป"),
                ("บัญชีพนักงาน", "เจ้าของร้านเป็นคนเชิญและนำพนักงานออก พนักงานเห็นเฉพาะงานตามสิทธิ์ที่ได้"),
                ("การระงับร้าน", "ทีมงานพักร้านได้เมื่อมีการร้องเรียนซ้ำ หรือข้อมูลร้านไม่ตรงจริง"),
            ]
            : [
                ("กินแถวนี้คืออะไร", "ที่สั่งอาหารจากร้านหลัง มจพ ร้านเป็นคนทำอาหาร รับเงิน และส่งอาหารเอง"),
                ("การจ่ายเงิน", "จ่ายตรงกับร้าน เงินไม่ผ่านแอป เรื่องเงินคืนคุยกับร้าน ทีมงานช่วยประสานได้"),
                ("การยกเลิก", "ยกเลิกเองได้ก่อนร้านรับออเดอร์ หลังจากนั้นติดต่อร้านในแชตออเดอร์"),
                ("สิ่งที่ห้ามทำ", "สั่งปลอม รีวิวปลอม หรือใช้บัญชีคนอื่น ทีมงานระงับบัญชีได้"),
                ("ข้อมูลของคุณ", "เก็บชื่อ อีเมล รูปจาก Google หรือ LINE ที่ส่งประจำ และประวัติออเดอร์ ส่งให้เฉพาะร้านที่คุณสั่ง ขอลบบัญชีได้ที่หน้าบัญชี"),
            ]
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                Text(kind == .shop ? "ข้อกำหนดสำหรับร้านค้า" : update ? "ข้อกำหนดการใช้งานมีการเปลี่ยนแปลง" : "ข้อกำหนดการใช้งาน").font(.kTitle2)
                Text(kind == .shop ? "เจ้าของร้านและพนักงานกดยอมรับครั้งเดียว ก่อนเปิดร้านหรือเข้าร่วมร้าน" : "อ่านสรุปแล้วกดยอมรับก่อนเริ่มใช้ กินแถวนี้").hint()
                Pill(text: "ร่าง · ต้องตรวจข้อความก่อนใช้จริง", tone: .warn)
                VStack(alignment: .leading, spacing: 12) {
                    ForEach(points, id: \.0) { p in
                        VStack(alignment: .leading, spacing: 2) {
                            Text(p.0).font(.kSubheadline.weight(.semibold))
                            Text(p.1).font(.kSubheadline).foregroundStyle(Theme.muted)
                        }
                    }
                    Link("อ่านฉบับเต็ม", destination: Config.customerOrigin.appendingPathComponent("terms")).font(.kSubheadline)
                }
                .card()
                Check(on: $accept, text: kind == .shop ? "ฉันอ่านและยอมรับข้อกำหนดสำหรับร้านค้า" : "ฉันอ่านและยอมรับข้อกำหนดการใช้งาน")
                if !update {
                    Check(on: $second, text: kind == .shop ? "ฉันจะใช้ข้อมูลลูกค้าเฉพาะเพื่อทำและส่งออเดอร์" : "ฉันรับทราบนโยบายความเป็นส่วนตัว")
                    if kind == .customer {
                        Link("อ่านนโยบายความเป็นส่วนตัว", destination: Config.customerOrigin.appendingPathComponent("privacy")).font(.kFootnote)
                        Check(on: $promo, text: "รับข่าวโปรโมชันของร้านแถวนี้ (ไม่บังคับ)")
                    }
                }
                ErrorBanner(message: error)
                Button(busy ? "กำลังบันทึก…" : "ยอมรับและดำเนินการต่อ") { submit() }
                    .buttonStyle(PrimaryButtonStyle())
                    .disabled(!ready || busy)
                Button("ไม่ยอมรับ ออกจากระบบ") { Task { await session.logout() } }
                    .font(.kSubheadline).foregroundStyle(Theme.muted).frame(maxWidth: .infinity, minHeight: 44)
            }
            .padding(20)
            .frame(maxWidth: 560)
            .frame(maxWidth: .infinity)
        }
        .background(Theme.bgSoft)
    }

    private func submit() {
        busy = true
        error = nil
        Task {
            do {
                if kind == .shop { try await session.acceptShopTerms() } else { try await session.acceptTerms(promo: update ? nil : promo) }
            } catch { self.error = userMessage(error) }
            busy = false
        }
    }
}

struct Check: View {
    @Binding var on: Bool
    let text: String
    var body: some View {
        Button { on.toggle() } label: {
            HStack(alignment: .top, spacing: 10) {
                Image(systemName: on ? "checkmark.square.fill" : "square").font(.title3).foregroundStyle(on ? Theme.brand : Theme.muted)
                Text(text).font(.kSubheadline).foregroundStyle(Theme.ink).multilineTextAlignment(.leading)
                Spacer(minLength: 0)
            }
            .frame(minHeight: 40)
            .contentShape(Rectangle())
        }
        .buttonStyle(RowButtonStyle())
        .accessibilityAddTraits(on ? .isSelected : [])
    }
}

struct ProfileView: View {
    @EnvironmentObject private var session: Session
    @State private var name = ""
    @State private var nickname = ""
    @State private var busy = false
    @State private var error: String?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Text("ชื่อของคุณ").font(.kTitle2)
                Text("ใช้แสดงในรายชื่อพนักงาน และตอนคุยกับลูกค้า").hint()
                Field(label: "ชื่อ-นามสกุล", text: $name, caps: .words)
                Field(label: "ชื่อเล่น", text: $nickname, caps: .words)
                ErrorBanner(message: error)
                Button(busy ? "กำลังบันทึก…" : "บันทึก") {
                    busy = true
                    Task {
                        do { try await session.saveProfile(name: name, nickname: nickname) } catch { self.error = userMessage(error) }
                        busy = false
                    }
                }
                .buttonStyle(PrimaryButtonStyle())
                .disabled(busy || name.trimmingCharacters(in: .whitespaces).isEmpty || nickname.trimmingCharacters(in: .whitespaces).isEmpty)
            }
            .padding(20)
            .frame(maxWidth: 560)
            .frame(maxWidth: .infinity)
        }
        .background(Theme.bgSoft)
        .onAppear {
            name = session.user?.name ?? ""
            nickname = session.user?.nickname ?? ""
        }
    }
}

/// บัญชีที่ยังไม่อยู่ในร้านไหน: เปิดร้านใหม่ หรือเข้าร่วมด้วยรหัสเชิญ (และบอกถ้าถูกเอาออกจากร้าน)
struct ChooseView: View {
    @EnvironmentObject private var session: Session
    /// หน้าที่เปิดอยู่ ("register" / "join") · เริ่มจากตัวเลือกที่กดไว้ในหน้าเข้าสู่ระบบ
    @State private var path: [String] = []

    var body: some View {
        NavigationStack(path: $path) {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    if let r = session.me?.removedFrom {
                        VStack(alignment: .leading, spacing: 6) {
                            Text("คุณไม่ได้อยู่ในร้าน \(r.name) แล้ว").font(.kHeadline)
                            Text("เจ้าของร้านเอาบัญชีนี้ออกจากทีมเมื่อ \(BKK.dayTime(r.at)) ถ้าไม่ได้ตั้งใจ บอกเจ้าของร้านให้ส่งรหัสเชิญใหม่").hint()
                        }
                        .card()
                    }
                    Text("เริ่มใช้แบบไหน").font(.kTitle2)
                    NavigationLink(value: "register") { row("storefront", "เปิดร้านใหม่", "กรอกข้อมูล 3 ขั้น ทีมงานตรวจก่อนเปิดรับออเดอร์") }
                    NavigationLink(value: "join") { row("key", "เข้าร่วมร้าน (พนักงาน)", "ใส่รหัสเชิญ 6 ตัวที่เจ้าของร้านส่งให้") }
                    AccountCard()
                }
                .padding(16)
                .frame(maxWidth: 560)
                .frame(maxWidth: .infinity)
            }
            .background(Theme.bgSoft)
            .navigationTitle("กินแถวนี้ ร้านค้า")
            .navigationBarTitleDisplayMode(.inline)
            .navigationDestination(for: String.self) { page in
                if page == "join" { JoinView() } else { RegisterView() }
            }
        }
        .onAppear {
            if let i = session.intent, path.isEmpty {
                path = [i]
                session.intent = nil
            }
        }
    }

    private func row(_ icon: String, _ title: String, _ sub: String) -> some View {
        HStack(spacing: 14) {
            Image(systemName: icon).font(.title3).frame(width: 48, height: 48).foregroundStyle(Theme.brandDark).background(Theme.brandTint, in: Circle())
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.kHeadline).foregroundStyle(Theme.ink)
                Text(sub).hint().multilineTextAlignment(.leading)
            }
            Spacer()
            Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(Theme.muted)
        }
        .card()
    }
}

/// พนักงานใส่รหัสเชิญ → ดูว่าเป็นร้านไหน สิทธิ์อะไร → เข้าร่วม
struct JoinView: View {
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var store: ShopStore
    @State private var code = ""
    @State private var preview: InvitePreview?
    @State private var busy = false
    @State private var error: String?
    @FocusState private var focused: Bool

    private var clean: String { String(code.uppercased().filter { $0.isASCII && ($0.isLetter || $0.isNumber) }.prefix(6)) }

    var body: some View {
        Page(title: "เข้าร่วมร้าน", form: true) {
            if let p = preview {
                HStack(spacing: 12) {
                    RemoteImage(path: p.shop.imageUrl, icon: "storefront").frame(width: 56, height: 56).clipShape(RoundedRectangle(cornerRadius: 12))
                    VStack(alignment: .leading, spacing: 2) {
                        Text(p.shop.name).font(.kHeadline)
                        Text("ชวนคุณเป็น\(ShopRole(rawValue: p.role)?.title ?? "พนักงาน")").font(.kSubheadline).foregroundStyle(Theme.brandDark)
                    }
                }
                .card()
                Section2(title: "ทำอะไรได้บ้าง") {
                    ForEach(can(p.role), id: \.self) { Label($0, systemImage: "checkmark").font(.kSubheadline).foregroundStyle(Theme.ink) }
                    Label("ไม่เห็นยอดเงิน พร้อมเพย์ หรือ Token", systemImage: "xmark").font(.kSubheadline).foregroundStyle(Theme.muted)
                }
                Text("เจ้าของร้านเปลี่ยนสิทธิ์หรือเอาคุณออกจากร้านได้ทุกเมื่อ").hint()
                ErrorBanner(message: error)
                Button("เข้าร่วม \(p.shop.name)") { join() }.buttonStyle(PrimaryButtonStyle()).disabled(busy)
                Button("ไม่ใช่ร้านนี้") { preview = nil }.buttonStyle(SecondaryButtonStyle()).disabled(busy)
            } else {
                Text("ใส่รหัสเชิญ 6 ตัวที่เจ้าของร้านส่งให้").font(.kSubheadline)
                TextField("ABC123", text: $code)
                    .font(.system(size: 34, weight: .bold, design: .monospaced))
                    .multilineTextAlignment(.center)
                    .textInputAutocapitalization(.characters)
                    .autocorrectionDisabled()
                    .focused($focused)
                    .frame(height: 72)
                    .background(Theme.surface, in: RoundedRectangle(cornerRadius: 16))
                    .overlay(RoundedRectangle(cornerRadius: 16).stroke(error == nil ? Theme.line : Theme.bad))
                    .onChange(of: code) { _, v in if v != clean { code = clean } }
                    .accessibilityLabel("รหัสเชิญ")
                ErrorBanner(message: error)
                Text("รหัสใช้ได้ 48 ชั่วโมง และครั้งเดียว · ไม่มีรหัส? ขอจากเจ้าของร้าน (เมนูพนักงานและรหัสเชิญ)").hint()
                Button(busy ? "กำลังตรวจ…" : "ตรวจรหัส") { check() }.buttonStyle(PrimaryButtonStyle()).disabled(busy || clean.count != 6)
            }
        }
        .onAppear { focused = true }
    }

    private func can(_ role: String) -> [String] {
        role == "delivery" ? ["เห็นเฉพาะออเดอร์ที่ร้านมอบให้", "แผนที่จุดส่ง แชทกับลูกค้า", "กดออกไปส่ง / ส่งถึงแล้ว"] : ["ดูและอัปเดตออเดอร์", "กดเมนูหมด", "ตอบแชทลูกค้า"]
    }

    private func check() {
        busy = true
        error = nil
        Task {
            do { preview = try await APIClient.shared.post("/staff/preview", json: ["code": clean]) } catch { self.error = userMessage(error) }
            busy = false
        }
    }

    private func join() {
        busy = true
        error = nil
        Task {
            do {
                try await APIClient.shared.run("POST", "/staff/join", ["code": clean])
                await session.reload()
                await store.load()
            } catch {
                self.error = userMessage(error)
                preview = nil
            }
            busy = false
        }
    }
}

/// สมัครเปิดร้าน 3 ขั้น: ข้อมูลร้าน → รับเงิน → ตำแหน่ง แล้วส่งให้ทีมงานตรวจ
struct RegisterView: View {
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var store: ShopStore
    @State private var step = 0
    @State private var name = ""
    @State private var phone = ""
    @State private var cuisine = ""
    @State private var about = ""
    @State private var pickup = true
    @State private var delivery = false
    @State private var dinein = false
    @State private var ppId = ""
    @State private var ppName = ""
    @State private var pin: Coord?
    @State private var ref = ""
    @State private var busy = false
    @State private var error: String?

    private let steps = ["1. ข้อมูลร้าน", "2. รับเงิน", "3. ตำแหน่ง"]
    private func filled(_ s: String) -> Bool { !s.trimmingCharacters(in: .whitespaces).isEmpty }
    private var canNext: Bool { step == 0 ? filled(name) : step == 1 ? filled(ppId) && filled(ppName) : true }

    var body: some View {
        Page(title: "สมัครเปิดร้าน", form: true) {
            HStack(spacing: 8) {
                ForEach(steps.indices, id: \.self) { i in
                    VStack(alignment: .leading, spacing: 4) {
                        Capsule().fill(i <= step ? Theme.brand : Theme.line).frame(height: 4)
                        Text(steps[i]).font(.kCaption).foregroundStyle(i <= step ? Theme.ink : Theme.muted).lineLimit(1).minimumScaleFactor(0.8)
                    }
                }
            }
            .accessibilityElement(children: .combine)
            ErrorBanner(message: error)
            if step == 0 {
                VStack(alignment: .leading, spacing: 14) {
                    Field(label: "ชื่อร้าน", text: $name, placeholder: "เช่น ข้าวมันไก่ป้าแดง")
                    Field(label: "เบอร์โทรร้าน", text: $phone, placeholder: "08x-xxx-xxxx", keyboard: .phonePad, hint: "ลูกค้าเห็นเบอร์นี้เมื่อสั่งให้ร้านส่ง")
                    CuisinePicker(value: $cuisine)
                    Field(label: "ขายอะไร (สั้น ๆ)", text: $about, placeholder: "เช่น ข้าวมันไก่ ต้ม ทอด")
                    Text("วิธีรับที่ร้านเปิด").font(.kSubheadline.weight(.medium))
                    SwitchRow(title: "รับที่ร้าน", sub: "ลูกค้าบอกรหัสรับ", on: $pickup)
                    SwitchRow(title: "ร้านส่งเอง", sub: "ตั้งค่าส่งตามระยะทีหลัง", on: $delivery)
                    SwitchRow(title: "กินที่ร้าน", sub: "สแกน QR ที่โต๊ะ", on: $dinein)
                }
                .card()
            } else if step == 1 {
                VStack(alignment: .leading, spacing: 14) {
                    Text("ลูกค้าจะโอนเงินเข้าพร้อมเพย์ของร้านโดยตรง แอดมินจะตรวจข้อมูลก่อนร้านขึ้นในแอป").hint()
                    Field(label: "พร้อมเพย์รับเงิน (เบอร์โทรหรือเลขบัตร)", text: $ppId, keyboard: .numberPad)
                    Field(label: "ชื่อบัญชีพร้อมเพย์", text: $ppName)
                }
                .card()
            } else {
                Section2(title: "ตำแหน่งร้าน", note: "แตะแผนที่ตรงร้าน ใช้คิดค่าส่งและปุ่มนำทางของลูกค้า") {
                    PinMap(value: $pin)
                }
                VStack(alignment: .leading, spacing: 10) {
                    Field(label: "รหัสชวนจากร้านเพื่อน (ถ้ามี)", text: $ref, placeholder: "เช่น K7M2QX", hint: "ร้านที่ชวนคุณจะได้ Token เมื่อร้านคุณขายได้ตามเงื่อนไข", caps: .characters)
                    Text("ใส่รูปหน้าร้านและเวลาเปิด-ปิด ได้ในข้อมูลร้านระหว่างรอตรวจ").hint()
                }
                .card()
            }
            HStack(spacing: 10) {
                if step > 0 { Button("ย้อนกลับ") { step -= 1 }.buttonStyle(SecondaryButtonStyle(height: 50)).disabled(busy) }
                Button(step == 0 ? "ถัดไป: ตั้งค่ารับเงิน" : step == 1 ? "ถัดไป: ตำแหน่งร้าน" : busy ? "กำลังส่ง…" : "ส่งให้แอดมินตรวจ") {
                    if step < 2 { step += 1 } else { submit() }
                }
                .buttonStyle(PrimaryButtonStyle())
                .disabled(!canNext || busy)
            }
        }
    }

    private func submit() {
        busy = true
        error = nil
        Task {
            do {
                try await APIClient.shared.run("POST", "/shop", [
                    "name": name, "description": about, "phone": phone, "promptpay_id": ppId, "promptpay_name": ppName,
                    "ref_code": ref, "lat": pin?.lat, "lng": pin?.lng,
                ])
                try? await APIClient.shared.run("PATCH", "/shop", [
                    "cuisine": orNull(cuisine.isEmpty ? nil : cuisine), "accept_pickup": pickup, "accept_delivery": delivery, "accept_dinein": dinein,
                ])
                await session.reload()
                await store.load()
            } catch { self.error = userMessage(error) }
            busy = false
        }
    }
}

struct CuisinePicker: View {
    @Binding var value: String
    var body: some View {
        HStack {
            Text("ประเภทอาหารหลัก").font(.kSubheadline.weight(.medium))
            Spacer()
            Picker("ประเภทอาหารหลัก", selection: $value) {
                Text("ไม่ระบุ").tag("")
                ForEach(cuisines, id: \.self) { Text($0).tag($0) }
            }
            .tint(Theme.brandDark)
        }
    }
}

/// ร้านที่ยังไม่อนุมัติ: สถานะใบสมัคร 3 ขั้น + สิ่งที่เตรียมได้ระหว่างรอ
struct PendingView: View {
    @EnvironmentObject private var store: ShopStore
    @EnvironmentObject private var router: Router
    @State private var items: Int?

    var body: some View {
        Page(title: "สถานะการสมัคร", form: true, refresh: { await store.load() }) {
            if let shop = store.shop {
                Text(shop.name).font(.kTitle2)
                VStack(alignment: .leading, spacing: 6) {
                    Text(title(shop.status)).font(.kHeadline)
                    Text(message(shop.status)).font(.kSubheadline)
                    if let n = shop.adminNote, !n.isEmpty { Text("หมายเหตุจากแอดมิน: \(n)").font(.kSubheadline.weight(.semibold)) }
                }
                .foregroundStyle(shop.status == "rejected" ? Theme.bad : Theme.warn)
                .padding(14)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(shop.status == "rejected" ? Theme.badBg : Theme.warnBg, in: RoundedRectangle(cornerRadius: 16))
                VStack(alignment: .leading, spacing: 14) {
                    stepRow("ส่งใบสมัคร", shop.createdAt.map(BKK.dayTime) ?? "", done: true)
                    stepRow("ทีมงานตรวจข้อมูล", shop.status == "changes_requested" ? "รอคุณแก้ข้อมูล" : "เช็กชื่อบัญชีพร้อมเพย์ ตำแหน่งร้าน และเมนู", done: false)
                    stepRow("เปิดร้าน", "ร้านขึ้นในหน้าแรกของลูกค้าแถว มจพ", done: false)
                }
                .card()
                Text("ระหว่างรอ เตรียมร้านได้เลย").font(.kHeadline)
                prep("ลงเมนูและราคา", items.map { $0 > 0 ? "ลงแล้ว \($0) รายการ" : "ยังไม่ได้ลง" } ?? "", "fork.knife") { router.tab = .menu }
                prep("ตั้งเวลาเปิด-ปิด", shop.hours?.days.contains { !$0.isEmpty } == true ? "ตั้งแล้ว" : "ยังไม่ได้ตั้ง", "clock") { router.open(url: "/shop/settings") }
                prep("ใส่รูปหน้าร้าน", shop.imageUrl != nil ? "ใส่แล้ว" : "ภาพแนวนอน 16:9", "photo") { router.open(url: "/shop/settings") }
                Button("ถามทีมงาน") { router.open(url: "/shop/support") }.buttonStyle(SecondaryButtonStyle())
            }
        }
        .task {
            await store.load()
            if let r: MenuResponse = try? await APIClient.shared.get("/shop/menu") { items = r.items.count }
        }
    }

    private func title(_ s: String) -> String {
        s == "pending" ? "ส่งใบสมัครแล้ว รอทีมงานตรวจ" : s == "changes_requested" ? "แอดมินขอให้แก้ไขข้อมูล" : "ร้านไม่ผ่านการอนุมัติ"
    }

    private func message(_ s: String) -> String {
        s == "pending" ? "เราจะแจ้งผ่านแอปเมื่ออนุมัติ ปกติไม่เกิน 1 วันทำการ" : s == "changes_requested" ? "แก้ตามหมายเหตุแล้วทีมงานจะตรวจอีกครั้ง" : "สอบถามเหตุผลหรือส่งข้อมูลเพิ่มได้ที่ทีมงาน"
    }

    private func stepRow(_ title: String, _ sub: String, done: Bool) -> some View {
        HStack(alignment: .top, spacing: 12) {
            Image(systemName: done ? "checkmark.circle.fill" : "circle").foregroundStyle(done ? Theme.ok : Theme.muted)
            VStack(alignment: .leading, spacing: 1) {
                Text(title).font(.kSubheadline.weight(.semibold))
                if !sub.isEmpty { Text(sub).hint() }
            }
        }
    }

    private func prep(_ title: String, _ sub: String, _ icon: String, _ action: @escaping () -> Void) -> some View {
        Button(action: action) { RowLabel(icon: icon, title: title, sub: sub) }.buttonStyle(RowButtonStyle())
    }
}
