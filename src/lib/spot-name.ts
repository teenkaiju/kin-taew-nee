/** ชื่อที่ขึ้นตรง "สั่งจาก" · หาในเครื่องนี้เอง ไม่ส่งตำแหน่งปัจจุบันไปที่เซิร์ฟเวอร์ */
import { useEffect, useState } from "react";
import type { LatLng } from "@shared/geo.ts";
import { spotName } from "@shared/spot-name.ts";
import { useSession } from "@/app/session.tsx";
import { api } from "@/lib/api.ts";
import { t } from "@/lib/i18n.ts";

export type Names = [string, number, number][];
export type SavedPlace = { id: string; label: string; place: string | null; note: string | null; lat: number; lng: number };
/** text = ข้อความที่แสดง · place = ชื่อหอหรือตึกตรงนี้ · near = ชื่อใกล้ ๆ ให้เลือก · saved = ที่อยู่ที่บันทึกไว้ตรงนี้ */
export type Spot = { text: string; place: string | null; near: string[]; saved: SavedPlace | null };

let names: Promise<Names> | null = null;
export const loadNames = () =>
  (names ??= api<{ names: Names }>("/places/names")
    .then((r) => r.names)
    .catch(() => ((names = null), [])));

const watchers = new Set<() => void>();
/** เพิ่งบันทึกชื่อ: อ่านที่อยู่ใหม่ทุกที่ที่แสดง "สั่งจาก" */
export const refreshSpot = () => watchers.forEach((w) => w());

export function useSpot(loc: LatLng | null): Spot {
  const { me } = useSession();
  const user = me?.user?.id;
  const [found, setFound] = useState<Omit<Spot, "text"> & { text: string | null }>({ text: null, place: null, near: [], saved: null });
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    const again = () => setTurn((n) => n + 1);
    watchers.add(again);
    return () => void watchers.delete(again);
  }, []);
  useEffect(() => {
    if (!loc) return setFound({ text: null, place: null, near: [], saved: null });
    let alive = true;
    const saved = user
      ? api<{ addresses: SavedPlace[] }>("/account/addresses")
          .then((r) => r.addresses)
          .catch(() => [])
      : Promise.resolve([]);
    void Promise.all([saved, loadNames()]).then(([a, n]) => {
      if (!alive) return;
      const s = spotName(loc, a, n);
      setFound({ ...s, text: s.name && (s.far ? t("ใกล้ {0}", { 0: s.name }) : s.name) });
    });
    return () => {
      alive = false;
    };
  }, [loc, user, turn]);
  return { ...found, text: found.text ?? (loc ? t("ตำแหน่งปัจจุบัน") : t("ร้านหลัง มจพ.")) };
}
