import SwiftUI

// ตะกร้าบนมือถือ (M-Cart) และหน้าปักหมุดที่ส่ง (M-Addr) · ข้อมูลและการสั่งอยู่ใน CheckoutView

extension CheckoutView {
    @ViewBuilder var phoneCart: some View {
        Group {
            if lines.isEmpty { emptyCart } else { cartBody }
        }
        .background(Theme.bgSoft)
        .phoneBar("ตะกร้า", sub: data?.shop.name)
        .navigationDestination(isPresented: $addressOpen) { addressPage }
        .sheet(isPresented: $slotsOpen) { slotSheet }
    }

    private var emptyCart: some View {
        ScrollView {
            EmptyPinto(title: "ตะกร้าว่าง", text: "เลือกเมนูก่อน แล้วกลับมาที่นี่") {
                BackToShop(shopId: shopId) { Text("ดูเมนู\(data?.shop.name ?? "ร้าน")") }
                    .buttonStyle(PillButton(kind: .ink, height: 50, size: 16, full: false, pad: 28))
            }
            .padding(.top, 40)
        }
    }

    private var cartBody: some View {
        ScrollView {
            VStack(spacing: 14) {
                itemsGroup
                receiving
                if payshopOK { payGroup }
                codeGroup
                if !diet.isEmpty { dietGroup }
                sums
                if let e = quoteError ?? quote?.discountError { ErrorBanner(message: e) }
                ErrorBanner(message: error)
            }
            .padding(.horizontal, 16).padding(.top, 4).padding(.bottom, 24)
        }
        .scrollDismissesKeyboard(.interactively)
        .safeAreaInset(edge: .bottom, spacing: 0) { payBar }
    }

    // MARK: - รายการ

