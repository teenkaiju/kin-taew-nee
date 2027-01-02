import CoreImage.CIFilterBuiltins
import SwiftUI
import UIKit

/// ส่วนของหน้าตั้งค่าร้าน
enum ShopSection: String, CaseIterable, Hashable {
    case info, hours, methods, pay
    var title: String {
        switch self {
        case .info: return "ข้อมูลร้าน"
        case .hours: return "เวลาและคิว"
        case .methods: return "วิธีรับและค่าส่ง"
        case .pay: return "รับเงิน"
        }
    }
}

/// ตั้งค่าร้านแยกส่วน · ส่ง only = เปิดส่วนเดียว (มือถือ) · ไม่ส่ง = มีแถบเลือกส่วน
struct SettingsPage: View {
    var only: ShopSection?
    @EnvironmentObject private var store: ShopStore

    var body: some View {
        if let shop = store.shop { SettingsForm(shop: shop, only: only) } else { LoadingOrError(error: nil) { await store.load() } }
    }
}

private struct SettingsForm: View {
    struct Tier: Identifiable { let id = UUID(); var km = ""; var fee = "" }
    struct Rule: Identifiable { let id = UUID(); var free = true; var min = "100"; var discount = "" }

    private let only: ShopSection?
    @State private var section: ShopSection
    @EnvironmentObject private var store: ShopStore
    @State private var name: String
    @State private var about: String
    @State private var phone: String
    @State private var groups: [String]?
    @State private var prep: String
    @State private var ppId: String
    @State private var ppName: String
    @State private var editPay = false
    @State private var askPay = false
    @StateObject private var payouts = Loader<PayoutHistoryResponse>("/shop/payout-history")
    @State private var pickup: Bool
    @State private var delivery: Bool
    @State private var dinein: Bool
    @State private var pin: Coord?
    @State private var minOrder: String
    @State private var tiers: [Tier]
    @State private var rules: [Rule]
    @State private var hours: Hours
    @State private var queueAuto: Bool
    @State private var queueMinutes: String
    @State private var slots: String
    @State private var crop: CropJob?
    @State private var busy = false
    @State private var error: String?

    init(shop: MyShop, only: ShopSection?) {
        self.only = only
        _section = State(initialValue: only ?? .info)
        _name = State(initialValue: shop.name)
        _about = State(initialValue: shop.description ?? "")
        _phone = State(initialValue: shop.phone ?? "")
        _groups = State(initialValue: shop.foodGroups)
        _prep = State(initialValue: String(shop.prepMinutes))
        _ppId = State(initialValue: shop.promptpayId ?? "")
        _ppName = State(initialValue: shop.promptpayName ?? "")
        _pickup = State(initialValue: shop.acceptPickup)
        _delivery = State(initialValue: shop.acceptDelivery)
        _dinein = State(initialValue: shop.acceptDinein)
        _pin = State(initialValue: shop.lat.flatMap { la in shop.lng.map { Coord(lat: la, lng: $0) } })
        let c = shop.deliveryConfig
        _minOrder = State(initialValue: bahtInput(c?.minOrder ?? 0))
        let t = (c?.feeTiers ?? []).map { Tier(km: short($0.upToKm), fee: bahtInput($0.fee)) }
        _tiers = State(initialValue: t.isEmpty ? [Tier(km: "1", fee: "10")] : t)
        _rules = State(initialValue: (c?.rules ?? []).map { Rule(free: $0.type == "free_over", min: bahtInput($0.minSubtotal), discount: $0.discount.map(bahtInput) ?? "") })
        _hours = State(initialValue: shop.hours ?? .empty)
        _queueAuto = State(initialValue: shop.queueAuto != 0)
        _queueMinutes = State(initialValue: short(shop.queueMinutes ?? 3))
        _slots = State(initialValue: String(shop.slotCapacity ?? 0))
    }

    private var steps: [(km: Double, fee: Int)] {
        tiers.compactMap { t in Double(t.km).flatMap { $0 > 0 ? (km: $0, fee: satang(t.fee) ?? 0) : nil } }.sorted { $0.km < $1.km }
    }

    private var deals: [[String: Any]] {
        rules.compactMap { r in
            guard let m = satang(r.min), m > 0 else { return nil }
            return r.free ? ["type": "free_over", "min_subtotal": m] : ["type": "discount_over", "min_subtotal": m, "discount": satang(r.discount) ?? 0]
        }
    }

