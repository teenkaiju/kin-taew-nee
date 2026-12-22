import XCTest

/// เปิดหน้าหลักทุกหน้าของแอปลูกค้า ถ่ายภาพ และเช็กว่าจัดหน้าถูกแบบ (รันใน GitHub Actions กับหลังบ้านในเครื่อง)
/// iPad: แนวตั้งและแนวนอน ต้องได้แถบซ้ายกับหน้าสองช่อง · iPhone: ต้องยังเป็นแถบล่างแบบเดิม
/// ภาพลงที่ TEST_RUNNER_SHOTS (ไม่ตั้ง = แนบใน xcresult อย่างเดียว)
final class TabletTests: XCTestCase {
    private let app = XCUIApplication()
    private let shots = ProcessInfo.processInfo.environment["SHOTS"]
    private var pad: Bool { UIDevice.current.userInterfaceIdiom == .pad }

    override func setUp() { continueAfterFailure = true }
    override func tearDown() { XCUIDevice.shared.orientation = .portrait }

    private func launch(login: Bool = true, _ extra: [String] = []) {
        app.terminate()
        app.launchArguments = ["-ktn.origin", "http://localhost:8787", "-ktn.welcome", "YES"] + (login ? ["-ktn.demoEmail", "1234", "-ktn.demoPassword", "1234"] : []) + extra
        app.launch()
        XCTAssertTrue(app.staticTexts["ร้านทั้งหมด"].waitForExistence(timeout: 30), "หน้าแรกไม่ขึ้น")
        sleep(3)
    }

    private func shot(_ name: String) {
        let s = XCUIScreen.main.screenshot()
        if let shots { try? s.pngRepresentation.write(to: URL(fileURLWithPath: shots).appendingPathComponent(name + ".png")) }
        let a = XCTAttachment(screenshot: s)
        a.name = name
        a.lifetime = .keepAlways
        add(a)
    }

    /// iPad ถ่ายทั้งสองแนว · iPhone แนวตั้งอย่างเดียว
    private func both(_ name: String) {
        XCTAssertEqual(app.state, .runningForeground, "แอปปิดเองที่ \(name)")
        guard pad else { return shot(name) }
        shot(name + "-p")
        turn(.landscapeLeft)
        shot(name + "-l")
        turn(.portrait)
    }

    private func turn(_ o: UIDeviceOrientation) {
        XCUIDevice.shared.orientation = o
        sleep(2)
    }

    private func tab(_ title: String) {
        let b = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", title)).firstMatch
        XCTAssertTrue(b.waitForExistence(timeout: 5), "ไม่เจอแท็บ \(title)")
        b.tap()
        sleep(3)
    }

    private func tapText(_ part: String, _ note: String = "") {
        let e = app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", part)).allElementsBoundByIndex.last { $0.isHittable }
        guard let e else { return XCTFail("ไม่เจอ \(part) \(note)") }
        e.tap()
        sleep(3)
    }

    func testPages() {
        launch()
        if pad { XCTAssertFalse(app.tabBars.firstMatch.exists && app.tabBars.firstMatch.isHittable, "iPad ยังมีแถบแท็บแบบมือถือ") } else { XCTAssertTrue(app.tabBars.firstMatch.isHittable, "iPhone ไม่มีแถบล่าง") }
        both("01-home")
        tab("จับฉลาก")
        both("02-spin")
        tab("ออเดอร์")
        both("03-orders")
        tab("แชท")
        both("04-chats")
        tapText("ข้าวมันไก่ป้าแดง", "ในรายการแชท")
        both("05-chatroom")
        if !pad { app.buttons["ปิด"].firstMatch.tap(); sleep(1) }
        tab("บัญชี")
        both("06-account")
        for (i, p) in ["ร้านและเมนูโปรด", "ที่อยู่ที่บันทึกไว้", "ข้อมูลการกิน", "ประวัติการจ่าย", "ตั้งค่า"].enumerated() {
            guard pad else { break }
            tapText(p)
            both("0\(7 + i)-account")
        }
    }

    /// หน้าแรก → ร้าน → ใส่ตะกร้า → หน้าจ่าย
    func testOrdering() {
        launch()
        // ร้านในรายการ (ไม่ใช่การ์ดยอดนิยมที่เลื่อนข้าง): การ์ดที่อยู่ล่างสุด
        func card() -> XCUIElement? {
            app.buttons.matching(NSPredicate(format: "label CONTAINS %@", "กะเพราตามสั่ง")).allElementsBoundByIndex.filter { $0.exists && $0.frame.minX >= 0 }.max { $0.frame.minY < $1.frame.minY }
        }
        for _ in 0 ..< 6 {
            if let c = card(), c.frame.maxY < app.frame.height - 90 { break }
            app.swipeUp()
        }
        guard let shop = card() else { return XCTFail("ไม่เจอร้านในรายการ") }
        shop.coordinate(withNormalizedOffset: CGVector(dx: 0.4, dy: 0.3)).tap()
        let add = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@ AND enabled == true", "เพิ่ม "))
        XCTAssertTrue(add.firstMatch.waitForExistence(timeout: 10), "หน้าร้านไม่ขึ้น")
        sleep(2)
        both("20-shop")
        for i in 0 ..< min(3, add.count) where add.element(boundBy: i).isHittable {
            add.element(boundBy: i).tap()
            sleep(1)
            if app.buttons["ปิด"].firstMatch.exists { app.buttons["ปิด"].firstMatch.tap(); sleep(1) }
        }
        both("21-shop-cart")
        let pay = app.buttons.matching(NSPredicate(format: "label CONTAINS %@", pad ? "ไปจ่ายเงิน" : "ดูตะกร้า")).firstMatch
        XCTAssertTrue(pay.waitForExistence(timeout: 5), "ไม่เจอปุ่มไปหน้าจ่าย")
        pay.tap()
        sleep(4)
        both("22-checkout")
        let send = app.buttons["ร้านส่ง"].firstMatch
        if send.exists { send.tap(); sleep(4); both("23-checkout-delivery") }
    }

    /// หน้าต่างแคบ (แบ่งครึ่งจอ) ต้องได้หน้าแบบมือถือ
    func testNarrowWindow() throws {
        try XCTSkipUnless(pad, "ทดสอบเฉพาะ iPad")
        launch(login: true, ["-ktn.window", "507"])
        shot("30-narrow-home")
        tab("ออเดอร์")
        shot("31-narrow-orders")
    }

    func testSignedOut() {
        launch(login: false)
        both("40-signedout-home")
        tab("บัญชี")
        both("41-signedout-account")
        tapText("เข้าสู่ระบบ")
        both("42-login")
    }
}
