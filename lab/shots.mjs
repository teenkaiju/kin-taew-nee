import { chromium } from "playwright-core";
import fs from "node:fs";
const B = "http://localhost:8787";
const br = await chromium.launch({ channel: "chrome" });
let fail = 0;
async function open(dir, wide, as, email, dark) {
  fs.mkdirSync(`shots/${dir}`, { recursive: true });
  const ctx = await br.newContext({ viewport: wide ? { width: 1280, height: 860 } : { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: !wide, isMobile: !wide, colorScheme: dark ? "dark" : "light", locale: "th-TH", timezoneId: "Asia/Bangkok", serviceWorkers: "block" });
  await ctx.addInitScript(() => { try { localStorage.setItem("ktn_lang", "th"); } catch {} });
  const p = await ctx.newPage(); let now = "";
  p.on("pageerror", (e) => { fail = 1; console.log("PAGEERROR", dir, now, e.message.slice(0, 300)); });
  p.on("console", (m) => m.type() === "error" && console.log("CONSOLE", dir, now, m.text().slice(0, 200)));
  const shot = async (n, full) => { now = n; await p.waitForTimeout(500); await p.screenshot({ path: `shots/${dir}/${n}.png`, fullPage: !!full });
    const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (over > 1) console.log("OVERFLOW", dir, n, over); };
  const go = async (u, n, full) => { now = u; await p.goto(B + u, { waitUntil: "load" }); await p.waitForTimeout(1800); if (n) await shot(n, full); };
  const tap = async (name, role = "button") => { try { await p.getByRole(role, { name }).first().click({ timeout: 5000 }); await p.waitForTimeout(900); } catch (e) { fail = 1; console.log("NOTFOUND", dir, now, String(name), e.message.split("\n")[0]); } };
  await go("/");
  console.log("login", as, await p.evaluate(async ([as, email]) => (await fetch("/api/auth/demo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ as, email, password: "1234" }) })).status, [as, email]));
  return { p, go, tap, shot };
}
{
  const { p, go, tap, shot } = await open("web", false, "customer", "1234");
  await go("/chats", "10-chats"); await tap(/ทีมงานกินแถวนี้/, "link"); await shot("11-team");
  await p.getByPlaceholder(/ทีมงาน/).fill("ขอบคุณค่ะ"); await tap(/ส่ง/); await p.waitForTimeout(900); await shot("12-team-sent");
  await go("/chat/team?about=C112", "13-team-about"); await go("/notifications", "14-noti");
  await go("/orders"); await tap("ที่ผ่านมา", "tab"); await tap(/ให้คะแนน/); await tap("4 ดาว", "radio"); await tap("อร่อย"); await tap("เร็ว"); await shot("15-review"); await tap("ส่งรีวิว"); await p.waitForTimeout(900);
  await go("/o/ci-p3", "16-reviewed", true); await go("/account/reviews", "17-my-reviews"); await go("/s/demo-shop-1", "18-shop-reviews", true); await go("/account", "19-account", true);
}
{
  const { go, tap, shot } = await open("webwide", true, "customer", "1234");
  await go("/chats", "20-chats-w"); await tap(/ทีมงานกินแถวนี้/, "link"); await shot("21-team-w"); await go("/account/reviews", "22-reviews-w");
}
{
  const { go } = await open("webdark", false, "customer", "1234", true); await go("/chat/team", "30-team-dark"); await go("/chats", "31-chats-dark");
}
for (const wide of [true, false]) {
  const { p, go, tap, shot } = await open(wide ? "shopwide" : "shop", wide, "shop", "shop1"); const s = wide ? "-w" : "";
  await go("/shop", "40-orders" + s, true); await go("/shop/report", "42-report" + s, true); await go("/shop/reviews", "43-reviews" + s, true);
  await go("/shop"); for (const r of ["tab", "button"]) { const b = p.getByRole(r, { name: /เสร็จแล้ว|ปิดแล้ว|จบแล้ว/ }); if (await b.count()) { await b.first().click(); await p.waitForTimeout(1200); await shot("41-done" + s, true); break; } }
}
{
  const { go, tap, shot, p } = await open("admin", true, "admin", "1234"); await go("/admin/support", "50-support"); await tap(/^ลูกค้า/); await shot("51-customers"); await go("/admin/support?user=ci-c2", "52-customer-room");
  const f = p.locator("textarea, input[type=text]").last(); await f.fill("ยินดีครับ"); await tap(/^ส่ง/); await shot("53-replied");
}
await br.close(); process.exit(fail);
