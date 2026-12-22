import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { track } from "@/lib/funnel.ts";
import { api, baht } from "@/lib/api.ts";
import { fetchRecent, last } from "@/lib/recent.ts";
import { lineKey, parseLineKey, useCart } from "@/lib/cart.ts";
import { distanceTo, useMyLocation } from "@/lib/location.ts";
import { describeChoices, type OptGroup } from "@shared/menu.ts";
import { ItemSheet } from "@/features/customer/components/ItemSheet.tsx";
import { Link } from "@/app/router.tsx";
import { BackBar, ErrorBox, Loading } from "@/components/ui.tsx";
import { Stars } from "@/components/Stars.tsx";
import { MapView } from "@/components/MapPicker.tsx";
import { DAY_EN, DAY_TH, bkkClock, currentSlot, fmtMinute, slotsText, type Hours } from "@shared/hours.ts";
import { getLang, t, locale } from "@/lib/i18n.ts";
import { closureText, type Closure } from "@shared/closures.ts";
import { deliveryText, type DeliveryConfig } from "@/lib/delivery-text.ts";
import { useFavoriteMenus, useFavorites } from "@/lib/favorites.ts";
import { waitMinutes } from "@/lib/queue-text.ts";
import { FavButton } from "@/features/customer/components/FavButton.tsx";
import { Icon } from "@/features/customer/components/kit.tsx";
import { flyDot, replay, SkeletonList, usePrevious } from "@/lib/motion.tsx";
import { PromoCards, cartLines, type Deal, type PublicPromo } from "@/features/customer/promo-view.tsx";
import { getTable, scanTable } from "@/lib/table.ts";
import { tableFromSearch } from "@shared/table.ts";
import { thumbUrl } from "@/lib/thumb.ts";
import { useWide } from "@/lib/use-wide.ts";
import { PhIcon } from "@/features/customer/phone/kit.tsx";
import { PhoneCartBar, PhoneMenuRow, PhoneMenuTabs, PhoneShopBar, PhoneShopHead, quickNotes } from "@/features/customer/phone/PhoneShop.tsx";
import { CopyIcon, Photo, SlideMark, SoftPrice, useCopied } from "@/lib/transitions.tsx";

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
  const [myLoc] = useMyLocation();
  const favs = useFavorites();
  const favMenus = useFavoriteMenus();
  const wide = useWide();

  useEffect(() => {
    let alive = true;
    (early.id === shopId ? early.p : fetchRecent<ShopDetail>(`/shops/${shopId}`))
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
  }, [shopId]);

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

  // มาจากผลค้นหาเมนู (#item-…) → เลื่อนไปที่เมนูนั้น
  const jumped = useRef(false);
  useEffect(() => {
    if (!data || jumped.current || !location.hash.startsWith("#item-")) return;
    jumped.current = true;
    const el = document.getElementById(location.hash.slice(1));
    el?.scrollIntoView({ block: "center" });
    el?.classList.add("flash");
  }, [data]);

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
          <ErrorBox message={error} />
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
  const priceText = (it: MenuItem) => {
    const d = deals[it.id];
    if (d?.kind === "item" && d.saving > 0)
      return (
        <>
          <b className="price">{hasOpts(it) ? t("เริ่มต้น {0}", { 0: baht(it.price - d.saving) }) : baht(it.price - d.saving)}</b> <s>{baht(it.price)}</s>
        </>
      );
    const g = it.options?.[0];
    if (g && g.min >= 1 && g.max === 1 && g.choices.length <= 3)
      return g.choices.map((c) => (c.sold_out ? `${c.name} ${t("หมด")}` : `${c.name} ${baht(it.price + c.price)}`)).join(" · ");
    return hasOpts(it) ? t("เริ่มต้น {0}", { 0: baht(it.price) }) : baht(it.price);
  };
  const seated = shop.methods.dinein ? getTable(shopId) : null;
  const seatedLabel = seated?.label || null;
  const dist = distanceTo(myLoc, shop);
  const mapUrl = shop.lat != null && shop.lng != null ? `https://www.google.com/maps/dir/?api=1&destination=${shop.lat},${shop.lng}` : null;

  /** ที่ตั้ง เวลาเปิด และรีวิว ท้ายหน้า (มือถือและจอกว้างใช้ร่วมกัน) */
  const about = (
    <>
      {shop.hours.auto && <HoursTable hours={shop.hours} />}
      {shop.lat != null && shop.lng != null && (
        <section className="stack" style={{ gap: 8, padding: "16px 0" }}>
          <h2 style={{ fontSize: 17 }}>{t("ที่ตั้งร้าน")}</h2>
          <MapView point={{ lat: shop.lat, lng: shop.lng }} />
          {!wide && mapUrl && (
            <a className="ph-btn soft s42" href={mapUrl} target="_blank" rel="noopener noreferrer">
              <PhIcon name="way" size={20} />
              {t("นำทางไปร้าน")}
            </a>
          )}
        </section>
      )}
      <Reviews shopId={shop.id} count={shop.rating_count} />
    </>
  );
  const promoPart = cat === "all" && promos.length > 0 && (
    <section className="stack" style={{ gap: 8, padding: "12px 0 4px" }} aria-labelledby="promo-h">
      <div className="row between">
        <h2 id="promo-h" style={{ fontSize: 17 }}>
          {t("โปรโมชัน")}
        </h2>
        <Link href={`/s/${shopId}/promos`} className="small">
          {t("โปรและโค้ดทั้งหมด")}
        </Link>
      </div>
      <PromoCards promos={promos} inCart={(k) => cart[k] ?? 0} onAdd={(k) => add(k, 1)} canAdd={shop.is_open} />
    </section>
  );
  const sheet = open && (
    <ItemSheet
      item={open}
      shopName={shop.name}
      disabled={!shop.is_open || !open.available}
      onClose={() => setOpen(null)}
      quick={wide ? undefined : quickNotes(shop.cuisine)}
      fav={
        !wide && favMenus.ready ? (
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
  if (!wide)
    return (
      <div className="phone ph ph-shop">
        <PhoneShopBar shop={shop} fav={favs.ids.has(shop.id)} onFav={() => favs.toggle(shop.id)} />
        <Cover shop={shop} />
        <div className="ph-shopsheet">
          <PhoneShopHead shop={shop} distance={dist?.text ?? null}>
            {shop.closure && <ClosureBox c={shop.closure} />}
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
            <ShopCodes shopId={shop.id} />
          </PhoneShopHead>
          {categories.length > 0 && <PhoneMenuTabs list={categories} on={cat} onPick={setCat} />}
          {promoPart}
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
                if (hasOpts(it)) return setOpen(it);
                flyFrom.current = from;
                add(it.id, 1);
              }}
            />
          ))}
          {about}
        </div>
        {sheet}
        {count > 0 && <PhoneCartBar shopId={shopId} count={count} total={total} countRef={countRef} />}
      </div>
    );
  const page = (
    <div className="phone shop-page">
      <div className="cover-wrap">
        <Cover shop={shop} />
        <CoverBack />
      </div>
      <div className="shop-info">
        <div className="row" style={{ justifyContent: "space-between", gap: 8 }}>
          <h1 style={{ flex: 1, minWidth: 0 }}>{shop.name}</h1>
          <FavButton className="fav-inline" on={favs.ids.has(shop.id)} name={shop.name} onToggle={() => favs.toggle(shop.id)} />
          {mapUrl && (
            <a
              className="nav-btn"
              href={mapUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t("นำทางไปร้าน {0}{1} (เปิด Google Maps)", { 0: shop.name, 1: dist ? ` ระยะ ${dist.text}` : "" })}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M3 11l18-8-8 18-2-8-8-2z" />
              </svg>

              {t("นำทาง")}
              {dist ? ` · ${dist.text}` : ""}
            </a>
          )}
        </div>
        {shop.closure && <ClosureBox c={shop.closure} />}
        <span className="small" style={{ color: shop.is_open ? "var(--ok)" : "var(--bad)" }}>
          {shop.is_open ? openLine(shop) : t("ปิดอยู่ · สั่งไม่ได้ตอนนี้")}
          {shop.hours.auto && !shop.is_open && <span className="muted"> · {todayHours(shop.hours)}</span>}
        </span>
        {shop.rating != null && (
          <a href="#reviews" className="row small" style={{ gap: 6, color: "var(--ink-2)" }}>
            <Stars value={shop.rating} /> {shop.rating.toFixed(1)} ({shop.rating_count} {t("รีวิว)")}
          </a>
        )}
        <div className="row wrap" style={{ gap: 6 }}>
          {shop.methods.pickup && <span className="tag">{t("รับที่ร้าน")}</span>}
          {shop.methods.delivery && <span className="tag">{t("ร้านส่ง")}</span>}
          {shop.methods.dinein && <span className="tag">{t("กินที่ร้าน")}</span>}
          {shop.payshop && <span className="tag">{t("จ่ายผ่านเป๋าตังได้")}</span>}
        </div>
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
          scan &&
          !scan.dinein && (
            <div className="notice" role="status">
              {t("ร้านนี้ยังไม่เปิดสั่งแบบกินที่ร้าน · สั่งแบบอื่นได้ตามปกติ")}
            </div>
          )
        )}
        {shop.is_open && shop.busy?.delivery_offered && shop.busy.delivery_paused_until && (
          <div className="notice" role="status">
            {t("ร้านพักการส่งชั่วคราวถึง {0} · รับที่ร้านหรือกินที่ร้านได้ตามปกติ", { 0: fmtMinute(bkkClock(shop.busy.delivery_paused_until).minute) })}
          </div>
        )}
        <ShopCodes shopId={shop.id} />
        {shop.methods.delivery && deliveryText(shop.delivery) && <span className="small price">{deliveryText(shop.delivery)}</span>}
        {shop.is_open && (
          <div className="queue-card" role="status">
            <div className="stack" style={{ gap: 0 }}>
              <span className="small" style={{ color: "var(--brand-dark)", fontWeight: 500 }}>
                {t("คิวตอนนี้ (หน้าร้าน + ออนไลน์)")}
              </span>
              <span className="n">{shop.queue_count ? t("{n} คิว", { n: shop.queue_count }) : t("ไม่มีคิว")}</span>
              <span className="small muted">
                {t("ถ้าสั่งตอนนี้ รอประมาณ {n} นาที", { n: waitMinutes(shop.queue_count, shop.prep_minutes, shop.queue_minutes) })}
              </span>
              {!!shop.busy?.extra_min && <span className="small muted">{t("ร้านยุ่งอยู่ เวลารอรวมเวลาที่ร้านบวกไว้แล้ว")}</span>}
            </div>
            {shop.pickup_slots && <span className="small price">{t("นัดเวลารับได้")}</span>}
          </div>
        )}
      </div>
      {categories.length > 0 && (
        <div className="underline-tabs slide" role="tablist" aria-label={t("หมวดเมนู")}>
          <SlideMark on={cat} />
          <button role="tab" aria-selected={cat === "all"} className={cat === "all" ? "on" : ""} onClick={() => setCat("all")}>
            {t("ทั้งหมด")}
          </button>
          {categories.map((c) => (
            <button key={c.id} role="tab" aria-selected={cat === c.id} className={cat === c.id ? "on" : ""} onClick={() => setCat(c.id)}>
              {c.name}
            </button>
          ))}
        </div>
      )}
      <div style={{ padding: "0 16px", flex: 1 }}>
        {promoPart}
        {shown.length === 0 && <div className="empty">{t("ร้านยังไม่มีเมนู")}</div>}
        <div className="menu-grid">
          {shown.map((it) => {
            const q = qtyOf(it.id);
            return (
              <div key={it.id} id={`item-${it.id}`} className="list-row">
                {it.image_url && (
                  <div className="item-img" style={{ opacity: it.available ? 1 : 0.5 }}>
                    <Photo src={thumbUrl(it.image_url)!} />
                  </div>
                )}
                <div className="stack spacer" style={{ gap: 2, minWidth: 0 }}>
                  <span style={{ fontSize: 15, fontWeight: 500, color: it.available ? undefined : "var(--muted)" }}>
                    {it.name}
                    {deals[it.id] && (
                      <span className="badge brand" style={{ marginLeft: 6 }}>
                        {deals[it.id].kind === "bogo" ? t("1 แถม 1") : t("โปร")}
                      </span>
                    )}
                  </span>
                  <span className="small muted">
                    {priceText(it)}
                    {it.description ? ` · ${it.description}` : ""}
                  </span>
                </div>
                {favMenus.ready && (
                  <FavButton className="fav-menu" kind="menu" on={favMenus.ids.has(it.id)} name={it.name} onToggle={() => favMenus.toggle(it.id)} />
                )}
                {!it.available ? (
                  <span className="sold-tag">{t("หมดแล้ว")}</span>
                ) : (
                  <>
                    {q > 0 && hasOpts(it) && (
                      <span className="in-cart">
                        {q} {t("ในตะกร้า")}
                      </span>
                    )}
                    {q > 0 && !hasOpts(it) && (
                      <button
                        className="in-cart"
                        style={{ border: 0, background: "none", cursor: "pointer" }}
                        onClick={() => add(it.id, -1)}
                        aria-label={t("ลด {0} (มี {1} ในตะกร้า)", { 0: it.name, 1: q })}
                      >
                        {q} {t("ในตะกร้า −")}
                      </button>
                    )}
                    <button
                      className={`round-add${q > 0 ? "" : " ghost"}`}
                      style={{ width: 44, height: 44, borderRadius: 22 }}
                      aria-label={t("เพิ่ม {0}", { 0: it.name })}
                      onClick={(e) => {
                        if (hasOpts(it)) return setOpen(it);
                        flyFrom.current = e.currentTarget.getBoundingClientRect();
                        add(it.id, 1);
                      }}
                      disabled={!shop.is_open}
                    >
                      +
                    </button>
                  </>
                )}
              </div>
            );
          })}
        </div>
        {about}
      </div>
      {sheet}
    </div>
  );
  return (
    <div className="shop-wide">
      {page}
      <CartPanel shopId={shopId} data={data} cart={cart} setCart={setCart} total={total} countRef={countRef} />
    </div>
  );
}

