/**
 * โค้ดที่แอดมินแจกลูกค้า: ใช้ได้ทุกร้านหรือเฉพาะร้านที่เลือก (platform_code_shops) คนละครั้ง จำกัดจำนวนคน · แพลตฟอร์มออกส่วนลด โอนคืนร้านทุกวัน (payback.ts)
 * ตัวตรวจตอนสั่งอยู่ที่ applyPlatformCode (invite.ts)
 */
import type { Env } from "../types.ts";
import { newId, now } from "./auth.ts";
import { COUNTED_USE } from "./discounts.ts";
import { normalizeCode } from "../../shared/discount.ts";

export type CustomerCode = {
  id: string;
  code: string;
  amount: number;
  min_order: number;
  max_uses: number;
  expires_at: number | null;
  active: number;
  /** ออเดอร์ที่นับว่าใช้แล้ว */
  used: number;
  /** ส่วนลดที่แพลตฟอร์มออกไปแล้ว (สตางค์) */
  spent: number;
  /** ร้านที่ใช้ได้ · ว่าง = ทุกร้าน */
  shops: { id: string; name: string }[];
};

export async function listCustomerCodes(env: Env, t = now()): Promise<CustomerCode[]> {
  const { results } = await env.DB.prepare(
    `SELECT p.id, p.code, (SELECT json_group_array(json_object('id', s.id, 'name', s.name)) FROM platform_code_shops x JOIN shops s ON s.id = x.shop_id WHERE x.code_id = p.id) AS shops, p.amount, p.min_order, p.max_uses, p.expires_at, p.active, COUNT(o.id) AS used, COALESCE(SUM(o.platform_discount), 0) AS spent
     FROM platform_codes p LEFT JOIN orders o ON o.platform_code_id = p.id AND ${COUNTED_USE}
     WHERE p.kind = 'admin' AND p.owner_user_id IS NULL GROUP BY p.id ORDER BY p.active DESC, p.created_at DESC LIMIT 100`
  )
    .bind(t - 30 * 60)
    .all<Omit<CustomerCode, "shops"> & { shops: string }>();
  return results.map((r) => ({ ...r, shops: JSON.parse(r.shops) }));
}

const whole = (v: unknown) => (v === "" || v == null ? NaN : Math.trunc(Number(v)));

/** { code, baht 1–500, min_baht 0–5000, max_uses 1–10000, days 1–365 หรือไม่ใส่ = ไม่มีวันหมดเขต, shop_ids ไม่ใส่ = ทุกร้าน } */
export function cleanCustomerCode(b: Record<string, unknown>) {
  const code = normalizeCode(b.code);
  const baht = whole(b.baht);
  const min = b.min_baht === "" || b.min_baht == null ? 0 : whole(b.min_baht);
  const max_uses = whole(b.max_uses);
  const days = b.days === "" || b.days == null ? null : whole(b.days);
  if (!code || code.length < 4) return { error: "โค้ดใช้ A–Z และตัวเลข 4–16 ตัว" } as const;
  if (!(baht >= 1 && baht <= 500)) return { error: "ลดได้ 1–500 บาท" } as const;
  if (!(min >= 0 && min <= 5000)) return { error: "ยอดสั่งขั้นต่ำใส่ได้ 0–5,000 บาท" } as const;
  if (!(max_uses >= 1 && max_uses <= 10000)) return { error: "ใส่จำนวนคนที่ใช้ได้ 1–10,000 คน" } as const;
  if (days !== null && !(days >= 1 && days <= 365)) return { error: "หมดเขตได้ภายใน 1–365 วัน" } as const;
  // ส่ง shop_ids มาแต่ว่าง = เลือก "เฉพาะร้าน" แล้วลืมเลือกร้าน ห้ามกลายเป็นทุกร้าน
  let shop_ids: string[] | null = null;
  if (b.shop_ids != null) {
    if (!Array.isArray(b.shop_ids) || !b.shop_ids.length) return { error: "เลือกร้านที่ใช้โค้ดได้อย่างน้อย 1 ร้าน" } as const;
    shop_ids = [...new Set(b.shop_ids.map(String))];
    if (shop_ids.length > 50) return { error: "เลือกได้ไม่เกิน 50 ร้าน" } as const;
  }
  return { code, amount: baht * 100, min_order: min * 100, max_uses, days, shop_ids } as const;
}

