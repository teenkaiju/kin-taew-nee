/** ความจำของระบบตรวจสลิป: บัญชีผู้รับที่ร้านยืนยันแล้ว สลิปผิดปกติของลูกค้า และจำนวนผลตรวจต่อวัน */
import type { Env } from "../types.ts";
import { sha256Hex } from "../lib/slip-qr.ts";
import { bkkDay } from "../lib/bkk-time.ts";
import { blindIndex } from "../lib/vault.ts";
import type { BankCheck, BankSlip } from "../../shared/slip-bank.ts";
import { notifyAdmins } from "./admin-alerts.ts";
import { now } from "./auth.ts";

const hash = async (env: Env, v: string) => (await sha256Hex(new TextEncoder().encode(await blindIndex(env, v)).buffer as ArrayBuffer)).slice(0, 32);

// ---------- บัญชีผู้รับที่จำไว้ ----------
/** ต้องมีลูกค้าคนละคนจ่ายเข้าบัญชีนี้แล้วร้านยืนยันกี่คน จึงเชื่อ (กันคนโกงหลอกให้จำบัญชีตัวเอง) */
export const PAYEE_SHOP_NEED = 2;
export const PLATFORM = "platform";

/** null = เห็นข้อมูลน้อยเกินกว่าจะแยกบัญชีได้ */
export async function payeeMark(env: Env, to: BankSlip["to"]): Promise<string | null> {
  const digits = (to.account ?? "").replace(/\D/g, "");
  const name = (to.name ?? "").normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();
  if (digits.length < 4 || name.replace(/[^a-z\u0E00-\u0E7F]/g, "").length < 4) return null;
  return hash(env, `payee|${to.bank ?? ""}|${to.account}|${name}`);
}
export async function payeeKnown(env: Env, owner: string, mark: string): Promise<boolean> {
  const r = await env.DB.prepare("SELECT n FROM slip_payees WHERE owner = ? AND mark = ?").bind(owner, mark).first<{ n: number }>();
  return !!r && r.n >= (owner === PLATFORM ? 1 : PAYEE_SHOP_NEED);
}
/** ร้าน (หรือแอดมิน) ยืนยันว่าเงินเข้าแล้ว · by = คนจ่าย */
export async function learnPayee(env: Env, owner: string, check: unknown, by: string) {
  const b = (check as { bank?: { mark?: string; payee?: string | null; amount_ok?: boolean; time?: string } } | null)?.bank;
  if (!b?.mark || b.payee != null || !b.amount_ok || b.time !== "match") return;
  await env.DB.prepare(
    `INSERT INTO slip_payees (owner, mark, n, last_by, updated_at) VALUES (?, ?, 1, ?, ?)
     ON CONFLICT(owner, mark) DO UPDATE SET n = n + 1, last_by = excluded.last_by, updated_at = excluded.updated_at WHERE slip_payees.last_by <> excluded.last_by`
  )
    .bind(owner, b.mark, await hash(env, `by|${by}`), now())
    .run();
}
/** เปลี่ยนบัญชีรับเงิน: ลืมของเดิมทั้งหมด */
export const forgetPayees = (env: Env, owner: string) =>
  env.DB.batch([
    env.DB.prepare("DELETE FROM slip_payees WHERE owner = ?").bind(owner),
    env.DB.prepare("UPDATE shops SET slip_bank_good = 0 WHERE id = ?").bind(owner),
  ]);

