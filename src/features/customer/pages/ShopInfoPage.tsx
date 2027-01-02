/** รายละเอียดร้าน (มือถือ): เวลาเปิด วิธีรับ ค่าส่ง ที่ตั้ง เมนูแนะนำ รีวิว · #reviews = เปิดตรงช่วงรีวิว (มาจากการลากแผ่นรีวิวขึ้นสุด) */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { bkkClock, currentSlot, DAY_EN, DAY_TH, fmtMinute, slotsText, type Hours } from "@shared/hours.ts";
import { Link, navigate } from "@/app/router.tsx";
import { MapView } from "@/components/MapPicker.tsx";
import { LoadError } from "@/components/ui.tsx";
import { PhBar, PhIcon, PhThumb } from "@/features/customer/phone/kit.tsx";
import { ReviewBoard, takeLanding, useShopReviews } from "@/features/customer/phone/ShopReviews.tsx";
import { shareShop } from "@/features/customer/phone/PhoneShop.tsx";
import { baht } from "@/lib/api.ts";
import { lineKey, useCart } from "@/lib/cart.ts";
import { deliveryParts } from "@/lib/delivery-text.ts";
import { getLang, t } from "@/lib/i18n.ts";
import { distanceTo, useMyLocation } from "@/lib/location.ts";
import { SkeletonList, toast } from "@/lib/motion.tsx";
import { fetchRecent, last } from "@/lib/recent.ts";
import { thumbUrl } from "@/lib/thumb.ts";
import { Photo } from "@/lib/transitions.tsx";
import { useWide } from "@/lib/use-wide.ts";
import type { MenuItem, ShopDetail } from "./ShopPage.tsx";

/** จันทร์ → อาทิตย์ รวมวันที่เวลาเท่ากันและอยู่ติดกันเป็นบรรทัดเดียว */
export function hourRows(h: Hours, today: number): { from: number; to: number; text: string; now: boolean }[] {
  const rows: { from: number; to: number; text: string; now: boolean }[] = [];
  for (const d of [1, 2, 3, 4, 5, 6, 0]) {
    const text = slotsText(h.days[d] ?? []);
    const prev = rows.at(-1);
    if (prev?.text === text) Object.assign(prev, { to: d, now: prev.now || d === today });
    else rows.push({ from: d, to: d, text, now: d === today });
  }
  return rows;
}

