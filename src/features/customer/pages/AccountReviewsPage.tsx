/** รีวิวของฉัน: ออเดอร์ที่รอให้คะแนน (แตะดาวเปิดแผ่นเขียนรีวิว) + รีวิวที่เขียนแล้ว (แก้/ลบได้ภายใน 7 วันหลังรีวิว) */
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api.ts";
import { Link, navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { StarPicker, Stars } from "@/components/Stars.tsx";
import { ReviewTagPicker, ReviewTags } from "@/components/ReviewTags.tsx";
import type { ReviewTag } from "@shared/review-tags.ts";
import { TabBar } from "@/features/customer/components/TabBar.tsx";
import { toast } from "@/lib/motion.tsx";
import { locale, t } from "@/lib/i18n.ts";

const PATH = "/account/reviews";
const EDIT_DAYS = 7;

type Pending = { order_id: string; code: string; completed_at: number; shop_id: string; shop_name: string; items: string | null };
type Written = {
  order_id: string;
  rating: number;
  body: string | null;
  tags?: ReviewTag[];
  reply: string | null;
  replied_at: number | null;
  created_at: number;
  edited_at: number | null;
  shop_id: string;
  shop_name: string;
  items: string | null;
  editable: boolean;
};
type Data = { pending: Pending[]; written: Written[]; shown_as: string | null };
/** แผ่นล่าง: เขียนใหม่ (จากรายการรอให้คะแนน) / แก้ / ยืนยันลบ */
type Sheet = { kind: "new"; order: Pending; rating: number } | { kind: "edit"; review: Written } | { kind: "delete"; review: Written };

const STAR = "m12 3.8 2.5 5.1 5.6.8-4 3.9.9 5.6-5-2.6-5 2.6.9-5.6-4-3.9 5.6-.8z";

function SubHead({ title }: { title: string }) {
  return (
    <header className="ac3-head">
      <Link href="/account" className="ac3-back">
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m15 5-7 7 7 7" />
        </svg>
        <span>{t("บัญชี")}</span>
      </Link>
      <h1>{title}</h1>
      <span aria-hidden="true" />
    </header>
  );
}

function shortDate(sec: number) {
  const d = new Date(sec * 1000);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString(locale(), { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) });
}

/** "กินวันนี้" / "กินเมื่อวาน" / วันที่ */
function ateWhen(sec: number) {
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((day(new Date()) - day(new Date(sec * 1000))) / 86400000);
  if (diff <= 0) return t("กินวันนี้");
  if (diff === 1) return t("กินเมื่อวาน");
  return shortDate(sec);
}

