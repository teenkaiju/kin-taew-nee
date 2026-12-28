/** อ่าน QR จากรูปสลิปที่ย่อแล้ว (ตัวถอดรูปของจริง) · วัดหลายขนาดที่ scripts/slip-qr-eval.mjs */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import encodeWebp, { init } from "@jsquash/webp/encode.js";
import { encode } from "uqr";
import { crc16, tlv } from "../../worker/lib/emv.ts";
import { imageSize, readQrFromImage } from "../../worker/lib/slip-image.ts";

const mod = (p: string) => new WebAssembly.Module(readFileSync(new URL(`../../node_modules/@jsquash/${p}`, import.meta.url)));
const wasm = { webp: mod("webp/codec/dec/webp_dec.wasm"), jpeg: mod("jpeg/codec/dec/mozjpeg_dec.wasm") };
(globalThis as { ImageData?: unknown }).ImageData ??= class {
  data: Uint8ClampedArray;
  width: number;
  height: number;
  constructor(data: Uint8ClampedArray, width: number, height: number) {
    this.data = data;
    this.width = width;
    this.height = height;
  }
};

/** รูปพื้นขาว วาง QR ขนาด scale จุดต่อช่องที่มุมล่างขวา */
async function picture(texts: [string, number, number][]) {
  const [width, height, scale] = [608, 1080, 3];
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  for (const [text, x0, y0] of texts) {
    const q = encode(text, { ecc: "M", border: 2 });
    for (let y = 0; y < q.size * scale; y++)
      for (let x = 0; x < q.size * scale; x++)
        if (q.data[Math.floor(y / scale)][Math.floor(x / scale)]) data.fill(20, ((y0 + y) * width + x0 + x) * 4, ((y0 + y) * width + x0 + x) * 4 + 3);
  }
  await init(mod("webp/codec/enc/webp_enc.wasm"));
  return encodeWebp({ data, width, height, colorSpace: "srgb" } as ImageData, { quality: 65 });
}
const body = tlv("00", tlv("00", "000001") + tlv("01", "014") + tlv("02", "20261228TESTREF0000001")) + tlv("51", "TH") + "9104";
const slip = body + crc16(body);

test("อ่าน QR สลิปจากไฟล์ WebP ได้ตรงตัว", async () => {
  const buf = await picture([[slip, 440, 880]]);
  assert.deepEqual(imageSize(new Uint8Array(buf)), { type: "webp", width: 608, height: 1080 });
  assert.equal(await readQrFromImage(buf, wasm), slip);
});

test("QR ที่ไม่ใช่สลิปไม่นับ · มี QR โฆษณาอยู่ด้วยยังหา QR สลิปเจอ", async () => {
  assert.equal(await readQrFromImage(await picture([["https://example.com/promo", 40, 60]]), wasm), null);
  assert.equal(
    await readQrFromImage(
      await picture([
        ["https://example.com/promo", 40, 60],
        [slip, 440, 880],
      ]),
      wasm
    ),
    slip
  );
});

test("ไฟล์ที่บอกว่ารูปใหญ่เกิน หรือไม่ใช่รูปที่รู้จัก: ไม่ถอด", async () => {
  const bomb = new Uint8Array(new ArrayBuffer(40));
  bomb.set(new TextEncoder().encode("RIFF....WEBPVP8 "));
  new DataView(bomb.buffer).setUint16(26, 16000, true);
  new DataView(bomb.buffer).setUint16(28, 16000, true);
  assert.equal(await readQrFromImage(bomb.buffer, wasm), null);
  assert.equal(await readQrFromImage(new Uint8Array(100).buffer, wasm), null);
});
