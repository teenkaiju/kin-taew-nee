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
  customer: ["/", "/spin", "/orders", "/o/ci-u2", "/o/ci-o2", "/chats", "/chat/ci-u2", "/account", "/account/favorites", "/account/addresses", "/s/demo-shop-4", "/s/demo-shop-4#delivery", "/s/demo-shop-4#code", "/s/demo-shop-1#info", "PAY", "/o/ci-u1/problem", "/notifications", "/login"],
  shop: ["/shop", "/shop/chat", "/shop/chat?chat=ci-o2", "/shop/menu", "/shop/more", "/shop/refunds", "/shop/problems", "/shop/reviews", "/shop/promos", "/shop/discounts", "/shop/report", "/shop/payback", "/shop/tokens", "/shop/staff", "/shop/settings", "/shop/holidays", "/shop/tables", "/shop/support", "/shop/notifications"],
  admin: ["/admin", "/admin/shops", "/admin/banners", "/admin/topups", "/admin/disputes", "/admin/problems", "/admin/support", "/admin/orders", "/admin/all-shops", "/admin/users", "/admin/broadcast", "/admin/billing", "/admin/codes", "/admin/invite", "/admin/payback", "/admin/alerts", "/admin/system", "/admin/audit", "/admin/admins", "/admin/settings"],
};
const who = { customer: { as: "customer", email: "1234", password: "1234" }, shop: { as: "shop", email: "shop1", password: "1234" }, admin: { as: "admin" } };
for (const role of only) {
  await size(820, 1180); await send("Page.navigate", { url: B + "/login" }); await sleep(2500);
  console.log(role, await ev(`fetch("/api/auth/demo",{method:"POST",headers:{"content-type":"application/json"},body:'${JSON.stringify(who[role])}'}).then(r=>r.status)`));
  if (role === "customer") await ev(`fetch("/api/shops/demo-shop-4").then(r=>r.json()).then(d=>{const i=d.items.find(x=>!(x.options||[]).length);localStorage.setItem("ktn_cart_demo-shop-4",JSON.stringify({[i.id]:2}))})`);
  let n = 0;
  for (let p of sets[role]) {
    if (p === "PAY") p = "/o/" + (await ev(`fetch("/api/shops/demo-shop-4").then(r=>r.json()).then(d=>fetch("/api/orders",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({shopId:"demo-shop-4",items:[{id:d.items.find(x=>!(x.options||[]).length).id,qty:2}],method:"pickup",payMethod:"promptpay"})})).then(r=>r.json()).then(j=>j.id||JSON.stringify(j))`));
    n++;
    const name = `${role[0]}${String(n).padStart(2, "0")}-${p.replace(/[^a-z0-9]+/gi, "_").slice(1, 30)}`;
    await size(1180, 820); await send("Page.navigate", { url: B + p }); await sleep(4000);
    const click = (x) => ev(`(()=>{const b=[...document.querySelectorAll("button,a")].find(e=>e.offsetParent&&(e.textContent.trim()===${JSON.stringify(x)}||e.getAttribute("aria-label")===${JSON.stringify(x)}));if(b)b.click();return !!b})()`);
    const step = { "#delivery": ["ร้านส่ง"], "#code": ["ใส่โค้ดส่วนลด"], "#info": ["ดูข้อมูลร้านและรีวิว"] }[p.slice(p.indexOf("#"))] ?? [];
    for (const x of step) { if (!(await click(x)) && !(await ev(`(()=>{const b=document.querySelector(".w-about");if(b)b.click();return !!b})()`))) console.log("กดไม่ได้", x); await sleep(2500); }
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
