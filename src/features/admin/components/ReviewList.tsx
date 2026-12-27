/** รีวิว: ใช้ทั้งหน้ารีวิวทุกร้านและแท็บรีวิวในหน้าร้าน (shop = เฉพาะร้านนี้) */
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api.ts";
import { Link } from "@/app/router.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { Stars } from "@/components/Stars.tsx";
import { t } from "@/lib/i18n.ts";
import { toast } from "@/lib/motion.tsx";
import { REVIEW_TAG_LABEL, type ReviewTag } from "@shared/review-tags.ts";
import { whenTH } from "../lib/format.ts";
import { Icon } from "./AdminLayout.tsx";
import { ask } from "./Ask.tsx";
import { Loading } from "./Skeleton.tsx";

export type Review = {
  id: string;
  shop_id: string;
  shop_name: string;
  name: string;
  rating: number;
  body: string;
  tags: ReviewTag[];
  reply: string | null;
  team_reply: string | null;
  created_at: number;
  hidden_at: number | null;
  hidden_note: string | null;
  report: string | null;
};
export type Rules = Record<"auto_hide" | "low_alert" | "shop_reply" | "report_alert", boolean>;
export type Summary = Record<"total" | "avg" | "week" | "week_before" | "answered" | "reported" | "hidden", number | null>;
export type Show = "all" | "reported" | "low" | "silent" | "hidden";

