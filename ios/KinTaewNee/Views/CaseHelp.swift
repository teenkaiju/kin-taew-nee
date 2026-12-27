import SwiftUI

// เมนูช่วยเหลือก่อนคุยกับทีมงาน และให้ดาวหลังปิดเคส (คู่กับ CaseHelp.tsx และ CaseHelp.kt)

/// เลือกเรื่อง → วิธีแก้ → แก้ได้แล้ว หรือคุยกับแอดมิน · "เรื่องอื่น" ไปหาแอดมินเลย
struct HelpMenuView: View {
    let topics: [HelpTopic]
    let onAdmin: (String) -> Void
    @EnvironmentObject private var chrome: TabChrome
    @State private var topic: HelpTopic?
    @State private var open: String?
    @State private var solved = false

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            if let t = topic { answers(t) } else { menu }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    @ViewBuilder
    private var menu: some View {
        Text(solved ? "ดีเลย มีเรื่องอื่นอีกไหม" : "อยากให้ช่วยเรื่องอะไร").font(.kHeadline).accessibilityAddTraits(.isHeader)
        VStack(spacing: 0) {
            ForEach(topics) { t in
                if t.id != topics.first?.id { Divider() }
                Button {
                    solved = false
                    if t.answers.isEmpty { onAdmin(t.id) } else {
                        open = t.answers.count == 1 ? t.answers[0].q : nil
                        topic = t
                    }
                } label: {
                    HStack(spacing: 12) {
                        Image(systemName: Self.icon(t.icon)).foregroundStyle(Theme.muted).frame(width: 26)
                        VStack(alignment: .leading, spacing: 1) {
                            Text(t.title).font(.kBody)
                            if t.answers.isEmpty { Text("คุยกับแอดมินเลย").hint() }
                        }
                        Spacer(minLength: 8)
                        Image(systemName: "chevron.right").font(.kCaption).foregroundStyle(Theme.muted)
                    }
                    .foregroundStyle(Theme.ink)
                    .padding(.horizontal, 14).padding(.vertical, 8)
                    .frame(minHeight: 52)
                    .contentShape(Rectangle())
                }
                .buttonStyle(PressDown())
            }
        }
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: 16))
        .overlay(RoundedRectangle(cornerRadius: 16).stroke(Theme.line))
    }

    @ViewBuilder
    private func answers(_ t: HelpTopic) -> some View {
        Button { topic = nil } label: { Label("เรื่องทั้งหมด", systemImage: "chevron.left").font(.kSubheadline).foregroundStyle(Theme.muted).frame(minHeight: 44) }
            .buttonStyle(PressDown())
        Text(t.title).font(.kHeadline).accessibilityAddTraits(.isHeader)
        VStack(spacing: 0) {
            ForEach(t.answers) { a in
                if a.id != t.answers.first?.id { Divider() }
                Button { open = open == a.id ? nil : a.id } label: {
                    HStack {
                        Text(a.q).font(.kBody.weight(.semibold)).multilineTextAlignment(.leading)
                        Spacer(minLength: 8)
                        Image(systemName: open == a.id ? "chevron.down" : "chevron.right").font(.kCaption).foregroundStyle(Theme.muted)
                    }
                    .foregroundStyle(Theme.ink)
                    .padding(.horizontal, 14).padding(.vertical, 8)
                    .frame(minHeight: 52)
                    .contentShape(Rectangle())
                }
                .buttonStyle(PressDown())
                if open == a.id {
                    VStack(alignment: .leading, spacing: 8) {
                        ForEach(Array(a.steps.enumerated()), id: \.offset) { i, s in
                            HStack(alignment: .firstTextBaseline, spacing: 8) {
                                Text("\(i + 1).").foregroundStyle(Theme.muted)
                                Text(s).fixedSize(horizontal: false, vertical: true)
                            }
                            .font(.kBody)
                        }
                        if let url = a.url {
                            // ลิงก์ในคำตอบมีแค่หน้าออเดอร์กับหน้าบัญชี ซึ่งเป็นแท็บ
                            Button(a.go ?? "เปิดหน้านี้") { chrome.select?(url.hasPrefix("/account") ? 4 : 2) }
                                .font(.kBody.weight(.semibold)).foregroundStyle(Theme.brand).frame(minHeight: 44)
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.horizontal, 14).padding(.bottom, 8)
                }
            }
        }
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: 16))
        .overlay(RoundedRectangle(cornerRadius: 16).stroke(Theme.line))
        HStack(spacing: 8) {
            Button("แก้ได้แล้ว") {
                topic = nil
                solved = true
            }
            .buttonStyle(PillButton(kind: .line, height: 48))
            Button("คุยกับแอดมิน") { onAdmin(t.id) }.buttonStyle(PillButton(kind: .brand, height: 48))
        }
    }

    private static func icon(_ s: String) -> String {
        switch s {
        case "money": "banknote"
        case "orders": "list.bullet.rectangle"
        case "menu": "fork.knife"
        case "clock": "clock"
        case "bell": "bell"
        case "account": "person"
        default: "bubble.left"
        }
    }
}

