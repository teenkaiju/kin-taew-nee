import { slipDateText } from "@/lib/slip-check.ts";
import { t } from "@/lib/i18n.ts";
import { readSlipWords } from "@/lib/slip-ocr.ts";
/**
 * อ่าน QR บนรูปสลิปในเครื่องลูกค้า (ต้องอ่านได้จึงส่งสลิปได้ เซิร์ฟเวอร์ตรวจ CRC ธนาคาร และกันซ้ำอีกชั้น)
 * ใช้ BarcodeDetector ของเบราว์เซอร์ก่อน (Android/Chrome) ถ้าไม่มีค่อยโหลด jsQR (แยกไฟล์ โหลดเมื่อจำเป็น, ไม่พึ่ง CDN ภายนอก)
 */

/**
 * บีบรูปจาก canvas เป็น WebP (เล็กกว่า JPEG ราว 25–30%)
 * - Chrome/Android: ใช้ตัวบีบของเบราว์เซอร์
 * - Safari (iPhone/Mac) บีบ WebP เองไม่ได้ → โหลดตัวแปลง WebAssembly (แยกไฟล์ โหลดเฉพาะตอนอัปโหลดรูป)
 * - ทำไม่ได้ทั้งสองทาง → JPEG
 */
export async function encodeCanvas(canvas: HTMLCanvasElement, quality: number, name = "image"): Promise<File> {
  const native = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/webp", quality));
  if (native?.type === "image/webp") return new File([native], `${name}.webp`, { type: "image/webp" });
  try {
    const { default: encode } = await import("@jsquash/webp/encode");
    const data = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
    const buf = await encode(data, { quality: Math.round(quality * 100) });
    return new File([buf], `${name}.webp`, { type: "image/webp" });
  } catch {
    const jpeg = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", Math.min(0.9, quality + 0.05)));
    if (!jpeg) throw new Error("encode failed");
    return new File([jpeg], `${name}.jpg`, { type: "image/jpeg" });
  }
}

/**
 * ย่อรูปสลิปก่อนอัปโหลด: ขาวดำ ด้านยาว 1080px WebP คุณภาพ 65 (ราว 40–60 KB · เจ้าของเลือก 12 ธ.ค.)
 * QR บนสลิปอ่านจากรูปต้นฉบับสีในเครื่องก่อนย่อ (readSlipQr) จึงไม่กระทบการตรวจสลิป
 */
export const compressSlip = (file: File) => compressImage(file, 1080, { quality: 0.65, gray: true, name: "slip" });

/** รูปในแชท: ด้านยาว 1280px WebP คุณภาพ 75 (ราว 100–200 KB) + รูปเล็ก 320px (ราว 10 KB) ที่โชว์ในห้อง */
export async function chatPhotoParts(file: File): Promise<{ file: File; thumb: File | null; w?: number; h?: number }> {
  const full = await compressImage(file, 1280, { quality: 0.75, name: "chat" });
  const sm = await compressImage(full, 320, { quality: 0.7, name: "chat-sm" });
  const thumb = sm !== full && /^image\/(webp|jpeg)$/.test(sm.type) && sm.size <= 200 * 1024 ? sm : null;
  try {
    const { width: w, height: h } = await createImageBitmap(full);
    return { file: full, thumb, w, h };
  } catch {
    return { file: full, thumb };
  }
}
/** ใส่รูปในแชทลงฟอร์ม (รูปเต็ม รูปเล็ก และขนาด) */
export async function chatPhotoForm(file: File) {
  const p = await chatPhotoParts(file);
  const form = new FormData();
  form.append("file", p.file);
  if (p.thumb) form.append("thumb", p.thumb);
  if (p.w && p.h) {
    form.append("w", String(p.w));
    form.append("h", String(p.h));
  }
  return form;
}

/** ส่งรูปในแชท (ย่อก่อนส่ง) */
export const uploadChatPhoto = (orderId: string, file: File) => uploadPhoto(`/orders/${orderId}/messages/photo`, file);

/** ย่อแบบรูปในแชทแล้วส่งไปที่ path (ช่อง file) */
export async function uploadPhoto<T = unknown>(path: string, file: File): Promise<T> {
  const form = await chatPhotoForm(file);
  const res = await fetch(`/api${path}`, { method: "POST", body: form, credentials: "same-origin" });
  const body = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new Error(body.error ? t(body.error) : t("ส่งรูปไม่สำเร็จ"));
  return body as T;
}

/** ขนาดรูปเล็กสำหรับการ์ด (ด้านยาว): เมนู 320 (จัตุรัส) · ร้าน 480 (16:9 → 480×270) */
export const THUMB_SIDE = { menu: 320, shop: 480 } as const;

/** ทำรูปเล็กจากรูปที่ครอปแล้ว · ทำไม่ได้ = null (อัปโหลดรูปเต็มอย่างเดียว การ์ดใช้รูปเต็มแทน) */
export async function makeThumb(file: File, kind: keyof typeof THUMB_SIDE): Promise<File | null> {
  const out = await compressImage(file, THUMB_SIDE[kind], { quality: 0.75, name: `${kind}-sm` });
  return out !== file && /^image\/(webp|jpeg)$/.test(out.type) && out.size <= 200 * 1024 ? out : null;
}

