/**
 * ของเสริมหน้าแรกที่แอดมินตั้งเอง (เจ้าของสั่ง 2 ม.ค. 2570 · #313): หน้าต่างตอนเปิดแอป · แถบปักหมุด · ชุดการ์ด
 * แอปที่ไม่รู้จักชนิด ตำแหน่ง หรือปลายทางใหม่ต้องข้ามไป ไม่พัง
 */

// ---------- ปลายทางเมื่อกด ----------
/** ปลายทางที่ไม่ต้องเลือกต่อ · ที่เหลือเป็น "ชนิด:ค่า" */
export const PLAIN_TARGETS = { codes: "โค้ดของฉัน", spin: "จับฉลาก", search: "หน้าค้นหา", orders: "ออเดอร์ของฉัน", invite: "ชวนเพื่อน" } as const;
export const RULES = { free: "ส่งฟรี", code: "มีโค้ดลด", new: "เปิดใหม่", rating: "คะแนนดี" } as const;
export type Rule = keyof typeof RULES;
export const isRule = (x: unknown): x is Rule => typeof x === "string" && Object.hasOwn(RULES, x);

/** ที่อยู่บนเว็บของปลายทาง · "" = แค่ปิด · null = ไม่รู้จัก (ทำเหมือนไม่มีปลายทาง) */
export function targetPath(target: string): string | null {
  if (!target) return "";
  const [kind, ...rest] = target.split(":");
  const v = rest.join(":");
  if (kind === "shop" && v) return `/s/${encodeURIComponent(v)}`;
  if (kind === "group" && v) return `/g/${encodeURIComponent(v)}`;
  if (kind === "find" && v) return `/search?q=${encodeURIComponent(v)}`;
  const plain: Record<string, string> = { codes: "/account/codes", spin: "/spin", search: "/search", orders: "/orders", invite: "/account/invite" };
  return !v && Object.hasOwn(plain, kind) ? plain[kind] : null;
}
/** ปลายทางที่แอดมินบันทึกได้ */
export const okTarget = (x: unknown): x is string => typeof x === "string" && x.length <= 120 && targetPath(x) !== null;

// ---------- รูป ----------
/** ขนาดรูปที่ใช้ (พิกเซล) · ใหญ่กว่านี้ย่อให้ เล็กกว่านี้ไม่ให้ใช้ */
export const PICTURES = {
  popup: { w: 1080, h: 810, label: "หน้าต่าง: รูป + ข้อความ" },
  poster: { w: 1080, h: 1440, label: "หน้าต่าง: โปสเตอร์เต็ม" },
  left: { w: 450, h: 660, label: "ชุดการ์ด: ปกด้านซ้าย" },
  wide: { w: 1206, h: 450, label: "ชุดการ์ด: ปกเต็มแถบ" },
  tile: { w: 450, h: 330, label: "การ์ดลัด" },
} as const;
export type Picture = keyof typeof PICTURES;
export const PICTURE_MAX_BYTES = 3 * 1024 * 1024;
export const isPicture = (x: unknown): x is Picture => typeof x === "string" && Object.hasOwn(PICTURES, x);

// ---------- สี ----------
export const isHex = (x: unknown): x is string => typeof x === "string" && /^#[0-9a-f]{6}$/i.test(x);
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** ตัวหนังสือบนพื้นสีนี้: ดำหรือขาว เลือกอันที่อ่านชัดกว่า */
export function inkOn(hex: string): "#111111" | "#FFFFFF" {
  const l = lum(hex);
  return (l + 0.05) / (lum("#111111") + 0.05) >= 1.05 / (l + 0.05) ? "#111111" : "#FFFFFF";
}

// ---------- หน้าต่างตอนเปิดแอป ----------
export const POPUP_KINDS = { ours: "โปรโมชันของเรา", ad: "โฆษณาร้าน", news: "ข่าว" } as const;
export type PopupKind = keyof typeof POPUP_KINDS;
/** ข่าวขึ้นก่อน แล้วโปรของเรา แล้วโฆษณา */
const RANK: Record<string, number> = { news: 0, ours: 1, ad: 2 };
export type Popup = {
  id: string;
  kind: PopupKind;
  layout: "card" | "poster";
  image_url: string | null;
  title: string;
  body: string;
  cta: string;
  target: string;
  often: "once" | "daily";
};
/** จำในเครื่อง: วันที่เห็นล่าสุด และอันที่เห็นแล้ว / กดแล้วหรือไม่ให้แสดงอีก */
export type PopupLog = { day?: string; seen?: string[]; done?: string[] };

/** อันที่จะขึ้นตอนนี้ (ไม่มี = null) · คนละไม่เกิน 1 อันต่อวัน */
export function pickPopup(list: Popup[], log: PopupLog, day: string): Popup | null {
  if (log.day === day) return null;
  return (
    list
      .filter((p) => Object.hasOwn(RANK, p.kind) && !log.done?.includes(p.id) && !(p.often === "once" && log.seen?.includes(p.id)))
      .map((p, i) => ({ p, i }))
      .sort((a, b) => RANK[a.p.kind] - RANK[b.p.kind] || a.i - b.i)[0]?.p ?? null
  );
}
const keep = (list: string[] | undefined, id: string) => [id, ...(list ?? []).filter((x) => x !== id)].slice(0, 100);
export const notePopup = (log: PopupLog, id: string, day: string): PopupLog => ({ ...log, day, seen: keep(log.seen, id) });
export const endPopup = (log: PopupLog, id: string): PopupLog => ({ ...log, done: keep(log.done, id) });