    private var itemsGroup: some View {
        RowGroup {
            ForEach(lines) { l in
                VStack(spacing: 0) {
                    HStack(spacing: 10) {
                        picture(l)
                        VStack(alignment: .leading, spacing: 1) {
                            Text(l.name).font(.kHeadline).foregroundStyle(Theme.ink)
                            let small = [l.choiceText, l.note].filter { !$0.isEmpty }.joined(separator: " ")
                            if !small.isEmpty { Text(small).font(.noto(13, .footnote, .semibold)).foregroundStyle(Theme.brandDark) }
                            SoftPrice(value: l.unitPrice * l.qty).font(.noto(15, .callout, .semibold)).foregroundStyle(Theme.ink)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        QtyPill(qty: l.qty, name: l.name, onMinus: { set(l, l.qty - 1) }, onPlus: { set(l, l.qty + 1) })
                    }
                    .padding(.vertical, 12)
                    RowLine()
                }
                .transition(.opacity.animation(.easeOut(duration: 0.18)))
            }
            BackToShop(shopId: shopId) {
                HStack(spacing: 10) {
                    Image(systemName: "plus").font(.system(size: 17, weight: .semibold))
                    Text("เพิ่มอย่างอื่น").font(.noto(15, .callout, .semibold))
                    Spacer()
                }
                .foregroundStyle(Theme.brandDark)
                .frame(minHeight: 50)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
        }
    }

    @ViewBuilder private func picture(_ l: CartLine) -> some View {
        if let path = data?.items.first(where: { $0.id == l.itemId })?.imageUrl {
            Thumb(path: path, size: 64, radius: 14)
        } else {
            RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Theme.bgSoft)
                .overlay { Image(systemName: "fork.knife").font(.system(size: 18)).foregroundStyle(Color(light: 0xB0B0B5, dark: 0x6E6E73)) }
                .frame(width: 64, height: 64)
                .accessibilityHidden(true)
        }
    }

    /// เหลือ 0 = แถวจาง 180ms แล้วแถวล่างเลื่อนขึ้นปิดช่อง
    private func set(_ l: CartLine, _ q: Int) {
        withAnimation(Motion.slide.delay(q <= 0 ? 0.12 : 0)) { cart.setQty(shopId: shopId, key: l.key, qty: q) }
    }

    // MARK: - วิธีรับ

    private var receiving: some View {
        RowGroup {
            Text("รับอาหารแบบไหน").font(.noto(17, .headline, .semibold)).foregroundStyle(Theme.ink)
                .frame(maxWidth: .infinity, alignment: .leading).padding(.top, 12).padding(.bottom, 10)
                .accessibilityAddTraits(.isHeader)
            if let m = data?.shop.methods {
                HStack(spacing: 8) {
                    ForEach(["pickup", "delivery", "dinein"].filter { m.has($0) }, id: \.self) { way($0) }
                }
                .padding(.bottom, 6)
                .sensoryFeedback(.selection, trigger: method)
            }
            detail
        }
    }

    private func way(_ id: String) -> some View {
        let on = method == id
        let shape = RoundedRectangle(cornerRadius: 16, style: .continuous)
        return Button { method = id } label: {
            VStack(spacing: 4) {
                Image(systemName: id == "pickup" ? "bag" : id == "delivery" ? "bicycle" : "fork.knife").font(.system(size: 19)).frame(height: 22)
                Text(Labels.method(id)).font(.noto(14, .subheadline, on ? .semibold : .regular)).lineLimit(1).minimumScaleFactor(0.8)
            }
            .foregroundStyle(Theme.ink)
            .frame(maxWidth: .infinity, minHeight: 64)
            .background(on ? Theme.brandSoft : Theme.surface, in: shape)
            .overlay(shape.strokeBorder(on ? Theme.brand : Theme.line, lineWidth: on ? 2 : 1))
            .contentShape(shape)
        }
        .buttonStyle(PressDown())
        .accessibilityAddTraits(on ? .isSelected : [])
    }

    @ViewBuilder private var detail: some View {
        switch method {
        case "delivery":
            Button { addressOpen = true } label: {
                InfoRow(icon: "mappin.and.ellipse", title: pin == nil ? "ปักหมุดที่ส่ง" : (note.isEmpty ? savedAddress?.placeName ?? "จุดที่ปักหมุดไว้" : note), sub: addressSub) {
                    Text(pin == nil ? "เลือก" : phoneShort ? "ใส่เบอร์" : "เปลี่ยน").font(.noto(15, .callout, .semibold)).foregroundStyle(Theme.brandDark)
                }
            }
            .buttonStyle(RowPress())
        case "dinein":
            HStack(spacing: 12) {
                Image(systemName: "fork.knife").font(.system(size: 19)).frame(width: 24)
                TextField("", text: $table, prompt: Text("เลขโต๊ะ").foregroundStyle(Theme.muted)).font(.noto(16, .body, .medium))
            }
            .foregroundStyle(Theme.ink)
            .frame(minHeight: 54)
            RowLine()
            noteField
        default:
            Button { slotsOpen = true } label: {
                InfoRow(icon: "clock", title: whenSlot && slotAt != nil ? "นัดรับ \(timeText(slotAt ?? 0)) น." : "เร็วที่สุด", sub: whenSlot ? nil : readyText) {
                    if slotsOn { Text("เปลี่ยน").font(.noto(15, .callout, .semibold)).foregroundStyle(Theme.brandDark) }
                }
            }
            .buttonStyle(RowPress())
            .disabled(!slotsOn)
            RowLine()
            noteField
        }
    }

    private var noteField: some View {
        HStack(spacing: 12) {
            Image(systemName: "text.bubble").font(.system(size: 18)).frame(width: 24)
            TextField("", text: $note, prompt: Text("หมายเหตุถึงร้าน ไม่บังคับ").foregroundStyle(Theme.muted), axis: .vertical).font(.kBody).lineLimit(1...3)
        }
        .foregroundStyle(Theme.ink)
        .padding(.vertical, 8)
        .frame(minHeight: 54)
    }

    private var readyText: String? { data?.shop.queueText }

    private var phoneShort: Bool { phone.filter(\.isNumber).count < 9 }
    private var addressReady: Bool { method != "delivery" || (pin != nil && !phoneShort) }

    private var addressSub: String? {
        if pin == nil { return "ร้านต้องรู้ว่าส่งตรงไหน" }
        if phoneShort { return "ยังไม่ได้ใส่เบอร์โทรให้ร้านติดต่อ" }
        guard let q = quote else { return nil }
        return [q.distanceM.map(Self.distance), "ค่าส่ง " + (q.freeDelivery == true || q.deliveryFee == 0 ? "ฟรี" : baht(q.deliveryFee))].compactMap { $0 }.joined(separator: " ")
    }

    static func distance(_ m: Double) -> String { m < 1000 ? "\(Int(m.rounded())) ม." : String(format: "%.1f กม.", m / 1000) }

    // MARK: - จ่าย โค้ด ข้อมูลการกิน

    private var payGroup: some View {
        RowGroup {
            ForEach([("promptpay", "พร้อมเพย์เข้าร้าน", "สแกน QR แล้วแนบสลิป"), ("payshop", "จ่ายตรงกับร้าน (เป๋าตัง)", "สแกน QR ถุงเงินในแอปเป๋าตัง ใช้สิทธิรัฐได้")], id: \.0) { p in
                if p.0 == "payshop" { RowLine() }
                Button { payMethod = p.0 } label: {
                    InfoRow(title: p.1, sub: p.2) {
                        Circle().strokeBorder(payMethod == p.0 ? Theme.brand : Color(hex: 0x8E8E93), lineWidth: payMethod == p.0 ? 7 : 1.5).frame(width: 24, height: 24)
                            .animation(Motion.exit, value: payMethod)
                    }
                }
                .buttonStyle(RowPress())
                .accessibilityAddTraits(payMethod == p.0 ? .isSelected : [])
            }
        }
        .sensoryFeedback(.selection, trigger: payMethod)
    }

    private var codeGroup: some View {
        RowGroup {
            if let code {
                InfoRow(icon: "ticket", title: code, sub: quote.map { $0.discount > 0 ? "ลดแล้ว \(baht($0.discount))" : ($0.discountError ?? "") }) {
                    Button("เอาออก") { self.code = nil }.font(.noto(15, .callout, .semibold)).foregroundStyle(Theme.muted).frame(minHeight: 44)
                }
            } else {
                HStack(spacing: 12) {
                    Image(systemName: "ticket").font(.system(size: 19)).foregroundStyle(Theme.ink).frame(width: 24)
                    TextField("", text: $codeInput, prompt: Text("โค้ดส่วนลด").foregroundStyle(Theme.muted))
                        .font(.kBody).textInputAutocapitalization(.characters).autocorrectionDisabled().submitLabel(.done)
                        .onSubmit(useCode)
                    if !typedCode.isEmpty { Button("ใช้", action: useCode).font(.noto(15, .callout, .semibold)).foregroundStyle(Theme.brandDark).frame(minWidth: 44, minHeight: 44) }
                }
                .frame(minHeight: 54)
                ForEach(codes) { c in
                    RowLine()
                    Button { self.code = c.code } label: {
                        InfoRow(title: c.code, sub: c.description) { Text("ใช้").font(.noto(15, .callout, .semibold)).foregroundStyle(Theme.brandDark) }
                    }
                    .buttonStyle(RowPress())
                }
            }
        }
    }

    private var typedCode: String { codeInput.trimmingCharacters(in: .whitespaces).uppercased() }
    private func useCode() { if !typedCode.isEmpty { code = typedCode } }

    private var dietGroup: some View {
        RowGroup {
            Toggle(isOn: $sendDiet) {
                VStack(alignment: .leading, spacing: 0) {
                    Text("ส่งข้อมูลการกินให้ร้าน").font(.noto(16, .body, .medium)).foregroundStyle(Theme.ink)
                    Text(diet.text).font(.kFootnote).foregroundStyle(Theme.muted).lineLimit(2)
                }
            }
            .toggleStyle(SpringSwitch())
            .padding(.vertical, 8).frame(minHeight: 54)
        }
    }

    // MARK: - ยอดรวม

    private var sums: some View {
        VStack(spacing: 7) {
            if let q = quote {
                sum("อาหาร \(cart.count(shopId)) จาน", baht(q.subtotal))
                ForEach(q.promos ?? [], id: \.id) { p in sum(p.name, "−\(baht(p.amount))") }
                if method == "delivery" { sum("ค่าส่ง", q.freeDelivery == true || q.deliveryFee == 0 ? "ส่งฟรี" : baht(q.deliveryFee)) }
                if q.discount > 0 { sum("ส่วนลดโค้ด", "−\(baht(q.discount))") }
                RowLine().padding(.vertical, 4)
                HStack { Text("รวม"); Spacer(); SoftPrice(value: q.total) }
                    .font(.noto(17, .headline, .semibold)).foregroundStyle(Theme.ink)
                    .accessibilityElement(children: .combine)
            } else if quoteError == nil {
                sum("อาหาร", baht(cart.total(shopId)))
                Text(method == "delivery" && pin == nil ? "ปักหมุดที่ส่งก่อน จึงจะรู้ค่าส่ง" : "กำลังคิดราคา…").font(.kFootnote).foregroundStyle(Theme.muted)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        .padding(.horizontal, 16).padding(.vertical, 14)
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
    }

    private func sum(_ a: String, _ b: String) -> some View {
        HStack { Text(a).foregroundStyle(Theme.muted); Spacer(); Text(b).foregroundStyle(Theme.ink).fontWeight(.medium).monospacedDigit() }.font(.kCallout)
    }

    private var payBar: some View {
        Footer {
            Button {
                if session.isLoggedIn && !addressReady { addressOpen = true } else { Task { await placeOrder() } }
            } label: {
                PressLabel(title: !session.isLoggedIn ? "เข้าสู่ระบบ" : !addressReady ? (pin == nil ? "ใส่ที่อยู่" : "ใส่เบอร์โทร") : needsTable ? "ใส่เลขโต๊ะ" : quote?.total == 0 ? "สั่งเลย" : "ไปจ่ายเงิน", busyText: "กำลังสร้างออเดอร์…", phase: press.phase, price: quote?.total ?? cart.total(shopId))
            }
            .buttonStyle(PillButton(pad: 22))
            .disabled(!press.busy && session.isLoggedIn && addressReady && !canOrder)
        }
    }

    private var needsTable: Bool { method == "dinein" && table.trimmingCharacters(in: .whitespaces).isEmpty }

    // MARK: - เวลารับ

    private var slotSheet: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("รับเมื่อไหร่").font(.kTitle2).foregroundStyle(Theme.ink)
            Button { whenSlot = false; slotAt = nil; slotsOpen = false } label: {
                InfoRow(icon: "clock", title: "เร็วที่สุด", sub: readyText) { if !whenSlot { Image(systemName: "checkmark").foregroundStyle(Theme.brand) } }
            }
            .buttonStyle(.plain)
            RowLine()
            Text("หรือนัดเวลา").font(.noto(14, .subheadline, .semibold)).foregroundStyle(Theme.muted)
            if let l = slots {
                if l.isEmpty { Text("วันนี้ไม่มีช่วงนัดรับที่ว่างแล้ว").font(.kSubheadline).foregroundStyle(Theme.muted) }
                WrapLayout(spacing: 8) {
                    ForEach(l, id: \.at) { sl in
                        NoteChip(title: timeText(sl.at) + (sl.left <= 0 ? " เต็ม" : ""), on: slotAt == sl.at) { slotAt = sl.at; whenSlot = true; slotsOpen = false }
                            .disabled(sl.left <= 0).opacity(sl.left <= 0 ? 0.45 : 1)
                    }
                }
            } else { ProgressView().frame(maxWidth: .infinity) }
        }
        .padding(.horizontal, 16).padding(.top, 28).padding(.bottom, 24)
        .frame(maxWidth: .infinity, alignment: .leading)
        .task { slots = (try? await APIClient.shared.get("/shops/\(shopId)/slots", as: SlotsResponse.self).slots) ?? [] }
        .fitSheet()
    }

    // MARK: - ที่อยู่

    private var addressPage: some View {
        AddressPage(
            shopName: data?.shop.name ?? "ร้าน", saved: addresses, start: pin.map { MapPoint(lat: $0.lat, lng: $0.lng) }, savedId: addrId, place: note, phone: phone, savedPhone: savedPhone, keepPhone: $keepPhone,
            price: { p in
                var b = requestBody()
                b["lat"] = p.lat; b["lng"] = p.lng
                let q: Quote = try await APIClient.shared.post("/quote", json: b)
                return [q.distanceM.map { "\(Self.distance($0)) จาก\(data?.shop.name ?? "ร้าน")" }, "ค่าส่ง " + (q.freeDelivery == true || q.deliveryFee == 0 ? "ฟรี" : baht(q.deliveryFee))].compactMap { $0 }.joined(separator: " ")
            }
        ) { id, point, text, tel, by in
            placeBy = by
            addrId = id
            if id == nil { picked = point }
            phone = tel
            // เปลี่ยนที่อยู่ที่บันทึก = CheckoutView เติมรายละเอียดเดิมให้ จึงใส่ข้อความที่แก้ทีหลัง
            DispatchQueue.main.async { note = text }
        }
    }
}

/// ปุ่มกลับไปเลือกเมนู: มาจากหน้าร้าน = ย้อนกลับ · มาจากสั่งอีกครั้ง = เปิดหน้าร้าน
private struct BackToShop<Label: View>: View {
    let shopId: String
    @ViewBuilder let label: () -> Label
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        if OpenShop.has(shopId) { Button { dismiss() } label: { label() } } else { NavigationLink(value: Route.shop(shopId)) { label() } }
    }
}

