import { useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { ErrorBox } from "@/components/ui.tsx";
import { Loading } from "../components/Skeleton.tsx";
import { dayTime } from "@/components/SupportThread.tsx";
import { toast } from "@/lib/motion.tsx";
import { locale, t } from "@/lib/i18n.ts";
import { MAINT_DURATIONS, MAINT_NOTE_MAX, type Maintenance } from "@shared/maintenance.ts";
import { QUOTA_MAX, quotaLevel, quotaPct, type QuotaKey, type QuotaUse } from "@shared/quota.ts";
import { FUNNEL_DAYS, pass } from "@shared/funnel.ts";
import { BACKUP_KEEP_DAYS } from "@shared/backup.ts";
import { APP_PLATFORMS, STORE_HOSTS, STORE_URL_MAX, type AppPlatform, type AppVersions, type MinVersionApp } from "@shared/app-version.ts";
import { Note, PageHead } from "../components/AdminLayout.tsx";
import { ask } from "../components/Ask.tsx";
import { SetGroup, SetRow } from "../components/SetRow.tsx";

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
    <div className="stack" style={{ gap: 28, maxWidth: 760 }}>
      <PageHead title={t("สถานะระบบ")} />
      <ErrorBox message={error} />
      {!m ? (
        <Loading />
      ) : (
        <SetGroup title={t("รับออเดอร์")}>
          <SetRow
            title={t("โหมดปิดปรับปรุง")}
            value={
              !m.on
                ? t("ปิดอยู่ ระบบรับออเดอร์ตามปกติ")
                : `${m.until ? t("ปิดรับออเดอร์ใหม่ถึง {0} แล้วเปิดเองอัตโนมัติ", { 0: dayTime(m.until) }) : t("ปิดรับออเดอร์ใหม่จนกว่าแอดมินจะเปิด")}${m.note ? ` · ${m.note}` : ""}`
            }
            warn={m.on}
            button={t("ปิดปรับปรุง")}
            action={
              m.on ? (
                <button className="btn primary" disabled={busy} onClick={turnOff}>
                  {t("เปิดรับออเดอร์")}
                </button>
              ) : undefined
            }
          >
            {() => (
              <>
                <span className="adm-help">{t("ใช้ตอนต้องแก้ระบบด่วน · ลูกค้าสั่งใหม่ไม่ได้ ทุกเว็บขึ้นแถบแจ้ง ออเดอร์ที่สั่งไว้แล้วทำต่อได้")}</span>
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
                <div className="adm-actions">
                  <button className="btn danger" disabled={busy} onClick={turnOn}>
                    {t("เปิดปิดปรับปรุง")}
                  </button>
                </div>
                {history.length > 0 && (
                  <div className="stack" style={{ gap: 4 }}>
                    {history.map((h, i) => (
                      <span key={i} className="small muted">
                        {dayTime(h.created_at)} · {h.admin_name ?? t("แอดมิน")} · {h.detail}
                      </span>
                    ))}
                  </div>
                )}
              </>
            )}
          </SetRow>
        </SetGroup>
      )}
      <Quota />
      <SetGroup title={t("เวอร์ชันแอปมือถือ")} help={t("ต่ำกว่าขั้นต่ำ = ต้องอัปเดตก่อนใช้ต่อ · ต่ำกว่าล่าสุด = ขึ้นหน้าต่างชวนอัปเดต กดไว้ทีหลังได้ · เว้นว่าง = ไม่ขึ้น")}>
        <AppVersionRow app="customer" />
        <AppVersionRow app="shop" />
      </SetGroup>
      <Funnel />
      <Backups />
      <ImageSweep />
    </div>
  );
}

const PLATFORM_NAME: Record<AppPlatform, string> = { ios: "iOS", android: "Android" };

const APP_LABEL: Record<MinVersionApp, string> = { customer: "แอปลูกค้า", shop: "แอปร้านค้า" };

