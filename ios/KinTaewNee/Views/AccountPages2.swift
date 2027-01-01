import SwiftUI
import PhotosUI
import CoreLocation

// หน้าย่อยของบัญชี (ต่อ): ข้อมูลการกิน · รีวิว · ชวนเพื่อน · ตั้งค่า · แจ้งเตือน · ตั้งค่าแอป · บัญชีที่เชื่อม · แจ้งปัญหา

// MARK: - ข้อมูลการกิน (AcctDiet)

/// ข้อมูลการกินเก็บที่เซิร์ฟเวอร์ (/account/diet) · nil = เซิร์ฟเวอร์ยังไม่เปิด (ซ่อนแถวและปุ่มตอนสั่ง)
enum DietStore {
    static func load() async -> DietInfo? {
        (try? await APIClient.shared.getIfAvailable("/account/diet", as: DietResponse.self))?.diet
    }

    static func save(_ d: DietInfo) async throws {
        try await APIClient.shared.send("/account/diet", method: "PUT", json: d.json)
    }
}

struct AcctDietView: View {
    @State private var diet = DietInfo()
    @State private var loaded = false
    @State private var custom = ""
    @State private var error: String?
    @State private var saveTask: Task<Void, Never>?

    var body: some View {
        List {
            Section {} footer: { Text("เก็บไว้ที่นี่ ตอนสั่งคุณเลือกเองว่าจะส่งให้ร้านไหม") }
            Section("แพ้อาหาร") {
                FlowChips(options: DietInfo.allergyPresets + diet.allergies.filter { !DietInfo.allergyPresets.contains($0) },
                          selected: Set(diet.allergies)) { toggle(\.allergies, $0) }
                HStack {
                    TextField("เพิ่มเอง", text: $custom)
                    Button("เพิ่ม") {
                        let t = String(custom.trimmingCharacters(in: .whitespaces).prefix(30))
                        if !t.isEmpty, !diet.allergies.contains(t) { diet.allergies.append(t) }
                        custom = ""
                    }
                    .disabled(custom.trimmingCharacters(in: .whitespaces).isEmpty)
                }
            }
            Section("ความเผ็ด") {
                FlowChips(options: DietInfo.spiceLabels.map { $0.1 },
                          selected: Set(DietInfo.spiceLabels.filter { $0.0 == diet.spice }.map { $0.1 })) { label in
                    let key = DietInfo.spiceLabels.first { $0.1 == label }?.0
                    diet.spice = diet.spice == key ? nil : key
                }
            }
            Section("แบบการกิน") {
                FlowChips(options: DietInfo.dietPresets, selected: Set(diet.diets)) { toggle(\.diets, $0) }
            }
            Section("อื่น ๆ") {
                TextField("เช่น ไม่ใส่ผงชูรส", text: $diet.note, axis: .vertical)
            }
            if !diet.isEmpty {
                Section("ร้านจะเห็นแบบนี้ เมื่อคุณเลือกส่ง") {
                    Text(diet.text).font(.kSubheadline)
                }
            }
            if let error { Section { ErrorBanner(message: error) } }
            Section {} footer: {
                Text("ร้านเล็กหลายร้านใช้ครัวร่วมกัน ถ้าแพ้รุนแรง แชทถามร้านก่อนสั่งทุกครั้ง")
            }
        }
        .navigationTitle("ข้อมูลการกิน")
        .navigationBarTitleDisplayMode(.inline)
        .task {
            if let d = await DietStore.load() { diet = d }
            loaded = true
        }
        .onChange(of: diet) { _, new in
            guard loaded else { return }
            // บันทึกเองหลังหยุดแก้ครู่หนึ่ง
            saveTask?.cancel()
            saveTask = Task {
                try? await Task.sleep(for: .milliseconds(600))
                guard !Task.isCancelled else { return }
                do { try await DietStore.save(new); error = nil }
                catch { self.error = error.localizedDescription }
            }
        }
    }

