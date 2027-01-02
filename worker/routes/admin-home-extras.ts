import { Hono, type Context } from "hono";
import type { AppEnv } from "../types.ts";
import { newId, now, requireAdmin, requireUser } from "../services/auth.ts";
import { homeSettings, parseList, saveHomeSetting, seenCounts, shopsByRule, type GroupRow, type PopupRow, type TileRow } from "../services/home-extras.ts";
import { putSlip, readImageUpload } from "../services/storage.ts";
import { imageUrl } from "../services/shops.ts";
import { imageSize } from "../lib/image-size.ts";
import {
  cleanPin,
  GROUP_MAX_SHOPS,
  GROUP_MIN_SHOPS,
  GROUP_PAGES,
  HOME_SPOTS,
  isHex,
  isPicture,
  isRule,
  okTarget,
  PICTURE_MAX_BYTES,
  PICTURES,
  POPUP_KINDS,
  TILE_ICONS,
  TILES_MAX,
} from "../../shared/home-extras.ts";

/** แอดมิน: หน้าต่างตอนเปิดแอป แถบปักหมุด และชุดการ์ด (#313) */
const admin = new Hono<AppEnv>();
admin.use("/home-extras/*", requireUser, requireAdmin);
type C = Context<AppEnv>;
type Body = Record<string, unknown>;
const body = (c: C) => c.req.json<Body>().catch(() => ({}) as Body);
const text = (b: Body, k: string, max: number) => (typeof b[k] === "string" ? (b[k] as string).replace(/\s+/g, " ").trim().slice(0, max) : "");
const has = <T extends object>(o: T, k: unknown): k is keyof T & string => typeof k === "string" && Object.hasOwn(o, k);
const isKey = (k: unknown): k is string => typeof k === "string" && /^images\/home\/[a-z0-9-]+\.(jpeg|png)$/.test(k);

/** เวลาเริ่มและจบ · จบ null = จนกว่าจะหยุดเอง */
function times(b: Body, t: number) {
  const starts_at = b.starts_at == null ? t : Math.floor(Number(b.starts_at));
  const ends_at = b.ends_at == null ? null : Math.floor(Number(b.ends_at));
  if (!Number.isFinite(starts_at) || starts_at > t + 90 * 86400) return { error: "ตั้งเวลาเริ่มได้ไม่เกิน 90 วันข้างหน้า" };
  if (ends_at != null && (!Number.isFinite(ends_at) || ends_at <= starts_at)) return { error: "เวลาจบต้องอยู่หลังเวลาเริ่ม" };
  return { starts_at, ends_at };
}

// ---------- รูป ----------
admin.post("/home-extras/image", async (c) => {
  const use = c.req.query("use");
  if (!isPicture(use)) return c.json({ error: "ไม่รู้จักรูปแบบนี้" }, 400);
  const img = await readImageUpload(c, PICTURE_MAX_BYTES);
  if ("error" in img) return c.json({ error: img.error === "รูปใหญ่เกินไป" ? "รูปต้องไม่เกิน 3 MB" : img.error }, 400);
  const want = PICTURES[use];
  const size = imageSize(img.buf);
  if (img.type === "image/webp" || !size) return c.json({ error: "รองรับเฉพาะรูป JPG หรือ PNG" }, 400);
  if (size.w !== want.w || size.h !== want.h) return c.json({ error: `รูปต้องเป็น ${want.w} × ${want.h}` }, 400);
  const key = `images/home/${use}-${img.hash.slice(0, 24)}.${img.type.split("/")[1]}`;
  await putSlip(c.env, key, img.buf, img.type);
  return c.json({ key, url: imageUrl(key) });
});

// ---------- แถบปักหมุด ----------
admin.get("/home-extras/pin", async (c) => {
  const s = await homeSettings(c.env);
  return c.json({ customer: s.customer, shop: s.shop, now: now() });
});
admin.put("/home-extras/pin", async (c) => {
  const b = await body(c);
  const apps = b.app === "both" ? (["customer", "shop"] as const) : b.app === "customer" || b.app === "shop" ? [b.app as "customer" | "shop"] : [];
  if (!apps.length) return c.json({ error: "เลือกแอปที่จะแสดง" }, 400);
  const t = now();
  const pins = apps.map((app) => ({ app, pin: cleanPin(b, app, t) }));
  for (const { pin } of pins) if ("error" in pin) return c.json(pin, 400);
  await c.env.DB.batch(pins.map(({ app, pin }) => saveHomeSetting(c.env, app, JSON.stringify(pin))));
  const where = b.app === "both" ? "ทั้งสองแอป" : b.app === "shop" ? "แอปร้าน" : "แอปลูกค้า";
  c.set("audit", { target_type: "other", detail: b.on === true ? `เปิดแถบปักหมุด (${where}): ${text(b, "title", 40)}` : `ปิดแถบปักหมุด (${where})` });
  const s = await homeSettings(c.env);
  return c.json({ customer: s.customer, shop: s.shop, now: t });
});

