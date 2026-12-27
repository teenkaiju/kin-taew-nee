/** สถิติโฆษณา: ตารางรวมในแท็บโฆษณา (AdStats) และหน้าโฆษณารายตัว (แคนวาส AD-Ad) */
import { useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { Link } from "@/app/router.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { Loading } from "../components/Skeleton.tsx";
import { locale, t } from "@/lib/i18n.ts";
import { toast } from "@/lib/motion.tsx";
import { Icon } from "../components/AdminLayout.tsx";
import { ask } from "../components/Ask.tsx";
import { Bars, Meters, Num, Seg, VIA } from "../components/Charts.tsx";
import { dayMonth } from "../lib/format.ts";

type Ad = {
  id: string;
  kind: "banner" | "card";
  shop_id: string;
  shop_name: string;
  live: number;
  review: string | null;
  people: number;
  tapped: number;
  ordered: number;
  views: number;
  tokens: number;
};
const n = (v: number) => v.toLocaleString(locale());
const per = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const kindName = (k: Ad["kind"]) => (k === "banner" ? t("แบนเนอร์") : t("การ์ดในรายการ"));
const state = (a: Ad): [string, string] => (a.review === "pending" ? ["warn", t("รอตรวจรูป")] : a.live ? ["ok", t("ขึ้นอยู่")] : ["", t("จบแล้ว")]);

export function AdStats() {
  const [d, setD] = useState<{ days: number; sum: Record<"people" | "tapped" | "ordered" | "views" | "tokens", number>; ads: Ad[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<any>("/admin/ads")
      .then(setD)
      .catch((e) => setError(e.message));
  }, []);
  if (!d) return error ? <ErrorBox message={error} /> : <Loading kind="table" />;
  const s = d.sum;
  return (
    <>
      <div className="adm-stats">
        <Num v={s.people} label={t("คนเห็น")} sub={t("เห็นรวม {0} ครั้ง", { 0: n(s.views) })} />
        <Num v={s.tapped} label={t("กดดูร้าน")} sub={t("{0} จาก 100 คนที่เห็น", { 0: per(s.tapped, s.people) })} />
        <Num v={s.ordered} label={t("สั่งต่อ")} sub={t("{0} จาก 100 คนที่กด", { 0: per(s.ordered, s.tapped) })} />
        <Num v={s.tokens} label={t("Token ที่ใช้")} sub={s.ordered ? t("{0} Token ต่อออเดอร์", { 0: n(Math.round(s.tokens / s.ordered)) }) : undefined} />
      </div>
      <section className="adm-section" aria-labelledby="ads-h">
        <div className="adm-card-head">
          <h2 id="ads-h">{t("โฆษณาทั้งหมด 30 วัน")}</h2>
          <span className="adm-help">{t("กดชื่อร้านเพื่อดูรายละเอียด")}</span>
        </div>
        {!d.ads.length ? (
          <div className="empty">{t("ยังไม่มีร้านลงโฆษณา")}</div>
        ) : (
          <div className="adm-tbl-wrap">
            <table className="adm-tbl">
              <thead>
                <tr>
                  <th scope="col">{t("ร้าน")}</th>
                  <th scope="col">{t("ชนิด")}</th>
                  <th scope="col">{t("คนเห็น")}</th>
                  <th scope="col">{t("กด")}</th>
                  <th scope="col">{t("สั่ง")}</th>
                  <th scope="col">Token</th>
                  <th scope="col">{t("สถานะ")}</th>
                </tr>
              </thead>
              <tbody>
                {d.ads.map((a) => (
                  <tr key={`${a.kind}-${a.id}`}>
                    <td>
                      <Link href={`/admin/ad/${a.kind}/${a.id}`} className="adm-name">
                        {a.shop_name}
                      </Link>
                    </td>
                    <td className="nw">{kindName(a.kind)}</td>
                    <td>{n(a.people)}</td>
                    <td>{n(a.tapped)}</td>
                    <td>{n(a.ordered)}</td>
                    <td>{n(a.tokens)}</td>
                    <td>
                      <span className={`adm-tag ${state(a)[0]}`}>{state(a)[1]}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

type Detail = {
  ad: Ad & { starts_at: number; ends_at: number | null; daily_budget: number; billing: string; image_url: string | null };
  days: { day: string; people: number; tapped: number; ordered: number }[];
  hours: { part: number; n: number }[];
  via: { via: string; n: number }[];
  new_customers: number;
};
const COLS = [
  ["people", "คนเห็น"],
  ["tapped", "กดดูร้าน"],
  ["ordered", "สั่ง"],
] as const;

export default function AdPage({ kind, id }: { kind: string; id: string }) {
  const [d, setD] = useState<Detail | null>(null);
  const [col, setCol] = useState<(typeof COLS)[number][0]>("people");
  const [error, setError] = useState<string | null>(null);
  const load = () =>
    api<Detail>(`/admin/ads/${kind}/${id}`)
      .then(setD)
      .catch((e) => setError(e.message));
  useEffect(() => {
    load();
  }, [kind, id]);
  const back = (
    <Link href="/admin/banners" className="adm-back">
      <Icon name="back" size={20} /> {t("โฆษณา")}
    </Link>
  );
  if (!d)
    return (
      <>
        {back}
        {error ? <ErrorBox message={error} /> : <Loading kind="detail" />}
      </>
    );
  const a = d.ad;
  const max = Math.max(1, a.people);
  async function stop() {
    const r = await ask({
      title: t("เอาแบนเนอร์ของ {0} ลง?", { 0: a.shop_name }),
      body: t("แบนเนอร์จะหายจากหน้าแรกทันที"),
      choice: a.billing === "flat" ? { label: t("คืน Token ตามวันที่เหลือให้ร้านด้วย"), value: true } : undefined,
      ok: t("หยุดโฆษณา"),
      danger: true,
    });
    if (!r) return;
    try {
      await api(`/admin/banners/${id}/cancel`, { method: "POST", json: { refund: r.checked } });
      toast(t("เอาแบนเนอร์ของ {0} ลงแล้ว", { 0: a.shop_name }));
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }
  const dl: [string, string][] = [
    [a.kind === "banner" ? t("เห็นทั้งหมด") : t("ขึ้นจอ (นับวันละครั้งต่อคน)"), t("{0} ครั้ง", { 0: n(a.views) })],
    [t("ใช้ไป"), t("{0} Token", { 0: n(a.tokens) })],
    [t("ต่อหนึ่งออเดอร์"), a.ordered ? t("ประมาณ {0} Token", { 0: n(Math.round(a.tokens / a.ordered)) }) : "–"],
    [t("ลูกค้าใหม่ของร้าน"), t("{0} คน", { 0: n(d.new_customers) })],
  ];
  return (
    <>
      {back}
      <div className="adm-head">
        <div className="stack" style={{ gap: 6 }}>
          <h1>{a.kind === "banner" ? t("แบนเนอร์ของ{0}", { 0: a.shop_name }) : t("การ์ดโฆษณาของ{0}", { 0: a.shop_name })}</h1>
          <span className="adm-actions" style={{ gap: 8 }}>
            <span className={`adm-tag ${state(a)[0]}`}>{state(a)[1]}</span>
            <span className="adm-muted">
              {t("เริ่ม {0}", { 0: dayMonth(a.starts_at) })} · {t("งบวันละ {0} Token", { 0: n(a.daily_budget) })}
            </span>
          </span>
        </div>
        <div className="adm-actions">
          <Link className="btn" href={`/admin/support?shop=${a.shop_id}`}>
            {t("ทักร้าน")}
          </Link>
          {a.kind === "banner" && !!a.live && (
            <button className="btn danger" onClick={stop}>
              {t("หยุดโฆษณา")}
            </button>
          )}
        </div>
      </div>
      <ErrorBox message={error} />
      <div className="adm-make">
        <section className="adm-sheet" aria-labelledby="path-h">
          <div className="adm-card-head">
            <h2 id="path-h">{t("จากคนเห็นถึงคนสั่ง")}</h2>
            {a.people > 0 && a.kind === "banner" && (
              <span className="adm-muted">{t("เห็นซ้ำเฉลี่ยคนละ {0} ครั้ง", { 0: (a.views / a.people).toFixed(1).replace(/\.0$/, "") })}</span>
            )}
          </div>
          <ul className="adm-path">
            {(
              [
                [t("คนเห็น"), a.people, "#c2410c"],
                [t("กดดูร้าน"), a.tapped, "#e3703d"],
                [t("สั่ง"), a.ordered, "#f0a17e"],
              ] as const
            ).map(([k, v, c]) => (
              <li key={k}>
                <span>{k}</span>
                <i aria-hidden="true">
                  <b style={{ width: `${(v / max) * 100}%`, background: c }} />
                </i>
                <strong>{n(v)}</strong>
              </li>
            ))}
          </ul>
        </section>
        <div className="stack" style={{ gap: 12, minWidth: 0 }}>
          {a.image_url && <img className="adm-banner-img" src={a.image_url} alt={kindName(a.kind)} />}
          <dl className="adm-dl">
            {dl.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
      <section className="adm-section" aria-labelledby="day-h">
        <div className="adm-card-head">
          <h2 id="day-h">{t("รายวัน")}</h2>
          <Seg label={t("ดูอะไร")} value={col} options={COLS} onChange={setCol} />
        </div>
        {d.days.length ? (
          <Bars name={t("รายวัน")} unit={t("คน")} data={d.days.map((x) => ({ label: dayMonth(Date.parse(`${x.day}T12:00:00+07:00`) / 1000), value: x[col] }))} />
        ) : (
          <div className="empty">{t("ยังไม่มีคนเห็นโฆษณานี้")}</div>
        )}
      </section>
      <div className="adm-two">
        <section className="adm-section" aria-labelledby="when-h">
          <h2 id="when-h">{t("คนเห็นช่วงไหน")}</h2>
          <Meters rows={[t("ก่อน 11:00"), t("11:00 ถึง 13:00"), t("หลัง 13:00")].map((k, i) => [k, d.hours.find((h) => h.part === i)?.n ?? 0])} />
        </section>
        <section className="adm-section" aria-labelledby="by-h">
          <h2 id="by-h">{t("เห็นผ่านอะไร")}</h2>
          <Meters rows={VIA.map(([k, label]) => [t(label), d.via.find((v) => v.via === k)?.n ?? 0])} />
        </section>
      </div>
      <span className="adm-help">{t("คนเห็นนับบัญชีหรือเครื่องละ 1 คนต่อวัน เห็นหลายรอบนับเป็นจำนวนครั้ง ไม่นับเจ้าของและพนักงานร้าน เริ่มนับเป็นคนตั้งแต่อัปเดตนี้")}</span>
    </>
  );
}