export default function ShopInfoPage({ shopId }: { shopId: string }) {
  const wide = useWide();
  const [data, setData] = useState<ShopDetail | null>(() => last<ShopDetail>(`/shops/${shopId}`));
  const [error, setError] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const [cart, setCart] = useCart(shopId);
  const [loc] = useMyLocation();
  const reviews = useShopReviews(shopId);
  useEffect(() => {
    let alive = true;
    fetchRecent<ShopDetail>(`/shops/${shopId}`).then(
      (d) => alive && setData(d),
      (e) => alive && setError(e.message)
    );
    return () => {
      alive = false;
    };
  }, [shopId, round]);
  // จอกว้างมีข้อมูลพวกนี้ในหน้าร้านแล้ว
  useEffect(() => {
    if (wide) navigate(`/s/${shopId}`, true);
  }, [wide, shopId]);

  const at = useRef<HTMLElement>(null);
  const jumped = useRef(false);
  useLayoutEffect(() => {
    if (!data || jumped.current || location.hash !== "#reviews") return;
    jumped.current = true;
    at.current?.scrollIntoView({ block: "start" });
    // มาจากแผ่นรีวิว: รีวิวอยู่ตรงเดิมบนจอพอดี ไม่กระโดด
    const want = takeLanding();
    const section = at.current;
    const board = section?.querySelector(".ph-reviews");
    if (!section || !board || want == null) return;
    // รีวิวน้อย หน้าสั้น: เผื่อที่ให้เลื่อนถึง
    section.style.minHeight = `${window.innerHeight - want + board.getBoundingClientRect().top - section.getBoundingClientRect().top}px`;
    window.scrollBy(0, board.getBoundingClientRect().top - want);
  }, [data]);

  const best = useMemo(() => {
    const by = new Map(data?.items.map((i) => [i.id, i]));
    return (reviews.data?.recommended ?? [])
      .flatMap((r) => {
        const item = by.get(r.id);
        return item?.available ? [{ item, reviews: r.reviews }] : [];
      })
      .slice(0, 3);
  }, [data, reviews.data]);

  const back = `/s/${shopId}`;
  if (!data)
    return (
      <div className="phone ph ph-info">
        <PhBar title={t("รายละเอียดร้าน")} back={back} />
        <div className="ph-infobody">
          {error ? <LoadError message={error} onRetry={() => (setError(null), setRound((n) => n + 1))} /> : <SkeletonList rows={4} label={t("กำลังโหลด…")} />}
        </div>
      </div>
    );
  const { shop } = data;
  const nowSec = Math.floor(Date.now() / 1000);
  const slot = shop.hours.auto && shop.is_open ? currentSlot(shop.hours, nowSec) : null;
  const names = getLang() === "en" ? DAY_EN : DAY_TH;
  const ways = [shop.methods.pickup && t("รับที่ร้าน"), shop.methods.delivery && t("ร้านส่ง"), shop.methods.dinein && t("กินที่ร้าน")].filter(Boolean);
  const fee = shop.methods.delivery ? deliveryParts(shop.delivery) : null;
  const dist = distanceTo(loc, shop);
  const row = (a: string, b: string) => (
    <div className="kv">
      <dt>{a}</dt>
      <dd>{b}</dd>
    </div>
  );
  const add = (item: MenuItem) => {
    if (item.options?.length) return navigate(`/s/${shopId}#item-${item.id}`);
    const k = lineKey(item.id, [], "");
    setCart({ ...cart, [k]: (cart[k] ?? 0) + 1 });
    toast(t("ใส่ตะกร้าแล้ว"));
  };
  return (
    <div className="phone ph ph-info">
      <PhBar
        title={t("รายละเอียดร้าน")}
        back={back}
        right={
          <button type="button" className="ph-round solid" aria-label={t("แชร์ร้าน")} onClick={() => shareShop(shop)}>
            <PhIcon name="share" size={21} />
          </button>
        }
      />
      <div className="ph-infobody">
        <section className="ph-card">
          <div className="who">
            <PhThumb src={thumbUrl(shop.image_url)} size={72} />
            <div>
              <h1>{shop.name}</h1>
              {shop.description && <p className="ph-sub">{shop.description}</p>}
              {shop.rating != null && (
                <p className="rate">
                  <i aria-hidden="true">★</i>
                  <b>{shop.rating.toFixed(1)}</b> {t("{0} รีวิว", { 0: shop.rating_count })}
                </p>
              )}
            </div>
          </div>
          <div className="kv open">
            <strong>
              <PhIcon name="clock" size={20} />
              {t("เวลาเปิดร้าน")}
            </strong>
            <span className={shop.is_open ? "ok" : "bad"}>
              {!shop.is_open ? t("ปิดอยู่") : slot ? t("เปิดอยู่ ถึง {0}", { 0: fmtMinute(slot[1] % 1440) }) : t("เปิดอยู่")}
            </span>
          </div>
          <dl>
            {shop.hours.auto &&
              hourRows(shop.hours, bkkClock(nowSec).day).map((r) => (
                <div key={r.from} className={`kv${r.now ? " now" : ""}`}>
                  <dt>{r.from === r.to ? names[r.from] : `${names[r.from]} – ${names[r.to]}`}</dt>
                  <dd>{r.text || t("หยุด")}</dd>
                </div>
              ))}
            <hr />
            {row(t("รับอาหาร"), ways.join(" · ") || "–")}
            {fee && fee.tiers.length > 0 && row(t("ค่าส่ง"), fee.tiers.join(" · "))}
            {fee?.free && row(t("ส่งฟรี"), fee.free)}
            {fee?.min && row(t("ส่งขั้นต่ำ"), fee.min)}
          </dl>
        </section>
        {shop.lat != null && shop.lng != null && (
          <section className="ph-card">
            <h2>{t("ที่ตั้งร้าน")}</h2>
            {dist && <p className="ph-sub">{t("ห่างจากคุณ {0}", { 0: dist.text })}</p>}
            <MapView point={{ lat: shop.lat, lng: shop.lng }} height={200} />
            <a
              className="ph-btn line s50"
              href={`https://www.google.com/maps/dir/?api=1&destination=${shop.lat},${shop.lng}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <PhIcon name="way" size={20} />
              {t("นำทางไปร้าน")}
            </a>
          </section>
        )}
        {best.length > 0 && (
          <section className="ph-card">
            <h2>{t("เมนูแนะนำ")}</h2>
            <p className="ph-sub">{best[0]!.reviews ? t("นับจากออเดอร์ที่ได้ 4 ถึง 5 ดาว") : t("เมนูที่ขายดีของร้าน")}</p>
            {best.map(({ item, reviews: n }) => (
              <div key={item.id} className="ph-menu">
                <Link href={`/s/${shopId}#item-${item.id}`} className="main">
                  <span className="pic">{item.image_url ? <Photo src={thumbUrl(item.image_url)!} /> : <PhIcon name="dine" size={24} />}</span>
                  <span className="txt">
                    <strong>{item.name}</strong>
                    {n > 0 && <small className="ok">{t("คนรีวิวสั่ง {n} ครั้ง", { n })}</small>}
                    <span>{baht(item.price)}</span>
                  </span>
                </Link>
                <button type="button" className="plus" disabled={!shop.is_open} aria-label={t("เพิ่ม {0}", { 0: item.name })} onClick={() => add(item)}>
                  <PhIcon name="plus" size={20} width={2.2} />
                </button>
              </div>
            ))}
          </section>
        )}
        <section ref={at} id="reviews" className="ph-card">
          <h2>{t("รีวิว")}</h2>
          <ReviewBoard rating={shop.rating} count={shop.rating_count} state={reviews} />
        </section>
      </div>
    </div>
  );
}
