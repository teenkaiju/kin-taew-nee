import { useEffect, useState } from "react";
import { baht, METHOD_TH, timeTH } from "@/lib/api.ts";
import { ChatPanel } from "@/components/ChatPanel.tsx";
import { t, translated } from "@/lib/i18n.ts";
import { queueLabel, slotText } from "@shared/queue.ts";
import { ChatIcon, Glyph } from "@/features/shop/icons.tsx";
import { shopAsk } from "./ShopAsk.tsx";
import { slipAmountLine, slipCheckLine, toneColor, type StoredSlipCheck } from "@/lib/slip-check.ts";

export type ShopOrder = {
  id: string;
  code: string;
  method: "pickup" | "delivery" | "dinein";
  status: string;
  total: number;
  discount?: number;
  discount_code?: string | null;
  promo_discount?: number;
  /** ส่วนลดจากโค้ดของแอป (ชวนเพื่อน/โค้ดแอดมิน) ที่แอปโอนคืนให้ร้าน */
  platform_discount?: number;
  /** ข้อมูลการกินที่ลูกค้าเลือกส่งมากับออเดอร์นี้ */
  diet_note?: string | null;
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
  /** ข้อความล่าสุดในแชท (ไม่มี = ยังไม่คุย) */
  chat_last?: { body: string; mine: boolean; at: number } | null;
  queue_no?: number | null;
  pickup_at?: number | null;
  courier_id?: string | null;
  courier_name?: string | null;
  /** price = ราคาต่อหน่วยรวมตัวเลือกแล้ว (สตางค์) · พนักงานไม่ได้ช่องนี้ */
  items: { menu_item_id?: string; name: string; qty: number; price?: number; options_text?: string | null; note?: string | null }[];
};

export const NEXT_LABEL: Record<string, Record<string, string>> = translated({
  pickup: { preparing: "ทำเสร็จ · เรียกลูกค้า", ready: "ลูกค้ารับแล้ว" },
  delivery: { preparing: "ทำเสร็จ · ออกไปส่ง", delivering: "ส่งถึงแล้ว", delivered: "ปิดออเดอร์" },
  dinein: { preparing: "ทำเสร็จ · เสิร์ฟแล้ว", served: "ปิดออเดอร์" },
});

