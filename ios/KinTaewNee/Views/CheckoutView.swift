import SwiftUI

/// ตะกร้า + เลือกวิธีรับ + วิธีจ่าย + โค้ดส่วนลด → ราคาจริงจาก POST /quote → สร้างออเดอร์ POST /orders
struct CheckoutView: View {
    let shopId: String
    @EnvironmentObject var cart: CartStore
    @EnvironmentObject private var orders: OrdersStore
    @EnvironmentObject var session: Session
    @Environment(\.screen) var screen
    @StateObject var loc = LocationProvider()
    @State var data: ShopDetail?
    @State var method = ""
    @State var payMethod = "promptpay"
    @State var note = ""
    @State var phone = ""
    @State var table = ""
    @State var codeInput = ""
    @State var code: String?
    @State var codes: [PublicCode] = []
    @State var quote: Quote?
    @State var quoteError: String?
    @State var error: String?
    @StateObject var press = Press()
    @State var showLogin = false
    @State var placed: String?
    // ข้อมูลการกิน: ลูกค้าเลือกเองทุกออเดอร์ว่าจะส่งให้ร้านไหม (ค่าเริ่มต้นไม่ส่ง)
    @State var diet = DietInfo()
    @State var sendDiet = false
    /// ที่อยู่ที่บันทึกไว้ (/account/addresses) · addrId nil = ใช้ตำแหน่งปัจจุบัน
    @State var addresses: [SavedAddress] = []
    @State var addrId: String?
    /// หมุดที่เลื่อนแผนที่ปักเอง (มาก่อนตำแหน่งปัจจุบัน)
    @State var picked: MapPoint?
    // นัดเวลารับ (ร้านเปิดช่วงนัดรับ + รับที่ร้าน)
    @State var whenSlot = false
    @State var slots: [PickupSlot]?
    @State var slotAt: Int?
    var slotsOn: Bool { method == "pickup" && data?.shop.pickupSlots == true }

    var lines: [CartLine] { cart.lines(shopId) }
    var savedAddress: SavedAddress? { addresses.first { $0.id == addrId } }
    var pin: (lat: Double, lng: Double)? {
        if let a = savedAddress { return (a.lat, a.lng) }
        if let picked { return (picked.lat, picked.lng) }
        return loc.location.map { ($0.coordinate.latitude, $0.coordinate.longitude) }
    }
    var payshopOK: Bool { method != "delivery" && (data?.shop.payshopAllowed(method) ?? false) }
    var canOrder: Bool {
        !lines.isEmpty && !method.isEmpty && quote != nil && quoteError == nil &&
            (method != "delivery" || (pin != nil && phone.filter(\.isNumber).count >= 9)) &&
            (method != "dinein" || !table.trimmingCharacters(in: .whitespaces).isEmpty) &&
            (!slotsOn || !whenSlot || slotAt != nil)
    }
    /// เปลี่ยนเมื่อไหร่ขอราคาใหม่
    var quoteKey: String {
        "\(method)|\(payMethod)|\(code ?? "")|\(pin.map { "\($0.lat),\($0.lng)" } ?? "")|\(lines.map { "\($0.key)x\($0.qty)" }.joined(separator: ";"))"
    }

    @State private var searches = 0
    /// มือถือ: หน้าปักหมุดที่ส่ง และแผ่นเลือกเวลารับ
    @State var addressOpen = false
    @State var slotsOpen = false

    init(shopId: String) { self.shopId = shopId }

