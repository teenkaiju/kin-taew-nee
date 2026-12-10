/**
 * เข้ารหัสข้อมูลเงินก่อนเก็บลงฐานข้อมูล (AES-256-GCM)
 * - กุญแจอยู่ใน secret DATA_KEY (base64 32 ไบต์) ไม่อยู่ใน repo และไม่อยู่ในฐานข้อมูล
 * - ข้อความ: "enc1:" + base64(iv 12 ไบต์ + ciphertext)
 * - ไฟล์: ขึ้นต้นด้วย "KTN1" + iv + ciphertext
 * - อ่านข้อมูลเก่าที่ยังไม่เข้ารหัสได้ตามปกติ (cron ทยอยเข้ารหัสให้)
 * - ไม่ตั้ง DATA_KEY (เช่นรันในเครื่อง) = เก็บแบบไม่เข้ารหัส
 */

const PREFIX = "enc1:";
const MAGIC = new Uint8Array([0x4b, 0x54, 0x4e, 0x31]); // "KTN1"

type KeyEnv = { DATA_KEY?: string };

let cache: { raw: string; aes: CryptoKey; hmac: CryptoKey } | null = null;

async function keys(env: KeyEnv) {
  if (!env.DATA_KEY) return null;
  if (cache?.raw === env.DATA_KEY) return cache;
  const bytes = Uint8Array.from(atob(env.DATA_KEY), (ch) => ch.charCodeAt(0));
  if (bytes.length !== 32) throw new Error("DATA_KEY ต้องยาว 32 ไบต์ (base64)");
  const aes = await crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["encrypt", "decrypt"]);
  // กุญแจแยกสำหรับแฮช (กันการเดาเลขอ้างอิงสลิปจากค่าในฐานข้อมูล)
  const hmacBytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array([...bytes, 0x68])));
  const hmac = await crypto.subtle.importKey("raw", hmacBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  cache = { raw: env.DATA_KEY, aes, hmac };
  return cache;
}

const toB64 = (u: Uint8Array) => {
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
};
const fromB64 = (s: string) => Uint8Array.from(atob(s), (ch) => ch.charCodeAt(0));

export const isSealed = (v: string | null | undefined) => typeof v === "string" && v.startsWith(PREFIX);

/** เข้ารหัสข้อความ (null/ว่าง คืนตามเดิม) */
export async function seal(env: KeyEnv, plain: string | null | undefined): Promise<string | null> {
  if (plain == null || plain === "") return plain ?? null;
  if (isSealed(plain)) return plain;
  const k = await keys(env);
  if (!k) return plain;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k.aes, new TextEncoder().encode(plain)));
  const out = new Uint8Array(12 + ct.length);
  out.set(iv);
  out.set(ct, 12);
  return PREFIX + toB64(out);
}

/** ถอดรหัสข้อความ (ข้อมูลเก่าที่ไม่ได้เข้ารหัสคืนตามเดิม) */
export async function unseal(env: KeyEnv, value: string | null | undefined): Promise<string | null> {
  if (value == null) return null;
  if (!isSealed(value)) return value;
  const k = await keys(env);
  if (!k) throw new Error("ข้อมูลถูกเข้ารหัสแต่ไม่มี DATA_KEY");
  const buf = fromB64(value.slice(PREFIX.length));
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: buf.subarray(0, 12) }, k.aes, buf.subarray(12));
  return new TextDecoder().decode(pt);
}

/** แฮชแบบมีกุญแจ สำหรับค่าที่ต้องค้นหา/กันซ้ำ แต่ไม่ต้องอ่านกลับ */
export async function blindIndex(env: KeyEnv, value: string): Promise<string> {
  const k = await keys(env);
  if (!k) return value;
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", k.hmac, new TextEncoder().encode(value)));
  return "h:" + [...sig.slice(0, 20)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const hasMagic = (u: Uint8Array) => u.length > 16 && MAGIC.every((b, i) => u[i] === b);

export async function sealBytes(env: KeyEnv, data: ArrayBuffer): Promise<ArrayBuffer> {
  const k = await keys(env);
  if (!k) return data;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k.aes, data));
  const out = new Uint8Array(4 + 12 + ct.length);
  out.set(MAGIC);
  out.set(iv, 4);
  out.set(ct, 16);
  return out.buffer;
}

export async function unsealBytes(env: KeyEnv, data: ArrayBuffer): Promise<ArrayBuffer> {
  const u = new Uint8Array(data);
  if (!hasMagic(u)) return data;
  const k = await keys(env);
  if (!k) throw new Error("ไฟล์ถูกเข้ารหัสแต่ไม่มี DATA_KEY");
  return crypto.subtle.decrypt({ name: "AES-GCM", iv: u.subarray(4, 16) }, k.aes, u.subarray(16));
}

export const isSealedBytes = (data: ArrayBuffer) => hasMagic(new Uint8Array(data));
