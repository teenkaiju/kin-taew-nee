import SwiftUI

// หน้าย่อยของบัญชี (แคนวาส iOS แถว "บัญชี · ใหม่"): สรุปการกิน · ประวัติการสั่ง · โปรด · ที่อยู่ · โค้ด

// MARK: - สรุปการกิน (AcctSummary)

struct AcctSummaryView: View {
    @State private var month: String?
    @State private var months: [String] = []
    @State private var data: EatingSummary?
    @State private var loaded = false

    /// ใช้ /account/summary ถ้าเซิร์ฟเวอร์มี ไม่งั้นคิดจากประวัติการจ่ายของเดือนนั้น (ไม่มีเมนูที่สั่งบ่อย)
    static func fetch(month: String?) async -> EatingSummary? {
        let q = month.map { "?month=\($0)" } ?? ""
        if let s = try? await APIClient.shared.getIfAvailable("/account/summary" + q, as: EatingSummary.self) {
            return s
        }
        guard let h = try? await APIClient.shared.get("/orders/history" + q, as: PaymentsHistory.self) else { return nil }
        return fromHistory(h)
    }

    static func fromHistory(_ h: PaymentsHistory) -> EatingSummary {
        let paid = h.orders.filter { $0.paidAt != nil && !["cancelled", "rejected"].contains($0.status) }
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = AcctFormat.bangkok
        let dayOf = { (o: PaymentsHistory.Row) in cal.component(.day, from: Date(timeIntervalSince1970: TimeInterval(o.createdAt))) }
        let weeks = Int((Double(AcctFormat.daysIn(h.month)) / 7).rounded(.up))
        let weekly = (0..<weeks).map { w in paid.filter { (dayOf($0) - 1) / 7 == w }.reduce(0) { $0 + $1.total } }
        let byShop = Dictionary(grouping: paid, by: \.shopName)
            .map { EatingSummary.TopShop(id: $0.key, name: $0.key, orders: $0.value.count) }
            .sorted { $0.orders > $1.orders }
        let hours = Dictionary(grouping: paid) { cal.component(.hour, from: Date(timeIntervalSince1970: TimeInterval($0.createdAt))) }
        let spent = paid.reduce(0) { $0 + $1.total }
        return EatingSummary(month: h.month, orders: paid.count, spent: spent, weekly: weekly,
                             topShops: Array(byShop.prefix(3)), usualHour: hours.max { $0.value.count < $1.value.count }?.key)
    }

    var body: some View {
        List {
            if let d = data {
                Section {
                    let all = months.contains(d.month) ? months : [d.month] + months
                    if all.count > 1 {
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 8) {
                                ForEach(all, id: \.self) { m in
                                    Chip(title: AcctFormat.monthName(m, withYear: true), on: m == d.month) { month = m }
                                }
                            }
                        }
                    }
                    HStack(spacing: 0) {
                        big("\(d.orders)", "ออเดอร์")
                        big(baht(d.spent), "ใช้ไป")
                        big(baht(d.average), "เฉลี่ยต่อมื้อ")
                    }
                    if let p = d.prevSpent, p > 0 {
                        Text(d.spent >= p ? "มากกว่าเดือนก่อน \(baht(d.spent - p))" : "น้อยกว่าเดือนก่อน \(baht(p - d.spent))")
                            .font(.kFootnote).foregroundStyle(Theme.muted)
                    }
                }
                if let weekly = d.weekly, !weekly.isEmpty {
                    Section("ใช้ไปรายสัปดาห์") { WeekBars(values: weekly, labels: d.weekLabels) }
                }
                if let shops = d.topShops, !shops.isEmpty {
                    Section("ร้านที่สั่งบ่อย") {
                        ForEach(Array(shops.enumerated()), id: \.offset) { i, s in
                            HStack {
                                Text("\(i + 1)").font(.kHeadline).foregroundStyle(Theme.brand).frame(width: 22)
                                Text(s.name)
                                Spacer()
                                Text("\(s.orders) ครั้ง").foregroundStyle(Theme.muted)
                            }
                        }
                    }
                }
                if d.topMenu != nil || d.usualHour != nil {
                    Section {
                        if let t = d.topMenu {
                            LabeledContent("เมนูที่สั่งบ่อย", value: "\(t.name) ×\(t.qty)")
                        }
                        if let h = d.usualHourText {
                            LabeledContent("ชอบสั่งช่วง", value: h)
                        }
                    }
                }
                Section {} footer: { Text("สรุปนี้เห็นแค่คุณ ร้านไม่เห็น · นับเฉพาะออเดอร์ที่ร้านยืนยันเงินแล้ว") }
            } else if loaded {
                ContentUnavailableView("ยังไม่มีข้อมูลเดือนนี้", systemImage: "chart.bar")
            } else {
                ProgressView().frame(maxWidth: .infinity)
            }
        }
        .navigationTitle("สรุปการกิน")
        .navigationBarTitleDisplayMode(.inline)
        .task {
            months = (try? await APIClient.shared.get("/orders/history", as: PaymentsHistory.self).months) ?? []
        }
        .task(id: month) {
            data = await Self.fetch(month: month)
            loaded = true
        }
    }

    private func big(_ v: String, _ l: String) -> some View {
        VStack(spacing: 2) {
            Text(v).font(.kTitle3).lineLimit(1).minimumScaleFactor(0.6)
            Text(l).font(.kCaption).foregroundStyle(Theme.muted)
        }
        .frame(maxWidth: .infinity)
    }
}

