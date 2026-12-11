import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { inboxSql, noteSite } from "../../shared/inbox.ts";

const URLS = ["/o/abc", "/o/abc?chat=1", "/", "/shop", "/shop?chat=1", "/shop/reviews", "/shops/x", "/admin", "/admin/support?shop=1", "/administrator"];

test("noteSite แยกตามที่อยู่ปลายทาง", () => {
  assert.deepEqual(URLS.map(noteSite), ["customer", "customer", "customer", "shop", "shop", "shop", "customer", "admin", "admin", "customer"]);
  assert.equal(noteSite(null), "customer");
});

test("inboxSql ให้ผลเหมือน noteSite", () => {
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE notifications (url TEXT NOT NULL)");
  const ins = db.prepare("INSERT INTO notifications (url) VALUES (?)");
  for (const u of URLS) ins.run(u);
  for (const site of ["customer", "shop", "admin"] as const) {
    const got = db
      .prepare(`SELECT url FROM notifications WHERE 1${inboxSql(site)} ORDER BY rowid`)
      .all()
      .map((r: any) => r.url);
    assert.deepEqual(
      got,
      URLS.filter((u) => noteSite(u) === site),
      site
    );
  }
  assert.equal(inboxSql(null), "");
});
