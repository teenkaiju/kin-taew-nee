/** สถิติการใช้งานของลูกค้า (หน้าภาพรวมแอดมิน): นับอย่างเดียว ไม่มีชื่อหรือยอดเงิน */
import { Link } from "@/app/router.tsx";
import { locale, t } from "@/lib/i18n.ts";

export type CustomerStatsData = {
  total: number;
  new_today: number;
  new_7d: number;
  new_month: number;
  active_today: number;
  active_7d: number;
  active_30d: number;
  flagged: number;
  suspended: number;
  promo_opt_in: number;
  buyers_month: number;
  repeat_month: number;
  orders_month: number;
  orders_per_buyer: number;
  days: { day: number; new_users: number; buyers: number; orders: number }[];
};

const n = (v: number) => v.toLocaleString(locale());

export function CustomerStats({ c }: { c: CustomerStatsData }) {
  const repeatPct = c.buyers_month ? Math.round((c.repeat_month / c.buyers_month) * 100) : 0;
  const tiles: [string, string, string][] = [
    [t("ลูกค้าทั้งหมด"), n(c.total), t("ใหม่เดือนนี้ {0} · 7 วัน {1}", { 0: n(c.new_month), 1: n(c.new_7d) })],
    [t("เข้าใช้วันนี้"), n(c.active_today), t("7 วัน {0} · 30 วัน {1}", { 0: n(c.active_7d), 1: n(c.active_30d) })],
    [t("ลูกค้าที่สั่งเดือนนี้"), n(c.buyers_month), t("รวม {0} ออเดอร์", { 0: n(c.orders_month) })],
    [t("สั่งซ้ำเดือนนี้"), `${repeatPct}%`, t("{0} คนสั่ง 2 ครั้งขึ้นไป", { 0: n(c.repeat_month) })],
    [t("ออเดอร์ต่อคน"), c.orders_per_buyer.toLocaleString(locale(), { maximumFractionDigits: 1 }), t("เฉลี่ยเดือนนี้")],
    [t("สมัครวันนี้"), n(c.new_today), ""],
  ];
  const max = Math.max(1, ...c.days.map((d) => Math.max(d.buyers, d.new_users)));
  const day = (s: number) => new Date(s * 1000).toLocaleDateString(locale(), { day: "numeric", month: "short", timeZone: "Asia/Bangkok" });

  return (
    <section className="adm-card" aria-labelledby="cust-h">
      <div className="row between wrap" style={{ gap: 8 }}>
        <h2 id="cust-h" style={{ margin: 0 }}>
          {t("การใช้งานของลูกค้า")}
        </h2>
        <Link href="/admin/users" className="small">
          {t("ดูรายชื่อผู้ใช้")}
        </Link>
      </div>
      <div className="adm-stats cust-stats">
        {tiles.map(([k, v, sub]) => (
          <div key={k} className="adm-stat">
            <div className="k">{k}</div>
            <div className="v">{v}</div>
            {sub && <div className="adm-help">{sub}</div>}
          </div>
        ))}
      </div>
      <h3 className="cust-chart-h">{t("14 วันล่าสุด")}</h3>
      <div className="cust-legend small" aria-hidden="true">
        <span>
          <i className="sw buy" /> {t("ลูกค้าที่สั่ง")}
        </span>
        <span>
          <i className="sw new" /> {t("สมัครใหม่")}
        </span>
      </div>
      <div className="cust-chart" role="img" aria-label={t("กราฟลูกค้าที่สั่งและสมัครใหม่รายวัน 14 วัน")}>
        {c.days.map((d) => (
          <div key={d.day} className="col" title={`${day(d.day)} · ${t("สั่ง {0} คน ({1} ออเดอร์) · สมัคร {2}", { 0: d.buyers, 1: d.orders, 2: d.new_users })}`}>
            <div className="bars">
              <span className="bar buy" style={{ height: `${(d.buyers / max) * 100}%` }} />
              <span className="bar new" style={{ height: `${(d.new_users / max) * 100}%` }} />
            </div>
            <span className="lbl">{new Date(d.day * 1000).toLocaleDateString(locale(), { day: "numeric", timeZone: "Asia/Bangkok" })}</span>
          </div>
        ))}
      </div>
      <table className="sr-only">
        <caption>{t("14 วันล่าสุด")}</caption>
        <thead>
          <tr>
            <th>{t("วันที่")}</th>
            <th>{t("ลูกค้าที่สั่ง")}</th>
            <th>{t("ออเดอร์")}</th>
            <th>{t("สมัครใหม่")}</th>
          </tr>
        </thead>
        <tbody>
          {c.days.map((d) => (
            <tr key={d.day}>
              <td>{day(d.day)}</td>
              <td>{d.buyers}</td>
              <td>{d.orders}</td>
              <td>{d.new_users}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <span className="adm-help">
        {t("โดนธง {0} · ถูกระงับ {1} · รับข่าวโปรโมชัน {2}", { 0: n(c.flagged), 1: n(c.suspended), 2: n(c.promo_opt_in) })} ·{" "}
        {t('"เข้าใช้" เริ่มนับตั้งแต่อัปเดตนี้ · ไม่นับบัญชีทดลองและบัญชีที่ลบแล้ว')}
      </span>
    </section>
  );
}
