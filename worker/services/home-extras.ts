/** ของเสริมหน้าแรกที่แอดมินตั้งเอง: อ่านจากฐานข้อมูลแล้วคัดเฉพาะที่ขึ้นตอนนี้ (กติกา shared/home-extras.ts) */
import type { Env, Shop } from "../types.ts";
import { listedSql } from "../../shared/shop-hold.ts";
import {
  GROUP_MAX_SHOPS,
  isRule,
  livePin,
  readPin,
  RULES,
  type Group,
  type GroupPage,
  type Pin,
  type PinSaved,
  type Popup,
  type PopupKind,
  type Rule,
} from "../../shared/home-extras.ts";
import { imageUrl } from "./shops.ts";
import { ids } from "./pick.ts";

export type PopupRow = {
  id: string;
  kind: PopupKind;
  layout: "card" | "poster";
  image_key: string | null;
  title: string;
  body: string;
  cta: string;
  target: string;
  shop_id: string | null;
  audience: "all" | "new" | "ordered";
  often: "once" | "daily";
  starts_at: number;
  ends_at: number | null;
  status: "draft" | "on" | "stopped";
  created_at: number;
  updated_at: number;
};
export type TileRow = { title: string; sub: string; icon: string; image_key: string | null; target: string };
export type GroupRow = {
  id: string;
  kind: "shops" | "tiles";
  title: string;
  sub: string;
  cover: "text" | "left" | "wide";
  image_key: string | null;
  color: string;
  rule: string | null;
  shop_ids: string;
  tiles: string;
  page: GroupPage;
  spot: string;
  sort: number;
  paid: number;
  starts_at: number;
  ends_at: number | null;
  status: "draft" | "on" | "stopped";
  created_at: number;
  updated_at: number;
};

export const parseList = <T>(raw: string): T[] => {
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};

