import XCTest

/// กดปุ่มจริงในแอปร้านค้า ต่อกับหลังบ้านในเครื่อง (รันใน GitHub Actions) · ผลที่บันทึกตรวจด้วย scripts/ci-shop-verify.sh
final class FlowTests: XCTestCase {
    private let app = XCUIApplication()

    override func setUp() { continueAfterFailure = false }

    private func open(_ page: String) {
        app.terminate()
        app.launchArguments = ["-ktn.apiBase", "http://localhost:8787/api", "-ktn.open", page, "-ktn.demoEmail", "shop1", "-ktn.demoPassword", "1234"]
        app.launch()
    }

    private func button(_ part: String) -> XCUIElement {
        app.buttons.matching(NSPredicate(format: "label CONTAINS %@", part)).firstMatch
    }

    /// รอให้ปุ่มขึ้น เลื่อนลงหาถ้าอยู่นอกจอ แล้วกด
    private func tap(_ part: String, file: StaticString = #filePath, line: UInt = #line) {
        let b = button(part)
        if !b.waitForExistence(timeout: 8) {
            for _ in 0 ..< 12 where !b.exists { app.swipeUp(velocity: .slow) }
        }
        if !b.exists { dump("หาไม่เจอ \(part)") }
        XCTAssertTrue(b.exists, "หาปุ่มไม่เจอ: \(part)", file: file, line: line)
        for _ in 0 ..< 6 where !b.isHittable { app.swipeUp(velocity: .slow) }
        b.tap()
    }

    /// พิมพ์ข้อความที่เห็นบนจอลง log (รวมข้อความแจ้งผล) · อ่านจอครั้งเดียว: ข้อความที่หายไประหว่างอ่าน (แถบแจ้งผล) ไม่ทำให้เทสต์ล้ม
    private func dump(_ name: String) {
        func texts(_ e: XCUIElementSnapshot) -> [String] {
            (e.elementType == .staticText || e.elementType == .button ? [e.label] : []) + e.children.flatMap(texts)
        }
        print("FLOW screen \(name): " + ((try? app.snapshot()).map(texts) ?? ["อ่านจอไม่ได้"]).joined(separator: " | "))
    }

    /// สลิปอ่านยอดไม่ได้ ต้องเปิดดูก่อนรับ → รับแล้วไปอยู่ช่องกำลังทำ → เรียกลูกค้า
    func test1ConfirmPaymentAndFinish() {
        open("orders")
        tap("ตรวจสลิป")
        tap("เงินเข้าครบแล้ว เริ่มทำ")
        sleep(3)
        dump("หลังยืนยันเงิน")
        sleep(9) // แถบ "แจ้งลูกค้าในอีก 10 วินาที" หายไปก่อน
        tap("เรียกลูกค้า")
        sleep(4)
    }

    func test2Chat() {
        open("?chat=ci-o2")
        tap("รับคำขอ")
        sleep(3)
        dump("หลังรับคำขอ")
        let field = app.descendants(matching: .any).matching(NSPredicate(format: "placeholderValue == %@", "พิมพ์ข้อความถึงลูกค้า")).firstMatch
        XCTAssertTrue(field.waitForExistence(timeout: 10), "หาช่องพิมพ์ไม่เจอ")
        field.tap()
        field.typeText("Flow test")
        tap("ส่งข้อความ")
        sleep(4)
    }

    func test3Walkin() {
        open("orders")
        tap("ขายหน้าร้าน")
        tap("เพิ่ม ข้าวมันไก่ต้ม")
        let issue = app.buttons["ออกคิว"]
        XCTAssertTrue(issue.waitForExistence(timeout: 5), "หาปุ่มออกคิวไม่เจอ")
        issue.tap()
        sleep(3)
        dump("หลังออกคิว")
    }

    func test4SoldOut() {
        open("menu")
        let sell = app.switches.matching(NSPredicate(format: "label BEGINSWITH %@ AND value == '1'", "ขาย ")).firstMatch
        XCTAssertTrue(sell.waitForExistence(timeout: 12), "หาสวิตช์เปิดขายไม่เจอ")
        sell.tap()
        sleep(4)
    }
}
