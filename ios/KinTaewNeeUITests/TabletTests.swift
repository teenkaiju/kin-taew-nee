import CoreImage
import XCTest

/// เปิดหน้าหลักทุกหน้าของแอปลูกค้า ถ่ายภาพ และเช็กว่าจัดหน้าถูกแบบ (รันใน GitHub Actions กับหลังบ้านในเครื่อง)
/// iPad: แนวตั้งและแนวนอน ต้องได้แถบบนกับหน้าหลายช่อง · iPhone: ต้องยังเป็นแถบล่างแบบเดิม
/// ภาพลงที่ TEST_RUNNER_SHOTS (ไม่ตั้ง = แนบใน xcresult อย่างเดียว)
final class TabletTests: XCTestCase {
    private let app = XCUIApplication()
    private let shots = ProcessInfo.processInfo.environment["SHOTS"]
    private var pad: Bool { UIDevice.current.userInterfaceIdiom == .pad }

    override func setUp() { continueAfterFailure = true }
    override func tearDown() { XCUIDevice.shared.orientation = .portrait }

    private func launch(login: Bool = true, _ extra: [String] = []) {
        app.terminate()
        app.launchArguments = ["-ktn.origin", "http://localhost:8787", "-ktn.welcome", "YES"] + (login ? ["-ktn.demoEmail", "1234", "-ktn.demoPassword", "1234"] : ["-ktn.signedOut", "YES"]) + extra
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

    /// อ่าน QR จากภาพหน้าจอ
    private func scan() -> String? {
        guard let cg = XCUIScreen.main.screenshot().image.cgImage else { return nil }
        let reader = CIDetector(ofType: CIDetectorTypeQRCode, context: nil, options: [CIDetectorAccuracy: CIDetectorAccuracyHigh])
        return reader?.features(in: CIImage(cgImage: cg)).compactMap { ($0 as? CIQRCodeFeature)?.messageString }.first
    }

    private func turn(_ o: UIDeviceOrientation) {
        XCUIDevice.shared.orientation = o
        // รอจนหน้าต่างหมุนเสร็จจริงแล้วนิ่ง (เครื่องทดสอบช้า แตะเร็วไปจอจะไม่รับ)
        let end = Date().addingTimeInterval(10)
        while Date() < end, (app.windows.firstMatch.frame.width > app.windows.firstMatch.frame.height) != o.isLandscape { usleep(200_000) }
        sleep(3)
    }

    private func tab(_ title: String) {
        let all = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", title))
        XCTAssertTrue(all.firstMatch.waitForExistence(timeout: 5), "ไม่เจอแท็บ \(title)")
        // จอกว้าง: แถบเมนูอยู่บนสุด (ในหน้าอาจมีปุ่มชื่อเดียวกัน เช่น "แชท (1)" บนออเดอร์)
        let b = all.allElementsBoundByIndex.first { pad && $0.frame.maxY < 130 } ?? all.firstMatch
        XCTAssertTrue(b.waitForExistence(timeout: 5), "ไม่เจอแท็บ \(title)")
        b.tap()
        sleep(3)
        // จอกว้างบอกได้ว่าแท็บไหนเปิดอยู่: แตะครั้งแรกหลุดให้แตะซ้ำ
        if pad, b.exists, !b.isSelected { b.tap(); sleep(3) }
    }

    private func tapText(_ part: String, _ note: String = "") {
        func find() -> XCUIElement? {
            app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", part)).allElementsBoundByIndex.last { $0.isHittable }
        }
        var e = find()
        if e == nil { app.swipeUp(); e = find() }
        guard let e else { return XCTFail("ไม่เจอ \(part) \(note)") }
        e.tap()
        sleep(3)
    }

    func testPages() {
        launch()
        if pad { XCTAssertFalse(app.tabBars.firstMatch.exists && app.tabBars.firstMatch.isHittable, "iPad ยังมีแถบแท็บแบบมือถือ") } else { XCTAssertTrue(app.tabBars.firstMatch.isHittable, "iPhone ไม่มีแถบล่าง") }
        let waiting = app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", "อาหารพร้อมแล้ว")).firstMatch
        if pad { XCTAssertTrue(waiting.waitForExistence(timeout: 15), "หน้าแรกไม่มีแถบออเดอร์ที่พร้อมรับ") }
        XCTAssertTrue(app.staticTexts["สั่งอีกครั้ง"].waitForExistence(timeout: 15), "หน้าแรกไม่มีสั่งอีกครั้ง")
        both("01-home")
        tab("จับฉลาก")
        both("02-spin")
        tab("ออเดอร์")
        both("03-orders")
        if pad {
            // เปิดมาเจอใบที่พร้อมรับก่อน: รหัสรับตัวใหญ่
            XCTAssertTrue(app.staticTexts["อาหารพร้อมแล้ว"].waitForExistence(timeout: 10), "ไม่ขึ้นใบที่พร้อมรับ")
            turn(.landscapeLeft)
            let problem = app.buttons["มีปัญหา"].firstMatch
            XCTAssertTrue(problem.waitForExistence(timeout: 10) && problem.frame.width > problem.frame.height, "ปุ่มมีปัญหาแคบจนไม่เห็นตัวหนังสือ")
            turn(.portrait)
            tapText("A122", "กำลังไปส่ง")
            // เพิ่งหมุนจอ การแตะครั้งแรกอาจหลุด: แตะซ้ำได้ครั้งเดียว
            if !app.staticTexts["แชทกับร้าน"].waitForExistence(timeout: 6) { tapText("A122", "กำลังไปส่ง") }
            XCTAssertTrue(app.staticTexts["แชทกับร้าน"].waitForExistence(timeout: 10), "ใบที่กำลังส่งไม่มีแชทข้างแผนที่")
            both("03-orders-delivering")
            tapText("A102", "กำลังทำ")
            if !app.staticTexts["ร้านกำลังทำ"].waitForExistence(timeout: 6) { tapText("A102", "กำลังทำ") }
            XCTAssertTrue(app.staticTexts["ร้านกำลังทำ"].waitForExistence(timeout: 10), "ใบที่กำลังทำไม่ขึ้นสถานะ")
            both("03-orders-cooking")
        }
        tab("แชท")
        both("04-chats")
        tapText("A102", "ในรายการแชท")
        XCTAssertTrue(app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", "ขอน้ำจิ้มเพิ่ม")).firstMatch.waitForExistence(timeout: 15), "ข้อความในห้องแชทไม่ขึ้น")
        both("05-chatroom")
        tapText("ทีมงานกินแถวนี้", "ในรายการแชท")
        XCTAssertTrue(app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", "เปลี่ยนเบอร์โทรในบัญชีตรงไหน")).firstMatch.waitForExistence(timeout: 15), "ห้องทีมงานไม่ขึ้น")
        both("05b-team")
        if !pad { app.buttons["ปิด"].firstMatch.tap(); sleep(1) }
        tab("บัญชี")
        both("06-account")
        // ร้านโปรดต้องโหลดขึ้นจริง ไม่ค้างที่วงหมุน
        tapText("ร้านและเมนูโปรด")
        XCTAssertTrue(app.buttons["ร้าน (2)"].waitForExistence(timeout: 20), "หน้าร้านและเมนูโปรดโหลดไม่ขึ้น")
        both("07-favorites")
        for (i, p) in ["ที่อยู่ที่บันทึกไว้", "ข้อมูลการกิน", "ใบเสร็จ", "ตั้งค่า"].enumerated() {
            guard pad else { break }
            tapText(p)
            both("08-account-\(i + 1)")
        }
    }

    /// หน้าแรก → ร้าน → ใส่ตะกร้า → หน้าจ่าย
    func testOrdering() {
        launch()
        // ร้านในรายการ (ไม่ใช่การ์ดยอดนิยมที่เลื่อนข้าง หรือปุ่มหัวใจที่มีชื่อร้านอยู่ด้วย): การ์ดกว้างที่อยู่ล่างสุด
        func card() -> XCUIElement? {
            let named = NSPredicate(format: "label CONTAINS %@", "กะเพราตามสั่ง")
            let onScreen: (XCUIElement) -> Bool = { $0.exists && $0.frame.minX >= 0 && $0.frame.maxX <= self.app.frame.width }
            let rows = app.buttons.matching(named).allElementsBoundByIndex.filter { onScreen($0) && $0.frame.width > 200 }
            // iPhone อ่านการ์ดเป็นชื่อร้านแยกจากปุ่ม
            let found = rows.isEmpty ? app.staticTexts.matching(named).allElementsBoundByIndex.filter(onScreen) : rows
            return found.max { $0.frame.minY < $1.frame.minY }
        }
        XCTAssertTrue(app.buttons.matching(NSPredicate(format: "label CONTAINS %@", "[ตัวอย่าง]")).firstMatch.waitForExistence(timeout: 30), "รายการร้านโหลดไม่ขึ้น")
        // เลื่อนช้าทีละช่วง แล้วย้อนกลับถ้าเลยไป (การ์ดที่พ้นจอจะหายจากรายการ)
        for i in 0 ..< 16 {
            if let c = card(), c.frame.maxY < app.frame.height - 90, c.frame.minY > 60 { break }
            if i < 8 { app.swipeUp(velocity: 400) } else { app.swipeDown(velocity: 400) }
        }
        sleep(2) // รอรายการหยุดเลื่อนก่อนอ่านตำแหน่ง ไม่งั้นแตะโดนร้านข้างๆ
        guard let shop = card() else { return XCTFail("ไม่เจอร้านในรายการ") }
        shop.coordinate(withNormalizedOffset: CGVector(dx: 0.4, dy: 0.3)).tap()
        let add = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@ AND enabled == true", "เพิ่ม "))
        XCTAssertTrue(add.firstMatch.waitForExistence(timeout: 10), "หน้าร้านไม่ขึ้น")
        XCTAssertTrue(app.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", "กะเพราตามสั่ง")).firstMatch.waitForExistence(timeout: 5), "เปิดผิดร้าน")
        sleep(2)
        both("20-shop")
        // เมนูที่ไม่มีตัวเลือก = ใส่ตะกร้าทันที
        let plain = app.buttons["เพิ่ม ไข่เจียวหมูสับ"].firstMatch
        // เลื่อนช้าทีละช่วง แล้วย้อนกลับ: ปัดแรงบนจอเล็กเลยเมนูไปได้ และเมนูที่พ้นจอจะหายจากรายการ
        for i in 0 ..< 16 where !(plain.exists && plain.isHittable) { if i < 8 { app.swipeUp(velocity: 400) } else { app.swipeDown(velocity: 400) } }
        guard plain.exists else { return XCTFail("ไม่เจอเมนู · เห็น: " + app.buttons.allElementsBoundByIndex.map(\.label).joined(separator: " | ")) }
        plain.tap()
        sleep(1)
        // เมนูที่มีตัวเลือก = แผ่นเลือกก่อน
        for _ in 0 ..< 5 where !add.firstMatch.isHittable { app.swipeDown() }
        add.firstMatch.tap()
        sleep(2)
        both("24-options")
        let put = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "ใส่ตะกร้า")).firstMatch
        if put.waitForExistence(timeout: 3), put.isEnabled { put.tap() } else { app.buttons["ปิด"].firstMatch.tap() }
        sleep(2)
        both("21-shop-cart")
        if pad { return payOnPad() }
        let pay = app.buttons.matching(NSPredicate(format: "label CONTAINS %@", "ดูตะกร้า")).firstMatch
        XCTAssertTrue(pay.waitForExistence(timeout: 5), "ไม่เจอปุ่มไปหน้าจ่าย")
        pay.tap()
        sleep(4)
        both("22-checkout")
        let send = app.buttons["ร้านส่ง"].firstMatch
        if send.exists { send.tap(); sleep(4); both("23-checkout-delivery") }
    }

    /// iPad: สั่งจากตะกร้าข้างเมนูได้เลย ไม่มีหน้าคั่น แล้วเปิดหน้าจ่ายเงินที่มี QR
    private func payOnPad() {
        let send = app.buttons["ร้านส่ง"].firstMatch
        if send.exists { send.tap(); sleep(4); both("22-cart-delivery") }
        let place = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "ใส่โค้ดส่วนลด")).firstMatch
        XCTAssertTrue(place.waitForExistence(timeout: 5), "ไม่มีช่องโค้ดในตะกร้า")
        app.buttons["รับที่ร้าน"].firstMatch.tap()
        let pay = app.buttons["ไปจ่ายเงิน"].firstMatch
        let ready = expectation(for: NSPredicate(format: "enabled == true"), evaluatedWith: pay)
        wait(for: [ready], timeout: 30)
        pay.tap()
        XCTAssertTrue(app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH %@", "ยอดชำระ")).firstMatch.waitForExistence(timeout: 20), "ไม่ไปหน้าจ่ายเงิน")
        // QR ต้องขึ้นจริงและสแกนได้จากจอ
        func scannable(_ side: String) {
            var qr: String?
            for _ in 0 ..< 15 where qr == nil { sleep(1); qr = scan() }
            XCTAssertTrue(qr?.hasPrefix("000201") == true, "สแกน QR พร้อมเพย์จากจอ\(side)ไม่ได้")
        }
        scannable("แนวตั้ง")
        turn(.landscapeLeft)
        scannable("แนวนอน")
        turn(.portrait)
        both("23-pay")
        XCTAssertTrue(app.buttons["แนบสลิป"].exists, "ไม่มีช่องแนบสลิป")
        app.buttons["กลับ"].firstMatch.tap()
        let backed = app.buttons["ค้นหาในร้าน"].waitForExistence(timeout: 15)
        if !backed { shot("23z-back-failed") }
        XCTAssertTrue(backed, "กลับแล้วไม่เจอหน้าร้าน")
    }

    /// หน้าต่างแคบ (แบ่งครึ่งจอ) ต้องได้หน้าแบบมือถือ
    func testNarrowWindow() throws {
        try XCTSkipUnless(pad, "ทดสอบเฉพาะ iPad")
        launch(login: true, ["-ktn.window", "507"])
        shot("30-narrow-home")
        tab("ออเดอร์")
        shot("31-narrow-orders")
    }

    /// iPad: พิมพ์ที่ช่องบนแถบบนแล้วรายการร้านกลายเป็นร้านที่ตรงคำค้น มีเมนูที่ตรงอยู่ในการ์ด
    func testSearch() throws {
        try XCTSkipUnless(pad)
        launch()
        let field = app.textFields.firstMatch
        XCTAssertTrue(field.waitForExistence(timeout: 20), "ไม่มีช่องค้นหา")
        field.tap()
        field.typeText("ข้าว")
        XCTAssertTrue(app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", "ข้าวมันไก่ต้ม")).firstMatch.waitForExistence(timeout: 20), "ในการ์ดร้านไม่มีเมนูที่ตรงคำค้น")
        both("09-search")
    }

    func testSignedOut() {
        launch(login: false)
        both("40-signedout-home")
        tab("บัญชี")
        both("41-signedout-account")
        tapText("เข้าสู่ระบบ")
        both("42-login")
    }

    /// หน้าก่อนใช้แอป (แบบ docs/design/login) เปิดค้างไว้ถ่ายทั้งสองแนว
    func testFirstRunPages() {
        for g in ["welcome", "terms", "profile", "done"] {
            app.terminate()
            app.launchArguments = ["-ktn.origin", "http://localhost:8787", "-ktn.gate", g]
            app.launch()
            sleep(8)
            XCTAssertFalse(XCUIApplication(bundleIdentifier: "com.apple.springboard").alerts.firstMatch.exists, "กล่องขอตำแหน่งทับหน้า \(g)")
            both("54-\(g)")
        }
    }
}