    private func toggle(_ kp: WritableKeyPath<DietInfo, [String]>, _ v: String) {
        if let i = diet[keyPath: kp].firstIndex(of: v) { diet[keyPath: kp].remove(at: i) } else { diet[keyPath: kp].append(v) }
    }
}

/// ชิปเลือกหลายอันแบบตัดบรรทัด
struct FlowChips: View {
    let options: [String]
    let selected: Set<String>
    let onTap: (String) -> Void
    var body: some View {
        WrapLayout(spacing: 8) {
            ForEach(options, id: \.self) { o in Chip(title: o, on: selected.contains(o)) { onTap(o) } }
        }
        .padding(.vertical, 4)
    }
}

/// วางของเรียงซ้ายไปขวา เต็มแถวแล้วขึ้นแถวใหม่
struct WrapLayout: Layout {
    var spacing: CGFloat = 8
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let width = proposal.width ?? .infinity
        var x: CGFloat = 0, y: CGFloat = 0, row: CGFloat = 0, maxX: CGFloat = 0
        for s in subviews {
            let size = s.sizeThatFits(.unspecified)
            if x > 0, x + size.width > width { x = 0; y += row + spacing; row = 0 }
            x += size.width + spacing
            row = max(row, size.height)
            maxX = max(maxX, x - spacing)
        }
        return CGSize(width: min(maxX, width), height: y + row)
    }
    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var x = bounds.minX, y = bounds.minY, row: CGFloat = 0
        for s in subviews {
            let size = s.sizeThatFits(.unspecified)
            // +0.5: ความกว้างที่ระบบปัดลงต้องไม่ทำให้ชิ้นสุดท้ายหล่นไปแถวใหม่
            if x > bounds.minX, x + size.width > bounds.maxX + 0.5 { x = bounds.minX; y += row + spacing; row = 0 }
            s.place(at: CGPoint(x: x, y: y), proposal: ProposedViewSize(size))
            x += size.width + spacing
            row = max(row, size.height)
        }
    }
}

// MARK: - รีวิวของฉัน (AcctReviews)

struct AcctReviewsView: View {
    @State private var data: MyReviews?
    @State private var editing: MyReviews.Written?
    @State private var error: String?

    var body: some View {
        List {
            if let d = data {
                if !d.pending.isEmpty {
                    Section("รอให้คะแนน (\(d.pending.count))") {
                        ForEach(d.pending) { p in
                            NavigationLink(value: Route.order(p.orderId)) {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(p.shopName).font(.kHeadline)
                                    Text(p.items ?? "#\(p.code)").font(.kFootnote).foregroundStyle(Theme.muted).lineLimit(1)
                                }
                            }
                        }
                    }
                }
                Section("รีวิวที่เขียนแล้ว") {
                    if d.written.isEmpty { Text("ยังไม่มีรีวิว").foregroundStyle(Theme.muted) }
                    ForEach(d.written) { w in
                        VStack(alignment: .leading, spacing: 4) {
                            HStack {
                                Text(w.shopName).font(.kHeadline)
                                Spacer()
                                Text(String(repeating: "★", count: w.rating) + String(repeating: "☆", count: max(0, 5 - w.rating)))
                                    .foregroundStyle(Theme.amber)
                                    .accessibilityLabel("\(w.rating) ดาว")
                            }
                            ReviewTagLine(tags: w.tags)
                            if let t = w.body, !t.isEmpty { Text(t).font(.kSubheadline) }
                            Text(AcctFormat.day(w.createdAt) + (w.editedAt != nil ? " · แก้แล้ว" : ""))
                                .font(.kCaption).foregroundStyle(Theme.muted)
                            if let r = w.reply, !r.isEmpty {
                                Text("ร้านตอบ: \(r)")
                                    .font(.kFootnote)
                                    .padding(8)
                                    .frame(maxWidth: .infinity, alignment: .leading)
                                    .background(Theme.fill, in: RoundedRectangle(cornerRadius: 10))
                            }
                            if let r = w.teamReply, !r.isEmpty {
                                Text("ทีมงานกินแถวนี้ตอบ: \(r)")
                                    .font(.kFootnote)
                                    .padding(8)
                                    .frame(maxWidth: .infinity, alignment: .leading)
                                    .background(Theme.fill, in: RoundedRectangle(cornerRadius: 10))
                            }
                            if w.editable == true {
                                HStack(spacing: 16) {
                                    Button("แก้") { editing = w }
                                    Button("ลบ", role: .destructive) { Task { await remove(w) } }
                                }
                                .font(.kSubheadline.weight(.semibold))
                                .buttonStyle(.borderless)
                            }
                        }
                        .padding(.vertical, 4)
                    }
                }
            }
            if let error { Section { ErrorBanner(message: error) } }
            Section {} footer: {
                Text(data?.shownAs.map { "รีวิวแสดงชื่อแบบย่อ “\($0)” แก้หรือลบได้ภายใน 7 วันหลังรีวิว" } ?? "รีวิวแสดงชื่อแบบย่อของคุณ แก้หรือลบได้ภายใน 7 วันหลังรีวิว")
            }
        }
        .overlay { if data == nil && error == nil { ProgressView() } }
        .navigationTitle("รีวิวของฉัน")
        .navigationBarTitleDisplayMode(.inline)
        .task { await load() }
        .sheet(item: $editing) { w in ReviewEditSheet(review: w) { await load() } }
    }

    private func load() async {
        do { data = try await APIClient.shared.getIfAvailable("/account/reviews", as: MyReviews.self) }
        catch { self.error = error.localizedDescription }
    }

    private func remove(_ w: MyReviews.Written) async {
        do {
            try await APIClient.shared.delete("/orders/\(w.orderId)/review")
            await load()
        } catch { self.error = error.localizedDescription }
    }
}

