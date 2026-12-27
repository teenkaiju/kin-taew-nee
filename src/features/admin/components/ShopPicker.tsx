import { useEffect, useId, useMemo, useState, type KeyboardEvent } from "react";
import { nameScore } from "@shared/food-search.ts";
import { locale, t } from "@/lib/i18n.ts";
import { Icon } from "./AdminLayout.tsx";

export type PickShop = { id: string; name: string; phone: string; owner_name: string | null; owner_email: string | null; token_balance: number };

/** ช่องเลือกร้าน: เลื่อนดูได้ทุกร้าน หรือพิมพ์ชื่อ เบอร์ หรือเจ้าของ · ลูกศรขึ้นลงกับ Enter ใช้ได้ */
export function ShopPicker({ shops, onPick, tokens }: { shops: PickShop[] | null; onPick: (s: PickShop) => void; /** โชว์ยอด Token */ tokens?: boolean }) {
  const [q, setQ] = useState("");
  const [at, setAt] = useState(0);
  const list = useId();
  const shown = useMemo(() => {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return shops ?? [];
    return (shops ?? [])
      .map((s) => {
        const hay = [s.phone, s.owner_name, s.owner_email].join(" ").toLowerCase();
        return { s, score: Math.max(nameScore(q, s.name), words.every((w) => `${s.name.toLowerCase()} ${hay}`.includes(w)) ? 60 : 0) };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.s);
  }, [shops, q]);
  useEffect(() => {
    document.getElementById(`${list}-${at}`)?.scrollIntoView({ block: "nearest" });
  }, [at, list]);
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
        {shops ? t("ร้าน · {0}", { 0: shown.length }) : t("ร้าน")}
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
      <ul className="adm-options all" id={list} role="listbox" aria-label={t("ร้านที่ตรงกับคำค้น")}>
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
      </ul>
    </>
  );
}
