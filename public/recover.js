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