private struct WeekBars: View {
    let values: [Int]
    let labels: [String]
    var body: some View {
        let top = max(1, values.max() ?? 1)
        HStack(alignment: .bottom, spacing: 10) {
            ForEach(Array(values.enumerated()), id: \.offset) { i, v in
                VStack(spacing: 4) {
                    Text(v > 0 ? baht(v) : "–").font(.kCaption2).foregroundStyle(Theme.muted).lineLimit(1).minimumScaleFactor(0.7)
                    RoundedRectangle(cornerRadius: 6)
                        .fill(Theme.brand.opacity(v == top ? 1 : 0.45))
                        .frame(height: max(4, 90 * CGFloat(v) / CGFloat(top)))
                    Text(i < labels.count ? labels[i] : "").font(.kCaption)
                }
                .frame(maxWidth: .infinity)
            }
        }
        .frame(height: 130, alignment: .bottom)
        .padding(.vertical, 6)
        .accessibilityElement(children: .combine)
    }
}

// MARK: - ประวัติการสั่ง (AcctHistory)

struct AcctHistoryView: View {
    @State private var orders: [OrderRow]?
    @State private var query = ""
    @State private var filter = "all"
    @State private var error: String?
    @State private var more = true
    @State private var loadingMore = false

    private static let filters: [(String, String)] = [("all", "ทั้งหมด"), ("pickup", "รับที่ร้าน"), ("delivery", "ร้านส่ง"), ("dinein", "กินที่ร้าน"), ("cancelled", "ยกเลิก")]
    private static let page = 30

    private var groups: [(String, [OrderRow])] {
        let g = Dictionary(grouping: orders ?? []) { AcctFormat.monthKey($0.createdAt) }
        return g.keys.sorted(by: >).map { ($0, g[$0]!.sorted { $0.createdAt > $1.createdAt }) }
    }

