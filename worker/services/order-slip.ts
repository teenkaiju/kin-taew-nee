/**
 * ลูกค้าแนบสลิปของออเดอร์ · ลำดับ: กันสลิปซ้ำ → ตรวจ → บันทึกเข้าคิว → แจ้งร้านและลูกค้า
 * ตัวรับคำขออยู่ใน routes/customer.ts · ข้อความแจ้งร้านอยู่ใน lib/order-slip-note.ts
 */
import { payeeNames } from "./pay-ways.ts";
import { amountMatches } from "../../shared/slip-amount.ts";
import { withBank } from "../../shared/slip-bank.ts";
import { crossBad, crossCheck, transferTime } from "../../shared/slip-cross.ts";
import { readSlipText } from "../../shared/slip-read.ts";
import { bkkDate, slipCheck, slipDate, slipDateMatches } from "../../shared/slip.ts";
import { bkkDay } from "../lib/bkk-time.ts";
import { orderSlipNote } from "../lib/order-slip-note.ts";
import { seal } from "../lib/vault.ts";
import type { Env, Order, Shop } from "../types.ts";
import { now } from "./auth.ts";
import { notify, slipPassedNote } from "./notify.ts";
import { ORDER_MOVED, statusIn } from "./orders.ts";
import { bumpQueue, QUEUE_LAST } from "./queue.ts";
import { askBankForShop, bankDecides } from "./slip-bank.ts";
import type { SlipIn } from "./slip-intake.ts";
import { addStrike, strikeOf } from "./slip-memory.ts";
import { readSlip } from "./slip-ocr.ts";
import { recheckLater } from "./slip-recheck.ts";
import { claimSlipRef, findSlipOwner, refuseSlipRef, slipRefKeys, wasRefused } from "./slip-refs.ts";
import { notifyShopTeam } from "./staff.ts";
import { deleteSlip, putSlip } from "./storage.ts";

/** เผื่อเวลาจ่ายหลัง QR หมดอายุ (ใช้ตอนเทียบวันที่โอนบนสลิป) */
const SLIP_PAY_GRACE = 2 * 3600;
/** แนบสลิปได้เฉพาะตอนรอจ่ายหรือรอสลิป */
export const CAN_ATTACH_SLIP: Order["status"][] = ["pending_payment", "awaiting_slip"];

type Job = {
  order: Order;
  shop: Shop;
  slip: SlipIn;
  /** ลูกค้าที่แนบ: เดโม = ไม่ถามธนาคาร · ถูกตั้งธง = ไม่ผ่านอัตโนมัติ */
  payer: { is_demo?: number | boolean | null; verify_mode?: number | boolean | null };
};
type SlipKeys = Awaited<ReturnType<typeof slipRefKeys>>;
type Refused = { status: 409 | 422; error: string; code?: string; [k: string]: unknown };

/** วันที่โอน (เฉพาะธนาคารที่ QR บอกวันที่ได้) ต้องตรงกับวันที่สั่ง — กันสลิปเก่า */
function checkDate({ order, slip }: Job): { date: string | null } | Refused {
  const date = slipDate(slip.qr, order.created_at);
  if (!date || slipDateMatches(date, order.created_at, order.qr_expires_at + SLIP_PAY_GRACE)) return { date };
  return {
    status: 422,
    error: "วันที่โอนบนสลิปไม่ตรงกับวันที่สั่งซื้อ ใช้สลิปของการโอนครั้งนี้",
    code: "slip_date_mismatch",
    slip_date: date,
    expected_date: bkkDate(order.created_at),
  };
}

/** กันสลิปซ้ำ: เลขอ้างอิงจาก QR หรือรูปเดิมเป๊ะ · reused = แนบใบเดิมของออเดอร์นี้ · insisted = เคยถูกตีกลับแล้วยืนยันส่งอีก */
async function claimSlip(env: Env, { order, slip }: Job, t: number) {
  const used: Refused = { status: 409, error: "สลิปนี้ถูกใช้กับออเดอร์อื่นแล้ว" };
  const keys = await slipRefKeys(env, slip.qr.transRef, slip.hash);
  const owner = await findSlipOwner(env, keys);
  if (owner && owner !== order.id) return used;
  const insisted = await wasRefused(env, keys, order.id);
  if (!(await claimSlipRef(env, keys, order.id, t))) return used;
  return { keys, reused: owner !== null, insisted };
}

