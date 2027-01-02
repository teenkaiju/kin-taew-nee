/** ใต้แผนที่ปักหมุดร้าน: บอกว่าหมุดอยู่ตรงไหน และขยับจากที่บันทึกไว้เท่าไร ให้ร้านเช็กก่อนบันทึก · เหมือน iOS Views/ShopPin.swift */
import { useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { t } from "@/lib/i18n.ts";
import { haversineKm } from "@shared/geo.ts";
import { Glyph } from "@/features/shop/icons.tsx";

type Point = { lat: number; lng: number };
type Near = { auto: string | null; list: { name: string }[] };
/** ขยับน้อยกว่านี้ = ที่เดิม */
const SAME_M = 5;

export function PinPlace({ point, saved, onBack }: { point: Point | null; saved?: Point | null; onBack?: () => void }) {
  const [near, setNear] = useState<Near | null>(null);
  const lat = point?.lat;
  const lng = point?.lng;
  useEffect(() => {
    if (lat == null || lng == null) return;
    let alive = true;
    // รอให้เลื่อนแผนที่เสร็จก่อนค่อยถาม
    const id = setTimeout(() => {
      api<Near>("/places/near", { method: "POST", json: { lat, lng } }).then(
        (r) => alive && setNear(r),
        () => alive && setNear({ auto: null, list: [] })
      );
    }, 450);
    return () => {
      alive = false;
      clearTimeout(id);
    };
  }, [lat, lng]);
  if (!point) return null;
  const moved = saved ? Math.round(haversineKm(saved.lat, saved.lng, point.lat, point.lng) * 1000) : 0;
  const first = near?.auto ?? null;
  const beside = first ? null : near?.list[0]?.name;
  return (
    <div className="sa-pin" role="status">
      <Glyph name="pin" />
      <span className="txt">
        <strong>{!near ? t("กำลังดูว่าหมุดอยู่ตรงไหน…") : first ? first : beside ? t("ใกล้ {0}", { 0: beside }) : t("ไม่มีชื่อสถานที่ตรงหมุด")}</strong>
        <span>
          {moved > SAME_M ? t("ขยับจากที่บันทึกไว้ {n} ม. กดบันทึกเพื่อใช้ที่ใหม่", { n: moved.toLocaleString() }) : t("ดูว่าหมุดตรงหน้าร้านไหม ค่าส่งและทางมาร้านคิดจากจุดนี้")}
        </span>
      </span>
      {moved > SAME_M && onBack && (
        <button type="button" onClick={onBack}>
          {t("กลับที่เดิม")}
        </button>
      )}
    </div>
  );
}
