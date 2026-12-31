import SwiftUI
import UIKit

// ตอบกลับ คัดลอก และยกเลิกข้อความ ใช้ทุกห้องแชท (#212 #229 · docs/CHAT-UI.md ข้อ 8) · คู่กับ ChatReply.tsx และ MessageMenu.tsx บนเว็บ (ไฟล์นี้เหมือนกันทั้งแอปลูกค้าและแอปร้าน)

/// ข้อความเดิมแบบย่อที่ถูกตอบ · gone = ลบ (deleted) หรือยกเลิก (unsent) ไปแล้ว
struct ChatQuote: Decodable, Hashable, Identifiable {
    struct Author: Decodable, Hashable { let role: String; var name: String? = nil; var me: Bool? = nil }
    let id: String
    let body: String
    var kind: String = "text"
    let mine: Bool
    var gone: String? = nil
    var by: Author? = nil
    var authorName: String? = nil
    var sticker: String? = nil

    private enum CodingKeys: String, CodingKey { case id, body, kind, mine, gone, by, authorName, sticker }

    init(id: String, body: String, kind: String?, mine: Bool, by: Author? = nil, authorName: String? = nil, sticker: String? = nil) {
        self.id = id
        self.body = body
        self.kind = kind ?? "text"
        self.mine = mine
        self.by = by
        self.authorName = authorName
        self.sticker = sticker
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        body = try c.decode(String.self, forKey: .body)
        kind = try c.decodeIfPresent(String.self, forKey: .kind) ?? "text"
        mine = try c.decode(Bool.self, forKey: .mine)
        gone = try c.decodeIfPresent(String.self, forKey: .gone)
        by = try c.decodeIfPresent(Author.self, forKey: .by)
        authorName = try c.decodeIfPresent(String.self, forKey: .authorName)
        sticker = try c.decodeIfPresent(String.self, forKey: .sticker)
    }

    var text: String {
        if gone == "deleted" { return "ข้อความเดิมถูกลบแล้ว" }
        if gone != nil || kind == "unsent" { return "ข้อความเดิมถูกยกเลิก" }
        if let known { return known.text }
        return kind == "image" ? "รูปภาพ" : body
    }

    /// สติกเกอร์ที่แอปรุ่นนี้รู้จัก
    var known: Sticker? { gone == nil ? Sticker(sticker) : nil }

    var icon: String? {
        if gone != nil { return nil }
        switch kind {
        case "image": return "photo"
        case "extra", "charge": return "qrcode"
        case "order": return "bag"
        case "pickup": return "mappin.and.ellipse"
        case "arrived": return "figure.walk.arrival"
        case "swap": return "arrow.left.arrow.right"
        case "problem": return "flag"
        default: return nil
        }
    }
}

/// สถานะของเมนูข้อความในห้องที่เปิดอยู่
@MainActor
final class ChatActions: ObservableObject {
    /// กำลังตอบข้อความไหน
    @Published var reply: ChatQuote?
    /// กำลังถามว่าจะยกเลิกข้อความไหน
    @Published var asking: ChatQuote?
    /// แตะข้อความเดิม: เลื่อนไปที่ข้อความนี้
    @Published var jump: String?
    /// เน้นข้อความที่เพิ่งเลื่อนไปถึง
    @Published var hit: String?

    /// กำลังจะส่งข้อความ: รหัสที่ตอบ (ถ้ามี) แล้วปิดแถบ
    func take() -> String? {
        let id = reply?.id
        reply = nil
        return id
    }
}

/// รายการในเมนูกดค้างของข้อความ
struct MessageMenu: View {
    struct Extra {
        let title: String
        let icon: String
        let run: () -> Void
    }

    let actions: ChatActions
    let quote: ChatQuote
    /// ห้องยังส่งข้อความได้
    var open = true
    var extra: [Extra] = []
    var copy: String?
    /// ยกเลิกข้อความนี้ได้ถึงเวลานี้ · nil = ไม่ได้
    var unsendUntil: Int?

    var canUnsend: Bool { (unsendUntil ?? 0) > Int(Date().timeIntervalSince1970) }

    var body: some View {
        if open { Button("ตอบกลับ", systemImage: "arrowshape.turn.up.left") { actions.reply = quote } }
        ForEach(extra, id: \.title) { x in Button(x.title, systemImage: x.icon, action: x.run) }
        if let copy { Button("คัดลอก", systemImage: "doc.on.doc") { UIPasteboard.general.string = copy } }
        if canUnsend { Button("ยกเลิกข้อความ", systemImage: "trash", role: .destructive) { actions.asking = quote } }
    }
}

