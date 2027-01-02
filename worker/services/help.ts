import type { Context, MiddlewareHandler } from "hono";
import type { AppEnv, Env, HelpCtx, Shop } from "../types.ts";
import { newId, now } from "./auth.ts";
import { supportRoom, teamRoomChanged } from "./live-room.ts";
import { parseHours } from "../../shared/hours.ts";
import { parseDeliveryConfig } from "../lib/delivery-fee.ts";

/** สิทธิ์ช่วยตั้งค่าร้านอยู่ได้ครั้งละ 1 ชั่วโมง */
export const HELP_SEC = 3600;
/** ส่วนหัวที่หน้าแอดมินส่งมาตอนอยู่ในโหมดช่วยแก้ร้าน */
export const HELP_HEADER = "X-Help-Shop";

export type HelpGrant = {
  id: string;
  shop_id: string;
  requested_by: string;
  status: "requested" | "granted" | "declined" | "revoked" | "cancelled";
  requested_at: number;
  decided_at: number | null;
  expires_at: number | null;
  ended_at: number | null;
};

/** คำขอที่ยังรอร้านตอบ หรือสิทธิ์ที่ยังไม่หมดเวลา (ล่าสุดก่อน) */
export async function currentGrant(env: Env, shopId: string): Promise<HelpGrant | null> {
  const g = await env.DB.prepare(
    `SELECT * FROM help_grants WHERE shop_id = ?
       AND (status = 'requested' OR (status = 'granted' AND expires_at > ?))
     ORDER BY requested_at DESC LIMIT 1`
  )
    .bind(shopId, now())
    .first<HelpGrant>();
  return g ?? null;
}

export function grantView(g: HelpGrant | null) {
  if (!g) return null;
  return { id: g.id, status: g.status, requested_at: g.requested_at, expires_at: g.expires_at };
}

/**
 * สิ่งที่แอดมินทำได้ในโหมดช่วยแก้ (นอกนั้นปิดหมด: ออเดอร์ สลิป คืนเงิน รายงาน Token โค้ด พร้อมเพย์)
 * path นับจากหลัง /api/shop
 */
const ALLOWED: [method: string, path: RegExp][] = [
  ["GET", /^\/?$/],
  ["PATCH", /^\/?$/],
  ["POST", /^\/image$/],
  ["GET", /^\/setup$/],
  ["GET", /^\/menu$/],
  ["POST", /^\/menu\/categories$/],
  ["POST", /^\/menu\/items$/],
  ["PATCH", /^\/menu\/items\/[^/]+$/],
  ["PATCH", /^\/menu\/categories\/[^/]+$/],
  ["PATCH", /^\/menu\/bulk$/],
  ["PUT", /^\/menu\/order$/],
  ["POST", /^\/menu\/reopen$/],
  ["POST", /^\/menu\/items\/[^/]+\/image$/],
  ["GET", /^\/ingredient-names$/],
  ["POST", /^\/ingredients$/],
  ["PATCH", /^\/ingredients\/[^/]+$/],
];
/** ช่องข้อมูลร้านที่แก้ได้ในโหมดช่วยแก้ (เวลาเปิด-ปิด แผนที่ ค่าส่ง คำอธิบาย) */
const PATCH_KEYS = new Set(["description", "hours", "lat", "lng", "delivery_config"]);

const subPath = (c: Context<AppEnv>) => new URL(c.req.url).pathname.replace(/^\/api\/shop/, "") || "/";

/**
 * ใช้กับ /api/shop/*: ถ้าคำขอมีส่วนหัวโหมดช่วยแก้ → ตรวจว่าเป็นแอดมิน + ร้านอนุญาตอยู่ + เป็นสิ่งที่แก้ได้
 * ผ่านแล้วตั้ง c.var.help ให้ route ใช้ร้านนั้น และบันทึกทุกการแก้หลังทำเสร็จ
 */
export const helpGuard: MiddlewareHandler<AppEnv> = async (c, next) => {
  const shopId = c.req.header(HELP_HEADER);
  if (!shopId) return next();
  const user = c.var.user;
  if (user?.role !== "admin") return c.json({ error: "สำหรับแอดมินเท่านั้น" }, 403);
  const g = await currentGrant(c.env, shopId);
  if (!g || g.status !== "granted") return c.json({ error: "ร้านยังไม่อนุญาต หรือสิทธิ์หมดเวลาแล้ว" }, 403);
  const path = subPath(c);
  if (!ALLOWED.some(([m, re]) => m === c.req.method && re.test(path))) return c.json({ error: "โหมดช่วยแก้แก้ส่วนนี้ไม่ได้ (พร้อมเพย์ สลิป ยอดเงิน ออเดอร์ ถูกล็อก)" }, 403);

  let body: Record<string, unknown> | null = null;
  if (c.req.method === "PATCH") {
    body = await c.req.raw
      .clone()
      .json<Record<string, unknown>>()
      .catch(() => null);
    if (!body) return c.json({ error: "ข้อมูลไม่ถูกต้อง" }, 400);
    if (path === "/" || path === "") {
      const bad = Object.keys(body).filter((k) => !PATCH_KEYS.has(k));
      if (bad.length) return c.json({ error: "โหมดช่วยแก้แก้ได้เฉพาะเวลาเปิด-ปิด แผนที่ ค่าส่ง และคำอธิบายร้าน" }, 403);
    }
  }
  if (c.req.method === "POST" && !path.endsWith("/image")) {
    body = await c.req.raw
      .clone()
      .json<Record<string, unknown>>()
      .catch(() => null);
  }

  const help: HelpCtx = { shopId, grantId: g.id, adminId: user.id, expiresAt: g.expires_at ?? 0 };
  c.set("help", help);
  if (c.req.method === "GET") return next();

  const before = await snapshot(c.env, shopId, path);
  await next();
  if (c.res.status >= 400) return;
  const after = await snapshot(
    c.env,
    shopId,
    path,
    c.res.headers.get("Content-Type")?.includes("json")
      ? await c.res
          .clone()
          .json()
          .catch(() => null)
      : null
  );
  const { area, summary } = describeEdit(c.req.method, path, before, after, body);
  c.executionCtx.waitUntil(logHelpEdit(c.env, help, area, summary));
};

