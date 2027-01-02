import SwiftUI

/// แชทกับทีมงานกินแถวนี้ (/team-chat): เมนูช่วยเหลือก่อนคุย ให้ดาวหลังปิดเคส เก็บ 90 วัน · ข้อความใหม่ขึ้นทันทีผ่านสายสด · คู่กับ TeamChatPage.tsx และ TeamChat.kt
struct TeamChatView: View {
    /// มาจากห้องแชทของออเดอร์ที่จบแล้ว: ใส่รหัสไว้ให้ ทีมงานหาเจอเลย
    var about: String?
    @EnvironmentObject private var session: Session
    @Environment(\.screen) private var screen
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var messages: [TeamMessage]?
    @State private var info: TeamCase?
    @State private var peerSeen = 0
    @State private var peerTyping = false
    @State private var help: [HelpTopic]?
    /// เรื่องที่เลือกในเมนูช่วยเหลือ (ส่งไปกับข้อความแรก = หัวข้อเคส)
    @State private var topic: String?
    /// ยังไม่มีเคสเปิดอยู่: ต้องเลือกเรื่องก่อนถึงพิมพ์ได้
    private var asking: Bool { help != nil && topic == nil }
    @State private var text = ""
    @State private var busy = false
    @State private var error: String?
    @ObservedObject private var box = Outbox.shared
    @State private var atEnd = true
    /// ข้อความล่าสุดของทีมงานที่เห็นแล้ว (nil = เพิ่งเปิดห้อง ยังไม่ดัง)
    @State private var heard: String?
    @State private var viewing: PhotoStart?
    @StateObject private var actions = ChatActions()
    @State private var stickers = false
    @State private var allPhotos = false
    @State private var report = false
    @FocusState private var typing: Bool

    static let name = "ทีมงานกินแถวนี้"
    private static let path = "/team-chat/messages"
    private var pending: [Outbox.Item] { box.pending(Self.path) }
    private var canSend: Bool { !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }

    var body: some View {
        Group {
            if session.isLoggedIn { room } else { LoginRequiredView(title: "ยังไม่ได้เข้าสู่ระบบ", message: "เข้าสู่ระบบเพื่อแชทกับทีมงาน") }
        }
        .background(Theme.bgSoft)
        .chatPhotos(photos, viewing: $viewing, all: $allPhotos, picking: .constant(false), menu: photoMenu)
        .onChange(of: actions.reply) { _, q in if q != nil { typing = true } }
        .toolbar {
            if !photos.isEmpty {
                ToolbarItem(placement: .topBarTrailing) {
                    Button { allPhotos = true } label: { Image(systemName: "photo.on.rectangle").foregroundStyle(Theme.ink) }.accessibilityLabel("รูปในแชท")
                }
            }
        }
        .sheet(isPresented: $report) { AppReportSheet { Task { await load() } } }
        .navigationTitle(Self.name)
        .navigationBarTitleDisplayMode(.inline)
        .toolbarRole(.editor)
        .onAppear { if let about, text.isEmpty, messages == nil { text = "เรื่องออเดอร์ #\(about) " } }
        .liveRoom("/team-chat/ws", enabled: session.isLoggedIn, peerTyping: $peerTyping, draft: text) { await load() }
        .outbox(Self.path, text: $text) { await load() }
        .sensoryFeedback(.impact(weight: .light), trigger: pending.count) { old, new in new > old }
        .sensoryFeedback(.error, trigger: error) { _, new in new != nil }
    }

