import SwiftUI

/// ตะกร้า + เลือกวิธีรับ + วิธีจ่าย + โค้ดส่วนลด → ราคาจริงจาก POST /quote → สร้างออเดอร์ POST /orders
struct CheckoutView: View {
    let shopId: String
    /// จอกว้าง: ตะกร้าและการสั่งเป็นช่องขวาของหน้าร้าน (แบบ C2-Shop)
    var panel: Bool
    @EnvironmentObject var cart: CartStore
    @EnvironmentObject private var orders: OrdersStore
    @EnvironmentObject var session: Session
    @Environment(\.screen) var screen
    @StateObject var loc = LocationProvider()
    @State var data: ShopDetail?
    @State var method = ""
    @State var payMethod = "promptpay"
    @State var note = ""
    @StateObject private var namer = PlaceNamer()
    /// ชื่อจุดส่งมาจากไหน (หน้าที่อยู่ของมือถือบอกมา)
    @State var placeBy: PlaceNamer.Source?
    @State var phone = ""
    /// เบอร์ที่จำไว้ในบัญชี · แก้เบอร์ในช่องแล้ว ช่องติ๊ก "จำเบอร์นี้" ขึ้นอีกครั้ง
    @State var savedPhone: String?
    @State var keepPhone = false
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

    init(shopId: String, panel: Bool = false) { self.shopId = shopId; self.panel = panel }

    @State private var sheet: PanelSheet?
    private enum PanelSheet: String, Identifiable {
        case place, code
        var id: String { rawValue }
    }

    private var form: some View {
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
        .navigationTitle(data?.shop.name ?? "ตะกร้า")
        .navigationBarTitleDisplayMode(.inline)
        .safeAreaInset(edge: .bottom) {
            if !lines.isEmpty {
                Button {
                    Task { await placeOrder() }
                } label: {
                    PressLabel(title: !session.isLoggedIn ? "เข้าสู่ระบบเพื่อสั่ง" : quote?.total == 0 ? "สั่งเลย" : payMethod == "payshop" ? "ไปจ่ายในเป๋าตัง" : "ไปจ่ายเงิน", busyText: "กำลังสร้างออเดอร์…", phase: press.phase)
                }
                .buttonStyle(PrimaryButtonStyle(orange: true))
                .disabled(!press.busy && session.isLoggedIn && !canOrder)
                .padding()
                .background(.bar)
            }
        }
    }

