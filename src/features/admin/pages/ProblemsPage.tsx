import { useCallback, useEffect, useState } from "react";
import { api, METHOD_TH } from "@/lib/api.ts";
import { Link, navigate } from "@/app/router.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { Loading } from "../components/Skeleton.tsx";
import { t, translated } from "@/lib/i18n.ts";
import { Note, PageHead } from "../components/AdminLayout.tsx";
import { ask } from "../components/Ask.tsx";
import { whenTH } from "../lib/format.ts";

type Problem = {
  id: string;
  order_id: string;
  code: string;
  category: string;
  category_text: string;
  body: string;
  status: "open" | "escalated" | "following" | "closed";
  created_at: number;
  shop_replied_at: number | null;
  escalated_at: number | null;
  closed_at: number | null;
  admin_note: string | null;
  shop_flagged: boolean;
  shop_id: string;
  shop_name: string;
  customer_name: string | null;
};
type Tab = "waiting" | "following" | "closed";
const TABS: [Tab, string, string][] = [
  ["waiting", "รอทีมงาน", "escalated"],
  ["following", "กำลังตามร้าน", "following"],
  ["closed", "ปิดแล้ว", "closed_30d"],
];
const STATUS: Record<Problem["status"], string> = translated({
  open: "รอร้านตอบ",
  escalated: "รอทีมงาน",
  following: "กำลังตามร้าน",
  closed: "ปิดแล้ว",
});
const TONE: Record<Problem["status"], string> = { open: "info", escalated: "bad", following: "warn", closed: "" };
const STEP: Record<string, string> = translated({
  reported: "ลูกค้าแจ้งปัญหาในแชทออเดอร์",
  remind_1h: "ระบบเตือนร้าน (1 ชม.)",
  remind_12h: "ระบบเตือนร้านอีกครั้ง (12 ชม.)",
  shop_replied: "ร้านตอบในแชท",
  escalated: "ครบ 24 ชม. ร้านยังไม่ตอบ ส่งมาทีมงาน",
  closed: "ปิดเรื่อง",
});

/** ปัญหาออเดอร์ที่ร้านไม่ตอบเกิน 24 ชม. (ดีไซน์ AdminV2-Problems) */
export default function ProblemsPage({ id, onDone }: { id?: string; onDone?: () => void }) {
  return id ? <ProblemDetail id={id} onDone={onDone} /> : <ProblemList />;
}

