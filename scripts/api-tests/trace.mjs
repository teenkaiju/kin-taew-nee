// จดว่าเทสต์เรียกคำสั่ง API ไหนบ้างและได้รหัสอะไร (npm test โหลดไฟล์นี้ให้เอง) · ผลอ่านด้วย npm run api-tests:check
// ทำงานโดยสลับ worker/index.ts ที่ไฟล์เทสต์ import เป็นตัวที่จดแล้วส่งต่อให้ตัวจริง ไฟล์เทสต์จึงไม่ต้องเขียนอะไรเพิ่ม
import { registerHooks } from "node:module";
import { appendFileSync, mkdirSync, rmSync } from "node:fs";
import { TRACE_DIR } from "./routes.ts";

const REAL = new URL("../../worker/index.ts", import.meta.url).href;
const TRACED = new URL("./traced-worker.mjs", import.meta.url).href;
const lines = new Set();

// ตัวสั่งรันเทสต์ (ไม่ใช่โปรเซสของแต่ละไฟล์): ล้างผลรอบก่อน
if (!process.env.NODE_TEST_CONTEXT) rmSync(TRACE_DIR, { recursive: true, force: true });

globalThis.__apiCall = (method, url, status) => {
  if (method !== "GET") lines.add(`${method} ${new URL(url).pathname} ${status}`);
};
process.on("exit", () => {
  if (!lines.size) return;
  mkdirSync(TRACE_DIR, { recursive: true });
  appendFileSync(new URL(`${process.pid}.txt`, TRACE_DIR), [...lines].join("\n") + "\n");
});

registerHooks({
  resolve(spec, ctx, next) {
    const r = next(spec, ctx);
    return r.url === REAL && ctx.parentURL?.includes("/tests/") ? { ...r, url: TRACED, format: "module" } : r;
  },
});
