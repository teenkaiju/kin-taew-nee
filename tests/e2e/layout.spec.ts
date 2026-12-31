/** หน้าไม่กระโดดระหว่างโหลด (CLS) · วัดแบบมือถือช้า เน็ตช้า เหมือน Lighthouse Mobile */
import { expect, PHONE, test, type Role } from "./helpers.ts";
import type { BrowserContextOptions, Page } from "@playwright/test";

type Shift = { value: number; at: number; who: string };
declare global {
  interface Window {
    __shifts: Shift[];
  }
}
const MOBILE: BrowserContextOptions = { viewport: PHONE, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };

async function slow(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: 200_000, uploadThroughput: 93_750 });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await page.addInitScript(() => {
    window.__shifts = [];
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean; sources: { node: Element | null }[] })[])
        if (!e.hadRecentInput)
          window.__shifts.push({
            value: e.value,
            at: Math.round(e.startTime),
            who: e.sources.map((s) => (s.node instanceof Element ? `${s.node.tagName.toLowerCase()}.${s.node.className}` : "?")).join(" + "),
          });
    }).observe({ type: "layout-shift", buffered: true });
  });
}
/** คะแนนรวมของช่วงที่แย่ที่สุด (ช่วงละไม่เกิน 5 วินาที เว้นไม่เกิน 1 วินาที) */
function score(list: Shift[]) {
  let worst = 0;
  let sum = 0;
  let from = 0;
  let last = -1e9;
  for (const s of list) {
    if (s.at - last > 1000 || s.at - from > 5000) {
      sum = 0;
      from = s.at;
    }
    sum += s.value;
    last = s.at;
    worst = Math.max(worst, sum);
  }
  return worst;
}
async function measure(page: Page, path: string, name: string) {
  await page.goto(path);
  await page.waitForLoadState("networkidle", { timeout: 30_000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const shifts = await page.evaluate(() => window.__shifts);
  const cls = score(shifts);
  console.log(`CLS ${cls.toFixed(3)} · ${name}${shifts.map((s) => `\n      CLS   ${s.value.toFixed(3)} @${s.at} ${s.who.slice(0, 200)}`).join("")}`);
  return cls;
}

const HOME: [string, Role | null, boolean][] = [
  ["หน้าแรก มีโฆษณา ยังไม่เข้าสู่ระบบ", null, true],
  ["หน้าแรก ไม่มีโฆษณา ยังไม่เข้าสู่ระบบ", null, false],
  ["หน้าแรก มีโฆษณา มีออเดอร์ค้าง", "customer", true],
  ["หน้าแรก ไม่มีโฆษณา มีออเดอร์ค้าง", "customer", false],
];
for (const [name, role, ads] of HOME)
  test(name, async ({ open }) => {
    const page = await open(role, MOBILE);
    await page.addInitScript(() => localStorage.setItem("ktn.welcome", "1"));
    if (!ads) await page.route("**/api/banners", (r) => r.fulfill({ json: { banners: [] } }));
    await slow(page);
    const first = await measure(page, "/", `${name} · เปิดครั้งแรก`);
    // เปิดอีกครั้งแบบมีรายการร้านที่จำไว้ (หน้าขึ้นทันทีจากเครื่อง แล้วของใหม่ค่อยมา)
    const again = await measure(page, "/", `${name} · เปิดอีกครั้ง`);
    expect.soft(first).toBeLessThanOrEqual(0.1);
    expect.soft(again).toBeLessThanOrEqual(0.1);
    // ของที่จองที่ไว้ต้องขึ้นจริง ไม่ใช่นิ่งเพราะไม่แสดง
    await expect(page.getByRole("region", { name: "โฆษณา" })).toHaveCount(ads ? 1 : 0);
    if (role) await expect(page.getByRole("region", { name: "สั่งอีกครั้ง" })).toBeVisible();
    // มีออเดอร์แล้วขอรีวิวครั้งเดียว
    let reviews = 0;
    page.on("request", (r) => r.url().endsWith("/api/account/reviews") && reviews++);
    if (role) {
      await page.goto("/orders");
      await page.waitForLoadState("networkidle", { timeout: 30_000 }).catch(() => {});
      expect.soft(reviews, "ขอรีวิวครั้งเดียว").toBe(1);
    }
  });

test("หน้าแรก รายการร้านมาช้ากว่าแถบออเดอร์กำลังทำ", async ({ open }) => {
  // จอสูงกว่าโครงหน้าตอนรอร้าน: หน้ายาวเกินจอรวดเดียวตอนร้านมา ซึ่งเป็นจังหวะที่เคยได้ 0.14
  const page = await open("customer", { ...MOBILE, viewport: { width: 390, height: 900 } });
  await page.addInitScript(() => localStorage.setItem("ktn.welcome", "1"));
  await page.route("**/api/shops", async (r) => {
    await new Promise((done) => setTimeout(done, 2500));
    await r.continue();
  });
  await slow(page);
  const cls = await measure(page, "/", "หน้าแรก ร้านมาช้า");
  await expect(page.locator(".ph-status > a")).toBeVisible();
  expect(cls).toBeLessThanOrEqual(0.1);
});

test("หน้าออเดอร์ร้าน ขอรายชื่อคนส่งครั้งเดียว", async ({ open }) => {
  const page = await open("shop", { viewport: { width: 1440, height: 900 } });
  let couriers = 0;
  page.on("request", (r) => r.url().endsWith("/api/shop/staff/couriers") && couriers++);
  await page.goto("/shop");
  await expect(page.getByRole("article").first()).toBeVisible();
  await page.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => {});
  expect(couriers).toBe(1);
});

for (const [name, viewport] of [
  ["จอใหญ่", { width: 1440, height: 900 }],
  ["มือถือ", PHONE],
] as const)
  for (const work of [true, false])
    test(`หน้าวันนี้ของแอดมิน ${name} ${work ? "มีงานรอ" : "ไม่มีงาน"}`, async ({ open }) => {
      const page = await open("admin", { viewport });
      const now = Math.floor(Date.now() / 1000);
      await page.route("**/api/admin/tasks", (r) =>
        r.fulfill({
          json: {
            now,
            tasks: work ? [1, 2, 3].map((i) => ({ kind: "shop", id: `demo-shop-${i}`, shop: `ร้านที่ ${i}`, at: now - i * 3600, urgent: i === 1 })) : [],
          },
        })
      );
      await page.route("**/api/admin/todo", async (r) => {
        const json = await (await r.fetch()).json();
        json.todo.stale_slips = work ? [{ id: "demo-shop-1", name: "ร้านที่ 1", n: 2, oldest: now - 3000 }] : [];
        await r.fulfill({ json });
      });
      await slow(page);
      expect(await measure(page, "/admin", `แอดมินวันนี้ ${name} ${work ? "มีงาน" : "ไม่มีงาน"}`)).toBeLessThanOrEqual(0.1);
    });
