import { test } from "node:test";
import assert from "node:assert/strict";
import { Hono } from "hono";
import { termsNeed, CUSTOMER_TERMS_VERSION } from "../../shared/terms.ts";
import { demoGuard, demoOrderError } from "../../worker/services/demo.ts";
import type { AppEnv } from "../../worker/types.ts";

test("ข้อกำหนด: ยังไม่เคยยอมรับ = new · ฉบับเก่า = update · ฉบับปัจจุบัน = ไม่ต้องทำ", () => {
  assert.equal(termsNeed(null, CUSTOMER_TERMS_VERSION), "new");
  assert.equal(termsNeed("2020-01-01", CUSTOMER_TERMS_VERSION), "update");
  assert.equal(termsNeed(CUSTOMER_TERMS_VERSION, CUSTOMER_TERMS_VERSION), null);
});

function appFor(user: { is_demo?: number } | null, demoOn = true) {
  const app = new Hono<AppEnv>();
  app.use("*", async (c, next) => {
    c.set("user", user as never);
    await next();
  });
  app.use("*", demoGuard);
  app.all("*", (c) => c.json({ ok: true, user: !!c.var.user }));
  const env = { DEMO_LOGIN: demoOn ? "true" : "false" } as never;
  return (method: string, path: string, body?: unknown) =>
    app.request(path, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }, env);
}

test("บัญชีทดลอง: สั่ง/ทำออเดอร์ได้ · แก้ข้อมูลร้านหรือบัญชีไม่ได้", async () => {
  const req = appFor({ is_demo: 1 });
  assert.equal((await req("POST", "/api/orders", {})).status, 200);
  assert.equal((await req("POST", "/api/shop/orders/o1/advance", {})).status, 200);
  assert.equal((await req("PATCH", "/api/shop", { is_open: 0 })).status, 200);
  assert.equal((await req("PATCH", "/api/shop", { promptpay_id: "0812345678" })).status, 403);
  assert.equal((await req("PATCH", "/api/shop/menu/items/i1", { price: 1 })).status, 403);
  assert.equal((await req("POST", "/api/account/profile", { name: "x", nickname: "y" })).status, 403);
  assert.equal((await req("POST", "/api/shop/staff/invites", {})).status, 403);
  assert.equal((await req("GET", "/api/shop")).status, 200);
});

test("บัญชีจริงไม่โดนกัน · ปิดโหมดทดลองแล้วบัญชีทดลองเหลือแค่ผู้ไม่ได้เข้าสู่ระบบ", async () => {
  assert.equal((await appFor({ is_demo: 0 })("PATCH", "/api/shop", { promptpay_id: "x" })).status, 200);
  const off = appFor({ is_demo: 1 }, false);
  const r = await off("POST", "/api/orders", {});
  assert.deepEqual(await r.json(), { ok: true, user: false });
});

test("ออเดอร์: บัญชีทดลองสั่งได้เฉพาะร้านทดลอง และร้านทดลองรับเฉพาะบัญชีทดลอง", () => {
  const ctx = (is_demo: number) => ({ var: { user: { is_demo } } }) as never;
  assert.equal(demoOrderError(ctx(1), { demo_only: 1 }), null);
  assert.equal(demoOrderError(ctx(0), { demo_only: 0 }), null);
  assert.ok(demoOrderError(ctx(1), { demo_only: 0 }));
  assert.ok(demoOrderError(ctx(0), { demo_only: 1 }));
});

test("แอดมินทดลอง: ไม่เข้า route แอดมินจริง · ทำรายการไม่ได้ · ผู้ใช้อื่นผ่านไปตามปกติ", async () => {
  const { default: adminDemo } = await import("../../worker/routes/admin-demo.ts");
  const { DEMO_ADMIN_ID } = await import("../../worker/services/demo.ts");
  const make = (user: Record<string, unknown> | null, demoOn = true) => {
    const app = new Hono<AppEnv>();
    app.use("*", async (c, next) => {
      c.set("user", user as never);
      await next();
    });
    app.route("/admin", adminDemo);
    // แทน route แอดมินจริง
    app.all("/admin/*", (c) => c.json({ real: true }));
    const env = { DEMO_LOGIN: demoOn ? "true" : "false" } as never;
    return (method: string, path: string) => app.request(path, { method }, env);
  };
  const demoAdmin = { id: DEMO_ADMIN_ID, is_demo: 1, role: "customer" };
  const r1 = await make(demoAdmin)("POST", "/admin/shops/s1/decision");
  assert.equal(r1.status, 403);
  const r2 = await make(demoAdmin)("GET", "/admin/disputes/d1/slip");
  assert.equal(r2.status, 403);
  // แอดมินจริง หรือปิดโหมดทดลอง → ไม่ใช่งานของไฟล์นี้
  assert.deepEqual(await (await make({ id: "u1", is_demo: 0, role: "admin" })("POST", "/admin/shops/s1/decision")).json(), { real: true });
  assert.deepEqual(await (await make(demoAdmin, false)("GET", "/admin/anything")).json(), { real: true });
});

test("ร้านตัวอย่าง (shop1–shop5): บัญชีทดลองลองสั่งได้ · ร้านจริงอื่นยังสั่งไม่ได้", () => {
  const ctx = (is_demo: number) => ({ var: { user: { is_demo } } }) as never;
  assert.equal(demoOrderError(ctx(1), { id: "demo-shop-3", demo_only: 0 }), null);
  assert.equal(demoOrderError(ctx(0), { id: "demo-shop-3", demo_only: 0 }), null);
  assert.ok(demoOrderError(ctx(1), { id: "real-shop", demo_only: 0 }));
});
