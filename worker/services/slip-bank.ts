/** ถามธนาคารว่าสลิปใบนี้โอนจริงไหม ผ่าน SlipXPay (secret `SLIPXPAY_API_KEY`)
 *
 * ส่งเฉพาะข้อความ QR ไม่ส่งรูป · ไม่เก็บและไม่ลง log ชื่อหรือบัญชีผู้โอน
 * บริการล่ม เครดิตหมด หรือกุญแจเสีย คืน off แล้วผู้เรียกใช้ระบบตรวจของเราต่อ (เจ้าของสั่ง 28 ธ.ค. 2569)
 */
import type { Env, Shop } from "../types.ts";
import { bkkMonth } from "../lib/bkk-time.ts";
import { unseal } from "../lib/vault.ts";
import { crc16, tlv } from "../lib/emv.ts";
import type { SlipQr } from "../lib/slip-qr.ts";
import { checkBankSlip, type BankCheck, type BankSlip } from "../../shared/slip-bank.ts";
import { bkkDate } from "../../shared/slip.ts";
import { notifyAdmins } from "./admin-alerts.ts";
import { now } from "./auth.ts";
import { getSettings } from "./tokens.ts";

const URL = "https://api.slipxpay.com/api/v1/slips/verify";
const WAIT_MS = 8000;
const ALERT_KEY = "slip_bank_alert_day";
/** นาฬิกาธนาคารเดินต่างกันได้ */
const SLACK = 5 * 60;

/** สร้างข้อความ QR ใหม่จากค่าที่ตรวจแล้ว ไม่ส่งข้อความดิบจากผู้ใช้ออกไป */
function qrText(qr: SlipQr): string {
  const body = tlv("00", tlv("00", "000001") + tlv("01", qr.bankCode) + tlv("02", qr.transRef)) + tlv("51", "TH") + "9104";
  return body + crc16(body);
}

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v : null);

/** เวลาไม่บอกเขตเวลา = เวลาไทย */
function unix(v: unknown): number | null {
  const s = str(v);
  if (!s) return null;
  const ms = Date.parse(/T.*(Z|[+-]\d{2}:?\d{2})$/.test(s) ? s : `${s}+07:00`);
  return Number.isNaN(ms) ? null : Math.floor(ms / 1000);
}

type Answer = { slip: BankSlip } | { state: "not_found" | "unsure" | "off"; why?: string };
/** บริการใช้ไม่ได้จริง · รหัสอื่นของ 4xx คือเขาไม่รับ QR ใบนี้ ห้ามถือว่าล่ม ไม่งั้น QR ปลอมจะหลุดไปใช้ระบบสำรอง */
const DOWN = new Set([401, 402, 403, 408, 429]);

async function ask(key: string, qr: SlipQr): Promise<Answer> {
  let res: Response;
  let j: any;
  try {
    res = await fetch(URL, {
      method: "POST",
      headers: { "X-API-Key": key, "Content-Type": "application/json" },
      body: JSON.stringify({ qr: qrText(qr) }),
      signal: AbortSignal.timeout(WAIT_MS),
    });
    j = await res.json().catch(() => null);
  } catch {
    return { state: "off", why: "NO_ANSWER" };
  }
  if (!res.ok) {
    const why = str(j?.error?.code)?.slice(0, 40) ?? `HTTP_${res.status}`;
    return { state: res.status >= 500 || DOWN.has(res.status) ? "off" : "not_found", why };
  }
  if (!j?.data) return { state: "off", why: "BAD_ANSWER" };
  if (j.data.status === "not_found" || j.data.status === "invalid_qr") return { state: "not_found" };
  const s = j.data.slip;
  const ref = str(s?.transactionRef);
  if (j.data.status !== "verified" || !ref || typeof s.amount !== "number" || !Number.isFinite(s.amount)) return { state: "unsure", why: "BAD_ANSWER" };
  return {
    slip: { ref, amount: Math.round(s.amount * 100), at: unix(s.transactionAt), to: { name: str(s.receiver?.name), proxy: str(s.receiver?.proxyId) } },
  };
}

/** เรื่องที่ต้องให้คนแก้ (เครดิตหมด กุญแจเสีย) แจ้งแอดมินวันละครั้ง */
const NEEDS_FIX = new Set(["INSUFFICIENT_CREDITS", "INVALID_API_KEY", "IP_NOT_ALLOWED", "ORGANIZATION_SUSPENDED"]);
async function tellAdmins(env: Env, why: string) {
  const r = await env.DB.prepare(
    "INSERT INTO platform_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value WHERE platform_settings.value <> excluded.value"
  )
    .bind(ALERT_KEY, bkkDate(now()))
    .run();
  if (!r.meta.changes) return;
  const credits = why === "INSUFFICIENT_CREDITS";
  await notifyAdmins(env, "quota", {
    title: ["ตรวจสลิปกับธนาคารไม่ได้", "Bank slip checks are off"],
    body: credits
      ? ["เครดิต SlipXPay หมด ตอนนี้ใช้ระบบตรวจของเราแทน เติมเครดิตที่ SlipXPay", "SlipXPay is out of credits. Our own checks are in use until you top up"]
      : [`SlipXPay ไม่รับกุญแจหรือบัญชี (${why}) ตอนนี้ใช้ระบบตรวจของเราแทน`, `SlipXPay rejected the key or account (${why}). Our own checks are in use`],
    url: "/admin/topups",
  });
}