/// เมนูของข้อความที่ยังไม่ถึงเซิร์ฟเวอร์: เอาออกจากคิวได้เลย
struct PendingMenu: View {
    let item: Outbox.Item
    var body: some View {
        if Outbox.shared.image(item.id) == nil, item.sticker == nil { Button("คัดลอก", systemImage: "doc.on.doc") { UIPasteboard.general.string = item.body } }
        if item.state != .sent { Button("ยกเลิกข้อความ", systemImage: "trash", role: .destructive) { Outbox.shared.drop(item.id) } }
    }
}

/// ข้อความเดิม 1 บรรทัดในกล่องข้อความ · tint = สีตัวหนังสือของกล่อง (nil = กล่องของอีกฝั่ง)
struct QuoteBox: View {
    let quote: ChatQuote
    let who: String
    var tint: Color?
    @ObservedObject var actions: ChatActions

    var body: some View {
        Button { if quote.gone == nil { actions.jump = quote.id } } label: {
            HStack(spacing: 8) {
                if let s = quote.known { StickerView(sticker: s, width: 32) }
                if let icon = quote.icon {
                    Image(systemName: icon).font(.system(size: 15, weight: .medium))
                        .foregroundStyle(tint ?? Theme.muted)
                        .frame(width: 32, height: 32)
                        .background(tint?.opacity(0.18) ?? Theme.surface, in: RoundedRectangle(cornerRadius: 8, style: .continuous))
                }
                VStack(alignment: .leading, spacing: 1) {
                    Text(who).font(.kCaption.weight(.semibold)).foregroundStyle(tint ?? Theme.brand)
                    Text(quote.text).font(.kFootnote).foregroundStyle(tint?.opacity(0.9) ?? Theme.muted)
                }
                .lineLimit(1)
            }
            .padding(.horizontal, 10).padding(.vertical, 6)
            .background(tint?.opacity(0.16) ?? Theme.fill, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("ตอบกลับ \(who): \(quote.text)")
        .accessibilityHint(quote.gone == nil ? "แตะเพื่อไปที่ข้อความเดิม" : "")
    }
}

/// แถบเหนือช่องพิมพ์: กำลังตอบใคร ข้อความไหน
struct ReplyBar: View {
    @ObservedObject var actions: ChatActions
    let who: (ChatQuote) -> String

    var body: some View {
        if let q = actions.reply {
            HStack(spacing: 10) {
                Image(systemName: "arrowshape.turn.up.left").font(.system(size: 16, weight: .semibold)).foregroundStyle(Theme.brand)
                VStack(alignment: .leading, spacing: 1) {
                    Text(q.mine ? "ตอบกลับข้อความของคุณ" : "ตอบกลับ\(who(q))").font(.kCaption.weight(.semibold)).foregroundStyle(Theme.brand)
                    Text(q.text).font(.kFootnote).foregroundStyle(Theme.muted)
                }
                .lineLimit(1)
                Spacer(minLength: 0)
                Button { actions.reply = nil } label: {
                    Image(systemName: "xmark").font(.system(size: 15, weight: .semibold)).foregroundStyle(Theme.muted).frame(width: 44, height: 44).contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("เลิกตอบกลับ")
            }
            .padding(.leading, 18).padding(.trailing, 6)
            .frame(maxWidth: 820)
            .accessibilityElement(children: .contain)
        }
    }
}

/// แทนที่ข้อความที่ถูกยกเลิก · who = nil คือเราเอง
struct UnsentBubble: View {
    var who: String?
    var body: some View {
        Text(who.map { "\($0)ยกเลิกข้อความแล้ว" } ?? "คุณยกเลิกข้อความแล้ว")
            .font(.kSubheadline).foregroundStyle(Theme.muted)
            .padding(.horizontal, 14).padding(.vertical, 9)
            .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).strokeBorder(Theme.muted.opacity(0.5), style: StrokeStyle(lineWidth: 1, dash: [4, 3])))
    }
}

/// แผ่นถามก่อนทำเรื่องที่ย้อนไม่ได้ในห้องแชท · คู่กับ src/components/AskSheet.tsx
struct ChatAskSheet: View {
    let title: String
    let note: String
    /// ปุ่มที่ทำจริง (ตัวหนังสือแดง)
    let yes: String
    let no: String
    /// ปุ่มเรียงลงมา ปุ่มถอยเป็นปุ่มหลัก
    var stack = false
    /// ปุ่มที่ทำจริงไม่ใช่เรื่องอันตราย (ไม่แดง)
    var calm = false
    let onYes: () -> Void
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                Text(title).font(.kTitle2).foregroundStyle(Theme.ink).fixedSize(horizontal: false, vertical: true).accessibilityAddTraits(.isHeader)
                Text(note).font(.kBody).foregroundStyle(Theme.muted).fixedSize(horizontal: false, vertical: true)
                Group {
                    if stack {
                        VStack(spacing: 12) { go; back }
                    } else {
                        HStack(spacing: 8) { back; go }
                    }
                }
                .padding(.top, 6)
            }
            .frame(maxWidth: .infinity, alignment: .topLeading)
            .padding(.horizontal, 20).padding(.top, 28).padding(.bottom, 12)
        }
        .scrollBounceBehavior(.basedOnSize)
        .background(Theme.surface)
        .presentationDetents(stack ? [.height(300), .large] : [.height(210), .large])
        .presentationDragIndicator(.visible)
    }

    private var back: some View { button(no, stack ? .white : Theme.ink, stack ? Theme.brand : Theme.fill) { dismiss() } }
    private var go: some View {
        button(yes, calm ? Theme.ink : Theme.bad, Theme.fill) {
            dismiss()
            onYes()
        }
    }

    private func button(_ title: String, _ color: Color, _ back: Color, _ action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title).font(.kBody.weight(.semibold)).foregroundStyle(color)
                .frame(maxWidth: .infinity, minHeight: 50)
                .background(back, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        }
        .buttonStyle(.plain)
    }
}

