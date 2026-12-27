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
import { findSlipOwner, saveSlipRef, slipRefKeys } from "../services/slip-refs.ts";
import { isImageBytes, maxSlipBytes, putSlip } from "../services/storage.ts";
import { getSettings } from "../services/tokens.ts";
import { PLATFORM_TIERS } from "../lib/platform-fee.ts";
import { promptPayPayload } from "../lib/promptpay.ts";
import { parseSlipQr, sha256Hex } from "../lib/slip-qr.ts";
import { slipCheck, slipDate, slipDateMatches } from "../../shared/slip.ts";
import { readSlipText, SLIP_TEXT_MAX, SLIP_TEXT_MIN } from "../../shared/slip-read.ts";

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
  const form = await c.req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return c.json({ error: "กรุณาเลือกรูปสลิป" }, 400);
  if (file.size > maxSlipBytes(c.env)) return c.json({ error: "รูปใหญ่เกินไป" }, 400);
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return c.json({ error: "รองรับเฉพาะรูป JPG, PNG, WEBP" }, 400);
  const buf = await file.arrayBuffer();
  if (!isImageBytes(buf, file.type)) return c.json({ error: "ไฟล์นี้ไม่ใช่รูป JPG, PNG, WEBP" }, 400);
  const qr = parseSlipQr(String(form.get("qr") ?? ""));
  if (!qr) return c.json({ error: "อ่าน QR บนสลิปไม่ได้ ใช้รูปสลิปเต็มที่บันทึกจากแอปธนาคาร (ไม่ครอป ไม่ถ่ายจากจอ) แล้วลองใหม่", code: "slip_qr_unreadable" }, 422);
  const t = now();
  // ต้องโอนหลังออกบิล (กันสลิปเก่า) · รู้ได้เฉพาะธนาคารที่ QR บอกวันที่
  const date = slipDate(qr, t);
  if (date && !slipDateMatches(date, b.created_at, t)) return c.json({ error: "สลิปนี้โอนก่อนออกบิล ใช้สลิปที่โอนจ่ายบิลนี้", code: "slip_too_old" }, 422);
  const owner = `bill:${b.id}`;
  const keys = await slipRefKeys(c.env, qr.transRef, await sha256Hex(buf));
  const used = await findSlipOwner(c.env, keys);
  if (used && used !== owner) return c.json({ error: "สลิปนี้เคยใช้แล้ว" }, 409);

  const base = slipCheck(qr, { late: false, date });
  const { topup_promptpay_name } = await getSettings(c.env);
  const words = String(form.get("text") ?? "").slice(0, SLIP_TEXT_MAX);
  const amount = words.trim().length >= SLIP_TEXT_MIN ? readSlipText(words, { qr, payee: topup_promptpay_name, shopName: "" }).amount : null;
  // ผ่านเองเมื่อ QR ผ่านครบ และยอดที่อ่านได้จากรูปไม่ขัดกับบิล · แอดมินย้อนได้ 7 วันถ้าเงินไม่เข้า
  const auto = base.verdict === "pass" && used === null && (amount === null || amount === b.fee * 100);
  const check = { ...base, amount_read: amount, ...(auto ? { auto_passed: true } : {}) };
  const key = `slips/bills/${b.id}/${keys.img.replace(/^h:/, "").slice(0, 24)}.${file.type.split("/")[1]}`;
  await putSlip(c.env, key, buf, file.type);
  const saved = await c.env.DB.prepare(
    "UPDATE platform_fees SET slip_status = 'pending', slip_key = ?, slip_at = ?, check_result = ?, admin_note = NULL WHERE id = ? AND status IN ('unpaid', 'overdue')"
  )
    .bind(key, t, JSON.stringify(check), b.id)
    .run();
  if (!saved.meta.changes) return c.json({ error: "บิลนี้จ่ายแล้ว" }, 409);
  await saveSlipRef(c.env, keys, owner, t).run();
  if (auto && (await payBill(c.env, b.id))) return c.json({ ok: true, paid: true });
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
