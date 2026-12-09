import { useEffect, useState } from "react";
import { api, baht, METHOD_TH } from "@/lib/api.ts";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { getLang, t, locale } from "@/lib/i18n.ts";

type Report = {
  today: string;
  month: string;
  days: { d: string; orders: number; revenue: number }[];
  months: { m: string; orders: number; revenue: number }[];
  top_items: { name: string; qty: number; revenue: number }[];
  methods: { method: string; orders: number }[];
  rejected_this_month: number;
};

/** รายงานยอดขาย: นับเฉพาะออเดอร์สำเร็จ เวลาไทย */
export default function ReportPage() {
  const [r, setR] = useState<Report | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<"day" | "month">("day");
  useEffect(() => {
    api<Report>("/shop/report")
      .then(setR)
      .catch((e) => setError(e.message));
  }, []);
  if (error) return <ErrorBox message={error} />;
  if (!r) return <Loading />;

  const loc = locale();
  // เติมวันที่ไม่มีออเดอร์ให้เป็น 0 (30 วันล่าสุด)
  const days: { label: string; orders: number; revenue: number }[] = [];
  const end = new Date(`${r.today}T00:00:00Z`);
  for (let i = 29; i >= 0; i--) {
    const d = new Date(end.getTime() - i * 86400000).toISOString().slice(0, 10);
    const hit = r.days.find((x) => x.d === d);
    days.push({ label: d, orders: hit?.orders ?? 0, revenue: hit?.revenue ?? 0 });
  }
  const months = r.months.map((m) => ({ label: m.m, orders: m.orders, revenue: m.revenue }));
  const series = view === "day" ? days : months;
  const max = Math.max(1, ...series.map((s) => s.revenue));
  const todayRow = days[days.length - 1];
  const monthRow = r.months.find((m) => m.m === r.month) ?? { orders: 0, revenue: 0 };
  const fmtLabel = (l: string) =>
    view === "day"
      ? new Date(`${l}T00:00:00Z`).toLocaleDateString(loc, { day: "numeric", month: "short", timeZone: "UTC" })
      : new Date(`${l}-01T00:00:00Z`).toLocaleDateString(loc, { month: "short", year: "2-digit", timeZone: "UTC" });

  return (
    <div className="stack" style={{ gap: 16, maxWidth: 900 }}>
      <h1 style={{ fontSize: 26 }}>{t("รายงานยอดขาย")}</h1>
      <div className="stat-row">
        <div className="stat">
          <div className="small muted">{t("วันนี้")}</div>
          <div className="v price">{baht(todayRow.revenue)}</div>
          <div className="small muted">{t("{n} ออเดอร์", { n: todayRow.orders })}</div>
        </div>
        <div className="stat">
          <div className="small muted">{t("เดือนนี้")}</div>
          <div className="v price">{baht(monthRow.revenue)}</div>
          <div className="small muted">{t("{n} ออเดอร์", { n: monthRow.orders })}</div>
        </div>
        <div className="stat">
          <div className="small muted">{t("เฉลี่ยต่อออเดอร์ (เดือนนี้)")}</div>
          <div className="v">{monthRow.orders ? baht(Math.round(monthRow.revenue / monthRow.orders)) : "–"}</div>
        </div>
        <div className="stat">
          <div className="small muted">{t("ยกเลิก/ปฏิเสธ (เดือนนี้)")}</div>
          <div className="v">{r.rejected_this_month}</div>
        </div>
      </div>

      <section className="card stack">
        <div className="row between wrap">
          <h2>{view === "day" ? t("ยอดขาย 30 วันล่าสุด") : t("ยอดขายรายเดือน")}</h2>
          <div className="lang-switch" role="group" aria-label={t("ช่วงเวลา")}>
            <button className={view === "day" ? "on" : ""} aria-pressed={view === "day"} onClick={() => setView("day")}>
              {t("รายวัน")}
            </button>
            <button className={view === "month" ? "on" : ""} aria-pressed={view === "month"} onClick={() => setView("month")}>
              {t("รายเดือน")}
            </button>
          </div>
        </div>
        {series.length === 0 ? (
          <div className="empty">{t("ยังไม่มีออเดอร์สำเร็จ")}</div>
        ) : (
          <>
            <div className="bars" role="img" aria-label={t("กราฟยอดขาย")}>
              {series.map((s) => (
                <div
                  key={s.label}
                  className={s.revenue ? "" : "zero"}
                  style={{ height: `${Math.max(2, (s.revenue / max) * 100)}%` }}
                  title={`${fmtLabel(s.label)} · ${baht(s.revenue)} · ${t("{n} ออเดอร์", { n: s.orders })}`}
                />
              ))}
            </div>
            <div className="bars-axis small muted">
              <span>{fmtLabel(series[0].label)}</span>
              <span>{fmtLabel(series[series.length - 1].label)}</span>
            </div>
            <div className="scroll-x">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>{view === "day" ? t("วันที่") : t("เดือน")}</th>
                    <th style={{ textAlign: "right" }}>{t("ออเดอร์")}</th>
                    <th style={{ textAlign: "right" }}>{t("ยอดขาย")}</th>
                  </tr>
                </thead>
                <tbody>
                  {[...series]
                    .reverse()
                    .filter((s) => s.orders > 0)
                    .map((s) => (
                      <tr key={s.label}>
                        <td>{fmtLabel(s.label)}</td>
                        <td style={{ textAlign: "right" }}>{s.orders}</td>
                        <td style={{ textAlign: "right" }}>{baht(s.revenue)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))" }}>
        <section className="card stack">
          <h2>{t("เมนูขายดีเดือนนี้")}</h2>
          {r.top_items.length === 0 && <span className="small muted">{t("ยังไม่มีข้อมูล")}</span>}
          {r.top_items.map((i, n) => (
            <div key={i.name} className="row between small">
              <span>
                {n + 1}. {i.name}
              </span>
              <span className="muted">
                {t("{n} จาน", { n: i.qty })} · {baht(i.revenue)}
              </span>
            </div>
          ))}
        </section>
        <section className="card stack">
          <h2>{t("วิธีรับอาหาร (เดือนนี้)")}</h2>
          {r.methods.length === 0 && <span className="small muted">{t("ยังไม่มีข้อมูล")}</span>}
          {r.methods.map((m) => (
            <div key={m.method} className="row between small">
              <span>{t(METHOD_TH[m.method] ?? m.method)}</span>
              <span className="muted">{t("{n} ออเดอร์", { n: m.orders })}</span>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
