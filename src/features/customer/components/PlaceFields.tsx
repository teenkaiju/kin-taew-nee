/** ช่องชื่อของที่อยู่ที่บันทึก: ชื่อเรียกที่เห็นคนเดียว + ชื่อสถานที่ที่ร้านเห็น (แผ่น "สั่งจาก" และหน้าที่อยู่ใช้ชุดเดียวกัน) */
import { t } from "@/lib/i18n.ts";

export function PlaceFields({
  nick,
  place,
  near = [],
  onNick,
  onPlace,
}: {
  nick: string;
  place: string;
  near?: string[];
  onNick: (v: string) => void;
  onPlace: (v: string) => void;
}) {
  const nicks = [t("บ้าน"), t("คอนโด"), t("หอ"), t("ห้อง"), t("ที่ทำงาน")];
  const others = near.filter((n) => n !== place.trim());
  return (
    <>
      <label className="field">
        <span>{t("ชื่อเรียก (คุณเห็นคนเดียว)")}</span>
        <input className="input" value={nick} maxLength={40} placeholder={t("ไม่บังคับ")} onChange={(e) => onNick(e.target.value)} />
      </label>
      <div className="near-names" role="group" aria-label={t("ชื่อเรียกที่เลือกได้")}>
        {nicks.map((n) => (
          <button key={n} type="button" className="addr-chip" aria-pressed={nick.trim() === n} onClick={() => onNick(nick.trim() === n ? "" : n)}>
            {n}
          </button>
        ))}
      </div>
      <label className="field">
        <span>{t("ชื่อสถานที่ (ร้านเห็นตอนส่ง)")}</span>
        <input className="input" value={place} maxLength={80} placeholder={t("ชื่อหอ ตึก หรือสถานที่")} onChange={(e) => onPlace(e.target.value)} />
      </label>
      {others.length > 0 && (
        <div className="near-names" role="group" aria-label={t("ชื่อสถานที่ใกล้ ๆ")}>
          {others.map((n) => (
            <button key={n} type="button" className="addr-chip" onClick={() => onPlace(n)}>
              {n}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