    private var preview: String {
        guard delivery else { return "ไม่ได้เปิดร้านส่ง" }
        var out = steps.enumerated().map { i, s in i == 0 ? "ส่ง \(baht(s.fee)) ใน \(short(s.km)) กม." : "\(baht(s.fee)) ถึง \(short(s.km)) กม." }
        out += rules.compactMap { r in
            guard let m = satang(r.min), m > 0 else { return nil }
            return r.free ? "ครบ \(baht(m)) ส่งฟรี" : "ครบ \(baht(m)) ลดค่าส่ง \(baht(satang(r.discount) ?? 0))"
        }
        if let m = satang(minOrder), m > 0 { out.append("ขั้นต่ำ \(baht(m))") }
        return out.isEmpty ? "ยังไม่ได้ตั้งค่าส่ง" : out.joined(separator: " · ")
    }

    var body: some View {
        Page(title: only?.title ?? "ตั้งค่าร้าน", form: true) {
            if only == nil {
                FlowLayout { ForEach(ShopSection.allCases, id: \.self) { s in Chip(title: s.title, on: section == s) { section = s } } }
            }
            switch section {
            case .info:
                info
                photo
                map
            case .hours:
                HoursEditor(value: $hours)
                queue
            case .methods:
                methods
                fees
            case .pay:
                PayWaysCard { await payouts.load() }
                pay.task { await payouts.load() }
                SlipBankCard()
                PayShopCard()
            }
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            VStack(spacing: 8) {
                ErrorBanner(message: error)
                Button(busy ? "กำลังบันทึก…" : "บันทึก") { if payChanged { askPay = true } else { save() } }.buttonStyle(PrimaryButtonStyle()).disabled(busy)
            }
            .padding(.horizontal, 16).padding(.vertical, 10)
            .background(.bar)
        }
        .toolbar(.hidden, for: .tabBar)
        // บัญชีรับเงินเปลี่ยน: ให้ดูเลขเดิมกับเลขใหม่แล้วกดยืนยันอีกครั้ง (เจ้าของสั่ง 26 ธ.ค. 2569)
        .confirm("เปลี่ยนบัญชีรับเงินของร้าน?", isPresented: $askPay) {
            Button("ยืนยันเปลี่ยนบัญชี") { save() }
            Button("กลับไปตรวจ", role: .cancel) {}
        } message: {
            Text("เดิม \(store.shop?.promptpayName ?? "") \(store.shop?.promptpayId ?? "—")\nใหม่ \(ppName) \(ppId)\nลูกค้าจะโอนเข้าบัญชีใหม่ทันที ระบบเก็บประวัติและแจ้งเตือนทุกเครื่องของคุณ")
        }
        .sheet(item: $crop) { job in
            CropView(image: job.image, ratio: 16 / 9, title: "รูปหน้าร้าน") { img in
                let (full, thumb) = await Task.detached(priority: .userInitiated) { ImageEncoder.shopPhoto(img) }.value
                do {
                    let r: ImageSaved = try await APIClient.shared.upload("/shop/image", file: full, thumb: thumb)
                    if var s = store.shop {
                        s.imageUrl = r.imageUrl
                        store.set(s)
                    }
                    Toast.show("เปลี่ยนรูปหน้าร้านแล้ว")
                } catch { Toast.show(error) }
            }
        }
    }

    private var info: some View {
        Section2(title: "ข้อมูลร้าน") {
            Field(label: "ชื่อร้าน", text: $name)
            GroupPicker(value: $groups)
            Field(label: "ขายอะไร", text: $about)
            Field(label: "เบอร์โทรร้าน", text: $phone, keyboard: .phonePad, hint: "ลูกค้าเห็นเมื่อเลือกร้านส่ง")
        }
    }

    private var map: some View {
        Section2(title: "ตำแหน่งร้าน", note: "ใช้คิดระยะส่งและปุ่มนำทางของลูกค้า" + (delivery ? " · วงบนแผนที่ = ระยะที่ส่งถึง" : "")) {
            PinMap(value: $pin, saved: store.shop.flatMap { s in s.lat.flatMap { la in s.lng.map { Coord(lat: la, lng: $0) } } }, radiiKm: delivery ? steps.map(\.km) : [])
        }
    }

