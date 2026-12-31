"""ตัวช่วยกดและอ่านหน้าจอเครื่องจำลอง ใช้ร่วมกันใน ci-flow.py (มือถือ) และ ci-tablet-flow.py (แท็บเล็ต)"""
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

PKG = "com.kintaewnee.shop"


def adb(*args):
    return subprocess.run(["adb", *args], capture_output=True, text=True, timeout=60).stdout


def open_page(page, user="shop1", extra=""):
    if adb("get-state").strip() != "device":  # เครื่องจำลองดับกลางทาง: จบเลย ไม่งั้นรอเครื่องจนหมดเวลา
        sys.exit("::error::เครื่องจำลองดับ รันงานนี้ใหม่")
    adb("shell", "am", "force-stop", PKG)
    adb("shell", f"am start -W -n {PKG}/.MainActivity --es ktn.api_base http://10.0.2.2:8787/api --es ktn.open '{page}' --es ktn.demo_email {user} --es ktn.demo_password 1234 {extra}")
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
                out.append((text, (x1 + x2) // 2, (y1 + y2) // 2, y2 - y1, n.get("checked") == "true"))
    return out


def screen():
    return map(int, re.findall(r"(\d+)x(\d+)", adb("shell", "wm", "size"))[-1])


def tap(part, scroll=True, wait=2.5, exact=False, on=False, last=False, hold=False):
    """แตะสิ่งแรกที่มีข้อความนี้ (on = เฉพาะสวิตช์ที่เปิดอยู่ · last = ตัวล่างสุด เช่น ปุ่มที่ชื่อเหมือนหัวหน้า · hold = กดค้าง) · ไม่เจอหรือชิดขอบล่างก็เลื่อนลงหา"""
    W, H = screen()
    seen = []
    for _ in range(7):
        seen = nodes()
        hit = next((n for n in (seen[::-1] if last else seen) if (n[0] == part if exact else part in n[0]) and (n[4] or not on) and n[3] > 4 and n[2] < H * (0.88 if scroll else 0.99)), None)
        if hit:
            at = [str(hit[1]), str(hit[2])]
            adb("shell", "input", *(["swipe", *at, *at, "900"] if hold else ["tap", *at]))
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
