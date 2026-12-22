"""ต่อภาพหน้าจอเป็นภาพเดียวแล้วพิมพ์ base64 ลง log (ดูผลจาก log ได้เลย)"""
import base64, glob, io, os, sys
from PIL import Image
names = sys.argv[2].split(",") if len(sys.argv) > 2 else None
files = [f"{sys.argv[1]}/{n}.png" for n in names] if names else sorted(glob.glob(sys.argv[1] + "/*.png"))
files = [f for f in files if os.path.exists(f)]
H = 620
ims = []
for f in files:
    i = Image.open(f).convert("RGB"); i = i.resize((round(i.width * H / i.height), H)); ims.append(i)
if ims:
    out = Image.new("RGB", (sum(i.width + 6 for i in ims), H), "white"); x = 0
    for i in ims: out.paste(i, (x, 0)); x += i.width + 6
    b = io.BytesIO(); out.save(b, "JPEG", quality=55); s = base64.b64encode(b.getvalue()).decode()
    print("MONTAGE", [os.path.basename(f) for f in files])
    for k in range(0, len(s), 4000): print("B64:" + s[k:k + 4000])
