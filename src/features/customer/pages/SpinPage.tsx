/**
 * สุ่มเปิดการ์ด (แท็บ "วงล้อ", หน้า /spin): สุ่มร้าน หรือสุ่มเมนู จากร้านจริง
 * ตัวกรอง เปิดอยู่ตอนนี้ / งบต่อเมนู / วิธีรับ → แจกการ์ดคว่ำ 3 ใบ (ไม่เห็นชื่อจนกว่าจะเปิด)
 * → แตะการ์ด หรือเขย่ามือถือ → การ์ดพลิก → การ์ดผล (ไปที่ร้าน / สั่งเมนูนี้ / สุ่มใหม่ / ไม่เอาอันนี้)
 * ชื่อบนการ์ดใส่ลงหน้าเว็บตอนเปิดแล้วเท่านั้น · กรองใน shared/spin.ts · ลดการเคลื่อนไหว = ไม่พลิก ไม่สับ แสดงผลทันที
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { api, baht } from "@/lib/api.ts";
import { t } from "@/lib/i18n.ts";
import { Link } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { TabBar } from "@/features/customer/components/TabBar.tsx";
import { EmptyState, reducedMotion } from "@/lib/motion.tsx";
import { queueText } from "@/lib/queue-text.ts";
import { SPIN_BUDGETS, SPIN_CARDS, isShake, pickSlots, spinMenus, spinShops, type SpinMethod } from "@shared/spin.ts";
import { thumbUrl } from "@/lib/thumb.ts";

type Shop = {
  id: string;
  name: string;
  image_url: string | null;
  cuisine: string | null;
  description: string;
  is_open: boolean;
  methods: { pickup: boolean; delivery: boolean; dinein: boolean };
  prep_minutes: number;
  queue_count: number;
  queue_minutes: number;
  rating: number | null;
};
type Menu = { id: string; name: string; price: number; image_url: string | null; shop_id: string; shop_name: string };
type Mode = "shop" | "menu";
type Slot = { id: string; label: string };

const METHODS: [SpinMethod, string][] = [
  ["all", "ทุกวิธีรับ"],
  ["pickup", "รับที่ร้าน"],
  ["delivery", "ร้านส่ง"],
  ["dinein", "กินที่ร้าน"],
];
/** เวลาพลิกการ์ด / สับการ์ด (ms) ตรงกับ CSS .flip-card และ .flip-deck.shuffling */
const FLIP_MS = 650;
const SHUFFLE_MS = 550;