    private var pay: some View {
        Section2(title: "รับเงินพร้อมเพย์") {
            if editPay {
                Field(label: "พร้อมเพย์รับเงิน", text: $ppId, keyboard: .numberPad)
                Field(label: "ชื่อบัญชีพร้อมเพย์", text: $ppName, hint: "กดบันทึกด้านล่างเพื่อใช้เลขใหม่")
            } else {
                let digits = (store.shop?.promptpayId ?? "").filter(\.isNumber)
                KV(key: "พร้อมเพย์", value: digits.isEmpty ? "ยังไม่ได้ตั้ง" : "xxx-xxx-\(digits.suffix(4))")
                KV(key: "ชื่อบัญชี", value: (store.shop?.promptpayName ?? "").isEmpty ? "—" : store.shop!.promptpayName!)
                Button("เปลี่ยนพร้อมเพย์") { editPay = true }.buttonStyle(SecondaryButtonStyle())
                if let rows = payouts.data?.changes, !rows.isEmpty {
                    DisclosureGroup("ประวัติการเปลี่ยน (\(rows.count))") {
                        VStack(alignment: .leading, spacing: 10) {
                            ForEach(rows) { r in
                                VStack(alignment: .leading, spacing: 0) {
                                    Text(r.line).font(.kSubheadline).foregroundStyle(Theme.ink)
                                    Text(BKK.dayTime(r.createdAt) + (r.device.map { " · \($0)" } ?? "")).hint()
                                }
                                .accessibilityElement(children: .combine)
                            }
                            Text("ถ้ามีรายการที่คุณไม่ได้ทำ เปลี่ยนกลับแล้วทักทีมงานทันที").hint()
                        }
                        .frame(maxWidth: .infinity, alignment: .leading).padding(.top, 8)
                    }
                    .font(.kSubheadline.weight(.medium)).tint(Theme.ink)
                }
            }
            Label("เข้ารหัสไว้ แอดมินและพนักงานไม่เห็น", systemImage: "lock").hint()
        }
    }

    private var methods: some View {
        Section2(title: "วิธีรับ") {
            SwitchRow(title: "รับที่ร้าน", sub: "ลูกค้าบอกรหัสรับ", on: $pickup)
            SwitchRow(title: "ร้านส่งเอง", sub: steps.last.map { "ส่งไกลสุด \(short($0.km)) กม. · ตั้งค่าส่งด้านล่าง" } ?? "ตั้งพื้นที่และค่าส่งด้านล่าง", on: $delivery)
            SwitchRow(title: "กินที่ร้าน", sub: "พิมพ์ QR ติดโต๊ะได้", on: $dinein)
            if dinein, store.shop?.acceptDinein == true, store.shop?.approved == true {
                NavigationLink(value: Route.tables) { Text("พิมพ์ QR โต๊ะ") }.buttonStyle(SecondaryButtonStyle())
            }
        }
    }

    private var photo: some View {
        Section2(title: "รูปหน้าร้าน") {
            RemoteImage(path: store.shop?.imageUrl, icon: "storefront").aspectRatio(16 / 9, contentMode: .fit).clipShape(RoundedRectangle(cornerRadius: 12))
            PickImageButton { img in crop = CropJob(image: img) } label: {
                Text(store.shop?.imageUrl == nil ? "เพิ่มรูปหน้าร้าน" : "เปลี่ยนรูปหน้าร้าน").font(.kSubheadline.weight(.semibold)).foregroundStyle(Theme.ink)
                    .frame(maxWidth: .infinity, minHeight: 44).overlay(RoundedRectangle(cornerRadius: 12).stroke(Theme.line))
            }
            Text("ปรับกรอบ 16:9 ได้หลังเลือกรูป · ลูกค้าเห็นในหน้าแรกและหน้าเมนู").hint()
        }
    }

    private var queue: some View {
        Section2(title: "คิวและนัดเวลารับ") {
            Field(label: "เวลาทำโดยประมาณ (นาที)", text: $prep, keyboard: .numberPad, hint: "ตัวจับเวลาในออเดอร์เป็นสีแดงเมื่อเกินนี้")
            SwitchRow(
                title: "คำนวณนาทีต่อออเดอร์อัตโนมัติ",
                sub: store.shop?.queueMinutesAuto.map { "จากเวลาที่ร้านทำจริง 7 วันล่าสุด: \(short($0)) นาทีต่อออเดอร์" } ?? "ยังมีข้อมูลไม่พอ (ต้องมีออเดอร์ที่พร้อมต่อเนื่องอย่างน้อย 20 ครั้งใน 7 วัน) ระหว่างนี้ใช้ค่าที่ตั้งเอง",
                on: $queueAuto
            )
            Field(label: "นาทีต่อออเดอร์ (ใช้ประมาณเวลารอคิว)", text: $queueMinutes, keyboard: .decimalPad, hint: queueAuto ? "ใช้เมื่อปิดอัตโนมัติ หรือข้อมูลยังไม่พอ" : "ลูกค้าเห็นเวลารอ = เวลาทำ + จำนวนคิวก่อนหน้า × นาทีต่อออเดอร์")
            Field(label: "รับนัดได้กี่ออเดอร์ต่อช่วง 15 นาที (0 = ไม่เปิดให้นัด)", text: $slots, keyboard: .numberPad, hint: "ใช้กับรับที่ร้านเท่านั้น · ลูกค้านัดได้เฉพาะวันนี้ในเวลาเปิดร้าน")
        }
    }

