/** วันที่ของรีวิว: เดือนนี้บอกวันที่ นอกนั้นบอกว่านานแค่ไหนแล้ว (เจ้าของสั่ง 1 ม.ค. 2570) · เหมือน iOS ReviewDate */
import { bkkDate } from "./slip.ts";

export type Ago = { unit: "date" } | { unit: "day" | "month" | "year"; n: number };

export function agoOf(sec: number, now: number): Ago {
  const a = bkkDate(sec);
  const b = bkkDate(now);
  if (a.slice(0, 7) === b.slice(0, 7)) return { unit: "date" };
  const [y1, m1, d1] = a.split("-").map(Number);
  const [y2, m2, d2] = b.split("-").map(Number);
  const months = (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0);
  if (months >= 12) return { unit: "year", n: Math.floor(months / 12) };
  if (months >= 1) return { unit: "month", n: months };
  return { unit: "day", n: Math.max(1, Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400_000)) };
}