// MARK: - ปักหมุดที่ส่ง

/// แผนที่เต็มจอ หมุดอยู่กลาง · แผ่นล่างบอกระยะและค่าส่งของจุดนั้น ชื่อหอ/ห้อง คำบอกคนส่ง และเบอร์โทร
struct AddressPage: View {
    let shopName: String
    let saved: [SavedAddress]
    let price: (MapPoint) async throws -> String
    let onUse: (String?, MapPoint, String, String, PlaceNamer.Source?) -> Void
    @Environment(\.dismiss) private var dismiss
    @StateObject private var loc = LocationProvider()
    @State private var point: MapPoint?
    @State private var savedId: String?
    @State private var room: String
    @StateObject private var namer = PlaceNamer()
    @State private var hint = ""
    @State private var tel: String
    @State private var info: String?
    private let savedPhone: String?
    @Binding private var keepPhone: Bool
    @State private var problem: String?
    @State private var follow = false
    @FocusState private var focus: Field?
    private enum Field { case room, hint, tel }

    init(shopName: String, saved: [SavedAddress], start: MapPoint?, savedId: String?, place: String, phone: String, savedPhone: String? = nil, keepPhone: Binding<Bool> = .constant(false),
         price: @escaping (MapPoint) async throws -> String, onUse: @escaping (String?, MapPoint, String, String, PlaceNamer.Source?) -> Void) {
        self.shopName = shopName
        self.saved = saved
        self.price = price
        self.onUse = onUse
        _point = State(initialValue: start)
        _savedId = State(initialValue: savedId)
        // "หอพักซอย 3 ห้อง 204 · ฝากป้อมยามได้" แยกกลับเป็นสองช่อง
        let parts = place.components(separatedBy: " · ")
        _room = State(initialValue: parts.first ?? "")
        _hint = State(initialValue: parts.dropFirst().joined(separator: " · "))
        _tel = State(initialValue: phone)
        self.savedPhone = savedPhone
        _keepPhone = keepPhone
    }

