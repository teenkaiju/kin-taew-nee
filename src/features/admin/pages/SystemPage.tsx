import { useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { dayTime } from "@/components/SupportThread.tsx";
import { toast } from "@/lib/motion.tsx";
import { t } from "@/lib/i18n.ts";
import { MAINT_DURATIONS, MAINT_NOTE_MAX, type Maintenance } from "@shared/maintenance.ts";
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
    </div>
  );
}
