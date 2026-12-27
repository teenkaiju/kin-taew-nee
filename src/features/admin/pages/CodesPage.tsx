import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { ErrorBox } from "@/components/ui.tsx";
import { Loading } from "../components/Skeleton.tsx";
import { locale, t, translated } from "@/lib/i18n.ts";
import { Note, PageHead } from "../components/AdminLayout.tsx";
import { ask } from "../components/Ask.tsx";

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
const TONE: Record<Status, string> = { active: "ok", abnormal: "warn", off: "", expired: "", used_up: "", scheduled: "info", suspended: "bad" };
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
  const [reason, setReason] = useState<string | null>(null);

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
    const r = await ask({
      title: t("ระงับโค้ด {0}?", { 0: c.code }),
      body: t("ลูกค้าใช้โค้ดนี้ไม่ได้ทันที ร้านเปิดเองไม่ได้จนกว่าคุณยกเลิกการระงับ"),
      reason: { label: t("เหตุผล (ร้านจะเห็นข้อความนี้)"), value: c.abnormal_accounts ? t("พบการใช้ผิดปกติจากบัญชีที่เพิ่งสมัคร") : "" },
      ok: t("ระงับโค้ด"),
      danger: true,
    });
    if (!r) return;
    const reason = r.reason;
    try {
      await api(`/admin/discount-codes/${c.id}/suspend`, { method: "POST", json: { reason } });
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }
  async function unsuspend(c: Code) {
    if (!(await ask({ title: t("ยกเลิกการระงับโค้ด {0}?", { 0: c.code }), body: t("ร้านจะเปิดโค้ดเองได้อีกครั้ง"), ok: t("ยกเลิกการระงับ") }))) return;
    try {
      await api(`/admin/discount-codes/${c.id}/unsuspend`, { method: "POST" });
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  if (!data)
    return error ? (
      <>
        <PageHead title={t("การใช้โค้ดส่วนลด")} />
        <ErrorBox message={error} />
      </>
    ) : (
      <Loading />
    );
  const { codes, summary } = data;
  const count = (f: string) =>
    f === "all" ? codes.length : codes.filter((c) => (f === "active" ? c.status === "active" || c.status === "abnormal" : c.status === f)).length;
  const shown = codes.filter((c) => filter === "all" || (filter === "active" ? c.status === "active" || c.status === "abnormal" : c.status === filter));
  const flagged = codes.filter((c) => c.status === "abnormal");
  const pct = summary.month_orders ? Math.round((summary.month_orders_with_code / summary.month_orders) * 100) : 0;

  const monthLabel = new Date().toLocaleDateString(locale(), { month: "short", year: "numeric" });
  return (
    <>
      <PageHead title={t("การใช้โค้ดส่วนลด")}>
        <span className="adm-aside">{t("เดือน {0}", { 0: monthLabel })}</span>
      </PageHead>
      <div className="adm-stats">
        <div className="adm-stat">
          <span className="k">{t("ร้านที่มีโค้ดเปิดอยู่")}</span>
          <strong className="v sm">{t("{n} ร้าน", { n: summary.shops_with_codes })}</strong>
        </div>
        <div className="adm-stat">
          <span className="k">{t("โค้ดที่เปิดอยู่")}</span>
          <strong className="v sm">{summary.active_codes}</strong>
        </div>
        <div className="adm-stat">
          <span className="k">{t("ใช้เดือนนี้")}</span>
          <strong className="v sm">{t("{n} ครั้ง", { n: summary.month_uses })}</strong>
        </div>
        <div className="adm-stat">
          <span className="k">{t("ออเดอร์ที่ใช้โค้ด")}</span>
          <strong className="v sm">{pct}%</strong>
          <span className="s">{t("ของออเดอร์ทั้งหมดเดือนนี้")}</span>
        </div>
      </div>
      {flagged.length > 0 && (
        <Note tone="warn" icon="warn">
          {t("ระบบพบการใช้ผิดปกติ {0} โค้ด:", { 0: flagged.length })}{" "}
          {flagged.map((c) => t("{0} ของ {1} ถูกใช้จากบัญชีที่เพิ่งสมัคร {2} บัญชีใน 1 ชั่วโมง", { 0: c.code, 1: c.shop_name, 2: c.abnormal_accounts ?? 0 })).join(" · ")}
        </Note>
      )}
      <ErrorBox message={error} />
      <div className="adm-pills sm" role="group" aria-label={t("กรองสถานะ")}>
        {FILTERS.map(([f, label]) => (
          <button key={f} aria-pressed={filter === f} className={filter === f ? "on" : ""} onClick={() => setFilter(f)}>
            {t(label)} {count(f)}
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <div className="empty">{t("ไม่มีโค้ดในหมวดนี้")}</div>
      ) : (
        <div className="adm-tbl-wrap">
          <table className="adm-tbl" style={{ minWidth: 720 }}>
            <thead>
              <tr>
                <th scope="col">{t("ร้าน")}</th>
                <th scope="col">{t("โค้ด")}</th>
                <th scope="col">{t("ส่วนลด")}</th>
                <th scope="col">{t("ใช้ไปแล้ว")}</th>
                <th scope="col">{t("ถึงวันที่")}</th>
                <th scope="col">{t("สถานะ")}</th>
                <th scope="col">
                  <span className="sr-only">{t("จัดการ")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((c) => (
                <tr key={c.id}>
                  <td>{c.shop_name}</td>
                  <td>
                    <strong>{c.code}</strong>
                  </td>
                  <td>{c.description}</td>
                  <td className="nw">{c.total_limit != null ? `${c.used} / ${c.total_limit}` : c.used}</td>
                  <td className="nw">{c.ends_at ? new Date(c.ends_at * 1000).toLocaleDateString(locale(), { day: "numeric", month: "short" }) : "–"}</td>
                  <td>
                    <span className={`adm-tag ${TONE[c.status]}`}>{STATUS[c.status]}</span>
                    {c.status === "suspended" && reason === c.id && c.suspend_reason && (
                      <div className="small muted" style={{ marginTop: 4 }}>
                        {c.suspend_reason}
                      </div>
                    )}
                  </td>
                  <td className="nw">
                    {c.status === "suspended" ? (
                      <span className="adm-actions" style={{ gap: 6 }}>
                        {c.suspend_reason && (
                          <button className="btn sm" aria-expanded={reason === c.id} onClick={() => setReason(reason === c.id ? null : c.id)}>
                            {t("ดูเหตุผล")}
                          </button>
                        )}
                        <button className="btn sm" onClick={() => unsuspend(c)}>
                          {t("ยกเลิกระงับ")}
                        </button>
                      </span>
                    ) : (
                      <button className="btn sm danger" onClick={() => suspend(c)}>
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
      <Note tone="grey" icon="lock">
        {t("แอปเจ้าของเว็บเห็นจำนวนครั้งที่ใช้ ไม่เห็นยอดขายหรือยอดเงินของร้าน การระงับโค้ดจะแจ้งร้านพร้อมเหตุผล และบันทึกในบันทึกการกระทำ")}
      </Note>
    </>
  );
}
