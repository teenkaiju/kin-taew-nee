/** หมวดในหน้าแรกของลูกค้า: ปกติระบบจัดให้จากชื่อเมนู · แตะเลือกเองได้ไม่เกิน 3 หมวด */
import { useEffect, useState } from "react";
import { FOOD_GROUPS, GROUPS_MAX } from "@shared/dishes.ts";
import { api } from "@/lib/api.ts";
import { t } from "@/lib/i18n.ts";

export type Setup = {
  menus: number;
  photos: number;
  auto: string[];
  steps: { cover: boolean; menu: boolean; photos: boolean; hours: boolean; groups: boolean };
};

export function GroupPicker({ value, onChange }: { value: string[] | null; onChange: (v: string[] | null) => void }) {
  const [auto, setAuto] = useState<string[]>([]);
  useEffect(() => {
    api<Setup>("/shop/setup").then(
      (r) => setAuto(r.auto),
      () => {}
    );
  }, []);
  const now = value ?? auto;
  const tap = (g: string) => {
    const next = now.includes(g) ? now.filter((x) => x !== g) : [...now, g].slice(-GROUPS_MAX);
    onChange(next.length ? next : null);
  };
  return (
    <div className="field" role="group" aria-labelledby="fg-h">
      <span id="fg-h">{t("หมวดในหน้าแรกของลูกค้า")}</span>
      <div className="sa-chips">
        {FOOD_GROUPS.map((g) => (
          <button key={g} type="button" className={`chip${now.includes(g) ? " on" : ""}`} aria-pressed={now.includes(g)} onClick={() => tap(g)}>
            {t(g)}
          </button>
        ))}
      </div>
      <span className="small muted">
        {value
          ? t("ร้านเลือกเอง ไม่เกิน {0} หมวด", { 0: GROUPS_MAX })
          : now.length
            ? t("ระบบจัดให้จากชื่อเมนู แตะเพื่อเปลี่ยนเอง")
            : t("ยังไม่มีเมนูที่เข้าหมวดไหน แตะเลือกหมวดของร้าน")}
        {value && (
          <button type="button" className="linkish" onClick={() => onChange(null)}>
            {t("ให้ระบบจัดให้")}
          </button>
        )}
      </span>
    </div>
  );
}
