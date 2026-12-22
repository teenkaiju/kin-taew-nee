"""กดปุ่มจริงในแอปร้านค้าบนเครื่องจำลอง (ใช้ใน ci-screenshots.sh เท่านั้น) · ผลที่บันทึกตรวจด้วย scripts/ci-shop-verify.sh"""
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

PKG = "com.kintaewnee.shop"


def adb(*args):
    return subprocess.run(["adb", *args], capture_output=True, text=True, timeout=60).stdout


def open_page(page):
    adb("shell", "am", "force-stop", PKG)
    adb("shell", f"am start -W -n {PKG}/.MainActivity --es ktn.api_base http://10.0.2.2:8787/api --es ktn.open '{page}' --es ktn.demo_email shop1 --es ktn.demo_password 1234")
    time.sleep(6)


def nodes():
    adb("shell", "uiautomator", "dump", "/sdcard/flow.xml")
    xml = adb("exec-out", "cat", "/sdcard/flow.xml")
    try:
        root = ET.fromstring(xml)
    except ET.ParseError:
        return []
    out = []
    for n in root.iter("node"):
        for text in (n.get("text"), n.get("content-desc")):
            if text:
                x1, y1, x2, y2 = map(int, re.findall(r"\d+", n.get("bounds")))
                out.append((text, (x1 + x2) // 2, (y1 + y2) // 2, y2 - y1))
    return out


W, H = map(int, re.findall(r"(\d+)x(\d+)", adb("shell", "wm", "size"))[-1])


def tap(part, scroll=True, wait=2.5):
    """แตะสิ่งแรกที่มีข้อความนี้ · ไม่เจอหรือชิดขอบล่างก็เลื่อนลงหา"""
    seen = []
    for _ in range(7):
        seen = nodes()
        hit = next((n for n in seen if part in n[0] and n[3] > 4 and n[2] < H * (0.88 if scroll else 0.99)), None)
        if hit:
            adb("shell", "input", "tap", str(hit[1]), str(hit[2]))
            print(f"FLOW tap {part}")
            time.sleep(wait)
            if wait >= 4:  # จังหวะที่บันทึก: พิมพ์ข้อความบนจอ (รวม toast) ไว้ดูเหตุถ้าพลาด
                print("FLOW screen " + " | ".join(n[0] for n in nodes())[:700])
            return True
        if scroll:
            adb("shell", "input", "swipe", str(W // 2), str(int(H * 0.7)), str(W // 2), str(int(H * 0.4)), "400")
        time.sleep(1)
    print(f"::error::หาไม่เจอ: {part} · บนจอมี " + " | ".join(n[0] for n in seen)[:900])
    return False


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
