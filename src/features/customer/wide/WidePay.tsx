/** จ่ายเงินบนจอกว้าง (แบบ C2-Pay): QR | ขั้นตอนและช่องแนบสลิป | ออเดอร์นี้ · แนบจากมือถือบัญชีเดียวกันก็ได้ หน้านี้อัปเดตเอง */
import { NewQr } from "@/features/customer/components/NewQr.tsx";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { baht, METHOD_TH } from "@/lib/api.ts";
import { Link, navigate } from "@/app/router.tsx";
import { uploadSlip } from "@/lib/image.ts";
import { t } from "@/lib/i18n.ts";
import { customerSound } from "@/lib/sound.ts";
import { CopyIcon, useCopied } from "@/lib/transitions.tsx";
import { useRoomy } from "@/lib/use-wide.ts";
import { ErrorBox } from "@/components/ui.tsx";
import { TwoPinMap } from "@/components/MapPicker.tsx";
import { PayShopBlock, SaveQrButton, type OrderData } from "@/features/customer/pages/OrderPage.tsx";
import { OrderLines, pointsOf } from "./OrderLines.tsx";
import { Mark, WideHead, WideIcon } from "./kit.tsx";

export function WidePay({ data, reload }: { data: OrderData; reload: () => void }) {
  const roomy = useRoomy();
  const { order } = data;
  const shopPay = order.pay_method === "payshop";
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const timer = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(timer);
  }, []);
  const left = Math.max(0, order.qr_expires_at - now);
  const live = order.status === "pending_payment" && left > 0;
  return (
    <>
      <WideHead
        back="/orders"
        title={t("จ่ายเงิน #{0}", { 0: order.code })}
        marks={
          !shopPay && (
            <Mark big icon="clock" tone={live ? "brand" : "bad"}>
              {live ? t("QR ใช้ได้อีก {0}", { 0: `${String(Math.floor(left / 60)).padStart(2, "0")}:${String(left % 60).padStart(2, "0")}` }) : t("QR หมดอายุแล้ว")}
            </Mark>
          )
        }
      >
        <Link href={`/o/${order.id}/cancel`} className="w-btn line w-cancel">
          {t("ยกเลิก")}
        </Link>
      </WideHead>
      <div className={`w-pay${shopPay ? " shop" : ""}`}>
        {shopPay ? (
          <section className="w-panel w-payshop">
            <PayShopBlock data={data} onDone={reload} onAskShop={() => navigate(`/chat/${order.id}`)} />
          </section>
        ) : (
          <>
            <QrPanel data={data} live={live} reload={reload} />
            <SlipPanel data={data} reload={reload} />
          </>
        )}
        <Summary data={data} map={roomy} />
      </div>
    </>
  );
}

function QrPanel({ data, live, reload }: { data: OrderData; live: boolean; reload: () => void }) {
  const { order, shop, promptpay_hint } = data;
  const { copied, mark } = useCopied();
  const amount = (order.total / 100).toFixed(order.total % 100 ? 2 : 0);
  return (
    <section className="w-panel w-qr">
      <span className="muted">{t("ยอดที่ต้องโอน")}</span>
      <strong className="sum">{baht(order.total)}</strong>
      {live ? (
        <img className="w-qr-img" src={`/api/orders/${order.id}/qr.svg?v=${order.qr_expires_at}`} alt={t("QR พร้อมเพย์ ยอด {0}", { 0: baht(order.total) })} />
      ) : (
        <div className="w-note">{t("QR หมดอายุแล้ว ถ้าโอนไปแล้วแนบสลิปได้เลย ระบบดูจากเวลาโอนบนสลิป")}</div>
      )}
      {!live && data.live?.renew && <NewQr orderId={order.id} onDone={reload} />}
      <strong className="who">{shop.promptpay_name}</strong>
      <span className="muted">
        {shop.name} {t("พร้อมเพย์")} {promptpay_hint}
      </span>
      {live && (
        <div className="w-qr-acts">
          <SaveQrButton url={`/api/orders/${order.id}/qr.svg?v=${order.qr_expires_at}`} name={`qr-${order.code}`} />
          <button
            type="button"
            className="btn"
            aria-live="polite"
            onClick={() =>
              navigator.clipboard.writeText(amount).then(
                () => mark("amount"),
                () => {}
              )
            }
          >
            <CopyIcon copied={copied("amount")} />
            {copied("amount") ? t("คัดลอกแล้ว") : t("คัดลอกยอด")}
          </button>
        </div>
      )}
    </section>
  );
}

