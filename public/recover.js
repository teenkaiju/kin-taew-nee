/* เปิดเว็บพอดีตอนกำลังอัปเดต: เครื่องอาจได้ไฟล์ผิดแล้วจำไว้นาน (ไฟล์ใน /assets/ เก็บในเครื่อง 1 ปี) หน้าจึงเปิดไม่ได้ทุกครั้ง
 * → โหลดไฟล์ที่พลาดใหม่ทับของเดิม แล้วเปิดหน้าใหม่ให้เอง
 * ไฟล์ใหม่ใช้เวลาหลายวินาทีกว่าจะไปถึงทุกที่ → ยังไม่มาก็รอนานขึ้นทีละนิดแล้วลองใหม่ (2 4 8 … ไม่เกิน 20 วินาที) · ครบ 8 ครั้งหยุด กันวนไม่จบ */
(function () {
  var KEY = "ktn_recover_at";
  var MAX = 8;
  var busy = false;
  /** ครั้งที่เท่าไร · เปิดได้ปกติเกิน 3 นาทีแล้วเริ่มนับใหม่ */
  function count() {
    var v = String(sessionStorage.getItem(KEY) || "").split(" ");
    return Date.now() - Number(v[0] || 0) < 180000 ? Number(v[1] || 1) : 0;
  }
  function tell(text) {
    var root = document.getElementById("root");
    if (!root || root.firstChild) return;
    var p = document.createElement("p");
    p.setAttribute("role", "status");
    p.style.cssText = "margin:40vh 24px 0;text-align:center;font:16px/1.6 system-ui,sans-serif;color:#374151";
    p.textContent = text;
    root.appendChild(p);
  }
  /** ข้อความแทนหน้าขาว · สคริปต์นี้มาก่อน <body> จึงอาจต้องรอหน้า */
  function say(text) {
    if (document.readyState !== "loading") return tell(text);
    addEventListener("DOMContentLoaded", function () {
      tell(text);
    });
  }
  function recover(url) {
    if (busy || !navigator.onLine) return;
    var n;
    try {
      n = count();
      if (n >= MAX) return say("เปิดหน้าเว็บไม่ได้ ลองรีเฟรชอีกครั้ง · Please refresh the page");
      sessionStorage.setItem(KEY, Date.now() + " " + (n + 1));
    } catch (e) {
      return;
    }
    busy = true;
    if (n) say("กำลังอัปเดตเว็บ รอสักครู่ · Updating, one moment");
    setTimeout(
      function () {
        var urls = {};
        if (url) urls[url] = 1;
        performance.getEntriesByType("resource").forEach(function (r) {
          if (r.name.indexOf(location.origin + "/assets/") === 0 && /\.(js|css)$/.test(r.name)) urls[r.name] = 1;
        });
        var all = Object.keys(urls).map(function (u) {
          return fetch(u, { cache: "reload" }).catch(function () {});
        });
        Promise.all(all).then(function () {
          location.reload();
        });
      },
      n ? Math.min(20000, 1000 * Math.pow(2, n)) : 0
    );
  }
  // ไฟล์หลัก (script / stylesheet ใน index.html) โหลดไม่ได้
  addEventListener(
    "error",
    function (e) {
      var el = e.target;
      var url = el && (el.src || el.href);
      if (url && /^(SCRIPT|LINK)$/.test(el.tagName) && url.indexOf(location.origin + "/assets/") === 0) recover(url);
    },
    true
  );
  // หน้ารองที่โหลดแยกไฟล์ (Vite แจ้งเมื่อ import ไม่สำเร็จ)
  addEventListener("vite:preloadError", function (e) {
    var m = /https?:\/\/\S+\/assets\/\S+?\.(?:js|css)/.exec(String((e.payload && e.payload.message) || ""));
    recover(m && m[0]);
  });
})();

/* เริ่มโหลดข้อมูลที่หน้านี้ต้องใช้แน่ ๆ ทันที ไม่ต้องรอโค้ดหลัก (src/lib/api.ts หยิบไปใช้)
 * และโหลดโค้ดของเว็บร้าน/แอดมินพร้อมโค้ดหลัก (รายชื่อไฟล์ vite.config.ts ใส่ไว้ใน <meta>) */
(function () {
  var path = location.pathname;
  var shop = /^\/shop(\/|$)/.test(path);
  var admin = /^\/admin(\/|$)/.test(path);
  if (/^\/admin\/window\//.test(path) || !window.fetch) return;
  var box = (window.__ktnEarly = {});
  function get(p) {
    var q = fetch("/api" + p, { credentials: "same-origin" });
    q.catch(function () {});
    box[p] = { at: Date.now(), p: q };
  }
  get("/me");
  var signedIn = false;
  try {
    signedIn = localStorage.getItem("ktn_signed_in") === "1";
  } catch (e) {}
  if (signedIn && path === "/") {
    get("/favorites");
    get("/orders/again");
  }
  if (signedIn && shop) {
    get("/shop");
    if (path === "/shop") get("/shop/orders");
  }
  if (signedIn && admin) {
    get("/admin/tasks");
    get("/admin/todo");
    get("/admin/stats");
    if (path === "/admin/support") {
      get("/admin/support");
      get("/admin/team-chats");
    }
  }
  var meta = (shop || admin) && document.querySelector('meta[name="ktn-' + (shop ? "shop" : "admin") + '"]');
  if (meta)
    meta.content.split(" ").forEach(function (href) {
      var l = document.createElement("link");
      if (/\.css$/.test(href)) {
        l.rel = "preload";
        l.as = "style";
      } else l.rel = "modulepreload";
      l.href = href;
      document.head.appendChild(l);
    });
})();
