import XCTest

/// เปิดหน้ามือถือชุดใหม่ (แบบ M-*) ทีละหน้า ถ่ายภาพ และเช็กของสำคัญของแต่ละหน้า · รันบน iPhone เท่านั้น (ios/ci-tablet.sh iPhone)
/// ข้อมูล: seed-ci-customer.sql + seed-ci-customer-phone.sql
final class PhoneTests: XCTestCase {
    private let app = XCUIApplication()
    private let shots = ProcessInfo.processInfo.environment["SHOTS"]
    private let suffix = ProcessInfo.processInfo.environment["SHOT_SUFFIX"] ?? ""

    override func setUpWithError() throws {
        continueAfterFailure = true
        try XCTSkipIf(UIDevice.current.userInterfaceIdiom == .pad, "หน้ามือถือ")
    }

    private func launch(login: Bool = true, welcome: Bool = false, _ extra: [String] = []) {
        app.terminate()
        // ค่าที่ส่งตอนเปิดทับค่าที่แอปบันทึกเอง: หน้าต้อนรับต้องไม่ส่ง ไม่งั้นกดปิดแล้วไม่หาย
        app.launchArguments = ["-ktn.origin", "http://localhost:8787"] + (welcome ? [] : ["-ktn.welcome", "YES"]) + (login ? ["-ktn.demoEmail", "1234", "-ktn.demoPassword", "1234"] : ["-ktn.signedOut", "YES"]) + extra
        app.launch()
        noLocation(4)
    }

