import { useEffect, useMemo, useRef, useState } from "react";
import { CUISINES } from "@shared/menu.ts";
import { api, baht } from "@/lib/api.ts";
import { t } from "@/lib/i18n.ts";
import { distanceTo, useMyLocation } from "@/lib/location.ts";
import { Link } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { TabBar } from "@/features/customer/components/TabBar.tsx";
import { deliveryText, type DeliveryConfig } from "@/lib/delivery-text.ts";
import { useFavorites } from "@/lib/favorites.ts";
import { navigate } from "@/app/router.tsx";
import { waitMinutes } from "@shared/queue.ts";
import { queueText } from "@/lib/queue-text.ts";
import { FavButton } from "@/features/customer/components/FavButton.tsx";
import { OrderAgain } from "@/features/customer/components/OrderAgain.tsx";
import { BellIcon, EmptyState, SkeletonList, replay, stagger, usePrevious } from "@/lib/motion.tsx";
import WelcomePage, { welcomeSeen } from "./WelcomePage.tsx";

type ShopSummary = {
  id: string;
  image_url: string | null;
  name: string;
  cuisine: string | null;
  lat: number | null;
  lng: number | null;
  description: string;
  is_open: boolean;
  sponsored?: boolean;
  methods: { pickup: boolean; delivery: boolean; dinein: boolean };
  delivery_summary: string;
  delivery: DeliveryConfig;
  prep_minutes: number;
  rating: number | null;
  rating_count: number;
  queue_count: number;
  queue_minutes: number;
};

type MenuHit = {
  id: string;
  name: string;
  price: number;
  image_url: string | null;
  available: boolean;
  shop_id: string;
  shop_name: string;
  shop_open: boolean;
};

const FILTERS = [
  ["all", "ทั้งหมด"],
  ["pickup", "รับที่ร้าน"],
  ["delivery", "ร้านส่ง"],
  ["dinein", "กินที่ร้าน"],
] as const;
type SortBy = "auto" | "wait" | "near";

// หมวดในหน้าแรก (ไม่แสดง "อื่นๆ")
const HOME_CUISINES = CUISINES.filter((c) => c !== "อื่นๆ");
/** ไอคอนหมวดอาหาร (ตามแคนวาสหน้าแรก) */
const CUISINE_ICONS: Record<string, string> = {
  ข้าวมันไก่: "M3 12h18a9 9 0 0 1-18 0zM7 12c0-3 2-5 5-5s5 2 5 5",
  ก๋วยเตี๋ยว: "M3 12h18a9 9 0 0 1-18 0zM14 3l-3 9M19 4l-5 8",
  ตามสั่ง: "M3 13h13a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4zM16 14h5M7 9c0-1.5 1-2 1-3.5M11 9c0-1.5 1-2 1-3.5",
  "ชานม กาแฟ": "M6 8h12l-1.5 13h-9zM5 8h14M13 8l2-5",
  ของหวาน: "M7 11a5 5 0 0 1 10 0zM7 11l5 10 5-10",
  ของทานเล่น: "M4 10h16M4 14h16M8 6l-1 12M16 6l1 12",
};

