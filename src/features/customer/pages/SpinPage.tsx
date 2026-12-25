/**
 * จับฉลาก (แท็บ "จับฉลาก", หน้า /spin): เขย่าปิ่นโต แล้วได้ร้านเดียว
 * ตัวกรอง เปิดอยู่เท่านั้น / งบ (เมนูถูกสุดของร้านไม่เกินงบ) / วิธีรับ → แตะปิ่นโต, กดปุ่ม หรือเขย่ามือถือ
 * → ปิ่นโตสั่นสั้น ๆ (ลดการเคลื่อนไหว = ข้าม) → การ์ดร้าน 1 ร้าน (ไปที่ร้าน / เขย่าใหม่ / ไม่เอาร้านนี้วันนี้)
 * "ไม่เอาร้านนี้วันนี้" เก็บใน localStorage ตามวันที่เวลาไทย ข้ามวันแล้วล้างเอง · กรองใน shared/spin.ts
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { api, baht } from "@/lib/api.ts";
import { t } from "@/lib/i18n.ts";
import { Link } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { TabBar } from "@/features/customer/components/TabBar.tsx";
import { EmptyState, reducedMotion } from "@/lib/motion.tsx";
import { distanceTo, useMyLocation } from "@/lib/location.ts";
import { waitMinutes } from "@/lib/queue-text.ts";
import { thumbUrl } from "@/lib/thumb.ts";
import { isShake, spinShops, type SpinMethod } from "@shared/spin.ts";
import { bkkYmd } from "@shared/closures.ts";
import { customerSound } from "@/lib/sound.ts";
import { useWide } from "@/lib/use-wide.ts";
import { PhIcon, PhSheet, PhThumb, Pinto } from "@/features/customer/phone/kit.tsx";
import { initialOf } from "@/lib/initial.ts";

type Shop = {
  id: string;
  name: string;
  image_url: string | null;
  cuisine: string | null;
  description: string;
  lat: number | null;
  lng: number | null;
  is_open: boolean;
  methods: { pickup: boolean; delivery: boolean; dinein: boolean };
  prep_minutes: number;
  queue_count: number;
  queue_minutes: number;
  rating: number | null;
};
type Menu = { id: string; name: string; price: number; image_url: string | null; shop_id: string; shop_name: string };
type Skipped = { day: string; ids: string[] };

/** งบ (สตางค์) ตามดีไซน์ · 0 = ไม่จำกัด */
const BUDGETS = [0, 4000, 5000, 8000];
const METHODS: [SpinMethod, string][] = [
  ["all", "ทุกแบบ"],
  ["pickup", "รับที่ร้าน"],
  ["delivery", "ร้านส่ง"],
  ["dinein", "กินที่ร้าน"],
];
const METHOD_NAMES: Record<Exclude<SpinMethod, "all">, string> = { pickup: "รับที่ร้าน", delivery: "ร้านส่ง", dinein: "กินที่ร้าน" };
/** เวลาปิ่นโตสั่น (ms) ตรงกับ CSS .spn-pinto.shaking */
const SHAKE_MS = 700;
const SKIP_KEY = "ktn_spin_skip";

const today = () => bkkYmd(Math.floor(Date.now() / 1000));
function loadSkipped(): Skipped {
  try {
    const v = JSON.parse(localStorage.getItem(SKIP_KEY) ?? "null") as Skipped | null;
    if (v && v.day === today() && Array.isArray(v.ids)) return v;
  } catch {}
  return { day: today(), ids: [] };
}
function saveSkipped(v: Skipped) {
  try {
    if (v.ids.length) localStorage.setItem(SKIP_KEY, JSON.stringify(v));
    else localStorage.removeItem(SKIP_KEY);
  } catch {}
}

