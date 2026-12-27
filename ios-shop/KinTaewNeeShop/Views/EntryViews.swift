import SwiftUI

// หน้าก่อนเข้าร้าน (แบบ docs/design/login): เข้าสู่ระบบ · ข้อกำหนด · ชื่อ · เลือกเปิดร้าน/เข้าร่วมร้าน · ใส่รหัสเชิญ · สมัครเปิดร้าน

struct LoginView: View {
    @EnvironmentObject private var session: Session
    @State private var demoEmail = ""
    @State private var demoPassword = ""
    @State private var email = false
    /// แอนิเมชันเปิดแอปเล่นครั้งเดียวต่อการเปิดแอป (ออกจากระบบแล้วกลับมาไม่เล่นซ้ำ)
    @State private var intro = !LoginView.played
    private static var played = false

    private enum Who: String { case have, register, join }
    private var who: Who { session.intent.flatMap { Who(rawValue: $0) } ?? .have }
    private var mood: PintoMood { session.busy ? .busy : session.loginError != nil ? .error : intro ? .open : .idle }

    var body: some View {
        Group {
            if email { EmailAuthView { email = false } } else { login }
        }
        .onAppear { Self.played = true }
    }

    private var login: some View {
        AuthStage(hero: true, mood: mood, title: "กินแถวนี้ ร้านค้า", sub: "รับออเดอร์ ตอบแชท ดูยอดขาย") {
            AuthWide { wide in
                if wide { Text("เข้าสู่ระบบ").font(.noto(34, .title, .bold)).foregroundStyle(Theme.ink).accessibilityAddTraits(.isHeader) }
                // กดเลือกก่อนเข้าสู่ระบบ · เข้าแล้ว ChooseView เปิดหน้าที่เลือกให้ทันที
                ChoiceTiles(items: [
                    AuthChoice(id: Who.have, icon: "list.clipboard", label: "มีร้านแล้ว"),
                    AuthChoice(id: Who.register, icon: "storefront", label: "เปิดร้านใหม่"),
                    AuthChoice(id: Who.join, icon: "key", label: "เป็นพนักงาน"),
                ], picked: [who]) { session.intent = $0 == .have ? nil : $0.rawValue }
                .disabled(session.busy)
                if let e = session.loginError {
                    AuthAlert(text: e)
                } else {
                    Text(who == .have ? "เข้าแล้วไปหน้าออเดอร์ทันที" : who == .register ? "กรอก 3 ขั้น ทีมงานตรวจก่อนเปิดรับออเดอร์" : "เตรียมรหัสเชิญ 6 ตัวจากเจ้าของร้าน")
                        .font(.kSubheadline).foregroundStyle(Theme.muted).multilineTextAlignment(.center).frame(maxWidth: .infinity)
                }
                Button { Task { await session.signInWithGoogle() } } label: {
                    HStack(spacing: 10) {
                        if !session.busy { GoogleMark() }
                        Text(session.busy ? "กำลังเข้าสู่ระบบ" : session.loginError != nil ? "ลองเข้าด้วย Google อีกครั้ง" : "เข้าด้วย Google")
                    }
                }
                .buttonStyle(AuthButton(busy: session.busy)).disabled(session.busy)
                if session.config?.app?.apple == true, AppleSignIn.available {
                    AppleButton { c in Task { await session.signInWithApple(c) } } onError: { session.loginError = $0 }
                        .disabled(session.busy).opacity(session.busy ? 0.4 : 1)
                }
                // สมัคร/เข้าด้วยอีเมล + รหัสผ่าน (เมื่อเซิร์ฟเวอร์ตั้งผู้ส่งอีเมลแล้ว)
                if session.config?.app?.email == true {
                    Button {
                        intro = false
                        email = true
                    } label: { Label("ใช้อีเมลและรหัสผ่าน", systemImage: "envelope") }
                        .buttonStyle(AuthButton(kind: .line)).disabled(session.busy).opacity(session.busy ? 0.4 : 1)
                }
                AuthFine(site: Config.customerOrigin, lead: "ใช้บัญชีเดียวกับตอนสั่งอาหารได้ ")
                if session.config?.demo == true { demo }
            }
        }
    }

