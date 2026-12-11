import { useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { Link } from "@/app/router.tsx";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { PushCard } from "@/components/PushCard.tsx";
import { dayTime } from "@/components/SupportThread.tsx";
import { toast } from "@/lib/motion.tsx";
import { t } from "@/lib/i18n.ts";
import { ADMIN_ALERT_KINDS, ALWAYS_PUSH, QUIET_FROM, QUIET_TO, type AdminAlertKind, type AdminAlertPrefs } from "@shared/admin-alerts.ts";

const LABEL: Record<AdminAlertKind, [string, string]> = {
  shop_new: ["ร้านใหม่สมัคร", "รออนุมัติ"],
  dispute: ["เรื่องร้องเรียนใหม่", "ร้านแจ้งไม่ได้รับเงิน หรือลูกค้าแจ้งยังไม่ได้เงินคืน · แจ้งแม้อยู่ในช่วงไม่รบกวน"],
  topup: ["สลิปเติม Token", "ร้านแนบสลิปรอตรวจ"],
  banner: ["แบนเนอร์รอตรวจ", "ร้านจองแบนเนอร์หน้าแรก"],
  support: ["ร้านทักซัพพอร์ต", "แจ้งครั้งเดียวต่อรอบที่ยังไม่ได้อ่าน"],
};

type Note = { id: string; kind: string; title: string; body: string; url: string; created_at: number; read: boolean };

/** การแจ้งเตือนของแอดมินคนนี้: เปิด Push บนเครื่อง · เลือกประเภท · ช่วงไม่รบกวน · แจ้งเตือนล่าสุด */
export default function AlertsPage() {
  const [prefs, setPrefs] = useState<AdminAlertPrefs | null>(null);
  const [pushReady, setPushReady] = useState(true);
  const [demo, setDemo] = useState(false);
  const [recent, setRecent] = useState<Note[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ prefs: AdminAlertPrefs; push_ready: boolean; demo?: boolean }>("/admin/alerts")
      .then((r) => {
        setPrefs(r.prefs);
        setPushReady(r.push_ready);
        setDemo(Boolean(r.demo));
      })
      .catch((e) => setError(e.message));
    api<{ notifications: Note[] }>("/notifications")
      .then((r) => setRecent(r.notifications.filter((n) => n.kind.startsWith("admin_")).slice(0, 10)))
      .catch(() => setRecent([]));
  }, []);

  async function save(next: AdminAlertPrefs) {
    const prev = prefs;
    setPrefs(next);
    setBusy(true);
    try {
      await api("/admin/alerts", { method: "PUT", json: next });
      toast(t("บันทึกแล้ว"));
    } catch (e: any) {
      setPrefs(prev);
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack" style={{ gap: 12, maxWidth: 640 }}>
      <h1 style={{ fontSize: 26 }}>{t("การแจ้งเตือนของฉัน")}</h1>
      <p className="small muted" style={{ margin: 0 }}>
        {t("ตั้งแยกต่อแอดมินแต่ละคน · แจ้งเฉพาะเรื่องของร้านจริง (ไม่แจ้งร้านทดลอง)")}
      </p>
      <ErrorBox message={error} />
      {!pushReady && <div className="notice">{t("ระบบ Push ยังไม่ได้ตั้งกุญแจ VAPID · ตอนนี้แจ้งเตือนจะเข้ากล่องแจ้งเตือนอย่างเดียว")}</div>}
      <PushCard purpose={t("แจ้งเมื่อมีร้านสมัคร เรื่องร้องเรียน สลิปเติม Token หรือร้านทักซัพพอร์ต")} />
      {!prefs ? (
        <Loading />
      ) : (
        <>
          <section className="card stack" style={{ gap: 0 }}>
            {ADMIN_ALERT_KINDS.map((k) => (
              <div key={k} className="toggle-row">
                <span className="stack" style={{ gap: 0, flex: 1 }}>
                  <span id={`al-${k}`}>{t(LABEL[k][0])}</span>
                  <span className="small muted">{t(LABEL[k][1])}</span>
                </span>
                <Switch
                  on={prefs.kinds[k]}
                  labelledBy={`al-${k}`}
                  disabled={busy || demo}
                  onToggle={() => save({ ...prefs, kinds: { ...prefs.kinds, [k]: !prefs.kinds[k] } })}
                />
              </div>
            ))}
          </section>
          <section className="card stack" style={{ gap: 0 }}>
            <div className="toggle-row">
              <span className="stack" style={{ gap: 0, flex: 1 }}>
                <span id="al-quiet">{t("ช่วงเวลาไม่รบกวน")}</span>
                <span className="small muted">
                  {t("{0}:00–{1}:00 เก็บไว้ในกล่องแจ้งเตือน ไม่ส่ง Push (ยกเว้น{2})", {
                    0: String(QUIET_FROM).padStart(2, "0"),
                    1: String(QUIET_TO).padStart(2, "0"),
                    2: ALWAYS_PUSH.map((k) => t(LABEL[k][0])).join(", "),
                  })}
                </span>
              </span>
              <Switch on={prefs.quiet} labelledBy="al-quiet" disabled={busy || demo} onToggle={() => save({ ...prefs, quiet: !prefs.quiet })} />
            </div>
          </section>
          {demo && <div className="small muted">{t("แอดมินทดลองดูได้อย่างเดียว")}</div>}
        </>
      )}
      <h2>{t("แจ้งเตือนล่าสุด")}</h2>
      {!recent ? (
        <Loading />
      ) : recent.length === 0 ? (
        <div className="empty">{t("ยังไม่มีแจ้งเตือน")}</div>
      ) : (
        <div className="card todo-list">
          {recent.map((n) => (
            <Link key={n.id} href={n.url} className="todo-row">
              <span className="stack" style={{ gap: 0, flex: 1, minWidth: 0 }}>
                <span style={{ fontWeight: n.read ? 400 : 600 }}>{n.title}</span>
                <span className="small muted">
                  {n.body} · {dayTime(n.created_at)}
                </span>
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function Switch({ on, labelledBy, disabled, onToggle }: { on: boolean; labelledBy: string; disabled?: boolean; onToggle: () => void }) {
  return (
    <button type="button" className="switch" role="switch" aria-checked={on} aria-labelledby={labelledBy} disabled={disabled} onClick={onToggle}>
      <span className="track">
        <span className="thumb" />
      </span>
    </button>
  );
}
