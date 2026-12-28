/** ตรวจสลิปกับธนาคารซ้ำเอง เมื่อธนาคารยังไม่พบรายการหรือบริการล่มชั่วคราว
 *
 * ตั้งเวลาใน Durable Object SlipReader (1, 3, 10 นาทีหลังแนบ) · งานเก็บแค่รหัสรายการ ไม่เก็บเลขอ้างอิง
 * ร้านกด "ตรวจอีกครั้ง" ใช้ฟังก์ชันเดียวกัน
 */
import type { Env, Order, Shop } from "../types.ts";
import type { SlipQr } from "../lib/slip-qr.ts";
import { unseal } from "../lib/vault.ts";
import { restPaid, withBank, type BankCheck, type SlipRest } from "../../shared/slip-bank.ts";
import { approveTopup, payBill } from "./billing.ts";
import { now } from "./auth.ts";
import { askBank, askBankForShop } from "./slip-bank.ts";
import { notifyShopTeam } from "./staff.ts";
import { getSettings } from "./tokens.ts";

export type RecheckJob = { kind: "order" | "rest" | "topup" | "bill"; id: string; key: string };
/** วินาทีหลังแนบสลิป */
export const RECHECK_AT = [60, 180, 600];

const retry = (b: BankCheck | null) => b?.state === "not_found" || b?.state === "off";

/** ตั้งให้ตรวจซ้ำถ้าควร · ไม่มี Durable Object = ไม่ตั้ง (ร้านยังกดตรวจเองได้) */
export async function recheckLater(env: Env, bank: BankCheck | null, passed: boolean, job: RecheckJob) {
  if (passed || !retry(bank) || !env.SLIP_QR) return;
  try {
    await env.SLIP_QR.get(env.SLIP_QR.idFromName(`recheck:${job.kind}:${job.id}`)).later(job);
  } catch (e) {
    console.error("slip recheck", e);
  }
}

const parse = (s: string | null | undefined) => {
  try {
    return s ? JSON.parse(s) : null;
  } catch {
    return null;
  }
};
const qrOf = async (env: Env, bank: string | null | undefined, sealed: string | null | undefined): Promise<SlipQr | null> => {
  const transRef = await unseal(env, sealed ?? null);
  return bank && transRef ? { bankCode: bank, transRef } : null;
};

/** again = ธนาคารยังไม่พบหรือยังล่ม ลองใหม่ได้ · done = จบ (ได้คำตอบแล้ว หรือไม่ต้องตรวจแล้ว) */
export async function recheck(env: Env, job: RecheckJob): Promise<"again" | "done"> {
  if (job.kind === "topup") return recheckTopup(env, job);
  if (job.kind === "bill") return recheckBill(env, job);
  const o = await env.DB.prepare("SELECT * FROM orders WHERE id = ?").bind(job.id).first<Order>();
  if (!o || o.status !== "slip_review") return "done";
  if ((job.kind === "rest" ? o.rest_slip_key : o.slip_key) !== job.key) return "done";
  return (await recheckOrder(env, o, job.kind)).state;
}

