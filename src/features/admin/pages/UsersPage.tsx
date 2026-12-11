import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { locale, t } from "@/lib/i18n.ts";

type Row = {
  id: string;
  name: string;
  email: string;
  verify_mode: number;
  clean: number;
  suspended_at: number | null;
  created_at: number;
  orders: number;
  completed: number;
  reports: number;
  reports_open: number;
  last_order_at: number | null;
};
type Detail = {
  user: Row;
  disputes: { id: string; kind: string; status: string; created_at: number; code: string; shop_name: string }[];
  history: { created_at: number; detail: string | null; admin_name: string | null }[];
  need: number;
};
type Counts = { all_count: number; flagged: number | null; suspended: number | null };

const FILTERS = [
  ["all", "ทั้งหมด"],
  ["flagged", "โดนธง"],
  ["reported", "ร้านเคยแจ้ง"],
  ["suspended", "ถูกระงับ"],
] as const;

const date = (s: number | null) => (s ? new Date(s * 1000).toLocaleDateString(locale(), { day: "numeric", month: "short", year: "2-digit" }) : "–");

function StatusBadge({ u, need }: { u: Row; need: number }) {
  if (u.suspended_at) return <span className="badge bad">{t("ถูกระงับ")}</span>;
  if (u.verify_mode) return <span className="badge warn">{t("โดนธง · ปกติ {0}/{1}", { 0: u.clean, 1: need })}</span>;
  return <span className="badge ok">{t("ปกติ")}</span>;
}

