import { useCallback, useEffect, useRef, useState } from "react";
import { api, baht, METHOD_TH, STATUS_TH, timeTH } from "@/lib/api.ts";
import { Link } from "@/app/router.tsx";
import { BackBar, ErrorBox, Loading } from "@/components/ui.tsx";
import { compressSlip, readSlipQr } from "@/lib/image.ts";
import RefundBlock, { type CustomerRefund } from "@/features/customer/components/RefundBlock.tsx";
import { ChatPanel } from "@/components/ChatPanel.tsx";
import { DisputeConsent } from "@/components/DisputeConsent.tsx";
import { PushCard } from "@/components/PushCard.tsx";
import { StarPicker, Stars } from "@/components/Stars.tsx";
import { usePolling } from "@/lib/polling.ts";
import { lineKey, readCart, writeCart } from "@/lib/cart.ts";
import { navigate } from "@/app/router.tsx";
import { t, translated } from "@/lib/i18n.ts";
import { queueLabel, slotText } from "@/lib/queue-text.ts";
import { getTable, leaveTable } from "@/lib/table.ts";
import { toast, usePrevious } from "@/lib/motion.tsx";

/** สลิปค้างตรวจนานเท่านี้ (นาที) แสดงทางเลือกให้ลูกค้า */
const SLIP_SLOW_MIN = 15;

type Round = { id: string; code: string; status: string; total: number; created_at: number };

type OrderData = {
  order: {
    id: string;
    code: string;
    method: "pickup" | "delivery" | "dinein";
    status: string;
    subtotal: number;
    delivery_fee: number;
    total: number;
    discount: number;
    discount_code: string | null;
    promo_discount?: number;
    promo_text?: string | null;
    pay_method: "promptpay" | "payshop";
    paid_claimed_at: number | null;
    delivery_note: string | null;
    table_label: string | null;
    pickup_code: string | null;
    qr_expires_at: number;
    qr_active: boolean;
    has_slip: boolean;
    reject_reason: string | null;
    cancel_reason?: string | null;
    table_session?: string | null;
    created_at: number;
    paid_at: number | null;
    pickup_at?: number | null;
  };
  queue: { no: number; ahead: number; wait_min: number; calling: number | null; slip_wait_min?: number | null } | null;
  items: {
    id: string;
    menu_item_id: string;
    name: string;
    price: number;
    qty: number;
    options_text?: string | null;
    note?: string | null;
    choices?: string[];
  }[];
  chat_unread: number;
  shop: { id: string; name: string; phone: string; promptpay_name: string };
  promptpay_hint: string;
  refund: CustomerRefund | null;
  rounds?: Round[];
};

const TERMINAL = ["completed", "cancelled", "rejected"];

const FLOW: Record<string, string[]> = {
  pickup: ["slip_review", "preparing", "ready", "completed"],
  delivery: ["slip_review", "preparing", "delivering", "delivered", "completed"],
  dinein: ["slip_review", "preparing", "served", "completed"],
};
const STEP_LABEL: Record<string, string> = translated({
  slip_review: "จ่ายเงิน · ร้านตรวจสลิป",
  preparing: "ร้านกำลังทำ",
  ready: "อาหารพร้อม มารับได้เลย",
  delivering: "ร้านกำลังไปส่ง",
  delivered: "ส่งถึงแล้ว",
  served: "เสิร์ฟแล้ว",
  completed: "ได้รับอาหารแล้ว",
});