private struct ReviewEditSheet: View {
    let review: MyReviews.Written
    let onSaved: () async -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var rating = 5
    @State private var tags: Set<ReviewTag> = []
    @State private var text = ""
    @State private var error: String?

    var body: some View {
        NavigationStack {
            Form {
                StarPicker(rating: $rating, font: .title2)
                ReviewTagPicker(tags: $tags)
                TextField("เล่าเพิ่มเติม", text: $text, axis: .vertical).lineLimit(3...6)
                if let error { ErrorBanner(message: error) }
            }
            .navigationTitle(review.shopName)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("ยกเลิก") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) { Button("บันทึก") { Task { await save() } } }
            }
            .onAppear { rating = review.rating; text = review.body ?? ""; tags = Set((review.tags ?? []).compactMap(ReviewTag.init)) }
        }
        .solidSheet()
    }

    private func save() async {
        do {
            try await APIClient.shared.send("/orders/\(review.orderId)/review", method: "PATCH", json: ["rating": rating, "body": text, "tags": tags.codes])
            await onSaved()
            dismiss()
        } catch { self.error = error.localizedDescription }
    }
}

// MARK: - ชวนเพื่อน (AcctInvite)

struct AcctInviteView: View {
    @State private var info: InviteInfo?

    var body: some View {
        List {
            if let i = info, i.enabled {
                Section {
                    VStack(spacing: 6) {
                        Image(systemName: "gift").font(.largeTitle).foregroundStyle(Theme.brand)
                        if let f = i.friendAmount, let r = i.rewardAmount, f > 0 || r > 0 {
                            Text("เพื่อนได้ลด \(baht(f)) · คุณได้โค้ด \(baht(r))").font(.kHeadline).multilineTextAlignment(.center)
                        } else {
                            Text("ชวนเพื่อนมาสั่ง ได้ส่วนลดทั้งคู่").font(.kHeadline)
                        }
                        if let m = i.minOrder, m > 0 {
                            Text("เมื่อสั่งครบ \(baht(m))").font(.kFootnote).foregroundStyle(Theme.muted)
                        }
                    }
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 8)
                }
                if let code = i.code {
                    Section("โค้ดของคุณ") {
                        HStack {
                            Text(code).font(.kTitle2.monospaced())
                            Spacer()
                            CopyButton(text: code)
                        }
                        ShareLink(item: "ลองสั่งข้าวแถว มจพ ด้วยกินแถวนี้ ใส่โค้ด \(code) ตอนสั่งครั้งแรกได้ส่วนลด \(Config.siteOrigin.absoluteString)") {
                            Label("แชร์ลิงก์ชวนเพื่อน", systemImage: "square.and.arrow.up")
                        }
                    }
                }
                Section("ทำยังไง") {
                    Label("ส่งโค้ดหรือลิงก์ให้เพื่อน", systemImage: "1.circle")
                    Label("เพื่อนใส่โค้ดตอนสั่งครั้งแรก", systemImage: "2.circle")
                    Label("ออเดอร์เพื่อนเสร็จ คุณได้โค้ดส่วนลด" + (i.rewardDays.map { " ใช้ได้ \($0) วัน" } ?? ""), systemImage: "3.circle")
                }
                Section {
                    LabeledContent("ชวนแล้ว", value: "\(i.invitedCount ?? 0) คน")
                    ForEach(i.invited ?? [], id: \.self) { f in
                        LabeledContent(f.name, value: f.state == "completed" ? "ได้โค้ดแล้ว" : "สั่งแล้ว รอรับอาหาร")
                            .font(.kSubheadline)
                    }
                } footer: {
                    Text("กินแถวนี้ออกส่วนลดให้ ร้านได้เงินเต็มราคา ใช้ได้กับเพื่อนที่ยังไม่เคยสั่ง 1 บัญชีครั้งเดียว")
                }
            } else if info != nil {
                ContentUnavailableView("ยังไม่เปิดชวนเพื่อนตอนนี้", systemImage: "gift")
            } else {
                ProgressView().frame(maxWidth: .infinity)
            }
        }
        .navigationTitle("ชวนเพื่อนมาสั่ง")
        .navigationBarTitleDisplayMode(.inline)
        .task {
            info = (try? await APIClient.shared.getIfAvailable("/account/invite", as: InviteInfo.self)) ?? InviteInfo(enabled: false)
        }
    }
}

