/**
 * 2 ภาษา ไทย / อังกฤษ
 * - เขียนข้อความในโค้ดเป็นภาษาไทยตามเดิม ครอบด้วย t("…") — ข้อความไทยคือ key
 * - คำแปลอังกฤษอยู่ใน src/locales/en.ts (ไม่มีคำแปล = แสดงภาษาไทย)
 * - ค่าแทรก: t("ออเดอร์ #{code}", { code }) — ใส่ {ชื่อ} ทั้งในไทยและอังกฤษ
 * - ข้อความ error จากเซิร์ฟเวอร์ (ภาษาไทย) ก็แปลผ่าน t() ได้ ถ้ามีใน en.ts
 * - en.ts โหลดแยกเฉพาะคนที่ใช้ภาษาอังกฤษ (ไฟล์ราว 45 KB gzip ไม่ต้องโหลดให้คนไทยทุกคน) · ดู i18nReady()
 */
import { useEffect, useState } from "react";

let EN: Record<string, string> | null = null;
let enLoading: Promise<void> | null = null;
function loadEN(): Promise<void> {
  enLoading ??= import("@/locales/en.ts")
    .then((m) => {
      EN = m.EN;
      listeners.forEach((l) => l());
    })
    .catch(() => {
      enLoading = null; // เน็ตสะดุด: ครั้งหน้าลองใหม่ (ระหว่างนี้แสดงภาษาไทย)
    });
  return enLoading;
}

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

/** รอคำแปลก่อนวาดหน้าแรก (ภาษาไทยไม่ต้องรอ) — main.tsx เรียกก่อน render */
export const i18nReady = (): Promise<void> => (lang === "en" ? loadEN() : Promise.resolve());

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
  if (next === "en" && !EN) void loadEN();
}

/** ใช้ในคอมโพเนนต์ระดับบนสุด เพื่อวาดใหม่ทั้งแอปเมื่อเปลี่ยนภาษา */
export function useLang(): Lang {
  // นับรอบ ไม่ใช่เก็บภาษา: คำแปลโหลดเสร็จทีหลังการกด ภาษาเท่าเดิมแต่ต้องวาดใหม่
  const [, again] = useState(0);
  useEffect(() => {
    const l = () => again((n) => n + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return lang;
}

type Vars = Record<string, string | number | null | undefined>;
const fill = (s: string, vars?: Vars) => (vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k] ?? "") : m)) : s);

/** อังกฤษ: "1 items" → "1 item" (ข้อความแปลเขียนเป็นพหูพจน์ไว้ ค่า 1 ต้องเป็นเอกพจน์) */
const singular = (s: string) => s.replace(/(^|[^\d.,])1 (item|order|slip|code|ticket)s\b/g, "$11 $2");

export function t(th: string, vars?: Vars): string {
  if (lang === "en" && EN) {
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
