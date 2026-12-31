import SwiftUI

/// แถวในหน้ารวมแชท: ออเดอร์และคนที่ถามก่อนสั่งปนกัน ล่าสุดอยู่บน เหมือนแอปแชททั่วไป
enum ChatEntry: Identifiable, Hashable {
    case order(ShopOrder), ask(ShopAskRow)
    var id: String {
        switch self {
        case .order(let o): o.id
        case .ask(let a): "ask-" + a.id
        }
    }
    var at: Int {
        switch self {
        case .order(let o): o.lastChatAt
        case .ask(let a): a.last?.at ?? a.createdAt
        }
    }
    var needsReply: Bool {
        switch self {
        case .order(let o): o.needsReply
        case .ask(let a): a.unread > 0 || a.awaiting != nil
        }
    }
    var route: Route {
        switch self {
        case .order(let o): .chat(o.id)
        case .ask(let a): .ask(a.id)
        }
    }
}

/// ตอบลูกค้าที่ถามก่อนสั่ง: เห็นแค่ชื่อเล่น ไม่มีเบอร์และที่อยู่ · เงียบ 3 วันลบเอง · ดึงซ้ำทุก 5 วินาที · คู่กับ AskRoom.tsx
struct AskRoom: View {
    let id: String
    @EnvironmentObject private var store: ShopStore
    @Environment(\.screen) private var screen
    @Environment(\.dismiss) private var dismiss
    @State private var data: AskResponse?
    @State private var text = ""
    @State private var peerTyping = false
    @State private var error: String?
    @ObservedObject private var box = Outbox.shared
    @State private var atEnd = true
    @StateObject private var actions = ChatActions()
    @State private var stickers = false
    @FocusState private var typing: Bool

