/** รีวิวของร้านบนมือถือ: สรุปดาว ป้ายกรอง รายการ · ใช้ทั้งแผ่นรีวิวในหน้าร้านและหน้ารายละเอียดร้าน · เหมือน iOS Views/ShopInfo.swift
 * ป้ายที่เลือกและรีวิวที่โหลดแล้วจำไว้ต่อร้าน: ลากแผ่นขึ้นเป็นหน้ารายละเอียดแล้วของเดิมไม่หาย */
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";
import { agoOf } from "@shared/ago.ts";
import { REVIEW_TAGS, REVIEW_TAG_LABEL, type ReviewTag } from "@shared/review-tags.ts";
import { Stars } from "@/components/Stars.tsx";
import { LoadError } from "@/components/ui.tsx";
import { locale, t } from "@/lib/i18n.ts";
import { reducedMotion, SkeletonList } from "@/lib/motion.tsx";
import { fetchRecent, last } from "@/lib/recent.ts";
import { ReportReview } from "@/features/customer/pages/ShopPage.tsx";
import { PhIcon } from "./kit.tsx";

export type ShopReview = {
  id?: string;
  rating: number;
  body: string;
  tags?: ReviewTag[];
  reply: string | null;
  team_reply?: string | null;
  created_at: number;
  name: string;
  menu?: string | null;
  menu_more?: number;
};
export type ShopReviewsData = {
  reviews: ShopReview[];
  summary: { stars: number[]; tags: Partial<Record<ReviewTag, number>> };
  recommended: { id: string; reviews: number }[];
};

const picked = new Map<string, ReviewTag | null>();
const pathOf = (shopId: string, tag: ReviewTag | null) => `/shops/${shopId}/reviews${tag ? `?tag=${tag}` : ""}`;

export function useShopReviews(shopId: string) {
  const [tag, setTag] = useState<ReviewTag | null>(() => picked.get(shopId) ?? null);
  const [data, setData] = useState<ShopReviewsData | null>(() => last<ShopReviewsData>(pathOf(shopId, tag)));
  const [error, setError] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  useEffect(() => {
    let alive = true;
    const old = last<ShopReviewsData>(pathOf(shopId, tag));
    if (old) setData(old);
    fetchRecent<ShopReviewsData>(pathOf(shopId, tag)).then(
      (d) => alive && (setData(d), setError(null)),
      (e) => alive && setError(e.message)
    );
    return () => {
      alive = false;
    };
  }, [shopId, tag, round]);
  const pick = (k: ReviewTag | null) => {
    picked.set(shopId, k);
    setTag(k);
  };
  return { tag, pick, data, error, retry: () => setRound((n) => n + 1) };
}

/** เดือนนี้ = วันที่ · เก่ากว่านั้น = กี่วัน กี่เดือน กี่ปีที่แล้ว */
export function reviewDate(sec: number): string {
  const a = agoOf(sec, Math.floor(Date.now() / 1000));
  if (a.unit === "day") return t("{n} วันที่แล้ว", { n: a.n });
  if (a.unit === "month") return t("{n} เดือนที่แล้ว", { n: a.n });
  if (a.unit === "year") return t("{n} ปีที่แล้ว", { n: a.n });
  return new Date(sec * 1000).toLocaleDateString(locale(), { day: "numeric", month: "short" });
}

