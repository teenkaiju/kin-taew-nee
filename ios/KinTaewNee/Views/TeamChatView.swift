import SwiftUI

/// แชทกับทีมงานกินแถวนี้ (/team-chat): เมนูช่วยเหลือก่อนคุย ให้ดาวหลังปิดเคส เก็บ 90 วัน · เปิดอยู่ดึงซ้ำทุก 8 วินาที · คู่กับ TeamChatPage.tsx และ TeamChat.kt
struct TeamChatView: View {
    /// มาจากห้องแชทของออเดอร์ที่จบแล้ว: ใส่รหัสไว้ให้ ทีมงานหาเจอเลย
    var about: String?
    @EnvironmentObject private var session: Session
    @Environment(\.screen) private var screen
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var messages: [TeamMessage]?
    @State private var info: TeamCase?
    @State private var help: [HelpTopic]?
    /// เรื่องที่เลือกในเมนูช่วยเหลือ (ส่งไปกับข้อความแรก = หัวข้อเคส)
    @State private var topic: String?
    /// ยังไม่มีเคสเปิดอยู่: ต้องเลือกเรื่องก่อนถึงพิมพ์ได้
    private var asking: Bool { help != nil && topic == nil }
    @State private var text = ""
    @State private var busy = false
    @State private var error: String?
    @State private var sentCount = 0
    /// ข้อความล่าสุดของทีมงานที่เห็นแล้ว (nil = เพิ่งเปิดห้อง ยังไม่ดัง)
    @State private var heard: String?
    @FocusState private var typing: Bool

    static let name = "ทีมงานกินแถวนี้"
    private var canSend: Bool { !busy && !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }

    var body: some View {
        Group {
            if session.isLoggedIn { room } else { LoginRequiredView(title: "ยังไม่ได้เข้าสู่ระบบ", message: "เข้าสู่ระบบเพื่อแชทกับทีมงาน") }
        }
        .background(Theme.bgSoft)
        .navigationTitle(Self.name)
        .navigationBarTitleDisplayMode(.inline)
        .toolbarRole(.editor)
        .onAppear { if let about, text.isEmpty, messages == nil { text = "เรื่องออเดอร์ #\(about) " } }
        .task(id: session.user?.id) {
            while !Task.isCancelled, session.isLoggedIn {
                await load()
                try? await Task.sleep(nanoseconds: 8_000_000_000)
            }
        }
        .sensoryFeedback(.impact(weight: .light), trigger: sentCount)
        .sensoryFeedback(.error, trigger: error) { _, new in new != nil }
    }

    private var room: some View {
        ScrollViewReader { proxy in
            ScrollView {
                LazyVStack(spacing: 10) {
                    if let list = messages {
                        if list.isEmpty, !asking {
                            VStack(spacing: 14) {
                                Pinto(ink: Theme.brand, height: 64).accessibilityHidden(true)
                                Text("มีปัญหาหรือสงสัยอะไร พิมพ์บอกได้เลย\nทีมงานตอบแล้วจะมีแจ้งเตือน · เก็บข้อความไว้ 90 วัน")
                                    .font(.kFootnote).foregroundStyle(Theme.muted).multilineTextAlignment(.center)
                            }
                            .padding(.top, 48)
                        }
                        ForEach(Array(list.enumerated()), id: \.element.id) { i, m in
                            if i == 0 || dayText(list[i - 1].createdAt) != dayText(m.createdAt) {
                                Text(dayText(m.createdAt)).font(.kCaption).foregroundStyle(Theme.muted)
                                    .padding(.horizontal, 12).padding(.vertical, 4).background(Theme.fill, in: Capsule())
                                    .frame(maxWidth: .infinity).padding(.vertical, 4)
                            }
                            if m.kind == "system" {
                                Text("\(m.body) · \(timeText(m.createdAt))").font(.kCaption).foregroundStyle(Theme.muted).multilineTextAlignment(.center).frame(maxWidth: .infinity).id(m.id)
                            } else { row(m).id(m.id) }
                        }
                        if let info, !info.open { RateCaseCard(info: info, send: { s, n in Task { await rate(info.no, s, n) } }, busy: busy).id("rate\(info.no)") }
                        if asking, let help { HelpMenuView(topics: help) { topic = $0 }.id("help") }
                    } else if error == nil {
                        ProgressView().padding(.top, 80)
                    }
                }
                .padding()
                .frame(maxWidth: 820)
                .frame(maxWidth: .infinity)
                .animation(reduceMotion ? nil : .spring(duration: 0.28), value: messages?.count)
            }
            .defaultScrollAnchor(messages?.isEmpty == false ? .bottom : .top)
            .scrollDismissesKeyboard(.interactively)
            .onChange(of: messages?.count) { _, _ in
                if asking { withAnimation { proxy.scrollTo("help", anchor: .bottom) } } else if let last = messages?.last { withAnimation { proxy.scrollTo(last.id, anchor: .bottom) } }
            }
        }
        .safeAreaInset(edge: .bottom, spacing: 0) { if messages != nil, !asking { composer } else { ErrorBanner(message: error).padding(error == nil ? 0 : 16) } }
    }

