/**
 * บัญชีของฉัน (/api/account/...): กดยอมรับข้อกำหนด · ชื่อ ชื่อเล่น ที่ส่งประจำ · รับข่าวโปร · บัญชีรับเงินคืนที่บันทึกไว้ · ลบบัญชี
 * บัญชีทดลองแก้ส่วนนี้ไม่ได้ (ใช้ร่วมกันหลายคน · demoGuard กันไว้)
 */
import { Hono } from "hono";
import type { AppEnv } from "../types.ts";
import { destroySession, now, requireUser } from "../services/auth.ts";
import { mobileOf, savedPhone, savePhone } from "../services/saved-phone.ts";
import { accountDeleteBlock, deleteAccount } from "../services/account-delete.ts";
import { accountShop } from "../services/shop-close.ts";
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
// ---------- เบอร์ที่ลูกค้าให้จำไว้ใช้ครั้งหน้า (users.phone เข้ารหัสก่อนจัดเก็บ) ----------
account.get("/phone", async (c) => c.json({ phone: await savedPhone(c.env, c.var.user!.id) }));
account.put("/phone", async (c) => {
  const phone = mobileOf((await c.req.json<{ phone?: unknown }>().catch(() => ({ phone: null }))).phone);
  if (!phone) return c.json({ error: "ใส่เบอร์มือถือ 10 หลัก ขึ้นต้นด้วย 06 08 หรือ 09" }, 400);
  await savePhone(c.env, c.var.user!.id, phone);
  return c.json({ phone });
});
account.delete("/phone", async (c) => {
  await savePhone(c.env, c.var.user!.id, null);
  return c.json({ ok: true });
});

account.get("/delete-check", async (c) => {
  const id = c.var.user!.id;
  const withShop = c.req.query("with_shop") === "1";
  const [block, shop] = await Promise.all([accountDeleteBlock(c.env, id, withShop), accountShop(c.env, id)]);
  const stop = block ?? (withShop ? (shop?.block ?? null) : null);
  // shop = ร้านที่จะปิดหรือออก (หน้าลบบัญชีในแอปร้านค้าใช้บอกว่าอะไรจะหาย)
  return c.json({ ok: !stop, block: stop, shop: shop && { role: shop.role, name: shop.name, tokens: shop.tokens, staff: shop.staff, payback: shop.payback } });
});

// ลบบัญชี (App Store 5.1.1(v)): ล้างข้อมูลส่วนตัว + ออกจากระบบทุกเครื่อง · มีออเดอร์/เงินคืนค้าง = 409
// เจ้าของร้านและพนักงานต้องส่ง with_shop=1 (ร้านปิดถาวร / ออกจากร้านให้) ไม่ส่ง = 409 has_shop / is_staff
account.delete("/", async (c) => {
  const user = c.var.user!;
  const withShop = c.req.query("with_shop") === "1";
  const shop = withShop ? await accountShop(c.env, user.id) : null;
  const block = (await accountDeleteBlock(c.env, user.id, withShop)) ?? shop?.block;
  if (block) return c.json(block, 409);
  const after = await deleteAccount(c.env, user.id, now(), shop);
  c.executionCtx.waitUntil(after());
  // เว็บ: ล้างคุกกี้ด้วย (session ถูกลบไปแล้ว)
  await destroySession(c);
  return c.json({ ok: true });
});

export default account;
