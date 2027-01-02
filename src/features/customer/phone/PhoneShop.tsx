/** หน้าร้านบนมือถือ (M-Shop): รูปเต็ม แผ่นขาวซ้อน ข้อมูลร้านสั้น ๆ แท็บหมวด แถวเมนู แถบตะกร้าลอย · เหมือน iOS Views/PhoneShop.swift
 * การโหลด ตะกร้า และแผ่นเลือกเมนูอยู่ใน ShopPage */
import { useEffect, useState, type ReactNode, type RefObject } from "react";
import { api, baht } from "@/lib/api.ts";
import { Link, navigate } from "@/app/router.tsx";
import { FavButton } from "@/features/customer/components/FavButton.tsx";
import type { MenuItem, ShopDetail } from "@/features/customer/pages/ShopPage.tsx";
import { deliveryShort } from "@/lib/delivery-text.ts";
import { queueText } from "@/lib/queue-text.ts";
import { toast } from "@/lib/motion.tsx";
import { Photo, SlideMark, SoftPrice } from "@/lib/transitions.tsx";
import { thumbUrl } from "@/lib/thumb.ts";
import { t } from "@/lib/i18n.ts";
import { bkkClock, currentSlot, fmtMinute } from "@shared/hours.ts";
import type { PublicPromo } from "@/features/customer/promo-view.tsx";
import { pickCode, pickedCode } from "@/lib/cart.ts";
import { ShortAbout } from "@/components/ShortAbout.tsx";
import { PhIcon } from "./kit.tsx";

type Shop = ShopDetail["shop"];

/** คำที่สั่งร้านบ่อย ตามประเภทร้าน · แตะแล้วไปอยู่ในหมายเหตุถึงร้าน */
export function quickNotes(cuisine: string | null): string[] {
  if (cuisine === "ชานม กาแฟ") return ["หวานน้อย", "ไม่ใส่น้ำแข็ง", "แยกน้ำแข็ง"];
  if (cuisine === "ของหวาน") return ["หวานน้อย", "แยกน้ำ"];
  if (cuisine === "ก๋วยเตี๋ยว") return ["ไม่ใส่ผัก", "ไม่ใส่ถั่วงอก", "แยกน้ำ"];
  return ["ไม่ใส่ผัก", "เผ็ดน้อย", "แยกน้ำจิ้ม"];
}