    var body: some View {
        List {
            Section {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(Self.filters, id: \.0) { f in Chip(title: f.1, on: filter == f.0) { filter = f.0 } }
                    }
                }
            }
            if let error { Section { ErrorBanner(message: error) } }
            ForEach(groups, id: \.0) { month, list in
                Section {
                    ForEach(list) { o in
                        NavigationLink(value: Route.order(o.id)) {
                            VStack(alignment: .leading, spacing: 3) {
                                HStack {
                                    Text(o.shopName).font(.kHeadline)
                                    Spacer()
                                    Text(baht(o.total)).font(.kSubheadline.weight(.semibold))
                                }
                                if let s = o.itemSummary {
                                    Text(s).font(.kSubheadline).foregroundStyle(Theme.muted).lineLimit(1)
                                }
                                Text("\(Labels.status(o.status)) · \(Labels.method(o.method)) · \(AcctFormat.day(o.createdAt))")
                                    .font(.kCaption).foregroundStyle(Theme.muted)
                            }
                        }
                        .onAppear { if o.id == orders?.last?.id { Task { await loadMore() } } }
                    }
                } header: {
                    let paid = list.filter { !["cancelled", "rejected"].contains($0.status) }
                    Text("\(AcctFormat.monthName(month, withYear: true)) · \(list.count) ออเดอร์ · \(baht(paid.reduce(0) { $0 + $1.total }))")
                }
            }
            if let orders, orders.isEmpty {
                Text(query.isEmpty ? "ยังไม่มีออเดอร์" : "ไม่พบร้านหรือเมนูนี้").foregroundStyle(Theme.muted)
            }
            if loadingMore { ProgressView().frame(maxWidth: .infinity) }
            Section {} footer: { Text("แตะออเดอร์เพื่อดูรายละเอียด สั่งอีกครั้ง หรือแจ้งปัญหา") }
        }
        .overlay { if orders == nil && error == nil { ProgressView() } }
        .searchable(text: $query, prompt: "ค้นหาร้านหรือเมนู")
        .navigationTitle("ประวัติการสั่ง")
        .navigationBarTitleDisplayMode(.inline)
        .task(id: "\(filter)|\(query)") {
            if !query.isEmpty { try? await Task.sleep(for: .milliseconds(350)) }
            guard !Task.isCancelled else { return }
            orders = nil
            more = true
            await fetch(before: nil)
        }
    }

    private func path(before: Int?) -> String {
        var q = ["limit=\(Self.page)"]
        if filter != "all" { q.append("filter=\(filter)") }
        let t = query.trimmingCharacters(in: .whitespaces)
        if !t.isEmpty, let e = t.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) { q.append("q=\(e)") }
        if let before { q.append("before=\(before)") }
        return "/orders?" + q.joined(separator: "&")
    }

    private func fetch(before: Int?) async {
        do {
            let list = try await APIClient.shared.get(path(before: before), as: OrdersResponse.self).orders
            if before == nil {
                orders = list
            } else {
                let have = Set((orders ?? []).map(\.id))
                orders = (orders ?? []) + list.filter { !have.contains($0.id) }
            }
            more = list.count >= Self.page
            error = nil
        } catch {
            self.error = error.localizedDescription
        }
    }

    private func loadMore() async {
        guard more, !loadingMore, let last = orders?.last else { return }
        loadingMore = true
        await fetch(before: last.createdAt)
        loadingMore = false
    }
}

// MARK: - ร้านและเมนูโปรด (AcctFavorites)

struct AcctFavoritesView: View {
    @EnvironmentObject private var favorites: FavoritesStore
    @State private var tab = 0
    @State private var data: AccountFavorites?
    @State private var fallbackShops: [ShopSummary]?

