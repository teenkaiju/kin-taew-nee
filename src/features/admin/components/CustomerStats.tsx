/** ยอดการเข้าใช้งานของลูกค้า (หน้าภาพรวมแอดมิน): นับคนที่เข้าใช้ ไม่มีชื่อหรือยอดเงิน */
import { locale, t } from "@/lib/i18n.ts";

export type CustomerStatsData = {
  active_today: number;
  active_yesterday: number;
  active_7d: number;
  active_30d: number;
  /** day = "YYYY-MM-DD" เวลาไทย */
  days: { day: string; active: number }[];
};

const n = (v: number) => v.toLocaleString(locale());
const date = (ymd: string, opts: Intl.DateTimeFormatOptions) => new Date(`${ymd}T00:00:00Z`).toLocaleDateString(locale(), { ...opts, timeZone: "UTC" });

export function CustomerStats({ c }: { c: CustomerStatsData }) {
  const tiles: [string, number, string][] = [
    [t("เข้าใช้วันนี้"), c.active_today, t("เมื่อวาน {0} คน", { 0: n(c.active_yesterday) })],
    [t("เข้าใช้ 7 วัน"), c.active_7d, t("ไม่ซ้ำคน")],
    [t("เข้าใช้ 30 วัน"), c.active_30d, t("ไม่ซ้ำคน")],
  ];
  const max = Math.max(1, ...c.days.map((d) => d.active));

  return (
    <section className="adm-card" aria-labelledby="cust-h">
      <h2 id="cust-h" style={{ margin: 0 }}>
        {t("ยอดการเข้าใช้งานของลูกค้า")}
      </h2>
      <div className="adm-stats cust-stats">
        {tiles.map(([k, v, sub]) => (
          <div key={k} className="adm-stat">
            <div className="k">{k}</div>
            <div className="v">
              {n(v)} <span className="cust-unit">{t("คน")}</span>
            </div>
            <div className="adm-help">{sub}</div>
          </div>
        ))}
      </div>
      <h3 className="cust-chart-h">{t("คนที่เข้าใช้ต่อวัน · 14 วันล่าสุด")}</h3>
      <div className="cust-chart" role="img" aria-label={t("กราฟจำนวนคนที่เข้าใช้ต่อวัน 14 วันล่าสุด")}>
        {c.days.map((d, i) => (
          <div
            key={d.day}
            className={`col${i === c.days.length - 1 ? " today" : ""}`}
            title={`${date(d.day, { day: "numeric", month: "short" })} · ${t("{0} คน", { 0: d.active })}`}
          >
            <span className="num">{d.active || ""}</span>
            <div className="bars">
              <span className="bar" style={{ height: `${(d.active / max) * 100}%` }} />
            </div>
            <span className="lbl">{date(d.day, { day: "numeric" })}</span>
          </div>
        ))}
      </div>
      <table className="sr-only">
        <caption>{t("คนที่เข้าใช้ต่อวัน · 14 วันล่าสุด")}</caption>
        <thead>
          <tr>
            <th>{t("วันที่")}</th>
            <th>{t("คนที่เข้าใช้")}</th>
          </tr>
        </thead>
        <tbody>
          {c.days.map((d) => (
            <tr key={d.day}>
              <td>{date(d.day, { day: "numeric", month: "short" })}</td>
              <td>{d.active}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <span className="adm-help">
        {t("นับคนที่เปิดเว็บหรือแอปขณะล็อกอิน วันละครั้งต่อคน · เริ่มนับตั้งแต่อัปเดตนี้ · ไม่นับบัญชีทดลอง บัญชีที่ลบแล้ว และแอดมิน · แท่งสีเข้ม = วันนี้ (ยังนับไม่จบวัน)")}
      </span>
    </section>
  );
}
