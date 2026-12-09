/**
 * อ่าน QR บนรูปสลิปในเครื่องลูกค้า (เซิร์ฟเวอร์ตรวจ CRC และกันซ้ำอีกชั้น)
 * ใช้ BarcodeDetector ของเบราว์เซอร์ก่อน (Android/Chrome) ถ้าไม่มีค่อยโหลด jsQR จาก CDN (iOS Safari)
 */
const JSQR_URL = "https://cdn.jsdelivr.net/npm/jsqr@1.4.0/+esm";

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
    const mod: any = await import(/* @vite-ignore */ JSQR_URL);
    const jsQR = mod.default ?? mod;
    // ลองหลายขนาด เพราะ QR บนสลิปเล็ก
    for (const maxSide of [1600, 1000, 2400]) {
      const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
      const w = Math.round(bitmap.width * scale);
      const h = Math.round(bitmap.height * scale);
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return null;
      ctx.drawImage(bitmap, 0, 0, w, h);
      const img = ctx.getImageData(0, 0, w, h);
      const hit = jsQR(img.data, w, h, { inversionAttempts: "dontInvert" });
      if (hit?.data) return hit.data as string;
    }
    return null;
  } catch {
    return null; // อ่านไม่ได้ก็ส่งสลิปได้ ร้านตรวจเอง
  }
}

/** อ่าน QR บนสลิป ย่อรูป แล้วส่งไปที่ path (ใช้ทั้งสลิปออเดอร์และสลิปเติม Token) */
export async function uploadSlip<T = unknown>(path: string, file: File): Promise<T> {
  const qr = await readSlipQr(file);
  const form = new FormData();
  form.append("file", await compressSlip(file));
  if (qr) form.append("qr", qr);
  const res = await fetch(`/api${path}`, { method: "POST", body: form, credentials: "same-origin" });
  const body = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new Error(body.error ?? "ส่งสลิปไม่สำเร็จ");
  return body as T;
}
