import { useId, useMemo, useState, type KeyboardEvent } from "react";
import { locale, t } from "@/lib/i18n.ts";
import { Icon } from "./AdminLayout.tsx";

export type PickShop = { id: string; name: string; phone: string; owner_name: string | null; owner_email: string | null; token_balance: number };
const SHOWN = 6;

/** ช่องค้นหาร้าน: พิมพ์ชื่อ เบอร์ หรือเจ้าของ · ลูกศรขึ้นลงกับ Enter ใช้ได้ */
export function ShopPicker({ shops, onPick, tokens }: { shops: PickShop[] | null; onPick: (s: PickShop) => void; /** โชว์ยอด Token */ tokens?: boolean }) {
  const [q, setQ] = useState("");
  const [at, setAt] = useState(0);
  const list = useId();
  const hits = useMemo(() => {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return (shops ?? []).filter((s) => {
      const hay = [s.name, s.phone, s.owner_name, s.owner_email].join(" ").toLowerCase();
      return words.every((w) => hay.includes(w));
    });
  }, [shops, q]);
  const shown = hits.slice(0, SHOWN);
  const key = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown") setAt(Math.min(at + 1, shown.length - 1));
    else if (e.key === "ArrowUp") setAt(Math.max(at - 1, 0));
    else if (e.key === "Enter" && shown[at]) onPick(shown[at]);
    else return;
    e.preventDefault();
  };
  return (
    <>
      <label className="lab" htmlFor={`${list}-q`}>
        {t("ร้าน")}
      </label>
      <span className="adm-bigsearch sm">
        <Icon name="search" size={20} />
        <input
          id={`${list}-q`}
          type="search"
          role="combobox"
          aria-expanded={shown.length > 0}
          aria-controls={list}
          aria-activedescendant={shown[at] ? `${list}-${at}` : undefined}
          autoComplete="off"
          placeholder={t("พิมพ์ชื่อร้าน เบอร์ หรือเจ้าของ")}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setAt(0);
          }}
          onKeyDown={key}
        />
      </span>
      <ul className="adm-options" id={list} role="listbox" aria-label={t("ร้านที่ตรงกับคำค้น")}>
        {shown.map((s, i) => (
          <li key={s.id} id={`${list}-${i}`} role="option" aria-selected={i === at} className={i === at ? "on" : ""} onClick={() => onPick(s)}>
            <span className="txt">
              <strong>{s.name}</strong>
              <span>{[s.phone, s.owner_name || s.owner_email].filter(Boolean).join(" · ")}</span>
            </span>
            {tokens && <span className="adm-muted">{s.token_balance.toLocaleString(locale())} Token</span>}
          </li>
        ))}
        {shops && !shown.length && <li className="none">{t("ไม่พบร้านนี้ ลองพิมพ์แค่บางคำ")}</li>}
        {hits.length > SHOWN && <li className="none">{t("อีก {0} ร้าน พิมพ์ชื่อเพื่อค้นหา", { 0: hits.length - SHOWN })}</li>}
      </ul>
    </>
  );
}