extension View {
    /// แผ่นถามก่อนยกเลิกข้อความ · path = ที่อยู่ของข้อความในห้อง · เซิร์ฟเวอร์เป็นคนตัดสินเรื่อง 15 นาที
    func unsending(_ actions: ChatActions, path: String, note: String, reload: @escaping @MainActor () async -> Void, fail: @escaping @MainActor (String) -> Void) -> some View {
        modifier(Unsending(actions: actions, path: path, note: note, reload: reload, fail: fail))
    }

    /// แตะข้อความเดิมแล้วเลื่อนไปหา · row = รหัสของแถวที่มีข้อความนั้น (รูปหลายใบอยู่แถวเดียว)
    func jumps(_ actions: ChatActions, _ proxy: ScrollViewProxy, row: @escaping (String) -> String? = { $0 }) -> some View {
        modifier(Jumps(actions: actions, proxy: proxy, row: row))
    }

    /// กรอบเน้นข้อความที่เพิ่งเลื่อนไปถึง
    func hitGlow(_ on: Bool) -> some View {
        overlay { if on { RoundedRectangle(cornerRadius: 20, style: .continuous).stroke(Theme.brand, lineWidth: 2).padding(-4).allowsHitTesting(false) } }
    }

    /// เมนูกดค้างที่ตัวข้อความ
    @ViewBuilder
    func messageMenu(_ menu: MessageMenu?) -> some View {
        if let menu { contextMenu { menu } } else { self }
    }
}

private struct Unsending: ViewModifier {
    @ObservedObject var actions: ChatActions
    let path: String
    let note: String
    let reload: @MainActor () async -> Void
    let fail: @MainActor (String) -> Void
    @State private var done = 0

    func body(content: Content) -> some View {
        content
            .sheet(item: $actions.asking) { q in ChatAskSheet(title: "ยกเลิกข้อความนี้?", note: note, yes: "ยกเลิกข้อความ", no: "เก็บไว้") { run(q.id) } }
            .sensoryFeedback(.success, trigger: done)
    }

    private func run(_ id: String) {
        Task { @MainActor in
            do {
                try await APIClient.shared.delete("\(path)/\(id)")
                done += 1
                if actions.reply?.id == id { actions.reply?.gone = "unsent" }
            } catch { fail(error.localizedDescription) }
            await reload()
        }
    }
}

private struct Jumps: ViewModifier {
    @ObservedObject var actions: ChatActions
    let proxy: ScrollViewProxy
    let row: (String) -> String?
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func body(content: Content) -> some View {
        content.onChange(of: actions.jump) { _, id in
            guard let id else { return }
            actions.jump = nil
            guard let at = row(id) else { return }
            withAnimation(reduceMotion ? nil : .easeOut(duration: 0.3)) { proxy.scrollTo(at, anchor: .center) }
            actions.hit = at
            Task { @MainActor in
                try? await Task.sleep(nanoseconds: 1_400_000_000)
                if actions.hit == at { actions.hit = nil }
            }
        }
    }
}
