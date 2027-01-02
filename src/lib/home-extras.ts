/** ของเสริมหน้าแรกที่แอดมินตั้ง: แถบปักหมุด ชุดการ์ด และหน้าต่างตอนเปิดแอป · โหลดไม่ได้ = ไม่แสดง ไม่ขึ้นข้อความผิดพลาด */
import { useEffect, useState } from "react";
import { fetchRecent, last } from "@/lib/recent.ts";
import { api } from "@/lib/api.ts";
import { usePolling } from "@/lib/polling.ts";
import type { Group, Pin } from "@shared/home-extras.ts";

export type HomeExtras = { pin: Pin | null; groups: Group[] };
const NONE: HomeExtras = { pin: null, groups: [] };

/** reload = โหลดใหม่ (ดึงหน้าลง) */
export function useHomeExtras(): [HomeExtras, () => Promise<unknown>] {
  const [got, setGot] = useState<HomeExtras>(() => last<HomeExtras>("/home/extras") ?? NONE);
  const load = () => fetchRecent<HomeExtras>("/home/extras").then(setGot, () => {});
  useEffect(() => {
    void load();
  }, []);
  return [got, load];
}

/** แถบปักหมุดของเว็บร้าน */
export function useShopPin(on: boolean): Pin | null {
  const [pin, setPin] = useState<Pin | null>(null);
  const load = () =>
    void api<{ pin?: Pin | null }>("/status?app=shop").then(
      (r) => setPin(r.pin ?? null),
      () => {}
    );
  useEffect(() => {
    if (on) load();
  }, [on]);
  usePolling(load, 300_000, on, 300_000);
  return on ? pin : null;
}

/** คนเห็น/คนกด · เครื่องเดียวส่งครั้งเดียวต่ออันต่อการเปิดแอป (เซิร์ฟเวอร์นับคนละครั้งอยู่แล้ว) */
const sent = new Set<string>();
export function noteHome(id: string, tap = false) {
  const key = `${id}:${tap}`;
  if (sent.has(key)) return;
  sent.add(key);
  fetch("/api/home/seen", {
    method: "POST",
    keepalive: true,
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id, tap }),
  }).catch(() => {});
}
