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
import { FavButton } from "@/features/customer/components/FavButton.tsx";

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
  const more = (p.hit?.count ?? 0) - Math.min(SHOWN, menus.length);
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
      <div className="stack" style={{ gap: 4, minWidth: 0 }}>
        <div className="row" style={{ gap: 6 }}>
          <span style={{ fontSize: 15, fontWeight: 600 }}>{s.name}</span>
          {p.ad && <span className="ad-tag">{t("โฆษณา")}</span>}
          {!s.is_open && <span className="sr-only">{t("ปิดอยู่")}</span>}
          {s.rating != null && (
            <span className="small" style={{ marginLeft: "auto", whiteSpace: "nowrap" }} aria-label={t("คะแนน {n} จาก 5", { n: s.rating })}>
              <span style={{ color: "#f59e0b" }}>★</span> {s.rating.toFixed(1)}
            </span>
          )}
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
            t("ทำ {0} นาที", { 0: s.prep_minutes }),
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
        {s.methods.delivery && deliveryText(s.delivery) ? (
          <span className="small price">{deliveryText(s.delivery)}</span>
        ) : (
          <span className="small muted">
            {[s.methods.pickup && t("รับที่ร้าน"), s.methods.delivery && t("ร้านส่ง"), s.methods.dinein && t("กินที่ร้าน")].filter(Boolean).join(" · ")}
          </span>
        )}
        {s.is_open && <span className={`queue-tag${s.queue_count ? "" : " free"}`}>{queueText(s)}</span>}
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