export function ReviewList({ shop, onSummary }: { shop?: string; onSummary?: (s: Summary, r: Rules) => void }) {
  const [show, setShow] = useState<Show>(() => (new URLSearchParams(location.search).get("show") === "reported" ? "reported" : "all"));
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Review[] | null>(null);
  const [more, setMore] = useState(false);
  const [sum, setSum] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reply, setReply] = useState<{ id: string; text: string } | null>(null);
  const seq = useRef(0);

  const load = useCallback(
    async (before?: number) => {
      const mine = ++seq.current;
      try {
        const p = new URLSearchParams({ show, q: q.trim(), shop: shop ?? "", before: before ? String(before) : "" });
        const r = await api<{ reviews: Review[]; more: boolean; summary: Summary | null; rules: Rules | null }>(`/admin/reviews?${p}`);
        if (mine !== seq.current) return;
        setRows((cur) => (before ? [...(cur ?? []), ...r.reviews] : r.reviews));
        setMore(r.more);
        if (r.summary) {
          setSum(r.summary);
          if (r.rules) onSummary?.(r.summary, r.rules);
        }
        setError(null);
      } catch (e: any) {
        if (mine === seq.current) setError(e.message);
      }
    },
    [show, q, shop]
  );
  // พิมพ์ค้นหา: รอหยุดพิมพ์ก่อนค่อยถาม
  useEffect(() => {
    const id = setTimeout(() => load(), q ? 300 : 0);
    return () => clearTimeout(id);
  }, [load]);

  async function act(path: string, json: unknown, done: string) {
    try {
      await api(path, { method: "POST", json });
      toast(done);
      setReply(null);
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  }
  async function hide(r: Review) {
    if (r.hidden_at) return act(`/admin/reviews/${r.id}/hide`, { hide: false }, t("แสดงรีวิวแล้ว"));
    const a = await ask({
      title: t("ซ่อนรีวิวของ {0}?", { 0: r.name }),
      body: t("ไม่มีใครเห็นและไม่นับดาว เอากลับมาแสดงได้"),
      reason: { label: t("จดเหตุผลไว้ (แอดมินเห็นกันเอง)"), required: false },
      ok: t("ซ่อน"),
    });
    if (a) act(`/admin/reviews/${r.id}/hide`, { hide: true, note: a.reason }, t("ซ่อนรีวิวแล้ว"));
  }
  async function remove(r: Review) {
    const a = await ask({
      title: t("ลบรีวิวของ {0} ถาวร?", { 0: r.name }),
      body: t("เอากลับมาไม่ได้ และลูกค้ารีวิวออเดอร์นี้ซ้ำไม่ได้ ถ้าไม่แน่ใจให้ซ่อนแทน"),
      reason: { label: t("เหตุผล (ลูกค้าจะเห็น)") },
      ok: t("ลบถาวร"),
      danger: true,
    });
    if (a) act(`/admin/reviews/${r.id}/delete`, { note: a.reason }, t("ลบรีวิวแล้ว"));
  }
  const FILTERS: [Show, string, number?][] = [
    ["all", t("ทั้งหมด")],
    ["reported", t("ถูกรายงาน"), shop ? undefined : (sum?.reported ?? undefined)],
    ["low", t("1 ถึง 2 ดาว")],
    ["silent", t("ยังไม่มีคนตอบ")],
    ["hidden", t("ซ่อนอยู่"), shop ? undefined : (sum?.hidden ?? undefined)],
  ];
  return (
    <section className="stack" style={{ gap: 12 }}>
      <div className="adm-filterbar">
        <label className="adm-bigsearch sm">
          <Icon name="search" size={20} />
          <input
            type="search"
            value={q}
            aria-label={t("ค้นหารีวิว")}
            placeholder={shop ? t("ชื่อลูกค้า หรือคำในรีวิว") : t("ชื่อร้าน ชื่อลูกค้า หรือคำในรีวิว")}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <div className="adm-chips" role="group" aria-label={t("กรองรีวิว")}>
          {FILTERS.map(([k, label, c]) => (
            <button key={k} type="button" aria-pressed={show === k} onClick={() => setShow(k)}>
              {label}
              {c ? <span>{c}</span> : null}
            </button>
          ))}
        </div>
      </div>
      <ErrorBox message={error} />
      {!rows ? (
        !error && <Loading kind="table" />
      ) : !rows.length ? (
        <div className="empty">{q ? t("ไม่พบรีวิวที่ตรงกับคำค้น") : t("ไม่มีรีวิวในกลุ่มนี้")}</div>
      ) : (
        <ul className="adm-reviews">
          {rows.map((r) => (
            <li key={r.id}>
              <div className="head">
                <div>
                  <span>
                    <strong>{r.name}</strong> {!shop && <Link href={`/admin/shop/${r.shop_id}?tab=reviews`}>{r.shop_name}</Link>}{" "}
                    <span className="adm-muted">· {whenTH(r.created_at)}</span>
                  </span>
                  <Stars value={r.rating} size={18} />
                </div>
                <div className="adm-actions" style={{ gap: 6 }}>
                  {!r.hidden_at && (
                    <button type="button" className="btn sm" onClick={() => setReply(reply?.id === r.id ? null : { id: r.id, text: r.team_reply ?? "" })}>
                      {r.team_reply ? t("แก้คำตอบ") : t("ตอบกลับ")}
                    </button>
                  )}
                  <button type="button" className="btn sm" onClick={() => hide(r)}>
                    {r.hidden_at ? t("แสดง") : t("ซ่อน")}
                  </button>
                  <button type="button" className="btn sm danger" onClick={() => remove(r)}>
                    {t("ลบ")}
                  </button>
                </div>
              </div>
              {r.tags.length > 0 && <span className="adm-muted">{r.tags.map((k) => t(REVIEW_TAG_LABEL[k])).join(" · ")}</span>}
              {r.body && <p>{r.body}</p>}
              {r.report && (
                <div className="adm-note warn">
                  <span>{t("มีคนแจ้ง: {0}", { 0: r.report })}</span>
                  <button type="button" className="adm-link-btn" onClick={() => act(`/admin/reviews/${r.id}/keep`, {}, t("ปิดเรื่องแล้ว รีวิวอยู่ต่อ"))}>
                    {t("ไม่ผิดกติกา")}
                  </button>
                </div>
              )}
              {r.hidden_at && (
                <div className="adm-note">
                  {t("ซ่อนอยู่")}
                  {r.hidden_note ? ` · ${t(r.hidden_note)}` : ""}
                </div>
              )}
              {r.reply && (
                <blockquote>
                  <strong>{t("ร้านตอบ")}</strong>
                  {r.reply}
                </blockquote>
              )}
              {r.team_reply && reply?.id !== r.id && (
                <blockquote>
                  <strong>{t("ทีมงานกินแถวนี้ตอบ")}</strong>
                  {r.team_reply}
                </blockquote>
              )}
              {reply?.id === r.id && (
                <form
                  className="an-reveal stack"
                  style={{ gap: 8 }}
                  onSubmit={(e) => {
                    e.preventDefault();
                    act(`/admin/reviews/${r.id}/reply`, { reply: reply.text }, reply.text.trim() ? t("ตอบแล้ว") : t("เอาคำตอบออกแล้ว"));
                  }}
                >
                  <label className="field">
                    {t("ตอบในชื่อ ทีมงานกินแถวนี้ (ทุกคนเห็น)")}
                    <textarea
                      className="input"
                      rows={2}
                      maxLength={300}
                      autoFocus
                      value={reply.text}
                      onChange={(e) => setReply({ id: r.id, text: e.target.value })}
                    />
                  </label>
                  <div className="adm-actions">
                    <button className="btn primary sm" disabled={!reply.text.trim() && !r.team_reply}>
                      {reply.text.trim() || !r.team_reply ? t("ส่งคำตอบ") : t("เอาคำตอบออก")}
                    </button>
                    <button type="button" className="btn sm" onClick={() => setReply(null)}>
                      {t("ยกเลิก")}
                    </button>
                  </div>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
      {more && rows && (
        <button type="button" className="btn" style={{ alignSelf: "center" }} onClick={() => load(rows[rows.length - 1].created_at)}>
          {t("ดูเพิ่ม")}
        </button>
      )}
    </section>
  );
}