// MARK: - ตั้งค่า (AcctMore)

struct AcctMoreView: View {
    @State private var notify: NotifySettings?
    @State private var blocked: Int?

    var body: some View {
        List {
            Section {
                NavigationLink { AcctNotifyView() } label: {
                    LabeledContent { Text(notify.map { "เปิด \($0.onCount) จาก \(NotifySettings.rows.count)" } ?? "") } label: {
                        Label("การแจ้งเตือน", systemImage: "bell")
                    }
                }
                NavigationLink { AcctAppSettingsView() } label: {
                    LabeledContent { Text("ภาษา · ธีม · เสียง") } label: { Label("ตั้งค่าแอป", systemImage: "slider.horizontal.3") }
                }
                NavigationLink { AcctLinkedView() } label: {
                    Label("บัญชีที่เชื่อมไว้", systemImage: "link")
                }
                NavigationLink { BlockedShopsView() } label: {
                    LabeledContent { Text(blocked.map { "\($0)" } ?? "") } label: { Label("ร้านที่บล็อกไว้", systemImage: "hand.raised") }
                }
            }
            Section("เกี่ยวกับ") {
                Link("ข้อกำหนดการใช้งาน", destination: Config.siteOrigin.appendingPathComponent("terms"))
                Link("นโยบายความเป็นส่วนตัว", destination: Config.siteOrigin.appendingPathComponent("privacy"))
                Link("เปิดเว็บกินแถวนี้", destination: Config.siteOrigin)
            }
        }
        .navigationTitle("ตั้งค่า")
        .navigationBarTitleDisplayMode(.inline)
        .task {
            notify = (try? await APIClient.shared.getIfAvailable("/account/notify-prefs", as: NotifyResponse.self))?.prefs
            blocked = (try? await APIClient.shared.get("/blocks", as: BlockCount.self))?.shopIds.count
        }
    }
}

private struct BlockCount: Decodable { let shopIds: [String] }

// MARK: - การแจ้งเตือน (AcctNotify)

