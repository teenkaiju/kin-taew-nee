import SwiftUI

/// ค้นหาเต็มหน้า (มือถือ) · เหมือนเว็บ SearchPage.tsx
/// ยังไม่พิมพ์ = คำที่ค้นล่าสุดและหมวดที่มีร้านขาย · ระหว่างพิมพ์ = คำแนะนำ · กดค้นหา = รายการร้าน พร้อมเมนูที่ตรงในแต่ละร้าน
struct SearchPage: View {
    /// รายการร้านจากหน้าแรก (รวมร้านทดลองของบัญชีทดลอง)
    let shops: [ShopSummary]
    /// เปิดมาพร้อมคำค้น (จากแถบหรือการ์ดที่แอดมินตั้ง)
    var start = ""
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var favorites: FavoritesStore
    @EnvironmentObject private var loc: LocationProvider
    @Environment(\.dismiss) private var dismiss
    @State private var q = ""
    @State private var sent = ""
    @State private var suggest: [FoodSuggestion] = []
    /// หมวดที่มีร้านขาย โชว์ตอนช่องยังว่าง · จำของรอบก่อนไว้ เปิดมาเห็นทันที
    @State private var groups: [FoodSuggestion] = APIClient.shared.last(SearchPage.groupsPath, as: SearchResponse.self)?.suggest ?? []
    @State private var found: FoodFound?
    @State private var error: String?
    /// กดลองใหม่ = เพิ่มเลขให้ .task ทำซ้ำ
    @State private var tries = 0
    @State private var openOnly = false
    @State private var near = false
    @State private var deliver = false
    @State private var showLogin = false
    @State private var recent = UserDefaults.standard.stringArray(forKey: SearchPage.key) ?? []
    @FocusState private var typing: Bool

    private static let key = "ktn.search.recent"
    private static let groupsPath = "/search?q="

    private var word: String { q.trimmingCharacters(in: .whitespaces) }
    /// พิมพ์ค้างไว้แล้วปิดแป้นพิมพ์ ก็ยังเห็นคำแนะนำ
    private var asking: Bool { typing || sent.isEmpty || word != sent }

