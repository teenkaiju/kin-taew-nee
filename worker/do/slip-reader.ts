import { DurableObject } from "cloudflare:workers";
import jpeg from "@jsquash/jpeg/codec/dec/mozjpeg_dec.wasm";
import webp from "@jsquash/webp/codec/dec/webp_dec.wasm";
import type { Env } from "../types.ts";
import { readQrFromImage } from "../lib/slip-image.ts";
import { withSplit } from "../services/db-split.ts";
import { recheck, RECHECK_AT, type RecheckJob } from "../services/slip-recheck.ts";

/**
 * อ่าน QR จากรูปสลิปที่เซิร์ฟเวอร์เอง (ไม่เชื่อข้อความ QR ที่แอปส่งมา)
 * อยู่ใน Durable Object เพราะแผนฟรีให้คำขอปกติใช้ CPU 10 ms แต่ถอดรูปใช้หลายร้อย ms · ไม่เก็บรูปหรือเลขอ้างอิง
 * และตั้งเวลาตรวจสลิปกับธนาคารซ้ำ (ห้องละ 1 รายการ เก็บแค่รหัสรายการ ลบเมื่อจบ)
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

  async later(job: RecheckJob): Promise<void> {
    await this.ctx.storage.put({ job, n: 0 });
    await this.ctx.storage.setAlarm(Date.now() + RECHECK_AT[0] * 1000);
  }

  async alarm(): Promise<void> {
    const got = await this.ctx.storage.get<RecheckJob | number>(["job", "n"]);
    const job = got.get("job") as RecheckJob | undefined;
    const n = Number(got.get("n") ?? 0);
    const state = job ? await recheck(withSplit(this.env), job) : "done";
    // แนบสลิปใบใหม่ระหว่างถามธนาคาร: later() ตั้งงานใหม่ไว้แล้ว อย่าทับ
    const cur = await this.ctx.storage.get<RecheckJob>("job");
    if (cur && job && cur.key !== job.key) return;
    if (state === "again" && RECHECK_AT[n + 1]) {
      await this.ctx.storage.put("n", n + 1);
      await this.ctx.storage.setAlarm(Date.now() + (RECHECK_AT[n + 1] - RECHECK_AT[n]) * 1000);
    } else await this.ctx.storage.deleteAll();
  }
}