    private var telOK: Bool { tel.filter(\.isNumber).count >= 9 }

    var body: some View {
        GeometryReader { g in
            VStack(spacing: 0) {
                PinPicker(point: point, height: nil, inset: EdgeInsets(top: g.safeAreaInsets.top - 3, leading: 50, bottom: 24, trailing: 0), onLocate: locate, onSearch: { focus = nil }, onName: { name, at in
                    room = name
                    namer.choose(name, at: at)
                }) { p in
                    savedId = nil
                    point = p
                }
                sheet
            }
            .ignoresSafeArea(edges: .top)
        }
        .ignoresSafeArea(.keyboard, edges: focus == nil ? .bottom : [])
        .overlay(alignment: .topLeading) {
            Button { dismiss() } label: { RoundIcon(name: "chevron.left", size: 46, glyph: 20) }
                .buttonStyle(PressDown())
                .shadow(color: .black.opacity(0.12), radius: 5, y: 2)
                .padding(.leading, 8).padding(.top, 5)
                .accessibilityLabel("กลับ")
        }
        .background(Theme.surface)
        .toolbar(.hidden, for: .navigationBar)
        .swipeBack()
        .onChange(of: loc.location) { _, now in
            guard follow, let now else { return }
            point = MapPoint(lat: now.coordinate.latitude, lng: now.coordinate.longitude)
        }
        .task(id: point.map { "\($0.lat),\($0.lng)" }) {
            guard let point else { return }
            info = nil
            problem = nil
            try? await Task.sleep(nanoseconds: 350_000_000)
            if Task.isCancelled { return }
            do { info = try await price(point) } catch { if !Task.isCancelled { problem = error.localizedDescription } }
        }
        .task(id: point.map { "\($0.lat),\($0.lng),\(savedId ?? "")" }) {
            guard let point, savedId == nil else { namer.near = []; return }
            if let name = await namer.moved(to: point, name: room) { room = name }
        }
        .onAppear { if point == nil { follow = true; loc.requestIfAllowed() } }
    }