/** เทียบทุกอย่างที่อ่านได้จากสลิป แล้วถามธนาคารถ้าร้านเปิดไว้ · printedOk = ยอดบนรูป (ไม่ใช่ยอดที่ธนาคารตอบ) ตรงกับออเดอร์ */
async function judge(env: Env, { order, shop, slip, payer }: Job, date: string | null, reused: boolean, t: number) {
  const late = t > order.qr_expires_at;
  const names = { payee: payeeNames(shop), shopName: shop.name };
  // ยอดเงินบนรูปสลิป (QR ไม่มียอด จึงอ่านจากรูป) · อ่านไม่ได้ = null
  // เครื่องลูกค้าอ่านตัวหนังสือมาให้แล้ว (OCR) ก็ไม่ต้องใช้ AI · แอปที่ยังไม่ส่ง text มา = อ่านด้วย Workers AI เหมือนเดิม
  const { amount, text } = slip.text ? readSlipText(slip.text, { qr: slip.qr, ...names }) : await readSlip(env, slip.buf, slip.type);
  const amountOk = amountMatches(amount, order.total);
  // เทียบตัวหนังสือบนรูปกับ QR ชื่อบัญชีร้าน และเวลาที่สั่ง: ไม่ตรง = ให้ร้านตรวจเพิ่ม ไม่ปฏิเสธเอง
  // เวลาโอนต้องใกล้กับเวลาที่สั่ง (จับสลิปเก่า) · โอนหรือแนบช้ากว่าอายุ QR แต่เวลายังใกล้ = ไม่เตือน (เจ้าของสั่ง 26 ธ.ค. 2569)
  const transfer = transferTime(text, { orderedAt: order.created_at, sentAt: t });
  const base = slipCheck(slip.qr, { late: late && transfer.state !== "ok", date });
  const cross = crossCheck(text, { qr: slip.qr, image: slip.image, ...names, transfer });
  const odd = crossBad(cross);
  // ผ่านครบ (เซิร์ฟเวอร์อ่าน QR ในรูปเองได้ ธนาคารที่รู้จัก วันที่โอนตรง ไม่ซ้ำ ไม่ช้า ยอดตรง ข้อมูลในรูปไม่ขัดกับ QR) และลูกค้าไม่ได้ถูกตั้งธง → ติดป้าย "สลิปผ่านอัตโนมัติ"
  // ร้านยังต้องกด "รับออเดอร์" เองถึงจะเริ่มทำ (เจ้าของตัดสิน 11 ธ.ค.) · ยอดไม่ตรง/อ่านไม่ได้ = ร้านตรวจเอง (12 ธ.ค.)
  const own = base.verdict === "pass" && slip.image === "match" && amountOk && !odd && transfer.state === "ok";
  // ร้านเปิดตรวจกับธนาคารไว้: เชื่อธนาคารก่อน · ถามไม่ได้หรือครบจำนวนของเดือน = ใช้ผลด้านบน (เจ้าของสั่ง 28 ธ.ค. 2569)
  // ด่านของเราไม่ผ่านแน่นอนแล้ว (QR ในรูปไม่ใช่ใบที่ส่ง) ไม่ส่งไปถาม ประหยัดเครดิต (เจ้าของสั่ง 28 ธ.ค. 2569)
  const skipBank = payer.is_demo || slip.image === "mismatch";
  const bank = skipBank ? null : await askBankForShop(env, shop, slip.qr, { amount: order.total, from: order.created_at, until: t, kind: "order" });
  const auto = bankDecides(bank, own) && slip.image !== "mismatch" && !reused && !payer.verify_mode;
  const read = {
    ...base,
    // แอปรุ่นเก่าไม่รู้จัก cross และ transfer: ตั้งเป็น warn ให้ต้องเปิดดูสลิปก่อนรับ
    ...(odd || transfer.state !== "ok" ? { verdict: "warn" as const } : {}),
    cross,
    transfer,
    image_qr: slip.image,
    amount_read: amount,
    amount_expected: order.total,
    amount_match: amount == null ? null : amountOk,
    uploaded_after_qr_expiry: late,
    minutes_since_order: Math.round((t - order.created_at) / 60),
    needs_shop_confirm: true,
    ...(reused ? { reused: true } : {}),
    ...(auto ? { auto_passed: true } : {}),
  };
  return { bank, auto, printedOk: amount === order.total, check: withBank(read, bank) };
}
type Verdict = Awaited<ReturnType<typeof judge>>;

/** แนบสลิป = เข้าคิว: ได้เลขคิวต่อจากคิวล่าสุดของร้านวันนี้ (แนบซ้ำใช้เลขเดิม) · false = ออเดอร์เปลี่ยนสถานะไปแล้วระหว่างตรวจสลิป ไม่บันทึกอะไรเลย */
async function saveSlip(env: Env, { order, slip }: Job, key: string, check: Verdict["check"], t: number) {
  const res = await env.DB.batch([
    ...(order.queue_no == null ? [bumpQueue(env, order.shop_id, t, { order: order.id, in: CAN_ATTACH_SLIP })] : []),
    env.DB.prepare(
      `UPDATE orders SET status = 'slip_review', paid_at = NULL, slip_key = ?, slip_trans_ref = ?, slip_bank = ?, slip_uploaded_at = ?,
       rest_slip_key = NULL, rest_trans_ref = NULL, rest_bank = NULL, slip_check = ?, updated_at = ?, queue_no = COALESCE(queue_no, ${QUEUE_LAST})
       WHERE id = ? AND ${statusIn(CAN_ATTACH_SLIP)}`
    ).bind(key, await seal(env, slip.qr.transRef), slip.qr.bankCode, t, JSON.stringify(check), t, order.shop_id, bkkDay(t), order.id),
  ]);
  return res.at(-1)!.meta.changes > 0;
}

