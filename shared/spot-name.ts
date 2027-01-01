import { haversineKm, type LatLng } from "./geo.ts";

/** ชื่อใกล้หมุดพร้อมระยะ ใกล้สุดก่อน (หน้าปักหมุด "สั่งจาก") · ไม่เกิน 150 ม. */
export function namesNear(at: LatLng, names: (readonly [string, number, number])[], most = 5): { name: string; m: number }[] {
  const out = new Map<string, number>();
  for (const [name, lat, lng] of names) {
    if (Math.abs(lat - at.lat) > 0.0016 || Math.abs(lng - at.lng) > 0.0016) continue;
    const m = haversineKm(at.lat, at.lng, lat, lng) * 1000;
    if (m <= 150 && m < (out.get(name) ?? Infinity)) out.set(name, m);
  }
  return [...out]
    .map(([name, m]) => ({ name, m: Math.round(m) }))
    .sort((a, b) => a.m - b.m)
    .slice(0, most);
}

/**
 * ชื่อของจุดที่ยืนอยู่: ที่อยู่ที่บันทึกไว้ก่อน (ในระยะ 100 ม.) แล้วหอหรือตึกที่ใกล้สุด (80 ม.) · ไม่มี = null ไม่เดา
 * far = ห่างเกิน 25 ม. ให้ขึ้นว่า "ใกล้ ..." เพราะตำแหน่งมือถือคลาดได้หลายสิบเมตร
 */
export function spotName<A extends { label: string; lat: number; lng: number }>(at: LatLng, saved: A[], names: (readonly [string, number, number])[]) {
  const m = (lat: number, lng: number) => haversineKm(at.lat, at.lng, lat, lng) * 1000;
  const mine = saved.map((a) => ({ a, d: m(a.lat, a.lng) })).sort((x, y) => x.d - y.d)[0];
  const here = mine && mine.d <= 100 ? mine.a : null;
  const near = names
    // ห่างเกินราว 100 ม. แน่ ๆ ไม่ต้องคิดระยะเต็ม
    .filter(([, lat, lng]) => Math.abs(lat - at.lat) < 0.001 && Math.abs(lng - at.lng) < 0.001)
    .map(([name, lat, lng]) => ({ name, d: m(lat, lng) }))
    .filter((p) => p.d <= 80)
    .sort((a, b) => a.d - b.d);
  const place = near[0]?.name ?? null;
  return { name: here?.label ?? place, far: !here && !!near[0] && near[0].d > 25, saved: here, place, near: [...new Set(near.map((p) => p.name))].slice(0, 3) };
}
