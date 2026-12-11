/* Service worker ของกินแถวนี้: หน้าออฟไลน์ + แจ้งเตือน Push
 * push ไม่แนบข้อความ → ดึงข้อความจาก /api/push/inbox (ใช้คุกกี้ล็อกอินเดิม) */
const CACHE = "ktn-shell-v2";
const OFFLINE = "/offline.html";

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll([OFFLINE, "/icons/icon-192.png"]))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("ktn-shell-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// เปิดหน้าเว็บไม่ได้เพราะออฟไลน์ → แสดงหน้าออฟไลน์ (API และไฟล์อื่นปล่อยผ่านตามปกติ)
self.addEventListener("fetch", (e) => {
  if (e.request.mode !== "navigate") return;
  e.respondWith(fetch(e.request).catch(() => caches.match(OFFLINE)));
});

async function lang() {
  try {
    const r = await (await caches.open("ktn-meta")).match("/__lang");
    return r ? await r.text() : "th";
  } catch {
    return "th";
  }
}

self.addEventListener("push", (e) => {
  e.waitUntil(
    (async () => {
      const l = await lang();
      let list = [];
      try {
        const res = await fetch(`/api/push/inbox?lang=${l}`, { credentials: "same-origin" });
        list = (await res.json()).notifications || [];
      } catch {}
      if (!list.length) {
        list = [{ tag: "ktn", title: "กินแถวนี้", body: l === "en" ? "You have an update" : "มีความเคลื่อนไหวใหม่", url: "/" }];
      }
      await Promise.all(
        list.map((n) =>
          self.registration.showNotification(n.title, {
            body: n.body,
            tag: n.tag,
            renotify: true,
            icon: "/icons/icon-192.png",
            badge: "/icons/icon-192.png",
            data: { url: n.url },
          })
        )
      );
      // หน้าแอปที่เปิดอยู่: โหลดข้อมูลใหม่ทันที (ไม่ต้องรอรอบเช็กถัดไป — src/lib/polling.ts)
      const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const w of wins) w.postMessage({ type: "ktn-push" });
    })()
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "/", self.location.origin).href;
  e.waitUntil(
    (async () => {
      const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const w of wins) {
        if (new URL(w.url).origin === self.location.origin && "focus" in w) {
          await w.focus();
          if ("navigate" in w) return w.navigate(url);
          return;
        }
      }
      return self.clients.openWindow(url);
    })()
  );
});