export function ReviewBoard({ rating, count, state }: { rating: number | null; count: number; state: ReturnType<typeof useShopReviews> }) {
  const { tag, pick, data, error, retry } = state;
  if (!count) return <p className="ph-sub">{t("ร้านนี้ยังไม่มีรีวิว")}</p>;
  if (!data) return error ? <LoadError message={error} onRetry={retry} /> : <SkeletonList rows={3} label={t("กำลังโหลด…")} />;
  const total = data.summary.stars.reduce((a, b) => a + b, 0);
  const tags = REVIEW_TAGS.filter((k) => data.summary.tags[k]);
  return (
    <div className="ph-reviews">
      <div className="rv-sum">
        <span className="avg">
          <strong>{rating?.toFixed(1)}</strong>
          <small>{t("{0} รีวิว", { 0: count })}</small>
        </span>
        <ul className="rv-bars" aria-label={t("จำนวนรีวิวแต่ละดาว")}>
          {[5, 4, 3, 2, 1].map((n) => {
            const k = data.summary.stars[n - 1] ?? 0;
            return (
              <li key={n} aria-label={t("{0} ดาว {1} รีวิว", { 0: n, 1: k })}>
                <span>{n}</span>
                <i>
                  <b style={{ width: `${total ? (k / total) * 100 : 0}%` }} />
                </i>
                <span>{k}</span>
              </li>
            );
          })}
        </ul>
      </div>
      {tags.length > 0 && (
        <div className="ph-chips scroll thin" role="group" aria-label={t("กรองรีวิว")}>
          <button type="button" aria-pressed={!tag} onClick={() => pick(null)}>
            {t("ทั้งหมด")}
          </button>
          {tags.map((k) => (
            <button key={k} type="button" aria-pressed={tag === k} onClick={() => pick(tag === k ? null : k)}>
              {t(REVIEW_TAG_LABEL[k])} {data.summary.tags[k]}
            </button>
          ))}
        </div>
      )}
      {data.reviews.map((r, i) => (
        <article key={r.id ?? i}>
          <div className="top">
            <Stars value={r.rating} size={17} />
            <span>
              {r.name} · {reviewDate(r.created_at)}
            </span>
          </div>
          {!!r.tags?.length && (
            <div className="tags">
              {r.tags.map((k) => (
                <span key={k}>{t(REVIEW_TAG_LABEL[k])}</span>
              ))}
            </div>
          )}
          {r.menu && <small>{r.menu_more ? t("{0} และอีก {1} เมนู", { 0: r.menu, 1: r.menu_more }) : r.menu}</small>}
          {r.body && <p>{r.body}</p>}
          {r.reply && (
            <p className="reply">
              {t("ร้านตอบ:")} {r.reply}
            </p>
          )}
          {r.team_reply && (
            <p className="reply">
              {t("ทีมงานกินแถวนี้ตอบ:")} {r.team_reply}
            </p>
          )}
          {r.id && <ReportReview id={r.id} hasReply={!!r.reply} />}
        </article>
      ))}
    </div>
  );
}

const UP = 90;
const DOWN = 110;
/** แผ่นเปิดครึ่งจอ: ขอบบนห่างจากบนจอเท่านี้ (ตรงกับ --rev-gap ใน phone.css) */
const GAP = 120;

/** ตำแหน่งรีวิวบนจอตอนแผ่นเต็มจอ: หน้ารายละเอียดเปิดมาแล้ววางรีวิวไว้ที่เดียวกันพอดี */
let landing: number | null = null;
export const takeLanding = () => {
  const y = landing;
  landing = null;
  return y;
};

/** แผ่นค้างเป็นภาพทับหน้าใหม่แล้วจางออก จึงเห็นเป็นการเคลื่อนไหวเดียว */
function leaveGhost(el: HTMLElement) {
  const ghost = el.cloneNode(true) as HTMLElement;
  const body = el.querySelector<HTMLElement>(".body");
  ghost.setAttribute("aria-hidden", "true");
  ghost.removeAttribute("role");
  ghost.inert = true;
  ghost.style.animation = "none";
  const wrap = document.createElement("div");
  wrap.className = "cust";
  wrap.appendChild(Object.assign(document.createElement("div"), { className: "ph ph-revwrap" }));
  wrap.firstElementChild!.appendChild(ghost);
  document.body.appendChild(wrap);
  ghost.querySelector(".body")?.scrollTo(0, body?.scrollTop ?? 0);
  const gone = () => wrap.remove();
  ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, delay: 60, easing: "ease-in-out", fill: "both" }).onfinish = gone;
  setTimeout(gone, 1000);
}

