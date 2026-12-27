import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { Link } from "@/app/router.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { Loading } from "../components/Skeleton.tsx";
import { t } from "@/lib/i18n.ts";
import { toast } from "@/lib/motion.tsx";
import { useNarrow } from "@/lib/use-narrow.ts";
import { Blank } from "../components/Blank.tsx";
import { ReviewDecide } from "../components/ReviewDecide.tsx";
import { Notes } from "../components/ChatTools.tsx";
import { span } from "../components/Overview.tsx";
import { PageHead } from "../components/AdminLayout.tsx";
import { AutoChecks, OUTCOME, SlipBox, askEvidence, loadDisputes, resolveDispute, type Dispute, type Overdue } from "../components/DisputeParts.tsx";
import { whenTH } from "../lib/format.ts";

type Tab = "payment" | "refund" | "overdue" | "chat";
/** หนึ่งแถวในรายการ · รวมเรื่องเงิน เรื่องคืนเงิน ร้านคืนเงินช้า และแจ้งเนื้อหา */
type Item = { key: string; tab: Tab; title: string; sub: string; at: number; late?: boolean };
/** ลูกค้าแจ้งแชทไม่เหมาะสม (/api/admin/chat-reports) · excerpt = สำเนาข้อความตอนแจ้ง */
type ChatReport = {
  id: string;
  /** chat = ลูกค้าแจ้งร้าน · customer = ร้านแจ้งลูกค้า · review = แจ้งรีวิว */
  kind: "chat" | "customer" | "review";
  order_id: string;
  review_hidden: number | null;
  code: string;
  shop_name: string;
  reason: string;
  reporter_name: string;
  shop_reports: number;
  status: "open" | "closed";
  admin_note: string | null;
  created_at: number;
  resolved_at: number | null;
  excerpt: { id: string; sender: "shop" | "customer"; body: string; created_at: number; reported: boolean }[];
};