/** ร้านในโหมดช่วยแก้: ไม่ถอดรหัสและไม่ส่งพร้อมเพย์/เป๋าตังออกไปเลย */
export async function helpShop(env: Env, help: HelpCtx): Promise<Shop | null> {
  const s = await env.DB.prepare("SELECT * FROM shops WHERE id = ?").bind(help.shopId).first<Shop>();
  if (!s) return null;
  return { ...s, promptpay_id: "", promptpay_name: "", bank_code: null, bank_account: null, bank_holder: null, payshop_qr_key: null } as Shop;
}

export async function logHelpEdit(env: Env, help: HelpCtx, area: string, summary: string) {
  const t = now();
  const text = summary.slice(0, 200);
  await env.DB.batch([
    env.DB.prepare("INSERT INTO help_edits (id, shop_id, admin_id, grant_id, area, summary, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(
      newId(),
      help.shopId,
      help.adminId,
      help.grantId,
      area,
      text,
      t
    ),
    env.DB.prepare(
      "INSERT INTO admin_audit (id, admin_id, method, path, status, created_at, kind, target_type, target_id, detail) VALUES (?, ?, 'POST', ?, 200, ?, 'help_edit', 'shop', ?, ?)"
    ).bind(newId(), help.adminId, `/shop (help ${area})`, t, help.shopId, text),
  ]);
  // ร้านที่เปิดแชทอยู่เห็นจุดที่แก้ในการ์ดทันที
  await teamRoomChanged(env, supportRoom(help.shopId));
}

type Snap = Record<string, any> | null;

async function snapshot(env: Env, shopId: string, path: string, created?: any): Promise<Snap> {
  if (path === "/" || path === "" || path === "/image")
    return env.DB.prepare("SELECT description, hours, lat, lng, delivery_config, image_key FROM shops WHERE id = ?").bind(shopId).first();
  const item = path.match(/^\/menu\/items\/([^/]+)/)?.[1] ?? (path === "/menu/items" ? created?.id : null);
  if (item)
    return env.DB.prepare("SELECT name, price, description, available, options, image_key, deleted_at FROM menu_items WHERE id = ? AND shop_id = ?")
      .bind(item, shopId)
      .first();
  const ing = path.match(/^\/ingredients\/([^/]+)/)?.[1] ?? (path === "/ingredients" ? created?.id : null);
  if (ing) return env.DB.prepare("SELECT name, available FROM ingredients WHERE id = ? AND shop_id = ?").bind(ing, shopId).first();
  return null;
}

const DAYS = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."];
const fmtBaht = (satang: number) => `${(satang / 100).toLocaleString("th-TH", { maximumFractionDigits: 2 })}฿`;

const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

function hoursText(raw: unknown): string {
  const h = parseHours((raw as string) ?? null);
  return h.days
    .map((slots, i) => (slots.length ? `${DAYS[i]} ${slots.map(([a, b]) => `${hm(a)}–${hm(b)}`).join(",")}` : ""))
    .filter(Boolean)
    .join(" ");
}

function optionsText(raw: unknown): string {
  try {
    const groups = JSON.parse(String(raw ?? "[]")) as { name: string; choices?: { name: string; price?: number }[] }[];
    return groups.map((g) => `${g.name}: ${(g.choices ?? []).map((x) => (x.price ? `${x.name} +${fmtBaht(x.price)}` : x.name)).join(", ")}`).join(" · ") || "—";
  } catch {
    return "—";
  }
}

function deliveryText(raw: unknown): string {
  const d = parseDeliveryConfig((raw as string) ?? null);
  const tiers = d.fee_tiers.map((x) => `${x.up_to_km} กม. ${fmtBaht(x.fee)}`).join(", ");
  return [tiers || "ไม่มีขั้น", d.min_order ? `ขั้นต่ำ ${fmtBaht(d.min_order)}` : ""].filter(Boolean).join(" · ");
}

const arrow = (a: string, b: string) => `${a || "—"} → ${b || "—"}`;