/** บันทึกไม่ได้เพราะออเดอร์เปลี่ยนไปแล้ว: ลบรูปที่เพิ่งเก็บ และถ้าออเดอร์ไม่มีสลิปเลย (ลูกค้ายกเลิกไปก่อน) คืนสลิปให้ใช้กับออเดอร์อื่นได้ */
async function undoSlip(env: Env, { order }: Job, key: string, keys: SlipKeys) {
  const cur = await env.DB.prepare("SELECT slip_key FROM orders WHERE id = ?").bind(order.id).first<{ slip_key: string | null }>();
  if (cur?.slip_key !== key) await deleteSlip(env, key);
  if (!cur?.slip_key) await refuseSlipRef(env, keys, order.id);
}

/** งานหลังตอบลูกค้าแล้ว: ถามธนาคารซ้ำ จำสลิปผิดปกติ แจ้งร้าน และแจ้งลูกค้าเมื่อผ่าน */
function afterSlip(env: Env, { order, shop, slip }: Job, key: string, { bank, auto, printedOk, check }: Verdict): Promise<unknown>[] {
  const jobs: Promise<unknown>[] = [recheckLater(env, bank, auto, { kind: "order", id: order.id, key })];
  const strike = strikeOf(bank, {
    image: slip.image,
    printed: printedOk,
    shopGood: Boolean(shop.slip_bank_good),
    orderedAt: order.created_at,
  });
  if (strike) jobs.push(addStrike(env, { order: order.id, code: order.code, customer: order.customer_id, shop: order.shop_id, kind: strike }));
  jobs.push(notifyShopTeam(env, shop, orderSlipNote(order, { ...check, auto, bank: bank?.state })));
  // เก็บในกล่องแจ้งเตือนอย่างเดียว ไม่เด้ง Push: ลูกค้าเพิ่งแนบสลิปและเห็นผลบนจออยู่แล้ว · แนบซ้ำหลังผ่านแล้วไม่แจ้งอีก
  if (auto && !order.slip_check?.includes('"auto_passed":true'))
    jobs.push(notify(env, order.customer_id, slipPassedNote(shop.name, order.code, order.id, order.total), { push: false }));
  return jobs;
}

export async function attachOrderSlip(env: Env, job: Job): Promise<Refused | { check: Partial<Verdict["check"]>; later: Promise<unknown>[] }> {
  const { order, slip } = job;
  const day = checkDate(job);
  if ("error" in day) return day;
  const t = now();
  const claim = await claimSlip(env, job, t);
  if ("error" in claim) return claim;

  const verdict = await judge(env, job, day.date, claim.reused, t);
  const { bank } = verdict;
  // ธนาคารยืนยันว่าเงินเข้าบัญชีอื่นหรือเป็นสลิปเก่า หรือ QR ในรูปไม่ใช่ใบที่ส่ง: ให้แนบใหม่ทันที (เจ้าของสั่ง 28 ธ.ค. 2569)
  // แนบใบเดิมซ้ำ = ยืนยันว่าโอนแล้ว ส่งให้ร้านตรวจ · โอนขาดไม่ตีกลับ เพราะเงินเข้าร้านแล้ว
  const wrong = slip.image === "mismatch" || bank?.payee === "mismatch" || bank?.time === "mismatch";
  if (wrong && !claim.insisted && !claim.reused) {
    await refuseSlipRef(env, claim.keys, order.id);
    return {
      status: 422,
      error: "สลิปนี้ใช้กับออเดอร์นี้ไม่ได้ แนบสลิปที่โอนให้ร้านนี้ ถ้ามั่นใจว่าใช่ แนบใบเดิมอีกครั้ง ร้านจะตรวจให้",
      code: "slip_refused",
    };
  }

  const key = `slips/${order.id}/${claim.keys.img.replace(/^h:/, "").slice(0, 24)}.${slip.ext}`;
  await putSlip(env, key, slip.buf, slip.type);
  if (!(await saveSlip(env, job, key, verdict.check, t))) {
    await undoSlip(env, job, key, claim.keys);
    return { status: 409, error: ORDER_MOVED };
  }
  // ไม่บอกลูกค้าว่าข้อไหนไม่ตรง (คนแต่งสลิปจะรู้ว่าต้องแก้อะไร)
  const { cross: _cross, transfer: _transfer, image_qr: _image, bank: _bank, rest: _rest, ...shown } = verdict.check;
  return { check: shown, later: afterSlip(env, job, key, verdict) };
}
