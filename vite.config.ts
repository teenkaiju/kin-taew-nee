import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { siteNameLd } from "./shared/site-name.ts";

const dir = (p: string) => fileURLToPath(new URL(p, import.meta.url));

// เลขเวอร์ชันเว็บ (shared/release.ts): เลขของแอปจาก versions.json + commit ที่ build
// Cloudflare Workers Builds ตั้ง WORKERS_CI_COMMIT_SHA ให้ · GitHub Actions = GITHUB_SHA · ในเครื่อง = git · ไม่มีทั้งหมด = ว่าง
const versions = JSON.parse(readFileSync(dir("./versions.json"), "utf8")) as Record<string, { version: string }>;
function buildCommit(): string {
  const env = process.env.WORKERS_CI_COMMIT_SHA || process.env.GITHUB_SHA;
  if (env) return env.slice(0, 7);
  try {
    return execSync("git rev-parse --short=7 HEAD", { stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim();
  } catch {
    return "";
  }
}

// ชื่อเว็บสำหรับ Google ใส่ใน <head> (ที่อยู่ตาม shared/site-config.ts)
const siteName = { name: "site-name", transformIndexHtml: (html: string) => html.replace("</title>", `</title>\n    ${siteNameLd()}`) };

// ตัวอ่านตัวหนังสือบนสลิป (src/lib/slip-ocr.ts): คัดลอกจาก node_modules มาไว้บนเว็บเราเอง ไม่พึ่ง CDN
// เปลี่ยนรุ่นแพ็กเกจแล้วต้องเปลี่ยนเลขโฟลเดอร์ทั้งที่นี่และใน slip-ocr.ts (ไฟล์เก็บในเครื่องลูกค้าถาวร)
const OCR = "ocr/7";
const slipOcrFiles = {
  name: "slip-ocr-files",
  writeBundle() {
    const out = dir(`./dist/client/${OCR}/`);
    mkdirSync(out, { recursive: true });
    const from = (p: string) => dir(`./node_modules/${p}`);
    copyFileSync(from("tesseract.js/dist/worker.min.js"), `${out}worker.min.js`);
    for (const core of ["lstm", "simd-lstm", "relaxedsimd-lstm"])
      copyFileSync(from(`tesseract.js-core/tesseract-core-${core}.wasm.js`), `${out}tesseract-core-${core}.wasm.js`);
    for (const lang of ["tha", "eng"]) copyFileSync(from(`@tesseract.js-data/${lang}/4.0.0_best_int/${lang}.traineddata.gz`), `${out}${lang}.traineddata.gz`);
  },
};

// เขียนโค้ดแบบ React แต่ตอน build ใช้ preact/compat แทน react-dom เพื่อให้ไฟล์เล็กลง (~200KB → ~20KB)
// อยากกลับไปใช้ react-dom จริง ลบ resolve.alias ออกได้เลย
export default defineConfig({
  plugins: [react(), slipOcrFiles, siteName],
  define: {
    __KTN_WEB_VERSIONS__: JSON.stringify({ customer: versions.customer.version, shop: versions.shop.version, admin: versions.admin.version }),
    __KTN_WEB_COMMIT__: JSON.stringify(buildCommit()),
  },
  resolve: {
    alias: {
      "@/": dir("./src/"),
      "@shared/": dir("./shared/"),
      react: "preact/compat",
      "react-dom/client": "preact/compat/client",
      "react-dom": "preact/compat",
      "react/jsx-runtime": "preact/jsx-runtime",
    },
  },
  build: { outDir: "dist/client", emptyOutDir: true },
  server: { proxy: { "/api": "http://localhost:8787" } },
});
