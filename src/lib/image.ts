import { slipDateText } from "@/lib/slip-check.ts";
import { t } from "@/lib/i18n.ts";
/**
 * อ่าน QR บนรูปสลิปในเครื่องลูกค้า (ต้องอ่านได้จึงส่งสลิปได้ เซิร์ฟเวอร์ตรวจ CRC ธนาคาร และกันซ้ำอีกชั้น)
 * ใช้ BarcodeDetector ของเบราว์เซอร์ก่อน (Android/Chrome) ถ้าไม่มีค่อยโหลด jsQR (แยกไฟล์ โหลดเมื่อจำเป็น, ไม่พึ่ง CDN ภายนอก)
 */

/** ย่อรูปสลิปเป็น JPEG ด้านยาวไม่เกิน 1600px ก่อนอัปโหลด (รูปจากมือถือมักใหญ่หลาย MB) */
export const compressSlip = (file: File) => compressImage(file, 1600);

/** ย่อรูปเป็น JPEG ด้านยาวไม่เกิน maxSide */
export async function compressImage(file: File, maxSide: number): Promise<File> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size < 800 * 1024 && file.type === "image/jpeg") return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    return blob ? new File([blob], "slip.jpg", { type: "image/jpeg" }) : file;
  } catch {
    return file;
  }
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
  const qr = await readSlipQr(file);
  // ต้องอ่าน QR บนสลิปได้ (ระบบใช้ข้อมูล QR อ้างอิง) — ไม่ต้องอัปโหลดรูปถ้าอ่านไม่ได้
  if (!qr) throw new Error(SLIP_QR_HELP());
  const form = new FormData();
  form.append("file", await compressSlip(file));
  form.append("qr", qr);
  const res = await fetch(`/api${path}`, { method: "POST", body: form, credentials: "same-origin" });
  const body = (await res.json().catch(() => ({}))) as { error?: string; code?: string; slip_date?: string; expected_date?: string };
  if (!res.ok) {
    if (body.code === "slip_date_mismatch" && body.slip_date && body.expected_date)
      throw new Error(t("สลิปนี้โอนวันที่ {0} แต่รายการนี้ทำวันที่ {1} ใช้สลิปของการโอนครั้งนี้", { 0: slipDateText(body.slip_date), 1: slipDateText(body.expected_date) }));
    throw new Error(body.error ? t(body.error) : t("ส่งสลิปไม่สำเร็จ"));
  }
  return body as T;
}
