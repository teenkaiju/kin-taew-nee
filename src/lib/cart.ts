import { useEffect, useState } from "react";

export type Cart = Record<string, number>; // menu item id → qty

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

export function getLocation(): Promise<{ lat: number; lng: number }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("เครื่องนี้ไม่รองรับการหาตำแหน่ง"));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => reject(new Error("ไม่ได้รับอนุญาตให้ใช้ตำแหน่ง")),
      { enableHighAccuracy: true, timeout: 15000 }
    );
  });
}