    var body: some View {
        Group {
            if screen.pane >= 700 && !lines.isEmpty {
                // จอกว้าง: วิธีรับและวิธีจ่ายอยู่ซ้าย รายการกับยอดรวมค้างอยู่ขวา
                HStack(spacing: 0) {
                    Form {
                        methodSection
                        paySection
                        dietSection
                    }
                    .showsPicker(on: searches)
                    Rectangle().fill(Theme.line).frame(width: 1).ignoresSafeArea()
                    Form {
                        cartSection
                        codeSection
                        totalSection
                        if let error { Section { ErrorBanner(message: error) } }
                    }
                    .safeAreaInset(edge: .bottom) { orderButton }
                    .frame(width: screen.pane < 900 ? 340 : 420)
                }
                .frame(maxWidth: 1240)
                .frame(maxWidth: .infinity)
                .background(Color(uiColor: .systemGroupedBackground))
            } else if !screen.wide {
                phoneCart
            } else {
                Form {
                    if lines.isEmpty {
                        Section { Text("ตะกร้าว่าง").foregroundStyle(Theme.muted) }
                    } else {
                        cartSection
                        methodSection
                        paySection
                        codeSection
                        dietSection
                        totalSection
                    }
                    if let error { Section { ErrorBanner(message: error) } }
                }
                .showsPicker(on: searches)
                .safeAreaInset(edge: .bottom) { orderButton }
                .readable()
            }
        }
        .navigationTitle(data?.shop.name ?? "ตะกร้า")
        .navigationBarTitleDisplayMode(.inline)
        .task { await loadShop() }
        .task(id: session.user?.id) {
            guard session.isLoggedIn else { return }
            diet = await DietStore.load() ?? DietInfo()
            addresses = (try? await APIClient.shared.getIfAvailable("/account/addresses", as: AddressesResponse.self))?.addresses ?? []
            if method == "delivery" { pickDefaultAddress() }
        }
        .task(id: quoteKey) { await loadQuote() }
        .task(id: "\(slotsOn)|\(whenSlot)") {
            guard slotsOn, whenSlot else { return }
            slots = nil
            slots = (try? await APIClient.shared.get("/shops/\(shopId)/slots", as: SlotsResponse.self).slots) ?? []
        }
        .onChange(of: method) { _, m in
            if !payshopOK { payMethod = "promptpay" }
            if m == "delivery" { pickDefaultAddress() }
            if m == "delivery" && note.isEmpty { note = session.user?.homeNote ?? "" }
        }
        .onChange(of: addrId) { _, _ in
            if let a = savedAddress { note = Self.noteText(a) }
        }
        .sheet(isPresented: $showLogin) { LoginView() }
        .sensoryFeedback(.success, trigger: placed) { _, new in new != nil }
        .sensoryFeedback(.error, trigger: error) { _, new in new != nil }
        .navigationDestination(item: $placed) { id in OrderView(orderId: id) }
    }

    @ViewBuilder private var orderButton: some View {
        if !lines.isEmpty {
            Button {
                Task { await placeOrder() }
            } label: {
                PressLabel(title: !session.isLoggedIn ? "เข้าสู่ระบบเพื่อสั่ง" : payMethod == "payshop" ? "ไปจ่ายในเป๋าตัง" : "ไปจ่ายเงิน", busyText: "กำลังสร้างออเดอร์…", phase: press.phase)
            }
            .buttonStyle(PrimaryButtonStyle(orange: true))
            .disabled(!press.busy && session.isLoggedIn && !canOrder)
            .padding()
            .background(.bar)
        }
    }

    /// ย้ายหมุดมาที่ตำแหน่งปัจจุบัน
    func usePhone() {
        picked = nil
        loc.request()
    }

    /// ยังไม่ได้ปักหมุดและยังไม่ได้เลือก → ใช้ที่อยู่ค่าเริ่มต้น (หรือที่แรก)
    func pickDefaultAddress() {
        guard addrId == nil, loc.location == nil, !addresses.isEmpty else { return }
        addrId = (addresses.first { $0.isDefault == true } ?? addresses[0]).id
    }

    static func noteText(_ a: SavedAddress) -> String {
        [a.label, a.note ?? ""].filter { !$0.isEmpty }.joined(separator: " · ")
    }

    // MARK: - ส่วนต่าง ๆ

