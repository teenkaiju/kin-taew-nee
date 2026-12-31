/**
 * ร้านแนบสลิปโอนคืน · ลำดับเหมือน order-slip.ts: กันสลิปซ้ำ → ถามธนาคาร → บันทึก · ตัวรับคำขออยู่ใน routes/shop.ts
 */
import type { BankCheck } from "../../shared/slip-bank.ts";
import type { Env, Shop } from "../types.ts";
import { now } from "./auth.ts";
import { REFUND_MOVED, refreshRefund, type Refund } from "./refunds.ts";
import { askBankForShop } from "./slip-bank.ts";
import type { takeSlip } from "./slip-intake.ts";
import { claimSlipRef, findSlipOwner, refuseSlipRef, slipRefKeys } from "./slip-refs.ts";
import { deleteSlip, putSlip } from "./storage.ts";

type Refused = { status: 409 | 422; error: string; code?: string };

/** slip = ผลจาก takeSlip · อ่าน QR ไม่ออกแต่มีรูปก็ส่งได้ ลูกค้าเช็กเงินเอง */
export async function sendRefundSlip(env: Env, shopId: string, r: Refund, slip: Awaited<ReturnType<typeof takeSlip>>): Promise<Refused | { ok: true }> {
  const t = now();
  let check: { bank?: BankCheck } | null = null;
  let refKeys: Awaited<ReturnType<typeof slipRefKeys>> | null = null;
  if (!("error" in slip)) {
    const owner = `refund:${r.id}`;
    refKeys = await slipRefKeys(env, slip.qr.transRef, slip.hash);
    const used = await findSlipOwner(env, refKeys);
    if ((used && used !== owner) || !(await claimSlipRef(env, refKeys, owner, t))) return { status: 409, error: "สลิปนี้เคยใช้แล้ว ใช้สลิปที่โอนคืนลูกค้ารายนี้" };
    const to = await refreshRefund(env, r);
    const row = await env.DB.prepare("SELECT * FROM shops WHERE id = ?").bind(shopId).first<Shop>();
    const bank =
      row && slip.image !== "mismatch"
        ? await askBankForShop(env, row, slip.qr, {
            amount: r.amount,
            from: r.created_at,
            until: t,
            kind: "refund",
            to: { no: to.account_no ?? "", name: to.account_name ?? "" },
          })
        : null;
    // ยอดจากธนาคารแน่นอน: โอนคืนไม่ครบต้องโอนให้ครบก่อน
    if (bank?.amount != null && bank.amount < r.amount)
      return { status: 422, error: `สลิปนี้โอนจริง ${bank.amount / 100}฿ แต่ต้องคืน ${r.amount / 100}฿ แนบสลิปที่โอนครบ`, code: "refund_short" };
    if (bank) check = { bank };
  }
  const file = "error" in slip ? slip.file! : slip;
  const key = `refunds/${r.id}/${file.hash}.${file.ext}`;
  await putSlip(env, key, file.buf, file.type);
  const sent = await env.DB.prepare(
    "UPDATE refunds SET status = 'sent', slip_key = ?, slip_check = ?, updated_at = ? WHERE id = ? AND status = 'awaiting_transfer'"
  )
    .bind(key, check && JSON.stringify(check), t, r.id)
    .run();
  if (sent.meta.changes) return { ok: true };
  // ลบรูปที่เพิ่งเก็บ และถ้าเรื่องนี้ไม่มีสลิปเลย คืนสลิปให้ใช้ใหม่ได้
  const cur = await env.DB.prepare("SELECT slip_key FROM refunds WHERE id = ?").bind(r.id).first<{ slip_key: string | null }>();
  if (cur?.slip_key !== key) await deleteSlip(env, key);
  if (refKeys && !cur?.slip_key) await refuseSlipRef(env, refKeys, `refund:${r.id}`);
  return { status: 409, error: REFUND_MOVED };
}