    private var demo: some View {
        DisclosureGroup("บัญชีทดลอง") {
            VStack(spacing: 10) {
                AuthField(label: "อีเมล", text: $demoEmail).textInputAutocapitalization(.never).autocorrectionDisabled()
                AuthField(label: "รหัสผ่าน", text: $demoPassword, secret: true)
                Button("เข้าแบบทดลอง") { Task { await session.signInDemo(email: demoEmail, password: demoPassword) } }
                    .buttonStyle(AuthButton(kind: .line))
                    .disabled(session.busy || demoEmail.isEmpty || demoPassword.isEmpty)
            }
            .padding(.top, 6)
        }
        .font(.kCallout).foregroundStyle(Theme.muted)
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

/// ยอมรับข้อกำหนด: ลูกค้า (บัญชีใหม่/ฉบับใหม่) ร้านค้า (เจ้าของร้านและพนักงาน ครั้งเดียว) หรือทั้งสองฉบับในหน้าเดียว
/// ใช้ข้อความเดิม · ฉบับใหม่ใน docs/design/login ยังเป็นร่าง ห้ามใส่
struct TermsView: View {
    enum Kind { case customer, shop, both }
    let kind: Kind
    @EnvironmentObject private var session: Session
    @State private var accept = false
    @State private var data = false
    @State private var privacy = false
    @State private var promo = false
    /// ระหว่างบันทึกสองฉบับ ใช้หน้าเดิมจนจบ
    @State private var saving: Kind?
    @State private var error: String?

    private var now: Kind { saving ?? kind }
    private var busy: Bool { saving != nil }
    private var update: Bool { now == .customer && session.me?.needs?.terms == "update" }
    private var needsData: Bool { now != .customer }
    private var needsPrivacy: Bool { now != .shop && !update }
    private var ready: Bool { accept && (!needsData || data) && (!needsPrivacy || privacy) }

    var body: some View {
        AuthTerms {
            AuthHead(title: update ? "ข้อกำหนดการใช้งานมีการเปลี่ยนแปลง" : needsData ? "ตกลงกันก่อนเปิดร้าน" : "ตกลงกันก่อนเริ่มใช้",
                     sub: needsData ? "เจ้าของร้านและพนักงานกดครั้งเดียว" : "สรุป 5 ข้อที่ควรรู้")
            Pill(text: "ร่าง · ต้องตรวจข้อความก่อนใช้จริง", tone: .warn)
            if needsData {
                AuthPoint(icon: "fork.knife", title: "ร้านรับผิดชอบอะไร", text: "คุณภาพและความสะอาดของอาหาร ราคาในเมนู และการส่งตามที่รับออเดอร์")
                AuthPoint(icon: "banknote", title: "การรับเงิน", text: "ร้านรับเงินจากลูกค้าเองผ่านบัญชีของร้าน แอปไม่ได้รับเงินแทน")
                AuthPoint(icon: "lock", title: "ข้อมูลลูกค้า", text: "ชื่อและที่ส่งของลูกค้า ใช้ทำและส่งออเดอร์นั้นเท่านั้น ติดต่อลูกค้าผ่านแชตออเดอร์ในแอป")
                AuthPoint(icon: "person.2", title: "บัญชีพนักงาน", text: "เจ้าของร้านเป็นคนเชิญและนำพนักงานออก พนักงานเห็นเฉพาะงานตามสิทธิ์ที่ได้")
                AuthPoint(icon: "nosign", title: "การระงับร้าน", text: "ทีมงานพักร้านได้เมื่อมีการร้องเรียนซ้ำ หรือข้อมูลร้านไม่ตรงจริง")
            } else {
                AuthPoint(icon: "storefront", title: "กินแถวนี้คืออะไร", text: "ที่สั่งอาหารจากร้านหลัง มจพ ร้านเป็นคนทำอาหาร รับเงิน และส่งอาหารเอง")
                AuthPoint(icon: "banknote", title: "การจ่ายเงิน", text: "จ่ายตรงกับร้าน เงินไม่ผ่านแอป เรื่องเงินคืนคุยกับร้าน ทีมงานช่วยประสานได้")
                AuthPoint(icon: "arrow.uturn.backward", title: "การยกเลิก", text: "ยกเลิกเองได้ก่อนร้านรับออเดอร์ หลังจากนั้นติดต่อร้านในแชตออเดอร์")
                AuthPoint(icon: "nosign", title: "สิ่งที่ห้ามทำ", text: "สั่งปลอม รีวิวปลอม หรือใช้บัญชีคนอื่น ทีมงานระงับบัญชีได้")
                AuthPoint(icon: "lock", title: "ข้อมูลของคุณ", text: "เก็บชื่อ อีเมล รูปจาก Google หรือ LINE ที่ส่งประจำ และประวัติออเดอร์ ส่งให้เฉพาะร้านที่คุณสั่ง ขอลบบัญชีได้ที่หน้าบัญชี")
            }
            VStack(alignment: .leading, spacing: 0) {
                link("อ่านฉบับเต็ม", "terms")
                if needsPrivacy { link("อ่านนโยบายความเป็นส่วนตัว", "privacy") }
            }
        } ticks: {
            AuthTick(text: now == .both ? "ฉันอ่านและยอมรับข้อกำหนดการใช้งาน และข้อกำหนดสำหรับร้านค้า" : now == .shop ? "ฉันอ่านและยอมรับข้อกำหนดสำหรับร้านค้า" : "ฉันอ่านและยอมรับข้อกำหนดการใช้งาน", on: $accept)
            if needsData { AuthTick(text: "ฉันจะใช้ข้อมูลลูกค้าเฉพาะเพื่อทำและส่งออเดอร์", on: $data) }
            if needsPrivacy {
                AuthTick(text: "ฉันรับทราบนโยบายความเป็นส่วนตัว", on: $privacy)
                AuthTick(text: "รับข่าวโปรโมชันของร้านแถวนี้", on: $promo, note: "ไม่บังคับ ปิดได้ทุกเมื่อในตั้งค่า")
            }
            if let error { AuthAlert(text: error) }
            Button(ready ? "ยอมรับและไปต่อ" : "ติ๊กข้อที่ต้องยอมรับก่อนไปต่อ") { submit() }
                .buttonStyle(AuthButton(busy: busy)).disabled(!ready || busy).padding(.top, 8)
            Button("ไม่ยอมรับ ออกจากระบบ") { Task { await session.logout() } }
                .buttonStyle(AuthButton(kind: .text)).disabled(busy)
        }
    }

    private func link(_ t: String, _ path: String) -> some View {
        Link(destination: Config.customerOrigin.appendingPathComponent(path)) {
            HStack(spacing: 4) { Text(t); Image(systemName: "chevron.right").font(.system(size: 12, weight: .semibold)) }
                .font(.noto(15, .callout, .semibold)).foregroundStyle(Theme.brandDark).frame(minHeight: 44)
        }
    }

    private func submit() {
        let k = kind
        let news: Bool? = update ? nil : self.promo
        saving = k
        error = nil
        Task {
            do {
                if k != .customer { try await session.acceptShopTerms() }
                if k != .shop { try await session.acceptTerms(promo: news) }
            } catch { self.error = userMessage(error) }
            saving = nil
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

    private func empty(_ s: String) -> Bool { s.trimmingCharacters(in: .whitespaces).isEmpty }

    var body: some View {
        AuthStage(mood: error == nil ? .idle : .error) {
            AuthHead(title: "ชื่อของคุณ", sub: "ใช้แสดงในรายชื่อพนักงาน และตอนคุยกับลูกค้า")
            AuthField(label: "ชื่อเล่น", text: $nickname).textContentType(.nickname)
            AuthField(label: "ชื่อ-นามสกุล", text: $name).textContentType(.name)
            if let error { AuthAlert(text: error) }
            AuthFoot {
                Button("บันทึกและไปต่อ") { save() }.buttonStyle(AuthButton(busy: busy)).disabled(busy || empty(name) || empty(nickname))
            }
        }
        .onAppear {
            name = session.user?.name ?? ""
            nickname = session.user?.nickname ?? ""
        }
    }

    private func save() {
        busy = true
        error = nil
        Task {
            do { try await session.saveProfile(name: name, nickname: nickname) } catch { self.error = userMessage(error) }
            busy = false
        }
    }
}

/// บัญชีที่ยังไม่อยู่ในร้านไหน: เปิดร้านใหม่ หรือเข้าร่วมด้วยรหัสเชิญ (และบอกถ้าถูกเอาออกจากร้าน)
struct ChooseView: View {
    @EnvironmentObject private var session: Session
    /// หน้าที่เปิดอยู่ ("register" / "join") · เริ่มจากตัวเลือกที่กดไว้ในหน้าเข้าสู่ระบบ
    @State private var page: String?
    @State private var deleting = false

    var body: some View {
        Group {
            switch page {
            case "join": JoinView { page = nil }
            case "register": RegisterView { page = nil }
            default: choose
            }
        }
        .onAppear {
            guard let i = session.intent else { return }
            page = i
            session.intent = nil
        }
    }

    private var choose: some View {
        AuthStage(roomy: true) {
            AuthHead(title: "เริ่มแบบไหนดี", sub: "บัญชีนี้ยังไม่ได้อยู่ในร้านไหน")
            if let r = session.me?.removedFrom {
                AuthNote(icon: "info.circle", text: "คุณไม่ได้อยู่ในร้าน \(r.name) แล้ว เจ้าของร้านเอาบัญชีนี้ออกจากทีมเมื่อ \(BKK.dayTime(r.at)) ถ้าไม่ได้ตั้งใจ บอกเจ้าของร้านให้ส่งรหัสเชิญใหม่")
            }
            AuthPair {
                Button { page = "register" } label: { AuthCard(icon: "storefront", title: "เปิดร้านใหม่", text: "กรอก 3 ขั้น ทีมงานตรวจก่อนเปิดรับออเดอร์") }.buttonStyle(.plain)
                Button { page = "join" } label: { AuthCard(icon: "key", title: "เข้าร่วมร้าน", text: "ใช้รหัสเชิญ 6 ตัวจากเจ้าของร้าน") }.buttonStyle(.plain)
            }
            AuthNote(icon: "person.2", text: "เข้าผิดบัญชีหรือเปล่า ตอนนี้ใช้ \(session.user?.email ?? session.user?.name ?? "")").privacySensitive()
            AuthFoot {
                Button("ออกจากระบบ") { Task { await session.logout() } }.buttonStyle(AuthButton(kind: .text))
                Button("ลบบัญชี") { deleting = true }.buttonStyle(AuthButton(kind: .text))
            }
        }
        .sheet(isPresented: $deleting) {
            NavigationStack {
                DeleteAccountPage().toolbar { ToolbarItem(placement: .cancellationAction) { Button("ปิด") { deleting = false } } }
            }
            .solidSheet()
        }
    }
}

/// พนักงานใส่รหัสเชิญ → ดูว่าเป็นร้านไหน สิทธิ์อะไร → เข้าร่วม
struct JoinView: View {
    let onBack: () -> Void
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var store: ShopStore
    @State private var code = ""
    @State private var preview: InvitePreview?
    @State private var joined = false
    @State private var busy = false
    @State private var error: String?

    private let names = ["รหัสเชิญ", "ดูร้าน", "เข้าร่วม"]

    var body: some View {
        if let p = preview, joined {
            AuthDone(title: "เข้าร่วมร้านแล้ว", sub: p.shop.name, button: p.role == "delivery" ? "ไปหน้างานส่ง" : "ไปหน้าออเดอร์", busy: busy) { enter() }
        } else if let p = preview {
            AuthStage(mood: error == nil ? .idle : .error, steps: AuthSteps(names: names, now: 2)) {
                AuthHead(title: "ร้านนี้ใช่ไหม", sub: "ดูร้านและสิ่งที่คุณทำได้ก่อนเข้าร่วม", step: 2, onBack: drop)
                HStack(spacing: 16) {
                    RemoteImage(path: p.shop.imageUrl, icon: "storefront").frame(width: 60, height: 60).clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
                    VStack(alignment: .leading, spacing: 2) {
                        Text(p.shop.name).font(.kTitle3).foregroundStyle(.white)
                        Text("ชวนคุณเป็น\(ShopRole(rawValue: p.role)?.title ?? "พนักงาน")").font(.kCallout).foregroundStyle(Color(hex: 0xF3DDD3))
                    }
                    Spacer(minLength: 0)
                }
                .padding(18).background(Theme.shop, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
                VStack(alignment: .leading, spacing: 14) {
                    ForEach(can(p.role), id: \.self) { line($0, true) }
                    line("ไม่เห็นยอดเงิน พร้อมเพย์ หรือ Token", false)
                }
                Text("เจ้าของร้านเปลี่ยนสิทธิ์หรือเอาคุณออกจากร้านได้ทุกเมื่อ").font(.kSubheadline).foregroundStyle(Theme.muted)
                if let error { AuthAlert(text: error) }
                AuthFoot {
                    Button("เข้าร่วมร้านนี้") { join() }.buttonStyle(AuthButton(busy: busy)).disabled(busy)
                    Button("ไม่ใช่ร้านนี้", action: drop).buttonStyle(AuthButton(kind: .text)).disabled(busy)
                }
            }
            .id("look")
        } else {
            AuthStage(mood: error == nil ? .idle : .error, steps: AuthSteps(names: names, now: 1)) {
                AuthHead(title: "ใส่รหัสเชิญ", sub: "รหัส 6 ตัวที่เจ้าของร้านส่งให้", step: 1, onBack: onBack)
                CodeBoxes(label: "รหัสเชิญ 6 ตัว", code: $code, letters: true)
                if let error { AuthAlert(text: error) }
                AuthNote(icon: "key", text: "รหัสใช้ได้ 48 ชั่วโมง และใช้ได้ครั้งเดียว ถ้าไม่มี ขอจากเจ้าของร้านที่เมนูพนักงาน")
                AuthFoot { Button("ตรวจรหัส") { check() }.buttonStyle(AuthButton(busy: busy)).disabled(busy || code.count != 6) }
            }
            .id("code")
        }
    }

    private func line(_ t: String, _ yes: Bool) -> some View {
        HStack(spacing: 12) {
            Image(systemName: yes ? "checkmark" : "xmark").font(.system(size: 11, weight: .bold)).foregroundStyle(yes ? Theme.brandDark : Theme.muted)
                .frame(width: 26, height: 26).background(yes ? Theme.brandTint : Theme.fill, in: Circle())
            Text(t).font(.kBody).foregroundStyle(yes ? Theme.ink : Theme.muted)
        }
        .accessibilityElement(children: .combine)
    }

    private func can(_ role: String) -> [String] {
        role == "delivery" ? ["เห็นเฉพาะออเดอร์ที่ร้านมอบให้", "แผนที่จุดส่ง แชทกับลูกค้า", "กดออกไปส่ง / ส่งถึงแล้ว"] : ["ดูและอัปเดตออเดอร์", "กดเมนูหมด", "ตอบแชทลูกค้า"]
    }

    private func drop() {
        preview = nil
        error = nil
    }

    private func check() {
        busy = true
        error = nil
        Task {
            do { preview = try await APIClient.shared.post("/staff/preview", json: ["code": code]) } catch { self.error = userMessage(error) }
            busy = false
        }
    }

    private func join() {
        busy = true
        error = nil
        Task {
            // ขึ้นหน้า "เข้าร่วมแล้ว" ก่อน แล้วค่อยโหลดร้านตอนกดไปต่อ (โหลดเลยหน้านี้จะหายไปทันที)
            do {
                try await APIClient.shared.run("POST", "/staff/join", ["code": code])
                joined = true
            } catch {
                preview = nil
                self.error = userMessage(error)
            }
            busy = false
        }
    }

    private func enter() {
        busy = true
        Task {
            await session.reload()
            await store.load()
            busy = false
        }
    }
}

/// สมัครเปิดร้าน 3 ขั้น: ข้อมูลร้าน → รับเงิน → ตำแหน่ง แล้วส่งให้ทีมงานตรวจ · ถอยขั้นแล้วค่าที่กรอกยังอยู่
struct RegisterView: View {
    let onBack: () -> Void
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var store: ShopStore
    @State private var step = 1
    @State private var name = ""
    @State private var phone = ""
    @State private var cuisine = ""
    @State private var about = ""
    @State private var methods: Set<String> = ["accept_pickup"]
    @State private var ppId = ""
    @State private var ppName = ""
    @State private var pin: Coord?
    @State private var ref = ""
    @State private var busy = false
    @State private var error: String?

    private func filled(_ s: String) -> Bool { !s.trimmingCharacters(in: .whitespaces).isEmpty }
    private var ready: Bool { step == 1 ? filled(name) : step == 2 ? filled(ppId) && filled(ppName) : true }

    var body: some View {
        AuthStage(mood: error == nil ? .idle : .error, steps: AuthSteps(names: ["ข้อมูลร้าน", "รับเงิน", "ตำแหน่งร้าน"], now: step), roomy: true) {
            AuthHead(title: ["ร้านของคุณ", "เงินเข้าบัญชีไหน", "ร้านอยู่ตรงไหน"][step - 1], sub: "ขั้นที่ \(step) จาก 3", step: step) { step > 1 ? go(step - 1) : onBack() }
            switch step {
            case 1: info
            case 2: money
            default: place
            }
            if let error { AuthAlert(text: error) }
            AuthFoot {
                Button(["ต่อไป: รับเงิน", "ต่อไป: ตำแหน่งร้าน", "ส่งให้ทีมงานตรวจ"][step - 1]) { if step < 3 { go(step + 1) } else { submit() } }
                    .buttonStyle(AuthButton(busy: busy)).disabled(!ready || busy)
            }
        }
        .id(step)
    }

    @ViewBuilder private var info: some View {
        AuthPair {
            AuthField(label: "ชื่อร้าน", text: $name, hint: "เช่น ข้าวมันไก่ป้าแดง")
            AuthField(label: "เบอร์โทรร้าน", text: $phone, hint: "08x-xxx-xxxx", note: "ลูกค้าเห็นเบอร์นี้เมื่อสั่งให้ร้านส่ง").keyboardType(.phonePad)
        }
        AuthPair {
            CuisineField(value: $cuisine)
            AuthField(label: "ขายอะไร", text: $about, hint: "เช่น ข้าวมันไก่ ต้ม ทอด", optional: true)
        }
        VStack(alignment: .leading, spacing: 8) {
            Text("ลูกค้ารับอาหารแบบไหนได้บ้าง").font(.noto(15, .callout, .semibold)).foregroundStyle(Theme.ink)
            ChoiceTiles(items: [
                AuthChoice(id: "accept_pickup", icon: "bag", label: "รับที่ร้าน"),
                AuthChoice(id: "accept_delivery", icon: "bicycle", label: "ร้านส่งเอง"),
                AuthChoice(id: "accept_dinein", icon: "fork.knife", label: "กินที่ร้าน"),
            ], picked: methods) { if methods.contains($0) { methods.remove($0) } else { methods.insert($0) } }
        }
    }

    @ViewBuilder private var money: some View {
        AuthPair {
            AuthField(label: "พร้อมเพย์", text: $ppId, hint: "เบอร์โทรหรือเลขบัตร").keyboardType(.numberPad)
            AuthField(label: "ชื่อบัญชี", text: $ppName, hint: "ชื่อตามบัญชีธนาคาร")
        }
        VStack(alignment: .leading, spacing: 8) {
            Text("ลูกค้าจะเห็นแบบนี้ตอนจ่าย").font(.kSubheadline).foregroundStyle(Theme.muted)
            HStack(spacing: 14) {
                Image(systemName: "qrcode").font(.system(size: 24)).foregroundStyle(Theme.ink)
                    .frame(width: 48, height: 48).background(Theme.surface, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                VStack(alignment: .leading, spacing: 0) {
                    Text("โอนให้").font(.kSubheadline).foregroundStyle(Theme.muted)
                    Text(filled(ppName) ? ppName : "ชื่อบัญชี").font(.noto(17, .headline, .semibold)).foregroundStyle(Theme.ink)
                }
                Spacer(minLength: 0)
            }
            .padding(16).background(Theme.fill, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
        }
        AuthNote(icon: "lock", text: "เงินเข้าบัญชีร้านโดยตรง ทีมงานตรวจข้อมูลก่อนร้านขึ้นในแอป")
    }

    @ViewBuilder private var place: some View {
        PinMap(value: $pin)
        SignupCodeField(code: $ref)
    }

    private func go(_ n: Int) {
        error = nil
        step = n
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
                    "cuisine": orNull(cuisine.isEmpty ? nil : cuisine), "accept_pickup": methods.contains("accept_pickup"),
                    "accept_delivery": methods.contains("accept_delivery"), "accept_dinein": methods.contains("accept_dinein"),
                ])
                await session.reload()
                await store.load()
            } catch { self.error = userMessage(error) }
            busy = false
        }
    }
}

/// โค้ดตอนเปิดร้าน: โค้ดใช้ฟรีจากทีมงาน หรือรหัสชวนจากร้านเพื่อน
struct SignupCode: Decodable, Equatable {
    let kind: String
    var code: String?
    var months: Int?
}

/// ช่องใส่โค้ด บอกผลทันทีหลังหยุดพิมพ์
private struct SignupCodeField: View {
    @Binding var code: String
    @State private var good: String?
    @State private var bad: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            AuthField(label: "โค้ดจากทีมงานหรือร้านเพื่อน", text: $code, hint: "เช่น K7M2QX", note: good == nil ? "มีผลเมื่อทีมงานอนุมัติร้าน ไม่มีโค้ดเว้นว่างได้" : nil, error: bad, optional: true)
                .textInputAutocapitalization(.characters).autocorrectionDisabled()
            if let good {
                Label(good, systemImage: "checkmark.circle.fill").font(.kSubheadline.weight(.semibold)).foregroundStyle(Theme.ok)
            }
        }
        .task(id: code) { await check() }
    }

    private func check() async {
        good = nil
        bad = nil
        let value = code.trimmingCharacters(in: .whitespaces)
        guard value.count >= 4, (try? await Task.sleep(nanoseconds: 500_000_000)) != nil else { return }
        do {
            let r: SignupCode = try await APIClient.shared.post("/shop/code-check", json: ["ref_code": value])
            if !Task.isCancelled { good = r.kind == "free" ? "ใช้ได้ ฟรีค่าบริการ \(r.months ?? 0) เดือน" : "ใช้ได้ เป็นรหัสชวนจากร้านเพื่อน" }
        } catch {
            if !Task.isCancelled { bad = userMessage(error) }
        }
    }
}

/// หน้ารออนุมัติ: โค้ดที่ใช้อยู่ หรือใส่โค้ดที่ลืมใส่ตอนสมัคร
private struct PendingCode: View {
    private struct Reply: Decodable { let code: SignupCode? }
    @State private var loaded = false
    @State private var now: SignupCode?
    @State private var editing = false
    @State private var value = ""
    @State private var busy = false
    @State private var error: String?