    private var fees: some View {
        VStack(alignment: .leading, spacing: 14) {
            Section2(title: "ค่าส่งตามระยะ", note: "ไกลกว่าขั้นสุดท้าย ลูกค้าเลือก \"ร้านส่ง\" ไม่ได้ · ระยะคิดจากเส้นตรง × 1.3") {
                ForEach($tiers) { $t in
                    HStack(spacing: 6) {
                        Text("ถึง").font(.kSubheadline)
                        SmallNumber(label: "ระยะ (กม.)", text: $t.km, width: 62)
                        Text("กม. ค่าส่ง").font(.kSubheadline)
                        SmallNumber(label: "ค่าส่ง (บาท)", text: $t.fee, width: 62)
                        Text("บาท").font(.kSubheadline)
                        Spacer(minLength: 0)
                        if tiers.count > 1 {
                            Button { tiers.removeAll { $0.id == t.id } } label: { Image(systemName: "xmark").frame(width: 32, height: 42).foregroundStyle(Theme.muted) }.accessibilityLabel("ลบขั้น")
                        }
                    }
                }
                Button("+ เพิ่มขั้นระยะ") { tiers.append(Tier()) }.font(.kSubheadline.weight(.semibold))
            }
            Section2(title: "เงื่อนไขลดค่าส่ง", note: "เข้าหลายเงื่อนไข ระบบใช้ตัวที่ถูกที่สุดตัวเดียว") {
                ForEach($rules) { $r in
                    VStack(alignment: .leading, spacing: 8) {
                        HStack(spacing: 6) {
                            Text("ซื้อครบ").font(.kSubheadline)
                            SmallNumber(label: "ยอดซื้อ (บาท)", text: $r.min)
                            Text("บาท").font(.kSubheadline)
                            Spacer()
                            Button { rules.removeAll { $0.id == r.id } } label: { Image(systemName: "xmark").frame(width: 32, height: 42).foregroundStyle(Theme.muted) }.accessibilityLabel("ลบเงื่อนไข")
                        }
                        HStack(spacing: 6) {
                            Segments(options: [(true, "ส่งฟรี"), (false, "ลดค่าส่ง")], value: $r.free)
                            if !r.free {
                                SmallNumber(label: "ลดค่าส่ง (บาท)", text: $r.discount)
                                Text("บาท").font(.kSubheadline)
                            }
                        }
                    }
                }
                Button("+ เพิ่มเงื่อนไข") { rules.append(Rule()) }.font(.kSubheadline.weight(.semibold))
                Divider()
                HStack {
                    Text("ยอดขั้นต่ำสำหรับร้านส่ง").font(.kSubheadline)
                    Spacer()
                    SmallNumber(label: "ยอดขั้นต่ำ (บาท)", text: $minOrder)
                    Text("บาท").font(.kSubheadline)
                }
            }
            VStack(alignment: .leading, spacing: 4) {
                Text("ลูกค้าจะเห็นแบบนี้").font(.kSubheadline.weight(.semibold))
                Text(preview).font(.kSubheadline).foregroundStyle(Theme.brandDark)
            }
            .padding(14)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Theme.brandTint, in: RoundedRectangle(cornerRadius: 16))
        }
    }

    private var payChanged: Bool {
        guard editPay else { return false }
        let old = store.shop
        return ppId.filter(\.isNumber) != (old?.promptpayId ?? "").filter(\.isNumber)
            || ppName.trimmingCharacters(in: .whitespaces) != (old?.promptpayName ?? "").trimmingCharacters(in: .whitespaces)
    }

    private func save() {
        if delivery, pin == nil { error = "เปิดร้านส่งต้องตั้งตำแหน่งร้านในข้อมูลร้านก่อน"; return }
        if delivery, steps.isEmpty { error = "เปิดร้านส่งต้องมีค่าส่งอย่างน้อย 1 ขั้น"; return }
        busy = true
        error = nil
        var json: [String: Any?] = [
            "name": name, "description": about, "phone": phone, "food_groups": orNull(groups),
            "prep_minutes": Int(prep) ?? 0, "queue_minutes": Double(queueMinutes) ?? 0, "slot_capacity": Int(slots) ?? 0, "queue_auto": queueAuto,
            "accept_pickup": pickup, "accept_delivery": delivery, "accept_dinein": dinein,
            "delivery_config": ["min_order": satang(minOrder) ?? 0, "fee_tiers": steps.map { ["up_to_km": $0.km, "fee": $0.fee] as [String: Any] }, "rules": deals] as [String: Any],
            "hours": hours.json,
        ]
        if editPay {
            json["promptpay_id"] = ppId
            json["promptpay_name"] = ppName
        }
        if let pin {
            json["lat"] = pin.lat
            json["lng"] = pin.lng
        }
        Task {
            do {
                try await store.patch(json)
                if editPay { await payouts.load() }
                editPay = false
                Haptic.success()
                Toast.show("บันทึกแล้ว")
            } catch {
                Haptic.error()
                self.error = userMessage(error)
            }
            busy = false
        }
    }
}