// ---------- สลิปผิดปกติ ----------
export type StrikeKind = "edited" | "payee" | "old" | "swapped";
export const STRIKE_DAYS = 30;
export const STRIKE_WARN = 3;
/** เตือนแอดมินเมื่อครบทุก 3 ครั้งใน 30 วัน · ไม่ตั้งธงหรือระงับเอง */
export async function addStrike(env: Env, s: { order: string; code: string; customer: string; shop: string; kind: StrikeKind }) {
  const t = now();
  const r = await env.DB.prepare("INSERT OR IGNORE INTO slip_strikes (order_id, customer_id, shop_id, kind, created_at) VALUES (?, ?, ?, ?, ?)")
    .bind(s.order, s.customer, s.shop, s.kind, t)
    .run();
  if (!r.meta.changes) return;
  const c = await env.DB.prepare(
    "SELECT COUNT(*) AS n, (SELECT name FROM users WHERE id = ?1) AS name FROM slip_strikes WHERE customer_id = ?1 AND created_at > ?2"
  )
    .bind(s.customer, t - STRIKE_DAYS * 86400)
    .first<{ n: number; name: string }>();
  if (!c || c.n % STRIKE_WARN) return;
  await notifyAdmins(env, "problem", {
    title: ["ลูกค้าส่งสลิปผิดปกติหลายครั้ง", "Repeated suspicious slips"],
    body: [
      `${c.name} ${c.n} ครั้งใน ${STRIKE_DAYS} วัน ล่าสุด #${s.code} ตรวจแล้วตัดสินว่าจะตั้งธงไหม`,
      `${c.name}: ${c.n} in ${STRIKE_DAYS} days, latest #${s.code}. Decide whether to flag`,
    ],
    url: "/admin/slips",
  });
}

// ---------- สถิติ ----------
export type SlipKind = "order" | "rest" | "extra" | "refund" | "topup" | "bill";
export const countSlip = (env: Env, kind: SlipKind, result: string) =>
  env.DB.prepare("INSERT INTO slip_stats (day, kind, result, n) VALUES (?, ?, ?, 1) ON CONFLICT(day, kind, result) DO UPDATE SET n = n + 1")
    .bind(bkkDay(now()), kind, result)
    .run();

/** หน้าแอดมิน: 30 วันล่าสุด · ไม่มียอดเงิน */
export async function slipStats(env: Env) {
  const from = bkkDay(now() - 29 * 86400);
  const [rows, strikes, meta] = await env.DB.batch<any>([
    env.DB.prepare("SELECT kind, result, SUM(n) AS n FROM slip_stats WHERE day >= ? GROUP BY kind, result").bind(from),
    env.DB.prepare(
      `SELECT s.customer_id AS id, u.name, u.verify_mode AS flagged, u.suspended_at IS NOT NULL AS suspended, COUNT(*) AS n, MAX(s.created_at) AS last_at, GROUP_CONCAT(DISTINCT s.kind) AS kinds
       FROM slip_strikes s JOIN users u ON u.id = s.customer_id WHERE s.created_at > ? GROUP BY s.customer_id ORDER BY n DESC, last_at DESC LIMIT 30`
    ).bind(now() - STRIKE_DAYS * 86400),
    env.DB.prepare("SELECT value FROM platform_settings WHERE key = 'slip_bank_credits'"),
  ]);
  return {
    from,
    on: Boolean(env.SLIPXPAY_API_KEY),
    credits: meta.results[0] ? Number(meta.results[0].value) : null,
    rows: rows.results as { kind: SlipKind; result: string; n: number }[],
    strikes: (strikes.results as { kinds: string }[]).map((s) => ({ ...s, kinds: s.kinds.split(",") })),
  };
}

/** ผิดปกติแบบไหน · โอนขาดเฉย ๆ ไม่นับ (คนพิมพ์ยอดผิดได้) นับเมื่อรูปเขียนยอดเต็มแต่โอนจริงน้อยกว่า */
export function strikeOf(b: BankCheck | null, o: { image: string; printed: boolean; shopGood: boolean; orderedAt: number }): StrikeKind | null {
  if (o.image === "mismatch") return "swapped";
  if (b?.state !== "bad") return null;
  if (b.amount_ok === false && o.printed) return "edited";
  // ร้านอาจตั้งชื่อบัญชีผิดเอง: นับเฉพาะร้านที่เคยมีสลิปตรงบัญชีแล้ว
  if (b.payee === "mismatch" && o.shopGood) return "payee";
  if (b.time === "mismatch" && b.at != null && b.at < o.orderedAt - 3600) return "old";
  return null;
}
