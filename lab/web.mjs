// lab เท่านั้น: เปิดทุกหน้าของสามเว็บที่ขนาดแท็บเล็ต ถ่ายภาพ และบอกหน้าที่ล้นแนวนอน
import { spawn } from "node:child_process";
import fs from "node:fs";
const B = "http://localhost:8787", OUT = "out"; fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
spawn("google-chrome", ["--headless=new", "--remote-debugging-port=9334", "--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--user-data-dir=" + fs.mkdtempSync("/tmp/ch-"), "about:blank"], { stdio: "ignore" });
let ok; for (let i = 0; i < 100 && !ok; i++) ok = await fetch("http://127.0.0.1:9334/json/version").catch(() => sleep(300).then(() => null));
const tab = await (await fetch("http://127.0.0.1:9334/json/new?about:blank", { method: "PUT" })).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
let id = 0; const waits = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { waits.get(m.id)(m); waits.delete(m.id); } else if (m.method === "Runtime.exceptionThrown") console.log("EXC", m.params.exceptionDetails.exception?.description?.slice(0, 200)); };
const send = (method, params = {}) => new Promise((r) => (waits.set(++id, r), ws.send(JSON.stringify({ id, method, params })))).then((m) => m.result);
const ev = async (x) => (await send("Runtime.evaluate", { expression: x, awaitPromise: true, returnByValue: true })).result?.value;
const size = (width, height) => send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: true });
await send("Page.enable"); await send("Runtime.enable");
await send("Emulation.setLocaleOverride", { locale: "th-TH" });
await send("Page.addScriptToEvaluateOnNewDocument", { source: `localStorage.setItem("ktn_welcome","1");localStorage.setItem("ktn_signed_in","1");localStorage.setItem("ktn_lang","th");` });
const only = (process.env.ONLY || "customer shop admin").split(" ");
const sets = {
  customer: ["/", "/spin", "/orders", "/chats", "/chat/ci-o2", "/account", "/account/history", "/account/favorites", "/account/addresses", "/account/diet", "/account/settings", "/s/demo-shop-4", "/s/demo-shop-4/checkout", "/o/ci-o2", "/o/ci-o2/receipt", "/notifications", "/login"],
  shop: ["/shop", "/shop/chat", "/shop/chat?chat=ci-o2", "/shop/menu", "/shop/more", "/shop/refunds", "/shop/problems", "/shop/reviews", "/shop/promos", "/shop/discounts", "/shop/report", "/shop/payback", "/shop/tokens", "/shop/staff", "/shop/settings", "/shop/holidays", "/shop/tables", "/shop/support", "/shop/notifications"],
  admin: ["/admin", "/admin/shops", "/admin/banners", "/admin/topups", "/admin/disputes", "/admin/problems", "/admin/support", "/admin/orders", "/admin/all-shops", "/admin/users", "/admin/broadcast", "/admin/billing", "/admin/codes", "/admin/invite", "/admin/payback", "/admin/alerts", "/admin/system", "/admin/audit", "/admin/admins", "/admin/settings"],
};
const who = { customer: { as: "customer", email: "1234", password: "1234" }, shop: { as: "shop", email: "shop1", password: "1234" }, admin: { as: "admin" } };
for (const role of only) {
  await size(820, 1180); await send("Page.navigate", { url: B + "/login" }); await sleep(2500);
  console.log(role, await ev(`fetch("/api/auth/demo",{method:"POST",headers:{"content-type":"application/json"},body:'${JSON.stringify(who[role])}'}).then(r=>r.status)`));
  if (role === "customer") await ev(`fetch("/api/shops/demo-shop-4").then(r=>r.json()).then(d=>{const i=d.items.find(x=>!(x.options||[]).length);localStorage.setItem("ktn_cart_demo-shop-4",JSON.stringify({[i.id]:2}))})`);
  let n = 0;
  for (const p of sets[role]) {
    n++;
    const name = `${role[0]}${String(n).padStart(2, "0")}-${p.replace(/[^a-z0-9]+/gi, "_").slice(1, 30)}`;
    await size(1180, 820); await send("Page.navigate", { url: B + p }); await sleep(4000);
    for (const [s, w, h] of [["-l", 1180, 820], ["-p", 820, 1180]]) {
      await size(w, h); await sleep(900);
      const over = await ev(`(()=>{const w=innerWidth;const o=document.documentElement.scrollWidth;if(o<=w+1)return "";return o+" "+[...document.querySelectorAll("body *")].filter(e=>e.getBoundingClientRect().right>w+2&&getComputedStyle(e).position!=="fixed").slice(0,3).map(e=>e.tagName+"."+e.className).join(" | ")})()`);
      if (over) console.log("ล้น", name + s, over);
      fs.writeFileSync(`${OUT}/${name}${s}.png`, Buffer.from((await send("Page.captureScreenshot")).data, "base64"));
    }
  }
}
if (only.includes("customer")) { let n = 0; for (const p of ["/", "/orders", "/account", "/s/demo-shop-4", "/s/demo-shop-4/checkout", "/o/ci-o2", "/notifications"]) { await size(390, 844); await send("Page.navigate", { url: B + p }); await sleep(3500); fs.writeFileSync(`${OUT}/m${++n}.png`, Buffer.from((await send("Page.captureScreenshot")).data, "base64")); } }
process.exit(0);
