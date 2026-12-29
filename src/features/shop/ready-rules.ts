/** กติกาของหน้าเช็กก่อนเปิดร้าน (ไม่แตะเบราว์เซอร์ · ตัวเช็กอยู่ใน ready.ts) */
import type { PushState } from "@/lib/push.ts";

export type Ready = {
  /** เบราว์เซอร์ยอมให้เสียงดัง (ระดับเสียงของเครื่องเว็บอ่านไม่ได้) */
  sound: boolean;
  push: PushState;
  /** ตอบกลับในกี่มิลลิวินาที · null = ต่อไม่ได้ */
  net: number | null;
  /** เครื่องนี้สั่งให้จอเปิดค้างได้ไหม */
  screen: boolean;
};
export type Problem = "sound" | "push" | "net";

/** เรื่องที่ทำให้ออเดอร์เข้าแล้วไม่รู้ · เครื่องที่ไม่มีระบบแจ้งเตือนไม่นับ เพราะแก้ไม่ได้ */
export function problemsOf(r: Ready): Problem[] {
  const out: Problem[] = [];
  if (!r.sound) out.push("sound");
  if (r.push === "off" || r.push === "blocked" || r.push === "needs-install") out.push("push");
  if (r.net == null) out.push("net");
  return out;
}
