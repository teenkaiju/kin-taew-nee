import XCTest

/// บัญชีที่ยังไม่มีร้าน: กดเลือกในหน้าเข้าสู่ระบบ แล้วเข้าไปเจอหน้านั้นเลย ไม่ต้องเลือกซ้ำ
/// รันจาก ios-shop/ci-phone.sh หลังเอา shop5 ออกจากร้านแล้ว · แบบใหม่ตาม docs/design/login
final class EntryTests: XCTestCase {
    private let app = XCUIApplication()
    private let shots = ProcessInfo.processInfo.environment["SHOTS"]

    override func setUpWithError() throws {
        try XCTSkipUnless(UIDevice.current.userInterfaceIdiom == .phone, "ทดสอบเฉพาะ iPhone")
        continueAfterFailure = false
    }

    func testPickStaffThenSignIn() { pick("เป็นพนักงาน", hint: "เตรียมรหัสเชิญ", opens: "ใส่รหัสเชิญ", "join") }

    func testPickNewShopThenSignIn() { pick("เปิดร้านใหม่", hint: "กรอก 3 ขั้น", opens: "มีโค้ดเปิดร้านไหม", "register") }

    private func pick(_ choice: String, hint: String, opens title: String, _ name: String) {
        // เข้าเป็น shop5 แล้วออกจากระบบ ให้เหลือหน้าเข้าสู่ระบบจริง (token ของเทสต์ก่อนหน้าค้างใน Keychain)
        app.launchArguments = ["-ktn.apiBase", "http://localhost:8787/api", "-ktn.demoEmail", "shop5", "-ktn.demoPassword", "1234"]
        app.launch()
        // หลังบ้านในเครื่องเพิ่งถูกแก้ข้อมูล คำขอแรกอาจไม่ผ่าน: เปิดใหม่อีกครั้งหนึ่ง
        if !text("เริ่มแบบไหนดี").waitForExistence(timeout: 30) { app.terminate(); app.launch() }
        XCTAssertTrue(text("เริ่มแบบไหนดี").waitForExistence(timeout: 60), "ไม่เลือกอะไรไว้ต้องเจอหน้าเลือก · บนจอ: " + screen())
        tap(app.buttons["ออกจากระบบ"].firstMatch, "ออกจากระบบ")
        XCTAssertTrue(text("เข้าแล้วไปหน้าออเดอร์ทันที").waitForExistence(timeout: 30), "ไม่กลับมาหน้าเข้าสู่ระบบ · บนจอ: " + screen())

        let card = app.buttons[choice].firstMatch
        tap(card, choice)
        XCTAssertTrue(text(hint).waitForExistence(timeout: 10), "กดการ์ดแล้วไม่ขึ้นว่าเลือก · บนจอ: " + screen())
        XCTAssertTrue(card.isSelected, "การ์ดที่เลือกต้องบอก VoiceOver ว่าเลือกอยู่")
        shot("50-entry-\(name)")

        tap(app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", "บัญชีทดลอง")).firstMatch, "บัญชีทดลอง")
        let email = app.textFields.firstMatch
        tap(email, "ช่องอีเมล")
        email.typeText("shop5")
        tap(app.secureTextFields.firstMatch, "ช่องรหัสผ่าน")
        app.secureTextFields.firstMatch.typeText("1234\n") // ขึ้นบรรทัดใหม่ = ปิดแป้นพิมพ์
        tap(app.buttons["เข้าแบบทดลอง"], "เข้าแบบทดลอง")

        XCTAssertTrue(text(title).waitForExistence(timeout: 40), "เข้าแล้วไม่ไปหน้า \(title) · บนจอ: " + screen())
        // iOS ชวนบันทึกรหัสผ่านเมื่อแอปถูกเซ็น บังหน้าจออยู่จนกว่าจะปิด
        let hosts = [app, XCUIApplication(bundleIdentifier: "com.apple.springboard")]
        let back = app.buttons["กลับ"].firstMatch
        var clear = 0
        for _ in 0 ..< 20 where clear < 3 {
            if let no = hosts.map({ $0.buttons["Not Now"].firstMatch }).first(where: \.exists) { no.tap(); clear = 0 } else { clear = back.exists && back.isHittable ? clear + 1 : 0 }
            sleep(1)
        }
        shot("51-entry-\(name)-done")
        // กดกลับได้ และไม่เด้งเข้าไปซ้ำ
        tap(app.buttons["กลับ"].firstMatch, "ปุ่มกลับ")
        XCTAssertTrue(text("เริ่มแบบไหนดี").waitForExistence(timeout: 10), "กดกลับแล้วไม่เจอหน้าเลือก · บนจอ: " + screen())
        sleep(1)
        XCTAssertFalse(text(title).exists, "กดกลับแล้วเด้งเข้าไปหน้าเดิม")
    }

    /// สมัครร้าน 3 ขั้น: ค่าที่กรอกยังอยู่ตอนถอยขั้น · และหน้าอื่นที่ต้องดูด้วยตา
    func testRegisterSteps() {
        gate("register")
        XCTAssertTrue(text("มีโค้ดเปิดร้านไหม").waitForExistence(timeout: 20), "ไม่เห็นหน้าใส่โค้ด · บนจอ: " + screen())
        shot("52-register-0-code")
        tap(app.buttons["ไม่มีโค้ด เริ่มกรอกเลย"], "ข้ามโค้ด")
        type("ชื่อร้าน", "Pa Daeng")
        shot("52-register-1")
        tap(app.buttons["ต่อไป: รับเงิน"], "ต่อไป")
        type("ชื่อบัญชี", "Daeng")
        type("พร้อมเพย์", "0812345678")
        shot("52-register-2-keys")
        XCTAssertTrue(text("Daeng").exists, "ตัวอย่างชื่อบัญชีไม่เปลี่ยนตามที่พิมพ์")
        shot("52-register-2")
        tap(app.buttons["ต่อไป: ตำแหน่งร้าน"], "ต่อไป")
        XCTAssertTrue(text("ยังไม่ได้ปักหมุด").waitForExistence(timeout: 15), "ไม่ถึงขั้นแผนที่ · บนจอ: " + screen())
        shot("52-register-3")
        // ปักหมุดเต็มจอ: ยังไม่เลื่อนกดใช้ไม่ได้ · ค้นหาแล้วหมุดไปตรงนั้น
        tap(app.buttons["ปักหมุดร้านบนแผนที่"], "ปักหมุดร้านบนแผนที่")
        XCTAssertTrue(text("เลื่อนแผนที่ให้หมุดตรงหน้าร้าน").waitForExistence(timeout: 15), "ไม่เห็นหน้าปักหมุด · บนจอ: " + screen())
        XCTAssertFalse(app.buttons["ใช้ตำแหน่งนี้"].isEnabled, "ยังไม่ได้เลื่อนต้องใช้ไม่ได้")
        sleep(3)
        shot("52-register-4-map")
        app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.45)).press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.3, dy: 0.35)))
        sleep(4)
        shot("52-register-5-moved")
        XCTAssertTrue(app.buttons["ใช้ตำแหน่งนี้"].isEnabled, "เลื่อนแล้วต้องใช้ได้")
        tap(app.buttons["ใช้ตำแหน่งนี้"], "ใช้ตำแหน่งนี้")
        XCTAssertTrue(app.buttons["แก้ตำแหน่งบนแผนที่"].waitForExistence(timeout: 10), "ใช้แล้วต้องกลับมาเห็นแผนที่ย่อ · บนจอ: " + screen())
        sleep(2)
        shot("52-register-6-set")
        tap(app.buttons["กลับ"].firstMatch, "กลับ")
        tap(app.buttons["กลับ"].firstMatch, "กลับ")
        XCTAssertEqual(app.textFields["ชื่อร้าน"].value as? String, "Pa Daeng", "ถอยขั้นแล้วค่าที่กรอกหาย")
        for g in ["terms", "profile", "choose", "join", "email", "done"] {
            gate(g)
            sleep(2)
            shot("53-\(g)")
        }
    }

    private func gate(_ g: String) {
        app.terminate()
        app.launchArguments = ["-ktn.apiBase", "http://localhost:8787/api", "-ktn.gate", g]
        app.launch()
    }

    private func type(_ field: String, _ value: String) {
        let f = app.textFields[field].firstMatch
        tap(f, field)
        f.typeText(value)
    }

    private func text(_ part: String) -> XCUIElement {
        app.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", part)).firstMatch
    }

    private func tap(_ e: XCUIElement, _ what: String) {
        XCTAssertTrue(e.waitForExistence(timeout: 20), "ไม่เห็น \(what) · บนจอ: " + screen())
        for _ in 0 ..< 6 where !e.isHittable || underKeyboard(e) { app.swipeUp(velocity: .slow); usleep(500_000) }
        e.tap()
        usleep(700_000)
    }

    /// isHittable ไม่รู้จักแป้นพิมพ์: ปุ่มที่ถูกบังอยู่แตะแล้วโดนแป้นแทน
    private func underKeyboard(_ e: XCUIElement) -> Bool {
        let k = app.keyboards.firstMatch
        return k.exists && k.frame.height > 0 && e.frame.midY > k.frame.minY
    }

    private func shot(_ name: String) {
        sleep(1)
        let s = XCUIScreen.main.screenshot()
        if let shots { try? s.pngRepresentation.write(to: URL(fileURLWithPath: shots).appendingPathComponent(name + ".png")) }
        let a = XCTAttachment(screenshot: s)
        a.name = name
        a.lifetime = .keepAlways
        add(a)
    }

    private func screen() -> String {
        func texts(_ s: XCUIElementSnapshot) -> [String] { (s.elementType == .staticText || s.elementType == .button ? [s.label] : []) + s.children.flatMap(texts) }
        return ((try? app.snapshot()).map(texts) ?? []).prefix(60).joined(separator: " | ")
    }
}