/** เวอร์ชันขั้นต่ำของแอปมือถือ: เครื่องที่เก่ากว่านี้ขึ้นหน้าให้อัปเดต ใช้ต่อไม่ได้ (ดู shared/app-version.ts) · แถวละแอป */
function AppVersionRow({ app }: { app: MinVersionApp }) {
  const [v, setV] = useState<AppVersions | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<{ versions: AppVersions }>(`/admin/app-version/${app}`)
      .then((r) => setV(r.versions))
      .catch((e) => setError(e.message));
  }, [app]);
  const now = (p: AppPlatform) => (v && (v[p].min_version || v[p].latest_version) ? `${PLATFORM_NAME[p]} ${v[p].latest_version || v[p].min_version}` : null);
  return (
    <SetRow title={t(APP_LABEL[app])} value={!v ? (error ?? "…") : APP_PLATFORMS.map(now).filter(Boolean).join(" · ") || t("ยังไม่ได้ตั้ง ไม่ชวนใครอัปเดต")}>
      {(close) => v && <AppVersionForm app={app} saved={v} onSaved={(n) => (setV(n), close())} />}
    </SetRow>
  );
}

function AppVersionForm({ app, saved, onSaved }: { app: MinVersionApp; saved: AppVersions; onSaved: (v: AppVersions) => void }) {
  const [v, setV] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const edit = (p: AppPlatform, k: "min_version" | "store_url" | "latest_version" | "notes", val: string) =>
    setV((cur) => ({ ...cur, [p]: { ...cur[p], [k]: val } }));

  async function save() {
    const ok = await ask({
      title: t("บันทึกเวอร์ชันขั้นต่ำของ{0}?", { 0: t(APP_LABEL[app]) }),
      body: t("เครื่องที่ใช้แอปเวอร์ชันเก่ากว่านี้จะใช้ต่อไม่ได้จนกว่าจะอัปเดต · มีผลภายใน 1 นาที"),
      ok: t("บันทึก"),
    });
    if (!ok) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ versions: AppVersions }>(`/admin/app-version/${app}`, { method: "PUT", json: v });
      onSaved(r.versions);
      toast(t("บันทึกแล้ว"));
    } catch (e: any) {
      setError(e.message);
      setBusy(false);
    }
  }

  return (
    <>
      <ErrorBox message={error} />
      {APP_PLATFORMS.map((p) => (
        <div key={p} className="adm-facts" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(220px, 100%), 1fr))" }}>
          <label className="field">
            {t("{0} ขั้นต่ำ", { 0: PLATFORM_NAME[p] })}
            <input
              className="input"
              inputMode="decimal"
              value={v[p].min_version}
              maxLength={17}
              placeholder={t("เช่น 1.0.0")}
              onChange={(e) => edit(p, "min_version", e.target.value)}
            />
          </label>
          <label className="field">
            {t("{0} ล่าสุดในสโตร์", { 0: PLATFORM_NAME[p] })}
            <input
              className="input"
              inputMode="decimal"
              value={v[p].latest_version}
              maxLength={17}
              placeholder={t("ว่าง = ไม่ชวนอัปเดต")}
              onChange={(e) => edit(p, "latest_version", e.target.value)}
            />
          </label>
          <label className="field">
            {t("ลิงก์หน้าแอปใน {0}", { 0: p === "ios" ? "App Store" : "Google Play" })}
            <input
              className="input"
              type="url"
              value={v[p].store_url}
              maxLength={STORE_URL_MAX}
              placeholder={`https://${STORE_HOSTS[p]}/…`}
              onChange={(e) => edit(p, "store_url", e.target.value)}
            />
          </label>
          {v[p].latest_version && (
            <label className="field" style={{ gridColumn: "1 / -1" }}>
              {t("สิ่งที่เปลี่ยน บรรทัดละเรื่อง (คนใช้เห็นในหน้าต่างอัปเดต)")}
              <textarea className="input" rows={3} maxLength={300} value={v[p].notes} onChange={(e) => edit(p, "notes", e.target.value)} />
            </label>
          )}
          {(v[p].min_version || v[p].latest_version) && !v[p].store_url && (
            <Note tone="warn" icon="warn">
              {t("ยังไม่มีลิงก์สโตร์ หน้าอัปเดตจะไม่มีปุ่มไปสโตร์")}
            </Note>
          )}
        </div>
      ))}
      <div className="adm-actions">
        <button className="btn primary" disabled={busy} onClick={() => save()}>
          {t("บันทึก")}
        </button>
      </div>
    </>
  );
}

