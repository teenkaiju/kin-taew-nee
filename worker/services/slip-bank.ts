/** ถามธนาคารว่าสลิปใบนี้โอนจริงไหม ผ่าน SlipXPay (secret `SLIPXPAY_API_KEY`)
 *
 * ส่งเฉพาะข้อความ QR ไม่ส่งรูป · ไม่เก็บและไม่ลง log ชื่อหรือบัญชีผู้โอน
 * บริการล่ม เครดิตหมด หรือกุญแจเสีย คืน off แล้วผู้เรียกใช้ระบบตรวจของเราต่อ (เจ้าของสั่ง 28 ธ.ค. 2569)
 */
import type { Env, Shop } from "../types.ts";
import { bkkMonth } from "../lib/bkk-time.ts";
import { crc16, tlv } from "../lib/emv.ts";
import type { SlipQr } from "../lib/slip-qr.ts";
import { unseal } from "../lib/vault.ts";
import { bankResult, checkBankSlip, type BankCheck, type BankSlip } from "../../shared/slip-bank.ts";
import { bkkDate } from "../../shared/slip.ts";
import { notifyAdmins } from "./admin-alerts.ts";
import { now } from "./auth.ts";
import { countSlip, payeeKnown, payeeMark, PLATFORM, type SlipKind } from "./slip-memory.ts";
import { notify } from "./notify.ts";
import { getSettings } from "./tokens.ts";

const URL = "https://api.slipxpay.com/api/v1/slips/verify";
/** ลูกค้ารอผลหน้าแนบสลิป: รวมอ่าน QR แล้วต้องไม่เกิน 30 วินาที (เจ้าของสั่ง 28 ธ.ค. 2569) */
const WAIT_MS = 15000;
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

/** คู่มือไม่บอกรูปแบบของ balance ชัดเจน: รับตัวเลข หรือ object ที่มีจำนวนคงเหลือ · ไม่แน่ใจ = null */
function creditsLeft(v: unknown): number | null {
  const o = v && typeof v === "object" ? (v as Record<string, unknown>) : null;
  const n = o ? (o.credits ?? o.remaining ?? o.available ?? o.total) : v;
  return typeof n === "number" && Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
}

type Answer = { slip: BankSlip; credits: number | null } | { state: "not_found" | "unsure" | "off"; why?: string };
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
  const to = s.receiver;
  return {
    slip: {
      ref,
      amount: Math.round(s.amount * 100),
      at: unix(s.transactionAt),
      to: { name: str(to?.name), proxy: str(to?.proxyId), account: str(to?.account), bank: str(to?.bankCode) },
    },
    credits: creditsLeft(j.data.balance),
  };
}

// ---------- แจ้งแอดมิน ----------
/** แจ้งเรื่องเดียวกันวันละครั้ง */
async function firstToday(env: Env, key: string) {
  const r = await env.DB.prepare(
    "INSERT INTO platform_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value WHERE platform_settings.value <> excluded.value"
  )
    .bind(key, bkkDate(now()))
    .run();
  return r.meta.changes > 0;
}

/** เรื่องที่ต้องให้คนแก้ */
const NEEDS_FIX = new Set(["INSUFFICIENT_CREDITS", "INVALID_API_KEY", "IP_NOT_ALLOWED", "ORGANIZATION_SUSPENDED"]);
async function tellBroken(env: Env, why: string) {
  if (!(await firstToday(env, "slip_bank_alert_day"))) return;
  await notifyAdmins(env, "quota", {
    title: ["ตรวจสลิปกับธนาคารไม่ได้", "Bank slip checks are off"],
    body:
      why === "INSUFFICIENT_CREDITS"
        ? ["เครดิต SlipXPay หมด ตอนนี้ใช้ระบบตรวจของเราแทน เติมเครดิตที่ SlipXPay", "SlipXPay is out of credits. Our own checks are in use until you top up"]
        : [`SlipXPay ไม่รับกุญแจหรือบัญชี (${why}) ตอนนี้ใช้ระบบตรวจของเราแทน`, `SlipXPay rejected the key or account (${why}). Our own checks are in use`],
    url: "/admin/slips",
  });
}

