import type { Context, MiddlewareHandler } from "hono";
import type { AppEnv, Env, Shop, StaffCtx, StaffRole } from "../types.ts";
import { notify, type Note } from "./notify.ts";
import { shopChanged } from "./live-room.ts";

/** รหัสเชิญ: 6 ตัว ไม่มีตัวที่สับสนง่าย (0/O, 1/I/L) */
const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const INVITE_LEN = 6;
/** อายุรหัสเชิญ 48 ชม. ใช้ได้ครั้งเดียว */
export const INVITE_SEC = 48 * 3600;

export function inviteCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(INVITE_LEN));
  return [...bytes].map((b) => CODE_CHARS[b % CODE_CHARS.length]).join("");
}

export function normalizeInvite(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const c = v.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return c.length === INVITE_LEN && [...c].every((ch) => CODE_CHARS.includes(ch)) ? c : null;
}

export const isStaffRole = (v: unknown): v is "front" | "delivery" => v === "front" || v === "delivery";

/** ร้านที่ผู้ใช้เป็นเจ้าของ หรือเป็นพนักงานอยู่ (เจ้าของมาก่อน) */
export async function staffContext(env: Env, userId: string): Promise<StaffCtx | null> {
  const r = await env.DB.prepare(
    `SELECT id AS shop_id, 'owner' AS role, 0 AS prio, created_at FROM shops WHERE owner_id = ?1
     UNION ALL
     SELECT shop_id, role, 1 AS prio, created_at FROM shop_staff WHERE user_id = ?1 AND removed_at IS NULL
     ORDER BY prio, created_at LIMIT 1`
  )
    .bind(userId)
    .first<{ shop_id: string; role: StaffRole }>();
  return r ? { shopId: r.shop_id, role: r.role } : null;
}

/** ข้อมูลร้านสำหรับพนักงาน: ไม่ถอดรหัสพร้อมเพย์/เป๋าตัง */
export async function staffShop(env: Env, shopId: string): Promise<Shop | null> {
  const s = await env.DB.prepare("SELECT * FROM shops WHERE id = ?").bind(shopId).first<Shop>();
  return s ? hideShopMoney(s) : null;
}

export function hideShopMoney(s: Shop): Shop {
  return { ...s, promptpay_id: "", promptpay_name: "", bank_code: null, bank_account: null, bank_holder: null, payshop_qr_key: null } as Shop;
}

/** ช่องข้อมูลร้านที่พนักงานไม่เห็น (เงิน พร้อมเพย์ Token บัญชีเจ้าของ) */
export const STAFF_HIDDEN = [
  "promptpay_id",
  "promptpay_name",
  "pay_ways",
  "bank_code",
  "bank_account",
  "bank_holder",
  "token_balance",
  "fee_overdue",
  "free_until",
  "free_notice",
  "owner_id",
  "payshop_qr_key",
  "false_reports",
] as const;

type Rule = [method: string, path: RegExp, keys?: Set<string>];
const ONLY_AVAILABLE = new Set(["available"]);

/**
 * สิ่งที่พนักงานแต่ละบทบาททำได้ (path นับจากหลัง /api/shop)
 * เจ้าของทำได้ทุกอย่าง · เงิน พร้อมเพย์ Token รายงาน แก้เมนู/ราคา/ตั้งค่าร้าน = เจ้าของเท่านั้น
 */
const RULES: Record<"front" | "delivery", Rule[]> = {
  front: [
    ["GET", /^\/?$/],
    ["GET", /^\/badges$/],
    ["GET", /^\/live\/ws$/],
    ["GET", /^\/orders$/],
    ["GET", /^\/orders\/done$/],
    ["POST", /^\/orders\/[^/]+\/(confirm-payment|recheck-slip|advance|undo|reject|assign|report-customer)$/],
    ["GET", /^\/asks\/[^/]+(\/ws)?$/],
    ["POST", /^\/asks\/[^/]+\/(messages|report)$/],
    ["POST", /^\/walkins$/],
    ["POST", /^\/walkins\/[^/]+\/(advance|cancel)$/],
    ["GET", /^\/menu$/],
    ["PATCH", /^\/menu\/items\/[^/]+$/, ONLY_AVAILABLE],
    ["PATCH", /^\/ingredients\/[^/]+$/, ONLY_AVAILABLE],
    ["GET", /^\/staff\/couriers$/],
    ["POST", /^\/busy$/],
    ["POST", /^\/duty$/],
    ["GET", /^\/inbox$/],
    ["PUT", /^\/inbox\/prefs$/],
  ],
  delivery: [
    ["GET", /^\/?$/],
    ["GET", /^\/deliveries$/],
    ["GET", /^\/live\/ws$/],
    ["POST", /^\/duty$/],
    ["GET", /^\/inbox$/],
    ["PUT", /^\/inbox\/prefs$/],
    ["POST", /^\/deliveries\/[^/]+\/(out|here|done|photo|undo)$/],
  ],
};

