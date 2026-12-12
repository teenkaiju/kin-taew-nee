import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { t } from "@/lib/i18n.ts";
import { encodeCanvas } from "@/lib/image.ts";

/** ขนาดรูปที่แอปใช้จริง (กรอบครอปล็อกสัดส่วนตามนี้) */
export const IMAGE_SPECS = {
  shop: {
    w: 1200,
    h: 675,
    ratio: "16:9",
    label: "รูปหน้าร้าน",
    tips: ["แนวนอน 16:9 · อย่างน้อย 1200 × 675 px", "ถ่ายหน้าร้านหรือเมนูขายดี ในที่สว่าง", "ไม่มีตัวหนังสือหรือโลโก้เต็มรูป"],
  },
  menu: {
    w: 800,
    h: 800,
    ratio: "1:1",
    label: "รูปเมนู",
    tips: ["จัตุรัส 1:1 · อย่างน้อย 800 × 800 px", "ถ่ายจานจากด้านบนหรือเฉียงเล็กน้อย อาหารอยู่กลางรูป", "พื้นหลังเรียบ แสงธรรมชาติ"],
  },
  banner: {
    w: 1200,
    h: 400,
    ratio: "3:1",
    label: "แบนเนอร์โฆษณา",
    tips: ["แนวนอนยาว 3:1 · 1200 × 400 px", "เมนูเด่นชิดกลาง ขอบซ้าย-ขวาอาจถูกตัดบนจอเล็ก", "ตัวหนังสือบนรูปให้น้อย ชื่อร้านระบบใส่ให้แล้ว"],
  },
} as const;
export type ImageKind = keyof typeof IMAGE_SPECS;

/** ปุ่ม ⓘ: กดแล้วบอกว่ารูปแบบไหนเหมาะ */
export function ImageTips({ kind }: { kind: ImageKind }) {
  const [open, setOpen] = useState(false);
  const spec = IMAGE_SPECS[kind];
  return (
    <span className="img-tips">
      <button type="button" className="info-btn" aria-expanded={open} aria-label={t("รูปที่เหมาะกับ{0}", { 0: t(spec.label) })} onClick={() => setOpen(!open)}>
        ⓘ
      </button>
      {open && (
        <span className="img-tips-pop" role="note">
          <b>{t("ⓘ รูปที่เหมาะ")}</b>
          {spec.tips.map((x) => (
            <span key={x}>• {t(x)}</span>
          ))}
          <span>• {t("ไฟล์ JPG/PNG · ระบบย่อให้อัตโนมัติ")}</span>
        </span>
      )}
    </span>
  );
}

/**
 * หน้าต่างปรับรูปให้พอดีกรอบ: ลากเพื่อเลื่อน · ซูมด้วยแถบเลื่อน/ลูกกลิ้ง/2 นิ้ว
 * ได้ไฟล์ WebP ขนาดตามที่แอปใช้จริง (เบราว์เซอร์ที่บีบ WebP ไม่ได้ใช้ตัวแปลงในแอป · ไม่ได้จริง ๆ เป็น JPEG)
 */