export default function OrderPage({ orderId }: { orderId: string }) {
  const [data, setData] = useState<OrderData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000));

  const load = useCallback(async () => {
    try {
      setData(await api<OrderData>(`/orders/${orderId}`));
    } catch (e: any) {
      setError(e.message);
    }
  }, [orderId]);

  useEffect(() => {
    load();
  }, [load]);
  const live = !(data && TERMINAL.includes(data.order.status) && (!data.refund || data.refund.status === "done"));
  usePolling(load, 6000, live);
  const [chatOpen, setChatOpen] = useState(() => new URLSearchParams(location.search).has("chat"));
  useEffect(() => {
    const t = setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(t);
  }, []);
  // ร้านตอบแชทตอนแชทปิดอยู่: แจ้งเตือนเลื่อนลงจากด้านบน กดเปิดแชทได้
  const unread = data?.chat_unread ?? 0;
  const prevUnread = usePrevious(unread);
  useEffect(() => {
    if (!data || chatOpen || prevUnread == null || unread <= prevUnread) return;
    toast(t("ร้านตอบแชทแล้ว"), { top: true, title: data.shop.name, action: { label: t("เปิดแชท"), run: () => setChatOpen(true) } });
  }, [unread]);

  if (error && !data)
    return (
      <div className="phone">
        <BackBar href="/orders" title={t("ออเดอร์")} />
        <div className="phone-body">
          <ErrorBox message={error} />
        </div>
      </div>
    );
  if (!data) return <Loading />;
  const { order, items, shop } = data;
  const paying = order.status === "pending_payment" || order.status === "awaiting_slip";
  const left = Math.max(0, order.qr_expires_at - nowSec);
  const qrLive = order.status === "pending_payment" && left > 0;

  return (
    <div className="phone">
      <BackBar href="/orders" title={t("ออเดอร์ #{0}", { 0: order.code })} />
      <div className="phone-body">
        <ErrorBox message={error} />
        {paying ? (
          order.pay_method === "payshop" ? (
            <PayShopBlock data={data} onDone={load} onAskShop={() => setChatOpen(true)} />
          ) : (
            <PayBlock data={data} left={left} qrLive={qrLive} onDone={load} />
          )
        ) : data.refund ? (
          <RefundBlock orderId={order.id} refund={data.refund} onChange={load} />
        ) : (
          <StatusBlock data={data} onChange={load} />
        )}
        <div className="card stack" style={{ gap: 6 }}>
          <div className="row between">
            <strong>{shop.name}</strong>
            <span className="small muted">
              {METHOD_TH[order.method]}
              {order.table_label ? ` · ${order.table_label}` : ""}
            </span>
          </div>
          {items.map((i) => (
            <div key={i.id} className="row between small">
              <span>
                {i.name} x{i.qty}
                {(i.options_text || i.note) && (
                  <span className="opt-line" style={{ display: "block" }}>
                    {[i.options_text, i.note && t("หมายเหตุ: {0}", { 0: i.note })].filter(Boolean).join(" · ")}
                  </span>
                )}
              </span>
              <span>{baht(i.price * i.qty)}</span>
            </div>
          ))}
          {order.method === "delivery" && (
            <div className="row between small muted">
              <span>{t("ค่าส่ง")}</span>
              <span>{baht(order.delivery_fee)}</span>
            </div>
          )}
          {!!order.promo_discount && (
            <div className="row between small" style={{ color: "var(--ok)" }}>
              <span>{t("โปร {0}", { 0: order.promo_text ?? "" })}</span>
              <span>−{baht(order.promo_discount)}</span>
            </div>
          )}
          {order.discount > 0 && (
            <div className="row between small" style={{ color: "var(--ok)" }}>
              <span>{t("ส่วนลดโค้ด {0}", { 0: order.discount_code ?? "" })}</span>
              <span>−{baht(order.discount)}</span>
            </div>
          )}
          <div className="row between" style={{ fontWeight: 600, borderTop: "1px solid var(--line-soft)", paddingTop: 6 }}>
            <span>{t("รวม")}</span>
            <span>{baht(order.total)}</span>
          </div>
        </div>
        {order.method === "dinein" && (data.rounds?.length ?? 0) > 0 && <TableRounds data={data} />}
        <DisputeConsent orderId={order.id} />
        {order.status === "completed" && <ReviewBlock orderId={order.id} />}
        {(order.status === "completed" || order.status === "cancelled" || order.status === "rejected") && (
          <button className="btn block" onClick={() => reorder(data)}>
            {t("สั่งซ้ำ")}
          </button>
        )}
        {!paying && !TERMINAL.includes(order.status) && <PushCard purpose={t("รู้ทันทีเมื่ออาหารเสร็จหรือร้านตอบแชท")} compact />}
        <div className="row wrap">
          <button className="btn spacer" onClick={() => setChatOpen((v) => !v)} aria-expanded={chatOpen}>
            {t("แชทกับร้าน")}
            {data.chat_unread > 0 && !chatOpen && <span className="unread">{data.chat_unread}</span>}
          </button>
          {shop.phone && (
            <a className="btn spacer" href={`tel:${shop.phone}`}>
              {t("โทรหาร้าน")}
            </a>
          )}
        </div>
        {chatOpen && <ChatPanel orderId={order.id} peerName={shop.name} />}
      </div>
    </div>
  );
}

