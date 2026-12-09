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
export type OptChoice = { id: string; name: string; price: number };
export type OptGroup = { id: string; name: string; min: number; max: number; choices: OptChoice[] };
/** ราคาเพิ่ม + ข้อความตัวเลือก (ฝั่งแสดงผล; เซิร์ฟเวอร์คิดซ้ำเสมอ) */
export function describeChoices(groups: OptGroup[] = [], choices: string[]) {
  let extra = 0;
  const names: string[] = [];
  for (const g of groups)
    for (const c of g.choices)
      if (choices.includes(`${g.id}:${c.id}`)) (extra += c.price), names.push(c.name);
  return { extra, text: names.join(", ") };
}

/** ตำแหน่งผู้ใช้ (ถามเฉพาะเมื่อเคยอนุญาตแล้ว หรือกดขอเอง) */
type Loc = { lat: number; lng: number };
export function useMyLocation(): [Loc | null, () => Promise<void>] {
  const [loc, setLoc] = useState<Loc | null>(() => {
    try {
      return JSON.parse(sessionStorage.getItem("ktn_loc") ?? "null");
    } catch {
      return null;
    }
  });
  const ask = async () => {
    const l = await getLocation();
    try {
      sessionStorage.setItem("ktn_loc", JSON.stringify(l));
    } catch {}
    setLoc(l);
  };
  useEffect(() => {
    if (loc || !navigator.permissions) return;
    navigator.permissions
      .query({ name: "geolocation" as PermissionName })
      .then((p) => {
        if (p.state === "granted") ask().catch(() => {});
      })
      .catch(() => {});
  }, []);
  return [loc, ask];
}

/** ระยะทางโดยประมาณ (เส้นตรง × 1.3 ตามที่ระบบคิดค่าส่ง) */
export function distanceText(a: Loc | null, b: { lat: number | null; lng: number | null }): { m: number; text: string } | null {
  if (!a || b.lat == null || b.lng == null) return null;
  const R = 6371000;
  const toR = (d: number) => (d * Math.PI) / 180;
  const dLat = toR(b.lat - a.lat);
  const dLng = toR(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toR(a.lat)) * Math.cos(toR(b.lat)) * Math.sin(dLng / 2) ** 2;
  const m = Math.round(2 * R * Math.asin(Math.sqrt(h)) * 1.3);
  return { m, text: m < 1000 ? `${Math.round(m / 10) * 10} ม.` : `${(m / 1000).toFixed(1)} กม.` };
}