/// ตรวจสลิปลูกค้ากับธนาคาร: บันทึกทันทีที่กด · เปิดใช้ไม่ได้ = ไม่แสดงการ์ด
private struct SlipBankCard: View {
    @State private var use: SlipBankUse?
    @State private var busy = false

    var body: some View {
        VStack(spacing: 0) {
            if let u = use, u.available || u.on {
                Section2(title: "ตรวจสลิปกับธนาคาร") {
                    SwitchRow(title: "ตรวจสลิปลูกค้ากับธนาคาร", sub: "รู้ยอดจริง บัญชีที่เงินเข้า และเวลาโอน จับรูปแต่งยอดได้", on: .init(get: { u.on }, set: { flip($0) }))
                    if u.on { Text(status(u)).hint() }
                    Text("ตอนนี้ร้านไม่ต้องจ่ายค่าตรวจ · ชื่อบัญชีพร้อมเพย์ต้องเป็นชื่อ-นามสกุลตรงกับธนาคาร").hint()
                    NoteBox(text: "ส่งเฉพาะข้อความใน QR ของสลิปให้ SlipXPay ไม่ส่งรูป · ร้านยังกดรับออเดอร์เองทุกครั้ง")
                }
                .disabled(busy)
            }
        }
        .task { use = try? await APIClient.shared.get("/shop/slip-bank") }
    }

    private func status(_ u: SlipBankUse) -> String {
        if !u.available { return "ตอนนี้ตรวจกับธนาคารไม่ได้ ใช้ระบบตรวจของเราแทน" }
        if u.used >= u.cap { return "เดือนนี้ตรวจครบ \(u.cap) ใบแล้ว ใช้ระบบตรวจของเราแทนจนถึงสิ้นเดือน" }
        return "เดือนนี้ตรวจแล้ว \(u.used) จาก \(u.cap) ใบ"
    }

    private func flip(_ on: Bool) {
        busy = true
        Task {
            do { use = try await APIClient.shared.post("/shop/slip-bank", json: ["on": on]) } catch { Toast.show(error) }
            busy = false
        }
    }
}

/// จ่ายตรงกับร้าน (เป๋าตัง/สิทธิรัฐ): บันทึกทันทีที่กด · ร้านส่งปิดไว้ก่อนเสมอ
private struct PayShopCard: View {
    @EnvironmentObject private var store: ShopStore
    @State private var busy = false
    @State private var version = 0
    /// รูปใหม่ที่รอกดยืนยัน (มีรูปเดิมอยู่แล้ว)
    @State private var next: UIImage?

    var body: some View {
        if let shop = store.shop {
            Section2(title: "จ่ายตรงกับร้าน (เป๋าตัง/สิทธิรัฐ)") {
                SwitchRow(title: "เปิดให้ลูกค้าจ่ายผ่านเป๋าตัง", sub: "ลูกค้าใช้สิทธิรัฐ เช่น 60/40 จ่ายเข้าถุงเงินของร้าน", on: flag(shop.payshopEnabled, "payshop_enabled"))
                Text("QR ถุงเงินของร้าน · รูป QR จากแอปถุงเงิน ลูกค้าจะเห็นตอนจ่าย").hint()
                if shop.payshopHasQr {
                    AuthImage(path: "/shop/payshop-qr?v=\(version)", fit: true).frame(width: 180, height: 180).background(.white).clipShape(RoundedRectangle(cornerRadius: 10))
                }
                PickImageButton { img in if shop.payshopHasQr { next = img } else { await send(img) } } label: {
                    Text(busy ? "กำลังบันทึก…" : shop.payshopHasQr ? "เปลี่ยนรูป QR" : "ใส่รูป QR").font(.kSubheadline.weight(.semibold)).foregroundStyle(Theme.ink)
                        .frame(maxWidth: .infinity, minHeight: 44).overlay(RoundedRectangle(cornerRadius: 12).stroke(Theme.line))
                }
                Divider()
                SwitchRow(title: "ใช้กับรับที่ร้าน", on: flag(shop.payshopPickup, "payshop_pickup"))
                SwitchRow(title: "ใช้กับกินที่ร้าน", on: flag(shop.payshopDinein, "payshop_dinein"))
                Text("ร้านส่งปิดไว้ก่อน ขึ้นกับกติกาแต่ละรอบของโครงการว่าให้สแกนจ่ายตอนรับของจากคนส่งได้ไหม").hint()
                NoteBox(text: "เงินเข้าแอปถุงเงินของร้านตรง ไม่ผ่านกินแถวนี้ ออเดอร์จะเริ่มทำหลังร้านกด \"เงินเข้าแล้ว\" ในหน้าออเดอร์")
            }
            .disabled(busy)
            .confirm("เปลี่ยนบัญชีรับเงินของร้าน?", isPresented: .init(get: { next != nil }, set: { if !$0 { next = nil } })) {
                Button("ยืนยันเปลี่ยนรูป QR") { if let img = next { Task { await send(img) } } }
                Button("กลับไปตรวจ", role: .cancel) {}
            } message: { Text("ลูกค้าที่จ่ายผ่านเป๋าตังจะเห็นรูป QR ใหม่ทันที ระบบเก็บประวัติและแจ้งเตือนทุกเครื่องของคุณ") }
        }
    }