    var body: some View {
        VStack(spacing: 0) {
            if loaded {
                VStack(alignment: .leading, spacing: 12) {
                    Text("โค้ดตอนเปิดร้าน").font(.kHeadline)
                    if let now, !editing {
                        HStack(spacing: 12) {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(now.kind == "free" ? "ฟรีค่าบริการ \(now.months ?? 0) เดือน" : "ร้านเพื่อนชวนมา").font(.kSubheadline.weight(.semibold))
                                Text([now.code, "มีผลเมื่อทีมงานอนุมัติร้าน"].compactMap { $0 }.joined(separator: " · ")).hint()
                            }
                            Spacer(minLength: 0)
                            Button("เปลี่ยนโค้ด") { editing = true }.font(.kSubheadline.weight(.semibold)).frame(minHeight: 44)
                        }
                    } else {
                        SignupCodeField(code: $value)
                        if let error { Text(error).font(.kSubheadline).foregroundStyle(Theme.bad) }
                        Button("ใช้โค้ดนี้") { save() }.buttonStyle(SecondaryButtonStyle())
                            .disabled(busy || value.trimmingCharacters(in: .whitespaces).count < 4)
                        if editing { Button("ใช้โค้ดเดิม") { editing = false }.font(.kSubheadline).frame(minHeight: 44) }
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading).card()
            }
        }
        .task {
            if let r: Reply = try? await APIClient.shared.get("/shop/signup-code") {
                now = r.code
                loaded = true
            }
        }
    }

