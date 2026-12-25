/** ประวัติการจ่ายรายเดือน: ออเดอร์ที่จ่ายแล้ว · ยอดรวม · คืนเงินแล้ว · แตะดูใบเสร็จ */
import { useEffect, useState } from "react";
import { api, baht, STATUS_TH } from "@/lib/api.ts";
import { Link } from "@/app/router.tsx";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { PageHead } from "@/features/customer/components/kit.tsx";
import { locale, t } from "@/lib/i18n.ts";
import { useNeedLogin } from "@/lib/need-login.ts";

type Row = {
  id: string;
  code: string;
  status: string;
  total: number;
  created_at: number;
  paid_at: number | null;
  shop_name: string;
  refund_status: string | null;
  refund_amount: number | null;
};
type Data = { month: string; months: string[]; orders: Row[]; paid: number; refunded: number; spent: number };

const monthName = (m: string, short = false) =>
  new Date(`${m}-01T00:00:00Z`).toLocaleDateString(locale(), { month: short ? "short" : "long", year: "numeric", timeZone: "UTC" });

function tag(o: Row): [string, string] {
  if (o.refund_status === "done") return [t("คืนเงินแล้ว"), "gray"];
  if (o.refund_status) return [t("กำลังคืนเงิน"), "warn"];
  if (o.status === "rejected" || o.status === "cancelled") return [t("ยกเลิก"), "gray"];
  const ok = ["completed", "ready", "delivered", "served"].includes(o.status);
  return [STATUS_TH[o.status] ?? o.status, ok ? "ok" : "warn"];
}

export default function PaymentsPage() {
  useNeedLogin("/account/payments");
  const [month, setMonth] = useState<string | null>(null);
  const [d, setD] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setD(null);
    api<Data>(`/orders/history${month ? `?month=${month}` : ""}`)
      .then(setD)
      .catch((e) => setError(e.message));
  }, [month]);

  const months = d ? (d.months.includes(d.month) ? d.months : [d.month, ...d.months]) : [];
  return (
    <div className="phone payments-page">
      <PageHead href="/account" title={t("ประวัติการจ่าย")} />
      <div className="phone-body" style={{ gap: 12 }}>
        <ErrorBox message={error} />
        {!d ? (
          <Loading />
        ) : (
          <>
            <section className="line-card stack" style={{ gap: 2 }}>
              <div className="row between">
                <span className="muted">{monthName(d.month)}</span>
                <strong style={{ fontSize: 22 }}>{baht(d.spent)}</strong>
              </div>
              <span className="small muted">
                {t("{0} ออเดอร์", { 0: d.orders.length })}
                {d.refunded ? ` · ${t("คืนเงินแล้ว {0}", { 0: baht(d.refunded) })}` : ""}
              </span>
            </section>
            {months.length > 1 && (
              <div className="row wrap" style={{ gap: 6 }} role="group" aria-label={t("เลือกเดือน")}>
                {months.map((m) => (
                  <button key={m} type="button" className={`chip${m === d.month ? " on" : ""}`} aria-pressed={m === d.month} onClick={() => setMonth(m)}>
                    {monthName(m, true)}
                  </button>
                ))}
              </div>
            )}
            {d.orders.length === 0 ? (
              <div className="empty">{t("ยังไม่มีการจ่ายเดือนนี้")}</div>
            ) : (
              <div className="line-card list-card">
                {d.orders.map((o) => {
                  const [label, tone] = tag(o);
                  return (
                    <Link key={o.id} href={o.paid_at ? `/o/${o.id}/receipt` : `/o/${o.id}`} className="list-row" style={{ color: "var(--ink)" }}>
                      <span className="stack" style={{ gap: 0, minWidth: 0 }}>
                        <span>{o.shop_name}</span>
                        <span className="small muted">
                          {new Date(o.created_at * 1000).toLocaleDateString(locale(), { day: "numeric", month: "short" })} · #{o.code}
                        </span>
                      </span>
                      <span className="stack" style={{ gap: 2, alignItems: "flex-end" }}>
                        <strong>{baht(o.total)}</strong>
                        <span className={`badge ${tone}`}>{label}</span>
                      </span>
                    </Link>
                  );
                })}
              </div>
            )}
            <p className="small muted" style={{ margin: 0 }}>
              {t("แตะรายการเพื่อดูใบเสร็จ · นับเฉพาะออเดอร์ที่จ่ายแล้ว")}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