    private func row(_ m: TeamMessage) -> some View {
        let shape = UnevenRoundedRectangle(
            topLeadingRadius: 18, bottomLeadingRadius: m.mine ? 18 : 4, bottomTrailingRadius: m.mine ? 4 : 18, topTrailingRadius: 18, style: .continuous
        )
        let who = m.mine ? "" : m.authorName.map { "\($0) · " } ?? ""
        // เหมือนห้องแชทร้าน: มือถือข้อความเราสีส้ม จอกว้างสีเข้ม
        let ink: Color = m.mine ? (screen.wide ? Theme.onInk : .white) : Theme.ink
        let back: Color = m.mine ? (screen.wide ? Theme.ink : Theme.brand) : Theme.surface
        return HStack(alignment: .bottom) {
            if m.mine { Spacer(minLength: 48) }
            VStack(alignment: m.mine ? .trailing : .leading, spacing: 4) {
                Text(m.body)
                    .font(.kBody)
                    .padding(.horizontal, 14).padding(.vertical, 10)
                    .foregroundStyle(ink)
                    .background(back, in: shape)
                    .frame(maxWidth: 520, alignment: m.mine ? .trailing : .leading)
                    .fixedSize(horizontal: false, vertical: true)
                Text(who + timeText(m.createdAt)).font(.kCaption).foregroundStyle(Theme.muted)
            }
            if !m.mine { Spacer(minLength: 48) }
        }
        .accessibilityElement(children: .combine)
        .contextMenu { Button("คัดลอก", systemImage: "doc.on.doc") { UIPasteboard.general.string = m.body } }
    }

    private var composer: some View {
        VStack(spacing: 8) {
            ErrorBanner(message: error)
            HStack(spacing: 10) {
                TextField("พิมพ์ข้อความถึงทีมงาน", text: $text, axis: .vertical)
                    .font(.kBody)
                    .lineLimit(1...4)
                    .padding(.horizontal, 16).padding(.vertical, 13)
                    .background(Theme.fill, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
                    .focused($typing)
                    .onChange(of: text) { _, v in if v.count > 1000 { text = String(v.prefix(1000)) } }
                Button { Task { await send() } } label: {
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
        }
        .padding()
        .background(.bar)
    }

    private func load() async {
        do {
            let r = try await APIClient.shared.get("/team-chat", as: TeamChatResponse.self)
            let list = r.messages
            info = r.case
            help = r.help
            if r.case?.open == true { topic = nil }
            let newest = list.last { !$0.mine }?.id ?? ""
            if let heard, !newest.isEmpty, newest != heard { Sounds.shared.play(.chat) }
            heard = newest
            if messages != list { messages = list }
            error = nil
        } catch is CancellationError {
        } catch let e as URLError where e.code == .cancelled {
        } catch {
            if messages == nil { self.error = error.localizedDescription }
        }
    }

    private func send() async {
        let body = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard canSend else { return }
        busy = true
        defer { busy = false }
        do {
            let _: EmptyResponse = try await APIClient.shared.post("/team-chat/messages", json: ["body": body, "topic": topic])
            text = ""
            error = nil
            sentCount += 1
            await load()
        } catch {
            self.error = error.localizedDescription
        }
    }
}

extension TeamChatView {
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
