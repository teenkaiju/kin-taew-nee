/** สรุปการกินของฉัน (ดีไซน์ iOS AcctSummary): เลือกเดือน · ออเดอร์/ใช้ไป/เฉลี่ยต่อมื้อ · ใช้ไปรายสัปดาห์ · ร้านและเมนูที่สั่งบ่อย · ช่วงเวลาที่มักสั่ง */
import { useEffect, useState } from "react";
import { api, baht } from "@/lib/api.ts";
import { Link, navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { EmptyState, SkeletonList } from "@/lib/motion.tsx";
import { TabBar } from "@/features/customer/components/TabBar.tsx";
import { locale, t } from "@/lib/i18n.ts";
import { initialOf } from "@/lib/initial.ts";

type Summary = {
  month: string;
  orders: number;
  spent: number;
  avg: number;
  prev_spent: number;
  weekly: number[];
  top_shops: { id: string; name: string; orders: number; spent: number }[];
  top_menu: { name: string; qty: number } | null;
  usual_hour: number | null;
};

const PATH = "/account/summary";

/** เดือนปัจจุบันตามเวลาไทย "YYYY-MM" */
function bkkMonthNow() {
  const d = new Date(Date.now() + 7 * 3600_000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** "2026-12" + n เดือน */
function shiftMonth(m: string, n: number) {
  const [y, mo] = m.split("-").map(Number);
  const d = new Date(Date.UTC(y, mo - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

const monthName = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString(locale(), { month: "long", year: "numeric", timeZone: "UTC" });

function daysIn(m: string) {
  const [y, mo] = m.split("-").map(Number);
  return new Date(Date.UTC(y, mo, 0)).getUTCDate();
}

/** API ส่งรายสัปดาห์นับจากวันที่ 1 ทีละ 7 วัน (เดือนยาวมี 5 ช่อง) → รวมเป็น 4 ช่อง 1–7, 8–14, 15–21, 22–สิ้นเดือน */
function weekBuckets(s: Summary) {
  const w = s.weekly;
  return [
    { label: "1–7", value: w[0] ?? 0 },
    { label: "8–14", value: w[1] ?? 0 },
    { label: "15–21", value: w[2] ?? 0 },
    { label: `22–${daysIn(s.month)}`, value: w.slice(3).reduce((a, b) => a + b, 0) },
  ];
}

const hh = (h: number) => `${String(h % 24).padStart(2, "0")}:00`;

function compareText(s: Summary) {
  if (!s.prev_spent || !s.spent) return null;
  const diff = s.spent - s.prev_spent;
  if (diff === 0) return t("ใช้เท่ากับเดือนก่อน");
  return diff > 0 ? t("ใช้มากกว่าเดือนก่อน {0}", { 0: baht(diff) }) : t("ใช้น้อยกว่าเดือนก่อน {0}", { 0: baht(-diff) });
}

const Chevron = ({ d }: { d: string }) => (
  <svg
    width="22"
    height="22"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={d} />
  </svg>
);

export default function AccountSummaryPage() {
  const { me } = useSession();
  const current = bkkMonthNow();
  const [month, setMonth] = useState(current);
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (me && !me.user) navigate(`/login?next=${encodeURIComponent(PATH)}`, true);
  }, [me]);

  useEffect(() => {
    if (!me?.user) return;
    let live = true;
    setError(null);
    api<Summary>(`/account/summary?month=${month}`)
      .then((r) => live && setData(r))
      .catch((e) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [me, month]);

  // เปลี่ยนเดือนแล้วยังโหลดไม่เสร็จ: แสดงของเดือนเดิมจาง ๆ ไว้ก่อน
  const loading = !data || data.month !== month;
  const weeks = data ? weekBuckets(data) : [];
  const max = Math.max(0, ...weeks.map((w) => w.value));
  const cmp = data ? compareText(data) : null;

  return (
    <div className="phone acb-page">
      <header className="acb-head">
        <Link href="/account" className="acb-back">
          <Chevron d="m15 5-7 7 7 7" />
          <span>{t("บัญชี")}</span>
        </Link>
        <h1>{t("สรุปการกินของฉัน")}</h1>
      </header>

      <main className="phone-body acb-body">
        <div className="acb-month">
          <button type="button" className="acb-icon-btn" aria-label={t("เดือนก่อน")} onClick={() => setMonth(shiftMonth(month, -1))}>
            <Chevron d="m15 5-7 7 7 7" />
          </button>
          <h2 aria-live="polite">{monthName(month)}</h2>
          <button type="button" className="acb-icon-btn" aria-label={t("เดือนถัดไป")} disabled={month >= current} onClick={() => setMonth(shiftMonth(month, 1))}>
            <Chevron d="m9 5 7 7-7 7" />
          </button>
        </div>

        <ErrorBox message={error} />
        {!data && !error && <SkeletonList rows={3} label={t("กำลังโหลด…")} />}

        {data && (
          <div className={`stack${loading ? " acb-busy" : ""}`} style={{ gap: 10 }} aria-busy={loading}>
            <dl className="acb-stats">
              <div className="acb-stat">
                <dt>{t("ออเดอร์")}</dt>
                <dd>{data.orders.toLocaleString(locale())}</dd>
              </div>
              <div className="acb-stat">
                <dt>{t("ใช้ไป")}</dt>
                <dd>{baht(data.spent)}</dd>
              </div>
              <div className="acb-stat">
                <dt>{t("เฉลี่ยต่อมื้อ")}</dt>
                <dd>{baht(data.avg)}</dd>
              </div>
            </dl>
            {cmp && <p className="acb-compare">{cmp}</p>}

            {data.orders === 0 ? (
              <EmptyState icon={CHART_ICON} title={t("เดือนนี้ยังไม่มีออเดอร์")} sub={t("นับเฉพาะออเดอร์ที่ร้านยืนยันเงินแล้ว ไม่รวมที่ยกเลิก")}>
                {data.month === current && (
                  <Link href="/" className="btn primary sm">
                    {t("เลือกร้าน")}
                  </Link>
                )}
              </EmptyState>
            ) : (
              <>
                <section className="acb-card pad" aria-labelledby="acb-weeks-h">
                  <h2 id="acb-weeks-h">{t("ใช้ไปรายสัปดาห์")}</h2>
                  <ol className="acb-weeks">
                    {weeks.map((w) => (
                      <li key={w.label} className={max > 0 && w.value === max ? "top" : undefined}>
                        <span className="sr-only">{t("วันที่ {0} ใช้ไป {1}", { 0: w.label, 1: baht(w.value) })}</span>
                        <span className="val" aria-hidden="true">
                          {baht(w.value)}
                        </span>
                        <span className="bar" aria-hidden="true" style={{ height: `${max ? Math.max(4, Math.round((w.value / max) * 72)) : 4}px` }} />
                        <span aria-hidden="true">{w.label}</span>
                      </li>
                    ))}
                  </ol>
                </section>

                {data.top_shops.length > 0 && (
                  <>
                    <h2 className="acb-label" id="acb-shops-h">
                      {t("ร้านที่สั่งบ่อย")}
                    </h2>
                    <ol className="acb-card acb-list" aria-labelledby="acb-shops-h">
                      {data.top_shops.map((s, i) => (
                        <li key={s.id}>
                          <Link href={`/s/${s.id}`} className={`acb-rank${i === 0 ? " first" : ""}`}>
                            <span className="no" aria-hidden="true">
                              {i + 1}
                            </span>
                            <span className="acb-avatar" aria-hidden="true">
                              {initialOf(s.name)}
                            </span>
                            <span className="name">{s.name}</span>
                            <span className="count">{t("{0} ครั้ง", { 0: s.orders })}</span>
                          </Link>
                        </li>
                      ))}
                    </ol>
                  </>
                )}

                {(data.top_menu || data.usual_hour != null) && (
                  <dl className="acb-card acb-facts">
                    {data.top_menu && (
                      <div>
                        <dt>{t("เมนูที่สั่งบ่อย")}</dt>
                        <dd>
                          {data.top_menu.name} ×{data.top_menu.qty}
                        </dd>
                      </div>
                    )}
                    {data.usual_hour != null && (
                      <div>
                        <dt>{t("มักสั่งช่วง")}</dt>
                        <dd>
                          {hh(data.usual_hour)}–{hh(data.usual_hour + 1)}
                        </dd>
                      </div>
                    )}
                  </dl>
                )}
              </>
            )}

            <p className="acb-foot">{t("สรุปนี้เห็นแค่คุณ ร้านไม่เห็น")}</p>
          </div>
        )}
      </main>
      <TabBar active="account" />
    </div>
  );
}

const CHART_ICON = (
  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
    <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
  </svg>
);