function PayBlock({ data, left, qrLive, onDone }: { data: OrderData; left: number; qrLive: boolean; onDone: () => void }) {
  const { order, shop, promptpay_hint } = data;
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    setError(null);
    setBusy(t("กำลังอ่านสลิป…"));
    try {
      const qr = await readSlipQr(file);
      setBusy(t("กำลังส่งสลิป…"));
      const form = new FormData();
      form.append("file", await compressSlip(file));
      if (qr) form.append("qr", qr);
      const res = await fetch(`/api/orders/${order.id}/slip`, { method: "POST", body: form, credentials: "same-origin" });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(body.error ?? t("ส่งสลิปไม่สำเร็จ"));
      onDone();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  const mm = String(Math.floor(left / 60)).padStart(2, "0");
  const ss = String(left % 60).padStart(2, "0");

  return (
    <>
      {qrLive ? (
        <div className="timer">
          <span className="small" style={{ color: "#7c2d12" }}>
            {t("QR หมดอายุใน")}
          </span>
          <span className="t">
            {mm}:{ss}
          </span>
        </div>
      ) : (
        <div className="card" style={{ background: "var(--warn-bg)", border: 0, color: "var(--warn)" }}>
          {t("QR หมดอายุแล้ว ถ้าโอนไปแล้วแนบสลิปได้เลย ระบบดูจากเวลาโอนบนสลิป")}
        </div>
      )}
      <div className="pay-card">
        <span className="small muted">
          {t("โอนเข้าพร้อมเพย์ของ")} {shop.name}
        </span>
        <span style={{ fontSize: 32, fontWeight: 600 }}>{baht(order.total)}</span>
        {qrLive && (
          <div className="qr-box">
            <img src={`/api/orders/${order.id}/qr.svg`} alt={t("QR พร้อมเพย์ ยอด {0}", { 0: baht(order.total) })} />
          </div>
        )}
        <span className="small muted">
          {t("พร้อมเพย์")} {promptpay_hint} · {shop.promptpay_name}
        </span>
        {qrLive && (
          <a className="btn sm" href={`/api/orders/${order.id}/qr.svg`} download={`qr-${order.code}.svg`}>
            {t("บันทึก QR")}
          </a>
        )}
      </div>
      <ErrorBox message={error} />
      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
      <button className="drop" disabled={!!busy} onClick={() => fileRef.current?.click()}>
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--brand-dark)" strokeWidth="1.8" aria-hidden="true">
          <path d="M12 16V4M6 10l6-6 6 6" />
          <path d="M4 16v4h16v-4" />
        </svg>
        <span style={{ fontSize: 15, fontWeight: 500 }}>{busy ?? t("แนบสลิปการโอน")}</span>
        {busy === t("กำลังส่งสลิป…") && <span className="upload-bar" style={{ alignSelf: "stretch" }} aria-hidden="true" />}
        <span className="small muted">{t("แนบทีหลังได้ ร้านดูจากเวลาโอนบนสลิป")}</span>
      </button>
      <button className="btn primary block" disabled={!!busy} onClick={() => fileRef.current?.click()}>
        {t("เลือกรูปสลิป")}
      </button>
      <Link href={`/o/${order.id}/cancel`} className="btn" style={{ border: 0, color: "var(--muted)" }}>
        {t("ยกเลิกออเดอร์")}
      </Link>
    </>
  );
}