/** พื้นที่ฐานข้อมูลและโควตาฟรีรายวันของ Cloudflare */
function Quota() {
  const [data, setData] = useState<{ linked: boolean; use: QuotaUse } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<{ linked: boolean; use: QuotaUse }>("/admin/quota")
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);
  const ROWS: [QuotaKey, string][] = [
    ["size", t("พื้นที่ฐานข้อมูล")],
    ["requests", t("เรียกเซิร์ฟเวอร์วันนี้")],
    ["reads", t("อ่านฐานข้อมูลวันนี้")],
    ["writes", t("เขียนฐานข้อมูลวันนี้")],
  ];
  const show = (k: QuotaKey, v: number) => (k === "size" ? size(v) : v.toLocaleString(locale()));

  return (
    <section className="adm-card" aria-labelledby="quota-h">
      <div className="adm-card-head">
        <h2 id="quota-h">{t("พื้นที่และโควตาฟรี")}</h2>
      </div>
      <ErrorBox message={error} />
      {!data ? (
        !error && <Loading />
      ) : (
        <ul className="adm-meters">
          {ROWS.filter(([k]) => data.use[k] !== undefined).map(([k, label]) => {
            const v = data.use[k]!;
            const pct = quotaPct(k, v);
            const level = quotaLevel(k, v);
            return (
              <li key={k} className={level >= 90 ? "bad" : level ? "warn" : undefined}>
                <span>{label}</span>
                <strong>
                  {show(k, v)} / {show(k, QUOTA_MAX[k])} · {pct > 0 && pct < 1 ? "<1" : Math.round(pct)}%
                </strong>
                <i aria-hidden="true">
                  <b style={{ width: `${Math.min(100, pct)}%` }} />
                </i>
              </li>
            );
          })}
        </ul>
      )}
      {data && !data.linked && <Note>{t("ยังไม่ได้ผูกกุญแจอ่านสถิติของ Cloudflare จึงเห็นแค่พื้นที่ฐานข้อมูล · วิธีผูกอยู่ใน docs/RUNBOOK.md")}</Note>}
      {data?.linked && data.use.requests === undefined && <Note tone="warn">{t("ถามโควตารายวันจาก Cloudflare ไม่ได้ ลองเปิดหน้านี้ใหม่อีกครั้ง")}</Note>}
      <span className="adm-help">{t("เตือนแอดมินเมื่อถึง 60% และ 90% · โควตารายวันเริ่มนับใหม่ 07:00")}</span>
    </section>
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

type BackupRun = {
  day: string;
  status: "running" | "done" | "failed";
  rows: number;
  bytes: number;
  started_at: number;
  finished_at: number | null;
  error: string | null;
};
type PhotoCopy = { total: number; bytes: number; missing: number; restored: number; restore: boolean; done_at: number | null; error: string | null };
const BACKUP_STATUS = { done: ["badge ok", "สำเร็จ"], running: ["badge warn", "กำลังสำรอง"], failed: ["badge bad", "ไม่สำเร็จ"] } as const;
const size = (b: number) => (b < 1024 * 1024 ? t("{0} KB", { 0: Math.max(1, Math.round(b / 1024)) }) : t("{0} MB", { 0: (b / 1024 / 1024).toFixed(1) }));

function photoLine(p: PhotoCopy | null) {
  if (!p) return t("เริ่มครั้งแรกหลังตี 3");
  if (p.error) return t("ติดขัด ระบบลองต่อเอง ({0})", { 0: p.error });
  if (!p.done_at) return p.restore ? t("กำลังกู้รูปที่หาย") : t("กำลังคัดลอก");
  if (p.missing) return t("{0} รูปหายจากที่เก็บ แต่ยังมีสำเนา", { 0: p.missing });
  const done = t("ครบ {0} รูป {1}", { 0: p.total.toLocaleString(locale()), 1: size(p.bytes) });
  return [done, p.restored ? t("กู้กลับแล้ว {0} รูป", { 0: p.restored }) : "", dayTime(p.done_at)].filter(Boolean).join(" · ");
}

/** สำรองข้อมูลทุกคืน: สถานะแต่ละวัน (ไฟล์อยู่ใน R2 แยกจากรูป) */
function Backups() {
  const [data, setData] = useState<{ enabled: boolean; runs: BackupRun[]; photos: PhotoCopy | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = () =>
    api<{ enabled: boolean; runs: BackupRun[]; photos: PhotoCopy | null }>("/admin/backups")
      .then(setData)
      .catch((e) => setError(e.message));
  useEffect(() => {
    load();
  }, []);
  async function restorePhotos() {
    setBusy(true);
    setError(null);
    try {
      await api("/admin/backups/photos/restore", { method: "POST" });
      toast(t("กำลังกู้รูป ใช้เวลาไม่กี่นาที"));
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const day = (s: string) => new Date(`${s}T00:00:00`).toLocaleDateString(locale(), { weekday: "short", day: "numeric", month: "short" });

  return (
    <section className="adm-card" aria-labelledby="backup-h">
      <div className="adm-card-head">
        <h2 id="backup-h">{t("สำรองข้อมูลทุกคืน")}</h2>
      </div>
      <ErrorBox message={error} />
      {!data ? (
        !error && <Loading />
      ) : !data.enabled ? (
        <Note>{t("ยังไม่ได้ผูกที่เก็บไฟล์สำรอง ระบบจึงยังไม่สำรองข้อมูล")}</Note>
      ) : data.runs.length === 0 ? (
        <span className="small muted">{t("ยังไม่มีไฟล์สำรอง ระบบจะเริ่มสำรองครั้งแรกหลังตี 3")}</span>
      ) : (
        <div className="adm-tbl-wrap">
          <table className="adm-tbl soft">
            <thead>
              <tr>
                <th>{t("วัน")}</th>
                <th>{t("สถานะ")}</th>
                <th className="r">{t("แถว")}</th>
                <th className="r">{t("ขนาด")}</th>
              </tr>
            </thead>
            <tbody>
              {data.runs.map((r) => (
                <tr key={r.day}>
                  <td>{day(r.day)}</td>
                  <td>
                    <span className={BACKUP_STATUS[r.status][0]}>{t(BACKUP_STATUS[r.status][1])}</span>
                    {r.error && <span className="small muted"> {r.error}</span>}
                  </td>
                  <td className="r">{r.rows.toLocaleString(locale())}</td>
                  <td className="r">{size(r.bytes)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data?.enabled && (
        <div className="adm-set-rows">
          <SetRow
            title={t("สำเนารูปสลิปและเมนู")}
            value={photoLine(data.photos)}
            warn={!!(data.photos?.missing || data.photos?.error)}
            action={
              data.photos?.missing && data.photos.done_at ? (
                <button className="btn primary" disabled={busy} onClick={restorePhotos}>
                  {t("กู้รูปที่หาย")}
                </button>
              ) : (
                <></>
              )
            }
          />
        </div>
      )}
      {data?.enabled && (
        <span className="adm-help">
          {t("สำรองหลังตี 3 ทุกคืน เก็บไว้ {0} วัน แยกที่เก็บจากรูป · ไม่รวมข้อมูลการเข้าระบบ หลังกู้คืนทุกคนต้องเข้าระบบใหม่ · วิธีกู้คืนอยู่ใน docs/RUNBOOK.md", { 0: BACKUP_KEEP_DAYS })}
        </span>
      )}
    </section>
  );
}

/** ลบรูปเก่าที่ไม่มีใครใช้: รอบล่าสุด (งานประจำวัน worker/services/stale-images.ts) */
function ImageSweep() {
  const [s, setS] = useState<{ at: number; deleted: number; waiting: number; total: number; all: number } | null | undefined>();
  useEffect(() => {
    api<{ sweep: NonNullable<typeof s> | null }>("/admin/image-sweep").then(
      (r) => setS(r.sweep),
      () => {}
    );
  }, []);
  if (s === undefined) return null;
  const n = (x: number) => x.toLocaleString(locale());
  return (
    <SetGroup title={t("รูปเก่าที่ไม่ใช้แล้ว")} help={t("ระบบตรวจทุกวัน รูปที่ไม่มีใครใช้ครบ 7 วันติดกันจึงลบ · ไม่แตะสลิป บิล ใบเสร็จ และรูปในแชท")}>
      <SetRow
        action={<></>}
        title={t("ลบอัตโนมัติ")}
        value={
          s
            ? t("รอบล่าสุด {0} ลบ {1} รูป · รอครบ 7 วันอีก {2} รูป · ใช้อยู่ {3} รูป · ลบไปแล้วรวม {4} รูป", {
                0: dayTime(s.at),
                1: n(s.deleted),
                2: n(s.waiting),
                3: n(s.total - s.waiting),
                4: n(s.all),
              })
            : t("ยังไม่เคยทำงาน รอบแรกคืนนี้")
        }
      />
    </SetGroup>
  );
}
