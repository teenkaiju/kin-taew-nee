import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import { execSync } from "node:child_process";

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

// เขียนโค้ดแบบ React แต่ตอน build ใช้ preact/compat แทน react-dom เพื่อให้ไฟล์เล็กลง (~200KB → ~20KB)
// อยากกลับไปใช้ react-dom จริง ลบ resolve.alias ออกได้เลย
export default defineConfig({
  plugins: [react()],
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