/** เหลือเท่านี้เตือนแอดมินก่อนหมด */
export const CREDITS_LOW = 20;
async function saveCredits(env: Env, n: number) {
  await env.DB.prepare("INSERT INTO platform_settings (key, value) VALUES ('slip_bank_credits', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .bind(String(n))
    .run();
  if (n > CREDITS_LOW || !(await firstToday(env, "slip_bank_low_day"))) return;
  await notifyAdmins(env, "quota", {
    title: ["เครดิตตรวจสลิปใกล้หมด", "Slip check credits are low"],
    body: [`SlipXPay เหลือ ${n} เครดิต หมดแล้วจะใช้ระบบตรวจของเราแทน`, `${n} SlipXPay credits left. Our own checks take over when they run out`],
    url: "/admin/slips",
  });
}

// ---------- ถามและเทียบ ----------
type Want = {
  amount: number;
  from: number;
  until: number;
  promptpay: string;
  name: string;
  kind: SlipKind;
  /** บัญชีของใคร (ใช้หาบัญชีที่เคยยืนยันแล้ว) · null = ไม่ใช้ความจำ */
  owner?: string | null;
};

/** null = ไม่ได้ตั้งกุญแจ */
export async function askBank(env: Env, qr: SlipQr, want: Want): Promise<BankCheck | null> {
  if (!env.SLIPXPAY_API_KEY) return null;
  const b = await askOnce(env, env.SLIPXPAY_API_KEY, qr, want);
  await countSlip(env, want.kind, bankResult(b)).catch((e) => console.error("slip stats", e));
  return b;
}

async function askOnce(env: Env, key: string, qr: SlipQr, want: Want): Promise<BankCheck> {
  // ทรูมันนี่ใช้คนละช่องทาง · ให้แอดมินตรวจ ไม่ใช้ระบบสำรอง ไม่งั้นเลี่ยงการตรวจกับธนาคารได้ด้วยสลิปทรูมันนี่
  if (!/^\d{3}$/.test(qr.bankCode)) return { state: "unsupported" };
  const a = await ask(key, qr);
  if (!("slip" in a)) {
    if (a.why) console.error("slip bank", a.why);
    if (a.state === "off" && a.why && NEEDS_FIX.has(a.why)) await tellBroken(env, a.why).catch((e) => console.error("slip bank alert", e));
    return { state: a.state };
  }
  if (a.credits != null) await saveCredits(env, a.credits).catch((e) => console.error("slip credits", e));
  const w = { ref: qr.transRef, amount: want.amount, from: want.from - SLACK, to: want.until + SLACK, promptpay: want.promptpay, name: want.name };
  const first = checkBankSlip(a.slip, w);
  if (first.payee != null || want.owner === null) return first;
  // เทียบเลขและชื่อไม่ได้: เคยยืนยันบัญชีหน้าตาแบบนี้แล้วไหม
  const mark = await payeeMark(env, a.slip.to);
  if (!mark) return first;
  return (await payeeKnown(env, want.owner ?? PLATFORM, mark)) ? checkBankSlip(a.slip, { ...w, known: true }) : { ...first, mark };
}

/** ผ่านเองได้ไหม: ธนาคารตอบแล้วเชื่อธนาคาร · ถามไม่ได้หรือไม่ได้ตั้งกุญแจ ใช้ผลของระบบเรา */
export const bankDecides = (bank: BankCheck | null, own: boolean) => (!bank || bank.state === "off" ? own : bank.state === "ok");

// ---------- สลิปของร้าน (ลูกค้าโอนให้ร้าน หรือร้านโอนคืนลูกค้า) ----------
type BankShop = Pick<
  Shop,
  "id" | "owner_id" | "promptpay_id" | "promptpay_name" | "demo_only" | "slip_bank" | "slip_bank_month" | "slip_bank_used" | "slip_bank_good"
>;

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

/** shop = แถวจากฐานข้อมูล (พร้อมเพย์ยังเข้ารหัสอยู่) · to = โอนออกจากร้านไปบัญชีนี้ (คืนเงิน)
 * null = ร้านไม่ได้เปิด ครบจำนวนของเดือน หรือยังไม่ได้ตั้งกุญแจ → ใช้ระบบตรวจของเรา */
export async function askBankForShop(
  env: Env,
  shop: BankShop,
  qr: SlipQr,
  want: { amount: number; from: number; until: number; kind: SlipKind; to?: { no: string; name: string } }
): Promise<BankCheck | null> {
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
  if (!took.meta.changes) {
    if (cap > 0) await countSlip(env, want.kind, "cap").catch(() => {});
    return null;
  }
  const { to, ...rest } = want;
  const bank = await askBank(env, qr, {
    ...rest,
    promptpay: to ? to.no : ((await unseal(env, shop.promptpay_id)) ?? ""),
    name: to ? to.name : (shop.promptpay_name ?? ""),
    owner: to ? null : shop.id,
  });
  // บริการไม่คิดเงินเมื่อไม่พบรายการหรือตอบไม่ได้
  if (bank?.amount == null)
    await env.DB.prepare("UPDATE shops SET slip_bank_used = MAX(0, slip_bank_used - 1) WHERE id = ? AND slip_bank_month = ?").bind(shop.id, month).run();
  if (!to && bank?.payee === "match" && !shop.slip_bank_good) await env.DB.prepare("UPDATE shops SET slip_bank_good = 1 WHERE id = ?").bind(shop.id).run();
  if (!to && bank?.name === "mismatch") await tellNameOff(env, shop).catch((e) => console.error("slip name alert", e));
  return bank;
}

/** เงินเข้าบัญชีร้านแล้วแต่ชื่อไม่ตรงกับที่ตั้งไว้: บอกเจ้าของร้านวันละครั้ง ไม่งั้นสลิปทุกใบจะไม่ผ่านเอง */
async function tellNameOff(env: Env, shop: BankShop) {
  const t = now();
  const r = await env.DB.prepare(
    `INSERT INTO slip_payees (owner, mark, n, last_by, updated_at) VALUES (?1, 'name-alert', 0, '', ?2)
     ON CONFLICT(owner, mark) DO UPDATE SET updated_at = excluded.updated_at WHERE slip_payees.updated_at <= ?2 - 86400`
  )
    .bind(shop.id, t)
    .run();
  if (!r.meta.changes) return;
  await notify(env, shop.owner_id, {
    kind: "payout_name",
    title: ["ชื่อบัญชีรับเงินไม่ตรงกับธนาคาร", "Your payout name doesn't match the bank"],
    body: [
      "เงินเข้าพร้อมเพย์ของร้านแล้ว แต่ชื่อที่ตั้งไว้ไม่ตรง สลิปจึงไม่ผ่านเอง แก้ชื่อในตั้งค่าร้านให้เหมือนในแอปธนาคาร",
      "The money reached your PromptPay, but the name you set is different, so slips won't pass on their own. Edit it to match your bank app",
    ],
    url: "/shop/settings",
  });
}
