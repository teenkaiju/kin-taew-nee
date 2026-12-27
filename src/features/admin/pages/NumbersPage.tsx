/** ตัวเลข: ร้าน ออเดอร์ ค่าบริการ Token คนใช้งาน และจำนวนร้านตามขั้นค่าบริการ (ไม่มียอดขายของร้าน) */
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api.ts";
import { Link } from "@/app/router.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { Loading } from "../components/Skeleton.tsx";
import { locale, t } from "@/lib/i18n.ts";
import { replay, useCountUp, usePrevious } from "@/lib/motion.tsx";
import { PageHead } from "../components/AdminLayout.tsx";
import { LaunchCard, type LaunchItem } from "../components/Overview.tsx";
import { CustomerStats, type CustomerStatsData } from "../components/CustomerStats.tsx";

export type Month = {
  month: string;
  orders_month: number;
  fee_estimate: number;
  ad_tokens_month: number;
  tiers: { tier: number; min: number; max: number | null; fee: number; shops: number }[];
  first_month: number;
  free_shops?: number;
};

export default function NumbersPage({ stats, month, launch }: { stats: Record<string, number> | null; month: Month | null; launch: LaunchItem[] | null }) {
  const [customers, setCustomers] = useState<CustomerStatsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<{ customers: CustomerStatsData }>("/admin/customers/stats")
      .then((r) => setCustomers(r.customers))
      .catch((e) => setError(e.message));
  }, []);
  const baht = (v: number) => v.toLocaleString(locale());
  const STATS: [string, number | undefined, string?][] = [
    [t("ร้านที่เปิดใช้งาน"), stats?.shops_active],
    [t("ออเดอร์เดือนนี้"), month?.orders_month],
    [t("รายได้ค่าบริการ (ประมาณ)"), month?.fee_estimate, "฿"],
    [t("Token ที่ใช้กับโฆษณา"), month?.ad_tokens_month],
  ];
  return (
    <>
      <PageHead title={t("ตัวเลข")} />
      <ErrorBox message={error} />
      {launch && <LaunchCard items={launch} />}
      <div className="adm-stats">
        {STATS.map(([label, v, unit]) => (
          <div key={label} className="adm-stat">
            <div className="v">
              {v != null ? <StatNum value={v} /> : "–"}
              {v != null && unit}
            </div>
            <div className="k">{label}</div>
          </div>
        ))}
      </div>
      {customers && <CustomerStats c={customers} />}
      <section className="adm-card tight" aria-labelledby="tiers-h">
        <h2 id="tiers-h">{t("ค่าบริการตามขั้น (เดือนนี้)")}</h2>
        <div style={{ overflowX: "auto" }}>
          <table className="adm-tbl plain">
            <thead>
              <tr>
                <th>{t("ออเดอร์ต่อเดือน")}</th>
                <th>{t("ค่าบริการ")}</th>
                <th className="r">{t("จำนวนร้าน")}</th>
              </tr>
            </thead>
            <tbody>
              {month?.free_shops ? (
                <tr>
                  <td>{t("ช่วงใช้ฟรี")}</td>
                  <td>{t("ฟรี")}</td>
                  <td className="r">{baht(month.free_shops)}</td>
                </tr>
              ) : null}
              {month?.first_month ? (
                <tr>
                  <td>{t("ร้านใหม่ (เดือนแรก)")}</td>
                  <td>100฿</td>
                  <td className="r">{baht(month.first_month)}</td>
                </tr>
              ) : null}
              {month?.tiers.map((x) => (
                <tr key={x.tier}>
                  <td>{x.max == null ? t("{0} ขึ้นไป", { 0: baht(x.min - 1) }) : `${baht(x.min)}–${baht(x.max)}`}</td>
                  <td>{baht(x.fee)}฿</td>
                  <td className="r">{baht(x.shops)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!month && <Loading />}
        </div>
        <span className="adm-help">
          {t("นับจากออเดอร์สำเร็จของเดือนนี้ ออกบิลวันที่ 1 ของเดือนถัดไป")} · <Link href="/admin/billing">{t("ดูบิลค่าบริการ")}</Link>
        </span>
      </section>
    </>
  );
}

/** ตัวเลขสรุป: นับขึ้นจาก 0 ใน 700ms ตอนเปิดหน้า · รีเฟรชแล้วค่าเปลี่ยน ไฮไลต์ 1.6s */
function StatNum({ value }: { value: number }) {
  const shown = useCountUp(value, 700, true);
  const ref = useRef<HTMLSpanElement>(null);
  const prev = usePrevious(value);
  useEffect(() => {
    if (prev != null && prev !== value) replay(ref.current?.closest(".adm-stat"), "flash");
  }, [value]);
  return <span ref={ref}>{(shown ?? value).toLocaleString(locale())}</span>;
}