/** ตรวจสิทธิ์ตาม method + path (+ ช่องที่ส่งมาถ้าเป็น PATCH) · ไม่มีสิทธิ์ = คืนข้อความบอกเหตุผล */
export function staffDenied(role: StaffRole, method: string, path: string, keys?: string[]): string | null {
  if (role === "owner") return null;
  const rule = RULES[role].find(([m, re]) => m === method && re.test(path));
  if (!rule) return role === "delivery" ? "พนักงานส่งเห็นเฉพาะออเดอร์ที่ร้านมอบให้" : "ส่วนนี้เจ้าของร้านเท่านั้น";
  const allowedKeys = rule[2];
  if (allowedKeys && keys && keys.some((k) => !allowedKeys.has(k))) return "พนักงานกดได้แค่ของหมด/มีของ แก้เมนูหรือราคาได้เฉพาะเจ้าของร้าน";
  return null;
}

const subPath = (c: Context<AppEnv>) => new URL(c.req.url).pathname.replace(/^\/api\/shop/, "") || "/";

/**
 * ใช้กับ /api/shop/* (ต่อจาก helpGuard): หาว่าผู้ใช้เป็นเจ้าของหรือพนักงานร้านไหน แล้วตรวจสิทธิ์ตามบทบาท
 * ไม่มีร้าน = ปล่อยผ่าน (เช่น สมัครร้านใหม่) · route ใช้ c.var.staff หาร้าน
 */
export const staffGuard: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (c.var.help) return next();
  const ctx = c.var.preShop?.staff ?? (await staffContext(c.env, c.var.user!.id));
  if (!ctx) return next();
  c.set("staff", ctx);
  if (ctx.role === "owner") return next();
  let keys: string[] | undefined;
  if (c.req.method === "PATCH") {
    const body = await c.req.raw
      .clone()
      .json<Record<string, unknown>>()
      .catch(() => null);
    keys = body ? Object.keys(body) : [];
  }
  const why = staffDenied(ctx.role, c.req.method, subPath(c), keys);
  if (why) return c.json({ error: why }, 403);
  return next();
};

export const isStaffOnly = (c: Context<AppEnv>) => Boolean(c.var.staff && c.var.staff.role !== "owner");

/** พนักงานส่งที่ยังอยู่ในร้าน (on_duty 0 = ปิดรับงานอยู่) */
export async function courierOf(env: Env, shopId: string, userId: string) {
  return env.DB.prepare("SELECT user_id, on_duty FROM shop_staff WHERE shop_id = ? AND user_id = ? AND role = 'delivery' AND removed_at IS NULL")
    .bind(shopId, userId)
    .first<{ user_id: string; on_duty: number }>();
}

/** เลิกมอบงานที่ยังไม่ส่งของพนักงานคนนี้ (ตอนเปลี่ยนบทบาทหรือออกจากร้าน) */
export function releaseDeliveries(env: Env, shopId: string, userId: string) {
  return env.DB.prepare("UPDATE orders SET courier_id = NULL WHERE shop_id = ? AND courier_id = ? AND status IN ('preparing','delivering')").bind(
    shopId,
    userId
  );
}

/** งานส่งหลุดมือคนส่ง: ร้านย้ายให้คนอื่น หรือยกเลิกออเดอร์ */
export function jobGoneNote(code: string, why: "moved" | "cancelled"): Note {
  return why === "moved"
    ? {
        kind: "staff_job",
        title: ["ไม่ต้องไปส่งแล้ว", "Delivery reassigned"],
        body: [`#${code} ร้านให้คนอื่นไปส่งแทน`, `#${code} will be delivered by someone else`],
        url: "/shop/deliveries",
      }
    : {
        kind: "staff_job",
        title: ["ออเดอร์ถูกยกเลิก", "Order cancelled"],
        body: [`#${code} ร้านยกเลิกแล้ว ไม่ต้องไปส่ง`, `#${code} was cancelled, no delivery needed`],
        url: "/shop/deliveries",
      };
}

/** แจ้งเตือนทีมร้าน: เจ้าของ + พนักงานหน้าร้าน/ครัว (ออเดอร์ใหม่ แชทลูกค้า) · คนที่เลิกงานแล้วเก็บในกล่อง ไม่เด้ง */
export async function notifyShopTeam(env: Env, shop: { id: string; owner_id: string }, note: Note, opts: { push?: boolean } = {}) {
  const { results } = await env.DB.prepare("SELECT user_id, on_duty FROM shop_staff WHERE shop_id = ? AND role = 'front' AND removed_at IS NULL")
    .bind(shop.id)
    .all<{ user_id: string; on_duty: number }>();
  await Promise.all([
    shopChanged(env, shop.id),
    notify(env, shop.owner_id, note, opts),
    ...results.map((r) => notify(env, r.user_id, note, r.on_duty ? opts : { ...opts, push: false })),
  ]);
}