// ---------- แถบปักหมุด ----------
export const PIN_LEVELS = { info: "ทั่วไป", warn: "ควรรู้", urgent: "ด่วน" } as const;
export type PinLevel = keyof typeof PIN_LEVELS;
export type Pin = { id: string; level: PinLevel; title: string; body: string; target: string; closable: boolean; until: number | null };
/** ที่แอดมินบันทึกไว้ · ปิดแล้วยังเก็บข้อความไว้ใช้ครั้งหน้า */
export type PinSaved = Omit<Pin, "id"> & { on: boolean; at: number };
export const PIN_OFF: PinSaved = { on: false, level: "info", title: "", body: "", target: "", closable: true, until: null, at: 0 };
export const PIN_TITLE_MAX = 40;
export const PIN_BODY_MAX = 80;

export function livePin(s: PinSaved, t: number): Pin | null {
  if (!s.on || !s.title || (s.until != null && s.until <= t)) return null;
  const { on: _on, at, ...pin } = s;
  return { id: String(at), ...pin };
}
export function readPin(raw: string | null | undefined): PinSaved {
  try {
    return { ...PIN_OFF, ...(JSON.parse(raw ?? "{}") as Partial<PinSaved>) };
  } catch {
    return PIN_OFF;
  }
}
/** แอปร้าน: กดแล้วไปไหนไม่ได้ (ห้ามมีทางไปเติม Token) */
export function cleanPin(b: Record<string, unknown>, app: "customer" | "shop", t: number): PinSaved | { error: string } {
  const text = (k: string, max: number) => (typeof b[k] === "string" ? (b[k] as string).replace(/\s+/g, " ").trim().slice(0, max) : "");
  const on = b.on === true;
  const title = text("title", PIN_TITLE_MAX);
  if (on && !title) return { error: "ใส่หัวข้อก่อนเปิดแถบ" };
  if (typeof b.level !== "string" || !Object.hasOwn(PIN_LEVELS, b.level)) return { error: "เลือกระดับของประกาศ" };
  const target = app === "shop" ? "" : (b.target ?? "");
  if (!okTarget(target)) return { error: "ปลายทางไม่ถูกต้อง" };
  const until = b.until == null ? null : Math.floor(Number(b.until));
  if (until != null && (!Number.isFinite(until) || until > t + 90 * 86400)) return { error: "ตั้งเวลาได้ไม่เกิน 90 วัน" };
  if (on && until != null && until <= t) return { error: "เวลาปิดต้องอยู่หลังจากตอนนี้" };
  return { on, level: b.level as PinLevel, title, body: text("body", PIN_BODY_MAX), target, closable: b.closable !== false, until, at: t };
}

// ---------- ชุดการ์ด ----------
/** ตำแหน่งในหน้าแรก เรียงตามหน้าจอ */
export const HOME_SPOTS = {
  top: "ก่อนหมวดหมู่",
  cats: "ใต้หมวดหมู่",
  banner: "ใต้แบนเนอร์",
  again: "ใต้สั่งอีกครั้ง",
  spin: "ใต้จับฉลาก",
  popular: "ใต้ยอดนิยม",
} as const;
export type HomeSpot = keyof typeof HOME_SPOTS;
export const GROUP_PAGES = { home: "หน้าแรก", search: "หน้าค้นหา", received: "หลังได้รับอาหาร" } as const;
export type GroupPage = keyof typeof GROUP_PAGES;
export const TILE_ICONS = ["truck", "ticket", "shop", "star", "bowl", "gift"] as const;
export type TileIcon = (typeof TILE_ICONS)[number];
export type Tile = { title: string; sub: string; icon: string; image_url: string | null; target: string };
export type Group = {
  id: string;
  kind: "shops" | "tiles";
  title: string;
  sub: string;
  cover: "text" | "left" | "wide";
  image_url: string | null;
  color: string;
  page: GroupPage;
  spot: string;
  ad: boolean;
  ends_at: number | null;
  /** ป้ายบนการ์ดร้าน เช่น "ส่งฟรี" */
  tag: string | null;
  shop_ids: string[];
  tiles: Tile[];
};
/** เหลือร้านที่สั่งได้น้อยกว่านี้ = ซ่อนทั้งชุด */
export const GROUP_MIN_SHOPS = 2;
export const GROUP_MAX_SHOPS = 30;
export const TILES_MAX = 8;
export const DEFAULT_COLOR = "#FFE4D6";

/** ร้านของชุดที่สั่งได้ตอนนี้ตามลำดับเดิม · น้อยเกิน = [] */
export function openIn<T extends { id: string; is_open: boolean }>(g: { shop_ids: string[] }, shops: T[]): T[] {
  const by = new Map(shops.map((s) => [s.id, s]));
  const list = g.shop_ids.flatMap((id) => {
    const s = by.get(id);
    return s?.is_open ? [s] : [];
  });
  return list.length < GROUP_MIN_SHOPS ? [] : list;
}
