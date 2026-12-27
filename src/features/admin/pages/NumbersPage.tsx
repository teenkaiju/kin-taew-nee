/** ผู้ใช้และร้าน (แคนวาส AD-Stats): คนออนไลน์ คนเข้าใช้ ลูกค้าใหม่ ร้านตามสถานะ และลูกค้าหายไปตรงไหน · ไม่มียอดขายของร้าน */
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { Link } from "@/app/router.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { Loading } from "../components/Skeleton.tsx";
import { locale, t } from "@/lib/i18n.ts";
import { usePolling } from "@/lib/polling.ts";
import { PageHead } from "../components/AdminLayout.tsx";
import { Bars, Meters, Num, Seg, VIA } from "../components/Charts.tsx";
import { LaunchCard, type LaunchItem } from "../components/Overview.tsx";

export type Month = {
  month: string;
  orders_month: number;
  fee_estimate: number;
  ad_tokens_month: number;
  tiers: { tier: number; min: number; max: number | null; fee: number; shops: number }[];
  first_month: number;
  free_shops?: number;
};
export type Pulse = {
  online: { total: number; customers: number; shops: number; riders: number; hour: number; hours: { hour: number; n: number }[] };
  shops: { total: number; open: number; closed: number; held: number; pending: number; quiet: { id: string; name: string }[] };
  funnel: { open: number; view_shop: number; add_cart: number; paid: number };
  orders_today: number;
};
type Key = "active" | "fresh" | "orders";
type Activity = {
  days: number;
  sum: Record<"active" | "fresh" | "buyers" | "orders" | `${"active" | "fresh" | "buyers" | "orders"}_before`, number>;
  series: ({ day: string } & Record<Key, number>)[];
  via: Record<string, number>;
  repeat: number | null;
};
const n = (v: number) => v.toLocaleString(locale());
const hh = (h: number) => `${String(h).padStart(2, "0")}:00`;
const RANGE = [
  [1, "วันนี้"],
  [7, "7 วัน"],
  [30, "30 วัน"],
] as const;
const SERIES = [
  ["active", "คนเข้าใช้"],
  ["fresh", "ลูกค้าใหม่"],
  ["orders", "ออเดอร์"],
] as const;