struct AcctNotifyView: View {
    @State private var settings: NotifySettings?
    @State private var loaded = false
    @State private var error: String?
    @ObservedObject private var push = PushManager.shared
    @Environment(\.screen) private var screen
    @Environment(\.openURL) private var openURL

    var body: some View {
        Group { if screen.wide { wide } else { phone } }
            .task {
                await push.refresh()
                settings = (try? await APIClient.shared.getIfAvailable("/account/notify-prefs", as: NotifyResponse.self))?.prefs
                loaded = true
            }
    }

    /// มือถือ (M-Notify): การ์ดบอกว่าเครื่องนี้เปิดอยู่ไหม แล้วค่อยเลือกเรื่อง · เหมือนเว็บ AccountNotifyPage
    private var phone: some View {
        ScrollView {
            VStack(spacing: 14) {
                device
                if let s = settings {
                    group("ออเดอร์ที่สั่ง", s, 0 ..< 2)
                    group("ชวนกิน", s, 2 ..< NotifySettings.rows.count)
                }
                ErrorBanner(message: error)
                Text("เรื่องเงินคืนแจ้งเสมอ ปิดไม่ได้\nทุกเรื่องดูย้อนหลังได้ที่กระดิ่งหน้าแรก")
                    .font(.kFootnote).foregroundStyle(Theme.muted).multilineTextAlignment(.center)
            }
            .padding(.horizontal, 16).padding(.top, 4).padding(.bottom, 24)
        }
        .background(Theme.bgSoft)
        .phoneBar("การแจ้งเตือน")
    }

    private var device: some View {
        RowGroup {
            HStack(spacing: 12) {
                Image(systemName: "bell").font(.system(size: 19, weight: .medium)).foregroundStyle(push.isOn ? Theme.ok : Theme.brandText)
                    .frame(width: 46, height: 46).background(push.isOn ? Theme.okBg : Theme.brandTint, in: Circle())
                VStack(alignment: .leading, spacing: 1) {
                    Text(push.isOn ? "เปิดอยู่ในเครื่องนี้" : "ปิดอยู่ในเครื่องนี้").font(.noto(17, .headline, .semibold)).foregroundStyle(Theme.ink)
                    Text(push.isOn ? "แจ้งเตือนเด้งขึ้นหน้าจอ" : "อาหารพร้อมหรือร้านตอบแชท จะไม่เด้งเตือน").font(.noto(14, .subheadline)).foregroundStyle(Theme.muted)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .padding(.vertical, 12)
            .accessibilityElement(children: .combine)
            if !push.isOn {
                Button("เปิดแจ้งเตือน") {
                    // เคยไม่อนุญาตไว้ = ระบบไม่ถามซ้ำ ต้องไปเปิดในการตั้งค่าของเครื่อง
                    if push.isDenied { if let u = URL(string: UIApplication.openSettingsURLString) { openURL(u) } } else { Task { await push.request() } }
                }
                .buttonStyle(PillButton())
                .padding(.bottom, 14)
            }
        }
    }

    @ViewBuilder private func group(_ title: String, _ s: NotifySettings, _ range: Range<Int>) -> some View {
        GroupLabel(text: title)
        RowGroup {
            ForEach(range, id: \.self) { i in
                let row = NotifySettings.rows[i]
                if i > range.lowerBound { RowLine() }
                Toggle(isOn: Binding(get: { s[keyPath: row.0] }, set: { v in
                    var n = s
                    n[keyPath: row.0] = v
                    settings = n
                    Task { await save(n) }
                })) {
                    VStack(alignment: .leading, spacing: 1) {
                        Text(row.1).font(.noto(16, .body, .medium)).foregroundStyle(Theme.ink)
                        Text(row.2).font(.kFootnote).foregroundStyle(Theme.muted)
                    }
                }
                .toggleStyle(SpringSwitch())
                .padding(.vertical, 10)
                .opacity(push.isOn ? 1 : 0.6)
            }
        }
    }

    private var wide: some View {
        List {
            Section { PushSettingRow() }
            if let s = settings {
                Section("แจ้งเตือนเรื่องไหนบ้าง") {
                    ForEach(NotifySettings.rows, id: \.1) { kp, title, sub in
                        Toggle(isOn: Binding(get: { s[keyPath: kp] }, set: { v in
                            var n = s
                            n[keyPath: kp] = v
                            settings = n
                            Task { await save(n) }
                        })) {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(title)
                                Text(sub).font(.kFootnote).foregroundStyle(Theme.muted)
                            }
                        }
                    }
                }
            } else if loaded {
                Section {} footer: { Text("เลือกแจ้งเตือนรายเรื่องได้เร็ว ๆ นี้ ตอนนี้แจ้งเรื่องออเดอร์และแชท") }
            }
            if let error { Section { ErrorBanner(message: error) } }
            Section {} footer: { Text("แจ้งเตือนทุกอย่างดูย้อนหลังได้ที่กระดิ่งหน้าแรก") }
        }
        .navigationTitle("การแจ้งเตือน")
        .navigationBarTitleDisplayMode(.inline)
    }

    private func save(_ s: NotifySettings) async {
        do { try await APIClient.shared.send("/account/notify-prefs", method: "PUT", json: s.json); error = nil }
        catch { self.error = error.localizedDescription }
    }
}

// MARK: - ตั้งค่าแอป (AcctSettings)

enum AppTheme: String, CaseIterable {
    case system, light, dark
    var label: String { switch self { case .system: "ตามเครื่อง"; case .light: "สว่าง"; case .dark: "มืด" } }
    var scheme: ColorScheme? { switch self { case .system: nil; case .light: .light; case .dark: .dark } }
    static let storageKey = "ktn.theme"
}

struct AcctAppSettingsView: View {
    @AppStorage(AppTheme.storageKey) private var theme = AppTheme.system.rawValue
    @AppStorage(Sounds.key) private var sound = true
    @State private var cacheBytes = URLCache.shared.currentDiskUsage
    @State private var location = CLLocationManager().authorizationStatus