/** จ่ายตรงกับร้าน: สแกน QR ถุงเงินของร้านในแอปเป๋าตัง (ใช้สิทธิ 60/40 ได้) แล้วกดบอกร้าน ร้านเช็กยอดในแอปถุงเงินแล้วยืนยัน */
function PayShopBlock({ data, onDone, onAskShop }: { data: OrderData; onDone: () => void; onAskShop: () => void }) {
  const { order, shop } = data;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const qrUrl = `/api/orders/${order.id}/payshop-qr`;

  async function paid() {
    setBusy(true);
    setError(null);
    try {
      await api(`/orders/${order.id}/paid-at-shop`, { method: "POST" });
      onDone();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="pay-card">
        <span className="small muted">{t("จ่ายผ่านเป๋าตังให้ {0}", { 0: shop.name })}</span>
        <span style={{ fontSize: 32, fontWeight: 600 }}>{baht(order.total)}</span>
        <div className="qr-box">
          <img src={qrUrl} alt={t("QR ถุงเงินของร้าน {0}", { 0: shop.name })} />
        </div>
        <a className="btn sm" href={qrUrl} download={`paotang-${order.code}`}>
          {t("บันทึก QR")}
        </a>
      </div>
      <ol className="stack small" style={{ gap: 6, margin: 0, paddingLeft: 20 }}>
        <li>{t("เปิดแอปเป๋าตัง แล้วสแกน QR ถุงเงินของร้าน")}</li>
        <li>{t("ใส่ยอด {0} ให้ตรง", { 0: baht(order.total) })}</li>
        <li>{t("เลือกใช้สิทธิ เช่น 60/40 แล้วยืนยันจ่าย")}</li>
      </ol>
      <div className="notice">{t("ร้านเช็กยอดในแอปถุงเงินแล้วกดยืนยันรับเงิน ร้านจะเริ่มทำหลังยืนยัน")}</div>
      <ErrorBox message={error} />
      <button className="btn primary block" disabled={busy} onClick={paid}>
        {busy ? t("กำลังแจ้งร้าน…") : t("จ่ายในเป๋าตังแล้ว")}
      </button>
      <button className="btn block" disabled={busy} onClick={onAskShop}>
        {t("จ่ายไม่ได้ ถามร้าน")}
      </button>
      <Link href={`/o/${order.id}/cancel`} className="btn" style={{ border: 0, color: "var(--muted)" }}>
        {t("ยกเลิกออเดอร์")}
      </Link>
    </>
  );
}

function StatusBlock({ data, onChange }: { data: OrderData; onChange: () => void }) {
  const { order } = data;
  const [error, setError] = useState<string | null>(null);
  const flow = FLOW[order.method];
  const idx = flow.indexOf(order.status);
  // จำสถานะก่อนหน้า (นับตั้งแต่เปิดหน้า) เพื่อเล่นอนิเมชันเฉพาะตอนสถานะเปลี่ยนจริง
  const seen = useRef<{ status: string; prev: string | null }>({ status: order.status, prev: null });
  if (seen.current.status !== order.status) seen.current = { status: order.status, prev: seen.current.status };
  const prev = seen.current.prev;
  const from = prev == null ? null : Math.max(0, flow.indexOf(prev));
  const doneTo = order.status === "completed" ? flow.length : idx;
  const fresh = (i: number) => from != null && i >= from && i < doneTo;
  const paidNow = prev === "slip_review" && order.status === "preparing";

  if (order.status === "cancelled" || order.status === "rejected") {
    return (
      <div className={`card stack${prev ? " an-shake" : ""}`} style={{ background: "var(--bad-bg)", border: 0 }}>
        <strong style={{ color: "var(--bad)", fontSize: 20 }}>{STATUS_TH[order.status]}</strong>
        {(order.reject_reason || order.cancel_reason) && (
          <span style={{ color: "var(--bad)" }}>
            {t("เหตุผล:")} {order.reject_reason || t(order.cancel_reason!)}
          </span>
        )}
        <Link href="/" className="btn">
          {t("กลับหน้าแรก")}
        </Link>
      </div>
    );
  }

  async function received() {
    try {
      await api(`/orders/${order.id}/received`, { method: "POST" });
      onChange();
    } catch (e: any) {
      setError(e.message);
    }
  }

  const q = data.queue;
  // รอร้านตรวจสลิป: บอกว่ารอมานานเท่าไหร่ แทนเวลารอที่อาจไม่จริง
  const slipWaiting = order.status === "slip_review" && q?.slip_wait_min != null;
  return (
    <>
      {q && (
        <div className={`queue-hero${slipWaiting ? " slip" : ""}`} role="status">
          <span className="small">{t("เลขคิวของคุณ")}</span>
          <span className="no">{queueLabel(q.no)}</span>
          {order.status === "ready" || order.status === "served" ? (
            <span style={{ fontWeight: 500 }}>{t("ถึงคิวคุณแล้ว")}</span>
          ) : slipWaiting ? (
            <span style={{ fontWeight: 500 }}>{t("รอร้านตรวจสลิป · ส่งมาแล้ว {0} นาที", { 0: q.slip_wait_min ?? 0 })}</span>
          ) : (
            <span style={{ fontWeight: 500 }}>
              {q.ahead ? t("ก่อนหน้าคุณอีก {0} คิว · ประมาณ {1} นาที", { 0: q.ahead, 1: q.wait_min }) : t("คิวถัดไปคือคุณ · ประมาณ {0} นาที", { 0: q.wait_min })}
            </span>
          )}
          {q.calling != null && <span className="calling">{t("ร้านเรียกคิวล่าสุด {0}", { 0: queueLabel(q.calling) })}</span>}
        </div>
      )}
      {slipWaiting && (q?.slip_wait_min ?? 0) >= SLIP_SLOW_MIN && (
        <div className="slip-slow" role="status">
          <strong>{t("ร้านยังไม่ได้ตรวจสลิป")}</strong>
          <span className="small">{t("เราแจ้งเตือนร้านซ้ำให้แล้ว · ทักร้านในแชทด้านล่าง หรือยกเลิกเพื่อขอเงินคืนได้")}</span>
          <Link href={`/o/${order.id}/cancel`} className="btn sm" style={{ alignSelf: "flex-start" }}>
            {t("ยกเลิกและขอเงินคืน")}
          </Link>
        </div>
      )}
      {paidNow && (
        <div className="paid-ok" role="status">
          <span className="circle">
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
          </span>
          <span className="stack" style={{ gap: 0 }}>
            <strong>{t("ร้านยืนยันการจ่ายแล้ว")}</strong>
            <span className="small">{t("ร้านเริ่มทำอาหารให้คุณ")}</span>
          </span>
        </div>
      )}
      <div className="status-hero">
        <span className="small price">
          {METHOD_TH[order.method]}
          {order.delivery_note ? ` · ${order.delivery_note}` : ""}
        </span>
        <span key={order.status} className={`s${prev ? " an-up" : ""}`}>
          {STATUS_TH[order.status]}
          {order.status === "slip_review" && (
            <>
              {" "}
              <span className="an-dots" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
            </>
          )}
        </span>
        {order.pickup_at ? <span className="small">{t("นัดรับ {0}", { 0: slotText(order.pickup_at) })}</span> : null}
        {order.method === "pickup" && order.pickup_code && (
          <span className="price">
            {t("รหัสรับอาหาร")} <strong style={{ fontSize: 22 }}>{order.pickup_code}</strong>
          </span>
        )}
      </div>
      <div className="steps" aria-label={t("ความคืบหน้า")}>
        {flow.map((s, i) => (
          <div key={s} className={`step${i < idx || order.status === "completed" ? " done" : i === idx ? " now" : ""}`}>
            <div className="rail">
              <span className={`node${fresh(i) ? " an-pop" : ""}`} />
              {i < flow.length - 1 && <span className={`line${fresh(i) ? " an-grow" : ""}`} />}
            </div>
            <div className="label">
              {s === "slip_review" && order.pay_method === "payshop" ? t("จ่ายผ่านเป๋าตัง · ร้านยืนยันรับเงิน") : STEP_LABEL[s]}
              {s === "slip_review" && order.paid_at ? (
                <div className="small muted">
                  {t("ร้านยืนยันเงินเข้า")} {timeTH(order.paid_at)}
                </div>
              ) : null}
            </div>
          </div>
        ))}
      </div>
      <ErrorBox message={error} />
      {["ready", "delivered", "served"].includes(order.status) && (
        <button className={`btn primary block${prev ? " an-bump" : ""}`} onClick={received}>
          {t("ได้รับอาหารแล้ว")}
        </button>
      )}
      {order.status === "slip_review" && order.pay_method !== "payshop" && (
        <Link href={`/o/${order.id}/cancel`} className="btn" style={{ border: 0, color: "var(--muted)" }}>
          {t("ยกเลิกและขอเงินคืน")}
        </Link>
      )}
      {order.status === "preparing" && <span className="small muted">{t("ร้านเริ่มทำแล้ว ยกเลิกเองไม่ได้ ติดต่อร้านถ้าต้องการเปลี่ยน")}</span>}
    </>
  );
}

/** สั่งซ้ำ: ใส่เมนูเดิมลงตะกร้า (เมนูที่หมด/ถูกลบ ร้านจะแจ้งตอนคิดราคา) แล้วไปหน้ายืนยัน */
function reorder(data: OrderData) {
  const cart = readCart(data.shop.id);
  for (const i of data.items) {
    const k = lineKey(i.menu_item_id, i.choices ?? [], i.note ?? "");
    cart[k] = (cart[k] ?? 0) + i.qty;
  }
  writeCart(data.shop.id, cart);
  navigate(`/s/${data.shop.id}/checkout`);
}

function ReviewBlock({ orderId }: { orderId: string }) {
  const [state, setState] = useState<{ review: { rating: number; body: string; reply: string | null } | null; can_review: boolean } | null>(null);
  const [rating, setRating] = useState(0);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(
    () =>
      api(`/orders/${orderId}/review`)
        .then(setState)
        .catch(() => {}),
    [orderId]
  );
  useEffect(() => {
    load();
  }, [load]);
  if (!state || (!state.review && !state.can_review)) return null;
  if (state.review)
    return (
      <div className="card stack" style={{ gap: 4 }}>
        <span className="small muted">{t("รีวิวของคุณ")}</span>
        <Stars value={state.review.rating} size={18} />
        {state.review.body && <span>{state.review.body}</span>}
        {state.review.reply && (
          <span className="small" style={{ background: "var(--bg-soft)", padding: "6px 10px", borderRadius: 8 }}>
            <b>{t("ร้านตอบ:")}</b> {state.review.reply}
          </span>
        )}
      </div>
    );
  async function send() {
    setBusy(true);
    setError(null);
    try {
      await api(`/orders/${orderId}/review`, { method: "POST", json: { rating, body } });
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="card stack">
      <strong>{t("อาหารเป็นยังไงบ้าง?")}</strong>
      <StarPicker value={rating} onChange={setRating} />
      <textarea className="input" rows={2} maxLength={300} placeholder={t("เล่าให้ร้านฟังสั้น ๆ (ไม่บังคับ)")} value={body} onChange={(e) => setBody(e.target.value)} />
      <ErrorBox message={error} />
      <button className="btn primary" disabled={!rating || busy} onClick={send}>
        {t("ส่งรีวิว")}
      </button>
    </div>
  );
}

/** กินที่ร้านเป็นรอบ: ทุกรอบของโต๊ะนี้ แต่ละรอบจ่ายแยก + ยอดรวมทั้งโต๊ะ · สั่งเพิ่ม / ออกจากโต๊ะ */
function TableRounds({ data }: { data: OrderData }) {
  const { order, shop } = data;
  const rounds = data.rounds ?? [];
  const seated = getTable(shop.id)?.sid === order.table_session;
  const live = rounds.filter((r) => r.status !== "cancelled" && r.status !== "rejected");
  const total = live.reduce((a, r) => a + r.total, 0);
  const idx = rounds.findIndex((r) => r.id === order.id);
  return (
    <div className="card stack" style={{ gap: 8 }}>
      <div className="row between">
        <strong>{order.table_label ? t("โต๊ะ {0}", { 0: order.table_label }) : t("โต๊ะของคุณ")}</strong>
        <span className="small muted">{t("รอบที่ {0} จาก {1}", { 0: idx + 1, 1: rounds.length })}</span>
      </div>
      {rounds.map((r, i) => (
        <div key={r.id} className="row between small">
          {r.id === order.id ? (
            <strong>{t("รอบ {0} · #{1}", { 0: i + 1, 1: r.code })}</strong>
          ) : (
            <Link href={`/o/${r.id}`}>{t("รอบ {0} · #{1}", { 0: i + 1, 1: r.code })}</Link>
          )}
          <span className={r.status === "cancelled" || r.status === "rejected" ? "muted" : undefined}>
            {STATUS_TH[r.status as keyof typeof STATUS_TH] ?? r.status} · {baht(r.total)}
          </span>
        </div>
      ))}
      <div className="row between" style={{ fontWeight: 600, borderTop: "1px solid var(--line-soft)", paddingTop: 6 }}>
        <span>{t("รวมทั้งโต๊ะ")}</span>
        <span>{baht(total)}</span>
      </div>
      <span className="small muted">{t("แต่ละรอบจ่ายแยกกัน")}</span>
      {seated && (
        <div className="row" style={{ gap: 8 }}>
          <Link href={`/s/${shop.id}`} className="btn primary spacer">
            {t("สั่งเพิ่ม")}
          </Link>
          <button
            className="btn spacer"
            onClick={() => {
              leaveTable(shop.id);
              navigate("/");
            }}
          >
            {t("ออกจากโต๊ะ")}
          </button>
        </div>
      )}
    </div>
  );
}
