import XCTest

/// หน้ามือถือตามแบบ MS-* / SR-*: เปิดทุกหน้าและทุกแผ่น ถ่ายภาพ แล้วลองรับหลายออเดอร์พร้อมกัน (รันจาก ios-shop/ci-phone.sh · ข้ามเองบน iPad)
final class PhoneTests: XCTestCase {
    private let app = XCUIApplication()
    private let shots = ProcessInfo.processInfo.environment["SHOTS"]

    override func setUpWithError() throws {
        try XCTSkipUnless(UIDevice.current.userInterfaceIdiom == .phone, "ทดสอบเฉพาะ iPhone")
        continueAfterFailure = true
    }

    private func open(_ page: String, as user: String = "shop1", _ extra: [String] = []) {
        app.terminate()
        app.launchArguments = ["-ktn.apiBase", "http://localhost:8787/api", "-ktn.open", page, "-ktn.demoEmail", user, "-ktn.demoPassword", "1234"] + extra
        app.launch()
    }

    private func shot(_ name: String) {
        sleep(1) // ให้ภาพเคลื่อนไหวจบก่อน
        let s = XCUIScreen.main.screenshot()
        if let shots { try? s.pngRepresentation.write(to: URL(fileURLWithPath: shots).appendingPathComponent(name + ".png")) }
        let a = XCTAttachment(screenshot: s)
        a.name = name
        a.lifetime = .keepAlways
        add(a)
    }

    private func button(_ part: String) -> XCUIElement { app.buttons.matching(NSPredicate(format: "label CONTAINS %@", part)).firstMatch }

    private func screen() -> String {
        func texts(_ s: XCUIElementSnapshot) -> [String] { (s.elementType == .staticText || s.elementType == .button ? [s.label] : []) + s.children.flatMap(texts) }
        let all = (try? app.snapshot()).map(texts) ?? []
        // หัวและท้ายจอ: แผ่นที่เปิดทับอยู่ท้ายรายการ
        return (all.count <= 80 ? all : all.prefix(40) + ["…"] + all.suffix(40)).joined(separator: " | ")
    }

    @discardableResult
    private func see(_ text: String, _ wait: TimeInterval = 40, file: StaticString = #filePath, line: UInt = #line) -> Bool {
        let e = app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", text)).firstMatch
        if e.waitForExistence(timeout: wait) { return true }
        XCTFail("ไม่เห็น \(text) · บนจอ: " + screen(), file: file, line: line)
        return false
    }

    /// แถวในรายการแชทที่อาจอยู่ล่างจอ (LazyVStack ยังไม่วาด = หาไม่เจอ)
    private func reach(_ text: String) {
        let e = app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", text)).firstMatch
        if e.waitForExistence(timeout: 15) { return }
        for _ in 0 ..< 6 where !e.exists { app.swipeUp(velocity: .slow) }
    }

    private func tap(_ e: XCUIElement, _ what: String, file: StaticString = #filePath, line: UInt = #line) {
        guard e.waitForExistence(timeout: 40) else { return XCTFail("ไม่เห็นปุ่ม \(what) · บนจอ: " + screen(), file: file, line: line) }
        for _ in 0 ..< 6 where !e.isHittable { app.swipeUp(velocity: .slow) }
        e.tap()
        usleep(700_000)
    }

    // MARK: - ออเดอร์

    /// วิดเจ็ตทุกแบบในหน้าเดียว
    func test0Widgets() {
        open("orders", ["-ktn.widgets", "YES"])
        shot("00-widgets")
        app.swipeUp(velocity: .fast)
        shot("00a-widgets-end")
    }

    /// แอปเก่ากว่าขั้นต่ำ: หน้าอัปเดตแทนทั้งแอป
    func test0Update() {
        open("orders", ["-ktn.minVersion", "99"])
        see("มีแอปร้านค้าเวอร์ชันใหม่")
        XCTAssertTrue(app.buttons["อัปเดตใน App Store"].exists)
        XCTAssertFalse(app.buttons["tab-ออเดอร์"].exists, "ยังใช้แอปเก่าต่อได้")
        shot("00b-update")
    }

    func test1Orders() {
        open("orders")
        see("#A113")
        shot("01-new")
        tap(button("ตัวเลือกอื่นของ #A113"), "จุดสามจุด")
        see("มีปัญหาอะไร")
        shot("02-problem")
        tap(app.buttons["กลับไปทำต่อ"], "กลับไปทำต่อ")
        tap(button("กำลังทำ "), "ช่องกำลังทำ")
        see("#A114")
        shot("03-cooking")
        tap(button("เปลี่ยน"), "เปลี่ยนคนส่ง")
        see("ใครไปส่ง")
        shot("04-assign")
        app.swipeDown(velocity: .fast)
        open("orders")
        tap(button("พร้อม "), "ช่องพร้อม")
        see("รหัสรับอาหาร")
        shot("05-ready")
        tap(button("เสร็จ"), "ช่องเสร็จ")
        see("ตั้งแต่")
        see("#A099")
        shot("06-done")
        open("slip=ci-t3")
        see("ชื่อผู้รับในรูปไม่ตรงกับบัญชีร้าน")
        see("· สั่ง ")
        see("แล้วหรือยัง")
        shot("45a-slip-cross")
        see("ขอให้โอนเพิ่ม")
        see("80฿")
        shot("07-slip")
        open("orders")
        tap(button("ขายหน้าร้าน"), "บวก")
        tap(button("เพิ่ม ข้าวมันไก่ต้ม"), "เพิ่มเมนู")
        shot("08-walkin")
    }

