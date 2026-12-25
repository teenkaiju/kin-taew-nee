/** หมวดที่ร้านปิดเสียงไว้ จำในเครื่องให้หน้าออเดอร์ใช้โดยไม่ต้องถามเซิร์ฟเวอร์ */
import type { ShopNoteCategory, ShopNotePrefs } from "@shared/shop-notes.ts";

const KEY = "ktn-shop-muted";

export function rememberMuted(p: ShopNotePrefs) {
  try {
    localStorage.setItem(
      KEY,
      Object.keys(p)
        .filter((k) => !p[k as ShopNoteCategory])
        .join(",")
    );
  } catch {
    // เก็บไม่ได้ = เสียงดังตามปกติ
  }
}

export function isMuted(k: ShopNoteCategory): boolean {
  try {
    return (localStorage.getItem(KEY) ?? "").split(",").includes(k);
  } catch {
    return false;
  }
}
