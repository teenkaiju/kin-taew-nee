import SwiftUI

/// ซัพพอร์ต: คุยกับทีมงาน · อนุญาตให้ช่วยตั้งค่า 1 ชม. · ดูทุกการแก้ของทีมงาน
struct SupportPage: View {
    @EnvironmentObject private var store: ShopStore
    @StateObject private var support = Loader<SupportResponse>("/shop/support")
    @State private var text = ""
    @State private var busy = false
    /// เรื่องที่เลือกในเมนูช่วยเหลือ (ส่งไปกับข้อความแรก = หัวข้อเคส)
    @State private var topic: String?
    @State private var plus = false
    @State private var stickers = false
    @State private var peerTyping = false
    @State private var camera = false
    @ObservedObject private var box = Outbox.shared
    @State private var atEnd = true
    @FocusState private var typing: Bool
    private static let path = "/shop/support/messages"
    private var pending: [Outbox.Item] { box.pending(Self.path) }
    @State private var form: AdminForm?
    @State private var viewing: PhotoStart?
    @StateObject private var actions = ChatActions()
    @State private var allPhotos = false
    @State private var report = false
    @State private var picking = false
    /// ยังไม่มีเคสเปิดอยู่: ต้องเลือกเรื่องก่อนถึงพิมพ์ได้
    private var asking: Bool { support.data?.help != nil && topic == nil }

