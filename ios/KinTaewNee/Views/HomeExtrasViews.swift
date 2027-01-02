import SwiftUI

/// แถบปักหมุดที่แอดมินเปิด: ทั่วไป ควรรู้ ด่วน · คู่กับเว็บ PinBar.tsx
/// one = ย่อเหลือบรรทัดเดียว (เลื่อนหน้าลงแล้วติดขอบบน)
struct PinBar: View {
    let pin: HomePin
    var one = false
    let go: (HomeTarget) -> Void
    @AppStorage("ktn.pin.closed") private var closed = ""

    private var level: String { ["warn", "urgent"].contains(pin.level) ? pin.level : "info" }
    private var bg: Color { level == "urgent" ? Color(hex: 0xB91C1C) : level == "warn" ? Color(hex: 0xFEF3C7) : Theme.surface }
    private var ink: Color { level == "urgent" ? .white : level == "warn" ? Color(hex: 0x451A03) : Theme.ink }
    private var soft: Color { level == "urgent" ? .white : level == "warn" ? Color(hex: 0x78350F) : Theme.muted }
    private var iconBg: Color { level == "urgent" ? .white.opacity(0.18) : level == "warn" ? Color(hex: 0xFDE68A) : Theme.brandTint }
    private var iconInk: Color { level == "urgent" ? .white : level == "warn" ? Color(hex: 0x78350F) : Theme.brandDark }

    private func words(chevron: Bool) -> some View {
        HStack(spacing: one ? 10 : 12) {
            Image(systemName: level == "info" ? "pin" : "exclamationmark.triangle").font(.system(size: one ? 14 : 16, weight: .semibold))
                .foregroundStyle(iconInk).frame(width: one ? 32 : 38, height: one ? 32 : 38).background(iconBg, in: Circle())
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 0) {
                Text(pin.title).font(.noto(one ? 15 : 16, .headline, one ? .semibold : .bold)).foregroundStyle(ink).lineLimit(one ? 1 : nil)
                if !one, !pin.body.isEmpty { Text(pin.body).font(.noto(14, .subheadline)).foregroundStyle(soft) }
            }
            .multilineTextAlignment(.leading)
            .frame(maxWidth: .infinity, alignment: .leading)
            if chevron { Image(systemName: "chevron.right").font(.system(size: 14, weight: .semibold)).foregroundStyle(ink).accessibilityHidden(true) }
        }
        .padding(.leading, one ? 8 : 14).padding(.trailing, 14).padding(.vertical, one ? 8 : 12)
        .contentShape(Rectangle())
    }

    private var closeButton: some View {
        Button { closed = pin.id } label: {
            Image(systemName: "xmark").font(.system(size: 14, weight: .bold)).foregroundStyle(ink).frame(width: 44, height: 44).contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("ปิดประกาศ")
    }

    var body: some View {
        if closed != pin.id {
            let target = HomeTarget(pin.target)
            HStack(spacing: 0) {
                if target.exists {
                    Button { go(target) } label: { words(chevron: true) }.buttonStyle(.plain)
                } else {
                    words(chevron: false).accessibilityElement(children: .combine)
                }
                if pin.closable, !one { closeButton.padding(.trailing, 6) }
            }
            .frame(minHeight: one ? 48 : 64)
            .background(bg, in: RoundedRectangle(cornerRadius: one ? 24 : 18, style: .continuous))
            .shadow(color: .black.opacity(one ? 0.14 : 0.05), radius: one ? 8 : 3, y: one ? 4 : 1)
        }
    }
}

// MARK: - ชุดการ์ด

/// ชุดร้าน (ปก + การ์ดร้านเลื่อนข้าง) หรือการ์ดลัด · คู่กับเว็บ HomeGroups.tsx
struct GroupStrip: View {
    let group: HomeGroup
    let shops: [ShopSummary]
    /// แท็บอื่น (จับฉลาก ออเดอร์)
    var tab: ((Int) -> Void)?
    @EnvironmentObject private var loc: LocationProvider
    @Environment(\.screen) private var screen

    private func tap() { HomeExtras.shared.note(group.id, tap: true) }

