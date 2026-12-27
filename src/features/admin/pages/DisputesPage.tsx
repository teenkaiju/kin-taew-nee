import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { Link } from "@/app/router.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { Loading } from "../components/Skeleton.tsx";
import { t } from "@/lib/i18n.ts";
import { toast } from "@/lib/motion.tsx";
import { PageHead } from "../components/AdminLayout.tsx";
import { AutoChecks, OUTCOME, SlipBox, askEvidence, loadDisputes, resolveDispute, type Dispute, type Overdue } from "../components/DisputeParts.tsx";
import { whenTH } from "../lib/format.ts";

type Tab = "payment" | "refund" | "overdue" | "chat";
const KIND_OF: Record<"payment" | "refund", Dispute["kind"]> = { payment: "payment_not_received", refund: "refund_not_received" };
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
  const [tab, setTab] = useState<Tab>(() => {
    if (report) return "chat";
    const q = new URLSearchParams(location.search).get("tab");
    return q === "refund" || q === "overdue" || q === "chat" ? q : "payment";
  });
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

  const count = (k: Dispute["kind"]) => list?.filter((d) => d.kind === k).length ?? 0;
  const TABS: [Tab, string][] = [
    ["payment", t("ร้านแจ้งไม่ได้รับเงิน · {0}", { 0: count("payment_not_received") })],
    ["refund", t("ลูกค้ายังไม่ได้เงินคืน · {0}", { 0: count("refund_not_received") })],
    ["overdue", t("ร้านคืนเงินเกิน 24 ชม. · {0}", { 0: overdue?.length ?? 0 })],
    ["chat", t("แจ้งเนื้อหา · {0}", { 0: chats?.length ?? 0 })],
  ];
  const shown = tab === "overdue" || tab === "chat" ? [] : (list?.filter((d) => d.kind === KIND_OF[tab]) ?? []);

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
  return (
    <>
      <PageHead title={t("เรื่องร้องเรียนและธง")}>
        {tab !== "overdue" && (
          <div className="adm-pills sm" role="group" aria-label={t("สถานะเรื่อง")}>
            <button className={show === "open" ? "on" : ""} aria-pressed={show === "open"} onClick={() => setShow("open")}>
              {t("รอตัดสิน")}
            </button>
            <button className={show === "closed" ? "on" : ""} aria-pressed={show === "closed"} onClick={() => setShow("closed")}>
              {t("ปิดแล้ว")}
            </button>
          </div>
        )}
      </PageHead>
      <div className="adm-utabs" role="tablist" aria-label={t("ประเภทเรื่อง")}>
        {TABS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>
            {label}
          </button>
        ))}
      </div>
      <ErrorBox message={error} />
      {!list || !overdue || !chats ? (
        <Loading />
      ) : tab === "chat" ? (
        chats.length === 0 ? (
          <div className="empty">{show === "open" ? t("ไม่มีเรื่องที่รอตัดสิน") : t("ไม่มีเรื่องที่ปิดแล้ว")}</div>
        ) : (
          reportCards(chats)
        )
      ) : tab === "overdue" ? (
        overdue.length === 0 ? (
          <div className="empty">{t("ไม่มีร้านที่คืนเงินเกินกำหนด")}</div>
        ) : (
          overdue.map((r) => (
            <section key={r.id} className="adm-card">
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
          ))
        )
      ) : shown.length === 0 ? (
        <div className="empty">{show === "open" ? t("ไม่มีเรื่องที่รอตัดสิน") : t("ไม่มีเรื่องที่ปิดแล้ว")}</div>
      ) : (
        shown.map((d) => {
          const pay = d.kind === "payment_not_received";
          const open = d.status === "open";
          const [outcome, tone] = OUTCOME[d.status];
          return (
            <section key={d.id} className="adm-card" style={{ gap: 16 }}>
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
                        run(
                          d.id,
                          () => resolveDispute(d.id, "ok", note[d.id] ?? "", t("เงินเข้าจริง: ปลดธงลูกค้า และนับว่าร้านแจ้งผิด?")),
                          t("ปิดเรื่อง #{0} แล้ว", { 0: d.code })
                        )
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
        })
      )}
    </>
  );
}