/** จอกว้าง: ตะกร้าอยู่ข้างเมนูตลอด แก้จำนวนได้เลย (แบบเดียวกับแอป iPad / แท็บเล็ต) */
function CartPanel({
  shopId,
  data,
  cart,
  setCart,
  total,
  countRef,
}: {
  shopId: string;
  data: ShopDetail;
  cart: Record<string, number>;
  setCart: (c: Record<string, number>) => void;
  total: number;
  countRef: RefObject<HTMLSpanElement | null>;
}) {
  const lines = cartLines(data, cart);
  const setQty = (key: string, n: number) => setCart({ ...cart, [key]: Math.max(0, n) });
  return (
    <aside className="cart-panel" aria-label={t("ตะกร้า")}>
      <h2>
        {t("ตะกร้า")}{" "}
        {lines.length > 0 && (
          <span ref={countRef} className="count">
            {lines.reduce((s, l) => s + l.qty, 0)}
          </span>
        )}
      </h2>
      <div className="cart-panel-list">
        {lines.length === 0 && <p className="empty">{data.shop.is_open ? t("แตะ + ที่เมนูเพื่อใส่ตะกร้า") : t("ร้านปิดอยู่ ยังสั่งไม่ได้")}</p>}
        {lines.map((l) => (
          <div key={l.key} className="cart-panel-row">
            <span>{l.name}</span>
            {(l.optText || l.note) && <span className="opt-line">{[l.optText, l.note && t("หมายเหตุ: {0}", { 0: l.note })].filter(Boolean).join(" · ")}</span>}
            <div className="row between">
              <SoftPrice value={l.price * l.qty} />
              <div className="stepper">
                <button aria-label={t("ลด {0}", { 0: l.name })} onClick={() => setQty(l.key, l.qty - 1)}>
                  −
                </button>
                <span aria-live="polite">{l.qty}</span>
                <button aria-label={t("เพิ่ม {0}", { 0: l.name })} onClick={() => setQty(l.key, l.qty + 1)}>
                  +
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
      {lines.length > 0 && (
        <Link href={`/s/${shopId}/checkout`} className="btn primary block" style={{ justifyContent: "space-between", padding: "0 16px" }}>
          <span>{t("ไปจ่ายเงิน")}</span>
          <SoftPrice value={total} />
        </Link>
      )}
    </aside>
  );
}

/** รูปหน้าร้าน: รูปเล็กที่โหลดไว้แล้วจากหน้าแรกอยู่ข้างหลัง รูปเต็มมาถึงค่อยทับ (ไม่เห็นช่องว่าง) */
function Cover({ shop }: { shop: { name: string; image_url: string | null } }) {
  const small = thumbUrl(shop.image_url);
  return (
    <div className="cover" style={small && small !== shop.image_url ? { backgroundImage: `url("${small}")` } : undefined}>
      {shop.image_url ? <Photo src={shop.image_url} alt={t("รูปร้าน {0}", { 0: shop.name })} lazy={false} /> : shop.name.slice(0, 1)}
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
        {known ? <Cover shop={known} /> : <div className="cover" />}
        <CoverBack />
      </div>
      <div className="shop-info">
        {known && <h1>{known.name}</h1>}
        <SkeletonList rows={4} label={t("กำลังโหลด…")} />
      </div>
    </div>
  );
}

/** "เปิดอยู่ · ปิด 20:00" (ตั้งเวลาอัตโนมัติ) หรือ "เปิดอยู่ · ทำ 10 นาที" */
function openLine(shop: ShopDetail["shop"]): string {
  const slot = shop.hours.auto ? currentSlot(shop.hours, Math.floor(Date.now() / 1000)) : null;
  return slot ? t("เปิดอยู่ · ปิด {0}", { 0: fmtMinute(slot[1] % 1440) }) : t("เปิดอยู่ · ทำ {0} นาที", { 0: shop.prep_minutes });
}

function todayHours(h: Hours): string {
  const { day } = bkkClock(Math.floor(Date.now() / 1000));
  const txt = slotsText(h.days[day]);
  return txt ? t("วันนี้ {hours}", { hours: txt }) : t("วันนี้ร้านหยุด");
}

function HoursTable({ hours }: { hours: Hours }) {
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

type Review = { rating: number; body: string; reply: string | null; created_at: number; name: string };

function Reviews({ shopId, count }: { shopId: string; count: number }) {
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
          {r.body && <span>{r.body}</span>}
          {r.reply && (
            <span className="small" style={{ background: "var(--bg-soft)", padding: "6px 10px", borderRadius: 8 }}>
              <b>{t("ร้านตอบ:")}</b> {r.reply}
            </span>
          )}
        </div>
      ))}
    </section>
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

/** วันหยุดร้าน: "หยุด 24–26 ธ.ค. · กลับบ้าน · เปิดอีกครั้ง 27 ธ.ค." */
function ClosureBox({ c }: { c: ClosureNotice }) {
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