export async function shareShop(shop: { id: string; name: string }) {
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

/** ปุ่มกลับ หัวใจ แชร์ ลอยบนรูป · เลื่อนพ้นรูปแล้วเป็นแถบขาวมีชื่อร้าน */
export function PhoneShopBar({ shop, fav, onFav }: { shop: Shop; fav: boolean; onFav: () => void }) {
  const [solid, setSolid] = useState(false);
  useEffect(() => {
    const look = () => setSolid(window.scrollY > 170);
    look();
    window.addEventListener("scroll", look, { passive: true });
    return () => window.removeEventListener("scroll", look);
  }, []);
  return (
    <div className={`ph-shopbar${solid ? " solid" : ""}`}>
      <button type="button" className="ph-round solid" aria-label={t("ย้อนกลับ")} onClick={() => (history.length > 1 ? history.back() : navigate("/"))}>
        <PhIcon name="back" size={25} />
      </button>
      <span aria-hidden="true">{shop.name}</span>
      <Link href={`/s/${shop.id}/ask`} className="ph-round solid" aria-label={t("ถามร้าน")}>
        <PhIcon name="chat" size={21} />
      </Link>
      <FavButton className="ph-round solid ph-heart" on={fav} name={shop.name} onToggle={onFav} />
      <button type="button" className="ph-round solid" aria-label={t("แชร์ร้าน")} onClick={() => shareShop(shop)}>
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

const WAYS = [
  ["pickup", "bag", "รับที่ร้าน"],
  ["delivery", "bike", "ร้านส่ง"],
  ["dinein", "dine", "กินที่ร้าน"],
] as const;

/** ชื่อ คะแนน เปิดอยู่ไหม คิว วิธีรับครบ 3 แบบ (ร้านไม่มี = เทาขีดฆ่า) ค่าส่งบรรทัดเดียว · ที่เหลืออยู่หน้ารายละเอียด
 * children = ป้ายอื่นของร้าน (วันหยุด โต๊ะ โค้ด) */
export function PhoneShopHead({ shop, distance, onReviews, children }: { shop: Shop; distance: string | null; onReviews: () => void; children?: ReactNode }) {
  const fee = shop.methods.delivery ? deliveryShort(shop.delivery) : null;
  const paused = shop.is_open && shop.busy?.delivery_offered ? shop.busy.delivery_paused_until : null;
  const extra = [
    shop.payshop && t("จ่ายผ่านเป๋าตังได้"),
    shop.pickup_slots && t("นัดเวลารับได้"),
    shop.is_open && !!shop.busy?.extra_min && t("ร้านยุ่งอยู่ อาจช้ากว่าปกติ"),
  ].filter(Boolean);
  return (
    <div className="ph-shophead">
      <div>
        <div className="name">
          <h1>{shop.name}</h1>
          <Link href={`/s/${shop.id}/info`}>
            {t("รายละเอียด")}
            <PhIcon name="next" size={16} width={2.2} />
          </Link>
        </div>
        <p className="facts">
          {shop.rating != null && (
            <button
              type="button"
              onClick={onReviews}
              aria-haspopup="dialog"
              aria-label={t("คะแนน {0} จาก {1} รีวิว", { 0: shop.rating.toFixed(1), 1: shop.rating_count })}
            >
              <i aria-hidden="true">★</i>
              <b>{shop.rating.toFixed(1)}</b>
              <u>{t("{0} รีวิว", { 0: shop.rating_count })}</u>
              <PhIcon name="next" size={14} width={2.4} />
            </button>
          )}
          {distance && <span>{distance}</span>}
          <span className={shop.is_open ? "" : "bad"}>{openWords(shop)}</span>
          {shop.is_open && <b className={shop.queue_count ? "warn" : "ok"}>{queueText(shop)}</b>}
        </p>
        {shop.description && <p className="ph-sub">{shop.description}</p>}
      </div>
      <ul className="ways" aria-label={t("วิธีรับอาหาร")}>
        {WAYS.map(([k, icon, label]) => (
          <li key={k} className={shop.methods[k] ? "" : "no"}>
            <PhIcon name={icon} size={18} />
            <span>{t(label)}</span>
            {!shop.methods[k] && <span className="sr-only">{t("ร้านนี้ไม่มี")}</span>}
          </li>
        ))}
      </ul>
      {fee && (
        <p className="ph-sub fee">
          {fee.fee}
          {fee.deal && (
            <>
              {" · "}
              <b>{fee.deal}</b>
            </>
          )}
        </p>
      )}
      {extra.length > 0 && <p className="ph-small">{extra.join(" · ")}</p>}
      {children}
      {!shop.is_open && !shop.closure?.now && <div className="ph-note warn">{t("ร้านปิดอยู่ ดูเมนูได้ แต่ยังสั่งไม่ได้")}</div>}
      {paused && (
        <div className="ph-note warn" role="status">
          {t("ร้านพักการส่งชั่วคราวถึง {0} · รับที่ร้านหรือกินที่ร้านได้ตามปกติ", { 0: fmtMinute(bkkClock(paused).minute) })}
        </div>
      )}
    </div>
  );
}

/** โปรและโค้ดของร้านเป็นแถวเดียวเลื่อนข้าง ให้เห็นเมนูตั้งแต่จอแรก · แตะโปร = หน้าโปรทั้งหมด · กด "ใช้" ที่โค้ด = ใส่ให้ในตะกร้า ไม่ต้องพิมพ์ */
export function PhoneDeals({ shopId, promos }: { shopId: string; promos: PublicPromo[] }) {
  const [codes, setCodes] = useState<{ code: string; description: string }[]>([]);
  const [using, setUsing] = useState(() => pickedCode(shopId));
  useEffect(() => {
    api<{ codes: { code: string; description: string }[] }>(`/shops/${shopId}/codes`).then(
      (r) => setCodes(r.codes),
      () => {}
    );
  }, [shopId]);
  const live = promos.filter((p) => p.available);
  if (!live.length && !codes.length) return null;
  const use = (code: string | null) => {
    pickCode(shopId, code);
    setUsing(code);
  };
  return (
    <>
      <div className="ph-deals" role="group" aria-label={t("โปรและโค้ดส่วนลด")}>
        {codes.map((c) => {
          const on = using === c.code;
          return (
            <div key={c.code} className="ph-deal code">
              <span className="txt">
                <strong>{c.code}</strong>
                <span>{c.description}</span>
              </span>
              <button
                type="button"
                className={on ? "on" : ""}
                aria-pressed={on}
                aria-label={on ? t("เลิกใช้โค้ด {0}", { 0: c.code }) : t("ใช้โค้ด {0}", { 0: c.code })}
                onClick={() => use(on ? null : c.code)}
              >
                {on ? t("ใช้อยู่") : t("ใช้")}
              </button>
            </div>
          );
        })}
        {live.map((p) => (
          <Link key={p.id} href={`/s/${shopId}/promos`} className="ph-deal">
            <strong>{p.name}</strong>
            <span>{p.kind === "combo" && p.price ? baht(p.price) : p.text}</span>
          </Link>
        ))}
      </div>
      <p className="ph-small" role="status">
        {codes.some((c) => c.code === using) && t("ใส่โค้ดให้ในตะกร้าแล้ว ใช้ได้ 1 โค้ดต่อออเดอร์")}
      </p>
    </>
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

/** แถวเมนู: รูปซ้าย ชื่อ คำอธิบาย ราคา ปุ่ม + (ใส่แล้ว = วงส้มบอกจำนวน) · แตะแถว = ดูรายละเอียดและตัวเลือก */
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
        <span className="pic">{item.image_url ? <Photo src={thumbUrl(item.image_url)!} /> : <PhIcon name="dine" size={24} />}</span>
        <span className="txt">
          <strong>{item.name}</strong>
          {item.description?.trim() && <ShortAbout text={item.description.trim()} />}
          <span>
            {baht(item.price - off)} {off > 0 && <s>{baht(item.price)}</s>}
            {deal?.kind === "bogo" && <span className="ph-pill brand">{t("ซื้อ 1 แถม 1")}</span>}
          </span>
        </span>
      </button>
      {!item.available ? (
        <span className="gone">{t("หมด")}</span>
      ) : (
        <button
          type="button"
          className={`plus${qty ? " on" : ""}`}
          disabled={!open}
          aria-label={qty ? t("ปรับจำนวน {0} (มี {1} ในตะกร้า)", { 0: item.name, 1: qty }) : t("เพิ่ม {0}", { 0: item.name })}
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