    private var cartSection: some View {
        Section("รายการ") {
            ForEach(lines) { l in
                HStack(alignment: .top) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(l.name)
                        if !l.choiceText.isEmpty { Text(l.choiceText).font(.kFootnote).foregroundStyle(Theme.muted) }
                        if !l.note.isEmpty { Text("หมายเหตุ: \(l.note)").font(.kFootnote).foregroundStyle(Theme.muted) }
                        SoftPrice(value: l.unitPrice * l.qty).font(.kSubheadline).foregroundStyle(Theme.ink)
                    }
                    Spacer()
                    Stepper("\(l.qty)", value: Binding(get: { l.qty }, set: { q in
                        // เหลือ 0 = แถวจางหาย แล้วแถวล่างเลื่อนขึ้นปิดช่อง
                        withAnimation(Motion.out(0.3)) { cart.setQty(shopId: shopId, key: l.key, qty: q) }
                    }), in: 0...50)
                        .fixedSize()
                        .accessibilityLabel("จำนวน \(l.name)")
                }
            }
        }
    }

    private var methodSection: some View {
        Section("วิธีรับอาหาร") {
            if let m = data?.shop.methods {
                Picker("วิธีรับ", selection: $method) {
                    if m.pickup { Text("รับที่ร้าน").tag("pickup") }
                    if m.delivery { Text("ร้านส่ง").tag("delivery") }
                    if m.dinein { Text("กินที่ร้าน").tag("dinein") }
                }
                .pickerStyle(.segmented)
            }
            switch method {
            case "delivery":
                if !addresses.isEmpty {
                    Picker("ที่อยู่ที่บันทึกไว้", selection: $addrId) {
                        ForEach(addresses) { a in Text(a.label).tag(Optional(a.id)) }
                        Text("ปักหมุดเอง").tag(String?.none)
                    }
                    .pickerStyle(.navigationLink)
                }
                if let a = savedAddress {
                    PlaceMap(point: MapPoint(lat: a.lat, lng: a.lng), label: "แผนที่จุดส่ง \(a.label)", height: 200)
                        .id(a.id)
                        .listRowSeparator(.hidden)
                } else {
                    PinPicker(point: pin.map { MapPoint(lat: $0.lat, lng: $0.lng) }, onLocate: usePhone, onSearch: { searches += 1 }) { picked = $0 }
                        .id(PinPicker.row)
                        .listRowSeparator(.hidden)
                    pinStatus(set: pin != nil)
                    if let e = loc.error { Text(e).font(.kFootnote).foregroundStyle(Theme.bad) }
                }
                TextField("รายละเอียดที่ส่ง เช่น หอ 3 ห้อง 512", text: $note)
                TextField("เบอร์โทรให้ร้านติดต่อ", text: $phone).keyboardType(.phonePad)
                if let d = data?.shop.delivery?.text, !d.isEmpty { Text(d).font(.kFootnote).foregroundStyle(Theme.muted) }
            case "dinein":
                TextField("เลขโต๊ะ", text: $table)
            case "pickup":
                if slotsOn {
                    Picker("รับเมื่อไหร่", selection: $whenSlot) {
                        Text("รับเร็วที่สุด").tag(false)
                        Text("นัดเวลารับ").tag(true)
                    }
                    .pickerStyle(.segmented)
                }
                if slotsOn && whenSlot {
                    if let l = slots {
                        if l.isEmpty {
                            Text("วันนี้ไม่มีช่วงนัดรับที่ว่างแล้ว").font(.kSubheadline).foregroundStyle(Theme.muted)
                        } else {
                            ScrollView(.horizontal, showsIndicators: false) {
                                HStack(spacing: 8) {
                                    ForEach(l, id: \.at) { sl in
                                        let on = slotAt == sl.at
                                        Button { slotAt = sl.at } label: {
                                            VStack(spacing: 2) {
                                                Text(timeText(sl.at)).font(.kSubheadline.weight(.semibold))
                                                Text(sl.left <= 0 ? "เต็มแล้ว" : "เหลือ \(sl.left) ที่").font(.kCaption)
                                            }
                                            .padding(.horizontal, 14).padding(.vertical, 8)
                                            .foregroundStyle(on ? Theme.onInk : sl.left <= 0 ? Theme.muted : Theme.ink)
                                            .background(on ? Theme.ink : Theme.bgSoft, in: RoundedRectangle(cornerRadius: 12))
                                        }
                                        .buttonStyle(.plain)
                                        .disabled(sl.left <= 0)
                                    }
                                }
                            }
                        }
                    } else { ProgressView() }
                } else {
                    Text("รับเร็วที่สุด · ร้านทำประมาณ \(data?.shop.waitMinutes ?? 0) นาที").font(.kSubheadline).foregroundStyle(Theme.muted)
                }
                TextField("หมายเหตุถึงร้าน (ไม่บังคับ)", text: $note)
            default:
                EmptyView()
            }
        }
    }

    private var paySection: some View {
        Section("วิธีจ่าย") {
            Picker("วิธีจ่าย", selection: $payMethod) {
                Text("พร้อมเพย์ + แนบสลิป").tag("promptpay")
                if payshopOK { Text("จ่ายตรงกับร้าน (เป๋าตัง)").tag("payshop") }
            }
            .pickerStyle(.inline)
            .labelsHidden()
            if payMethod == "payshop" {
                Text("สแกน QR ถุงเงินของร้านในแอปเป๋าตัง ใช้สิทธิรัฐได้ตามรอบของรัฐ").font(.kFootnote).foregroundStyle(Theme.muted)
            }
        }
    }

    private var codeSection: some View {
        Section("โค้ดส่วนลด") {
            if let code {
                HStack {
                    Label(code, systemImage: "ticket.fill").foregroundStyle(Theme.ink)
                    Spacer()
                    Button("เอาออก") { self.code = nil }
                }
            } else {
                HStack {
                    TextField("กรอกโค้ด", text: $codeInput)
                        .textInputAutocapitalization(.characters)
                        .autocorrectionDisabled()
                    Button("ใช้โค้ด") { code = codeInput.trimmingCharacters(in: .whitespaces).uppercased() }
                        .disabled(codeInput.trimmingCharacters(in: .whitespaces).isEmpty)
                }
                ForEach(codes) { c in
                    Button { code = c.code } label: {
                        VStack(alignment: .leading) {
                            Text(c.code).font(.kSubheadline.bold())
                            Text(c.description).font(.kFootnote).foregroundStyle(Theme.muted)
                        }
                    }
                }
            }
            if let e = quote?.discountError { Text(e).font(.kFootnote).foregroundStyle(Theme.bad) }
        }
    }

    private var totalSection: some View {
        Section {
            if let q = quote {
                HStack { Text("ค่าอาหาร"); Spacer(); SoftPrice(value: q.subtotal) }
                ForEach(q.promos ?? [], id: \.id) { p in row(p.name, "-\(baht(p.amount))") }
                if method == "delivery" { row("ค่าส่ง", q.freeDelivery == true ? "ส่งฟรี" : baht(q.deliveryFee)) }
                if q.discount > 0 { row("ส่วนลด \(q.discountCode ?? "")", "-\(baht(q.discount))") }
                HStack {
                    Text("รวม").font(.kHeadline)
                    Spacer()
                    SoftPrice(value: q.total).font(.kTitle3.bold()).foregroundStyle(Theme.ink)
                }
            } else if let quoteError {
                Text(quoteError).foregroundStyle(Theme.bad)
            } else if method == "delivery" && pin == nil {
                Text("ปักหมุดที่ส่งก่อน จึงจะคิดค่าส่งได้").foregroundStyle(Theme.muted)
            } else {
                ProgressView()
            }
        }
    }

    private func row(_ a: String, _ b: String) -> some View {
        HStack { Text(a); Spacer(); Text(b) }
    }

    // MARK: - ข้อมูล

    private func loadShop() async {
        do {
            let d: ShopDetail = try await APIClient.shared.get("/shops/\(shopId)")
            data = d
            if method.isEmpty {
                let m = d.shop.methods
                method = m.pickup ? "pickup" : m.delivery ? "delivery" : m.dinein ? "dinein" : ""
            }
            codes = (try? await APIClient.shared.get("/shops/\(shopId)/codes", as: CodesResponse.self).codes) ?? []
        } catch {
            self.error = error.localizedDescription
        }
    }

    func requestBody(extra: [String: Any?] = [:]) -> [String: Any?] {
        var b: [String: Any?] = [
            "shopId": shopId,
            "items": cart.payload(shopId),
            "method": method,
            "payMethod": payMethod,
            "discountCode": code,
        ]
        if method == "delivery", let pin { b["lat"] = pin.lat; b["lng"] = pin.lng }
        for (k, v) in extra { b[k] = v }
        return b
    }

    private func loadQuote() async {
        guard !method.isEmpty, !lines.isEmpty else { return }
        if method == "delivery" && pin == nil { quote = nil; quoteError = nil; return }
        try? await Task.sleep(nanoseconds: 250_000_000)
        if Task.isCancelled { return }
        do {
            quote = try await APIClient.shared.post("/quote", json: requestBody())
            quoteError = nil
        } catch {
            quote = nil
            quoteError = error.localizedDescription
        }
    }

    @ViewBuilder private var dietSection: some View {
        if !diet.isEmpty {
            Section {
                Toggle(isOn: $sendDiet) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("ส่งข้อมูลการกินให้ร้าน")
                        Text(diet.text).font(.kFootnote).foregroundStyle(Theme.muted)
                    }
                }
                .tint(Theme.brand)
            } footer: {
                Text("แก้ข้อมูลการกินได้ที่ บัญชี > ข้อมูลการกิน")
            }
        }
    }

    func placeOrder() async {
        guard session.isLoggedIn else { showLogin = true; return }
        guard !press.busy else { return }
        error = nil
        do {
            let body = requestBody(extra: [
                "phone": method == "delivery" ? phone : nil,
                "note": note.isEmpty ? nil : note,
                "tableLabel": method == "dinein" ? table : nil,
                "tableSession": method == "dinein" ? TableSession.id(for: shopId, label: table) : nil,
                "pickupAt": slotsOn && whenSlot ? slotAt : nil,
                "sendDiet": sendDiet && !diet.isEmpty ? true : nil,
                // เข้าร้านจากการ์ดโฆษณาภายใน 2 ชม. → เซิร์ฟเวอร์คิดค่าโฆษณาร้านเมื่อออเดอร์สำเร็จ
                "fromAd": Ads.cameFromAd(shopId) ? true : nil,
            ])
            guard let r = try await press.run({ try await APIClient.shared.post("/orders", json: body, as: CreatedOrder.self) }) else { return }
            if Ads.cameFromAd(shopId) { Ads.clearFromAd() }
            cart.clear(shopId)
            orders.poke()
            placed = r.id
        } catch let e as APIError where e.needs {
            // ยังไม่ได้ยอมรับข้อกำหนด/กรอกชื่อ → โหลดบัญชีใหม่ แล้วหน้านั้นจะขึ้นให้ทำ (ตะกร้ายังอยู่)
            await session.reload()
        } catch {
            self.error = error.localizedDescription
            Sounds.shared.play(.error)
        }
    }
}

/// รอบโต๊ะ (กินที่ร้าน สั่งเพิ่มหลายรอบ) เก็บในเครื่อง 4 ชม. เหมือน src/lib/table.ts
enum TableSession {
    static func id(for shopId: String, label: String) -> String {
        let key = "ktn.table.\(shopId)"
        let d = UserDefaults.standard
        if let saved = d.dictionary(forKey: key),
           saved["label"] as? String == label,
           let at = saved["at"] as? Double, Date().timeIntervalSince1970 - at < 4 * 3600,
           let sid = saved["sid"] as? String {
            return sid
        }
        let sid = UUID().uuidString.lowercased()
        d.set(["label": label, "sid": sid, "at": Date().timeIntervalSince1970], forKey: key)
        return sid
    }
}
