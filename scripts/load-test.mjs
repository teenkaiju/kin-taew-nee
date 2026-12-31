// จำลองลูกค้าหลายคนสั่งอาหารและแชทพร้อมกัน บนหลังบ้านในเครื่องเท่านั้น (ข้อมูลจำลอง)
//   bash scripts/ci-shop-backend.sh && node scripts/load-test.mjs
// ผลใช้หาจุดที่ช้าและจุดที่ล้ม ไม่ใช่ตัวเลขของเว็บจริง · ห้ามยิงเว็บจริง
import { execFileSync } from "node:child_process";
import { writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const BASE = "http://localhost:8787/api";
const LEVELS = [10, 50, 100];
const SECONDS = 10;
const run = Date.now().toString(36);
const token = (i) => `load-${run}-${i}`;

// ลูกค้าจำลองพร้อม session ลงฐานในเครื่องตรง ๆ (--local)
const users = Array.from({ length: Math.max(...LEVELS) }, (_, i) => i);
const sql = join(tmpdir(), `load-${run}.sql`);
writeFileSync(
  sql,
  users
    .map(
      (i) =>
        `INSERT INTO users (id, email, name, nickname, terms_version, created_at) VALUES ('${token(i)}', '${token(i)}@example.invalid', 'ลูกค้า ${i}', 'ล${i}', '2026-12-11', unixepoch());
INSERT INTO sessions (id, user_id, expires_at, via) VALUES ('${token(i)}', '${token(i)}', unixepoch() + 3600, 'google');`
    )
    .join("\n")
);
execFileSync("npx", ["wrangler", "d1", "execute", "kin-taew-nee", "--local", "-c", "wrangler.ci.jsonc", "--file", sql], { stdio: "pipe" });
rmSync(sql);

const stats = {};
async function call(name, i, path, body) {
  const t0 = performance.now();
  let status = 0;
  let data = null;
  try {
    const r = await fetch(BASE + path, {
      method: body ? "POST" : "GET",
      headers: { "X-Client": "app", Authorization: `Bearer ${token(i)}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    });
    status = r.status;
    data = await r.json().catch(() => null);
  } catch {
    // ต่อไม่ได้หรือเกิน 30 วินาที = นับว่าล้ม
  }
  const s = (stats[name] ??= { ms: [], bad: {} });
  s.ms.push(performance.now() - t0);
  if (status < 200 || status >= 300) {
    const why = `${status} ${data?.error ?? ""}`.trim();
    s.bad[why] = (s.bad[why] ?? 0) + 1;
  }
  return data;
}

const { shops } = await (await fetch(`${BASE}/shops`)).json();
const menus = [];
for (const shop of shops.filter((s) => s.is_open)) {
  const d = await (await fetch(`${BASE}/shops/${shop.id}`)).json();
  const item = (d.menu ?? d.items ?? []).find((m) => m.available && !(m.options?.length > 0));
  if (item) menus.push({ shopId: shop.id, itemId: item.id });
}
if (!menus.length) throw new Error("ไม่มีร้านเปิดที่สั่งได้ในข้อมูลจำลอง");

const at = (list, p) => Math.round(list[Math.min(list.length - 1, Math.floor(list.length * p))] ?? 0);
for (const n of LEVELS) {
  for (const k of Object.keys(stats)) delete stats[k];
  const end = Date.now() + SECONDS * 1000;
  const t0 = Date.now();
  await Promise.all(
    users.slice(0, n).map(async (i) => {
      const { shopId, itemId } = menus[i % menus.length];
      const made = await call("สั่งอาหาร", i, "/orders", { shopId, method: "pickup", items: [{ id: itemId, qty: 1 }], payMethod: "promptpay" });
      const id = made?.id ?? made?.order?.id;
      while (Date.now() < end) {
        await call("หน้าแรก", i, "/shops");
        await call("ออเดอร์ของฉัน", i, "/orders");
        if (!id) continue;
        await call("ส่งแชท", i, `/orders/${id}/messages`, { body: "ถึงคิวหรือยังครับ" });
        await call("อ่านแชท", i, `/orders/${id}/messages`);
      }
    })
  );
  const secs = (Date.now() - t0) / 1000;
  const total = Object.values(stats).reduce((a, s) => a + s.ms.length, 0);
  console.log(`\n${n} คนพร้อมกัน (ยิงต่อเนื่องไม่หยุดพัก): ${Math.round(total / secs)} คำขอต่อวินาที`);
  for (const [name, s] of Object.entries(stats)) {
    s.ms.sort((a, b) => a - b);
    const bad = Object.entries(s.bad)
      .map(([w, c]) => `${w} × ${c}`)
      .join(", ");
    console.log(`  ${name}: ${s.ms.length} ครั้ง · ครึ่งหนึ่งเร็วกว่า ${at(s.ms, 0.5)} ms · 95% เร็วกว่า ${at(s.ms, 0.95)} ms${bad ? ` · ไม่ผ่าน ${bad}` : ""}`);
  }
}