    var body: some View {
        if group.kind == "tiles" { tiles } else if group.kind == "shops" {
            let list = group.open(shops)
            if !list.isEmpty { strip(list) }
        }
    }

    // การ์ดลัด
    private var tiles: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(alignment: .top, spacing: 12) {
                ForEach(group.tiles, id: \.self) { t in
                    switch HomeTarget(t.target) {
                    case .route(let r): NavigationLink(value: r) { tile(t) }.buttonStyle(PressDown()).simultaneousGesture(TapGesture().onEnded(tap))
                    case .tab(let i): if let tab { Button { tap(); tab(i) } label: { tile(t) }.buttonStyle(PressDown()) }
                    case .none: EmptyView()
                    }
                }
            }
            .padding(.horizontal, 16).padding(.vertical, 4)
        }
        .onAppear { HomeExtras.shared.note(group.id) }
        .accessibilityElement(children: .contain)
        .accessibilityLabel(group.title)
    }

    private static let icons = ["truck": "box.truck", "ticket": "ticket", "shop": "storefront", "star": "star", "bowl": "fork.knife", "gift": "gift"]
    private func tile(_ t: HomeTile) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            if t.imageUrl != nil {
                RemoteImage(path: t.imageUrl, size: .full).frame(width: 148, height: 108).clipped().padding(.bottom, 10)
            } else {
                Image(systemName: Self.icons[t.icon] ?? "star").font(.system(size: 18, weight: .semibold)).foregroundStyle(group.ink)
                    .frame(width: 42, height: 42).background(group.bg, in: Circle()).padding(.top, 14).padding(.bottom, 12).padding(.leading, 14)
            }
            VStack(alignment: .leading, spacing: 0) {
                Text(t.title).font(.noto(16, .headline, .bold)).foregroundStyle(Theme.ink)
                if !t.sub.isEmpty { Text(t.sub).font(.kFootnote).foregroundStyle(Theme.muted) }
            }
            .multilineTextAlignment(.leading)
            .padding(.horizontal, 14).padding(.bottom, 14)
            Spacer(minLength: 0)
        }
        .frame(width: 148, alignment: .leading)
        .frame(minHeight: 132)
        .background(Theme.surface)
        .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }

    // ชุดร้าน
    private var hasPicture: Bool { group.imageUrl != nil && group.cover != "text" }
    private var wideCover: Bool { hasPicture && group.cover == "wide" }

    private func strip(_ list: [ShopSummary]) -> some View {
        VStack(spacing: 14) {
            if wideCover, !screen.wide {
                open { picture.aspectRatio(1206.0 / 450, contentMode: .fit).frame(maxWidth: .infinity).clipped() }
            }
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(alignment: .top, spacing: 12) {
                    if wideCover {
                        if screen.wide { open { picture.frame(width: 402, height: 150).clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous)) } }
                    } else if hasPicture {
                        open { picture.frame(width: 150, height: 220).clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous)) }
                    } else { words }
                    ForEach(list.prefix(8)) { s in
                        NavigationLink(value: Route.shop(s.id)) { card(s) }.buttonStyle(PressDown()).simultaneousGesture(TapGesture().onEnded(tap))
                    }
                    if hasPicture {
                        open { Text("ดูทั้งหมด").font(.noto(15, .subheadline, .semibold)).foregroundStyle(group.ink).padding(.horizontal, 14).frame(minHeight: 180).contentShape(Rectangle()) }
                    }
                }
                .fixedSize(horizontal: false, vertical: true)
                .padding(.horizontal, 16)
            }
        }
        .padding(.top, wideCover && !screen.wide ? 0 : 20).padding(.bottom, 20)
        .background(group.bg)
        .clipShape(RoundedRectangle(cornerRadius: screen.wide ? 20 : 0, style: .continuous))
        .overlay(alignment: .topTrailing) { if group.ad { Pill(text: "โฆษณา", tone: .light).padding(8) } }
        .onAppear { HomeExtras.shared.note(group.id) }
        .accessibilityElement(children: .contain)
        .accessibilityLabel(group.title)
    }

    private var picture: some View { RemoteImage(path: group.imageUrl, size: .full) }

    /// ปกและปุ่ม "ดูทั้งหมด" เปิดหน้าเฉพาะของชุด
    private func open<L: View>(@ViewBuilder _ label: () -> L) -> some View {
        NavigationLink(value: Route.group(group.id)) { label() }.buttonStyle(PressDown()).simultaneousGesture(TapGesture().onEnded(tap))
            .accessibilityLabel("ดูทั้งหมดใน \(group.title)")
    }

    private var words: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(group.title).font(.noto(22, .title2, .bold)).accessibilityAddTraits(.isHeader)
            if !group.sub.isEmpty { Text(group.sub).font(.kSubheadline) }
            Spacer(minLength: 12)
            open {
                Text("ดูทั้งหมด").font(.noto(15, .subheadline, .semibold)).foregroundStyle(group.onInk)
                    .padding(.horizontal, 18).frame(height: 44).background(group.ink, in: Capsule())
            }
        }
        .foregroundStyle(group.ink)
        .frame(width: 138, alignment: .leading)
    }

    private func card(_ s: ShopSummary) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            RemoteImage(path: s.imageUrl).frame(width: 164, height: 124).clipped()
            VStack(alignment: .leading, spacing: 0) {
                Text(s.name).font(.noto(15, .subheadline, .bold)).foregroundStyle(Theme.ink)
                Text([s.queueText, loc.distanceText(lat: s.lat, lng: s.lng)].compactMap { $0 }.joined(separator: " · ")).font(.kFootnote).foregroundStyle(Theme.muted)
                if let tag = group.tag {
                    Text(tag).font(.noto(13, .footnote, .semibold)).foregroundStyle(Theme.brandDark)
                        .padding(.horizontal, 8).padding(.vertical, 2).background(Theme.brandTint, in: RoundedRectangle(cornerRadius: 8)).padding(.top, 6)
                }
            }
            .lineLimit(1)
            .padding(.horizontal, 12).padding(.top, 10).padding(.bottom, 12)
        }
        .frame(width: 164, alignment: .leading)
        .background(Theme.surface)
        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
        .accessibilityElement(children: .combine)
    }
}

