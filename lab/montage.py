"""lab เท่านั้น: พิมพ์ภาพเป็น base64 ลง log · คู่ -l/-p ต่อเป็นภาพเดียว"""
import base64, glob, io, os, sys
from PIL import Image
H = 760
files = sorted(glob.glob(sys.argv[1] + "/*.png"))
groups = {}
for f in files:
    b = os.path.basename(f)[:-4]
    groups.setdefault(b[:-2] if b[-2:] in ("-l", "-p") else b, []).append(f)
for name, fs in groups.items():
    ims = [Image.open(f).convert("RGB") for f in fs]
    H = max(760, min(1700, max(i.height for i in ims))) if ims[0].height > 2.4 * ims[0].width else 760
    ims = [i.rotate(90, expand=True) if f.endswith("-l.png") and i.height > i.width else i for i, f in zip(ims, fs)]
    ims = [i.resize((round(i.width * H / i.height), H), Image.LANCZOS) for i in ims]
    out = Image.new("RGB", (sum(i.width + 6 for i in ims), H), "white"); x = 0
    for i in ims: out.paste(i, (x, 0)); x += i.width + 6
    b = io.BytesIO(); out.save(b, "JPEG", quality=62)
    s = base64.b64encode(b.getvalue()).decode()
    print("MONTAGE", name)
    for k in range(0, len(s), 4000): print("B64:" + s[k:k + 4000])
