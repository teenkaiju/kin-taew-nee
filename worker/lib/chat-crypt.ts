import { isSealed, seal, unseal } from "./vault.ts";

/**
 * ข้อความแชทเข้ารหัสก่อนเก็บทุกห้อง (ลูกค้า–ร้าน · ร้าน–แอดมิน · ลูกค้า–แอดมิน · ตัวอย่างข้อความในกล่องแจ้งเตือน)
 * ใช้กุญแจเดียวกับข้อมูลเงิน (DATA_KEY) · เซิร์ฟเวอร์ถอดให้เฉพาะคนที่มีสิทธิ์อ่านห้องนั้น ไม่ใช่ E2E
 */
type KeyEnv = { DATA_KEY?: string; DATA_KEY_2?: string };

/** ผู้ใช้พิมพ์อะไรก็ได้ รวมถึงข้อความที่ขึ้นต้นเหมือนข้อมูลเข้ารหัสแล้ว: เว้นวรรคกันไว้ให้ถูกเข้ารหัสเสมอ */
export async function sealChat(env: KeyEnv, text: string): Promise<string> {
  return (await seal(env, isSealed(text) ? ` ${text}` : text)) ?? "";
}

/** ถอดไม่ได้ (กุญแจหาย ข้อมูลเสีย) = แสดงว่าอ่านไม่ได้ ห้องแชทที่เหลือต้องเปิดได้ */
export async function openChat<T extends string | null | undefined>(env: KeyEnv, value: T): Promise<T | string> {
  if (!isSealed(value)) return value;
  try {
    return (await unseal(env, value)) ?? "";
  } catch (e) {
    console.error("chat unseal", String(e));
    return "อ่านข้อความนี้ไม่ได้";
  }
}

/** ถอดหลายแถวพร้อมกัน เฉพาะคอลัมน์ที่บอก */
export async function openChatRows<R extends object, K extends keyof R>(env: KeyEnv, rows: R[], ...cols: K[]): Promise<R[]> {
  return Promise.all(
    rows.map(async (r) => {
      const out = { ...r };
      for (const c of cols) out[c] = (await openChat(env, r[c] as string | null)) as R[K];
      return out;
    })
  );
}

/** meta ของข้อความ (JSON) · อ่านไม่ได้ = ไม่มีการ์ด */
export async function openMeta(env: KeyEnv, raw: string | null): Promise<unknown> {
  if (!raw) return null;
  try {
    return JSON.parse((await openChat(env, raw)) as string);
  } catch {
    return null;
  }
}

/** แจ้งเตือนที่มีข้อความแชทอยู่ในเนื้อหา */
export const CHAT_NOTES = ["chat", "support", "admin_support", "team_chat"];
