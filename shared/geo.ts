/** ระยะทางและการคิดระยะ — ใช้ร่วมกันทั้งเซิร์ฟเวอร์และแอป */
export type LatLng = { lat: number; lng: number };

/** ตัวคูณจากระยะเส้นตรงเป็นระยะถนนโดยประมาณ (ค่าเริ่มต้น ถ้าไม่ได้ตั้ง ROAD_FACTOR) */
export const DEFAULT_ROAD_FACTOR = 1.3;

/** ระยะเส้นตรง (กม.) แบบ haversine */
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** ระยะถนนโดยประมาณ (กม.) */
export const roadDistanceKm = (lat1: number, lng1: number, lat2: number, lng2: number, factor = DEFAULT_ROAD_FACTOR) =>
  haversineKm(lat1, lng1, lat2, lng2) * factor;

/** "350 ม." / "1.2 กม." */
export function formatDistance(m: number): string {
  return m < 1000 ? `${Math.round(m / 10) * 10} ม.` : `${(m / 1000).toFixed(1)} กม.`;
}