/// ชุดการ์ดในหน้าที่ไม่ใช่หน้าแรก (ค้นหา หลังได้รับอาหาร)
struct PageGroups: View {
    let page: String
    var shops: [ShopSummary]?
    /// ยืดให้เต็มขอบจอ (หน้าแม่มีระยะข้าง)
    var outset: CGFloat = 16
    @ObservedObject private var extras = HomeExtras.shared
    @State private var mine: [ShopSummary]? = APIClient.shared.last("/shops", as: ShopsResponse.self)?.shops
    var body: some View {
        let list = extras.at(page)
        if !list.isEmpty {
            VStack(spacing: 16) { ForEach(list) { GroupStrip(group: $0, shops: shops ?? mine ?? []) } }
                .padding(.horizontal, -outset)
                .task { if shops == nil, mine == nil { mine = (try? await APIClient.shared.fetch("/shops", as: ShopsResponse.self, keep: true))?.shops } }
        }
    }
}

/// หน้าเฉพาะของชุด: หัวใช้สี ชื่อ หรือรูปปกเดียวกัน แล้วตามด้วยเฉพาะร้านในชุดกับเมนูของร้าน
struct GroupPage: View {
    let id: String
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var favorites: FavoritesStore
    @EnvironmentObject private var loc: LocationProvider
    @Environment(\.dismiss) private var dismiss
    @State private var group: HomeGroup?
    @State private var shops: [ShopSummary]? = APIClient.shared.last("/shops", as: ShopsResponse.self)?.shops
    @State private var error: String?
    @State private var over = false
    @State private var showLogin = false
    private struct Reply: Decodable { let group: HomeGroup }

    private var g: HomeGroup? { group ?? HomeExtras.shared.groups.first { $0.id == id } }