export async function createCustomerCode(env: Env, v: Exclude<ReturnType<typeof cleanCustomerCode>, { error: string }>, t = now()) {
  // ร้านมีสิทธิ์ก่อน (ตรวจโค้ดร้านก่อนโค้ดแอป) จึงห้ามซ้ำกับโค้ดร้านและรหัสชวน
  const dup = await env.DB.prepare(
    `SELECT CASE WHEN EXISTS (SELECT 1 FROM platform_codes WHERE code = ?1) THEN 'code'
       WHEN EXISTS (SELECT 1 FROM users WHERE invite_code = ?1) THEN 'invite'
       WHEN EXISTS (SELECT 1 FROM discount_codes WHERE code = ?1) THEN 'shop' END AS k`
  )
    .bind(v.code)
    .first<{ k: string | null }>();
  if (dup?.k === "shop") return { error: "มีร้านใช้ชื่อโค้ดนี้อยู่ ใช้ชื่ออื่น" };
  if (dup?.k) return { error: "มีโค้ดนี้แล้ว" };
  if (v.shop_ids) {
    const ok = await env.DB.prepare(`SELECT COUNT(*) AS n FROM shops WHERE status = 'approved' AND id IN (${v.shop_ids.map(() => "?").join(",")})`)
      .bind(...v.shop_ids)
      .first<{ n: number }>();
    if (ok?.n !== v.shop_ids.length) return { error: "มีร้านที่เลือกไม่ได้แล้ว โหลดหน้าใหม่แล้วเลือกอีกครั้ง" };
  }
  const id = newId();
  // ทำรายการเดียวกัน: โค้ดไม่มีทางเปิดเป็น "ทุกร้าน" ก่อนรายชื่อร้านเข้า
  try {
    await env.DB.batch([
      env.DB.prepare(
        "INSERT INTO platform_codes (id, code, kind, owner_user_id, amount, min_order, expires_at, max_uses, created_at) VALUES (?, ?, 'admin', NULL, ?, ?, ?, ?, ?)"
      ).bind(id, v.code, v.amount, v.min_order, v.days === null ? null : t + v.days * 86400, v.max_uses, t),
      ...(v.shop_ids ?? []).map((s) => env.DB.prepare("INSERT INTO platform_code_shops (code_id, shop_id) VALUES (?, ?)").bind(id, s)),
    ]);
  } catch (e) {
    if (/UNIQUE/i.test(String(e))) return { error: "มีโค้ดนี้แล้ว" };
    throw e;
  }
  return null;
}

/** ใช้กับร้านนี้ไม่ได้ = ข้อความบอกร้านที่ใช้ได้ · null = ใช้ได้ */
export async function customerCodeShopError(env: Env, codeId: string, shopId: string | null): Promise<string | null> {
  const { results } = await env.DB.prepare(
    "SELECT s.id, s.name FROM platform_code_shops x JOIN shops s ON s.id = x.shop_id WHERE x.code_id = ? ORDER BY s.name"
  )
    .bind(codeId)
    .all<{ id: string; name: string }>();
  if (!results.length || results.some((s) => s.id === shopId)) return null;
  const names = results.slice(0, 3).map((s) => s.name);
  return `โค้ดนี้ใช้ได้เฉพาะร้าน ${names.join(", ")}${results.length > 3 ? ` และอีก ${results.length - 3} ร้าน` : ""}`;
}

/** จำนวนครั้งที่ใช้โค้ด (ทั้งหมด และของบัญชีนี้) */
export async function customerCodeUse(env: Env, codeId: string, userId: string, t: number) {
  const r = await env.DB.prepare(
    `SELECT COUNT(*) AS used, COALESCE(SUM(o.customer_id = ?), 0) AS mine FROM orders o WHERE o.platform_code_id = ? AND ${COUNTED_USE}`
  )
    .bind(userId, codeId, t - 30 * 60)
    .first<{ used: number; mine: number }>();
  return r ?? { used: 0, mine: 0 };
}

