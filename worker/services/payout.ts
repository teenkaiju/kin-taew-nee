import type { Context } from "hono";
import type { AppEnv, Env, Shop } from "../types.ts";
import { newId, now } from "./auth.ts";
import { notify } from "./notify.ts";
import { seal, unseal } from "../lib/vault.ts";

/** ประวัติบัญชีรับเงินของร้าน: ใครเปลี่ยน เมื่อไหร่ จากเครื่องไหน · เปลี่ยนได้ทันที ไม่ต้องล็อกอินใหม่ แต่เจ้าของรู้ทุกเครื่อง */
type Change = { kind: "promptpay" | "bank" | "payshop_qr"; old_id?: string; new_id?: string; old_name?: string; new_name?: string };

const digits = (v: string | null | undefined) => (v ?? "").replace(/\D/g, "");
export const samePayout = (a: { id: string; name: string }, b: { id: string; name: string }) =>
  digits(a.id) === digits(b.id) && a.name.trim() === b.name.trim();

/** ชื่อเครื่องจากแอป หรือชนิดเบราว์เซอร์แบบคร่าวๆ */
async function deviceOf(c: Context<AppEnv>): Promise<string> {
  if (c.var.grantId) {
    const g = await c.env.DB.prepare("SELECT device_name, platform FROM app_grants WHERE id = ?")
      .bind(c.var.grantId)
      .first<{ device_name: string | null; platform: string | null }>();
    return g?.device_name || { ios: "แอป iPhone/iPad", android: "แอป Android" }[g?.platform ?? ""] || "แอป";
  }
  const ua = c.req.header("User-Agent") ?? "";
  const os = /iPhone/.test(ua)
    ? "iPhone"
    : /iPad/.test(ua)
      ? "iPad"
      : /Android/.test(ua)
        ? "Android"
        : /Mac OS/.test(ua)
          ? "Mac"
          : /Windows/.test(ua)
            ? "Windows"
            : "";
  return os ? `เว็บบน ${os}` : "เว็บ";
}

/** เรียกหลังบันทึกแล้ว · แจ้งเจ้าของทุกเครื่อง ปิดเสียงไม่ได้ */
export async function logPayoutChange(c: Context<AppEnv>, s: Shop, ch: Change): Promise<void> {
  const env = c.env;
  const device = await deviceOf(c);
  await env.DB.prepare(
    "INSERT INTO payout_changes (id, shop_id, user_id, kind, old_id, new_id, old_name, new_name, device, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
  )
    .bind(
      newId(),
      s.id,
      c.var.user!.id,
      ch.kind,
      ch.old_id ? await seal(env, ch.old_id) : null,
      ch.new_id ? await seal(env, ch.new_id) : null,
      ch.old_name ?? null,
      ch.new_name ?? null,
      device,
      now()
    )
    .run();
  const what: [string, string] =
    ch.kind === "promptpay"
      ? [`พร้อมเพย์ร้านเป็น ${ch.new_name} ลงท้าย ${digits(ch.new_id).slice(-4)}`, `Shop PromptPay is now ${ch.new_name}, ending ${digits(ch.new_id).slice(-4)}`]
      : ch.kind === "bank"
        ? [
            `บัญชีธนาคารของร้านเป็น ${ch.new_name} ลงท้าย ${digits(ch.new_id).slice(-4)}`,
            `Shop bank account is now ${ch.new_name}, ending ${digits(ch.new_id).slice(-4)}`,
          ]
        : ["รูป QR ถุงเงินของร้านถูกเปลี่ยน", "The shop's Tung Ngern QR image was changed"];
  c.executionCtx.waitUntil(
    notify(env, s.owner_id, {
      kind: "payout_changed",
      title: ["เปลี่ยนบัญชีรับเงินแล้ว", "Payout account changed"],
      body: [`${what[0]} จาก${device} · ถ้าไม่ใช่คุณ เปลี่ยนกลับและทักทีมงานทันที`, `${what[1]} · If this wasn't you, change it back and contact us now`],
      url: "/shop/settings?s=pay",
    })
  );
}

const tail = (v: string | null) => (v ? digits(v).slice(-4) : null);

/** 10 ครั้งล่าสุด · ส่งเฉพาะเลข 4 ตัวท้าย */
export async function payoutHistory(env: Env, shopId: string) {
  const { results } = await env.DB.prepare(
    `SELECT p.id, p.kind, p.old_id, p.new_id, p.old_name, p.new_name, p.device, p.created_at, COALESCE(u.nickname, u.name) AS by_name
     FROM payout_changes p LEFT JOIN users u ON u.id = p.user_id WHERE p.shop_id = ? ORDER BY p.created_at DESC, p.rowid DESC LIMIT 10`
  )
    .bind(shopId)
    .all<{
      id: string;
      kind: string;
      old_id: string | null;
      new_id: string | null;
      old_name: string | null;
      new_name: string | null;
      device: string | null;
      created_at: number;
      by_name: string | null;
    }>();
  return Promise.all(
    results.map(async ({ old_id, new_id, ...r }) => ({ ...r, old_tail: tail(await unseal(env, old_id)), new_tail: tail(await unseal(env, new_id)) }))
  );
}
