/**
 * วงล้อสุ่ม (แท็บ "วงล้อ"): สุ่มร้าน หรือสุ่มเมนู จากร้านจริง
 * ตัวกรอง เปิดอยู่ตอนนี้ / งบต่อเมนู / วิธีรับ → วงล้อสูงสุด 8 ช่อง → หมุน → การ์ดผล (ไปที่ร้าน / สั่งเมนูนี้ / หมุนอีกครั้ง / ไม่เอาอันนี้)
 * กรองและคำนวณมุมใน shared/spin.ts · ลดการเคลื่อนไหว = ไม่หมุน แสดงผลทันที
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
import { SPIN_BUDGETS, pickSlots, spinMenus, spinShops, spinTarget, type SpinMethod } from "@shared/spin.ts";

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
const SPIN_MS = 4200;
/** สีช่องสลับกัน (พื้น, ตัวอักษร) — ตามแคนวาส */
const COLORS: [string, string][] = [
  ["#C2410C", "#FFFFFF"],
  ["#FBBF24", "#1C1917"],
  ["#9A3412", "#FFFFFF"],
  ["#FFF4ED", "#9A3412"],
  ["#EA580C", "#FFFFFF"],
  ["#FDE68A", "#1C1917"],
  ["#7C2D12", "#FFFFFF"],
  ["#FED7AA", "#7C2D12"],
];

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
  const [rot, setRot] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [winner, setWinner] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const respin = useRef(false);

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
  // ช่องบนวงล้อ: สุ่มใหม่เมื่อเงื่อนไขเปลี่ยนเท่านั้น (หมุนอีกครั้ง = วงล้อเดิม)
  const slots = useMemo(() => pickSlots(candidates), [candidates]);

  // เปลี่ยนเงื่อนไข = ปิดการ์ดผลเดิม
  useEffect(() => {
    if (!spinning) setWinner(null);
  }, [mode, openOnly, budget, method]);

  const spin = (list = slots) => {
    if (spinning || list.length === 0) return;
    const index = Math.floor(Math.random() * list.length);
    const target = spinTarget(rot, index, list.length);
    setWinner(null);
    const reduce = reducedMotion();
    setRot(reduce ? target % 360 : target);
    if (reduce) return setWinner(list[index].id);
    setSpinning(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setSpinning(false);
      setWinner(list[index].id);
    }, SPIN_MS);
  };

  const clearFilters = () => {
    setOpenOnly(false);
    setBudget(0);
    setMethod("all");
    setSkip(new Set());
  };
  // ไม่เอาอันนี้: เอาออกจากวงล้อ แล้วหมุนใหม่ทันทีเมื่อวงล้อใหม่พร้อม
  const skipWinner = () => {
    if (!winner) return;
    respin.current = true;
    setSkip(new Set([...skip, winner]));
    setWinner(null);
  };
  useEffect(() => {
    if (!respin.current) return;
    respin.current = false;
    spin(slots);
  }, [slots]);

  const shop = winner && mode === "shop" ? shops?.find((s) => s.id === winner) : undefined;
  const menu = winner && mode === "menu" ? menus?.find((m) => m.id === winner) : undefined;
  const menuShop = menu ? shops?.find((s) => s.id === menu.shop_id) : undefined;
  const loading = !error && (!shops || !menus);

  return (
    <div className="phone spin-page">
      <div className="phone-body">
        <div className="spin-hero">
          <h1>{t("วงล้อสุ่ม")}</h1>
          <span>{t("คิดไม่ออกว่าจะกินอะไร ให้วงล้อช่วยเลือก")}</span>
          <div className="seg" role="group" aria-label={t("สุ่มอะไร")}>
            <button aria-pressed={mode === "shop"} disabled={spinning} onClick={() => setMode("shop")}>
              {t("สุ่มร้าน")}
            </button>
            <button aria-pressed={mode === "menu"} disabled={spinning} onClick={() => setMode("menu")}>
              {t("สุ่มเมนู")}
            </button>
          </div>
        </div>

        <div className="chips" role="group" aria-label={t("ตัวกรองวงล้อ")}>
          <button className={`chip${openOnly ? " on" : ""}`} aria-pressed={openOnly} disabled={spinning} onClick={() => setOpenOnly(!openOnly)}>
            {t("เปิดอยู่ตอนนี้")}
          </button>
          {METHODS.map(([k, label]) => (
            <button key={k} className={`chip${method === k ? " on" : ""}`} aria-pressed={method === k} disabled={spinning} onClick={() => setMethod(k)}>
              {t(label)}
            </button>
          ))}
        </div>
        <div className="chips" role="group" aria-label={t("งบต่อเมนู")}>
          {SPIN_BUDGETS.map((b) => (
            <button key={b} className={`chip${budget === b ? " on" : ""}`} aria-pressed={budget === b} disabled={spinning} onClick={() => setBudget(b)}>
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
          <div className="spin-stage" role="status" aria-label={t("กำลังโหลดร้านและเมนู")}>
            <div className="spin-wheel-skel skel" />
          </div>
        )}

        {!loading && !error && candidates.length === 0 && (
          <EmptyState
            icon={WHEEL_ICON}
            title={skip.size ? t("ข้ามไปหมดแล้ว") : mode === "shop" ? t("ไม่มีร้านที่ตรงเงื่อนไข") : t("ไม่มีเมนูที่ตรงเงื่อนไข")}
            sub={skip.size ? t("เริ่มใหม่เพื่อเอาที่ข้ามไว้กลับมาลงวงล้อ") : t("ลองเปลี่ยนงบ วิธีรับ หรือปิด “เปิดอยู่ตอนนี้”")}
          >
            <button className="btn" onClick={clearFilters}>
              {skip.size ? t("เริ่มใหม่") : t("ล้างตัวกรอง")}
            </button>
          </EmptyState>
        )}

        {!loading && slots.length > 0 && (
          <>
            <p className="spin-count" aria-live="polite">
              {mode === "shop" ? t("ตรงเงื่อนไข {0} ร้าน", { 0: candidates.length }) : t("ตรงเงื่อนไข {0} เมนู", { 0: candidates.length })}
              {candidates.length > slots.length && t(" · วงล้อสุ่มมา {0} ช่อง", { 0: slots.length })}
            </p>
            <div className="spin-stage">
              <span className="spin-pointer" aria-hidden="true" />
              <Wheel slots={slots} rot={rot} spinning={spinning} winner={winner} />
              <button className="spin-hub" onClick={() => spin()} disabled={spinning} aria-label={t("หมุนวงล้อ")}>
                {spinning ? "…" : t("หมุน")}
              </button>
            </div>
            {!winner && (
              <button className="btn primary block spin-go" onClick={() => spin()} disabled={spinning}>
                {spinning ? t("กำลังหมุน…") : t("หมุนวงล้อ")}
              </button>
            )}
          </>
        )}

        <div aria-live="assertive" className="sr-only">
          {shop && t("ได้ร้าน {0}", { 0: shop.name })}
          {menu && t("ได้เมนู {0} จาก {1}", { 0: menu.name, 1: menu.shop_name })}
        </div>

        {shop && (
          <section className="spin-result an-up" aria-label={t("ผลวงล้อ")}>
            <span className="spin-result-kicker">{t("วงล้อเลือกร้านนี้ให้คุณ")}</span>
            <div className="spin-result-row">
              <div className="thumb" aria-hidden="true">
                {shop.image_url ? <img src={shop.image_url} alt="" /> : shop.name.slice(0, 1)}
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
            <ResultActions onAgain={() => spin()} onSkip={skipWinner} />
          </section>
        )}
        {menu && (
          <section className="spin-result an-up" aria-label={t("ผลวงล้อ")}>
            <span className="spin-result-kicker">{t("วงล้อเลือกเมนูนี้ให้คุณ")}</span>
            <div className="spin-result-row">
              <div className="thumb" aria-hidden="true">
                {menu.image_url ? <img src={menu.image_url} alt="" /> : menu.name.slice(0, 1)}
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
            <ResultActions onAgain={() => spin()} onSkip={skipWinner} />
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
        {t("หมุนอีกครั้ง")}
      </button>
      <button className="btn ghost block" onClick={onSkip}>
        {t("ไม่เอาอันนี้ หมุนใหม่")}
      </button>
    </div>
  );
}

const R = 140;
const C = 150;
const point = (deg: number, r = R) => {
  const a = (deg * Math.PI) / 180;
  return `${(C + r * Math.sin(a)).toFixed(2)} ${(C - r * Math.cos(a)).toFixed(2)}`;
};
const short = (s: string) => (s.length > 10 ? `${s.slice(0, 9)}…` : s);

/** วงล้อ SVG: ช่อง 0 เริ่มที่ 12 นาฬิกาเรียงตามเข็ม (ตรงกับ shared/spin.ts) */
function Wheel({ slots, rot, spinning, winner }: { slots: Slot[]; rot: number; spinning: boolean; winner: string | null }) {
  const n = slots.length;
  const slice = 360 / n;
  // 3 ช่อง (หรือจำนวนคี่อื่น) ไม่ให้สีแรกกับสีสุดท้ายซ้ำกันติดกัน
  const color = (i: number) => COLORS[(n % 2 && i === n - 1 && n > 1 ? 1 : i) % COLORS.length];
  return (
    <svg className="spin-wheel" viewBox="0 0 300 300" role="img" aria-label={t("วงล้อ {0} ช่อง: {1}", { 0: n, 1: slots.map((s) => s.label).join(", ") })}>
      <circle cx={C} cy={C} r={R + 6} fill="#1C1917" />
      <g
        style={{
          transformOrigin: "150px 150px",
          transform: `rotate(${rot}deg)`,
          transition: spinning ? `transform ${SPIN_MS}ms cubic-bezier(0.12, 0.8, 0.18, 1)` : "none",
        }}
      >
        {slots.map((s, i) => {
          const [bg, fg] = color(i);
          const mid = (i + 0.5) * slice;
          const won = !spinning && winner === s.id;
          return (
            <g key={s.id}>
              {n === 1 ? (
                <circle cx={C} cy={C} r={R} fill={bg} />
              ) : (
                <path
                  d={`M${C} ${C} L${point(i * slice)} A${R} ${R} 0 ${slice > 180 ? 1 : 0} 1 ${point((i + 1) * slice)} Z`}
                  fill={bg}
                  stroke="#1C1917"
                  strokeWidth="1.5"
                />
              )}
              {/* ครึ่งซ้ายกลับด้านข้อความ ให้อ่านได้ไม่หัวกลับ */}
              <text
                x={mid > 180 ? C - R + 14 : C + R - 14}
                y={C}
                transform={`rotate(${mid > 180 ? mid + 90 : mid - 90} ${C} ${C})`}
                textAnchor={mid > 180 ? "start" : "end"}
                dominantBaseline="middle"
                fill={fg}
                fontSize={n > 6 ? 12 : 13}
                fontWeight={won ? 700 : 600}
              >
                {short(s.label)}
              </text>
            </g>
          );
        })}
      </g>
      <circle cx={C} cy={C} r={R + 6} fill="none" stroke="#FBBF24" strokeWidth="3" />
    </svg>
  );
}

const WHEEL_ICON = (
  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
    <path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6L5.6 18.4" />
  </svg>
);