/** ชื่อที่ร้านและคนอื่นเห็นในรีวิว: ชื่อแรก + อักษรแรกของนามสกุล (เหมือน shortName ฝั่งเซิร์ฟเวอร์) */
function shortName(name: string) {
  const parts = (name || "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "";
  return parts.length > 1 ? `${parts[0]} ${[...parts[1]][0]}.` : parts[0];
}

const initial = (name: string) => [...name.trim()][0] ?? "?";

export default function AccountReviewsPage() {
  const { me } = useSession();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const signedIn = Boolean(me?.user);

  const load = useCallback(
    () =>
      api<Data>("/account/reviews")
        .then((d) => {
          setData(d);
          setError(null);
        })
        .catch((e) => setError(e.message)),
    []
  );

  useEffect(() => {
    if (me && !me.user) navigate(`/login?next=${encodeURIComponent(PATH)}`, true);
  }, [me]);
  useEffect(() => {
    if (signedIn) load();
  }, [signedIn, load]);

  if (!me?.user) return <Loading />;

  const done = (msg: string) => {
    setSheet(null);
    toast(msg);
    load();
  };
  const publicName = data?.shown_as || shortName(me.user.name);

  return (
    <div className="phone ac3 ac3-reviews">
      <SubHead title={t("รีวิวของฉัน")} />
      <div className="phone-body" style={{ gap: 10 }}>
        <ErrorBox message={error} />
        {!data ? (
          !error && <Loading />
        ) : (
          <>
            {data.pending.length > 0 && (
              <section className="stack" style={{ gap: 10 }} aria-labelledby="ac3-rv-pending">
                <h2 id="ac3-rv-pending" className="ac3-label">
                  {t("รอให้คะแนน ({0})", { 0: data.pending.length })}
                </h2>
                {data.pending.map((p) => (
                  <div key={p.order_id} className="ac3-card">
                    <div className="ac3-rv-head">
                      <span className="ac3-rv-thumb" aria-hidden="true">
                        {initial(p.shop_name)}
                      </span>
                      <span className="ac3-rv-text">
                        <strong>{p.shop_name}</strong>
                        <span className="ac3-rv-meta">
                          {ateWhen(p.completed_at)} · #{p.code}
                        </span>
                      </span>
                    </div>
                    <div className="ac3-quick-stars" role="group" aria-label={t("ให้คะแนน {0}", { 0: p.shop_name })}>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button key={n} type="button" aria-label={t("{n} ดาว", { n })} onClick={() => setSheet({ kind: "new", order: p, rating: n })}>
                          <svg
                            width="26"
                            height="26"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.6"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <path d={STAR} />
                          </svg>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </section>
            )}
            <section className="stack" style={{ gap: 10 }} aria-labelledby="ac3-rv-written">
              <h2 id="ac3-rv-written" className="ac3-label">
                {t("รีวิวที่เขียนแล้ว")}
              </h2>
              {data.written.length === 0 ? (
                <div className="ac3-empty">
                  <strong>{t("ยังไม่มีรีวิว")}</strong>
                  <span className="ac3-sub">{t("รีวิวได้ภายใน 7 วันหลังได้รับอาหาร ร้านอ่านและตอบกลับได้")}</span>
                </div>
              ) : (
                data.written.map((r) => (
                  <article key={r.order_id} className="ac3-card" aria-label={t("รีวิวร้าน {0}", { 0: r.shop_name })}>
                    <div className="ac3-rv-head written">
                      <span className="ac3-rv-thumb" aria-hidden="true">
                        {initial(r.shop_name)}
                      </span>
                      <span className="ac3-rv-text">
                        <strong>{r.shop_name}</strong>
                        <span className="ac3-rv-meta">
                          <Stars value={r.rating} size={13} />
                          <span>{shortDate(r.created_at)}</span>
                          {r.edited_at && <span>· {t("แก้ไขแล้ว")}</span>}
                        </span>
                      </span>
                      {r.editable && (
                        <button
                          type="button"
                          className="ac3-icon-btn"
                          aria-label={t("แก้ไขรีวิว {0}", { 0: r.shop_name })}
                          onClick={() => setSheet({ kind: "edit", review: r })}
                        >
                          <svg
                            width="18"
                            height="18"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <path d="M4 20h4L19 9l-4-4L4 16z" />
                          </svg>
                        </button>
                      )}
                    </div>
                    {!!r.tags?.length && (
                      <div className="ac3-rv-body">
                        <ReviewTags tags={r.tags} />
                      </div>
                    )}
                    {r.body ? <div className="ac3-rv-body">{r.body}</div> : <div className="ac3-rv-end" />}
                    {r.reply && (
                      <div className="ac3-rv-reply">
                        <b>{t("ร้านตอบ:")}</b> {r.reply}
                      </div>
                    )}
                  </article>
                ))
              )}
            </section>
            <p className="ac3-foot">
              {publicName ? t("รีวิวแสดงชื่อแบบย่อ “{0}” แก้หรือลบได้ภายใน 7 วันหลังรีวิว", { 0: publicName }) : t("รีวิวแสดงชื่อแบบย่อของคุณ แก้หรือลบได้ภายใน 7 วันหลังรีวิว")}
            </p>
          </>
        )}
      </div>
      <TabBar active="account" />
      {sheet?.kind === "new" && (
        <WriteSheet
          key={sheet.order.order_id}
          orderId={sheet.order.order_id}
          shopName={sheet.order.shop_name}
          items={sheet.order.items}
          rating={sheet.rating}
          body=""
          onClose={() => setSheet(null)}
          onDone={() => done(t("ส่งรีวิวแล้ว ขอบคุณที่บอกร้าน"))}
        />
      )}
      {sheet?.kind === "edit" && (
        <WriteSheet
          key={sheet.review.order_id}
          orderId={sheet.review.order_id}
          shopName={sheet.review.shop_name}
          items={sheet.review.items}
          rating={sheet.review.rating}
          tags={sheet.review.tags}
          body={sheet.review.body ?? ""}
          editUntil={sheet.review.created_at + EDIT_DAYS * 86400}
          onClose={() => setSheet(null)}
          onDone={() => done(t("บันทึกรีวิวแล้ว"))}
          onDelete={() => setSheet({ kind: "delete", review: sheet.review })}
        />
      )}
      {sheet?.kind === "delete" && (
        <DeleteSheet review={sheet.review} onClose={() => setSheet({ kind: "edit", review: sheet.review })} onDone={() => done(t("ลบรีวิวแล้ว"))} />
      )}
    </div>
  );
}

/** ปิดด้วย Esc · คืนโฟกัสให้ปุ่มที่เปิด */
function useSheetKeys(onClose: () => void, busy: boolean) {
  const opener = useRef<Element | null>(document.activeElement);
  useEffect(() => {
    const back = opener.current;
    return () => {
      if (back instanceof HTMLElement && back.isConnected) back.focus();
    };
  }, []);
  return (e: React.KeyboardEvent) => {
    if (e.key === "Escape" && !busy) {
      e.stopPropagation();
      onClose();
    }
  };
}

function WriteSheet({
  orderId,
  shopName,
  items,
  rating: initialRating,
  tags: initialTags = [],
  body: initialBody,
  editUntil,
  onClose,
  onDone,
  onDelete,
}: {
  orderId: string;
  shopName: string;
  items: string | null;
  rating: number;
  tags?: ReviewTag[];
  body: string;
  /** มี = แก้รีวิวเดิม (PATCH) · ไม่มี = รีวิวใหม่ (POST) */
  editUntil?: number;
  onClose: () => void;
  onDone: () => void;
  onDelete?: () => void;
}) {
  const editing = editUntil != null;
  const [rating, setRating] = useState(initialRating);
  const [tags, setTags] = useState(initialTags);
  const [body, setBody] = useState(initialBody);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const onKey = useSheetKeys(onClose, busy);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!rating) return setError("เลือกดาว 1–5");
    setBusy(true);
    setError(null);
    try {
      await api(`/orders/${orderId}/review`, { method: editing ? "PATCH" : "POST", json: { rating, body: body.trim(), tags } });
      onDone();
    } catch (err: any) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <>
      <div className="sheet-backdrop" onClick={() => !busy && onClose()} aria-hidden="true" />
      <form className="sheet bottom-sheet ac3-sheet" role="dialog" aria-modal="true" aria-labelledby="ac3-rv-title" onSubmit={send} onKeyDown={onKey}>
        <span className="sheet-handle" aria-hidden="true" />
        <div className="stack" style={{ gap: 2 }}>
          <h2 id="ac3-rv-title">{editing ? t("แก้ไขรีวิว") : t("รีวิวร้าน")}</h2>
          <span className="ac3-sub">
            {shopName}
            {items ? ` · ${items}` : ""}
          </span>
        </div>
        <StarPicker value={rating} onChange={setRating} />
        <ReviewTagPicker value={tags} onChange={setTags} />
        <label className="field">
          <span>{t("เล่าให้ร้านฟังสั้น ๆ (ไม่บังคับ)")}</span>
          <textarea className="input" rows={3} maxLength={300} value={body} autoFocus onChange={(e) => setBody(e.target.value)} />
          <span className="ac3-hint" style={{ alignSelf: "flex-end" }} aria-live="polite">
            {body.length}/300
          </span>
        </label>
        {editing && <span className="ac3-hint">{t("แก้หรือลบได้ถึง {0}", { 0: shortDate(editUntil) })}</span>}
        <ErrorBox message={error} />
        <button type="submit" className="btn primary block" disabled={busy || !rating}>
          {busy ? t("กำลังส่ง…") : editing ? t("บันทึกการแก้ไข") : t("ส่งรีวิว")}
        </button>
        {onDelete && (
          <button type="button" className="ac3-danger-link" disabled={busy} onClick={onDelete}>
            {t("ลบรีวิวนี้")}
          </button>
        )}
        <button type="button" className="btn block text-muted" disabled={busy} onClick={onClose}>
          {t("ยกเลิก")}
        </button>
      </form>
    </>
  );
}

function DeleteSheet({ review, onClose, onDone }: { review: Written; onClose: () => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const onKey = useSheetKeys(onClose, busy);
  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await api(`/orders/${review.order_id}/review`, { method: "DELETE" });
      onDone();
    } catch (e: any) {
      setError(e.message);
      setBusy(false);
    }
  }
  return (
    <>
      <div className="sheet-backdrop" onClick={() => !busy && onClose()} aria-hidden="true" />
      <div
        className="sheet bottom-sheet ac3-sheet"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="ac3-rvdel-q"
        aria-describedby="ac3-rvdel-d"
        onKeyDown={onKey}
      >
        <span className="sheet-handle" aria-hidden="true" />
        <h2 id="ac3-rvdel-q">{t("ลบรีวิวร้าน {0}?", { 0: review.shop_name })}</h2>
        <span id="ac3-rvdel-d" style={{ fontSize: 14, color: "var(--ink-2)", lineHeight: 1.6 }}>
          {t("รีวิวและคำตอบของร้านจะหายไป และคะแนนร้านคำนวณใหม่")}
        </span>
        <ErrorBox message={error} />
        <button type="button" className="btn block xl danger-solid" disabled={busy} onClick={remove}>
          {t("ลบรีวิว")}
        </button>
        <button type="button" className="btn block xl text-muted" disabled={busy} onClick={onClose} autoFocus>
          {t("ยกเลิก")}
        </button>
      </div>
    </>
  );
}
