import XCTest

/// หน้าต่างตอนเปิดแอป แถบปักหมุด และชุดการ์ดที่แอดมินตั้ง · ข้อมูล: seed-ci-home.sql · รันแยกหลัง PhoneTests (SUITE=HomeExtrasTests)
final class HomeExtrasTests: XCTestCase {
    private let app = XCUIApplication()
    private let shots = ProcessInfo.processInfo.environment["SHOTS"]

    private func shot(_ name: String) {
        XCTAssertEqual(app.state, .runningForeground, "แอปปิดเองที่ \(name)")
        if let shots { try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: shots).appendingPathComponent(name + ".png")) }
    }

    private func open() {
        app.terminate()
        // มีออเดอร์ค้าง = ไม่ขึ้นหน้าต่าง จึงดูแบบยังไม่เข้าสู่ระบบ · ส่งค่า ktn.opened ทับ = ไม่ใช่การเปิดครั้งแรก
        app.launchArguments = ["-ktn.origin", "http://localhost:8787", "-ktn.welcome", "YES", "-ktn.signedOut", "YES", "-ktn.opened", "YES"]
        app.launch()
        let no = XCUIApplication(bundleIdentifier: "com.apple.springboard").buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "Don")).firstMatch
        if no.waitForExistence(timeout: 5) { no.tap() }
    }

    func testHomeExtras() throws {
        try XCTSkipIf(UIDevice.current.userInterfaceIdiom == .pad, "หน้ามือถือ")
        continueAfterFailure = false
        // รูปโหลดไม่ทัน 3 วินาที = ไม่ขึ้นรอบนั้นตามกติกา (เครื่องจำลองที่เพิ่งล้างช้ามาก) จึงเปิดใหม่ได้ถึง 3 ครั้ง
        var up = false
        for _ in 0 ..< 3 where !up { open(); up = app.buttons["เก็บโค้ด"].waitForExistence(timeout: 30) }
        if !up { shot("70-no-popup") }
        XCTAssertTrue(up, "หน้าต่างตอนเปิดแอปไม่ขึ้น")
        sleep(1)
        shot("70-popup")
        app.buttons["ปิด"].firstMatch.tap()
        XCTAssertTrue(app.buttons["เก็บโค้ด"].waitForNonExistence(timeout: 5), "กดปิดแล้วหน้าต่างไม่หาย")
        XCTAssertTrue(app.staticTexts["เลือกมาให้แล้ว"].waitForExistence(timeout: 20), "ชุดการ์ดไม่ขึ้น")
        XCTAssertTrue(app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", "ฝนตกหนัก")).firstMatch.exists, "แถบปักหมุดไม่ขึ้น")
        XCTAssertFalse(app.staticTexts["ชนิดใหม่ที่แอปยังไม่รู้จัก"].exists, "ชนิดที่ไม่รู้จักต้องข้ามไป")
        shot("71-home")
        app.swipeUp(velocity: 400)
        sleep(1)
        shot("72-home-scrolled")
        XCTAssertFalse(app.staticTexts["ของใหม่"].exists, "ปลายทางที่ไม่รู้จักต้องข้ามไป")
        for _ in 0 ..< 3 { app.swipeDown(velocity: 800) }
        app.buttons.matching(NSPredicate(format: "label CONTAINS %@", "ดูทั้งหมดใน เลือกมาให้แล้ว")).firstMatch.tap()
        XCTAssertTrue(app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@", "สั่งได้ตอนนี้")).firstMatch.waitForExistence(timeout: 15), "หน้าเฉพาะของชุดไม่ขึ้น")
        sleep(1)
        shot("73-group")
        // วันละอัน: เปิดใหม่แล้วต้องไม่ขึ้นอีก
        open()
        XCTAssertTrue(app.staticTexts["เลือกมาให้แล้ว"].waitForExistence(timeout: 40))
        sleep(4)
        XCTAssertFalse(app.buttons["เก็บโค้ด"].exists, "หน้าต่างขึ้นซ้ำในวันเดียวกัน")
    }
}
