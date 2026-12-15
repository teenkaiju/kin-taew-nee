/**
 * บัญชีของฉัน (/api/account/...): กดยอมรับข้อกำหนด · ชื่อ ชื่อเล่น ที่ส่งประจำ · รับข่าวโปร · บัญชีรับเงินคืนที่บันทึกไว้ · ลบบัญชี
 * บัญชีทดลองแก้ส่วนนี้ไม่ได้ (ใช้ร่วมกันหลายคน · demoGuard กันไว้)
 */
import { Hono } from "hono";
import type { AppEnv } from "../types.ts";
import { destroySession, now, requireUser } from "../services/auth.ts";
import { accountDeleteBlock, deleteAccount } from "../services/account-delete.ts";
import { CUSTOMER_TERMS_VERSION, SHOP_TERMS_VERSION } from "../../shared/terms.ts";
import { deleteSavedRefundAccount, loadSavedRefundAccount, savedRefundAccountView } from "../services/refunds.ts";

const account = new Hono<AppEnv>();
account.use("*", requireUser);

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

// กดยอมรับข้อกำหนด: ลูกค้า (พร้อมเลือกรับข่าวโปร ไม่บังคับ) หรือร้านค้า (เจ้าของร้าน/พนักงาน ครั้งเดียว)
account.post("/terms", async (c) => {
  const b = await c.req.json<{ kind?: string; accept?: boolean; privacy?: boolean; promo?: boolean; customer_data?: boolean }>().catch(() => ({}) as never);
  const t = now();
  if (b.kind === "shop") {
    if (!b.accept || !b.customer_data) return c.json({ error: "ติ๊กยอมรับข้อกำหนดก่อนดำเนินการต่อ" }, 400);
    await c.env.DB.prepare("UPDATE users SET shop_terms_version = ?, shop_terms_at = ? WHERE id = ?").bind(SHOP_TERMS_VERSION, t, c.var.user!.id).run();
    return c.json({ ok: true });
  }
  if (!b.accept || !b.privacy) return c.json({ error: "ติ๊กยอมรับข้อกำหนดและนโยบายก่อนดำเนินการต่อ" }, 400);
  await c.env.DB.prepare("UPDATE users SET terms_version = ?, terms_at = ?, promo_opt_in = COALESCE(?, promo_opt_in) WHERE id = ?")
    .bind(CUSTOMER_TERMS_VERSION, t, typeof b.promo === "boolean" ? (b.promo ? 1 : 0) : null, c.var.user!.id)
    .run();
  return c.json({ ok: true });
});

// ชื่อ-นามสกุล + ชื่อเล่น (ร้านใช้เรียกรับอาหาร) + ที่ส่งประจำ (ไม่บังคับ)
account.post("/profile", async (c) => {
  const b = await c.req.json<Record<string, unknown>>().catch(() => ({}) as Record<string, unknown>);
  const name = clean(b.name, 80);
  const nickname = clean(b.nickname, 30);
  if (!name || !nickname) return c.json({ error: "กรอกชื่อ-นามสกุลและชื่อเล่นก่อนเริ่มสั่ง" }, 400);
  const homeNote = clean(b.home_note, 120) || null;
  const promo = typeof b.promo === "boolean" ? (b.promo ? 1 : 0) : null;
  await c.env.DB.prepare("UPDATE users SET name = ?, nickname = ?, home_note = ?, promo_opt_in = COALESCE(?, promo_opt_in) WHERE id = ?")
    .bind(name, nickname, homeNote, promo, c.var.user!.id)
    .run();
  return c.json({ ok: true });
});

// บัญชีรับเงินคืนที่บันทึกไว้: ส่งแค่แบบปิดบางส่วน (เลขเต็มไม่ออกจากเซิร์ฟเวอร์ · ใช้ผ่าน use_saved ตอนส่งข้อมูลคืนเงิน)
account.get("/refund-account", async (c) => {
  const user = c.var.user!;
  if (user.is_demo) return c.json({ saved: null });
  return c.json({ saved: savedRefundAccountView(await loadSavedRefundAccount(c.env, user.id)) });
});

account.delete("/refund-account", async (c) => {
  await deleteSavedRefundAccount(c.env, c.var.user!.id);
  return c.json({ ok: true });
});

// เช็กก่อนลบบัญชี: ลบได้ไหม (หน้า "ลบบัญชี" ใช้แสดงเงื่อนไขก่อนให้กดยืนยัน)
account.get("/delete-check", async (c) => {
  const block = await accountDeleteBlock(c.env, c.var.user!.id);
  return c.json({ ok: !block, block });
});

// ลบบัญชี (App Store 5.1.1(v)): ล้างข้อมูลส่วนตัว + ออกจากระบบทุกเครื่อง · เป็นเจ้าของร้าน/พนักงาน/มีออเดอร์ค้าง = 409
account.delete("/", async (c) => {
  const user = c.var.user!;
  const block = await accountDeleteBlock(c.env, user.id);
  if (block) return c.json(block, 409);
  await deleteAccount(c.env, user.id, now());
  // เว็บ: ล้างคุกกี้ด้วย (session ถูกลบไปแล้ว)
  await destroySession(c);
  return c.json({ ok: true });
});

export default account;
