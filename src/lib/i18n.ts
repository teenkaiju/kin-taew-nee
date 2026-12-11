/**
 * 2 ภาษา ไทย / อังกฤษ
 * - เขียนข้อความในโค้ดเป็นภาษาไทยตามเดิม ครอบด้วย t("…") — ข้อความไทยคือ key
 * - คำแปลอังกฤษอยู่ใน src/locales/en.ts (ไม่มีคำแปล = แสดงภาษาไทย)
 * - ค่าแทรก: t("ออเดอร์ #{code}", { code }) — ใส่ {ชื่อ} ทั้งในไทยและอังกฤษ
 * - ข้อความ error จากเซิร์ฟเวอร์ (ภาษาไทย) ก็แปลผ่าน t() ได้ ถ้ามีใน en.ts
 */
import { useEffect, useState } from "react";
import { EN } from "@/locales/en.ts";

export type Lang = "th" | "en";
const KEY = "ktn_lang";
const listeners = new Set<() => void>();

function initial(): Lang {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "th" || saved === "en") return saved;
  } catch {}
  return typeof navigator !== "undefined" && !/^th\b/i.test(navigator.language || "th") ? "en" : "th";
}

let lang: Lang = initial();
syncDocument();

function syncDocument() {
  if (typeof document === "undefined") return;
  document.documentElement.lang = lang;
  // ให้ service worker รู้ภาษา (ใช้เลือกข้อความแจ้งเตือน)
  if (typeof caches !== "undefined")
    caches
      .open("ktn-meta")
      .then((c) => c.put("/__lang", new Response(lang)))
      .catch(() => {});
}

export const getLang = () => lang;

export function setLang(next: Lang) {
  lang = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {}
  syncDocument();
  listeners.forEach((l) => l());
}

/** ใช้ในคอมโพเนนต์ระดับบนสุด เพื่อวาดใหม่ทั้งแอปเมื่อเปลี่ยนภาษา */
export function useLang(): Lang {
  const [v, setV] = useState(lang);
  useEffect(() => {
    const l = () => setV(lang);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return v;
}

type Vars = Record<string, string | number | null | undefined>;
const fill = (s: string, vars?: Vars) => (vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k] ?? "") : m)) : s);

/** อังกฤษ: "1 items" → "1 item" (ข้อความแปลเขียนเป็นพหูพจน์ไว้ ค่า 1 ต้องเป็นเอกพจน์) */
const singular = (s: string) => s.replace(/(^|[^\d.,])1 (item|order|slip|code|ticket)s\b/g, "$11 $2");

export function t(th: string, vars?: Vars): string {
  if (lang === "en") {
    const en = EN[th];
    if (en !== undefined) return singular(fill(en, vars));
    if (import.meta.env?.DEV && /[฀-๿]/.test(th)) console.debug("[i18n] missing:", th);
  }
  return fill(th, vars);
}

/**
 * ตารางข้อความระดับโมดูล (เช่น STATUS_TH) — แปลตอนอ่าน ไม่ใช่ตอนสร้าง จึงเปลี่ยนภาษาได้ทันที
 * ใช้ได้กับ object/array ซ้อนกัน: ค่าที่เป็นข้อความผ่าน t() ทุกครั้งที่อ่าน
 */
export function translated<T extends object>(table: T): T {
  return new Proxy(table, {
    get(target, key, receiver) {
      const v = Reflect.get(target, key, receiver);
      if (typeof v === "string") return t(v);
      if (v && typeof v === "object") return translated(v);
      return v;
    },
  });
}

/** locale สำหรับตัวเลข/วันที่ */
export const locale = () => (lang === "en" ? "en-GB" : "th-TH");
