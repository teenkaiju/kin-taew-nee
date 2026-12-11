import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { Hono } from "hono";
import { makeD1 } from "./helpers/d1.ts";
import type { AppEnv } from "../../worker/types.ts";
import rolesRoutes from "../../worker/routes/admin-roles.ts";
import { adminAudit, auditKind } from "../../worker/services/security.ts";
import { shouldBeAdmin } from "../../worker/services/admin-roles.ts";

let raw: ReturnType<typeof makeD1>["raw"];
let env: Record<string, unknown>;
let waits: Promise<unknown>[];

beforeEach(() => {
  const db = makeD1();
  raw = db.raw;
  env = { DB: db.d1, ADMIN_EMAILS: "boss@example.com" };
  waits = [];
  const ins = raw.prepare("INSERT INTO users (id, email, name, role, created_at) VALUES (?, ?, ?, ?, 1)");
  ins.run("u-boss", "boss@example.com", "Boss", "admin");
  ins.run("u-amy", "amy@example.com", "Amy", "customer");
});

function as(userId: string) {
  const app = new Hono<AppEnv>();
  app.use("*", async (c, next) => {
    c.set("user", raw.prepare("SELECT * FROM users WHERE id = ?").get(userId) as never);
    await next();
  });
  app.use("/api/admin/*", adminAudit);
  app.route("/api/admin", rolesRoutes);
  const ctx = { waitUntil: (p: Promise<unknown>) => waits.push(p), passThroughOnException() {} };
  return async (method: string, path: string, body?: unknown) => {
    const r = await app.request(
      path,
      { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined },
      env,
      ctx as never
    );
    await Promise.all(waits);
    return { status: r.status, body: (await r.json()) as any };
  };
}
const role = (email: string) => (raw.prepare("SELECT role FROM users WHERE email = ?").get(email) as { role: string } | undefined)?.role;
const audits = () => raw.prepare("SELECT kind, detail, target_id FROM admin_audit ORDER BY created_at").all() as any[];

test("ให้สิทธิ์: ตรวจก่อน (ยังไม่ให้) → ยืนยันแล้วจึงเป็นแอดมิน + บันทึก", async () => {
  const req = as("u-boss");
  const chk = await req("GET", "/api/admin/admins/check?email=AMY@example.com");
  assert.equal(chk.status, 200);
  assert.equal(chk.body.user.name, "Amy");
  assert.equal(role("amy@example.com"), "customer");
  assert.equal(audits().length, 0);

  const g = await req("POST", "/api/admin/admins", { email: " Amy@Example.com " });
  assert.equal(g.status, 200);
  assert.equal(role("amy@example.com"), "admin");
  const a = audits();
  assert.equal(a.length, 1);
  assert.equal(a[0].kind, "admin_roles");
  assert.equal(a[0].target_id, "u-amy");
  assert.match(a[0].detail, /ให้สิทธิ์แอดมิน: amy@example.com/);

  const list = await req("GET", "/api/admin/admins");
  assert.deepEqual(
    list.body.admins.map((x: any) => [x.email, x.source]),
    [
      ["boss@example.com", "owner"],
      ["amy@example.com", "granted"],
    ]
  );
  assert.equal((await req("POST", "/api/admin/admins", { email: "amy@example.com" })).status, 409);
});

test("ให้สิทธิ์ล่วงหน้ากับคนที่ยังไม่มีบัญชี: เข้าสู่ระบบครั้งแรกจึงเป็นแอดมิน", async () => {
  const req = as("u-boss");
  const chk = await req("GET", "/api/admin/admins/check?email=new@example.com");
  assert.equal(chk.body.user, null);
  assert.equal((await req("POST", "/api/admin/admins", { email: "new@example.com" })).status, 200);
  assert.equal(await shouldBeAdmin(env as never, "NEW@example.com"), true);
  assert.equal(await shouldBeAdmin(env as never, "amy@example.com"), false);
  assert.equal(await shouldBeAdmin(env as never, "boss@example.com"), true);
});

test("อีเมลที่ให้ไม่ได้: รูปแบบผิด บัญชีทดลอง บัญชีถูกระงับ", async () => {
  const req = as("u-boss");
  assert.equal((await req("POST", "/api/admin/admins", { email: "not-an-email" })).status, 400);
  assert.equal((await req("POST", "/api/admin/admins", { email: "x@demo.kintaewnee" })).status, 400);
  raw.prepare("UPDATE users SET suspended_at = 5 WHERE id = 'u-amy'").run();
  assert.equal((await req("POST", "/api/admin/admins", { email: "amy@example.com" })).status, 409);
  assert.equal(audits().length, 0);
});

test("ถอดสิทธิ์: ถอดคนที่ให้จากหน้าเว็บได้ · แอดมินหลักและตัวเองถอดไม่ได้", async () => {
  const boss = as("u-boss");
  await boss("POST", "/api/admin/admins", { email: "amy@example.com" });
  const amy = as("u-amy");
  assert.equal((await amy("POST", "/api/admin/admins/revoke", { email: "boss@example.com" })).status, 403);
  assert.equal((await amy("POST", "/api/admin/admins/revoke", { email: "amy@example.com" })).status, 409);
  assert.equal((await boss("POST", "/api/admin/admins/revoke", { email: "nobody@example.com" })).status, 404);

  const r = await boss("POST", "/api/admin/admins/revoke", { email: "amy@example.com" });
  assert.equal(r.status, 200);
  assert.equal(role("amy@example.com"), "customer");
  assert.equal(await shouldBeAdmin(env as never, "amy@example.com"), false);
  assert.match(audits().at(-1).detail, /ถอดสิทธิ์แอดมิน: amy@example.com/);
  // ถูกถอดแล้วใช้หน้าแอดมินไม่ได้
  assert.equal((await as("u-amy")("GET", "/api/admin/admins")).status, 403);
});

test("ต้องเหลือแอดมินอย่างน้อย 1 คน · แอดมินเก่าที่ไม่อยู่ในรายชื่อหลักถอดได้", async () => {
  env.ADMIN_EMAILS = "";
  raw.prepare("UPDATE users SET role = 'admin' WHERE id = 'u-amy'").run();
  const boss = as("u-boss");
  const list = await boss("GET", "/api/admin/admins");
  assert.deepEqual(list.body.admins.map((x: any) => x.source).sort(), ["existing", "existing"]);
  assert.equal((await boss("POST", "/api/admin/admins/revoke", { email: "amy@example.com" })).status, 200);
  raw.prepare("UPDATE users SET role = 'admin' WHERE id = 'u-amy'").run();
  raw.prepare("UPDATE users SET role = 'customer' WHERE id = 'u-boss'").run();
  // เหลือ amy คนเดียว: ถอดตัวเองไม่ได้อยู่แล้ว (ทางเดียวที่จะเหลือ 0)
  assert.equal((await as("u-amy")("POST", "/api/admin/admins/revoke", { email: "amy@example.com" })).status, 409);
});

test("บันทึกการกระทำ: path /admins = admin_roles", () => {
  assert.equal(auditKind("POST", "/api/admin/admins")?.kind, "admin_roles");
  assert.equal(auditKind("POST", "/api/admin/admins/revoke")?.kind, "admin_roles");
  assert.equal(auditKind("GET", "/api/admin/admins/check"), null);
});
