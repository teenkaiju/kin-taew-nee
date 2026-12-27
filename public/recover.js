/* เปิดเว็บพอดีตอนกำลังอัปเดต: เครื่องอาจได้ไฟล์ผิดแล้วจำไว้นาน (ไฟล์ใน /assets/ เก็บในเครื่อง 1 ปี) หน้าจึงเปิดไม่ได้ทุกครั้ง
 * → โหลดไฟล์ที่พลาดใหม่ทับของเดิม แล้วเปิดหน้าใหม่ให้เอง · ไม่เกิน 1 ครั้งต่อนาที กันวนซ้ำ */
(function () {
  var KEY = "ktn_recover_at";
  var busy = false;
  function recover(url) {
    if (busy || !navigator.onLine) return;
    try {
      if (Date.now() - Number(sessionStorage.getItem(KEY) || 0) < 60000) return;
      sessionStorage.setItem(KEY, String(Date.now()));
    } catch (e) {
      return;
    }
    busy = true;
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
