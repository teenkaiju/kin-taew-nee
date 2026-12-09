import { useEffect, useMemo, useState } from "react";
import { api } from "../lib/api.ts";
import { Link } from "../lib/router.tsx";
import { useSession } from "../lib/session.tsx";
import { ErrorBox, Loading } from "../lib/ui.tsx";
import { TabBar } from "./TabBar.tsx";

type ShopSummary = {
  id: string;
  image_url: string | null;
  name: string;
  description: string;
  is_open: boolean;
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

export default function Home() {
  const { me } = useSession();
  const [shops, setShops] = useState<ShopSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>("all");

  useEffect(() => {
    api<{ shops: ShopSummary[] }>("/shops")
      .then((r) => setShops(r.shops))
      .catch((e) => setError(e.message));
  }, []);

  const shown = useMemo(
    () =>
      (shops ?? []).filter(
        (s) =>
          (filter === "all" || s.methods[filter]) &&
          (!q || s.name.toLowerCase().includes(q.toLowerCase()) || s.description.toLowerCase().includes(q.toLowerCase()))
      ),
    [shops, q, filter]
  );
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
        <div className="section-head">
          <h2>ร้านใกล้คุณ</h2>
          <span className="small muted">ร้านที่เปิดอยู่ขึ้นก่อน</span>
        </div>
        <ErrorBox message={error} />
        {!shops && !error && <Loading />}
        {shops && shown.length === 0 && <div className="empty">ยังไม่มีร้านที่ตรงกับที่ค้นหา</div>}
        <div className="stack">
          {shown.map((s) => (
            <Link key={s.id} href={`/s/${s.id}`} className="shop-card" style={{ opacity: s.is_open ? 1 : 0.6 }}>
              <div className="thumb" aria-hidden="true">
                {s.image_url ? <img src={s.image_url} alt="" loading="lazy" /> : s.name.slice(0, 1)}
              </div>
              <div className="stack" style={{ gap: 4, minWidth: 0 }}>
                <div className="row" style={{ gap: 6 }}>
                  <span style={{ fontSize: 15, fontWeight: 600 }}>{s.name}</span>
                  {!s.is_open && <span className="ad-tag">ปิดอยู่</span>}
                </div>
                <span className="small muted">
                  {s.description ? `${s.description} · ` : ""}ทำ {s.prep_minutes} นาที
                </span>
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
