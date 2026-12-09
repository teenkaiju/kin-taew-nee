import { useCallback, useEffect, useRef, useState } from "react";
import { api, baht, METHOD_TH, STATUS_TH, timeTH } from "@/lib/api.ts";
import { Link } from "@/app/router.tsx";
import { BackBar, ErrorBox, Loading } from "@/components/ui.tsx";
import { compressSlip, readSlipQr } from "@/lib/image.ts";
import RefundBlock, { type CustomerRefund } from "@/features/customer/components/RefundBlock.tsx";

type OrderData = {
  order: {
    id: string;
    code: string;
    method: "pickup" | "delivery" | "dinein";
    status: string;
    subtotal: number;
    delivery_fee: number;
    total: number;
    delivery_note: string | null;
    table_label: string | null;
    pickup_code: string | null;
    qr_expires_at: number;
    qr_active: boolean;
    has_slip: boolean;
    reject_reason: string | null;
    created_at: number;
    paid_at: number | null;
  };
  items: { id: string; name: string; price: number; qty: number; options_text?: string | null; note?: string | null }[];
  shop: { id: string; name: string; phone: string; promptpay_name: string };
  promptpay_hint: string;
  refund: CustomerRefund | null;
};

const TERMINAL = ["completed", "cancelled", "rejected"];

