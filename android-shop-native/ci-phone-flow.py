"""เปิดทุกหน้าและทุกแผ่นของหน้ามือถือตามบทบาท แล้วลองรับหลายออเดอร์พร้อมกัน (ใช้ใน ci-phone.sh เท่านั้น ใช้ข้อมูล seed-ci-tablet.sql)
คู่กับ ios-shop/KinTaewNeeShopUITests/PhoneTests.swift"""
import subprocess
import sys
import time

from ci_ui import PKG, adb, nodes, open_page, screen, tap

ok = True


def see(part, there=True, why=""):
    """บนจอต้องมี (หรือต้องไม่มี) ข้อความนี้ · รอได้ถึง 10 วินาที"""
    global ok
    seen = []
    for _ in range(5):
        seen = [n[0] for n in nodes()]
        if any(part in t for t in seen) == there:
            return
        time.sleep(1.5)
    ok = False
    print(f"::error::{why or ('ไม่เห็น ' if there else 'ไม่ควรเห็น ') + part} · บนจอ: " + " | ".join(seen)[:900])


def press(part, **kw):
    global ok
    ok &= tap(part, scroll=kw.pop("scroll", False), **kw)


def down(part):
    """เลื่อนลงหาจนเห็น"""
    for _ in range(6):
        if any(part in n[0] for n in nodes()):
            break
        W, H = screen()
        adb("shell", "input", "swipe", str(W // 2), str(int(H * 0.7)), str(W // 2), str(int(H * 0.3)), "400")
        time.sleep(1)
    see(part)


def shot(name):
    with open(f"shots/phone/{name}.png", "wb") as f:
        f.write(subprocess.run(["adb", "exec-out", "screencap", "-p"], capture_output=True, timeout=60).stdout)


def orders():
    open_page("orders")
    see("#A113")
    shot("01-new")
    press("ตัวเลือกอื่นของ #A113", scroll=True)
    see("มีปัญหาอะไร")
    shot("02-problem")
    press("กลับไปทำต่อ")
    press("กำลังทำ ")
    see("#A102")
    shot("03-cooking")
    press("เปลี่ยน", scroll=True, exact=True)
    see("ใครไปส่ง")
    shot("04-assign")
    open_page("orders")
    press("พร้อม ")
    see("รหัสรับอาหาร")
    shot("05-ready")
    press("เสร็จ", exact=True)
    see("#A085")
    shot("06-done")
    # ออเดอร์แรกของวันยังอยู่ (หน้านี้เคยย้อนหลังแค่ 6 ชม.)
    down("#A099")
    down("ตั้งแต่")
    shot("06-done-end")
    open_page("slip=ci-t3")
    see("ขอให้โอนเพิ่ม")
    see("80฿")
    shot("07-slip")
    # ผลตรวจอยู่ใต้รูปสลิป: เลื่อนลงแล้วต้องเห็นชื่อผู้รับไม่ตรง และเวลาโอนคู่กับเวลาที่สั่ง
    down("· สั่ง ")
    see("ชื่อผู้รับในรูปไม่ตรงกับบัญชีร้าน")
    shot("07-slip-checks")
    open_page("orders")
    press("ขายหน้าร้าน")
    press("เพิ่ม ข้าวมันไก่ต้ม")
    shot("08-walkin")


def undo():
    """ย้อนกลับสถานะใน 10 วินาที: กดเรียกลูกค้า มีแถบนับ กดย้อนกลับแล้วใบกลับช่องเดิม · ห้องแชทบอกว่ายังไม่ได้แจ้งลูกค้า"""
    global ok
    open_page("orders")
    press("กำลังทำ ")
    # ใบนี้อยู่ท้ายช่อง ต้องเลื่อนลงไปหาก่อน
    down("เรียกลูกค้า #A117")
    press("เรียกลูกค้า #A117", exact=True, scroll=True, wait=0.5)
    shot("09a-undo")
    press("ย้อนกลับ", exact=True, scroll=False, wait=3)
    down("เรียกลูกค้า #A117")
    see("เรียกลูกค้า #A117", why="ย้อนแล้วใบต้องกลับมาช่องกำลังทำ")
    see("แจ้งลูกค้าในอีก", there=False, why="ย้อนแล้วแถบนับต้องหาย")
    shot("09b-undone")
    seen = nodes()
    y = next((n[2] for n in seen if n[0] == "เรียกลูกค้า #A117"), 0)
    chat = next((n for n in seen if n[0].startswith("แชทกับ") and abs(n[2] - y) < 60), None)
    if not chat:
        ok = False
        print("::error::ไม่เจอปุ่มแชทของ #A117")
        return
    adb("shell", "input", "tap", str(chat[1]), str(chat[2]))
    see("ย้อนกลับแล้ว ยังไม่ได้แจ้งลูกค้า · เห็นแค่ร้าน")
    shot("09c-undone-chat")


def owner():
    for name, page, text in [
        ("10-chats", "chat", "ตั้งค่าข้อความด่วน"), ("11-room", "?chat=ci-o2", "#A102"), ("12-menu", "menu", "เพิ่มเมนู"), ("13-more", "more", "รายงานยอดขาย"),
        ("14-report", "report", "ขายดีวันนี้"), ("15-reviews", "reviews", "รอร้านตอบ"), ("16-staff", "staff", "เชิญคนใหม่"), ("17-setup", "settings", "วิธีรับ"),
    ]:
        open_page(page)
        see(text)
        shot(name)
    # ลูกค้าเขียนมาก่อนจ่าย: อยู่ในรายการแชทพร้อมป้าย เปิดแล้วตอบได้ แต่ไม่อยู่หน้าออเดอร์ · ยังไม่จ่ายและไม่ได้เขียน = ไม่เห็น
    open_page("chat")
    down("#U301")
    down("#U303")
    see("ยังไม่จ่าย")
    see("ยกเลิกแล้ว")
    see("#U302", there=False, why="ออเดอร์ที่ยังไม่จ่ายและไม่ได้เขียนมาต้องไม่ขึ้นในแชท")
    shot("10-chats-unpaid")
    open_page("?chat=ci-u1")
    see("ยังมีน่องไก่เหลือไหมครับ")
    see("ยังไม่จ่าย")
    see("พิมพ์ข้อความ")
    shot("11-room-unpaid")
    open_page("orders")
    see("#A113")
    see("#U30", there=False, why="ออเดอร์ที่ยังไม่จ่ายต้องไม่ขึ้นหน้าออเดอร์")
    # คนที่ถามก่อนสั่งอยู่ในรายการเดียวกัน ป้าย "ยังไม่สั่ง" · เห็นแค่ชื่อเล่น
    open_page("?ask=ci-a1")
    see("ถามก่อนสั่ง")
    see("พิมพ์ข้อความ")
    shot("11b-ask-room")
    # ห้องแอดมินปักบนสุดของรายการแชท
    open_page("chat")
    press("แอดมินกินแถวนี้")
    # ไม่มีเคสเปิด: ให้ดาวเคสก่อน แล้วเลือกเรื่องก่อนถึงพิมพ์ได้ · แผงเมนู 6 ปุ่ม
    see("อยากให้ช่วยเรื่องอะไร")
    shot("33-admin-chat")
    press("เงินและสลิป")
    press("ลูกค้าโอนมาไม่ครบ")
    see("เช็กยอดที่เข้าจริง")
    shot("34-admin-help")
    press("คุยกับแอดมิน", exact=True)  # ปุ่มอยู่ชิดล่างจอ ไม่ต้องเลื่อนหา
    press("เปิดเมนู")
    see("ให้ทีมช่วยตั้งค่า")
    shot("35-admin-panel")
    press("ขอให้โทรกลับ")
    see("ช่วงเช้า")
    shot("36-admin-callback")
    # การ์ดขอสิทธิ์ช่วยตั้งค่า: อยู่ในแชท กดอนุญาตได้เลย แล้วการ์ดบอกผลแทนปุ่ม
    open_page("support")
    W, H = screen()
    for _ in range(5):
        if any(n[0] == "อนุญาต" for n in nodes()):
            break
        adb("shell", "input", "swipe", str(W // 2), str(int(H * 0.4)), str(W // 2), str(int(H * 0.7)), "400")
        time.sleep(1)
    shot("38-grant-card")
    press("อนุญาต", exact=True, wait=4)
    see("อนุญาตแล้ว ใช้ได้ถึง")
    shot("38b-grant-allowed")
    # สถานะร้าน: ปิดรับชั่วคราวแล้วขึ้นแถบเตือน เปิดกลับได้ · แท็บแจ้งเตือน
    open_page("orders")
    press("สถานะร้าน")
    see("ปิดร้าน")
    shot("30-status-sheet")
    press("ปิดรับออเดอร์ชั่วคราว")
    see("จนกว่าจะกดเปิดเอง")
    shot("31-status-paused")
    press("เปิดรับออเดอร์", exact=True)
    see("ปิดชั่วคราว", there=False, why="กดเปิดแล้วยังขึ้นปิดชั่วคราว")
    press("แจ้งเตือน", exact=True)
    see("ต้องทำ")
    see("รีวิวใหม่ 5 ดาว")
    see("เก็บไว้ 30 วัน")
    shot("32-alerts")
    # ปิดเด้งรายหมวดได้ ยกเว้นออเดอร์
    press("ตั้งค่าการเด้งเตือน")
    see("เปิดไว้เสมอ กันพลาดออเดอร์")
    press("โปรโมท")
    shot("32b-alerts-setup")
    open_page("menu")
    press("ข้าวมันไก่ต้ม", scroll=True, exact=True)
    see("เปลี่ยนรูป" if any("เปลี่ยนรูป" in n[0] for n in nodes()) else "ใส่รูป")
    shot("18-item")
    # วัตถุดิบสำเร็จรูป: แนะนำจากชื่อเมนู และเพิ่มจากหน้าเมนู
    press("เลือกจากรายชื่อ", scroll=True)
    see("แนะนำสำหรับเมนูนี้")
    shot("18b-item-ingredients")
    open_page("menu")
    press("จัดการวัตถุดิบและหมวด")
    press("เพิ่มวัตถุดิบ")
    see("เนื้อสัตว์")
    press("หมูกรอบ", exact=True)
    see("เลือกแล้ว 1 อย่าง")
    shot("18c-add-ingredients")
    # เพิ่มเมนูจบในหน้าเดียว (adb พิมพ์ไทยไม่ได้ ใช้ชื่ออังกฤษ)
    open_page("menu")
    press("เพิ่มเมนู", exact=True)
    press("ชื่อเมนู", exact=True)
    adb("shell", "input", "text", "Mooping")
    press("ราคา", exact=True)
    adb("shell", "input", "text", "55")
    adb("shell", "input", "keyevent", "KEYCODE_BACK")
    see("วัตถุดิบหลัก")
    shot("18d-add-form")
    press("เพิ่มเมนู", exact=True, wait=4, last=True)
    see("จัดการวัตถุดิบและหมวด")
    down("Mooping")
    shot("18f-added")
    # แก้หลายเมนู: ขึ้นราคาแล้วกดเลิกทำ ราคาต้องกลับเท่าเดิม
    press("จัดการวัตถุดิบและหมวด")
    press("แก้หลายเมนู", exact=True)
    see("แตะเมนูที่จะแก้")
    press("Mooping", scroll=True)
    see("เลือกแล้ว 1 เมนู")
    shot("18g-bulk")
    press("แก้ราคา", exact=True)
    see("เมนูละกี่บาท")
    shot("18h-bulk-price")
    press("ใช้ราคาใหม่", exact=True, wait=0.5)
    press("เลิกทำ", exact=True, wait=3)
    press("เสร็จ", exact=True)
    down("Mooping")
    see("55฿")
    see("60฿", there=False, why="กดเลิกทำแล้วราคายังไม่กลับ")
    # จัดหมวด: เรียง เปลี่ยนชื่อ ลบ และหมวดสำเร็จรูป
    press("จัดการวัตถุดิบและหมวด")
    press("จัดหมวด", exact=True)
    see("ลูกค้าเห็นตามลำดับนี้")
    shot("18i-categories")
    # ตัวเลือกของห้องแชท: ปิดเสียง แจ้งทีมงาน ลบแชท บล็อก (เจ้าของเท่านั้น)
    open_page("?chat=ci-o2")
    press("ตัวเลือกแชท")
    see("บล็อกลูกค้า")
    shot("37a-chat-tools")
    press("แจ้งทีมงาน", exact=True)
    see("สลิปปลอมหรือหลอกลวง")
    shot("37a-chat-report")
    # แผงเมนู ＋ ในแชทลูกค้า: แจ้งเวลา และเสนอเมนูแทนราคาเท่ากัน
    open_page("?chat=ci-o2")
    press("เปิดเมนู")
    see("จุดรับของ")
    shot("37-chat-panel")
    press("แจ้งเวลา", exact=True)
    shot("37b-chat-eta")
    press("10 นาที", exact=True, wait=4)
    see("อาหารเสร็จในอีกประมาณ 10 นาที")
    see("ส่งแล้ว")
    press("เปิดเมนู")
    press("เสนอเมนูแทน", exact=True)
    press("ข้าวมันไก่ผสม ×1", exact=True)
    see("ลูกค้าต้องกดตกลงก่อน")
    shot("37c-chat-swap")
    press("ข้าวมันไก่สับ", exact=True, wait=4)
    see("รอลูกค้าตอบ")
    shot("37d-chat-swap-sent")
    # การ์ดออเดอร์ขึ้นเองบนสุดของห้อง แตะแล้วเปิดออเดอร์ · ออเดอร์ที่ร้านทำให้ไม่ได้มีการ์ดพาไปโอนคืน
    W, H = screen()
    for _ in range(3):
        adb("shell", "input", "swipe", str(W // 2), str(int(H * 0.35)), str(W // 2), str(int(H * 0.7)), "300")
    time.sleep(1)
    see("ออเดอร์ #A102")
    see("กำลังทำ")
    shot("37e-chat-card")
    open_page("?chat=ci-o6")
    see("ออเดอร์ #A106")
    see("โอนคืนและแนบสลิป")
    shot("37f-chat-refund")
    press("โอนคืนและแนบสลิป")
    see("แอดมินกำลังตรวจเรื่องนี้")
    open_page("more")
    press("โอนคืน ")
    see("แนบสลิปโอนคืน")
    shot("19-refund")
    open_page("refunds")
    see("แอดมินกำลังตรวจเรื่องนี้")
    shot("22-dispute")
    open_page("tokens")
    see("ค่าบริการเดือนนี้")
    shot("22b-tokens")
    press("คิดเงินยังไง", exact=True)
    see("ออกบิลวันที่ 1")
    shot("22c-tokens-fee")
    # หน้าโปรโมทร้าน: เห็นตัวอย่าง แตะเลือกงบแล้วบอกว่าได้อะไร
    open_page("ads")
    see("ขึ้นอันดับต้นในหน้าแรกและการค้นหา")
    press("100", exact=True)
    see("ออเดอร์ต่อวัน")
    shot("22d-ads")
    down("ครั้งต่อวัน")
    shot("22e-ads-banner")
    open_page("settings")
    press("ข้อมูลร้าน", scroll=True)
    see("ชื่อร้าน")
    shot("20-shop-form")
    for _ in range(12):
        if any("เพื่อย้ายหมุด" in n[0] for n in nodes()):
            break
        adb("shell", "input", "swipe", "60", "1700", "60", "900", "400")
    see("เพื่อย้ายหมุด")
    time.sleep(3)
    shot("21-shop-map")
    # ตั้งค่าร้านแยกส่วน: แต่ละแถวเปิดเฉพาะส่วนของตัวเอง
    for name, row, text, other in [("21b-hours", "เวลาและคิว", "คิวและนัดเวลารับ", "ค่าส่งตามระยะ"), ("21c-methods", "วิธีรับและค่าส่ง", "ค่าส่งตามระยะ", "รับเงินพร้อมเพย์"), ("21d-pay", "รับเงิน", "เปลี่ยนพร้อมเพย์", "ค่าส่งตามระยะ")]:
        open_page("settings")
        press(row, scroll=True, exact=True)
        shot(name)
        down(text)
        see(other, there=False, why=f"หน้า{row}ต้องมีเฉพาะเรื่องของตัวเอง")


def holidays():
    """วันหยุดแบบปฏิทิน: ตั้งบางช่วงเวลาของพรุ่งนี้ ขึ้นในรายการ แล้วลบ"""
    open_page("holidays")
    see("แตะวันแรก แล้วแตะวันสุดท้าย")
    press("พรุ่งนี้", exact=True)
    shot("23-holidays")
    press("บางช่วงเวลา", scroll=True, exact=True)
    down("หยุดซ้ำทุกสัปดาห์")
    down("ลูกค้าเห็นล่วงหน้า 7 วัน")
    shot("23b-holiday-part")
    press("บันทึกวันหยุด", scroll=True, exact=True, wait=4)
    down("ลบวันหยุด")
    see("· 13:00–15:00")
    shot("23c-holiday-saved")
    press("ลบวันหยุด", scroll=True, wait=4)
    # ข้อมูลทดสอบมีวันหยุดทั้งวันอยู่แล้ว 1 ช่วง: ต้องเหลือช่วงนั้น และช่วงที่เพิ่งตั้งต้องหายไป
    down("· ทั้งวัน")
    see("· 13:00–15:00", there=False, why="วันหยุดที่ลบแล้วต้องหายไป")


def deals():
    """โปรและโค้ดในหน้าเดียว: เลือกแบบโปร สร้างโค้ดแล้วเห็นสรุปก่อนบันทึก และดูผลของโค้ด"""
    open_page("promos")
    see("โปรโมชัน")
    if any("สร้างโปรโมชัน" in n[0] for n in nodes()):
        press("สร้างโปรโมชัน")
    see("ซื้อ 1 แถม 1")
    shot("24-promo-kinds")
    press("ซื้อครบลด", exact=True)
    see("ชื่อโปร")
    shot("24b-promo-form")
    open_page("discounts")
    press("+ สร้างโค้ดใหม่")
    fill("ชื่อโค้ด", "CITEST5")
    fill("ลด (บาท)", "5")
    fill("ซื้อขั้นต่ำ (บาท)", "50")
    down("ลด 5฿ เมื่อซื้อครบ 50฿")
    shot("25-code-form")
    press("บันทึกโค้ด", exact=True, wait=4)
    down("CITEST5")
    press("ดูผลโค้ด CITEST5", scroll=True, wait=4)
    see("ยังไม่มีคนใช้โค้ดนี้")
    shot("25b-code-result")


def staff():
    open_page("orders", "shop4")
    see("หน้าร้าน/ครัว")
    see("วันนี้ ", there=False, why="หน้าร้านต้องไม่เห็นยอดขาย")
    shot("30-front-orders")
    open_page("menu", "shop4")
    see("แตะวัตถุดิบที่หมด")
    see("เพิ่มเมนู", there=False, why="หน้าร้านต้องแก้เมนูไม่ได้")
    shot("31-front-sold")
    open_page("more", "shop4")
    see("ออกจากร้านนี้")
    see("เข้างานอยู่")
    shot("32-front-me")
    open_page("orders", "shop5")
    see("งานส่งของฉัน")
    see("นำทาง")
    see("ออเดอร์", there=False, why="คนส่งต้องเห็นแค่งานส่ง แชท กับบัญชี")
    see("เปิดรับงานอยู่")
    shot("33-jobs")
    # แจ้งเตือนสดของงานที่กำลังไปส่ง: มีจุดส่ง เลขออเดอร์ ปุ่มนำทาง ไม่มีชื่อหรือเบอร์ลูกค้า
    adb("shell", "cmd", "statusbar", "expand-notifications")
    time.sleep(2)
    see("ตึกคณะวิศวะ ชั้น 1")
    see("#A118")
    shot("33a-job-live")
    adb("shell", "cmd", "statusbar", "collapse")
    time.sleep(1)
    # แชทของคนส่ง: แท็บของตัวเอง เห็นเฉพาะลูกค้าของงานที่ร้านมอบให้ บอกว่าใครพิมพ์ล่าสุด
    press("แชท", exact=True, last=True)
    see("คุยได้เฉพาะลูกค้าของงานที่ร้านมอบให้คุณ")
    shot("33b-job-chats")
    open_page("orders", "shop5")
    # ส่งถึงแล้ว: ถามรูปก่อนจบงาน ไม่ถ่ายก็จบได้ (ไม่กดจบ เพราะหน้าถัดไปยังใช้งานนี้)
    press("ส่งถึงแล้ว", scroll=True)
    see("จบงานโดยไม่มีรูป")
    see("เลือกจากเครื่อง")
    shot("33c-deliver-photo")
    open_page("orders", "shop5")
    press("กำลังส่ง")
    see("เปิดแอปแผนที่")
    time.sleep(3)
    shot("34-job")
    press("แชท", exact=True)
    see("แตะเพื่อส่งเลย")
    shot("35-job-chat")
    open_page("more", "shop5")
    see("ออกจากร้านนี้")
    shot("36-courier-me")
    down("ลบบัญชี")
    press("ลบบัญชี", exact=True)
    see("พิมพ์ \"ลบบัญชี\" เพื่อยืนยัน")
    shot("36b-delete")
    open_page("blocked")
    see("ลูกค้าที่บล็อก")
    shot("36c-blocked")


def widget():
    """วิดเจ็ตหน้าร้านตอนนี้: ทุกแบบในหน้าเดียว แล้ววางบนหน้าจอโฮมจริง แตะแล้วเปิดแอป"""
    open_page("orders", extra="--ez ktn.widgets true")
    see("ออเดอร์รอรับ")
    see("ปิดรับชั่วคราว")
    see("กำลังส่ง 2 จุด")
    shot("60-widgets")
    W, H = screen()
    adb("shell", "input", "swipe", str(W // 2), str(int(H * 0.8)), str(W // 2), str(int(H * 0.2)), "400")
    time.sleep(1)
    see("เปิดแอปเพื่อเริ่มใช้")
    shot("60b-widgets-end")
    open_page("orders")
    adb("shell", f"am start -n {PKG}/.MainActivity --activity-single-top --ez ktn.pin true")
    time.sleep(4)
    shot("60c-widget-pin")
    press("Add to home screen", exact=True, wait=3)
    adb("shell", "input", "keyevent", "HOME")
    time.sleep(8)
    see("ออเดอร์รอรับ")
    shot("60d-widget-home")
    press("ออเดอร์รอรับ", wait=6)
    see("สถานะร้าน")


def many():
    """A111 A112 จ่ายครบ · A113 สลิปขาด (A101 เข้าครัวแล้วใน ci-phone.sh)"""
    open_page("orders", extra="--es ktn.new_order 1")
    see("ออเดอร์ใหม่")
    see("รับพร้อมกัน 2 ใบ")
    shot("40-many")
    time.sleep(7)  # ต้องดังซ้ำเองระหว่างนี้
    press("รับพร้อมกัน 2 ใบ", wait=1.5)
    shot("42-accepted")
    see("รับพร้อมกัน", there=False, why="รับแล้วหน้าออเดอร์ใหม่ต้องปิด")
    open_page("orders", "shop4", "--es ktn.new_order 1")
    see("ดูทีหลัง")
    shot("43-left")
    press("ดูทีหลัง")
    see("กำลังดัง", there=False, why="กดดูทีหลังแล้วหน้าออเดอร์ใหม่ยังค้าง")
    # ใบเดียวที่จ่ายครบ (ร้าน shop2): กดรับจากหน้าเต็มจอ
    open_page("orders", "shop2", "--es ktn.new_order 1")
    see("รับออเดอร์ เริ่มทำ")
    see("แล้วหรือยัง")
    shot("44-single")
    press("รับออเดอร์ เริ่มทำ")
    see("รับออเดอร์ เริ่มทำ", there=False, why="รับแล้วหน้าออเดอร์ใหม่ต้องปิด")
    see("B201")
    shot("45-single-accepted")
    # ตรวจสลิปแล้วกดรับ → กลับช่องกำลังทำ
    open_page("slip=ci-t3")
    press("เงินเข้าครบแล้ว")
    see("เปิดรับ", why="รับจากหน้าสลิปแล้วต้องกลับหน้าออเดอร์")


def sql(command):
    subprocess.run(["npx", "wrangler", "d1", "execute", "kin-taew-nee", "--local", "-c", "wrangler.ci.jsonc", "--command", command], check=True, capture_output=True, timeout=120)


def fill(label, text):
    """พิมพ์ลงช่อง (ป้ายกับช่องชื่อเดียวกัน ช่องอยู่ตัวหลัง)"""
    hit = [n for n in nodes() if n[0] == label]
    if not hit:
        return see(label)
    adb("shell", "input", "tap", str(hit[-1][1]), str(hit[-1][2]))
    time.sleep(1)
    adb("shell", "input", "text", text)
    time.sleep(1)
    adb("shell", "input", "keyevent", "BACK")  # ปิดแป้นพิมพ์ ไม่ให้บังช่องถัดไป
    time.sleep(1.5)


def setup():
    """ช่องใหม่ว่าง: การ์ดตั้งร้านให้ครบบอกข้อที่เหลือ แตะแล้วไปหน้านั้น กดซ่อนแล้วไม่กลับมา · หมวดหน้าแรกของลูกค้าเลือกได้ในข้อมูลร้าน"""
    sql("UPDATE menu_items SET image_key = NULL WHERE shop_id = 'demo-shop-1'")
    open_page("orders")
    see("ตั้งร้านให้ครบ")
    see("ใส่รูปเมนูอย่างน้อยครึ่งหนึ่ง")
    shot("46-setup-card")
    press("ใส่รูปเมนูอย่างน้อยครึ่งหนึ่ง")
    see("เพิ่มเมนู")
    open_page("orders")
    press("ซ่อน", exact=True)
    see("ตั้งร้านให้ครบ", there=False, why="กดซ่อนแล้วการ์ดยังอยู่")
    open_page("orders")
    see("สถานะร้าน")
    see("ตั้งร้านให้ครบ", there=False, why="ซ่อนแล้วเปิดแอปใหม่ต้องไม่กลับมา")
    open_page("settings")
    press("ข้อมูลร้าน", scroll=True)
    see("หมวดในหน้าแรกของลูกค้า")
    press("อีสาน", exact=True)
    see("ร้านเลือกเอง ไม่เกิน 3 หมวด")
    shot("47-food-groups")
    press("ให้ระบบจัดให้", exact=True)
    see("ร้านเลือกเอง", there=False, why="กดให้ระบบจัดให้แล้วยังเป็นร้านเลือกเอง")


def entry():
    """บัญชีที่ยังไม่มีร้าน: กดเลือกในหน้าเข้าสู่ระบบ แล้วเข้าไปเจอหน้านั้นเลย ไม่ต้องเลือกซ้ำ"""
    sql("UPDATE shop_staff SET removed_at = unixepoch() WHERE id = 'ci-st2'")
    for choice, page in (("เป็นพนักงานร้าน", "เข้าร่วมร้าน"), ("ยังไม่มีร้าน", "มีโค้ดเปิดร้านไหม")):
        adb("shell", "pm", "clear", PKG)
        adb("shell", f"am start -W -n {PKG}/.MainActivity --es ktn.api_base http://10.0.2.2:8787/api")
        time.sleep(6)
        down(choice)
        press(choice, exact=True)
        see("เลือกแล้ว เข้าสู่ระบบด้านบน")
        shot(f"50-entry-{'join' if page == 'เข้าร่วมร้าน' else 'register'}")
        W, H = screen()
        adb("shell", "input", "swipe", str(W // 2), str(int(H * 0.3)), str(W // 2), str(int(H * 0.8)), "300")
        time.sleep(1)
        down("เข้าแบบทดลอง")
        fill("อีเมล", "shop5")
        fill("รหัสผ่าน", "1234")
        press("เข้าแบบทดลอง", wait=5)
        see(page)
        see("เริ่มใช้แบบไหน", there=False, why="เลือกไว้แล้วต้องไม่ถามซ้ำ")
        shot(f"51-entry-{'join' if page == 'เข้าร่วมร้าน' else 'register'}-done")
    # โค้ดเปิดร้าน: การ์ดเปลี่ยนตามโค้ด แล้วบอกของที่ได้ต่อในใบสมัคร · ข้ามได้
    see("ไม่มีโค้ด เริ่มกรอกเลย")
    fill("โค้ดจากทีมงานหรือร้านเพื่อน", "NOPE99")
    see("ไม่พบโค้ดนี้")
    see("ข้ามโค้ดนี้ แล้วไปต่อ")
    shot("52-code-bad")
    code_card("52b-code-good")
    press("ใช้โค้ดแล้วไปต่อ", wait=3)
    see("1. ข้อมูลร้าน")
    shot("52c-register")
    sql("UPDATE shop_staff SET removed_at = NULL WHERE id = 'ci-st2'")


def code_card(name):
    sql("INSERT OR REPLACE INTO shop_codes (code, months, tokens, title, max_shops, created_by, created_at) VALUES ('CITEST9', 6, 200, 'เปิดร้านช่วงทดสอบ', 9, 'demo-owner-1', unixepoch())")
    hit = [n for n in nodes() if n[0] == "โค้ดจากทีมงานหรือร้านเพื่อน"]
    adb("shell", "input", "tap", str(hit[-1][1]), str(hit[-1][2]))
    adb("shell", "input", "keyevent", "KEYCODE_MOVE_END")
    for _ in range(8):
        adb("shell", "input", "keyevent", "KEYCODE_DEL")
    fill("โค้ดจากทีมงานหรือร้านเพื่อน", "CITEST9")
    see("ใช้โค้ดนี้ได้")
    see("เปิดร้านช่วงทดสอบ")
    shot(name)


def pending():
    """ร้านรออนุมัติ: ใส่โค้ดที่ลืมใส่ตอนสมัครได้"""
    sql("UPDATE shops SET status = 'pending' WHERE id = 'demo-shop-1'")
    open_page("orders")
    down("โค้ดจากทีมงานหรือร้านเพื่อน")
    shot("53-pending")
    code_card("53b-pending-code")
    sql("UPDATE shops SET status = 'approved' WHERE id = 'demo-shop-1'")


def unpaid():
    """แจ้งว่าไม่ได้รับเงินได้ออเดอร์ละครั้ง: แจ้งแล้วขึ้นสถานะแทนปุ่ม"""
    open_page("orders")
    press("เสร็จ", exact=True)
    press("#A085")
    press("แจ้งว่าไม่ได้รับเงิน", exact=True)
    see("ทีมงานจะติดต่อกลับ")
    press("แจ้งแอดมิน", exact=True, wait=5)
    press("#A085")
    see("แจ้งแอดมินว่าไม่ได้รับเงินแล้ว รอตรวจ")
    see("แจ้งว่าไม่ได้รับเงิน", there=False, why="แจ้งไปแล้วปุ่มต้องหาย")
    shot("06b-reported")


def notes():
    """หมายเหตุที่ร้านใส่จากแชท: ครัวเห็นบนการ์ดออเดอร์ และแตะบรรทัดในแชทเพื่อแก้หรือลบ"""
    sql("INSERT OR REPLACE INTO order_shop_notes (id, order_id, item_id, body, author_id, created_at) VALUES ('ci-kn1', 'ci-o2', 'ci-l3', 'น้ำจิ้มแยกถุง', 'demo-owner-1', unixepoch() - 60), ('ci-kn2', 'ci-o2', NULL, 'ขอช้อนส้อม 2 ชุด', 'demo-owner-1', unixepoch() - 50)")
    open_page("orders")
    press("กำลังทำ ")
    down("ขอช้อนส้อม 2 ชุด")
    see("น้ำจิ้มแยกถุง")
    see("ขอช้อนส้อม 2 ชุด")
    shot("06c-shop-notes")
    open_page("?chat=ci-o2")
    press("ใส่ในออเดอร์แล้ว: ขอช้อนส้อม 2 ชุด")
    see("ทั้งออเดอร์")
    shot("37k-note-edit")
    press("แก้", exact=True)
    see("หมายเหตุไม่เปลี่ยนราคา")
    shot("37l-note-form")
    press("บันทึก", exact=True, wait=4)
    press("ใส่ในออเดอร์แล้ว: ขอช้อนส้อม 2 ชุด")
    press("ลบออก", exact=True, wait=4)
    see("ใส่ในออเดอร์แล้ว: ขอช้อนส้อม 2 ชุด", there=False, why="ลบแล้วบรรทัดในแชทต้องหาย")


def replies():
    """กดค้างที่ข้อความ: ใส่ในออเดอร์ ตอบกลับ และยกเลิกข้อความของเรา"""
    sql("INSERT OR REPLACE INTO order_messages (id, order_id, sender, body, created_at, kind) VALUES ('ci-rm1', 'ci-o2', 'customer', 'ขอข้าวน้อยหน่อยนะ', unixepoch() - 5, 'text')")
    open_page("?chat=ci-o2")
    press("ขอข้าวน้อยหน่อยนะ", exact=True, last=True, hold=True)
    see("คัดลอก")
    see("ยกเลิกข้อความ", there=False, why="ข้อความของลูกค้าร้านยกเลิกไม่ได้")
    shot("37m-menu")
    press("ใส่ในออเดอร์", exact=True)
    see("หมายเหตุไม่เปลี่ยนราคา")
    shot("37n-note-new")
    press("ใส่ในออเดอร์", exact=True, last=True, wait=4)
    see("ใส่ในออเดอร์แล้ว: ขอข้าวน้อยหน่อยนะ")
    press("ขอข้าวน้อยหน่อยนะ", exact=True, last=True, hold=True)
    press("ตอบกลับ", exact=True)
    see("เลิกตอบกลับ")
    shot("37o-reply")
    adb("shell", "input", "text", "sure")
    time.sleep(1)
    press("ส่งข้อความ", exact=True, last=True, wait=4)
    see(": ขอข้าวน้อยหน่อยนะ", why="ข้อความที่ส่งต้องมีข้อความเดิมอยู่ในกรอบ")
    see("เลิกตอบกลับ", there=False, why="ส่งแล้วแถบตอบกลับต้องปิด")
    shot("37p-replied")
    press("sure", exact=True, last=True, hold=True)
    press("ยกเลิกข้อความ", exact=True)
    see("ลูกค้าอาจอ่านไปแล้ว")
    shot("37q-unsend-ask")
    press("ยกเลิกข้อความ", exact=True, last=True, wait=4)
    see("คุณยกเลิกข้อความแล้ว")
    shot("37r-unsent")


def stickers():
    """ข้อความด่วนตามสถานะ และสติกเกอร์: แตะแล้วส่งทันที แผงยังเปิดอยู่ · ตอบกลับได้ ไม่มีคัดลอก"""
    open_page("?chat=ci-o2")
    see("คิวเยอะ ขอเวลาอีกนิดนะ")
    shot("37s-quick")
    press("สติกเกอร์", exact=True)
    see("ใช้ล่าสุด")
    see("คิวเยอะ ขอเวลาอีกนิดนะ", there=False, why="เปิดแผงสติกเกอร์แล้วข้อความด่วนต้องซ่อน")
    shot("37t-stickers")
    press("สติกเกอร์ กำลังทำ", exact=True, last=True, wait=4)
    see("ใช้ล่าสุด", why="แผงต้องยังเปิดอยู่หลังส่งสติกเกอร์")
    press("ปิดสติกเกอร์", exact=True)
    see("สติกเกอร์ กำลังทำ")
    shot("37u-sent")
    press("สติกเกอร์ กำลังทำ", exact=True, last=True, hold=True)
    see("ยกเลิกข้อความ")
    see("คัดลอก", there=False, why="เมนูของสติกเกอร์ต้องไม่มีคัดลอก")
    press("ตอบกลับ", exact=True)
    see("เลิกตอบกลับ")
    adb("shell", "input", "text", "soon")
    time.sleep(1)
    press("ส่งข้อความ", exact=True, last=True, wait=4)
    see("ตอบกลับ คุณ: สติกเกอร์ กำลังทำ")
    shot("37v-replied")


def charges():
    """เก็บเงินเพิ่มด้วย QR ในแชท: เช็กสลิปที่ลูกค้าแนบ ส่งคำขอใหม่จากแผง ＋ แล้วยกเลิก · ข้อความขอเพิ่มเลือกใส่ฟรีหรือเก็บเงินได้"""
    open_page("?chat=ci-o4")
    see("รอเช็กเงิน")
    see("สลิปของลูกค้า")
    shot("38a-charge-check")
    press("ไม่พบเงินเข้า", exact=True)
    see("ไม่พบเงิน 35฿ ใช่ไหม")
    shot("38b-charge-missing")
    press("กลับไปเช็ก", exact=True)
    press("ได้รับเงินแล้ว", exact=True, wait=4)
    see("จ่ายเพิ่มแล้ว 35฿")
    open_page("?chat=ci-o2")
    press("เปิดเมนู")
    press("เก็บเงินเพิ่ม", exact=True)
    see("จำนวนเงิน 0 บาท")
    press("4", exact=True, wait=0.5)
    press("5", exact=True, wait=0.5)
    see("จำนวนเงิน 45 บาท")
    shot("38c-charge-pad")
    press("ส่ง QR 45฿ ในแชท", exact=True, wait=4)
    see("รอลูกค้าจ่าย")
    shot("38d-charge-sent")
    press("ยกเลิก", exact=True, last=True, wait=4)
    see("ร้านยกเลิกการเก็บเงินเพิ่ม")
    sql("INSERT OR REPLACE INTO order_messages (id, order_id, sender, body, created_at, kind) VALUES ('ci-rm2', 'ci-o2', 'customer', 'ขอไข่ต้มเพิ่ม 1 ฟอง', unixepoch() + 5, 'text')")
    open_page("?chat=ci-o2")
    press("ขอไข่ต้มเพิ่ม 1 ฟอง", exact=True, last=True, hold=True)
    press("ใส่ในออเดอร์", exact=True)
    see("ใส่ฟรี")
    shot("38e-free-or-charge")
    press("เก็บเงินเพิ่ม", exact=True, last=True)
    see("จำนวนเงิน 0 บาท")
    see("ขอไข่ต้มเพิ่ม 1 ฟอง", why="ข้อความของลูกค้าต้องมาเป็นหมายเหตุ")


def photos():
    """รูปในแชท: แถวเดียวไม่เกิน 3 ช่อง แตะแล้วปัดดูทุกรูป และรูปทั้งหมดในห้อง"""
    subprocess.run(["node", "scripts/ci-chat-photos.mjs", "shop1", "ci-o4", "5"], check=True)
    open_page("?chat=ci-o4")
    see("และอีก 2 รูป")
    shot("37g-photos-row")
    press("รูปที่คุณส่ง", exact=True)
    see("จาก 5")
    shot("37h-photo-open")
    W, H = screen()
    adb("shell", "input", "swipe", str(int(W * 0.8)), str(H // 2), str(int(W * 0.2)), str(H // 2), "200")
    time.sleep(2)
    see("จาก 5")
    shot("37i-photo-next")
    press("ปิด", exact=True)
    press("ตัวเลือกแชท")
    press("รูปในแชท", exact=True)
    see("วันนี้")
    shot("37j-photos-all")


for part in (orders, undo, owner, holidays, deals, staff, widget, many, unpaid, notes, replies, stickers, charges, photos, setup, pending, entry):
    part()
sys.exit(0 if ok else 1)