const KEYS = { popups: "home_popups_on", customer: "pin_customer", shop: "pin_shop" } as const;
export async function homeSettings(env: Env): Promise<{ popups: boolean; customer: PinSaved; shop: PinSaved }> {
  const { results } = await env.DB.prepare("SELECT key, value FROM platform_settings WHERE key IN (?, ?, ?)")
    .bind(...Object.values(KEYS))
    .all<{ key: string; value: string }>();
  const v = new Map(results.map((r) => [r.key, r.value]));
  return { popups: v.get(KEYS.popups) === "1", customer: readPin(v.get(KEYS.customer)), shop: readPin(v.get(KEYS.shop)) };
}
export const saveHomeSetting = (env: Env, key: keyof typeof KEYS, value: string) =>
  env.DB.prepare("INSERT INTO platform_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(KEYS[key], value);

export async function shopPin(env: Env, t: number): Promise<Pin | null> {
  const r = await env.DB.prepare("SELECT value FROM platform_settings WHERE key = ?").bind(KEYS.shop).first<{ value: string }>();
  return livePin(readPin(r?.value), t);
}

const LISTED = `s.status = 'approved' AND s.fee_overdue = 0 AND s.demo_only = 0 AND ${listedSql("s")}`;
const LIVE = "status = 'on' AND starts_at <= ?1 AND (ends_at IS NULL OR ends_at > ?1)";
const NEW_DAYS = 30;
/** คะแนนดี: อย่างน้อย 4.5 จากรีวิว 5 อันขึ้นไป */
const GOOD_RATING = 4.5;
const GOOD_COUNT = 5;

/** ร้านส่งฟรี: มีช่วงระยะที่ค่าส่ง 0 หรือครบยอดแล้วส่งฟรี */
function shipsFree(s: Pick<Shop, "accept_delivery" | "delivery_config">) {
  if (!s.accept_delivery) return false;
  try {
    const d = JSON.parse(s.delivery_config) as { fee_tiers?: { fee: number }[]; rules?: { type: string }[] };
    return !!d.fee_tiers?.some((x) => x.fee === 0) || !!d.rules?.some((r) => r.type === "free_over");
  } catch {
    return false;
  }
}

/** ร้านที่ตรงเงื่อนไข ใหม่สุดหรือคะแนนสูงสุดก่อน */
export async function shopsByRule(env: Env, rule: Rule, t: number): Promise<string[]> {
  const pick = async (where: string, order: string, ...args: unknown[]) =>
    (
      await env.DB.prepare(`SELECT s.id FROM shops s WHERE ${LISTED} AND ${where} ORDER BY ${order} LIMIT ${GROUP_MAX_SHOPS}`)
        .bind(...args)
        .all<{ id: string }>()
    ).results.map((r) => r.id);
  if (rule === "new") return pick("COALESCE(s.approved_at, s.created_at) > ?1", "COALESCE(s.approved_at, s.created_at) DESC", t - NEW_DAYS * 86400);
  if (rule === "rating")
    return pick(
      "s.rating_count >= ?1 AND s.rating_sum * 1.0 / s.rating_count >= ?2",
      "s.rating_sum * 1.0 / s.rating_count DESC, s.rating_count DESC",
      GOOD_COUNT,
      GOOD_RATING
    );
  if (rule === "code")
    return pick(
      `EXISTS (SELECT 1 FROM discount_codes c WHERE c.shop_id = s.id AND c.active = 1 AND c.admin_suspended_at IS NULL AND c.show_public = 1
        AND c.starts_at <= ?1 AND (c.ends_at IS NULL OR c.ends_at >= ?1))`,
      "s.rating_count DESC, s.name",
      t
    );
  const { results } = await env.DB.prepare(
    `SELECT s.id, s.accept_delivery, s.delivery_config FROM shops s WHERE ${LISTED} AND s.accept_delivery = 1 ORDER BY s.rating_count DESC, s.name`
  ).all<Pick<Shop, "id" | "accept_delivery" | "delivery_config">>();
  return results
    .filter(shipsFree)
    .slice(0, GROUP_MAX_SHOPS)
    .map((s) => s.id);
}

/** ร้านที่เลือกเองซึ่งยังแสดงได้ ตามลำดับที่แอดมินเรียง */
async function stillListed(env: Env, list: string[]) {
  if (!list.length) return [];
  const { results } = await env.DB.prepare(`SELECT s.id FROM shops s WHERE ${LISTED} AND s.id IN (SELECT value FROM json_each(?))`)
    .bind(ids(list))
    .all<{ id: string }>();
  const ok = new Set(results.map((r) => r.id));
  return list.filter((id) => ok.has(id));
}

export function showTiles(raw: string) {
  return parseList<TileRow>(raw).map(({ image_key, ...x }) => ({ ...x, image_url: imageUrl(image_key) }));
}

async function showGroup(env: Env, g: GroupRow, t: number, byRule: (r: Rule) => Promise<string[]>): Promise<Group> {
  const rule = isRule(g.rule) ? g.rule : null;
  return {
    id: g.id,
    kind: g.kind,
    title: g.title,
    sub: g.sub,
    cover: g.image_key ? g.cover : "text",
    image_url: imageUrl(g.image_key),
    color: g.color,
    page: g.page,
    spot: g.spot,
    ad: !!g.paid,
    ends_at: g.ends_at,
    tag: rule && rule !== "rating" ? RULES[rule] : null,
    shop_ids: g.kind === "tiles" ? [] : rule ? await byRule(rule) : await stillListed(env, parseList<string>(g.shop_ids)),
    tiles: showTiles(g.tiles),
  };
}

const ruleCache = (env: Env, t: number) => {
  const got = new Map<Rule, Promise<string[]>>();
  return (r: Rule) => {
    if (!got.has(r)) got.set(r, shopsByRule(env, r, t));
    return got.get(r)!;
  };
};

/** ชุดการ์ดที่ขึ้นตอนนี้ทุกหน้า */
export async function liveGroups(env: Env, t: number): Promise<Group[]> {
  const { results } = await env.DB.prepare(`SELECT * FROM home_groups WHERE ${LIVE} ORDER BY sort, created_at LIMIT 40`).bind(t).all<GroupRow>();
  const byRule = ruleCache(env, t);
  return Promise.all(results.map((g) => showGroup(env, g, t, byRule)));
}

/** ชุดเดียวสำหรับหน้าเฉพาะ · id เป็นชื่อเงื่อนไขได้ (การ์ดลัด "ร้านส่งฟรี" ไม่ต้องสร้างชุดก่อน) */
export async function oneGroup(env: Env, id: string, t: number): Promise<Group | null> {
  if (isRule(id))
    return {
      id,
      kind: "shops",
      title: { free: "ร้านส่งฟรี", code: "ร้านที่มีโค้ดลด", new: "ร้านเปิดใหม่", rating: "ร้านคะแนนดี" }[id],
      sub: "",
      cover: "text",
      image_url: null,
      color: "#FFE4D6",
      page: "home",
      spot: "",
      ad: false,
      ends_at: null,
      tag: id === "rating" ? null : RULES[id],
      shop_ids: await shopsByRule(env, id, t),
      tiles: [],
    };
  const g = await env.DB.prepare(`SELECT * FROM home_groups WHERE id = ?2 AND kind = 'shops' AND ${LIVE}`).bind(t, id).first<GroupRow>();
  return g ? showGroup(env, g, t, ruleCache(env, t)) : null;
}

const OPEN_ORDER = "status NOT IN ('completed','cancelled','rejected')";

/**
 * หน้าต่างที่คนนี้มีสิทธิ์เห็น · มีออเดอร์ค้าง = ไม่มีเลย · ประกาศด่วนเปิดอยู่ = เหลือแต่ข่าว
 * วันละอันและ "ไม่ต้องแสดงอีก" จำในเครื่อง (pickPopup)
 */
export async function livePopups(env: Env, userId: string | null, urgent: boolean, t: number): Promise<Popup[]> {
  const { results } = await env.DB.prepare(`SELECT * FROM home_popups WHERE ${LIVE} ORDER BY starts_at DESC LIMIT 30`).bind(t).all<PopupRow>();
  if (!results.length) return [];
  const mine = userId
    ? await env.DB.prepare(
        `SELECT EXISTS (SELECT 1 FROM orders WHERE customer_id = ?1 AND ${OPEN_ORDER} AND updated_at > ?2) AS busy,
           EXISTS (SELECT 1 FROM orders WHERE customer_id = ?1 AND status = 'completed') AS ordered`
      )
        .bind(userId, t - 86400)
        .first<{ busy: number; ordered: number }>()
    : null;
  if (mine?.busy) return [];
  const ads = new Set(
    await stillListed(
      env,
      results.flatMap((p) => (p.kind === "ad" && p.shop_id ? [p.shop_id] : []))
    )
  );
  return results
    .filter((p) => !(urgent && p.kind !== "news"))
    .filter((p) => p.audience === "all" || (p.audience === "ordered") === !!mine?.ordered)
    .filter((p) => p.kind !== "ad" || (p.shop_id && ads.has(p.shop_id)))
    .filter((p) => p.layout !== "poster" || p.image_key)
    .map((p) => ({
      id: p.id,
      kind: p.kind,
      layout: p.layout,
      image_url: imageUrl(p.image_key),
      title: p.title,
      body: p.body,
      cta: p.cta,
      target: p.kind === "ad" && p.shop_id ? `shop:${p.shop_id}` : p.target,
      often: p.often,
    }));
}

/** จำนวนคนเห็นและคนกดต่ออัน */
export async function seenCounts(env: Env) {
  const { results } = await env.DB.prepare("SELECT item, COUNT(*) AS seen, SUM(tapped) AS tapped FROM home_seen GROUP BY item").all<{
    item: string;
    seen: number;
    tapped: number;
  }>();
  return new Map(results.map((r) => [r.item, { seen: r.seen, tapped: r.tapped }]));
}

export const HOME_SEEN_KEEP_DAYS = 90;
