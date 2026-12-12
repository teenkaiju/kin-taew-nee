import type { Env } from "../types.ts";
import { parseSlipAmount, SLIP_AMOUNT_PROMPT } from "../../shared/slip-amount.ts";

/** โมเดลอ่านรูปของ Workers AI (ฟรีตามโควตารายวันของ Cloudflare) */
export const SLIP_OCR_MODEL = "@cf/meta/llama-4-scout-17b-16e-instruct";
const TIMEOUT_MS = 9000;

function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/**
 * อ่านยอดเงินบนรูปสลิป → สตางค์ · อ่านไม่ได้/ไม่มี AI/ช้าเกิน = null (ไม่ throw)
 * null แปลว่า "ไม่รู้ยอด" → ไม่ผ่านอัตโนมัติ ให้ร้านตรวจเองเหมือนเดิม
 */
export async function readSlipAmount(env: Env, buf: ArrayBuffer, type: string): Promise<number | null> {
  if (!env.AI) return null;
  try {
    const run = env.AI.run(
      SLIP_OCR_MODEL as never,
      {
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: SLIP_AMOUNT_PROMPT },
              { type: "image_url", image_url: { url: `data:${type};base64,${toBase64(buf)}` } },
            ],
          },
        ],
        max_tokens: 40,
        temperature: 0,
      } as never
    ) as Promise<{ response?: unknown }>;
    const timeout = new Promise<null>((r) => setTimeout(() => r(null), TIMEOUT_MS));
    const res = await Promise.race([run, timeout]);
    if (!res) return null;
    const out = typeof res.response === "string" ? res.response : JSON.stringify(res.response ?? "");
    return parseSlipAmount(out);
  } catch (e) {
    console.error("slip ocr failed", e);
    return null;
  }
}
