import { useEffect, useState } from "react";
import { baht, METHOD_TH } from "@/lib/api.ts";
import { ChatPanel } from "@/components/ChatPanel.tsx";
import { t, translated } from "@/lib/i18n.ts";
import { queueLabel, slotText } from "@shared/queue.ts";
import { ChatIcon, PenIcon } from "@/features/shop/icons.tsx";
import { slipCheckLine, toneColor, type StoredSlipCheck } from "@/lib/slip-check.ts";

export type ShopOrder = {
  id: string;
  code: string;
  method: "pickup" | "delivery" | "dinein";
  status: string;
  total: number;
  discount?: number;
  discount_code?: string | null;
  promo_discount?: number;
  promo_text?: string | null;
  cancel_reason?: string | null;
  pay_method?: "promptpay" | "payshop";
  delivery_note: string | null;
  table_label: string | null;
  phone: string | null;
  distance_m: number | null;
  pickup_code: string | null;
  has_slip: boolean;
  slip_check: (StoredSlipCheck & { minutes_since_order?: number }) | null;
  slip_uploaded_at: number | null;
  qr_expires_at: number;
  created_at: number;
  updated_at: number;
  customer_name: string;
  customer_flagged: boolean;
  paid_at: number | null;
  chat_unread: number;
  queue_no?: number | null;
  pickup_at?: number | null;
  courier_id?: string | null;
  courier_name?: string | null;
  items: { name: string; qty: number; options_text?: string | null; note?: string | null }[];
};

const NEXT_LABEL: Record<string, Record<string, string>> = translated({
  pickup: { preparing: "อาหารพร้อม", ready: "ลูกค้ารับแล้ว" },
  delivery: { preparing: "ออกไปส่ง", delivering: "ส่งถึงแล้ว", delivered: "ปิดออเดอร์" },
  dinein: { preparing: "เสิร์ฟแล้ว", served: "ปิดออเดอร์" },
});

/** พนักงานส่งของร้าน (มอบออเดอร์ส่งให้ได้) */
export type Courier = { id: string; name: string; active_jobs: number };

/** เวลาที่ใช้คำนวณตัวจับเวลาในการ์ด: รอตรวจสลิป = ตั้งแต่ส่งสลิป · กำลังทำ = ตั้งแต่รับออเดอร์ · ขั้นหลัง = ตั้งแต่เปลี่ยนสถานะล่าสุด */
export function orderClockStart(o: ShopOrder) {
  if (o.status === "slip_review") return o.slip_uploaded_at ?? o.created_at;
  if (o.status === "preparing") return o.paid_at ?? o.created_at;
  return o.updated_at ?? o.created_at;
}

/** อัปเดตนาฬิกาทุก 30 วินาที (ตัวจับเวลาในการ์ดออเดอร์) */
export function useNow(ms = 30_000) {
  const [n, setN] = useState(() => Date.now() / 1000);
  useEffect(() => {
    const id = setInterval(() => setN(Date.now() / 1000), ms);
    return () => clearInterval(id);
  }, [ms]);
  return n;
}

