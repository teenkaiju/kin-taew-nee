import SwiftUI

/// ถามร้านก่อนสั่ง (ไม่ผูกออเดอร์): ร้านเห็นแค่ชื่อเล่น · เงียบ 3 วันลบเอง · ดึงซ้ำทุก 5 วินาที · คู่กับ AskPage.tsx
struct AskView: View {
    let shopId: String
    var shopName = ""
    @EnvironmentObject private var session: Session
    @Environment(\.screen) private var screen
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var data: AskResponse?
    @State private var text = ""
    @State private var error: String?
    @ObservedObject private var box = Outbox.shared
    @State private var atEnd = true
    @StateObject private var actions = ChatActions()
    @State private var stickers = false
    @State private var peerTyping = false
    @State private var heard: String?
    @State private var confirmBlock = false
    @State private var confirmDelete = false
    @Environment(\.dismiss) private var dismiss
    @State private var reporting = false
    @State private var reported = false
    @FocusState private var typing: Bool

    private static let quick = ["วันนี้เปิดถึงกี่โมง", "มีที่นั่งไหม", "รอนานไหม"]
    private var name: String { data?.shop.name ?? shopName }
    private var path: String { "/shops/\(shopId)/ask" }
    private var pending: [Outbox.Item] { box.pending(path) }
    private var canSend: Bool { !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }

    var body: some View {
        Group {
            if session.isLoggedIn { room } else { LoginRequiredView(title: "ยังไม่ได้เข้าสู่ระบบ", message: "เข้าสู่ระบบเพื่อถามร้าน") }
        }
        .background(Theme.bgSoft)
        .navigationTitle(name)
        .navigationBarTitleDisplayMode(.inline)
        .toolbarRole(.editor)
        .toolbar {
            ToolbarItem(placement: .principal) {
                VStack(spacing: 0) {
                    Text(name).font(.kHeadline).lineLimit(1)
                    Text("ถามก่อนสั่ง" + (data.map { $0.shop.open ? " · ร้านเปิดอยู่" : " · ร้านปิดอยู่" } ?? "")).font(.kCaption).foregroundStyle(Theme.muted)
                }
            }
            if data != nil { ToolbarItem(placement: .topBarTrailing) { options } }
        }
        .modifier(DeleteChat(asking: $confirmDelete, path: "/shops/\(shopId)/ask", name: name) { dismiss() })
        .confirm("บล็อก\(name)?", isPresented: $confirmBlock) {
            Button("บล็อกร้านนี้", role: .destructive) { Task { await setBlocked(true) } }
        } message: { Text("ร้านนี้ส่งข้อความหาคุณไม่ได้ และจะไม่ขึ้นในหน้าแรก เลิกบล็อกได้ที่ บัญชี") }
        .confirm("แจ้งข้อความไม่เหมาะสม", isPresented: $reporting) {
            ForEach(Safety.reasons, id: \.self) { r in Button(r) { Task { await report(r) } } }
        } message: { Text("ทีมงานจะเห็นข้อความล่าสุดในห้องนี้ ร้านไม่รู้ว่าใครแจ้ง") }
        .alert("ส่งเรื่องแล้ว", isPresented: $reported) { Button("ตกลง") {} } message: { Text("ขอบคุณที่แจ้ง ผู้ดูแลจะตรวจข้อความนี้") }
        .liveRoom("/shops/\(shopId)/ask/ws", enabled: session.isLoggedIn, peerTyping: $peerTyping, draft: text) { await load() }
        .outbox(path, text: $text) { await load() }
        .unsending(actions, path: "\(path)/messages", note: "ร้านอาจอ่านไปแล้ว") { await load() } fail: { error = $0 }
        .onChange(of: actions.reply) { _, q in if q != nil { typing = true } }
        .onAppear { if data == nil { data = APIClient.shared.last(path) } }
        .sensoryFeedback(.impact(weight: .light), trigger: pending.count) { old, new in new > old }
        .sensoryFeedback(.error, trigger: error) { _, new in new != nil }
    }