function ProblemList() {
  const [tab, setTab] = useState<Tab>("waiting");
  const [data, setData] = useState<{ problems: Problem[]; counts: Record<string, number | null> } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setData(null);
    api<{ problems: Problem[]; counts: Record<string, number | null> }>(`/admin/problems?tab=${tab}`)
      .then(setData)
      .catch((e) => setError(e.message));
  }, [tab]);
  const now = Date.now() / 1000;
  return (
    <>
      <PageHead title={t("ร้านไม่ตอบเกิน 24 ชม.")} />
      <p className="adm-help" style={{ marginTop: -8 }}>
        {t("ปัญหาออเดอร์ที่ลูกค้าแจ้งแล้วร้านเงียบเกิน 24 ชม. ทีมงานรับต่อจากนี้")}
      </p>
      <div className="adm-pills sm" role="group" aria-label={t("สถานะเรื่อง")}>
        {TABS.map(([k, label, ck]) => (
          <button key={k} aria-pressed={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>
            {t(label)} {data?.counts?.[ck] ?? ""}
          </button>
        ))}
      </div>
      <ErrorBox message={error} />
      {!data ? (
        <Loading />
      ) : data.problems.length === 0 ? (
        <div className="empty">{tab === "waiting" ? t("ไม่มีเรื่องรอทีมงาน") : t("ไม่มีเรื่องในหมวดนี้")}</div>
      ) : (
        <div className="adm-tbl-wrap">
          <table className="adm-tbl" style={{ minWidth: 640 }}>
            <thead>
              <tr>
                <th scope="col">{t("ออเดอร์")}</th>
                <th scope="col">{t("ร้าน")}</th>
                <th scope="col">{t("ปัญหา")}</th>
                <th scope="col">{tab === "closed" ? t("ปิดเมื่อ") : t("ร้านเงียบ")}</th>
                <th scope="col">{t("สถานะ")}</th>
              </tr>
            </thead>
            <tbody>
              {data.problems.map((p) => (
                <tr key={p.id}>
                  <td>
                    <Link href={`/admin/problems/${p.id}`}>#{p.code}</Link>
                  </td>
                  <td>
                    {p.shop_name}
                    {p.shop_flagged && (
                      <span className="adm-tag bad" style={{ marginLeft: 6 }}>
                        {t("ธง")}
                      </span>
                    )}
                  </td>
                  <td>{p.category_text}</td>
                  <td className="nw">{tab === "closed" && p.closed_at ? whenTH(p.closed_at) : t("{n} ชม.", { n: Math.floor((now - p.created_at) / 3600) })}</td>
                  <td>
                    <span className={`adm-tag ${TONE[p.status]}`}>{STATUS[p.status]}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Note tone="grey" icon="info">
        {t("ลูกค้าแจ้งปัญหาแล้วร้านไม่ตอบในแชทออเดอร์เกิน 24 ชม. เรื่องจะย้ายมาที่นี่เอง ลูกค้าเห็นว่าทีมงานกำลังช่วยดู")}
      </Note>
    </>
  );
}

type Detail = {
  problem: Problem;
  stats: { shop_silent_30d: number; shop_flags: number; customer_reports_30d: number } | null;
  order: { method: string; status: string; pay_method: string; paid_at: number | null } | null;
  timeline: { at: number; what: string }[];
};

function ProblemDetail({ id, onDone }: { id: string; onDone?: () => void }) {
  const [d, setD] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const load = useCallback(
    () =>
      api<Detail>(`/admin/problems/${id}`)
        .then(setD)
        .catch((e) => setError(e.message)),
    [id]
  );
  useEffect(() => {
    load();
  }, [load]);

  async function act(action: "follow" | "message_customer" | "flag_shop" | "close") {
    if (!d) return;
    const p = d.problem;
    const opts = {
      follow: { title: t("ทักร้าน {0} ในนามทีมงาน", { 0: p.shop_name }), label: t("ข้อความถึงร้าน"), ok: t("ส่งถึงร้าน"), required: true },
      message_customer: { title: t("ส่งข้อความถึงลูกค้า"), label: t("ข้อความถึงลูกค้า"), ok: t("ส่งถึงลูกค้า"), required: true },
      flag_shop: { title: t("ใส่ธงร้าน {0}?", { 0: p.shop_name }), label: t("หมายเหตุ (ร้านจะเห็น)"), ok: t("ใส่ธงร้าน"), required: false },
      close: { title: t("ปิดเรื่องออเดอร์ #{0}?", { 0: p.code }), label: t("ข้อความถึงลูกค้า (ไม่ใส่ก็ได้)"), ok: t("ปิดเรื่อง"), required: false },
    }[action];
    const r = await ask({
      title: opts.title,
      reason: { label: opts.label, required: opts.required },
      ok: opts.ok,
      danger: action === "flag_shop",
    });
    if (!r) return;
    setError(null);
    try {
      await api(`/admin/problems/${id}/action`, { method: "POST", json: { action, text: r.reason } });
      setDone(
        {
          follow: t("ส่งข้อความถึงร้านแล้ว"),
          message_customer: t("ส่งข้อความถึงลูกค้าแล้ว"),
          flag_shop: t("ใส่ธงร้านแล้ว"),
          close: t("ปิดเรื่องแล้ว"),
        }[action]
      );
      // เรื่องออกจากงานที่รอแล้ว (ทักร้านไปหรือปิดเรื่อง)
      if (onDone && (action === "follow" || action === "close")) onDone();
      else load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  if (!d)
    return error ? (
      <>
        <PageHead title={t("ร้านไม่ตอบเกิน 24 ชม.")} />
        <ErrorBox message={error} />
      </>
    ) : (
      <Loading />
    );
  const p = d.problem;
  const silentH = Math.floor(((p.closed_at ?? Date.now() / 1000) - p.created_at) / 3600);
  const paid = d.order?.pay_method === "payshop" ? t("จ่ายที่ร้าน") : t("โอนตรงให้ร้าน");
  const closed = p.status === "closed";
  return (
    <>
      <PageHead
        title={
          <span className="adm-title">
            #{p.code} · {p.shop_name}
            <span className="adm-aside">{p.escalated_at ? t("มาถึงทีมงานเมื่อ {0}", { 0: whenTH(p.escalated_at) }) : ""}</span>
          </span>
        }
      >
        {!onDone && (
          <button className="btn sm" onClick={() => navigate("/admin/problems")}>
            {t("กลับรายการ")}
          </button>
        )}
      </PageHead>
      <ErrorBox message={error} />
      {done && (
        <Note tone="info" icon="info">
          {done}
        </Note>
      )}
      <section className="adm-card" aria-labelledby="pr-h">
        <div className="adm-card-head">
          <h2 id="pr-h">{p.category_text}</h2>
          <span className={`adm-tag ${TONE[p.status]}`}>{STATUS[p.status]}</span>
        </div>
        <div className="adm-facts">
          <div>
            <div className="k">{t("ลูกค้า")}</div>
            <div className="v">
              {p.customer_name ?? "–"}
              <span className="small muted"> · {t("แจ้ง {n} เรื่องใน 30 วัน", { n: d.stats?.customer_reports_30d ?? 0 })}</span>
            </div>
          </div>
          <div>
            <div className="k">{t("ร้าน")}</div>
            <div className="v">
              {p.shop_name}
              <span className="small muted"> · {t("ไม่ตอบ {n} ครั้งใน 30 วัน", { n: d.stats?.shop_silent_30d ?? 0 })}</span>
              {p.shop_flagged && (
                <span className="adm-tag bad" style={{ marginLeft: 6 }}>
                  {t("ธง")}
                </span>
              )}
            </div>
          </div>
          <div>
            <div className="k">{t("ออเดอร์")}</div>
            <div className="v">{d.order ? (METHOD_TH[d.order.method] ?? d.order.method) : "–"}</div>
          </div>
          <div>
            <div className="k">{t("จ่ายเงิน")}</div>
            <div className="v">{d.order?.paid_at ? t("{0} · ร้านยืนยันแล้ว", { 0: paid }) : t("{0} · ร้านยังไม่ยืนยัน", { 0: paid })}</div>
          </div>
        </div>
        <div className="adm-kv" style={{ marginTop: 12 }}>
          <span>{t("ลูกค้าเขียน")}</span>
          <span>{p.body ? `"${p.body}"` : "–"}</span>
        </div>
        {!closed && <span className="adm-help">{t("ร้านเงียบมา {n} ชม.", { n: silentH })}</span>}
      </section>

      <section className="adm-card" aria-labelledby="pr-tl-h">
        <h2 id="pr-tl-h">{t("ลำดับเหตุการณ์")}</h2>
        <ol className="adm-timeline">
          {d.timeline.map((x, i) => (
            <li key={i}>
              <time>{whenTH(x.at)}</time>
              {STEP[x.what] ?? x.what}
            </li>
          ))}
        </ol>
        {p.admin_note && <span className="adm-help">{t("บันทึกทีมงาน: {0}", { 0: p.admin_note })}</span>}
      </section>

      <Note tone="warn" icon="warn">
        {t("เงินไม่ได้ผ่านแอป ทีมงานโอนคืนเองไม่ได้ ทีมงานช่วยตามร้าน ถ้าร้านยังเงียบ ใส่ธงร้านหรือซ่อนร้านชั่วคราวได้")}
      </Note>
      <div className="adm-actions">
        {!closed && (
          <button className="btn primary" onClick={() => act("follow")}>
            {t("ทักร้านในนามทีมงาน")}
          </button>
        )}
        <button className="btn" onClick={() => act("message_customer")}>
          {t("ส่งข้อความถึงลูกค้า")}
        </button>
        {!closed && !p.shop_flagged && (
          <button className="btn" onClick={() => act("flag_shop")}>
            {t("ใส่ธงร้าน")}
          </button>
        )}
        {!closed && (
          <button className="btn" onClick={() => act("close")}>
            {t("ปิดเรื่อง")}
          </button>
        )}
      </div>
    </>
  );
}