    var body: some View {
        Group { if panel { panelBody } else if screen.wide { form } else { phoneCart } }
        .task { await loadShop() }
        .notePage("ตะกร้า")
        // โค้ดที่กด "ใช้" มาจากหน้าร้าน · เอาออกหรือเปลี่ยนที่นี่ หน้าร้านเปลี่ยนตาม
        .onAppear { if code == nil { code = cart.code(shopId) } }
        .onChange(of: code) { _, c in cart.useCode(shopId, c) }
        .task(id: session.user?.id) {
            guard session.isLoggedIn else { return }
            diet = await DietStore.load() ?? DietInfo()
            addresses = (try? await APIClient.shared.getIfAvailable("/account/addresses", as: AddressesResponse.self))?.addresses ?? []
            if method == "delivery" { pickDefaultAddress() }
            savedPhone = await SavedPhone.load()
            if phone.isEmpty, let savedPhone { phone = savedPhone }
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

    /// "ชื่อหอ · ชั้น ห้อง" เก็บเป็นข้อความเดียว แยกช่องพิมพ์ (รูปแบบเดียวกับเว็บ shared/drop-note.ts)
    private var dropParts: (name: String, more: String) {
        guard let r = note.range(of: " · ") else { return (note, "") }
        return (String(note[..<r.lowerBound]), String(note[r.upperBound...]))
    }
    private func setDrop(_ name: String, _ more: String) { note = more.isEmpty ? name : "\(name) · \(more)" }
    var dropName: Binding<String> { Binding(get: { dropParts.name }, set: { setDrop($0, dropParts.more) }) }
    var dropMore: Binding<String> { Binding(get: { dropParts.more }, set: { setDrop(dropParts.name, $0) }) }

    static func noteText(_ a: SavedAddress) -> String {
        [a.placeName, a.note ?? ""].filter { !$0.isEmpty }.joined(separator: " · ")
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
                    PinPicker(point: pin.map { MapPoint(lat: $0.lat, lng: $0.lng) }, onLocate: usePhone, onSearch: { searches += 1 }, onName: { name, at in
                        dropName.wrappedValue = name
                        namer.choose(name, at: at)
                    }) { picked = $0 }
                        .id(PinPicker.row)
                        .task(id: pin.map { "\($0.lat),\($0.lng)" }) {
                            guard let pin else { return }
                            placeBy = nil
                            if let name = await namer.moved(to: MapPoint(lat: pin.lat, lng: pin.lng), name: dropName.wrappedValue) { dropName.wrappedValue = name }
                        }
                        .listRowSeparator(.hidden)
                    pinStatus(set: pin != nil)
                    if let e = loc.error { Text(e).font(.kFootnote).foregroundStyle(Theme.bad) }
                }
                TextField("ชื่อหอ ตึก หรือสถานที่", text: dropName)
                if savedAddress == nil {
                    NearNames(list: namer.near, name: dropName.wrappedValue) { p in
                        dropName.wrappedValue = p.name
                        namer.choose(p.name, at: MapPoint(lat: p.lat, lng: p.lng))
                    }
                }
                TextField("ชั้น ห้อง หรือจุดสังเกต (ไม่บังคับ)", text: dropMore)
                TextField("เบอร์โทรให้ร้านติดต่อ", text: $phone).keyboardType(.phonePad)
                KeepPhone(phone: phone, saved: savedPhone, on: $keepPhone)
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
                    Text("รับเร็วที่สุด · \(data?.shop.queueText ?? "")").font(.kSubheadline).foregroundStyle(Theme.muted)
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
        // เน็ตสะดุด: ลองใหม่เองจนกว่าจะได้ (ปุ่มไปจ่ายเงินจะไม่ค้างเทา) · ตะกร้าเปลี่ยนแล้วรอบนี้ถูกยกเลิกเอง
        var wait = 2.0
        while !Task.isCancelled {
            do {
                quote = try await APIClient.shared.post("/quote", json: requestBody())
                quoteError = nil
                return
            } catch {
                if Task.isCancelled { return }
                quote = nil
                quoteError = error.localizedDescription
                guard (error as? APIError)?.status == 0 else { return }
            }
            try? await Task.sleep(nanoseconds: UInt64(wait * 1_000_000_000))
            wait = min(wait * 2, 15)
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
                "savePhone": method == "delivery" && keepPhone && SavedPhone.asks(phone, saved: savedPhone) ? true : nil,
                "note": note.isEmpty ? nil : note,
                "placeBy": method == "delivery" && savedAddress == nil ? (placeBy ?? namer.source(of: dropName.wrappedValue))?.rawValue : nil,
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

// MARK: - จอกว้าง: ช่องขวาของหน้าร้าน

extension CheckoutView {
    private var panelBody: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text("ตะกร้า").font(.b(20, .bold)).foregroundStyle(Theme.ink).accessibilityAddTraits(.isHeader)
                Spacer()
                if !lines.isEmpty { Button("ล้าง") { withAnimation(Motion.out(0.3)) { cart.clear(shopId) } }.font(.b(14, .semibold)).foregroundStyle(Theme.muted) }
            }
            .frame(minHeight: 30)
            if lines.isEmpty {
                VStack(spacing: 10) {
                    Image(systemName: "bag").font(.system(size: 30))
                    Text(data?.shop.isOpen == false ? "ร้านปิดอยู่ ยังสั่งไม่ได้" : "แตะ + ที่เมนูเพื่อใส่ตะกร้า").font(.kSubheadline)
                }
                .foregroundStyle(Theme.muted)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            } else {
                ViewThatFits(in: .vertical) {
                    VStack(spacing: 10) { panelLines }
                    ScrollView { VStack(spacing: 10) { panelLines } }
                }
                .frame(maxHeight: 250)
                .fixedSize(horizontal: false, vertical: lines.count <= 3)
                panelMethod
                panelPlace
                panelExtras
                Divider()
                panelTotal
            }
        }
        .buttonStyle(.plain)
        .padding(.horizontal, 16).padding(.top, 14).padding(.bottom, 16)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .dynamicTypeSize(...DynamicTypeSize.xLarge)
        .accessibilityElement(children: .contain)
        .accessibilityLabel("ตะกร้า")
        .sheet(item: $sheet) { which in
            NavigationStack {
                Form { if which == .place { methodSection } else { codeSection } }
                    .showsPicker(on: searches)
                    .navigationTitle(which == .place ? "วิธีรับอาหาร" : "โค้ดส่วนลด")
                    .navigationBarTitleDisplayMode(.inline)
                    .toolbar { ToolbarItem(placement: .confirmationAction) { Button("เสร็จแล้ว") { sheet = nil } } }
            }
            .onChange(of: code) { _, now in if now != nil { sheet = nil } }
        }
    }

    private var panelLines: some View {
        ForEach(lines) { l in
            HStack(spacing: 8) {
                VStack(alignment: .leading, spacing: 0) {
                    Text(l.name + (l.choiceText.isEmpty ? "" : " " + l.choiceText)).font(.b(16, .semibold)).lineLimit(3)
                    if !l.note.isEmpty { Text(l.note).font(.b(13, .semibold)).foregroundStyle(Theme.brandDark) }
                    SoftPrice(value: l.unitPrice * l.qty).font(.b(15, .semibold))
                }
                .foregroundStyle(Theme.ink)
                Spacer(minLength: 0)
                HStack(spacing: 0) {
                    step("minus", "ลดจำนวน \(l.name)", l, -1)
                    Text("\(l.qty)").font(.b(15, .semibold)).contentTransition(.numericText()).frame(maxWidth: .infinity)
                    step("plus", "เพิ่มจำนวน \(l.name)", l, 1)
                }
                .foregroundStyle(Theme.ink)
                .frame(width: 128, height: 44)
                .overlay(Capsule().stroke(Theme.line))
            }
        }
    }

    private func step(_ icon: String, _ label: String, _ l: CartLine, _ by: Int) -> some View {
        Button { withAnimation(Motion.out(0.3)) { cart.setQty(shopId: shopId, key: l.key, qty: min(50, l.qty + by)) } } label: {
            Image(systemName: icon).font(.system(size: 14, weight: .semibold)).frame(width: 44, height: 44).contentShape(Rectangle())
        }
        .accessibilityLabel(label)
    }

    @ViewBuilder private var panelMethod: some View {
        if let m = data?.shop.methods {
            let all = [("pickup", "รับที่ร้าน"), ("delivery", "ร้านส่ง"), ("dinein", "กินที่ร้าน")].filter { m.has($0.0) }
            HStack(spacing: 4) {
                ForEach(all, id: \.0) { k, title in
                    let on = method == k
                    Button { withAnimation(Motion.enter) { method = k } } label: {
                        Text(title).font(.b(14, on ? .semibold : .medium)).foregroundStyle(on ? Theme.ink : Theme.muted)
                            .frame(maxWidth: .infinity).frame(height: 40)
                            .background { if on { RoundedRectangle(cornerRadius: 9, style: .continuous).fill(Theme.surface).shadow(color: .black.opacity(0.08), radius: 3, y: 1) } }
                            .contentShape(Rectangle())
                    }
                    .accessibilityAddTraits(on ? .isSelected : [])
                }
            }
            .padding(3)
            .background(Theme.fill, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
        }
    }

    private var shopPoint: MapPoint? {
        guard let s = data?.shop, let lat = s.lat, let lng = s.lng else { return nil }
        return MapPoint(lat: lat, lng: lng)
    }

    /// แผนที่ (ขยายตามที่ว่าง) และรายละเอียดของวิธีรับที่เลือก
    @ViewBuilder private var panelPlace: some View {
        TwoPinMap(shop: shopPoint, home: method == "delivery" ? pin.map { MapPoint(lat: $0.lat, lng: $0.lng) } : nil)
            .frame(maxWidth: .infinity, minHeight: 90, maxHeight: .infinity)
            .overlay(alignment: .bottomLeading) {
                if method == "delivery" {
                    Button(pin == nil ? "ปักหมุดที่ส่ง" : "ย้ายหมุด") { sheet = .place }
                        .font(.b(14, .semibold)).foregroundStyle(Theme.ink)
                        .padding(.horizontal, 14).frame(height: 44)
                        .background(Theme.surface, in: Capsule())
                        .padding(8).padding(.bottom, 10)
                }
            }
        switch method {
        case "delivery":
            let ready = pin != nil && phone.filter(\.isNumber).count >= 9
            infoRow("mappin.and.ellipse", note.isEmpty ? (savedAddress?.placeName ?? (pin == nil ? "ยังไม่ได้ปักหมุดที่ส่ง" : "ปักหมุดแล้ว")) : note,
                    ready ? [quote?.distanceM.map { String(format: "%.1f กม.", $0 / 1000) }, "โทร \(phone)"].compactMap { $0 }.joined(separator: " ")
                        : pin == nil ? "เลือกจุดส่งและใส่เบอร์โทรก่อนสั่ง" : "ใส่เบอร์โทรให้ร้านติดต่อก่อนสั่ง",
                    bad: !ready, action: ready ? "เปลี่ยน" : "ใส่")
        case "dinein":
            HStack(spacing: 10) {
                Image(systemName: "fork.knife").frame(width: 20)
                Text("เลขโต๊ะ").font(.b(15, .semibold))
                TextField("เช่น 5", text: $table).font(.b(17, .bold)).multilineTextAlignment(.center).submitLabel(.done)
                    .frame(width: 96, height: 44).background(Theme.fill, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                Spacer(minLength: 0)
            }
            .foregroundStyle(Theme.ink)
        default:
            infoRow("clock", slotsOn && whenSlot ? (slotAt.map { "นัดรับ \(timeText($0))" } ?? "ยังไม่ได้เลือกเวลานัดรับ") : "รับเร็วที่สุด \(data?.shop.queueText ?? "")",
                    note.isEmpty ? "เพิ่มหมายเหตุถึงร้านได้" : note, bad: slotsOn && whenSlot && slotAt == nil, action: "เปลี่ยน")
        }
    }

    private func infoRow(_ icon: String, _ title: String, _ sub: String, bad: Bool, action: String) -> some View {
        Button { sheet = .place } label: {
            HStack(spacing: 8) {
                Image(systemName: icon).frame(width: 20).foregroundStyle(Theme.ink)
                VStack(alignment: .leading, spacing: 0) {
                    Text(title).font(.b(15, .semibold)).foregroundStyle(Theme.ink).lineLimit(2)
                    Text(sub).font(.b(13)).foregroundStyle(bad ? Theme.bad : Theme.muted).lineLimit(1)
                }
                .multilineTextAlignment(.leading)
                Spacer(minLength: 0)
                Text(action).font(.b(14, .semibold)).foregroundStyle(Theme.brand)
            }
            .frame(minHeight: 40)
            .contentShape(Rectangle())
        }
    }

    @ViewBuilder private var panelExtras: some View {
        HStack(spacing: 8) {
            Image(systemName: "ticket").frame(width: 20).foregroundStyle(Theme.ink)
            if let code {
                Text(quote?.discountError ?? ((quote?.discount ?? 0) > 0 ? "\(code) ลด \(baht(quote?.discount ?? 0)) แล้ว" : code))
                    .font(.b(14, .semibold)).foregroundStyle(quote?.discountError == nil ? Theme.ok : Theme.bad).lineLimit(2)
                Spacer(minLength: 0)
                Button("เอาออก") { self.code = nil }.font(.b(14, .semibold)).foregroundStyle(Theme.muted).frame(minHeight: 30)
            } else {
                Button { sheet = .code } label: {
                    HStack {
                        Text(codes.isEmpty ? "ใส่โค้ดส่วนลด" : "ใส่โค้ดส่วนลด มี \(codes.count) โค้ดให้เลือก").font(.b(14, .semibold)).foregroundStyle(Theme.ink)
                        Spacer(minLength: 0)
                        Image(systemName: "chevron.right").font(.footnote).foregroundStyle(Theme.muted)
                    }
                    .frame(minHeight: 30).contentShape(Rectangle())
                }
            }
        }
        if !diet.isEmpty {
            Toggle(isOn: $sendDiet) {
                Text("ส่งข้อมูลการกินให้ร้าน: \(diet.text)").font(.b(13)).foregroundStyle(Theme.ink).lineLimit(2)
            }
            .tint(Theme.brand)
        }
    }

    private var priceLine: String {
        guard let q = quote else { return "ราคาจากเมนู ยังไม่รวมค่าส่งและส่วนลด" }
        let off = q.discount + (q.promoDiscount ?? 0)
        var parts = ["อาหาร \(baht(q.subtotal))"]
        if method == "delivery" { parts.append(q.freeDelivery == true ? "ส่งฟรี" : "ส่ง \(baht(q.deliveryFee))") }
        if off > 0 { parts.append("ลด \(baht(off))") }
        return parts.joined(separator: " ")
    }

    @ViewBuilder private var panelTotal: some View {
        ErrorBanner(message: error ?? quoteError)
        HStack(alignment: .center, spacing: 8) {
            VStack(alignment: .leading, spacing: 0) {
                Text(priceLine)
                if quote?.total == 0 { Text("ไม่ต้องจ่าย") } else if payshopOK {
                    Menu {
                        Picker("วิธีจ่าย", selection: $payMethod) {
                            Text("พร้อมเพย์ + แนบสลิป").tag("promptpay")
                            Text("จ่ายตรงกับร้าน (เป๋าตัง)").tag("payshop")
                        }
                    } label: {
                        HStack(spacing: 4) {
                            Text(payMethod == "payshop" ? "จ่ายในแอปเป๋าตัง" : "จ่ายพร้อมเพย์เข้าร้าน")
                            Image(systemName: "chevron.up.chevron.down").font(.system(size: 10, weight: .semibold))
                        }
                        .foregroundStyle(Theme.brandDark).frame(minHeight: 30)
                    }
                } else { Text("จ่ายพร้อมเพย์เข้าร้าน") }
            }
            .font(.b(13)).foregroundStyle(Theme.muted)
            Spacer(minLength: 0)
            SoftPrice(value: quote?.total ?? cart.total(shopId)).font(.b(34, .bold)).foregroundStyle(Theme.ink).lineLimit(1).minimumScaleFactor(0.6)
        }
        Button {
            Task { await placeOrder() }
        } label: {
            PressLabel(title: !session.isLoggedIn ? "เข้าสู่ระบบเพื่อสั่ง" : quote?.total == 0 ? "สั่งเลย" : payMethod == "payshop" ? "ไปจ่ายในเป๋าตัง" : "ไปจ่ายเงิน", busyText: "กำลังสร้างออเดอร์…", phase: press.phase)
        }
        .buttonStyle(WideButton(kind: .brand, height: 56, size: 18))
        .disabled(!press.busy && session.isLoggedIn && !canOrder)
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
