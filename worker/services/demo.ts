/**
 * เข้าใช้แบบทดลอง: ปุ่มเดียวเข้าเป็น "ลูกค้าทดลอง" หรือ "เจ้าของร้านทดลอง" โดยไม่ต้องล็อกอินจริง
 *
 * แยกจากข้อมูลจริง:
 * - บัญชีทดลอง (users.is_demo = 1) สั่งได้เฉพาะร้านทดลอง (shops.demo_only = 1) · บัญชีจริงสั่งร้านทดลองไม่ได้
 * - ร้านทดลองไม่ขึ้นในรายการร้าน ค้นหา หรือโฆษณา · ไม่ออกบิลค่าแพลตฟอร์ม
 * - บัญชีทดลองไม่มีสิทธิ์แอดมิน และทำได้เฉพาะงานในรายการ DEMO_ALLOW (รับออเดอร์ แชต เปิดปิดร้าน ของหมด)
 *   แก้ข้อมูลร้าน เมนู โปร โค้ด พนักงาน Token โฆษณา รีวิว ซัพพอร์ต การแจ้งเตือน ไม่ได้ (ทุกคนใช้บัญชีเดียวกัน)
 *
 * ปิดทั้งหมด: ตั้ง DEMO_LOGIN เป็น "false" ใน wrangler.jsonc (session ทดลองที่ค้างอยู่ใช้ต่อไม่ได้ทันที)
 */
import type { Context, MiddlewareHandler } from "hono";
import type { AppEnv, Env } from "../types.ts";
import { now } from "./auth.ts";
import { seal } from "../lib/vault.ts";
import { CUSTOMER_TERMS_VERSION, SHOP_TERMS_VERSION } from "../../shared/terms.ts";

export const DEMO_CUSTOMER_ID = "demo-try-customer";
export const DEMO_OWNER_ID = "demo-try-owner";
export const DEMO_SHOP_ID = "demo-try-shop";
/** แอดมินทดลอง: role เป็น customer เสมอ (route แอดมินจริงไม่ให้เข้า) · เห็นข้อมูลชุดทดลองผ่าน routes/admin-demo.ts */
export const DEMO_ADMIN_ID = "demo-try-admin";

/** ฟอร์มทดสอบ: อีเมล/รหัสผ่านนี้เข้าบัญชีทดลอง (บอกทุกคนได้ ไม่ใช่ความลับ) */
export const DEMO_TEST_LOGIN = "1234";
/** ร้านตัวอย่าง 5 ร้านจาก scripts/db/seed-demo.sql: อีเมล shop1–shop5 รหัส 1234 เข้าเป็นเจ้าของร้านนั้น (session ทดลอง แก้ข้อมูลร้านไม่ได้) */
export const SAMPLE_SHOP_LOGINS: Record<string, { owner: string; shop: string }> = Object.fromEntries(
  [1, 2, 3, 4, 5].map((n) => [`shop${n}`, { owner: `demo-owner-${n}`, shop: `demo-shop-${n}` }])
);
const SAMPLE_SHOP_IDS = new Set(Object.values(SAMPLE_SHOP_LOGINS).map((x) => x.shop));
export const demoEnabled = (env: Env) => env.DEMO_LOGIN === "true";