    private var room: some View {
        ScrollViewReader { proxy in
            ScrollView {
                LazyVStack(spacing: 10) {
                    if let list = messages {
                        if list.isEmpty, pending.isEmpty, !asking {
                            VStack(spacing: 14) {
                                Pinto(ink: Theme.brand, height: 64).accessibilityHidden(true)
                                Text("มีปัญหาหรือสงสัยอะไร พิมพ์บอกได้เลย\nทีมงานตอบแล้วจะมีแจ้งเตือน · แชทลบเอง 48 ชม. หลังปิดเคส")
                                    .font(.kFootnote).foregroundStyle(Theme.muted).multilineTextAlignment(.center)
                            }
                            .padding(.top, 48)
                        }
                        let marks = receiptMarks(list.filter { $0.kind != "system" }, mine: \.mine) { peerSeen >= $0.createdAt }
                        let runs = photoRuns(list)
                        ForEach(Array(list.enumerated()), id: \.element.id) { i, m in
                            if i == 0 || dayText(list[i - 1].createdAt) != dayText(m.createdAt) {
                                Text(dayText(m.createdAt)).font(.kCaption).foregroundStyle(Theme.muted)
                                    .padding(.horizontal, 12).padding(.vertical, 4).background(Theme.fill, in: Capsule())
                                    .frame(maxWidth: .infinity).padding(.vertical, 4)
                            }
                            if m.kind == "system" {
                                Text("\(m.body) · \(timeText(m.createdAt))").font(.kCaption).foregroundStyle(Theme.muted).multilineTextAlignment(.center).frame(maxWidth: .infinity).id(m.id)
                            } else if let n = runs.starts[i] {
                                VStack(alignment: .leading, spacing: 4) {
                                    PhotoRow(pics: list[i..<(i + n)].map(pic), menu: photoMenu) { viewing = PhotoStart(pics: photos, first: $0.id) }
                                    Text(timeText(list[i + n - 1].createdAt)).font(.kCaption).foregroundStyle(Theme.muted)
                                }
                                .hitGlow(actions.hit == m.id)
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .id(m.id)
                            } else if !runs.inside.contains(i) {
                                let next = i + 1 < list.count && list[i + 1].kind != "system" ? list[i + 1] : nil
                                let joined = marks[m.id] == nil && next.map { sameGroup(m.mine, m.createdAt, $0.mine, $0.createdAt) } == true
                                let meta: String? = joined ? nil : (m.mine ? "" : m.authorName.map { "\($0) · " } ?? "") + timeText(m.createdAt)
                                SayBubble(text: m.body, mine: m.mine, meta: meta, read: marks[m.id], quote: m.reply, who: who, actions: actions, menu: menu(m), sticker: Sticker(m.sticker))
                                    .padding(.bottom, joined ? -8 : 0)
                                    .id(m.id)
                            }
                        }
                        PendingSays(items: pending, quote: { id in messages?.first { $0.id == id }?.quote }, who: who, actions: actions) { text = $0 }
                        if peerTyping, !asking { TypingBubble(name: Self.name) }
                        if let info, !info.open, !list.isEmpty { ClosedChatRow(deletesAt: info.deletesAt, busy: busy) { Task { await clearChat() } } }
                        if let info, !info.open { RateCaseCard(info: info, send: { s, n in Task { await rate(info.no, s, n) } }, busy: busy).id("rate\(info.no)") }
                        if asking, let help { HelpMenuView(topics: help) { if $0 == "app" { report = true } else { topic = $0 } }.id("help") }
                    } else if error == nil {
                        ProgressView().padding(.top, 80)
                    }
                    ChatEnd(atEnd: $atEnd)
                }
                .padding()
                .frame(maxWidth: 820)
                .frame(maxWidth: .infinity)
                .animation(reduceMotion ? nil : .spring(duration: 0.28), value: messages?.count)
            }
            .defaultScrollAnchor(messages?.isEmpty == false ? .bottom : .top)
            .scrollDismissesKeyboard(.interactively)
            .modifier(FollowChat(
                proxy: proxy, count: (messages?.count ?? 0) + pending.count + (peerTyping ? 1 : 0),
                newest: messages?.last { !$0.mine && $0.kind != "system" }?.id, pending: pending.count, focused: typing, atEnd: $atEnd
            ))
            .jumps(actions, proxy, row: rowOf)
            .onChange(of: messages?.count) { _, _ in if asking { withAnimation { proxy.scrollTo("help", anchor: .bottom) } } }
        }
        .safeAreaInset(edge: .bottom, spacing: 0) { if messages != nil, !asking { composer } else { ErrorBanner(message: error).padding(error == nil ? 0 : 16) } }
    }

    private var photos: [ChatPic] { (messages ?? []).filter { $0.kind == "image" }.map(pic) }
    private func pic(_ m: TeamMessage) -> ChatPic {
        ChatPic(id: m.id, path: "/team-chat/photos/\(m.id)", who: m.mine ? "คุณ" : "ทีมงาน", at: m.createdAt)
    }

    private func who(_ q: ChatQuote) -> String { q.mine ? "คุณ" : q.authorName ?? "ทีมงาน" }
    private func menu(_ m: TeamMessage) -> MessageMenu? {
        m.kind == "system" ? nil : MessageMenu(actions: actions, quote: m.quote, open: !asking, copy: (m.kind ?? "text") == "text" ? m.body : nil)
    }
    private func photoMenu(_ p: ChatPic) -> MessageMenu? { messages?.first { $0.id == p.id }.flatMap(menu) }
    /// รูปหลายใบอยู่แถวของรูปใบแรก
    private func rowOf(_ id: String) -> String? {
        guard let list = messages, let i = list.firstIndex(where: { $0.id == id }) else { return nil }
        return list[photoRuns(list).row(i)].id
    }
    private func photoRuns(_ list: [TeamMessage]) -> PhotoRuns {
        PhotoRuns(list) { m in m.kind == "image" ? (who: m.mine ? "me" : m.authorName ?? "", at: m.createdAt) : nil }
    }

