/** เว็บกลาง /web และโพสต์ที่แอดมินเขียน */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { makeD1 } from "./helpers/d1.ts";
import worker from "../../worker/index.ts";
import { sessionHash } from "../../worker/services/auth.ts";
import { cleanPost, isPostUrl } from "../../shared/site-posts.ts";
import { notebook } from "../../worker/site/notes.ts";

const ADMIN = "https://kin-taew-nee-admin.kintaewnee.workers.dev";
const CUS = "https://kin-taew-nee.kintaewnee.workers.dev";
const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
let raw: ReturnType<typeof makeD1>["raw"];
let env: Record<string, unknown>;
const sec = () => Math.floor(Date.now() / 1000);

beforeEach(async () => {
  const db = makeD1();
  raw = db.raw;
  env = { DB: db.d1, APP_URL: CUS, ADMIN_EMAILS: "", DEV_LOGIN: "false" };
  for (const [u, role] of [
    ["adm", "admin"],
    ["cus", "customer"],
  ]) {
    raw.prepare("INSERT INTO users (id, email, name, role, created_at) VALUES (?, ?, ?, ?, ?)").run(u, `${u}@x.co`, u, role, sec());
    raw.prepare("INSERT INTO sessions (id, user_id, expires_at, via) VALUES (?, ?, ?, 'google')").run(await sessionHash(`t-${u}`), u, sec() + 80 * 86400);
  }
});