    private func locate() {
        savedId = nil
        follow = true
        loc.request()
        if let l = loc.location { point = MapPoint(lat: l.coordinate.latitude, lng: l.coordinate.longitude) }
    }

    private var sheet: some View {
        VStack(alignment: .leading, spacing: 12) {
            VStack(alignment: .leading, spacing: 1) {
                Text(point == nil ? "เลื่อนแผนที่ให้หมุดตรงจุดส่ง" : "ส่งตรงหมุดนี้").font(.noto(21, .title2, .bold)).foregroundStyle(Theme.ink)
                Text(problem ?? loc.error ?? info ?? (point == nil ? "หรือค้นหาชื่อหอด้านบน" : "กำลังคิดค่าส่ง…"))
                    .font(.kSubheadline).foregroundStyle(problem != nil || loc.error != nil ? Theme.bad : Theme.muted).lineLimit(2)
            }
            if !saved.isEmpty {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(saved) { a in
                            Chip(title: a.label, on: savedId == a.id) {
                                follow = false
                                savedId = a.id
                                point = MapPoint(lat: a.lat, lng: a.lng)
                                room = a.placeName
                                hint = a.note ?? ""
                            }
                        }
                    }
                    .padding(.vertical, 1)
                }
            }
            box("ชื่อหอ ตึก หรือสถานที่", text: $room, .room, prompt: "ไม่มีในรายชื่อ พิมพ์เองได้")
            NearNames(list: namer.near, name: room) { p in
                room = p.name
                namer.choose(p.name, at: MapPoint(lat: p.lat, lng: p.lng))
            }
            HStack(spacing: 10) {
                box("ชั้น ห้อง จุดสังเกต", text: $hint, .hint, prompt: "ไม่บังคับ")
                box("เบอร์โทร", text: $tel, .tel)
            }
            KeepPhone(phone: tel, saved: savedPhone, on: $keepPhone)
            Button {
                guard let point else { return }
                onUse(savedId, point, [room, hint].map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }.joined(separator: " · "), tel, savedId == nil ? namer.source(of: room) : nil)
                dismiss()
            } label: { Text(point != nil && !telOK ? "ใส่เบอร์โทรก่อน" : "ใช้ที่อยู่นี้") }
                .buttonStyle(PillButton())
                .disabled(point == nil || !telOK || problem != nil)
        }
        .padding(.horizontal, 16).padding(.top, 20).padding(.bottom, 8)
        .background(alignment: .top) {
            UnevenRoundedRectangle(topLeadingRadius: 26, topTrailingRadius: 26, style: .continuous).fill(Theme.surface).ignoresSafeArea(edges: .bottom)
        }
        .padding(.top, -26)
    }

    private func box(_ label: String, text: Binding<String>, _ f: Field, prompt: String = "") -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(label).font(.kCaption).foregroundStyle(Theme.muted)
            TextField("", text: text, prompt: Text(prompt).foregroundStyle(Theme.muted))
                .font(.noto(16, .body, .semibold)).foregroundStyle(Theme.ink)
                .keyboardType(f == .tel ? .phonePad : .default)
                .textContentType(f == .tel ? .telephoneNumber : nil)
                .focused($focus, equals: f)
                .accessibilityLabel(label)
        }
        .padding(.horizontal, 14).padding(.vertical, 9)
        .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).strokeBorder(focus == f ? Theme.ink : Color(light: 0xC9C9CE, dark: 0x48484A), lineWidth: focus == f ? 2 : 1))
        .contentShape(Rectangle())
        .onTapGesture { focus = f }
    }
}