    private func flag(_ value: Bool, _ key: String) -> Binding<Bool> {
        Binding(get: { value }, set: { on in
            busy = true
            Task {
                do { try await store.patch([key: on]) } catch { Toast.show(error) }
                busy = false
            }
        })
    }

    private func send(_ img: UIImage) async {
        busy = true
        let file = await Task.detached(priority: .userInitiated) { ImageEncoder.payQR(img) }.value
        do {
            try await APIClient.shared.upload("/shop/payshop-qr", file: file, as: EmptyResponse.self)
            await store.load()
            version += 1
            Toast.show("บันทึกรูป QR แล้ว")
        } catch { Toast.show(error) }
        busy = false
    }
}

/// เวลาเปิด-ปิดรายวัน (สูงสุด 2 ช่วง/วัน) + เปิด-ปิดอัตโนมัติ
struct HoursEditor: View {
    @Binding var value: Hours

    var body: some View {
        Section2(title: "เวลาเปิด-ปิดร้าน") {
            SwitchRow(title: "เปิด-ปิดร้านอัตโนมัติตามเวลา", sub: "ปิดอยู่ = ร้านกดเปิด/ปิดเองที่หน้าออเดอร์ตามเดิม", on: $value.auto)
            ForEach([1, 2, 3, 4, 5, 6, 0], id: \.self) { d in
                Divider()
                day(d)
            }
            .opacity(value.auto ? 1 : 0.6)
        }
    }

    private func day(_ d: Int) -> some View {
        let slots = value.days.indices.contains(d) ? value.days[d] : []
        return VStack(alignment: .leading, spacing: 8) {
            Toggle(isOn: Binding(get: { !slots.isEmpty }, set: { set(d, $0 ? [[600, 1200]] : []) })) {
                HStack {
                    Text(dayNames[d]).font(.kBody)
                    if slots.isEmpty { Text("หยุด").hint() }
                }
            }
            .tint(Theme.brand)
            ForEach(Array(slots.enumerated()), id: \.offset) { i, s in
                HStack(spacing: 6) {
                    time("\(dayNames[d]) เวลาเปิด", s[0]) { m in edit(d, i, [m, s[1]]) }
                    Text("–")
                    time("\(dayNames[d]) เวลาปิด", s[1]) { m in edit(d, i, [s[0], m == 1439 ? 1440 : m]) }
                    Spacer(minLength: 0)
                    if slots.count > 1 { Button("ลบช่วง") { set(d, slots.enumerated().filter { $0.offset != i }.map(\.element)) }.font(.kFootnote) }
                }
            }
            if !slots.isEmpty {
                HStack(spacing: 16) {
                    if slots.count < 2 { Button("+ ช่วงเย็น") { set(d, slots + [[1020, 1200]]) } }
                    Button("ใช้กับทุกวัน") {
                        value.days = Array(repeating: slots, count: 7)
                        Toast.show("ใช้เวลาวัน\(dayNames[d])กับทุกวันแล้ว")
                    }
                }
                .font(.kFootnote.weight(.semibold))
            }
        }
    }

    private func set(_ d: Int, _ slots: [[Int]]) {
        while value.days.count < 7 { value.days.append([]) }
        value.days[d] = slots
    }

    private func edit(_ d: Int, _ i: Int, _ slot: [Int]) {
        guard value.days.indices.contains(d), value.days[d].indices.contains(i) else { return }
        value.days[d][i] = slot
    }

    private func time(_ label: String, _ minute: Int, _ change: @escaping (Int) -> Void) -> some View {
        MinutePicker(label: label, minute: Binding(get: { minute }, set: change))
    }
}