/** null = ไม่ได้ตั้งกุญแจ */
export async function askBank(
  env: Env,
  qr: SlipQr,
  want: { amount: number; from: number; until: number; promptpay: string; name: string }
): Promise<BankCheck | null> {
  if (!env.SLIPXPAY_API_KEY) return null;
  // ทรูมันนี่ใช้คนละช่องทาง · ให้แอดมินตรวจ ไม่ใช้ระบบสำรอง ไม่งั้นเลี่ยงการตรวจกับธนาคารได้ด้วยสลิปทรูมันนี่
  if (!/^\d{3}$/.test(qr.bankCode)) return { state: "unsupported" };
  const a = await ask(env.SLIPXPAY_API_KEY, qr);
  if ("slip" in a)
    return checkBankSlip(a.slip, {
      ref: qr.transRef,
      amount: want.amount,
      from: want.from - SLACK,
      to: want.until + SLACK,
      promptpay: want.promptpay,
      name: want.name,
    });
  if (a.why) console.error("slip bank", a.why);
  if (a.state === "off") {
    if (a.why && NEEDS_FIX.has(a.why)) await tellAdmins(env, a.why).catch((e) => console.error("slip bank alert", e));
  }
  return { state: a.state };
}

/** ผ่านเองได้ไหม: ธนาคารตอบแล้วเชื่อธนาคาร · ถามไม่ได้หรือไม่ได้ตั้งกุญแจ ใช้ผลของระบบเรา */
export const bankDecides = (bank: BankCheck | null, own: boolean) => (!bank || bank.state === "off" ? own : bank.state === "ok");

// ---------- สลิปที่ลูกค้าโอนให้ร้าน ----------
/** เปิดใช้ได้ไหม และเดือนนี้ตรวจไปกี่ใบ · cap = 0 แอดมินปิดสำหรับออเดอร์ */
export async function shopBankUse(env: Env, shop: BankShop) {
  const { slip_bank_cap: cap } = await getSettings(env);
  return {
    available: Boolean(env.SLIPXPAY_API_KEY) && cap > 0 && !shop.demo_only,
    on: Boolean(shop.slip_bank),
    used: shop.slip_bank_month === bkkMonth(now()) ? (shop.slip_bank_used ?? 0) : 0,
    cap,
  };
}
type BankShop = Pick<Shop, "id" | "promptpay_id" | "promptpay_name" | "demo_only" | "slip_bank" | "slip_bank_month" | "slip_bank_used">;

/** shop = แถวจากฐานข้อมูล (พร้อมเพย์ยังเข้ารหัสอยู่) · null = ร้านไม่ได้เปิด ครบจำนวนของเดือน หรือยังไม่ได้ตั้งกุญแจ → ใช้ระบบตรวจของเรา */
export async function askBankForShop(env: Env, shop: BankShop, qr: SlipQr, want: { amount: number; from: number; until: number }): Promise<BankCheck | null> {
  if (!env.SLIPXPAY_API_KEY || !shop.slip_bank || shop.demo_only) return null;
  const { slip_bank_cap: cap } = await getSettings(env);
  const month = bkkMonth(now());
  // จองก่อนถาม: หลายใบเข้าพร้อมกันต้องไม่เกินจำนวนต่อเดือน
  const took = await env.DB.prepare(
    `UPDATE shops SET slip_bank_used = CASE WHEN slip_bank_month = ?1 THEN slip_bank_used + 1 ELSE 1 END, slip_bank_month = ?1
     WHERE id = ?2 AND slip_bank = 1 AND ?3 > 0 AND (slip_bank_month IS NOT ?1 OR slip_bank_used < ?3)`
  )
    .bind(month, shop.id, cap)
    .run();
  if (!took.meta.changes) return null;
  const bank = await askBank(env, qr, { ...want, promptpay: (await unseal(env, shop.promptpay_id)) ?? "", name: shop.promptpay_name ?? "" });
  // บริการไม่คิดเงินเมื่อไม่พบรายการหรือตอบไม่ได้
  if (bank?.amount == null)
    await env.DB.prepare("UPDATE shops SET slip_bank_used = MAX(0, slip_bank_used - 1) WHERE id = ? AND slip_bank_month = ?").bind(shop.id, month).run();
  return bank;
}