function SlipPanel({ data, reload }: { data: OrderData; reload: () => void }) {
  const { order, shop } = data;
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(file?: File | null) {
    if (!file || busy) return;
    setError(null);
    setBusy(true);
    try {
      await uploadSlip(`/orders/${order.id}/slip`, file);
      reload();
    } catch (e: any) {
      setError(e.message);
      customerSound("error");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }
  const drag = (on: boolean) => (e: DragEvent) => {
    e.preventDefault();
    setOver(on);
  };
  const steps = [
    [t("สแกนจอนี้ด้วยมือถือ"), t("เปิดแอปธนาคารแล้วส่อง QR ได้เลย")],
    [t("เช็กชื่อและยอด แล้วโอน"), t("{0} {1} ชื่อไม่ตรงอย่าโอน", { 0: shop.promptpay_name, 1: baht(order.total) })],
    [t("แนบสลิป"), t("ที่จอนี้ หรือจากกินแถวนี้ในมือถือ บัญชีเดียวกัน")],
  ];
  return (
    <section className="w-panel w-slip">
      <ol>
        {steps.map(([a, b], i) => (
          <li key={i}>
            <span className="no" aria-hidden="true">
              {i + 1}
            </span>
            <span className="txt">
              <strong>{a}</strong>
              <span>{b}</span>
            </span>
          </li>
        ))}
      </ol>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => send(e.target.files?.[0])} />
      <button
        type="button"
        className={`w-drop${over ? " over" : ""}`}
        disabled={busy}
        aria-busy={busy}
        onClick={() => input.current?.click()}
        onDragEnter={drag(true)}
        onDragOver={drag(true)}
        onDragLeave={drag(false)}
        onDrop={(e) => {
          drag(false)(e);
          void send(e.dataTransfer.files[0]);
        }}
      >
        <WideIcon name="clip" size={28} />
        <strong>{busy ? t("กำลังส่งสลิป…") : t("แตะเพื่อแนบสลิป")}</strong>
        {!busy && <span>{t("หรือลากรูปสลิปมาวางที่นี่")}</span>}
      </button>
      <ErrorBox message={error} />
      <span className="small muted">{t("แนบแล้วแอปตรวจยอดให้ และส่งออเดอร์ให้ร้านทันที")}</span>
    </section>
  );
}

function Summary({ data, map }: { data: OrderData; map: boolean }) {
  const { order: o, shop } = data;
  const p = pointsOf(data);
  const line = (a: string, b: string) => (
    <div className="w-kv">
      <span>{a}</span>
      <span>{b}</span>
    </div>
  );
  return (
    <section className="w-panel w-sum">
      <div className="row between">
        <h2>{t("ออเดอร์นี้")}</h2>
        <Mark tone="brand">{METHOD_TH[o.method]}</Mark>
      </div>
      <OrderLines data={data} total={false} />
      <hr />
      {map && <TwoPinMap shop={p.shop} home={p.home} className="w-sum-map" />}
      <div className="w-row">
        <WideIcon name={o.method === "delivery" ? "pin" : o.method === "dinein" ? "fork" : "bag"} />
        <span className="txt">
          <strong>
            {o.method === "delivery" ? o.delivery_note || t("จุดที่ปักหมุดไว้") : o.table_label ? t("โต๊ะ {0}", { 0: o.table_label }) : METHOD_TH[o.method]}
          </strong>
          <span>{o.method === "delivery" && o.distance_m != null ? t("{0} กม. จากร้าน", { 0: (o.distance_m / 1000).toFixed(1) }) : shop.name}</span>
        </span>
      </div>
      <hr />
      {line(t("ค่าอาหาร"), baht(o.subtotal))}
      {o.delivery_fee > 0 && line(t("ค่าส่ง"), baht(o.delivery_fee))}
      {!!o.promo_discount && line(t("โปร {0}", { 0: o.promo_text ?? "" }), `−${baht(o.promo_discount)}`)}
      {o.discount > 0 && line(o.discount_code ?? t("ส่วนลด"), `−${baht(o.discount)}`)}
      <div className="w-kv total">
        <span>{t("รวม")}</span>
        <span>{baht(o.total)}</span>
      </div>
    </section>
  );
}
