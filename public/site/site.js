// เว็บกลาง: เลื่อนแล้วค่อยขึ้น จานลอยตามการเลื่อน นับเลข ปิ่นโต 3 ชั้น เขย่า และกรองข่าว
// ไม่มีสคริปต์หรือสคริปต์พัง = หน้ายังอ่านได้ครบ (คลาส js ใส่ท้ายสุดหลังตั้งตัวจับแล้ว)
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---- ปิ่นโต 3 แบบ
  const ways = $("[data-ways]");
  if (ways) {
    const pick = (id) => {
      $$("[data-way]", ways).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.way === id)));
      $$(".way", ways).forEach((w) => w.classList.toggle("on", w.id === "way-" + id));
    };
    ways.addEventListener("click", (e) => {
      const b = e.target.closest("[data-way]");
      if (b) pick(b.dataset.way);
    });
  }

  // ---- เขย่าปิ่นโต
  const toss = $("[data-toss]");
  if (toss) {
    const pots = $$("figure", toss);
    const art = $(".pinto.big", toss);
    let last = -1;
    let busy = false;
    $("[data-toss-go]", toss).addEventListener("click", () => {
      if (busy) return;
      busy = true;
      pots.forEach((f) => (f.hidden = true));
      art.classList.add("shake");
      setTimeout(
        () => {
          art.classList.remove("shake");
          let i = Math.floor(Math.random() * (pots.length - 1));
          if (i >= last && last >= 0) i++;
          last = i;
          pots[i].hidden = false;
          busy = false;
        },
        still ? 0 : 850
      );
    });
  }

  // ---- กรองข่าวตามหมวด
  const filter = $("[data-filter]");
  if (filter) {
    filter.hidden = false;
    filter.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      $$("button", filter).forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      $$(".cards .post").forEach((p) => {
        const show = !b.dataset.cat || p.dataset.cat === b.dataset.cat;
        p.classList.toggle("enter", show && p.hidden);
        p.hidden = !show;
        if (show) p.classList.add("seen");
      });
    });
  }

  if (still || !("IntersectionObserver" in window)) return;

  // ---- นับเลข
  const count = (el) => {
    const to = Number(el.dataset.count);
    const dp = (el.dataset.count.split(".")[1] || "").length;
    const t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - t0) / 1400);
      el.textContent = (to * (1 - Math.pow(1 - k, 4))).toFixed(dp);
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };

  // ---- เลื่อนถึงแล้วค่อยขึ้น · พี่น้องในแถวเดียวกันขึ้นไล่กัน
  const seen = new IntersectionObserver(
    (list) => {
      let n = 0;
      for (const e of list) {
        if (!e.isIntersecting) continue;
        seen.unobserve(e.target);
        e.target.style.setProperty("--d", Math.min(n++, 5) * 0.08 + "s");
        e.target.classList.add("seen");
        $$("[data-count]", e.target).forEach(count);
      }
    },
    { rootMargin: "0px 0px -8% 0px", threshold: 0.05 }
  );
  $$("[data-in]").forEach((el) => seen.observe(el));
  document.documentElement.classList.add("js");

  // ---- จานลอยช้าเร็วต่างกันตามการเลื่อน (หน่วงให้นุ่ม และหยุดเมื่อพ้นจอ)
  const drift = $$("[data-drift]").map((el) => ({ el, k: Number(el.dataset.drift), y: 0 }));
  const hero = $(".hero");
  let raf = 0;
  const tick = () => {
    raf = 0;
    const top = Math.min(scrollY, hero.offsetHeight);
    let moving = false;
    for (const d of drift) {
      const to = top * d.k;
      d.y += (to - d.y) * 0.12;
      if (Math.abs(to - d.y) > 0.2) moving = true;
      else d.y = to;
      d.el.style.translate = `0 ${d.y.toFixed(2)}px`;
    }
    if (moving) raf = requestAnimationFrame(tick);
  };
  if (drift.length && hero) addEventListener("scroll", () => (raf = raf || requestAnimationFrame(tick)), { passive: true });

  // ---- สถานะออเดอร์ตัวอย่าง: ปิ่นโตเติมทีละชั้น
  const live = $("[data-live]");
  if (live) {
    const steps = [
      ["ร้านรับออเดอร์แล้ว", "ก่อนหน้าคุณ 2 คิว"],
      ["กำลังทำให้คุณ", "คิวของคุณแล้ว"],
      ["อาหารพร้อมแล้ว", "รหัสรับ 4821"],
    ];
    let i = 2;
    setInterval(() => {
      if (document.hidden || scrollY > innerHeight) return;
      i = (i + 1) % 3;
      live.classList.add("swap");
      setTimeout(() => {
        $("[data-live-title]", live).textContent = steps[i][0];
        $("[data-live-sub]", live).textContent = steps[i][1];
        live.dataset.step = String(i + 1);
        live.classList.remove("swap");
      }, 350);
    }, 3600);
  }
})();
