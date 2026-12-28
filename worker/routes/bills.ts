/**
 * บิลค่าบริการของร้าน เปิดจากลิงก์ในอีเมล ไม่ต้องล็อกอิน — mount ที่ /bills
 * ใครมีลิงก์ดูและจ่ายบิลนี้ได้อย่างเดียว: ไม่มีข้อมูลเจ้าของ ยอดขาย หรือบิลอื่น
 */
import { Hono, type Context } from "hono";
import { renderSVG } from "uqr";
import type { AppEnv } from "../types.ts";
import { now } from "../services/auth.ts";
import { notifyAdmins } from "../services/admin-alerts.ts";
import { payBill, type PlatformFee } from "../services/billing.ts";
import { rateLimit } from "../services/ratelimit.ts";
import { askBank, bankDecides } from "../services/slip-bank.ts";
import { recheckLater } from "../services/slip-recheck.ts";
import { seal } from "../lib/vault.ts";
import { claimSlipRef, findSlipOwner, slipRefKeys } from "../services/slip-refs.ts";
import { isImageBytes, maxSlipBytes, putSlip } from "../services/storage.ts";
import { getSettings } from "../services/tokens.ts";
import { PLATFORM_TIERS } from "../lib/platform-fee.ts";
import { promptPayPayload } from "../lib/promptpay.ts";
import { takeSlip } from "../services/slip-intake.ts";
import { amountMatches } from "../../shared/slip-amount.ts";
import { crossBad, crossCheck, printedDate } from "../../shared/slip-cross.ts";
import { slipCheck, slipDate, slipDateMatches } from "../../shared/slip.ts";
import { readSlipText } from "../../shared/slip-read.ts";

export const bills = new Hono<AppEnv>();

type Bill = PlatformFee & { shop_name: string };
const open = (b: Bill) => b.status === "unpaid" || b.status === "overdue";

async function billOf(c: Context<AppEnv>): Promise<Bill | null> {
  const token = c.req.param("token") ?? "";
  if (!/^[0-9a-f]{48}$/.test(token)) return null;
  return c.env.DB.prepare("SELECT f.*, s.name AS shop_name FROM platform_fees f JOIN shops s ON s.id = f.shop_id WHERE f.pay_token = ?")
    .bind(token)
    .first<Bill>();
}

bills.use("*", async (c, next) => {
  await next();
  c.header("Cache-Control", "private, no-store");
  c.header("Referrer-Policy", "no-referrer");
});

bills.get("/:token", async (c) => {
  const b = await billOf(c);
  if (!b) return c.json({ error: "ไม่พบบิลนี้" }, 404);
  const { topup_promptpay_id, topup_promptpay_name, issuer_name, issuer_address, issuer_tax_id } = await getSettings(c.env);
  return c.json({
    bill: {
      shop: b.shop_name,
      month: b.month,
      orders: b.completed_orders,
      fee: b.fee,
      status: b.status,
      due_at: b.due_at,
      paid_at: b.paid_at,
      slip_status: b.slip_status,
      note: b.slip_status === "rejected" ? b.admin_note : null,
      no: b.bill_no,
      receipt_no: b.status === "paid" ? b.receipt_no : null,
      created_at: b.created_at,
      tier: b.tier,
    },
    tiers: PLATFORM_TIERS.map((x) => ({ max: Number.isFinite(x.max) ? x.max : null, fee: x.fee })),
    issuer: { name: issuer_name, address: issuer_address, tax_id: issuer_tax_id },
    payable: Boolean(topup_promptpay_id),
    receiver_name: topup_promptpay_name,
  });
});

bills.get("/:token/qr.svg", async (c) => {
  const b = await billOf(c);
  const { topup_promptpay_id } = await getSettings(c.env);
  if (!b || !open(b) || !topup_promptpay_id) return c.text("not found", 404);
  return c.body(renderSVG(promptPayPayload(topup_promptpay_id, b.fee * 100), { ecc: "M", border: 2 }), 200, { "Content-Type": "image/svg+xml" });
});