// ---------- หน้าต่างตอนเปิดแอป ----------
async function popups(c: C) {
  const [set, rows, seen] = await Promise.all([
    homeSettings(c.env),
    c.env.DB.prepare(
      `SELECT p.*, s.name AS shop_name FROM home_popups p LEFT JOIN shops s ON s.id = p.shop_id ORDER BY p.status = 'stopped', p.starts_at DESC LIMIT 200`
    ).all<PopupRow & { shop_name: string | null }>(),
    seenCounts(c.env),
  ]);
  return {
    on: set.popups,
    now: now(),
    popups: rows.results.map((p) => ({ ...p, image_url: imageUrl(p.image_key), ...(seen.get(p.id) ?? { seen: 0, tapped: 0 }) })),
  };
}
admin.get("/home-extras/popups", async (c) => c.json(await popups(c)));
admin.put("/home-extras/popups/switch", async (c) => {
  const on = (await body(c)).on === true;
  await saveHomeSetting(c.env, "popups", on ? "1" : "0").run();
  c.set("audit", { target_type: "other", detail: on ? "เปิดหน้าต่างตอนเปิดแอป" : "ปิดหน้าต่างตอนเปิดแอป" });
  return c.json(await popups(c));
});

async function cleanPopup(c: C, b: Body, t: number) {
  const time = times(b, t);
  if ("error" in time) return time as { error: string };
  const on = b.status === "on";
  const kind = has(POPUP_KINDS, b.kind) ? b.kind : "ours";
  const p = {
    kind,
    layout: b.layout === "poster" && kind !== "news" ? "poster" : "card",
    image_key: isKey(b.image_key) ? b.image_key : null,
    title: text(b, "title", 40),
    body: text(b, "body", 90),
    cta: text(b, "cta", 20),
    target: kind === "ad" ? "" : typeof b.target === "string" ? b.target : "",
    shop_id: kind === "ad" && typeof b.shop_id === "string" ? b.shop_id : null,
    audience: b.audience === "new" || b.audience === "ordered" ? b.audience : "all",
    often: b.often === "daily" ? "daily" : "once",
    ...time,
    status: on ? "on" : "draft",
  };
  if (!okTarget(p.target)) return { error: "ปลายทางไม่ถูกต้อง" };
  if (!on) return p;
  if (!p.title) return { error: "ใส่หัวข้อก่อน (โปสเตอร์ก็ต้องมี ใช้ให้โปรแกรมอ่านจอ)" };
  if (!p.cta) return { error: "ใส่ข้อความบนปุ่ม" };
  if (kind !== "news" && !p.image_key) return { error: "ใส่รูปก่อน" };
  if (p.ends_at != null && p.ends_at <= t) return { error: "เวลาจบผ่านไปแล้ว" };
  if (kind === "ad" && !(p.shop_id && (await c.env.DB.prepare("SELECT 1 FROM shops WHERE id = ? AND status = 'approved'").bind(p.shop_id).first())))
    return { error: "เลือกร้านของโฆษณานี้" };
  return p;
}

/** บันทึกทั้งแถว (สร้างใหม่หรือแก้) · ชื่อคอลัมน์มาจากโค้ด ไม่ได้มาจากผู้ใช้ */
function put(c: C, table: "home_popups" | "home_groups", id: string, row: object, t: number) {
  const cols = Object.keys(row);
  return c.env.DB.prepare(
    `INSERT INTO ${table} (id, ${cols.join(", ")}, created_at, updated_at) VALUES (?, ${cols.map(() => "?").join(", ")}, ?, ?)
     ON CONFLICT(id) DO UPDATE SET ${cols.map((k) => `${k} = excluded.${k}`).join(", ")}, updated_at = excluded.updated_at`
  ).bind(id, ...Object.values(row), t, t);
}
const savedSay = (row: { status: string; starts_at: number }, t: number) => (row.status !== "on" ? "บันทึกร่าง" : row.starts_at > t ? "ตั้งเวลา" : "แสดง");

