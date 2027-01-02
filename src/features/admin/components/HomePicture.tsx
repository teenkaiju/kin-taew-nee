/**
 * ใส่รูปของเรา: ตรวจขนาดก่อน · เล็กกว่าที่กำหนด = ไม่ให้ใช้ · สัดส่วนไม่ตรงหรือใหญ่กว่า = จัดกรอบ แล้วย่อเป็นขนาดพอดี
 * หน้าต่างแสดงพื้นที่ที่ปุ่มจะบังตัวหนังสือ
 */
import { useEffect, useId, useRef, useState } from "react";
import { PICTURE_MAX_BYTES, PICTURES, type Picture } from "@shared/home-extras.ts";
import { upload } from "@/lib/api.ts";
import { t } from "@/lib/i18n.ts";

const readImage = (file: File) =>
  new Promise<HTMLImageElement>((ok, bad) => {
    const im = new Image();
    im.onload = () => ok(im);
    im.onerror = bad;
    im.src = URL.createObjectURL(file);
  });
const toFile = (canvas: HTMLCanvasElement, q: number) =>
  new Promise<File>((ok, bad) => canvas.toBlob((b) => (b ? ok(new File([b], "home.jpg", { type: "image/jpeg" })) : bad(new Error("encode"))), "image/jpeg", q));

export function HomePicture({
  use,
  url,
  onDone,
  onClear,
}: {
  use: Picture;
  url: string | null;
  onDone: (r: { key: string; url: string }) => void;
  onClear?: () => void;
}) {
  const spec = PICTURES[use];
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function pick(file: File) {
    setError(null);
    if (!/^image\/(jpeg|png)$/.test(file.type)) return setError(t("รองรับเฉพาะรูป JPG หรือ PNG"));
    if (file.size > PICTURE_MAX_BYTES) return setError(t("รูปต้องไม่เกิน 3 MB"));
    const im = await readImage(file).catch(() => null);
    if (!im) return setError(t("เปิดรูปนี้ไม่ได้ ลองรูปอื่น"));
    if (im.width < spec.w || im.height < spec.h)
      return setError(t("รูปนี้ {0} × {1} เล็กกว่าที่ใช้ได้ รูปจะแตก ใช้รูปอย่างน้อย {2} × {3}", { 0: im.width, 1: im.height, 2: spec.w, 3: spec.h }));
    setImg(im);
  }
  async function send(canvas: HTMLCanvasElement) {
    setBusy(true);
    try {
      onDone(await upload<{ key: string; url: string }>(`/admin/home-extras/image?use=${use}`, await toFile(canvas, 0.88)));
      setImg(null);
    } catch (e: any) {
      setError(t(e.message));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="hx-pic">
      <span className="thumb" style={{ aspectRatio: `${spec.w} / ${spec.h}` }}>
        {url && <img src={url} alt={t("รูปที่เลือก")} />}
      </span>
      <span className="who">
        <strong>
          {spec.w} × {spec.h}
        </strong>
        <small>{t("JPG หรือ PNG ไม่เกิน 3 MB")}</small>
      </span>
      <label className="btn">
        {url ? t("เปลี่ยนรูป") : t("อัปโหลดรูป")}
        <input
          type="file"
          accept="image/png,image/jpeg"
          className="sr-only"
          aria-label={t("อัปโหลดรูป {0} × {1}", { 0: spec.w, 1: spec.h })}
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void pick(f);
          }}
        />
      </label>
      {url && onClear && (
        <button type="button" className="btn" onClick={onClear}>
          {t("เอารูปออก")}
        </button>
      )}
      {error && !img && (
        <span className="err" role="alert">
          {error}
        </span>
      )}
      {img && <Crop use={use} img={img} busy={busy} error={error} onCancel={() => setImg(null)} onPick={pick} onDone={send} />}
    </div>
  );
}