    private var composer: some View {
        VStack(spacing: 8) {
            ErrorBanner(message: error)
            ReplyBar(actions: actions, who: who)
            HStack(spacing: 10) {
                TextField("พิมพ์ข้อความถึงทีมงาน", text: $text, axis: .vertical)
                    .font(.kBody)
                    .lineLimit(1...4)
                    .padding(.leading, 16).padding(.trailing, 46).padding(.vertical, 13)
                    .background(Theme.fill, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
                    .focused($typing)
                    .overlay(alignment: .bottomTrailing) { StickerButton(open: $stickers) { typing = false } }
                    .onChange(of: typing) { _, on in if on { withAnimation { stickers = false } } }
                    .onChange(of: text) { _, v in if v.count > 1000 { text = String(v.prefix(1000)) } }
                Button { send() } label: {
                    Image(systemName: "arrow.up")
                        .font(.headline)
                        .frame(width: 48, height: 48)
                        .foregroundStyle(.white)
                        .background(canSend ? Theme.brand : Theme.muted.opacity(0.5), in: Circle())
                }
                .disabled(!canSend)
                .accessibilityLabel("ส่งข้อความ")
            }
            .frame(maxWidth: 820)
            if stickers { StickerPanel { box.send(Self.path, $0.text, topic: topic, replyTo: actions.take(), sticker: $0) }.transition(.move(edge: .bottom).combined(with: .opacity)) }
        }
        .padding()
        .background(.bar)
    }

    private func load() async {
        do {
            let r = try await APIClient.shared.fetch("/team-chat", as: TeamChatResponse.self)
            let list = r.messages
            info = r.case
            peerSeen = r.peerSeenAt ?? 0
            help = r.help
            if r.case?.open == true { topic = nil }
            let newest = list.last { !$0.mine }?.id ?? ""
            if let heard, !newest.isEmpty, newest != heard { Sounds.shared.play(.chat) }
            heard = newest
            if messages != list { messages = list }
            box.settle(Self.path, list.map(\.id))
            error = nil
        } catch is CancellationError {
        } catch let e as URLError where e.code == .cancelled {
        } catch {
            if messages == nil { self.error = error.localizedDescription }
        }
    }

    /// เข้าคิวส่ง: ขึ้นในห้องทันที เน็ตหลุดก็ส่งให้เองเมื่อกลับมา
    private func send() {
        error = nil
        box.send(Self.path, text, topic: topic, replyTo: actions.take())
        text = ""
    }
}

extension TeamChatView {
    private func clearChat() async {
        busy = true
        defer { busy = false }
        do {
            try await APIClient.shared.delete("/team-chat/chat")
            error = nil
            await load()
        } catch {
            self.error = error.localizedDescription
        }
    }

    private func rate(_ no: Int, _ stars: Int, _ note: String) async {
        busy = true
        defer { busy = false }
        do {
            let _: EmptyResponse = try await APIClient.shared.post("/team-chat/cases/\(no)/rate", json: ["stars": stars, "note": note])
            error = nil
            await load()
        } catch {
            self.error = error.localizedDescription
        }
    }
}

// MARK: - ป้ายรีวิว

/// ป้ายที่แตะตอนรีวิว (รหัสตรงกับ shared/review-tags.ts)
enum ReviewTag: String, CaseIterable {
    case tasty, generous, fast, kind
    var title: String {
        switch self {
        case .tasty: "อร่อย"
        case .generous: "ได้เยอะ"
        case .fast: "เร็ว"
        case .kind: "ใจดี"
        }
    }
}

/// ชิปเลือกป้าย เลือกได้หลายอัน ไม่บังคับ
struct ReviewTagPicker: View {
    @Binding var tags: Set<ReviewTag>
    var body: some View {
        WrapLayout(spacing: 8) {
            ForEach(ReviewTag.allCases, id: \.self) { t in
                let on = tags.contains(t)
                Button { if on { tags.remove(t) } else { tags.insert(t) } } label: {
                    Text(t.title).font(.noto(14, .subheadline, .semibold))
                        .foregroundStyle(on ? Theme.onInk : Theme.ink)
                        .padding(.horizontal, 15).frame(minHeight: 40)
                        .background(on ? Theme.ink : Theme.surface, in: Capsule())
                        .overlay { if !on { Capsule().strokeBorder(Theme.line) } }
                }
                .buttonStyle(PressDown())
                .accessibilityAddTraits(on ? .isSelected : [])
            }
        }
    }
}

/// ป้ายในรีวิวที่เขียนแล้ว · ป้ายที่แอปรุ่นนี้ไม่รู้จักไม่แสดง
struct ReviewTagLine: View {
    let tags: [String]?
    var body: some View {
        let known = (tags ?? []).compactMap(ReviewTag.init)
        if !known.isEmpty {
            WrapLayout(spacing: 6) {
                ForEach(known, id: \.self) { t in
                    Text(t.title).font(.kCaption.weight(.medium)).foregroundStyle(Theme.muted)
                        .padding(.horizontal, 9).padding(.vertical, 3).background(Theme.fill, in: Capsule())
                }
            }
            .accessibilityElement(children: .combine)
        }
    }
}

extension Set where Element == ReviewTag {
    /// ส่งเรียงตามลำดับมาตรฐาน
    var codes: [String] { ReviewTag.allCases.filter(contains).map(\.rawValue) }
}
