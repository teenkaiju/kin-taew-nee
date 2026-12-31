/**
 * ตัวทดสอบที่เปิดหน้าเว็บแล้วกดจริง (tests/e2e/*.spec.ts) · ใช้กับหลังบ้านจำลองเท่านั้น ไม่แตะเว็บจริง
 * รันเอง: npm run build && bash scripts/ci-shop-backend.sh && npx playwright test
 */
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  outputDir: "shots/e2e",
  globalSetup: "./tests/e2e/setup.ts",
  // ไม่ลองซ้ำ: ผ่านบ้างไม่ผ่านบ้างต้องเห็น ไม่ใช่ถูกกลบ
  retries: 0,
  workers: 3,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  timeout: 90_000,
  expect: { timeout: 20_000 },
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:8787",
    locale: "th-TH",
    timezoneId: "Asia/Bangkok",
    serviceWorkers: "block",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
});