const get = async (path: string, init: RequestInit = {}) => {
  const r = await worker.fetch(new Request(CUS + path, init) as never, env as never, ctx);
  return { status: r.status, headers: r.headers, html: await r.text() };
};
async function admin(method: string, path: string, body?: unknown, want = 200, who = "adm") {
  const r = await worker.fetch(
    new Request(`${ADMIN}/api/admin${path}`, {
      method,
      headers: { Cookie: `ktn_sid=t-${who}`, Origin: ADMIN, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    }) as never,
    env as never,
    ctx
  );
  const text = await r.text();
  assert.equal(r.status, want, `${method} ${path}: ${text}`);
  return JSON.parse(text) as Record<string, any>;
}
const post = (over: object = {}) => ({
  title: "ข่าวใหม่",
  slug: "new-post",
  excerpt: "",
  category: "update",
  cover_key: null,
  cover_big: "",
  cover_small: "",
  pinned: false,
  blocks: [{ t: "p", text: "เนื้อหา" }],
  ...over,
});
async function create(over: object = {}) {
  const { id } = await admin("POST", "/posts");
  const { post: p } = await admin("GET", `/posts/${id}`);
  await admin("PUT", `/posts/${id}`, { ...post(over), base: p.updated_at });
  return id as string;
}

test("ทุกหน้าเปิดได้ มีหมายเหตุ และลิงก์หมายเหตุชี้ถูกข้อ", async () => {
  for (const p of ["/web", "/web/shops", "/web/apps", "/web/news"]) {
    const r = await get(p);
    assert.equal(r.status, 200, p);
    assert.match(r.headers.get("Content-Security-Policy")!, /script-src 'self'/);
    assert.ok(!/undefined|NaN|\[object/.test(r.html), p);
    for (const [, id] of r.html.matchAll(/href="#(n-[a-z]+)"/g)) assert.ok(r.html.includes(`id="${id}"`), `${p} #${id}`);
  }
  // ทุกแอปมีลิงก์จากเว็บกลาง รวมหน้าเติม Token
  for (const p of ["/web/apps", "/web/shops", "/web"]) assert.match((await get(p)).html, /href="https:\/\/[^"]+\/shop\/tokens"/, p);
  assert.equal((await get("/web/")).headers.get("Location"), "/web");
  assert.equal((await get("/web/nothing")).status, 404);
  assert.equal((await get("/web", { method: "POST" })).status, 405);
});

test("หมายเหตุใช้ฟรีมาจากค่าที่ตั้งในระบบ · ตั้งเป็น 0 แล้วไม่มีคำว่าฟรี", async () => {
  const at = Date.UTC(2026, 11, 27) / 1000;
  const n = notebook({ free: 3, grace: 7, now: at, billing: true });
  n.ref("free");
  const html = n.render();
  assert.match(html, /ใช้ฟรีถึงสิ้นเดือน มี\.ค\. 2570/);
  assert.match(html, /เดือนแรกที่คิดค่าบริการคือ เม\.ย\. 2570/);
  assert.match(html, /วันที่ 1 พ\.ค\. 2570/);
  assert.match(html, /เวลาจ่าย 7 วัน/);
  assert.doesNotMatch(html, /ยังไม่เริ่มเก็บ/);
  assert.match((await get("/web/shops")).html, /ตอนนี้ยังไม่เริ่มเก็บค่าบริการ/);
  const shops = async () => (await get("/web/shops")).html;
  assert.match(await shops(), /ใช้ฟรี 3 เดือน/);
  raw.prepare("INSERT INTO platform_settings (key, value) VALUES ('free_months', '0') ON CONFLICT(key) DO UPDATE SET value = '0'").run();
  assert.doesNotMatch(await shops(), /ใช้ฟรี/);
});

test("ร่างและโพสต์ที่ยังไม่ถึงเวลาไม่ขึ้นเว็บ", async () => {
  const id = await create();
  assert.equal((await get("/web/news/new-post")).status, 404);
  await admin("POST", `/posts/${id}/publish`, { publish_at: sec() + 3600 });
  assert.equal((await get("/web/news/new-post")).status, 404);
  assert.ok(!(await get("/web/news")).html.includes("ข่าวใหม่"));
  raw.prepare("UPDATE site_posts SET publish_at = ? WHERE id = ?").run(sec() - 5, id);
  assert.equal((await get("/web/news/new-post")).status, 200);
  assert.ok((await get("/web")).html.includes("ข่าวใหม่"));
  await admin("POST", `/posts/${id}/unpublish`);
  assert.equal((await get("/web/news/new-post")).status, 404);
});

test("ข้อความในโพสต์ถูก escape และลิงก์ต้องเป็น https หรือหน้าในเว็บ", async () => {
  const id = await create({ title: '<img src=x onerror="1">', blocks: [{ t: "p", text: "<script>alert(1)</script>" }] });
  await admin("POST", `/posts/${id}/publish`);
  const { html } = await get("/web/news/new-post");
  assert.ok(!html.includes("<script>alert") && !html.includes("<img src=x"));
  for (const u of ["javascript:alert(1)", "//evil.co", "http://a.co", 'https://a.co/"x', "/\\evil.co"]) assert.equal(isPostUrl(u), false, u);
  assert.equal(isPostUrl("/web/shops") && isPostUrl("https://a.co/b?c=1"), true);
  assert.ok("error" in cleanPost(post({ blocks: [{ t: "btn", text: "a", url: "javascript:1" }] })));
  assert.ok("error" in cleanPost(post({ blocks: [{ t: "img", key: "slips/abc.webp", alt: "" }] })));
});

test("บันทึกชนกัน ที่อยู่ซ้ำ โพสต์ว่าง และคนที่ไม่ใช่แอดมิน", async () => {
  const id = await create();
  await admin("PUT", `/posts/${id}`, { ...post(), base: 1 }, 409);
  const { id: b } = await admin("POST", "/posts");
  const { post: p } = await admin("GET", `/posts/${b}`);
  await admin("PUT", `/posts/${b}`, { ...post(), base: p.updated_at }, 409);
  await admin("POST", `/posts/${b}/publish`, {}, 409);
  await admin("POST", `/posts/${id}/publish`);
  await admin("DELETE", `/posts/${id}`, undefined, 409);
  await admin("GET", "/posts", undefined, 403, "cus");
});

test("ชื่อเจ้าของเครื่องหมายการค้าและอีเมลมาจากที่แอดมินกรอก", async () => {
  assert.ok(!(await get("/web")).html.includes("mailto:"));
  await admin("PUT", "/site-info", { owner: "บริษัท ตัวอย่าง <จำกัด>", email: "hi@example.com", press: "" });
  const { html } = await get("/web");
  assert.ok(html.includes("บริษัท ตัวอย่าง &lt;จำกัด&gt;") && html.includes("mailto:hi@example.com"));
  await admin("PUT", "/site-info", { owner: "", email: "ไม่ใช่อีเมล", press: "" }, 400);
});