/** ตรวจสลิปออเดอร์อีกครั้ง · asked = ได้ถามธนาคารจริง */
export async function recheckOrder(env: Env, o: Order, kind: "order" | "rest"): Promise<{ state: "again" | "done"; asked: boolean }> {
  const shop = await env.DB.prepare("SELECT * FROM shops WHERE id = ?").bind(o.shop_id).first<Shop>();
  const check = parse(o.slip_check);
  if (!shop || !check?.cross || !check.transfer || check.image_qr === "mismatch") return { state: "done", asked: false };
  const rest: SlipRest | undefined = check.rest;
  if (kind === "rest" && !rest) return { state: "done", asked: false };
  const qr =
    kind === "rest" ? await qrOf(env, o.rest_bank, o.rest_trans_ref) : await qrOf(env, (o as { slip_bank?: string | null }).slip_bank, o.slip_trans_ref);
  if (!qr) return { state: "done", asked: false };
  const until = kind === "rest" ? now() : (o.slip_uploaded_at ?? now());
  const bank = await askBankForShop(env, shop, qr, { amount: kind === "rest" ? rest!.due : o.total, from: o.created_at, until, kind });
  if (!bank) return { state: "done", asked: false };
  if (retry(bank)) return { state: "again", asked: true };
  const ok = bank.state === "ok";
  let next = kind === "rest" ? (ok ? restPaid(check, rest!, bank.at) : { ...check, rest: { ...rest, state: bank.state } }) : withBank(check, bank);
  if (ok && check.image_qr !== "mismatch" && !check.reused) {
    const u = await env.DB.prepare("SELECT verify_mode FROM users WHERE id = ?").bind(o.customer_id).first<{ verify_mode: number }>();
    if (!u?.verify_mode) next = { ...next, auto_passed: true };
  }
  const t = now();
  const saved = await env.DB.prepare(
    `UPDATE orders SET slip_check = ?, updated_at = ? WHERE id = ? AND status = 'slip_review' AND ${kind === "rest" ? "rest_slip_key" : "slip_key"} = ? AND slip_check = ?`
  )
    .bind(JSON.stringify(next), t, o.id, kind === "rest" ? o.rest_slip_key : o.slip_key, o.slip_check)
    .run();
  if (saved.meta.changes) {
    const baht = [(o.total / 100).toLocaleString("th-TH"), (o.total / 100).toLocaleString("en-US")];
    await notifyShopTeam(env, shop, {
      kind: "order",
      title: ok ? [`ธนาคารยืนยันสลิป #${o.code}`, `Bank confirmed #${o.code}`] : [`สลิป #${o.code} ไม่ตรง`, `Slip #${o.code} doesn't match`],
      body: ok
        ? [`${baht[0]}฿ กดรับออเดอร์ได้เลย`, `${baht[1]}฿ · accept the order`]
        : ["ธนาคารพบรายการโอนแล้ว แต่ข้อมูลไม่ตรง เปิดดูก่อนรับ", "The bank found the transfer but the details don't match. Check before accepting"],
      url: "/shop",
    });
  }
  return { state: "done", asked: true };
}

const paid = (s: { topup_promptpay_id: string; topup_promptpay_name: string }) => ({ promptpay: s.topup_promptpay_id, name: s.topup_promptpay_name });

async function recheckTopup(env: Env, job: RecheckJob): Promise<"again" | "done"> {
  const t = await env.DB.prepare("SELECT * FROM token_topups WHERE id = ? AND status = 'pending' AND slip_key = ?").bind(job.id, job.key).first<{
    id: string;
    created_at: number;
    slip_uploaded_at: number;
    slip_trans_ref: string | null;
    check_result: string | null;
    amount: number;
    pay: number | null;
  }>();
  const check = parse(t?.check_result);
  const qr = t && (await qrOf(env, check?.bank_code, t.slip_trans_ref));
  if (!t || !qr) return "done";
  const bank = await askBank(env, qr, {
    amount: (t.pay ?? t.amount) * 100,
    from: t.created_at,
    until: t.slip_uploaded_at,
    ...paid(await getSettings(env)),
    kind: "topup",
  });
  if (retry(bank)) return "again";
  const ok = bank?.state === "ok" && check.image_qr !== "mismatch" && !check.promo_over;
  await env.DB.prepare("UPDATE token_topups SET check_result = ? WHERE id = ? AND status = 'pending' AND slip_key = ?")
    .bind(JSON.stringify({ ...check, bank, ...(ok ? { auto_passed: true } : {}) }), t.id, job.key)
    .run();
  if (ok) await approveTopup(env, t.id, "เติม Token (สลิปผ่านอัตโนมัติ)");
  return "done";
}

async function recheckBill(env: Env, job: RecheckJob): Promise<"again" | "done"> {
  const b = await env.DB.prepare("SELECT * FROM platform_fees WHERE id = ? AND slip_status = 'pending' AND slip_key = ?")
    .bind(job.id, job.key)
    .first<{ id: string; fee: number; created_at: number; slip_at: number; slip_trans_ref: string | null; check_result: string | null }>();
  const check = parse(b?.check_result);
  const qr = b && (await qrOf(env, check?.bank_code, b.slip_trans_ref));
  if (!b || !qr) return "done";
  const bank = await askBank(env, qr, { amount: b.fee * 100, from: b.created_at, until: b.slip_at, ...paid(await getSettings(env)), kind: "bill" });
  if (retry(bank)) return "again";
  const ok = bank?.state === "ok" && check.image_qr !== "mismatch" && !check.reused;
  await env.DB.prepare("UPDATE platform_fees SET check_result = ? WHERE id = ? AND slip_status = 'pending' AND slip_key = ?")
    .bind(JSON.stringify({ ...check, bank, ...(ok ? { auto_passed: true } : {}) }), b.id, job.key)
    .run();
  if (ok) await payBill(env, b.id);
  return "done";
}