    var body: some View {
        List {
            if let data {
                Picker("แสดง", selection: $tab) {
                    Text("ร้าน (\(data.shops.count))").tag(0)
                    Text("เมนู (\(data.menus.count))").tag(1)
                }
                .pickerStyle(.segmented)
                .listRowBackground(Color.clear)
                if tab == 0 {
                    if data.shops.isEmpty { empty("ยังไม่มีร้านโปรด กดหัวใจที่หน้าร้านเพื่อเก็บไว้") }
                    ForEach(data.shops) { s in
                        shopRow(id: s.id, name: s.name, image: s.imageUrl,
                                sub: s.rating.map { String(format: "★ %.1f", $0) } ?? "ยังไม่มีคะแนน")
                    }
                } else {
                    if data.menus.isEmpty { empty("ยังไม่มีเมนูโปรด กดหัวใจที่เมนูในหน้าร้านเพื่อเก็บไว้") }
                    ForEach(data.menus) { m in
                        NavigationLink(value: Route.shop(m.shopId)) {
                            HStack(spacing: 12) {
                                RemoteImage(path: m.imageUrl, placeholder: m.name.initial)
                                    .frame(width: 52, height: 52)
                                    .clipShape(RoundedRectangle(cornerRadius: 12))
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(m.name).font(.kHeadline)
                                    Text("\(m.shopName) · \(baht(m.price))").font(.kFootnote).foregroundStyle(Theme.muted)
                                    if m.available == false { Text("หมดอยู่").font(.kCaption).foregroundStyle(Theme.bad) }
                                }
                            }
                        }
                        .swipeActions {
                            Button("เอาออก", role: .destructive) { Task { await removeMenu(m.id) } }
                        }
                    }
                }
            } else if let shops = fallbackShops {
                let fav = shops.filter { favorites.ids.contains($0.id) }
                if fav.isEmpty { empty("ยังไม่มีร้านโปรด กดหัวใจที่หน้าร้านเพื่อเก็บไว้") }
                ForEach(fav) { s in
                    shopRow(id: s.id, name: s.name, image: s.imageUrl, sub: s.isOpen ? "เปิดอยู่ · \(s.queueText)" : "ปิดอยู่")
                }
            }
            Section {} footer: { Text("ปัดซ้ายเพื่อเอาออก · ร้านโปรดเปิดร้านแล้วแจ้งเตือนได้ ตั้งที่ ตั้งค่า > การแจ้งเตือน") }
        }
        .overlay { if data == nil && fallbackShops == nil { ProgressView() } }
        .navigationTitle("ร้านและเมนูโปรด")
        .navigationBarTitleDisplayMode(.inline)
        .task { await load() }
    }

    private func empty(_ t: String) -> some View { Text(t).foregroundStyle(Theme.muted) }

    private func shopRow(id: String, name: String, image: String?, sub: String) -> some View {
        NavigationLink(value: Route.shop(id)) {
            HStack(spacing: 12) {
                RemoteImage(path: image, placeholder: name.initial)
                    .frame(width: 52, height: 52)
                    .clipShape(RoundedRectangle(cornerRadius: 12))
                VStack(alignment: .leading, spacing: 2) {
                    Text(name).font(.kHeadline)
                    Text(sub).font(.kFootnote).foregroundStyle(Theme.muted)
                }
            }
        }
        .swipeActions {
            Button("เอาออก", role: .destructive) {
                favorites.toggle(id)
                data = data.map { AccountFavorites(shops: $0.shops.filter { $0.id != id }, menus: $0.menus) }
            }
        }
    }

    private func load() async {
        await favorites.load()
        if let d = try? await APIClient.shared.getIfAvailable("/account/favorites", as: AccountFavorites.self) {
            data = d
        } else {
            fallbackShops = (try? await APIClient.shared.get("/shops", as: ShopsResponse.self).shops) ?? []
        }
    }

    private func removeMenu(_ id: String) async {
        if favorites.menuIds.contains(id) {
            favorites.toggleMenu(id)
        } else {
            try? await APIClient.shared.delete("/account/favorite-menus/\(id)")
        }
        data = data.map { AccountFavorites(shops: $0.shops, menus: $0.menus.filter { $0.id != id }) }
    }
}

// MARK: - ที่อยู่ที่บันทึกไว้ (AcctAddresses)

struct AcctAddressesView: View {
    @EnvironmentObject private var session: Session
    @State private var data: AddressesResponse?
    @State private var available = true
    @State private var editing: SavedAddress?
    @State private var adding = false
    @State private var editProfile = false
    @State private var error: String?

    var body: some View {
        List {
            if let data {
                if data.addresses.isEmpty { Text("ยังไม่มีที่อยู่ที่บันทึกไว้").foregroundStyle(Theme.muted) }
                ForEach(data.addresses) { a in
                    Button { editing = a } label: { addressRow(label: a.label, note: [a.nick.isEmpty ? "" : a.placeName, a.note ?? ""].filter { !$0.isEmpty }.joined(separator: " · "), main: a.isDefault == true, point: MapPoint(lat: a.lat, lng: a.lng)) }
                        .buttonStyle(.plain)
                }
                .onDelete { idx in
                    let ids = idx.map { data.addresses[$0].id }
                    // แถวจางหายแล้วปิดช่องทันที (โหลดของจริงตามหลัง)
                    withAnimation(Motion.out(0.3)) {
                        self.data = AddressesResponse(addresses: data.addresses.filter { !ids.contains($0.id) }, max: data.max)
                    }
                    Task {
                        for id in ids { try? await APIClient.shared.delete("/account/addresses/\(id)") }
                        await load()
                    }
                }
                if data.addresses.count < (data.max ?? 10) {
                    Button { adding = true } label: { Label("เพิ่มที่อยู่ใหม่", systemImage: "plus") }
                }
            } else if !available {
                // เซิร์ฟเวอร์ยังไม่เปิดที่อยู่หลายที่: ใช้ "ที่ส่งประจำ" ในโปรไฟล์ไปก่อน
                let home = session.user?.homeNote ?? ""
                if home.isEmpty {
                    Text("ยังไม่มีที่อยู่ที่บันทึกไว้").foregroundStyle(Theme.muted)
                } else {
                    addressRow(label: "ที่ส่งประจำ", note: home, main: true)
                }
                Button(home.isEmpty ? "เพิ่มที่ส่งประจำ" : "แก้ที่ส่งประจำ") { editProfile = true }
            }
            if let error { Section { ErrorBanner(message: error) } }
            Section {} footer: {
                Text("ใช้กับร้านที่ส่งเองเท่านั้น ร้านเห็นชื่อสถานที่ ข้อความฝาก และเบอร์โทรที่ใส่ตอนสั่ง เฉพาะออเดอร์ที่ให้ส่ง ไม่เห็นชื่อเรียกของคุณ")
            }
        }
        .overlay { if data == nil && available { ProgressView() } }
        .navigationTitle("ที่อยู่ที่บันทึกไว้")
        .navigationBarTitleDisplayMode(.inline)
        .task { await load() }
        .sheet(item: $editing) { a in AddressForm(address: a) { await load() } }
        .sheet(isPresented: $adding) { AddressForm(address: nil) { await load() } }
        .sheet(isPresented: $editProfile) { ProfileEditView() }
    }