export default function SpinPage() {
  const { me } = useSession();
  const wide = useWide();
  const [filterOpen, setFilterOpen] = useState(false);
  const demo = !!me?.user?.is_demo;
  const [loc] = useMyLocation();
  const [shops, setShops] = useState<Shop[] | null>(null);
  const [menus, setMenus] = useState<Menu[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [openOnly, setOpenOnly] = useState(true);
  const [budget, setBudget] = useState(0);
  const [method, setMethod] = useState<SpinMethod>("all");
  const [skipped, setSkipped] = useState<Skipped>(loadSkipped);
  const [shaking, setShaking] = useState(false);
  const [winner, setWinner] = useState<string | null>(null);
  const [pool, setPool] = useState(0);
  const [announce, setAnnounce] = useState("");
  const [motion, setMotion] = useState<"none" | "ask" | "on">("none");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const gotRef = useRef<HTMLHeadingElement>(null);
  const pintoRef = useRef<HTMLButtonElement>(null);
  // ย้ายโฟกัสหลังเปลี่ยนหน้าจอ (ไม่ย้ายตอนเปิดหน้าครั้งแรก)
  const focusNext = useRef<"got" | "pinto" | "title" | null>(null);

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
  const skipSet = useMemo(() => new Set(skipped.ids), [skipped]);
  const candidates = useMemo(() => (shops && menus ? spinShops(shops, menus, filter, skipSet) : []), [shops, menus, openOnly, budget, method, skipSet]);
  const shop = winner ? shops?.find((s) => s.id === winner) : undefined;
  const view = shop && !shaking ? "result" : "pick";

  useEffect(() => {
    const target = focusNext.current;
    if (!target) return;
    const el = target === "got" ? gotRef.current : target === "pinto" ? (pintoRef.current ?? titleRef.current) : titleRef.current;
    if (!el) return;
    focusNext.current = null;
    el.focus();
  });

  /** สุ่ม 1 ร้านจากที่ตรงเงื่อนไข · avoid = ร้านที่เพิ่งได้ (ไม่ให้ได้ซ้ำทันทีถ้ามีร้านอื่น) */
  const roll = (ids: string[] = skipped.ids, avoid: string | null = null) => {
    if (!shops || !menus || shaking) return;
    const list = spinShops(shops, menus, filter, new Set(ids));
    if (!list.length) {
      setWinner(null);
      setAnnounce(t("ไม่มีร้านที่ตรงเงื่อนไขแล้ว"));
      focusNext.current = "title";
      return;
    }
    const from = avoid && list.length > 1 ? list.filter((s) => s.id !== avoid) : list;
    const pick = from[Math.floor(Math.random() * from.length)];
    const done = () => {
      setShaking(false);
      setPool(list.length);
      setWinner(pick.id);
      setAnnounce(t("ได้ร้าน {0}", { 0: pick.name }));
      focusNext.current = "got";
    };
    clearTimeout(timer.current);
    if (reducedMotion()) return done();
    customerSound("shake");
    setAnnounce(t("กำลังเขย่าปิ่นโต"));
    setShaking(true);
    timer.current = setTimeout(done, SHAKE_MS);
  };

  // ไม่เอาร้านนี้วันนี้: เก็บไว้ถึงเที่ยงคืนเวลาไทย แล้วสุ่มใหม่ทันที
  const skipToday = () => {
    if (!winner) return;
    const base = skipped.day === today() ? skipped.ids : [];
    const next = { day: today(), ids: [...new Set([...base, winner])] };
    setSkipped(next);
    saveSkipped(next);
    roll(next.ids, winner);
  };
  const bringBack = () => {
    const next = { day: today(), ids: [] };
    setSkipped(next);
    saveSkipped(next);
    focusNext.current = "pinto";
  };
  const clearFilters = () => {
    setOpenOnly(false);
    setBudget(0);
    setMethod("all");
    focusNext.current = "pinto";
  };
  const backToFilters = () => {
    setWinner(null);
    focusNext.current = "pinto";
  };

  // เขย่ามือถือ: หน้าเลือก = สุ่ม · หน้าผล = เขย่าใหม่
  const onShake = useRef(() => {});
  onShake.current = () => (view === "result" ? roll(skipped.ids, winner) : candidates.length > 0 && roll());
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

  const loading = !error && (!shops || !menus);
  const budgetLabel = (b: number) => (b ? t("≤ {0}", { 0: baht(b) }) : t("ไม่จำกัดงบ"));
  const methodLabel = METHODS.find(([k]) => k === method)?.[1] ?? "ทุกแบบ";
  const summary = [openOnly ? t("เปิดอยู่") : t("ทุกร้าน"), budgetLabel(budget), t(methodLabel)].join(" · ");
  const filtered = openOnly || budget > 0 || method !== "all";

  // มือถือ (M-Spin): ปิ่นโตใหญ่กลางจอ ได้ร้านแล้วขึ้นการ์ดใต้ปิ่นโต · ตัวกรองอยู่หลังปุ่มมุมขวา
  // ปุ่มไม่ใช้ disabled ระหว่างเขย่า (โฟกัสจะหลุด) — roll() กันกดซ้ำเอง
  if (!wide) {
    const filtered = !openOnly || budget > 0 || method !== "all";
    const none = !error && !loading && candidates.length === 0;
    const again = () => roll(skipped.ids, winner);
    const from = shop ? menus?.filter((m) => m.shop_id === shop.id).map((m) => m.price) : undefined;
    const lead = error
      ? ""
      : loading
        ? t("กำลังโหลดร้าน…")
        : none
          ? t("ไม่มีร้านที่ตรงเงื่อนไข")
          : openOnly
            ? t("ได้ร้านเดียวไปเลย จากร้านที่เปิดอยู่ {0} ร้าน", { 0: candidates.length })
            : t("ได้ร้านเดียวไปเลย จาก {0} ร้าน", { 0: candidates.length });
    return (
      <div className="phone ph ph-spin">
        <header className="ph-title">
          <h1 ref={titleRef} tabIndex={-1}>
            {t("คิดไม่ออก เขย่าเลย")}
          </h1>
          <button
            type="button"
            className="ph-round solid"
            onClick={() => setFilterOpen(true)}
            aria-label={filtered ? t("ตัวกรอง: {0}", { 0: summary }) : t("ตัวกรอง")}
            aria-haspopup="dialog"
          >
            <PhIcon name="filter" />
            {filtered && <i aria-hidden="true" />}
          </button>
        </header>
        <p className="ph-sub">{lead}</p>
        <ErrorBox message={error} />
        <button type="button" ref={pintoRef} className={`ph-spin-art${shaking ? " shaking" : ""}`} onClick={again} aria-label={t("แตะปิ่นโตเพื่อสุ่มร้าน")}>
          <Pinto height={306} />
        </button>
        <div className="ph-spin-got">
          {shop && !shaking ? (
            <>
              <Link href={`/s/${shop.id}`} className="ph-spin-card" key={shop.id}>
                <PhThumb src={shop.image_url ? thumbUrl(shop.image_url) : null} size={76} />
                <span className="txt">
                  <strong>{shop.name}</strong>
                  <small>
                    {[
                      distanceTo(loc, shop)?.text,
                      shop.is_open ? t("ราว {0} นาที", { 0: waitMinutes(shop.queue_count, shop.prep_minutes, shop.queue_minutes) }) : t("ปิดอยู่"),
                      from?.length ? t("เริ่ม {0}", { 0: baht(Math.min(...from)) }) : null,
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  </small>
                </span>
                <PhIcon name="next" size={20} />
              </Link>
              <button type="button" className="ph-link quiet" onClick={skipToday}>
                {t("ไม่เอาร้านนี้วันนี้")}
              </button>
            </>
          ) : none ? (
            <>
              <p>{skipped.ids.length ? t("ร้านที่ตรงเงื่อนไขถูกข้ามไว้วันนี้ทั้งหมด") : t("ลองปิด “เปิดอยู่เท่านั้น” หรือเพิ่มงบ")}</p>
              {skipped.ids.length > 0 && (
                <button type="button" className="ph-link" onClick={bringBack}>
                  {t("ล้างร้านที่ข้ามไว้วันนี้")}
                </button>
              )}
            </>
          ) : (
            !error && (
              <>
                <p>{motion === "on" ? t("เขย่าเครื่อง หรือแตะที่ปิ่นโต") : t("แตะที่ปิ่นโต หรือกดปุ่มด้านล่าง")}</p>
                {motion === "ask" && (
                  <button type="button" className="ph-link" onClick={allowShake}>
                    {t("เปิดใช้การเขย่ามือถือ")}
                  </button>
                )}
              </>
            )
          )}
        </div>
        {error ? (
          <button type="button" className="ph-btn primary" onClick={() => setReload(reload + 1)}>
            {t("ลองอีกครั้ง")}
          </button>
        ) : (
          <button type="button" className="ph-btn primary" onClick={again} disabled={loading || none}>
            {winner ? t("เขย่าอีกที") : t("เขย่าเลย")}
          </button>
        )}
        <div className="sr-only" aria-live="polite">
          {announce}
        </div>
        <TabBar active="spin" />
        {filterOpen && (
          <PhSheet label={t("ร้านแบบไหน")} onClose={() => setFilterOpen(false)}>
            {(close) => (
              <>
                <h2>{t("ร้านแบบไหน")}</h2>
                <button type="button" className="switch ph-switch" role="switch" aria-checked={openOnly} onClick={() => setOpenOnly(!openOnly)}>
                  <span>{t("เปิดอยู่เท่านั้น")}</span>
                  <span className="track" aria-hidden="true">
                    <span className="thumb" />
                  </span>
                </button>
                <h3>{t("งบต่อเมนู")}</h3>
                <div className="ph-chips" role="group" aria-label={t("งบต่อเมนู")}>
                  {BUDGETS.map((b) => (
                    <button key={b} type="button" aria-pressed={budget === b} onClick={() => setBudget(b)}>
                      {b ? t("ไม่เกิน {0}", { 0: baht(b) }) : t("ไม่จำกัด")}
                    </button>
                  ))}
                </div>
                <h3>{t("วิธีรับ")}</h3>
                <div className="ph-chips" role="group" aria-label={t("วิธีรับอาหาร")}>
                  {METHODS.map(([k, label]) => (
                    <button key={k} type="button" aria-pressed={method === k} onClick={() => setMethod(k)}>
                      {t(label)}
                    </button>
                  ))}
                </div>
                <button type="button" className="ph-btn primary" onClick={close}>
                  {candidates.length ? t("ใช้ตัวกรองนี้ {0} ร้าน", { 0: candidates.length }) : t("ไม่มีร้านที่ตรงเงื่อนไข")}
                </button>
              </>
            )}
          </PhSheet>
        )}
      </div>
    );
  }

  return (
    <div className="phone spn-page">
      <div className="phone-body spn-body">
        {view === "result" && shop ? (
          <>
            <header className="spn-head spn-head-row">
              <h1>{t("จับฉลาก")}</h1>
              <button type="button" className="spn-summary" onClick={backToFilters} aria-label={t("เปลี่ยนเงื่อนไข: {0}", { 0: summary })}>
                {summary}
              </button>
            </header>
            <section className="spn-result an-up" aria-labelledby="spn-got">
              <div className="spn-banner">
                <Pinto height={64} />
                <div className="spn-banner-text">
                  <h2 id="spn-got" ref={gotRef} tabIndex={-1}>
                    {t("ได้ร้านนี้!")}
                  </h2>
                  <span>{t("สุ่มจาก {0} ร้านแถวนี้", { 0: pool })}</span>
                </div>
              </div>
              <ShopResult shop={shop} menus={menus ?? []} distance={distanceTo(loc, shop)?.text ?? null} />
            </section>
            <div className="spn-actions">
              <Link href={`/s/${shop.id}`} className="btn primary block spn-cta">
                {t("ไปที่ร้านนี้")}
              </Link>
              <div className="spn-actions-row">
                <button type="button" className="btn spn-again" onClick={() => roll(skipped.ids, shop.id)}>
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M20 11a8 8 0 1 0-2.3 5.7" />
                    <path d="M20 4v7h-7" />
                  </svg>
                  {t("เขย่าใหม่")}
                </button>
                <button type="button" className="btn spn-skip" onClick={skipToday}>
                  {t("ไม่เอาร้านนี้วันนี้")}
                </button>
              </div>
            </div>
          </>
        ) : (
          <>
            <header className="spn-head">
              <h1 ref={titleRef} tabIndex={-1}>
                {t("คิดไม่ออก เขย่าเลย")}
              </h1>
              <p>{loading ? t("กำลังโหลดร้าน…") : t("ได้ร้านเดียวไปเลย จากร้านที่ตรงเงื่อนไข {0} ร้าน", { 0: candidates.length })}</p>
            </header>

            <section className="spn-filters" aria-label={t("เงื่อนไขการสุ่ม")}>
              <button
                type="button"
                className="switch spn-switch"
                role="switch"
                aria-checked={openOnly}
                disabled={shaking}
                onClick={() => setOpenOnly(!openOnly)}
              >
                <span>{t("เปิดอยู่เท่านั้น")}</span>
                <span className="track" aria-hidden="true">
                  <span className="thumb" />
                </span>
              </button>
              <div className="spn-chips" role="group" aria-label={t("งบต่อเมนู")}>
                {BUDGETS.map((b) => (
                  <button
                    key={b}
                    type="button"
                    className={`spn-chip${budget === b ? " on" : ""}`}
                    aria-pressed={budget === b}
                    disabled={shaking}
                    onClick={() => setBudget(b)}
                  >
                    {budgetLabel(b)}
                  </button>
                ))}
              </div>
              <div className="spn-chips" role="group" aria-label={t("วิธีรับอาหาร")}>
                {METHODS.map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    className={`spn-chip${method === k ? " on" : ""}`}
                    aria-pressed={method === k}
                    disabled={shaking}
                    onClick={() => setMethod(k)}
                  >
                    {t(label)}
                  </button>
                ))}
              </div>
            </section>

            <ErrorBox message={error} />
            {error && (
              <button type="button" className="btn" onClick={() => setReload(reload + 1)}>
                {t("ลองอีกครั้ง")}
              </button>
            )}

            {!error && !loading && candidates.length === 0 ? (
              <div className="spn-empty">
                <EmptyState
                  icon={<PintoIcon />}
                  title={skipped.ids.length && !filtered ? t("วันนี้ข้ามไปหมดทุกร้านแล้ว") : t("ไม่มีร้านที่ตรงเงื่อนไข")}
                  sub={filtered ? t("ลองเปลี่ยนงบ วิธีรับ หรือปิด “เปิดอยู่เท่านั้น”") : skipped.ids.length ? t("เอาร้านที่ข้ามไว้วันนี้กลับมาสุ่มได้") : t("ยังไม่มีร้านให้สุ่มตอนนี้")}
                >
                  <span className="spn-empty-actions">
                    {filtered && (
                      <button type="button" className="btn primary" onClick={clearFilters}>
                        {t("ล้างตัวกรอง")}
                      </button>
                    )}
                    {skipped.ids.length > 0 && (
                      <button type="button" className="btn" onClick={bringBack}>
                        {t("เอาร้านที่ข้ามกลับมา ({0})", { 0: skipped.ids.length })}
                      </button>
                    )}
                  </span>
                </EmptyState>
              </div>
            ) : (
              !error && (
                <>
                  <button
                    type="button"
                    ref={pintoRef}
                    className={`spn-pinto${shaking ? " shaking" : ""}`}
                    onClick={() => roll()}
                    disabled={loading || shaking}
                    aria-label={t("แตะปิ่นโตเพื่อสุ่มร้าน")}
                  >
                    <span className="spn-line l1" aria-hidden="true" />
                    <span className="spn-line l2" aria-hidden="true" />
                    <span className="spn-line r1" aria-hidden="true" />
                    <span className="spn-line r2" aria-hidden="true" />
                    <span className="spn-pinto-art" aria-hidden="true">
                      <Pinto height={230} />
                    </span>
                  </button>
                  <p className="spn-hint">{motion === "on" ? t("เขย่าเครื่อง หรือแตะที่ปิ่นโต") : t("แตะที่ปิ่นโต หรือกดปุ่มด้านล่าง")}</p>
                  {motion === "ask" && matchMedia("(pointer: coarse)").matches && (
                    <button type="button" className="btn ghost spn-allow" onClick={allowShake}>
                      {t("เปิดใช้การเขย่ามือถือ")}
                    </button>
                  )}
                  <button type="button" className="btn primary block spn-cta" onClick={() => roll()} disabled={loading || shaking}>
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
                      <path d="M12 3.5 13.8 10 20.5 12l-6.7 2L12 20.5 10.2 14 3.5 12l6.7-2z" />
                    </svg>
                    {shaking ? t("กำลังเขย่า…") : t("เขย่าเลย")}
                  </button>
                </>
              )
            )}
          </>
        )}
        <div className="sr-only" aria-live="polite">
          {announce}
        </div>
      </div>
      <TabBar active="spin" />
    </div>
  );
}

/** การ์ดร้านที่ได้: รูป ชื่อ ดาว · หมวด ระยะ ราคาเริ่ม · เปิด/ปิด เวลารอ วิธีรับ · เมนูแนะนำ 3 อย่าง (ตามลำดับที่ร้านเรียงไว้) */
function ShopResult({ shop, menus, distance }: { shop: Shop; menus: Menu[]; distance: string | null }) {
  const own = menus.filter((m) => m.shop_id === shop.id);
  const cheapest = own.length ? Math.min(...own.map((m) => m.price)) : null;
  const top = own.slice(0, 3);
  const wait = shop.is_open ? waitMinutes(shop.queue_count, shop.prep_minutes, shop.queue_minutes) : null;
  const ways = (Object.keys(METHOD_NAMES) as (keyof typeof METHOD_NAMES)[]).filter((k) => shop.methods[k]).map((k) => t(METHOD_NAMES[k]));
  const meta = [shop.cuisine ? t(shop.cuisine) : null, distance, cheapest != null ? t("เริ่ม {0}", { 0: baht(cheapest) }) : null].filter(Boolean).join(" · ");
  return (
    <article className="spn-card">
      <div className="spn-card-img" aria-hidden="true">
        {shop.image_url ? <img src={thumbUrl(shop.image_url)!} alt="" /> : <span>{initialOf(shop.name)}</span>}
      </div>
      <div className="spn-card-body">
        <div className="spn-card-title">
          <h3>{shop.name}</h3>
          {shop.rating != null && (
            <span className="spn-rating" aria-label={t("คะแนน {0} จาก 5", { 0: shop.rating.toFixed(1) })}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z" />
              </svg>
              {shop.rating.toFixed(1)}
            </span>
          )}
        </div>
        {meta && <span className="spn-meta">{meta}</span>}
        <div className="spn-tags">
          {shop.is_open ? (
            <span className="spn-tag open">
              <span className="dot" aria-hidden="true" />
              {t("เปิดอยู่")}
            </span>
          ) : (
            <span className="spn-tag closed">{t("ปิดอยู่")}</span>
          )}
          {wait != null && <span className="spn-tag">{t("รอ ~{0} นาที", { 0: wait })}</span>}
          {ways.length > 0 && <span className="spn-tag">{ways.join(" · ")}</span>}
        </div>
        {top.length > 0 && (
          <>
            <h4 className="spn-menu-h">{t("เมนูแนะนำ")}</h4>
            <ul className="spn-menu">
              {top.map((m) => (
                <li key={m.id}>
                  <span className="name">{m.name}</span>
                  <span className="price">{baht(m.price)}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </article>
  );
}

/** ไอคอนปิ่นโตเส้น (หน้าว่าง) เหมือนแท็บจับฉลาก */
function PintoIcon() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6.5 7.5C6.5 2.6 17.5 2.6 17.5 7.5" />
      <rect x="4.5" y="7.5" width="15" height="3" rx="1.5" />
      <rect x="5.5" y="10.5" width="13" height="10.5" rx="2" />
      <path d="M5.5 14h13M5.5 17.5h13" />
    </svg>
  );
}
