/** หน้าออเดอร์บนมือถือ: จ่ายเงิน (M-Pay) · ติดตาม (M-Track) · พร้อมรับ (M-Ready) · ให้คะแนน (M-Review)
 * การโหลดและการอัปเดตทุก 6 วินาทีอยู่ใน OrderPage · เหมือน iOS Views/PhoneOrder.swift */
import { PayTo } from "@/components/PayTo.tsx";
import type { PayWay } from "@shared/banks.ts";
import { DeliveredPhoto } from "@/features/customer/components/DeliveredPhoto.tsx";
import { PayRest } from "@/features/customer/components/PayRest.tsx";
import { NewQr } from "@/features/customer/components/NewQr.tsx";
import { waitText } from "@/lib/duration.ts";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { PageGroups } from "@/features/customer/components/HomeGroups.tsx";
import { api, baht, METHOD_TH, STATUS_TH, timeTH } from "@/lib/api.ts";
import { Link } from "@/app/router.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { DisputeConsent } from "@/components/DisputeConsent.tsx";
import { PushCard } from "@/components/PushCard.tsx";
import { StarPicker, Stars } from "@/components/Stars.tsx";
import { ReviewTagPicker, ReviewTags } from "@/components/ReviewTags.tsx";
import type { ReviewTag } from "@shared/review-tags.ts";
import RefundBlock from "@/features/customer/components/RefundBlock.tsx";
import { problemLine, reorder, SLIP_SLOW_MIN, TableRounds, type OrderData } from "@/features/customer/pages/OrderPage.tsx";
import type { Problem } from "@/features/customer/pages/ProblemPage.tsx";
import { uploadSlip } from "@/lib/image.ts";
import { toast, usePrevious } from "@/lib/motion.tsx";
import { aheadText, queueLabel, slotText } from "@/lib/queue-text.ts";
import { isIos, saveImageFile, useSavableImage } from "@/lib/save-image.ts";
import { customerSound } from "@/lib/sound.ts";
import { CopyIcon, PressLabel, useCopied, usePress } from "@/lib/transitions.tsx";
import { t } from "@/lib/i18n.ts";
import { isToday, orderTitle, PhBar, PhIcon, PhRow, PhSheet, Pinto, pintoTiers, PullPinto, shortDay } from "./kit.tsx";
import { noteText } from "@/lib/order-notes.ts";

const HERE = ["ready", "delivered", "served"];
const TERMINAL = ["completed", "cancelled", "rejected"];
type Props = {
  data: OrderData;
  left: number;
  qrLive: boolean;
  reload: () => Promise<void>;
  error: string | null;
  problem: Problem | null;
  canReport: boolean;
  onChat: () => void;
};

export default function PhoneOrder(p: Props) {
  const { order, shop } = p.data;
  const unpaid = order.status === "pending_payment" || order.status === "awaiting_slip";
  const ended = TERMINAL.includes(order.status);
  const n = p.data.chat_unread;
  const chat = ended ? null : (
    <button type="button" className="ph-round solid" onClick={p.onChat} aria-label={n > 0 ? t("แชทกับร้าน ข้อความใหม่ {0}", { 0: n }) : t("แชทกับร้าน")}>
      <PhIcon name="chat" size={21} />
      {n > 0 && <i aria-hidden="true" />}
    </button>
  );
  const payshop = order.pay_method === "payshop";
  const mm = String(Math.floor(p.left / 60)).padStart(2, "0");
  const ss = String(p.left % 60).padStart(2, "0");
  return (
    <div className="phone ph order-page">
      {unpaid ? (
        <PhBar
          back="/orders"
          title={payshop ? t("จ่ายในเป๋าตัง") : t("จ่ายเงิน")}
          sub={payshop ? shop.name : p.qrLive ? t("QR ใช้ได้อีก {0}", { 0: `${mm}:${ss}` }) : t("QR หมดอายุแล้ว")}
          right={chat}
        />
      ) : (
        <PhBar back="/orders" title={shop.name} sub={`#${order.code} ${METHOD_TH[order.method]}`} right={chat} />
      )}
      {!unpaid ? <Track {...p} /> : payshop ? <PayShop {...p} /> : <Pay {...p} />}
    </div>
  );
}

