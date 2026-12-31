/** ชั่วคราว: หน้าเดียวกัน สลับสไตล์ก่อน/หลังลบ แล้วเทียบทุก element และภาพทั้งหน้า */
import { readFileSync } from "node:fs";
import { expect, test, type Role } from "./helpers.ts";

const PAGES: Record<Role, string[]> = {
  customer: [
    "/",
    "/search",
    "/spin",
    "/orders/ORDER",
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

const OLD = Object.fromEntries(["AdminApp", "index", "token-promo"].map((n) => [n, readFileSync(`tests/e2e/old-css/${n}.css`, "utf8")]));

for (const role of Object.keys(PAGES) as Role[])
  for (const width of [390, 1440])
    for (const dark of role === "customer" ? [false, true] : [false])
      test(`สไตล์ ${role} ${width}${dark ? " มืด" : ""}`, async ({ open }) => {
        test.setTimeout(240_000);
        const page = await open(role, { viewport: { width, height: width < 700 ? 844 : 900 }, reducedMotion: "reduce", colorScheme: dark ? "dark" : "light" });
        await page.route("**/old-css/*.css", (r) => r.fulfill({ contentType: "text/css", body: OLD[r.request().url().split("/").pop()!.replace(".css", "")] }));
        const bad: string[] = [];
        let total = 0;
        const counts: string[] = [];
        // ตัวเทียบ: สไตล์เก่าที่ใส่กฎแปลกปลอม ต้องจับได้
        await page.route("**/old-css/control/*.css", (r) =>
          r.fulfill({ contentType: "text/css", body: OLD[r.request().url().split("/").pop()!.replace(".css", "")] + "\nbutton{letter-spacing:3px}" })
        );
        for (const control of [false, true])
          for (let at of control ? PAGES[role].slice(0, 1) : PAGES[role]) {
            if (at === "/orders/ORDER") {
              await page.goto("/orders");
              const href = await page
                .locator('a[href^="/orders/"], a[href^="/o/"]')
                .first()
                .getAttribute("href", { timeout: 8000 })
                .catch(() => null);
              if (!href) continue;
              at = href;
            }
            await page.goto(at);
            await page.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => {});
            await page
              .waitForFunction(() => !document.querySelector('[role="status"][aria-label*="กำลังโหลด"], .skeleton, .sk'), null, { timeout: 8000 })
              .catch(() => {});
            await page.waitForTimeout(700);
            await page.addStyleTag({ content: "*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}" });
            const r = await page.evaluate(
              async (dir) => {
                const els = [...document.querySelectorAll("*")].filter((e) => !["SCRIPT", "STYLE", "LINK", "META", "HEAD", "TITLE"].includes(e.tagName));
                const read = () =>
                  els.map((e) =>
                    [null, "::before", "::after"].map((p) => {
                      const c = getComputedStyle(e, p);
                      if (p && c.content === "none") return "";
                      let out = "";
                      for (let k = 0; k < c.length; k++) out += `${c[k]}:${c.getPropertyValue(c[k]!)};`;
                      return out;
                    })
                  );
                const settle = () => new Promise((ok) => setTimeout(ok, 250));
                const neu = read();
                const links = [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].filter((l) =>
                  /\/assets\/(AdminApp|index|token-promo)-/.test(l.href)
                );
                for (const l of links) {
                  const name = /\/assets\/(AdminApp|index|token-promo)-/.exec(l.href)![1];
                  await new Promise((ok, no) => {
                    l.onload = ok;
                    l.onerror = no;
                    l.href = `/old-css/${dir}${name}.css`;
                  });
                }
                await settle();
                const old = read();
                const diff: string[] = [];
                els.forEach((e, i) => {
                  if (!e.isConnected) return;
                  for (const p of [0, 1, 2])
                    if (neu[i]![p] !== old[i]![p]) {
                      const a = new Set(neu[i]![p]!.split(";"));
                      diff.push(
                        `${e.tagName}.${e.getAttribute("class")} ${old[i]![p]!.split(";")
                          .filter((x) => !a.has(x))
                          .slice(0, 4)
                          .join(" ")}`
                      );
                    }
                });
                return { n: els.length, links: links.length, diff };
              },
              control ? "control/" : ""
            );
            if (control) {
              expect(r.diff.length, "ตัวเทียบต้องจับความต่างได้").toBeGreaterThan(0);
              continue;
            }
            counts.push(`${at}=${r.n}`);
            total += r.n;
            if (!r.links) bad.push(`${at} ไม่เจอไฟล์สไตล์`);
            if (r.diff.length) bad.push(`${at} ต่าง ${r.diff.length}: ${r.diff.slice(0, 3).join(" | ")}`);
          }
        console.log(`CMP ${role} ${width}${dark ? " dark" : ""}: ${PAGES[role].length} หน้า ${total} ชิ้น ต่าง ${bad.length} หน้า · ${counts.join(" ")}`);
        expect(bad).toEqual([]);
      });