/// เลือกเวลา (นาทีของวัน 0–1439) · 24:00 แสดงเป็น 23:59
struct MinutePicker: View {
    let label: String
    @Binding var minute: Int
    var body: some View {
        DatePicker(label, selection: Binding(
            get: { Date(timeIntervalSince1970: TimeInterval(min(minute, 1439) * 60 - 7 * 3600)) },
            set: { minute = BKK.clock(Int($0.timeIntervalSince1970)).minute }
        ), displayedComponents: .hourAndMinute)
        .labelsHidden()
        .environment(\.timeZone, BKK.zone)
        .environment(\.locale, Locale(identifier: "en_GB"))
        .accessibilityLabel(label)
    }
}

/// เลือกวันที่ตามเวลาไทย
struct DayPicker: View {
    let label: String
    @Binding var date: Date
    var from: Date?
    var body: some View {
        Group {
            if let from {
                DatePicker(label, selection: $date, in: from..., displayedComponents: .date)
            } else {
                DatePicker(label, selection: $date, displayedComponents: .date)
            }
        }
        .font(.kSubheadline)
        .environment(\.timeZone, BKK.zone)
        .environment(\.calendar, BKK.calendar)
        .environment(\.locale, Locale(identifier: "th_TH"))
    }
}

// MARK: - QR โต๊ะ

/// QR ติดโต๊ะ: ใส่จำนวนหรือรายชื่อโต๊ะ → พิมพ์ A4 หน้าละ 6 ใบ หรือแชร์เป็น PDF
struct TableQrPage: View {
    @EnvironmentObject private var store: ShopStore
    @State private var input = "10"

    var body: some View {
        let tables = TableQR.parse(input)
        Page(title: "พิมพ์ QR โต๊ะ") {
            if store.shop?.acceptDinein != true {
                NoteBox(text: "เปิด \"กินที่ร้าน\" ในตั้งค่าร้านก่อน ลูกค้าจึงจะสแกน QR โต๊ะแล้วสั่งได้", tone: .warn)
                NavigationLink(value: Route.settings) { Text("ไปตั้งค่าร้าน") }.buttonStyle(SecondaryButtonStyle())
            } else if let shop = store.shop {
                VStack(alignment: .leading, spacing: 10) {
                    Field(label: "โต๊ะที่จะพิมพ์", text: $input, hint: "ใส่จำนวนโต๊ะ เช่น 10 (โต๊ะ 1–10) หรือชื่อคั่นด้วยจุลภาค เช่น A1, A2, VIP หรือช่วง A1-A5 · ครั้งละไม่เกิน 100 โต๊ะ", multiline: true)
                    Text("\(tables.count) โต๊ะ · กระดาษ A4 หน้าละ 6 ใบ").hint()
                    HStack(spacing: 8) {
                        Button("พิมพ์") { printCards(shop, tables) }.buttonStyle(PrimaryButtonStyle())
                        ShareLink(item: TableQR.Document(shopId: shop.id, shopName: shop.name, tables: tables), preview: SharePreview("QR โต๊ะ \(shop.name)")) { Text("บันทึก/ส่ง PDF") }
                            .buttonStyle(SecondaryButtonStyle(height: 50))
                    }
                    .disabled(tables.isEmpty)
                    Text("ลูกค้าสแกนแล้วเปิดหน้าร้าน เลือกกินที่ร้านและใส่ชื่อโต๊ะให้อัตโนมัติ").hint()
                }
                .card()
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 150, maximum: 320), spacing: 10)], spacing: 10) {
                    ForEach(tables, id: \.self) { t in
                        VStack(spacing: 6) {
                            Text(shop.name).font(.kFootnote).lineLimit(1)
                            if let img = TableQR.image(TableQR.url(shop.id, t)) { Image(uiImage: img).interpolation(.none).resizable().scaledToFit().frame(maxWidth: 130) }
                            Text(TableQR.title(t)).font(.system(size: 18, weight: .bold)).lineLimit(1).minimumScaleFactor(0.6)
                            Text("สแกนเพื่อสั่งอาหาร กินที่ร้าน").font(.kCaption2).lineLimit(1).minimumScaleFactor(0.7)
                        }
                        .foregroundStyle(.black)
                        .padding(12)
                        .frame(maxWidth: .infinity)
                        .background(.white, in: RoundedRectangle(cornerRadius: 14))
                        .overlay(RoundedRectangle(cornerRadius: 14).stroke(Theme.line))
                        .accessibilityElement(children: .ignore)
                        .accessibilityLabel("QR \(TableQR.title(t))")
                    }
                }
            }
        }
    }

    private func printCards(_ shop: MyShop, _ tables: [String]) {
        let c = UIPrintInteractionController.shared
        let info = UIPrintInfo(dictionary: nil)
        info.outputType = .general
        info.jobName = "QR โต๊ะ \(shop.name)"
        c.printInfo = info
        c.printingItem = TableQR.pdf(shopId: shop.id, shopName: shop.name, tables: tables)
        c.present(animated: true)
    }
}