export function ImageCropDialog({ file, kind, onCancel, onDone }: { file: File; kind: ImageKind; onCancel: () => void; onDone: (f: File) => void }) {
  const spec = IMAGE_SPECS[kind];
  const frame = useRef<HTMLDivElement>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 }); // เลื่อนจากกึ่งกลาง (สัดส่วนของกรอบ)
  const drag = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number; z: number } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => setImg(im);
    im.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onCancel]);

  // ขนาดรูปที่ zoom=1 ต้องคลุมกรอบพอดี (cover)
  const aspect = spec.w / spec.h;
  const cover = img ? Math.max(img.width / img.height / aspect, 1) : 1; // ความกว้างรูป/ความกว้างกรอบ ที่ zoom 1
  const imgW = cover * zoom; // หน่วย = ความกว้างกรอบ
  const imgH = img ? imgW * (img.height / img.width) * aspect : 1; // หน่วย = ความสูงกรอบ
  const clamp = (p: { x: number; y: number }) => ({
    x: Math.max(-(imgW - 1) / 2, Math.min((imgW - 1) / 2, p.x)),
    y: Math.max(-(imgH - 1) / 2, Math.min((imgH - 1) / 2, p.y)),
  });
  const cur = clamp(pos);

  function setZoomClamped(z: number) {
    setZoom(Math.max(1, Math.min(4, z)));
  }

  function down(e: RPointerEvent) {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), z: zoom };
      drag.current = null;
    } else drag.current = { x: e.clientX, y: e.clientY, px: cur.x, py: cur.y };
  }
  function move(e: RPointerEvent) {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.current && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      setZoomClamped((pinch.current.z * Math.hypot(a.x - b.x, a.y - b.y)) / pinch.current.d);
      return;
    }
    const box = frame.current?.getBoundingClientRect();
    if (!drag.current || !box) return;
    setPos(clamp({ x: drag.current.px + (e.clientX - drag.current.x) / box.width, y: drag.current.py + (e.clientY - drag.current.y) / box.height }));
  }
  function up(e: RPointerEvent) {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    drag.current = null;
  }

  async function done() {
    if (!img) return;
    setBusy(true);
    const canvas = document.createElement("canvas");
    // ไม่ขยายรูปเล็กให้แตก: ถ้ารูปต้นฉบับเล็กกว่าขนาดเป้า ใช้ขนาดเท่าที่มี
    const srcPerFrame = img.width / imgW; // พิกเซลต้นฉบับต่อความกว้างกรอบ 1 หน่วย
    const scale = Math.min(1, srcPerFrame / spec.w);
    canvas.width = Math.round(spec.w * scale);
    canvas.height = Math.round(spec.h * scale);
    const sx = ((imgW - 1) / 2 - cur.x) * srcPerFrame;
    const sy = ((imgH - 1) / 2 - cur.y) * (img.height / imgH);
    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, sx, sy, srcPerFrame, img.height / imgH, 0, 0, canvas.width, canvas.height);
    const out = await encodeCanvas(canvas, 0.82, kind).catch(() => null);
    setBusy(false);
    if (out) onDone(out);
  }

  return (
    <div className="sheet crop-sheet" role="dialog" aria-modal="true" aria-label={t("ปรับรูปให้พอดีกรอบ")}>
      <div className="crop-body stack">
        <div className="row between">
          <h2 style={{ margin: 0 }}>{t("ปรับรูปให้พอดีกรอบ")}</h2>
          <span className="small muted">{t("สัดส่วน {0} (ล็อก)", { 0: spec.ratio })}</span>
        </div>
        <div
          ref={frame}
          className="crop-frame"
          style={{ aspectRatio: `${spec.w} / ${spec.h}` }}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onWheel={(e) => setZoomClamped(zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08))}
        >
          {img && (
            <img
              src={img.src}
              alt=""
              draggable={false}
              style={{
                width: `${imgW * 100}%`,
                left: `${(0.5 - imgW / 2 + cur.x) * 100}%`,
                top: `${(0.5 - imgH / 2 + cur.y) * 100}%`,
              }}
            />
          )}
          <span className="crop-grid" aria-hidden="true" />
        </div>
        <span className="small muted">{t("ลากรูปเพื่อเลื่อน · หมุนลูกกลิ้งหรือใช้ 2 นิ้วเพื่อซูม")}</span>
        <label className="row" style={{ gap: 10 }}>
          <span className="small">{t("ซูม")}</span>
          <input type="range" min="1" max="4" step="0.01" value={zoom} onChange={(e) => setZoomClamped(Number(e.target.value))} style={{ flex: 1 }} />
        </label>
        <div className="row" style={{ gap: 8, justifyContent: "flex-end" }}>
          <button className="btn" onClick={onCancel}>
            {t("ยกเลิก")}
          </button>
          <button className="btn primary" onClick={done} disabled={!img || busy}>
            {busy ? t("กำลังเตรียมรูป…") : t("ใช้รูปนี้")}
          </button>
        </div>
      </div>
    </div>
  );
}

/** ใช้ง่าย: pick(ไฟล์ที่เลือก) → เปิดหน้าต่างครอป → onDone(ไฟล์ที่ครอปแล้ว) · วาง dialog ไว้ในหน้า */
export function useImageCrop(kind: ImageKind, onDone: (f: File) => void) {
  const [file, setFile] = useState<File | null>(null);
  const dialog = file ? (
    <ImageCropDialog
      file={file}
      kind={kind}
      onCancel={() => setFile(null)}
      onDone={(f) => {
        setFile(null);
        onDone(f);
      }}
    />
  ) : null;
  return { pick: setFile, dialog };
}
