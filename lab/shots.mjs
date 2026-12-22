import { chromium } from "playwright-core";
import fs from "node:fs";
const B = "http://localhost:8787", part = process.env.PART, dir = `shots/web${part}`;
fs.mkdirSync(dir, { recursive: true });
const br = await chromium.launch({ channel: "chrome" });
const wide = part === "4";
const ctx = await br.newContext({ viewport: wide ? { width: 1100, height: 800 } : { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: !wide, isMobile: !wide, locale: "th-TH", timezoneId: "Asia/Bangkok", serviceWorkers: "block", geolocation: { latitude: 13.8195, longitude: 100.5142 }, permissions: ["geolocation"] });
await ctx.addInitScript(() => { try { localStorage.setItem("ktn_lang", "th"); } catch {} });
const p = await ctx.newPage();
let now = "", fail = 0;
p.on("pageerror", (e) => { fail = 1; console.log("PAGEERROR", now, e.message.slice(0, 300)); });
p.on("console", (m) => m.type() === "error" && console.log("CONSOLE", now, m.text().slice(0, 200)));
const shot = async (n, full) => { now = n; await p.waitForTimeout(500); await p.screenshot({ path: `${dir}/${n}.png`, fullPage: !!full });
  const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (over > 1) console.log("OVERFLOW", n, over); };
const go = async (u, n, full) => { now = u; await p.goto(B + u, { waitUntil: "load" }); await p.waitForTimeout(1600); if (n) await shot(n, full); };
const tap = async (name, role = "button") => { try { await p.getByRole(role, { name }).first().click({ timeout: 5000 }); await p.waitForTimeout(700); } catch (e) { fail = 1; console.log("NOTFOUND", now, String(name), e.message.split("\n")[0]); } };
const login = async () => { await go("/"); const s = await p.evaluate(async () => (await fetch("/api/auth/demo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ as: "customer", email: "1234", password: "1234" }) })).status); console.log("login", s); };
if (part === "1") {
  await go("/", "00-welcome"); await go("/login", "01-login"); await p.getByRole("button", { name: "EN", exact: true }).click(); await shot("01b-login-en"); await p.getByRole("button", { name: "ไทย" }).click(); await go("/orders", "02-out-orders");
  await login(); await go("/", "03-home"); await tap(/ตัวกรอง/); await shot("04-filter"); await go("/", "05-home-full", true);
  await go("/search", "06-search"); await go("/search?q=" + encodeURIComponent("ข้าวผัด"), "07-search-found");
  await go("/spin", "08-spin"); await tap("เขย่าเลย"); await p.waitForTimeout(900); await shot("09-spin-got"); await tap(/ตัวกรอง/); await shot("10-spin-filter");
}
if (part === "2") {
  await login(); await go("/orders", "20-orders"); await tap("ที่ผ่านมา", "tab"); await shot("21-past"); await tap(/ให้คะแนน/); await shot("22-review0"); await tap("5 ดาว", "radio"); await tap("อร่อย"); await shot("23-review");
  await go("/o/ci-p1", "24-pay"); await go("/o/ci-p2", "25-ready"); await go("/orders"); await tap(/ข้าวมันไก่ป้าแดง/, "link"); await p.waitForTimeout(6500); await shot("26-track", true);
  await go("/o/ci-p4", "27-refund", true); await go("/chats", "28-chats"); await go("/chat/ci-p2", "29-room"); await go("/notifications", "30-noti");
  await go("/account", "31-account", true); await go("/account", "31b-account"); await go("/account/settings", "32-settings", true); await tap(/ออกจากระบบ/); await shot("33-logout");
}
if (part === "3") {
  await login(); await go("/s/demo-shop-4", "40-shop"); await go("/s/demo-shop-4", "41-shop-full", true);
  await tap(/^ไข่เจียวหมูสับ/); await shot("42-item"); await tap(/ใส่ตะกร้า/); await shot("43-shop-cart"); await p.mouse.wheel(0, 500); await shot("44-shop-scrolled");
  await tap(/ดูตะกร้า/, "link"); await p.waitForTimeout(1200); await shot("45-cart"); await shot("46-cart-full", true); await tap("ร้านส่ง", "tab"); await shot("47-cart-delivery", true); await tap(/เลือก|เปลี่ยน/); await p.waitForTimeout(3000); await shot("48-address");
  await go("/s/demo-shop-1/checkout", "49-cart-empty"); await go("/account/favorites", "50-fav"); await go("/account/addresses", "51-addresses"); await go("/account/history", "52-history"); await go("/o/ci-p3/receipt", "53-receipt"); await go("/o/ci-p2/problem", "54-problem"); await go("/account/profile", "55-profile"); await go("/terms", "56-terms");
}
if (part === "4") {
  await login(); for (const [u, n] of [["/", "60-w-home"], ["/s/demo-shop-4", "61-w-shop"], ["/orders", "62-w-orders"], ["/o/ci-p2", "63-w-ready"], ["/chat/ci-p2", "64-w-room"], ["/spin", "65-w-spin"], ["/account", "66-w-account"], ["/s/demo-shop-4/checkout", "67-w-cart"], ["/o/ci-p1", "68-w-pay"], ["/account/history", "69-w-history"]]) await go(u, n);
}
if (part === "5") {
  const { execSync } = await import("node:child_process");
  const sql = (q) => execSync(`npx wrangler d1 execute kin-taew-nee --local -c wrangler.ci.jsonc --command "${q}"`, { stdio: "pipe" });
  await ctx.addInitScript(() => { window.__s = []; const f = window.fetch; window.fetch = (u, ...a) => { if (String(u).includes("/sounds/")) window.__s.push("load " + u); return f(u, ...a); };
    const st = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...a) { window.__s.push("start " + this.buffer.duration.toFixed(2) + "s"); return st.apply(this, a); }; });
  const heard = async (n) => { const h = await p.evaluate(() => window.__s); console.log("SOUND", n, JSON.stringify(h)); if (!h.some((x) => x.startsWith("start"))) { fail = 1; console.log("NOSOUND", n); } };
  await login();
  await go("/spin"); await tap("เขย่าเลย"); await p.waitForTimeout(1500); await heard("shake");
  await go("/orders"); await tap(/ข้าวมันไก่ป้าแดง/, "link"); await p.waitForTimeout(1500); const id = p.url().split("/").pop();
  await p.mouse.click(195, 300); sql(`UPDATE orders SET status = 'ready', ready_at = unixepoch(), updated_at = unixepoch() WHERE id = '${id}'`); await p.waitForTimeout(9000); await heard("ready"); await shot("70-became-ready");
  await go("/o/ci-p1"); await p.mouse.click(195, 300); fs.writeFileSync("/tmp/bad.png", fs.readFileSync(`${dir}/70-became-ready.png`));
  await p.locator('input[type=file]').first().setInputFiles("/tmp/bad.png"); await p.waitForTimeout(5000); await heard("slip error"); await shot("71-slip-error");
  await go("/account/settings"); await tap("เสียงในแอป", "switch"); await tap("เสียงในแอป", "switch"); await p.waitForTimeout(1500); await heard("settings");
  // สั่งจริงจนถึงหน้าจ่าย
  await go("/s/demo-shop-4"); await tap(/^เพิ่ม ข้าวผัดหมู/); const add = p.getByRole("button", { name: /ใส่ตะกร้า/ }); if (await add.count()) await add.click(); await p.waitForTimeout(600); await tap(/ดูตะกร้า/, "link"); await p.waitForTimeout(1500); await tap("ไปจ่ายเงิน"); await p.waitForTimeout(3500); console.log("ORDERED", p.url()); await shot("72-ordered");
  // ดึงลงเพื่อโหลดใหม่
  await go("/orders"); const c = await ctx.newCDPSession(p); const t = (type, y) => c.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: 195, y }] });
  await t("touchStart", 200); for (let y = 220; y <= 420; y += 20) await t("touchMove", y); await p.screenshot({ path: `${dir}/73-pull.png` }); await t("touchEnd"); await p.waitForTimeout(300); await p.screenshot({ path: `${dir}/74-pull-busy.png` }); await p.waitForTimeout(1500); await shot("75-pull-done");
}
await br.close(); process.exit(fail);