    var body: some View {
        List {
            Section("ภาษา") {
                LabeledContent("ไทย") { Image(systemName: "checkmark").foregroundStyle(Theme.brand) }
                LabeledContent("English", value: "เร็ว ๆ นี้").foregroundStyle(Theme.muted)
            }
            Section("ธีม") {
                Picker("ธีม", selection: $theme) {
                    ForEach(AppTheme.allCases, id: \.rawValue) { Text($0.label).tag($0.rawValue) }
                }
                .pickerStyle(.segmented)
            }
            Section {
                Toggle("เสียงในแอป", isOn: $sound)
                    .onChange(of: sound) { _, on in if on { Sounds.shared.play(.chat) } }
            } footer: {
                Text("อาหารพร้อม ร้านตอบแชท ส่งสลิป และเขย่าปิ่นโต ตอนเปิดแอปอยู่ เงียบตามปุ่มปิดเสียงของเครื่อง")
            }
            Section {
                HStack {
                    Text("ตำแหน่ง")
                    Spacer()
                    Text(locationText).foregroundStyle(Theme.muted)
                }
                SettingsLinkButton()
            } footer: {
                Text("ใช้ตำแหน่งเพื่อเรียงร้านใกล้คุณและบอกระยะทาง เปลี่ยนได้ในการตั้งค่าของเครื่อง")
            }
            Section {
                Button("ล้างรูปที่เก็บไว้ในเครื่อง (\(ByteCountFormatter.string(fromByteCount: Int64(cacheBytes), countStyle: .file)))") {
                    URLCache.shared.removeAllCachedResponses()
                    cacheBytes = URLCache.shared.currentDiskUsage
                }
            }
        }
        .navigationTitle("ตั้งค่าแอป")
        .navigationBarTitleDisplayMode(.inline)
    }

