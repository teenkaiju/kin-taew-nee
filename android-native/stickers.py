"""แปลงสติกเกอร์ปิ่นโต src/assets/stickers/*.svg เป็นรูปเส้นของ Android ให้ทั้งสองแอป (res/drawable/sticker_<รหัส>.xml)
เพิ่มหรือแก้แบบแล้วรันจากโฟลเดอร์หลักของโปรเจกต์: python3 android-native/stickers.py · แล้วเพิ่มชื่อใน Stickers.kt ของทั้งสองแอป"""
import pathlib
import re
import xml.etree.ElementTree as ET

ROOT = pathlib.Path(__file__).resolve().parent.parent
APPS = ("android-native", "android-shop-native")


def num(v):
    return f"{float(v):.4f}".rstrip("0").rstrip(".") or "0"


def color(v):
    return "#" + "".join(c * 2 for c in v[1:]).upper() if len(v) == 4 else v.upper()


def oval(cx, cy, rx, ry):
    return f"M{num(cx - rx)} {num(cy)}A{num(rx)} {num(ry)} 0 1 1 {num(cx + rx)} {num(cy)}A{num(rx)} {num(ry)} 0 1 1 {num(cx - rx)} {num(cy)}Z"


def path(e, tag):
    f = lambda k: float(e.get(k, 0))
    if tag == "path":
        return e.get("d")
    if tag == "circle":
        return oval(f("cx"), f("cy"), f("r"), f("r"))
    if tag == "ellipse":
        return oval(f("cx"), f("cy"), f("rx"), f("ry"))
    x, y, w, h = f("x"), f("y"), f("width"), f("height")
    r = min(f("rx"), w / 2, h / 2)
    a = f"A{num(r)} {num(r)} 0 0 1"
    return f"M{num(x + r)} {num(y)}H{num(x + w - r)}{a} {num(x + w)} {num(y + r)}V{num(y + h - r)}{a} {num(x + w - r)} {num(y + h)}H{num(x + r)}{a} {num(x)} {num(y + h - r)}V{num(y + r)}{a} {num(x + r)} {num(y)}Z"


def group(transform):
    """translate แล้ว rotate หรือ scale ในกลุ่มเดียว (Android ทำ scale → rotate → translate)"""
    out = {}
    for name, args in re.findall(r"(\w+)\(([^)]*)\)", transform):
        v = [float(x) for x in re.split(r"[ ,]+", args.strip())]
        if name == "translate" and not out:
            out |= {"translateX": v[0], "translateY": v[1]}
        elif name == "rotate" and "rotation" not in out and "scaleX" not in out:
            out |= {"rotation": v[0], "pivotX": v[1], "pivotY": v[2]}
        elif name == "scale" and "rotation" not in out:
            out |= {"scaleX": v[0], "scaleY": v[-1]}
        else:
            raise SystemExit(f"ยังไม่รองรับ {transform}")
    return " ".join(f'android:{k}="{num(v)}"' for k, v in out.items())


def draw(e, pad):
    tag = e.tag.split("}")[1]
    if e.get("transform"):
        inner = ET.Element(e.tag, {k: v for k, v in e.attrib.items() if k != "transform"})
        inner.extend(list(e))
        body = draw(inner, pad + "  ")
        return f"{pad}<group {group(e.get('transform'))}>\n{body}{pad}</group>\n"
    if tag in ("g", "svg"):
        return "".join(draw(x, pad) for x in e)
    if tag not in ("path", "rect", "circle", "ellipse"):
        raise SystemExit(f"ยังไม่รองรับ <{tag}>")
    out = [f'android:pathData="{path(e, tag)}"']
    if e.get("fill") != "none":
        out.append(f'android:fillColor="{color(e.get("fill", "#000"))}"')
    if e.get("stroke", "none") != "none":
        out.append(f'android:strokeColor="{color(e.get("stroke"))}" android:strokeWidth="{num(e.get("stroke-width", 1))}"')
        for k, name in (("stroke-linecap", "strokeLineCap"), ("stroke-linejoin", "strokeLineJoin")):
            if e.get(k):
                out.append(f'android:{name}="{e.get(k)}"')
    return f"{pad}<path {' '.join(out)} />\n"


if __name__ == "__main__":
    for svg in sorted((ROOT / "src/assets/stickers").glob("*.svg")):
        r = ET.parse(svg).getroot()
        x, y, w, h = (float(v) for v in r.get("viewBox").split())
        xml = (
            f'<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="{num(w)}dp" android:height="{num(h)}dp" android:viewportWidth="{num(w)}" android:viewportHeight="{num(h)}">\n'
            f'  <group android:translateX="{num(-x)}" android:translateY="{num(-y)}">\n{draw(r, "    ")}  </group>\n</vector>\n'
        )
        for app in APPS:
            (ROOT / app / "app/src/main/res/drawable" / f"sticker_{svg.stem}.xml").write_text(xml, encoding="utf8")
