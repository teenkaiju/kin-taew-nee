/**
 * สติกเกอร์ปิ่นโตในแชท (#216) · เก็บแค่รหัสในข้อความ รูปอยู่ในแอป
 * เว็บ src/assets/stickers/<รหัส>.svg · iOS Assets.xcassets/Stickers · เพิ่มแบบใหม่: scripts/stickers-outline.py แล้วเพิ่มชื่อที่นี่
 */
export const STICKERS = {
  hello: "สวัสดี",
  thanks: "ขอบคุณนะ",
  ok: "โอเค",
  wait: "รอแป๊บนะ",
  cooking: "กำลังทำ",
  done: "เสร็จแล้ว",
  coming: "กำลังไป",
  here: "ถึงแล้ว",
  yummy: "อร่อยมาก",
  hungry: "หิวแล้ว",
  sorry: "ขอโทษนะ",
  nevermind: "ไม่เป็นไร",
} as const;
export type StickerCode = keyof typeof STICKERS;
export const isSticker = (v: unknown): v is StickerCode => typeof v === "string" && Object.hasOwn(STICKERS, v);
/** ข้อความที่แอปรุ่นเก่า รายการแชท และแจ้งเตือนอ่านได้ */
export const stickerText = (code: StickerCode) => `สติกเกอร์ ${STICKERS[code]}`;
