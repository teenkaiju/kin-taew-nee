import { useEffect, useState } from "react";
import { api, baht, METHOD_TH } from "@/lib/api.ts";
import { fetchRecent, last } from "@/lib/recent.ts";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { getLang, t, locale } from "@/lib/i18n.ts";
import { useWide } from "@/lib/use-wide.ts";

type Report = {
  today: string;
  month: string;
  days: { d: string; orders: number; revenue: number }[];
  months: { m: string; orders: number; revenue: number }[];
  top_items: { name: string; qty: number; revenue: number }[];
  methods: { method: string; orders: number }[];
  rejected_this_month: number;
  /** วันนี้ (เวลาไทย): เฉพาะชั่วโมงที่มีออเดอร์สำเร็จ */
  hours_today?: Hour[];
  top_today?: { name: string; qty: number; revenue: number }[];
  rejected_today?: number;
};
type Hour = { h: number; orders: number; revenue: number };

/** เติมชั่วโมงที่ไม่มีออเดอร์ระหว่างชั่วโมงแรกกับชั่วโมงล่าสุดเป็น 0 (ไม่ใช่เลขสมมติ: ไม่มีออเดอร์จริง) */
function fillHours(hours: Hour[] = []): Hour[] {
  if (!hours.length) return [];
  const from = hours[0].h;
  return Array.from({ length: hours[hours.length - 1].h - from + 1 }, (_, i) => hours.find((x) => x.h === from + i) ?? { h: from + i, orders: 0, revenue: 0 });
}