    var body: some View {
        VStack(spacing: 0) {
            bar
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    if asking { if word.isEmpty { words } else { suggestions } } else { results }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal, 16).padding(.top, 4).padding(.bottom, 24)
            }
            .scrollDismissesKeyboard(.immediately)
        }
        .background(Theme.bgSoft)
        .toolbar(.hidden, for: .navigationBar)
        .swipeBack()
        .notePage("ค้นหา")
        .onAppear {
            if sent.isEmpty, !start.isEmpty { go(start) } else if q.isEmpty { typing = true }
            // ไม่ผูกกับ .task: ระหว่างหน้ากำลังเลื่อนเข้า งานใน .task ถูกยกเลิกได้แล้วหมวดจะไม่ขึ้น
            Task { await loadGroups() }
        }
        .task(id: word) { await loadSuggest() }
        .task(id: "\(tries) \(sent)") { await search() }
        .sheet(isPresented: $showLogin) { LoginView() }
    }

    private var bar: some View {
        HStack(spacing: 2) {
            Button { dismiss() } label: { RoundIcon(name: "chevron.left", fill: .clear) }.accessibilityLabel("กลับ")
            HStack(spacing: 8) {
                Image(systemName: "magnifyingglass").foregroundStyle(Theme.ink)
                TextField("", text: $q, prompt: Text("ค้นหาร้านหรือเมนู").foregroundStyle(Theme.muted))
                    .font(.kBody).foregroundStyle(Theme.ink)
                    .focused($typing)
                    .submitLabel(.search)
                    .autocorrectionDisabled()
                    .onSubmit { go(q) }
                if !q.isEmpty {
                    Button { q = ""; typing = true } label: {
                        Image(systemName: "xmark.circle.fill").foregroundStyle(Theme.muted).frame(width: 32, height: 44).contentShape(Rectangle())
                    }
                    .accessibilityLabel("ล้างคำค้นหา")
                }
            }
            .padding(.leading, 14).padding(.trailing, q.isEmpty ? 14 : 6).frame(height: 46)
            .background(Theme.surface, in: Capsule())
            .overlay(Capsule().strokeBorder(typing ? Theme.ink : Theme.line, lineWidth: typing ? 2 : 1))
        }
        .padding(.leading, 6).padding(.trailing, 16).padding(.top, 3).padding(.bottom, 8)
    }

    // MARK: - ยังไม่พิมพ์

    @ViewBuilder private var words: some View {
        if !recent.isEmpty {
            HStack {
                Text("ค้นล่าสุด").font(.kHeadline).foregroundStyle(Theme.ink)
                Spacer()
                Button { save([]) } label: { Text("ล้าง").font(.kSubheadline).foregroundStyle(Theme.muted).frame(minWidth: 44, minHeight: 44, alignment: .trailing) }
            }
            .padding(.bottom, -8)
            pills(recent)
        }
        PageGroups(page: "search", shops: shops).padding(.top, 8)
        if !groups.isEmpty {
            Text("หมวดอาหาร").font(.kHeadline).foregroundStyle(Theme.ink).padding(.top, 8)
            pills(groups.map(\.text))
        }
    }

    private func pills(_ list: [String]) -> some View {
        WrapLayout(spacing: 8) {
            ForEach(list, id: \.self) { w in
                Button { go(w) } label: {
                    Text(w).font(.noto(14, .subheadline, .semibold)).foregroundStyle(Theme.ink)
                        .padding(.horizontal, 14).frame(height: 38)
                        .background(Color(light: 0xEAEAED, dark: 0x2C2C2E), in: Capsule())
                }
                .buttonStyle(PressDown())
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    // MARK: - ระหว่างพิมพ์

    private var suggestions: some View {
        RowGroup {
            ForEach(suggest.filter { $0.text != word }) { s in
                if s.kind == "shop", let id = s.shopId {
                    NavigationLink(value: Route.shop(id)) { suggestRow("storefront", bold(s.text), "ร้าน") }.buttonStyle(RowPress())
                } else {
                    Button { go(s.text) } label: { suggestRow("magnifyingglass", bold(s.text), "\(s.shops) ร้าน") }.buttonStyle(RowPress())
                }
                RowLine()
            }
            Button { go(word) } label: { suggestRow("magnifyingglass", Text("ค้นหา “\(word)”"), "") }.buttonStyle(RowPress())
        }
    }

    private func suggestRow(_ icon: String, _ text: Text, _ right: String) -> some View {
        HStack(spacing: 12) {
            Image(systemName: icon).foregroundStyle(Theme.muted).frame(width: 22)
            text.font(.kBody).foregroundStyle(Theme.ink).lineLimit(1).frame(maxWidth: .infinity, alignment: .leading)
            Text(right).font(.kFootnote).foregroundStyle(Theme.muted)
        }
        .frame(minHeight: 52)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }

    /// ส่วนที่พิมพ์แล้วตัวปกติ ส่วนที่เติมให้ตัวหนา
    private func bold(_ s: String) -> Text {
        guard let r = s.range(of: word, options: .caseInsensitive) else { return Text(s).bold() }
        return Text(String(s[..<r.lowerBound])).bold() + Text(String(s[r])) + Text(String(s[r.upperBound...])).bold()
    }

    // MARK: - กดค้นหาแล้ว: รายการร้าน

    private var list: [ShopSummary] {
        guard let found else { return [] }
        return shops.filter { found.has($0.id) && (!openOnly || $0.isOpen) && (!deliver || $0.methods.delivery) }
            .map { ($0, near ? loc.distance(lat: $0.lat, lng: $0.lng) ?? 1e9 : 0) }
            .sorted { x, y in
                if x.0.isOpen != y.0.isOpen { return x.0.isOpen }
                if x.1 != y.1 { return x.1 < y.1 }
                return found.order(x.0.id) < found.order(y.0.id)
            }
            .map(\.0)
    }

    @ViewBuilder private var results: some View {
        HStack(spacing: 8) {
            Chip(title: "เปิดอยู่ตอนนี้", on: openOnly) { openOnly.toggle() }
            Chip(title: "ใกล้สุด", on: near) {
                near.toggle()
                if near && loc.location == nil { loc.request() }
            }
            Chip(title: "ร้านส่ง", on: deliver) { deliver.toggle() }
        }
        if near, let e = loc.error {
            Text(e).font(.kFootnote).foregroundStyle(Theme.muted)
            if loc.isDenied { SettingsLinkButton() }
        }
        if let error {
            ErrorBanner(message: error)
            Button { tries += 1 } label: {
                Text("ลองใหม่").font(.kHeadline).foregroundStyle(Theme.onInk).frame(maxWidth: .infinity, minHeight: 50)
                    .background(Theme.ink, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            }
            .buttonStyle(PressDown())
        } else if let found {
            let rows = self.list
            SearchNote(found: found, count: rows.count)
            ForEach(found.adShops(shops.filter { !deliver || $0.methods.delivery }, loc: loc).map { AdSlot(shop: $0) }) { slot in
                FoundShopCard(shop: slot.shop, distance: loc.distanceText(lat: slot.shop.lat, lng: slot.shop.lng), hit: nil, fav: favorites.ids.contains(slot.shop.id), ad: true) {
                    if session.isLoggedIn { favorites.toggle(slot.shop.id) } else { showLogin = true }
                }
                .simultaneousGesture(TapGesture().onEnded { Ads.tapAdCard(slot.shop.id) })
                .onAppear { Ads.seeAdCard(slot.shop.id) }
            }
            ForEach(rows) { s in
                FoundShopCard(shop: s, distance: loc.distanceText(lat: s.lat, lng: s.lng), hit: found.hit(s.id), fav: favorites.ids.contains(s.id)) {
                    if session.isLoggedIn { favorites.toggle(s.id) } else { showLogin = true }
                }
            }
        } else {
            ProgressView("กำลังค้นหา").frame(maxWidth: .infinity).padding(.vertical, 40)
        }
    }

    // MARK: - ข้อมูล

    private func go(_ raw: String) {
        let w = raw.trimmingCharacters(in: .whitespaces)
        guard !w.isEmpty else { return }
        q = w
        if sent != w { found = nil }
        sent = w
        typing = false
        if w.count >= 2 { save(Array(([w] + recent.filter { $0 != w }).prefix(6))) }
    }

    private func save(_ list: [String]) {
        recent = list
        UserDefaults.standard.set(list, forKey: Self.key)
    }

    private func loadGroups() async {
        for wait in [0, 2, 5] {
            if wait > 0 { try? await Task.sleep(nanoseconds: UInt64(wait) * 1_000_000_000) }
            if let r = try? await APIClient.shared.fetch(Self.groupsPath, as: SearchResponse.self, keep: true) { groups = r.suggest; return }
        }
    }

    /// หน่วงระหว่างพิมพ์ · โหลดไม่ได้ก็แค่ไม่ขึ้น ยังกดค้นหาได้
    private func loadSuggest() async {
        let w = word
        guard !w.isEmpty else { suggest = []; return }
        try? await Task.sleep(nanoseconds: 150_000_000)
        if Task.isCancelled { return }
        if let r = try? await FoodFound.reply(w), !Task.isCancelled { suggest = r.suggest }
    }

    private func search() async {
        error = nil
        guard !sent.isEmpty else { return }
        do {
            let r = try await FoodFound.reply(sent)
            if !Task.isCancelled { found = FoodFound(term: sent, reply: r, shops: shops, demo: session.user?.isDemo == true) }
        } catch {
            if !Task.isCancelled { self.error = error.localizedDescription }
        }
    }
}

// MARK: - ปัดขอบกลับ ในหน้าที่ซ่อนแถบบน

extension View {
    /// ระบบปิดท่าปัดขอบกลับเมื่อซ่อนแถบนำทาง · เปิดคืนให้หน้าที่วาดปุ่มกลับเอง
    func swipeBack() -> some View { background(SwipeBack()) }
}

private struct SwipeBack: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> Holder { Holder() }
    func updateUIViewController(_ c: Holder, context: Context) {}

    final class Holder: UIViewController, UIGestureRecognizerDelegate {
        private weak var before: UIGestureRecognizerDelegate?
        override func viewDidLoad() {
            super.viewDidLoad()
            view.isUserInteractionEnabled = false
            view.backgroundColor = .clear
        }
        override func viewDidAppear(_ animated: Bool) {
            super.viewDidAppear(animated)
            guard let g = navigationController?.interactivePopGestureRecognizer, g.delegate !== self else { return }
            before = g.delegate
            g.delegate = self
            g.isEnabled = true
        }
        override func viewWillDisappear(_ animated: Bool) {
            super.viewWillDisappear(animated)
            if let g = navigationController?.interactivePopGestureRecognizer, g.delegate === self { g.delegate = before }
        }
        func gestureRecognizerShouldBegin(_ g: UIGestureRecognizer) -> Bool { (navigationController?.viewControllers.count ?? 0) > 1 }
    }
}
