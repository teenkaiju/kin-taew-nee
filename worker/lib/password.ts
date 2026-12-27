/**
 * แฮชรหัสผ่านด้วย PBKDF2-SHA256 (WebCrypto ของ Workers รองรับสูงสุด 100,000 รอบ)
 * รูปแบบแฮช: pbkdf2-sha256$<รอบ>$<salt base64>$<hash base64>
 * ก่อนลงฐานข้อมูลเข้ารหัสแฮชซ้ำด้วย DATA_KEY (enc1:...) ฐานข้อมูลรั่วอย่างเดียวจึงเอาแฮชไปไล่เดารหัสผ่านไม่ได้
 */
import { seal, unseal } from "./vault.ts";

type KeyEnv = { DATA_KEY?: string; DATA_KEY_2?: string };
const ITERATIONS = 100_000;
const enc = new TextEncoder();
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const unb64 = (s: string) => Uint8Array.from(atob(s), (ch) => ch.charCodeAt(0));

async function derive(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", enc.encode(password.normalize("NFC")), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations }, key, 256);
  return new Uint8Array(bits);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2-sha256$${ITERATIONS}$${b64(salt)}$${b64(await derive(password, salt, ITERATIONS))}`;
}

/** เทียบแบบเวลาคงที่ · รูปแบบเสีย = false */
export async function verifyPassword(password: string, stored: string | null | undefined): Promise<boolean> {
  const parts = (stored ?? "").split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2-sha256") return false;
  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations < 1 || iterations > ITERATIONS) return false;
  let salt: Uint8Array, want: Uint8Array;
  try {
    salt = unb64(parts[2]);
    want = unb64(parts[3]);
  } catch {
    return false;
  }
  const got = await derive(password, salt, iterations);
  if (got.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < got.length; i++) diff |= got[i] ^ want[i];
  return diff === 0;
}

/** ค่าที่เก็บลงฐานข้อมูล: แฮชแล้วเข้ารหัสด้วย DATA_KEY (ไม่ตั้งกุญแจ เช่นรันในเครื่อง = เก็บแฮชอย่างเดียว) */
export async function passwordForDb(env: KeyEnv, password: string): Promise<string> {
  return (await seal(env, await hashPassword(password)))!;
}

/** ตรวจกับค่าจากฐานข้อมูล · อ่านแฮชเดิมที่ยังไม่เข้ารหัสได้ · กุญแจหาย/ผิด = โยน error ไม่ใช่บอกว่ารหัสผ่านผิด */
export async function checkDbPassword(env: KeyEnv, password: string, stored: string | null | undefined): Promise<boolean> {
  return verifyPassword(password, await unseal(env, stored));
}

/** แฮชกันทำงานเปล่า: ใช้ตอนไม่พบบัญชี ให้เวลาตอบใกล้เคียงกับกรณีพบ (กันเดาว่าอีเมลไหนมีบัญชี) */
export const DUMMY_HASH = "pbkdf2-sha256$100000$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";

/** รหัส 6 หลักแบบสุ่มเข้ารหัส (ไม่ใช้ Math.random) */
export function randomCode(len = 6): string {
  const out: string[] = [];
  const buf = new Uint32Array(len);
  crypto.getRandomValues(buf);
  for (const n of buf) out.push(String(n % 10));
  return out.join("");
}
