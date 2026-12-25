/** วันหยุดร้าน: ปฏิทิน แตะวันเริ่มแล้ววันจบ · ทั้งวัน บางช่วงเวลา หรืองดบางบริการ · หยุดซ้ำทุกสัปดาห์ · เปิดก่อนกำหนด */
import { useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { fetchRecent } from "@/lib/recent.ts";
import { toast } from "@/lib/motion.tsx";
import { getLang, t } from "@/lib/i18n.ts";
import { closureWhat } from "@/lib/closure-text.ts";
import { MonthGrid } from "@/components/MonthGrid.tsx";
import { shopAsk } from "@/features/shop/components/ShopAsk.tsx";
import {
  addDays,
  bkkYmd,
  CLOSURE_AHEAD_DAYS,
  CLOSURE_AHEAD_OPTIONS,
  CLOSURE_METHODS,
  CLOSURE_NOTICE_DAYS,
  closureOn,
  closureText,
  isFullDay,
  MAX_CLOSURES,
  reopenNow,
  repeatWeekly,
  type Closure,
  type ClosureMethod,
} from "@shared/closures.ts";
import type { MyShop } from "../ShopApp.tsx";

type Kind = "day" | "time" | "method";
const REASONS = ["ธุระส่วนตัว", "ไม่สบาย", "วัตถุดิบหมด", "กลับบ้าน", "ปรับปรุงร้าน", "วันหยุดนักขัตฤกษ์"];
const METHOD_LABEL: Record<ClosureMethod, string> = { pickup: "รับที่ร้าน", delivery: "ร้านส่ง", dinein: "กินที่ร้าน" };
const toMin = (v: string) => Number(v.slice(0, 2)) * 60 + Number(v.slice(3, 5));

/** ปุ่มลัด: วันนี้ พรุ่งนี้ เสาร์–อาทิตย์นี้ และเทศกาลที่ใกล้ถึง */
function shortcuts(today: string): { label: string; from: string; to: string }[] {
  const dow = new Date(`${today}T00:00:00Z`).getUTCDay();
  const sat = dow === 0 ? today : addDays(today, 6 - dow);
  const year = Number(today.slice(0, 4));
  const feast = (label: string, a: string, b: string, crosses = false) => {
    const at = (y: number) => ({ label, from: `${y}-${a}`, to: `${crosses ? y + 1 : y}-${b}` });
    return at(year).to >= today ? at(year) : at(year + 1);
  };
  const near = [feast("ปีใหม่", "12-31", "01-01", true), feast("สงกรานต์", "04-13", "04-15")].filter((f) => f.from <= addDays(today, 60));
  return [
    { label: "วันนี้", from: today, to: today },
    { label: "พรุ่งนี้", from: addDays(today, 1), to: addDays(today, 1) },
    { label: "เสาร์–อาทิตย์นี้", from: sat, to: dow === 0 ? today : addDays(sat, 1) },
    ...near.map((f) => ({ ...f, from: f.from < today ? today : f.from })),
  ];
}

export default function ClosuresPage({ shop, onSaved }: { shop: MyShop; onSaved: (s: MyShop) => void }) {
  const today = bkkYmd(Math.floor(Date.now() / 1000));
  const list = shop.closures ?? [];
  const lang = getLang() === "en" ? "en" : "th";
  const [from, setFrom] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const [kind, setKind] = useState<Kind>("day");
  const [a, setA] = useState("13:00");
  const [b, setB] = useState("15:00");
  const [allDay, setAllDay] = useState(true);
  const [only, setOnly] = useState<ClosureMethod[]>(["delivery"]);
  const [note, setNote] = useState("");
  const [ahead, setAhead] = useState(CLOSURE_NOTICE_DAYS);
  const [weeks, setWeeks] = useState(1);
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState(0);
  useEffect(() => {
    fetchRecent<{ orders: { status: string }[] }>("/shop/orders").then(
      (r) => setWaiting(r.orders.filter((o) => ["slip_review", "preparing", "ready", "delivering"].includes(o.status)).length),
      () => {}
    );
  }, []);

  const offered = CLOSURE_METHODS.filter((m) => shop[`accept_${m}`]);
  const now = closureOn(list, today);
  const at: [number, number] | undefined = kind === "time" || (kind === "method" && !allDay) ? [toMin(a), toMin(b)] : undefined;
  const draft: Closure | null = from
    ? {
        from,
        to: to ?? from,
        note: note.trim() || undefined,
        at,
        only: kind === "method" ? only : undefined,
        ahead: ahead === CLOSURE_NOTICE_DAYS ? undefined : ahead,
      }
    : null;
  const single = !!draft && draft.from === draft.to;
  const problem = !draft
    ? t("แตะวันที่จะหยุดในปฏิทิน")
    : at && !(at[0] < at[1])
      ? t("เวลาจบต้องหลังเวลาเริ่ม")
      : kind === "method" && !only.length
        ? t("เลือกบริการที่งด")
        : null;

  async function save(next: Closure[], msg: string) {
    setBusy(true);
    try {
      // ส่ง at/only เสมอ ให้เซิร์ฟเวอร์รู้ว่าเป็นแอปรุ่นที่รู้จักสองช่องนี้
      const closures = next.map((c) => ({ ...c, at: c.at ?? null, only: c.only ?? null }));
      const r = await api<{ shop: MyShop }>("/shop", { method: "PATCH", json: { closures } });
      onSaved(r.shop);
      toast(msg);
      return true;
    } catch (e: any) {
      toast(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  function pick(d: string) {
    if (!from || to || d < from) return (setFrom(d), setTo(null));
    if (d === from) return setTo(d);
    setTo(d);
    setWeeks(1);
  }

  async function add() {
    if (!draft || problem) return;
    const add = repeatWeekly(draft, single ? weeks : 1).filter(
      (c) => !list.some((x) => JSON.stringify({ ...x, note: "" }) === JSON.stringify({ ...c, note: "" }))
    );
    if (list.length + add.length > MAX_CLOSURES) return toast(t("ตั้งวันหยุดได้ไม่เกิน {0} ช่วง ลบช่วงเก่าก่อน", { 0: MAX_CLOSURES }));
    if (isFullDay(draft) && draft.from <= today && waiting > 0) {
      const ok = await shopAsk({
        title: t("ยังมีออเดอร์ค้าง {0} ใบ", { 0: waiting }),
        body: t("หยุดแล้วร้านไม่รับออเดอร์ใหม่ แต่ใบที่รับไว้ยังต้องทำให้เสร็จ"),
        ok: t("หยุดวันนี้"),
      });
      if (!ok) return;
    }
    if (await save([...list, ...add], t("บันทึกวันหยุดแล้ว"))) {
      setFrom(null);
      setTo(null);
      setNote("");
      setWeeks(1);
    }
  }

  const chip = (key: string, label: string, on: boolean, tap: () => void) => (
    <button key={key} type="button" className={`chip${on ? " on" : ""}`} aria-pressed={on} onClick={tap}>
      {label}
    </button>
  );

  return (
    <div className="sa-page wide">
      <h1>{t("วันหยุดร้าน")}</h1>
      {now && (
        <section className="sa-card stack" style={{ gap: 10 }}>
          <strong>{t("วันนี้ร้านหยุด ({0})", { 0: closureText(now, lang) })}</strong>
          <span className="small muted">{t("เปิดก่อนกำหนดได้ ร้านกลับไปเปิดตามเวลาปกติ")}</span>
          <div className="row wrap" style={{ gap: 8 }}>
            <button className="sv2-btn primary" disabled={busy} onClick={() => save(reopenNow(list, today, true), t("ยกเลิกวันหยุดที่เหลือแล้ว"))}>
              {now.to > today ? t("เปิดตั้งแต่วันนี้") : t("เปิดวันนี้")}
            </button>
            {now.to > today && (
              <button className="sv2-btn" disabled={busy} onClick={() => save(reopenNow(list, today, false), t("เปิดเฉพาะวันนี้แล้ว"))}>
                {t("เปิดเฉพาะวันนี้")}
              </button>
            )}
          </div>
        </section>
      )}
      <div className="sa-holiday">
        <section className="sa-card stack" style={{ gap: 14 }}>
          <div className="sa-chips">
            {shortcuts(today).map((s) =>
              chip(s.label, t(s.label), from === s.from && (to ?? from) === s.to, () => {
                setFrom(s.from);
                setTo(s.to);
                setWeeks(1);
              })
            )}
          </div>
          <MonthGrid
            key={from?.slice(0, 7) ?? "none"}
            from={from}
            to={to}
            min={today}
            max={addDays(today, CLOSURE_AHEAD_DAYS)}
            mark={(d) => (closureOn(list, d) ? "full" : list.some((c) => c.from <= d && d <= c.to) ? "part" : null)}
            onPick={pick}
          />
          <span className="small muted">{from && !to ? t("แตะวันสุดท้ายถ้าหยุดหลายวัน") : t("แตะวันแรก แล้วแตะวันสุดท้าย")}</span>
        </section>
        <section className="sa-card stack" style={{ gap: 16 }}>
          <div className="field">
            {t("หยุดแบบไหน")}
            <div className="sa-chips">
              {chip("day", t("ทั้งวัน"), kind === "day", () => setKind("day"))}
              {chip("time", t("บางช่วงเวลา"), kind === "time", () => setKind("time"))}
              {offered.length > 1 && chip("method", t("งดบางบริการ"), kind === "method", () => setKind("method"))}
            </div>
          </div>
          {kind === "method" && (
            <div className="sa-chips">
              {offered.map((m) => chip(m, t(METHOD_LABEL[m]), only.includes(m), () => setOnly(only.includes(m) ? only.filter((x) => x !== m) : [...only, m])))}
              {chip("all", t("ทั้งวัน"), allDay, () => setAllDay(!allDay))}
            </div>
          )}
          {at && (
            <div className="row" style={{ gap: 10 }}>
              <label className="field" style={{ flex: 1 }}>
                {t("ตั้งแต่")}
                <input className="input" type="time" value={a} onChange={(e) => setA(e.target.value)} />
              </label>
              <label className="field" style={{ flex: 1 }}>
                {t("ถึง")}
                <input className="input" type="time" value={b} onChange={(e) => setB(e.target.value)} />
              </label>
            </div>
          )}
          <div className="field">
            <label htmlFor="cl-note">{t("บอกลูกค้า (ไม่บังคับ)")}</label>
            <div className="sa-chips">{REASONS.map((r) => chip(r, t(r), note === t(r), () => setNote(note === t(r) ? "" : t(r))))}</div>
            <input id="cl-note" className="input" value={note} maxLength={80} onChange={(e) => setNote(e.target.value)} placeholder={t("เช่น กลับบ้านช่วงปีใหม่")} />
          </div>
          <div className="field">
            {t("ให้ลูกค้าเห็นล่วงหน้า")}
            <div className="sa-chips">{CLOSURE_AHEAD_OPTIONS.map((n) => chip(String(n), t("{0} วัน", { 0: n }), ahead === n, () => setAhead(n)))}</div>
          </div>
          {single && (
            <div className="field">
              {t("หยุดซ้ำทุกสัปดาห์")}
              <div className="sa-chips">
                {[1, 4, 8].map((n) => chip(String(n), n === 1 ? t("ไม่ซ้ำ") : t("{0} สัปดาห์", { 0: n }), weeks === n, () => setWeeks(n)))}
              </div>
            </div>
          )}
          {draft && !problem && (
            <div className="sa-sum">
              <strong>
                {closureText(draft, lang)} · {closureWhat(draft)}
              </strong>
              <span>
                {[single && weeks > 1 ? t("ซ้ำ {0} สัปดาห์", { 0: weeks }) : "", t("ลูกค้าเห็นล่วงหน้า {0} วัน", { 0: ahead }), note.trim()].filter(Boolean).join(" · ")}
              </span>
            </div>
          )}
          <button className="sv2-btn primary sa-block" disabled={busy || !!problem} onClick={add}>
            {problem ?? t("บันทึกวันหยุด")}
          </button>
        </section>
      </div>
      <section className="stack" style={{ gap: 8 }}>
        <h2 style={{ fontSize: 17, margin: 0 }}>{t("วันหยุดที่ตั้งไว้")}</h2>
        {list.length === 0 ? (
          <span className="muted">{t("ยังไม่มีวันหยุด")}</span>
        ) : (
          <ul className="sa-group">
            {list.map((c, i) => (
              <li key={i} className="sa-holiday-row">
                <span className="txt">
                  <strong>
                    {closureText(c, lang)} · {closureWhat(c)}
                  </strong>
                  {c.note && <span className="small muted">{c.note}</span>}
                </span>
                <button
                  type="button"
                  className="sv2-btn ghost"
                  disabled={busy}
                  onClick={() =>
                    save(
                      list.filter((x) => x !== c),
                      t("ลบวันหยุดแล้ว")
                    )
                  }
                  aria-label={t("ลบวันหยุด {0}", { 0: closureText(c, lang) })}
                >
                  {t("ลบ")}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