    private var options: some View {
        Menu {
            if data?.messages.isEmpty == false {
                Button("แจ้งข้อความไม่เหมาะสม", systemImage: "exclamationmark.bubble") { reporting = true }
                Button("ลบแชท", systemImage: "trash", role: .destructive) { confirmDelete = true }
            }
            if data?.blocked == true {
                Button("เลิกบล็อกร้านนี้", systemImage: "hand.raised.slash") { Task { await setBlocked(false) } }
            } else {
                Button("บล็อกร้านนี้", systemImage: "hand.raised", role: .destructive) { confirmBlock = true }
            }
        } label: { Label("ตัวเลือกแชท", systemImage: "ellipsis").labelStyle(.iconOnly).foregroundStyle(Theme.ink) }
    }

    private var room: some View {
        ScrollViewReader { proxy in
            ScrollView {
                LazyVStack(spacing: 10) {
                    if let d = data {
                        if d.messages.isEmpty, pending.isEmpty {
                            VStack(spacing: 14) {
                                Thumb(path: ShopImages.path(shopId), size: 88, radius: 44).accessibilityHidden(true)
                                Text("ถามอะไรร้านก็ได้ก่อนสั่ง").font(.noto(18, .title3, .semibold)).foregroundStyle(Theme.ink)
                                Text("ร้านเห็นแค่ชื่อเล่น · แชทลบเองเมื่อเงียบ 3 วัน")
                                    .font(.kFootnote).foregroundStyle(Theme.muted).multilineTextAlignment(.center)
                            }
                            .padding(.top, 48)
                        }
                        let marks = receiptMarks(d.messages, mine: \.mine) { d.peerSeenAt >= $0.createdAt }
                        ForEach(Array(d.messages.enumerated()), id: \.element.id) { i, m in
                            if i == 0 || dayText(d.messages[i - 1].createdAt) != dayText(m.createdAt) {
                                Text(dayText(m.createdAt)).font(.kCaption).foregroundStyle(Theme.muted)
                                    .padding(.horizontal, 12).padding(.vertical, 4).background(Theme.fill, in: Capsule())
                                    .frame(maxWidth: .infinity).padding(.vertical, 4)
                            }
                            let next = i + 1 < d.messages.count ? d.messages[i + 1] : nil
                            let joined = marks[m.id] == nil && next.map { sameGroup(m.mine, m.createdAt, $0.mine, $0.createdAt) } == true
                            let meta: String? = joined ? nil : (m.auto == true ? "ข้อความอัตโนมัติ · " : "") + timeText(m.createdAt)
                            SayBubble(text: m.body, mine: m.mine, meta: meta, read: marks[m.id], quote: m.reply, who: who, actions: actions, menu: menu(m), sticker: Sticker(m.sticker), unsent: m.unsent ? who(m.quote) : nil)
                                .padding(.bottom, joined ? -8 : 0)
                                .id(m.id)
                        }
                        PendingSays(items: pending, quote: quoteOf, who: who, actions: actions) { text = $0 }
                        if peerTyping { TypingBubble(name: name) }
                    } else if error == nil {
                        ProgressView().padding(.top, 80)
                    }
                    ChatEnd(atEnd: $atEnd)
                }
                .padding()
                .frame(maxWidth: 820)
                .frame(maxWidth: .infinity)
                .animation(reduceMotion ? nil : .spring(duration: 0.28), value: data?.messages.count)
            }
            .defaultScrollAnchor(data?.messages.isEmpty == false ? .bottom : .top)
            .scrollDismissesKeyboard(.interactively)
            .modifier(FollowChat(
                proxy: proxy, count: (data?.messages.count ?? 0) + pending.count + (peerTyping ? 1 : 0),
                newest: data?.messages.last { !$0.mine }?.id, pending: pending.count, focused: typing, atEnd: $atEnd
            ))
            .jumps(actions, proxy)
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            if data != nil { composer } else { ErrorBanner(message: error).padding(error == nil ? 0 : 16) }
        }
    }

