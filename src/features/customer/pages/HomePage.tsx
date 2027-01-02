import { Suspense, lazy, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { FOOD_GROUPS } from "@shared/dishes.ts";
import { api } from "@/lib/api.ts";
import { fetchRecent, last } from "@/lib/recent.ts";
import { t } from "@/lib/i18n.ts";
import { distanceTo, useMyLocation } from "@/lib/location.ts";
import { useSpot } from "@/lib/spot-name.ts";
import { PhonePlace } from "@/features/customer/phone/PhonePlace.tsx";
import { Link } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { ErrorBox, LoadError, Loading } from "@/components/ui.tsx";
import { TabBar } from "@/features/customer/components/TabBar.tsx";
import { useFavorites } from "@/lib/favorites.ts";
import { navigate } from "@/app/router.tsx";
import { OrderAgain, useAgain } from "@/features/customer/components/OrderAgain.tsx";
import { readSlots, rememberSlot, useReady, useSlot, useTouched, type Slot } from "@/lib/home-slots.ts";
import { BellIcon, EmptyState, SkeletonList, replay, usePrevious } from "@/lib/motion.tsx";
import { thumbUrl } from "@/lib/thumb.ts";
import { Fold, Photo } from "@/lib/transitions.tsx";
import { markFromAd } from "@/lib/ad-source.ts";
import { useWide } from "@/lib/use-wide.ts";
import { PhIcon, PhLoadError, Pinto, PullPinto, SlowNet } from "@/features/customer/phone/kit.tsx";
import { OrderStatusBar } from "@/features/customer/phone/PhoneHome.tsx";
import { useFinder } from "@/lib/finder.ts";
import { readJson, writeJson } from "@/lib/json-store.ts";
import { adsFor, seeAdCards, trackAdClick } from "@/lib/ad-cards.ts";
import { canServe, noteFirstSeen, orderBanners, viewsToCount, VIEW_GAP_S, type FirstSeenLog } from "@shared/banner-rotation.ts";
import { queueText } from "@/lib/queue-text.ts";
import { initialOf } from "@/lib/initial.ts";
import { ShopCard, type ShopSummary } from "@/features/customer/components/ShopCard.tsx";
import { SearchNote } from "@/features/customer/components/SearchNote.tsx";
import { useFoodSearch } from "@/lib/food-search.ts";
import { useHomeExtras } from "@/lib/home-extras.ts";
import { PinBar } from "@/components/PinBar.tsx";
import { HomePopup } from "@/features/customer/components/HomePopup.tsx";
import { GroupStrip, groupsAt } from "@/features/customer/components/HomeGroups.tsx";
import type { HomeSpot } from "@shared/home-extras.ts";

/** หน้าแรกบนจอกว้าง โหลดเมื่อใช้ */
const WideHome = lazy(() => import("@/features/customer/wide/WideHome.tsx"));

export const FILTERS = [
  ["all", "ทั้งหมด"],
  ["pickup", "รับที่ร้าน"],
  ["delivery", "ร้านส่ง"],
  ["dinein", "กินที่ร้าน"],
] as const;
export type Filter = (typeof FILTERS)[number][0];
export type SortBy = "auto" | "wait" | "near";

// หมวดในหน้าแรก = เมนูกลาง · ร้านอยู่ได้หลายหมวด
export const HOME_CUISINES = FOOD_GROUPS;
/** ไอคอนหมวดอาหาร (ตามแคนวาสหน้าแรก) */
export const CUISINE_ICONS: Record<string, string> = {
  ข้าวมันไก่: "M3 12h18a9 9 0 0 1-18 0zM7 12c0-3 2-5 5-5s5 2 5 5",
  ข้าวราด: "M3 13h18M5 13a7 7 0 0 1 14 0M4 17h16M12 6V4",
  อีสาน: "M4 11h16l-2 8H6zM9 11l5-8M12 14v2",
  ก๋วยเตี๋ยว: "M3 12h18a9 9 0 0 1-18 0zM14 3l-3 9M19 4l-5 8",
  ตามสั่ง: "M3 13h13a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4zM16 14h5M7 9c0-1.5 1-2 1-3.5M11 9c0-1.5 1-2 1-3.5",
  "ชานม กาแฟ": "M6 8h12l-1.5 13h-9zM5 8h14M13 8l2-5",
  ของหวาน: "M7 11a5 5 0 0 1 10 0zM7 11l5 10 5-10",
  ของทานเล่น: "M4 10h16M4 14h16M8 6l-1 12M16 6l1 12",
};

export default function HomePage() {
  const { me } = useSession();
  // บัญชีทดลอง: เห็นร้านทดลองด้วย (ร้านจริงสั่งไม่ได้)
  const demo = !!me?.user?.is_demo;
  // เริ่มจากรายการที่เห็นล่าสุด (กดกลับมา/เปิดแอปใหม่ไม่เจอหน้าว่าง) แล้วโหลดของใหม่มาแทน
  const [shops, setShops] = useState<ShopSummary[] | null>(() => (demo ? null : (last<{ shops: ShopSummary[] }>("/shops")?.shops ?? null)));
  const [banners, setBanners] = useState<Banner[]>(() => last<{ banners: Banner[] }>("/banners")?.banners ?? []);
  const [bannersFresh, setBannersFresh] = useState(false);
  // รู้แล้วว่ามีโฆษณาไหม (โหลดไม่สำเร็จ = ถือว่าไม่มี)
  const [bannersKnown, setBannersKnown] = useState(false);
  // การ์ดขึ้นทีละใบเฉพาะครั้งที่ต้องรอโหลด
  const [warm] = useState(() => shops !== null);
  const [error, setError] = useState<string | null>(null);
  // จอกว้าง: ช่องค้นหาอยู่บนแถบบน (MainBar) · มือถือค้นหาที่หน้า /search
  const wide = useWide();
  const finder = useFinder();
  const q = wide ? finder.trim() : "";
  // กำลังค้นหา: รายการร้านด้านล่างกลายเป็นร้านที่ตรงคำค้น เรียงตามความตรง และโชว์เมนูที่ตรงในการ์ด
  const { found, error: searchError } = useFoodSearch(q, demo ? shops : null);
  const none = !!found && !found.by.size;
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>("all");
  const [cuisine, setCuisine] = useState<string | null>(null);
  const [loc, askLoc] = useMyLocation();
  const spot = useSpot(loc);
  const [naming, setNaming] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);
  const [openOnly, setOpenOnly] = useState(false);
  const [favOnly, setFavOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortBy>("auto");
  const [showFilters, setShowFilters] = useState(false);
  const favs = useFavorites();
  const [extras, loadExtras] = useHomeExtras();
  /** ชุดการ์ดที่แอดมินวางตรงจุดนี้ · เลือกหมวดหรือค้นหาอยู่ = ไม่แสดง */
  const at = (...spots: HomeSpot[]) =>
    !cuisine && !q && shops ? spots.flatMap((x) => groupsAt(extras.groups, "home", x)).map((g) => <GroupStrip key={g.id} g={g} shops={shops} />) : null;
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
      .catch(() => {})
      .finally(() => setBannersKnown(true));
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

  // หน้าไม่กระโดด: ส่วนใต้หมวดหมู่ขึ้นพร้อมกันเมื่อข้อมูลมาครบ · โฆษณาและ "สั่งอีกครั้ง" ที่มาช้าใช้ที่ที่จองไว้
  const again = useAgain(me ? (me.user?.id ?? null) : undefined);
  const [slots] = useState(readSlots);
  const touched = useTouched();
  const ready = useReady(!!shops, !!shops && bannersKnown && !!again, warm);
  const bannerSlot = useSlot({ present: openBanners.length > 0, pending: !shops || !bannersKnown, remembered: !!slots?.banner, ready: ready || wide }, touched);
  const againSlot = useSlot({ present: !!again?.length, pending: !again, remembered: !!slots?.again, ready: ready || wide }, touched);
  useEffect(() => {
    if (shops && bannersKnown) rememberSlot({ banner: openBanners.length });
  }, [shops, bannersKnown, openBanners.length]);
  useEffect(() => {
    if (again && !again.length) rememberSlot({ again: 0 });
  }, [again]);
  const bannerStrip =
    bannerSlot === "show" ? (
      <BannerStrip banners={openBanners} fresh={bannersFresh} />
    ) : (
      <SlotHold slot={bannerSlot}>
        <div className="banner-frame skel" />
        {(slots?.banner ?? 0) > 1 && <div className="banner-dots" style={{ height: 6 }} />}
      </SlotHold>
    );

  const shown = useMemo(() => {
    const list = (shops ?? [])
      .filter(
        (s) =>
          (filter === "all" || s.methods[filter]) &&
          (!openOnly || s.is_open) &&
          (!favOnly || favs.ids.has(s.id)) &&
          (q ? !!found && (found.by.has(s.id) || (none && found.similar.includes(s.id))) : !cuisine || (s.groups ?? [s.cuisine]).includes(cuisine))
      )
      .map((s) => ({ ...s, dist: distanceTo(loc, s) }));
    // ร้านเปิดก่อนเสมอ → (เลือกเรียง) คิวน้อยสุด / ใกล้สุด → ระยะใกล้ · ร้านที่ลงโฆษณาไม่ถูกดันในรายการนี้ (มีการ์ดโฆษณาแยกด้านบน)
    return list.sort(
      (a, b) =>
        Number(b.is_open) - Number(a.is_open) ||
        (sortBy === "wait" ? a.queue_count - b.queue_count : 0) ||
        (sortBy === "near" ? (a.dist?.m ?? 1e9) - (b.dist?.m ?? 1e9) : 0) ||
        (found ? (found.by.get(a.id)?.rank ?? 0) - (found.by.get(b.id)?.rank ?? 0) : 0) ||
        (a.dist?.m ?? 1e9) - (b.dist?.m ?? 1e9)
    );
  }, [shops, q, found, filter, cuisine, loc, openOnly, favOnly, sortBy, favs.ids]);
  // การ์ดโฆษณาด้านบนรายการ (ร้านที่เปิดอยู่และตรงกับตัวกรอง ไม่เกิน AD_CARDS ร้าน) — คิดเงินเมื่อสั่งจากการ์ดนี้แล้วสำเร็จ
  // ค้นหาอยู่: เซิร์ฟเวอร์เลือกให้ (ร้านที่ตรงก่อน · shared/search-ads.ts)
  const adShops = useMemo(
    () =>
      found
        ? adsFor(
            found,
            (shops ?? []).filter((s) => filter === "all" || s.methods[filter]),
            loc
          ).map((s) => ({ ...s, dist: distanceTo(loc, s) }))
        : shown.filter((s) => s.sponsored && s.is_open).slice(0, AD_CARDS),
    [shown, found, shops, filter, loc]
  );
  useEffect(() => seeAdCards(adShops.map((s) => s.id)), [adShops]);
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
    <ShopCard
      key={ad ? `ad-${s.id}` : s.id}
      shop={s}
      distance={s.dist?.text ?? null}
      ad={ad}
      order={warm ? undefined : i}
      onOpen={ad ? () => (trackAdClick(s.id), markFromAd(s.id)) : undefined}
      fav={favs.ids.has(s.id)}
      onFav={() => favs.toggle(s.id)}
      onShowFavs={() => setFavOnly(true)}
      hit={ad ? undefined : found?.by.get(s.id)}
    />
  );

  if (wide)
    return (
      <Suspense fallback={<Loading />}>
        <HomePopup />
        <WideHome
          pin={<PinBar pin={extras.pin} />}
          groups={at("top", "cats", "banner", "again", "spin", "popular")}
          openCount={shops && openCount}
          demo={demo}
          filter={filter}
          onFilter={setFilter}
          sorting={sorting}
          sorts={[
            [t("เปิดอยู่ตอนนี้"), openOnly, () => setOpenOnly(!openOnly)],
            [t("คิวน้อยสุด"), sortBy === "wait", () => setSortBy(sortBy === "wait" ? "auto" : "wait")],
            [t("ใกล้สุด"), sortBy === "near", sortNear],
            [t("ร้านโปรด"), favOnly, () => (me?.user ? setFavOnly(!favOnly) : navigate(`/login?next=${encodeURIComponent("/")}`))],
          ]}
          cuisine={cuisine}
          onCuisine={setCuisine}
          searching={!!q}
          note={locError}
          located={!!loc}
          onLocate={() => askLoc().catch((e) => setLocError(e.message))}
          banner={bannerStrip}
          again={again ?? []}
          hits={found && <SearchNote found={found} count={shown.length} />}
          state={
            error || (q && searchError) ? (
              <ErrorBox message={error ?? searchError} />
            ) : !shops || (q && !found) ? (
              <SkeletonList label={t("กำลังโหลดร้าน")} />
            ) : (
              !shown.length && !none && <EmptyState icon={STORE_ICON} title={favOnly && !favs.ids.size ? t("ยังไม่มีร้านโปรด") : t("ยังไม่มีร้านที่ตรงกับที่ค้นหา")} />
            )
          }
          cards={[...adShops.map((s, i) => card(s, i, true)), ...shown.map((s, i) => card(s, i + adShops.length))]}
        />
      </Suspense>
    );
  // ส่วนใต้หมวดหมู่
  const rest = (
    <>
      {at("cats")}
      {!cuisine && bannerStrip}
      {at("banner")}
      {!cuisine &&
        (againSlot === "show" ? (
          <OrderAgain list={again ?? []} />
        ) : (
          <SlotHold slot={againSlot}>
            <div className="skel" style={{ height: slots?.again }} />
          </SlotHold>
        ))}
      {at("again")}
      {!cuisine && <SpinEntry />}
      {at("spin")}
      {popular.length > 1 && !cuisine && (
        <section className="stack" style={{ gap: 8 }}>
          <h2 className="home-h">{t("ยอดนิยมใกล้คุณ")}</h2>
          <div className="popular-row">
            {popular.map((s) => (
              <Link key={s.id} href={`/s/${s.id}`} className="popular-card">
                <span className="popular-img" aria-hidden="true">
                  {s.image_url ? <Photo src={thumbUrl(s.image_url)!} /> : initialOf(s.name)}
                </span>
                <strong>{s.name}</strong>
                <span className="popular-sub">
                  {s.rating != null && <b>★ {s.rating.toFixed(1)}</b>}
                  {queueText(s)}
                </span>
                <span className={s.methods.delivery ? "popular-way" : "popular-sub"}>
                  {s.methods.delivery ? t("มีส่ง") : s.methods.dinein ? t("กินที่ร้านได้") : t("รับที่ร้าน")}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}
      {at("popular")}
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
      {shops && !openCount && <span className="small muted">{t("ตอนนี้ร้านปิดหมด ดูเมนูไว้ก่อนได้")}</span>}
      {!shops && error ? <LoadError message={error} onRetry={() => loadShops()} /> : <ErrorBox message={error} />}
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
    </>
  );
  const body = (
    <div className="phone-body">
      {naming && <PhonePlace loc={loc} onClose={() => setNaming(false)} askLoc={askLoc} />}
      <h1 className="sr-only">{t("หน้าแรก")}</h1>
      <div className="home-hero">
        <div className="home-head">
          <button
            type="button"
            className="home-place"
            onClick={() => setNaming(true)}
            aria-haspopup="dialog"
            aria-label={t("สั่งจาก {0} แตะเพื่อเปลี่ยน", { 0: spot.text })}
          >
            <span className="home-place-label">{t("สั่งจาก")}</span>
            <span className="home-place-name">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z" />
              </svg>
              <span>{spot.text}</span>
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
        <PinBar pin={extras.pin} />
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
              {t("คิวน้อยสุด")}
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
      {/* เน็ตหลุดและยังไม่มีร้าน: เลือกหมวดไปก็ไม่มีอะไรให้ดู ให้ปุ่มลองใหม่ขึ้นมาแทน */}
      {(ready || !error) && (
        <>
          {ready && at("top")}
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
        </>
      )}
      {ready ? (
        rest
      ) : error ? (
        <PhLoadError message={error} onRetry={() => loadShops()}>
          {me?.user && (
            <Link href="/orders" className="ph-link">
              {t("ดูออเดอร์ที่กำลังทำ")}
            </Link>
          )}
        </PhLoadError>
      ) : (
        <SkeletonList rows={5} label={t("กำลังโหลดร้าน")} />
      )}
    </div>
  );
  return (
    <div className="phone home-page">
      <PullPinto onRefresh={() => Promise.all([loadShops(), loadBanners(), loadExtras()])}>{body}</PullPinto>
      <OrderStatusBar />
      <SlowNet waiting={!shops && !error} onRetry={() => loadShops()} />
      <TabBar active="home" />
      <HomePopup />
    </div>
  );
}

/** ที่ว่างที่จองไว้ให้ส่วนที่ยังโหลดไม่เสร็จ */
function SlotHold({ slot, children }: { slot: Slot; children: ReactNode }) {
  if (slot === "none" || slot === "show") return null;
  return (
    <div className="stack" style={{ gap: 8, visibility: slot === "blank" ? "hidden" : undefined }} aria-hidden="true">
      {children}
    </div>
  );
}

/** ทางเข้าจับฉลาก (หน้าแรก) · ปิ่นโตเหมือนหน้าจับฉลาก */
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
      <Pinto height={48} />
      <span className="spin-entry-text">
        <strong>{t("คิดไม่ออก? เขย่าปิ่นโตเลย")}</strong>
        <span>{t("แตะปิ่นโต ได้ร้านเดียวไปเลย")}</span>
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
                <span className="banner-name">
                  {b.shop_name.replace(/\s*\[ตัวอย่าง\]$/, "")}
                  <small>{t("แตะเพื่อดูร้าน")}</small>
                </span>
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
