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

    func test1ConfirmPaymentAndFinish() {
        open("orders")
        tap("เงินเข้าแล้ว · เริ่มทำ")
        sleep(3)
        dump("หลังยืนยันเงิน")
        open("orders") // กลับไปบนสุดของหน้า แท็บสถานะอยู่ด้านบน
        tap("กำลังทำ ")
        tap("ทำเสร็จ · เรียกลูกค้า")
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

    func test4SoldOut() {
        open("menu")
        tap("มีขาย แตะเมื่อหมด")
        sleep(4)
    }

    func test3Walkin() {
        open("orders")
        tap("+ ออกคิว")
        tap("เพิ่ม ข้าวมันไก่ต้ม")
        tap("ออกเลขคิว")
        sleep(3)
        dump("หลังออกคิว")
    }

    /// lab: เปิดหน้าแชทซ้ำ ๆ ดูว่ามีครั้งไหนเปิดไม่ขึ้น
    func testLabOpen() {
        for i in 1 ... 12 {
            let room = i % 2 == 1
            let t0 = Date()
            open(room ? "?chat=ci-o2" : "chat")
            let e = room ? app.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", "ขอน้ำจิ้มเพิ่ม")).firstMatch : app.buttons.matching(NSPredicate(format: "label CONTAINS %@", "A102")).firstMatch
            let ok = e.waitForExistence(timeout: 15)
            print("FLOW screen LAB \(i) \(room ? "room" : "list") ok=\(ok) \(Int(Date().timeIntervalSince(t0)))s")
            if !ok {
                dump("LAB-MISS \(i)")
                try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: ProcessInfo.processInfo.environment["SHOTS"]! + "/miss\(UIDevice.current.userInterfaceIdiom == .pad ? "pad" : "phone")\(i).png"))
                sleep(10)
                dump("LAB-MISS later \(i)")
            }
        }
    }
}
