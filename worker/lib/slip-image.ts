import decodeJpeg, { init as initJpeg } from "@jsquash/jpeg/decode.js";
import decodeWebp, { init as initWebp } from "@jsquash/webp/decode.js";
import jsqr from "jsqr";
import { parseSlipQr } from "./slip-qr.ts";

type Pixels = { data: Uint8ClampedArray; width: number; height: number };
// jsqr เป็น CommonJS: ตัวรวมไฟล์บางตัวห่อไว้ใน default อีกชั้น
const scanQr = ((jsqr as unknown as { default?: typeof jsqr }).default ?? jsqr) as unknown as (
  d: Uint8ClampedArray,
  w: number,
  h: number,
  o: { inversionAttempts: "dontInvert" }
) => { data: string } | null;

/** รูปใหญ่กว่านี้ไม่ถอด (แอปย่อเหลือด้านยาว 1080 ก่อนส่งอยู่แล้ว) กันหน่วยความจำเต็ม */
const MAX_PIXELS = 6_000_000;

let ready: Promise<unknown> | null = null;
const prepare = (wasm: { webp: WebAssembly.Module; jpeg: WebAssembly.Module }) => (ready ??= Promise.all([initWebp(wasm.webp), initJpeg(wasm.jpeg)]));

/** ขนาดรูปจากหัวไฟล์ อ่านก่อนถอดรูป (ไฟล์เล็กที่บอกว่ารูปใหญ่มากทำให้หน่วยความจำเต็มได้) */
export function imageSize(b: Uint8Array): { type: "webp" | "jpeg"; width: number; height: number } | null {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const tag = (i: number) => String.fromCharCode(...b.subarray(i, i + 4));
  if (b.length > 30 && tag(0) === "RIFF" && tag(8) === "WEBP") {
    const kind = tag(12);
    if (kind === "VP8 ") return { type: "webp", width: v.getUint16(26, true) & 0x3fff, height: v.getUint16(28, true) & 0x3fff };
    if (kind === "VP8L") {
      const n = v.getUint32(21, true);
      return { type: "webp", width: (n & 0x3fff) + 1, height: ((n >>> 14) & 0x3fff) + 1 };
    }
    if (kind === "VP8X") return { type: "webp", width: (v.getUint32(24, true) & 0xffffff) + 1, height: (v.getUint32(26, true) >>> 8) + 1 };
    return null;
  }
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  for (let i = 2; i + 9 < b.length;) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1];
    if (m === 0xff) i++;
    else if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { type: "jpeg", width: v.getUint16(i + 7), height: v.getUint16(i + 5) };
    else i += 2 + v.getUint16(i + 2);
  }
  return null;
}

/** ตัดบางส่วนแล้วขยาย (ถัวเฉลี่ยจุดข้างเคียง) เพราะ QR บนสลิปเหลือไม่กี่จุดต่อช่องหลังย่อรูป */
function crop(p: Pixels, x0: number, y0: number, w0: number, h0: number, k: number): Pixels {
  const w = Math.round(w0 * k);
  const h = Math.round(h0 * k);
  const data = new Uint8ClampedArray(w * h * 4);
  const at = (x: number, y: number) => p.data[(Math.min(y, p.height - 1) * p.width + Math.min(x, p.width - 1)) * 4];
  for (let y = 0; y < h; y++) {
    const sy = y0 + Math.max(0, (y + 0.5) / k - 0.5);
    const yi = Math.floor(sy);
    const fy = sy - yi;
    for (let x = 0; x < w; x++) {
      const sx = x0 + Math.max(0, (x + 0.5) / k - 0.5);
      const xi = Math.floor(sx);
      const fx = sx - xi;
      const g = (at(xi, yi) * (1 - fx) + at(xi + 1, yi) * fx) * (1 - fy) + (at(xi, yi + 1) * (1 - fx) + at(xi + 1, yi + 1) * fx) * fy;
      const i = (y * w + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = g;
      data[i + 3] = 255;
    }
  }
  return { data, width: w, height: h };
}

/** ข้อความ QR สลิปในรูป · เอาเฉพาะ QR สลิปที่ CRC ถูก (สลิปบางใบมี QR โฆษณาด้วย) · ไม่เจอ = null */
export function findSlipQr(p: Pixels): string | null {
  const { width: W, height: H } = p;
  const x2 = Math.floor(W / 2);
  const parts: [number, number, number, number, number][] = [
    [0, 0, W, H, 2],
    [0, Math.floor(H / 2), W, H - Math.floor(H / 2), 3],
    [x2, Math.floor(H / 2), W - x2, H - Math.floor(H / 2), 3],
    [0, Math.floor(H / 2), x2, H - Math.floor(H / 2), 3],
    [x2, 0, W - x2, Math.floor(H / 2), 3],
    [0, 0, x2, Math.floor(H / 2), 3],
  ];
  const tryAt = (q: Pixels) => {
    const hit = scanQr(q.data, q.width, q.height, { inversionAttempts: "dontInvert" });
    return hit && parseSlipQr(hit.data) ? hit.data : null;
  };
  const first = tryAt(p);
  if (first) return first;
  for (const [x, y, w, h, k] of parts) {
    const hit = tryAt(crop(p, x, y, w, h, Math.min(k, 2400 / Math.max(w, h))));
    if (hit) return hit;
  }
  return null;
}

/** รูปสลิป → ข้อความ QR ที่อยู่ในรูปจริง (null = ถอดรูปไม่ได้หรือไม่เจอ QR สลิป) */
export async function readQrFromImage(buf: ArrayBuffer, wasm: { webp: WebAssembly.Module; jpeg: WebAssembly.Module }): Promise<string | null> {
  const size = imageSize(new Uint8Array(buf));
  if (!size || size.width * size.height > MAX_PIXELS) return null;
  await prepare(wasm);
  return findSlipQr((await (size.type === "webp" ? decodeWebp(buf) : decodeJpeg(buf))) as Pixels);
}
