// วัดเว็บลูกค้าใน Chrome แบบมือถือ (CPU ช้าลง 4 เท่า · เน็ต 60 ms 10 Mbps · API ตอบใน 250 ms)
import { spawn } from "node:child_process";
import fs from "node:fs";
const BASE = "http://localhost:8123";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const chrome = spawn(process.env.CHROME ?? "google-chrome", ["--headless=new", "--remote-debugging-port=9333", "--no-sandbox", "--user-data-dir=" + fs.mkdtempSync("/tmp/ch-"), "--window-size=390,844", "about:blank"], { stdio: ["ignore", "ignore", fs.openSync("/tmp/chrome.log", "w")] });
let ver;
for (let i = 0; i < 130 && !ver; i++) ver = await fetch("http://127.0.0.1:9333/json/version").then((r) => r.json()).catch(() => sleep(300).then(() => null));
if (!ver) { console.log(fs.readFileSync("/tmp/chrome.log", "utf8").slice(-3000)); process.exit(1); }
console.log(ver.Browser);
const tab = await (await fetch("http://127.0.0.1:9333/json/new?about:blank", { method: "PUT" })).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const waits = new Map(), subs = [];
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id) (m.error ? waits.get(m.id)[1](new Error(JSON.stringify(m.error))) : waits.get(m.id)[0](m.result)), waits.delete(m.id);
  else subs.forEach((f) => f(m));
};
setTimeout(async () => { console.log("ค้างเกิน 5 นาที"); try { fs.writeFileSync(`${process.env.OUT}/stuck.png`, Buffer.from((await Promise.race([send("Page.captureScreenshot"), new Promise((_, r) => setTimeout(r, 5000))])).data, "base64")); console.log(await Promise.race([ev("location.href+document.body.innerText.slice(0,600)"), new Promise((_, r) => setTimeout(r, 5000))])); } catch (e) { console.log("หน้าไม่ตอบ", String(e)); } process.exit(1); }, 300000).unref();
const send = (method, params = {}) => new Promise((a, b) => (waits.set(++id, [a, b]), ws.send(JSON.stringify({ id, method, params }))));
const ev = async (expression) => {
  const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
};
await send("Page.enable"); await send("Runtime.enable"); await send("Network.enable");
await send("Network.setBlockedURLs", { urls: ["*fonts.googleapis.com*", "*fonts.gstatic.com*"] });
await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 3, mobile: true });
await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
await send("Emulation.setCPUThrottlingRate", { rate: 4 });
await send("Network.emulateNetworkConditions", { offline: false, latency: 60, downloadThroughput: 1250000, uploadThroughput: 625000 });
await send("Page.addScriptToEvaluateOnNewDocument", { source: `
  try { localStorage.setItem("ktn_welcome","1"); localStorage.setItem("ktn_signed_in","1"); } catch {}
  window.__seen = {};
  window.__watch = (sel, key) => new Promise((res) => { const t0 = performance.now(); const f = () => document.querySelector(sel) ? res(Math.round(performance.now()-t0)) : requestAnimationFrame(f); f(); });
  window.__boot = new Promise((res) => { const f = () => document.querySelector(".shop-card") ? res(Math.round(performance.now())) : requestAnimationFrame(f); requestAnimationFrame(f); });
  window.__frames = () => { const a = []; let on = true, last = performance.now(); const f = (t) => { a.push(t - last); last = t; if (on) requestAnimationFrame(f); }; requestAnimationFrame((t) => { last = t; requestAnimationFrame(f); }); return () => { on = false; return a; }; };
  window.__lt = []; try { new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__lt.push(Math.round(e.duration)))).observe({ type: "longtask", buffered: true }); } catch {}
`});
const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const pct = (a, p) => +[...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))].toFixed(1);
const reset = () => fetch(BASE + "/__reset");
const log = async () => (await fetch(BASE + "/__log")).json();
const nav = async (u) => { const p = new Promise((r) => { const f = (m) => m.method === "Page.loadEventFired" && (subs.splice(subs.indexOf(f), 1), r()); subs.push(f); }); await send("Page.navigate", { url: u }); await p; };
const click = (sel) => ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)}); if(!e) throw new Error("not found: "+${JSON.stringify(sel)}); e.click(); return 1})()`);
const shot = async (n) => fs.writeFileSync(`${process.env.OUT}/${n}.png`, Buffer.from((await send("Page.captureScreenshot")).data, "base64"));
const out = {};
const add = (k, v) => (console.log(k, v), (out[k] ??= []).push(v));
let events = [];
subs.push((m) => m.method === "Tracing.dataCollected" && events.push(...m.params.value));
async function traced(fn) {
  events = [];
  await send("Tracing.start", { transferMode: "ReportEvents", traceConfig: { includedCategories: ["disabled-by-default-devtools.timeline.frame", "devtools.timeline.frame", "devtools.timeline", "input"] } });
  await fn();
  const done = new Promise((r) => { const f = (m) => m.method === "Tracing.tracingComplete" && (subs.splice(subs.indexOf(f), 1), r()); subs.push(f); });
  await send("Tracing.end"); await done;
  const n = (k) => events.filter((e) => e.name === k).length;
  return { dropped: n("DroppedFrame"), drawn: n("DrawFrame"), touch: events.filter((e) => e.name === "EventDispatch" && e.args?.data?.type === "touchmove").length };
}
const R = Number(process.env.ROUNDS ?? 5);
for (let i = 0; i < R; i++) {
  await send("Network.clearBrowserCache");
  await send("Storage.clearDataForOrigin", { origin: BASE, storageTypes: "service_workers,cache_storage,local_storage" });
  await nav("about:blank");
  await nav(BASE + "/");
  add("เปิดครั้งแรก เห็นรายการร้าน (ms)", await ev("window.__boot"));
  await sleep(600);
  // เลื่อนทันทีหลังเปิด (ช่วงที่เคยโหลดหน้ารองทั้งหมดพร้อมกัน)
  for (const [name, y, dist] of [["หลังเปิดทันที", 700, 900], ["หน้าแรก", 700, 4200], ["ขึ้นบน", 200, -4600], ["เริ่มที่แบนเนอร์ (เฉียง)", 480, 1400]]) {
    if (name.startsWith("เริ่ม")) { await ev("scrollTo(0,0)"); await sleep(400); }
    await ev("window.__stop = window.__frames(); window.__lt.length = 0; window.__bt = getComputedStyle(document.querySelector('.banner-track')??document.body).transform; 1");
    const tr = await traced(() => send("Input.synthesizeScrollGesture", { x: 195, y, yDistance: -dist, xDistance: name.startsWith("เริ่ม") ? -40 : 0, speed: 2200, gestureSourceType: "touch", preventFling: true }));
    const f = await ev("window.__stop()");
    const lt = await ev("window.__lt.slice()");
    add(`เลื่อน ${name}: เฟรมช้าสุด (ms)`, pct(f, 1)); add(`เลื่อน ${name}: p95 (ms)`, pct(f, 0.95));
    add(`เลื่อน ${name}: เฟรมที่หาย`, tr.dropped); add(`เลื่อน ${name}: touchmove ที่ JS ต้องตอบ`, tr.touch); add(`เลื่อน ${name}: งานยาวรวม (ms)`, lt.reduce((s, x) => s + x, 0));
    await sleep(500);
  }
  if (!i) await shot("home");
  // เข้าร้าน แล้วกลับ
  await ev("scrollTo(0, 1800)"); await sleep(300);
  const y0 = await ev("Math.round(scrollY)");
  await reset();
  await ev(`(()=>{const c=[...document.querySelectorAll(".shop-card-wrap:not([data-x]) .shop-card")].find(e=>e.getBoundingClientRect().top>150); window.__p=Promise.all([window.__watch(".shop-info h1"),window.__watch(".list-row")]); c.click(); return 1})()`);
  const [name, menu] = await ev("window.__p");
  add("เข้าร้าน เห็นชื่อร้าน (ms)", name); add("เข้าร้าน เห็นเมนู (ms)", menu);
  await sleep(500);
  if (!i) { await shot("shop"); await ev(`document.querySelector(".map-canvas")?.scrollIntoView({block:"center"})`); await sleep(6000); await shot("map"); await ev("scrollTo(0,0)"); await sleep(300); }
  await ev(`(()=>{document.querySelector(".cover-wrap .back").click(); return new Promise(r=>setTimeout(r,0)).then(()=>{window.__p=window.__watch(".home-hero ~ .stack .shop-card, .phone-body > .stack .shop-card")})})()`);
  add("กลับจากร้าน เห็นรายการร้าน (ms)", await ev("window.__p"));
  await sleep(700);
  add("กลับจากร้าน ตำแหน่งเลื่อนห่างจากเดิม (px)", Math.abs((await ev("Math.round(scrollY)")) - y0));
  // สลับแท็บ
  await click('.cust-tabbar a[href="/orders"]');
  add("แท็บออเดอร์ครั้งแรก (ms)", await ev('window.__watch(".ord-card, .ord-row")'));
  await sleep(600);
  await click('.cust-tabbar a[href="/"]');
  add("กลับแท็บหน้าแรก เห็นรายการร้าน (ms)", await ev('window.__watch(".shop-card")'));
  await sleep(500);
  await click('.cust-tabbar a[href="/orders"]');
  add("แท็บออเดอร์ครั้งที่สอง (ms)", await ev('window.__watch(".ord-card, .ord-row")'));
  await sleep(300);
  // เปิดซ้ำ (มีแคช)
  await nav("about:blank"); await reset(); await nav(BASE + "/");
  add("เปิดซ้ำ เห็นรายการร้าน (ms)", await ev("window.__boot"));
  await sleep(1500);
  const l = await log();
  add("เปิดซ้ำ คำขอไฟล์เว็บ", l.filter((x) => !x.p.startsWith("/api/")).length); add("เปิดซ้ำ คำขอ API", l.filter((x) => x.p.startsWith("/api/") && !x.p.startsWith("/api/img")).length);
}
const table = Object.entries(out).map(([k, v]) => `| ${k} | ${med(v)} | ${v.join(", ")} |`).join("\n");
fs.writeFileSync(`${process.env.OUT}/web.md`, `| วัด | กลาง | ทุกครั้ง |\n|---|---|---|\n${table}\n`);
console.log(table);
chrome.kill(); process.exit(0);