    private func who(_ q: ChatQuote) -> String { q.mine ? "คุณ" : name }
    private func quoteOf(_ id: String) -> ChatQuote? { data?.messages.first { $0.id == id }?.quote }
    private func menu(_ m: AskMessage) -> MessageMenu? {
        m.unsent ? nil : MessageMenu(actions: actions, quote: m.quote, open: data?.blocked != true, copy: m.sticker == nil ? m.body : nil, unsendUntil: m.unsendUntil)
    }

    private var composer: some View {
        VStack(spacing: 8) {
            ErrorBanner(message: error)
            if data?.blocked == true {
                Text("คุณบล็อกร้านนี้อยู่ เลิกบล็อกก่อนจึงจะคุยได้").font(.kFootnote).foregroundStyle(Theme.muted)
            } else {
                if data?.messages.isEmpty == true, pending.isEmpty, text.isEmpty, !stickers {
                    ScrollView(.horizontal) {
                        HStack(spacing: 8) {
                            ForEach(Self.quick, id: \.self) { q in Chip(title: q, on: false) { send(q) } }
                        }
                    }
                    .scrollIndicators(.hidden)
                }
                ReplyBar(actions: actions, who: who)
                HStack(spacing: 10) {
                    TextField("พิมพ์ข้อความ", text: $text, axis: .vertical)
                        .font(.kBody)
                        .lineLimit(1...4)
                        .padding(.leading, 16).padding(.trailing, 46).padding(.vertical, 13)
                        .background(Theme.fill, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
                        .focused($typing)
                        .overlay(alignment: .bottomTrailing) { StickerButton(open: $stickers) { typing = false } }
                        .onChange(of: typing) { _, on in if on { withAnimation { stickers = false } } }
                        .onChange(of: text) { _, v in if v.count > 500 { text = String(v.prefix(500)) } }
                    Button { send(text) } label: {
                        Image(systemName: "arrow.up").font(.headline).frame(width: 48, height: 48).foregroundStyle(.white)
                            .background(canSend ? Theme.brand : Theme.muted.opacity(0.5), in: Circle())
                    }
                    .disabled(!canSend)
                    .accessibilityLabel("ส่งข้อความ")
                }
                .frame(maxWidth: 820)
                if stickers { StickerPanel { box.send(path, $0.text, replyTo: actions.take(), sticker: $0) }.transition(.move(edge: .bottom).combined(with: .opacity)) }
            }
        }
        .padding()
        .background(.bar)
    }

    private func load() async {
        do {
            let r = try await APIClient.shared.fetch(path, as: AskResponse.self)
            let newest = r.messages.last { !$0.mine }?.id ?? ""
            if let heard, !newest.isEmpty, newest != heard { Sounds.shared.play(.chat) }
            heard = newest
            if data != r { data = r }
            box.settle(path, r.messages.map(\.id))
            error = nil
        } catch is CancellationError {
        } catch let e as URLError where e.code == .cancelled {
        } catch {
            if data == nil { self.error = error.localizedDescription }
        }
    }

    /// เข้าคิวส่ง: ขึ้นในห้องทันที เน็ตหลุดก็ส่งให้เองเมื่อกลับมา
    private func send(_ body: String) {
        error = nil
        box.send(path, body, replyTo: actions.take())
        text = ""
    }

    private func setBlocked(_ on: Bool) async {
        do {
            if on { try await Safety.block(shopId: shopId) } else { try await Safety.unblock(shopId: shopId) }
            await load()
        } catch { self.error = error.localizedDescription }
    }

    private func report(_ reason: String) async {
        do {
            let _: EmptyResponse = try await APIClient.shared.post("/shops/\(shopId)/ask/report", json: ["reason": reason])
            reported = true
        } catch { self.error = error.localizedDescription }
    }
}

/// ข้อความรอส่งต่อท้ายห้อง (ถามก่อนสั่ง และทีมงาน)
struct PendingSays: View {
    let items: [Outbox.Item]
    /// ข้อความเดิมที่กำลังตอบ (จากข้อความในห้อง)
    let quote: (String) -> ChatQuote?
    let who: (ChatQuote) -> String
    @ObservedObject var actions: ChatActions
    let onEdit: (String) -> Void
    var body: some View {
        ForEach(Array(items.enumerated()), id: \.element.id) { i, p in
            VStack(alignment: .trailing, spacing: 4) {
                SayBubble(text: p.body, mine: true, meta: nil, quote: p.replyTo.flatMap(quote), who: who, actions: actions, sticker: Sticker(p.sticker), pending: p)
                    .opacity(p.state == .sent || p.state == .failed ? 1 : 0.6)
                PendingNote(item: p, next: i + 1 < items.count ? items[i + 1] : nil) {
                    onEdit($0)
                    actions.reply = p.replyTo.flatMap(quote)
                }
            }
        }
    }
}

/// กรอบข้อความ: กว้างตามตัวหนังสือ (ความกว้างสูงสุดต้องอยู่นอกพื้นหลัง ไม่งั้นทุกกรอบกว้างเท่ากัน) · meta = nil คือข้อความกลางกลุ่ม
struct SayBubble: View {
    let text: String
    let mine: Bool
    let meta: String?
    var read: Bool?
    var quote: ChatQuote?
    let who: (ChatQuote) -> String
    @ObservedObject var actions: ChatActions
    var menu: MessageMenu?
    /// สติกเกอร์: ไม่มีกรอบข้อความ
    var sticker: Sticker?
    /// ข้อความที่ยังไม่ถึงเซิร์ฟเวอร์
    var pending: Outbox.Item?
    /// ถูกยกเลิกแล้ว: ชื่อคนยกเลิก
    var unsent: String?
    @Environment(\.screen) private var screen

