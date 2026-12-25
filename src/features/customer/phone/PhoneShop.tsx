/** หน้าร้านบนมือถือ (M-Shop): รูปเต็ม แผ่นขาวซ้อน ข้อมูลร้านสั้น ๆ แท็บหมวด แถวเมนู แถบตะกร้าลอย · เหมือน iOS Views/PhoneShop.swift
 * การโหลด ตะกร้า และแผ่นเลือกเมนูอยู่ใน ShopPage */
import { useEffect, useState, type ReactNode, type RefObject } from "react";
import { api, baht } from "@/lib/api.ts";
import { Link, navigate } from "@/app/router.tsx";
import { FavButton } from "@/features/customer/components/FavButton.tsx";
import type { MenuItem, ShopDetail } from "@/features/customer/pages/ShopPage.tsx";
import { deliveryText } from "@/lib/delivery-text.ts";
import { toast } from "@/lib/motion.tsx";
import { waitMinutes } from "@/lib/queue-text.ts";
import { Photo, SlideMark, SoftPrice } from "@/lib/transitions.tsx";
import { thumbUrl } from "@/lib/thumb.ts";
import { t } from "@/lib/i18n.ts";
import { bkkClock, currentSlot, fmtMinute } from "@shared/hours.ts";
import type { PublicPromo } from "@/features/customer/promo-view.tsx";
import { PhIcon } from "./kit.tsx";

type Shop = ShopDetail["shop"];

/** คำที่สั่งร้านบ่อย ตามประเภทร้าน · แตะแล้วไปอยู่ในหมายเหตุถึงร้าน */
export function quickNotes(cuisine: string | null): string[] {
  if (cuisine === "ชานม กาแฟ") return ["หวานน้อย", "ไม่ใส่น้ำแข็ง", "แยกน้ำแข็ง"];
  if (cuisine === "ของหวาน") return ["หวานน้อย", "แยกน้ำ"];
  if (cuisine === "ก๋วยเตี๋ยว") return ["ไม่ใส่ผัก", "ไม่ใส่ถั่วงอก", "แยกน้ำ"];
  return ["ไม่ใส่ผัก", "เผ็ดน้อย", "แยกน้ำจิ้ม"];
}

/** ปุ่มกลับ หัวใจ แชร์ ลอยบนรูป · เลื่อนพ้นรูปแล้วเป็นแถบขาวมีชื่อร้าน */
export function PhoneShopBar({ shop, fav, onFav }: { shop: Shop; fav: boolean; onFav: () => void }) {
  const [solid, setSolid] = useState(false);
  useEffect(() => {
    const look = () => setSolid(window.scrollY > 170);
    look();
    window.addEventListener("scroll", look, { passive: true });
    return () => window.removeEventListener("scroll", look);
  }, []);
  async function share() {
    const url = `${location.origin}/s/${shop.id}`;
    try {
      if (navigator.share) await navigator.share({ title: shop.name, url });
      else {
        await navigator.clipboard.writeText(url);
        toast(t("คัดลอกลิงก์ร้านแล้ว"));
      }
    } catch {
      // กดยกเลิกแผ่นแชร์ = ไม่ต้องบอกอะไร
    }
  }
  return (
    <div className={`ph-shopbar${solid ? " solid" : ""}`}>
      <button type="button" className="ph-round solid" aria-label={t("ย้อนกลับ")} onClick={() => (history.length > 1 ? history.back() : navigate("/"))}>
        <PhIcon name="back" size={25} />
      </button>
      <span aria-hidden="true">{shop.name}</span>
      <FavButton className="ph-round solid ph-heart" on={fav} name={shop.name} onToggle={onFav} />
      <button type="button" className="ph-round solid" aria-label={t("แชร์ร้าน")} onClick={share}>
        <PhIcon name="share" size={21} />
      </button>
    </div>
  );
}

function openWords(shop: Shop): string {
  if (!shop.is_open) return t("ปิดอยู่");
  const slot = shop.hours.auto ? currentSlot(shop.hours, Math.floor(Date.now() / 1000)) : null;
  return slot ? t("เปิดถึง {0}", { 0: fmtMinute(slot[1] % 1440) }) : t("เปิดอยู่");
}