    private func save() {
        busy = true
        error = nil
        Task {
            do {
                let r: Reply = try await APIClient.shared.call("PUT", "/shop/signup-code", ["ref_code": value])
                now = r.code
                editing = false
                value = ""
            } catch { self.error = userMessage(error) }
            busy = false
        }
    }
}

/// ประเภทอาหารหลักตอนสมัครร้าน
private struct CuisineField: View {
    @Binding var value: String
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("ประเภทอาหารหลัก").font(.noto(15, .callout, .semibold)).foregroundStyle(Theme.ink).accessibilityHidden(true)
            Menu {
                Picker("ประเภทอาหารหลัก", selection: $value) {
                    Text("ไม่ระบุ").tag("")
                    ForEach(cuisines, id: \.self) { Text($0).tag($0) }
                }
            } label: {
                HStack {
                    Text(value.isEmpty ? "เลือก" : value).font(.noto(17, .body)).foregroundStyle(value.isEmpty ? Theme.muted : Theme.ink)
                    Spacer()
                    Image(systemName: "chevron.down").font(.system(size: 14, weight: .semibold)).foregroundStyle(Theme.muted)
                }
                .padding(.horizontal, 16).frame(minHeight: 56)
                .background(Theme.surface, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                .overlay { RoundedRectangle(cornerRadius: 16, style: .continuous).strokeBorder(Theme.muted.opacity(0.4)) }
                .contentShape(Rectangle())
            }
            .accessibilityLabel("ประเภทอาหารหลัก \(value.isEmpty ? "ยังไม่เลือก" : value)")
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
                HStack(spacing: 16) {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(shop.name).font(.kSubheadline).foregroundStyle(Color(hex: 0xF3DDD3))
                        Text(title(shop.status)).font(.kTitle).foregroundStyle(.white).accessibilityAddTraits(.isHeader)
                        Text(message(shop.status)).font(.kSubheadline).foregroundStyle(Color(hex: 0xF3DDD3))
                    }
                    Spacer(minLength: 0)
                    PintoMark(mood: shop.status == "pending" ? .wait : shop.status == "rejected" ? .error : .still, height: 100)
                }
                .padding(22)
                .background(Theme.shop, in: RoundedRectangle(cornerRadius: 28, style: .continuous))
                if let n = shop.adminNote, !n.isEmpty {
                    Text("หมายเหตุจากแอดมิน: \(n)").font(.kSubheadline.weight(.semibold))
                        .foregroundStyle(shop.status == "rejected" ? Theme.bad : Theme.warn)
                        .padding(14).frame(maxWidth: .infinity, alignment: .leading)
                        .background(shop.status == "rejected" ? Theme.badBg : Theme.warnBg, in: RoundedRectangle(cornerRadius: 16))
                }
                VStack(alignment: .leading, spacing: 14) {
                    stepRow("ส่งใบสมัคร", shop.createdAt.map(BKK.dayTime) ?? "", done: true)
                    stepRow("ทีมงานตรวจข้อมูล", shop.status == "changes_requested" ? "รอคุณแก้ข้อมูล" : "เช็กชื่อบัญชีพร้อมเพย์ ตำแหน่งร้าน และเมนู", done: false)
                    stepRow("เปิดร้าน", "ร้านขึ้นในหน้าแรกของลูกค้าแถว มจพ", done: false)
                }
                .card()
                if shop.status != "rejected" { PendingCode() }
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
        s == "pending" ? "กำลังตรวจร้าน" : s == "changes_requested" ? "แอดมินขอให้แก้ไขข้อมูล" : "ร้านไม่ผ่านการอนุมัติ"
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
