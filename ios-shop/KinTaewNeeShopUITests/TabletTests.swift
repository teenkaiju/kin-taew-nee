import XCTest

/// เปิดทุกหน้าบน iPad ทั้งแนวตั้งและแนวนอน ถ่ายภาพ และเช็กว่าหมุนจอแล้วยังอยู่หน้าเดิม (รันใน GitHub Actions · ข้ามเองบน iPhone)
/// ภาพลงที่ TEST_RUNNER_SHOTS (ไม่ตั้ง = แนบใน xcresult อย่างเดียว)
final class TabletTests: XCTestCase {
    private let app = XCUIApplication()
    private let shots = ProcessInfo.processInfo.environment["SHOTS"]

    override func setUpWithError() throws {
        try XCTSkipUnless(UIDevice.current.userInterfaceIdiom == .pad, "ทดสอบเฉพาะ iPad")
        continueAfterFailure = true
    }

    override func tearDown() { XCUIDevice.shared.orientation = .portrait }

    private func open(_ page: String, as user: String = "shop1") {
        app.terminate()
        app.launchArguments = ["-ktn.apiBase", "http://localhost:8787/api", "-ktn.open", page, "-ktn.demoEmail", user, "-ktn.demoPassword", "1234"]
        app.launch()
    }

    private func shot(_ name: String) {
        let s = XCUIScreen.main.screenshot()
        if let shots { try? s.pngRepresentation.write(to: URL(fileURLWithPath: shots).appendingPathComponent(name + ".png")) }
        let a = XCTAttachment(screenshot: s)
        a.name = name
        a.lifetime = .keepAlways
        add(a)
    }

    private func turn(_ o: UIDeviceOrientation) {
        XCUIDevice.shared.orientation = o
        sleep(2)
    }

    private func both(_ name: String, _ page: String, as user: String = "shop1", rail: Bool = true) {
        turn(.portrait)
        open(page, as: user)
        sleep(6)
        XCTAssertEqual(app.state, .runningForeground, "แอปปิดเองที่หน้า \(page)")
        if rail { XCTAssertFalse(app.tabBars.firstMatch.isHittable, "ยังมีแถบล่างแบบมือถือที่หน้า \(page)") }
        shot("\(name)-p")
        turn(.landscapeLeft)
        XCTAssertEqual(app.state, .runningForeground, "แอปปิดเองตอนหมุนจอที่หน้า \(page)")
        shot("\(name)-l")
    }

    func testOwnerPages() {
        both("01-orders", "orders")
        both("02-chat", "chat")
        both("03-chatroom", "?chat=ci-o2")
        both("04-menu", "menu")
        both("05-more", "more")
        for (i, p) in ["notifications", "refunds", "problems", "reviews", "promos", "discounts", "report", "payback", "tokens", "staff", "settings", "holidays", "tables", "support"].enumerated() {
            both(String(format: "%02d-%@", i + 6, p), p)
        }
    }

    func testStaffPages() {
        both("50-front-orders", "orders", as: "shop4")
        both("51-front-menu", "menu", as: "shop4")
        both("60-courier", "orders", as: "shop5")
    }

    /// หน้าต่างแคบ (แบ่งครึ่งจอ) ต้องได้หน้าแบบมือถือ
    func testNarrowWindow() {
        turn(.portrait)
        app.terminate()
        app.launchArguments = ["-ktn.apiBase", "http://localhost:8787/api", "-ktn.open", "orders", "-ktn.demoEmail", "shop1", "-ktn.demoPassword", "1234", "-ktn.window", "507"]
        app.launch()
        sleep(6)
        XCTAssertTrue(app.buttons["เพิ่มเติม"].firstMatch.exists)
        shot("70-narrow")
    }

    /// แตะแชทในรายการซ้ายแล้วเปิดช่องขวา รายการยังอยู่ · หมุนจอแล้วยังอยู่ห้องเดิมและข้อความที่พิมพ์ค้างไม่หาย
    func testChatSplit() {
        turn(.landscapeLeft)
        open("chat")
        let row = app.buttons.matching(NSPredicate(format: "label CONTAINS %@", "A102")).firstMatch
        guard row.waitForExistence(timeout: 15) else {
            shot("80-chat-missing")
            return XCTFail("ไม่เห็นรายการแชท · บนจอ: " + app.staticTexts.allElementsBoundByIndex.prefix(40).map { $0.exists ? $0.label : "" }.joined(separator: " | "))
        }
        row.tap()
        let field = app.descendants(matching: .any).matching(NSPredicate(format: "placeholderValue == %@", "พิมพ์ข้อความถึงลูกค้า")).firstMatch
        XCTAssertTrue(field.waitForExistence(timeout: 10), "ห้องแชทไม่เปิดในช่องขวา")
        XCTAssertTrue(row.exists, "รายการแชทหายไป")
        field.tap()
        field.typeText("draft")
        shot("80-chat-typing-l")
        turn(.portrait)
        // พอมีข้อความแล้วช่องพิมพ์ไม่บอก placeholder จึงหาด้วยข้อความที่พิมพ์
        let typed = app.descendants(matching: .any).matching(NSPredicate(format: "value == %@", "draft")).firstMatch
        XCTAssertTrue(typed.waitForExistence(timeout: 8), "ข้อความที่พิมพ์ค้างหายตอนหมุนจอ")
        shot("81-chat-typing-p")
    }
}