    private var name: String { data?.customerName ?? store.asks.first { $0.id == id }?.customerName ?? "ลูกค้า" }
    private var path: String { "/shop/asks/\(id)/messages" }
    private var pending: [Outbox.Item] { box.pending(path) }
    private var canSend: Bool { !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                VStack(spacing: 10) {
                    Text("ถามก่อนสั่ง · ยังไม่มีออเดอร์ · ลบเองเมื่อเงียบ 3 วัน").font(.b(13, .semibold)).foregroundStyle(Theme.muted)
                        .padding(.horizontal, 14).frame(minHeight: 32).background(Theme.segs, in: Capsule())
                    if let d = data {
                        let marks = receiptMarks(d.messages, mine: \.mine) { d.peerSeenAt >= $0.createdAt }
                        ForEach(Array(d.messages.enumerated()), id: \.element.id) { i, m in
                            if i == 0 || BKK.text(d.messages[i - 1].createdAt, "yyyyMMdd") != BKK.text(m.createdAt, "yyyyMMdd") {
                                Text(BKK.isToday(m.createdAt) ? "วันนี้" : BKK.day(m.createdAt)).font(.kCaption).foregroundStyle(Theme.muted)
                                    .padding(.horizontal, 12).padding(.vertical, 4).background(Theme.fill, in: Capsule())
                            }
                            let next = i + 1 < d.messages.count ? d.messages[i + 1] : nil
                            let joined = marks[m.id] == nil && next.map { sameGroup(m.mine, m.createdAt, $0.mine, $0.createdAt) } == true
                            let meta: String? = joined ? nil : (m.auto == true ? "ข้อความอัตโนมัติ · " : "") + BKK.time(m.createdAt)
                            said(mine: m.mine, meta: meta, read: marks[m.id]) {
                                if m.unsent {
                                    UnsentBubble(who: m.mine ? nil : name)
                                } else {
                                    bubble(m.body, mine: m.mine, quote: m.reply, sticker: Sticker(m.sticker)).messageMenu(menu(m)).hitGlow(actions.hit == m.id)
                                }
                            }
                            .padding(.bottom, joined ? -8 : 0)
                            .id(m.id)
                        }
                        ForEach(Array(pending.enumerated()), id: \.element.id) { i, p in
                            VStack(alignment: .trailing, spacing: 4) {
                                said(mine: true, meta: nil, read: nil) { bubble(p.body, mine: true, quote: quoteFor(p), sticker: Sticker(p.sticker)).contextMenu { PendingMenu(item: p) } }
                                    .opacity(p.state == .sent || p.state == .failed ? 1 : 0.6)
                                PendingNote(item: p, next: i + 1 < pending.count ? pending[i + 1] : nil) {
                                    text = $0
                                    actions.reply = quoteFor(p)
                                }
                            }
                        }
                        if peerTyping { TypingBubble(name: name) }
                    } else {
                        LoadingOrError(error: error) { await load() }
                    }
                    ChatEnd(atEnd: $atEnd)
                }
                .padding(16)
                .frame(maxWidth: 720)
                .frame(maxWidth: .infinity)
            }
            .defaultScrollAnchor(.bottom)
            .scrollDismissesKeyboard(.interactively)
            .modifier(FollowChat(
                proxy: proxy, count: (data?.messages.count ?? 0) + pending.count + (peerTyping ? 1 : 0),
                newest: data?.messages.last { !$0.mine }?.id, pending: pending.count, focused: typing, atEnd: $atEnd
            ))
            .jumps(actions, proxy)
        }
        .background(Theme.bgSoft)
        .safeAreaInset(edge: .bottom, spacing: 0) { if let d = data { composer(blocked: d.blocked) } }
        .navigationTitle(name)
        .navigationBarTitleDisplayMode(.inline)
        .modifier(PhoneRoomBar(on: !screen.wide, title: name, sub: "ถามก่อนสั่ง", tel: nil))
        .toolbar(.hidden, for: .tabBar)
        .toolbar {
            if data?.blocked == false {
                ToolbarItem(placement: .topBarTrailing) {
                    CustomerFlag(path: "/shop/asks/\(id)", report: "report", block: "block", name: name, owner: store.isOwner, chat: "/shop/asks/\(id)", deleted: { Task { await store.loadOrders() }; dismiss() }) { Task { await load() } }
                }
            }
        }
        .liveRoom("/shop/asks/\(id)/ws", peerTyping: $peerTyping, draft: text) { await load() }
        .outbox(path, text: $text) { await load() }
        .unsending(actions, path: path, note: "ลูกค้าอาจอ่านไปแล้ว") { await load() } fail: { Toast.show($0) }
        .onChange(of: actions.reply) { _, q in if q != nil { typing = true } }
        .onAppear { if data == nil { data = box.recall(path) } }
    }

    private func who(_ q: ChatQuote) -> String { q.mine ? "คุณ" : name }
    private func quoteFor(_ p: Outbox.Item) -> ChatQuote? { data?.messages.first { $0.id == p.replyTo }?.quote }
    private func menu(_ m: AskMessage) -> MessageMenu {
        MessageMenu(actions: actions, quote: m.quote, open: data?.blocked != true, copy: m.sticker == nil ? m.body : nil, unsendUntil: m.unsendUntil)
    }

    @ViewBuilder
    private func bubble(_ body: String, mine: Bool, quote: ChatQuote?, sticker: Sticker?) -> some View {
        if let sticker {
            VStack(alignment: mine ? .trailing : .leading, spacing: 6) {
                if let quote { QuoteBox(quote: quote, who: who(quote), actions: actions) }
                StickerView(sticker: sticker)
            }
        } else { words(body, mine: mine, quote: quote) }
    }

    private func words(_ body: String, mine: Bool, quote: ChatQuote?) -> some View {
        let shape = UnevenRoundedRectangle(topLeadingRadius: 20, bottomLeadingRadius: mine ? 20 : 6, bottomTrailingRadius: mine ? 6 : 20, topTrailingRadius: 20, style: .continuous)
        return VStack(alignment: .leading, spacing: 6) {
            if let quote { QuoteBox(quote: quote, who: who(quote), tint: mine ? .white : nil, actions: actions) }
            Text(richText(body)).font(.b(16)).tint(mine ? .white : Theme.ink).fixedSize(horizontal: false, vertical: true)
        }
        .padding(.horizontal, 14).padding(.vertical, 9)
        .foregroundStyle(mine ? .white : Theme.ink)
        .background(mine ? (screen.wide ? Theme.shop : Theme.brand) : Theme.surface, in: shape)
    }

    private func said<B: View>(mine: Bool, meta: String?, read: Bool?, @ViewBuilder _ bubble: () -> B) -> some View {
        HStack(alignment: .bottom, spacing: 0) {
            if mine { Spacer(minLength: 56) }
            VStack(alignment: mine ? .trailing : .leading, spacing: 4) {
                bubble()
                if let meta {
                    HStack(spacing: 6) {
                        Text(meta).foregroundStyle(Theme.muted)
                        if let read { Receipt(read: read) }
                    }
                    .font(.kCaption2)
                }
            }
            if !mine { Spacer(minLength: 56) }
        }
    }

    private func composer(blocked: Bool) -> some View {
        VStack(spacing: 8) {
            if let error { Text(error).font(.kFootnote).foregroundStyle(Theme.bad) }
            if blocked {
                Text("บล็อกลูกค้าคนนี้อยู่ จึงคุยต่อไม่ได้").hint().frame(maxWidth: .infinity)
            } else {
                ReplyBar(actions: actions, who: who)
                HStack(alignment: .bottom, spacing: 8) {
                    TextField("พิมพ์ข้อความถึงลูกค้า", text: $text, axis: .vertical).font(.kBody).lineLimit(1...4)
                        .padding(.leading, 14).padding(.trailing, 46).padding(.vertical, 11).background(Theme.fill, in: RoundedRectangle(cornerRadius: 22))
                        .focused($typing)
                        .overlay(alignment: .bottomTrailing) { StickerButton(open: $stickers) { typing = false } }
                        .onChange(of: typing) { _, on in if on { withAnimation(Motion.move) { stickers = false } } }
                        .onChange(of: text) { _, v in if v.count > 500 { text = String(v.prefix(500)) } }
                    Button { send() } label: {
                        Image(systemName: "arrow.up").font(.headline).frame(width: 46, height: 46).foregroundStyle(.white)
                            .background(canSend ? Theme.brand : Theme.muted.opacity(0.5), in: Circle())
                    }
                    .buttonStyle(RowButtonStyle())
                    .disabled(!canSend)
                    .accessibilityLabel("ส่งข้อความ")
                }
                if stickers { StickerPanel { box.send(path, $0.text, replyTo: actions.take(), sticker: $0) }.transition(.move(edge: .bottom).combined(with: .opacity)) }
            }
        }
        .padding(12)
        .frame(maxWidth: 720)
        .frame(maxWidth: .infinity)
        .background(Theme.surface)
    }

    private func load() async {
        do {
            let r: AskResponse = try await APIClient.shared.get("/shop/asks/\(id)")
            if data != r { data = r }
            box.remember(path, r)
            box.settle(path, r.messages.map(\.id))
            store.askRead(id)
            error = nil
        } catch {
            if data == nil, let m = userMessage(error) { self.error = m }
        }
    }

    /// เข้าคิวส่ง: ขึ้นในห้องทันที เน็ตหลุดก็ส่งให้เองเมื่อกลับมา
    private func send() {
        error = nil
        box.send(path, text, replyTo: actions.take())
        text = ""
        Haptic.tap()
    }
}