/// เคสปิดแล้ว: บอกว่าแชทลบเองเมื่อไร และลบฝั่งตัวเองได้เลย
struct ClosedChatRow: View {
    let deletesAt: Int?
    var busy = false
    let clear: () -> Void
    @State private var asking = false

    var body: some View {
        if let deletesAt {
            HStack(spacing: 12) {
                Text("เคสนี้ปิดแล้ว · แชทลบเองใน \(max(1, Int(ceil((Double(deletesAt) - Date().timeIntervalSince1970) / 3600)))) ชม.").hint()
                Spacer(minLength: 0)
                Button("ลบแชท", role: .destructive) { asking = true }.font(.kSubheadline).frame(minHeight: 44).disabled(busy)
            }
            .confirmationDialog("ลบแชทนี้?", isPresented: $asking, titleVisibility: .visible) {
                Button("ลบแชท", role: .destructive, action: clear)
                Button("ยกเลิก", role: .cancel) {}
            } message: { Text("ข้อความหายจากเครื่องของคุณทันที") }
        }
    }
}

/// ให้ดาว 1–5 หลังปิดเคส (ภายใน 7 วัน ครั้งเดียวต่อเคส)
struct RateCaseCard: View {
    let info: TeamCase
    let send: (Int, String) -> Void
    var busy = false
    @State private var stars = 0
    @State private var note = ""

    var body: some View {
        if let done = info.stars {
            VStack(spacing: 4) {
                Text(String(repeating: "★", count: done) + String(repeating: "☆", count: 5 - done)).font(.title2).foregroundStyle(Color(hex: 0xF59E0B)).accessibilityHidden(true)
                Text("ให้ \(done) ดาวแล้ว ขอบคุณนะ").hint()
            }
            .frame(maxWidth: .infinity).card()
        } else if info.canRate {
            VStack(spacing: 10) {
                Text("เคส #\(info.no) ปิดแล้ว").hint()
                Text("แอดมินช่วยได้ดีแค่ไหน").font(.kHeadline)
                HStack(spacing: 4) {
                    ForEach(1...5, id: \.self) { i in
                        Button { stars = i } label: {
                            Image(systemName: "star.fill").font(.system(size: 28)).frame(width: 48, height: 48)
                                .foregroundStyle(i <= stars ? Color(hex: 0xF59E0B) : Theme.muted.opacity(0.5))
                        }
                        .buttonStyle(PressDown())
                        .accessibilityLabel("\(i) ดาว")
                        .accessibilityAddTraits(i == stars ? .isSelected : [])
                    }
                }
                if stars > 0 {
                    TextField("บอกเพิ่มได้ ไม่บังคับ", text: $note, axis: .vertical).font(.kBody).lineLimit(1...4)
                        .padding(14).background(Theme.fill, in: RoundedRectangle(cornerRadius: 14)).accessibilityLabel("ความเห็นถึงทีมงาน")
                    Button("ส่งคะแนน") { send(stars, String(note.prefix(300))) }.buttonStyle(PillButton(kind: .brand, height: 48)).disabled(busy)
                }
            }
            .frame(maxWidth: .infinity).card()
        }
    }
}

private extension View {
    func hint() -> some View { font(.kFootnote).foregroundStyle(Theme.muted) }
}
