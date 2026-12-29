import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { useOnShopLive } from "@/features/shop/live.ts";
import { fetchRecent, last } from "@/lib/recent.ts";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { Stars } from "@/components/Stars.tsx";
import { t, locale } from "@/lib/i18n.ts";
import { REVIEW_TAG_LABEL, type ReviewTag } from "@shared/review-tags.ts";
import { shopAsk } from "@/features/shop/components/ShopAsk.tsx";
import { PintoEmpty } from "@/features/shop/components/Sheet.tsx";
import { toast } from "@/lib/motion.tsx";

type Review = {
  order_id: string;
  code: string;
  rating: number;
  body: string;
  tags?: ReviewTag[];
  reply: string | null;
  team_reply?: string | null;
  created_at: number;
  name: string;
};

export default function ReviewsPage() {
  const [data, setData] = useState<{ rating: number | null; rating_count: number; can_reply?: boolean; reviews: Review[] } | null>(() => last("/shop/reviews"));
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  /** null = ยังไม่ได้เลือกเอง: มีที่ยังไม่ตอบให้ขึ้นก่อน */
  const [tab, setTab] = useState<"todo" | "all" | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(
    () =>
      fetchRecent<any>("/shop/reviews")
        .then(setData)
        .catch((e) => setError(e.message)),
    []
  );
  useEffect(() => {
    load();
  }, [load]);
  useOnShopLive(load);

  async function reply(id: string) {
    setBusy(id);
    try {
      await api(`/shop/reviews/${id}/reply`, { method: "POST", json: { reply: draft[id] ?? "" } });
      setDraft((d) => ({ ...d, [id]: "" }));
      setError(null);
      await load();
      toast(t("ตอบแล้ว ลูกค้าเห็นใต้รีวิว"));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  }

  async function report(r: Review) {
    const a = await shopAsk({
      title: t("แจ้งรีวิวของ {0}", { 0: r.name }),
      body: t("แจ้งได้เฉพาะรีวิวที่หยาบคาย ไม่เกี่ยวกับร้าน หรือมีข้อมูลส่วนตัว ทีมงานตรวจก่อนซ่อน"),
      ok: t("ส่งให้ทีมงาน"),
      reason: { label: t("เหตุผล"), required: true, presets: [t("ข้อความหยาบคายหรือคุกคาม"), t("ไม่เกี่ยวกับร้านนี้"), t("มีข้อมูลส่วนตัว")] },
    });
    if (!a) return;
    try {
      await api(`/reviews/${r.order_id}/report`, { method: "POST", json: { reason: a.reason } });
      toast(t("ส่งแล้ว ทีมงานจะตรวจ"));
    } catch (e: any) {
      setError(e.message);
    }
  }

  if (!data) return error ? <ErrorBox message={error} /> : <Loading />;
  const canReply = data.can_reply !== false;
  const todo = data.reviews.filter((r) => !r.reply);
  const now = tab ?? (canReply && todo.length ? "todo" : "all");
  const shown = now === "todo" ? todo : data.reviews;
  const answered = data.reviews.length - todo.length;
  return (
    <div className="stack shop-reviews" style={{ gap: 14, maxWidth: 760 }}>
      <h1>{t("รีวิวจากลูกค้า")}</h1>
      <ErrorBox message={error} />
      {data.rating != null && (
        <section className="sa-card sa-score">
          <strong>{data.rating.toFixed(1)}</strong>
          <span className="txt">
            <Stars value={data.rating} size={20} />
            <span className="small muted">{t("จาก {n} รีวิว", { n: data.rating_count })}</span>
          </span>
          {data.reviews.length > 0 && (
            <span className={`sv2-pill ${todo.length ? "warn" : "ok"}`}>{t("ตอบแล้ว {0} จาก {1}", { 0: answered, 1: data.reviews.length })}</span>
          )}
        </section>
      )}
      {data.reviews.length > 0 && canReply && (
        <div className="sa-segs" role="tablist" aria-label={t("รีวิวที่แสดง")}>
          {(["todo", "all"] as const).map((k) => (
            <button key={k} type="button" role="tab" aria-selected={now === k} onClick={() => setTab(k)}>
              {k === "todo" ? t("ยังไม่ตอบ {0}", { 0: todo.length }) : t("ทั้งหมด {0}", { 0: data.reviews.length })}
            </button>
          ))}
        </div>
      )}
      {data.reviews.length === 0 && <PintoEmpty title={t("ยังไม่มีรีวิว")} sub={t("ลูกค้ารีวิวได้หลังได้รับอาหาร")} />}
      {data.reviews.length > 0 && shown.length === 0 && <PintoEmpty title={t("ตอบครบทุกรีวิวแล้ว")} />}
      {shown.map((r) => (
        <article key={r.order_id} className="card stack" style={{ gap: 8 }}>
          <div className="row between">
            <Stars value={r.rating} size={18} />
            <span className="small muted">
              {r.name} · #{r.code} · {new Date(r.created_at * 1000).toLocaleDateString(locale(), { day: "numeric", month: "short" })}
            </span>
          </div>
          {!!r.tags?.length && (
            <span className="row wrap" style={{ gap: 6 }}>
              {r.tags.map((k) => (
                <span key={k} className="sv2-pill gray">
                  {t(REVIEW_TAG_LABEL[k])}
                </span>
              ))}
            </span>
          )}
          {r.body ? <span className="say">{r.body}</span> : r.tags?.length ? null : <span className="small muted">{t("ไม่มีข้อความ")}</span>}
          {r.reply ? (
            <span className="answer">
              <b>{t("ร้านตอบ:")}</b> {r.reply}
            </span>
          ) : !canReply ? null : (
            <form
              className="stack"
              style={{ gap: 10 }}
              onSubmit={(e) => {
                e.preventDefault();
                reply(r.order_id);
              }}
            >
              <label className="field">
                {t("ตอบลูกค้า (ทุกคนเห็น)")}
                <textarea
                  className="input"
                  rows={2}
                  maxLength={300}
                  value={draft[r.order_id] ?? ""}
                  onChange={(e) => setDraft({ ...draft, [r.order_id]: e.target.value })}
                />
              </label>
              <div className="sv2-chips" role="group" aria-label={t("คำตอบสำเร็จรูป")}>
                {(r.rating >= 4 ? [t("ขอบคุณมากนะ"), t("ไว้มาอีกนะ")] : [t("ขอโทษด้วยนะ ร้านจะปรับให้ดีขึ้น"), t("ขอบคุณที่บอกนะ")]).map((x) => (
                  <button
                    key={x}
                    type="button"
                    onClick={() => setDraft((d) => ({ ...d, [r.order_id]: [d[r.order_id]?.trim(), x].filter(Boolean).join(" ").slice(0, 300) }))}
                  >
                    {x}
                  </button>
                ))}
              </div>
              <button className="sa-go" disabled={busy === r.order_id || !(draft[r.order_id] ?? "").trim()}>
                {t("ส่งคำตอบ")}
              </button>
            </form>
          )}
          {r.team_reply && (
            <span className="answer">
              <b>{t("ทีมงานกินแถวนี้ตอบ:")}</b> {r.team_reply}
            </span>
          )}
          <button type="button" className="sa-flag" onClick={() => report(r)}>
            {t("แจ้งรีวิวนี้")}
          </button>
        </article>
      ))}
      <span className="small muted">{t("ลูกค้ารีวิวได้หลังได้รับอาหาร ภายใน 7 วัน · 1 ออเดอร์ 1 รีวิว · ร้านตอบได้ 1 ครั้ง")}</span>
    </div>
  );
}