    var body: some View {
        ScrollView {
            VStack(spacing: 16) {
                head
                VStack(alignment: .leading, spacing: 12) {
                    if over {
                        ContentUnavailableView("ชุดนี้หมดเวลาแล้ว", systemImage: "clock", description: Text("ดูร้านอื่นที่หน้าแรกได้"))
                    } else if let g, let shops {
                        let list = g.all(shops).sorted { $0.isOpen && !$1.isOpen }, open = list.filter(\.isOpen).count
                        if wide { title(g).foregroundStyle(Theme.ink) }
                        Text(list.isEmpty ? "ตอนนี้ไม่มีร้านในชุดนี้" : open > 0 ? "สั่งได้ตอนนี้ \(open) ร้าน" : "ตอนนี้ร้านในชุดนี้ปิดหมด").font(.kTitle3).foregroundStyle(Theme.ink)
                        if g.ad { Text("ร้านในชุดนี้ลงโฆษณากับเรา").font(.kFootnote).foregroundStyle(Theme.muted) }
                        ForEach(list) { s in
                            FoundShopCard(shop: s, distance: loc.distanceText(lat: s.lat, lng: s.lng), hit: nil, fav: favorites.ids.contains(s.id)) {
                                if session.isLoggedIn { favorites.toggle(s.id) } else { showLogin = true }
                            }
                        }
                    } else if let error { LoadError(message: error) { await load() } } else { ShopBones() }
                }
                .padding(.horizontal, 16)
            }
            .padding(.bottom, 32)
            .containerRelativeFrame(.horizontal)
        }
        .ignoresSafeArea(edges: .top)
        .background(Theme.bgSoft)
        .toolbar(.hidden, for: .navigationBar)
        .swipeBack()
        .overlay(alignment: .topLeading) {
            Button { dismiss() } label: { RoundIcon(name: "chevron.left", fill: .white).environment(\.colorScheme, .light) }
                .accessibilityLabel("กลับ").padding(.leading, 12).padding(.top, 6)
        }
        .task { await load() }
        .sheet(isPresented: $showLogin) { LoginView() }
        .notePage("ชุดร้าน")
    }

    private var wide: Bool { g?.cover == "wide" && g?.imageUrl != nil }

    @ViewBuilder private var head: some View {
        if let g {
            if wide {
                Color.clear.aspectRatio(1206.0 / 450, contentMode: .fit).overlay { RemoteImage(path: g.imageUrl, size: .full) }.clipped()
                    .padding(.top, 54).background(g.bg)
            } else {
                HStack(alignment: .bottom, spacing: 16) {
                    if g.cover == "left", g.imageUrl != nil {
                        RemoteImage(path: g.imageUrl, size: .full).frame(width: 102, height: 150).clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                    }
                    title(g).foregroundStyle(g.ink)
                    Spacer(minLength: 0)
                }
                .padding(.horizontal, 16).padding(.top, 124).padding(.bottom, 20)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(g.bg)
            }
        } else { Color.clear.frame(height: 110) }
    }

    private func title(_ g: HomeGroup) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(g.title).font(.kTitle).accessibilityAddTraits(.isHeader)
            let ends = g.endsAt.map { "ถึง " + Date(timeIntervalSince1970: TimeInterval($0)).formatted(.dateTime.day().month(.abbreviated).locale(Locale(identifier: "th_TH"))) }
            let chips = [g.sub.isEmpty ? nil : g.sub, ends].compactMap { $0 }
            if !chips.isEmpty {
                WrapLayout(spacing: 8) {
                    ForEach(chips, id: \.self) { c in
                        Text(c).font(.noto(14, .subheadline, .semibold)).foregroundStyle(Color(hex: 0x111111)).padding(.horizontal, 12).padding(.vertical, 5)
                            .background(wide ? Color(hex: 0xEAEAED) : .white, in: Capsule())
                    }
                }
            }
        }
    }

    private func load() async {
        error = nil
        do {
            group = try await APIClient.shared.get("/home/groups/\(id)", as: Reply.self).group
            shops = try await APIClient.shared.fetch("/shops", as: ShopsResponse.self, keep: true).shops
        } catch let e as APIError where e.status == 404 { over = true } catch {
            if !Task.isCancelled { self.error = error.localizedDescription }
        }
    }
}

// MARK: - หน้าต่างตอนเปิดแอป

/// กลางจอหลังเปิดแอป · ปิดด้วยกากบาท แตะข้างนอก หรือ "ไม่ต้องแสดงอันนี้อีก" · คู่กับเว็บ PopupCard.tsx
struct HomePopupView: View {
    let popup: HomePopup
    let image: UIImage?
    let go: (HomeTarget) -> Void
    let close: () -> Void
    @Environment(\.accessibilityReduceMotion) private var reduce
    @State private var on = false

