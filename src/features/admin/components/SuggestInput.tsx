import { useEffect, useId, useState, type KeyboardEvent } from "react";
import { api } from "@/lib/api.ts";
import { t } from "@/lib/i18n.ts";
import { Icon } from "./AdminLayout.tsx";

export type Guess = { kind: "shop" | "user"; id: string; text: string; sub: string };

/** ช่องค้นหาที่เดาชื่อให้: พิมพ์ผิดหนึ่งตัว เสียงใกล้กัน หรือลืมเปลี่ยนแป้นก็ยังเจอ · ลูกศร Enter Esc ใช้ได้ */
export function SuggestInput({
  value,
  onChange,
  onPick,
  label,
  placeholder,
  kinds = "shop,user",
}: {
  value: string;
  onChange: (v: string) => void;
  onPick: (g: Guess) => void;
  label: string;
  placeholder: string;
  kinds?: "shop" | "user" | "shop,user";
}) {
  const [rows, setRows] = useState<Guess[]>([]);
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(-1);
  const id = useId();
  const q = value.trim();
  useEffect(() => {
    if (!open || !q) return setRows([]);
    let live = true;
    const timer = setTimeout(
      () =>
        api<{ guesses: Guess[] }>(`/admin/suggest?in=${kinds}&q=${encodeURIComponent(q)}`)
          .then((r) => live && (setRows(r.guesses), setAt(-1)))
          .catch(() => live && setRows([])),
      150
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [q, open, kinds]);
  const shown = open && q ? rows : [];
  const pick = (g: Guess) => {
    setOpen(false);
    onPick(g);
  };
  const key = (e: KeyboardEvent) => {
    if (e.key === "Escape" && shown.length) setOpen(false);
    else if (e.key === "ArrowDown" && shown.length) setAt((at + 1) % shown.length);
    else if (e.key === "ArrowUp" && shown.length) setAt((at <= 0 ? shown.length : at) - 1);
    else if (e.key === "Enter" && shown[at]) pick(shown[at]);
    else return;
    e.preventDefault();
  };
  return (
    <div className="adm-suggest" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setOpen(false)}>
      <label className="adm-bigsearch sm">
        <Icon name="search" size={20} />
        <input
          type="search"
          role="combobox"
          aria-label={label}
          aria-expanded={shown.length > 0}
          aria-controls={id}
          aria-autocomplete="list"
          aria-activedescendant={shown[at] ? `${id}-${at}` : undefined}
          autoComplete="off"
          value={value}
          placeholder={placeholder}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setOpen(true);
            onChange(e.target.value);
          }}
          onKeyDown={key}
        />
      </label>
      {shown.length > 0 && (
        <ul className="adm-options drop an-reveal" id={id} role="listbox" aria-label={t("คำที่เดาให้")}>
          {shown.map((g, i) => (
            <li
              key={`${g.kind}${g.id}`}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === at}
              className={i === at ? "on" : ""}
              // กดแล้วช่องพิมพ์ต้องไม่เสียโฟกัสก่อนเลือก
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(g)}
            >
              <Icon name={g.kind === "shop" ? "shop" : "user"} size={20} />
              <span className="txt">
                <strong>{g.text}</strong>
                {g.sub && <span>{g.sub}</span>}
              </span>
              <span className="adm-muted">{g.kind === "shop" ? t("ร้านค้า") : t("ลูกค้า")}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