/** แผ่นรีวิว: ลากขึ้นสุด = onFull (กลายเป็นหน้ารายละเอียดร้าน) · ลากลง กด X หรือ Esc = ปิด */
export function ReviewSheet({
  shopId,
  rating,
  count,
  onClose,
  onFull,
}: {
  shopId: string;
  rating: number | null;
  count: number;
  onClose: () => void;
  onFull: () => void;
}) {
  const state = useShopReviews(shopId);
  const sheet = useRef<HTMLDivElement>(null);
  const closer = useRef<HTMLButtonElement>(null);
  const [end, setEnd] = useState<"" | "close" | "full">("");
  const ended = useRef(false);
  const finish = (how: "close" | "full") => {
    if (ended.current) return;
    ended.current = true;
    setEnd(how);
    sheet.current?.style.removeProperty("--p");
    setTimeout(
      () => {
        if (how === "close") return onClose();
        landing = sheet.current?.querySelector(".ph-reviews")?.getBoundingClientRect().top ?? null;
        if (sheet.current && !reducedMotion()) leaveGhost(sheet.current);
        onFull();
      },
      reducedMotion() ? 0 : 240
    );
  };
  const act = useRef(finish);
  act.current = finish;
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    closer.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") act.current("close");
      if (e.key !== "Tab" || !sheet.current) return;
      const all = [...sheet.current.querySelectorAll<HTMLElement>("button:not(:disabled), a[href]")];
      const edge = e.shiftKey ? all[0] : all.at(-1);
      if (document.activeElement === edge) {
        e.preventDefault();
        (e.shiftKey ? all.at(-1) : all[0])?.focus();
      }
    };
    document.addEventListener("keydown", key);
    const over = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", key);
      document.body.style.overflow = over;
      back?.focus?.({ preventScroll: true });
    };
  }, []);

  // ลากด้วยนิ้วหรือเมาส์จากตรงไหนของแผ่นก็ได้ · แตะปุ่มยังเป็นการแตะปกติ เพราะเริ่มลากเมื่อขยับเกิน 8
  const drag = useRef<{ y: number; x: number; at: number; on: boolean } | null>(null);
  const move = (dy: number | null) => {
    const el = sheet.current;
    if (!el) return;
    el.style.transition = dy == null ? "" : "none";
    el.style.transform = dy == null ? "" : `translateY(${Math.max(0, GAP + dy)}px)`;
    // 0 = ครึ่งจอ 1 = เต็มจอ: หัวข้อและมุมโค้งเปลี่ยนตามนิ้ว
    if (dy == null) el.style.removeProperty("--p");
    else el.style.setProperty("--p", String(Math.min(1, Math.max(0, -dy / GAP))));
  };
  // ฟังที่ window เพราะนิ้วเลื่อนพ้นขอบแผ่นได้ตั้งแต่ขยับแรก
  const down = (e: ReactPointerEvent) => {
    if (e.button || ended.current) return;
    drag.current = { y: e.clientY, x: e.clientX, at: e.timeStamp, on: false };
    const stop = new AbortController();
    const go = (e: PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      const dy = e.clientY - d.y;
      if (!d.on) {
        const dx = Math.abs(e.clientX - d.x);
        if (dx > 8 && dx > Math.abs(dy)) return stop.abort();
        if (Math.abs(dy) < 8) return;
        d.on = true;
      }
      move(dy);
    };
    const up = (e: PointerEvent) => {
      const d = drag.current;
      stop.abort();
      drag.current = null;
      if (!d?.on) return;
      // ลากแล้วปล่อยบนปุ่ม ต้องไม่นับเป็นการแตะปุ่ม
      window.addEventListener("click", (c) => c.stopPropagation(), { capture: true, once: true });
      setTimeout(() => window.dispatchEvent(new Event("click")));
      const dy = e.clientY - d.y;
      const fast = Math.abs(dy) > 30 && Math.abs(dy) / Math.max(1, e.timeStamp - d.at) > 0.6;
      move(null);
      if (dy < -UP || (fast && dy < 0)) finish("full");
      else if (dy > DOWN || (fast && dy > 0)) finish("close");
    };
    const on = { signal: stop.signal };
    window.addEventListener("pointermove", go, on);
    window.addEventListener("pointerup", up, on);
    window.addEventListener("pointercancel", () => (stop.abort(), (drag.current = null), move(null)), on);
  };

  return createPortal(
    <div className="cust">
      <div className="ph ph-revwrap">
        <div className={`sheet-backdrop${end ? " leaving" : ""}`} onClick={() => finish("close")} aria-hidden="true" />
        <div ref={sheet} className={`ph-revsheet ${end}`} role="dialog" aria-modal="true" aria-label={t("รีวิว")} onPointerDown={down}>
          <button type="button" className="grab" aria-label={t("ขยายเป็นหน้ารายละเอียดร้าน")} onClick={() => finish("full")} />
          <div className="head">
            <h2>{t("รีวิว")}</h2>
            <span className="next" aria-hidden="true">
              {t("รายละเอียดร้าน")}
            </span>
            <button ref={closer} type="button" className="ph-round" aria-label={t("ปิด")} onClick={() => finish("close")}>
              <PhIcon name="close" size={20} />
            </button>
          </div>
          <div className="body">
            <ReviewBoard rating={rating} count={count} state={state} />
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