    private func addressRow(label: String, note: String?, main: Bool, point: MapPoint? = nil) -> some View {
        VStack(alignment: .leading, spacing: 3) {
            HStack {
                Text(label).font(.kHeadline)
                if main { Tag(text: "ที่ส่งประจำ") }
            }
            if let note, !note.isEmpty { Text(note).font(.kSubheadline).foregroundStyle(Theme.muted) }
            if let point { PlaceThumb(point: point).padding(.top, 5) }
        }
        .padding(.vertical, 2)
    }

    private func load() async {
        do {
            if let r = try await APIClient.shared.getIfAvailable("/account/addresses", as: AddressesResponse.self) {
                data = r
                error = nil
            } else {
                available = false
            }
        } catch {
            self.error = error.localizedDescription
        }
    }
}

/// เพิ่ม/แก้ที่อยู่: ชื่อ + รายละเอียดฝากถึงร้าน + หมุด (ใช้ตำแหน่งตอนนี้)
private struct AddressForm: View {
    let address: SavedAddress?
    let onSaved: () async -> Void
    @Environment(\.dismiss) private var dismiss
    @StateObject private var loc = LocationProvider()
    @State private var nick = ""
    @State private var place = ""
    @State private var note = ""
    @State private var isDefault = false
    @State private var pin: (lat: Double, lng: Double)?
    @State private var busy = false
    @State private var error: String?
    @State private var searches = 0

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    PlaceFields(nick: $nick, place: $place)
                    TextField("รายละเอียดและฝากถึงร้าน เช่น หอ 3 ห้อง 512 โทรเมื่อถึง", text: $note, axis: .vertical)
                    Toggle("ใช้เป็นที่ส่งประจำ", isOn: $isDefault).tint(Theme.brand)
                }
                Section {
                    PinPicker(point: pin.map { MapPoint(lat: $0.lat, lng: $0.lng) }, onLocate: { loc.request() }, onSearch: { searches += 1 }, onName: { n, _ in place = n }) { pin = ($0.lat, $0.lng) }
                        .id(PinPicker.row)
                        .listRowSeparator(.hidden)
                    pinStatus(set: pin != nil)
                    if let e = loc.error { Text(e).font(.kFootnote).foregroundStyle(Theme.bad) }
                } footer: {
                    Text("ร้านใช้หมุดคิดค่าส่งและหาทาง")
                }
                if let error { ErrorBanner(message: error) }
            }
            .showsPicker(on: searches)
            .navigationTitle(address == nil ? "เพิ่มที่อยู่" : "แก้ที่อยู่")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("ยกเลิก") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button(busy ? "กำลังบันทึก…" : "บันทึก") { Task { await save() } }
                        .disabled(busy || pin == nil || place.trimmingCharacters(in: .whitespaces).isEmpty)
                }
            }
            .onAppear {
                nick = address?.nick ?? ""
                place = address?.placeName ?? ""
                note = address?.note ?? ""
                isDefault = address?.isDefault ?? false
                if let a = address { pin = (a.lat, a.lng) } else { loc.request() }
            }
            .onChange(of: loc.location) { _, l in
                if let l { pin = (l.coordinate.latitude, l.coordinate.longitude) }
            }
        }
        .solidSheet()
    }

    private func save() async {
        guard let pin else { return }
        busy = true
        defer { busy = false }
        let body = SavedAddress.names(nick: nick, place: place).merging(["note": note, "lat": pin.lat, "lng": pin.lng, "is_default": isDefault]) { $1 }
        do {
            if let a = address {
                try await APIClient.shared.send("/account/addresses/\(a.id)", method: "PATCH", json: body)
            } else {
                try await APIClient.shared.send("/account/addresses", method: "POST", json: body)
            }
            await onSaved()
            dismiss()
        } catch {
            self.error = error.localizedDescription
        }
    }
}