export default function HomePage() {
  const { me } = useSession();
  const [welcome, setWelcome] = useState(() => !welcomeSeen());
  const [shops, setShops] = useState<ShopSummary[] | null>(null);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>("all");
  const [cuisine, setCuisine] = useState<string | null>(null);
  const [loc, askLoc] = useMyLocation();
  const [locError, setLocError] = useState<string | null>(null);
  const [openOnly, setOpenOnly] = useState(false);
  const [favOnly, setFavOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortBy>("auto");
  const favs = useFavorites();
  // กระดิ่ง: ส่าย 600ms ครั้งเดียวเมื่อมีแจ้งเตือนใหม่ (หรือเปิดหน้ามาแล้วมีค้างอยู่)
  const bellRef = useRef<HTMLSpanElement>(null);
  const unread = me?.unread ?? 0;
  const prevUnread = usePrevious(unread);
  useEffect(() => {
    if (unread > (prevUnread ?? 0)) replay(bellRef.current, "an-wiggle");
  }, [unread, prevUnread]);

  useEffect(() => {
    api<{ banners: Banner[] }>("/banners")
      .then((r) => setBanners(r.banners))
      .catch(() => {});
  }, []);
  // บัญชีทดลอง: เห็นร้านทดลองด้วย (ร้านจริงสั่งไม่ได้)
  const demo = !!me?.user?.is_demo;
  useEffect(() => {
    Promise.all([
      api<{ shops: ShopSummary[] }>("/shops"),
      demo ? api<{ shops: ShopSummary[] }>("/demo/shops").catch(() => ({ shops: [] })) : Promise.resolve({ shops: [] as ShopSummary[] }),
    ])
      .then(([r, d]) => setShops([...d.shops, ...r.shops]))
      .catch((e) => setError(e.message));
  }, [demo]);

  // แบนเนอร์: โชว์เฉพาะร้านที่เปิดอยู่ (ร้านปิดกดไปก็สั่งไม่ได้)
  const openBanners = useMemo(() => banners.filter((b) => !shops || shops.some((s) => s.id === b.shop_id && s.is_open)), [banners, shops]);

  const shown = useMemo(() => {
    const list = (shops ?? [])
      .filter(
        (s) =>
          (filter === "all" || s.methods[filter]) &&
          (!openOnly || s.is_open) &&
          (!favOnly || favs.ids.has(s.id)) &&
          (!cuisine || s.cuisine === cuisine) &&
          (!q || s.name.toLowerCase().includes(q.toLowerCase()) || s.description.toLowerCase().includes(q.toLowerCase()))
      )
      .map((s) => ({ ...s, dist: distanceTo(loc, s) }));
    const wait = (s: ShopSummary) => waitMinutes(s.queue_count, s.prep_minutes, s.queue_minutes);
    // ร้านเปิดก่อนเสมอ → (เลือกเรียง) รอน้อยสุด / ใกล้สุด → ร้านที่ลงโฆษณา (ขึ้นก่อนในกลุ่มที่เปิด) → ระยะใกล้
    return list.sort(
      (a, b) =>
        Number(b.is_open) - Number(a.is_open) ||
        (sortBy === "wait" ? wait(a) - wait(b) : 0) ||
        (sortBy === "near" ? (a.dist?.m ?? 1e9) - (b.dist?.m ?? 1e9) : 0) ||
        Number(!!b.sponsored && b.is_open) - Number(!!a.sponsored && a.is_open) ||
        (a.dist?.m ?? 1e9) - (b.dist?.m ?? 1e9)
    );
  }, [shops, q, filter, cuisine, loc, openOnly, favOnly, sortBy, favs.ids]);
  const openCount = (shops ?? []).filter((s) => s.is_open).length;

  if (welcome && me && !me.user) return <WelcomePage onDone={() => setWelcome(false)} />;
  return (
    <div className="phone">
      <div className="phone-body">
        <div className="home-hero">
          <div className="home-head">
            <img className="home-logo" src="/icons/logo-256.png" alt="" width={40} height={40} />
            <div className="stack" style={{ gap: 0, flex: 1, minWidth: 0 }}>
              <span className="brand-title">{t("กินแถวนี้")}</span>
              <span className="home-sub">{shops ? t("ร้านหลัง มจพ · เปิดอยู่ {n} ร้าน", { n: openCount }) : t("ร้านหลัง มจพ")}</span>
            </div>
            {me?.user && (
              <Link href="/notifications" className="icon-circle" aria-label={me.unread ? t("การแจ้งเตือน ยังไม่อ่าน {0}", { 0: me.unread }) : t("การแจ้งเตือน")}>
                <span ref={bellRef} style={{ display: "inline-flex", transformOrigin: "50% 10%" }}>
                  <BellIcon />
                </span>
                {!!me.unread && (
                  <span key={me.unread} className="dot an-pop">
                    {me.unread > 9 ? "9+" : me.unread}
                  </span>
                )}
              </Link>
            )}
            {!me?.user && (
              <Link href="/login" className="home-login">
                {t("เข้าสู่ระบบ")}
              </Link>
            )}
          </div>
          <label className="search">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-4-4" />
            </svg>
            <input placeholder={t("ค้นหาร้านหรือเมนู เช่น ข้าวมันไก่")} aria-label={t("ค้นหาร้านหรือเมนู")} value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
        </div>
        {demo && (
          <div className="notice demo-notice">
            {t("คุณใช้บัญชีทดลอง สั่งได้เฉพาะร้านทดลอง ออเดอร์ไม่ใช่ของจริง")} <Link href="/account">{t("ออกจากโหมดทดลอง")}</Link>
          </div>
        )}
        <div className="chips" role="group" aria-label={t("กรองวิธีรับอาหาร")}>
          {FILTERS.map(([k, label]) => (
            <button key={k} className={`chip${filter === k ? " on" : ""}`} aria-pressed={filter === k} onClick={() => setFilter(k)}>
              {t(label)}
            </button>
          ))}
        </div>
        <div className="chips" role="group" aria-label={t("กรองและเรียงร้าน")}>
          <button className={`chip${openOnly ? " on" : ""}`} aria-pressed={openOnly} onClick={() => setOpenOnly(!openOnly)}>
            {t("เปิดอยู่ตอนนี้")}
          </button>
          <button
            className={`chip${sortBy === "wait" ? " on" : ""}`}
            aria-pressed={sortBy === "wait"}
            onClick={() => setSortBy(sortBy === "wait" ? "auto" : "wait")}
          >
            {t("รอน้อยสุด")}
          </button>
          <button
            className={`chip${sortBy === "near" ? " on" : ""}`}
            aria-pressed={sortBy === "near"}
            onClick={() => {
              if (sortBy === "near") return setSortBy("auto");
              setSortBy("near");
              if (!loc) askLoc().catch((e) => setLocError(e.message));
            }}
          >
            {t("ใกล้สุด")}
          </button>
          <button
            className={`chip${favOnly ? " on" : ""}`}
            aria-pressed={favOnly}
            onClick={() => (me?.user ? setFavOnly(!favOnly) : navigate(`/login?next=${encodeURIComponent("/")}`))}
          >
            {t("ร้านโปรด")}
          </button>
        </div>
        <div className="cat-row cat-icons" role="group" aria-label={t("หมวดอาหาร")}>
          {HOME_CUISINES.map((c) => (
            <button key={c} aria-pressed={cuisine === c} onClick={() => setCuisine(cuisine === c ? null : c)}>
              <span className="cat-ic" aria-hidden="true">
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d={CUISINE_ICONS[c] ?? CUISINE_ICONS["ตามสั่ง"]} />
                </svg>
              </span>
              <span className="cat-label">{t(c)}</span>
            </button>
          ))}
        </div>
        {openBanners.length > 0 && !q && !cuisine && <BannerStrip banners={openBanners} />}
        {!q && !cuisine && <SpinEntry />}
        {me?.user && !q && !cuisine && <OrderAgain userId={me.user.id} />}
        {q.trim() && <MenuResults q={q.trim()} />}
        <div className="section-head">
          <h2>{t("ร้านใกล้คุณ")}</h2>
          {loc ? (
            <span className="small muted">{t("เรียงตามระยะ")}</span>
          ) : (
            <button
              className="btn sm"
              style={{ border: 0, color: "var(--brand-dark)", padding: 0, height: 32 }}
              onClick={() => askLoc().catch((e) => setLocError(e.message))}
            >
              {t("แสดงระยะทาง")}
            </button>
          )}
        </div>
        {locError && <span className="small muted">{locError}</span>}
        <ErrorBox message={error} />
        {!shops && !error && <SkeletonList label={t("กำลังโหลดร้าน")} />}
        {shops && shown.length === 0 && (
          <EmptyState
            icon={STORE_ICON}
            title={favOnly && !favs.ids.size ? t("ยังไม่มีร้านโปรด") : t("ยังไม่มีร้านที่ตรงกับที่ค้นหา")}
            sub={favOnly && !favs.ids.size ? t("กดรูปหัวใจที่ร้านเพื่อเก็บไว้") : undefined}
          />
        )}
        <div className="stack">
          {shown.map((s, i) => (
            <div key={s.id} className="shop-card-wrap an-up" style={stagger(i)}>
              <Link href={`/s/${s.id}`} className="shop-card" style={{ opacity: s.is_open ? 1 : 0.6 }} onClick={() => s.sponsored && trackAdClick(s.id)}>
                <div className="thumb" aria-hidden="true">
                  {s.image_url ? <img src={s.image_url} alt="" loading="lazy" /> : s.name.slice(0, 1)}
                </div>
                <div className="stack" style={{ gap: 4, minWidth: 0 }}>
                  <div className="row" style={{ gap: 6 }}>
                    <span style={{ fontSize: 15, fontWeight: 600 }}>{s.name}</span>
                    {s.sponsored && s.is_open && <span className="ad-tag">{t("โฆษณา")}</span>}
                    {!s.is_open && <span className="ad-tag">{t("ปิดอยู่")}</span>}
                    {s.rating != null && (
                      <span className="small" style={{ marginLeft: "auto", whiteSpace: "nowrap" }} aria-label={t("คะแนน {n} จาก 5", { n: s.rating })}>
                        <span style={{ color: "#f59e0b" }}>★</span> {s.rating.toFixed(1)}
                      </span>
                    )}
                  </div>
                  <span className="small muted">
                    {[s.cuisine ? t(s.cuisine) : s.description, s.dist?.text, t("ทำ {0} นาที", { 0: s.prep_minutes })].filter(Boolean).join(" · ")}
                  </span>
                  {s.methods.delivery && deliveryText(s.delivery) ? (
                    <span className="small price">{deliveryText(s.delivery)}</span>
                  ) : (
                    <span className="small muted">
                      {[s.methods.pickup && t("รับที่ร้าน"), s.methods.delivery && t("ร้านส่ง"), s.methods.dinein && t("กินที่ร้าน")].filter(Boolean).join(" · ")}
                    </span>
                  )}
                  {s.is_open && <span className={`queue-tag${s.queue_count ? "" : " free"}`}>{queueText(s)}</span>}
                </div>
              </Link>
              <FavButton on={favs.ids.has(s.id)} name={s.name} onToggle={() => favs.toggle(s.id)} onShowList={() => setFavOnly(true)} />
            </div>
          ))}
        </div>
      </div>
      <TabBar active="home" />
    </div>
  );
}

/** ผลค้นหาเมนูจากทุกร้าน (หน่วง 300ms ระหว่างพิมพ์) */
function MenuResults({ q }: { q: string }) {
  const [hits, setHits] = useState<MenuHit[] | null>(null);
  useEffect(() => {
    let alive = true;
    const timer = setTimeout(() => {
      api<{ items: MenuHit[] }>(`/search?q=${encodeURIComponent(q)}`)
        .then((r) => alive && setHits(r.items))
        .catch(() => alive && setHits([]));
    }, 300);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [q]);
  if (!hits || hits.length === 0) return null;
  // ร้านปิด/เมนูหมด แสดงจาง ๆ ท้ายสุด
  const sorted = [...hits].sort((a, b) => Number(b.shop_open && b.available) - Number(a.shop_open && a.available));
  return (
    <section className="stack" style={{ gap: 6 }}>
      <div className="section-head">
        <h2>
          {t('เมนูที่ตรงกับ "')}
          {q}"
        </h2>
        <span className="small muted">{t("{n} รายการ · ทุกร้าน", { n: hits.length })}</span>
      </div>
      <div className="scroll-x" style={{ display: "flex", gap: 10, paddingBottom: 4 }}>
        {sorted.slice(0, 20).map((h) => (
          <Link key={h.id} href={`/s/${h.shop_id}#item-${h.id}`} className="menu-hit" style={{ opacity: h.shop_open && h.available ? 1 : 0.55 }}>
            <div className="menu-hit-img">{h.image_url ? <img src={h.image_url} alt="" loading="lazy" /> : h.name.slice(0, 1)}</div>
            <strong className="small" style={{ color: "var(--ink)" }}>
              {h.name}
            </strong>
            <span className="muted" style={{ fontSize: 12 }}>
              {h.shop_name}
            </span>
            <span className="small" style={{ color: "var(--brand)" }}>
              {!h.available ? t("หมดแล้ว") : !h.shop_open ? t("ร้านปิดอยู่") : baht(h.price)}
            </span>
          </Link>
        ))}
      </div>
      <span style={{ fontSize: 12 }} className="muted">
        {t("แตะเมนูเพื่อเปิดหน้าร้านที่เมนูนั้น · ร้านปิดหรือเมนูหมดแสดงจาง ๆ ท้ายสุด")}
      </span>
    </section>
  );
}

/** ทางเข้าวงล้อสุ่ม (หน้าแรก) */
function SpinEntry() {
  return (
    <Link href="/spin" className="spin-entry">
      <svg width="48" height="48" viewBox="0 0 48 48" aria-hidden="true">
        <circle cx="24" cy="24" r="22" fill="#C2410C" />
        <path d="M24 24L24 2A22 22 0 0 1 43 13Z" fill="#FBBF24" />
        <path d="M24 24L43 35A22 22 0 0 1 24 46Z" fill="#FFF4ED" />
        <path d="M24 24L5 35A22 22 0 0 1 5 13Z" fill="#9A3412" />
        <circle cx="24" cy="24" r="5" fill="#1C1917" />
      </svg>
      <span className="spin-entry-text">
        <strong>{t("คิดไม่ออก? หมุนวงล้อเลย")}</strong>
        <span>{t("สุ่มร้านหรือสุ่มเมนู จากร้านที่เปิดอยู่")}</span>
      </span>
      <svg className="spin-entry-go" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <path d="M9 6l6 6-6 6" />
      </svg>
    </Link>
  );
}

type Banner = { id: string; shop_id: string; shop_name: string; image_url: string };

/** คลิกการ์ดร้านที่ลงโฆษณา: บันทึกให้เซิร์ฟเวอร์คิดเงิน (ไม่รอผล ไม่ขวางการเปิดร้าน) */
function trackAdClick(shopId: string) {
  fetch("/api/ads/click", {
    method: "POST",
    keepalive: true,
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ shopId }),
  }).catch(() => {});
}

