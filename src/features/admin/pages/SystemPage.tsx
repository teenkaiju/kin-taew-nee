import { useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { dayTime } from "@/components/SupportThread.tsx";
import { toast } from "@/lib/motion.tsx";
import { locale, t } from "@/lib/i18n.ts";
import { MAINT_DURATIONS, MAINT_NOTE_MAX, type Maintenance } from "@shared/maintenance.ts";
import { FUNNEL_DAYS, pass } from "@shared/funnel.ts";
import { Note, PageHead } from "../components/AdminLayout.tsx";
import { ask } from "../components/Ask.tsx";

type History = { created_at: number; detail: string; admin_name: string | null };

const durationLabel = (m: number) => (m === 0 ? t("จนกว่าจะปิดเอง") : m < 60 ? t("{0} นาที", { 0: String(m) }) : t("{0} ชั่วโมง", { 0: String(m / 60) }));

/** สถานะระบบ: โหมดปิดปรับปรุง (ปิดรับออเดอร์ใหม่ทุกร้านชั่วคราว + แถบแจ้งบนเว็บลูกค้าและร้าน) */
export default function SystemPage() {
  const [m, setM] = useState<Maintenance | null>(null);
  const [history, setHistory] = useState<History[]>([]);
  const [note, setNote] = useState("");
  const [minutes, setMinutes] = useState<number>(60);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = () =>
    api<{ maintenance: Maintenance; history: History[] }>("/admin/maintenance")
      .then((r) => {
        setM(r.maintenance);
        setHistory(r.history);
      })
      .catch((e) => setError(e.message));
  useEffect(() => {
    load();
  }, []);

  async function turnOn() {
    const ok = await ask({
      title: t("เปิดโหมดปิดปรับปรุง?"),
      body: t("ลูกค้าทุกคนจะสั่งออเดอร์ใหม่ไม่ได้ ({0}) · ออเดอร์ที่สั่งไว้แล้วยังทำต่อได้ตามปกติ", { 0: durationLabel(minutes) }),
      ok: t("เปิดปิดปรับปรุง"),
      danger: true,
    });
    if (ok) await save({ on: true, note, minutes });
  }

  async function turnOff() {
    const ok = await ask({ title: t("ปิดโหมดปิดปรับปรุง?"), body: t("ลูกค้าสั่งออเดอร์ได้ตามปกติทันที"), ok: t("เปิดรับออเดอร์") });
    if (ok) await save({ on: false });
  }

  async function save(json: { on: boolean; note?: string; minutes?: number }) {
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ maintenance: Maintenance }>("/admin/maintenance", { method: "PUT", json });
      setM(r.maintenance);
      toast(t("บันทึกแล้ว"));
      load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack" style={{ gap: 16, maxWidth: 640 }}>
      <PageHead title={t("สถานะระบบ")} />
      <ErrorBox message={error} />
      {!m ? (
        <Loading />
      ) : (
        <section className="adm-card" aria-labelledby="maint-h">
          <div className="adm-card-head">
            <h2 id="maint-h">{t("โหมดปิดปรับปรุง")}</h2>
            {m.on ? <span className="adm-tag warn">{t("ปิดรับออเดอร์อยู่")}</span> : <span className="adm-tag ok">{t("ระบบเปิดปกติ")}</span>}
          </div>
          {m.on ? (
            <>
              <Note tone="warn" icon="warn">
                {m.until ? t("ปิดรับออเดอร์ใหม่ถึง {0} แล้วเปิดเองอัตโนมัติ", { 0: dayTime(m.until) }) : t("ปิดรับออเดอร์ใหม่จนกว่าแอดมินจะเปิด")}
                {m.note ? ` · ${m.note}` : ""}
              </Note>
              <div className="adm-actions">
                <button className="btn primary" disabled={busy} onClick={turnOff}>
                  {t("เปิดรับออเดอร์")}
                </button>
              </div>
            </>
          ) : (
            <>
              <span className="adm-help">{t("ใช้ตอนต้องแก้ระบบด่วน · ลูกค้าสั่งใหม่ไม่ได้ ทุกเว็บขึ้นแถบแจ้ง ออเดอร์ที่สั่งไว้แล้วทำต่อได้")}</span>
              <div className="adm-facts" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
                <label className="field">
                  {t("ข้อความถึงผู้ใช้ (ไม่ใส่ก็ได้)")}
                  <input
                    className="input"
                    value={note}
                    maxLength={MAINT_NOTE_MAX}
                    placeholder={t("เช่น ปรับปรุงระบบชำระเงิน")}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </label>
                <label className="field">
                  {t("นานเท่าไร")}
                  <select className="input" value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
                    {MAINT_DURATIONS.map((d) => (
                      <option key={d} value={d}>
                        {durationLabel(d)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="adm-actions">
                <button className="btn danger" disabled={busy} onClick={turnOn}>
                  {t("เปิดปิดปรับปรุง")}
                </button>
                <span className="adm-help">{t("การเปิด-ปิดถูกบันทึกในบันทึกการกระทำ")}</span>
              </div>
            </>
          )}
          {history.length > 0 && (
            <div className="stack" style={{ gap: 4 }}>
              {history.map((h, i) => (
                <span key={i} className="small muted">
                  {dayTime(h.created_at)} · {h.admin_name ?? t("แอดมิน")} · {h.detail}
                </span>
              ))}
            </div>
          )}
        </section>
      )}
      <Funnel />
    </div>
  );
}

type FunnelDay = { day: string; view_shop: number; add_cart: number; orders: number; slips: number };
const FUNNEL_COLS = [
  ["view_shop", "เปิดดูร้าน"],
  ["add_cart", "ใส่ตะกร้า"],
  ["orders", "สั่งออเดอร์"],
  ["slips", "ส่งสลิป"],
] as const;

/** สถิติลูกค้าหลุดตรงไหน: ผลรวม 7 วันพร้อม % ที่ไปต่อจากขั้นก่อน + ตารางรายวัน */
function Funnel() {
  const [days, setDays] = useState<FunnelDay[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<{ days: FunnelDay[] }>("/admin/funnel")
      .then((r) => setDays(r.days))
      .catch((e) => setError(e.message));
  }, []);
  const sum = (k: (typeof FUNNEL_COLS)[number][0]) => (days ?? []).reduce((a, d) => a + d[k], 0);
  const day = (s: string) => new Date(`${s}T00:00:00`).toLocaleDateString(locale(), { weekday: "short", day: "numeric", month: "short" });

  return (
    <section className="adm-card" aria-labelledby="funnel-h">
      <div className="adm-card-head">
        <h2 id="funnel-h">{t("ลูกค้าหลุดตรงไหน ({0} วัน)", { 0: FUNNEL_DAYS })}</h2>
      </div>
      <ErrorBox message={error} />
      {!days ? (
        !error && <Loading />
      ) : (
        <>
          <div className="adm-stats">
            {FUNNEL_COLS.map(([k, label], i) => {
              const p = i > 0 ? pass(sum(FUNNEL_COLS[i - 1][0]), sum(k)) : null;
              return (
                <div key={k} className="adm-stat">
                  <span className="k">{t(label)}</span>
                  <strong className="v sm">{sum(k).toLocaleString(locale())}</strong>
                  {i > 0 && <span className="s">{p == null ? "—" : t("ไปต่อ {0}%", { 0: p })}</span>}
                </div>
              );
            })}
          </div>
          <div className="adm-tbl-wrap">
            <table className="adm-tbl soft">
              <thead>
                <tr>
                  <th>{t("วัน")}</th>
                  {FUNNEL_COLS.map(([k, label]) => (
                    <th key={k} className="r">
                      {t(label)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {days.map((d) => (
                  <tr key={d.day}>
                    <td>{day(d.day)}</td>
                    {FUNNEL_COLS.map(([k]) => (
                      <td key={k} className="r">
                        {d[k].toLocaleString(locale())}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <span className="adm-help">{t("เปิดดูร้านและใส่ตะกร้านับเครื่องละครั้งต่อวัน ไม่ระบุตัวตน · สั่งออเดอร์และส่งสลิปนับจากออเดอร์จริง ไม่รวมร้านทดลอง · จ่ายที่ร้านไม่มีสลิป")}</span>
        </>
      )}
    </section>
  );
}
