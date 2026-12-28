import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { useOnShopLive } from "@/features/shop/live.ts";
import { fetchRecent, last } from "@/lib/recent.ts";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { Stars } from "@/components/Stars.tsx";
import { getLang, t, locale } from "@/lib/i18n.ts";
import { REVIEW_TAG_LABEL, type ReviewTag } from "@shared/review-tags.ts";
import { shopAsk } from "@/features/shop/components/ShopAsk.tsx";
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
    try {
      await api(`/shop/reviews/${id}/reply`, { method: "POST", json: { reply: draft[id] ?? "" } });
      setDraft({ ...draft, [id]: "" });
      load();
    } catch (e: any) {
      setError(e.message);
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
  return (
    <div className="stack shop-reviews" style={{ gap: 16, maxWidth: 760 }}>
      <div className="row between wrap">
        <h1 style={{ fontSize: 26 }}>{t("รีวิวจากลูกค้า")}</h1>
        {data.rating != null && (
          <span className="row" style={{ gap: 8 }}>
            <Stars value={data.rating} size={20} />
            <strong>{data.rating.toFixed(1)}</strong>
            <span className="small muted">{t("{n} รีวิว", { n: data.rating_count })}</span>
          </span>
        )}
      </div>
      <ErrorBox message={error} />
      {data.reviews.length === 0 && <div className="empty">{t("ยังไม่มีรีวิว ลูกค้ารีวิวได้หลังได้รับอาหาร")}</div>}
      {data.reviews.map((r) => (
        <div key={r.order_id} className="card stack" style={{ gap: 6 }}>
          <div className="row between">
            <Stars value={r.rating} size={16} />
            <span className="small muted">
              {r.name} · #{r.code} · {new Date(r.created_at * 1000).toLocaleDateString(locale())}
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
          {r.body ? <span>{r.body}</span> : r.tags?.length ? null : <span className="small muted">{t("ไม่มีข้อความ")}</span>}
          {r.reply ? (
            <span className="small" style={{ background: "var(--bg-soft)", padding: "6px 10px", borderRadius: 8 }}>
              <b>{t("ร้านตอบ:")}</b> {r.reply}
            </span>
          ) : data.can_reply === false ? null : (
            <form
              className="chat-form"
              onSubmit={(e) => {
                e.preventDefault();
                reply(r.order_id);
              }}
            >
              <input
                className="input"
                maxLength={300}
                aria-label={t("ตอบลูกค้า")}
                placeholder={t("ตอบลูกค้า (ทุกคนเห็น)")}
                value={draft[r.order_id] ?? ""}
                onChange={(e) => setDraft({ ...draft, [r.order_id]: e.target.value })}
              />
              <button className="btn" disabled={!(draft[r.order_id] ?? "").trim()}>
                {t("ตอบ")}
              </button>
            </form>
          )}
          {r.team_reply && (
            <span className="small" style={{ background: "var(--bg-soft)", padding: "6px 10px", borderRadius: 8 }}>
              <b>{t("ทีมงานกินแถวนี้ตอบ:")}</b> {r.team_reply}
            </span>
          )}
          <button type="button" className="sa-flag" onClick={() => report(r)}>
            {t("แจ้งรีวิวนี้")}
          </button>
        </div>
      ))}
      <span className="small muted">{t("ลูกค้ารีวิวได้หลังได้รับอาหาร ภายใน 7 วัน · 1 ออเดอร์ 1 รีวิว · ร้านตอบได้ 1 ครั้ง")}</span>
    </div>
  );
}
