"""กดปุ่มจริงในแอปร้านค้าบนเครื่องจำลอง (ใช้ใน ci-screenshots.sh เท่านั้น) · ผลที่บันทึกตรวจด้วย scripts/ci-shop-verify.sh"""
import sys
import time

from ci_ui import adb, open_page, tap

ok = True
open_page("orders")
ok &= tap("เงินเข้าแล้ว · เริ่มทำ", wait=4)
open_page("orders")
ok &= tap("กำลังทำ ")
ok &= tap("ทำเสร็จ · เรียกลูกค้า", wait=4)

open_page("?chat=ci-o2")
ok &= tap("รับคำขอ", wait=4)
ok &= tap("พิมพ์ข้อความถึงลูกค้า", scroll=False)
adb("shell", "input", "text", "Flow%stest")
time.sleep(1)
ok &= tap("ส่งข้อความ", scroll=False, wait=4)

open_page("orders")
ok &= tap("+ ออกคิว")
ok &= tap("เพิ่ม ข้าวมันไก่ต้ม", scroll=False)
ok &= tap("ออกเลขคิว", scroll=False, wait=4)

open_page("menu")
ok &= tap("มีขาย แตะเมื่อหมด", wait=4)
sys.exit(0 if ok else 1)
