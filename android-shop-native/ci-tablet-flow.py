"""กดปุ่มจริงบนจอแท็บเล็ต (ใช้ใน ci-tablet.sh เท่านั้น ใช้ข้อมูล seed-ci-tablet.sql) · คู่กับ ios-shop/KinTaewNeeShopUITests/TabletTests.swift"""
import subprocess
import sys
import time

from ci_ui import adb, nodes, open_page, tap

ok = True


def expect(part, why, there=True):
    """บนจอต้องมี (หรือต้องไม่มี) ข้อความนี้ · รอได้ถึง 10 วินาที"""
    global ok
    seen = []
    for _ in range(5):
        seen = [n[0] for n in nodes()]
        if any(part in t for t in seen) == there:
            return
        time.sleep(1.5)
    ok = False
    print(f"::error::{why} · " + " | ".join(seen)[:900])


def count(label):
    return sum(1 for n in nodes() if n[0] == label)


def shot(name):
    with open(f"shots/tablet/{name}.png", "wb") as f:
        f.write(subprocess.run(["adb", "exec-out", "screencap", "-p"], capture_output=True, timeout=60).stdout)


# สิทธิ์พนักงาน: หน้าร้านไม่เห็นหน้าแก้เมนูและเรื่องเงิน · พนักงานส่งเห็นแค่งานส่งกับบัญชี
open_page("orders", "shop4")
expect("ของหมด", "หน้าร้านต้องมีแท็บของหมด")
expect("เพิ่มเติม", "หน้าร้านไม่ควรเห็นแท็บเพิ่มเติม", there=False)
open_page("orders", "shop5")
expect("ส่งถึงแล้ว", "พนักงานส่งต้องมีปุ่มส่งถึงแล้ว")
expect("หาตึกไม่เจอ ช่วยบอกทางหน่อย", "พนักงานส่งต้องมีข้อความด่วนตามสถานะ")
expect("ขายหน้าร้าน", "พนักงานส่งไม่ควรเห็นปุ่มขายหน้าร้าน", there=False)

# ออเดอร์ใหม่ขึ้นเต็มจอ กดดูทีหลังแล้วกลับบอร์ด
open_page("orders", extra="--es ktn.new_order 1")
expect("ออเดอร์ใหม่ ", "ออเดอร์ใหม่ต้องขึ้นเต็มจอ")
ok &= tap("หยุดเสียง", scroll=False)
expect("หยุดเสียง", "หน้าออเดอร์ใหม่ยังค้างอยู่", there=False)
expect("กำลังทำ", "ต้องกลับมาที่บอร์ด")

# ตรวจสลิปแล้วกลับบอร์ด
open_page("slip=ci-t3")
expect("ตรวจสลิป #A113", "ต้องเปิดหน้าตรวจสลิป")
ok &= tap("กลับ", scroll=False, exact=True)
expect("พร้อมแล้ว", "ปิดหน้าสลิปแล้วต้องกลับบอร์ด")

# แนวตั้งเห็นรายการยาวกว่า
adb("shell", "wm", "size", "1200x1920")
time.sleep(3)

# รับออเดอร์ที่จ่ายครบจากบอร์ด
open_page("orders")
before = count("รับออเดอร์")
ok &= tap("รับออเดอร์", scroll=False, wait=2, exact=True)
if before == 0 or count("รับออเดอร์") != before - 1:
    ok = False
    print(f"::error::กดรับแล้วใบยังอยู่ช่องใหม่ ({before})")
expect("แจ้งลูกค้าในอีก", "รับแล้วต้องมีแถบย้อนกลับ")
shot("22-accepted")

# เพิ่มเติม: เจอเรื่องคืนเงินที่ค้างก่อน · พนักงานใช้ทั้งจอและกลับมารายการได้
open_page("more")
expect("โอนคืนให้", "เพิ่มเติมต้องเปิดเรื่องคืนเงินที่ค้าง")
ok &= tap("พนักงาน", scroll=False, exact=True)
expect("สิทธิ์ของแต่ละแบบ", "หน้าพนักงานต้องมีตารางสิทธิ์")
ok &= tap("กลับไปรายการเพิ่มเติม", scroll=False)
expect("รายงานยอดขาย", "ต้องกลับมารายการเพิ่มเติม")

# แชท: แตะรายการซ้ายแล้วเปิดช่องขวา (A111 ใหม่สุดในข้อมูลจำลอง อยู่บนสุดเสมอ)
open_page("chat")
ok &= tap("A111", scroll=False)
expect("พิมพ์ข้อความถึงลูกค้า", "ห้องแชทต้องเปิดในช่องขวา")

# เมนู: แก้ราคาแล้วรายการกลางต้องเปลี่ยนตาม
open_page("menu")
ok &= tap("40", scroll=False, exact=True)
adb("shell", "input", "keyevent", "KEYCODE_MOVE_END")
adb("shell", "input", "text", "7")
time.sleep(1)
ok &= tap("บันทึก", scroll=False, wait=4)
expect("407฿", "ราคาใหม่ต้องขึ้นในรายการเมนู")
shot("31-menu-saved")

# แก้หลายเมนู: ฟอร์มแก้หุบ แถบล่างขึ้น เลือกทั้งหมดได้ แล้วกลับเหมือนเดิม
ok &= tap("แก้หลายเมนู", scroll=False, exact=True)
ok &= tap("เลือกทั้งหมด", scroll=False, exact=True)
expect("เลือกแล้ว ", "เลือกทั้งหมดแล้วต้องบอกจำนวน")
shot("32-menu-bulk")
ok &= tap("เสร็จ", scroll=False, exact=True)
expect("แก้หลายเมนู", "กดเสร็จแล้วต้องกลับหน้าเมนูปกติ")
sys.exit(0 if ok else 1)
