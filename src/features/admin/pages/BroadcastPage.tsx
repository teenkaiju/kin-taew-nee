import { useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { ErrorBox } from "@/components/ui.tsx";
import { Loading } from "../components/Skeleton.tsx";
import { dayTime } from "@/components/SupportThread.tsx";
import { toast } from "@/lib/motion.tsx";
import { t } from "@/lib/i18n.ts";
import { BROADCAST_BODY_MAX, BROADCAST_TITLE_MAX, type Audience } from "@shared/broadcast.ts";
import { PageHead } from "../components/AdminLayout.tsx";
import { ask } from "../components/Ask.tsx";

type Row = {
  id: string;
  audience: Audience;
  shop_ids: string | null;
  title: string;
  push: number;
  send_at: number;
  sent_at: number | null;
  recipients: number | null;
  push_done: number;
  cancelled_at: number | null;
  admin_name: string | null;
};
type Data = { broadcasts: Row[]; shops: { id: string; name: string }[] };

const AUD: Record<Audience, string> = { shops: "ร้านทั้งหมด", customers: "ลูกค้าทั้งหมด", selected: "เลือกร้าน" };

/** ข้อความเริ่มต้นเมื่อกดมาจากโพสต์เว็บกลาง */
const fromPost = (k: string, max: number) => (new URLSearchParams(location.search).get(k) ?? "").slice(0, max);

/** ประกาศถึงผู้ใช้: ส่งเข้ากล่องแจ้งเตือน (+ Push) ถึงร้านทั้งหมด / ลูกค้าทั้งหมด / ร้านที่เลือก · ตั้งเวลาส่งได้ */
export default function BroadcastPage() {
  const [data, setData] = useState<Data | null>(null);
  const [audience, setAudience] = useState<Audience>("shops");
  const [picked, setPicked] = useState<string[]>([]);
  const [title, setTitle] = useState(() => fromPost("title", BROADCAST_TITLE_MAX));
  const [body, setBody] = useState(() => fromPost("body", BROADCAST_BODY_MAX));
  const [push, setPush] = useState(true);
  const [when, setWhen] = useState("");
  const [count, setCount] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = () =>
    api<Data>("/admin/broadcasts")
      .then(setData)
      .catch((e) => setError(e.message));
  useEffect(() => {
    load();
  }, []);

  // จำนวนผู้รับ (นับใหม่เมื่อเปลี่ยนกลุ่มหรือร้านที่เลือก)
  useEffect(() => {
    setCount(null);
    if (audience === "selected" && !picked.length) return setCount(0);
    const q = new URLSearchParams({ audience, shops: picked.join(",") });
    api<{ count: number }>(`/admin/broadcasts/preview?${q}`)
      .then((r) => setCount(r.count))
      .catch(() => setCount(null));
  }, [audience, picked]);

  async function send() {
    const sendAt = when ? Math.floor(new Date(when).getTime() / 1000) : null;
    const ok = await ask({
      title: sendAt ? t("ตั้งเวลาส่งประกาศถึง {0} คน?", { 0: count ?? 0 }) : t("ส่งประกาศถึง {0} คน?", { 0: count ?? 0 }),
      body: `${title} · ${push ? t("เข้ากล่องแจ้งเตือนและส่ง Push") : t("เข้ากล่องแจ้งเตือนอย่างเดียว")}${sendAt ? ` · ${dayTime(sendAt)}` : ""}`,
      ok: sendAt ? t("ตั้งเวลาส่ง") : t("ส่งเลย"),
    });
    if (!ok) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ count: number; scheduled: boolean }>("/admin/broadcasts", {
        method: "POST",
        json: { audience, shop_ids: picked, title, body, push, send_at: sendAt },
      });
      toast(r.scheduled ? t("ตั้งเวลาส่งแล้ว") : t("ส่งถึง {0} คนแล้ว", { 0: r.count }));
      setTitle("");
      setBody("");
      setWhen("");
      load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function cancel(r: Row) {
    const ok = await ask({ title: t("ยกเลิกประกาศที่ตั้งเวลาไว้?"), body: r.title, ok: t("ยกเลิกประกาศ"), danger: true });
    if (!ok) return;
    try {
      await api(`/admin/broadcasts/${r.id}/cancel`, { method: "POST" });
      toast(t("ยกเลิกแล้ว"));
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  const status = (r: Row) =>
    r.cancelled_at
      ? t("ยกเลิกแล้ว")
      : r.sent_at
        ? t("ส่งแล้ว {0} คน", { 0: r.recipients ?? 0 }) + (r.push && !r.push_done ? ` · ${t("กำลังส่ง Push")}` : "")
        : t("ตั้งเวลา {0}", { 0: dayTime(r.send_at) });

  return (
    <div className="stack" style={{ gap: 16, maxWidth: 640 }}>
      <PageHead title={t("ประกาศถึงผู้ใช้")} />
      <span className="adm-text adm-muted">{t("ใช้แจ้งเรื่องระบบหรือกติกา ไม่ใช่โฆษณา · ข้อความเข้ากล่องแจ้งเตือนของแต่ละเว็บ")}</span>
      <ErrorBox message={error} />
      {!data ? (
        <Loading />
      ) : (
        <>
          <section className="adm-card" aria-labelledby="bc-h">
            <div className="adm-card-head">
              <h2 id="bc-h">{t("ประกาศใหม่")}</h2>
              <div className="adm-chips" role="group" aria-label={t("ส่งถึง")}>
                {(Object.keys(AUD) as Audience[]).map((k) => (
                  <button key={k} aria-pressed={audience === k} onClick={() => setAudience(k)}>
                    {t(AUD[k])}
                  </button>
                ))}
              </div>
            </div>
            {audience === "selected" && (
              <div className="stack" style={{ gap: 4, maxHeight: 220, overflowY: "auto" }}>
                {data.shops.length === 0 ? (
                  <span className="adm-help">{t("ยังไม่มีร้านที่อนุมัติแล้ว")}</span>
                ) : (
                  data.shops.map((s) => (
                    <label key={s.id} className="adm-tick">
                      <input
                        type="checkbox"
                        checked={picked.includes(s.id)}
                        onChange={() => setPicked((p) => (p.includes(s.id) ? p.filter((x) => x !== s.id) : [...p, s.id]))}
                      />
                      {s.name}
                    </label>
                  ))
                )}
              </div>
            )}
            <label className="field">
              {t("หัวข้อ")}
              <input className="input" value={title} maxLength={BROADCAST_TITLE_MAX} onChange={(e) => setTitle(e.target.value)} />
            </label>
            <label className="field">
              {t("ข้อความ")}
              <textarea className="input" rows={3} value={body} maxLength={BROADCAST_BODY_MAX} onChange={(e) => setBody(e.target.value)} />
            </label>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "end" }}>
              <label className="field">
                {t("ส่งเมื่อ (เว้นว่าง = ส่งเลย)")}
                <input className="input" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
              </label>
              <label className="adm-tick">
                <input type="checkbox" checked={push} onChange={(e) => setPush(e.target.checked)} />
                {t("ส่ง Push ด้วย")}
              </label>
            </div>
            <div className="adm-actions">
              <button className="btn primary" disabled={busy || !title.trim() || !body.trim() || !count} onClick={send}>
                {when ? t("ตั้งเวลาส่ง") : t("ส่งประกาศ")}
              </button>
              <span className="adm-help">{count == null ? t("กำลังนับผู้รับ…") : t("ผู้รับ {0} คน (ไม่รวมบัญชีทดลองและบัญชีที่ถูกระงับ)", { 0: count })}</span>
            </div>
          </section>
          <h2>{t("ประกาศที่ผ่านมา")}</h2>
          {data.broadcasts.length === 0 ? (
            <div className="adm-empty">{t("ยังไม่มีประกาศ")}</div>
          ) : (
            <div className="adm-tbl-wrap">
              <table className="adm-tbl soft">
                <thead>
                  <tr>
                    <th>{t("หัวข้อ")}</th>
                    <th>{t("ส่งถึง")}</th>
                    <th>{t("สถานะ")}</th>
                    <th className="r">{t("จัดการ")}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.broadcasts.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <div>{r.title}</div>
                        <div className="adm-muted" style={{ fontSize: 12 }}>
                          {r.admin_name ?? t("แอดมิน")} · {dayTime(r.sent_at ?? r.send_at)}
                        </div>
                      </td>
                      <td>{r.audience === "selected" ? t("{0} ร้าน", { 0: (JSON.parse(r.shop_ids ?? "[]") as string[]).length }) : t(AUD[r.audience])}</td>
                      <td>{status(r)}</td>
                      <td className="r">
                        {!r.sent_at && !r.cancelled_at && (
                          <button className="btn sm danger" onClick={() => cancel(r)}>
                            {t("ยกเลิก")}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
