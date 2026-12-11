import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { locale, t, translated } from "@/lib/i18n.ts";

type Status = "active" | "abnormal" | "off" | "expired" | "used_up" | "scheduled" | "suspended";
type Code = {
  id: string;
  shop_name: string;
  code: string;
  description: string;
  used: number;
  total_limit: number | null;
  month_uses: number;
  ends_at: number | null;
  status: Status;
  abnormal_accounts: number | null;
  suspend_reason: string | null;
};
type Summary = { shops_with_codes: number; active_codes: number; month_uses: number; month_orders: number; month_orders_with_code: number };

const STATUS: Record<Status, string> = translated({
  active: "เปิดอยู่",
  abnormal: "ใช้ผิดปกติ",
  off: "ร้านปิดไว้",
  expired: "หมดอายุ",
  used_up: "ใช้ครบแล้ว",
  scheduled: "ยังไม่เริ่ม",
  suspended: "ถูกระงับ",
});
const TONE: Record<Status, string> = { active: "ok", abnormal: "bad", off: "", expired: "", used_up: "warn", scheduled: "", suspended: "bad" };
const FILTERS = [
  ["all", "ทั้งหมด"],
  ["active", "เปิดอยู่"],
  ["used_up", "ใช้ครบ"],
  ["expired", "หมดอายุ"],
  ["suspended", "ถูกระงับ"],
] as const;

/** การใช้โค้ดส่วนลด: แอดมินเห็นจำนวนครั้งที่ใช้ ไม่เห็นยอดขายหรือยอดเงินของร้าน */
export default function CodesPage() {
  const [data, setData] = useState<{ codes: Code[]; summary: Summary } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>("all");

  const load = useCallback(
    () =>
      api<{ codes: Code[]; summary: Summary }>("/admin/discount-codes")
        .then(setData)
        .catch((e) => setError(e.message)),
    []
  );
  useEffect(() => {
    load();
  }, [load]);

  async function suspend(c: Code) {
    const reason = prompt(t("เหตุผลที่ระงับโค้ด {0} (ร้านจะเห็นข้อความนี้)", { 0: c.code }), c.abnormal_accounts ? t("พบการใช้ผิดปกติจากบัญชีที่เพิ่งสมัคร") : "");
    if (reason === null) return;
    try {
      await api(`/admin/discount-codes/${c.id}/suspend`, { method: "POST", json: { reason } });
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }
  async function unsuspend(c: Code) {
    if (!confirm(t("ยกเลิกการระงับโค้ด {0}? ร้านจะเปิดโค้ดเองได้อีกครั้ง", { 0: c.code }))) return;
    try {
      await api(`/admin/discount-codes/${c.id}/unsuspend`, { method: "POST" });
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  if (!data) return error ? <ErrorBox message={error} /> : <Loading />;
  const { codes, summary } = data;
  const count = (f: string) =>
    f === "all" ? codes.length : codes.filter((c) => (f === "active" ? c.status === "active" || c.status === "abnormal" : c.status === f)).length;
  const shown = codes.filter((c) => filter === "all" || (filter === "active" ? c.status === "active" || c.status === "abnormal" : c.status === filter));
  const flagged = codes.filter((c) => c.status === "abnormal");
  const pct = summary.month_orders ? Math.round((summary.month_orders_with_code / summary.month_orders) * 100) : 0;

  return (
    <div className="stack" style={{ gap: 16 }}>
      <h1 style={{ fontSize: 26 }}>{t("การใช้โค้ดส่วนลด")}</h1>
      <div className="stat-row">
        <div className="stat">
          <div className="small muted">{t("ร้านที่มีโค้ดเปิดอยู่")}</div>
          <div className="v">{t("{n} ร้าน", { n: summary.shops_with_codes })}</div>
        </div>
        <div className="stat">
          <div className="small muted">{t("โค้ดที่เปิดอยู่")}</div>
          <div className="v">{summary.active_codes}</div>
        </div>
        <div className="stat">
          <div className="small muted">{t("ใช้เดือนนี้")}</div>
          <div className="v">{t("{n} ครั้ง", { n: summary.month_uses })}</div>
        </div>
        <div className="stat">
          <div className="small muted">{t("ออเดอร์ที่ใช้โค้ด")}</div>
          <div className="v">{pct}%</div>
          <div className="small muted">{t("ของออเดอร์ทั้งหมดเดือนนี้")}</div>
        </div>
      </div>
      {flagged.map((c) => (
        <div key={c.id} className="error" role="alert">
          {t("ระบบพบการใช้ผิดปกติ: {0} ของ {1} ถูกใช้จากบัญชีที่เพิ่งสมัคร {2} บัญชีใน 1 ชั่วโมง", { 0: c.code, 1: c.shop_name, 2: c.abnormal_accounts ?? 0 })}
        </div>
      ))}
      <ErrorBox message={error} />
      <div className="row wrap" style={{ gap: 6 }} role="tablist" aria-label={t("กรองตามสถานะ")}>
        {FILTERS.map(([f, label]) => (
          <button key={f} role="tab" aria-selected={filter === f} className={`chip${filter === f ? " on" : ""}`} onClick={() => setFilter(f)}>
            {t(label)} {count(f)}
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <div className="empty">{t("ไม่มีโค้ดในหมวดนี้")}</div>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table className="tbl" style={{ minWidth: 720 }}>
            <thead>
              <tr>
                <th>{t("ร้าน")}</th>
                <th>{t("โค้ด")}</th>
                <th>{t("ส่วนลด")}</th>
                <th>{t("ใช้ไปแล้ว")}</th>
                <th>{t("ถึงวันที่")}</th>
                <th>{t("สถานะ")}</th>
                <th>{t("จัดการ")}</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((c) => (
                <tr key={c.id}>
                  <td>{c.shop_name}</td>
                  <td style={{ fontWeight: 600 }}>{c.code}</td>
                  <td>{c.description}</td>
                  <td>{c.total_limit != null ? `${c.used} / ${c.total_limit}` : c.used}</td>
                  <td>{c.ends_at ? new Date(c.ends_at * 1000).toLocaleDateString(locale(), { day: "numeric", month: "short" }) : "–"}</td>
                  <td>
                    <span className={`badge ${TONE[c.status]}`} title={c.suspend_reason ?? undefined}>
                      {STATUS[c.status]}
                    </span>
                  </td>
                  <td>
                    {c.status === "suspended" ? (
                      <button className="btn sm" onClick={() => unsuspend(c)} title={c.suspend_reason ?? undefined}>
                        {t("ยกเลิกระงับ")}
                      </button>
                    ) : (
                      <button className={`btn sm${c.status === "abnormal" ? " danger" : ""}`} onClick={() => suspend(c)}>
                        {t("ระงับโค้ด")}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="small muted" style={{ margin: 0 }}>
        {t("แอปเจ้าของเว็บเห็นจำนวนครั้งที่ใช้ ไม่เห็นยอดขายหรือยอดเงินของร้าน การระงับโค้ดจะแจ้งร้านพร้อมเหตุผล และบันทึกในบันทึกการกระทำ")}
      </p>
    </div>
  );
}