/** จัดรูปให้พอดีกรอบ: ลาก ปุ่มลูกศร หรือแถบเลื่อนเพื่อย่อขยาย */
function Crop({
  use,
  img,
  busy,
  error,
  onCancel,
  onPick,
  onDone,
}: {
  use: Picture;
  img: HTMLImageElement;
  busy: boolean;
  error: string | null;
  onCancel: () => void;
  onPick: (f: File) => void;
  onDone: (c: HTMLCanvasElement) => void;
}) {
  const spec = PICTURES[use];
  const id = useId();
  const frame = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; cx: number; cy: number } | null>(null);
  // ขยายได้จนพิกเซลจริงพอดีกรอบ ไม่เกินนั้น (รูปจะแตก)
  const fit = Math.max(spec.w / img.width, spec.h / img.height);
  const most = Math.max(1, 1 / fit);
  const [zoom, setZoom] = useState(1);
  const [at, setAt] = useState({ x: 0.5, y: 0.5 });
  useEffect(() => (setZoom(1), setAt({ x: 0.5, y: 0.5 })), [img]);
  useEffect(() => {
    frame.current?.focus();
    const key = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, []);
  const s = fit * zoom;
  const [w, h] = [img.width * s, img.height * s];
  const half = { x: spec.w / 2 / w, y: spec.h / 2 / h };
  const clamp = (v: number, e: number) => Math.min(1 - e, Math.max(e, v));
  const c = { x: clamp(at.x, half.x), y: clamp(at.y, half.y) };
  const move = (dx: number, dy: number, from = c) => setAt({ x: clamp(from.x + dx, half.x), y: clamp(from.y + dy, half.y) });
  const pc = (v: number) => `${v * 100}%`;
  return (
    <div className="sheet crop-sheet hx-crop" role="dialog" aria-modal="true" aria-labelledby={`${id}-h`}>
      <div className="crop-body">
        <div className="hx-crop-head">
          <div>
            <h2 id={`${id}-h`}>{t("จัดรูปให้พอดีกรอบ")}</h2>
            <span className="adm-help">{t("ลากรูปหรือเลื่อนแถบเพื่อย่อขยาย")}</span>
          </div>
          <button type="button" className="btn" onClick={onCancel}>
            {t("ยกเลิก")}
          </button>
          <label className="btn">
            {t("เลือกรูปใหม่")}
            <input
              type="file"
              accept="image/png,image/jpeg"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onPick(f);
              }}
            />
          </label>
          <button
            type="button"
            className="btn primary"
            disabled={busy}
            onClick={() => {
              const canvas = document.createElement("canvas");
              canvas.width = spec.w;
              canvas.height = spec.h;
              const x = canvas.getContext("2d")!;
              x.fillStyle = "#fff";
              x.fillRect(0, 0, spec.w, spec.h);
              x.imageSmoothingQuality = "high";
              x.drawImage(img, spec.w / 2 - c.x * w, spec.h / 2 - c.y * h, w, h);
              onDone(canvas);
            }}
          >
            {busy ? t("กำลังอัปโหลด…") : t("ใช้รูปนี้")}
          </button>
        </div>
        {error && (
          <span className="err" role="alert">
            {error}
          </span>
        )}
        <div className="hx-stage">
          <div
            ref={frame}
            className="hx-frame"
            tabIndex={0}
            role="group"
            aria-label={t("กรอบที่ลูกค้าเห็น ใช้ปุ่มลูกศรเลื่อนรูปได้")}
            style={{ aspectRatio: `${spec.w} / ${spec.h}`, maxWidth: `calc(56vh * ${spec.w / spec.h})` }}
            onKeyDown={(e) => {
              const d = { ArrowLeft: [0.02, 0], ArrowRight: [-0.02, 0], ArrowUp: [0, 0.02], ArrowDown: [0, -0.02] }[e.key];
              if (!d) return;
              e.preventDefault();
              move(d[0], d[1]);
            }}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current = { x: e.clientX, y: e.clientY, cx: c.x, cy: c.y };
            }}
            onPointerMove={(e) => {
              const g = drag.current;
              const box = frame.current?.getBoundingClientRect();
              if (!g || !box) return;
              move((-(e.clientX - g.x) / box.width) * (spec.w / w), (-(e.clientY - g.y) / box.height) * (spec.h / h), { x: g.cx, y: g.cy });
            }}
            onPointerUp={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)}
          >
            <img
              src={img.src}
              alt=""
              draggable={false}
              style={{ width: pc(w / spec.w), left: pc(0.5 - (c.x * w) / spec.w), top: pc(0.5 - (c.y * h) / spec.h) }}
            />
            {(use === "popup" || use === "poster") && <i className="no top" aria-hidden="true" />}
            {use === "poster" && <i className="no low" aria-hidden="true" />}
          </div>
          <label className="hx-zoom">
            <span>{t("ย่อ")}</span>
            <input
              type="range"
              min={1}
              max={most}
              step={0.01}
              disabled={most <= 1.001}
              value={zoom}
              aria-label={t("ย่อขยายรูป")}
              onChange={(e) => setZoom(Number(e.target.value))}
            />
            <span>{t("ขยาย")}</span>
          </label>
        </div>
        {(use === "popup" || use === "poster") && (
          <p className="adm-help hx-no">
            <i className="no" aria-hidden="true" />
            {use === "poster"
              ? t("อย่าวางข้อความตรงแถบลาย: มุมขวาบนเป็นปุ่มปิด ด้านล่างเป็นปุ่มกด ตัวหนังสือจะถูกบัง")
              : t("อย่าวางข้อความตรงแถบลาย: มุมขวาบนเป็นปุ่มปิด ตัวหนังสือจะถูกบัง")}
          </p>
        )}
      </div>
    </div>
  );
}
