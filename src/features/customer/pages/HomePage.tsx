import { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import { CUISINES } from "@shared/menu.ts";
import { api, baht } from "@/lib/api.ts";
import { fetchRecent, last } from "@/lib/recent.ts";
import { getLang, t } from "@/lib/i18n.ts";
import { closureText } from "@shared/closures.ts";
import { distanceTo, useMyLocation } from "@/lib/location.ts";
import { Link } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { ErrorBox, Loading } from "@/components/ui.tsx";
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
import { thumbUrl } from "@/lib/thumb.ts";
import { Fold, Photo } from "@/lib/transitions.tsx";
import { markFromAd } from "@/lib/ad-source.ts";
import { useWide } from "@/lib/use-wide.ts";
import { PhIcon, Pinto, PullPinto } from "@/features/customer/phone/kit.tsx";
import { OrderStatusBar } from "@/features/customer/phone/PhoneHome.tsx";
import { useFinder } from "@/lib/finder.ts";
import { canServe, noteFirstSeen, orderBanners, viewsToCount, VIEW_GAP_S, type FirstSeenLog } from "@shared/banner-rotation.ts";

/** หน้าแรกบนจอกว้าง โหลดเมื่อใช้ */
const WideHome = lazy(() => import("@/features/customer/wide/WideHome.tsx"));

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
  closure?: { from: string; to: string; now: boolean; reopen: string } | null;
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

export const FILTERS = [
  ["all", "ทั้งหมด"],
  ["pickup", "รับที่ร้าน"],
  ["delivery", "ร้านส่ง"],
  ["dinein", "กินที่ร้าน"],
] as const;
export type Filter = (typeof FILTERS)[number][0];
export type SortBy = "auto" | "wait" | "near";

// หมวดในหน้าแรก (ไม่แสดง "อื่นๆ")
export const HOME_CUISINES = CUISINES.filter((c) => c !== "อื่นๆ");
/** ไอคอนหมวดอาหาร (ตามแคนวาสหน้าแรก) */
export const CUISINE_ICONS: Record<string, string> = {
  ข้าวมันไก่: "M3 12h18a9 9 0 0 1-18 0zM7 12c0-3 2-5 5-5s5 2 5 5",
  ก๋วยเตี๋ยว: "M3 12h18a9 9 0 0 1-18 0zM14 3l-3 9M19 4l-5 8",
  ตามสั่ง: "M3 13h13a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4zM16 14h5M7 9c0-1.5 1-2 1-3.5M11 9c0-1.5 1-2 1-3.5",
  "ชานม กาแฟ": "M6 8h12l-1.5 13h-9zM5 8h14M13 8l2-5",
  ของหวาน: "M7 11a5 5 0 0 1 10 0zM7 11l5 10 5-10",
  ของทานเล่น: "M4 10h16M4 14h16M8 6l-1 12M16 6l1 12",
};

export default function HomePage() {
  const { me } = useSession();
  const wide = useWide();
  const [welcome, setWelcome] = useState(() => !welcomeSeen());
  // บัญชีทดลอง: เห็นร้านทดลองด้วย (ร้านจริงสั่งไม่ได้)
  const demo = !!me?.user?.is_demo;
  // เริ่มจากรายการที่เห็นล่าสุด (กดกลับมา/เปิดแอปใหม่ไม่เจอหน้าว่าง) แล้วโหลดของใหม่มาแทน
  const [shops, setShops] = useState<ShopSummary[] | null>(() => (demo ? null : (last<{ shops: ShopSummary[] }>("/shops")?.shops ?? null)));
  const [banners, setBanners] = useState<Banner[]>(() => last<{ banners: Banner[] }>("/banners")?.banners ?? []);
  const [bannersFresh, setBannersFresh] = useState(false);
  // การ์ดขึ้นทีละใบเฉพาะครั้งที่ต้องรอโหลด
  const [warm] = useState(() => shops !== null);
  const [error, setError] = useState<string | null>(null);
  // จอกว้าง: ช่องค้นหาอยู่บนแถบบน (MainBar) · มือถือค้นหาที่หน้า /search
  const wide = useWide();
  const finder = useFinder();
  const q = wide ? finder : "";
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>("all");
  const [cuisine, setCuisine] = useState<string | null>(null);
  const [loc, askLoc] = useMyLocation();
  const [locError, setLocError] = useState<string | null>(null);
  const [openOnly, setOpenOnly] = useState(false);
  const [favOnly, setFavOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortBy>("auto");
  const [showFilters, setShowFilters] = useState(false);
  const favs = useFavorites();
  // กระดิ่ง: ส่าย 600ms ครั้งเดียวเมื่อมีแจ้งเตือนใหม่ (หรือเปิดหน้ามาแล้วมีค้างอยู่)
  const bellRef = useRef<HTMLSpanElement>(null);
  const unread = me?.unread ?? 0;
  const prevUnread = usePrevious(unread);
  useEffect(() => {
    if (unread > (prevUnread ?? 0)) replay(bellRef.current, "an-wiggle");
  }, [unread, prevUnread]);

  const loadBanners = () =>
    fetchRecent<{ banners: Banner[] }>("/banners")
      .then((r) => (setBanners(r.banners), setBannersFresh(true)))
      .catch(() => {});
  const loadShops = (alive: () => boolean = () => true) =>
    Promise.all([
      fetchRecent<{ shops: ShopSummary[] }>("/shops"),
      demo ? api<{ shops: ShopSummary[] }>("/demo/shops").catch(() => ({ shops: [] })) : Promise.resolve({ shops: [] as ShopSummary[] }),
    ])
      .then(([r, d]) => {
        if (!alive()) return;
        setShops(d.shops.length ? [...d.shops, ...r.shops] : r.shops);
        setError(null);
      })
      .catch((e) => alive() && setError(e.message));
  useEffect(() => {
    loadBanners();
  }, []);
  useEffect(() => {
    let alive = true;
    loadShops(() => alive);
    return () => {
      alive = false;
    };
  }, [demo]);

  // แบนเนอร์: โชว์เฉพาะร้านที่เปิดอยู่ (ร้านปิดกดไปก็สั่งไม่ได้) และสั่งได้จากตำแหน่งลูกค้า แล้วสุ่มลำดับต่อการเปิดหน้า
  // (ร้านที่จ่ายเท่ากันได้ขึ้นรูปแรกพอ ๆ กัน · ร้านใหม่/ร้านใกล้ได้เพิ่มเล็กน้อย · ดู shared/banner-rotation.ts)
  // ผลสุ่มต่อร้านคงที่ตลอดการเปิดหน้านี้ (ตำแหน่งมาทีหลังก็ไม่สลับลำดับใหม่ทั้งหมด)
  const bannerDice = useRef(new Map<string, number>());
  const firstSeen = useRef(readJson<FirstSeenLog>(FIRST_SEEN_KEY, {}));
  const openBanners = useMemo(() => {
    if (!shops) return [];
    const eligible = banners.flatMap((b) => {
      const s = shops.find((x) => x.id === b.shop_id);
      if (!s?.is_open) return [];
      const d = distanceTo(loc, s);
      const km = d ? d.m / 1000 : null;
      const tiers = s.delivery?.fee_tiers ?? [];
      const maxKm = tiers.length ? Math.max(...tiers.map((x) => x.up_to_km)) : null;
      return canServe({ methods: s.methods, max_delivery_km: maxKm }, km) ? [{ ...b, distance_km: km }] : [];
    });
    const dice = (b: { id: string }) => {
      if (!bannerDice.current.has(b.id)) bannerDice.current.set(b.id, Math.random());
      return bannerDice.current.get(b.id)!;
    };
    return orderBanners(eligible, firstSeen.current, Math.floor(Date.now() / 1000), dice);
  }, [banners, shops, loc]);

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
    // ร้านเปิดก่อนเสมอ → (เลือกเรียง) รอน้อยสุด / ใกล้สุด → ระยะใกล้ · ร้านที่ลงโฆษณาไม่ถูกดันในรายการนี้ (มีการ์ดโฆษณาแยกด้านบน)
    return list.sort(
      (a, b) =>
        Number(b.is_open) - Number(a.is_open) ||
        (sortBy === "wait" ? wait(a) - wait(b) : 0) ||
        (sortBy === "near" ? (a.dist?.m ?? 1e9) - (b.dist?.m ?? 1e9) : 0) ||
        (a.dist?.m ?? 1e9) - (b.dist?.m ?? 1e9)
    );
  }, [shops, q, filter, cuisine, loc, openOnly, favOnly, sortBy, favs.ids]);
  // การ์ดโฆษณาด้านบนรายการ (ร้านที่เปิดอยู่และตรงกับตัวกรอง ไม่เกิน AD_CARDS ร้าน) — คิดเงินเมื่อสั่งจากการ์ดนี้แล้วสำเร็จ
  const adShops = useMemo(() => shown.filter((s) => s.sponsored && s.is_open).slice(0, AD_CARDS), [shown]);
  const openCount = (shops ?? []).filter((s) => s.is_open).length;
  const sorting = openOnly || favOnly || sortBy !== "auto";
  // ยอดนิยมใกล้คุณ (เหมือนแอป iOS): ร้านที่เปิดอยู่ คะแนนรีวิวเยอะสุด 6 ร้าน
  const popular = useMemo(
    () =>
      (shops ?? [])
        .filter((s) => s.is_open)
        .sort((a, b) => b.rating_count - a.rating_count || (b.rating ?? 0) - (a.rating ?? 0))
        .slice(0, 6),
    [shops]
  );

  function sortNear() {
    if (sortBy === "near") return setSortBy("auto");
    setSortBy("near");
    if (!loc) askLoc().catch((e) => setLocError(e.message));
  }

  /** การ์ดร้าน · ad = การ์ดโฆษณาด้านบน (ร้านเดียวกันยังอยู่ตำแหน่งจริงด้านล่างแบบไม่มีป้าย) */
  const card = (s: (typeof shown)[number], i: number, ad = false) => (
    <div key={ad ? `ad-${s.id}` : s.id} className={`shop-card-wrap${warm ? "" : " an-up"}`} style={warm ? undefined : stagger(i)}>
      <Link href={`/s/${s.id}`} className={`shop-card${s.is_open ? "" : " closed"}`} onClick={ad ? () => (trackAdClick(s.id), markFromAd(s.id)) : undefined}>
        <div className="thumb" aria-hidden="true">
          {s.image_url ? <Photo src={thumbUrl(s.image_url)!} /> : s.name.slice(0, 1)}
          {!s.is_open && (
            <span className="thumb-closed">
              {s.closure?.now ? t("หยุดถึง {0}", { 0: closureText({ from: s.closure.to, to: s.closure.to }, getLang() === "en" ? "en" : "th") }) : t("ปิดอยู่")}
            </span>
          )}
        </div>
        <div className="stack" style={{ gap: 4, minWidth: 0 }}>
          <div className="row" style={{ gap: 6 }}>
            <span style={{ fontSize: 15, fontWeight: 600 }}>{s.name}</span>
            {ad && <span className="ad-tag">{t("โฆษณา")}</span>}
            {!s.is_open && <span className="sr-only">{t("ปิดอยู่")}</span>}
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
  );

  if (welcome && me && !me.user) return <WelcomePage onDone={() => setWelcome(false)} />;
  if (wide)
    return (
      <Suspense fallback={<Loading />}>
        <WideHome
          openCount={shops && openCount}
          demo={demo}
          filter={filter}
          onFilter={setFilter}
          sorting={sorting}
          sorts={[
            [t("เปิดอยู่ตอนนี้"), openOnly, () => setOpenOnly(!openOnly)],
            [t("รอน้อยสุด"), sortBy === "wait", () => setSortBy(sortBy === "wait" ? "auto" : "wait")],
            [t("ใกล้สุด"), sortBy === "near", sortNear],
            [t("ร้านโปรด"), favOnly, () => (me?.user ? setFavOnly(!favOnly) : navigate(`/login?next=${encodeURIComponent("/")}`))],
          ]}
          cuisine={cuisine}
          onCuisine={setCuisine}
          searching={!!q.trim()}
          note={locError}
          located={!!loc}
          onLocate={() => askLoc().catch((e) => setLocError(e.message))}
          banner={openBanners.length > 0 && <BannerStrip banners={openBanners} fresh={bannersFresh} />}
          hits={q.trim() && <MenuResults q={q.trim()} />}
          state={
            error ? (
              <ErrorBox message={error} />
            ) : !shops ? (
              <SkeletonList label={t("กำลังโหลดร้าน")} />
            ) : (
              !shown.length && <EmptyState icon={STORE_ICON} title={favOnly && !favs.ids.size ? t("ยังไม่มีร้านโปรด") : t("ยังไม่มีร้านที่ตรงกับที่ค้นหา")} />
            )
          }
          cards={[...adShops.map((s, i) => card(s, i, true)), ...shown.map((s, i) => card(s, i + adShops.length))]}
        />
      </Suspense>
    );
  const body = (
    <div className="phone-body">
      <div className="home-hero">
        <div className="home-head">
          <button
            type="button"
            className="home-place"
            onClick={() =>
              askLoc().then(
                () => setLocError(null),
                (e) => setLocError(e.message)
              )
            }
            aria-label={loc ? t("สั่งจากตำแหน่งปัจจุบัน แตะเพื่ออัปเดต") : t("สั่งจากร้านหลัง มจพ. แตะเพื่อใช้ตำแหน่งปัจจุบัน")}
          >
            <span className="home-place-label">{t("สั่งจาก")}</span>
            <span className="home-place-name">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z" />
              </svg>
              <span>{loc ? t("ตำแหน่งปัจจุบัน") : t("ร้านหลัง มจพ.")}</span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
                <path d="M6 9l6 6 6-6" />
              </svg>
            </span>
          </button>
          {me?.user && (
            <Link href="/notifications" className="icon-circle" aria-label={me.unread ? t("การแจ้งเตือน ยังไม่อ่าน {0}", { 0: me.unread }) : t("การแจ้งเตือน")}>
              <span ref={bellRef} style={{ display: "inline-flex", transformOrigin: "50% 10%" }}>
                <BellIcon />
              </span>
              {!!me.unread && <span key={me.unread} className="dot an-pop" aria-hidden="true" />}
            </Link>
          )}
          {!me?.user && (
            <Link href="/login" className="home-login">
              {t("เข้าสู่ระบบ")}
            </Link>
          )}
        </div>
        <div className="home-greet">
          <h1>{t("วันนี้กินอะไรดี?")}</h1>
          {shops && <span className="home-sub">{openCount ? t("เปิดอยู่ {n} ร้าน", { n: openCount }) : t("ตอนนี้ร้านปิดหมด ดูเมนูไว้ก่อนได้")}</span>}
        </div>
        <div className="home-search-row">
          <Link href="/search" className="search">
            <PhIcon name="search" size={20} />
            <span>{t("ค้นหาร้านหรือเมนู")}</span>
          </Link>
          <button
            type="button"
            className="home-filter"
            aria-expanded={showFilters}
            aria-label={sorting ? t("ตัวกรองและการเรียง (เลือกไว้แล้ว)") : t("ตัวกรองและการเรียง")}
            onClick={() => setShowFilters(!showFilters)}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4" />
            </svg>
            {sorting && <span className="dot" aria-hidden="true" />}
          </button>
        </div>
      </div>
      {demo && (
        <div className="notice demo-notice">
          {t("คุณใช้บัญชีทดลอง สั่งได้เฉพาะร้านทดลอง ออเดอร์ไม่ใช่ของจริง")} <Link href="/account">{t("ออกจากโหมดทดลอง")}</Link>
        </div>
      )}
      <div className="home-filters">
        <div className="chips" role="group" aria-label={t("กรองวิธีรับอาหาร")}>
          {FILTERS.map(([k, label]) => (
            <button key={k} className={`chip${filter === k ? " on" : ""}`} aria-pressed={filter === k} onClick={() => setFilter(k)}>
              {t(label)}
            </button>
          ))}
        </div>
        <Fold open={showFilters}>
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
            <button className={`chip${sortBy === "near" ? " on" : ""}`} aria-pressed={sortBy === "near"} onClick={sortNear}>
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
        </Fold>
      </div>
      {locError && <span className="small muted">{locError}</span>}
      <h2 className="home-h">{t("หมวดหมู่")}</h2>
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
      {!cuisine && openBanners.length > 0 && <BannerStrip banners={openBanners} fresh={bannersFresh} />}
      {me?.user && !cuisine && <OrderAgain userId={me.user.id} />}
      {!cuisine && <SpinEntry />}
      {popular.length > 1 && !cuisine && (
        <section className="stack" style={{ gap: 8 }}>
          <h2 className="home-h">{t("ยอดนิยมใกล้คุณ")}</h2>
          <div className="popular-row">
            {popular.map((s) => (
              <Link key={s.id} href={`/s/${s.id}`} className="popular-card">
                <span className="popular-img" aria-hidden="true">
                  {s.image_url ? <Photo src={thumbUrl(s.image_url)!} /> : s.name.slice(0, 1)}
                </span>
                <strong>{s.name}</strong>
                <span className="small muted">
                  {[s.rating != null && `★ ${s.rating.toFixed(1)}`, distanceTo(loc, s)?.text ?? (s.cuisine && t(s.cuisine))].filter(Boolean).join(" · ")}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}
      <div className="section-head">
        <h2>{t("ร้านทั้งหมด")}</h2>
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
        {adShops.map((s, i) => card(s, i, true))}
        {shown.map((s, i) => card(s, i + adShops.length))}
      </div>
    </div>
  );
  return (
    <div className="phone home-page">
      <PullPinto onRefresh={() => Promise.all([loadShops(), loadBanners()])}>{body}</PullPinto>
      <OrderStatusBar />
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
            <div className="menu-hit-img">{h.image_url ? <img src={thumbUrl(h.image_url)!} alt="" loading="lazy" /> : h.name.slice(0, 1)}</div>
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

/** ทางเข้าจับฉลาก (หน้าแรก) · การ์ดคว่ำ 3 ใบสีส้มเหมือนแอป iOS */
export function SpinEntry() {
  const wide = useWide();
  if (!wide)
    return (
      <Link href="/spin" className="ph-spin-entry">
        <Pinto height={56} />
        <span className="txt">
          <strong>{t("คิดไม่ออก? เขย่าปิ่นโตเลย")}</strong>
          <span>{t("เขย่าเครื่องหรือแตะปิ่นโต ได้ร้านเดียวไปเลย")}</span>
        </span>
        <PhIcon name="next" size={18} />
      </Link>
    );
  return (
    <Link href="/spin" className="spin-entry">
      <span className="spin-mini" aria-hidden="true">
        <span />
        <span>?</span>
        <span />
      </span>
      <span className="spin-entry-text">
        <strong>{t("คิดไม่ออก? เขย่าสุ่มเลย")}</strong>
        <span>{t("การ์ดคว่ำ 3 ใบ เขย่าเครื่องหรือแตะเพื่อเปิด")}</span>
      </span>
      <svg className="spin-entry-go" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <path d="M9 6l6 6-6 6" />
      </svg>
    </Link>
  );
}

type Banner = { id: string; shop_id: string; shop_name: string; image_url: string; weight: number; new_shop?: boolean };

const FIRST_SEEN_KEY = "ktn_banner_first";
const VIEWS_KEY = "ktn_banner_views";
function readJson<T>(key: string, fallback: T): T {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? "null") as T) ?? fallback;
  } catch {
    return fallback;
  }
}
function writeJson(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {}
}

/** ยอดแสดง/ยอดกดแบนเนอร์ให้ร้านดู (ไม่คิดเงิน ไม่รอผล) */
const BANNER_EVENTS_MAX = 5;

function sendBannerEvents(body: { views?: string[]; tap?: string }) {
  fetch("/api/ads/banner-events", {
    method: "POST",
    keepalive: true,
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => {});
}

/** ส่งยอดแสดงที่ค้างไว้ (เครื่องเดียวกันนับแบนเนอร์เดิมไม่เกิน 1 ครั้งต่อ 30 นาที) */
function flushBannerViews(pending: Set<string>) {
  if (!pending.size) return;
  const t = Math.floor(Date.now() / 1000);
  const last = readJson<Record<string, number>>(VIEWS_KEY, {});
  const ids = viewsToCount([...pending], last, t);
  pending.clear();
  if (!ids.length) return;
  const keep: Record<string, number> = {};
  for (const [k, at] of Object.entries(last)) if (at > t - VIEW_GAP_S) keep[k] = at;
  for (const id of ids) keep[id] = t;
  writeJson(VIEWS_KEY, keep);
  // ส่งทีละไม่เกิน BANNER_EVENTS_MAX (เซิร์ฟเวอร์รับต่อครั้งเท่านี้ เพราะแต่ละยอดใช้หลายคำสั่งฐานข้อมูล)
  for (let i = 0; i < ids.length; i += BANNER_EVENTS_MAX) sendBannerEvents({ views: ids.slice(i, i + BANNER_EVENTS_MAX) });
}

const AD_CARDS = 2;

/** กดการ์ดโฆษณา: บันทึกยอดกดให้ร้านเห็น (ไม่คิดเงิน ไม่รอผล ไม่ขวางการเปิดร้าน) */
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
 * ปัดซ้าย/ขวาได้ (เลื่อนจอขึ้นลงผ่านแบนเนอร์ไม่นับเป็นปัด) · หยุดเมื่อแตะ/ชี้/โฟกัส หรือแท็บถูกซ่อน · ลดการเคลื่อนไหว = เปลี่ยนรูปทันที
 */
const STORE_ICON = (
  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
    <path d="M4 10v10h16V10M3 10l2-6h14l2 6M3 10h18M9 20v-6h6v6" />
  </svg>
);

const AUTOPLAY_MS = 6000;
const SLIDE_MS = 450;
const SLIDE = `transform ${SLIDE_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`;
/** นิ้วขยับแนวนอนเกินนี้ (px) และมากกว่าแนวตั้ง = ตั้งใจปัดแบนเนอร์ */
const SWIPE_START = 8;
const place = (index: number, dx = 0) => `translateX(calc(${-index * 100}% + ${dx}px))`;
/** fresh = รายการแบนเนอร์จากเซิร์ฟเวอร์รอบนี้แล้ว (ของที่จำไว้จากครั้งก่อนไม่นับยอดแสดง) */
function BannerStrip({ banners, fresh }: { banners: Banner[]; fresh: boolean }) {
  const n = banners.length;
  const many = n > 1;
  const [index, setIndex] = useState(0); // 0..n (n = สำเนารูปแรก)
  const [animate, setAnimate] = useState(true);
  const [paused, setPaused] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const reduce = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const pending = useRef(new Set<string>());

  // จำว่ารูปแรกของการเปิดหน้านี้เป็นของร้านไหน (เห็นซ้ำบ่อยใน 1 ชม. จะถูกเลื่อนไปท้าย ๆ ครั้งหน้า)
  const firstId = banners[0]?.id;
  useEffect(() => {
    if (firstId && fresh) writeJson(FIRST_SEEN_KEY, noteFirstSeen(readJson<FirstSeenLog>(FIRST_SEEN_KEY, {}), firstId, Math.floor(Date.now() / 1000)));
  }, [firstId, fresh]);

  // ยอดแสดง: นับรูปที่ขึ้นในกรอบตอนหน้าเปิดอยู่ · ส่งรวมกันหลังนิ่ง 8 วิ หรือตอนออกจากหน้า
  const shownId = banners[index % Math.max(n, 1)]?.id;
  useEffect(() => {
    if (!shownId || !fresh || document.hidden) return;
    pending.current.add(shownId);
    const t = setTimeout(() => flushBannerViews(pending.current), 8000);
    return () => clearTimeout(t);
  }, [shownId, fresh]);
  useEffect(() => {
    const flush = () => document.visibilityState === "hidden" && flushBannerViews(pending.current);
    document.addEventListener("visibilitychange", flush);
    return () => {
      document.removeEventListener("visibilitychange", flush);
      flushBannerViews(pending.current);
    };
  }, []);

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

  // ปัดด้วยนิ้ว: ขยับแถวรูปตรง ๆ ไม่ผ่าน state (ไม่วาดหน้าใหม่ทุกเฟรม) และฟังแบบ passive จึงไม่หน่วงการเลื่อนจอ
  const swipe = useRef<(way: -1 | 0 | 1) => void>(() => {});
  swipe.current = (way) => {
    if (track.current) track.current.style.transform = place(index);
    if (way === 1 || way === 0) go(Math.min(index + way, n));
    else if (index > 0) go(index - 1);
    else {
      // ปัดย้อนจากรูปแรก: กระโดดไปสำเนาท้าย แล้วเลื่อนถอยไปรูปสุดท้าย
      if (track.current) track.current.style.transition = "none";
      setAnimate(false);
      setIndex(n);
      requestAnimationFrame(() => requestAnimationFrame(() => go(n - 1)));
    }
  };
  const shownIndex = useRef(index);
  shownIndex.current = index;
  useEffect(() => {
    const el = frame.current;
    const row = track.current;
    if (!many || !el || !row) return;
    let at: { x: number; y: number; dx: number; on: boolean } | null = null;
    let resume: ReturnType<typeof setTimeout> | undefined;
    const start = (e: TouchEvent) => {
      clearTimeout(resume);
      setPaused(true);
      at = { x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, on: false };
    };
    const move = (e: TouchEvent) => {
      if (!at) return;
      const dx = e.touches[0].clientX - at.x;
      if (!at.on) {
        if (Math.abs(dx) < SWIPE_START || Math.abs(dx) <= Math.abs(e.touches[0].clientY - at.y)) return;
        at.on = true;
      }
      at.dx = dx;
      row.style.transition = "none";
      row.style.transform = place(shownIndex.current, dx);
    };
    const end = (e: TouchEvent) => {
      const done = at;
      at = null;
      resume = setTimeout(() => setPaused(false), AUTOPLAY_MS);
      if (!done?.on) return;
      const far = e.type === "touchend" && Math.abs(done.dx) > el.clientWidth * 0.2;
      row.style.transition = reduce ? "none" : SLIDE;
      swipe.current(!far ? 0 : done.dx < 0 ? 1 : -1);
    };
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", move, { passive: true });
    el.addEventListener("touchend", end, { passive: true });
    el.addEventListener("touchcancel", end, { passive: true });
    return () => {
      clearTimeout(resume);
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end);
      el.removeEventListener("touchcancel", end);
    };
  }, [many]);

  const slides = many ? [...banners, banners[0]] : banners;
  const current = index % n;

  return (
    <div className="stack" style={{ gap: 8 }}>
      <div
        ref={frame}
        className="banner-frame"
        role="region"
        aria-roledescription="carousel"
        aria-label={t("โฆษณา")}
        onPointerEnter={(e) => e.pointerType === "mouse" && setPaused(true)}
        onPointerLeave={(e) => e.pointerType === "mouse" && setPaused(false)}
        onFocus={() => setPaused(true)}
        onBlur={() => setPaused(false)}
      >
        <div ref={track} className="banner-track" style={{ transform: place(index), transition: animate ? SLIDE : "none" }}>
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
                onClick={() => sendBannerEvents({ tap: b.id })}
              >
                <img src={b.image_url} alt="" loading={i <= 1 ? "eager" : "lazy"} decoding="async" draggable={false} />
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
