/** ช่องขวาของหน้าร้านบนจอกว้าง: ตะกร้า วิธีรับ จุดส่ง โค้ด ยอดรวม และปุ่มไปจ่ายเงิน */
import { useEffect, useState } from "react";
import { baht } from "@/lib/api.ts";
import { useCart } from "@/lib/cart.ts";
import { t } from "@/lib/i18n.ts";
import { slotText } from "@/lib/queue-text.ts";
import { FoldRow, PressLabel, SoftPrice } from "@/lib/transitions.tsx";
import { TABLE_LABEL_MAX } from "@shared/table.ts";
import { TwoPinMap } from "@/components/MapPicker.tsx";
import { tidyNote } from "@shared/drop-note.ts";
import { ErrorBox } from "@/components/ui.tsx";
import { LoginSheet } from "@/features/auth/LoginSheet.tsx";
import { CheckoutForm, type Checkout } from "@/features/customer/pages/CheckoutPage.tsx";
import { WideDialog, WideIcon, type WideIconName } from "./kit.tsx";

export default function WideCart({ f }: { f: Checkout }) {
  const [, setCart] = useCart(f.shopId);
  const [sheet, setSheet] = useState<"how" | "code" | null>(null);
  const { shop, method, quote, pin } = f;
  // ใช้โค้ดได้แล้ว = ปิดแผ่นโค้ด
  useEffect(() => {
    if (f.codeOk) setSheet((s) => (s === "code" ? null : s));
  }, [f.codeOk]);

  if (!f.rows.length)
    return (
      <>
        <div className="w-cart-head">
          <h2>{t("ตะกร้า")}</h2>
        </div>
        <ErrorBox message={f.error} />
        <div className="w-cart-empty">
          <WideIcon name="bag" size={32} />
          {shop && !shop.is_open ? t("ร้านปิดอยู่ ยังสั่งไม่ได้") : t("แตะ + ที่เมนูเพื่อใส่ตะกร้า")}
        </div>
      </>
    );

  const point = shop?.lat != null && shop.lng != null ? { lat: shop.lat, lng: shop.lng } : null;
  const phoneOk = f.phone.replace(/\D/g, "").length >= 9;
  const off = quote ? quote.discount + (quote.promo_discount ?? 0) : 0;
  const prices = quote
    ? [
        t("อาหาร {0}", { 0: baht(quote.subtotal) }),
        method === "delivery" && (quote.free_delivery ? t("ส่งฟรี") : t("ส่ง {0}", { 0: baht(quote.delivery_fee) })),
        off > 0 && t("ลด {0}", { 0: baht(off) }),
      ]
        .filter(Boolean)
        .join(" ")
    : t("ยังไม่รวมค่าส่งและส่วนลด");
  const info = (icon: WideIconName, title: string, sub: string, bad: boolean, action: string) => (
    <button type="button" className="w-row" onClick={() => setSheet("how")}>
      <WideIcon name={icon} />
      <span className="txt">
        <strong>{title}</strong>
        <span className={bad ? "bad" : ""}>{sub}</span>
      </span>
      <b>{action}</b>
    </button>
  );

  return (
    <>
      <div className="w-cart-head">
        <h2>{t("ตะกร้า")}</h2>
        <button type="button" className="w-link soft" onClick={() => setCart({})}>
          {t("ล้าง")}
        </button>
      </div>
      <div className="w-lines">
        {f.rows.map(({ item: l, key, leaving }) => (
          <FoldRow key={key} leaving={leaving}>
            <div className="w-line">
              <span className="txt">
                <strong>
                  {l.name}
                  {l.optText && ` ${l.optText}`}
                </strong>
                {l.note && <span className="note">{l.note}</span>}
                <span className="cost">
                  <SoftPrice value={l.price * l.qty} />
                </span>
              </span>
              <span className="w-step">
                <button type="button" aria-label={t("ลด {0}", { 0: l.name })} onClick={() => f.setQty(l.key, l.qty - 1)}>
                  −
                </button>
                <span aria-live="polite">{l.qty}</span>
                <button type="button" aria-label={t("เพิ่ม {0}", { 0: l.name })} onClick={() => f.setQty(l.key, l.qty + 1)}>
                  +
                </button>
              </span>
            </div>
          </FoldRow>
        ))}
      </div>
      <div className="w-seg" role="tablist" aria-label={t("วิธีรับอาหาร")}>
        {f.options
          .filter((o) => o.on)
          .map((o) => (
            <button key={o.id} role="tab" aria-selected={method === o.id} className={method === o.id ? "on" : ""} onClick={() => f.setMethod(o.id)}>
              {o.label}
            </button>
          ))}
      </div>
      <div className="w-cart-map">
        <TwoPinMap shop={point} home={method === "delivery" ? pin : null} />
        {method === "delivery" && (
          <button type="button" className="w-pin-btn" onClick={() => setSheet("how")}>
            {pin ? t("ย้ายหมุด") : t("ปักหมุดที่ส่ง")}
          </button>
        )}
      </div>
      {method === "delivery" &&
        info(
          "pin",
          tidyNote(f.note) || (pin ? t("ปักหมุดแล้ว") : t("ยังไม่ได้ปักหมุดที่ส่ง")),
          !pin
            ? t("เลือกจุดส่งและใส่เบอร์โทรก่อนสั่ง")
            : !phoneOk
              ? t("ใส่เบอร์โทรให้ร้านติดต่อก่อนสั่ง")
              : [quote?.distance_m != null && t("{0} กม.", { 0: (quote.distance_m / 1000).toFixed(1) }), t("โทร {0}", { 0: f.phone })]
                  .filter(Boolean)
                  .join(" "),
          !pin || !phoneOk,
          pin && phoneOk ? t("เปลี่ยน") : t("ใส่")
        )}
      {method === "dinein" && (
        <label className="w-row">
          <WideIcon name="fork" />
          <span className="txt">
            <strong>{t("เลขโต๊ะ")}</strong>
          </span>
          <input className="input w-table" value={f.table} maxLength={TABLE_LABEL_MAX} placeholder={t("เช่น 5")} onChange={(e) => f.setTable(e.target.value)} />
        </label>
      )}
      {method === "pickup" &&
        info(
          "clock",
          f.slotsOn && f.when === "slot" ? (f.slotAt ? t("นัดรับ {0}", { 0: slotText(f.slotAt) }) : t("ยังไม่ได้เลือกเวลานัดรับ")) : t("รับเร็วที่สุด"),
          f.note || t("เพิ่มหมายเหตุถึงร้านได้"),
          f.slotsOn && f.when === "slot" && !f.slotAt,
          t("เปลี่ยน")
        )}
      <div className="w-row">
        <WideIcon name="ticket" />
        {f.code ? (
          <>
            <span className={`txt ${quote?.discount_error ? "bad" : "ok"}`}>
              <strong>
                {quote?.discount_error ? t(quote.discount_error) : f.codeOk ? t("{0} ลด {1} แล้ว", { 0: f.code, 1: baht(quote!.discount) }) : f.code}
              </strong>
            </span>
            <button type="button" className="w-link soft" onClick={f.removeCode}>
              {t("เอาออก")}
            </button>
          </>
        ) : (
          <button type="button" className="w-link txt" onClick={() => setSheet("code")}>
            {t("ใส่โค้ดส่วนลด")}
          </button>
        )}
      </div>
      {f.dietText && (
        <label className="w-row w-diet">
          <span className="txt">
            <span>{t("ส่งข้อมูลการกินให้ร้าน: {0}", { 0: f.dietText })}</span>
          </span>
          <input type="checkbox" checked={f.sendDiet} onChange={(e) => f.setSendDiet(e.target.checked)} />
        </label>
      )}
      <div className="w-total">
        <ErrorBox message={f.error ?? f.quoteError} />
        {f.me?.verify && <div className="w-note">{t("ร้านจะยืนยันออเดอร์ของคุณก่อนทำ")}</div>}
        {quote?.next_free_at && (
          <span className="small ok">
            {t("ซื้ออีก")} {baht(quote.next_free_at - quote.subtotal)} {t("ส่งฟรี")}
          </span>
        )}
        <div className="w-total-row">
          <span className="txt">
            <span>{prices}</span>
            {quote?.total === 0 ? (
              <span>{t("ไม่ต้องจ่าย")}</span>
            ) : f.payshopOk ? (
              <select aria-label={t("วิธีจ่ายเงิน")} value={f.payMethod} onChange={(e) => f.setPayMethod(e.target.value as typeof f.payMethod)}>
                <option value="promptpay">{t("จ่ายพร้อมเพย์เข้าร้าน")}</option>
                <option value="payshop">{t("จ่ายตรงกับร้าน (เป๋าตัง)")}</option>
              </select>
            ) : (
              <span>{t("จ่ายพร้อมเพย์เข้าร้าน")}</span>
            )}
          </span>
          <strong className="sum">
            <SoftPrice value={quote?.total ?? f.lines.reduce((s, l) => s + l.price * l.qty, 0)} />
          </strong>
        </div>
        <button className="w-btn brand xl" disabled={!f.busy && !!f.me?.user && !f.canOrder} aria-busy={f.busy} onClick={f.placeOrder}>
          <PressLabel state={f.press.state} busyText={t("กำลังสร้างออเดอร์…")}>
            {!f.me?.user ? t("เข้าสู่ระบบเพื่อสั่ง") : quote?.total === 0 ? t("สั่งเลย") : f.payMethod === "payshop" ? t("ไปจ่ายในเป๋าตัง") : t("ไปจ่ายเงิน")}
          </PressLabel>
        </button>
      </div>
      {sheet && (
        <WideDialog title={sheet === "how" ? t("วิธีรับอาหาร") : t("โค้ดส่วนลด")} onClose={() => setSheet(null)}>
          <div className={`w-form ${sheet}`}>
            <CheckoutForm f={f} only={sheet} />
          </div>
        </WideDialog>
      )}
      {f.askLogin && <LoginSheet count={f.lines.length} next={`/s/${f.shopId}/checkout`} onClose={() => f.setAskLogin(false)} />}
    </>
  );
}