    private var poster: Bool { popup.layout == "poster" && image != nil }
    private var tag: String? { popup.kind == "ad" ? "โฆษณา" : popup.kind == "ours" && !poster ? "กินแถวนี้" : nil }

    var body: some View {
        ZStack {
            Color.black.opacity(0.55).ignoresSafeArea().onTapGesture(perform: close).accessibilityHidden(true)
            ViewThatFits(in: .vertical) {
                card
                ScrollView { card }
            }
            .frame(maxWidth: 330)
            .padding(24)
            .scaleEffect(on || reduce ? 1 : 0.94)
        }
        .opacity(on ? 1 : 0)
        .onAppear { withAnimation(reduce ? .easeOut(duration: 0.12) : .spring(duration: 0.3, bounce: 0.12)) { on = true } }
        .accessibilityAddTraits(.isModal)
        .accessibilityAction(.escape, close)
    }

    private var card: some View {
        VStack(spacing: 0) {
            if let image {
                Color.clear.aspectRatio(poster ? 0.75 : 4.0 / 3, contentMode: .fit)
                    .overlay { Image(uiImage: image).resizable().scaledToFill() }.clipped()
                    .accessibilityElement().accessibilityLabel(poster ? popup.title : "").accessibilityHidden(!poster)
            } else { Pinto(height: 84).padding(.top, 30) }
            if !poster {
                VStack(spacing: 6) {
                    Text(popup.title).font(.noto(21, .title3, .bold)).foregroundStyle(Theme.ink).accessibilityAddTraits(.isHeader)
                    if !popup.body.isEmpty { Text(popup.body).font(.kCallout).foregroundStyle(Theme.muted) }
                    buttons.padding(.top, 12)
                }
                .multilineTextAlignment(.center)
                .padding(.horizontal, 20).padding(.top, 18).padding(.bottom, 12)
            }
        }
        .overlay(alignment: .bottom) { if poster { buttons.padding(.horizontal, 20).padding(.bottom, 12) } }
        .overlay(alignment: .topLeading) {
            if let tag {
                Text(tag).font(.noto(13, .footnote, .semibold)).foregroundStyle(Color(hex: 0x111111)).padding(.horizontal, 12).padding(.vertical, 4)
                    .background(.white.opacity(0.94), in: Capsule()).padding(12)
            }
        }
        .overlay(alignment: .topTrailing) {
            Button(action: close) {
                Image(systemName: "xmark").font(.system(size: 16, weight: .bold)).foregroundStyle(Color(hex: 0x111111)).frame(width: 44, height: 44)
                    .background(.white, in: Circle()).shadow(color: .black.opacity(0.18), radius: 4, y: 2)
            }
            .buttonStyle(.plain).padding(10).accessibilityLabel("ปิด")
        }
        .background(Theme.surface)
        .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
        .shadow(color: .black.opacity(0.3), radius: 25, y: 18)
    }

    private var buttons: some View {
        VStack(spacing: 6) {
            Button {
                HomeExtras.shared.finish(popup)
                HomeExtras.shared.note(popup.id, tap: true)
                close()
                go(HomeTarget(popup.target))
            } label: {
                Text(popup.cta.isEmpty ? "รับทราบ" : popup.cta).font(.noto(17, .headline, .bold)).foregroundStyle(.white)
                    .frame(maxWidth: .infinity, minHeight: 52).background(Color(hex: 0xC2410C), in: Capsule())
            }
            .buttonStyle(PressDown())
            if popup.kind != "news" {
                Button { HomeExtras.shared.finish(popup); close() } label: {
                    Text("ไม่ต้องแสดงอันนี้อีก").font(.noto(15, .subheadline, .semibold)).foregroundStyle(poster ? .white : Theme.muted)
                        .padding(.horizontal, 16).frame(minHeight: 44).background(poster ? .black.opacity(0.6) : .clear, in: Capsule()).contentShape(Rectangle())
                }
                .buttonStyle(.plain)
            }
        }
    }
}
