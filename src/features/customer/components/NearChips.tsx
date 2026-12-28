import { t } from "@/lib/i18n.ts";

export type NearPlace = { name: string; detail: string; lat: number; lng: number; m: number };

/** ชื่อใกล้หมุดให้แตะเลือก (ไม่โชว์ชื่อที่ใส่อยู่แล้ว) */
export function NearChips({ list, place, onPick }: { list: NearPlace[]; place: string; onPick: (name: string, at: { lat: number; lng: number }) => void }) {
  const others = list.filter((p) => p.name !== place.trim());
  if (!others.length) return null;
  return (
    <div className="near-names" role="group" aria-label={t("ชื่อใกล้หมุด")}>
      <span className="small muted">{t("ใกล้หมุด")}</span>
      {others.map((p) => (
        <button key={`${p.lat},${p.lng},${p.name}`} type="button" className="addr-chip" onClick={() => onPick(p.name, { lat: p.lat, lng: p.lng })}>
          {p.name}
        </button>
      ))}
    </div>
  );
}
