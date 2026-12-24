import XCTest

/// บัญชีที่ยังไม่มีร้าน: กดเลือกในหน้าเข้าสู่ระบบ แล้วเข้าไปเจอหน้านั้นเลย ไม่ต้องเลือกซ้ำ
/// รันจาก ios-shop/ci-phone.sh หลังเอา shop5 ออกจากร้านแล้ว · คู่กับ entry() ใน android-shop-native/ci-phone-flow.py
final class EntryTests: XCTestCase {
    private let app = XCUIApplication()
    private let shots = ProcessInfo.processInfo.environment["SHOTS"]

    override func setUpWithError() throws {
        try XCTSkipUnless(UIDevice.current.userInterfaceIdiom == .phone, "ทดสอบเฉพาะ iPhone")
        continueAfterFailure = false
    }

    func testPickStaffThenSignIn() { pick("เป็นพนักงานร้าน", opens: "เข้าร่วมร้าน", "join") }

    func testPickNewShopThenSignIn() { pick("ยังไม่มีร้าน", opens: "สมัครเปิดร้าน", "register") }

    private func pick(_ choice: String, opens title: String, _ name: String) {
        // เข้าเป็น shop5 แล้วออกจากระบบ ให้เหลือหน้าเข้าสู่ระบบจริง (token ของเทสต์ก่อนหน้าค้างใน Keychain)
        app.launchArguments = ["-ktn.apiBase", "http://localhost:8787/api", "-ktn.demoEmail", "shop5", "-ktn.demoPassword", "1234"]
        app.launch()
        XCTAssertTrue(text("เริ่มใช้แบบไหน").waitForExistence(timeout: 60), "ไม่เลือกอะไรไว้ต้องเจอหน้าเลือก · บนจอ: " + screen())
        tap(app.buttons["ออกจากระบบ"].firstMatch, "ออกจากระบบ")
        let confirm = app.buttons.matching(NSPredicate(format: "label == %@", "ออกจากระบบ"))
        let end = Date().addingTimeInterval(10)
        while confirm.count < 2, Date() < end { usleep(300_000) }
        usleep(700_000)
        // ปุ่มในหน้าถูกกล่องยืนยันบังอยู่ เหลือปุ่มในกล่องที่กดได้
        guard let yes = confirm.allElementsBoundByIndex.first(where: { $0.isHittable }) else { return XCTFail("ไม่มีปุ่มยืนยันให้กด · บนจอ: " + screen()) }
        yes.tap()
        XCTAssertTrue(text("เลือกก่อนก็ได้").waitForExistence(timeout: 30), "ไม่กลับมาหน้าเข้าสู่ระบบ · บนจอ: " + screen())

        let card = app.buttons.matching(NSPredicate(format: "label CONTAINS %@", choice)).firstMatch
        tap(card, choice)
        XCTAssertTrue(text("เลือกแล้ว เข้าสู่ระบบด้านบน").waitForExistence(timeout: 10), "กดการ์ดแล้วไม่ขึ้นว่าเลือก · บนจอ: " + screen())
        XCTAssertTrue(card.isSelected, "การ์ดที่เลือกต้องบอก VoiceOver ว่าเลือกอยู่")
        shot("50-entry-\(name)")

        let email = app.textFields.firstMatch
        for _ in 0 ..< 6 where !email.isHittable { app.swipeDown(velocity: .slow) }
        tap(email, "ช่องอีเมล")
        email.typeText("shop5")
        tap(app.secureTextFields.firstMatch, "ช่องรหัสผ่าน")
        app.secureTextFields.firstMatch.typeText("1234\n") // ขึ้นบรรทัดใหม่ = ปิดแป้นพิมพ์
        tap(app.buttons["เข้าแบบทดลอง"], "เข้าแบบทดลอง")

        XCTAssertTrue(app.navigationBars[title].waitForExistence(timeout: 40), "เข้าแล้วไม่ไปหน้า \(title) · บนจอ: " + screen())
        shot("51-entry-\(name)-done")
        // กดกลับได้ และไม่เด้งเข้าไปซ้ำ
        app.navigationBars[title].buttons.firstMatch.tap()
        XCTAssertTrue(text("เริ่มใช้แบบไหน").waitForExistence(timeout: 10), "กดกลับแล้วไม่เจอหน้าเลือก · บนจอ: " + screen())
        sleep(1)
        XCTAssertFalse(app.navigationBars[title].exists, "กดกลับแล้วเด้งเข้าไปหน้าเดิม")
    }

    private func text(_ part: String) -> XCUIElement {
        app.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", part)).firstMatch
    }

    private func tap(_ e: XCUIElement, _ what: String) {
        XCTAssertTrue(e.waitForExistence(timeout: 20), "ไม่เห็น \(what) · บนจอ: " + screen())
        for _ in 0 ..< 6 where !e.isHittable { app.swipeUp(velocity: .slow) }
        e.tap()
        usleep(700_000)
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