const FLOW: Record<string, string[]> = {
  pickup: ["slip_review", "preparing", "ready", "completed"],
  delivery: ["slip_review", "preparing", "delivering", "delivered", "completed"],
  dinein: ["slip_review", "preparing", "served", "completed"],
};
const STEP_LABEL: Record<string, string> = {
  slip_review: "จ่ายเงิน · ร้านตรวจสลิป",
  preparing: "ร้านกำลังทำ",
  ready: "อาหารพร้อม มารับได้เลย",
  delivering: "ร้านกำลังไปส่ง",
  delivered: "ส่งถึงแล้ว",
  served: "เสิร์ฟแล้ว",
  completed: "ได้รับอาหารแล้ว",
};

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
  useEffect(() => {
    if (data && TERMINAL.includes(data.order.status) && (!data.refund || data.refund.status === "done")) return;
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [data?.order.status, data?.refund?.status, load]);
  useEffect(() => {
    const t = setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(t);
  }, []);

  if (error && !data)
    return (
      <div className="phone">
        <BackBar href="/orders" title="ออเดอร์" />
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
      <BackBar href="/orders" title={`ออเดอร์ #${order.code}`} />
      <div className="phone-body">
        <ErrorBox message={error} />
        {paying ? (
          <PayBlock data={data} left={left} qrLive={qrLive} onDone={load} />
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
                    {[i.options_text, i.note && `หมายเหตุ: ${i.note}`].filter(Boolean).join(" · ")}
                  </span>
                )}
              </span>
              <span>{baht(i.price * i.qty)}</span>
            </div>
          ))}
          {order.method === "delivery" && (
            <div className="row between small muted">
              <span>ค่าส่ง</span>
              <span>{baht(order.delivery_fee)}</span>
            </div>
          )}
          <div className="row between" style={{ fontWeight: 600, borderTop: "1px solid var(--line-soft)", paddingTop: 6 }}>
            <span>รวม</span>
            <span>{baht(order.total)}</span>
          </div>
        </div>
        {shop.phone && (
          <div className="row">
            <a className="btn spacer" href={`tel:${shop.phone}`}>
              โทรหาร้าน
            </a>
          </div>
        )}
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
    setBusy("กำลังอ่านสลิป…");
    try {
      const qr = await readSlipQr(file);
      setBusy("กำลังส่งสลิป…");
      const form = new FormData();
      form.append("file", await compressSlip(file));
      if (qr) form.append("qr", qr);
      const res = await fetch(`/api/orders/${order.id}/slip`, { method: "POST", body: form, credentials: "same-origin" });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(body.error ?? "ส่งสลิปไม่สำเร็จ");
      onDone();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function cancel() {
    if (!confirm("ยกเลิกออเดอร์นี้? ถ้าโอนเงินไปแล้ว ให้แนบสลิปแทน")) return;
    try {
      await api(`/orders/${order.id}/cancel`, { method: "POST" });
      onDone();
    } catch (e: any) {
      setError(e.message);
    }
  }

  const mm = String(Math.floor(left / 60)).padStart(2, "0");
  const ss = String(left % 60).padStart(2, "0");

  return (
    <>
      {qrLive ? (
        <div className="timer">
          <span className="small" style={{ color: "#7c2d12" }}>
            QR หมดอายุใน
          </span>
          <span className="t">
            {mm}:{ss}
          </span>
        </div>
      ) : (
        <div className="card" style={{ background: "var(--warn-bg)", border: 0, color: "var(--warn)" }}>
          QR หมดอายุแล้ว ถ้าโอนไปแล้วแนบสลิปได้เลย ระบบดูจากเวลาโอนบนสลิป
        </div>
      )}
      <div className="pay-card">
        <span className="small muted">โอนเข้าพร้อมเพย์ของ {shop.name}</span>
        <span style={{ fontSize: 32, fontWeight: 600 }}>{baht(order.total)}</span>
        {qrLive && (
          <div className="qr-box">
            <img src={`/api/orders/${order.id}/qr.svg`} alt={`QR พร้อมเพย์ ยอด ${baht(order.total)}`} />
          </div>
        )}
        <span className="small muted">
          พร้อมเพย์ {promptpay_hint} · {shop.promptpay_name}
        </span>
        {qrLive && (
          <a className="btn sm" href={`/api/orders/${order.id}/qr.svg`} download={`qr-${order.code}.svg`}>
            บันทึก QR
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
        <span style={{ fontSize: 15, fontWeight: 500 }}>{busy ?? "แนบสลิปการโอน"}</span>
        <span className="small muted">แนบทีหลังได้ ร้านดูจากเวลาโอนบนสลิป</span>
      </button>
      <button className="btn primary block" disabled={!!busy} onClick={() => fileRef.current?.click()}>
        เลือกรูปสลิป
      </button>
      <button className="btn" style={{ border: 0, color: "var(--muted)" }} onClick={cancel} disabled={!!busy}>
        ยกเลิกออเดอร์
      </button>
    </>
  );
}

function StatusBlock({ data, onChange }: { data: OrderData; onChange: () => void }) {
  const { order } = data;
  const [error, setError] = useState<string | null>(null);
  const flow = FLOW[order.method];
  const idx = flow.indexOf(order.status);

  if (order.status === "cancelled" || order.status === "rejected") {
    return (
      <div className="card stack" style={{ background: "var(--bad-bg)", border: 0 }}>
        <strong style={{ color: "var(--bad)", fontSize: 20 }}>{STATUS_TH[order.status]}</strong>
        {order.reject_reason && <span style={{ color: "var(--bad)" }}>เหตุผล: {order.reject_reason}</span>}
        <Link href="/" className="btn">
          กลับหน้าแรก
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

  return (
    <>
      <div className="status-hero">
        <span className="small price">
          {METHOD_TH[order.method]}
          {order.delivery_note ? ` · ${order.delivery_note}` : ""}
        </span>
        <span className="s">{STATUS_TH[order.status]}</span>
        {order.method === "pickup" && order.pickup_code && (
          <span className="price">
            รหัสรับอาหาร <strong style={{ fontSize: 22 }}>{order.pickup_code}</strong>
          </span>
        )}
      </div>
      <div className="steps" aria-label="ความคืบหน้า">
        {flow.map((s, i) => (
          <div key={s} className={`step${i < idx || order.status === "completed" ? " done" : i === idx ? " now" : ""}`}>
            <div className="rail">
              <span className="node" />
              {i < flow.length - 1 && <span className="line" />}
            </div>
            <div className="label">
              {STEP_LABEL[s]}
              {s === "slip_review" && order.paid_at ? <div className="small muted">ร้านยืนยันเงินเข้า {timeTH(order.paid_at)}</div> : null}
            </div>
          </div>
        ))}
      </div>
      <ErrorBox message={error} />
      {["ready", "delivered", "served"].includes(order.status) && (
        <button className="btn primary block" onClick={received}>
          ได้รับอาหารแล้ว
        </button>
      )}
      {order.status === "preparing" && <span className="small muted">ร้านเริ่มทำแล้ว ยกเลิกเองไม่ได้ ติดต่อร้านถ้าต้องการเปลี่ยน</span>}
    </>
  );
}
