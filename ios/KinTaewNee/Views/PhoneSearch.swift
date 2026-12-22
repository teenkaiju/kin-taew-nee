import SwiftUI

/// ค้นหาเต็มหน้า (มือถือ): คำที่ค้นล่าสุด · เมนูจากทุกร้าน (/search) และร้านที่ชื่อตรง · ไม่เจอ = บอกวิธีลองต่อ
struct SearchPage: View {
    /// ข้อความระยะทางจากหน้าแรก (ไม่ขอตำแหน่งใหม่)
    let distance: @MainActor (Double?, Double?) -> String?
    @Environment(\.dismiss) private var dismiss
    @State private var q = ""
    @State private var hits: [MenuHit] = []
    @State private var searched = ""
    @State private var error: String?
    @State private var recent = UserDefaults.standard.stringArray(forKey: SearchPage.key) ?? []
    @FocusState private var typing: Bool

    private static let key = "ktn.search.recent"
    private static let starters = ["ข้าวมันไก่", "ก๋วยเตี๋ยว", "ส้มตำ", "ข้าวผัด"]

    private var term: String { q.trimmingCharacters(in: .whitespaces) }
    private var allShops: [ShopSummary] { APIClient.shared.last("/shops", as: ShopsResponse.self)?.shops ?? [] }
    private var shops: [ShopSummary] {
        let t = term.lowercased()
        return t.isEmpty ? [] : allShops.filter { $0.name.lowercased().contains(t) || ($0.cuisine ?? "").lowercased().contains(t) }
    }

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 2) {
                Button { dismiss() } label: { RoundIcon(name: "chevron.left", fill: .clear) }.accessibilityLabel("กลับ")
                HStack(spacing: 8) {
                    Image(systemName: "magnifyingglass").foregroundStyle(Theme.ink)
                    TextField("", text: $q, prompt: Text("ค้นหาร้านหรือเมนู").foregroundStyle(Theme.muted))
                        .font(.kBody).foregroundStyle(Theme.ink)
                        .focused($typing)
                        .submitLabel(.search)
                        .autocorrectionDisabled()
                        .onSubmit { remember(term) }
                    if !q.isEmpty {
                        Button { q = ""; typing = true } label: { Image(systemName: "xmark.circle.fill").foregroundStyle(Theme.muted) }.accessibilityLabel("ล้างคำค้นหา")
                    }
                }
                .padding(.horizontal, 14).frame(height: 46)
                .background(Theme.surface, in: Capsule())
                .overlay(Capsule().strokeBorder(typing ? Theme.ink : Theme.line, lineWidth: typing ? 2 : 1))
            }
            .padding(.leading, 6).padding(.trailing, 16).padding(.top, 3).padding(.bottom, 8)
            ScrollView {
                VStack(spacing: 14) {
                    WrapLayout(spacing: 8) {
                        ForEach(recent.isEmpty ? Self.starters : recent, id: \.self) { w in
                            Button { q = w; typing = false } label: {
                                Text(w).font(.noto(14, .subheadline, .semibold)).foregroundStyle(Theme.ink)
                                    .padding(.horizontal, 14).frame(height: 38)
                                    .background(Color(light: 0xEAEAED, dark: 0x2C2C2E), in: Capsule())
                            }
                            .buttonStyle(PressDown())
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    ErrorBanner(message: error)
                    results
                }
                .padding(.horizontal, 16).padding(.top, 4).padding(.bottom, 24)
            }
            .scrollDismissesKeyboard(.immediately)
        }
        .background(Theme.bgSoft)
        .toolbar(.hidden, for: .navigationBar)
        .swipeBack()
        .onAppear { if q.isEmpty { typing = true } }
        .task(id: term) { await search() }
    }

    @ViewBuilder private var results: some View {
        let found = shops
        if !term.isEmpty, !(found.isEmpty && hits.isEmpty) {
            RowGroup {
                ForEach(Array(found.enumerated()), id: \.element.id) { i, s in
                    if i > 0 { RowLine() }
                    row(s.id, path: s.imageUrl, name: s.name, sub: [s.cuisine, distance(s.lat, s.lng)].compactMap { $0 }.joined(separator: " "),
                        right: s.isOpen ? "\(s.waitMinutes) นาที" : "ปิดอยู่", dim: !s.isOpen)
                }
                ForEach(Array(hits.enumerated()), id: \.element.id) { i, h in
                    if i > 0 || !found.isEmpty { RowLine() }
                    let ok = h.available && h.shopOpen
                    row(h.shopId, path: h.imageUrl, name: h.name, sub: [h.shopName, far(h.shopId)].compactMap { $0 }.joined(separator: " "),
                        right: !h.available ? "หมด" : !h.shopOpen ? "ปิดอยู่" : baht(h.price), dim: !ok)
                }
            }
        } else if !term.isEmpty, searched == term, error == nil {
            VStack(spacing: 8) {
                Text("ไม่เจอเมนูนี้แถวนี้").font(.kTitle3).foregroundStyle(Theme.ink)
                Text("ลองคำสั้นลง หรือดูร้านที่เปิดอยู่").font(.kCallout).foregroundStyle(Theme.muted)
            }
            .padding(.vertical, 50)
        } else if !term.isEmpty, error == nil {
            ProgressView().padding(.vertical, 40)
        }
    }

    private func far(_ id: String) -> String? {
        allShops.first { $0.id == id }.flatMap { distance($0.lat, $0.lng) }
    }

    private func row(_ shopId: String, path: String?, name: String, sub: String, right: String, dim: Bool) -> some View {
        NavigationLink(value: Route.shop(shopId)) {
            HStack(spacing: 12) {
                Thumb(path: path, size: 56)
                VStack(alignment: .leading, spacing: 1) {
                    Text(name).font(.kHeadline).foregroundStyle(Theme.ink).lineLimit(1)
                    if !sub.isEmpty { Text(sub).font(.kFootnote).foregroundStyle(Theme.muted).lineLimit(1) }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                Text(right).font(.noto(15, .callout, .bold)).foregroundStyle(dim ? Theme.muted : Theme.ink)
            }
            .frame(minHeight: 76)
            .opacity(dim ? 0.6 : 1)
        }
        .buttonStyle(RowPress())
        .simultaneousGesture(TapGesture().onEnded { remember(term) })
        .accessibilityElement(children: .combine)
    }

    private func remember(_ w: String) {
        guard w.count >= 2 else { return }
        let list = Array(([w] + recent.filter { $0 != w }).prefix(6))
        recent = list
        UserDefaults.standard.set(list, forKey: Self.key)
    }

    /// หน่วง 300ms ระหว่างพิมพ์
    private func search() async {
        error = nil
        guard !term.isEmpty else { hits = []; searched = ""; return }
        try? await Task.sleep(nanoseconds: 300_000_000)
        if Task.isCancelled { return }
        let t = term
        do {
            let encoded = t.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? t
            let r = try await APIClient.shared.get("/search?q=\(encoded)", as: SearchResponse.self).items
            if Task.isCancelled { return }
            hits = Array(r.sorted { ($0.shopOpen && $0.available ? 1 : 0) > ($1.shopOpen && $1.available ? 1 : 0) }.prefix(30))
            searched = t
        } catch {
            if !Task.isCancelled { hits = []; self.error = error.localizedDescription }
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
