/** ค้นหาเต็มหน้า (มือถือ M-Search): คำที่ค้นล่าสุด · เมนูจากทุกร้าน (/search) และร้านที่ชื่อตรง · เหมือน iOS Views/PhoneSearch.swift */
import { useEffect, useRef, useState } from "react";
import { api, baht } from "@/lib/api.ts";
import { fetchRecent, last } from "@/lib/recent.ts";
import { Link, navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { distanceTo, useMyLocation } from "@/lib/location.ts";
import { waitMinutes } from "@/lib/queue-text.ts";
import { thumbUrl } from "@/lib/thumb.ts";
import { t } from "@/lib/i18n.ts";
import { PhIcon, PhThumb } from "@/features/customer/phone/kit.tsx";
import { setFinder } from "@/lib/finder.ts";
import { useWide } from "@/lib/use-wide.ts";

type Shop = {
  id: string;
  name: string;
  image_url: string | null;
  cuisine: string | null;
  lat: number | null;
  lng: number | null;
  is_open: boolean;
  prep_minutes: number;
  queue_count: number;
  queue_minutes: number;
};
type Hit = { id: string; name: string; price: number; image_url: string | null; available: boolean; shop_id: string; shop_name: string; shop_open: boolean };

const STARTERS = ["ข้าวมันไก่", "ก๋วยเตี๋ยว", "ส้มตำ", "ข้าวผัด"];
const KEY = "ktn_searches";
const readRecent = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, 6) : [];
  } catch {
    return [];
  }
};

export default function SearchPage() {
  const { me } = useSession();
  const demo = !!me?.user?.is_demo;
  const [loc] = useMyLocation();
  const [shops, setShops] = useState<Shop[]>(() => last<{ shops: Shop[] }>("/shops")?.shops ?? []);
  // กดกลับจากหน้าร้านแล้วคำค้นยังอยู่ (เก็บไว้ในที่อยู่)
  const [q, setQ] = useState(() => new URLSearchParams(location.search).get("q") ?? "");
  const [found, setFound] = useState<{ term: string; hits: Hit[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recent, setRecent] = useState(readRecent);
  const input = useRef<HTMLInputElement>(null);
  const term = q.trim();

  // จอกว้างค้นหาจากช่องบนแถบบน ผลอยู่ในหน้าแรก: เปิดลิงก์ /search หรือหมุนจอมาจากมือถือ = ไปที่นั่นพร้อมคำเดิม
  const wide = useWide();
  useEffect(() => {
    if (!wide) return;
    setFinder(term);
    navigate("/", true);
  }, [wide]);

  useEffect(() => {
    if (!term) input.current?.focus();
    Promise.all([
      fetchRecent<{ shops: Shop[] }>("/shops"),
      demo ? api<{ shops: Shop[] }>("/demo/shops").catch(() => ({ shops: [] })) : Promise.resolve({ shops: [] as Shop[] }),
    ]).then(
      ([s, d]) => setShops([...d.shops, ...s.shops]),
      () => {}
    );
  }, [demo]);
  useEffect(() => {
    history.replaceState(history.state, "", term ? `/search?q=${encodeURIComponent(term)}` : "/search");
    setError(null);
    if (!term) return setFound(null);
    let alive = true;
    // รอให้หยุดพิมพ์ก่อน
    const timer = setTimeout(() => {
      api<{ items: Hit[] }>(`/search?q=${encodeURIComponent(term)}`).then(
        (r) => {
          if (!alive) return;
          const can = (h: Hit) => Number(h.shop_open && h.available);
          setFound({ term, hits: [...r.items].sort((a, b) => can(b) - can(a)).slice(0, 30) });
        },
        (e) => alive && setError(e.message)
      );
    }, 300);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [term]);

  /** เปิดผลลัพธ์แล้ว = จำคำนี้ไว้ */
  const keep = () => {
    if (term.length < 2) return;
    const next = [term, ...recent.filter((x) => x !== term)].slice(0, 6);
    setRecent(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {}
  };
  const low = term.toLowerCase();
  const shopHits = term ? shops.filter((s) => s.name.toLowerCase().includes(low) || (s.cuisine ?? "").toLowerCase().includes(low)) : [];
  const hits = found?.hits ?? [];
  const far = (s: Shop | undefined) => (s ? (distanceTo(loc, s)?.text ?? null) : null);
  const row = (key: string, href: string, image: string | null, name: string, sub: string, right: string, dim: boolean) => (
    <Link key={key} href={href} className={`ph-hit${dim ? " dim" : ""}`} onClick={keep}>
      <PhThumb src={thumbUrl(image)} size={56} />
      <span className="txt">
        <strong>{name}</strong>
        <span>{sub}</span>
      </span>
      <b>{right}</b>
    </Link>
  );
  return (
    <div className="phone ph">
      <form
        className="ph-searchbar"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          input.current?.blur();
        }}
      >
        <button type="button" className="ph-round" aria-label={t("ย้อนกลับ")} onClick={() => (history.length > 1 ? history.back() : navigate("/"))}>
          <PhIcon name="back" size={26} />
        </button>
        <label>
          <PhIcon name="search" size={19} />
          <input
            ref={input}
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            maxLength={60}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("ค้นหาร้านหรือเมนู")}
            aria-label={t("ค้นหาร้านหรือเมนู")}
          />
          {q && (
            <button
              type="button"
              aria-label={t("ล้างคำค้นหา")}
              onClick={() => {
                setQ("");
                input.current?.focus();
              }}
            >
              <PhIcon name="close" size={16} width={2.2} />
            </button>
          )}
        </label>
      </form>
      <div className="phone-body">
        <div className="ph-words" role="group" aria-label={recent.length ? t("ค้นล่าสุด") : t("ลองค้นคำนี้")}>
          {(recent.length ? recent : STARTERS.map((w) => t(w))).map((w) => (
            <button key={w} type="button" onClick={() => setQ(w)}>
              {w}
            </button>
          ))}
        </div>
        <ErrorBox message={error} />
        {term && (shopHits.length > 0 || hits.length > 0) ? (
          <div className="ph-group">
            {shopHits.map((s) =>
              row(
                s.id,
                `/s/${s.id}`,
                s.image_url,
                s.name,
                [s.cuisine && t(s.cuisine), far(s)].filter(Boolean).join(" "),
                s.is_open ? t("{0} นาที", { 0: waitMinutes(s.queue_count, s.prep_minutes, s.queue_minutes) }) : t("ปิดอยู่"),
                !s.is_open
              )
            )}
            {hits.map((h) =>
              row(
                `m-${h.id}`,
                `/s/${h.shop_id}#item-${h.id}`,
                h.image_url,
                h.name,
                [h.shop_name, far(shops.find((s) => s.id === h.shop_id))].filter(Boolean).join(" "),
                !h.available ? t("หมด") : !h.shop_open ? t("ปิดอยู่") : baht(h.price),
                !h.available || !h.shop_open
              )
            )}
          </div>
        ) : term && found?.term === term && !error ? (
          <div className="ph-none" role="status">
            <strong>{t("ไม่เจอเมนูนี้แถวนี้")}</strong>
            {t("ลองคำสั้นลง หรือดูร้านที่เปิดอยู่")}
          </div>
        ) : term && !error ? (
          <Loading />
        ) : null}
      </div>
    </div>
  );
}
