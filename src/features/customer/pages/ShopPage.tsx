import { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import { track } from "@/lib/funnel.ts";
import { api } from "@/lib/api.ts";
import { fetchRecent, last } from "@/lib/recent.ts";
import { lineKey, parseLineKey, useCart } from "@/lib/cart.ts";
import { distanceTo, useMyLocation } from "@/lib/location.ts";
import { type OptGroup } from "@shared/menu.ts";
import { ItemSheet } from "@/features/customer/components/ItemSheet.tsx";
import { Link, navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { BackBar, LoadError, Loading } from "@/components/ui.tsx";
import { Stars } from "@/components/Stars.tsx";
import { ReviewTags } from "@/components/ReviewTags.tsx";
import type { ReviewTag } from "@shared/review-tags.ts";
import { DAY_EN, DAY_TH, currentSlot, fmtMinute, slotsText, type Hours } from "@shared/hours.ts";
import { getLang, t, locale } from "@/lib/i18n.ts";
import { closureText, type Closure } from "@shared/closures.ts";
import { closureWhat } from "@/lib/closure-text.ts";
import { type DeliveryConfig } from "@/lib/delivery-text.ts";
import { useFavoriteMenus, useFavorites } from "@/lib/favorites.ts";
import { FavButton } from "@/features/customer/components/FavButton.tsx";
import { Icon } from "@/features/customer/components/kit.tsx";
import { flyDot, replay, toast, usePrevious } from "@/lib/motion.tsx";
import { cartLines, type Deal, type PublicPromo } from "@/features/customer/promo-view.tsx";
import { getTable, scanTable } from "@/lib/table.ts";
import { tableFromSearch } from "@shared/table.ts";
import { thumbUrl } from "@/lib/thumb.ts";
import { useWide } from "@/lib/use-wide.ts";
import { InCartSheet } from "@/features/customer/phone/InCartSheet.tsx";
import { PhoneCartBar, PhoneMenuRow, PhoneMenuTabs, PhoneShopBar, PhoneDeals, PhoneShopHead, quickNotes } from "@/features/customer/phone/PhoneShop.tsx";
import { ReviewSheet } from "@/features/customer/phone/ShopReviews.tsx";
import { CopyIcon, Photo, useCopied } from "@/lib/transitions.tsx";
import { initialOf } from "@/lib/initial.ts";

/** หน้าร้านบนจอกว้าง (หมวด | เมนู | ตะกร้า) โหลดเมื่อใช้ */
const WideShop = lazy(() => import("@/features/customer/wide/WideShop.tsx"));

export type ClosureNotice = Closure & { now: boolean; reopen: string };

export type MenuItem = {
  id: string;
  category_id: string | null;
  name: string;
  description: string;
  price: number;
  available: number;
  image_url: string | null;
  options?: OptGroup[];
};
export type PublicCode = { code: string; description: string; audience: "all" | "new"; ends_at: number | null; left: number | null };

export type ShopDetail = {
  shop: {
    id: string;
    image_url: string | null;
    name: string;
    description: string;
    lat: number | null;
    lng: number | null;
    cuisine: string | null;
    is_open: boolean;
    methods: { pickup: boolean; delivery: boolean; dinein: boolean };
    delivery_summary: string;
    delivery: DeliveryConfig;
    prep_minutes: number;
    rating: number | null;
    rating_count: number;
    hours: Hours;
    queue_count: number;
    queue_minutes: number;
    pickup_slots: boolean;
    /** จ่ายตรงกับร้านผ่านเป๋าตัง (null = ร้านไม่เปิด) ใช้ได้เฉพาะรับที่ร้าน/กินที่ร้าน */
    payshop: { pickup: boolean; dinein: boolean } | null;
    /** โหมดยุ่งของร้าน: เวลาที่บวก (รวมใน prep_minutes แล้ว) · พักร้านส่งถึงเมื่อไร */
    busy?: { extra_min: number; delivery_paused_until: number | null; delivery_offered: boolean };
    /** หยุดวันนี้ หรือวันหยุดที่จะถึงภายใน 7 วัน */
    closure?: ClosureNotice | null;
    /** หยุดบางช่วงหรืองดบางบริการ */
    closure_part?: (Closure & { now: boolean }) | null;
  };
  categories: { id: string; name: string }[];
  items: MenuItem[];
  /** โปรที่ใช้ได้ตอนนี้ */
  promos: PublicPromo[];
  /** ราคาโปรของเมนู (ลดราคา / ซื้อ 1 แถม 1) */
  deals: Record<string, Deal>;
};

export default function ShopPage({ shopId }: { shopId: string }) {
  // เคยเปิดร้านนี้แล้ว = เห็นเมนูทันที แล้วโหลดของใหม่มาแทน (ราคา/ของหมดตรวจซ้ำที่เซิร์ฟเวอร์ตอนสั่งเสมอ)
  const [data, setData] = useState<ShopDetail | null>(() => last<ShopDetail>(`/shops/${shopId}`));
  const [fresh, setFresh] = useState(false);
  // ขอข้อมูลตั้งแต่กำลังวาดหน้าแรก ไม่รอให้วาดเสร็จก่อน
  const [early] = useState(() => ({ id: shopId, p: fetchRecent<ShopDetail>(`/shops/${shopId}`) }));
  const [error, setError] = useState<string | null>(null);
  const [cart, setCart] = useCart(shopId);
  const [cat, setCat] = useState<string>("all");
  const [open, setOpen] = useState<MenuItem | null>(null);
  /** เมนูที่มีในตะกร้าแล้วและถูกแตะซ้ำ (มือถือ) */
  const [again, setAgain] = useState<MenuItem | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [myLoc] = useMyLocation();
  const favs = useFavorites();
  const favMenus = useFavoriteMenus();
  const wide = useWide();

  const [round, setRound] = useState(0);
  useEffect(() => {
    let alive = true;
    (early.id === shopId && !round ? early.p : fetchRecent<ShopDetail>(`/shops/${shopId}`))
      .then((d) => {
        if (!alive) return;
        setData(d);
        setFresh(true);
        track("view_shop");
      })
      .catch((e) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [shopId, round]);

  // สแกน QR ติดโต๊ะ (?table=…) → นั่งโต๊ะนั้น (ตะกร้าเลือกกินที่ร้าน + ชื่อโต๊ะให้) · ร้านปิดกินที่ร้าน = บอกแล้วสั่งแบบอื่นได้ตามปกติ
  const [scan, setScan] = useState<{ label: string; dinein: boolean } | null>(null);
  useEffect(() => {
    if (!data || !fresh) return;
    const params = new URLSearchParams(location.search);
    if (!params.has("table")) return;
    const label = tableFromSearch(location.search);
    if (label && data.shop.methods.dinein) scanTable(shopId, label);
    if (label) setScan({ label, dinein: data.shop.methods.dinein });
    // ลบ ?table= ออกจากที่อยู่ กันรีเฟรช/แชร์ลิงก์แล้วนั่งโต๊ะซ้ำ
    params.delete("table");
    const rest = params.toString();
    history.replaceState(history.state, "", location.pathname + (rest ? `?${rest}` : "") + location.hash);
  }, [data, fresh, shopId]);

  // มาจากเมนูในการ์ดร้านหรือผลค้นหา (#item-…) → เลื่อนไปที่เมนูนั้น แล้วเปิดให้เลือกเลยถ้ายังสั่งได้ (มือถือ)
  const jumped = useRef(false);
  useEffect(() => {
    if (!data || jumped.current || !location.hash.startsWith("#item-")) return;
    jumped.current = true;
    const el = document.getElementById(location.hash.slice(1));
    el?.scrollIntoView({ block: "center" });
    el?.classList.add("flash");
    const item = data.items.find((i) => `#item-${i.id}` === location.hash);
    if (!wide && data.shop.is_open && item?.available) setOpen(item);
  }, [data, wide]);

  const { count, total } = useMemo(() => {
    const lines = cartLines(data, cart);
    return { count: lines.reduce((s, l) => s + l.qty, 0), total: lines.reduce((s, l) => s + l.qty * l.price, 0) };
  }, [cart, data]);

  // ใส่ตะกร้า: จุด +1 บินจากปุ่ม + ลงแถบตะกร้า แล้วเลขในตะกร้าเด้งตอนจุดถึงพอดี
  const countRef = useRef<HTMLSpanElement>(null);
  const flyFrom = useRef<DOMRect | null>(null);
  const prevCount = usePrevious(count);
  useEffect(() => {
    if (prevCount == null || count <= prevCount) return;
    const from = flyFrom.current;
    flyFrom.current = null;
    if (from) flyDot(from, countRef.current, () => replay(countRef.current, "an-bump"));
    else replay(countRef.current, "an-bump");
  }, [count, prevCount]);

  if (error)
    return (
      <div className="phone">
        <BackBar href="/" title={t("ร้าน")} />
        <div className="phone-body">
          <LoadError
            message={error}
            onRetry={() => {
              setError(null);
              setRound((n) => n + 1);
            }}
            home={{ href: "/", label: t("ดูร้านทั้งหมด") }}
          />
        </div>
      </div>
    );
  if (!data) return <Opening shopId={shopId} />;
  const { shop, categories, items } = data;
  const promos = data.promos ?? [];
  const deals = data.deals ?? {};
  const shown = items.filter((i) => cat === "all" || i.category_id === cat);
  const add = (id: string, d: number) => setCart({ ...cart, [id]: Math.max(0, (cart[id] ?? 0) + d) });
  const qtyOf = (id: string) => Object.entries(cart).reduce((s, [k, q]) => (parseLineKey(k).id === id ? s + q : s), 0);
  const hasOpts = (it: MenuItem) => (it.options?.length ?? 0) > 0;
  const seated = shop.methods.dinein ? getTable(shopId) : null;
  const seatedLabel = seated?.label || null;
  const dist = distanceTo(myLoc, shop);
  const mapUrl = shop.lat != null && shop.lng != null ? `https://www.google.com/maps/dir/?api=1&destination=${shop.lat},${shop.lng}` : null;

  if (wide)
    return (
      <Suspense fallback={<Loading />}>
        <WideShop
          shopId={shopId}
          data={data}
          cart={cart}
          setCart={setCart}
          distance={dist?.text ?? null}
          mapUrl={mapUrl}
          favs={favs}
          favMenus={favMenus}
          seated={seatedLabel}
          noDineIn={!!scan && !scan.dinein}
        />
      </Suspense>
    );

  const sheet = open && (
    <ItemSheet
      item={open}
      shopName={shop.name}
      disabled={!shop.is_open || !open.available}
      onClose={() => setOpen(null)}
      quick={quickNotes(shop.cuisine)}
      fav={
        favMenus.ready ? (
          <FavButton className="ph-round ph-heart" kind="menu" on={favMenus.ids.has(open.id)} name={open.name} onToggle={() => favMenus.toggle(open.id)} />
        ) : undefined
      }
      onAdd={(choices, note, n) => {
        const k = lineKey(open.id, choices, note);
        setCart({ ...cart, [k]: (cart[k] ?? 0) + n });
        setOpen(null);
      }}
    />
  );
  return (
    <div className="phone ph ph-shop">
      <PhoneShopBar shop={shop} fav={favs.ids.has(shop.id)} onFav={() => favs.toggle(shop.id)} />
      <Cover shop={shop} />
      <div className="ph-shopsheet">
        <PhoneShopHead shop={shop} distance={dist?.text ?? null} onReviews={() => setReviewing(true)}>
          {shop.closure && <ClosureBox c={shop.closure} />}
          {!shop.closure?.now && shop.closure_part && <PartClosureBox c={shop.closure_part} />}
          {seatedLabel ? (
            <div className="table-seated" role="status">
              <span className="ic">
                <Icon name="qr" size={22} />
              </span>
              <span className="stack" style={{ gap: 0 }}>
                <strong>{t("สแกนโต๊ะ {0} แล้ว", { 0: seatedLabel })}</strong>
                <span className="small">{t("สั่งได้เลย ร้านเสิร์ฟที่โต๊ะ จ่ายตอนสั่ง")}</span>
              </span>
            </div>
          ) : (
            scan && !scan.dinein && <div className="ph-note warn">{t("ร้านนี้ยังไม่เปิดสั่งแบบกินที่ร้าน · สั่งแบบอื่นได้ตามปกติ")}</div>
          )}
          <PhoneDeals shopId={shop.id} promos={promos} />
        </PhoneShopHead>
        {categories.length > 0 && <PhoneMenuTabs list={categories} on={cat} onPick={setCat} />}
        {shown.length === 0 && <div className="empty">{t("ร้านยังไม่มีเมนู")}</div>}
        {shown.map((it) => (
          <PhoneMenuRow
            key={it.id}
            item={it}
            deal={deals[it.id]}
            qty={qtyOf(it.id)}
            open={shop.is_open}
            onOpen={() => setOpen(it)}
            onAdd={(from) => {
              if (qtyOf(it.id)) return setAgain(it);
              if (hasOpts(it)) return setOpen(it);
              flyFrom.current = from;
              add(it.id, 1);
            }}
          />
        ))}
      </div>
      {sheet}
      {again && (
        <InCartSheet
          key={again.id}
          item={again}
          cart={cart}
          onSave={setCart}
          onNew={() => {
            setAgain(null);
            setOpen(again);
          }}
          onClose={() => setAgain(null)}
        />
      )}
      {reviewing && (
        <ReviewSheet
          shopId={shop.id}
          rating={shop.rating}
          count={shop.rating_count}
          onClose={() => setReviewing(false)}
          onFull={() => navigate(`/s/${shop.id}/info#reviews`, false, true)}
        />
      )}
      {count > 0 && <PhoneCartBar shopId={shopId} count={count} total={total} countRef={countRef} />}
    </div>
  );
}

/** รูปหน้าร้าน: รูปเล็กที่โหลดไว้แล้วจากหน้าแรกอยู่ข้างหลัง รูปเต็มมาถึงค่อยทับ (ไม่เห็นช่องว่าง) */
function Cover({ shop }: { shop: { name: string; image_url: string | null } }) {
  const small = thumbUrl(shop.image_url);
  return (
    <div className="cover" style={small && small !== shop.image_url ? { backgroundImage: `url("${small}")` } : undefined}>
      {shop.image_url ? <Photo src={shop.image_url} alt={t("รูปร้าน {0}", { 0: shop.name })} lazy={false} /> : initialOf(shop.name)}
    </div>
  );
}

const CoverBack = () => (
  <Link href="/" className="back" aria-label={t("กลับ")}>
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M15 5l-7 7 7 7" />
    </svg>
  </Link>
);

/** ระหว่างโหลดร้านครั้งแรก: ชื่อและรูปที่รู้แล้วจากหน้าแรกขึ้นก่อน เมนูตามมา */
function Opening({ shopId }: { shopId: string }) {
  const known = last<{ shops: { id: string; name: string; image_url: string | null }[] }>("/shops")?.shops.find((s) => s.id === shopId);
  return (
    <div className="phone">
      <div className="cover-wrap">
        {known ? <Cover shop={known} /> : <div className="cover skel" />}
        <CoverBack />
      </div>
      <div className="shop-info shop-wait" role="status" aria-label={t("กำลังโหลด…")}>
        {known ? <h1>{known.name}</h1> : <div className="skel" style={{ height: 26, width: "55%" }} />}
        <div aria-hidden="true">
          <div className="skel" style={{ width: "58%" }} />
          <div className="skel" style={{ width: "42%" }} />
          <div className="line">
            {[72, 62, 72].map((w, i) => (
              <div key={i} className="skel" style={{ width: w }} />
            ))}
          </div>
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="item">
              <div className="skel pic" />
              <div className="lines">
                <div className="skel" style={{ width: "58%" }} />
                <div className="skel" style={{ width: "34%" }} />
                <div className="skel" style={{ width: "18%" }} />
              </div>
              <div className="skel round" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** "เปิดอยู่ · ปิด 20:00" (ตั้งเวลาอัตโนมัติ) หรือ "เปิดอยู่" */
export function openLine(shop: ShopDetail["shop"]): string {
  const slot = shop.hours.auto ? currentSlot(shop.hours, Math.floor(Date.now() / 1000)) : null;
  return slot ? t("เปิดอยู่ · ปิด {0}", { 0: fmtMinute(slot[1] % 1440) }) : t("เปิดอยู่");
}

export function HoursTable({ hours }: { hours: Hours }) {
  const names = getLang() === "en" ? DAY_EN : DAY_TH;
  const order = [1, 2, 3, 4, 5, 6, 0];
  return (
    <section className="stack" style={{ gap: 4, padding: "16px 0 0" }}>
      <h2 style={{ fontSize: 17 }}>{t("เวลาเปิดร้าน")}</h2>
      {order.map((d) => (
        <div key={d} className="row between small">
          <span>{names[d]}</span>
          <span className={hours.days[d].length ? "" : "muted"}>{slotsText(hours.days[d]) || t("หยุด")}</span>
        </div>
      ))}
    </section>
  );
}

type Review = {
  id?: string;
  rating: number;
  body: string;
  tags?: ReviewTag[];
  reply: string | null;
  team_reply?: string | null;
  created_at: number;
  name: string;
};

export function Reviews({ shopId, count }: { shopId: string; count: number }) {
  const [list, setList] = useState<Review[] | null>(null);
  useEffect(() => {
    if (count > 0) api<{ reviews: Review[] }>(`/shops/${shopId}/reviews`).then((r) => setList(r.reviews));
  }, [shopId, count]);
  if (!count) return null;
  return (
    <section id="reviews" className="stack" style={{ gap: 10, padding: "16px 0 24px" }}>
      <h2 style={{ fontSize: 17 }}>
        {t("รีวิว (")}
        {count})
      </h2>
      {!list && <Loading />}
      {list?.map((r, i) => (
        <div key={i} className="stack" style={{ gap: 4, paddingBottom: 10, borderBottom: "1px solid var(--line-soft)" }}>
          <div className="row between">
            <Stars value={r.rating} />
            <span className="small muted">
              {r.name} · {new Date(r.created_at * 1000).toLocaleDateString(locale(), { day: "numeric", month: "short" })}
            </span>
          </div>
          <ReviewTags tags={r.tags} />
          {r.body && <span>{r.body}</span>}
          {r.reply && (
            <span className="small" style={{ background: "var(--bg-soft)", padding: "6px 10px", borderRadius: 8 }}>
              <b>{t("ร้านตอบ:")}</b> {r.reply}
            </span>
          )}
          {r.team_reply && (
            <span className="small" style={{ background: "var(--bg-soft)", padding: "6px 10px", borderRadius: 8 }}>
              <b>{t("ทีมงานกินแถวนี้ตอบ:")}</b> {r.team_reply}
            </span>
          )}
          {r.id && <ReportReview id={r.id} hasReply={!!r.reply} />}
        </div>
      ))}
    </section>
  );
}

const REVIEW_REASONS = ["ข้อความหยาบคายหรือคุกคาม", "สแปมหรือโฆษณา", "มีข้อมูลส่วนตัว", "อื่น ๆ"];

/** แจ้งรีวิวไม่เหมาะสม: กดแล้วเลือกเหตุผลในที่เดิม (ต้องเข้าสู่ระบบ) */
export function ReportReview({ id, hasReply }: { id: string; hasReply: boolean }) {
  const { me } = useSession();
  const [step, setStep] = useState<"off" | "pick" | "busy" | "sent">("off");
  const [part, setPart] = useState<"review" | "reply">("review");
  if (step === "sent") return <span className="small muted">{t("ส่งแล้ว ทีมงานจะตรวจ")}</span>;
  if (step === "off")
    return (
      <button
        type="button"
        className="review-flag"
        onClick={() => (me?.user ? setStep("pick") : navigate(`/login?next=${encodeURIComponent(location.pathname)}`))}
      >
        {t("แจ้งรีวิวนี้")}
      </button>
    );
  const send = async (reason: string) => {
    setStep("busy");
    try {
      await api(`/reviews/${id}/report`, { method: "POST", json: { reason: t(reason), part } });
      setStep("sent");
    } catch (e: any) {
      toast(e.message);
      setStep("pick");
    }
  };
  return (
    <div className="stack" style={{ gap: 8 }}>
      {hasReply && (
        <div className="row wrap" style={{ gap: 6 }} role="group" aria-label={t("แจ้งข้อความไหน")}>
          {(["review", "reply"] as const).map((p) => (
            <button key={p} type="button" className={`chip${part === p ? " on" : ""}`} aria-pressed={part === p} onClick={() => setPart(p)}>
              {p === "review" ? t("รีวิวของลูกค้า") : t("คำตอบของร้าน")}
            </button>
          ))}
        </div>
      )}
      <span className="small muted">{t("แจ้งเพราะอะไร")}</span>
      <div className="row wrap" style={{ gap: 6 }} role="group" aria-label={t("เหตุผล")}>
        {REVIEW_REASONS.map((r) => (
          <button key={r} type="button" className="chip" disabled={step === "busy"} onClick={() => send(r)}>
            {t(r)}
          </button>
        ))}
      </div>
    </div>
  );
}

/** โค้ดส่วนลดที่ร้านแจก (ร้านเลือกให้แสดง) · กดคัดลอกแล้วไปใส่ตอนสั่ง */
export function ShopCodes({ shopId }: { shopId: string }) {
  const [codes, setCodes] = useState<PublicCode[]>([]);
  const { copied, mark } = useCopied();
  useEffect(() => {
    api<{ codes: PublicCode[] }>(`/shops/${shopId}/codes`)
      .then((r) => setCodes(r.codes))
      .catch(() => setCodes([]));
  }, [shopId]);
  if (!codes.length) return null;
  async function copy(code: string) {
    try {
      await navigator.clipboard.writeText(code);
    } catch {}
    mark(code);
  }
  return (
    <div className="stack" style={{ gap: 8 }} aria-label={t("โค้ดส่วนลดของร้าน")}>
      {codes.map((c) => {
        const meta = [
          c.audience === "new" ? t("ลูกค้าใหม่ของร้าน") : null,
          c.left != null ? t("เหลือ {n} สิทธิ์", { n: c.left }) : null,
          c.ends_at ? t("ถึง {0}", { 0: new Date(c.ends_at * 1000).toLocaleDateString(locale(), { day: "numeric", month: "short" }) }) : null,
        ].filter(Boolean);
        return (
          <div key={c.code} className="code-card">
            <span className="stack" style={{ gap: 2, minWidth: 0, flex: 1 }}>
              <strong className="code">{c.code}</strong>
              <span style={{ fontSize: 13, color: "var(--ink-2)" }}>{c.description}</span>
              {meta.length > 0 && <span className="small muted">{meta.join(" · ")}</span>}
            </span>
            <button className="btn" onClick={() => copy(c.code)} aria-live="polite" aria-label={t("คัดลอกโค้ด {0}", { 0: c.code })}>
              <CopyIcon copied={copied(c.code)} />
              {copied(c.code) ? t("คัดลอกแล้ว") : t("คัดลอก")}
            </button>
          </div>
        );
      })}
    </div>
  );
}

/** "26 ธ.ค. งดร้านส่ง 13:00–15:00 · เหตุผล" */
export function PartClosureBox({ c }: { c: Closure & { now: boolean } }) {
  const lang = getLang() === "en" ? "en" : "th";
  return (
    <div className="closure-box" role="status">
      <strong>
        {c.now ? t("ตอนนี้") : closureText(c, lang)} {c.only ? closureWhat(c) : t("ร้านหยุด {0}", { 0: closureWhat(c) })}
      </strong>
      {c.note && <span className="small">{c.note}</span>}
    </div>
  );
}

/** วันหยุดร้าน: "หยุด 24–26 ธ.ค. · กลับบ้าน · เปิดอีกครั้ง 27 ธ.ค." */
export function ClosureBox({ c }: { c: ClosureNotice }) {
  const lang = getLang() === "en" ? "en" : "th";
  const reopen = closureText({ from: c.reopen, to: c.reopen }, lang);
  return (
    <div className="closure-box" role="status">
      <strong>{c.now ? t("วันนี้ร้านหยุด") : t("ร้านจะหยุด {0}", { 0: closureText(c, lang) })}</strong>
      <span className="small">
        {c.now && c.from !== c.to ? `${t("หยุด {0}", { 0: closureText(c, lang) })} · ` : ""}
        {c.note ? `${c.note} · ` : ""}
        {t("เปิดอีกครั้ง {0}", { 0: reopen })}
      </span>
    </div>
  );
}