    // MARK: - หน้าอื่นของเจ้าของ

    func test2OwnerPages() {
        for (name, page, text) in [
            ("10-chats", "chat", "แอดมินกินแถวนี้"), ("11-room", "?chat=ci-o2", "#A102"), ("12-menu", "menu", "เพิ่มเมนู"), ("13-more", "more", "รายงานยอดขาย"),
            ("14-report", "report", "ขายดีวันนี้"), ("15-reviews", "reviews", "รอร้านตอบ"), ("16-staff", "staff", "เชิญคนใหม่"), ("17-setup", "settings", "วิธีรับ"),
            ("21-delete", "delete", "จะปิดถาวร"), ("22-blocked", "blocked", "ออเดอร์ที่ค้างอยู่ยังทำต่อ"),
        ] {
            open(page)
            see(text)
            shot(name)
        }
        open("menu")
        tap(app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "ข้าวมันไก่ต้ม")).firstMatch, "แถวเมนู")
        see("เปลี่ยนรูป", 8)
        shot("18-item")
        // วัตถุดิบสำเร็จรูป: แนะนำจากชื่อเมนู และเพิ่มจากหน้าเมนู
        tap(button("เลือกจากรายชื่อ"), "เลือกจากรายชื่อ")
        see("แนะนำสำหรับเมนูนี้")
        shot("18b-item-ingredients")
        open("menu")
        tap(button("จัดการวัตถุดิบและหมวด"), "จัดการวัตถุดิบและหมวด")
        tap(button("เพิ่มวัตถุดิบ"), "เพิ่มวัตถุดิบ")
        see("เนื้อสัตว์")
        tap(app.buttons["หมูกรอบ"], "หมูกรอบ")
        see("เลือกแล้ว 1 อย่าง")
        shot("18c-add-ingredients")
        open("more")
        tap(button("โอนคืน"), "เรื่องคืนเงิน")
        see("แนบสลิปโอนคืน")
        shot("19-refund")
        open("settings")
        tap(button("ข้อมูลร้าน"), "ข้อมูลร้าน")
        see("บันทึก")
        shot("20-shop-form")
    }

    /// กฎสโตร์: แจ้งลูกค้าให้ทีมงานจากห้องแชท
    func test2ReportCustomer() {
        open("?chat=ci-o2")
        // แตะที่ตำแหน่งปุ่มจริงบนแถบบน (ปุ่มเมนูบนแถบนำทาง ระบบทดสอบชอบพยายามเลื่อนหาก่อน)
        let flag = button("ตัวเลือกแชท")
        XCTAssertTrue(flag.waitForExistence(timeout: 40), "ไม่เห็นปุ่มธง · บนจอ: " + screen())
        sleep(2)
        flag.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
        see("บล็อกลูกค้า")
        shot("23-flag")
        tap(app.buttons["แจ้งทีมงาน"].firstMatch, "แจ้งทีมงาน")
        see("แชท 20 ข้อความล่าสุด")
        shot("24-report")
        tap(app.buttons["สั่งแล้วไม่จ่ายหรือไม่มารับ"].firstMatch, "เหตุผล")
        see("ส่งแล้ว ทีมงานจะตรวจ", 15)
    }

    /// เพิ่มเมนูจบในหน้าเดียว: ชื่อ ราคา วัตถุดิบแนะนำ แล้วบันทึก เมนูต้องขึ้นในรายการพร้อมวัตถุดิบ
    func test2AddMenu() {
        open("menu")
        tap(button("เพิ่มเมนู"), "เพิ่มเมนู")
        tap(app.textFields["ชื่อเมนู"].firstMatch, "ช่องชื่อเมนู")
        app.typeText("ผัดซีอิ๊วหมู")
        tap(app.textFields["ราคา"].firstMatch, "ช่องราคา")
        app.typeText("55")
        see("ลูกค้าเห็นแบบนี้")
        let pork = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "+ หมู")).firstMatch
        XCTAssertTrue(pork.waitForExistence(timeout: 20), "ไม่แนะนำวัตถุดิบจากชื่อเมนู")
        shot("18d-add-form")
        // ชิปอยู่หลังแป้นพิมพ์กับแถบปุ่มล่าง: เลื่อนขึ้นมาก่อน ไม่งั้นนิ้วไปโดนปุ่ม "เพิ่มเมนู"
        let bar = app.buttons["เพิ่มต่ออีกเมนู"].firstMatch
        for _ in 0 ..< 5 where pork.frame.maxY > bar.frame.minY - 8 {
            // ลากในตัวฟอร์มเท่านั้น กลางจอเป็นแป้นพิมพ์
            app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.42)).press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.2)))
            sleep(1)
        }
        tap(pork, "วัตถุดิบแนะนำ")
        XCTAssertTrue(app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "หมู")).firstMatch.waitForExistence(timeout: 10), "แตะวัตถุดิบแล้วไม่ถูกเลือก · บนจอ: " + screen())
        shot("18e-add-picked")
        tap(app.buttons["เพิ่มเมนู"].firstMatch, "ปุ่มเพิ่มเมนู")
        XCTAssertTrue(button("จัดการวัตถุดิบและหมวด").waitForExistence(timeout: 20), "บันทึกแล้วไม่กลับหน้าเมนู · บนจอ: " + screen())
        let row = button("ผัดซีอิ๊วหมู")
        for _ in 0 ..< 8 where !row.exists { app.swipeUp() }
        XCTAssertTrue(row.exists, "เมนูใหม่ไม่ขึ้นในรายการ · บนจอ: " + screen())
        shot("18f-added")
    }

    /// จัดหมวด แก้หลายเมนู และเลิกทำ
    func test2MenuTools() {
        open("menu")
        tap(button("จัดการวัตถุดิบและหมวด"), "จัดการวัตถุดิบและหมวด")
        tap(button("จัดหมวด"), "จัดหมวด")
        see("แตะเพื่อเพิ่ม")
        shot("18g-categories")
        tap(button("+ ของหวาน"), "หมวดของหวาน")
        see("0 เมนู", 15)
        tap(app.buttons["ของหวาน, 0 เมนู"].exists ? app.buttons["ของหวาน, 0 เมนู"] : button("ของหวาน"), "ชื่อหมวด")
        see("เปลี่ยนชื่อหมวด")
        shot("18h-rename")
        tap(app.buttons["ยกเลิก"].firstMatch, "ยกเลิก")
        tap(app.buttons["เสร็จ"].firstMatch, "เสร็จ")
        // เพิ่งปิดแผ่นจัดหมวด เมนูกำลังโหลดใหม่และอาจปิดรายการที่กางอยู่: รอให้นิ่งก่อน
        sleep(3)
        tap(button("จัดการวัตถุดิบและหมวด"), "จัดการวัตถุดิบและหมวด")
        tap(button("แก้หลายเมนู"), "แก้หลายเมนู")
        see("แตะเมนูที่จะแก้")
        tap(button("ข้าวมันไก่ต้ม"), "ข้าวมันไก่ต้ม")
        see("เลือกแล้ว 1 เมนู")
        shot("18i-bulk")
        tap(button("แก้ราคา"), "แก้ราคา")
        see("เมนูละกี่บาท")
        shot("18j-bulk-price")
        tap(button("ใช้ราคาใหม่"), "ใช้ราคาใหม่")
        see("แก้ราคา 1 เมนูแล้ว", 15)
        // ปุ่มอยู่แค่ 5 วินาที: กดก่อน ไม่แวะถ่ายภาพ
        app.buttons["เลิกทำ"].firstMatch.tap()
        see("40฿", 15)
    }

    /// โปรและโค้ด: สร้างโปร 3 ขั้น เตือนลดเกินครึ่ง และดูผลโค้ด
    func test2Deals() {
        open("promos")
        see("สร้างโปรโมชัน")
        shot("19b-promos")
        tap(button("สร้างโปรโมชัน"), "สร้างโปรโมชัน")
        tap(button("ซื้อครบลด"), "แบบซื้อครบลด")
        tap(app.textFields["ชื่อโปร"].firstMatch, "ช่องชื่อโปร")
        app.typeText("ครบลด")
        tap(app.textFields["ซื้อครบ (บาท)"].firstMatch, "ช่องซื้อครบ")
        app.typeText("100")
        tap(app.textFields["ลด (บาท)"].firstMatch, "ช่องลด")
        app.typeText("60")
        shot("19c-promo-form")
        tap(app.buttons["ต่อไป"].firstMatch, "ต่อไป")
        see("ลดเกินครึ่งราคา", 10)
        see("ซื้อครบ 100฿ ลด 60฿")
        shot("19d-promo-check")
        tap(app.buttons["ยกเลิก"].firstMatch, "ยกเลิก")
        tap(app.buttons["โค้ดส่วนลด"].firstMatch, "แท็บโค้ดส่วนลด")
        see("สร้างโค้ดใหม่")
        shot("19e-codes")
        tap(button("ดูผลโค้ด"), "ดูผลโค้ด")
        see("ใช้แล้ว")
        shot("19f-code-stats")
    }

    /// Token 3 การ์ด แล้วเปิดหน้าโปรโมทร้าน
    func test2Tokens() {
        open("tokens")
        see("ค่าบริการเดือนนี้")
        shot("19j-tokens")
        tap(app.buttons["คิดเงินยังไง"].firstMatch, "คิดเงินยังไง")
        see("ออเดอร์ที่ยกเลิกไม่นับ", 10)
        shot("19k-fee")
        tap(app.buttons["ปิด"].firstMatch, "ปิด")
        tap(button("ดูผลและปรับงบ"), "ดูผลและปรับงบ")
        see("ออเดอร์ต่อวัน")
        shot("19l-ads")
        XCTAssertFalse(button("เติม Token").exists, "แอปห้ามมีปุ่มเติม Token")
    }

    /// วันหยุด: เลือกพรุ่งนี้ หยุดบางช่วง ซ้ำ 4 สัปดาห์ แล้วลบ
    func test2Holidays() {
        open("holidays")
        see("หยุดแบบไหน")
        shot("19g-holidays")
        tap(app.buttons["พรุ่งนี้"].firstMatch, "พรุ่งนี้")
        tap(app.buttons["บางช่วงเวลา"].firstMatch, "บางช่วงเวลา")
        tap(app.buttons["4 สัปดาห์"].firstMatch, "4 สัปดาห์")
        see("ซ้ำ 4 สัปดาห์")
        shot("19h-holiday-form")
        tap(app.buttons["บันทึกวันหยุด"].firstMatch, "บันทึกวันหยุด")
        see("13:00–15:00")
        shot("19i-holiday-saved")
    }

    /// รูปในแชท: แถวเดียวไม่เกิน 3 ช่อง แตะแล้วปัดดูทุกรูป และรูปทั้งหมดในห้อง
    func test2ChatPhotos() {
        open("?chat=ci-o4")
        see("และอีก 2 รูป")
        shot("37e-photos-row")
        tap(button("รูปที่คุณส่ง"), "รูปในแชท")
        see("จาก 5")
        shot("37f-photo-open")
        app.swipeLeft()
        shot("37g-photo-next")
        tap(app.buttons["ปิด"].firstMatch, "ปิดรูป")
        tap(button("ตัวเลือกแชท"), "ตัวเลือกแชท")
        tap(app.buttons["รูปในแชท"].firstMatch, "รูปในแชท")
        shot("37h-photos-all")
    }

    /// ข้อความด่วนตามสถานะ แตะแล้วส่งเลย · สติกเกอร์ 12 แบบ
    func test2ChatStickers() {
        open("?chat=ci-o2")
        see("ใกล้เสร็จแล้ว")
        shot("37n-quick")
        tap(app.buttons["สติกเกอร์"].firstMatch, "ปุ่มสติกเกอร์")
        see("สติกเกอร์ ไม่เป็นไร")
        shot("37o-sticker-panel")
        tap(app.buttons["สติกเกอร์ กำลังทำ"].firstMatch, "สติกเกอร์ กำลังทำ")
        tap(app.buttons["ปิดสติกเกอร์"].firstMatch, "ปิดแผงสติกเกอร์")
        see("ส่งแล้ว")
        shot("37p-sticker-sent")
    }

    /// กดค้างที่ข้อความ: ตอบกลับ แล้วยกเลิกข้อความที่ส่งไป
    func test2ChatReply() {
        open("?chat=ci-o4")
        let input = app.textFields["พิมพ์ข้อความถึงลูกค้า"].firstMatch
        tap(input, "ช่องพิมพ์")
        app.typeText("ready soon")
        tap(app.buttons["ส่งข้อความ"].firstMatch, "ส่งข้อความ")
        see("ส่งแล้ว")
        let first = app.staticTexts["ready soon"].firstMatch
        first.press(forDuration: 1.2)
        see("ยกเลิกข้อความ")
        shot("37i-message-menu")
        tap(app.buttons["ตอบกลับ"].firstMatch, "ตอบกลับ")
        see("ตอบกลับข้อความของคุณ")
        tap(input, "ช่องพิมพ์")
        app.typeText("two")
        shot("37j-reply-bar")
        tap(app.buttons["ส่งข้อความ"].firstMatch, "ส่งข้อความ")
        see("ตอบกลับ คุณ: ready soon")
        shot("37k-replied")
        app.staticTexts["two"].firstMatch.press(forDuration: 1.2)
        tap(app.buttons["ยกเลิกข้อความ"].firstMatch, "ยกเลิกข้อความในเมนู")
        see("ลูกค้าอาจอ่านไปแล้ว")
        shot("37l-unsend-ask")
        tap(app.buttons["ยกเลิกข้อความ"].firstMatch, "ยืนยันยกเลิกข้อความ")
        see("คุณยกเลิกข้อความแล้ว")
        shot("37m-unsent")
    }

    /// tmp: หาสาเหตุที่แตะบรรทัดหมายเหตุแล้วไม่เปิด
    func testDiag() {
        var out: [String] = []
        let remove = app.buttons["ลบออก"].firstMatch
        let line = button("ใส่ในออเดอร์แล้ว: สวัสดีค่ะ")
        let toast = app.staticTexts["ใส่ในออเดอร์แล้ว"].firstMatch
        func look(_ t0: Date, _ tag: String) {
            out.append("\(tag) t=\(String(format: "%.1f", Date().timeIntervalSince(t0))) line=\(line.exists ? "\(line.frame)" : "-") hit=\(line.exists && line.isHittable) toast=\(toast.exists ? "\(toast.frame)" : "-") sticker=\(app.buttons["สติกเกอร์"].firstMatch.frame) chip=\(app.buttons["กำลังทำให้อยู่"].firstMatch.frame)")
        }
        for round in 0 ..< 8 {
            open("?chat=ci-o2", as: "shop1", ["-ktn.oldNote", round % 2 == 0 ? "YES" : "NO"])
            let said = app.staticTexts["สวัสดีค่ะ ขอน้ำจิ้มเพิ่มได้ไหมคะ"].firstMatch
            _ = said.waitForExistence(timeout: 15)
            for _ in 0 ..< 4 where !said.isHittable { app.swipeDown(velocity: .slow) }
            said.press(forDuration: 1.2)
            tap(app.buttons["ใส่ในออเดอร์"].firstMatch, "เมนู")
            see("ใส่ฟรี")
            tap(button("ทั้งออเดอร์"), "ทั้งออเดอร์")
            app.buttons["ใส่ฟรี"].firstMatch.tap()
            let t0 = Date()
            _ = line.waitForExistence(timeout: 10)
            for _ in 0 ..< 20 where app.buttons["ใส่ฟรี"].firstMatch.exists { usleep(100_000) }
            let mode = round % 2
            look(t0, "R\(round) \(mode == 0 ? "SWIPE" : "JUMP")")
            if mode == 0 {
                shot("diag")
                var n = 0
                for _ in 0 ..< 6 where !line.isHittable { app.swipeUp(velocity: .slow); n += 1 }
                look(t0, "swiped\(n)")
            } else {
                tap(app.buttons["ไปข้อความล่าสุด"].firstMatch, "ไปข้อความล่าสุด")
                look(t0, "jumped")
            }
            line.tap()
            var ok = remove.waitForExistence(timeout: 6)
            out.append("tap1=\(ok)")
            if !ok {
                look(t0, "after1")
                shot("diag-\(round)-a")
                line.tap()
                ok = remove.waitForExistence(timeout: 6)
                out.append("tap2=\(ok)")
            }
            if !ok {
                look(t0, "after2")
                line.coordinate(withNormalizedOffset: .init(dx: 0.5, dy: 0.5)).tap()
                ok = remove.waitForExistence(timeout: 6)
                out.append("coord3=\(ok)")
            }
            if !ok {
                app.swipeUp(velocity: .slow)
                look(t0, "swiped")
                line.tap()
                ok = remove.waitForExistence(timeout: 6)
                out.append("tap4=\(ok)")
            }
            if !ok {
                open("?chat=ci-o2")
                _ = line.waitForExistence(timeout: 15)
                look(t0, "reopened")
                line.tap()
                ok = remove.waitForExistence(timeout: 6)
                out.append("tap5=\(ok)")
            }
            if ok { remove.tap(); sleep(2) }
        }
        XCTFail("DIAG " + out.joined(separator: " ; "))
    }

    /// กดค้างที่ข้อความลูกค้า ใส่เป็นหมายเหตุในออเดอร์ แล้วแก้และลบ
    func test2ChatNotes() {
        open("?chat=ci-o2")
        let said = app.staticTexts["สวัสดีค่ะ ขอน้ำจิ้มเพิ่มได้ไหมคะ"].firstMatch
        XCTAssertTrue(said.waitForExistence(timeout: 10), "ไม่พบข้อความของลูกค้า")
        for _ in 0 ..< 4 where !said.isHittable { app.swipeDown(velocity: .slow) }
        said.press(forDuration: 1.2)
        tap(app.buttons["ใส่ในออเดอร์"].firstMatch, "ใส่ในออเดอร์ในเมนู")
        see("ใส่ในออเดอร์ #A102")
        see("หมายเหตุไม่เปลี่ยนราคา")
        see("ใส่ฟรี") // ข้อความขอเพิ่มของ: เลือกใส่ฟรีหรือเก็บเงินเพิ่ม
        shot("37q-note-form")
        tap(button("ทั้งออเดอร์"), "ทั้งออเดอร์")
        tap(app.buttons["ใส่ฟรี"].firstMatch, "ใส่ฟรี")
        let line = button("ใส่ในออเดอร์แล้ว: สวัสดีค่ะ")
        XCTAssertTrue(line.waitForExistence(timeout: 10), "ไม่มีบรรทัดในแชท")
        // แผ่นใส่หมายเหตุต้องปิดสนิทก่อน ไม่อย่างนั้นการแตะไปโดนแผ่นที่กำลังปิด
        for _ in 0 ..< 20 where app.buttons["ใส่ฟรี"].firstMatch.exists { usleep(250_000) }
        XCTAssertFalse(app.buttons["ใส่ฟรี"].firstMatch.exists, "ใส่แล้วแผ่นต้องปิดเอง")
        shot("37r-note-line")
        tap(line, "บรรทัดหมายเหตุ")
        see("ลบออก")
        shot("37s-note-edit")
        tap(app.buttons["ลบออก"].firstMatch, "ลบออก")
        for _ in 0 ..< 20 where line.exists { usleep(500_000) }
        XCTAssertFalse(line.exists, "ลบแล้วบรรทัดในแชทต้องหาย")
    }

    /// กดเรียกลูกค้าผิด: มีแถบนับถอยหลัง ย้อนแล้วใบเดิมกลับมาช่องกำลังทำ
    func test2OrderUndo() {
        open("orders")
        tap(button("กำลังทำ "), "ช่องกำลังทำ")
        tap(button("เรียกลูกค้า"), "เรียกลูกค้า")
        see("แจ้งลูกค้าในอีก", 8)
        shot("37z-undo-bar")
        let back = app.buttons["ย้อนกลับ"].firstMatch
        XCTAssertTrue(back.waitForExistence(timeout: 5), "ไม่มีปุ่มย้อนกลับ")
        back.tap()
        see("ยังไม่ได้แจ้งลูกค้า", 10)
        shot("37za-undone")
        tap(button("กำลังทำ "), "ช่องกำลังทำ")
        see("เรียกลูกค้า")
    }

    /// เก็บเงินเพิ่มด้วย QR: ใส่จำนวนเงิน ส่งในแชท แล้วยกเลิก
    func test2ChatCharge() {
        open("?chat=ci-o2")
        tap(app.buttons["เปิดเมนู"], "เปิดแผงเมนู")
        tap(button("เก็บเงินเพิ่ม"), "เก็บเงินเพิ่ม")
        see("ออเดอร์ #A102")
        for k in ["6", "0", "0"] { tap(app.buttons[k].firstMatch, "แป้น \(k)") }
        see("เก็บได้ไม่เกิน 500฿ ต่อครั้ง")
        for _ in 0 ..< 3 { tap(app.buttons["ลบตัวท้าย"], "ลบตัวท้าย") }
        for k in ["3", "5"] { tap(app.buttons[k].firstMatch, "แป้น \(k)") }
        shot("37t-charge-pad")
        tap(app.buttons["ส่ง QR 35฿ ในแชท"], "ส่ง QR")
        see("รอลูกค้าจ่าย")
        shot("37u-charge-sent")
        tap(app.buttons["ยกเลิก"].firstMatch, "ยกเลิกการเก็บเงินเพิ่ม")
        see("ร้านยกเลิกการเก็บเงินเพิ่ม")
        shot("37v-charge-cancelled")
    }

    /// ลูกค้าแนบสลิปส่วนเพิ่มแล้ว: ถามก่อนบอกว่าไม่พบเงิน และยืนยันได้
    func test2ChatChargeSlip() {
        open("?chat=ci-o4")
        see("รอเช็กเงิน")
        see("สลิปของลูกค้า")
        let miss = app.buttons["ไม่พบเงินเข้า"].firstMatch
        for _ in 0 ..< 3 where !miss.isHittable { app.swipeDown(velocity: .slow) }
        shot("37w-charge-check")
        tap(miss, "ไม่พบเงินเข้า")
        see("เช็กในแอปธนาคารก่อน")
        shot("37x-charge-missing")
        tap(app.buttons["กลับไปเช็ก"].firstMatch, "กลับไปเช็ก")
        tap(app.buttons["ได้รับเงินแล้ว"].firstMatch, "ได้รับเงินแล้ว")
        see("จ่ายเพิ่มแล้ว 35฿")
        shot("37y-charge-paid")
    }

    /// แผงเมนู ＋ ในแชทลูกค้า: 7 ปุ่ม แจ้งเวลา และเสนอเมนูแทนราคาเท่ากัน
    func test2ChatPanel() {
        open("?chat=ci-o2")
        tap(app.buttons["เปิดเมนู"], "เปิดแผงเมนู")
        see("จุดรับของ")
        shot("37-chat-panel")
        tap(button("แจ้งเวลา"), "แจ้งเวลา")
        shot("37b-chat-eta")
        tap(app.buttons["10 นาที"], "10 นาที")
        see("อาหารเสร็จในอีกประมาณ 10 นาที")
        tap(app.buttons["เปิดเมนู"], "เปิดแผงเมนู")
        tap(button("เสนอเมนูแทน"), "เสนอเมนูแทน")
        tap(app.buttons["ข้าวมันไก่ผสม ×1"], "รายการที่หมด") // ชื่อเต็ม: การ์ดออเดอร์ในแชทมีชื่อเมนูนี้ด้วย
        see("ลูกค้าต้องกดตกลงก่อน")
        shot("37c-chat-swap")
        tap(app.buttons["ข้าวมันไก่สับ"], "เมนูที่เสนอแทน")
        see("รอลูกค้าตอบ")
        shot("37d-chat-swap-sent")
    }

    /// สถานะร้าน: ปิดรับชั่วคราวแล้วขึ้นแถบเตือน เปิดกลับได้ · แท็บแจ้งเตือน · ปุ่มแชทกับแอดมิน
    func test2ShopStatus() {
        open("orders")
        tap(app.buttons["shop-status"], "สถานะร้าน")
        see("ปิดรับออเดอร์ชั่วคราว")
        see("ปิดร้าน")
        shot("30-status-sheet")
        tap(button("ปิดรับออเดอร์ชั่วคราว"), "ปิดรับออเดอร์ชั่วคราว")
        see("จนกว่าจะกดเปิดเอง")
        shot("31-status-paused")
        tap(app.buttons["เปิดรับออเดอร์"], "เปิดรับออเดอร์บนแถบเตือน")
        XCTAssertTrue(app.buttons["shop-status"].label.contains("เปิดรับ") || app.buttons["shop-status"].label.contains("ปิดร้าน"), "กดเปิดแล้วยังขึ้นปิดชั่วคราว")
        tap(app.buttons["tab-แจ้งเตือน"], "แท็บแจ้งเตือน")
        see("เก็บไว้ 30 วัน")
        shot("32-alerts")
        tap(app.buttons["ตั้งค่าการเด้งเตือน"].firstMatch, "ตั้งค่าการเด้งเตือน")
        see("กันพลาดออเดอร์", 10)
        shot("32a-alert-setup")
        tap(app.buttons["ปิด"].firstMatch, "ปิด")
        open("chat")
        tap(button("แชทกับแอดมิน"), "แชทกับแอดมิน")
        // ไม่มีเคสเปิด: ให้ดาวเคสก่อน แล้วเลือกเรื่องก่อนถึงพิมพ์ได้ · แผงเมนู 6 ปุ่ม
        see("แอดมินช่วยได้ดีแค่ไหน")
        see("อยากให้ช่วยเรื่องอะไร")
        shot("33-admin-chat")
        tap(button("เงินและสลิป"), "หัวข้อเงินและสลิป")
        tap(button("ลูกค้าโอนมาไม่ครบ"), "คำถามโอนไม่ครบ")
        see("เช็กยอดที่เข้าจริง")
        shot("34-admin-help")
        tap(app.buttons["คุยกับแอดมิน"], "คุยกับแอดมิน")
        tap(app.buttons["เปิดเมนู"], "เปิดแผงเมนู")
        see("ให้ทีมช่วยตั้งค่า")
        shot("35-admin-panel")
        tap(button("ขอให้โทรกลับ"), "ขอให้โทรกลับ")
        see("ช่วงเช้า")
        shot("36-admin-callback")
        // การ์ดขอสิทธิ์ช่วยตั้งค่า: กดอนุญาตในแชทได้เลย แล้วการ์ดบอกผล
        tap(app.buttons["ปิด"].firstMatch, "ปิด")
        tap(app.buttons["ปิดเมนู"], "ปิดแผงเมนู")
        see("คำขอเข้าช่วยตั้งค่าร้าน")
        if !app.buttons["อนุญาต"].isHittable { app.swipeDown() }
        shot("37-grant-card")
        tap(app.buttons["อนุญาต"], "อนุญาต")
        see("อนุญาตแล้ว ใช้ได้ถึง")
        shot("38-grant-allowed")
    }

    /// ลูกค้าเขียนมาก่อนจ่าย: อยู่ในรายการแชทพร้อมป้าย เปิดแล้วตอบได้ แต่ไม่อยู่หน้าออเดอร์ · ยังไม่จ่ายและไม่ได้เขียน = ไม่เห็น
    func test2UnpaidChat() {
        open("chat")
        reach("#U301")
        see("#U301")
        see("#U303")
        XCTAssertTrue(button("#U301").label.contains("ยังไม่จ่าย"), "ไม่มีป้ายยังไม่จ่าย")
        XCTAssertTrue(button("#U303").label.contains("ยกเลิกแล้ว"), "ไม่มีป้ายยกเลิกแล้ว")
        XCTAssertFalse(button("#U302").exists, "ออเดอร์ที่ยังไม่จ่ายและไม่ได้เขียนมาต้องไม่ขึ้นในแชท")
        shot("10-chats-unpaid")
        open("?chat=ci-u1")
        see("ยังมีน่องไก่เหลือไหมครับ")
        see("ยังไม่จ่าย")
        XCTAssertTrue(app.descendants(matching: .any).matching(NSPredicate(format: "placeholderValue CONTAINS %@", "พิมพ์ข้อความ")).firstMatch.waitForExistence(timeout: 10), "ตอบลูกค้าไม่ได้")
        shot("11-room-unpaid")
        open("orders")
        see("#A113")
        XCTAssertFalse(app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", "#U30")).firstMatch.exists, "ออเดอร์ที่ยังไม่จ่ายต้องไม่ขึ้นหน้าออเดอร์")
    }

    /// ลูกค้าถามก่อนสั่ง: ป้าย "ยังไม่สั่ง" ในรายการ บอกว่าลูกค้าพิมพ์ล่าสุด เปิดแล้วตอบได้
    func test2AskChat() {
        open("chat")
        reach("ยังไม่สั่ง")
        see("ยังไม่สั่ง")
        see("ลูกค้า: วันนี้เปิดถึงกี่โมง")
        shot("10a-chats-ask")
        open("?ask=ci-a1")
        see("ถามก่อนสั่ง")
        let field = app.descendants(matching: .any).matching(NSPredicate(format: "placeholderValue == %@", "พิมพ์ข้อความถึงลูกค้า")).firstMatch
        XCTAssertTrue(field.waitForExistence(timeout: 10), "หาช่องพิมพ์ไม่เจอ")
        field.tap()
        field.typeText("ok")
        tap(button("ส่งข้อความ"), "ส่งข้อความ")
        see("ส่งแล้ว")
        shot("11a-ask-room")
        // ลบแชทฝั่งร้าน: ถามก่อน แล้วหายจากรายการ
        let more = button("ตัวเลือกแชท")
        XCTAssertTrue(more.waitForExistence(timeout: 10), "ไม่เห็นปุ่มตัวเลือกแชท")
        // แป้นพิมพ์เปิดอยู่ เมนูบางครั้งปิดเองก่อนกดทัน: เปิดใหม่ได้ 3 รอบ
        let asked = app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", "ลูกค้ายังเห็นข้อความเดิม")).firstMatch
        for _ in 0 ..< 3 where !asked.exists {
            more.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
            sleep(1)
            let delete = app.buttons["ลบแชท"].firstMatch
            if delete.waitForExistence(timeout: 5), delete.isHittable { delete.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap() }
            _ = asked.waitForExistence(timeout: 5)
        }
        see("ลูกค้ายังเห็นข้อความเดิม")
        shot("11b-delete")
        tap(app.buttons["ลบแชท"].firstMatch, "ยืนยันลบแชท")
        see("ลบแชทแล้ว", 15)
        open("chat")
        reach("#U301")
        see("#U301")
        XCTAssertFalse(app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", "ยังไม่สั่ง")).firstMatch.exists, "ลบแล้วยังเห็นแชทในรายการ")
    }

    // MARK: - ตามสิทธิ์

    /// ภาพทั้งจอ ใช้ตอนที่แอปไม่ได้อยู่หน้า
    private func screen(_ name: String) {
        guard let dir = ProcessInfo.processInfo.environment["SHOTS"] else { return }
        try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: dir).appendingPathComponent(name + ".png"))
    }

    func test3Staff() {
        open("orders", as: "shop4")
        see("หน้าร้าน/ครัว")
        XCTAssertFalse(app.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", "วันนี้ ")).firstMatch.exists, "หน้าร้านต้องไม่เห็นยอดขาย")
        shot("30-front-orders")
        open("menu", as: "shop4")
        see("แตะวัตถุดิบที่หมด")
        XCTAssertFalse(button("เพิ่มเมนู").exists, "หน้าร้านต้องแก้เมนูไม่ได้")
        shot("31-front-sold")
        open("more", as: "shop4")
        see("ออกจากร้านนี้")
        shot("32-front-me")
        open("delete", as: "shop4")
        see("ให้เอง งานส่ง")
        see("เพื่อยืนยัน")
        shot("32b-front-delete")
        open("orders", as: "shop5")
        see("งานส่งของฉัน")
        see("นำทาง")
        XCTAssertFalse(app.buttons["tab-เมนู"].exists, "คนส่งต้องไม่เห็นเมนู")
        XCTAssertTrue(app.buttons["tab-แชท"].exists, "คนส่งมีแท็บแชท")
        shot("33-jobs")
        tap(app.switches["รับงานส่ง"].firstMatch, "สวิตช์รับงานส่ง")
        see("ปิดรับงานอยู่", 10)
        shot("33b-off-duty")
        tap(app.switches["รับงานส่ง"].firstMatch, "สวิตช์รับงานส่ง")
        see("เปิดรับงานอยู่", 10)
        tap(button("กำลังส่ง"), "งานที่กำลังส่ง")
        see("เปิดแอปแผนที่")
        sleep(3)
        shot("34-job")
        tap(button("ส่งถึงแล้ว"), "ปุ่มส่งถึงแล้ว")
        see("จบงานโดยไม่มีรูป")
        see("เลือกจากเครื่อง")
        shot("34b-deliver-photo")
        app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.08)).tap()
        // แจ้งเตือนสดของคนส่ง: เกาะแบบย่อและแบบขยาย
        XCUIDevice.shared.press(.home)
        sleep(3)
        screen("34a-live-compact")
        XCUIApplication(bundleIdentifier: "com.apple.springboard").coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.035)).press(forDuration: 1.4)
        sleep(1)
        screen("34b-live-expanded")
        XCUIDevice.shared.press(.home)
        app.activate()
        sleep(2)
        tap(button("ถึงแล้ว เรียกลูกค้ามารับ"), "เรียกลูกค้า")
        see("เรียกลูกค้าแล้ว", 10)
        shot("34c-called")
        tap(button("แชท"), "แชทของงาน")
        see("แตะเพื่อส่งเลย")
        shot("35-job-chat")
        open("more", as: "shop5")
        see("ออกจากร้านนี้")
        shot("36-courier-me")
    }

    // MARK: - ออเดอร์ใหม่หลายใบ

    /// A111 A112 จ่ายครบ · A113 สลิปขาด (A101 เข้าครัวแล้วใน ci-phone.sh)
    func test4AcceptMany() {
        open("orders", ["-ktn.newOrder", "YES"])
        see("ออเดอร์ใหม่")
        see("รับพร้อมกัน 2 ใบ")
        shot("40-many")
        sleep(7) // ต้องดังซ้ำเองระหว่างนี้
        app.swipeUp(velocity: .slow)
        shot("41-many-bottom")
        tap(button("รับพร้อมกัน 2 ใบ"), "รับพร้อมกัน")
        see("รับแล้ว 2 ใบ เหลือตรวจสลิป 1")
        shot("42-accepted")
        // ย้อนทีละใบแล้วรับใหม่: หลังบ้านต้องได้ครบเหมือนเดิม (ci-shop-verify.sh rush)
        see("แจ้งลูกค้าในอีก")
        see("ย้อนทั้งหมด")
        shot("42a-undo-many")
        XCTAssertFalse(button("รับพร้อมกัน").exists, "รับแล้วหน้าออเดอร์ใหม่ต้องปิด")
    }

    /// ใบเดียวที่สลิปขาด (หน้าร้าน) แล้วกดดูทีหลัง
    func test5Later() {
        open("orders", as: "shop4", ["-ktn.newOrder", "YES"])
        see("ดูทีหลัง")
        shot("43-left")
        tap(app.buttons["ดูทีหลัง"], "ดูทีหลัง")
        XCTAssertTrue(app.buttons["tab-ออเดอร์"].waitForExistence(timeout: 5), "ปิดหน้าออเดอร์ใหม่แล้วต้องกลับมาหน้าเดิม")
        tap(app.buttons["tab-แชท"], "แท็บแชท")
        XCTAssertTrue(app.buttons["tab-แชท"].isSelected, "สลับแท็บไม่ได้")
    }

    /// ใบเดียวที่จ่ายครบ (ร้าน shop2): กดรับจากหน้าเต็มจอ
    func test6Single() {
        open("orders", as: "shop2", ["-ktn.newOrder", "YES"])
        see("รับออเดอร์ เริ่มทำ")
        shot("44-single")
        tap(button("รับออเดอร์ เริ่มทำ"), "รับออเดอร์")
        see("รับ #B201 แล้ว")
        shot("45-single-accepted")
    }

    /// ตรวจสลิปแล้วกดรับ → ไปช่องกำลังทำ
    func test7Slip() {
        open("slip=ci-t3")
        see("ชื่อผู้รับในรูปไม่ตรงกับบัญชีร้าน")
        see("· สั่ง ")
        see("แล้วหรือยัง")
        shot("45a-slip-cross")
        tap(button("เงินเข้าครบแล้ว"), "เงินเข้าครบแล้ว")
        see("รับ #A113 แล้ว")
        XCTAssertTrue(app.buttons["tab-ออเดอร์"].waitForExistence(timeout: 5), "รับจากหน้าสลิปแล้วต้องกลับหน้าออเดอร์")
    }

    /// ลูกค้าแจ้งว่ายังไม่ได้เงินคืน: กล่องต้องขึ้น และกดยินยอมให้แอดมินดูสลิปได้
    func test8Dispute() {
        open("refunds")
        see("แอดมินกำลังตรวจเรื่องนี้")
        shot("46-dispute")
        tap(button("ยินยอมให้แอดมินดูสลิป"), "ยินยอมให้แอดมินดูสลิป")
        tap(app.buttons["ยินยอม"], "ยินยอม")
        see("ยินยอมให้แอดมินดูสลิปแล้ว")
        shot("47-dispute-shared")
    }
}