export default function NumbersPage({ pulse, month, launch }: { pulse: Pulse | null; month: Month | null; launch: LaunchItem[] | null }) {
  const [days, setDays] = useState<number>(7);
  const [key, setKey] = useState<Key>("active");
  const [a, setA] = useState<Activity | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(
    () =>
      api<Activity>(`/admin/activity?days=${days}`)
        .then((r) => (setA(r), setError(null)))
        .catch((e) => setError(e.message)),
    [days]
  );
  useEffect(() => {
    load();
  }, [load]);
  usePolling(load, 60_000);
  const before = (v?: number) => (v == null ? "" : days === 1 ? t("เมื่อวาน {0}", { 0: n(v) }) : t("{0} วันก่อนหน้า {1}", { 0: days, 1: n(v) }));
  const tile = (k: "active" | "fresh" | "buyers" | "orders", label: string) => (
    <Num v={a?.sum[k]} label={label} sub={before(a?.sum[`${k}_before`])} good={!!a && a.sum[k] >= a.sum[`${k}_before`]} />
  );
  const dayName = (ymd: string, o: Intl.DateTimeFormatOptions) => new Date(`${ymd}T00:00:00Z`).toLocaleDateString(locale(), { ...o, timeZone: "UTC" });
  return (
    <>
      <PageHead title={t("ผู้ใช้และร้าน")} />
      <ErrorBox message={error} />
      {pulse && <Online o={pulse.online} />}
      <section className="adm-section" style={{ gap: 18 }} aria-labelledby="users-h">
        <div className="adm-card-head">
          <h2 id="users-h">{t("ผู้ใช้")}</h2>
          <Seg label={t("ช่วงเวลา")} value={days} options={RANGE} onChange={setDays} />
        </div>
        <div className="adm-stats">
          {tile("active", t("คนเข้าใช้"))}
          {tile("fresh", t("ลูกค้าใหม่"))}
          {tile("buyers", t("คนที่สั่ง"))}
          {tile("orders", t("ออเดอร์"))}
        </div>
        {!a ? (
          !error && <Loading kind="chart" />
        ) : days > 1 ? (
          <div className="adm-sheet">
            <div className="adm-card-head">
              <h3 className="adm-h3">{t(SERIES.find(([k]) => k === key)![1])}</h3>
              <Seg label={t("ดูอะไร")} value={key} options={SERIES} onChange={setKey} />
            </div>
            <Bars
              name={t(SERIES.find(([k]) => k === key)![1])}
              unit={key === "orders" ? t("ออเดอร์") : t("คน")}
              data={a.series.map((d) => ({
                label: dayName(d.day, days === 7 ? { weekday: "short" } : { day: "numeric", month: "short" }),
                title: dayName(d.day, { weekday: "long", day: "numeric", month: "short" }),
                value: d[key],
              }))}
            />
          </div>
        ) : null}
      </section>
      <div className="adm-three">
        {pulse && <ShopMix s={pulse.shops} />}
        <section className="adm-section" aria-labelledby="via-h">
          <h2 id="via-h">{t("ใช้ผ่านอะไร")}</h2>
          <Meters rows={VIA.map(([k, label]) => [t(label), a?.via[k] ?? 0])} />
          <dl className="adm-dl">
            <div>
              <dt>{t("ลูกค้าที่กลับมาสั่งซ้ำ")}</dt>
              <dd>{a?.repeat == null ? "–" : `${a.repeat}%`}</dd>
            </div>
          </dl>
        </section>
        {pulse && (
          <section className="adm-section" aria-labelledby="funnel-h">
            <h2 id="funnel-h">{t("ลูกค้าหายไปตรงไหน วันนี้")}</h2>
            <Meters
              unit={t("คน")}
              rows={[
                [t("เปิดเว็บหรือแอป"), pulse.funnel.open],
                [t("เปิดหน้าร้าน"), pulse.funnel.view_shop],
                [t("ใส่ตะกร้า"), pulse.funnel.add_cart],
                [t("จ่ายเงิน"), pulse.funnel.paid],
              ]}
            />
          </section>
        )}
      </div>
      {month && <Tiers month={month} />}
      {launch?.some((x) => !x.ok && !x.optional) && <LaunchCard items={launch} />}
      <span className="adm-help">{t("คนออนไลน์และคนเข้าใช้นับเฉพาะคนที่ล็อกอิน ไม่นับแอดมินและบัญชีทดลอง")}</span>
    </>
  );
}

function Online({ o }: { o: Pulse["online"] }) {
  // 7 ชั่วโมงล่าสุดถึงตอนนี้
  const from = Math.max(0, o.hour - 6);
  const hours = Array.from({ length: o.hour - from + 1 }, (_, i) => ({ hour: from + i, n: o.hours.find((h) => h.hour === from + i)?.n ?? 0 }));
  const peak = o.hours.reduce((a, b) => (b.n > a.n ? b : a), { hour: o.hour, n: 0 });
  const max = Math.max(1, ...hours.map((h) => h.n));
  return (
    <section className="adm-online" aria-labelledby="online-h">
      <div>
        <h2 id="online-h">
          <i aria-hidden="true" />
          {t("ออนไลน์ตอนนี้")}
        </h2>
        <strong className="big">
          {n(o.total)} <small>{t("คน")}</small>
        </strong>
        <span>{t("เปิดแอปหรือเว็บใน 5 นาทีล่าสุด")}</span>
      </div>
      <dl>
        {(
          [
            [t("ลูกค้า"), o.customers],
            [t("ร้านค้า"), o.shops],
            [t("คนส่ง"), o.riders],
          ] as const
        ).map(([k, v]) => (
          <div key={k}>
            <dd>{n(v)}</dd>
            <dt>{k}</dt>
          </div>
        ))}
      </dl>
      <div className="hours" role="img" aria-label={peak.n ? t("วันนี้มากสุด {0} คน ตอน {1}", { 0: n(peak.n), 1: hh(peak.hour) }) : t("วันนี้ยังไม่มีคนเข้าใช้")}>
        <div>
          {hours.map((h) => (
            <i
              key={h.hour}
              title={`${hh(h.hour)} · ${t("{0} คน", { 0: h.n })}`}
              className={h.hour === peak.hour && h.n ? "top" : ""}
              style={{ height: `${Math.max(4, (h.n / max) * 100)}%` }}
            />
          ))}
        </div>
        <p>
          <span>{hh(from)}</span>
          <span>{peak.n ? t("มากสุด {0} คน ตอน {1}", { 0: n(peak.n), 1: hh(peak.hour) }) : ""}</span>
          <span>{hh(o.hour)}</span>
        </p>
      </div>
    </section>
  );
}