bills.post("/:token/slip", rateLimit("bill-slip", 10, 600), async (c) => {
  const b = await billOf(c);
  if (!b) return c.json({ error: "ไม่พบบิลนี้" }, 404);
  if (!open(b)) return c.json({ error: "บิลนี้จ่ายแล้ว" }, 409);
  const slip = await takeSlip(c.env, await c.req.formData());
  if ("error" in slip) return c.json({ error: slip.error, ...(slip.code ? { code: slip.code } : {}) }, slip.status);
  const { qr } = slip;
  const t = now();
  // ต้องโอนหลังออกบิล (กันสลิปเก่า) · รู้ได้เฉพาะธนาคารที่ QR บอกวันที่
  const date = slipDate(qr, t);
  if (date && !slipDateMatches(date, b.created_at, t)) return c.json({ error: "สลิปนี้โอนก่อนออกบิล ใช้สลิปที่โอนจ่ายบิลนี้", code: "slip_too_old" }, 422);
  const owner = `bill:${b.id}`;
  const keys = await slipRefKeys(c.env, qr.transRef, slip.hash);
  const used = await findSlipOwner(c.env, keys);
  if (used && used !== owner) return c.json({ error: "สลิปนี้เคยใช้แล้ว" }, 409);
  if (!(await claimSlipRef(c.env, keys, owner, t))) return c.json({ error: "สลิปนี้เคยใช้แล้ว" }, 409);

  const { topup_promptpay_id, topup_promptpay_name } = await getSettings(c.env);
  const read = slip.text ? readSlipText(slip.text, { qr, payee: topup_promptpay_name, shopName: "" }) : null;
  const due = b.fee * 100;
  const amountOk = amountMatches(read?.amount ?? null, due);
  // บิลจ่ายได้หลายวัน จึงเทียบแค่วันที่บนรูปว่าอยู่หลังออกบิล ไม่เทียบเวลา
  const day = printedDate(read?.text.date ?? null);
  const transfer = { state: day && !slipDateMatches(day, b.created_at, t) ? ("far" as const) : ("unread" as const), at: null, ordered: b.created_at };
  const base = slipCheck(qr, { late: false, date });
  const cross = crossCheck(read?.text ?? { ref: null, to: null, date: null, time: null }, {
    qr,
    image: slip.image,
    payee: topup_promptpay_name,
    shopName: "",
    transfer,
  });
  const odd = crossBad(cross);
  // ผ่านเองเมื่อ QR ในรูปจริงผ่านครบ และยอดบนรูปตรงกับบิล (อ่านยอดไม่ได้ = แอดมินตรวจ) · แอดมินย้อนได้ 7 วันถ้าเงินไม่เข้า
  const own = base.verdict === "pass" && used === null && slip.image === "match" && amountOk && !odd;
  // ธนาคารยืนยันแล้วเชื่อธนาคาร · ถามไม่ได้ใช้เกณฑ์ของเราด้านบน
  const bank =
    slip.image === "mismatch"
      ? null
      : await askBank(c.env, qr, { amount: due, from: b.created_at, until: t, promptpay: topup_promptpay_id, name: topup_promptpay_name, kind: "bill" });
  const auto = bankDecides(bank, own) && used === null && slip.image !== "mismatch";
  const check = {
    ...base,
    ...(odd ? { verdict: "warn" as const } : {}),
    cross,
    ...(transfer.state === "far" ? { transfer } : {}),
    image_qr: slip.image,
    ...(bank ? { bank } : {}),
    amount_read: read?.amount ?? null,
    amount_expected: due,
    amount_match: read?.amount == null ? null : amountOk,
    ...(used === null ? {} : { reused: true }),
    ...(auto ? { auto_passed: true } : {}),
  };
  const key = `slips/bills/${b.id}/${keys.img.replace(/^h:/, "").slice(0, 24)}.${slip.ext}`;
  await putSlip(c.env, key, slip.buf, slip.type);
  const saved = await c.env.DB.prepare(
    "UPDATE platform_fees SET slip_status = 'pending', slip_key = ?, slip_trans_ref = ?, slip_at = ?, check_result = ?, admin_note = NULL WHERE id = ? AND status IN ('unpaid', 'overdue')"
  )
    .bind(key, await seal(c.env, qr.transRef), t, JSON.stringify(check), b.id)
    .run();
  if (!saved.meta.changes) return c.json({ error: "บิลนี้จ่ายแล้ว" }, 409);
  if (auto && (await payBill(c.env, b.id))) return c.json({ ok: true, paid: true });
  c.executionCtx.waitUntil(recheckLater(c.env, bank, auto, { kind: "bill", id: b.id, key }));
  if (b.slip_status !== "pending")
    c.executionCtx.waitUntil(
      notifyAdmins(
        c.env,
        "topup",
        (shop) => ({
          title: ["สลิปค่าบริการรอตรวจ", "Service fee slip to review"],
          body: [`${shop} · ${b.fee} บาท`, `${shop} · ${b.fee} baht`],
          url: "/admin/billing",
        }),
        { shopId: b.shop_id }
      )
    );
  return c.json({ ok: true, paid: false });
});