/** ย่อรูปด้านยาวไม่เกิน maxSide แล้วบีบเป็น WebP (ทำไม่ได้ = ส่งไฟล์เดิม) */
export async function compressImage(file: File, maxSide: number, opt: { quality?: number; gray?: boolean; name?: string } = {}): Promise<File> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    // ได้จากหน้าครอปแล้ว (WebP ขนาดพอดี) → ไม่บีบซ้ำ
    if (scale === 1 && !opt.gray && file.type === "image/webp") return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext("2d", { willReadFrequently: opt.gray })!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    if (opt.gray) toGray(ctx, canvas.width, canvas.height);
    const out = await encodeCanvas(canvas, opt.quality ?? 0.82, opt.name);
    return out.size < file.size || file.type !== out.type ? out : file;
  } catch {
    return file;
  }
}

/** แปลงเป็นขาวดำ (สูตรความสว่าง Rec.601) — ใช้ ctx.filter ไม่ได้บน Safari รุ่นเก่า จึงแปลงพิกเซลเอง */
function toGray(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000;
  ctx.putImageData(img, 0, 0);
}

/** ข้อความเมื่ออ่าน QR บนสลิปไม่ได้ */
export const SLIP_QR_HELP = () => t("อ่าน QR บนสลิปไม่ได้ ใช้รูปสลิปเต็มที่บันทึกจากแอปธนาคาร (ไม่ครอป ไม่ถ่ายจากจอ) แล้วลองใหม่");

export async function readSlipQr(file: File): Promise<string | null> {
  try {
    const bitmap = await createImageBitmap(file);
    const Detector = (globalThis as any).BarcodeDetector;
    if (Detector) {
      try {
        const found = await new Detector({ formats: ["qr_code"] }).detect(bitmap);
        if (found?.[0]?.rawValue) return found[0].rawValue as string;
      } catch {}
    }
    const mod: any = await import("jsqr");
    const jsQR = mod.default ?? mod;
    const scan = (sx: number, sy: number, sw: number, sh: number, maxSide: number): string | null => {
      const scale = Math.min(2, maxSide / Math.max(sw, sh));
      const w = Math.round(sw * scale);
      const h = Math.round(sh * scale);
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return null;
      ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, w, h);
      const hit = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: "dontInvert" });
      return hit?.data ? (hit.data as string) : null;
    };
    const W = bitmap.width;
    const H = bitmap.height;
    // ลองทั้งรูปหลายขนาดก่อน เพราะ QR บนสลิปเล็ก
    for (const maxSide of [1600, 1000, 2400]) {
      const hit = scan(0, 0, W, H, Math.min(maxSide, Math.max(W, H)));
      if (hit) return hit;
    }
    // ยังไม่เจอ: ขยายเฉพาะส่วนล่าง / ขวา / ล่างขวา (QR สลิปส่วนใหญ่อยู่แถวนั้น)
    const parts: [number, number, number, number][] = [
      [0, H / 2, W, H / 2],
      [W / 2, 0, W / 2, H],
      [W / 2, H / 2, W / 2, H / 2],
      [0, H / 3, W, H / 3],
    ];
    for (const [x, y, w, h] of parts) {
      const hit = scan(x, y, w, h, 1400);
      if (hit) return hit;
    }
    return null;
  } catch {
    return null;
  }
}

/** อ่าน QR บนสลิป ย่อรูป แล้วส่งไปที่ path (ใช้ทั้งสลิปออเดอร์และสลิปเติม Token) */
export async function uploadSlip<T = unknown>(path: string, file: File): Promise<T> {
  // สลิปออเดอร์: อ่านตัวหนังสือบนรูปในเครื่องไปพร้อมกัน (อ่านไม่ทันหรือไม่ได้ = ส่งแค่รูป)
  const reading = /^\/(orders|bills)\/[^/]+\/(rest-)?slip$/.test(path) ? readSlipWords(file) : null;
  const qr = await readSlipQr(file);
  // ต้องอ่าน QR บนสลิปได้ (ระบบใช้ข้อมูล QR อ้างอิง) — ไม่ต้องอัปโหลดรูปถ้าอ่านไม่ได้
  if (!qr) throw new Error(SLIP_QR_HELP());
  const form = new FormData();
  form.append("file", await compressSlip(file));
  form.append("qr", qr);
  const words = await reading;
  if (words) form.append("text", words);
  const res = await fetch(`/api${path}`, { method: "POST", body: form, credentials: "same-origin" }).catch(() => {
    throw new Error(t("เน็ตหลุดระหว่างส่งสลิป ไม่ต้องโอนซ้ำ แนบสลิปเดิมอีกครั้ง"));
  });
  const body = (await res.json().catch(() => ({}))) as { error?: string; code?: string; slip_date?: string; expected_date?: string };
  if (!res.ok) {
    if (body.code === "slip_date_mismatch" && body.slip_date && body.expected_date)
      throw new Error(t("สลิปนี้โอนวันที่ {0} แต่รายการนี้ทำวันที่ {1} ใช้สลิปของการโอนครั้งนี้", { 0: slipDateText(body.slip_date), 1: slipDateText(body.expected_date) }));
    throw new Error(body.error ? t(body.error) : t("ส่งสลิปไม่สำเร็จ"));
  }
  return body as T;
}