// MARK: - โค้ดส่วนลดของฉัน (AcctCodes)

struct AcctCodesView: View {
    @State private var codes: [MyCode] = []
    @State private var tab = "available"
    @State private var input = ""
    @State private var busy = false
    @State private var error: String?

    var body: some View {
        List {
            Section {
                HStack {
                    TextField("ใส่โค้ดส่วนลด", text: $input)
                        .textInputAutocapitalization(.characters)
                        .autocorrectionDisabled()
                    Button(busy ? "…" : "เพิ่ม") { Task { await add() } }
                        .disabled(busy || input.trimmingCharacters(in: .whitespaces).isEmpty)
                }
                if let error { ErrorBanner(message: error) }
            }
            Picker("แสดง", selection: $tab) {
                Text("ใช้ได้ (\(codes.filter { $0.tab == "available" }.count))").tag("available")
                Text("ใช้แล้ว").tag("used")
                Text("หมดอายุ").tag("expired")
            }
            .pickerStyle(.segmented)
            .listRowBackground(Color.clear)
            let shown = codes.filter { $0.tab == tab }
            if shown.isEmpty { Text("ไม่มีโค้ด").foregroundStyle(Theme.muted) }
            ForEach(shown) { c in
                VStack(alignment: .leading, spacing: 6) {
                    HStack(alignment: .firstTextBaseline) {
                        if let a = c.amountText {
                            Text("ลด \(a)").font(.kTitle2).foregroundStyle(tab == "available" ? Theme.brand : Theme.muted)
                        }
                        Text(c.code).font(c.amountText == nil ? Font.kTitle3.monospaced() : Font.kSubheadline.monospaced())
                            .foregroundStyle(c.amountText == nil && tab == "available" ? Theme.brand : Theme.muted)
                        Spacer()
                        if let e = c.expiresAt { Text("ถึง \(AcctFormat.day(e))").font(.kFootnote).foregroundStyle(Theme.muted) }
                    }
                    if let d = c.conditionText, !d.isEmpty { Text(d).font(.kSubheadline) }
                    if !c.sourceText.isEmpty { Text(c.sourceText).font(.kFootnote).foregroundStyle(Theme.muted) }
                    if tab == "available" {
                        HStack {
                            CopyButton(text: c.code, title: "คัดลอกโค้ด")
                                .buttonStyle(.bordered)
                            if let sid = c.shopId {
                                NavigationLink("ใช้เลย", value: Route.shop(sid))
                                    .buttonStyle(.borderedProminent).tint(Theme.brand)
                            }
                        }
                        .font(.kSubheadline.weight(.semibold))
                    }
                }
                .padding(.vertical, 4)
                .swipeActions {
                    if c.source == "shop" {
                        Button("เอาออก", role: .destructive) { Task { await remove(c) } }
                    }
                }
            }
            Section {} footer: { Text("ใส่โค้ดตอนจ่ายในตะกร้าได้เลย โค้ดชวนเพื่อนและโค้ดของกินแถวนี้ใช้ได้ทุกร้าน") }
        }
        .navigationTitle("โค้ดส่วนลดของฉัน")
        .navigationBarTitleDisplayMode(.inline)
        .task { await load() }
    }

    private func load() async {
        codes = (try? await APIClient.shared.getIfAvailable("/account/codes", as: MyCodesResponse.self))?.codes ?? []
    }

    private func add() async {
        busy = true
        defer { busy = false }
        do {
            try await APIClient.shared.send("/account/codes", method: "POST", json: ["code": input.trimmingCharacters(in: .whitespaces).uppercased()])
            input = ""
            error = nil
            await load()
        } catch {
            self.error = error.localizedDescription
        }
    }

    private func remove(_ c: MyCode) async {
        try? await APIClient.shared.delete("/account/codes/\(c.id)")
        await load()
    }
}
