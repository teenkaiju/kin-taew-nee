/** เลือกปลายทางเมื่อกด (หน้าต่าง แถบปักหมุด การ์ดลัด) · ค่าที่เก็บดู shared/home-extras.ts */
import { useId, useState } from "react";
import { PLAIN_TARGETS, RULES } from "@shared/home-extras.ts";
import { t } from "@/lib/i18n.ts";
import { ShopPicker, type PickShop } from "./ShopPicker.tsx";

export function HomeTarget({
  value,
  onChange,
  shops,
  groups = [],
  none,
  label = t("กดแล้วไปที่"),
}: {
  value: string;
  onChange: (v: string) => void;
  shops: PickShop[] | null;
  /** ชุดร้านที่สร้างไว้ */
  groups?: { id: string; title: string }[];
  /** คำของตัวเลือก "ไม่ไปไหน" · ไม่ใส่ = ต้องเลือก */
  none?: string;
  label?: string;
}) {
  const id = useId();
  const [kind, ...rest] = value.split(":");
  const v = rest.join(":");
  const [picking, setPicking] = useState(false);
  const at = kind === "shop" || kind === "find" ? `${kind}:` : value;
  const shop = kind === "shop" ? shops?.find((s) => s.id === v) : null;
  return (
    <div className="stack" style={{ gap: 8 }}>
      <label className="field" htmlFor={id}>
        {label}
        <select
          id={id}
          className="input"
          value={at}
          onChange={(e) => {
            setPicking(e.target.value === "shop:");
            onChange(e.target.value);
          }}
        >
          {none != null ? <option value="">{none}</option> : !value && <option value="">{t("เลือกปลายทาง")}</option>}
          <optgroup label={t("ร้านตามเงื่อนไข")}>
            {Object.entries(RULES).map(([k, name]) => (
              <option key={k} value={`group:${k}`}>
                {t(name)}
              </option>
            ))}
          </optgroup>
          {groups.length > 0 && (
            <optgroup label={t("ชุดร้านที่สร้างไว้")}>
              {groups.map((g) => (
                <option key={g.id} value={`group:${g.id}`}>
                  {g.title}
                </option>
              ))}
            </optgroup>
          )}
          <optgroup label={t("หน้าในแอป")}>
            {Object.entries(PLAIN_TARGETS).map(([k, name]) => (
              <option key={k} value={k}>
                {t(name)}
              </option>
            ))}
          </optgroup>
          <optgroup label={t("อื่นๆ")}>
            <option value="shop:">{t("ร้านเดียว")}</option>
            <option value="find:">{t("ผลค้นหาคำที่ตั้ง")}</option>
          </optgroup>
        </select>
      </label>
      {kind === "find" && (
        <label className="field">
          {t("คำที่ค้นหา")}
          <input className="input" value={v} maxLength={60} placeholder={t("เช่น ก๋วยเตี๋ยว")} onChange={(e) => onChange(`find:${e.target.value}`)} />
        </label>
      )}
      {kind === "shop" &&
        (picking || !v ? (
          <ShopPicker
            shops={shops}
            onPick={(s) => {
              onChange(`shop:${s.id}`);
              setPicking(false);
            }}
          />
        ) : (
          <button type="button" className="btn" onClick={() => setPicking(true)}>
            {shop?.name ?? t("เลือกร้าน")} · {t("เปลี่ยน")}
          </button>
        ))}
    </div>
  );
}
