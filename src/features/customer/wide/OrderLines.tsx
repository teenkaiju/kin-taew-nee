import { baht } from "@/lib/api.ts";
import { t } from "@/lib/i18n.ts";
import type { OrderData } from "@/features/customer/pages/OrderPage.tsx";
import { noteText, type ShopNote } from "@/lib/order-notes.ts";

/** พิกัดร้านและจุดส่งของออเดอร์ */
export function pointsOf({ order: o, shop }: OrderData) {
  return {
    shop: shop.lat != null && shop.lng != null ? { lat: shop.lat, lng: shop.lng } : null,
    home: o.method === "delivery" && o.delivery_lat != null && o.delivery_lng != null ? { lat: o.delivery_lat, lng: o.delivery_lng } : null,
  };
}

/** รายการอาหารและยอดรวมบนจอกว้าง */
export function OrderLines({ data, total = true }: { data: OrderData; total?: boolean }) {
  const { order: o, items } = data;
  const off = o.discount + (o.promo_discount ?? 0);
  const label = [o.delivery_fee > 0 ? t("รวมค่าส่ง") : t("รวม"), off > 0 && t("ลดแล้ว {0}", { 0: baht(off) }), !!data.extras_total && t("รวมที่ขอเพิ่ม")].filter(
    Boolean
  );
  return (
    <div className="w-olines">
      {items.map((i) => (
        <div key={i.id} className="w-oline">
          <b>{i.qty}×</b>
          <span className="txt">
            <strong>{i.name}</strong>
            {i.options_text && <span>{i.options_text}</span>}
            {noteText(i) && <span className="note">{noteText(i)}</span>}
          </span>
          <span>{baht(i.price * i.qty)}</span>
        </div>
      ))}
      {!!data.shop_notes?.length && (
        <div className="w-oline">
          <span className="txt">
            <span className="note">{noteText(data)}</span>
          </span>
        </div>
      )}
      {total && (
        <div className="w-kv total">
          <span>{label.join(" ")}</span>
          <span>{baht(o.total + (data.extras_total ?? 0))}</span>
        </div>
      )}
    </div>
  );
}
