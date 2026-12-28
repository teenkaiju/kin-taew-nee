import { DurableObject } from "cloudflare:workers";
import jpeg from "@jsquash/jpeg/codec/dec/mozjpeg_dec.wasm";
import webp from "@jsquash/webp/codec/dec/webp_dec.wasm";
import type { Env } from "../types.ts";
import { readQrFromImage } from "../lib/slip-image.ts";

/**
 * อ่าน QR จากรูปสลิปที่เซิร์ฟเวอร์เอง (ไม่เชื่อข้อความ QR ที่แอปส่งมา)
 * อยู่ใน Durable Object เพราะแผนฟรีให้คำขอปกติใช้ CPU 10 ms แต่ถอดรูปใช้หลายร้อย ms · ไม่เก็บข้อมูลอะไร
 */
export class SlipReader extends DurableObject<Env> {
  async read(buf: ArrayBuffer): Promise<string | null> {
    try {
      return await readQrFromImage(buf, { webp, jpeg });
    } catch (e) {
      console.error("slip qr read failed", e);
      return null;
    }
  }
}
