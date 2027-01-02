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

    private func open(_ page: String, as user: String = "shop1", _ extra: [String] = []) {
        app.terminate()
        app.launchArguments = ["-ktn.apiBase", "http://localhost:8787/api", "-ktn.open", page, "-ktn.demoEmail", user, "-ktn.demoPassword", "1234"] + extra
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

    private func button(_ part: String) -> XCUIElement { app.buttons.matching(NSPredicate(format: "label CONTAINS %@", part)).firstMatch }
    private func text(_ part: String) -> XCUIElement { app.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", part)).firstMatch }

    /// ต้องเห็นบนจอ ไม่งั้นบอกว่าบนจอมีอะไร
    private func see(_ e: XCUIElement, _ what: String, file: StaticString = #filePath, line: UInt = #line) {
        guard !e.waitForExistence(timeout: 40) else { return } // เปิดแอปครั้งแรกหลังบูตเครื่องจำลองช้ากว่า 12 วิ
        func texts(_ s: XCUIElementSnapshot) -> [String] { (s.elementType == .staticText || s.elementType == .button ? [s.label] : []) + s.children.flatMap(texts) }
        XCTFail("ไม่เห็น \(what) · บนจอ: " + (((try? app.snapshot()).map(texts) ?? []).prefix(60).joined(separator: " | ")), file: file, line: line)
    }

    private func both(_ name: String, _ page: String, as user: String = "shop1", _ extra: [String] = []) {
        turn(.portrait)
        open(page, as: user, extra)
        sleep(6)
        XCTAssertEqual(app.state, .runningForeground, "แอปปิดเองที่หน้า \(page)")
        XCTAssertFalse(app.tabBars.firstMatch.isHittable, "ยังมีแถบล่างแบบมือถือที่หน้า \(page)")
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
        for (i, p) in ["notifications", "refunds", "problems", "reviews", "promos", "discounts", "report", "payback", "tokens", "staff", "settings", "holidays", "tables", "support", "blocked", "delete", "front"].enumerated() {
            both(String(format: "%02d-%@", i + 6, p), p)
        }
    }

    /// หน้าก่อนเข้าร้าน (แบบ docs/design/login) เปิดค้างไว้ถ่ายทั้งสองแนว
    func testEntryPages() {
        for g in ["login", "email", "terms", "profile", "choose", "register", "join", "done"] {
            turn(.portrait)
            app.terminate()
            app.launchArguments = ["-ktn.apiBase", "http://localhost:8787/api", "-ktn.gate", g]
            app.launch()
            sleep(6)
            shot("70-entry-\(g)-p")
            turn(.landscapeLeft)
            XCTAssertEqual(app.state, .runningForeground, "แอปปิดเองที่หน้า \(g)")
            shot("70-entry-\(g)-l")
        }
    }

    func testStaffPages() {
        both("50-front-orders", "orders", as: "shop4")
        both("51-front-menu", "menu", as: "shop4")
        both("52-front-account", "more", as: "shop4")
        both("60-courier", "orders", as: "shop5")
        both("61-courier-account", "more", as: "shop5")
    }

    /// สิทธิ์พนักงาน: หน้าร้านไม่เห็นเมนูแก้ราคาและเรื่องเงิน · พนักงานส่งเห็นงานส่ง แชทของงานตัวเอง และบัญชี
    func testRoles() {
        turn(.landscapeLeft)
        open("orders", as: "shop4")
        see(app.buttons["ของหมด"], "แท็บของหมดของหน้าร้าน")
        XCTAssertFalse(app.buttons["เพิ่มเติม"].exists, "หน้าร้านไม่ควรเห็นแท็บเพิ่มเติม")
        XCTAssertFalse(app.buttons["เมนู"].exists, "หน้าร้านไม่ควรเห็นหน้าแก้เมนู")
        open("orders", as: "shop5")
        see(button("ส่งถึงแล้ว"), "ปุ่มส่งถึงแล้ว")
        see(button("ออกจากร้านแล้ว"), "ข้อความด่วนของพนักงานส่ง")
        see(button("แชท"), "แท็บแชทของคนส่ง")
        XCTAssertFalse(button("ขายหน้าร้าน").exists)
    }

    /// ออเดอร์ใหม่ขึ้นเต็มจอ กดดูทีหลังแล้วกลับบอร์ด · ตรวจสลิปจากบอร์ดแล้วกลับ
    func testNewOrderAndSlip() {
        both("20-new", "orders", ["-ktn.newOrder", "YES"])
        see(text("ออเดอร์ใหม่ "), "หน้าออเดอร์ใหม่เต็มจอ")
        see(text("แล้วหรือยัง"), "เตือนเช็กเงินเข้าก่อนรับ")
        button("หยุดเสียง").tap()
        see(text("กำลังทำ"), "บอร์ดหลังกดดูทีหลัง")
        XCTAssertFalse(button("หยุดเสียง").exists, "หน้าออเดอร์ใหม่ยังค้างอยู่")
        both("21-slip", "slip=ci-t3")
        see(text("ตรวจสลิป #A113"), "หน้าตรวจสลิป")
        app.buttons["กลับ"].tap()
        see(text("พร้อมแล้ว"), "บอร์ดหลังปิดหน้าสลิป")
    }

    /// รับออเดอร์ที่จ่ายครบจากบอร์ด แล้วใบนั้นย้ายไปช่องกำลังทำ
    func testAcceptOnBoard() {
        turn(.landscapeLeft)
        open("orders")
        let accept = app.buttons["รับออเดอร์"].firstMatch
        see(accept, "ปุ่มรับออเดอร์")
        // จอเพิ่งหมุนและบอร์ดเพิ่งเรียงใบ: แตะทันทีบนเครื่องจำลองที่ช้าจะไม่โดนปุ่ม
        sleep(3)
        let before = app.buttons.matching(identifier: "รับออเดอร์").count
        accept.tap()
        sleep(4)
        XCTAssertEqual(app.buttons.matching(identifier: "รับออเดอร์").count, before - 1, "กดรับแล้วใบยังอยู่ช่องใหม่")
        shot("22-accepted")
    }

    func testOffline() {
        both("30-offline", "orders", ["-ktn.offline", "YES"])
        see(text("เน็ตหลุดตั้งแต่"), "แถบเน็ตหลุด")
    }

    /// แก้ราคาในช่องขวาแล้วบันทึก รายการกลางต้องเปลี่ยนตาม
    func testMenuEdit() {
        turn(.landscapeLeft)
        open("menu")
        let price = app.textFields["ราคา"].firstMatch
        see(price, "ช่องราคา")
        price.tap()
        price.typeText("7")
        button("บันทึก").tap()
        see(button("7฿"), "ราคาใหม่ในรายการเมนู")
        shot("31-menu-saved")
    }

    /// เพิ่มเติม: เปิดมาเจอเรื่องคืนเงินที่ค้าง · พนักงานใช้ทั้งจอและกลับมารายการได้
    func testMoreAndStaff() {
        turn(.landscapeLeft)
        open("more")
        see(button("คืนเงิน #A106"), "คืนเงินที่ต้องทำ")
        see(text("โอนคืนให้"), "ช่องคืนเงิน")
        XCTAssertFalse(button("ส่งให้ลูกค้ายืนยัน").isEnabled, "ยังไม่แนบสลิปแต่กดส่งได้")
        // แตะตามตำแหน่งจริง: แถวอยู่ล่างสุดของรายการที่เลื่อนได้
        app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "พนักงาน")).firstMatch.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
        see(text("สิทธิ์ของแต่ละแบบ"), "ตารางสิทธิ์")
        app.buttons["กลับไปรายการเพิ่มเติม"].tap()
        see(button("รายงานยอดขาย"), "รายการเพิ่มเติม")
    }

    /// หน้าต่างแคบ (แบ่งครึ่งจอ) ต้องได้หน้าแบบมือถือ
    func testNarrowWindow() {
        turn(.portrait)
        app.terminate()
        app.launchArguments = ["-ktn.apiBase", "http://localhost:8787/api", "-ktn.open", "orders", "-ktn.demoEmail", "shop1", "-ktn.demoPassword", "1234", "-ktn.window", "507"]
        app.launch()
        sleep(6)
        XCTAssertTrue(app.buttons["tab-เพิ่มเติม"].exists, "หน้าต่างแคบต้องได้แถบล่างแบบมือถือ")
        shot("70-narrow")
    }

    /// แตะแชทในรายการซ้ายแล้วเปิดช่องขวา รายการยังอยู่ · หมุนจอแล้วยังอยู่ห้องเดิมและข้อความที่พิมพ์ค้างไม่หาย
    func testChatSplit() {
        turn(.landscapeLeft)
        open("chat")
        // A111 ใหม่สุดในข้อมูลจำลอง อยู่บนสุดของรายการเสมอ
        let row = app.buttons.matching(NSPredicate(format: "label CONTAINS %@", "A111")).firstMatch
        guard row.waitForExistence(timeout: 40) else {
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