export default function SpinPage() {
  const { me } = useSession();
  const demo = !!me?.user?.is_demo;
  const [shops, setShops] = useState<Shop[] | null>(null);
  const [menus, setMenus] = useState<Menu[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("shop");
  const [openOnly, setOpenOnly] = useState(true);
  const [budget, setBudget] = useState(0);
  const [method, setMethod] = useState<SpinMethod>("all");
  const [skip, setSkip] = useState<Set<string>>(() => new Set());
  const [deal, setDeal] = useState(0);
  const [flipped, setFlipped] = useState<number | null>(null);
  const [shuffling, setShuffling] = useState(false);
  const [winner, setWinner] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [motion, setMotion] = useState<"none" | "ask" | "on">("none");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    setError(null);
    const opt = <T,>(p: Promise<T>, empty: T) => (demo ? p.catch(() => empty) : Promise.resolve(empty));
    Promise.all([
      api<{ shops: Shop[] }>("/shops"),
      api<{ items: Menu[] }>("/spin/menu"),
      opt(api<{ shops: Shop[] }>("/demo/shops"), { shops: [] as Shop[] }),
      opt(api<{ items: Menu[] }>("/demo/spin/menu"), { items: [] as Menu[] }),
    ])
      .then(([s, m, ds, dm]) => {
        setShops([...ds.shops, ...s.shops]);
        setMenus([...dm.items, ...m.items]);
      })
      .catch((e) => setError(e.message));
  }, [demo, reload]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const filter = { openOnly, budget, method };
  const candidates: Slot[] = useMemo(() => {
    if (!shops || !menus) return [];
    return mode === "shop"
      ? spinShops(shops, menus, filter, skip).map((s) => ({ id: s.id, label: s.name }))
      : spinMenus(menus, shops, filter, skip).map((m) => ({ id: m.id, label: m.name }));
  }, [shops, menus, mode, openOnly, budget, method, skip]);
  // การ์ด 3 ใบ: แจกใหม่เมื่อเงื่อนไขเปลี่ยน หรือกดสุ่มใหม่
  const cards = useMemo(() => pickSlots(candidates, Math.random, SPIN_CARDS), [candidates, deal]);

  // แจกใหม่ = คว่ำทุกใบ ปิดการ์ดผล แล้วสับสั้นๆ
  useEffect(() => {
    clearTimeout(timer.current);
    setFlipped(null);
    setWinner(null);
    if (reducedMotion() || cards.length === 0) return setShuffling(false);
    setShuffling(true);
    timer.current = setTimeout(() => setShuffling(false), SHUFFLE_MS);
  }, [cards]);

  const busy = shuffling || (flipped != null && !winner);
  const open = (i: number) => {
    if (busy || flipped != null || !cards[i]) return;
    setFlipped(i);
    if (reducedMotion()) return setWinner(cards[i].id);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setWinner(cards[i].id), FLIP_MS);
  };
  const openRandom = () => open(Math.floor(Math.random() * cards.length));
  const redeal = () => setDeal((d) => d + 1);

  // เขย่ามือถือ: ยังไม่เปิด = เปิดการ์ดแบบสุ่ม · เปิดแล้ว = แจกใหม่
  const onShake = useRef(() => {});
  onShake.current = () => (flipped == null ? openRandom() : winner && redeal());
  useEffect(() => {
    if (typeof DeviceMotionEvent === "undefined") return;
    const ask = (DeviceMotionEvent as unknown as { requestPermission?: () => Promise<string> }).requestPermission;
    setMotion(ask ? "ask" : "on");
  }, []);
  useEffect(() => {
    if (motion !== "on") return;
    let last: { x: number; y: number; z: number } | null = null;
    let at = 0;
    const h = (e: DeviceMotionEvent) => {
      const a = e.accelerationIncludingGravity;
      if (!a || a.x == null || a.y == null || a.z == null) return;
      const cur = { x: a.x, y: a.y, z: a.z };
      const now = Date.now();
      if (last && isShake(last, cur) && now - at > 1200) {
        at = now;
        onShake.current();
      }
      last = cur;
    };
    window.addEventListener("devicemotion", h);
    return () => window.removeEventListener("devicemotion", h);
  }, [motion]);
  const allowShake = () => {
    const ask = (DeviceMotionEvent as unknown as { requestPermission?: () => Promise<string> }).requestPermission;
    ask?.()
      .then((r) => setMotion(r === "granted" ? "on" : "none"))
      .catch(() => setMotion("none"));
  };

  const clearFilters = () => {
    setOpenOnly(false);
    setBudget(0);
    setMethod("all");
    setSkip(new Set());
  };
  // ไม่เอาอันนี้: เอาออกจากกอง แล้วแจกใหม่ (cards คำนวณใหม่จาก candidates เอง)
  const skipWinner = () => {
    if (winner) setSkip(new Set([...skip, winner]));
  };

  const shop = winner && mode === "shop" ? shops?.find((s) => s.id === winner) : undefined;
  const menu = winner && mode === "menu" ? menus?.find((m) => m.id === winner) : undefined;
  const menuShop = menu ? shops?.find((s) => s.id === menu.shop_id) : undefined;
  const loading = !error && (!shops || !menus);
  const lock = busy;

  return (
    <div className="phone spin-page">
      <div className="phone-body">
        <div className="spin-hero">
          <h1>{t("สุ่มเปิดการ์ด")}</h1>
          <span>{t("คิดไม่ออกว่าจะกินอะไร เปิดการ์ดสัก 1 ใบ")}</span>
          <div className="seg" role="group" aria-label={t("สุ่มอะไร")}>
            <button aria-pressed={mode === "shop"} disabled={lock} onClick={() => setMode("shop")}>
              {t("สุ่มร้าน")}
            </button>
            <button aria-pressed={mode === "menu"} disabled={lock} onClick={() => setMode("menu")}>
              {t("สุ่มเมนู")}
            </button>
          </div>
        </div>

        <div className="chips" role="group" aria-label={t("ตัวกรองการสุ่ม")}>
          <button className={`chip${openOnly ? " on" : ""}`} aria-pressed={openOnly} disabled={lock} onClick={() => setOpenOnly(!openOnly)}>
            {t("เปิดอยู่ตอนนี้")}
          </button>
          {METHODS.map(([k, label]) => (
            <button key={k} className={`chip${method === k ? " on" : ""}`} aria-pressed={method === k} disabled={lock} onClick={() => setMethod(k)}>
              {t(label)}
            </button>
          ))}
        </div>
        <div className="chips" role="group" aria-label={t("งบต่อเมนู")}>
          {SPIN_BUDGETS.map((b) => (
            <button key={b} className={`chip${budget === b ? " on" : ""}`} aria-pressed={budget === b} disabled={lock} onClick={() => setBudget(b)}>
              {b ? t("ไม่เกิน {0}", { 0: baht(b) }) : t("ทุกราคา")}
            </button>
          ))}
        </div>

        <ErrorBox message={error} />
        {error && (
          <button className="btn" onClick={() => setReload(reload + 1)}>
            {t("ลองอีกครั้ง")}
          </button>
        )}
        {loading && (
          <div className="flip-deck" role="status" aria-label={t("กำลังโหลดร้านและเมนู")}>
            {[0, 1, 2].map((i) => (
              <div key={i} className="flip-card skel" />
            ))}
          </div>
        )}

        {!loading && !error && candidates.length === 0 && (
          <EmptyState
            icon={CARDS_ICON}
            title={skip.size ? t("ข้ามไปหมดแล้ว") : mode === "shop" ? t("ไม่มีร้านที่ตรงเงื่อนไข") : t("ไม่มีเมนูที่ตรงเงื่อนไข")}
            sub={skip.size ? t("เริ่มใหม่เพื่อเอาที่ข้ามไว้กลับมาสุ่ม") : t("ลองเปลี่ยนงบ วิธีรับ หรือปิด “เปิดอยู่ตอนนี้”")}
          >
            <button className="btn" onClick={clearFilters}>
              {skip.size ? t("เริ่มใหม่") : t("ล้างตัวกรอง")}
            </button>
          </EmptyState>
        )}

        {!loading && cards.length > 0 && (
          <>
            <p className="spin-count" aria-live="polite">
              {mode === "shop" ? t("ตรงเงื่อนไข {0} ร้าน", { 0: candidates.length }) : t("ตรงเงื่อนไข {0} เมนู", { 0: candidates.length })}
              {t(" · แจกการ์ด {0} ใบ", { 0: cards.length })}
            </p>
            <div
              className={`flip-deck${shuffling ? " shuffling" : ""}${flipped != null ? " picked" : ""}`}
              role="group"
              aria-label={t("การ์ดคว่ำ {0} ใบ", { 0: cards.length })}
            >
              {cards.map((c, i) => {
                const up = flipped === i;
                return (
                  <button
                    key={`${deal}-${c.id}`}
                    className={`flip-card${up ? " up" : ""}${flipped != null && !up ? " out" : ""}`}
                    style={{ ["--i" as string]: i }}
                    onClick={() => open(i)}
                    disabled={busy || flipped != null}
                    aria-label={up ? c.label : t("เปิดการ์ดใบที่ {0}", { 0: i + 1 })}
                  >
                    <span className="flip-inner" aria-hidden="true">
                      <span className="flip-back">
                        <span className="flip-q">?</span>
                      </span>
                      {/* ใส่ชื่อเฉพาะใบที่เปิดแล้ว: ใบคว่ำไม่มีชื่อในหน้าเว็บเลย */}
                      <span className="flip-front">{up && <CardFace slot={c} mode={mode} shops={shops} menus={menus} />}</span>
                    </span>
                  </button>
                );
              })}
            </div>
            {flipped == null && (
              <>
                <p className="flip-hint">{motion === "on" ? t("แตะการ์ด 1 ใบ หรือเขย่ามือถือ") : t("แตะการ์ด 1 ใบเพื่อเปิด")}</p>
                <button className="btn primary block spin-go" onClick={openRandom} disabled={busy}>
                  {t("สุ่มเปิดให้ 1 ใบ")}
                </button>
                {motion === "ask" && (
                  <button className="btn ghost block" onClick={allowShake}>
                    {t("เปิดใช้การเขย่ามือถือ")}
                  </button>
                )}
              </>
            )}
          </>
        )}

        <div aria-live="assertive" className="sr-only">
          {shop && t("ได้ร้าน {0}", { 0: shop.name })}
          {menu && t("ได้เมนู {0} จาก {1}", { 0: menu.name, 1: menu.shop_name })}
        </div>

        {shop && (
          <section className="spin-result an-up" aria-label={t("ผลการสุ่ม")}>
            <span className="spin-result-kicker">{t("การ์ดของคุณคือร้านนี้")}</span>
            <div className="spin-result-row">
              <div className="thumb" aria-hidden="true">
                {shop.image_url ? <img src={thumbUrl(shop.image_url)!} alt="" /> : shop.name.slice(0, 1)}
              </div>
              <div className="stack" style={{ gap: 4, minWidth: 0 }}>
                <strong className="spin-result-name">{shop.name}</strong>
                <span className="small muted">
                  {[shop.cuisine ? t(shop.cuisine) : shop.description, shop.rating != null && `★ ${shop.rating.toFixed(1)}`].filter(Boolean).join(" · ")}
                </span>
                {shop.is_open ? (
                  <span className={`queue-tag${shop.queue_count ? "" : " free"}`}>{queueText(shop)}</span>
                ) : (
                  <span className="pill">{t("ปิดอยู่")}</span>
                )}
              </div>
            </div>
            <Link href={`/s/${shop.id}`} className="btn primary block">
              {shop.is_open ? t("ไปที่ร้าน") : t("ดูร้าน")}
            </Link>
            <ResultActions onAgain={redeal} onSkip={skipWinner} />
          </section>
        )}
        {menu && (
          <section className="spin-result an-up" aria-label={t("ผลการสุ่ม")}>
            <span className="spin-result-kicker">{t("การ์ดของคุณคือเมนูนี้")}</span>
            <div className="spin-result-row">
              <div className="thumb" aria-hidden="true">
                {menu.image_url ? <img src={thumbUrl(menu.image_url)!} alt="" /> : menu.name.slice(0, 1)}
              </div>
              <div className="stack" style={{ gap: 4, minWidth: 0 }}>
                <strong className="spin-result-name">{menu.name}</strong>
                <span className="small muted">{menu.shop_name}</span>
                <span className="price">{baht(menu.price)}</span>
              </div>
            </div>
            {menuShop && !menuShop.is_open && <span className="small muted">{t("ร้านปิดอยู่ตอนนี้ ยังสั่งไม่ได้")}</span>}
            <Link href={`/s/${menu.shop_id}#item-${menu.id}`} className="btn primary block">
              {menuShop && !menuShop.is_open ? t("ดูร้าน") : t("สั่งเมนูนี้")}
            </Link>
            <ResultActions onAgain={redeal} onSkip={skipWinner} />
          </section>
        )}
      </div>
      <TabBar active="spin" />
    </div>
  );
}