enum TableQR {
    static let limit = 100

    /// "10" = โต๊ะ 1–10 · "A1-A5" = ช่วง · "A1, VIP" = ตามรายการ (shared/table.ts parseTableList)
    static func parse(_ input: String) -> [String] {
        let parts = input.components(separatedBy: CharacterSet(charactersIn: ",\n、;")).map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
        var out: [String] = []
        func push(_ raw: String) {
            let clean = raw.split(whereSeparator: \.isWhitespace).joined(separator: " ")
            let label = String(clean.prefix(20)).trimmingCharacters(in: .whitespaces)
            if !label.isEmpty, !out.contains(label), out.count < limit { out.append(label) }
        }
        if parts.count == 1, let n = Int(parts[0]), n > 0, parts[0].allSatisfy(\.isASCII) {
            (1...min(n, limit)).forEach { push(String($0)) }
            return out
        }
        for p in parts {
            if let m = p.wholeMatch(of: /(\D*?)\s*(\d+)\s*[-–]\s*(\D*?)\s*(\d+)/), m.3.isEmpty || m.3 == m.1, let a = Int(m.2), let b = Int(m.4), b >= a {
                for i in a...min(b, a + limit) { push("\(m.1)\(i)") }
            } else {
                push(p)
            }
        }
        return out
    }

    static func title(_ label: String) -> String { label.hasPrefix("โต๊ะ") || label.lowercased().hasPrefix("table") ? label : "โต๊ะ \(label)" }

    static func url(_ shopId: String, _ label: String) -> String {
        let ok = CharacterSet(charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_.!~*'()")
        return "\(Config.customerOrigin.absoluteString)/s/\(shopId)?table=\(label.addingPercentEncoding(withAllowedCharacters: ok) ?? label)"
    }

    private static let context = CIContext()

    static func image(_ text: String) -> UIImage? {
        let f = CIFilter.qrCodeGenerator()
        f.message = Data(text.utf8)
        f.correctionLevel = "M"
        guard let out = f.outputImage?.transformed(by: CGAffineTransform(scaleX: 10, y: 10)), let cg = context.createCGImage(out, from: out.extent) else { return nil }
        return UIImage(cgImage: cg)
    }

    /// การ์ด 2 × 3 ใบต่อหน้า A4
    static func pdf(shopId: String, shopName: String, tables: [String]) -> Data {
        let page = CGRect(x: 0, y: 0, width: 595, height: 842)
        let margin: CGFloat = 28, gap: CGFloat = 14
        let w = (page.width - margin * 2 - gap) / 2, h = (page.height - margin * 2 - gap * 2) / 3
        func line(_ s: String, _ size: CGFloat, _ weight: UIFont.Weight, _ y: CGFloat, _ cell: CGRect) {
            let style = NSMutableParagraphStyle()
            style.alignment = .center
            style.lineBreakMode = .byTruncatingTail
            NSAttributedString(string: s, attributes: [.font: UIFont.systemFont(ofSize: size, weight: weight), .foregroundColor: UIColor.black, .paragraphStyle: style])
                .draw(in: CGRect(x: cell.minX + 10, y: y, width: cell.width - 20, height: size * 1.6))
        }
        return UIGraphicsPDFRenderer(bounds: page).pdfData { ctx in
            for (i, t) in tables.enumerated() {
                if i % 6 == 0 { ctx.beginPage() }
                let col = CGFloat(i % 2), row = CGFloat((i % 6) / 2)
                let cell = CGRect(x: margin + col * (w + gap), y: margin + row * (h + gap), width: w, height: h)
                UIColor.lightGray.setStroke()
                UIBezierPath(roundedRect: cell, cornerRadius: 10).stroke()
                line(shopName, 13, .medium, cell.minY + 12, cell)
                let side: CGFloat = 140
                let box = CGRect(x: cell.midX - side / 2, y: cell.minY + 36, width: side, height: side)
                ctx.cgContext.interpolationQuality = .none
                image(url(shopId, t))?.draw(in: box)
                line(title(t), 22, .bold, box.maxY + 4, cell)
                line("สแกนเพื่อสั่งอาหาร กินที่ร้าน", 10.5, .regular, box.maxY + 36, cell)
                line("Scan to order · Dine in", 9.5, .regular, box.maxY + 51, cell)
            }
        }
    }

    struct Document: Transferable {
        let shopId: String
        let shopName: String
        let tables: [String]
        static var transferRepresentation: some TransferRepresentation {
            DataRepresentation(exportedContentType: .pdf) { d in await MainActor.run { TableQR.pdf(shopId: d.shopId, shopName: d.shopName, tables: d.tables) } }
        }
    }
}
