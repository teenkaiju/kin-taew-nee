/** ปรับ Token ให้ร้านด้วยมือ: ค้นหาร้าน → เพิ่มหรือหัก → เหตุผลที่ร้านเห็น (หน้าเติม Token และหน้าค่าบริการ) */
import { useEffect, useId, useMemo, useState, type KeyboardEvent } from "react";
import { api } from "@/lib/api.ts";
import { ErrorBox } from "@/components/ui.tsx";
import { locale, t } from "@/lib/i18n.ts";
import { toast } from "@/lib/motion.tsx";
import { Icon } from "./AdminLayout.tsx";

type Shop = { id: string; name: string; phone: string; owner_name: string | null; owner_email: string | null; token_balance: number };
const n = (v: number) => v.toLocaleString(locale());
const QUICK = [100, 300, 500, 1000];
const SHOWN = 6;

export function AdjustTokens() {
  const [shops, setShops] = useState<Shop[] | null>(null);
  const [id, setId] = useState<string | null>(() => new URLSearchParams(location.search).get("shop"));
  const [sign, setSign] = useState<1 | -1>(1);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const load = () =>
    api<{ shops: Shop[] }>("/admin/shops?status=approved")
      .then((r) => setShops(r.shops))
      .catch((e) => setError(e.message));
  useEffect(() => {
    load();
  }, []);
  const shop = shops?.find((s) => s.id === id) ?? null;
  const v = Number(amount) || 0;
  const after = shop ? shop.token_balance + sign * v : 0;

  async function save() {
    if (!shop) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/admin/shops/${shop.id}/tokens`, { method: "POST", json: { amount: sign * v, note: note.trim() } });
      toast(sign > 0 ? t("เพิ่ม {0} Token ให้ {1} แล้ว", { 0: n(v), 1: shop.name }) : t("หัก {0} Token ของ {1} แล้ว", { 0: n(v), 1: shop.name }));
      setAmount("");
      setNote("");
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="adm-card" aria-labelledby="adjust-h">
      <div>
        <h2 id="adjust-h">{t("ปรับ Token ให้ร้าน")}</h2>
        <span className="adm-help">{t("ร้านเห็นรายการนี้พร้อมเหตุผลในสมุด Token")}</span>
      </div>
      <ErrorBox message={error} />
      <div className="adm-adjust">
        <div className="stack" style={{ gap: 8, minWidth: 0 }}>
          {shop ? (
            <>
              <strong className="lab">{t("ร้าน")}</strong>
              <div className="adm-chosen">
                <span className="adm-taskic green">
                  <Icon name="shop" size={24} />
                </span>
                <span className="txt">
                  <strong>{shop.name}</strong>
                  <span>{t("มีอยู่ {0} Token", { 0: n(shop.token_balance) })}</span>
                </span>
                <button type="button" className="btn sm" onClick={() => setId(null)}>
                  {t("เปลี่ยน")}
                </button>
              </div>
            </>
          ) : (
            <ShopPicker shops={shops} onPick={(s) => setId(s.id)} />
          )}
        </div>
        <form
          className="stack"
          style={{ gap: 14, minWidth: 0 }}
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <div className="adm-amount">
            <span className="adm-seg" role="group" aria-label={t("เพิ่มหรือหัก")}>
              {(
                [
                  [1, t("เพิ่ม")],
                  [-1, t("หัก")],
                ] as const
              ).map(([k, label]) => (
                <button key={k} type="button" className={sign === k ? "on" : ""} aria-pressed={sign === k} onClick={() => setSign(k)}>
                  {label}
                </button>
              ))}
            </span>
            <label className="field">
              {t("จำนวน Token")}
              <input className="input" inputMode="numeric" maxLength={6} value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} />
            </label>
          </div>
          <div className="adm-pills sm" role="group" aria-label={t("จำนวนที่ใช้บ่อย")}>
            {QUICK.map((q) => (
              <button key={q} type="button" className={v === q ? "on" : ""} onClick={() => setAmount(String(q))}>
                {n(q)}
              </button>
            ))}
          </div>
          <label className="field">
            {t("เหตุผล (ร้านเห็น)")}
            <input className="input" value={note} maxLength={100} placeholder={t("เช่น ของขวัญเปิดร้าน")} onChange={(e) => setNote(e.target.value)} />
          </label>
          <button className="btn primary" style={{ alignSelf: "flex-start" }} disabled={busy || !shop || !v || !note.trim() || after < 0}>
            {!shop ? t("เลือกร้านก่อน") : !v ? t("ใส่จำนวน Token") : sign > 0 ? t("เพิ่ม {0} Token", { 0: n(v) }) : t("หัก {0} Token", { 0: n(v) })}
          </button>
          {shop && v > 0 && (
            <span className={after < 0 ? "adm-bad" : "adm-help"} role="status">
              {after < 0 ? t("ร้านมี Token ไม่พอให้หัก") : t("หลังปรับร้านจะมี {0} Token", { 0: n(after) })}
            </span>
          )}
        </form>
      </div>
    </section>
  );
}

/** ช่องค้นหาร้าน: พิมพ์ชื่อ เบอร์ หรือเจ้าของ · ลูกศรขึ้นลงกับ Enter ใช้ได้ */
function ShopPicker({ shops, onPick }: { shops: Shop[] | null; onPick: (s: Shop) => void }) {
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
            <span className="adm-muted">{n(s.token_balance)} Token</span>
          </li>
        ))}
        {shops && !shown.length && <li className="none">{t("ไม่พบร้านนี้ ลองพิมพ์แค่บางคำ")}</li>}
        {hits.length > SHOWN && <li className="none">{t("อีก {0} ร้าน พิมพ์ชื่อเพื่อค้นหา", { 0: hits.length - SHOWN })}</li>}
      </ul>
    </>
  );
}
