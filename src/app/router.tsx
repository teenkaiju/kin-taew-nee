import { useEffect, useState, type AnchorHTMLAttributes, type MouseEvent } from "react";
import { crossSiteUrl } from "@shared/sites.ts";
import { fromWindow, toWindow, windowShop } from "@shared/help-window.ts";

const listeners = new Set<() => void>();
let lastNav: "push" | "back" | "replace" = "replace";

/** การเปลี่ยนหน้าครั้งล่าสุดเป็นแบบไหน (ใช้เลือกอนิเมชันเปลี่ยนหน้า) */
export const navKind = () => lastNav;

/** เปิดอยู่ในกรอบช่วยตั้งค่าร้านของแอดมิน = รหัสร้าน (ที่อยู่จริงเป็น /admin/window/… แต่โค้ดเว็บร้านเห็นเป็น /shop/…) */
export const helpWindow = windowShop(location.pathname);
/** ตัด / ท้ายที่อยู่ออก: /admin/ กับ /admin เป็นหน้าเดียวกัน */
const appPath = () => fromWindow(location.pathname).replace(/(.)\/+$/, "$1");

/** หน้านี้อยู่อีกเว็บ (ลูกค้า/ร้านค้า/แอดมินแยกที่อยู่กัน) → ที่อยู่เต็มของเว็บนั้น · null = อยู่เว็บนี้ */
export const otherSiteUrl = (to: string) => (helpWindow ? null : crossSiteUrl(location.origin, to));

/**
 * แต่ละหน้าในประวัติจำ 2 อย่างไว้ใน history.state: รหัสของหน้านั้น (ใช้จำตำแหน่งเลื่อน) และมาจากหน้าไหน
 * → กดกลับแล้วอยู่ตำแหน่งเดิม และลิงก์ที่ชี้ไปหน้าก่อนหน้าพอดี = ย้อนกลับจริง ไม่เปิดหน้าใหม่ซ้อน
 */
type Entry = { ktn: string; from?: string };
const entry = () => (history.state as Entry | null) ?? null;
const spots = new Map<string, number>();
const here = () => appPath() + location.search + location.hash;
const newKey = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
/** รหัสของหน้าที่แสดงอยู่ (popstate เปลี่ยน history.state ไปแล้วก่อนเราได้จำตำแหน่งของหน้าเดิม) */
let shownKey: string | null = null;
let shownPath = location.pathname;
let restoreTo: number | null = null;
let goingBack = 0;

function mark(): string {
  const now = entry()?.ktn ?? newKey();
  if (!entry()?.ktn) history.replaceState({ ...history.state, ktn: now }, "");
  return (shownKey = now);
}

/** still = เปลี่ยนหน้าโดยไม่เลื่อนเข้า (หน้าที่แล้วทำการเคลื่อนไหวเองแล้ว) */
export function navigate(to: string, replace = false, still = false) {
  const away = otherSiteUrl(to);
  if (away) return void (replace ? location.replace(away) : location.assign(away));
  const real = helpWindow ? toWindow(helpWindow, to) : to;
  if (!real) return void window.open(to, "_blank", "noopener");
  lastNav = replace || still ? "replace" : "push";
  const key = newKey();
  if (replace) history.replaceState({ ktn: key, from: entry()?.from } satisfies Entry, "", real);
  else {
    spots.set(mark(), window.scrollY);
    history.scrollRestoration = "manual";
    history.pushState({ ktn: key, from: here() } satisfies Entry, "", real);
  }
  shownKey = key;
  shownPath = location.pathname;
  restoreTo = null;
  window.scrollTo(0, 0);
  listeners.forEach((l) => l());
}

/** หน้าที่กดลิงก์มา (ถ้าตรงกับแบบที่ยอมรับ) · ใช้ทำปุ่มกลับของหน้าที่เข้าได้หลายทาง */
export const cameFrom = (ok: RegExp) => {
  const from = entry()?.from;
  return from && ok.test(from) ? from : null;
};

/** กดลิงก์ในแอป: ชี้ไปหน้าก่อนหน้าพอดี = ย้อนกลับ (ได้ตำแหน่งเลื่อนเดิม) · หน้าเดิม = เลื่อนขึ้นบน */
function follow(to: string) {
  if (Date.now() - goingBack < 500) return; // แตะซ้ำระหว่างกำลังย้อนกลับ
  if (to === here()) return window.scrollTo({ top: 0, behavior: "smooth" });
  if (entry()?.from === to) {
    goingBack = Date.now();
    history.back();
  } else navigate(to);
}

window.addEventListener("popstate", () => {
  goingBack = 0;
  lastNav = "back";
  if (shownKey) spots.set(shownKey, window.scrollY);
  restoreTo = spots.get(mark()) ?? null;
  // หน้าเดิม (ต่างแค่ #) ไม่มีการวาดใหม่ → เลื่อนเลย
  if (location.pathname === shownPath) restoreScroll();
  shownPath = location.pathname;
  listeners.forEach((l) => l());
});

/**
 * เลื่อนกลับตำแหน่งเดิมหลังวาดหน้าเสร็จ (เรียกจาก App ตอนเปลี่ยนหน้า)
 * เนื้อหายังมาไม่ครบ = รอไม่เกิน 1 วิ · ผู้ใช้แตะจอก่อน = เลิก ไม่แย่งเลื่อน
 */
export function restoreScroll(): void | (() => void) {
  const y = restoreTo;
  restoreTo = null;
  if (y === null) return;
  window.scrollTo(0, y);
  if (Math.abs(window.scrollY - y) < 2) return;
  const until = Date.now() + 1000;
  let raf = 0;
  const stop = () => {
    cancelAnimationFrame(raf);
    for (const type of ["touchstart", "wheel", "keydown"]) removeEventListener(type, stop);
  };
  const step = () => {
    window.scrollTo(0, y);
    if (Math.abs(window.scrollY - y) < 2 || Date.now() > until) return stop();
    raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
  for (const type of ["touchstart", "wheel", "keydown"]) addEventListener(type, stop, { passive: true });
  return stop;
}

/** ฟังเมื่อเปลี่ยนหน้า (ทั้งกดลิงก์และปุ่มย้อนกลับ) · คืนฟังก์ชันเลิกฟัง */
export function onPathChange(l: () => void): () => void {
  listeners.add(l);
  return () => void listeners.delete(l);
}

export function usePath(): string {
  const [path, setPath] = useState(appPath);
  useEffect(() => {
    const l = () => setPath(appPath());
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return path;
}

/** จับคู่ path แบบ "/o/:id" คืนพารามิเตอร์ หรือ null */
export function match(pattern: string, path: string): Record<string, string> | null {
  const p = pattern.split("/").filter(Boolean);
  const s = path.split("/").filter(Boolean);
  if (p.length !== s.length) return null;
  const out: Record<string, string> = {};
  for (let i = 0; i < p.length; i++) {
    if (p[i].startsWith(":")) out[p[i].slice(1)] = decodeURIComponent(s[i]);
    else if (p[i] !== s[i]) return null;
  }
  return out;
}

export function Link({ href, onClick, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  const away = otherSiteUrl(href);
  return (
    <a
      href={away ?? (helpWindow ? (toWindow(helpWindow, href) ?? href) : href)}
      onClick={(e: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(e);
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || away || href.startsWith("http") || href.startsWith("/api/")) return;
        e.preventDefault();
        follow(href);
      }}
      {...rest}
    />
  );
}
