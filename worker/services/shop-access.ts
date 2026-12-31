/**
 * ร้านของผู้ขอ: ตัวเดียวที่ทุก route ของร้านใช้ (เดิมเขียนเช็กซ้ำในทุก route)
 * ใส่ก่อน handler: withShop → c.var.shop · withOrder → c.var.shop + c.var.order (ออเดอร์ของร้านนี้เท่านั้น) · withApproved = เจ้าของร้านที่อนุมัติแล้ว
 * บทบาทพนักงานและโหมดช่วยแก้ถูกตรวจไปก่อนแล้วใน staffGuard และ helpGuard
 */
import type { Context } from "hono";
import { createMiddleware } from "hono/factory";
import type { AppEnv, Order, Shop } from "../types.ts";
import { helpShop } from "./help.ts";
import { refreshExpiry } from "./orders.ts";
import { takeShopRow } from "./shop-context.ts";
import { ownShopOf } from "./shops.ts";
import { hideShopMoney, isStaffOnly, staffShop } from "./staff.ts";

/** ร้านของเจ้าของ ร้านที่เป็นพนักงาน (ตัดข้อมูลเงินออก) หรือร้านที่แอดมินกำลังช่วยแก้ */
export async function myShop(c: Context<AppEnv>): Promise<Shop | null> {
  if (c.var.help) return helpShop(c.env, c.var.help);
  if (!isStaffOnly(c)) return ownShopOf(c);
  const row = takeShopRow(c, "staff");
  return row ? hideShopMoney(row) : staffShop(c.env, c.var.staff!.shopId);
}

export const withShop = createMiddleware<AppEnv>(async (c, next) => {
  const s = await myShop(c);
  if (!s) return c.json({ error: "ยังไม่มีร้าน" }, 404);
  c.set("shop", s);
  await next();
});

export const withOrder = createMiddleware<AppEnv>(async (c, next) => {
  const s = await myShop(c);
  const o = s && (await c.env.DB.prepare("SELECT * FROM orders WHERE id = ? AND shop_id = ?").bind(c.req.param("id")!, s.id).first<Order>());
  if (!o) return c.json({ error: "ไม่พบออเดอร์" }, 404);
  c.set("shop", s);
  c.set("order", await refreshExpiry(c.env, o));
  await next();
});

/** เงินและ Token ของร้าน: เจ้าของเท่านั้น และร้านต้องอนุมัติแล้ว */
export async function approvedShop(c: Context<AppEnv>): Promise<Shop | null> {
  const s = await ownShopOf(c);
  return s && s.status === "approved" ? s : null;
}

export const withApproved = createMiddleware<AppEnv>(async (c, next) => {
  const s = await approvedShop(c);
  if (!s) return c.json({ error: "ร้านต้องได้รับอนุมัติก่อน" }, 403);
  c.set("shop", s);
  await next();
});
