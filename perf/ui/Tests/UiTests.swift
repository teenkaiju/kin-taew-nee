import XCTest

final class UiTests: XCTestCase {
    let app = XCUIApplication(bundleIdentifier: "com.kintaewnee.customer")
    let out = "/tmp/uishots"

    func shot(_ n: String) { try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: "\(out)/\(n).png")) }
    func note(_ s: String) { print("UI| \(s)") }
    func text(_ s: String) -> XCUIElement { app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", s)).firstMatch }
    func alerts() {
        let sb = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        for t in ["Allow While Using App", "Don’t Allow", "OK"] { let b = sb.buttons[t]; if b.waitForExistence(timeout: 2) { b.tap() } }
    }
    func down(_ to: XCUIElement, _ max: Int = 14) {
        for _ in 0..<max where !(to.exists && to.isHittable && to.frame.maxY < app.frame.maxY - 110) { app.swipeUp(velocity: 1800) }
    }

    func testMaps() {
        continueAfterFailure = true
        app.launch(); alerts(); sleep(4); alerts(); shot("i1-home")
        let shop = text("ร้านทดสอบ 10"); down(shop, 12); shop.tap(); sleep(3); shot("i2-shop")
        for _ in 0..<12 where !text("ที่ตั้งร้าน").exists { app.swipeUp(velocity: 3000) }
        app.swipeUp(velocity: 800); sleep(6); shot("i3-map")
        let map = text("แผนที่ตำแหน่งร้าน")
        note("map exists \(map.exists) frame \(map.frame)")
        guard map.exists else { print(app.debugDescription.prefix(6000)); return }
        let y0 = map.frame.minY
        // นิ้วเดียวลากลงบนแผนที่ → หน้าเลื่อน แผนที่ไม่ขยับ
        let mid = map.coordinate(withNormalizedOffset: .init(dx: 0.4, dy: 0.4))
        mid.press(forDuration: 0.02, thenDragTo: mid.withOffset(.init(dx: 0, dy: 80)), withVelocity: 300, thenHoldForDuration: 0.2)
        sleep(1); note("นิ้วเดียวลาก 80: แผนที่ขยับตามหน้า \(map.frame.minY - y0)"); shot("i4-one-finger")
        let y1 = map.frame.minY
        map.pinch(withScale: 3, velocity: 2); sleep(3); note("ถ่างสองนิ้ว: หน้าเลื่อน \(map.frame.minY - y1)"); shot("i5-pinch")
        mid.press(forDuration: 0.02, thenDragTo: mid.withOffset(.init(dx: 90, dy: 0)), withVelocity: 300, thenHoldForDuration: 0); shot("i6-hint")
        app.buttons["ไปตำแหน่งของฉัน"].firstMatch.tap(); alerts(); sleep(4); shot("i7-me")
        // ใส่ตะกร้า → ปักหมุดตอนสั่ง
        app.swipeDown(velocity: 1000); sleep(1)
        let add = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'เพิ่ม เมนู'")).allElementsBoundByIndex.first { $0.isHittable }
        add?.tap(); sleep(1); text("ดูตะกร้า").tap(); sleep(3)
        app.buttons["ร้านส่ง"].firstMatch.tap(); sleep(5); shot("i8-checkout-saved")
        let choose = text("ที่อยู่ที่บันทึกไว้"); if choose.exists {
            choose.tap(); sleep(1); shot("i8b"); app.buttons.matching(NSPredicate(format: "label CONTAINS 'หอพัก'")).firstMatch.tap(); sleep(5); shot("i8c-saved")
            text("ที่อยู่ที่บันทึกไว้").tap(); sleep(1); app.buttons.matching(NSPredicate(format: "label CONTAINS 'ปักหมุดเอง'")).firstMatch.tap(); sleep(5)
        }
        let pick = text("แผนที่ เลื่อนให้หมุดตรงจุดที่ต้องการ"); note("picker exists \(pick.exists) \(pick.frame)"); shot("i9-pin")
        if pick.exists {
            let p0 = pick.frame.minY, c = pick.coordinate(withNormalizedOffset: .init(dx: 0.5, dy: 0.3))
            c.press(forDuration: 0.02, thenDragTo: c.withOffset(.init(dx: -60, dy: 70)), withVelocity: 250, thenHoldForDuration: 0.2)
            sleep(3); note("ลากแผนที่ปักหมุด: หน้าเลื่อน \(pick.frame.minY - p0)"); shot("i10-pin-moved")
        }
        let box = app.textFields.matching(NSPredicate(format: "placeholderValue BEGINSWITH 'ค้นหาชื่อ'")).firstMatch
        if box.exists { box.tap(); box.typeText("หอพัก"); sleep(3); shot("i10b-search"); let r = text("หอพักทดสอบ"); if r.exists { r.tap(); sleep(4) }; shot("i10c-picked") } else { note("no search") }
        // ที่อยู่ที่บันทึก (ภาพนิ่ง)
        for _ in 0..<3 { let b = app.navigationBars.buttons.firstMatch; if b.exists && b.isHittable { b.tap(); sleep(1) } }
        app.tabBars.buttons["บัญชี"].tap(); sleep(2); let a = text("ที่อยู่ที่บันทึก"); down(a, 5); a.tap(); sleep(7); shot("i11-addresses")
        text("หอพัก").tap(); sleep(5); shot("i12-address-form")
    }
}