/** เรื่องร้องเรียนและธง (แคนวาส Admin-Disputes): แท็บตามประเภทเรื่อง · การ์ดละเรื่อง สลิป + ผลตรวจ + ประวัติ + ปุ่มตัดสิน */
export default function DisputesPage({ report, onDone }: { report?: string; onDone?: () => void }) {
  // ลิงก์เก่า ?tab=refund เปิดเรื่องแรกของประเภทนั้น
  const [want] = useState(() => new URLSearchParams(location.search).get("tab"));
  const [cur, setCur] = useState<string | null>(null);
  const narrow = useNarrow();
  const [show, setShow] = useState<"open" | "closed">("open");
  const [list, setList] = useState<Dispute[] | null>(null);
  const [overdue, setOverdue] = useState<Overdue[] | null>(null);
  const [chats, setChats] = useState<ChatReport[] | null>(null);
  const [note, setNote] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [d, o, r] = await Promise.all([
        loadDisputes(show),
        api<{ refunds: Overdue[] }>("/admin/refunds/overdue"),
        api<{ reports: ChatReport[] }>(`/admin/chat-reports?status=${show}`),
      ]);
      setList(d);
      setOverdue(o.refunds);
      setChats(r.reports);
    } catch (e: any) {
      setError(e.message);
    }
  }, [show]);
  useEffect(() => {
    load();
  }, [load]);

  async function run(id: string, fn: () => Promise<boolean | void>, done?: string) {
    setBusy(id);
    setError(null);
    try {
      const ok = await fn();
      if (ok === false) return;
      if (done) toast(done);
      if (onDone && id === report && done?.startsWith(t("ปิดเรื่อง"))) return onDone();
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  }

  const items: Item[] | null =
    list && overdue && chats
      ? [
          ...list.map((d) => ({
            key: `d:${d.id}`,
            tab: d.kind === "payment_not_received" ? ("payment" as const) : ("refund" as const),
            title: d.kind === "payment_not_received" ? t("ร้านแจ้งว่าไม่ได้รับเงิน") : t("ลูกค้ายังไม่ได้เงินคืน"),
            sub: `#${d.code} · ${d.shop_name}`,
            at: d.resolved_at ?? d.created_at,
          })),
          ...(show === "open" ? overdue : []).map((r) => ({
            key: `o:${r.id}`,
            tab: "overdue" as const,
            title: t("ร้านคืนเงินเกิน 24 ชม."),
            sub: `#${r.code} · ${r.shop_name}`,
            at: r.deadline_at,
            late: true,
          })),
          ...chats.map((r) => ({
            key: `c:${r.id}`,
            tab: "chat" as const,
            title: r.kind === "customer" ? t("ร้านแจ้งลูกค้า") : r.kind === "review" ? t("แจ้งรีวิว") : t("ลูกค้าแจ้งร้าน"),
            sub: `#${r.code} · ${r.shop_name}`,
            at: r.resolved_at ?? r.created_at,
          })),
        ].sort((a, b) => (show === "open" ? a.at - b.at : b.at - a.at))
      : null;
  const picked = items?.find((x) => x.key === cur) ?? (narrow && !want ? undefined : (items?.find((x) => x.tab === want) ?? items?.[0]));
  const nowSec = Math.floor(Date.now() / 1000);

  const reportCards = (rows: ChatReport[]) =>
    rows.length === 0
      ? null
      : rows.map((r) => (
          <section key={r.id} className="adm-card" style={{ gap: 16 }}>
            <div className="adm-card-head">
              <span className="title">
                #{r.code} · {r.shop_name}
              </span>
              <span className="row" style={{ gap: 6 }}>
                <span className="adm-tag lg">{r.kind === "customer" ? t("ร้านแจ้งลูกค้า") : r.kind === "review" ? t("แจ้งรีวิว") : t("ลูกค้าแจ้งร้าน")}</span>
                {r.status !== "open" && <span className="adm-tag lg ok">{t("ปิดแล้ว")}</span>}
              </span>
            </div>
            <div className="adm-lines">
              <span>{t("เหตุผล: {0}", { 0: r.reason })}</span>
              <span>
                {r.kind === "chat"
                  ? t("ผู้แจ้ง: {0} · ร้านนี้ถูกแจ้งแชททั้งหมด {1} ครั้ง", { 0: r.reporter_name, 1: r.shop_reports })
                  : t("ผู้แจ้ง: {0}", { 0: r.reporter_name })}
              </span>
              <span className="adm-muted">
                {t("แจ้งเมื่อ {0}", { 0: whenTH(r.created_at) })}
                {r.resolved_at ? ` · ${t("ปิดเมื่อ {0}", { 0: whenTH(r.resolved_at) })}` : ""}
              </span>
              {r.admin_note && <span>{t("แอดมิน: {0}", { 0: r.admin_note })}</span>}
            </div>
            <span className="adm-sub-title">{r.kind === "review" ? t("รีวิวและคำตอบ") : t("ข้อความในแชท")}</span>
            {r.excerpt.length === 0 ? (
              <span className="adm-muted">{t("ไม่มีข้อความในแชท")}</span>
            ) : (
              <div className="adm-lines">
                {r.excerpt.map((m) => (
                  <span key={m.id} style={m.reported ? { fontWeight: 600 } : undefined}>
                    {m.sender === "shop" ? t("ร้าน") : t("ลูกค้า")}: {m.body}
                  </span>
                ))}
              </div>
            )}
            {r.status === "open" && (
              <>
                <label className="field">
                  {t("บันทึกของแอดมิน")}
                  <input className="input" value={note[r.id] ?? ""} maxLength={300} onChange={(e) => setNote({ ...note, [r.id]: e.target.value })} />
                </label>
                <div className="adm-actions top-line">
                  {r.kind === "review" && r.review_hidden != null && (
                    <button
                      className="btn"
                      disabled={busy === r.id}
                      onClick={() =>
                        run(
                          r.id,
                          () => api(`/admin/reviews/${r.order_id}/hide`, { method: "POST", json: { hide: !r.review_hidden } }),
                          r.review_hidden ? t("แสดงรีวิวแล้ว") : t("ซ่อนรีวิวแล้ว ไม่นับดาวของร้าน")
                        )
                      }
                    >
                      {r.review_hidden ? t("แสดงรีวิวคืน") : t("ซ่อนรีวิว")}
                    </button>
                  )}
                  <button
                    className="btn go"
                    disabled={busy === r.id}
                    onClick={() =>
                      run(
                        r.id,
                        () => api(`/admin/chat-reports/${r.id}/close`, { method: "POST", json: { note: note[r.id] ?? "" } }),
                        t("ปิดเรื่อง #{0} แล้ว", { 0: r.code })
                      )
                    }
                  >
                    {t("ปิดเรื่อง")}
                  </button>
                </div>
              </>
            )}
          </section>
        ));

  // ในหน้าวันนี้: เฉพาะเรื่องแจ้งเนื้อหาที่เลือก
  if (report)
    return (
      <>
        <ErrorBox message={error} />
        {!chats ? <Loading /> : (reportCards(chats.filter((r) => r.id === report)) ?? <div className="empty">{t("เรื่องนี้จัดการไปแล้ว")}</div>)}
      </>
    );
  const overdueCard = (r: Overdue) => (
    <section className="adm-card">
      <div className="adm-card-head">
        <span className="title">
          #{r.code} · {r.shop_name}
        </span>
        <span className="adm-tag lg bad">{t("เลยกำหนดตั้งแต่ {0}", { 0: whenTH(r.deadline_at) })}</span>
      </div>
      <div className="adm-actions">
        {r.shop_phone && (
          <a className="btn" href={`tel:${r.shop_phone}`}>
            {t("โทรหาร้าน")} {r.shop_phone}
          </a>
        )}
      </div>
    </section>
  );
  const disputeCard = (d: Dispute) => {
    const pay = d.kind === "payment_not_received";
    const open = d.status === "open";
    const [outcome, tone] = OUTCOME[d.status];
    return (
      <section className="adm-card" style={{ gap: 16 }}>
        <div className="adm-card-head">
          <span className="title">
            #{d.code} · {d.shop_name}
          </span>
          {!open ? (
            <span className={`adm-tag lg ${tone}`}>{outcome}</span>
          ) : pay && d.verify_mode ? (
            <span className="adm-tag lg warn">{t("ลูกค้าอยู่ในโหมดร้านยืนยันเอง")}</span>
          ) : null}
        </div>
        <div className="adm-split" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" }}>
          <div className="stack" style={{ gap: 8 }}>
            <span className="adm-sub-title">{pay ? t("สลิปที่ลูกค้าแนบ") : t("สลิปโอนคืนจากร้าน")}</span>
            <SlipBox d={d} />
          </div>
          <div className="stack" style={{ gap: 12 }}>
            {pay && (
              <>
                <span className="adm-sub-title">{t("ผลตรวจอัตโนมัติ")}</span>
                <AutoChecks d={d} />
              </>
            )}
            <span className="adm-sub-title">{t("ประวัติ")}</span>
            <div className="adm-lines">
              <span>{t("ลูกค้า: {0} · สั่งสำเร็จ {1} ครั้ง", { 0: d.customer_name || d.customer_email, 1: d.customer_completed })}</span>
              <span>{t('ร้าน: เคยกด "ไม่ได้รับเงิน" {0} ครั้ง ผิด {1} ครั้ง', { 0: d.shop_reports, 1: d.false_reports })}</span>
              {d.note && <span>{t("หมายเหตุ: {0}", { 0: d.note })}</span>}
              <span className="adm-muted">
                {t("แจ้งเมื่อ {0}", { 0: whenTH(d.created_at) })}
                {d.resolved_at ? ` · ${t("ตัดสินเมื่อ {0}", { 0: whenTH(d.resolved_at) })}` : ""}
              </span>
              {d.admin_note && <span>{t("แอดมิน: {0}", { 0: d.admin_note })}</span>}
            </div>
          </div>
        </div>
        {open && (
          <label className="field">
            {t("บันทึกของแอดมิน")}
            <input className="input" value={note[d.id] ?? ""} maxLength={300} onChange={(e) => setNote({ ...note, [d.id]: e.target.value })} />
          </label>
        )}
        <div className="adm-actions top-line">
          {open && pay && (
            <>
              <button className="btn" disabled={busy === d.id} onClick={() => run(d.id, () => askEvidence(d), t("ส่งคำขอหลักฐานถึงลูกค้าแล้ว"))}>
                {t("ขอหลักฐานเพิ่ม")}
              </button>
              <button
                className="btn go"
                disabled={busy === d.id}
                onClick={() =>
                  run(d.id, () => resolveDispute(d.id, "ok", note[d.id] ?? "", t("เงินเข้าจริง: ปลดธงลูกค้า และนับว่าร้านแจ้งผิด?")), t("ปิดเรื่อง #{0} แล้ว", { 0: d.code }))
                }
              >
                {t("เงินเข้าจริง · ปลดธงลูกค้า")}
              </button>
              <button
                className="btn stop"
                disabled={busy === d.id}
                onClick={() =>
                  run(d.id, () => resolveDispute(d.id, "fake", note[d.id] ?? "", t("ยืนยันสลิปปลอม: ระงับบัญชีลูกค้าทันที?")), t("ปิดเรื่อง #{0} แล้ว", { 0: d.code }))
                }
              >
                {t("สลิปปลอม · ระงับบัญชี")}
              </button>
              <button
                className="btn"
                disabled={busy === d.id}
                onClick={() =>
                  run(
                    d.id,
                    () => resolveDispute(d.id, "unclear", note[d.id] ?? "", t("สรุปไม่ได้: ปิดเรื่องแต่คงโหมดร้านยืนยันเอง?")),
                    t("ปิดเรื่อง #{0} แล้ว", { 0: d.code })
                  )
                }
              >
                {t("สรุปไม่ได้")}
              </button>
            </>
          )}
          {open && !pay && (
            <>
              <button
                className="btn go"
                disabled={busy === d.id}
                onClick={() =>
                  run(d.id, () => resolveDispute(d.id, "ok", note[d.id] ?? "", t("ร้านโอนคืนจริง: ปิดเรื่องคืนเงิน?")), t("ปิดเรื่อง #{0} แล้ว", { 0: d.code }))
                }
              >
                {t("ร้านโอนจริง · ปิดเรื่อง")}
              </button>
              <button
                className="btn danger"
                disabled={busy === d.id}
                onClick={() =>
                  run(
                    d.id,
                    () => resolveDispute(d.id, "fake", note[d.id] ?? "", t("ร้านยังไม่ได้โอน: ให้ร้านโอนใหม่ภายใน 24 ชม.?")),
                    t("ปิดเรื่อง #{0} แล้ว", { 0: d.code })
                  )
                }
              >
                {t("ร้านยังไม่ได้โอน · ให้โอนใหม่")}
              </button>
            </>
          )}
          <Link href={`/admin/disputes/${d.id}`} className="adm-link-btn" style={{ marginLeft: "auto" }}>
            {t("ดูลำดับเหตุการณ์")}
          </Link>
        </div>
      </section>
    );
  };
  const detail = (x: Item) => {
    const id = x.key.slice(2);
    const d = list?.find((y) => y.id === id);
    const o = overdue?.find((y) => y.id === id);
    return (
      <div className="stack" style={{ gap: 12, minWidth: 0 }} key={x.key}>
        {x.tab === "chat" && chats!.find((y) => y.id === id)?.kind === "review" && show === "open" ? (
          <ReviewDecide id={chats!.find((y) => y.id === id)!.order_id} onDone={load} />
        ) : x.tab === "chat" ? (
          reportCards(chats!.filter((y) => y.id === id))
        ) : x.tab === "overdue" ? (
          o && overdueCard(o)
        ) : (
          d && disputeCard(d)
        )}
        {x.tab !== "overdue" && (
          <section className="adm-card" aria-label={t("โน้ตทีมงาน")}>
            <span className="adm-sub-title">{t("โน้ตทีมงาน")}</span>
            <Notes side="case" id={id} />
          </section>
        )}
      </div>
    );
  };
  return (
    <>
      <PageHead title={t("เรื่องร้องเรียนและธง")} />
      <ErrorBox message={error} />
      <div className="adm-cases">
        <div className="adm-rooms">
          <div className="adm-seg" role="group" aria-label={t("สถานะเรื่อง")}>
            {(["open", "closed"] as const).map((k) => (
              <button
                key={k}
                className={show === k ? "on" : ""}
                aria-pressed={show === k}
                onClick={() => {
                  setShow(k);
                  setCur(null);
                }}
              >
                {k === "open" ? t("รอคุณ") : t("จบแล้ว")}
                {show === k && items ? ` ${items.length}` : ""}
              </button>
            ))}
          </div>
          {!items ? (
            !error && <Loading />
          ) : (
            <ul className="adm-picks" aria-label={t("เรื่องร้องเรียน")}>
              {items.map((x) => {
                const on = picked?.key === x.key;
                return (
                  <li key={x.key}>
                    <button className={`adm-pick room${on ? " on" : ""}`} aria-expanded={on} onClick={() => setCur(x.key)}>
                      <span className="who">
                        <span className="name">{x.title}</span>
                        <span className="meta">{x.sub}</span>
                      </span>
                      <span className={`adm-tag ${show === "closed" ? "" : x.late || nowSec - x.at > 12 * 3600 ? "bad" : "warn"}`}>
                        {show === "closed" ? whenTH(x.at) : x.late ? t("เกินมา {0}", { 0: span(nowSec - x.at) }) : t("รอ {0}", { 0: span(nowSec - x.at) })}
                      </span>
                    </button>
                    {narrow && on && <div className="adm-inline">{detail(x)}</div>}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        {items?.length === 0 ? (
          <Blank
            icon="tick"
            title={show === "open" ? t("ไม่มีเรื่องที่รอตัดสิน") : t("ไม่มีเรื่องที่ปิดแล้ว")}
            sub={show === "open" ? t("เรื่องใหม่จะขึ้นที่นี่และในหน้าวันนี้") : undefined}
          />
        ) : (
          !narrow && picked && detail(picked)
        )}
      </div>
    </>
  );
}