    private static let can = ["เมนู ตัวเลือก วัตถุดิบ", "รูป", "เวลาเปิด-ปิด", "ค่าส่ง แผนที่"]
    private static let cannot = ["พร้อมเพย์ สลิป ยอดเงิน", "Token", "ออเดอร์ของลูกค้า"]
    private static let areas = ["menu": "เมนู", "options": "ตัวเลือก", "photo": "รูป", "hours": "เวลาเปิด", "delivery": "ค่าส่ง", "ingredients": "วัตถุดิบ", "info": "ข้อมูลร้าน"]

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    if let d = support.data {
                        grant(d)
                        access
                        if let edits = d.edits, !edits.isEmpty {
                            Section2(title: "บันทึกการแก้ไขโดยแอดมิน") {
                                ForEach(edits) { e in
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text("\(Self.areas[e.area] ?? e.area): \(e.summary)").font(.kSubheadline)
                                        Text("\(BKK.dayTime(e.createdAt)) · \(e.adminName ?? "ทีมงาน")").hint()
                                    }
                                }
                            }
                        }
                        if d.messages.isEmpty, pending.isEmpty, !asking { Text("ยังไม่มีข้อความ ทักทีมงานได้เลย").hint().frame(maxWidth: .infinity) }
                        if let k = d.case, k.open { Text("เคส #\(k.no) · \(k.title)").hint().frame(maxWidth: .infinity) }
                        let marks = receiptMarks(d.messages.filter { $0.sender != "system" }, mine: \.mine) { (d.peerSeenAt ?? 0) >= $0.createdAt }
                        let runs = photoRuns(d.messages)
                        ForEach(Array(d.messages.enumerated()), id: \.element.id) { i, m in
                            if let n = runs.starts[i] {
                                let run = d.messages[i..<(i + n)]
                                message(run[run.endIndex - 1], marks[run[run.endIndex - 1].id], photos: run.map(pic)).hitGlow(actions.hit == m.id).id(m.id)
                            } else if !runs.inside.contains(i) {
                                message(m, marks[m.id]).id(m.id)
                            }
                        }
                        let queue = WaitingPhotos(pending)
                        SendingPhotos(waiting: queue)
                        ForEach(Array(queue.rest.enumerated()), id: \.element.id) { i, p in pendingRow(p, next: i + 1 < queue.rest.count ? queue.rest[i + 1] : nil) }
                        if peerTyping, !asking { TypingBubble(name: "แอดมิน") }
                        if let k = d.case, !k.open, !d.messages.isEmpty { ClosedChatRow(deletesAt: k.deletesAt, busy: busy) { clearChat() } }
                        if let k = d.case, !k.open { RateCaseCard(info: k, send: { rate(k.no, $0, $1) }, busy: busy).id(k.no) }
                        if asking, let help = d.help { HelpMenuView(topics: help) { if $0 == "app" { report = true } else { topic = $0 } } }
                    } else {
                        LoadingOrError(error: support.error) { await support.load() }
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
                proxy: proxy, count: (support.data?.messages.count ?? 0) + pending.count + (peerTyping ? 1 : 0),
                newest: support.data?.messages.last { !$0.mine && $0.sender != "system" }?.id, pending: pending.count, focused: typing, atEnd: $atEnd
            ))
            .jumps(actions, proxy, row: rowOf)
        }
        .background(Theme.bgSoft)
        .safeAreaInset(edge: .bottom, spacing: 0) { if support.data != nil, !asking { composer } }
        .fullScreenCover(isPresented: $camera) { CameraPicker { img in sendPhotos([img], "") }.ignoresSafeArea() }
        .chatPhotos(photos, viewing: $viewing, all: $allPhotos, picking: $picking, menu: photoMenu) { sendPhotos($0, $1) }
        .onChange(of: actions.reply) { _, q in if q != nil { typing = true } }
        .toolbar {
            if !photos.isEmpty {
                ToolbarItem(placement: .topBarTrailing) { Button { allPhotos = true } label: { Image(systemName: "photo.on.rectangle") }.accessibilityLabel("รูปในแชท") }
            }
        }
        .sheet(isPresented: $report) {
            NavigationStack {
                AppReportView { report = false; Task { await support.load() } }
                    .toolbar { ToolbarItem(placement: .cancellationAction) { Button("ปิด") { report = false } } }
            }
        }
        .sheet(item: $form) { f in AdminFormSheet(form: f) { json in post(json) } }
        .onChange(of: support.data?.case) { _, k in if k?.open == true { topic = nil } }
        .navigationTitle("แอดมินกินแถวนี้")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar(.hidden, for: .tabBar)
        .liveRoom("/shop/support/ws", peerTyping: $peerTyping, draft: text) {
            await refresh()
        }
        .outbox(Self.path, text: $text) { await refresh() }
    }

    private var composer: some View {
        VStack(spacing: 8) {
            if let error = support.error { Text(error).font(.kFootnote).foregroundStyle(Theme.bad) }
            if plus {
                AdminPanel(busy: busy, onPhoto: { picking = true }, onCamera: { camera = true }, onForm: { form = $0 })
            }
            ReplyBar(actions: actions, who: who)
            HStack(alignment: .bottom, spacing: 8) {
                Button { withAnimation(Motion.move) { plus.toggle(); stickers = false } } label: {
                    Image(systemName: "plus").font(.headline).rotationEffect(.degrees(plus ? 45 : 0)).frame(width: 46, height: 46)
                        .foregroundStyle(plus ? Theme.onInk : Theme.ink).background(plus ? Theme.ink : Theme.fill, in: Circle())
                }
                .buttonStyle(RowButtonStyle())
                .accessibilityLabel(plus ? "ปิดเมนู" : "เปิดเมนู")
                TextField("ข้อความถึงทีมงาน", text: $text, axis: .vertical).font(.kBody).lineLimit(1...4)
                    .padding(.leading, 14).padding(.trailing, 46).padding(.vertical, 11).background(Theme.fill, in: RoundedRectangle(cornerRadius: 22))
                    .focused($typing)
                    .overlay(alignment: .bottomTrailing) {
                        StickerButton(open: $stickers) {
                            typing = false
                            plus = false
                        }
                    }
                    .onChange(of: typing) { _, on in if on { withAnimation(Motion.move) { stickers = false } } }
                    .onChange(of: text) { _, v in if v.count > 1000 { text = String(v.prefix(1000)) } }
                Button("ส่ง") { send() }.buttonStyle(PrimaryButtonStyle(full: false, height: 46)).disabled(text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
            }
            if stickers { StickerPanel { box.send(Self.path, $0.text, topic: topic, replyTo: actions.take(), sticker: $0) }.transition(.move(edge: .bottom).combined(with: .opacity)) }
        }
        .padding(12)
        .background(.bar)
    }

    private func who(_ q: ChatQuote) -> String { q.mine ? "คุณ" : q.authorName ?? "แอดมิน" }
    private func menu(_ m: SupportMessage) -> MessageMenu? {
        m.sender == "system" || m.kind == "grant" ? nil : MessageMenu(actions: actions, quote: m.quote, open: !asking, copy: (m.kind ?? "text") == "text" ? m.body : nil)
    }
    private func photoMenu(_ p: ChatPic) -> MessageMenu? { support.data?.messages.first { $0.id == p.id }.flatMap(menu) }
    private func photoRuns(_ list: [SupportMessage]) -> PhotoRuns {
        PhotoRuns(list) { m in m.kind == "image" ? (who: m.mine ? "me" : m.authorName ?? "", at: m.createdAt) : nil }
    }
    /// รูปหลายใบอยู่แถวของรูปใบแรก
    private func rowOf(_ id: String) -> String? {
        guard let list = support.data?.messages, let i = list.firstIndex(where: { $0.id == id }) else { return nil }
        return list[photoRuns(list).row(i)].id
    }

    private var access: some View {
        DisclosureGroup("ทีมงานช่วยตั้งค่าร้านได้แค่ไหน") {
            VStack(alignment: .leading, spacing: 6) {
                Text("ครั้งละ 1 ชั่วโมง ยกเลิกได้ทุกเมื่อ ทุกการแก้ถูกบันทึกไว้ในหน้านี้ ทีมงานจะส่งคำขอมาในแชท คุณกดอนุญาตเองเท่านั้น").hint()
                scope
            }
            .padding(.top, 8)
        }
        .font(.kSubheadline.weight(.semibold))
        .tint(Theme.ink)
        .card()
    }

    private var scope: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text("แก้ได้: " + Self.can.joined(separator: ", "))
            Text("ไม่เห็น: " + Self.cannot.joined(separator: ", "))
        }
        .font(.kSubheadline).fixedSize(horizontal: false, vertical: true)
    }

    @ViewBuilder
    private func grant(_ d: SupportResponse) -> some View {
        if let g = d.grant, g.status == "granted", (g.expiresAt ?? 0) > nowSec {
            VStack(alignment: .leading, spacing: 10) {
                Text("แอดมินกำลังช่วยตั้งค่าร้าน").font(.kHeadline)
                if let e = g.expiresAt { Text("เหลือเวลา \(Swift.max(0, (e - (d.now ?? nowSec) + 59) / 60)) นาที · หมดแล้วสิทธิ์ปิดเอง (ถึง \(BKK.time(e)))").font(.kSubheadline) }
                Button("ยกเลิกสิทธิ์ตอนนี้") { act("/shop/support/grants/revoke") }.buttonStyle(SecondaryButtonStyle(danger: true)).disabled(busy)
            }
            .foregroundStyle(Theme.warn)
            .padding(14)
            .background(Theme.warnBg, in: RoundedRectangle(cornerRadius: 16))
        } else if let g = d.grant, g.status == "requested", !d.messages.contains(where: { $0.meta?.grant == g.id }) {
            // คำขอที่ส่งก่อนมีการ์ดในแชทยังต้องตอบได้
            Section2(title: "คำขอเข้าช่วยตั้งค่าร้าน", note: "ทีมกินแถวนี้ขอสิทธิ์แก้การตั้งค่าร้านของคุณ 1 ชั่วโมง") {
                scope
                HStack(spacing: 8) {
                    Button("อนุญาต 1 ชั่วโมง") { act("/shop/support/grants/\(g.id)/accept") }.buttonStyle(PrimaryButtonStyle(height: 44))
                    Button("ไม่อนุญาต") { act("/shop/support/grants/\(g.id)/decline") }.buttonStyle(SecondaryButtonStyle())
                }
                .disabled(busy)
            }
        }
    }

    /// แอดมินขอสิทธิ์ช่วยตั้งค่า: ร้านกดตอบในการ์ดได้เลย (คู่กับ GrantCard ใน SupportPage.tsx)
    @ViewBuilder
    private func grantCard(_ g: SupportMessage.Meta) -> some View {
        let edits = g.edits ?? []
        if let done = g.grantResult, g.status != "granted", edits.isEmpty {
            DoneCard(title: done, ok: false)
        } else {
            ChatCard(title: "คำขอเข้าช่วยตั้งค่าร้าน") {
                Text(g.grantResult ?? "ใช้ได้ 1 ชั่วโมงหลังอนุญาต").foregroundStyle(Theme.muted)
                if g.grantResult == nil {
                    scope
                    HStack(spacing: 8) {
                        Button("ไม่อนุญาต") { act("/shop/support/grants/\(g.grant ?? "")/decline") }.buttonStyle(CardButtonStyle())
                        Button("อนุญาต") { act("/shop/support/grants/\(g.grant ?? "")/accept") }.buttonStyle(CardButtonStyle(main: true))
                    }
                    .disabled(busy)
                } else {
                    Text(edits.isEmpty ? "ยังไม่ได้แก้อะไร" : "แก้ไปแล้ว \(edits.count) จุด").fontWeight(.semibold)
                    ForEach(Array(edits.enumerated()), id: \.offset) { _, e in
                        HStack(alignment: .firstTextBaseline, spacing: 10) {
                            Text(BKK.time(e.at)).foregroundStyle(Theme.muted).monospacedDigit()
                            Text(e.summary).fixedSize(horizontal: false, vertical: true)
                        }
                    }
                }
            }
        }
    }

    @ViewBuilder
    private func message(_ m: SupportMessage, _ read: Bool?, photos run: [ChatPic] = []) -> some View {
        if m.kind == "grant", let g = m.meta {
            HStack {
                VStack(alignment: .leading, spacing: 3) {
                    grantCard(g)
                    Text(BKK.relative(m.createdAt)).foregroundStyle(Theme.muted).font(.kCaption2)
                }
                .frame(maxWidth: 340, alignment: .leading)
                Spacer(minLength: 24)
            }
        } else if m.sender == "system" {
            Text("\(m.body) · \(BKK.time(m.createdAt))").hint().multilineTextAlignment(.center).frame(maxWidth: .infinity)
        } else {
            HStack {
                if m.mine { Spacer(minLength: 48) }
                VStack(alignment: m.mine ? .trailing : .leading, spacing: 3) {
                    if !m.mine, let n = m.authorName { Text(n).font(.kCaption.weight(.semibold)) }
                    if !run.isEmpty {
                        PhotoRow(pics: run, menu: photoMenu) { viewing = PhotoStart(pics: photos, first: $0.id) }
                    } else if let meta = m.meta {
                        SupportCard(kind: m.kind ?? "", meta: meta).messageMenu(menu(m)).hitGlow(actions.hit == m.id)
                    } else if let s = Sticker(m.sticker) {
                        VStack(alignment: m.mine ? .trailing : .leading, spacing: 6) {
                            if let q = m.reply { QuoteBox(quote: q, who: who(q), actions: actions) }
                            StickerView(sticker: s)
                        }
                        .messageMenu(menu(m)).hitGlow(actions.hit == m.id)
                    } else {
                        textBubble(m.body, mine: m.mine, quote: m.reply).messageMenu(menu(m)).hitGlow(actions.hit == m.id)
                    }
                    HStack(spacing: 6) {
                        Text(BKK.relative(m.createdAt)).foregroundStyle(Theme.muted)
                        if let read { Receipt(read: read) }
                    }
                    .font(.kCaption2)
                }
                if !m.mine { Spacer(minLength: 48) }
            }
        }
    }

    private func textBubble(_ body: String, mine: Bool, quote: ChatQuote?) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            if let quote { QuoteBox(quote: quote, who: who(quote), tint: mine ? .white : nil, actions: actions) }
            Text(richText(body)).font(.kBody).tint(mine ? .white : Theme.ink)
        }
        .padding(.horizontal, 14).padding(.vertical, 10)
        .foregroundStyle(mine ? .white : Theme.ink)
        .background(mine ? Theme.shop : Theme.surface, in: RoundedRectangle(cornerRadius: 18))
    }

    private func act(_ path: String) {
        busy = true
        Task {
            await support.run { try await APIClient.shared.run("POST", path) }
            busy = false
        }
    }

    private func send() {
        box.send(Self.path, text, topic: topic, replyTo: actions.take())
        text = ""
        Haptic.tap()
    }

    private func refresh() async {
        await support.load()
        guard let d = support.data else { return }
        box.settle(Self.path, d.messages.map(\.id))
        store.supportSeen()
    }

    private func quoteFor(_ p: Outbox.Item) -> ChatQuote? { support.data?.messages.first { $0.id == p.replyTo }?.quote }

    private func pendingRow(_ p: Outbox.Item, next: Outbox.Item?) -> some View {
        HStack {
            Spacer(minLength: 48)
            VStack(alignment: .trailing, spacing: 3) {
                Group {
                    if let img = box.image(p.id) {
                        PhotoRow(pics: [ChatPic(p, image: img)]) { _ in }
                    } else if let s = Sticker(p.sticker) {
                        StickerView(sticker: s)
                    } else {
                        textBubble(p.body, mine: true, quote: quoteFor(p))
                    }
                }
                .opacity(p.state == .sent || p.state == .failed ? 1 : 0.6)
                .contextMenu { PendingMenu(item: p) }
                PendingNote(item: p, next: next) {
                    text = $0
                    actions.reply = quoteFor(p)
                }
            }
        }
    }

    /// ข้อความหรือการ์ดจากแผงเมนู
    private func post(_ json: [String: Any?], done: @escaping () -> Void = {}) {
        busy = true
        Task {
            var j = json
            if j["topic"] == nil { j["topic"] = topic }
            if await support.run({ try await APIClient.shared.run("POST", "/shop/support/messages", j) }) {
                plus = false
                done()
            } else { Toast.show(support.error ?? "ส่งไม่สำเร็จ") }
            busy = false
        }
    }

    private var photos: [ChatPic] { (support.data?.messages ?? []).filter { $0.kind == "image" }.map(pic) }
    private func pic(_ m: SupportMessage) -> ChatPic {
        ChatPic(id: m.id, path: "/shop/support/photos/\(m.id)", who: m.mine ? "คุณ" : "แอดมิน", at: m.createdAt, w: m.meta?.w, h: m.meta?.h)
    }

    /// รูปไปก่อน แล้วตามด้วยข้อความ
    private func sendPhotos(_ images: [UIImage], _ body: String) {
        withAnimation(Motion.move) { plus = false }
        for image in images { box.send(Self.path, "รูปภาพ", topic: topic, image: image) }
        if !body.isEmpty { box.send(Self.path, body, topic: topic, replyTo: actions.take()) }
    }

    private func clearChat() {
        busy = true
        Task {
            if !(await support.run({ try await APIClient.shared.run("DELETE", "/shop/support/chat") })) { Toast.show(support.error ?? "ลบแชทไม่สำเร็จ") }
            busy = false
        }
    }

    private func rate(_ no: Int, _ stars: Int, _ note: String) {
        busy = true
        Task {
            if !(await support.run({ try await APIClient.shared.run("POST", "/shop/support/cases/\(no)/rate", ["stars": stars, "note": note]) })) { Toast.show(support.error ?? "ส่งคะแนนไม่สำเร็จ") }
            busy = false
        }
    }
}
