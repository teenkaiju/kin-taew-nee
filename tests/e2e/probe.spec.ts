import { PHONE, test } from "./helpers.ts";
const MOBILE = { viewport: PHONE, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const FLOW = `.ph-status{display:flex !important;align-items:flex-end !important}.ph-status>a{position:relative !important;left:0 !important;right:0 !important;bottom:auto !important;flex:1 !important}`;
for (const css of ["", FLOW])
  for (const [late, h] of [[1500, 900], [2500, 900], [1500, 1000]] as const)
    test(`probe css=${css ? "flow" : "now"} late=${late} h=${h}`, async ({ open }) => {
      const page = await open("customer", { ...MOBILE, viewport: { width: 390, height: h } });
      await page.addInitScript((css) => {
        localStorage.setItem("ktn.welcome", "1");
        const w = window as any;
        w.__s = [];
        w.__p = [];
        new PerformanceObserver((l) => {
          for (const e of l.getEntries() as any[])
            w.__s.push(`${e.value.toFixed(4)} @${Math.round(e.startTime)} ${e.sources.map((s: any) => `${s.node?.nodeName}.${s.node?.className} ${Math.round(s.previousRect.top)}+${Math.round(s.previousRect.height)}>${Math.round(s.currentRect.top)}+${Math.round(s.currentRect.height)}`).join(" | ")}`);
        }).observe({ type: "layout-shift", buffered: true });
        if (css) document.addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = css; document.head.append(s); });
        let prev = "";
        const tick = () => {
          const top = (q: string) => { const r = document.querySelector(q)?.getBoundingClientRect(); return r ? `${Math.round(r.top)}+${Math.round(r.height)}` : "-"; };
          const now = `bar ${top(".ph-status > a")} tab ${top(".tabbar")} mark ${top(".tabbar .slide-mark")} doc ${document.documentElement.scrollHeight}`;
          if (now !== prev) w.__p.push(`@${Math.round(performance.now())} ${now}`);
          prev = now;
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }, css);
      await page.route("**/api/banners", (r) => r.fulfill({ json: { banners: [] } }));
      if (late) await page.route("**/api/shops", async (r) => { await new Promise((f) => setTimeout(f, late)); await r.continue(); });
      await page.goto("/");
      await page.waitForTimeout(5000);
      const [s, p] = await page.evaluate(() => [(window as any).__s, (window as any).__p]);
      console.log(`PROBE css=${css ? "flow" : "now"} late=${late} h=${h}\n${p.map((x: string) => `PROBE   ${x}`).join("\n")}\n${s.map((x: string) => `PROBE   shift ${x}`).join("\n")}`);
    });