/* ---------- จ่ายเงิน ---------- */

const Steps = ({ list }: { list: string[] }) => (
  <ol className="ph-group ph-steps">
    {list.map((s, i) => (
      <li key={s} className="ph-row">
        <b aria-hidden="true">{i + 1}</b>
        <span className="txt">{s}</span>
      </li>
    ))}
  </ol>
);

/** บันทึก QR กับคัดลอกยอด */
function QrTools({ url, name, total }: { url: string; name: string; total: number }) {
  const { file, prepare } = useSavableImage(url, name);
  const [busy, setBusy] = useState(false);
  const { copied, mark } = useCopied();
  async function save() {
    setBusy(true);
    try {
      const result = await saveImageFile(file ?? (await prepare()));
      if (result === "downloaded") toast(t("บันทึกรูป QR แล้ว เปิดแอปธนาคารแล้วสแกนจากรูปได้เลย"));
    } catch {
      toast(t("บันทึกรูป QR ไม่สำเร็จ แคปหน้าจอแทนได้"));
    } finally {
      setBusy(false);
    }
  }
  const amount = String(total / 100);
  return (
    <>
      <div className="ph-tools">
        <button type="button" className="ph-btn soft s42" disabled={busy} onClick={save}>
          <PhIcon name="save" size={20} />
          {t("บันทึก QR")}
        </button>
        <button
          type="button"
          className="ph-btn soft s42"
          onClick={() =>
            navigator.clipboard?.writeText(amount).then(
              () => mark("sum"),
              () => {}
            )
          }
        >
          <CopyIcon copied={copied("sum")} size={20} />
          {t("คัดลอกยอด")}
          <span className="sr-only" role="status">
            {copied("sum") ? t("คัดลอกแล้ว") : ""}
          </span>
        </button>
      </div>
      {isIos() && <span className="ph-small">{t("กดแล้วเลือก “บันทึกรูปภาพ” รูปจะอยู่ในอัลบั้ม")}</span>}
    </>
  );
}

