/** เนื้อหาใบเสร็จ 1 ใบ: หน้าจอ (ReceiptPaper) และรูปที่บันทึก (image.ts) ใช้ชุดเดียวกัน ยอดและคำจึงตรงกันเสมอ */
import { baht } from "@/lib/api.ts";
import { getLang, locale, t } from "@/lib/i18n.ts";
import type { Receipt } from "@shared/receipt.ts";

export type ReceiptData = {
  order: {
    id: string;
    code: string;
    status: string;
    total: number;
    delivery_fee: number;
    discount: number;
    discount_code?: string | null;
    promo_discount?: number;
    pay_method: "promptpay" | "payshop";
  };
  items: { name: string; price: number; qty: number; options_text?: string | null }[];
  shop: { name: string };
  receipt?: Receipt | null;
  /** คลังออเดอร์เก่าเปิดไม่ได้ชั่วคราว */
  receipt_down?: boolean;
};
type Line = { name: string; sub?: string; price: string };
export type ReceiptView = {
  shop: string;
  amount: string;
  /** คืนครบแล้ว: ขีดฆ่ายอด */
  struck: boolean;
  status: string;
  tone: "ok" | "wait" | "off";
  items: Line[];
  extras: Line[];
  fees: Line[];
  meta: [string, string][];
};

const BKK = "Asia/Bangkok";
export const bkkDay = (sec: number) => new Date((sec + 7 * 3600) * 1000).toISOString().slice(0, 10);
export const bkkMonth = (sec: number) => bkkDay(sec).slice(0, 7);
export const bkkTime = (sec: number) => new Date(sec * 1000).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit", timeZone: BKK });
/** "30 ธ.ค." · คนละปี = "30 ธ.ค. 2568" */
export const bkkDate = (sec: number) =>
  new Date(sec * 1000).toLocaleDateString(locale(), {
    day: "numeric",
    month: "short",
    timeZone: BKK,
    ...(bkkDay(sec).slice(0, 4) !== bkkDay(Date.now() / 1000).slice(0, 4) ? { year: "numeric" as const } : {}),
  });
const when = (sec: number) => `${bkkDate(sec)} ${bkkTime(sec)}`;

export function receiptView(d: ReceiptData & { receipt: Receipt }): ReceiptView {
  const { order: o, receipt: r } = d;
  // ร้านไม่พบเงินออเดอร์ มีแค่ส่วนเพิ่มที่เข้าแล้ว: ไม่ใส่รายการที่ไม่ได้จ่าย
  const main = r.order_paid > 0 || o.total === 0;
  const less = (n: number) => `−${baht(n)}`;
  const line = (i: { name: string; qty: number; price: number }, sub?: string | null): Line => ({
    name: `${i.name} ×${i.qty}`,
    price: baht(i.price * i.qty),
    ...(sub ? { sub } : {}),
  });
  const partial = r.refund_amount != null && r.refund_amount < r.paid ? baht(r.refund_amount) : null;
  const refunded = [partial, r.refunded_at && when(r.refunded_at)].filter(Boolean).join(" · ");
  const STATUS: Record<Receipt["state"], [ReceiptView["tone"], string]> = {
    paid: ["ok", t("จ่ายแล้ว")],
    free: ["ok", t("ไม่มีค่าใช้จ่าย")],
    refunding: ["wait", partial ? t("รอเงินคืน {0}", { 0: partial }) : t("รอเงินคืน")],
    refunded: ["off", t("คืนเงินแล้ว {0}", { 0: refunded })],
  };
  const [tone, status] = STATUS[r.state];
  const fees: Line[] = [];
  if (main) {
    if (o.delivery_fee) fees.push({ name: t("ค่าส่ง"), price: baht(o.delivery_fee) });
    if (o.discount) fees.push({ name: `${t("ส่วนลด")} ${o.discount_code ?? ""}`.trim(), price: less(o.discount) });
    if (o.promo_discount) fees.push({ name: t("ส่วนลดโปรโมชัน"), price: less(o.promo_discount) });
    if (r.order_paid < o.total) fees.push({ name: t("โอนมาไม่ครบ"), price: less(o.total - r.order_paid) });
  }
  const by = { shop: t("ร้านยกเลิก"), customer: t("คุณยกเลิก") };
  return {
    shop: d.shop.name,
    amount: baht(r.paid),
    struck: r.state === "refunded" && !partial,
    status,
    tone,
    items: main ? d.items.map((i) => line(i, i.options_text)) : [],
    extras: r.extras.map((i) => line(i)),
    fees,
    meta: [
      [getLang() === "en" ? "Order" : "ออเดอร์", `#${o.code}`],
      [r.state === "free" ? t("สั่งเมื่อ") : t("จ่ายเมื่อ"), when(r.paid_at)],
      ...(r.cancelled_by
        ? [[by[r.cancelled_by], r.reason ? t(r.reason) : t("ไม่ได้บอกเหตุผล")] as [string, string]]
        : r.state === "free"
          ? []
          : [[t("จ่ายด้วย"), o.pay_method === "payshop" ? t("เป๋าตัง") : t("พร้อมเพย์")] as [string, string]]),
    ],
  };
}
