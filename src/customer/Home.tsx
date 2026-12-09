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
        <div className="row between">
          <div className="stack" style={{ gap: 0 }}>
            <span style={{ fontSize: 22, fontWeight: 600, color: "var(--brand)" }}>กินแถวนี้</span>
            <span className="small muted">ร้านหลัง มจพ · เปิดอยู่ {openCount} ร้าน</span>
          </div>
          {me?.user ? (
            <span className="small muted">{me.user.name}</span>
          ) : (
            <Link href="/login" className="btn sm">
              เข้าสู่ระบบ
            </Link>
          )}
        </div>
        <input className="input" placeholder="ค้นหาร้าน เช่น ข้าวมันไก่" aria-label="ค้นหาร้าน" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="chips" role="group" aria-label="กรองวิธีรับอาหาร">
          {FILTERS.map(([k, label]) => (
            <button key={k} className={`chip${filter === k ? " on" : ""}`} aria-pressed={filter === k} onClick={() => setFilter(k)}>
              {label}
            </button>
          ))}
        </div>
        <h2>ร้านทั้งหมด</h2>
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
                  <strong>{s.name}</strong>
                  {!s.is_open && <span className="tag">ปิดอยู่</span>}
                </div>
                <span className="small muted">
                  {[s.methods.pickup && "รับที่ร้าน", s.methods.delivery && "ร้านส่ง", s.methods.dinein && "กินที่ร้าน"].filter(Boolean).join(" · ")}
                  {` · ทำ ~${s.prep_minutes} นาที`}
                </span>
                {s.methods.delivery && s.delivery_summary && <span className="small price">{s.delivery_summary}</span>}
              </div>
            </Link>
          ))}
        </div>
      </div>
      <TabBar active="home" />
    </div>
  );
}
