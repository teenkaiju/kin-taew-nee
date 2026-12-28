/** วัดว่าเซิร์ฟเวอร์อ่าน QR จากรูปสลิปที่ย่อแล้วได้กี่ใบ (สลิปจำลอง หลายขนาดจอและขนาด QR) · node scripts/slip-qr-eval.mjs */
import { readFileSync } from "node:fs";
import { encode } from "uqr";
import encodeWebp, { init as initEnc } from "@jsquash/webp/encode.js";
import encodeJpeg, { init as initEncJ } from "@jsquash/jpeg/encode.js";
import { crc16, tlv } from "../worker/lib/emv.ts";
import { readQrFromImage } from "../worker/lib/slip-image.ts";
const mod = (p) => new WebAssembly.Module(readFileSync(new URL(`../node_modules/@jsquash/${p}`, import.meta.url)));
globalThis.ImageData ??= class {
  constructor(data, width, height) {
    Object.assign(this, { data, width, height });
  }
};
const wasm = { webp: mod("webp/codec/dec/webp_dec.wasm"), jpeg: mod("jpeg/codec/dec/mozjpeg_dec.wasm") };
await initEnc(mod("webp/codec/enc/webp_enc.wasm"));
await initEncJ(mod("jpeg/codec/enc/mozjpeg_enc.wasm"));
let seed = 7;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const payload = () => {
  const ref = "01" + Array.from({ length: 16 + Math.floor(rnd() * 7) }, () => "0123456789ABCDEFGHJKLMNP"[Math.floor(rnd() * 24)]).join("");
  const body = tlv("00", tlv("00", "000001") + tlv("01", "004") + tlv("02", ref)) + tlv("51", "TH") + "9104";
  return body + crc16(body);
};
/** วาดสลิป: พื้นไล่สี เส้นตัวหนังสือจำลอง และ QR ขนาด side ที่ตำแหน่งสุ่ม แล้วย่อแบบเฉลี่ยพื้นที่ */
function draw(W, H, side, text) {
  const q = encode(text, { ecc: "M", border: 2 });
  const g = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) g[y * W + x] = 225 + 25 * Math.sin(x / 170) * Math.cos(y / 210);
  for (let i = 0; i < 260; i++) {
    const x0 = Math.floor(rnd() * W * 0.9),
      y0 = Math.floor(rnd() * H),
      w = 4 + rnd() * 26,
      h = 2 + rnd() * 5;
    for (let y = y0; y < Math.min(H, y0 + h); y++) for (let x = x0; x < Math.min(W, x0 + w); x++) g[y * W + x] = 60;
  }
  const qx = Math.floor(rnd() * (W - side)),
    qy = Math.floor(H * 0.45 + rnd() * (H * 0.55 - side));
  for (let y = 0; y < side; y++)
    for (let x = 0; x < side; x++) g[(qy + y) * W + qx + x] = q.data[Math.floor((y * q.size) / side)][Math.floor((x * q.size) / side)] ? 20 : 252;
  const k = Math.min(1, 1080 / Math.max(W, H)),
    w = Math.round(W * k),
    h = Math.round(H * k);
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let s = 0,
        n = 0;
      for (let yy = Math.floor(y / k); yy < Math.max(Math.floor(y / k) + 1, (y + 1) / k) && yy < H; yy++)
        for (let xx = Math.floor(x / k); xx < Math.max(Math.floor(x / k) + 1, (x + 1) / k) && xx < W; xx++) {
          s += g[yy * W + xx];
          n++;
        }
      const i = (y * w + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = s / n;
      data[i + 3] = 255;
    }
  return { data, width: w, height: h };
}
let all = 0,
  ok = 0,
  slow = 0;
for (const [W, H] of [
  [1080, 1440],
  [1080, 1920],
  [1170, 2532],
  [900, 1600],
  [720, 1280],
])
  for (const part of [0.14, 0.17, 0.2, 0.25]) {
    let hit = 0;
    for (let i = 0; i < 6; i++) {
      const text = payload();
      const px = draw(W, H, Math.round(W * part), text);
      const buf = i % 3 === 2 ? await encodeJpeg(px, { quality: 70 }) : await encodeWebp(px, { quality: 65 });
      const t = performance.now();
      const got = await readQrFromImage(buf, wasm);
      slow = Math.max(slow, performance.now() - t);
      hit += got === text;
    }
    all += 6;
    ok += hit;
    console.log(`${W}×${H} QR ${Math.round(part * 100)}% ของความกว้าง: ${hit}/6`);
  }
console.log(`อ่านได้ ${ok}/${all} · ช้าสุด ${Math.round(slow)} ms`);
