/**
 * เข้ารหัสข้อมูลเงินก่อนเก็บลงฐานข้อมูล (AES-256-GCM)
 * - กุญแจอยู่ใน secret DATA_KEY (base64 32 ไบต์) ไม่อยู่ใน repo และไม่อยู่ในฐานข้อมูล
 * - ข้อความ: "enc1:" (เลข = กุญแจตัวไหน) + base64(iv 12 ไบต์ + ciphertext)
 * - ไฟล์: ขึ้นต้นด้วย "KTN1" + iv + ciphertext
 * - อ่านข้อมูลเก่าที่ยังไม่เข้ารหัสได้ตามปกติ (cron ทยอยเข้ารหัสให้)
 * - ไม่ตั้ง DATA_KEY (เช่นรันในเครื่อง) = เก็บแบบไม่เข้ารหัส
 *
 * เปลี่ยนกุญแจ (docs/RUNBOOK.md "เปลี่ยนกุญแจ DATA_KEY"): ใส่กุญแจใหม่ใน DATA_KEY_2 โดยยังไม่ลบ DATA_KEY
 * มี DATA_KEY_2 = ของใหม่เข้ารหัสด้วยกุญแจ 2 ("enc2:" / "KTN2") · ของเก่ายังอ่านด้วยกุญแจ 1 จนกว่า services/rekey.ts เปลี่ยนให้ครบ
 */
type KeyEnv = { DATA_KEY?: string; DATA_KEY_2?: string };
type No = 1 | 2;
type Key = { no: No; aes: CryptoKey; hmac: CryptoKey };
const MAGIC = [0x4b, 0x54, 0x4e]; // "KTN" + เลขกุญแจ

const cache = new Map<string, Key>();

async function load(no: No, raw: string): Promise<Key> {
  const hit = cache.get(`${no}${raw}`);
  if (hit) return hit;
  const bytes = Uint8Array.from(atob(raw.trim()), (ch) => ch.charCodeAt(0));
  if (bytes.length !== 32) throw new Error("กุญแจต้องยาว 32 ไบต์ (base64)");
  const aes = await crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["encrypt", "decrypt"]);
  const key = { no, aes, hmac: await hmacKey(await hashSeed(bytes)) };
  cache.set(`${no}${raw}`, key);
  return key;
}
/** กุญแจแยกสำหรับแฮช (กันการเดาเลขอ้างอิงสลิปจากค่าในฐานข้อมูล) · คำนวณกลับไปหา DATA_KEY ไม่ได้ */
const hashSeed = async (bytes: Uint8Array) => new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array([...bytes, 0x68])));
const hmacKey = (seed: Uint8Array) => crypto.subtle.importKey("raw", seed as BufferSource, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);

/** กุญแจ 2 ใช้ได้ไหม · ใส่ผิดรูปแบบ = ใช้กุญแจ 1 ต่อ เว็บต้องไม่ล้ม (rekey.ts เตือนแอดมิน) */
export async function newKeyState(env: KeyEnv): Promise<"none" | "bad" | "ok"> {
  if (!env.DATA_KEY_2?.trim()) return "none";
  if (env.DATA_KEY_2.trim() === env.DATA_KEY?.trim()) return "bad";
  return load(2, env.DATA_KEY_2).then(
    () => "ok" as const,
    () => "bad" as const
  );
}

/** กุญแจที่ใช้เข้ารหัสของใหม่ */
async function keys(env: KeyEnv): Promise<Key | null> {
  if ((await newKeyState(env)) === "ok") return load(2, env.DATA_KEY_2!);
  return env.DATA_KEY ? load(1, env.DATA_KEY) : null;
}
/** กุญแจตามเลขที่ติดมากับข้อมูล */
async function keyNo(env: KeyEnv, no: No): Promise<Key> {
  const raw = no === 2 ? env.DATA_KEY_2 : env.DATA_KEY;
  if (!raw) throw new Error(`ข้อมูลถูกเข้ารหัสแต่ไม่มี DATA_KEY${no === 2 ? "_2" : ""}`);
  return load(no, raw);
}

