/**
 * ชุดการ์ดที่แอดมินสร้าง: ชุดร้าน (ปก + การ์ดร้านเลื่อนข้าง) และการ์ดลัด · ร้านที่สั่งได้เหลือน้อยกว่า 2 = ซ่อนทั้งชุด
 * ชนิดหรือตำแหน่งที่เว็บรุ่นนี้ไม่รู้จักไม่แสดง · คู่กับ iOS HomeGroups.swift
 */
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { inkOn, isHex, openIn, targetPath, type Group, type GroupPage, type HomeSpot } from "@shared/home-extras.ts";
import { Link } from "@/app/router.tsx";
import { noteHome, useHomeExtras } from "@/lib/home-extras.ts";
import { distanceTo, useMyLocation } from "@/lib/location.ts";
import { initialOf } from "@/lib/initial.ts";
import { queueText } from "@/lib/queue-text.ts";
import { fetchRecent, last } from "@/lib/recent.ts";
import { thumbUrl } from "@/lib/thumb.ts";
import { Photo } from "@/lib/transitions.tsx";
import { t } from "@/lib/i18n.ts";
import type { ShopSummary } from "./ShopCard.tsx";

export const TILE_PATHS: Record<string, string> = {
  truck: "M3 6h11v10H3zM14 9h4l3 3v4h-7M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  ticket: "M4 7h16v4a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4zM14 7v11",
  shop: "M4 10h16v10H4zM3 10l2-6h14l2 6M10 20v-5h4v5",
  star: "m12 3.8 2.5 5.1 5.6.8-4 3.9.9 5.6-5-2.6-5 2.6.9-5.6-4-3.9 5.6-.8z",
  bowl: "M3 12h18a9 9 0 0 1-18 0zM14 3l-3 9M19 4l-5 8",
  gift: "M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-5 0-5-4-2.500-4C11 3 12 7 12 7c0 0 1-4 2.500-4C17 3 17 7 12 7",
};
/** ร้านในแถวเลื่อนข้าง ที่เหลือดูในหน้าเฉพาะ */
const ROW = 8;
export const groupColors = (color: string) => {
  const bg = isHex(color) ? color : "#FFE4D6";
  const ink = inkOn(bg);
  return { "--g-bg": bg, "--g-ink": ink, "--g-on": ink === "#111111" ? "#FFFFFF" : "#111111" } as CSSProperties;
};

/** นับคนเห็นเมื่อขึ้นมาในจอจริง */
function useSeen(id: string, on: boolean) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!on || !ref.current) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && (noteHome(id), io.disconnect()), { threshold: 0.4 });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [id, on]);
  return ref;
}

export function GroupStrip({ g, shops, preview = false }: { g: Group; shops: ShopSummary[]; preview?: boolean }) {
  const ref = useSeen(g.id, !preview);
  const [loc] = useMyLocation();
  const tap = () => noteHome(g.id, true);
  if (g.kind === "tiles") {
    const tiles = g.tiles.flatMap((x) => {
      const href = targetPath(x.target);
      return href ? [{ ...x, href }] : [];
    });
    if (!tiles.length) return null;
    return (
      <section ref={ref} className="hg-tiles" style={groupColors(g.color)} aria-label={g.title}>
        {tiles.map((x) => (
          <Link key={x.target + x.title} href={x.href} className={x.image_url ? "pic" : ""} onClick={tap}>
            {x.image_url ? (
              <img src={x.image_url} alt="" loading="lazy" />
            ) : (
              <span className="ic" aria-hidden="true">
                <svg
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d={TILE_PATHS[x.icon] ?? TILE_PATHS.star} />
                </svg>
              </span>
            )}
            <strong>{x.title}</strong>
            {x.sub && <span>{x.sub}</span>}
          </Link>
        ))}
      </section>
    );
  }
  if (g.kind !== "shops") return null;
  const list = preview ? g.shop_ids.flatMap((id) => shops.find((s) => s.id === id) ?? []) : openIn(g, shops);
  if (!list.length) return null;
  const href = `/g/${g.id}`;
  const row = (
    <>
      {list.slice(0, ROW).map((s) => (
        <Link key={s.id} href={`/s/${s.id}`} className="hg-shop" onClick={tap}>
          <span className="im" aria-hidden="true">
            {s.image_url ? <Photo src={thumbUrl(s.image_url)!} /> : initialOf(s.name)}
          </span>
          <span className="w">
            <strong>{s.name}</strong>
            <span>{[queueText(s), distanceTo(loc, s)?.text].filter(Boolean).join(" · ")}</span>
            {g.tag && <em>{t(g.tag)}</em>}
          </span>
        </Link>
      ))}
    </>
  );
  const all = (
    <Link href={href} className="all" onClick={tap}>
      {t("ดูทั้งหมด")}
    </Link>
  );
  return (
    <section ref={ref} className={`hg ${g.cover}`} style={groupColors(g.color)} aria-label={g.title}>
      {g.ad && <span className="ad-tag">{t("โฆษณา")}</span>}
      {g.cover === "wide" && g.image_url && (
        <Link href={href} className="wide" aria-label={g.title} onClick={tap}>
          <img src={g.image_url} alt="" loading="lazy" />
        </Link>
      )}
      <div className="row">
        {g.cover === "left" && g.image_url ? (
          <Link href={href} className="left" aria-label={g.title} onClick={tap}>
            <img src={g.image_url} alt="" loading="lazy" />
          </Link>
        ) : g.cover === "wide" ? null : (
          <div className="head">
            <h2>{g.title}</h2>
            {g.sub && <p>{g.sub}</p>}
            {all}
          </div>
        )}
        {row}
        {g.cover !== "text" && (
          <Link href={href} className="more" onClick={tap}>
            {t("ดูทั้งหมด")}
          </Link>
        )}
      </div>
    </section>
  );
}

export const groupsAt = (groups: Group[], page: GroupPage, spot?: HomeSpot) => groups.filter((g) => g.page === page && (!spot || g.spot === spot));

/** หน้าที่ไม่ใช่หน้าแรก (ค้นหา หลังได้รับอาหาร) */
export function PageGroups({ page }: { page: GroupPage }) {
  const [{ groups }] = useHomeExtras();
  const [shops, setShops] = useState(() => last<{ shops: ShopSummary[] }>("/shops")?.shops ?? null);
  const mine = groupsAt(groups, page);
  const need = mine.length > 0 && !shops;
  useEffect(() => {
    if (need)
      fetchRecent<{ shops: ShopSummary[] }>("/shops").then(
        (r) => setShops(r.shops),
        () => {}
      );
  }, [need]);
  if (!shops) return null;
  return (
    <>
      {mine.map((g) => (
        <GroupStrip key={g.id} g={g} shops={shops} />
      ))}
    </>
  );
}
