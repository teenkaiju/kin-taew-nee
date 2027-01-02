/** ตะกร้าสินค้า (เก็บใน localStorage แยกตามร้าน) */
import { useEffect, useState } from "react";
import { track } from "./funnel.ts";

/** key = lineKey(...) → จำนวน */
export type Cart = Record<string, number>;

const key = (shopId: string) => `ktn_cart_${shopId}`;
const listeners = new Set<() => void>();

export function readCart(shopId: string): Cart {
  try {
    return JSON.parse(localStorage.getItem(key(shopId)) ?? "{}");
  } catch {
    return {};
  }
}

export function writeCart(shopId: string, cart: Cart) {
  const clean = Object.fromEntries(Object.entries(cart).filter(([, q]) => q > 0));
  // สถิติ: ตะกร้าจากว่างเป็นมีของ = ใส่ตะกร้า
  if (Object.keys(clean).length && !Object.keys(readCart(shopId)).length) track("add_cart");
  try {
    if (Object.keys(clean).length) localStorage.setItem(key(shopId), JSON.stringify(clean));
    else localStorage.removeItem(key(shopId));
  } catch {}
  listeners.forEach((l) => l());
}

export function useCart(shopId: string): [Cart, (c: Cart) => void] {
  const [cart, setCart] = useState<Cart>(() => readCart(shopId));
  useEffect(() => {
    const l = () => setCart(readCart(shopId));
    listeners.add(l);
    l();
    return () => void listeners.delete(l);
  }, [shopId]);
  return [cart, (c) => writeCart(shopId, c)];
}

/** รายการในตะกร้า: key = id เมนู หรือ id#ตัวเลือก#หมายเหตุ (เมนูมีตัวเลือก) */
export function lineKey(itemId: string, choices: string[] = [], note = ""): string {
  const n = note.trim();
  if (!choices.length && !n) return itemId;
  return `${itemId}#${[...choices].sort().join(",")}#${encodeURIComponent(n)}`;
}
export function parseLineKey(key: string): { id: string; choices: string[]; note: string } {
  const [id, ch = "", note = ""] = key.split("#");
  return { id, choices: ch ? ch.split(",") : [], note: note ? decodeURIComponent(note) : "" };
}

/** โค้ดที่กด "ใช้" จากหน้าร้าน รอใส่ให้ในตะกร้า (จำในแท็บนี้ · แยกตามร้าน) */
const codeKey = (shopId: string) => `ktn_code_${shopId}`;
export function pickedCode(shopId: string): string | null {
  try {
    return sessionStorage.getItem(codeKey(shopId));
  } catch {
    return null;
  }
}
export function pickCode(shopId: string, code: string | null) {
  try {
    if (code) sessionStorage.setItem(codeKey(shopId), code);
    else sessionStorage.removeItem(codeKey(shopId));
  } catch {}
}