function ResultActions({ onAgain, onSkip }: { onAgain: () => void; onSkip: () => void }) {
  return (
    <div className="spin-result-actions">
      <button className="btn block" onClick={onAgain}>
        {t("แจกการ์ดใหม่")}
      </button>
      <button className="btn ghost block" onClick={onSkip}>
        {t("ไม่เอาอันนี้ สุ่มใหม่")}
      </button>
    </div>
  );
}

/** หน้าการ์ดที่เปิดแล้ว: รูป + ชื่อ (+ ราคาถ้าเป็นเมนู) */
function CardFace({ slot, mode, shops, menus }: { slot: Slot; mode: Mode; shops: Shop[] | null; menus: Menu[] | null }) {
  const item = mode === "shop" ? shops?.find((s) => s.id === slot.id) : menus?.find((m) => m.id === slot.id);
  const img = item?.image_url;
  return (
    <>
      <span className="flip-img">{img ? <img src={img} alt="" /> : slot.label.slice(0, 1)}</span>
      <span className="flip-name">{slot.label}</span>
      {mode === "menu" && item && "price" in item && <span className="flip-price">{baht(item.price)}</span>}
    </>
  );
}

const CARDS_ICON = (
  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
    <rect x="3" y="6" width="9" height="13" rx="2" transform="rotate(-8 7.5 12.5)" />
    <rect x="12" y="5" width="9" height="13" rx="2" transform="rotate(8 16.5 11.5)" />
  </svg>
);
