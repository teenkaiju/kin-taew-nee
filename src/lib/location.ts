/** ตำแหน่งผู้ใช้และระยะทางถึงร้าน */
import { useEffect, useState } from "react";
import { DEFAULT_ROAD_FACTOR, formatDistance, roadDistanceKm, type LatLng } from "@shared/geo.ts";
import { t } from "@/lib/i18n.ts";

export function getLocation(): Promise<LatLng> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error(t("เครื่องนี้ไม่รองรับการหาตำแหน่ง")));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => reject(new Error(t("ไม่ได้รับอนุญาตให้ใช้ตำแหน่ง"))),
      { enableHighAccuracy: true, timeout: 15000 }
    );
  });
}

const watchers = new Set<(l: LatLng) => void>();

/** ใช้จุดนี้เป็น "สั่งจาก" จนปิดเว็บ (จาก GPS หรือที่ปักหมุดเอง) · อยู่ในเครื่องเท่านั้น */
export function setMyLocation(l: LatLng) {
  try {
    sessionStorage.setItem("ktn_loc", JSON.stringify(l));
  } catch {}
  watchers.forEach((w) => w(l));
}

/** ตำแหน่งผู้ใช้ (ถามเฉพาะเมื่อเคยอนุญาตแล้ว หรือกดขอเอง) */
export function useMyLocation(): [LatLng | null, () => Promise<void>] {
  const [loc, setLoc] = useState<LatLng | null>(() => {
    try {
      return JSON.parse(sessionStorage.getItem("ktn_loc") ?? "null");
    } catch {
      return null;
    }
  });
  const ask = async () => {
    const l = await getLocation();
    setLoc(l);
    setMyLocation(l);
  };
  useEffect(() => {
    watchers.add(setLoc);
    return () => void watchers.delete(setLoc);
  }, []);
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

/** ระยะโดยประมาณจากผู้ใช้ถึงร้าน (คิดแบบเดียวกับค่าส่ง) */
export function distanceTo(from: LatLng | null, to: { lat: number | null; lng: number | null }): { m: number; text: string } | null {
  if (!from || to.lat == null || to.lng == null) return null;
  const m = Math.round(roadDistanceKm(from.lat, from.lng, to.lat, to.lng, DEFAULT_ROAD_FACTOR) * 1000);
  return { m, text: formatDistance(m) };
}
