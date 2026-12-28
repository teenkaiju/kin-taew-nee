import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api.ts";
import { ErrorBox } from "@/components/ui.tsx";
import { Loading } from "../components/Skeleton.tsx";
import { locale, t } from "@/lib/i18n.ts";
import { Link } from "@/app/router.tsx";
import { PageHead } from "../components/AdminLayout.tsx";
import { ask } from "../components/Ask.tsx";

type Row = {
  id: string;
  name: string;
  email: string;
  role: string;
  is_demo: number;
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
  ["flagged", "มีธง"],
  ["suspended", "ระงับอยู่"],
  ["reported", "ร้านเคยแจ้ง"],
] as const;

const date = (s: number | null) => (s ? new Date(s * 1000).toLocaleDateString(locale(), { day: "numeric", month: "short", year: "2-digit" }) : "–");

/** ป้ายสถานะ (แคนวาส Admin-Users) */
function StatusBadge({ u, need }: { u: Row; need: number }) {
  if (u.suspended_at) return <span className="adm-tag bad">{t("ถูกระงับ")}</span>;
  if (u.reports_open > 0) return <span className="adm-tag bad">{t("รอทีมงานตัดสิน")}</span>;
  if (u.verify_mode) return <span className="adm-tag warn">{u.clean > 0 ? t("ปกติแล้ว {0}/{1}", { 0: u.clean, 1: need }) : t("ร้านต้องยืนยันก่อน")}</span>;
  return <span className="adm-tag ok">{t("ปกติ")}</span>;
}

/** แอดมินที่สั่งอาหาร และบัญชีทดลอง */
const KindTag = ({ u }: { u: Row }) =>
  u.role === "admin" || u.is_demo ? <span className="adm-tag">{u.role === "admin" ? t("แอดมิน") : t("ทดลอง")}</span> : null;