/**
 * แบนเนอร์โฆษณาหน้าแรก: กรอบเดียวอยู่กับที่ รูปเลื่อนเปลี่ยนอยู่ "ในกรอบ" ทุก 6 วินาที วนไม่สิ้นสุดทางเดียว
 * (ต่อสำเนารูปแรกท้ายแถว เลื่อนถึงสำเนาแล้วรีเซ็ตกลับรูปแรกแบบไม่มีอนิเมชั่น)
 * ปัดซ้าย/ขวาได้ · หยุดเมื่อแตะ/ชี้/โฟกัส หรือแท็บถูกซ่อน · ลดการเคลื่อนไหว = เปลี่ยนรูปทันที
 */
const STORE_ICON = (
  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
    <path d="M4 10v10h16V10M3 10l2-6h14l2 6M3 10h18M9 20v-6h6v6" />
  </svg>
);

const AUTOPLAY_MS = 6000;
const SLIDE_MS = 450;
function BannerStrip({ banners }: { banners: Banner[] }) {
  const n = banners.length;
  const many = n > 1;
  const [index, setIndex] = useState(0); // 0..n (n = สำเนารูปแรก)
  const [animate, setAnimate] = useState(true);
  const [paused, setPaused] = useState(false);
  const [drag, setDrag] = useState(0); // px ระหว่างปัด
  const touch = useRef<{ x: number; w: number } | null>(null);
  const reduce = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const go = (to: number) => {
    setAnimate(!reduce);
    setIndex(to);
  };

  // เลื่อนเอง
  useEffect(() => {
    if (!many || paused) return;
    const t = setInterval(() => !document.hidden && go(index + 1), AUTOPLAY_MS);
    return () => clearInterval(t);
  }, [many, paused, index]);

  // ถึงสำเนาท้ายแถว → กลับรูปแรกเงียบ ๆ, ถอยเกินรูปแรก → ไปรูปสุดท้าย
  useEffect(() => {
    if (index === n && many) {
      const t = setTimeout(() => (setAnimate(false), setIndex(0)), reduce ? 0 : SLIDE_MS);
      return () => clearTimeout(t);
    }
  }, [index, n, many]);

  const onTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    setPaused(true);
    touch.current = { x: e.touches[0].clientX, w: e.currentTarget.clientWidth };
  };
  const onTouchMove = (e: React.TouchEvent) => touch.current && setDrag(e.touches[0].clientX - touch.current.x);
  const onTouchEnd = () => {
    const t = touch.current;
    touch.current = null;
    if (t && Math.abs(drag) > t.w * 0.2) {
      if (drag < 0) go(index + 1);
      else if (index > 0) go(index - 1);
      else {
        // ปัดย้อนจากรูปแรก: กระโดดไปสำเนาท้าย แล้วเลื่อนถอยไปรูปสุดท้าย
        setAnimate(false);
        setIndex(n);
        requestAnimationFrame(() => requestAnimationFrame(() => go(n - 1)));
      }
    }
    setDrag(0);
    setTimeout(() => setPaused(false), AUTOPLAY_MS);
  };

  const slides = many ? [...banners, banners[0]] : banners;
  const current = index % n;

  return (
    <div className="stack" style={{ gap: 8 }}>
      <div
        className="banner-frame"
        role="region"
        aria-roledescription="carousel"
        aria-label={t("โฆษณา")}
        onPointerEnter={(e) => e.pointerType === "mouse" && setPaused(true)}
        onPointerLeave={(e) => e.pointerType === "mouse" && setPaused(false)}
        onFocus={() => setPaused(true)}
        onBlur={() => setPaused(false)}
        onTouchStart={many ? onTouchStart : undefined}
        onTouchMove={many ? onTouchMove : undefined}
        onTouchEnd={many ? onTouchEnd : undefined}
      >
        <div
          className="banner-track"
          style={{
            transform: `translateX(calc(${-index * 100}% + ${drag}px))`,
            transition: animate && !drag ? `transform ${SLIDE_MS}ms cubic-bezier(0.22, 1, 0.36, 1)` : "none",
          }}
        >
          {slides.map((b, i) => {
            const clone = i === n;
            return (
              <Link
                key={clone ? `${b.id}-loop` : b.id}
                href={`/s/${b.shop_id}`}
                className="banner"
                aria-label={t("โฆษณา {0} ({1} จาก {2})", { 0: b.shop_name, 1: (i % n) + 1, 2: n })}
                aria-hidden={clone || i !== current || undefined}
                tabIndex={i === current && !clone ? undefined : -1}
                draggable={false}
              >
                <img src={b.image_url} alt="" loading={i <= 1 ? "eager" : "lazy"} draggable={false} />
                <span className="banner-name">{b.shop_name.replace(/\s*\[ตัวอย่าง\]$/, "")}</span>
              </Link>
            );
          })}
        </div>
        <span className="ad-tag banner-tag">{t("โฆษณา")}</span>
      </div>
      {many && (
        <div className="banner-dots" role="group" aria-label={t("เลือกแบนเนอร์")}>
          {banners.map((b, i) => (
            <button key={b.id} aria-label={t("แบนเนอร์ {0}", { 0: i + 1 })} aria-current={i === current} onClick={() => go(i)} />
          ))}
        </div>
      )}
    </div>
  );
}
