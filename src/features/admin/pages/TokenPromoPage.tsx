/** สร้างส่วนลดเติม Token (แคนวาส AD-TokenPromo): ฟอร์มซ้าย · การ์ดที่ร้านเห็นและตัวอย่างราคาขวา */
import { useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { Link, navigate } from "@/app/router.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { locale, t } from "@/lib/i18n.ts";
import { toast } from "@/lib/motion.tsx";
import { quoteOf, PROMO_MAX_PCT, type PromoKind } from "@shared/token-promo.ts";
import { Icon, PageHead } from "../components/AdminLayout.tsx";
import { PickedShops } from "../components/CustomerCodes.tsx";
import type { PickShop } from "../components/ShopPicker.tsx";
import { ask } from "../components/Ask.tsx";
import { dayMonth } from "../lib/format.ts";

const n = (v: number) => v.toLocaleString(locale());
/** YYYY-MM-DD ตามเวลาไทย */
const ymd = (ms: number) => new Date(ms + 7 * 3600_000).toISOString().slice(0, 10);

export default function TokenPromoPage() {
  const [name, setName] = useState("");
  const [kind, setKind] = useState<PromoKind>("pct");
  const [value, setValue] = useState("10");
  const [min, setMin] = useState("300");
  const [audience, setAudience] = useState<"all" | "first" | "some">("all");
  const [picked, setPicked] = useState<PickShop[]>([]);
  const [shops, setShops] = useState<PickShop[] | null>(null);
  const [starts, setStarts] = useState(() => ymd(Date.now()));
  const [ends, setEnds] = useState(() => ymd(Date.now() + 14 * 86400_000));
  const [per, setPer] = useState("1");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (audience === "some" && !shops)
      api<{ shops: PickShop[] }>("/admin/shops?status=approved")
        .then((r) => setShops(r.shops))
        .catch((e) => setError(e.message));
  }, [audience, shops]);

  const v = Number(value) || 0;
  const m = Number(min) || 0;
  const digits = (s: string, len: number) => s.replace(/\D/g, "").slice(0, len);
  const big = kind === "pct" ? t("ลด {0}%", { 0: v }) : t("แถม {0} Token", { 0: n(v) });
  const bad =
    kind === "pct" && v > PROMO_MAX_PCT
      ? t("ลดได้ไม่เกิน {0}%", { 0: PROMO_MAX_PCT })
      : kind === "add" && v > Math.max(m, 50)
        ? t("Token ที่แถมต้องไม่เกินยอดเติมขั้นต่ำ")
        : ends && ends < starts
          ? t("วันสิ้นสุดต้องไม่ก่อนวันเริ่ม")
          : null;
  const ready = name.trim().length >= 2 && v > 0 && !bad && Number(per) > 0 && (audience !== "some" || picked.length > 0);

  async function create() {
    const who = audience === "all" ? t("ทุกร้าน") : audience === "first" ? t("ร้านที่ยังไม่เคยเติม") : t("{0} ร้านที่เลือก", { 0: picked.length });
    if (
      !(await ask({
        title: t("เริ่มโปร {0}?", { 0: name.trim() }),
        body: `${big} · ${m ? t("เติมครบ {0} บาท", { 0: n(m) }) : t("ไม่มีขั้นต่ำ")} · ${who}`,
        ok: t("เริ่มโปรนี้"),
      }))
    )
      return;
    setBusy(true);
    setError(null);
    try {
      await api("/admin/token-promos", {
        method: "POST",
        json: { name, kind, value, min, audience, shop_ids: picked.map((s) => s.id), starts, ends, per_shop: per },
      });
      toast(t("เริ่มโปร {0} แล้ว", { 0: name.trim() }));
      navigate("/admin/topups");
    } catch (e: any) {
      setError(e.message);
      setBusy(false);
    }
  }
  const seg = <T extends string>(label: string, cur: T, opts: [T, string][], set: (k: T) => void) => (
    <div className="stack" style={{ gap: 8 }}>
      <strong className="lab">{label}</strong>
      <span className="adm-seg" role="group" aria-label={label} style={{ alignSelf: "flex-start" }}>
        {opts.map(([k, text]) => (
          <button key={k} type="button" className={cur === k ? "on" : ""} aria-pressed={cur === k} onClick={() => set(k)}>
            {text}
          </button>
        ))}
      </span>
    </div>
  );

  return (
    <>
      <Link href="/admin/topups" className="adm-back">
        <Icon name="back" size={20} /> {t("เติม Token")}
      </Link>
      <PageHead title={t("สร้างส่วนลดเติม Token")} />
      <form
        className="adm-make"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) create();
        }}
      >
        <div className="adm-sheet" style={{ gap: 22 }}>
          <label className="field">
            {t("ชื่อโปรที่ร้านเห็น")}
            <input className="input" value={name} maxLength={40} placeholder={t("เช่น ต้อนรับปีใหม่")} onChange={(e) => setName(e.target.value)} />
          </label>
          {seg(
            t("ให้แบบไหน"),
            kind,
            [
              ["pct", t("ลดราคา")],
              ["add", t("แถม Token")],
            ],
            (k) => {
              setKind(k);
              setValue(k === "pct" ? "10" : "50");
            }
          )}
          <div className="adm-codegrid">
            <label className="field">
              {kind === "pct" ? t("ลดกี่เปอร์เซ็นต์") : t("แถมกี่ Token")}
              <input className="input" inputMode="numeric" value={value} onChange={(e) => setValue(digits(e.target.value, kind === "pct" ? 2 : 4))} />
            </label>
            <label className="field">
              {t("เติมขั้นต่ำ (บาท)")}
              <input className="input" inputMode="numeric" value={min} onChange={(e) => setMin(digits(e.target.value, 5))} />
            </label>
          </div>
          {seg(
            t("ร้านไหนได้"),
            audience,
            [
              ["all", t("ทุกร้าน")],
              ["first", t("เติมครั้งแรก")],
              ["some", t("เลือกร้าน")],
            ],
            setAudience
          )}
          {audience === "some" && <PickedShops picked={picked} shops={shops} onChange={setPicked} />}
          <div className="adm-codegrid">
            <label className="field">
              {t("เริ่ม")}
              <input className="input" type="date" value={starts} min={ymd(Date.now())} onChange={(e) => setStarts(e.target.value)} />
            </label>
            <label className="field">
              {t("สิ้นสุด (ว่าง = ไม่มีกำหนด)")}
              <input className="input" type="date" value={ends} min={starts} onChange={(e) => setEnds(e.target.value)} />
            </label>
            {audience !== "first" && (
              <label className="field">
                {t("ใช้ได้ร้านละกี่ครั้ง")}
                <input className="input" inputMode="numeric" value={per} onChange={(e) => setPer(digits(e.target.value, 3))} />
              </label>
            )}
          </div>
        </div>
        <aside className="stack" style={{ gap: 18, minWidth: 0 }}>
          <span className="adm-muted">{t("ร้านเห็นแบบนี้ที่หน้าเติม Token")}</span>
          <div className="gift">
            <div className="gift-top">
              <span>{name || t("ชื่อโปร")}</span>
              <div className="gift-big">
                <span>
                  <strong style={{ fontSize: 44 }}>{big}</strong>
                </span>
              </div>
            </div>
            <p>
              {m ? t("เติมครบ {0} บาท", { 0: n(m) }) : t("ไม่มีขั้นต่ำ")}
              {ends && ` · ${t("ถึง {0}", { 0: dayMonth(Date.parse(`${ends}T12:00:00+07:00`) / 1000) })}`}
            </p>
          </div>
          <dl className="adm-dl">
            {[100, 300, 500, 1000].map((a) => {
              const q = quoteOf({ kind, value: v, min_amount: m }, a);
              return (
                <div key={a}>
                  <dt>{t("เติม {0} บาท", { 0: n(a) })}</dt>
                  <dd>
                    {t("จ่าย {0} ได้ {1} Token", { 0: n(q?.pay ?? a), 1: n(a + (q?.bonus ?? 0)) })}
                    {!q && <div className="adm-help">{t("ยังไม่ถึงขั้นต่ำ")}</div>}
                  </dd>
                </div>
              );
            })}
          </dl>
          <ErrorBox message={error ?? bad} />
          <button className="btn primary" disabled={!ready || busy}>
            {t("เริ่มโปรนี้")}
          </button>
          <span className="adm-help">{t("ร้านได้โปรเดียวต่อการเติม ถ้ามีหลายโปร ระบบเลือกอันที่ร้านคุ้มสุด")}</span>
        </aside>
      </form>
    </>
  );
}
