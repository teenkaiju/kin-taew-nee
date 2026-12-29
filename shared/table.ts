/**
 * QR ติดโต๊ะ (กินที่ร้าน): ลิงก์ในคิวอาร์ = หน้าร้านบนเว็บลูกค้า + ?table=<ชื่อโต๊ะ>
 * ลูกค้าสแกนแล้วหน้าตะกร้าเลือก "กินที่ร้าน" และใส่ชื่อโต๊ะให้ · เซิร์ฟเวอร์ตรวจชื่อโต๊ะซ้ำด้วย normalizeTableLabel
 */
import { originFor, siteOfOrigin } from "./sites.ts";

/** ชื่อโต๊ะยาวสุด (ตัวอักษร) — ตรงกับที่ orders.table_label เก็บ */
export const TABLE_LABEL_MAX = 20;
/** พิมพ์ได้ครั้งละไม่เกินนี้ (กันกด 1–100000 แล้วหน้าเว็บค้าง) */
export const TABLE_PRINT_MAX = 100;

/** ตัดช่องว่างหัวท้าย ยุบช่องว่างซ้อน ตัดอักขระควบคุม จำกัดความยาว · ว่าง/ไม่ใช่ข้อความ = null */
export function normalizeTableLabel(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const clean = raw
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const cut = Array.from(clean).slice(0, TABLE_LABEL_MAX).join("").trim();
  return cut || null;
}

/**
 * ข้อความที่ร้านพิมพ์ → รายชื่อโต๊ะ (ไม่ซ้ำ ไม่เกิน TABLE_PRINT_MAX)
 * - "10" (ตัวเลขตัวเดียว) = โต๊ะ 1 ถึง 10
 * - "1-5", "A1-A5", "A1-5" = ช่วง
 * - "A1, A2, VIP" หรือขึ้นบรรทัดใหม่ = ตามรายการ
 */
export function parseTableList(input: string): string[] {
  const parts = input
    .split(/[,\n、;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const out: string[] = [];
  const seen = new Set<string>();
  const push = (label: string | null) => {
    if (!label || seen.has(label) || out.length >= TABLE_PRINT_MAX) return;
    seen.add(label);
    out.push(label);
  };
  if (parts.length === 1 && /^\d+$/.test(parts[0])) {
    const n = Math.min(Number(parts[0]), TABLE_PRINT_MAX);
    for (let i = 1; i <= n; i++) push(String(i));
    return out;
  }
  for (const part of parts) {
    const range = /^(\D*?)\s*(\d+)\s*[-–]\s*(\D*?)\s*(\d+)$/.exec(part);
    if (range && (!range[3] || range[3] === range[1])) {
      const [, prefix, a, , b] = range;
      const from = Number(a);
      const to = Number(b);
      if (to >= from) {
        for (let i = from; i <= to && out.length < TABLE_PRINT_MAX; i++) push(normalizeTableLabel(`${prefix}${i}`));
        continue;
      }
    }
    push(normalizeTableLabel(part));
  }
  return out;
}

/** อ่าน ?table= จาก query string (เช่น location.search) · ไม่มี/ไม่ถูกต้อง = null */
export function tableFromSearch(search: string): string | null {
  return normalizeTableLabel(new URLSearchParams(search).get("table"));
}

/** ที่อยู่เว็บลูกค้าจากที่อยู่ที่เปิดอยู่ (เว็บร้านค้า) · ที่อยู่ที่ไม่ใช่เว็บจริง (เครื่องตัวเอง) = ที่อยู่เดิม เพราะเป็นเว็บเดียว */
export function customerOriginFrom(here: string): string {
  return siteOfOrigin(here) ? originFor(here, "customer") : here;
}

/** ลิงก์ที่ใส่ในคิวอาร์โต๊ะ */
export function tableQrUrl(customerOrigin: string, shopId: string, label: string): string {
  return `${customerOrigin}/s/${encodeURIComponent(shopId)}?table=${encodeURIComponent(label)}`;
}

/** ลิงก์ใน QR บนโปสเตอร์ของร้าน (ไม่ใช่ของโต๊ะไหน) · qr=1 = รู้ว่ามาจากการสแกน */
export function shopQrUrl(customerOrigin: string, shopId: string): string {
  return `${customerOrigin}/s/${encodeURIComponent(shopId)}?qr=1`;
}

/**
 * ข้อความที่สแกนได้ → ร้าน (และโต๊ะ) · ไม่ใช่ลิงก์หน้าร้านของเรา = null (ห้ามเปิดลิงก์อื่น)
 * here = ที่อยู่เว็บที่เปิดอยู่ (เครื่องตัวเองไม่อยู่ในรายชื่อเว็บจริง)
 */
export function parseShopQr(text: string, here: string): { shopId: string; table: string | null } | null {
  let url: URL;
  try {
    url = new URL(text.trim());
  } catch {
    return null;
  }
  if (url.origin !== here && !(url.protocol === "https:" && siteOfOrigin(url.origin) === "customer")) return null;
  const m = /^\/s\/([^/]+)\/?$/.exec(url.pathname);
  if (!m || url.username || url.password) return null;
  try {
    const shopId = decodeURIComponent(m[1]);
    return /^[\w-]{1,64}$/.test(shopId) ? { shopId, table: tableFromSearch(url.search) } : null;
  } catch {
    return null;
  }
}
