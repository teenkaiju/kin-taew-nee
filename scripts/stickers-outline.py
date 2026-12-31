"""สติกเกอร์ในแชท: แปลงตัวหนังสือเป็นเส้น (ฟอนต์ไม่เพี้ยน) และใส่ขอบขาวรอบตัวให้เห็นในโหมดมืด
ต้นฉบับ docs/design/chat/stickers/*.svg → เว็บ src/assets/stickers · iOS Assets.xcassets/Stickers ทั้งสองแอป
รันเมื่อแก้หรือเพิ่มสติกเกอร์: python3 -m pip install fonttools uharfbuzz && python3 scripts/stickers-outline.py"""
import copy, json, re
from pathlib import Path
from xml.etree import ElementTree as ET
import uharfbuzz as hb
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = Path(__file__).resolve().parent.parent
FONT = ROOT / "ios-shop/KinTaewNeeShop/App/NotoSansThai.ttf"
WEB = ROOT / "src/assets/stickers"
APPS = [ROOT / "ios/KinTaewNee/Assets.xcassets/Stickers", ROOT / "ios-shop/KinTaewNeeShop/Assets.xcassets/Stickers"]
NS = "{http://www.w3.org/2000/svg}"
EDGE = 7  # ขอบขาวรอบตัว (หน่วยเดียวกับไฟล์ต้นฉบับ รวมสองข้าง)
SHAPES = {NS + t for t in ("path", "rect", "circle")}

ET.register_namespace("", NS[1:-1])
tt = TTFont(FONT)
if "fvar" in tt:
    tt = instantiateVariableFont(tt, {a.axisTag: 700 if a.axisTag == "wght" else a.defaultValue for a in tt["fvar"].axes})
bold = Path("/tmp/noto-thai-bold.ttf")
tt.save(bold)
glyphs, names, upem = tt.getGlyphSet(), tt.getGlyphOrder(), tt["head"].unitsPerEm
shaper = hb.Font(hb.Face(bold.read_bytes()))


def outline(text, size, cx, y):
    buf = hb.Buffer()
    buf.add_str(text)
    buf.guess_segment_properties()
    hb.shape(shaper, buf)
    k = size / upem
    x = cx - sum(p.x_advance for p in buf.glyph_positions) * k / 2
    out = []
    for info, pos in zip(buf.glyph_infos, buf.glyph_positions):
        pen = SVGPathPen(glyphs, ntos=lambda v: f"{v:.1f}".rstrip("0").rstrip("."))
        glyphs[names[info.codepoint]].draw(TransformPen(pen, (k, 0, 0, -k, x + pos.x_offset * k, y - pos.y_offset * k)))
        out.append(pen.getCommands())
        x += pos.x_advance * k
    return "".join(out)


def white(node):
    """สำเนาสีขาวที่หนากว่าเดิม วางไว้ข้างหลัง"""
    for e in node.iter():
        if e.tag not in SHAPES:
            continue
        w = float(e.get("stroke-width", 0)) if e.get("stroke", "none") != "none" else 0
        if e.get("fill") != "none":
            e.set("fill", "#fff")
        e.set("stroke", "#fff")
        e.set("stroke-width", f"{w + EDGE:g}")
        e.set("stroke-linejoin", "round")
        e.set("stroke-linecap", "round")
    return node


WEB.mkdir(parents=True, exist_ok=True)
for app in APPS:
    app.mkdir(parents=True, exist_ok=True)
    (app / "Contents.json").write_text(json.dumps({"info": {"author": "xcode", "version": 1}, "properties": {"provides-namespace": True}}, indent=2) + "\n")
for src in sorted((ROOT / "docs/design/chat/stickers").glob("*.svg")):
    code = re.sub(r"^\d+-", "", src.stem)
    svg = ET.parse(src).getroot()
    parts = list(svg)
    text = next(p for p in parts if p.tag == NS + "text")
    art = [p for p in parts if p is not text]
    d = outline(text.text, float(text.get("font-size")), float(text.get("x")), float(text.get("y")))
    for p in parts:
        svg.remove(p)
    # ตัวหนังสือมีขอบขาวของตัวเองอยู่แล้ว
    svg.extend([white(copy.deepcopy(p)) for p in art])
    svg.append(ET.Element(NS + "path", {"d": d, "fill": "#fff", "stroke": "#fff", "stroke-width": text.get("stroke-width"), "stroke-linejoin": "round"}))
    svg.extend(art)
    svg.append(ET.Element(NS + "path", {"d": d, "fill": text.get("fill")}))
    for a in ("role", "aria-label"):
        svg.attrib.pop(a, None)
    body = ET.tostring(svg, encoding="unicode") + "\n"
    (WEB / f"{code}.svg").write_text(body)
    for app in APPS:
        s = app / f"{code}.imageset"
        s.mkdir(exist_ok=True)
        (s / f"{code}.svg").write_text(body)
        (s / "Contents.json").write_text(
            json.dumps({"images": [{"filename": f"{code}.svg", "idiom": "universal"}], "info": {"author": "xcode", "version": 1}, "properties": {"preserves-vector-representation": True}}, indent=2) + "\n"
        )
    print(code, len(body))
