/**
 * โอนขาด: ลูกค้าจ่ายเฉพาะส่วนที่ขาด (ธนาคารยืนยันก้อนแรกแล้วเท่านั้น) · ลำดับเหมือน order-slip.ts
 */
import { restPaid, type BankedCheck, type SlipRest } from "../../shared/slip-bank.ts";
import { seal } from "../lib/vault.ts";
import type { Env, Order, Shop } from "../types.ts";
import { now } from "./auth.ts";
import { ORDER_MOVED } from "./orders.ts";
import { askBankForShop } from "./slip-bank.ts";
import type { SlipIn } from "./slip-intake.ts";
import { recheckLater } from "./slip-recheck.ts";
import { claimSlipRef, findSlipOwner, slipRefKeys } from "./slip-refs.ts";
import { putSlip } from "./storage.ts";

/** ยอดที่ยังขาดของออเดอร์ที่รอร้านตรวจ · null = ไม่มียอดที่ต้องจ่ายเพิ่ม */
export function restOwed(o: Order) {
  if (o.status !== "slip_review") return null;
  const check = JSON.parse(o.slip_check ?? "{}") as BankedCheck & { rest?: SlipRest; reused?: boolean };
  return check.rest && check.rest.state !== "ok" ? { check, rest: check.rest } : null;
}

type Job = { order: Order; shop: Shop; slip: SlipIn; /** ถูกตั้งธง = ไม่ผ่านอัตโนมัติ */ payer: { verify_mode?: number | boolean | null } };

/** error = ตอบ 409 · paid = ธนาคารยืนยันว่าครบแล้ว · later = ถามธนาคารซ้ำทีหลัง */
export async function attachRestSlip(env: Env, { order, shop, slip, payer }: Job): Promise<{ error: string } | { paid: boolean; later: Promise<unknown> }> {
  const owed = restOwed(order);
  if (!owed) return { error: "ออเดอร์นี้ไม่มียอดที่ต้องจ่ายเพิ่ม" };
  const { check, rest } = owed;
  const owner = `rest:${order.id}`;
  const refKeys = await slipRefKeys(env, slip.qr.transRef, slip.hash);
  const used = await findSlipOwner(env, refKeys);
  if (used && used !== owner) return { error: used === order.id ? "สลิปนี้ส่งไปแล้ว ใช้สลิปของการโอนส่วนที่ขาด" : "สลิปนี้ถูกใช้แล้ว" };
  const t = now();
  if (!(await claimSlipRef(env, refKeys, owner, t))) return { error: "สลิปนี้ถูกใช้แล้ว" };
  const key = `slips/${order.id}/rest-${refKeys.img.replace(/^h:/, "").slice(0, 24)}.${slip.ext}`;
  await putSlip(env, key, slip.buf, slip.type);
  const bank =
    slip.image === "mismatch" ? null : await askBankForShop(env, shop, slip.qr, { amount: rest.due, from: order.created_at, until: t, kind: "rest" });
  const ok = bank?.state === "ok" && slip.image !== "mismatch";
  const auto = ok && !check.reused && !payer.verify_mode;
  const next = ok
    ? { ...restPaid(check, rest, bank.at), ...(auto ? { auto_passed: true } : {}) }
    : { ...check, rest: { paid: rest.paid, due: rest.due, sent: true, ...(slip.image === "mismatch" ? { state: "bad" } : bank ? { state: bank.state } : {}) } };
  const saved = await env.DB.prepare(
    `UPDATE orders SET rest_slip_key = ?, rest_trans_ref = ?, rest_bank = ?, slip_check = ?, updated_at = ? WHERE id = ? AND status = 'slip_review' AND slip_check = ?`
  )
    .bind(key, await seal(env, slip.qr.transRef), slip.qr.bankCode, JSON.stringify(next), t, order.id, order.slip_check)
    .run();
  if (!saved.meta.changes) return { error: ORDER_MOVED };
  return { paid: ok, later: recheckLater(env, bank, ok, { kind: "rest", id: order.id, key }) };
}
