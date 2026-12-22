// ลองแผนที่บนเว็บด้วยนิ้วจำลอง: นิ้วเดียวเลื่อนหน้า สองนิ้วซูมแผนที่ ปักหมุดด้วยการเลื่อน
import { spawn } from "node:child_process";
import fs from "node:fs";
const BASE = "http://localhost:8123", OUT = process.env.OUT;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
setTimeout(() => { console.log("นานเกิน 2 นาที"); process.exit(1); }, 170000).unref();
spawn("google-chrome", ["--headless=new", "--remote-debugging-port=9334", "--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--user-data-dir=" + fs.mkdtempSync("/tmp/ch-"), "--window-size=390,844", "about:blank"], { stdio: "ignore" });
let ok; for (let i = 0; i < 100 && !ok; i++) ok = await fetch("http://127.0.0.1:9334/json/version").catch(() => sleep(300).then(() => null));
const tab = await (await fetch("http://127.0.0.1:9334/json/new?about:blank", { method: "PUT" })).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
let id = 0; const waits = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { waits.get(m.id)(m); waits.delete(m.id); } else if (m.method === "Runtime.consoleAPICalled") console.log("console", m.params.type, m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 300)); else if (m.method === "Runtime.exceptionThrown") console.log("EXC", m.params.exceptionDetails.exception?.description?.slice(0, 400)); };
const send = (method, params = {}) => new Promise((r) => (waits.set(++id, r), ws.send(JSON.stringify({ id, method, params })))).then((m) => { if (m.error) console.log(method, m.error); return m.result; });
const ev = async (x) => { const r = await send("Runtime.evaluate", { expression: x, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) console.log("ERR", x.slice(0, 80), r.exceptionDetails.exception?.description?.slice(0, 200)); return r.result?.value; };
const shot = async (n) => fs.writeFileSync(`${OUT}/${n}.png`, Buffer.from((await send("Page.captureScreenshot")).data, "base64"));
const until = async (x, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await ev(x)) return true; await sleep(200); } console.log("ไม่เจอ", x); return false; };
await send("Page.enable"); await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
await send("Browser.grantPermissions", { permissions: ["geolocation"], origin: BASE }); await send("Emulation.setGeolocationOverride", { latitude: 13.8216, longitude: 100.5106, accuracy: 20 });
await send("Emulation.setLocaleOverride", { locale: "th-TH" });
await send("Page.addScriptToEvaluateOnNewDocument", { source: `localStorage.setItem("ktn_welcome","1");localStorage.setItem("ktn_signed_in","1");localStorage.setItem("ktn_lang","th");` });
const box = () => ev(`(()=>{const e=document.querySelector(".map-canvas"); if(!e) return null; e.scrollIntoView({block:"center"}); const r=e.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
const touch = (type, pts) => send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
async function drag(a, b) { await touch("touchStart", a); for (let i = 1; i <= 12; i++) { await touch("touchMove", a.map(([x, y], k) => [x + ((b[k][0] - x) * i) / 12, y + ((b[k][1] - y) * i) / 12])); await sleep(16); } }
for (const u of ["/", "/orders", "/account"]) { await send("Page.navigate", { url: BASE + u }); await until(`document.querySelector(".cust-tabbar")`); await sleep(2500);
  const at = () => ev(`(async()=>{const b=document.querySelector(".cust-tabbar"),o=[];for(const y of [0,300]){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,250));o.push(Math.round(b.getBoundingClientRect().bottom))}return "ขอบล่างแถบ "+o+" จอ "+innerHeight+" หน้าสูง "+document.documentElement.scrollHeight+" "+getComputedStyle(b).position})()`);
  console.log("TAB", u, "แก้แล้ว:", await at()); await ev(`document.querySelector(".cust-tabbar").style.position="relative"`); console.log("TAB", u, "แบบเดิม:", await at()); }
await send("Page.navigate", { url: BASE + process.env.SHOP });
await until(`document.querySelector(".list-row")`); await box(); await until(`document.querySelector(".maplibregl-canvas")`); await sleep(5000);
let c = await box(); console.log("ข้อความในกล่อง:", await ev(`document.querySelector(".map-box")?.innerText`)); await shot("w1-map");
let y0 = await ev("scrollY");
await drag([[c.x, c.y]], [[c.x, c.y + 60]]); await shot("w2-one-finger"); await touch("touchEnd", []); await sleep(600);
console.log("นิ้วเดียวลากบนแผนที่ 60px หน้าเลื่อน:", (await ev("scrollY")) - y0);
c = await box(); await sleep(1500); y0 = await ev("scrollY");
await drag([[c.x - 20, c.y], [c.x + 20, c.y]], [[c.x - 90, c.y], [c.x + 90, c.y]]); await touch("touchEnd", []); await sleep(3000);
console.log("ถ่างสองนิ้ว: หน้าซูม =", await ev("visualViewport.scale"), "หน้าเลื่อน =", (await ev("scrollY")) - y0); await shot("w3-pinch");
await ev(`document.querySelector('[aria-label="ไปตำแหน่งของฉัน"]')?.click()`); await sleep(3000); await shot("w4-me"); console.log("จุดฟ้า", await ev(`!!document.querySelector(".map-me")`));
// ปักหมุดตอนสั่ง
await ev(`localStorage.setItem("ktn_cart_s0", JSON.stringify(${process.env.CART}))`);
await send("Page.navigate", { url: BASE + process.env.CHECKOUT }); await sleep(3000);
await ev(`[...document.querySelectorAll("button,[role=tab],label")].find(e=>/^ร้านส่ง/.test(e.textContent.trim()))?.click()`); await sleep(1500);
await box(); await until(`document.querySelector(".maplibregl-canvas")`); await sleep(4000); await box(); await shot("w5-checkout-saved");
await ev(`[...document.querySelectorAll(".addr-chip")].at(-1)?.click()`); await sleep(4500); c = await box(); await sleep(300);
if (c) { await drag([[c.x, c.y]], [[c.x - 80, c.y - 40]]); await touch("touchEnd", []); await sleep(1500); }
await shot("w6-checkout-pin");
await ev(`(()=>{const e=document.querySelector(".map-search input"); if(!e) return; e.focus(); e.value="หอพัก"; e.dispatchEvent(new Event("input",{bubbles:true}))})()`); await until(`document.querySelector(".map-results button")`, 5000); await sleep(300); await shot("w7-search");
await ev(`document.querySelector(".map-results button")?.click()`); await sleep(4500); await shot("w8-picked");
for (const z of [15, 17, 18]) { await send("Page.navigate", { url: BASE + process.env.SHOP }); await until(`document.querySelector(".list-row")`); await box(); await until(`document.querySelector(".maplibregl-canvas")`); await sleep(2500);
  await ev(`document.querySelector('[aria-label="ซูม${z < 16 ? "ออก" : "เข้า"}"]')?.click()`); if (z !== 17) { await sleep(1200); await ev(`document.querySelector('[aria-label="ซูม${z < 16 ? "ออก" : "เข้า"}"]')?.click()`); } await sleep(4000);
  const r = await ev(`(()=>{const r=document.querySelector(".map-box").getBoundingClientRect();return {x:r.x+scrollX,y:r.y+scrollY,width:r.width,height:r.height,scale:1.5}})()`);
  fs.writeFileSync(`${OUT}/x-z${z}.png`, Buffer.from((await send("Page.captureScreenshot", { clip: r, captureBeyondViewport: true })).data, "base64")); }
process.exit(0);
// 1797923260

// v
