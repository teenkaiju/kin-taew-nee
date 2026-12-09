import { useEffect, useMemo, useRef, useState } from "react";
import { CUISINES } from "@shared/menu.ts";
import { api } from "@/lib/api.ts";
import { distanceTo, useMyLocation } from "@/lib/location.ts";
import { Link } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { TabBar } from "@/features/customer/components/TabBar.tsx";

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
  prep_minutes: number;
};

const FILTERS = [
  ["all", "ทั้งหมด"],
  ["pickup", "รับที่ร้าน"],
  ["delivery", "ร้านส่ง"],
  ["dinein", "กินที่ร้าน"],
] as const;
// หมวดในหน้าแรก (ไม่แสดง "อื่นๆ")
const HOME_CUISINES = CUISINES.filter((c) => c !== "อื่นๆ");

export default function HomePage() {
  const { me } = useSession();
  const [shops, setShops] = useState<ShopSummary[] | null>(null);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>("all");
  const [cuisine, setCuisine] = useState<string | null>(null);
  const [loc, askLoc] = useMyLocation();
  const [locError, setLocError] = useState<string | null>(null);

  useEffect(() => {
    api<{ banners: Banner[] }>("/banners")
      .then((r) => setBanners(r.banners))
      .catch(() => {});
  }, []);
  useEffect(() => {
    api<{ shops: ShopSummary[] }>("/shops")
      .then((r) => setShops(r.shops))
      .catch((e) => setError(e.message));
  }, []);

  const shown = useMemo(() => {
    const list = (shops ?? [])
      .filter(
        (s) =>
          (filter === "all" || s.methods[filter]) &&
          (!cuisine || s.cuisine === cuisine) &&
          (!q || s.name.toLowerCase().includes(q.toLowerCase()) || s.description.toLowerCase().includes(q.toLowerCase()))
      )
      .map((s) => ({ ...s, dist: distanceTo(loc, s) }));
    // ร้านเปิดก่อน แล้วเรียงตามระยะ (ถ้ารู้ตำแหน่ง)
    // ร้านเปิดก่อน → ร้านที่ลงโฆษณา (ขึ้นก่อนในกลุ่มที่เปิด) → ระยะใกล้
    return list.sort(
      (a, b) =>
        Number(b.is_open) - Number(a.is_open) ||
        Number(!!b.sponsored && b.is_open) - Number(!!a.sponsored && a.is_open) ||
        (a.dist?.m ?? 1e9) - (b.dist?.m ?? 1e9)
    );
  }, [shops, q, filter, cuisine, loc]);
  const openCount = (shops ?? []).filter((s) => s.is_open).length;

  return (
    <div className="phone">
      <div className="phone-body">
        <div className="home-head">
          <div className="stack" style={{ gap: 0 }}>
            <span className="brand-title">กินแถวนี้</span>
            <span className="small muted">ร้านหลัง มจพ · เปิดอยู่ {openCount} ร้าน</span>
          </div>
          <Link href={me?.user ? "/account" : "/login"} className="icon-circle" aria-label={me?.user ? "บัญชีของฉัน" : "เข้าสู่ระบบ"}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <circle cx="12" cy="8" r="4" />
              <path d="M4 21c0-4 4-6 8-6s8 2 8 6" />
            </svg>
          </Link>
        </div>
        <label className="search">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" strokeWidth="2" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-4-4" />
          </svg>
          <input placeholder="ค้นหาร้านหรือเมนู เช่น ข้าวมันไก่" aria-label="ค้นหาร้านหรือเมนู" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <div className="chips" role="group" aria-label="กรองวิธีรับอาหาร">
          {FILTERS.map(([k, label]) => (
            <button key={k} className={`chip${filter === k ? " on" : ""}`} aria-pressed={filter === k} onClick={() => setFilter(k)}>
              {label}
            </button>
          ))}
        </div>
        <div className="cat-row" role="group" aria-label="หมวดอาหาร">
          {HOME_CUISINES.map((c) => (
            <button key={c} aria-pressed={cuisine === c} onClick={() => setCuisine(cuisine === c ? null : c)}>
              {c}
            </button>
          ))}
        </div>
        {banners.length > 0 && !q && !cuisine && <BannerStrip banners={banners} />}
        <div className="section-head">
          <h2>ร้านใกล้คุณ</h2>
          {loc ? (
            <span className="small muted">เรียงตามระยะ</span>
          ) : (
            <button
              className="btn sm"
              style={{ border: 0, color: "var(--brand-dark)", padding: 0, height: 32 }}
              onClick={() => askLoc().catch((e) => setLocError(e.message))}
            >
              แสดงระยะทาง
            </button>
          )}
        </div>
        {locError && <span className="small muted">{locError}</span>}
        <ErrorBox message={error} />
        {!shops && !error && <Loading />}
        {shops && shown.length === 0 && <div className="empty">ยังไม่มีร้านที่ตรงกับที่ค้นหา</div>}
        <div className="stack">
          {shown.map((s) => (
            <Link
              key={s.id}
              href={`/s/${s.id}`}
              className="shop-card"
              style={{ opacity: s.is_open ? 1 : 0.6 }}
              onClick={() => s.sponsored && trackAdClick(s.id)}
            >
              <div className="thumb" aria-hidden="true">
                {s.image_url ? <img src={s.image_url} alt="" loading="lazy" /> : s.name.slice(0, 1)}
              </div>
              <div className="stack" style={{ gap: 4, minWidth: 0 }}>
                <div className="row" style={{ gap: 6 }}>
                  <span style={{ fontSize: 15, fontWeight: 600 }}>{s.name}</span>
                  {s.sponsored && s.is_open && <span className="ad-tag">โฆษณา</span>}
                  {!s.is_open && <span className="ad-tag">ปิดอยู่</span>}
                </div>
                <span className="small muted">{[s.cuisine || s.description, s.dist?.text, `ทำ ${s.prep_minutes} นาที`].filter(Boolean).join(" · ")}</span>
                {s.methods.delivery && s.delivery_summary ? (
                  <span className="small price">{s.delivery_summary}</span>
                ) : (
                  <span className="small muted">
                    {[s.methods.pickup && "รับที่ร้าน", s.methods.delivery && "ร้านส่ง", s.methods.dinein && "กินที่ร้าน"].filter(Boolean).join(" · ")}
                  </span>
                )}
              </div>
            </Link>
          ))}
        </div>
      </div>
      <TabBar active="home" />
    </div>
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

/** แบนเนอร์โฆษณาหน้าแรก: เลื่อนเองทุก 4 วินาที วนไม่สิ้นสุด หยุดเมื่อผู้ใช้แตะ/ชี้ ปัดเองได้ */
const AUTOPLAY_MS = 4000;
/** เลื่อนแถบแบนเนอร์ไปอันที่ i (เลื่อนเฉพาะในแถบ ไม่ขยับหน้า) */
function scrollToBanner(strip: HTMLElement, i: number, behavior: ScrollBehavior) {
  const first = strip.firstElementChild as HTMLElement | null;
  if (!first) return;
  strip.scrollTo({ left: i * (first.offsetWidth + 10), behavior });
}
function BannerStrip({ banners }: { banners: Banner[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const many = banners.length > 1;

  // รู้ว่าแบนเนอร์ไหนอยู่ตรงกลาง (ทั้งจากเลื่อนเองและผู้ใช้ปัด)
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onScroll = () => {
      const w = (el.firstElementChild as HTMLElement | null)?.offsetWidth ?? el.clientWidth;
      setActive(Math.round(el.scrollLeft / (w + 10)));
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!many || paused) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = setInterval(() => {
      const el = ref.current;
      if (!el || document.hidden) return;
      const next = (active + 1) % banners.length;
      // วนกลับแบนเนอร์แรกแบบกระโดด ไม่เลื่อนย้อนยาว
      scrollToBanner(el, next, reduce || next === 0 ? "auto" : "smooth");
    }, AUTOPLAY_MS);
    return () => clearInterval(timer);
  }, [many, paused, active, banners.length]);

  const go = (i: number) => ref.current && scrollToBanner(ref.current, i, "smooth");

  return (
    <div className="stack" style={{ gap: 8 }}>
      <div
        ref={ref}
        className="banner-strip"
        role="region"
        aria-roledescription="carousel"
        aria-label="โฆษณา"
        onPointerEnter={() => setPaused(true)}
        onPointerLeave={() => setPaused(false)}
        onTouchStart={() => setPaused(true)}
        onTouchEnd={() => setTimeout(() => setPaused(false), AUTOPLAY_MS)}
        onFocus={() => setPaused(true)}
        onBlur={() => setPaused(false)}
      >
        {banners.map((b, i) => (
          <Link key={b.id} href={`/s/${b.shop_id}`} className="banner" aria-label={`โฆษณา ${b.shop_name} (${i + 1} จาก ${banners.length})`}>
            <img src={b.image_url} alt="" loading={i === 0 ? "eager" : "lazy"} />
            <span className="ad-tag banner-tag">โฆษณา</span>
          </Link>
        ))}
      </div>
      {many && (
        <div className="banner-dots" role="group" aria-label="เลือกแบนเนอร์">
          {banners.map((b, i) => (
            <button key={b.id} aria-label={`แบนเนอร์ ${i + 1}`} aria-current={i === active} onClick={() => go(i)} />
          ))}
        </div>
      )}
    </div>
  );
}