/** สรุปการแก้หนึ่งครั้งเป็นข้อความ "ก่อน → หลัง" ให้ร้านอ่าน */
export function describeEdit(method: string, path: string, before: Snap, after: Snap, body: Record<string, unknown> | null): { area: string; summary: string } {
  if (path === "/image") return { area: "photo", summary: "เปลี่ยนรูปหน้าร้าน" };
  if (path === "/" || path === "") {
    const parts: string[] = [];
    let area = "info";
    if (before && after) {
      if (before.hours !== after.hours) {
        area = "hours";
        parts.push(`เวลาเปิด ${arrow(hoursText(before.hours), hoursText(after.hours))}`);
      }
      if (before.delivery_config !== after.delivery_config) {
        area = "delivery";
        parts.push(`ค่าส่ง ${arrow(deliveryText(before.delivery_config), deliveryText(after.delivery_config))}`);
      }
      if (before.lat !== after.lat || before.lng !== after.lng) {
        area = "delivery";
        parts.push("ย้ายหมุดร้านบนแผนที่");
      }
      if (before.description !== after.description) parts.push(`คำอธิบาย ${arrow(before.description, after.description)}`);
    }
    return { area, summary: parts.join(" · ") || "บันทึกการตั้งค่า (ไม่มีอะไรเปลี่ยน)" };
  }
  if (path === "/menu/categories") return { area: "menu", summary: `เพิ่มหมวด "${String(body?.name ?? "").slice(0, 40)}"` };
  if (path.startsWith("/menu/categories/"))
    return { area: "menu", summary: body?.deleted ? "ลบหมวด" : `เปลี่ยนชื่อหมวดเป็น "${String(body?.name ?? "").slice(0, 40)}"` };
  if (path === "/menu/order") return { area: "menu", summary: "เรียงลำดับเมนูหรือหมวดใหม่" };
  if (path === "/menu/reopen") return { area: "menu", summary: "เปิดขายทุกอย่างที่หมด" };
  if (path === "/menu/bulk") {
    const n = Array.isArray(body?.ids) ? body.ids.length : 0;
    const add = Number(body?.price_add ?? 0);
    const what = [
      "available" in (body ?? {}) ? (body?.available ? "เปิดขาย" : "ปิดขาย") : "",
      add ? `ราคา ${add > 0 ? "+" : "-"}${fmtBaht(Math.abs(add))}` : "",
      "category_id" in (body ?? {}) ? "ย้ายหมวด" : "",
      "deleted" in (body ?? {}) ? (body?.deleted ? "ลบ" : "เลิกลบ") : "",
    ].filter(Boolean);
    return { area: "menu", summary: `${what.join(" · ")} ${n} เมนู` };
  }
  if (path === "/ingredients")
    return {
      area: "ingredients",
      summary: Array.isArray(body?.names)
        ? `${body.set_item ? "ตั้งวัตถุดิบของเมนู" : "เพิ่มวัตถุดิบ"}: ${body.names.join(", ")}`
        : `เพิ่มวัตถุดิบ "${after?.name ?? body?.name ?? ""}"`,
    };
  if (path.startsWith("/ingredients/")) {
    if (body?.deleted) return { area: "ingredients", summary: `ลบวัตถุดิบ "${before?.name ?? ""}"` };
    if (before && after && before.available !== after.available)
      return { area: "ingredients", summary: `${after.name}: ${after.available ? "หมด → มีของ" : "มีของ → หมด"}` };
    return { area: "ingredients", summary: `แก้วัตถุดิบ ${arrow(before?.name, after?.name)}` };
  }
  if (path === "/menu/items") return { area: "menu", summary: `เพิ่มเมนู "${after?.name ?? body?.name ?? ""}" ${after ? fmtBaht(after.price) : ""}`.trim() };
  if (path.endsWith("/image")) return { area: "photo", summary: `${after?.name ?? before?.name ?? "เมนู"}: รูปใหม่ 1:1` };
  if (path.startsWith("/menu/items/")) {
    const name = after?.name ?? before?.name ?? "เมนู";
    if (!before || !after) return { area: "menu", summary: `แก้เมนู ${name}` };
    if (!before.deleted_at && after.deleted_at) return { area: "menu", summary: `ลบเมนู "${name}"` };
    const parts: string[] = [];
    let area = "menu";
    if (before.name !== after.name) parts.push(`ชื่อ ${arrow(before.name, after.name)}`);
    if (before.price !== after.price) parts.push(`ราคา ${arrow(fmtBaht(before.price), fmtBaht(after.price))}`);
    if (before.description !== after.description) parts.push(`คำอธิบาย ${arrow(before.description, after.description)}`);
    if (before.available !== after.available) parts.push(after.available ? "เปิดขาย" : "ปิดขาย");
    if (before.options !== after.options) {
      if (!parts.length) area = "options";
      parts.push(`ตัวเลือก ${arrow(optionsText(before.options), optionsText(after.options))}`);
    }
    return { area, summary: `${name}: ${parts.join(" · ") || "บันทึก (ไม่มีอะไรเปลี่ยน)"}` };
  }
  return { area: "info", summary: `${method} ${path}` };
}