    /// กล่องขอตำแหน่งขึ้นครั้งแรกครั้งเดียว (หลังผ่านหน้าต้อนรับ) ปิดเองก่อน ไม่ให้มาคั่นกลางข้อ
    private func noLocation(_ seconds: TimeInterval) {
        let no = XCUIApplication(bundleIdentifier: "com.apple.springboard").buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "Don")).firstMatch
        if no.waitForExistence(timeout: seconds) { no.tap(); Self.asked = true }
    }
    /// ปิดกล่องขอตำแหน่งไปแล้ว (iOS ไม่ถามซ้ำ)
    private static var asked = false

    private func home() {
        XCTAssertTrue(app.staticTexts["ร้านทั้งหมด"].waitForExistence(timeout: 40), "หน้าแรกไม่ขึ้น")
        // ครั้งแรกกล่องมาช้าได้หลายวินาที · ถ้าไปต่อก่อน กล่องจะบังปุ่มทั้งจอและแอปขึ้นแจ้งเตือนสดไม่ได้
        if !Self.asked { noLocation(25); Self.asked = true }
    }

    private func shot(_ name: String) {
        XCTAssertEqual(app.state, .runningForeground, "แอปปิดเองที่ \(name)")
        let s = XCUIScreen.main.screenshot()
        if let shots { try? s.pngRepresentation.write(to: URL(fileURLWithPath: shots).appendingPathComponent(name + suffix + ".png")) }
        let a = XCTAttachment(screenshot: s)
        a.name = name + suffix
        a.lifetime = .keepAlways
        add(a)
    }

    /// ข้อความที่อยู่บนจอ ไว้บอกในผลทดสอบว่าตอนไม่ผ่านจอเป็นอย่างไร
    private func labels(_ of: XCUIApplication) -> String {
        func texts(_ s: XCUIElementSnapshot) -> [String] { (s.label.isEmpty ? [] : [s.label]) + s.children.flatMap(texts) }
        return ((try? of.snapshot()).map(texts) ?? []).prefix(60).joined(separator: " | ")
    }

    private func any(_ part: String) -> XCUIElement? {
        app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", part)).allElementsBoundByIndex.last { $0.isHittable }
    }

    private func sees(_ part: String, _ where_: String) {
        XCTAssertTrue(app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", part)).firstMatch.waitForExistence(timeout: 40), "ไม่เห็น \"\(part)\" ที่\(where_)")
    }

    /// เครื่องของ GitHub ช้า: หาซ้ำจนเจอหรือครบเวลา
    private func wait(_ seconds: TimeInterval = 20, _ find: () -> XCUIElement?) -> XCUIElement? {
        let end = Date().addingTimeInterval(seconds)
        repeat {
            if let e = find() { return e }
            sleep(1)
        } while Date() < end
        return nil
    }

    private func tap(_ part: String, _ note: String = "") {
        var e = wait(8) { any(part) }
        for _ in 0 ..< 4 where e == nil { app.swipeUp(velocity: 600); e = any(part) }
        guard let e else { return XCTFail("ไม่เจอ \(part) \(note)") }
        e.tap()
        sleep(2)
    }

    private func button(_ start: String) {
        let b = wait { app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", start)).allElementsBoundByIndex.last { $0.isHittable } }
        guard let b else {
            // บอกปุ่มที่มีบนจอลง log: หาสาเหตุได้โดยไม่ต้องเปิดภาพ
            let all = app.buttons.allElementsBoundByIndex.filter(\.isHittable).map(\.label).joined(separator: " | ")
            return XCTFail("ไม่เจอปุ่ม \(start) · บนจอมี: \(all)")
        }
        b.tap()
        sleep(2)
    }

    private func back() {
        app.navigationBars.buttons.element(boundBy: 0).tap()
        sleep(2)
    }

    /// กดค้างที่ข้อความของเราให้เมนูขึ้น (กรอบข้อความชิดขวา)
    private func hold(_ text: String) {
        let e = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@", text)).firstMatch
        guard e.waitForExistence(timeout: 20) else { return XCTFail("ไม่เจอข้อความ \(text)") }
        e.coordinate(withNormalizedOffset: CGVector(dx: 1, dy: 0.3)).withOffset(CGVector(dx: -16, dy: 0)).press(forDuration: 1.2)
        sleep(1)
    }

    /// แท็บของแถบล่างที่วาดเอง
    private func tab(_ title: String) {
        let b = wait { app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", title)).allElementsBoundByIndex.last { $0.isHittable && $0.frame.minY > app.frame.height - 120 } }
        guard let b else { return XCTFail("ไม่เจอแท็บ \(title)") }
        b.tap()
        sleep(3)
    }

    func testHome() {
        launch()
        home()
        sees("อาหารพร้อมแล้ว", "แถบออเดอร์หน้าแรก")
        shot("01-home")
        sees("สั่งอีกครั้ง", "หน้าแรก")
        button("ตัวกรอง")
        shot("02-filter")
        button("ตัวกรอง")
        app.swipeUp(velocity: 500)
        XCTAssertTrue(any("สั่งอีกครั้ง") != nil, "สั่งอีกครั้งไม่อยู่ในจอ")
        shot("03-home-list")
        // แถวเมนูในการ์ดร้าน: แตะแล้วเปิดเมนูนั้นเลย
        tap("ข้าวมันไก่ต้ม", "ในการ์ดร้านหน้าแรก")
        shot("03a-home-menu-open")
        // เมนูนี้ต้องเลือกขนาดก่อน ปุ่มจึงยังไม่ใช่คำว่าใส่ตะกร้า
        sees("เลือกขนาดก่อน", "แตะเมนูในการ์ดแล้วต้องเปิดเมนูนั้น")
        launch()
        home()
        sleep(1)
        button("ค้นหา")
        sees("อีสาน", "หมวดในหน้าค้นหา")
        shot("04-search")
        app.typeText("ข้าว")
        sleep(2)
        sees("ค้นหา “ข้าว”", "คำแนะนำระหว่างพิมพ์")
        shot("05-search-typing")
        app.typeText("\n")
        sleep(3)
        sees("ร้าน", "ผลค้นหาเป็นร้าน")
        XCTAssertTrue(any("ข้าวมันไก่ต้ม") != nil, "ในการ์ดร้านไม่มีเมนูที่ตรงคำค้น")
        shot("06-search-shops")
    }

    /// อ่านตัวหนังสือบนสลิปในเครื่อง: ยอดและเลขอ้างอิงต้องครบ (รูปวาดเอง ไม่ใช่สลิปจริง)
    func testASlipRead() {
        launch(login: false, ["-ktn.slipRead", "YES"])
        sees("016360120355APP08417", "เลขอ้างอิง")
        sees("179.00", "ยอดเงิน")
        shot("12-slip-read")
        sees("สมชาย", "ชื่อผู้รับ")
    }

    /// แจ้งเตือนสด: ภาพรวมทุกขั้น แล้วขึ้นจริงบนเกาะและหน้าจอล็อก · ชื่อขึ้นต้น A ให้รันก่อนข้อที่ทำให้ออเดอร์จบ
    func testALive() {
        launch(login: false, ["-ktn.widgets", "YES"])
        shot("79-widgets")
        app.swipeUp(velocity: 2500)
        sleep(1)
        shot("79a-widgets-end")
        launch(login: false, ["-ktn.live", "lock"])
        shot("70-live-lock-all")
        app.swipeUp(velocity: 2500)
        sleep(1)
        shot("71-live-lock-all-end")
        launch(login: false, ["-ktn.live", "island"])
        shot("72-live-island-all")
        app.swipeUp(velocity: 900)
        sleep(1)
        shot("73-live-island-mid")
        app.swipeUp(velocity: 2500)
        sleep(1)
        shot("74-live-island-end")

        // แอปขึ้นการ์ดได้เฉพาะตอนเปิดอยู่ และต้องโหลดออเดอร์เสร็จก่อน: รอสัญญาณว่าการ์ดขึ้นแล้วค่อยออกจากแอป
        let on = XCTDarwinNotificationExpectation(notificationName: "com.kintaewnee.customer.live-on")
        on.assertForOverFulfill = false
        launch()
        home()
        sees("อาหารพร้อมแล้ว", "แถบออเดอร์หน้าแรก")
        XCTAssertEqual(XCTWaiter.wait(for: [on], timeout: 60), .completed, "แอปไม่ได้เริ่มแจ้งเตือนสด")
        sleep(1)
        XCUIDevice.shared.press(.home)
        sleep(3)
        screen("75-live-compact")
        let board = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        // กดค้างที่เกาะ = แบบขยาย
        board.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.035)).press(forDuration: 1.4)
        sleep(1)
        screen("76-live-expanded")
        XCUIDevice.shared.press(.home)
        // ล็อกจอแล้วปลุก (มีเฉพาะเครื่องจำลอง)
        let lock = NSSelectorFromString("pressLockButton")
        guard XCUIDevice.shared.responds(to: lock) else { return }
        XCUIDevice.shared.perform(lock)
        sleep(2)
        XCUIDevice.shared.perform(lock)
        sleep(3)
        screen("77-live-lockscreen")
        let card = board.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", "พร้อมรับแล้ว")).firstMatch
        XCTAssertTrue(card.waitForExistence(timeout: 15), "การ์ดแจ้งเตือนสดไม่ขึ้นบนหน้าจอล็อก · บนจอ: " + labels(board))
        if card.exists {
            // แตะตามพิกัด: หน้าจอล็อกเลื่อนไม่ได้ card.tap() จะล้มเหลว
            card.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
            sleep(6)
            screen("78-live-opened")
        }
    }

    /// วางวิดเจ็ตจริงบนหน้าจอโฮม ต้องได้ข้อมูลออเดอร์จากหลังบ้าน · เมนูของ iOS เปลี่ยนคำได้ จึงถ่ายภาพทุกขั้นไว้ดู
    func testZZWidget() {
        launch()
        home()
        sleep(4)
        XCUIDevice.shared.press(.home)
        sleep(2)
        let board = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        func press(_ names: [String], _ shotName: String) -> Bool {
            for n in names {
                // ชื่อเดียวกับไอคอนแอปที่อยู่ข้างหลัง: เลือกตัวที่แตะได้
                let all = board.descendants(matching: .any).matching(NSPredicate(format: "label == %@", n))
                if all.firstMatch.waitForExistence(timeout: 5), let b = all.allElementsBoundByIndex.last(where: \.isHittable) { b.tap(); sleep(2); screen(shotName); return true }
            }
            screen(shotName + "-missing")
            return false
        }
        board.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.72)).press(forDuration: 2.5)
        sleep(1)
        screen("79b-jiggle")
        guard press(["Edit"], "79c-edit"), press(["Add Widget"], "79d-gallery") else { return }
        let find = board.searchFields.firstMatch
        guard find.waitForExistence(timeout: 5) else { return screen("79e-no-search") }
        // แกลเลอรีในเครื่องจำลองโหลดช้า: ค้นก่อนโหลดเสร็จจะได้ผลว่าง · ชื่อแอปเป็นไทย ค้นด้วยคำไทย
        sleep(20)
        screen("79d-gallery-loaded")
        find.tap()
        find.typeText("กิน")
        sleep(8)
        screen("79e-search")
        guard press(["กินแถวนี้"], "79f-app") else { return }
        board.swipeLeft()
        sleep(1)
        screen("79g-medium")
        guard press([" Add Widget", "Add Widget"], "79h-added") else { return }
        XCUIDevice.shared.press(.home)
        sleep(6)
        screen("79i-home")
    }

    /// ภาพทั้งจอ ใช้ตอนที่แอปไม่ได้อยู่หน้า
    private func screen(_ name: String) {
        let s = XCUIScreen.main.screenshot()
        if let shots { try? s.pngRepresentation.write(to: URL(fileURLWithPath: shots).appendingPathComponent(name + suffix + ".png")) }
    }

    func testTabs() {
        launch()
        home()
        tab("จับฉลาก")
        shot("10-spin")
        button("เขย่าเลย")
        sleep(2)
        shot("11-spin-result")
        button("ตัวกรอง")
        shot("12-spin-filter")
        app.swipeDown(velocity: 2000)
        sleep(1)
        tab("ออเดอร์")
        sees("พร้อมรับ", "รายการออเดอร์")
        shot("13-orders")
        button("ที่ผ่านมา")
        sees("ให้คะแนน", "ที่ผ่านมา")
        shot("14-past")
        button("ให้คะแนน")
        app.buttons["5 ดาว"].firstMatch.tap()
        sleep(1)
        button("อร่อย")
        shot("15-review")
        button("ส่งรีวิว")
        sleep(2)
        XCTAssertFalse(app.buttons["ส่งรีวิว"].exists, "ส่งรีวิวแล้วแผ่นไม่ปิด")
        tab("แชท")
        sees("ก๋วยเตี๋ยวเรือลุงชัย", "รายการแชท")
        shot("16-chats")
        tap("เสนอ ข้าวมันไก่ต้ม พิเศษ", "ในรายการแชท")
        sees("ไม่เปลี่ยน", "การ์ดเสนอเมนูแทน")
        shot("17-room")
        button("ตกลงเปลี่ยน")
        sees("เปลี่ยนเป็น", "การ์ดเสนอเมนูแทนหลังตอบ")
        shot("17a-swap-done")
        // ร้านขอเก็บเงินเพิ่ม: QR ในการ์ด ไม่จ่ายได้ และการ์ดที่ร้านเช็กแล้วไม่พบเงิน
        for _ in 0 ..< 5 where any("พร้อมเพย์ของ") == nil { app.swipeDown(velocity: 500) }
        sees("พร้อมเพย์ของ", "การ์ดเก็บเงินเพิ่ม")
        sleep(2)
        shot("17t-charge")
        button("ไม่จ่าย")
        sees("ออเดอร์เดิมยังทำต่อตามปกติ", "แผ่นถามก่อนไม่จ่าย")
        shot("17u-charge-decline")
        button("ไม่จ่ายรายการนี้")
        sees("คุณไม่จ่าย 35฿", "การ์ดหลังไม่จ่าย")
        for _ in 0 ..< 4 where any("ยังไม่ผ่าน") == nil { app.swipeDown(velocity: 500) }
        sees("แนบสลิปใหม่", "การ์ดที่ร้านไม่พบเงิน")
        shot("17v-charge-again")
        back()
        tap("ทีมงานกินแถวนี้", "ในรายการแชท")
        sees("เปลี่ยนเบอร์โทร", "ห้องทีมงาน")
        shot("17b-team")
        app.textFields["พิมพ์ข้อความถึงทีมงาน"].firstMatch.tap()
        app.typeText("ok")
        button("ส่งข้อความ")
        sleep(3)
        XCTAssertTrue(app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@", "ok")).firstMatch.exists, "ส่งข้อความถึงทีมงานแล้วไม่ขึ้นในห้อง")
        shot("17c-team-sent")
        back()
        // รูปในแชท: แถวเดียวไม่เกิน 3 ช่อง แตะแล้วปัดดูทุกรูป และรูปทั้งหมดในห้อง
        tap("ก๋วยเตี๋ยวเรือลุงชัย", "ในรายการแชท")
        sees("และอีก 1 รูป", "แถวรูปในแชท")
        shot("17h-photos-row")
        button("รูปจากก๋วยเตี๋ยวเรือลุงชัย")
        sees("จาก 4", "ตัวดูรูป")
        shot("17i-photo-open")
        app.swipeLeft()
        sleep(2)
        shot("17j-photo-next")
        app.buttons["ปิด"].firstMatch.tap()
        sleep(1)
        button("ตัวเลือกแชท")
        button("รูปในแชท")
        shot("17k-photos-all")
        app.buttons["ปิด"].firstMatch.tap()
        sleep(1)
        // ข้อความด่วนตามสถานะพร้อมรับ แล้วสติกเกอร์
        sees("อีก 5 นาทีถึง", "ข้อความด่วนของสถานะพร้อมรับ")
        shot("17q-quick")
        button("สติกเกอร์")
        sees("สติกเกอร์ หิวแล้ว", "แผงสติกเกอร์")
        shot("17r-sticker-panel")
        button("สติกเกอร์ กำลังไป")
        button("ปิดสติกเกอร์")
        sees("ส่งแล้ว", "สติกเกอร์ที่ส่ง")
        shot("17s-sticker-sent")
        back()
        // ถามก่อนสั่ง: ข้อความสั้นและยาวต้องได้กรอบไม่เท่ากัน
        sees("ร้าน: ได้เลย เลือกความหวาน", "หน้ารวมแชทต้องบอกว่าร้านเป็นคนพิมพ์")
        tap("ยังไม่ได้สั่ง", "แถวถามก่อนสั่ง")
        sees("หวานน้อยได้ไหม", "ห้องถามก่อนสั่ง")
        app.textFields["พิมพ์ข้อความ"].firstMatch.tap()
        app.typeText("ok")
        button("ส่งข้อความ")
        sleep(3)
        sees("ส่งแล้ว", "สถานะใต้ข้อความล่าสุด")
        shot("17d-ask")
        // กดค้าง: ตอบกลับ แล้วยกเลิกข้อความ
        hold("ok")
        sees("ยกเลิกข้อความ", "เมนูของข้อความ")
        shot("17l-message-menu")
        button("ตอบกลับ")
        sees("ตอบกลับข้อความของคุณ", "แถบเหนือช่องพิมพ์")
        app.textFields["พิมพ์ข้อความ"].firstMatch.tap()
        app.typeText("two")
        shot("17m-reply-bar")
        button("ส่งข้อความ")
        sees("ตอบกลับ คุณ: ok", "ข้อความเดิมในกรอบ")
        shot("17n-replied")
        hold("two")
        button("ยกเลิกข้อความ")
        sees("ร้านอาจอ่านไปแล้ว", "แผ่นถามก่อนยกเลิก")
        shot("17o-unsend-ask")
        button("ยกเลิกข้อความ")
        sees("คุณยกเลิกข้อความแล้ว", "หลังยกเลิกข้อความ")
        shot("17p-unsent")
        back()
        shot("17e-chats-after")
        // แตะค้างแล้วลบแชทถามก่อนสั่ง
        let ask = app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", "ยังไม่ได้สั่ง")).firstMatch
        ask.press(forDuration: 1.2)
        shot("17f-delete-menu")
        button("ลบแชท")
        sees("ร้านยังเห็นข้อความเดิม", "ถามก่อนลบแชท")
        shot("17g-delete-ask")
        button("ลบแชท")
        sleep(3)
        XCTAssertFalse(app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", "ยังไม่ได้สั่ง")).firstMatch.exists, "ลบแล้วยังเห็นแชทในรายการ")
        tab("บัญชี")
        sees("จ่ายไป", "บัญชี")
        shot("18-account")
        button("ตั้งค่า")
        sees("เสียงในแอป", "ตั้งค่า")
        shot("19-settings")
        app.swipeUp(velocity: 1500)
        shot("20-settings-end")
    }

    /// รันท้ายสุด: กดได้รับแล้ว ทำให้ออเดอร์พร้อมรับหายไปจากข้ออื่น
    func testZOrders() {
        launch()
        home()
        tab("ออเดอร์")
        tap("รอจ่ายเงิน")
        sees("QR ใช้ได้อีก", "หน้าจ่ายเงิน")
        // QR วาดในเว็บวิว เครื่องจำลองช้าต้องรอ
        sleep(10)
        shot("30-pay")
        // ออกไปแอปธนาคาร แล้วกดที่เกาะกลับมาแนบสลิป
        XCUIDevice.shared.press(.home)
        sleep(3)
        screen("30a-pay-island")
        let board = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        board.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.035)).press(forDuration: 1.4)
        sleep(1)
        screen("30b-pay-expanded")
        let attach = board.descendants(matching: .any).matching(NSPredicate(format: "label == %@", "แนบสลิป")).firstMatch
        if attach.waitForExistence(timeout: 5) { attach.tap() } else { app.activate() }
        sleep(5)
        screen("30c-pay-back")
        app.terminate()
        launch()
        home()
        tab("ออเดอร์")
        tap("รอจ่ายเงิน")
        sees("QR ใช้ได้อีก", "หน้าจ่ายเงินหลังกลับมา")
        back()
        tap("พร้อมรับ")
        sees("บอกรหัสนี้ที่หน้าร้าน", "หน้าพร้อมรับ")
        shot("31-ready")
        button("ได้รับแล้ว")
        sleep(2)
        sees("อร่อยไหม", "แผ่นให้คะแนนหลังกดได้รับแล้ว")
        shot("32-received")
        button("ไว้ทีหลัง")
        sees("ให้คะแนนร้านนี้", "ออเดอร์ที่จบแล้ว")
        shot("33-completed")
        back()
        tap("ข้าวมันไก่ป้าแดง", "ในรายการออเดอร์")
        sees("ร้านรับออเดอร์", "หน้าติดตาม")
        shot("34-track")
        app.swipeUp(velocity: 900)
        shot("35-track-end")
        back()
        tab("หน้าแรก")
        app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "การแจ้งเตือน")).firstMatch.tap()
        sees("ก่อนหน้านี้", "แจ้งเตือน")
        sees("สลิปผ่านแล้ว", "แจ้งเตือน")
        sees("ร้านโอนคืนแล้ว", "แจ้งเตือน")
        shot("36-notifications")
    }

    /// ใบเสร็จ (Issue #217): รันหลัง testZOrders ที่กดได้รับอาหาร A111 แล้ว · A111 มีส่วนเพิ่มในแชทที่จ่ายแล้ว 15฿
    func testZReceipts() {
        launch()
        home()
        tab("บัญชี")
        button("ใบเสร็จ")
        sees("จ่ายเดือนนี้", "รายการใบเสร็จ")
        sees("115฿", "ยอดในรายการต้องรวมส่วนเพิ่มในแชท")
        shot("90-receipts")
        tapFirst("115฿")
        sees("เพิ่มในแชท", "ใบเสร็จ")
        sees("ส่วนลดโปรโมชัน", "ใบเสร็จ")
        shot("91-receipt")
        button("บันทึกรูป")
        let allow = XCUIApplication(bundleIdentifier: "com.apple.springboard").buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "Allow")).firstMatch
        if allow.waitForExistence(timeout: 8) { allow.tap() }
        XCTAssertTrue(app.staticTexts["บันทึกรูปแล้ว"].waitForExistence(timeout: 8), "บันทึกรูปแล้วไม่ขึ้นข้อความ")
        shot("92-receipt-saved")
        back()
        if any("คืนเงินแล้ว") != nil {
            tapFirst("คืนเงินแล้ว")
            sees("ร้านยกเลิก", "ใบเสร็จที่คืนเงินแล้ว")
            shot("93-receipt-refunded")
            back()
        }
        back()
        tab("แชท")
        tapFirst("ก๋วยเตี๋ยวเรือลุงชัย")
        sees("ดูใบเสร็จ", "การ์ดออเดอร์ที่จบแล้วในแชท")
        shot("94-chat-receipt")
        button("ดูใบเสร็จ")
        sees("จ่ายเมื่อ", "ใบเสร็จที่เปิดจากแชท")
        shot("94a-receipt-from-chat")
        launch(["-ktn.theme", "dark", "-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryXXXL"])
        home()
        tab("บัญชี")
        button("ใบเสร็จ")
        sees("115฿", "รายการใบเสร็จโหมดมืด")
        shot("95-receipts-dark")
        tapFirst("115฿")
        sees("เพิ่มในแชท", "ใบเสร็จโหมดมืด")
        shot("96-receipt-dark")
    }

    private func tapFirst(_ part: String) {
        let e = wait { app.buttons.matching(NSPredicate(format: "label CONTAINS %@", part)).allElementsBoundByIndex.first { $0.isHittable } }
        guard let e else { return XCTFail("ไม่เจอปุ่ม \(part)") }
        e.tap()
        sleep(2)
    }

    /// ออเดอร์เก่าที่ร้านแจ้งว่าไม่ได้รับเงิน: กล่องข้อพิพาทและปุ่มให้คะแนนต้องขึ้นเอง
    func testHistory() {
        launch()
        home()
        tab("ออเดอร์")
        button("ที่ผ่านมา")
        button("ก๋วยเตี๋ยวเรือลุงชัย")
        sees("ให้คะแนนร้านนี้", "ออเดอร์เก่า")
        sees("ร้านแจ้งว่าไม่ได้รับเงิน", "ออเดอร์เก่า")
        shot("37-history")
        app.swipeUp(velocity: 900)
        shot("38-history-end")
    }

    func testCart() {
        launch()
        home()
        // การ์ดร้าน = ปุ่มเต็มแถว หรือชื่อร้านในการ์ด (ตัวล่างสุด ไม่ใช่แถวยอดนิยม)
        func card() -> XCUIElement? {
            let named = NSPredicate(format: "label CONTAINS %@", "กะเพราตามสั่ง")
            let onScreen: (XCUIElement) -> Bool = { $0.exists && $0.frame.minX >= 0 && $0.frame.maxX <= self.app.frame.width }
            let rows = app.buttons.matching(named).allElementsBoundByIndex.filter { onScreen($0) && $0.frame.width > 200 }
            let names = rows.isEmpty ? app.staticTexts.matching(named).allElementsBoundByIndex.filter(onScreen) : rows
            return names.max { $0.frame.minY < $1.frame.minY }
        }
        for _ in 0 ..< 8 {
            if let c = card(), c.frame.maxY < app.frame.height - 170 { break }
            app.swipeUp(velocity: 600)
        }
        sleep(2)
        guard let shop = card() else {
            shot("39-no-shop")
            return XCTFail("ไม่เจอร้านในรายการ · เห็น: " + app.buttons.allElementsBoundByIndex.map(\.label).joined(separator: " | "))
        }
        shop.coordinate(withNormalizedOffset: CGVector(dx: 0.4, dy: 0.3)).tap()
        let add = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@ AND enabled == true", "เพิ่ม "))
        XCTAssertTrue(add.firstMatch.waitForExistence(timeout: 10), "หน้าร้านไม่ขึ้น")
        sleep(2)
        shot("40-shop")
        add.firstMatch.tap()
        sleep(2)
        shot("41-item")
        let put = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "ใส่ตะกร้า")).firstMatch
        if put.waitForExistence(timeout: 3) {
            // ข้อที่ต้องเลือกยังไม่เลือก = ปุ่มยังกดไม่ได้
            if !put.isEnabled, let o = any("ธรรมดา") { o.tap(); sleep(1) }
            put.tap()
        }
        sleep(2)
        shot("42-shop-cart")
        button("ดูตะกร้า")
        sleep(3)
        shot("43-cart")
        let send = app.buttons["ร้านส่ง"].firstMatch
        if send.exists {
            send.tap()
            sleep(2)
            shot("44-cart-delivery")
            if let pin = any("ปักหมุดที่ส่ง") ?? any("เปลี่ยน") ?? any("เลือก") { pin.tap(); sleep(5); shot("45-address") }
        }
    }

    /// หน้าร้าน → แผ่นรีวิว → ลากขึ้นสุดเป็นหน้ารายละเอียดร้าน · เข้าร้านจากเมนูในการ์ดหน้าแรก
    func testShopReviews() {
        launch()
        home()
        app.swipeUp(velocity: 500)
        tap("ข้าวมันไก่ต้ม", "ในการ์ดร้านหน้าแรก")
        sleep(2)
        button("ปิด")
        shot("46-shop-head")
        button("คะแนน")
        sees("อร่อย", "ป้ายในแผ่นรีวิว")
        shot("47-reviews")
        app.swipeUp(velocity: 1500)
        sees("รายละเอียดร้าน", "ลากแผ่นรีวิวขึ้นสุด")
        sleep(2)
        shot("48-info-reviews")
        app.swipeDown(velocity: 2500)
        sleep(1)
        sees("เวลาเปิดร้าน", "หน้ารายละเอียดร้าน")
        shot("49-info")
        app.swipeUp(velocity: 400)
        sleep(1)
        shot("49a-info-map")
    }

    /// แจ้งเตือนในเครื่องนี้ปิดอยู่: บอกชัดและมีปุ่มเปิด
    func testNotifySettings() {
        launch()
        home()
        tab("บัญชี")
        button("ตั้งค่า")
        button("การแจ้งเตือน")
        sees("เรื่องเงินคืนแจ้งเสมอ", "หน้าการแจ้งเตือน")
        shot("55-notify")
    }

    /// "สั่งจาก": ไม่ให้ตำแหน่ง = เลือกบนแผนที่เองได้ แล้วหน้าแรกใช้จุดนั้น
    func testPlacePin() {
        launch()
        home()
        button("สั่งจาก")
        // บัญชีทดสอบมีที่อยู่บันทึกไว้: เริ่มที่รายการนั้น
        sees("สั่งจากที่ไหน", "หน้าปักหมุด")
        shot("51-place")
        button("ตำแหน่งตอนนี้")
        sees("หาตำแหน่งไม่ได้", "เครื่องไม่ให้ตำแหน่ง")
        shot("52-place-denied")
        button("เลือกบนแผนที่เอง")
        sleep(3)
        sees("คุณอยู่ที่ไหน", "ปักหมุดเอง")
        shot("53-place-pin")
        let map = app.coordinate(withNormalizedOffset: CGVector(dx: 0.3, dy: 0.35))
        map.press(forDuration: 0.1, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.6, dy: 0.2)))
        sleep(2)
        shot("54-place-moved")
    }

    /// รันก่อนทุกข้อ (เรียงตามชื่อ): ข้ออื่นเข้าระบบแล้วเครื่องจำไว้
    func test1SignedOut() {
        launch(login: false, welcome: true)
        XCTAssertTrue(app.buttons["เข้าด้วย Google"].waitForExistence(timeout: 30), "หน้าเข้าระบบไม่ขึ้น")
        sleep(2)
        shot("50-login")
        button("ดูร้านก่อน")
        home()
        shot("51-signedout-home")
        tab("ออเดอร์")
        shot("52-signedout-orders")
        tab("บัญชี")
        shot("53-signedout-account")
    }

    /// หน้าก่อนใช้แอปครั้งแรก (แบบ docs/design/login): ข้อตกลง ชื่อเล่น พร้อมแล้ว
    func testFirstRunPages() {
        for (g, words) in [("terms", "ตกลงกันก่อนสั่ง"), ("profile", "ให้ร้านเรียกว่าอะไรดี"), ("done", "วันนี้กินอะไรดี")] {
            launch(["-ktn.gate", g])
            sees(words, g)
            sleep(2)
            shot("54-\(g)")
        }
    }

    /// ตัวหนังสือใหญ่สุดที่คนใช้ทั่วไปตั้ง: ปุ่มหลักต้องไม่ตกจอ
    func testLargeText() {
        launch(["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryXXXL"])
        home()
        shot("60-large-home")
        tab("จับฉลาก")
        shot("61-large-spin")
        tab("ออเดอร์")
        shot("62-large-orders")
        tab("บัญชี")
        shot("63-large-account")
    }
}