export function OrderCard({
  o,
  nowS,
  prepMinutes,
  chatOpen,
  slipOpen,
  onChat,
  onSlip,
  onSeen,
  act,
  couriers = [],
  anim = "",
}: {
  o: ShopOrder;
  nowS: number;
  prepMinutes: number;
  chatOpen: boolean;
  slipOpen: boolean;
  onChat: () => void;
  onSlip: () => void;
  onSeen: () => void;
  act: (id: string, action: string, body?: object) => void;
  couriers?: Courier[];
  /** คลาสอนิเมชันจากหน้าออเดอร์ เช่น waiting flash / entered / an-out-right */
  anim?: string;
}) {
  const mins = Math.max(0, Math.floor((nowS - orderClockStart(o)) / 60));
  const late = o.status === "preparing" && mins > prepMinutes;
  const clock =
    o.status === "slip_review"
      ? mins < 1
        ? t("เพิ่งเข้า")
        : t("{n} นาที", { n: mins })
      : o.status === "preparing"
        ? t("⏱ {n} นาที", { n: mins })
        : o.method === "pickup"
          ? t("รอลูกค้า {n} นาที", { n: mins })
          : t("{n} นาที", { n: mins });
  const where =
    o.method === "delivery" && o.distance_m != null
      ? `${METHOD_TH[o.method]} · ${t("{0} กม.", { 0: (o.distance_m / 1000).toFixed(1) })}`
      : o.method === "dinein" && o.table_label
        ? `${METHOD_TH[o.method]} · ${o.table_label}`
        : o.method === "pickup" && o.pickup_code
          ? `${METHOD_TH[o.method]} · ${t("รหัส {0}", { 0: o.pickup_code })}`
          : METHOD_TH[o.method];

  const chatBtn = (
    <button className="btn oc-chat" onClick={onChat} aria-expanded={chatOpen} aria-label={t("แชทกับลูกค้า")} title={t("แชท")}>
      <ChatIcon size={20} />
      {o.chat_unread > 0 && !chatOpen && <span className="unread">{o.chat_unread}</span>}
    </button>
  );
  const hasActions = o.status === "slip_review" || !!NEXT_LABEL[o.method][o.status];

  return (
    <article
      className={`card stack order-card shop-oc${late ? " late" : ""}${anim ? ` ${anim}` : ""}`}
      style={{ gap: 8 }}
      aria-label={t("ออเดอร์ #{0}", { 0: o.code })}
    >
      <div className="row between">
        <strong>
          {o.queue_no != null && <span className="q-no">{t("คิว {0}", { 0: queueLabel(o.queue_no) })} · </span>}#{o.code}
        </strong>
        <span
          className={`small oc-clock${late ? " late-clock" : o.status === "slip_review" && mins < 1 ? " fresh" : " muted"}`}
          title={late ? t("เกินเวลาทำที่ร้านตั้ง ({0} นาที)", { 0: prepMinutes }) : undefined}
        >
          {clock}
        </span>
      </div>
      <span className="row wrap" style={{ gap: 6 }}>
        <span className="tag">{where}</span>
        {o.pickup_at ? <span className="badge warn">{t("นัด {0}", { 0: slotText(o.pickup_at) })}</span> : null}
      </span>
      <ul className="order-items">
        {o.items.map((i, n) => (
          <li key={n}>
            <b>{i.name}</b>
            {i.options_text ? ` ${i.options_text}` : ""} x{i.qty}
            {i.note ? <span className="item-note">↳ {i.note}</span> : null}
          </li>
        ))}
      </ul>
      {o.status === "cancelled" && o.cancel_reason && (
        <div className="order-note">
          <PenIcon />
          <span>
            <b>{t("ลูกค้ายกเลิก:")}</b> {t(o.cancel_reason)}
          </span>
        </div>
      )}
      {o.delivery_note && (
        <div className="order-note">
          <PenIcon />
          <span>
            <b>{t("หมายเหตุ:")}</b> {o.delivery_note}
          </span>
        </div>
      )}
      {o.method === "delivery" && ["preparing", "delivering"].includes(o.status) && (couriers.length > 0 || o.courier_id) && (
        <label className="row small" style={{ gap: 6 }}>
          <span className="muted">{t("คนส่ง")}</span>
          <select
            className="input"
            style={{ flex: 1, padding: "4px 8px" }}
            value={o.courier_id ?? ""}
            onChange={(e) => act(o.id, "assign", { courier_id: e.target.value || null })}
          >
            <option value="">{t("ร้านส่งเอง")}</option>
            {o.courier_id && !couriers.some((c) => c.id === o.courier_id) && <option value={o.courier_id}>{o.courier_name ?? t("พนักงานส่ง")}</option>}
            {couriers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.active_jobs ? ` · ${t("งานค้าง {0}", { 0: c.active_jobs })}` : ""}
              </option>
            ))}
          </select>
        </label>
      )}
      <span className="oc-who">
        <span>
          {o.customer_name} · {baht(o.total)}
          {o.promo_discount ? ` (${t("โปร {0} −{1}", { 0: o.promo_text ?? "", 1: baht(o.promo_discount) })})` : ""}
          {o.discount ? ` (${t("โค้ด {0} −{1}", { 0: o.discount_code ?? "", 1: baht(o.discount) })})` : ""}
          {o.method === "delivery" && o.phone ? (
            <>
              {" · "}
              <a href={`tel:${o.phone}`}>{o.phone}</a>
            </>
          ) : null}
        </span>
      </span>
      {chatOpen && <ChatPanel orderId={o.id} peerName={o.customer_name} onSeen={onSeen} />}
      {o.customer_flagged && o.status === "slip_review" && (
        <span className="badge warn" style={{ alignSelf: "flex-start" }}>
          {t("ลูกค้าเคยมีปัญหาเรื่องเงิน ตรวจในแอปธนาคารให้แน่ใจ")}
        </span>
      )}
      {o.status === "slip_review" && o.pay_method === "payshop" && (
        <>
          <span className="small" style={{ color: "var(--warn)" }}>
            {t("ลูกค้าแจ้งว่าจ่ายผ่านเป๋าตัง {0} แล้ว เช็กยอดในแอปถุงเงินก่อนกดยืนยัน", { 0: baht(o.total) })}
          </span>
          <div className="row wrap">
            <button className="btn primary spacer" onClick={() => act(o.id, "confirm-payment")}>
              {t("เงินเข้าแล้ว · เริ่มทำ")}
            </button>
            <button
              className="btn danger"
              onClick={() => confirm(t("ยืนยันว่าเช็กแอปถุงเงินแล้วไม่พบเงินเข้า? ระบบจะแจ้งแอดมิน")) && act(o.id, "reject", { not_paid: true })}
            >
              {t("ไม่พบเงินเข้า")}
            </button>
            {chatBtn}
          </div>
        </>
      )}
      {o.status === "slip_review" && o.pay_method !== "payshop" && (
        <>
          <SlipSummary o={o} slipOpen={slipOpen} onSlip={onSlip} />
          {!o.slip_check?.auto_passed && (
            <span className="small muted">
              {t("เช็กในแอปธนาคารว่าเงิน")} {baht(o.total)} {t("เข้าจริงก่อนกดยืนยัน")}
            </span>
          )}
          <div className="row wrap">
            <button className="btn primary spacer" onClick={() => act(o.id, "confirm-payment")}>
              {o.slip_check?.auto_passed ? t("รับออเดอร์ · เริ่มทำ") : t("เงินเข้าแล้ว · เริ่มทำ")}
            </button>
            <button className="btn danger" onClick={() => confirm(t("ยืนยันว่าตรวจแล้วไม่พบเงินเข้า? ระบบจะแจ้งแอดมิน")) && act(o.id, "reject", { not_paid: true })}>
              {t("ไม่พบเงินเข้า")}
            </button>
            <button
              className="btn"
              onClick={() => {
                const reason = prompt(t("เหตุผล เช่น ของหมด (ร้านต้องโอนเงินคืนลูกค้า)"), t("ของหมด"));
                if (reason !== null) act(o.id, "reject", { reason });
              }}
            >
              {t("ทำให้ไม่ได้ · คืนเงิน")}
            </button>
            {chatBtn}
          </div>
        </>
      )}
      {o.status === "preparing" && o.slip_check?.auto_passed && (
        <>
          <SlipSummary o={o} slipOpen={slipOpen} onSlip={onSlip} />
          <div className="row wrap">
            <button
              className="btn danger"
              onClick={() => confirm(t("ยืนยันว่าเช็กแอปธนาคารแล้วไม่พบเงินเข้า? ออเดอร์จะถูกยกเลิกและระบบจะแจ้งแอดมิน")) && act(o.id, "reject", { not_paid: true })}
            >
              {t("เงินไม่เข้า · ยกเลิก")}
            </button>
          </div>
        </>
      )}
      {NEXT_LABEL[o.method][o.status] && (
        <div className="row wrap">
          <button className="btn primary spacer" onClick={() => act(o.id, "advance")}>
            {NEXT_LABEL[o.method][o.status]}
          </button>
          {o.status === "preparing" && (
            <button
              className="btn danger"
              onClick={() => {
                const reason = prompt(t("เหตุผลที่ยกเลิก เช่น ของหมด (ร้านต้องโอนเงินคืน)"), t("ของหมด"));
                if (reason !== null) act(o.id, "reject", { reason });
              }}
            >
              {t("ยกเลิก")}
            </button>
          )}
          {chatBtn}
        </div>
      )}
      {!hasActions && <div className="row">{chatBtn}</div>}
    </article>
  );
}