function ShopMix({ s }: { s: Pulse["shops"] }) {
  const rows: [string, number, string][] = [
    [t("เปิดอยู่ตอนนี้"), s.open, "#15803d"],
    [t("ปิดตามเวลา"), s.closed, "#a8a29e"],
    [t("ซ่อนหรือระงับ"), s.held, "#b42318"],
    [t("รออนุมัติ"), s.pending, "#eab308"],
  ];
  return (
    <section className="adm-section" aria-labelledby="shops-h">
      <div className="adm-card-head">
        <h2 id="shops-h">{t("ร้านค้า {0} ร้าน", { 0: n(s.total) })}</h2>
        <Link href="/admin/all-shops">{t("ดูร้าน")}</Link>
      </div>
      <div className="adm-stripe" aria-hidden="true">
        {rows.map(([k, v, c]) => v > 0 && <i key={k} style={{ flexGrow: v, background: c }} />)}
      </div>
      <dl className="adm-dl dots">
        {rows.map(([k, v, c]) => (
          <div key={k}>
            <dt>
              <i style={{ background: c }} aria-hidden="true" />
              {k}
            </dt>
            <dd>{n(v)}</dd>
          </div>
        ))}
      </dl>
      {s.quiet.length > 0 && (
        <Link href={`/admin/shop/${s.quiet[0].id}`} className="adm-quiet">
          <strong>{t("{0} ร้านไม่มีออเดอร์มา 7 วัน", { 0: s.quiet.length })}</strong>
          <span>{s.quiet.length > 1 ? t("{0} และอีก {1} ร้าน", { 0: s.quiet[0].name, 1: s.quiet.length - 1 }) : s.quiet[0].name}</span>
        </Link>
      )}
    </section>
  );
}

/** จำนวนร้านตามขั้นค่าบริการเดือนนี้ */
function Tiers({ month }: { month: Month }) {
  return (
    <details className="adm-more">
      <summary>{t("ค่าบริการตามขั้น (เดือนนี้)")}</summary>
      <div className="adm-tbl-wrap">
        <table className="adm-tbl plain">
          <thead>
            <tr>
              <th>{t("ออเดอร์ต่อเดือน")}</th>
              <th>{t("ค่าบริการ")}</th>
              <th className="r">{t("จำนวนร้าน")}</th>
            </tr>
          </thead>
          <tbody>
            {month.free_shops ? (
              <tr>
                <td>{t("ช่วงใช้ฟรี")}</td>
                <td>{t("ฟรี")}</td>
                <td className="r">{n(month.free_shops)}</td>
              </tr>
            ) : null}
            {month.tiers.map((x) => (
              <tr key={x.tier}>
                <td>{x.max == null ? t("{0} ขึ้นไป", { 0: n(x.min - 1) }) : `${n(x.min)}–${n(x.max)}`}</td>
                <td>{n(x.fee)}฿</td>
                <td className="r">{n(x.shops)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <span className="adm-help">
        {t("นับจากออเดอร์สำเร็จของเดือนนี้ ออกบิลวันที่ 1 ของเดือนถัดไป")} · <Link href="/admin/billing">{t("ดูบิลค่าบริการ")}</Link>
      </span>
    </details>
  );
}