admin.put("/home-extras/popups/:id", async (c) => {
  const t = now();
  const id = c.req.param("id") === "new" ? newId() : c.req.param("id");
  if (c.req.param("id") !== "new" && !(await c.env.DB.prepare("SELECT 1 FROM home_popups WHERE id = ?").bind(id).first()))
    return c.json({ error: "ไม่พบอันนี้แล้ว" }, 404);
  const p = await cleanPopup(c, await body(c), t);
  if ("error" in p) return c.json({ error: p.error }, 400);
  await put(c, "home_popups", id, p, t).run();
  c.set("audit", { target_type: "other", target_id: id, detail: `${savedSay(p, t)}หน้าต่างตอนเปิดแอป: ${p.title || "ยังไม่มีหัวข้อ"}` });
  return c.json({ id, ...(await popups(c)) });
});

// ---------- ชุดการ์ด ----------
async function groups(c: C) {
  const [{ results }, seen] = await Promise.all([
    c.env.DB.prepare("SELECT * FROM home_groups ORDER BY sort, created_at LIMIT 200").all<GroupRow>(),
    seenCounts(c.env),
  ]);
  return {
    now: now(),
    groups: results.map((g) => ({
      ...g,
      paid: !!g.paid,
      shop_ids: parseList<string>(g.shop_ids),
      tiles: parseList<TileRow>(g.tiles).map((x) => ({ ...x, image_url: imageUrl(x.image_key) })),
      image_url: imageUrl(g.image_key),
      ...(seen.get(g.id) ?? { seen: 0, tapped: 0 }),
    })),
  };
}
admin.get("/home-extras/groups", async (c) => c.json(await groups(c)));
/** ร้านที่ตรงเงื่อนไขตอนนี้ (ตัวอย่างในหน้าสร้างชุด) */
admin.get("/home-extras/rule/:rule", async (c) => {
  const rule = c.req.param("rule");
  return isRule(rule) ? c.json({ shop_ids: await shopsByRule(c.env, rule, now()) }) : c.json({ error: "ไม่รู้จักเงื่อนไขนี้" }, 404);
});

function cleanTiles(v: unknown): TileRow[] {
  return (Array.isArray(v) ? v : []).slice(0, TILES_MAX).flatMap((x) => {
    const b = (x ?? {}) as Body;
    const title = text(b, "title", 24);
    const target = typeof b.target === "string" ? b.target : "";
    if (!title || !target || !okTarget(target)) return [];
    return [
      { title, sub: text(b, "sub", 30), icon: TILE_ICONS.find((i) => i === b.icon) ?? "star", image_key: isKey(b.image_key) ? b.image_key : null, target },
    ];
  });
}

function cleanGroup(b: Body, t: number) {
  const time = times(b, t);
  if ("error" in time) return time as { error: string };
  const on = b.status === "on";
  const kind = b.kind === "tiles" ? "tiles" : "shops";
  const page = has(GROUP_PAGES, b.page) ? b.page : "home";
  const tiles = kind === "tiles" ? cleanTiles(b.tiles) : [];
  const shop_ids = [...new Set(Array.isArray(b.shop_ids) ? b.shop_ids.filter((x): x is string => typeof x === "string" && x.length <= 64) : [])].slice(
    0,
    GROUP_MAX_SHOPS
  );
  const rule = isRule(b.rule) ? b.rule : null;
  const image_key = isKey(b.image_key) ? b.image_key : null;
  const cover = (b.cover === "left" || b.cover === "wide") && kind === "shops" ? b.cover : "text";
  const g = {
    kind,
    title: text(b, "title", 24),
    sub: text(b, "sub", 30),
    cover,
    image_key,
    color: isHex(b.color) ? b.color.toUpperCase() : "#FFE4D6",
    rule,
    shop_ids: JSON.stringify(kind === "shops" && !rule ? shop_ids : []),
    tiles: JSON.stringify(tiles),
    page,
    spot: page === "home" ? (has(HOME_SPOTS, b.spot) ? b.spot : "banner") : "",
    paid: b.paid === true && !rule ? 1 : 0,
    ...time,
    status: on ? "on" : "draft",
  };
  if (!on) return g;
  if (!g.title) return { error: "ใส่ชื่อชุดก่อน" };
  if (cover !== "text" && !image_key) return { error: "ใส่รูปปกก่อน หรือเลือกปกแบบข้อความ" };
  if (kind === "tiles" && tiles.length < 2) return { error: "การ์ดลัดต้องมีอย่างน้อย 2 ใบ" };
  if (kind === "shops" && !rule && shop_ids.length < GROUP_MIN_SHOPS) return { error: `เลือกร้านอย่างน้อย ${GROUP_MIN_SHOPS} ร้าน` };
  if (g.ends_at != null && g.ends_at <= t) return { error: "เวลาจบผ่านไปแล้ว" };
  return g;
}

