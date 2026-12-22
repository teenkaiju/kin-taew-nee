"""พิมพ์ข้อความบนจอจาก uiautomator dump เป็นบรรทัดเดียว (ใช้ใน ci-screenshots.sh เท่านั้น)"""
import re
import sys
import xml.etree.ElementTree as ET

name, path = sys.argv[1:3]
out = []
for n in ET.parse(path).iter("node"):
    text = n.get("text") or (n.get("content-desc") and f"[{n.get('content-desc')}]")
    if text:
        x1, y1, x2, y2 = map(int, re.findall(r"\d+", n.get("bounds")))
        out.append(f"{y1},{x1}-{x2} {text}".replace("\n", " "))
print(f"SCREEN {name}: " + " | ".join(out))