/** รายงานยอดขาย: นับเฉพาะออเดอร์สำเร็จ เวลาไทย */
export default function ReportPage() {
  const [r, setR] = useState<Report | null>(() => last("/shop/report"));
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<"day" | "month">("day");
  const [period, setPeriod] = useState<"today" | "week" | "month">("today");
  const narrow = !useWide();
  useEffect(() => {
    fetchRecent<Report>("/shop/report")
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

  const topList = (title: string, items: Report["top_items"]) => (
    <section className="card stack">
      <h2>{title}</h2>
      {items.length === 0 && <span className="small muted">{t("ยังไม่มีข้อมูล")}</span>}
      {items.map((i, n) => (
        <div key={i.name} className="row between shop-line">
          <span>
            {n + 1}. {i.name}
          </span>
          <span className="muted">
            {t("{n} จาน", { n: i.qty })} · {baht(i.revenue)}
          </span>
        </div>
      ))}
    </section>
  );
  const onlyToday = narrow && period === "today";
  const hours = fillHours(r.hours_today);
  const hmax = Math.max(1, ...hours.map((x) => x.revenue));
  const hourly = hours.length ? (
    <div className="shop-week hours" role="img" aria-label={t("กราฟยอดขายวันนี้รายชั่วโมง")}>
      {hours.map((x) => (
        <div key={x.h} title={`${x.h}:00 · ${baht(x.revenue)} · ${t("{n} ออเดอร์", { n: x.orders })}`}>
          {x.revenue === hmax && <span className="top">{baht(x.revenue)}</span>}
          <span className={`bar${x.revenue === hmax ? " now" : ""}`} style={{ height: `${Math.max(2, (x.revenue / hmax) * 80)}%` }} />
          <span className="d">{x.h}:00</span>
        </div>
      ))}
    </div>
  ) : (
    <span className="small muted">{t("วันนี้ยังไม่มีออเดอร์สำเร็จ")}</span>
  );

  const lists = (
    <div className="grid shop-report-lists">
      {(onlyToday || !narrow) && topList(t("เมนูขายดีวันนี้"), r.top_today ?? [])}
      {!onlyToday && topList(t("เมนูขายดีเดือนนี้"), r.top_items)}
      <section className="card stack">
        <h2>{t("วิธีรับอาหาร (เดือนนี้)")}</h2>
        {r.methods.length === 0 && <span className="small muted">{t("ยังไม่มีข้อมูล")}</span>}
        {r.methods.map((m) => (
          <div key={m.method} className="row between shop-line">
            <span>{t(METHOD_TH[m.method] ?? m.method)}</span>
            <span className="muted">{t("{n} ออเดอร์", { n: m.orders })}</span>
          </div>
        ))}
      </section>
    </div>
  );

  if (narrow) {
    const week = days.slice(-7);
    const pick = period === "today" ? [todayRow] : period === "week" ? week : null;
    const sum = pick ? pick.reduce((a, x) => ({ orders: a.orders + x.orders, revenue: a.revenue + x.revenue }), { orders: 0, revenue: 0 }) : monthRow;
    const wmax = Math.max(1, ...week.map((x) => x.revenue));
    return (
      <div className="stack shop-report" style={{ gap: 12 }}>
        <h1 style={{ fontSize: 22 }}>{t("รายงานยอดขาย")}</h1>
        <div className="chips" role="group" aria-label={t("ช่วงเวลา")}>
          {(
            [
              ["today", "วันนี้"],
              ["week", "7 วัน"],
              ["month", "เดือนนี้"],
            ] as const
          ).map(([k, l]) => (
            <button key={k} className={`chip${period === k ? " on" : ""}`} aria-pressed={period === k} onClick={() => setPeriod(k)}>
              {t(l)}
            </button>
          ))}
        </div>
        <div className="shop-mstats">
          <div className="tint">
            <div className="lbl">{t("ยอดขาย")}</div>
            <div className="v">{baht(sum.revenue)}</div>
          </div>
          <div>
            <div className="lbl">{t("ออเดอร์")}</div>
            <div className="v">{sum.orders}</div>
          </div>
          <div>
            <div className="lbl">{t("เฉลี่ยต่อออเดอร์")}</div>
            <div className="v">{sum.orders ? baht(Math.round(sum.revenue / sum.orders)) : "–"}</div>
          </div>
          <div>
            <div className="lbl">{onlyToday ? t("ยกเลิก/ปฏิเสธ (วันนี้)") : t("ยกเลิก/ปฏิเสธ (เดือนนี้)")}</div>
            <div className="v">{onlyToday ? (r.rejected_today ?? 0) : r.rejected_this_month}</div>
          </div>
        </div>
        {onlyToday && (
          <>
            <h2 className="shop-h2">{t("ยอดวันนี้รายชั่วโมง")}</h2>
            {hourly}
          </>
        )}
        <h2 className="shop-h2">{t("ยอดรายวัน 7 วันล่าสุด")}</h2>
        <div className="shop-week" role="img" aria-label={t("กราฟยอดขายรายวัน 7 วันล่าสุด")}>
          {week.map((x, i) => (
            <div key={x.label} title={`${baht(x.revenue)} · ${t("{n} ออเดอร์", { n: x.orders })}`}>
              <span className={`bar${i === week.length - 1 ? " now" : ""}`} style={{ height: `${Math.max(2, (x.revenue / wmax) * 100)}%` }} />
              <span className="d">{new Date(`${x.label}T00:00:00Z`).toLocaleDateString(loc, { weekday: "short", timeZone: "UTC" })}</span>
            </div>
          ))}
        </div>
        <span className="small muted">{t("นับเฉพาะออเดอร์สำเร็จ · เวลาไทย")}</span>
        {lists}
      </div>
    );
  }

  return (
    <div className="stack shop-report" style={{ gap: 16 }}>
      <div className="row between wrap shop-head">
        <h1 style={{ fontSize: 26 }}>{t("รายงานยอดขาย")}</h1>
        <span className="small muted">{t("นับเฉพาะออเดอร์สำเร็จ · เวลาไทย")}</span>
      </div>
      <div className="stat-row shop-rstats">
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
        <h2>{t("ยอดวันนี้รายชั่วโมง")}</h2>
        {hourly}
      </section>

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

      {lists}
    </div>
  );
}
