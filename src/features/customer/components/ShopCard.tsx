/** การ์ดร้านในรายการร้าน (หน้าแรกและผลค้นหา) · hit = เมนูที่ตรงคำค้น โชว์ใต้ข้อมูลร้านในการ์ดเดียวกัน · เหมือน iOS ShopCard */
import { closureText } from "@shared/closures.ts";
import { Link } from "@/app/router.tsx";
import { baht } from "@/lib/api.ts";
import { deliveryText, type DeliveryConfig } from "@/lib/delivery-text.ts";
import type { ShopFound } from "@/lib/food-search.ts";
import { getLang, t } from "@/lib/i18n.ts";
import { initialOf } from "@/lib/initial.ts";
import { stagger } from "@/lib/motion.tsx";
import { queueText } from "@/lib/queue-text.ts";
import { thumbUrl } from "@/lib/thumb.ts";
import { Photo } from "@/lib/transitions.tsx";
import { useWide } from "@/lib/use-wide.ts";
import { FavButton } from "@/features/customer/components/FavButton.tsx";
import { PhIcon } from "@/features/customer/phone/kit.tsx";

export type ShopSummary = {
  id: string;
  image_url: string | null;
  name: string;
  cuisine: string | null;
  /** หมวดเมนูกลางที่ร้านนี้อยู่ (จากเมนูจริง หรือที่ร้านเลือก) */
  groups?: string[];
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
  /** เมนูขายดีที่ยังสั่งได้ ไม่เกิน 3 อย่าง (มือถือโชว์ในการ์ด) */
  top_items?: { id: string; name: string; price: number; image_url: string | null }[];
  queue_count: number;
  queue_minutes: number;
  closure?: { from: string; to: string; now: boolean; reopen: string } | null;
};

/** เมนูที่โชว์ในการ์ดผลค้นหา ที่เหลือกดเข้าไปดูในร้าน */
const SHOWN = 3;

export function ShopCard(p: {
  shop: ShopSummary;
  distance: string | null;
  ad?: boolean;
  /** ลำดับการ์ดตอนขึ้นทีละใบ · ไม่ใส่ = ไม่ขยับ */
  order?: number;
  onOpen?: () => void;
  fav: boolean;
  onFav: () => void;
  onShowFavs: () => void;
  hit?: ShopFound;
}) {
  const s = p.shop;
  const menus = p.hit?.items ?? [];
  const wide = useWide();
  // ผลค้นหาโชว์เมนูที่ตรงคำค้นอยู่แล้ว · จอกว้างยังเป็นการ์ดเดิม
  const top = wide || p.hit ? [] : (s.top_items ?? []);
  const more = (p.hit?.count ?? 0) - Math.min(SHOWN, menus.length);
  const way = s.methods.delivery
    ? (["bike", "ร้านส่ง"] as const)
    : s.methods.pickup
      ? (["bag", "รับที่ร้าน"] as const)
      : s.methods.dinein
        ? (["dine", "กินที่ร้าน"] as const)
        : null;
  const card = (
    <Link href={`/s/${s.id}`} className={`shop-card${s.is_open ? "" : " closed"}`} onClick={p.onOpen}>
      <div className="thumb" aria-hidden="true">
        {s.image_url ? <Photo src={thumbUrl(s.image_url)!} /> : initialOf(s.name)}
        {!s.is_open && (
          <span className="thumb-closed">
            {s.closure?.now ? t("หยุดถึง {0}", { 0: closureText({ from: s.closure.to, to: s.closure.to }, getLang() === "en" ? "en" : "th") }) : t("ปิดอยู่")}
          </span>
        )}
      </div>
      <div className="stack" style={{ gap: 4, minWidth: 0, flex: 1 }}>
        <div className="row" style={{ gap: 6 }}>
          <span className="shop-name">{s.name}</span>
          {p.ad && <span className="ad-tag">{t("โฆษณา")}</span>}
          {!s.is_open && <span className="sr-only">{t("ปิดอยู่")}</span>}
        </div>
        <span className="small muted">
          {[
            s.groups?.length
              ? s.groups
                  .slice(0, 2)
                  .map((g) => t(g))
                  .join(", ")
              : s.cuisine
                ? t(s.cuisine)
                : s.description,
            p.distance,
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
        <div className="shop-tags">
          {s.is_open && (
            <span className={`shop-tag ${s.queue_count ? "busy" : "free"}`}>
              <PhIcon name="clock" size={14} />
              {queueText(s)}
            </span>
          )}
          {way && (
            <span className={`shop-tag${s.methods.delivery ? "" : " quiet"}`}>
              <PhIcon name={way[0]} size={14} />
              {t(way[1])}
            </span>
          )}
          {s.rating != null ? (
            <span className="shop-tag" role="img" aria-label={t("คะแนน {n} จาก 5", { n: s.rating })}>
              <i aria-hidden="true">★</i> {s.rating.toFixed(1)} <small>({s.rating_count})</small>
            </span>
          ) : (
            <span className="shop-tag">
              <i aria-hidden="true">★</i> {t("ใหม่")}
            </span>
          )}
        </div>
        {s.methods.delivery && deliveryText(s.delivery) && <span className="shop-fee">{deliveryText(s.delivery)}</span>}
      </div>
    </Link>
  );
  const enter = { className: p.order === undefined ? "" : " an-up", style: p.order === undefined ? undefined : stagger(p.order) };
  const shopPart = (
    <>
      {card}
      <FavButton on={p.fav} name={s.name} onToggle={p.onFav} onShowList={p.onShowFavs} />
    </>
  );
  if (top.length)
    return (
      <div className={`shop-found${enter.className}`} style={enter.style}>
        <div className="shop-card-wrap">{shopPart}</div>
        <div className={`shop-top${s.is_open ? "" : " off"}`} role="group" aria-label={t("เมนูขายดีของ {0}", { 0: s.name })}>
          {top.map((m) => (
            <Link key={m.id} href={`/s/${s.id}#item-${m.id}`} onClick={p.onOpen}>
              <span className="pic" aria-hidden="true">
                {m.image_url ? <Photo src={thumbUrl(m.image_url)!} /> : <PhIcon name="dine" size={18} />}
              </span>
              <span className="txt">
                <span>{m.name}</span>
                <b>{baht(m.price)}</b>
              </span>
            </Link>
          ))}
        </div>
      </div>
    );
  if (!menus.length)
    return (
      <div className={`shop-card-wrap${enter.className}`} style={enter.style}>
        {shopPart}
      </div>
    );
  return (
    <div className={`shop-found${enter.className}`} style={enter.style}>
      <div className="shop-card-wrap">{shopPart}</div>
      <div className="found-menus">
        {menus.slice(0, SHOWN).map((m) => {
          const off = !m.available || !s.is_open;
          return (
            <Link key={m.id} href={`/s/${s.id}#item-${m.id}`} className={`found-menu${off ? " off" : ""}`} onClick={p.onOpen}>
              {m.image_url && (
                <span className="found-pic" aria-hidden="true">
                  <Photo src={thumbUrl(m.image_url)!} />
                </span>
              )}
              <span className="found-name">{m.name}</span>
              <b>{m.available ? baht(m.price) : t("หมด")}</b>
            </Link>
          );
        })}
        {more > 0 && (
          <Link href={`/s/${s.id}`} className="found-menu found-more" onClick={p.onOpen}>
            {t("ดูอีก {n} เมนูในร้านนี้", { n: more })}
          </Link>
        )}
      </div>
    </div>
  );
}
