/** ทุกหน้าหลักทุกขนาดจอ: ไม่มีเลื่อนแนวนอน ไม่มีข้อผิดพลาดในคอนโซล ไม่ค้างหน้าโหลด */
import { BASE, expect, test, type Role } from "./helpers.ts";

const PAGES: Record<Role, string[]> = {
  customer: [
    "/",
    "/search",
    "/spin",
    "/orders",
    "/chats",
    "/chat/team",
    "/notifications",
    "/s/demo-shop-1",
    "/s/demo-shop-1/checkout",
    "/s/demo-shop-1/ask",
    "/account",
    "/account/history",
    "/account/summary",
    "/account/favorites",
    "/account/addresses",
    "/account/codes",
    "/account/reviews",
    "/account/settings",
  ],
  shop: [
    "/shop",
    "/shop/chat",
    "/shop/menu",
    "/shop/more",
    "/shop/notifications",
    "/shop/refunds",
    "/shop/problems",
    "/shop/report",
    "/shop/promos",
    "/shop/discounts",
    "/shop/reviews",
    "/shop/tokens",
    "/shop/ads",
    "/shop/settings",
    "/shop/holidays",
    "/shop/support",
    "/shop/staff",
    "/shop/tables",
  ],
  admin: [
    "/admin",
    "/admin/numbers",
    "/admin/all-shops",
    "/admin/topups",
    "/admin/billing",
    "/admin/disputes",
    "/admin/support",
    "/admin/settings",
    "/admin/codes",
    "/admin/banners",
    "/admin/system",
  ],
};

for (const role of Object.keys(PAGES) as Role[])
  for (const width of [320, 390, 834, 1440])
    test(`หน้าหลัก ${role} กว้าง ${width}`, async ({ open }) => {
      const page = await open(role, { viewport: { width, height: width < 700 ? 780 : 900 } });
      const bad: string[] = [];
      let at = "";
      page.on("pageerror", (e) => bad.push(`${at} หน้าพัง: ${e.message}`));
      page.on("console", (m) => {
        // รูปแผนที่และของนอกเว็บเราโหลดไม่ได้ในเครื่องทดสอบ ไม่ใช่ข้อผิดพลาดของหน้า
        if (m.type() === "error" && (!m.location().url || m.location().url.startsWith(BASE))) bad.push(`${at} คอนโซล: ${m.text()} (${m.location().url})`);
      });
      for (at of PAGES[role]) {
        await page.goto(at);
        await expect(page.locator("#root")).not.toBeEmpty();
        expect(new URL(page.url()).pathname, `${at} ถูกพาไปหน้าอื่น`).toBe(at);
        await page.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => {});
        await expect(page.getByRole("status", { name: /กำลังโหลด/ }), `${at} ค้างหน้าโหลด`).toHaveCount(0);
        const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        if (over > 0) {
          const who = await page.evaluate(() => {
            const w = document.documentElement.clientWidth;
            return [...document.querySelectorAll("body *")]
              .filter((e) => e.getBoundingClientRect().right > w + 1)
              .slice(0, 4)
              .map((e) => `${e.tagName.toLowerCase()}.${e.className}`)
              .join(" | ");
          });
          bad.push(`${at} เลื่อนแนวนอนได้ ${over}px: ${who}`);
        }
      }
      expect(bad).toEqual([]);
    });