admin.put("/home-extras/groups/:id", async (c) => {
  const t = now();
  const id = c.req.param("id") === "new" ? newId() : c.req.param("id");
  const b = await body(c);
  const g = cleanGroup(b, t);
  if ("error" in g) return c.json({ error: g.error }, 400);
  const old = await c.env.DB.prepare("SELECT page, spot, sort FROM home_groups WHERE id = ?").bind(id).first<{ page: string; spot: string; sort: number }>();
  if (!old && c.req.param("id") !== "new") return c.json({ error: "ไม่พบชุดนี้แล้ว" }, 404);
  // ชุดใหม่หรือย้ายที่ = ไปอยู่ท้ายสุด · at = "first" ขึ้นก่อนชุดอื่นในจุดเดียวกัน
  let sort = old?.sort ?? 0;
  if (!old || old.page !== g.page || old.spot !== g.spot) {
    const edge = await c.env.DB.prepare("SELECT MIN(sort) AS lo, MAX(sort) AS hi FROM home_groups").first<{ lo: number | null; hi: number | null }>();
    sort = b.at === "first" ? (edge?.lo ?? 1) - 1 : (edge?.hi ?? 0) + 1;
  }
  await put(c, "home_groups", id, { ...g, sort }, t).run();
  c.set("audit", { target_type: "other", target_id: id, detail: `${savedSay(g, t)}ชุดการ์ด: ${g.title || "ยังไม่มีชื่อ"}` });
  return c.json({ id, ...(await groups(c)) });
});

/** เลื่อนขึ้น/ลง: สลับกับชุดข้าง ๆ ในหน้าเดียวกัน · ข้ามจุดของหน้าแรก = ย้ายไปจุดถัดไป */
admin.post("/home-extras/groups/:id/move", async (c) => {
  const id = c.req.param("id");
  const up = (await body(c)).up === true;
  const { results } = await c.env.DB.prepare("SELECT id, page, spot, sort FROM home_groups ORDER BY sort, created_at").all<{
    id: string;
    page: string;
    spot: string;
    sort: number;
  }>();
  const me = results.find((g) => g.id === id);
  if (!me) return c.json({ error: "ไม่พบชุดนี้แล้ว" }, 404);
  const spots = Object.keys(HOME_SPOTS);
  const peers = results.filter((g) => g.page === me.page && g.spot === me.spot);
  const at = peers.indexOf(me) + (up ? -1 : 1);
  if (peers[at]) {
    peers.splice(peers.indexOf(me), 1);
    peers.splice(at, 0, me);
  } else if (me.page === "home") {
    const next = spots[spots.indexOf(me.spot) + (up ? -1 : 1)];
    if (!next) return c.json(await groups(c));
    const there = results.filter((g) => g.page === "home" && g.spot === next);
    if (up) there.push(me);
    else there.unshift(me);
    me.spot = next;
    peers.length = 0;
    peers.push(...there);
  }
  // เลขลำดับใหม่ทั้งหมดตามที่เห็น
  const order = [...peers, ...results.filter((g) => !peers.includes(g))];
  await c.env.DB.batch(order.map((g, i) => c.env.DB.prepare("UPDATE home_groups SET sort = ?, spot = ? WHERE id = ?").bind(i, g.spot, g.id)));
  return c.json(await groups(c));
});

// ---------- หยุด แสดงต่อ และลบ ใช้ร่วมกัน ----------
for (const [path, table, list, what] of [
  ["popups", "home_popups", popups, "หน้าต่างตอนเปิดแอป"],
  ["groups", "home_groups", groups, "ชุดการ์ด"],
] as const) {
  admin.post(`/home-extras/${path}/:id/stop`, async (c) => {
    const id = c.req.param("id") ?? "";
    const r = await c.env.DB.prepare(`UPDATE ${table} SET status = 'stopped', updated_at = ? WHERE id = ? AND status = 'on' RETURNING title`)
      .bind(now(), id)
      .first<{ title: string }>();
    if (!r) return c.json({ error: "อันนี้ไม่ได้แสดงอยู่" }, 409);
    c.set("audit", { target_type: "other", target_id: id, detail: `หยุด${what}: ${r.title}` });
    return c.json(await list(c));
  });
  admin.delete(`/home-extras/${path}/:id`, async (c) => {
    const id = c.req.param("id") ?? "";
    const r = await c.env.DB.prepare(`DELETE FROM ${table} WHERE id = ? AND status != 'on' RETURNING title`).bind(id).first<{ title: string }>();
    if (!r) return c.json({ error: "หยุดแสดงก่อนลบ" }, 409);
    await c.env.DB.prepare("DELETE FROM home_seen WHERE item = ?").bind(id).run();
    c.set("audit", { target_type: "other", target_id: id, detail: `ลบ${what}: ${r.title || "ยังไม่มีชื่อ"}` });
    return c.json(await list(c));
  });
}

export default admin;