/** สลิปค้างตรวจนานเท่านี้ (วินาที) นับว่าลูกค้ารอนาน (แถบเตือน + แถบซ้ายการ์ดสีส้มอิฐ) */
export const STALE_SLIP_SEC = 5 * 60;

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
  busy = false,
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
  /** กำลังบันทึกที่เพิ่งกด: ปุ่มจางทันที กดซ้ำไม่ได้ */
  busy?: boolean;
  couriers?: Courier[];
  /** คลาสอนิเมชันจากหน้าออเดอร์ เช่น waiting flash / entered / an-out-right */
  anim?: string;
}) {
  const mins = Math.max(0, Math.floor((nowS - orderClockStart(o)) / 60));
  const late = o.status === "preparing" && mins > prepMinutes;
  const slipLate = o.status === "slip_review" && mins * 60 >= STALE_SLIP_SEC;
  const clock =
    o.status === "slip_review"
      ? mins < 1
        ? t("เพิ่งเข้า")
        : t("รอ {n} นาที", { n: mins })
      : o.status === "preparing"
        ? t("ทำมา {n} นาที", { n: mins })
        : o.method === "pickup"
          ? t("รอรับ {n} นาที", { n: mins })
          : o.method === "delivery"
            ? t("ส่งมา {n} นาที", { n: mins })
            : t("{n} นาที", { n: mins });
  const where =
    o.method === "delivery" && o.distance_m != null
      ? `${METHOD_TH[o.method]} · ${t("{0} กม.", { 0: (o.distance_m / 1000).toFixed(1) })}`
      : o.method === "dinein" && o.table_label
        ? `${METHOD_TH[o.method]} · ${o.table_label}`
        : o.method === "pickup" && o.pickup_code
          ? `${METHOD_TH[o.method]} · ${t("รหัส {0}", { 0: o.pickup_code })}`
          : METHOD_TH[o.method];
  const payshop = o.pay_method === "payshop";
  const auto = !!o.slip_check?.auto_passed;
  const pay = payshop
    ? [t("จ่ายที่ร้าน · เป๋าตัง"), "gray"]
    : auto
      ? [t("สลิปผ่านอัตโนมัติ"), "ok"]
      : o.slip_check?.amount_match === false && o.status === "slip_review"
        ? [t("ยอดไม่ตรง"), "bad"]
        : o.status === "slip_review"
          ? [t("รอเช็กยอด"), "warn"]
          : o.paid_at
            ? [t("ร้านยืนยันเงินเข้าแล้ว"), "gray"]
            : null;

  /** ไม่พบเงินเข้า: ไม่ต้องคืนเงิน ระบบแจ้งแอดมิน */
  const askNotPaid = async () => {
    const r = await shopAsk({
      title: t("ยกเลิก #{0} เพราะเงินไม่เข้า?", { 0: o.code }),
      body: payshop
        ? t("ยืนยันว่าเช็กแอปถุงเงินแล้วไม่พบเงินเข้า {0} ลูกค้าจะได้ข้อความในแชท และระบบจะแจ้งแอดมิน ไม่ต้องคืนเงินเพราะเงินไม่ได้เข้าร้าน", {
            0: baht(o.total),
          })
        : t("ยืนยันว่าเช็กแอปธนาคารแล้วไม่พบเงินเข้า {0} ลูกค้าจะได้ข้อความในแชท และระบบจะแจ้งแอดมิน ไม่ต้องคืนเงินเพราะเงินไม่ได้เข้าร้าน", {
            0: baht(o.total),
          }),
      reason: { label: t("ข้อความถึงลูกค้า (ไม่ใส่ก็ได้)"), placeholder: t("เช่น ยอดในสลิปไม่ตรง ช่วยส่งสลิปใหม่ในแชท") },
      ok: t("ยกเลิกออเดอร์"),
      cancel: payshop ? t("กลับไปเช็กอีกครั้ง") : t("กลับไปดูสลิป"),
      danger: true,
    });
    if (r) act(o.id, "reject", r.reason ? { not_paid: true, reason: r.reason } : { not_paid: true });
  };
  /** ลูกค้าจ่ายแล้วแต่ร้านทำให้ไม่ได้ → เปิดเรื่องคืนเงิน */
  const askRefund = async () => {
    const r = await shopAsk({
      title: t("ทำ #{0} ให้ไม่ได้ ต้องคืนเงินลูกค้า?", { 0: o.code }),
      body: t('ลูกค้าจ่ายแล้ว ออเดอร์จะย้ายไป "ต้องโอนเงินคืน" ร้านต้องโอนคืน {0} ให้ลูกค้า ภายใน 24 ชม. หลังลูกค้าส่งบัญชีรับเงินคืน', { 0: baht(o.total) }),
      reason: {
        label: t("เหตุผล (ลูกค้าเห็น)"),
        value: t("ของหมด"),
        required: true,
        presets: [t("ของหมด"), t("ร้านต้องปิดฉุกเฉิน"), t("ลูกค้าขอยกเลิก (ตกลงในแชท)"), t("ทำไม่ทัน")],
      },
      // ของหมด: ติ๊กเมนูที่หมด → ปิดขายให้เลย ลูกค้าคนต่อไปจะไม่สั่งซ้ำ
      picks: {
        label: t("เมนูที่หมด (ปิดขายให้เลย)"),
        showWhen: t("ของหมด"),
        items: [...new Map(o.items.filter((i) => i.menu_item_id).map((i) => [i.menu_item_id!, { id: i.menu_item_id!, label: i.name }])).values()],
      },
      ok: t("ยกเลิกและคืนเงิน"),
      cancel: t("ทำต่อ"),
      danger: true,
    });
    if (r) act(o.id, "reject", r.picked.length ? { reason: r.reason, sold_out: r.picked } : { reason: r.reason });
  };

  const chatBtn = (
    <button className="sv2-btn oc-chat" onClick={onChat} aria-expanded={chatOpen} aria-label={t("แชทกับลูกค้า")} title={t("แชท")}>
      <ChatIcon size={20} />
      {o.chat_unread > 0 && !chatOpen && <span className="unread">{o.chat_unread}</span>}
    </button>
  );
  const next = NEXT_LABEL[o.method][o.status];
  const methodTone = o.method === "delivery" ? "hot" : "gray";

  return (
    <article
      aria-busy={busy}
      className={`sv2-oc order-card shop-oc${late || slipLate ? " over" : o.status === "slip_review" ? " new" : ""}${anim ? ` ${anim}` : ""}`}
      aria-label={t("ออเดอร์ #{0}", { 0: o.code })}
    >
      <div className="sv2-oc-top">
        <div className="sv2-oc-id">
          <span className="row wrap" style={{ gap: 8 }}>
            <strong>#{o.code}</strong>
            {o.queue_no != null && <span className="sv2-pill dark">{t("คิว {0}", { 0: queueLabel(o.queue_no) })}</span>}
          </span>
          <span className="sub">
            {o.customer_name} · {timeTH(o.created_at)}
          </span>
        </div>
        <span className={`sv2-oc-clock${late || slipLate ? " over" : ""}`} title={late ? t("เกินเวลาทำที่ร้านตั้ง ({0} นาที)", { 0: prepMinutes }) : undefined}>
          {clock}
        </span>
      </div>
      <span className="row wrap" style={{ gap: 6 }}>
        <span className={`sv2-pill ${methodTone}`}>{where}</span>
        {o.pickup_at ? <span className="sv2-pill warn">{t("นัด {0}", { 0: slotText(o.pickup_at) })}</span> : null}
      </span>
      {o.customer_flagged && o.status === "slip_review" && (
        <div className="sv2-oc-warn">
          <Glyph name="warn" size={18} />
          <span>{t("ลูกค้าเคยมีปัญหาเรื่องเงิน ตรวจในแอปธนาคารให้แน่ใจ")}</span>
        </div>
      )}
      <ul className="sv2-oc-items">
        {o.items.map((i, n) => (
          <li key={n}>
            <span className="q">{i.qty}×</span>
            <span className="txt">
              <b>{i.name}</b>
              {i.options_text ? <span className="opt">{i.options_text}</span> : null}
              {i.note ? <span className="item-note">↳ {i.note}</span> : null}
            </span>
            {/* ตอนตรวจสลิป: ราคาแต่ละเมนู ไว้เทียบเมื่อยอดไม่ตรง */}
            {o.status === "slip_review" && i.price != null && <span className="amt">{baht(i.price * i.qty)}</span>}
          </li>
        ))}
      </ul>
      {o.status === "cancelled" && o.cancel_reason && (
        <p className="sv2-oc-note">
          {t("ลูกค้ายกเลิก:")} {t(o.cancel_reason)}
        </p>
      )}
      {o.diet_note && (
        <p className="sv2-oc-note">
          {t("ข้อมูลการกิน:")} {o.diet_note}
        </p>
      )}
      {o.delivery_note && (
        <p className="sv2-oc-note">
          {t("โน้ตจากลูกค้า:")} {o.delivery_note}
        </p>
      )}
      {o.method === "delivery" && ["preparing", "delivering"].includes(o.status) && (couriers.length > 0 || o.courier_id) && (
        <label className="sv2-oc-courier">
          <Glyph name="bike" size={18} />
          <span className="muted">{t("คนส่ง")}</span>
          <select className="input" value={o.courier_id ?? ""} onChange={(e) => act(o.id, "assign", { courier_id: e.target.value || null })}>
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
      {o.method === "delivery" && o.phone ? (
        <a className="sv2-oc-phone" href={`tel:${o.phone}`}>
          {o.phone}
        </a>
      ) : null}
      <div className="sv2-oc-pay">
        {pay ? <span className={`sv2-pill ${pay[1]}`}>{pay[0]}</span> : <span />}
        <span className="sv2-oc-total">{baht(o.total)}</span>
      </div>
      {!!(o.promo_discount || o.discount) && (
        <span className="sv2-oc-disc">
          {o.promo_discount ? t("โปร {0} −{1}", { 0: o.promo_text ?? "", 1: baht(o.promo_discount) }) : ""}
          {o.promo_discount && o.discount ? " · " : ""}
          {o.discount ? t("โค้ด {0} −{1}", { 0: o.discount_code ?? "", 1: baht(o.discount) }) : ""}
          {o.platform_discount ? ` · ${t("แอปออกส่วนลด โอนคืนร้านรอบ 11:00")}` : ""}
        </span>
      )}
      {chatOpen && <ChatPanel orderId={o.id} peerName={o.customer_name} onSeen={onSeen} />}
      {o.status === "slip_review" && payshop && (
        <>
          <span className="sv2-oc-hint">{t("ลูกค้าแจ้งว่าจ่ายผ่านเป๋าตัง {0} แล้ว เช็กยอดในแอปถุงเงินก่อนกดยืนยัน", { 0: baht(o.total) })}</span>
          <div className="sv2-oc-actions">
            <button className="sv2-btn primary" disabled={busy} onClick={() => act(o.id, "confirm-payment")}>
              {t("เงินเข้าแล้ว · เริ่มทำ")}
            </button>
            <div className="sv2-oc-row">
              <button className="sv2-btn danger" disabled={busy} onClick={askNotPaid}>
                {t("ไม่พบเงินเข้า · ยกเลิก")}
              </button>
              {chatBtn}
            </div>
          </div>
        </>
      )}
      {o.status === "slip_review" && !payshop && (
        <>
          <SlipSummary o={o} slipOpen={slipOpen} onSlip={onSlip} />
          {!auto && (
            <span className="sv2-oc-hint">
              {t("เช็กในแอปธนาคารว่าเงิน")} {baht(o.total)} {t("เข้าจริงก่อนกดยืนยัน")}
            </span>
          )}
          <div className="sv2-oc-actions">
            <button className="sv2-btn primary" disabled={busy} onClick={() => act(o.id, "confirm-payment")}>
              {auto ? t("รับออเดอร์ · เริ่มทำ") : t("เงินเข้าแล้ว · เริ่มทำ")}
            </button>
            <div className="sv2-oc-row">
              <button className="sv2-btn danger" disabled={busy} onClick={askNotPaid}>
                {t("เงินไม่เข้า · ยกเลิก")}
              </button>
              {chatBtn}
            </div>
            <button className="sv2-btn ghost" disabled={busy} onClick={askRefund}>
              {t("ทำให้ไม่ได้ · คืนเงิน")}
            </button>
          </div>
        </>
      )}
      {o.status === "preparing" && auto && <SlipSummary o={o} slipOpen={slipOpen} onSlip={onSlip} />}
      {next && (
        <div className="sv2-oc-actions">
          <button className="sv2-btn primary" disabled={busy} onClick={() => act(o.id, "advance")}>
            {next}
          </button>
          <div className="sv2-oc-row">
            {o.status === "preparing" && auto && (
              <button className="sv2-btn danger" disabled={busy} onClick={askNotPaid}>
                {t("เงินไม่เข้า · ยกเลิก")}
              </button>
            )}
            {(o.status === "preparing" || o.status === "ready") && (
              <button className="sv2-btn danger" disabled={busy} onClick={askRefund}>
                {t("ทำให้ไม่ได้ · คืนเงิน")}
              </button>
            )}
            {chatBtn}
          </div>
        </div>
      )}
      {o.status !== "slip_review" && !next && <div className="sv2-oc-row">{chatBtn}</div>}
    </article>
  );
}

/** ผลตรวจสลิปในการ์ดออเดอร์: รูปย่อ (แตะดูเต็ม) + ผ่านอัตโนมัติ/รอร้านตรวจ + ธนาคาร วันที่โอน เลขอ้างอิง */
function SlipSummary({ o, slipOpen, onSlip }: { o: ShopOrder; slipOpen: boolean; onSlip: () => void }) {
  const auto = !!o.slip_check?.auto_passed;
  const [line, tone] = slipCheckLine(o.slip_check);
  const amount = slipAmountLine(o.slip_check);
  const src = `/api/orders/${o.id}/slip`;
  return (
    <>
      <div className="row slip-sum sv2-slip">
        {!slipOpen && (
          <button className="slip-thumb" onClick={onSlip} aria-label={t("ดูสลิปเต็ม ออเดอร์ {0}", { 0: o.code })}>
            <img src={src} alt="" loading="lazy" />
          </button>
        )}
        <div className="stack" style={{ gap: 4, minWidth: 0 }}>
          {amount && (
            <span className="small" style={{ color: toneColor(amount[1]), fontWeight: amount[1] === "bad" ? 700 : undefined }}>
              {amount[0]}
            </span>
          )}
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
