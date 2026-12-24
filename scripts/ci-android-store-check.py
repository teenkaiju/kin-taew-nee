"""ตรวจไฟล์ AAB ว่าผ่านเกณฑ์ทางเทคนิคของ Google Play ที่เครื่องตรวจเองได้: ไลบรารี native รองรับหน่วยความจำหน้า 16 KB

ใช้: python3 scripts/ci-android-store-check.py app-release.aab
"""
import struct
import sys
import zipfile

PAGE = 16384


def load_aligns(data: bytes) -> list[int]:
    """p_align ของทุก PT_LOAD ในไฟล์ ELF 64 บิต"""
    if data[:4] != b"\x7fELF" or data[4] != 2:
        raise ValueError("ไม่ใช่ ELF 64 บิต")
    phoff = struct.unpack_from("<Q", data, 32)[0]
    size, count = struct.unpack_from("<HH", data, 54)
    heads = [struct.unpack_from("<IIQQQQQQ", data, phoff + i * size) for i in range(count)]
    return [h[7] for h in heads if h[0] == 1]


bad = 0
with zipfile.ZipFile(sys.argv[1]) as z:
    libs = [n for n in z.namelist() if n.endswith(".so") and ("/arm64-v8a/" in n or "/x86_64/" in n)]
    for name in sorted(libs):
        ok = min(load_aligns(z.read(name))) >= PAGE
        print(("OK   " if ok else "BAD  ") + name)
        if not ok:
            bad += 1
            print(f"::error::{name} ไม่รองรับหน้า 16 KB (Google Play ไม่รับ) อัปเดตไลบรารีที่ใส่ไฟล์นี้มา")
print(f"native libs {len(libs)} · ไม่ผ่าน {bad}")
sys.exit(1 if bad else 0)
