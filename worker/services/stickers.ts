/** ข้อความที่คนพิมพ์หรือสติกเกอร์ ใช้ร่วมกันทุกห้องแชท (#216) */
import { isSticker, stickerText, type StickerCode } from "../../shared/stickers.ts";

export type Said = { kind: "text"; body: string; sticker?: undefined } | { kind: "sticker"; body: string; sticker: StickerCode };

/** clean = ตัดความยาวตามห้อง · empty = ข้อความเมื่อไม่ได้พิมพ์อะไร */
export function readSaid(input: { kind?: unknown; body?: unknown; sticker?: unknown }, clean: (v: unknown) => string, empty: string): Said | { error: string } {
  if (input.kind === "sticker")
    return isSticker(input.sticker) ? { kind: "sticker", body: stickerText(input.sticker), sticker: input.sticker } : { error: "ไม่มีสติกเกอร์นี้" };
  const body = clean(input.body);
  return body ? { kind: "text", body } : { error: empty };
}

/** ของที่เก็บคู่กับข้อความ: รหัสสติกเกอร์ และรหัสข้อความที่ตอบ · ไม่มีอะไร = null */
export function saidMeta(sticker?: string | null, replyTo?: string | null) {
  return sticker || replyTo ? { ...(sticker ? { sticker } : {}), ...(replyTo ? { reply_to: replyTo } : {}) } : null;
}