function Pay({ data, qrLive, reload, error }: Props) {
  const { order, shop, promptpay_hint } = data;
  const fileRef = useRef<HTMLInputElement>(null);
  const press = usePress();
  const [way, setWay] = useState<PayWay>("qr");
  const [bad, setBad] = useState<string | null>(null);
  const busy = press.state !== "idle";
  async function upload(file: File) {
    setBad(null);
    try {
      await press.run(() => uploadSlip(`/orders/${order.id}/slip`, file));
      await reload();
    } catch (e: any) {
      setBad(e.message);
      customerSound("error");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  }
  // ขอ QR ใหม่แล้วรูปต้องโหลดใหม่ (ร้านอาจเปลี่ยนพร้อมเพย์)
  const qr = `/api/orders/${order.id}/qr.svg?v=${order.qr_expires_at}`;
  if (press.state === "loading" || press.state === "done") return <SlipWait total={order.total} shop={shop.name} />;
  return (
    <>
      <div className="phone-body">
        <ErrorBox message={bad ?? error} />
        <PayTo
          to={data.pay_to}
          qr={qrLive ? qr : null}
          amount={order.total}
          name={shop.promptpay_name}
          hint={promptpay_hint}
          shopName={shop.name}
          code={order.code}
          file={`qr-${order.code}`}
          onWay={setWay}
        >
          <p className="ph-pay late-card">
            <strong className="sum">{baht(order.total)}</strong>
            <b>{t("QR หมดอายุแล้ว")}</b>
            {t("ถ้าโอนไปแล้วแนบสลิปได้เลย ระบบดูจากเวลาโอนบนสลิป")}
          </p>
        </PayTo>
        {!qrLive && data.live?.renew && <NewQr orderId={order.id} onDone={reload} className="ph-btn soft s42" />}
        <Steps
          list={
            way !== "qr"
              ? [
                  t("คัดลอกเลข แล้วเปิดแอปธนาคาร"),
                  t("ใส่ยอด {0} ให้ตรง และเช็กชื่อผู้รับว่าเป็น {1}", {
                    0: baht(order.total),
                    1: (way === "bank" ? data.pay_to?.bank : data.pay_to?.promptpay)?.name ?? shop.promptpay_name,
                  }),
                  t("โอนแล้วกลับมาแนบสลิปที่นี่"),
                ]
              : qrLive
                ? [
                    t("บันทึก QR แล้วเปิดแอปธนาคาร"),
                    shop.promptpay_name ? t("ชื่อในแอปธนาคารต้องเป็น {0} ไม่ตรงอย่าโอน", { 0: shop.promptpay_name }) : t("เช็กชื่อร้านแล้วโอน"),
                    t("กลับมาแนบสลิปตรงนี้"),
                  ]
                : [t("โอนไปแล้ว ไม่ต้องโอนซ้ำ"), t("เปิดสลิปเต็มจากแอปธนาคาร"), t("กลับมาแนบสลิปตรงนี้")]
          }
        />
        <Items data={data} />
        <Link href={`/o/${order.id}/cancel`} className="ph-link bad">
          {t("ยกเลิกออเดอร์")}
        </Link>
      </div>
      <div className="ph-foot">
        <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        <button type="button" className="ph-btn primary" aria-busy={busy} onClick={() => !busy && fileRef.current?.click()}>
          <PressLabel state={press.state} busyText={t("กำลังส่งสลิป…")}>
            <span className="ph-ic-label">
              <PhIcon name="photo" size={21} width={2} />
              {t("แนบสลิป")}
            </span>
          </PressLabel>
        </button>
      </div>
    </>
  );
}

/** ระหว่างส่งและตรวจสลิป (ไม่เกิน 30 วินาที): บอกว่าไม่ต้องโอนซ้ำ · พลาด = กลับไปหน้า QR พร้อมเหตุผล */
function SlipWait({ total, shop }: { total: number; shop: string }) {
  const steps = [t("แนบสลิปแล้ว"), t("กำลังตรวจสลิป"), t("ส่งออเดอร์ให้ร้าน")];
  return (
    <div className="phone-body ph-slipwait" role="status">
      <section className="ph-pay">
        <Pinto height={150} className="stack-up" />
        <h2>{t("กำลังตรวจสลิป")}</h2>
        <span className="ph-sub">{t("ปกติไม่เกิน 30 วินาที")}</span>
        <strong className="sum">{baht(total)}</strong>
        <span className="ph-sub">{shop}</span>
      </section>
      <ol className="ph-group ph-prog" aria-label={t("ความคืบหน้า")}>
        {steps.map((name, i) => (
          <li key={name} className={i < 1 ? "done" : i === 1 ? "now" : ""} aria-current={i === 1 ? "step" : undefined}>
            <span className="dot">
              <PhIcon name="check" size={15} width={3} />
            </span>
            <span className="txt">{name}</span>
          </li>
        ))}
      </ol>
      <p className="ph-small center">{t("ไม่ต้องโอนซ้ำ ผลจะขึ้นเองที่หน้านี้")}</p>
    </div>
  );
}

/** จ่ายตรงกับร้าน: สแกน QR ถุงเงินในแอปเป๋าตัง แล้วกดบอกร้าน */
function PayShop({ data, reload, error, onChat }: Props) {
  const { order, shop } = data;
  const press = usePress();
  const [bad, setBad] = useState<string | null>(null);
  const busy = press.state !== "idle";
  async function paid() {
    if (busy) return;
    setBad(null);
    try {
      await press.run(() => api(`/orders/${order.id}/paid-at-shop`, { method: "POST" }));
      await reload();
    } catch (e: any) {
      setBad(e.message);
      customerSound("error");
    }
  }
  const qr = `/api/orders/${order.id}/payshop-qr`;
  return (
    <>
      <div className="phone-body">
        <ErrorBox message={bad ?? error} />
        <section className="ph-pay">
          <strong className="sum" aria-label={t("ยอดชำระ {0}", { 0: baht(order.total) })}>
            {baht(order.total)}
          </strong>
          <img className="qr" src={qr} alt={t("QR ถุงเงินของร้าน {0}", { 0: shop.name })} width="252" height="252" />
          <strong className="who">{t("QR ถุงเงินของ {0}", { 0: shop.name })}</strong>
          <QrTools url={qr} name={`paotang-${order.code}`} total={order.total} />
        </section>
        <Steps list={[t("บันทึก QR แล้วเปิดแอปเป๋าตัง"), t("ใส่ยอด {0} แล้วจ่าย ใช้สิทธิรัฐได้", { 0: baht(order.total) }), t("กลับมากดปุ่มด้านล่าง ร้านจะเช็กยอดก่อนทำ")]} />
        <Items data={data} />
        <button type="button" className="ph-link" disabled={busy} onClick={onChat}>
          {t("จ่ายไม่ได้ ถามร้าน")}
        </button>
        <Link href={`/o/${order.id}/cancel`} className="ph-link bad">
          {t("ยกเลิกออเดอร์")}
        </Link>
      </div>
      <div className="ph-foot">
        <button type="button" className="ph-btn primary" aria-busy={busy} onClick={paid}>
          <PressLabel state={press.state} busyText={t("กำลังแจ้งร้าน…")}>
            {t("จ่ายในเป๋าตังแล้ว")}
          </PressLabel>
        </button>
      </div>
    </>
  );
}

/* ---------- ติดตาม ---------- */

function Track({ data, reload, error, problem, canReport, onChat }: Props) {
  const { order, shop } = data;
  const refunding = !!data.refund;
  const ended = TERMINAL.includes(order.status);
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState<string | null>(null);
  const [rating, setRating] = useState(false);
  const way = shop.lat != null && shop.lng != null ? `https://www.google.com/maps/dir/?api=1&destination=${shop.lat},${shop.lng}` : null;
  async function received() {
    setBusy(true);
    setBad(null);
    try {
      await api(`/orders/${order.id}/received`, { method: "POST" });
      await reload();
      setRating(true);
    } catch (e: any) {
      setBad(e.message);
    } finally {
      setBusy(false);
    }
  }
  const rest = (
    <>
      {order.status === "completed" && <ReviewRow orderId={order.id} shopName={shop.name} open={rating} onOpen={() => setRating(true)} />}
      {!ended && <PushCard purpose={t("รู้ทันทีเมื่ออาหารเสร็จหรือร้านตอบแชท")} compact />}
      <Items data={data} />
      {order.method === "dinein" && (data.rounds?.length ?? 0) > 0 && <TableRounds data={data} />}
      <DisputeConsent orderId={order.id} />
      {order.status === "completed" && <PageGroups page="received" />}
      {ended && (
        <button type="button" className="ph-btn line s50" onClick={() => reorder(data)}>
          {t("สั่งอีกครั้ง")}
        </button>
      )}
      <div className="ph-group">
        {ended && <PhRow icon="chat" label={t("แชทกับร้าน")} onClick={onChat} />}
        {data.receipt && <PhRow icon="receipt" label={t("ดูใบเสร็จ")} href={`/o/${order.id}/receipt`} />}
        {shop.phone && <PhRow icon="phone" label={t("โทรหาร้าน")} value={shop.phone} href={`tel:${shop.phone}`} />}
        {way && order.status !== "ready" && order.method !== "delivery" && <PhRow icon="way" label={t("นำทางไปร้าน")} href={way} />}
        {problem && problem.status !== "closed" ? (
          <PhRow icon="warn" label={t("แจ้งปัญหา: {0}", { 0: t(problem.category_text) })} sub={problemLine(problem)} href={`/o/${order.id}/problem`} />
        ) : (
          canReport && <PhRow icon="warn" label={t("แจ้งปัญหาออเดอร์นี้")} href={`/o/${order.id}/problem`} />
        )}
      </div>
      {order.status === "slip_review" && order.pay_method !== "payshop" && !refunding && (
        <Link href={`/o/${order.id}/cancel`} className="ph-link bad">
          {order.total === 0 ? t("ยกเลิกออเดอร์") : t("ยกเลิกและขอเงินคืน")}
        </Link>
      )}
      <ErrorBox message={bad ?? error} />
    </>
  );
  if (data.refund)
    return (
      <div className="phone-body">
        <RefundBlock orderId={order.id} shopId={shop.id} refund={data.refund} onChange={reload}>
          {rest}
        </RefundBlock>
      </div>
    );
  return (
    <>
      <PullPinto onRefresh={reload}>
        <div className="phone-body">
          <Hero data={data} />
          <SlipNotices data={data} reload={reload} />
          <DeliveredPhoto order={order} />
          {order.status !== "cancelled" && order.status !== "rejected" && <OrderSteps order={order} />}
          {rest}
        </div>
      </PullPinto>
      {HERE.includes(order.status) && (
        <div className="ph-foot two">
          {order.status === "ready" && order.method === "pickup" && way && (
            <a className="ph-btn line" href={way} target="_blank" rel="noopener noreferrer">
              <PhIcon name="way" size={20} />
              {t("นำทางไปร้าน")}
            </a>
          )}
          <button type="button" className="ph-btn primary" disabled={busy} onClick={received}>
            {busy ? t("กำลังบันทึก…") : t("ได้รับแล้ว")}
          </button>
        </div>
      )}
      {rating && <ReviewSheet orderId={order.id} shopName={shop.name} onClose={() => setRating(false)} />}
    </>
  );
}

/** แผ่นใหญ่บนสุด: ปิ่นโตเติมตามขั้น · พร้อมแล้ว = แผ่นส้มกับรหัสรับ */
function Hero({ data }: { data: OrderData }) {
  const { order, queue } = data;
  const before = usePrevious(order.status);
  const fresh = before !== undefined && before !== order.status;
  if (HERE.includes(order.status))
    return (
      <section className={`ph-hero here${fresh ? " an-up" : ""}`} role="status">
        <Pinto height={133} />
        <h2>{orderTitle(order.status, order.method === "pickup" ? "" : order.method)}</h2>
        {order.method === "pickup" && order.pickup_code ? (
          <>
            <span>{t("บอกรหัสนี้ที่หน้าร้าน")}</span>
            <strong className="code" aria-label={t("รหัสรับ {0}", { 0: order.pickup_code.split("").join(" ") })}>
              {order.pickup_code}
            </strong>
          </>
        ) : (
          <span>{order.status === "served" ? t("ทานให้อร่อยนะ") : t("ได้รับครบแล้วกดปุ่มด้านล่าง")}</span>
        )}
        {queue && <small>{t("คิว {0}", { 0: queueLabel(queue.no) })}</small>}
      </section>
    );
  const off = order.status === "cancelled" || order.status === "rejected";
  const why = order.reject_reason || (order.cancel_reason ? t(order.cancel_reason) : null);
  return (
    <section className={`ph-hero${off ? " off" : ""}`} role="status">
      <Pinto height={off ? 130 : 217} tiers={pintoTiers(order.status)} />
      <h2 key={order.status} className={fresh ? "an-up" : ""}>
        {order.status === "completed"
          ? STATUS_TH.completed
          : order.status === "delivering" && order.arrived_at
            ? t("คนส่งมาถึงแล้ว")
            : orderTitle(order.status, order.method)}
      </h2>
      {heroLines(data).map((l) => (
        <span key={l}>{l}</span>
      ))}
      {order.pickup_code && (order.status === "preparing" || order.status === "slip_review") && <b>{t("รหัสรับ {0}", { 0: order.pickup_code })}</b>}
      {off && why && (
        <p>
          {t("เหตุผล:")} {why}
        </p>
      )}
    </section>
  );
}

/** เวลาและคิวใต้ชื่อสถานะ */
function heroLines({ order, queue: q }: OrderData): string[] {
  const out: string[] = [];
  if (order.status === "slip_review") {
    const m = q?.slip_wait_min ?? 0;
    if (order.total === 0) out.push(t("ออเดอร์ฟรี ไม่ต้องจ่าย"));
    else if (order.pay_method === "payshop") out.push(t("ร้านเช็กยอดในแอปถุงเงิน แล้วกดยืนยัน"));
    else if (order.slip_check?.auto_passed) out.push(m ? t("สลิปผ่านแล้ว {0}ก่อน", { 0: waitText(m) }) : t("สลิปผ่านแล้ว"));
    else out.push(m ? t("ส่งสลิปแล้ว {0}ก่อน", { 0: waitText(m) }) : t("ส่งสลิปแล้ว ร้านกำลังตรวจ"));
  }
  if (order.pickup_at) out.push(t("นัดรับ {0}", { 0: slotText(order.pickup_at) }));
  else if (order.status === "preparing" && q) out.push(aheadText(q));
  else if (order.status === "delivering" && order.arrived_at) out.push(t("ออกมารับได้เลย"));
  else if (order.status === "delivering" && order.ready_at) out.push(t("ออกจากร้าน {0} น.", { 0: timeTH(order.ready_at) }));
  if (order.status === "completed") out.push(t("ขอบคุณที่สั่งกับเรา"));
  if (q && !TERMINAL.includes(order.status)) {
    const parts = [t("คิว {0}", { 0: queueLabel(q.no) })];
    if (q.ahead && order.status !== "preparing") parts.push(aheadText(q));
    if (q.calling != null) parts.push(t("ร้านเรียกถึง {0}", { 0: queueLabel(q.calling) }));
    out.push(parts.join(" · "));
  }
  return out;
}

function SlipNotices({ data, reload }: { data: OrderData; reload: () => unknown }) {
  const { order, queue, shop } = data;
  if (order.status !== "slip_review") return null;
  const slow = (queue?.slip_wait_min ?? 0) >= SLIP_SLOW_MIN;
  const rest = order.slip_check?.rest;
  const short = !rest && order.slip_check?.amount_match === false && order.slip_check.amount_read != null;
  return (
    <>
      {slow && (
        <div className="ph-note warn" role="status">
          <strong>{t("ร้านยังไม่ได้ตรวจสลิป")}</strong>
          {t("เราแจ้งเตือนร้านซ้ำให้แล้ว ทักร้านในแชท หรือยกเลิกเพื่อขอเงินคืนได้")}
        </div>
      )}
      {rest && (
        <PayRest orderId={order.id} rest={rest} promptpayName={shop.promptpay_name} to={data.pay_to} shopName={shop.name} code={order.code} onDone={reload} />
      )}
      {short && (
        <div className="ph-note warn" role="status">
          <strong>{t("ยอดในสลิปไม่ตรงกับยอดออเดอร์")}</strong>
          {t("สลิป {0} · ต้องจ่าย {1} ถ้าโอนไม่ครบ โอนส่วนที่ขาดแล้วส่งรูปสลิปในแชท", { 0: baht(order.slip_check!.amount_read!), 1: baht(order.total) })}
        </div>
      )}
    </>
  );
}

/** ขั้นของออเดอร์พร้อมเวลาเท่าที่ระบบเก็บไว้ (ขั้นกำลังทำไม่มีเวลาแยก) */
function OrderSteps({ order: o }: { order: OrderData["order"] }) {
  const steps: [string, number | null | undefined][] = [
    [o.total === 0 ? t("สั่งแล้ว") : o.pay_method === "payshop" ? t("แจ้งจ่ายแล้ว") : t("จ่ายแล้ว"), o.slip_uploaded_at ?? o.paid_claimed_at],
    [t("ร้านรับออเดอร์"), o.paid_at],
    [t("กำลังทำ"), null],
  ];
  if (o.method === "delivery") steps.push([t("กำลังไปส่ง"), o.ready_at], [t("ส่งถึงแล้ว"), null]);
  else if (o.method === "dinein") steps.push([t("เสิร์ฟแล้ว"), o.ready_at]);
  else steps.push([t("พร้อมรับ"), o.ready_at]);
  const at = { slip_review: 0, preparing: 2, ready: 3, delivering: 3, served: 3, delivered: 4 }[o.status] ?? steps.length;
  return (
    <ol className="ph-group ph-prog" aria-label={t("ความคืบหน้า")}>
      {steps.map(([name, time], i) => (
        <li key={name} className={i < at ? "done" : i === at ? "now" : ""} aria-current={i === at ? "step" : undefined}>
          <span className="dot">
            <PhIcon name="check" size={15} width={3} />
          </span>
          <span className="txt">{name}</span>
          {i <= at && time ? <time>{timeTH(time)}</time> : null}
        </li>
      ))}
    </ol>
  );
}

function Items({ data }: { data: OrderData }) {
  const { order: o, items } = data;
  const off = o.discount + (o.promo_discount ?? 0);
  const extra = data.extras_total ?? 0;
  const line = (k: string, v: ReactNode) => (
    <div className="sub">
      <span>{k}</span>
      <span>{v}</span>
    </div>
  );
  return (
    <section className="ph-items" aria-label={t("รายการอาหาร")}>
      {items.map((i) => (
        <div key={i.id} className="it">
          <b>{i.qty}×</b>
          <span className="txt">
            <span>{i.name}</span>
            {i.options_text && <small>{i.options_text}</small>}
            {noteText(i) && <small className="ask">{noteText(i)}</small>}
          </span>
          <span>{baht(i.price * i.qty)}</span>
        </div>
      ))}
      {!!data.shop_notes?.length && (
        <div className="it">
          <span className="txt">
            <small className="ask">{noteText(data)}</small>
          </span>
        </div>
      )}
      <hr />
      {o.method === "delivery" && line(t("ค่าส่ง"), o.delivery_fee ? baht(o.delivery_fee) : t("ส่งฟรี"))}
      {!!o.promo_discount && line(t("โปร {0}", { 0: o.promo_text ?? "" }), `−${baht(o.promo_discount)}`)}
      {o.discount > 0 &&
        line(
          o.platform_discount ? `${t("ส่วนลดจากแอป")}${o.discount_code ? ` · ${o.discount_code}` : ""}` : t("ส่วนลดโค้ด {0}", { 0: o.discount_code ?? "" }),
          `−${baht(o.discount)}`
        )}
      {extra > 0 && line(t("ขอเพิ่มเมนูในแชท"), `+${baht(extra)}`)}
      <div className="sum">
        <span>{off > 0 ? t("รวม ลดแล้ว {0}", { 0: baht(off) }) : t("รวม")}</span>
        <strong>{baht(o.total + extra)}</strong>
      </div>
      {o.delivery_note && <small>{t("ที่ส่ง {0}", { 0: o.delivery_note })}</small>}
      {o.table_label && <small>{t("โต๊ะ {0}", { 0: o.table_label })}</small>}
      {o.diet_note && (
        <small>
          {t("ข้อมูลการกิน:")} {o.diet_note}
        </small>
      )}
      <small>
        {isToday(o.created_at) ? t("สั่งเมื่อ {0} น.", { 0: timeTH(o.created_at) }) : t("สั่ง {0} {1} น.", { 0: shortDay(o.created_at), 1: timeTH(o.created_at) })}
      </small>
    </section>
  );
}

/* ---------- ให้คะแนน ---------- */

type ReviewState = {
  review: { rating: number; body: string; tags?: ReviewTag[]; reply: string | null; team_reply?: string | null } | null;
  can_review: boolean;
};

function ReviewRow({ orderId, shopName, open, onOpen }: { orderId: string; shopName: string; open: boolean; onOpen: () => void }) {
  const [state, setState] = useState<ReviewState | null>(null);
  const load = useCallback(
    () =>
      api<ReviewState>(`/orders/${orderId}/review`).then(setState, () => {
        // ดูรีวิวไม่ได้ = ไม่แสดงแถวนี้
      }),
    [orderId]
  );
  useEffect(() => {
    if (!open) load();
  }, [open, load]);
  // มาจากปุ่ม "รีวิวร้าน" ในแชทที่ปิดแล้ว
  useEffect(() => {
    if (state?.can_review && location.hash === "#review") {
      history.replaceState(history.state, "", location.pathname);
      onOpen();
    }
  }, [state]);
  if (state?.review)
    return (
      <section id="review" className="ph-card ph-reviewed">
        <span className="ph-sub">{t("คะแนนที่คุณให้")}</span>
        <Stars value={state.review.rating} size={20} />
        <ReviewTags tags={state.review.tags} />
        {state.review.body && <span>{state.review.body}</span>}
        {state.review.reply && (
          <p>
            <b>{t("ร้านตอบ:")}</b> {state.review.reply}
          </p>
        )}
        {state.review.team_reply && (
          <p>
            <b>{t("ทีมงานกินแถวนี้ตอบ:")}</b> {state.review.team_reply}
          </p>
        )}
      </section>
    );
  if (!state?.can_review) return null;
  return (
    <div className="ph-group">
      <PhRow icon="star" label={t("ให้คะแนนร้านนี้")} sub={shopName} onClick={onOpen} />
    </div>
  );
}

export function ReviewSheet({ orderId, shopName, onClose }: { orderId: string; shopName: string; onClose: () => void }) {
  const [rating, setRating] = useState(0);
  const [tags, setTags] = useState<ReviewTag[]>([]);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const press = usePress();
  const send = async (close: () => void) => {
    setError(null);
    try {
      const done = await press.run(async () => {
        await api(`/orders/${orderId}/review`, { method: "POST", json: { rating, body: body.trim(), tags } });
        return true;
      });
      if (done) close();
    } catch (e: any) {
      setError(e.message);
      customerSound("error");
    }
  };
  return (
    <PhSheet label={t("ให้คะแนน")} onClose={onClose}>
      {(close) => (
        <div className="ph-review">
          <h2>{t("อร่อยไหม")}</h2>
          <span className="ph-sub">{shopName}</span>
          <StarPicker value={rating} onChange={setRating} />
          <ReviewTagPicker phone value={tags} onChange={setTags} />
          <textarea
            rows={3}
            maxLength={300}
            aria-label={t("เล่าให้ร้านฟัง")}
            placeholder={t("เล่าเพิ่มได้ ไม่บังคับ")}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
          <span className="ph-small">{t("รีวิวได้ภายใน 7 วัน · ทุกคนเห็นชื่อแบบย่อ · ร้านตอบกลับได้")}</span>
          <ErrorBox message={error} />
          <button type="button" className="ph-btn primary" disabled={!rating} aria-busy={press.state !== "idle"} onClick={() => send(close)}>
            <PressLabel state={press.state} busyText={t("กำลังส่งรีวิว…")}>
              {t("ส่งรีวิว")}
            </PressLabel>
          </button>
          <button type="button" className="ph-link quiet" onClick={close}>
            {t("ไว้ทีหลัง")}
          </button>
        </div>
      )}
    </PhSheet>
  );
}