    private var ink: Color { mine ? (screen.wide ? Theme.onInk : .white) : Theme.ink }

    var body: some View {
        let shape = UnevenRoundedRectangle(
            topLeadingRadius: 18, bottomLeadingRadius: mine ? 18 : 4, bottomTrailingRadius: mine ? 4 : 18, topTrailingRadius: 18, style: .continuous
        )
        HStack(alignment: .bottom, spacing: 0) {
            if mine { Spacer(minLength: 56) }
            VStack(alignment: mine ? .trailing : .leading, spacing: 4) {
                Group {
                    if let unsent { UnsentBubble(who: mine ? nil : unsent) } else if let sticker {
                        VStack(alignment: mine ? .trailing : .leading, spacing: 6) {
                            if let quote { QuoteBox(quote: quote, who: who(quote), actions: actions) }
                            StickerView(sticker: sticker)
                        }
                    } else {
                        VStack(alignment: .leading, spacing: 6) {
                            if let quote { QuoteBox(quote: quote, who: who(quote), tint: mine ? ink : nil, actions: actions) }
                            Text(richText(text)).font(.kBody).tint(ink).fixedSize(horizontal: false, vertical: true)
                        }
                        .padding(.horizontal, 14).padding(.vertical, 10)
                        .foregroundStyle(ink)
                        .background(mine ? (screen.wide ? Theme.ink : Theme.brand) : Theme.surface, in: shape)
                    }
                }
                    .modifier(SayMenu(menu: menu, pending: pending))
                    .hitGlow(menu != nil && actions.hit == menu?.quote.id)
                    .frame(maxWidth: 520, alignment: mine ? .trailing : .leading)
                if let meta {
                    HStack(spacing: 6) {
                        Text(meta).foregroundStyle(Theme.muted)
                        if let read { Receipt(read: read) }
                    }
                    .font(.kCaption)
                }
            }
            if !mine { Spacer(minLength: 56) }
        }
        .accessibilityElement(children: quote == nil ? .combine : .contain)
    }
}

/// เมนูกดค้างของกรอบข้อความ: ข้อความในห้อง หรือข้อความที่ยังรอส่ง
private struct SayMenu: ViewModifier {
    let menu: MessageMenu?
    let pending: Outbox.Item?
    @ViewBuilder func body(content: Content) -> some View {
        if let pending { content.contextMenu { PendingMenu(item: pending) } } else { content.messageMenu(menu) }
    }
}
