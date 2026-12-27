import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { ErrorBox } from "@/components/ui.tsx";
import { Loading } from "../components/Skeleton.tsx";
import { locale, t } from "@/lib/i18n.ts";
import { PageHead } from "../components/AdminLayout.tsx";
import { toast } from "@/lib/motion.tsx";

type Admin = {
  email: string;
  source: "owner" | "granted" | "existing";
  user_id: string | null;
  name: string | null;
  avatar_url: string | null;
  signed_up: boolean;
  granted_at: number | null;
  granted_by_name: string | null;
};
type Data = { admins: Admin[]; me: string; history: { created_at: number; detail: string | null; admin_name: string | null }[] };
type Check = { email: string; user: { id: string; name: string; avatar_url: string | null; created_at: number } | null };

const date = (s: number | null) => (s ? new Date(s * 1000).toLocaleDateString(locale(), { day: "numeric", month: "short", year: "2-digit" }) : "–");
const time = (s: number) => new Date(s * 1000).toLocaleString(locale(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** สิทธิ์แอดมิน: ให้สิทธิ์ (ตรวจอีเมล → กดยืนยันอีกครั้ง) และถอดสิทธิ์ · ทุกครั้งบันทึกในบันทึกการกระทำ */
export default function AdminsPage() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<Check | null>(null);
  const [removing, setRemoving] = useState<Admin | null>(null);

  const load = useCallback(
    () =>
      api<Data>("/admin/admins")
        .then(setData)
        .catch((e) => setError(e.message)),
    []
  );
  useEffect(() => {
    load();
  }, [load]);

  async function check(e: { preventDefault(): void }) {
    e.preventDefault();
    setError(null);
    setRemoving(null);
    setBusy(true);
    try {
      setPending(await api<Check>(`/admin/admins/check?email=${encodeURIComponent(email.trim())}`));
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  async function grant() {
    if (!pending) return;
    setBusy(true);
    try {
      await api("/admin/admins", { method: "POST", json: { email: pending.email } });
      toast(t("ให้สิทธิ์แอดมินกับ {0} แล้ว", { 0: pending.email }));
      setPending(null);
      setEmail("");
      await load();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  async function revoke() {
    if (!removing) return;
    setBusy(true);
    try {
      await api("/admin/admins/revoke", { method: "POST", json: { email: removing.email } });
      toast(t("ถอดสิทธิ์แอดมินของ {0} แล้ว", { 0: removing.email }));
      setRemoving(null);
      await load();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack" style={{ gap: 16, maxWidth: 820 }}>
      <PageHead title={t("สิทธิ์แอดมิน")} />
      <p className="small muted" style={{ margin: 0 }}>
        {t("แอดมินเห็นข้อมูลร้านและลูกค้า ตัดสินข้อพิพาท และจัดการ Token ได้ ให้สิทธิ์เฉพาะคนที่ไว้ใจ · แอดมินเข้าสู่ระบบด้วย Google เท่านั้น")}
      </p>

      <section className="adm-card" style={{ gap: 10 }}>
        <h2 style={{ margin: 0 }}>{t("เพิ่มแอดมิน")}</h2>
        <form className="row wrap" style={{ gap: 8 }} onSubmit={check}>
          <label className="sr-only" htmlFor="admin-email">
            {t("อีเมล Google ของคนที่จะให้สิทธิ์")}
          </label>
          <input
            id="admin-email"
            className="input"
            style={{ flex: 1, minWidth: 220 }}
            type="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setPending(null);
            }}
            placeholder={t("อีเมล Google ของคนที่จะให้สิทธิ์")}
            autoComplete="off"
            required
          />
          <button className="btn" disabled={busy || !email.trim()}>
            {t("ตรวจอีเมล")}
          </button>
        </form>
        {pending && (
          <div className="adm-card" style={{ gap: 8, borderColor: "var(--warn)" }} role="group" aria-labelledby="grant-title">
            <strong id="grant-title">{t("ยืนยันให้สิทธิ์แอดมิน")}</strong>
            <div>
              <div style={{ fontWeight: 600 }}>{pending.email}</div>
              <div className="small muted">
                {pending.user
                  ? t("มีบัญชีแล้ว: {0} · สมัคร {1}", { 0: pending.user.name || t("ไม่มีชื่อ"), 1: date(pending.user.created_at) })
                  : t("ยังไม่เคยเข้าสู่ระบบ · จะเป็นแอดมินเมื่อเข้าด้วย Google ครั้งแรก")}
              </div>
            </div>
            <p className="small" style={{ margin: 0 }}>
              {t("คนนี้จะเข้าเว็บแอดมินได้ทุกหน้าทันที ตรวจว่าอีเมลถูกต้องก่อนยืนยัน การให้สิทธิ์จะบันทึกในบันทึกการกระทำ")}
            </p>
            <div className="row wrap" style={{ gap: 8 }}>
              <button className="btn primary" disabled={busy} onClick={grant}>
                {t("ยืนยันให้สิทธิ์")}
              </button>
              <button className="btn" disabled={busy} onClick={() => setPending(null)}>
                {t("ยกเลิก")}
              </button>
            </div>
          </div>
        )}
      </section>

      <ErrorBox message={error} />

      {removing && (
        <section className="adm-card" style={{ gap: 8, borderColor: "var(--bad)" }} role="group" aria-labelledby="revoke-title">
          <strong id="revoke-title">{t("ยืนยันถอดสิทธิ์แอดมิน")}</strong>
          <div>
            <div style={{ fontWeight: 600 }}>{removing.name || removing.email}</div>
            {removing.name && <div className="small muted">{removing.email}</div>}
          </div>
          <p className="small" style={{ margin: 0 }}>
            {t("คนนี้จะเข้าเว็บแอดมินไม่ได้ทันที บัญชีลูกค้าของเขายังใช้ได้ตามปกติ")}
          </p>
          <div className="row wrap" style={{ gap: 8 }}>
            <button className="btn danger" disabled={busy} onClick={revoke}>
              {t("ยืนยันถอดสิทธิ์")}
            </button>
            <button className="btn" disabled={busy} onClick={() => setRemoving(null)}>
              {t("ยกเลิก")}
            </button>
          </div>
        </section>
      )}

      <h2 style={{ margin: 0 }}>{t("แอดมินทั้งหมด")}</h2>
      {!data ? (
        error ? null : (
          <Loading />
        )
      ) : (
        <div className="adm-tbl-wrap">
          <table className="adm-tbl">
            <thead>
              <tr>
                <th>{t("แอดมิน")}</th>
                <th>{t("ประเภท")}</th>
                <th>{t("ให้สิทธิ์โดย")}</th>
                <th>
                  <span className="sr-only">{t("จัดการ")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data.admins.map((a) => {
                const self = a.email === data.me;
                return (
                  <tr key={a.email}>
                    <td>
                      <div>
                        {a.name || a.email}
                        {self && <span className="muted"> {t("(คุณ)")}</span>}
                      </div>
                      {a.name && <div className="small muted">{a.email}</div>}
                      {!a.signed_up && <div className="small muted">{t("ยังไม่เคยเข้าสู่ระบบ")}</div>}
                    </td>
                    <td>{a.source === "owner" ? <span className="adm-tag ok">{t("แอดมินหลัก")}</span> : <span className="adm-tag">{t("ให้จากหน้าเว็บ")}</span>}</td>
                    <td className="small">
                      {a.source === "owner" ? t("ตั้งในระบบโดยเจ้าของเว็บ") : a.granted_at ? `${a.granted_by_name ?? "–"} · ${date(a.granted_at)}` : "–"}
                    </td>
                    <td>
                      {a.source === "owner" ? (
                        <span className="small muted">{t("ถอดไม่ได้")}</span>
                      ) : self ? (
                        <span className="small muted">{t("ถอดสิทธิ์ตัวเองไม่ได้")}</span>
                      ) : (
                        <button
                          className="btn sm danger"
                          disabled={busy}
                          onClick={() => {
                            setPending(null);
                            setError(null);
                            setRemoving(a);
                          }}
                        >
                          {t("ถอดสิทธิ์")}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="small muted" style={{ margin: 0 }}>
        {t("แอดมินหลักตั้งไว้ในระบบโดยเจ้าของเว็บ ถอดจากหน้านี้ไม่ได้ เผื่อหน้าเว็บมีปัญหาจะยังมีคนเข้าได้เสมอ")}
      </p>

      {data && data.history.length > 0 && (
        <div className="stack" style={{ gap: 2 }}>
          <strong className="small">{t("ประวัติการให้และถอดสิทธิ์")}</strong>
          {data.history.map((h, i) => (
            <span key={i} className="small muted">
              {time(h.created_at)} · {h.admin_name ?? "–"} · {h.detail ?? ""}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
