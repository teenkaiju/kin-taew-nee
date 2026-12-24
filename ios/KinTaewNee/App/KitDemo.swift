import SwiftUI

struct KitDemo: View {
    let shop: Bool
    @State private var a = "may@example.com"
    @State private var p = "khao1234"
    @State private var c = "4829"
    @State private var w: Set<Int> = [1]
    private let v = ProcessInfo.processInfo.environment["KIT"] ?? "login"
    private var mood: PintoMood? { ["open": .open, "login": .idle, "busy": .busy, "error": .error, "done": .done][v] }

    var body: some View {
        if let mood {
            AuthStage(hero: true, mood: mood, title: shop ? "กินแถวนี้ ร้านค้า" : "กินแถวนี้", sub: shop ? "รับออเดอร์ ตอบแชท ดูยอดขาย" : "ข้าวหลังมอ สั่งก่อน ไปถึงได้เลย") {
                if shop {
                    ChoiceTiles(items: [AuthChoice(id: 1, icon: "list.clipboard", label: "มีร้านแล้ว"), AuthChoice(id: 2, icon: "storefront", label: "เปิดร้านใหม่"), AuthChoice(id: 3, icon: "key", label: "เป็นพนักงาน")], picked: w) { w = [$0] }
                }
                if v == "error" { AuthAlert(text: "เชื่อมต่ออินเทอร์เน็ตไม่ได้ ลองใหม่อีกครั้ง") }
                Button(v == "busy" ? "กำลังเข้าสู่ระบบ" : "เข้าด้วย Google") {}.buttonStyle(AuthButton(busy: v == "busy")).disabled(v == "busy")
                Button("ใช้อีเมล") {}.buttonStyle(AuthButton(kind: .line))
                Button("ดูร้านก่อน") {}.buttonStyle(AuthButton(kind: .text))
            }
        } else {
            AuthStage(steps: AuthSteps(names: ["กรอกอีเมล", "ใส่รหัส", "ตกลงกัน"], now: v == "signup" ? 1 : 2)) {
                if v == "signup" {
                    AuthHead(title: "สมัครสมาชิก", sub: "กรอกอีเมล แล้วเราส่งรหัส 6 หลักไปให้", step: 1) {}
                    AuthField(label: "อีเมล", text: $a)
                    AuthField(label: "ชื่อที่แสดง", text: .constant(""), hint: "เช่น เมย์", note: "ร้านเห็นชื่อนี้", optional: true)
                    AuthField(label: "ตั้งรหัสผ่าน", text: $p, secret: true)
                    PasswordRules(text: p)
                } else {
                    AuthHead(title: "ใส่รหัส 6 หลัก", sub: "ส่งไปที่ may@example.com แล้ว", step: 2) {}
                    CodeBoxes(label: "รหัส 6 หลักจากอีเมล", code: $c)
                    AuthNote(icon: "envelope", text: "ดูในกล่องจดหมายขยะด้วย")
                }
                AuthFoot {
                    Button("ไปต่อ") {}.buttonStyle(AuthButton())
                    Button("มีบัญชีแล้ว? เข้าสู่ระบบ") {}.buttonStyle(AuthButton(kind: .text))
                }
            }
        }
    }
}