    private var locationText: String {
        switch location {
        case .authorizedWhenInUse, .authorizedAlways: "ขณะใช้แอป"
        case .denied, .restricted: "ปิดอยู่"
        default: "ยังไม่ได้ถาม"
        }
    }
}

// MARK: - บัญชีที่เชื่อมไว้ (AcctLinked)

struct AcctLinkedView: View {
    @EnvironmentObject private var session: Session

    var body: some View {
        List {
            Section {
                provider("Google", via: "google")
                provider("Apple", via: "apple")
                LabeledContent("LINE", value: "เร็ว ๆ นี้").foregroundStyle(Theme.muted)
            } footer: {
                Text("ต้องมีอย่างน้อย 1 บัญชีไว้เข้าสู่ระบบ อีเมลที่ใช้: \(session.user?.email ?? "")")
            }
        }
        .navigationTitle("บัญชีที่เชื่อมไว้")
        .navigationBarTitleDisplayMode(.inline)
    }

    private func provider(_ name: String, via: String) -> some View {
        LabeledContent(name) {
            if session.user?.via == via {
                Text("เชื่อมแล้ว · ใช้อยู่ตอนนี้").foregroundStyle(Theme.ok)
            } else {
                Text("ไม่ได้ใช้เข้าสู่ระบบครั้งนี้").foregroundStyle(Theme.muted)
            }
        }
    }
}

// MARK: - แจ้งปัญหาออเดอร์ (AcctProblem)

struct AcctProblemView: View {
    var orderId: String?
    @State private var orders: [OrderRow] = []
    @State private var selected: String?
    @State private var existing: OrderProblem?
    @State private var kind: String?
    @State private var text = ""
    @State private var busy = false
    @State private var error: String?
    @State private var unavailable = false
    @State private var photos: [PhotosPickerItem] = []
    @State private var photoNote: String?

    /// แจ้งได้ภายใน 7 วันหลังสั่ง และต้องจ่ายแล้ว (เหมือน PROBLEM_WINDOW_DAYS ฝั่งเซิร์ฟเวอร์)
    private static func eligible(_ o: OrderRow) -> Bool {
        o.status != "pending_payment" && Date().timeIntervalSince1970 - Double(o.createdAt) <= 7 * 86400
    }

