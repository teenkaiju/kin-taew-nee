/** ใบเสร็จทั้งหมด (บัญชี → ใบเสร็จ): ยอดของเดือน เลือกเดือน และรายการตามวันที่จ่าย · แตะเพื่อเปิดใบเสร็จ */
import { useCallback, useEffect, useState } from "react";
import { baht } from "@/lib/api.ts";
import { fetchRecent, last } from "@/lib/recent.ts";
import { Link } from "@/app/router.tsx";
import { LoadError, Loading } from "@/components/ui.tsx";
import { PageHead } from "@/features/customer/components/kit.tsx";
import { bkkDate, bkkDay, bkkMonth, bkkTime } from "@/features/customer/receipt/model.ts";
import { locale, t } from "@/lib/i18n.ts";
import { useNeedLogin } from "@/lib/need-login.ts";
import type { Receipt } from "@shared/receipt.ts";

type Row = {
  id: string;
  shop_name: string;
  pay_at: number;
  /** null = ร้านยังไม่ยืนยันเงิน ยังไม่มีใบเสร็จ */
  paid_total: number | null;
  receipt_state: Receipt["state"] | null;
  refund_amount: number | null;
};
type Data = { month: string; months: string[]; orders: Row[]; spent: number; partial?: boolean };

const thisMonth = () => bkkMonth(Date.now() / 1000);
const monthName = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString(locale(), { month: "short", year: "numeric", timeZone: "UTC" });
const pathOf = (month: string) => `/orders/history?month=${month}`;

function dayName(sec: number) {
  const now = Date.now() / 1000;
  if (bkkDay(sec) === bkkDay(now)) return t("วันนี้");
  if (bkkDay(sec) === bkkDay(now - 86400)) return t("เมื่อวาน");
  return bkkDate(sec);
}
function note(o: Row) {
  if (o.receipt_state === "refunding") return t("รอเงินคืน");
  if (o.receipt_state !== "refunded") return null;
  return (o.refund_amount ?? 0) < o.paid_total! ? t("คืนเงินแล้ว {0}", { 0: baht(o.refund_amount!) }) : t("คืนเงินแล้ว");
}

/** รายการใบเสร็จของเดือน · picked = ใบที่เปิดอยู่ในช่องขวา (จอกว้าง) · onRows = แจ้งใบแรกให้จอกว้างเปิดรอ */
export function ReceiptList({
  month,
  onMonth,
  picked,
  onRows,
}: {
  month: string;
  onMonth: (m: string) => void;
  picked?: string;
  onRows?: (ids: string[]) => void;
}) {
  const [d, setD] = useState<Data | null>(() => last<Data>(pathOf(month)));
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    let live = true;
    setError(null);
    setD(last<Data>(pathOf(month)));
    fetchRecent<Data>(pathOf(month)).then(
      (r) => live && setD(r),
      (e) => live && setError(e.message)
    );
    return () => void (live = false);
  }, [month]);
  useEffect(() => load(), [load]);

  const rows = d?.orders.filter((o) => o.receipt_state) ?? [];
  const ids = rows.map((o) => o.id).join();
  useEffect(() => {
    if (d) onRows?.(ids ? ids.split(",") : []);
  }, [!d, ids]);

  // ตัวเลือกเดือนต้องไม่หายระหว่างโหลดเดือนใหม่
  const [months, setMonths] = useState<string[]>(d?.months ?? []);
  useEffect(() => {
    if (d) setMonths(d.months);
  }, [d]);
  const options = [...new Set([thisMonth(), month, ...months])].sort().reverse();
  const days: { name: string; rows: Row[] }[] = [];
  for (const o of rows) {
    const name = dayName(o.pay_at);
    if (days.at(-1)?.name === name) days.at(-1)!.rows.push(o);
    else days.push({ name, rows: [o] });
  }
  return (
    <div className="rc-list">
      <div className="rc-month">
        <p aria-live="polite">
          <span>{month === thisMonth() ? t("จ่ายเดือนนี้") : t("จ่ายไป")}</span>
          <strong>{d ? baht(d.spent) : "–"}</strong>
        </p>
        <label>
          <span aria-hidden="true">{monthName(month)}</span>
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M6 9l6 6 6-6" />
          </svg>
          <select aria-label={t("เลือกเดือน")} value={month} onChange={(e) => onMonth(e.currentTarget.value)}>
            {options.map((m) => (
              <option key={m} value={m}>
                {monthName(m)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {error && !d ? (
        <LoadError message={error} onRetry={load} />
      ) : !d ? (
        <Loading />
      ) : !rows.length ? (
        <p className="rc-empty">{t("ยังไม่มีใบเสร็จเดือนนี้")}</p>
      ) : (
        days.map((g) => (
          <section key={g.name} aria-label={g.name}>
            <h2>{g.name}</h2>
            <ul>
              {g.rows.map((o) => (
                <li key={o.id}>
                  <Link href={`/o/${o.id}/receipt`} aria-current={o.id === picked ? "true" : undefined}>
                    <span>
                      <strong>{o.shop_name}</strong>
                      <small>{bkkTime(o.pay_at)}</small>
                    </span>
                    <span className="n">
                      <strong>{baht(o.paid_total!)}</strong>
                      {note(o) && <small>{note(o)}</small>}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
      {d?.partial && (
        <p className="rc-part" role="status">
          {t("ใบเสร็จเก่ายังโหลดไม่ครบ ยอดอาจน้อยกว่าจริง ลองเปิดใหม่อีกครั้ง")}
        </p>
      )}
    </div>
  );
}

export default function PaymentsPage() {
  useNeedLogin("/account/payments");
  // จำเดือนไว้กับหน้านี้ในประวัติ: เปิดใบเสร็จแล้วกดกลับ ยังอยู่เดือนเดิม
  const [month, setMonth] = useState(() => (history.state?.month as string) ?? thisMonth());
  const pick = (m: string) => {
    history.replaceState({ ...history.state, month: m }, "");
    setMonth(m);
  };
  return (
    <div className="phone rc-page">
      <PageHead href="/account" title={t("ใบเสร็จ")} />
      <div className="phone-body">
        <ReceiptList month={month} onMonth={pick} />
      </div>
    </div>
  );
}