/** ผลตรวจสลิปในการ์ดออเดอร์: รูปย่อ (แตะดูเต็ม) + ผ่านอัตโนมัติ/รอร้านตรวจ + ธนาคาร วันที่โอน เลขอ้างอิง */
function SlipSummary({ o, slipOpen, onSlip }: { o: ShopOrder; slipOpen: boolean; onSlip: () => void }) {
  const auto = !!o.slip_check?.auto_passed;
  const [line, tone] = slipCheckLine(o.slip_check);
  const src = `/api/orders/${o.id}/slip`;
  return (
    <>
      <div className="row slip-sum">
        {!slipOpen && (
          <button className="slip-thumb" onClick={onSlip} aria-label={t("ดูสลิปเต็ม ออเดอร์ {0}", { 0: o.code })}>
            <img src={src} alt="" loading="lazy" />
          </button>
        )}
        <div className="stack" style={{ gap: 4, minWidth: 0 }}>
          <span className={`badge ${auto ? "ok" : "warn"}`} style={{ alignSelf: "flex-start" }}>
            {auto ? t("สลิปผ่านอัตโนมัติ") : t("รอเช็กยอด")}
          </span>
          <span className="small" style={{ color: toneColor(tone) }}>
            {line.replace(/^[✓!] /, "")}
          </span>
          {auto && <span className="small muted">{t("เช็กยอด {0} ในแอปธนาคารได้ภายหลัง ถ้าไม่เข้ากดยกเลิกได้", { 0: baht(o.total) })}</span>}
        </div>
      </div>
      {slipOpen && <img className="slip-img" src={src} alt={t("สลิปออเดอร์ {0}", { 0: o.code })} />}
    </>
  );
}