    var body: some View {
        Form {
            Section("ออเดอร์") {
                if orders.isEmpty {
                    Text("ไม่มีออเดอร์ใน 7 วันที่แจ้งได้").foregroundStyle(Theme.muted)
                } else {
                    Picker("ออเดอร์", selection: $selected) {
                        Text("เลือกออเดอร์").tag(String?.none)
                        ForEach(orders) { o in
                            Text("\(o.shopName) · #\(o.code) · \(AcctFormat.day(o.createdAt))").tag(Optional(o.id))
                        }
                    }
                    .pickerStyle(.navigationLink)
                }
            }
            if let p = existing, p.status != "closed" {
                Section {
                    Label(p.label, systemImage: "exclamationmark.bubble.fill").foregroundStyle(Theme.brandDark)
                    if let b = p.body, !b.isEmpty { Text(b).font(.kSubheadline) }
                    Text(p.statusText).font(.kSubheadline.weight(.semibold))
                    if let photoNote { NoteBox(text: photoNote, tone: .warn) }
                    if let id = selected { NavigationLink("เปิดออเดอร์และแชทกับร้าน", value: Route.order(id)) }
                } header: {
                    Text("แจ้งเรื่องนี้ไว้แล้ว")
                } footer: {
                    Text("ร้านตอบในแชทของออเดอร์ ถ้าร้านเงียบเกิน 24 ชม. เรื่องจะส่งถึงทีมงานกินแถวนี้เอง")
                }
            } else {
                Section("เรื่องอะไร") {
                    ForEach(OrderProblem.kinds, id: \.0) { k in
                        Button { kind = k.0 } label: {
                            HStack {
                                Text(k.1).foregroundStyle(Theme.ink)
                                Spacer()
                                if kind == k.0 { Image(systemName: "checkmark").foregroundStyle(Theme.brand) }
                            }
                        }
                        .accessibilityAddTraits(kind == k.0 ? .isSelected : [])
                    }
                }
                Section {
                    TextField(kind == "other" ? "เล่าเรื่องที่เกิดขึ้น (ต้องกรอก)" : "เช่น ไข่ดาวไม่มาในกล่อง", text: $text, axis: .vertical)
                        .lineLimit(3...6)
                } header: {
                    Text("เล่าเพิ่มเติม")
                }
                Section {
                    PhotosPicker(selection: $photos, maxSelectionCount: 4, matching: .images) {
                        Label(photos.isEmpty ? "แนบรูป (สูงสุด 4 รูป)" : "เลือกแล้ว \(photos.count) รูป · แตะเพื่อเปลี่ยน", systemImage: "photo.on.rectangle")
                    }
                } footer: {
                    Text("รูปจะไปอยู่ในแชทของออเดอร์ ร้านและทีมงานเห็นด้วยกัน")
                }
                if unavailable {
                    Section {
                        NoteBox(text: "ตอนนี้ส่งเรื่องในแอปยังไม่ได้ แจ้งทีมงานได้ที่หน้าติดต่อและช่วยเหลือ", tone: .warn)
                        NavigationLink("ติดต่อและช่วยเหลือ") { SupportView() }
                    }
                }
                if let error { Section { ErrorBanner(message: error) } }
                Section {
                    Button(busy ? "กำลังส่ง…" : "ส่งเรื่องให้ร้าน") { Task { await send() } }
                        .buttonStyle(PrimaryButtonStyle(orange: true))
                        .disabled(busy || selected == nil || kind == nil || (kind == "other" && text.trimmingCharacters(in: .whitespaces).isEmpty))
                        .listRowBackground(Color.clear)
                        .listRowInsets(EdgeInsets())
                } footer: {
                    Text("ร้านตอบในแชทของออเดอร์ ถ้าร้านเงียบเกิน 24 ชม. เรื่องจะส่งถึงทีมงานกินแถวนี้เอง")
                }
            }
        }
        .navigationTitle("แจ้งปัญหาออเดอร์")
        .navigationBarTitleDisplayMode(.inline)
        .task {
            orders = ((try? await APIClient.shared.get("/orders", as: OrdersResponse.self).orders) ?? []).filter(Self.eligible)
            if selected == nil { selected = orderId ?? orders.first?.id }
        }
        .task(id: selected) {
            existing = nil
            guard let id = selected else { return }
            existing = (try? await APIClient.shared.getIfAvailable("/orders/\(id)/problem", as: OrderProblemResponse.self))?.problem
        }
    }

    /// ส่งรูปเข้าแชทของออเดอร์ (แชทเปิดอยู่ตราบที่เรื่องยังไม่ปิด)
    private func uploadPhotos(orderId: String) async {
        var failed = 0
        for item in photos {
            guard let raw = try? await item.loadTransferable(type: Data.self), let image = UIImage(data: raw) else { failed += 1; continue }
            let encoded = await Task.detached(priority: .userInitiated) { ImageEncoder.chatPhoto(image) }.value
            do { try await APIClient.shared.uploadPhoto(path: "/orders/\(orderId)/messages/photo", image: encoded) } catch { failed += 1 }
        }
        photos = []
        photoNote = failed > 0 ? "ส่งรูปไม่สำเร็จ \(failed) รูป ส่งใหม่ได้ในแชทของออเดอร์" : nil
    }

    private func send() async {
        guard let id = selected, let kind else { return }
        busy = true
        defer { busy = false }
        do {
            try await APIClient.shared.send("/orders/\(id)/problem", method: "POST", json: ["category": kind, "body": text])
            error = nil
            await uploadPhotos(orderId: id)
            existing = (try? await APIClient.shared.get("/orders/\(id)/problem", as: OrderProblemResponse.self))?.problem
                ?? OrderProblem(category: kind, body: text, status: "open", createdAt: Int(Date().timeIntervalSince1970))
        } catch let e as APIError where e.status == 404 && e.message == "ไม่พบ API" {
            unavailable = true
        } catch {
            self.error = error.localizedDescription
        }
    }
}