/** สร้างบัญชีทดลอง 2 บัญชีและร้านทดลอง 1 ร้าน (ถ้ายังไม่มี) · เปิดร้านทดลองไว้เสมอให้ลองสั่งได้ */
export async function ensureDemo(env: Env) {
  const t = now();
  const db = env.DB;
  const exists = await db.prepare("SELECT 1 AS ok FROM shops WHERE id = ?").bind(DEMO_SHOP_ID).first<{ ok: number }>();
  const stmts = [
    db
      .prepare(
        `INSERT OR IGNORE INTO users (id, email, name, nickname, role, is_demo, terms_version, terms_at, shop_terms_version, shop_terms_at, created_at)
         VALUES (?, 'demo-customer@demo.kintaewnee', 'ลูกค้าทดลอง', 'ลูกค้าทดลอง', 'customer', 1, ?, ?, ?, ?, ?),
                (?, 'demo-shop@demo.kintaewnee', 'เจ้าของร้านทดลอง', 'เจ้าของร้านทดลอง', 'customer', 1, ?, ?, ?, ?, ?),
                (?, 'demo-admin@demo.kintaewnee', 'แอดมินทดลอง', 'แอดมินทดลอง', 'customer', 1, ?, ?, ?, ?, ?)`
      )
      .bind(
        DEMO_CUSTOMER_ID,
        CUSTOMER_TERMS_VERSION,
        t,
        SHOP_TERMS_VERSION,
        t,
        t,
        DEMO_OWNER_ID,
        CUSTOMER_TERMS_VERSION,
        t,
        SHOP_TERMS_VERSION,
        t,
        t,
        DEMO_ADMIN_ID,
        CUSTOMER_TERMS_VERSION,
        t,
        SHOP_TERMS_VERSION,
        t,
        t
      ),
  ];
  if (!exists) {
    // พร้อมเพย์เลขปลอม ธนาคารไม่รับโอน กันคนโอนเงินจริง
    const pp = await seal(env, "0000000000009");
    stmts.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO shops (id, owner_id, name, description, phone, lat, lng, promptpay_id, promptpay_name, status, is_open,
             accept_pickup, accept_delivery, accept_dinein, delivery_config, prep_minutes, cuisine, image_key, demo_only, slot_capacity, created_at, approved_at)
           VALUES (?, ?, 'ร้านทดลอง กินแถวนี้ [ทดลอง]', 'ร้านสำหรับลองใช้แอป ออเดอร์ที่นี่ไม่ใช่ของจริง', '', 13.8183, 100.5152, ?, 'ร้านทดลอง', 'approved', 1,
             1, 1, 1, '{"min_order":0,"fee_tiers":[{"up_to_km":2,"fee":1000}],"rules":[]}', 5, 'ตามสั่ง', '/demo-photos/fried-rice-wide.jpg', 1, 3, ?, ?)`
        )
        .bind(DEMO_SHOP_ID, DEMO_OWNER_ID, pp, t, t),
      db
        .prepare(
          "INSERT OR IGNORE INTO menu_categories (id, shop_id, name, sort) VALUES ('demo-try-cat-a', ?, 'จานเดียว', 1), ('demo-try-cat-b', ?, 'เครื่องดื่ม', 2)"
        )
        .bind(DEMO_SHOP_ID, DEMO_SHOP_ID),
      db
        .prepare(
          `INSERT OR IGNORE INTO menu_items (id, shop_id, category_id, name, description, price, available, sort, image_key, options) VALUES
           ('demo-try-i-1', ?1, 'demo-try-cat-a', 'ข้าวผัดหมู', 'จานทดลอง', 4500, 1, 1, '/demo-photos/fried-rice-sq.jpg',
            '[{"id":"egg","name":"ไข่","min":0,"max":1,"choices":[{"id":"fried","name":"ไข่ดาว","price":1000},{"id":"omelet","name":"ไข่เจียว","price":1000}]}]'),
           ('demo-try-i-2', ?1, 'demo-try-cat-a', 'ข้าวมันไก่', 'จานทดลอง', 4000, 1, 2, '/demo-photos/chicken-rice-plate.jpg', '[]'),
           ('demo-try-i-3', ?1, 'demo-try-cat-a', 'ก๋วยเตี๋ยวเรือ', 'จานทดลอง', 4000, 1, 3, '/demo-photos/noodle-sq.jpg', '[]'),
           ('demo-try-i-4', ?1, 'demo-try-cat-b', 'ชาไทยเย็น', '', 3000, 1, 4, NULL, '[]')`
        )
        .bind(DEMO_SHOP_ID)
    );
  }
  stmts.push(db.prepare("UPDATE shops SET is_open = 1, closed_until = 0, fee_overdue = 0 WHERE id = ?").bind(DEMO_SHOP_ID));
  await db.batch(stmts);
}

/** งานที่บัญชีทดลองทำได้ (เฉพาะคำขอที่เปลี่ยนข้อมูล · GET อ่านได้ตามสิทธิ์ปกติ) — path ไม่รวม /api */
const DEMO_ALLOW: [method: string, path: RegExp, onlyKeys?: string[]][] = [
  ["POST", /^\/auth\/(logout|demo)$/],
  ["POST", /^\/auth\/app\/(refresh|logout)$/],
  ["POST", /^\/quote$/],
  ["POST", /^\/places(\/near)?$/],
  ["POST", /^\/orders$/],
  ["POST", /^\/orders\/[^/]+\/(slip|paid-at-shop|cancel|received|refund-info|refund-received|refund-not-received|messages)$/],
  ["PUT", /^\/favorites\/[^/]+$/],
  ["DELETE", /^\/favorites\/[^/]+$/],
  ["POST", /^\/notifications\/read$/],
  ["POST", /^\/ads\/click$/],
  ["POST", /^\/shop\/orders\/[^/]+\/(confirm-payment|advance|undo|reject)$/],
  ["POST", /^\/shop\/walkins$/],
  ["POST", /^\/shop\/walkins\/[^/]+\/(advance|cancel)$/],
  ["POST", /^\/shop\/refunds\/[^/]+\/slip$/],
  ["PATCH", /^\/shop$/, ["is_open", "open_state"]],
  ["PATCH", /^\/shop\/menu\/items\/[^/]+$/, ["available"]],
  ["PATCH", /^\/shop\/ingredients\/[^/]+$/, ["available", "out"]],
];

export const DEMO_BLOCKED = "บัญชีทดลองทำส่วนนี้ไม่ได้ เข้าสู่ระบบจริงด้วย Google หรือ LINE เพื่อใช้ครบทุกอย่าง";

/** กันบัญชีทดลองแก้ข้อมูลนอกเหนือจากที่ลองได้ · ปิดโหมดทดลองแล้ว session ทดลองเหลือแค่อ่าน */
export const demoGuard: MiddlewareHandler<AppEnv> = async (c, next) => {
  const user = c.var.user;
  if (!user?.is_demo) return next();
  if (!demoEnabled(c.env)) {
    c.set("user", null);
    return next();
  }
  const method = c.req.method;
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return next();
  const path = c.req.path.replace(/^\/api/, "").replace(/\/$/, "") || "/";
  const rule = DEMO_ALLOW.find(([m, re]) => m === method && re.test(path));
  if (!rule) return c.json({ error: DEMO_BLOCKED, demo: true }, 403);
  if (rule[2]) {
    const body = await c.req.json<Record<string, unknown>>().catch(() => null);
    if (!body || !Object.keys(body).every((k) => rule[2]!.includes(k))) return c.json({ error: DEMO_BLOCKED, demo: true }, 403);
  }
  return next();
};

/** บัญชีทดลองสั่งได้เฉพาะร้านทดลอง · บัญชีจริงสั่งร้านทดลองไม่ได้ */
export function demoOrderError(c: Context<AppEnv>, shop: { id?: string; demo_only?: number }): string | null {
  const demoUser = Boolean(c.var.user?.is_demo);
  // ร้านตัวอย่าง (ไม่ใช่ร้านจริง) ให้บัญชีทดลองลองสั่งได้ด้วย
  if (demoUser && shop.id && SAMPLE_SHOP_IDS.has(shop.id)) return null;
  const demoShop = Boolean(shop.demo_only);
  if (demoUser && !demoShop) return "บัญชีทดลองสั่งได้เฉพาะร้านทดลอง เข้าสู่ระบบจริงเพื่อสั่งร้านนี้";
  if (!demoUser && demoShop) return "ร้านนี้เป็นร้านทดลอง สั่งได้เฉพาะบัญชีทดลอง";
  return null;
}