const toB64 = (u: Uint8Array) => {
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
};
const fromB64 = (s: string) => Uint8Array.from(atob(s), (ch) => ch.charCodeAt(0));

const sealedNo = (v: string): No | null => (v.startsWith("enc1:") ? 1 : v.startsWith("enc2:") ? 2 : null);
export const isSealed = (v: string | null | undefined) => typeof v === "string" && sealedNo(v) != null;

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
  return `enc${k.no}:${toB64(out)}`;
}

/** ถอดรหัสข้อความ (ข้อมูลเก่าที่ไม่ได้เข้ารหัสคืนตามเดิม) */
export async function unseal(env: KeyEnv, value: string | null | undefined): Promise<string | null> {
  if (value == null) return null;
  if (!isSealed(value)) return value;
  const k = await keyNo(env, sealedNo(value)!);
  const buf = fromB64(value.slice("enc1:".length));
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: buf.subarray(0, 12) }, k.aes, buf.subarray(12));
  return new TextDecoder().decode(pt);
}

const hashWith = async (hmac: CryptoKey, value: string) => {
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", hmac, new TextEncoder().encode(value)));
  return "h:" + [...sig.slice(0, 20)].map((b) => b.toString(16).padStart(2, "0")).join("");
};

/** แฮชแบบมีกุญแจ สำหรับค่าที่ต้องค้นหา/กันซ้ำ แต่ไม่ต้องอ่านกลับ */
export async function blindIndex(env: KeyEnv, value: string): Promise<string> {
  const k = await keys(env);
  return k ? hashWith(k.hmac, value) : value;
}

/** แฮชด้วยกุญแจเก่า: แฮชย้อนกลับไม่ได้ จึงเปลี่ยนเป็นกุญแจใหม่ไม่ได้ ต้องค้นคู่กันตลอด · seed = ค่าจาก oldHashSeed */
export const blindIndexSeed = async (seed: string, value: string) => hashWith(await hmacKey(fromB64(seed)), value);
/** ตัวคำนวณแฮชของกุญแจ 1 (เก็บไว้แบบเข้ารหัสด้วยกุญแจ 2 ก่อนลบกุญแจ 1 · ใช้ถอดข้อมูลไม่ได้) */
export async function oldHashSeed(env: KeyEnv): Promise<string | null> {
  if (!env.DATA_KEY) return null;
  return toB64(await hashSeed(Uint8Array.from(atob(env.DATA_KEY.trim()), (ch) => ch.charCodeAt(0))));
}

const magicNo = (u: Uint8Array): No | null =>
  u.length > 16 && MAGIC.every((b, i) => u[i] === b) && (u[3] === 0x31 || u[3] === 0x32) ? ((u[3] - 0x30) as No) : null;

export async function sealBytes(env: KeyEnv, data: ArrayBuffer): Promise<ArrayBuffer> {
  const k = await keys(env);
  if (!k) return data;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k.aes, data));
  const out = new Uint8Array(4 + 12 + ct.length);
  out.set([...MAGIC, 0x30 + k.no]);
  out.set(iv, 4);
  out.set(ct, 16);
  return out.buffer;
}

export async function unsealBytes(env: KeyEnv, data: ArrayBuffer): Promise<ArrayBuffer> {
  const u = new Uint8Array(data);
  const no = magicNo(u);
  if (!no) return data;
  const k = await keyNo(env, no);
  return crypto.subtle.decrypt({ name: "AES-GCM", iv: u.subarray(4, 16) }, k.aes, u.subarray(16));
}

export const isSealedBytes = (data: ArrayBuffer) => magicNo(new Uint8Array(data)) != null;
/** ยังเข้ารหัสด้วยกุญแจเก่าอยู่ */
export const isOldBytes = (data: ArrayBuffer) => magicNo(new Uint8Array(data)) === 1;