/** ผู้ใช้และธง: แอดมินเห็นจำนวนออเดอร์ เรื่องที่ร้านแจ้ง และสถานะเท่านั้น ไม่เห็นยอดเงินหรือสลิป */
export default function UsersPage() {
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>("all");
  const [q, setQ] = useState("");
  const [data, setData] = useState<{ users: Row[]; counts: Counts; need: number } | null>(null);
  const [open, setOpen] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    () =>
      api<{ users: Row[]; counts: Counts; need: number }>(`/admin/users?filter=${filter}&q=${encodeURIComponent(q.trim())}`)
        .then(setData)
        .catch((e) => setError(e.message)),
    [filter, q]
  );
  useEffect(() => {
    const id = setTimeout(load, q ? 300 : 0);
    return () => clearTimeout(id);
  }, [load, q]);

  // เปิดจากหน้าค้นหาออเดอร์: /admin/users?id=...
  useEffect(() => {
    const id = new URLSearchParams(location.search).get("id");
    if (id) show(id);
  }, []);

  async function show(id: string) {
    setError(null);
    try {
      setOpen(await api<Detail>(`/admin/users/${id}`));
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function act(action: "clear" | "flag" | "suspend" | "unsuspend" | "ask_evidence") {
    if (!open) return;
    const u = open.user;
    let note = "";
    if (action === "suspend" || action === "flag") {
      const r = prompt(action === "suspend" ? t("เหตุผลที่ระงับบัญชี {0}", { 0: u.name || u.email }) : t("เหตุผลที่ตั้งธง {0}", { 0: u.name || u.email }));
      if (r === null) return;
      note = r;
    } else if (action === "unsuspend" && !confirm(t("ยกเลิกระงับ {0}? บัญชีจะกลับมาใช้ได้ แต่ยังโดนธงจนสั่งปกติครบ", { 0: u.name || u.email }))) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/admin/users/${u.id}/action`, { method: "POST", json: { action, note } });
      await Promise.all([show(u.id), load()]);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  const counts = data?.counts;
  const countOf = (f: string) =>
    f === "all" ? counts?.all_count : f === "flagged" ? (counts?.flagged ?? 0) : f === "suspended" ? (counts?.suspended ?? 0) : null;

  return (
    <div className="stack" style={{ gap: 16 }}>
      <h1 style={{ fontSize: 26 }}>{t("ผู้ใช้และธง")}</h1>
      <span className="small muted">{t("เห็นเฉพาะจำนวนออเดอร์ เรื่องที่ร้านแจ้ง และสถานะ ไม่เห็นยอดเงินหรือสลิป")}</span>
      <div className="row wrap" style={{ gap: 8 }}>
        <input
          className="input"
          style={{ maxWidth: 280 }}
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("ค้นชื่อหรืออีเมล")}
          aria-label={t("ค้นชื่อหรืออีเมล")}
        />
        <div className="row wrap" style={{ gap: 6 }} role="tablist" aria-label={t("กรองตามสถานะ")}>
          {FILTERS.map(([f, label]) => (
            <button key={f} role="tab" aria-selected={filter === f} className={`chip${filter === f ? " on" : ""}`} onClick={() => setFilter(f)}>
              {t(label)}
              {countOf(f) != null ? ` ${countOf(f)}` : ""}
            </button>
          ))}
        </div>
      </div>
      <ErrorBox message={error} />
      {open && (
        <div className="card stack" style={{ gap: 10 }}>
          <div className="row between wrap">
            <div className="stack" style={{ gap: 2 }}>
              <strong style={{ fontSize: 18 }}>{open.user.name || t("ไม่มีชื่อ")}</strong>
              <span className="small muted">
                {open.user.email} · {t("สมัคร {0}", { 0: date(open.user.created_at) })}
              </span>
            </div>
            <StatusBadge u={open.user} need={open.need} />
          </div>
          <div className="stat-row">
            <div className="stat">
              <div className="small muted">{t("ออเดอร์ที่จ่ายแล้ว")}</div>
              <div className="v">{open.user.orders}</div>
            </div>
            <div className="stat">
              <div className="small muted">{t("ออเดอร์สำเร็จ")}</div>
              <div className="v">{open.user.completed}</div>
            </div>
            <div className="stat">
              <div className="small muted">{t("ร้านแจ้งไม่ได้รับเงิน")}</div>
              <div className="v">{open.user.reports}</div>
            </div>
          </div>
          {open.disputes.length > 0 && (
            <div className="stack" style={{ gap: 4 }}>
              <strong className="small">{t("เรื่องที่เกี่ยวข้อง")}</strong>
              {open.disputes.map((d) => (
                <span key={d.id} className="small">
                  #{d.code} · {d.shop_name} · {d.kind === "payment_not_received" ? t("ร้านแจ้งไม่ได้รับเงิน") : t("ลูกค้าแจ้งยังไม่ได้เงินคืน")} ·{" "}
                  {d.status === "open" ? t("รอตัดสิน") : t("ปิดแล้ว")} · {date(d.created_at)}
                </span>
              ))}
            </div>
          )}
          <div className="row wrap" style={{ gap: 8 }}>
            {open.user.suspended_at ? (
              <button className="btn" disabled={busy} onClick={() => act("unsuspend")}>
                {t("ยกเลิกระงับ")}
              </button>
            ) : (
              <>
                {open.user.verify_mode ? (
                  <button className="btn primary" disabled={busy} onClick={() => act("clear")}>
                    {t("ล้างธง")}
                  </button>
                ) : (
                  <button className="btn" disabled={busy} onClick={() => act("flag")}>
                    {t("ตั้งธง")}
                  </button>
                )}
                {open.user.reports_open > 0 && (
                  <button className="btn" disabled={busy} onClick={() => act("ask_evidence")}>
                    {t("ขอหลักฐาน")}
                  </button>
                )}
                <button className="btn danger" disabled={busy} onClick={() => act("suspend")}>
                  {t("ระงับบัญชี")}
                </button>
              </>
            )}
            <button className="btn" style={{ border: 0 }} onClick={() => setOpen(null)}>
              {t("ปิด")}
            </button>
          </div>
          {open.history.length > 0 && (
            <div className="stack" style={{ gap: 2 }}>
              <strong className="small">{t("ประวัติการจัดการ")}</strong>
              {open.history.map((h, i) => (
                <span key={i} className="small muted">
                  {date(h.created_at)} · {h.admin_name ?? "–"} · {h.detail ?? ""}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
      {!data ? (
        <Loading />
      ) : data.users.length === 0 ? (
        <div className="empty">{t("ไม่พบผู้ใช้")}</div>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table className="tbl" style={{ minWidth: 680 }}>
            <thead>
              <tr>
                <th>{t("ลูกค้า")}</th>
                <th>{t("ออเดอร์")}</th>
                <th>{t("ร้านแจ้ง")}</th>
                <th>{t("สั่งล่าสุด")}</th>
                <th>{t("สถานะ")}</th>
                <th>
                  <span className="sr-only">{t("จัดการ")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data.users.map((u) => (
                <tr key={u.id}>
                  <td>
                    <div>{u.name || t("ไม่มีชื่อ")}</div>
                    <div className="small muted">{u.email}</div>
                  </td>
                  <td>{u.orders}</td>
                  <td>{u.reports ? <span style={{ color: "var(--bad)" }}>{u.reports}</span> : 0}</td>
                  <td>{date(u.last_order_at)}</td>
                  <td>
                    <StatusBadge u={u} need={data.need} />
                  </td>
                  <td>
                    <button className="btn sm" onClick={() => show(u.id)}>
                      {t("ดูรายละเอียด")}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