/**
 * สั่งพร้อมกันหลายคนในวินาทีเดียวกัน: ตรวจซ้ำหลังบันทึกออเดอร์ · ออเดอร์ที่มาทีหลังเกินสิทธิ์ = true (ให้ลบออเดอร์นั้น)
 * แพลตฟอร์มจึงไม่จ่ายเกินจำนวนที่ตั้ง
 */
export async function customerCodeOver(env: Env, codeId: string, orderId: string, t = now()) {
  const r = await env.DB.prepare(
    `SELECT p.max_uses, COUNT(o.id) AS n, COALESCE(SUM(o.customer_id = me.customer_id), 0) AS mine
     FROM platform_codes p JOIN orders me ON me.id = ?1
     LEFT JOIN orders o ON o.platform_code_id = p.id AND o.rowid <= me.rowid AND ${COUNTED_USE.replace("?", "?3")}
     WHERE p.id = ?2 AND p.kind = 'admin' AND p.owner_user_id IS NULL`
  )
    .bind(orderId, codeId, t - 30 * 60)
    .first<{ max_uses: number | null; n: number; mine: number }>();
  return !!r && r.max_uses != null && (r.n > r.max_uses || r.mine > 1);
}

/** แก้หลังออกโค้ด: { max_uses?, days? (นับจากวันนี้ · "" = ไม่มีวันหมดเขต), shop_ids? (null = ทุกร้าน) } */
export async function changeCustomerCode(env: Env, id: string, b: Record<string, unknown>, t = now()) {
  const cur = (await listCustomerCodes(env, t)).find((k) => k.id === id);
  if (!cur) return { error: "ไม่พบโค้ดนี้", status: 404 } as const;
  const v = cleanCustomerCode({
    code: cur.code,
    baht: cur.amount / 100,
    min_baht: cur.min_order / 100,
    max_uses: "max_uses" in b ? b.max_uses : cur.max_uses,
    days: "days" in b ? b.days : null,
    shop_ids: "shop_ids" in b ? b.shop_ids : null,
  });
  if ("error" in v) return { error: v.error, status: 400 } as const;
  if (v.max_uses < cur.used) return { error: `มีคนใช้ไปแล้ว ${cur.used} คน ตั้งต่ำกว่านี้ไม่ได้`, status: 409 } as const;
  const what: string[] = [];
  const stmts: D1PreparedStatement[] = [];
  if ("max_uses" in b) {
    stmts.push(env.DB.prepare("UPDATE platform_codes SET max_uses = ? WHERE id = ?").bind(v.max_uses, id));
    what.push(`${v.max_uses} คน`);
  }
  if ("days" in b) {
    stmts.push(env.DB.prepare("UPDATE platform_codes SET expires_at = ? WHERE id = ?").bind(v.days === null ? null : t + v.days * 86400, id));
    what.push(v.days === null ? "ไม่หมดเขต" : `หมดเขตใน ${v.days} วัน`);
  }
  if ("shop_ids" in b) {
    if (v.shop_ids) {
      const ok = await env.DB.prepare(`SELECT COUNT(*) AS n FROM shops WHERE status = 'approved' AND id IN (${v.shop_ids.map(() => "?").join(",")})`)
        .bind(...v.shop_ids)
        .first<{ n: number }>();
      if (ok?.n !== v.shop_ids.length) return { error: "มีร้านที่เลือกไม่ได้แล้ว โหลดหน้าใหม่แล้วเลือกอีกครั้ง", status: 409 } as const;
    }
    stmts.push(
      env.DB.prepare("DELETE FROM platform_code_shops WHERE code_id = ?").bind(id),
      ...(v.shop_ids ?? []).map((s) => env.DB.prepare("INSERT INTO platform_code_shops (code_id, shop_id) VALUES (?, ?)").bind(id, s))
    );
    what.push(v.shop_ids ? `เฉพาะ ${v.shop_ids.length} ร้าน` : "ทุกร้าน");
  }
  if (!stmts.length) return { error: "ไม่มีอะไรเปลี่ยน", status: 400 } as const;
  await env.DB.batch(stmts);
  return { code: cur.code, what: what.join(" · ") };
}
