/**
 * จำคำตอบล่าสุดของ API ไว้ → เปิดหน้าเดิมซ้ำ (กดกลับ สลับแท็บ เปิดแอปใหม่) เห็นของเดิมทันที แล้วโหลดของใหม่มาแทนเงียบ ๆ
 * (วิธีเดียวกับแอป iOS และ Android)
 * - อยู่ในหน่วยความจำไม่เกิน 30 นาที · รายการร้านกับแบนเนอร์ (ข้อมูลสาธารณะ) เก็บลงเครื่องไม่เกิน 24 ชม.
 * - เข้า/ออกจากระบบ = ลืมทั้งหมด (forgetRecent) · หน้าจ่ายเงินและหน้าออเดอร์ลูกค้าไม่ใช้ เพราะสถานะต้องสดเสมอ
 * - แอปร้าน: ทุกหน้าใช้ · บอร์ดออเดอร์ใช้ของที่จำไว้ได้ไม่เกิน 30 วินาที (BOARD_MS)
 */
import { api, helpShop } from "@/lib/api.ts";

const MEMORY_MS = 30 * 60_000;
const DISK_MS = 24 * 3600_000;
const ON_DISK = ["/shops", "/banners", "/home/extras"];
/** ไฟล์เว็บรุ่นไหนเป็นคนเก็บ (ชื่อไฟล์เปลี่ยนทุกครั้งที่ build) → รุ่นใหม่ไม่อ่านข้อมูลรูปแบบเก่า */
const BUILD = import.meta.url;

type Entry = { at: number; data: unknown };
const memory = new Map<string, Entry>();
let epoch = 0;

/** โหมดช่วยแก้ของแอดมิน: ข้อมูลร้านเก็บแยกตามร้าน */
const keyOf = (path: string) => (helpShop() && (path === "/shop" || path.startsWith("/shop/")) ? `${helpShop()}:${path}` : path);

/** บอร์ดออเดอร์: เก่าได้ไม่เกินนี้ (ใกล้กับรอบเช็กซ้ำปกติ) เก่ากว่านี้รอของใหม่ */
export const BOARD_MS = 30_000;

const diskKey = (path: string) => `ktn_recent${path}`;

function fromDisk(path: string): Entry | null {
  if (!ON_DISK.includes(path)) return null;
  try {
    const saved = JSON.parse(localStorage.getItem(diskKey(path)) ?? "null") as (Entry & { build: string }) | null;
    if (!saved || saved.build !== BUILD || Date.now() - saved.at > DISK_MS) return null;
    // ใช้ต่อในรอบนี้ได้เลย (ของใหม่กำลังโหลดมาแทนอยู่แล้ว)
    const entry = { at: Date.now(), data: saved.data };
    memory.set(path, entry);
    return entry;
  } catch {
    return null;
  }
}

/** คำตอบล่าสุดที่ยังไม่เก่าเกิน · ไม่มี = null */
export function last<T>(path: string, maxMs = MEMORY_MS): T | null {
  const hit = memory.get(keyOf(path));
  if (hit && Date.now() - hit.at < maxMs) return hit.data as T;
  return (fromDisk(path)?.data as T | undefined) ?? null;
}

/** โหลดใหม่แล้วจำไว้ · เนื้อหาเหมือนเดิม = คืนก้อนเดิม (setState ก้อนเดิม = ไม่ต้องวาดหน้าใหม่) */
export async function fetchRecent<T>(path: string, load: (path: string) => Promise<T> = api): Promise<T> {
  const started = epoch;
  const key = keyOf(path);
  const data = await load(path);
  if (started !== epoch) return data; // ออกจากระบบ/เปลี่ยนบัญชีระหว่างรอ → ไม่จำของคนเก่า
  const old = memory.get(key);
  const text = JSON.stringify(data);
  const same = old !== undefined && JSON.stringify(old.data) === text;
  const entry: Entry = { at: Date.now(), data: same ? old.data : data };
  memory.set(key, entry);
  if (ON_DISK.includes(path)) {
    try {
      localStorage.setItem(diskKey(path), JSON.stringify({ ...entry, build: BUILD }));
    } catch {}
  }
  return entry.data as T;
}

/** แก้ของที่จำไว้ให้ตรงกับที่เพิ่งกด (เช่น กดหัวใจ) */
export function patchRecent<T>(path: string, change: (data: T) => T) {
  const hit = memory.get(path);
  if (hit) memory.set(path, { ...hit, data: change(hit.data as T) });
}

/** ลืมทุกอย่างในหน่วยความจำ (เข้า/ออกจากระบบ) · รายการร้านในเครื่องเป็นข้อมูลสาธารณะ เก็บไว้ได้ */
export function forgetRecent() {
  epoch++;
  memory.clear();
}