/** ผู้ใช้และธง: แอดมินเห็นจำนวนออเดอร์ เรื่องที่ร้านแจ้ง และสถานะเท่านั้น ไม่เห็นยอดเงินหรือสลิป */
export default function UsersPage() {
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>("all");
  const [q, setQ] = useState("");
  const [data, setData] = useState<{ users: Row[]; counts: Counts; need: number } | null>(null);
  const [open, setOpen] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // จอแคบรายละเอียดอยู่ใต้ตาราง: เลือกแล้วเลื่อนไปให้เห็น
  const card = useRef<HTMLElement>(null);
  useEffect(() => {
    if (open) card.current?.scrollIntoView({ block: "nearest" });
  }, [open?.user.id]);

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
      const who = u.name || u.email;
      const r = await ask(
        action === "suspend"
          ? {
              title: t("ระงับบัญชี {0}?", { 0: who }),
              body: t("บัญชีนี้จะใช้งานไม่ได้จนกว่าคุณยกเลิกการระงับ"),
              reason: { label: t("เหตุผลที่ระงับบัญชี {0}", { 0: who }) },
              ok: t("ระงับบัญชี"),
              danger: true,
            }
          : {
              title: t("ตั้งธง {0}?", { 0: who }),
              body: t("ร้านต้องยืนยันรับเงินเองทุกออเดอร์ของผู้ใช้นี้"),
              reason: { label: t("เหตุผลที่ตั้งธง {0}", { 0: who }) },
              ok: t("ตั้งธง"),
            }
      );
      if (!r) return;
      note = r.reason;
    } else if (
      action === "unsuspend" &&
      !(await ask({
        title: t("ยกเลิกระงับ {0}?", { 0: u.name || u.email }),
        body: t("บัญชีจะกลับมาใช้ได้ แต่ยังโดนธงจนสั่งปกติครบ"),
        ok: t("ยกเลิกระงับ"),
      }))
    )
      return;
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

  const detail = open && (
    <section ref={card} className="adm-card user-card" aria-labelledby="user-h">
      <div className="adm-card-head">
        <h2 id="user-h">{open.user.name || t("ไม่มีชื่อ")}</h2>
        <span className="user-tags">
          <KindTag u={open.user} />
          <StatusBadge u={open.user} need={open.need} />
        </span>
      </div>
      <div className="adm-kv">
        <span>{t("อีเมล")}</span>
        <span>{open.user.email}</span>
      </div>
      <div className="adm-kv">
        <span>{t("สมัคร")}</span>
        <span>{date(open.user.created_at)}</span>
      </div>
      <div className="adm-kv">
        <span>{t("ออเดอร์ทั้งหมด")}</span>
        <span>{open.user.orders}</span>
      </div>
      <div className="adm-kv">
        <span>{t("ออเดอร์สำเร็จ")}</span>
        <span>{open.user.completed}</span>
      </div>
      <div className="adm-kv">
        <span>{t("ร้านแจ้งไม่ได้รับเงิน")}</span>
        <span className={open.user.reports ? "bad" : undefined}>
          {t("{0} ครั้ง", { 0: open.user.reports })}
          {open.user.reports_open ? ` · ${t("รอตัดสิน {0}", { 0: open.user.reports_open })}` : ""}
        </span>
      </div>
      <div className="adm-kv">
        <span>{t("สั่งล่าสุด")}</span>
        <span>{date(open.user.last_order_at)}</span>
      </div>
      <span className="adm-text adm-muted" style={{ fontSize: 13, lineHeight: 1.55 }}>
        {t("ทีมงานเห็นจำนวนและสถานะออเดอร์เท่านั้น ไม่เห็นยอดเงินหรือสลิป เว้นแต่ลูกค้ายินยอมในข้อพิพาท")}
      </span>
      {open.user.role === "admin" ? (
        <span className="adm-text">{t("บัญชีแอดมิน ตั้งธงหรือระงับจากหน้านี้ไม่ได้")}</span>
      ) : (
        <div className="adm-actions">
          {open.user.suspended_at ? (
            <button className="btn" disabled={busy} onClick={() => act("unsuspend")}>
              {t("ยกเลิกระงับ")}
            </button>
          ) : (
            <>
              {open.user.verify_mode ? (
                <button className="btn" disabled={busy} onClick={() => act("clear")}>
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
        </div>
      )}
      {open.disputes.length > 0 && (
        <div className="stack" style={{ gap: 4, borderTop: "1px solid var(--line-soft)", paddingTop: 12 }}>
          <span className="adm-sub-title">{t("เรื่องที่เกี่ยวข้อง")}</span>
          {open.disputes.map((d) => (
            <Link key={d.id} href={`/admin/disputes/${d.id}`} className="small">
              #{d.code} · {d.shop_name} · {d.kind === "payment_not_received" ? t("ร้านแจ้งไม่ได้รับเงิน") : t("ลูกค้าแจ้งยังไม่ได้เงินคืน")} ·{" "}
              {d.status === "open" ? t("รอตัดสิน") : t("ปิดแล้ว")} · {date(d.created_at)}
            </Link>
          ))}
        </div>
      )}
      {open.history.length > 0 && (
        <div className="stack" style={{ gap: 2 }}>
          <span className="adm-sub-title">{t("ประวัติการจัดการ")}</span>
          {open.history.map((h, i) => (
            <span key={i} className="small muted">
              {date(h.created_at)} · {h.admin_name ?? "–"} · {h.detail ?? ""}
            </span>
          ))}
        </div>
      )}
    </section>
  );

  return (
    <>
      <PageHead title={t("ผู้ใช้และธง")}>
        <input
          className="input"
          style={{ maxWidth: 280 }}
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("ค้นชื่อหรืออีเมล")}
          aria-label={t("ค้นชื่อหรืออีเมล")}
        />
      </PageHead>
      <div className="adm-pills" role="tablist" aria-label={t("กรองผู้ใช้")}>
        {FILTERS.map(([f, label]) => (
          <button key={f} role="tab" aria-selected={filter === f} className={filter === f ? "on" : ""} onClick={() => setFilter(f)}>
            {t(label)}
            {countOf(f) != null ? ` ${countOf(f)}` : ""}
          </button>
        ))}
      </div>
      <ErrorBox message={error} />
      <div className="adm-split people">
        {!data ? (
          <Loading />
        ) : data.users.length === 0 ? (
          <div className="empty">{q ? t("ไม่พบผู้ใช้") : filter === "flagged" ? t("ไม่มีลูกค้าที่โดนธง") : t("ไม่พบผู้ใช้")}</div>
        ) : (
          <div className="adm-tbl-wrap">
            <table className="adm-tbl fit users">
              <thead>
                <tr>
                  <th scope="col">{t("ลูกค้า")}</th>
                  <th scope="col">{t("ออเดอร์")}</th>
                  <th scope="col">{t("ร้านแจ้ง")}</th>
                  <th scope="col">{t("สถานะ")}</th>
                </tr>
              </thead>
              <tbody>
                {data.users.map((u) => (
                  <tr key={u.id} className={`pick${open?.user.id === u.id ? " on" : ""}`} onClick={() => show(u.id)}>
                    <td>
                      <div className="user-tags">
                        <button
                          className="row-btn"
                          onClick={(e) => (e.stopPropagation(), show(u.id))}
                          aria-label={t("ดูรายละเอียด {0}", { 0: u.name || u.email })}
                        >
                          {u.name || t("ไม่มีชื่อ")}
                        </button>
                        <KindTag u={u} />
                      </div>
                      <div className="small muted">{u.email}</div>
                    </td>
                    <td>{u.orders}</td>
                    <td>{u.reports ? <span style={{ color: "var(--bad)" }}>{t("{0} ครั้ง", { 0: u.reports })}</span> : "–"}</td>
                    <td>
                      <StatusBadge u={u} need={data.need} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {detail || (
          <section className="adm-card">
            <span className="adm-text adm-muted">{t("เลือกลูกค้าในตารางเพื่อดูรายละเอียดและจัดการธง")}</span>
          </section>
        )}
      </div>
    </>
  );
}