/** ชื่อ คะแนน ระยะ เวลา แล้วสามช่องที่ใช้ตัดสินใจ · children = ป้ายอื่นของร้าน (วันหยุด โต๊ะ โค้ด) */
export function PhoneShopHead({ shop, distance, children }: { shop: Shop; distance: string | null; children?: ReactNode }) {
  const wait = waitMinutes(shop.queue_count, shop.prep_minutes, shop.queue_minutes);
  const tiers = shop.delivery?.fee_tiers ?? [];
  const fee = tiers.length ? Math.min(...tiers.map((x) => x.fee)) : null;
  const tile = (a: string, b: string, tone = "") => (
    <span>
      {a}
      <b className={tone}>{b}</b>
    </span>
  );
  const words = shop.methods.delivery ? deliveryText(shop.delivery) : "";
  const paused = shop.is_open && shop.busy?.delivery_offered ? shop.busy.delivery_paused_until : null;
  return (
    <div className="ph-shophead">
      <div>
        <h1>{shop.name}</h1>
        <p className="facts">
          {shop.rating != null && (
            <a href="#reviews" aria-label={t("คะแนน {0} จาก {1} รีวิว", { 0: shop.rating.toFixed(1), 1: shop.rating_count })}>
              <i aria-hidden="true">★</i>
              <b>{shop.rating.toFixed(1)}</b>
              {shop.rating_count > 0 && <span>{t("{0} รีวิว", { 0: shop.rating_count })}</span>}
            </a>
          )}
          {distance && <span>{distance}</span>}
          <span className={shop.is_open ? "" : "bad"}>{openWords(shop)}</span>
        </p>
        {shop.description && <p className="ph-sub">{shop.description}</p>}
      </div>
      {children}
      {!shop.is_open && !shop.closure?.now && <div className="ph-note warn">{t("ร้านปิดอยู่ ดูเมนูได้ แต่ยังสั่งไม่ได้")}</div>}
      {paused && (
        <div className="ph-note warn" role="status">
          {t("ร้านพักการส่งชั่วคราวถึง {0} · รับที่ร้านหรือกินที่ร้านได้ตามปกติ", { 0: fmtMinute(bkkClock(paused).minute) })}
        </div>
      )}
      <div className="tiles">
        {tile(
          shop.queue_count ? t("รอ {0} คิว", { 0: shop.queue_count }) : t("รอราว"),
          shop.is_open ? t("{0} นาที", { 0: wait }) : t("ปิดอยู่"),
          !shop.is_open ? "off" : shop.queue_count ? "warn" : "ok"
        )}
        {shop.methods.delivery && fee != null
          ? tile(t("ค่าส่ง"), fee === 0 ? t("ส่งฟรี") : tiers.length > 1 ? t("เริ่ม {0}", { 0: baht(fee) }) : baht(fee))
          : tile(t("กินที่ร้าน"), shop.methods.dinein ? t("ได้") : t("ไม่มีที่นั่ง"), shop.methods.dinein ? "" : "off")}
        {tile(t("รับที่ร้าน"), shop.methods.pickup ? t("ได้") : t("ไม่ได้"), shop.methods.pickup ? "" : "off")}
      </div>
      {(words || shop.payshop || shop.pickup_slots || !!shop.busy?.extra_min) && (
        <p className="ph-small">
          {[
            words,
            shop.payshop && t("จ่ายผ่านเป๋าตังได้"),
            shop.pickup_slots && t("นัดเวลารับได้"),
            shop.is_open && !!shop.busy?.extra_min && t("ร้านยุ่งอยู่ เวลารอรวมเวลาที่ร้านบวกไว้แล้ว"),
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      )}
    </div>
  );
}

/** โปรและโค้ดของร้านเป็นแถวเดียวเลื่อนข้าง ให้เห็นเมนูตั้งแต่จอแรก · แตะ = หน้าโปรทั้งหมด (คัดลอกโค้ดและใส่ชุดลงตะกร้าได้ที่นั่น) */
export function PhoneDeals({ shopId, promos }: { shopId: string; promos: PublicPromo[] }) {
  const [codes, setCodes] = useState<{ code: string; description: string }[]>([]);
  useEffect(() => {
    api<{ codes: { code: string; description: string }[] }>(`/shops/${shopId}/codes`).then(
      (r) => setCodes(r.codes),
      () => {}
    );
  }, [shopId]);
  const live = promos.filter((p) => p.available);
  if (!live.length && !codes.length) return null;
  const chip = (key: string, title: string, sub: string) => (
    <Link key={key} href={`/s/${shopId}/promos`} className="ph-deal">
      <strong>{title}</strong>
      <span>{sub}</span>
    </Link>
  );
  return (
    <div className="ph-deals" role="group" aria-label={t("โปรและโค้ดส่วนลด")}>
      {live.map((p) => chip(p.id, p.name, p.kind === "combo" && p.price ? baht(p.price) : p.text))}
      {codes.map((c) => chip(c.code, c.code, c.description))}
    </div>
  );
}

export function PhoneMenuTabs({ list, on, onPick }: { list: { id: string; name: string }[]; on: string; onPick: (id: string) => void }) {
  return (
    <div className="underline-tabs slide ph-tabs" role="tablist" aria-label={t("หมวดเมนู")}>
      <SlideMark on={on} />
      {[{ id: "all", name: t("ทั้งหมด") }, ...list].map((c) => (
        <button
          key={c.id}
          role="tab"
          aria-selected={on === c.id}
          className={on === c.id ? "on" : ""}
          onClick={(e) => {
            e.currentTarget.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
            onPick(c.id);
          }}
        >
          {c.name}
        </button>
      ))}
    </div>
  );
}

/** แถวเมนู: ชื่อ ราคา รูปขวา ปุ่ม + (ใส่แล้ว = วงส้มบอกจำนวน) · แตะแถว = ดูรายละเอียดและตัวเลือก */
export function PhoneMenuRow({
  item,
  deal,
  qty,
  open,
  onOpen,
  onAdd,
}: {
  item: MenuItem;
  deal: ShopDetail["deals"][string] | undefined;
  qty: number;
  open: boolean;
  onOpen: () => void;
  onAdd: (from: DOMRect) => void;
}) {
  const off = deal?.kind === "item" && deal.saving > 0 ? deal.saving : 0;
  return (
    <div id={`item-${item.id}`} className={`ph-menu${item.available ? "" : " out"}`}>
      <button type="button" className="main" onClick={onOpen}>
        <span className="txt">
          <strong>{item.name}</strong>
          <span>
            {baht(item.price - off)} {off > 0 && <s>{baht(item.price)}</s>}
            {deal?.kind === "bogo" && <span className="ph-pill brand">{t("ซื้อ 1 แถม 1")}</span>}
          </span>
        </span>
        {item.image_url && (
          <span className="pic">
            <Photo src={thumbUrl(item.image_url)!} />
          </span>
        )}
      </button>
      {!item.available ? (
        <span className="ph-pill bad">{t("หมด")}</span>
      ) : (
        <button
          type="button"
          className={`plus${qty ? " on" : ""}`}
          disabled={!open}
          aria-label={qty ? t("เพิ่ม {0} (มี {1} ในตะกร้า)", { 0: item.name, 1: qty }) : t("เพิ่ม {0}", { 0: item.name })}
          onClick={(e) => onAdd(e.currentTarget.getBoundingClientRect())}
        >
          {qty || <PhIcon name="plus" size={20} width={2.2} />}
        </button>
      )}
    </div>
  );
}

export function PhoneCartBar({
  shopId,
  count,
  total,
  countRef,
}: {
  shopId: string;
  count: number;
  total: number;
  countRef: RefObject<HTMLSpanElement | null>;
}) {
  return (
    <div className="cart-bar ph-cartbar">
      <Link href={`/s/${shopId}/checkout`}>
        <span ref={countRef} className="n">
          {count}
        </span>
        <span className="txt">{t("ดูตะกร้า")}</span>
        <SoftPrice value={total} />
      </Link>
    </div>
  );
}
