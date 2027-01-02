import { waitText } from "@/lib/duration.ts";
import { useEffect, useState } from "react";
import { api, baht, METHOD_TH, timeTH } from "@/lib/api.ts";
import { toast } from "@/lib/motion.tsx";
import { Link } from "@/app/router.tsx";
import { Sheet, SheetRow } from "./Sheet.tsx";
import { t, translated } from "@/lib/i18n.ts";
import { TwoPinMap } from "@/components/MapPicker.tsx";
import { queueLabel, slotText } from "@shared/queue.ts";
import { ChatIcon, Glyph } from "@/features/shop/icons.tsx";
import { useUndo } from "@/features/shop/undo.ts";
import { shopAsk } from "./ShopAsk.tsx";
import {
  bankLine,
  canRecheck,
  slipAmountLine,
  slipCheckLine,
  slipCrossLines,
  slipReasonLine,
  slipTimeLine,
  toneColor,
  type StoredSlipCheck,
} from "@/lib/slip-check.ts";
import { noteText, type ShopNote } from "@/lib/order-notes.ts";

export type ShopOrder = {
  id: string;
  code: string;
  method: "pickup" | "delivery" | "dinein";
  status: string;
  total: number;
  /** จ่ายเพิ่มในแชทแล้ว: ร้านยกเลิกต้องคืนรวมยอดนี้ */
  extras_paid?: number;
  /** ร้านแจ้งว่าไม่ได้รับเงินแล้ว: open = รอแอดมินตรวจ · closed = แอดมินปิดเรื่องแล้ว แจ้งซ้ำไม่ได้ */
  not_paid_report?: "open" | "closed" | null;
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
  delivery_lat?: number | null;
  delivery_lng?: number | null;
  table_label: string | null;
  phone: string | null;
  distance_m: number | null;
  pickup_code: string | null;
  has_slip: boolean;
  has_rest_slip?: boolean;
  slip_check: (StoredSlipCheck & { minutes_since_order?: number }) | null;
  slip_uploaded_at: number | null;
  qr_expires_at: number;
  created_at: number;
  updated_at: number;
  customer_name: string;
  customer_flagged: boolean;
  paid_at: number | null;
  chat_unread: number;
  /** ร้านลบแชทนี้แล้วและยังไม่มีข้อความใหม่ */
  chat_hidden?: boolean;
  /** ข้อความล่าสุดในแชท (ไม่มี = ยังไม่คุย) */
  chat_last?: { body: string; mine: boolean; read?: boolean; at: number } | null;
  queue_no?: number | null;
  pickup_at?: number | null;
  courier_id?: string | null;
  courier_name?: string | null;
  /** price = ราคาต่อหน่วยรวมตัวเลือกแล้ว (สตางค์) · พนักงานไม่ได้ช่องนี้ */
  items: { menu_item_id?: string; name: string; qty: number; price?: number; options_text?: string | null; note?: string | null; shop_notes?: ShopNote[] }[];
  /** ร้านใส่หมายเหตุให้ทั้งออเดอร์จากแชท */
  shop_notes?: ShopNote[];
};

export const NEXT_LABEL: Record<string, Record<string, string>> = translated({
  pickup: { preparing: "ทำเสร็จ · เรียกลูกค้า", ready: "ลูกค้ารับแล้ว" },
  delivery: { preparing: "ทำเสร็จ · ออกไปส่ง", delivering: "ส่งถึงแล้ว", delivered: "ปิดออเดอร์" },
  dinein: { preparing: "ทำเสร็จ · เสิร์ฟแล้ว", served: "ปิดออเดอร์" },
});

/** สลิปค้างตรวจนานเท่านี้ (วินาที) นับว่าลูกค้ารอนาน (แถบเตือน + แถบซ้ายการ์ดสีส้มอิฐ) */
export const STALE_SLIP_SEC = 5 * 60;

/** พนักงานส่งของร้าน (มอบออเดอร์ส่งให้ได้) */
export type Courier = { id: string; name: string; active_jobs: number; on_duty?: number };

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

/** คำบนปุ่มหลักของการ์ด (คำสั้นเดียวกับแอป) · ขั้นถัดไปตัวเดียวกับ NEXT_LABEL */
const CARD_NEXT: Record<string, Record<string, string>> = translated({
  pickup: { preparing: "เรียกลูกค้า", ready: "รับแล้ว" },
  delivery: { preparing: "ออกไปส่ง", delivering: "ส่งถึงแล้ว", delivered: "ปิดออเดอร์" },
  dinein: { preparing: "เสิร์ฟแล้ว", served: "ปิดออเดอร์" },
});

/** สลิปผ่านครบ: กดรับได้เลยจากการ์ด · ไม่ผ่านหรืออ่านไม่ได้ต้องเปิดดูสลิปก่อน (กฎเดียวกับแอป) */
export function slipOK(o: ShopOrder) {
  const c = o.slip_check;
  return !!c && (!!c.auto_passed || (c.amount_match === true && !c.duplicate && c.verdict === "pass"));
}

/** บรรทัดเตือนเหนือปุ่มของออเดอร์ใหม่ */
function slipIssue(o: ShopOrder): { text: string; soft: boolean } | null {
  if (o.status !== "slip_review" || o.pay_method === "payshop" || slipOK(o)) return null;
  const bank = bankLine(o.slip_check, true);
  if (bank && bank[1] !== "ok") return { text: bank[0].replace(/^! /, ""), soft: bank[1] === "warn" };
  const amount = slipAmountLine(o.slip_check);
  const [line, tone] = slipCheckLine(o.slip_check);
  if (tone === "bad") return { text: line.replace(/^[✓!] /, ""), soft: false };
  if (amount && amount[1] !== "ok") return { text: amount[0], soft: amount[1] === "warn" };
  const odd = slipCrossLines(o.slip_check);
  if (odd.length) return { text: t("ตรวจเพิ่ม: {0}", { 0: odd.join(" · ") }), soft: false };
  if (tone === "ok") return { text: t("เช็กยอดในแอปธนาคารก่อนรับ"), soft: true };
  return { text: slipReasonLine(o.slip_check) ?? line.replace(/^[✓!] /, ""), soft: true };
}

const METHOD_ICON = { pickup: "bag", delivery: "bike", dinein: "bowl" } as const;

/** การ์ด 3 โซนแบบเดียวกับแอป: หัว (ส้ม = รอนานหรือสลิปมีปัญหา) · รายการ · ปุ่มหลักปุ่มเดียว + แชท + ตัวเลือกอื่น */
export function OrderCard({
  o,
  nowS,
  prepMinutes,
  slipOpen,
  onSlip,
  act,
  busy = false,
  couriers = [],
  anim = "",
  shopAt = null,
}: {
  o: ShopOrder;
  nowS: number;
  prepMinutes: number;
  slipOpen: boolean;
  onSlip: (open: boolean) => void;
  act: (id: string, action: string, body?: object) => void;
  /** กำลังบันทึกที่เพิ่งกด: ปุ่มจางทันที กดซ้ำไม่ได้ */
  busy?: boolean;
  couriers?: Courier[];
  /** คลาสอนิเมชันจากหน้าออเดอร์ เช่น flash / entered / an-out-right */
  anim?: string;
  /** จุดของร้าน ไว้วางคู่กับจุดส่งบนแผนที่ */
  shopAt?: { lat: number; lng: number } | null;
}) {
  const [map, setMap] = useState(false);
  const spot = o.method === "delivery" && o.delivery_lat != null && o.delivery_lng != null ? { lat: o.delivery_lat, lng: o.delivery_lng } : null;
  const [more, setMore] = useState(false);
  const mins = Math.max(0, Math.floor((nowS - orderClockStart(o)) / 60));
  const review = o.status === "slip_review";
  const late = (o.status === "preparing" && mins > prepMinutes) || (review && mins * 60 >= STALE_SLIP_SEC);
  const payshop = o.pay_method === "payshop";
  const auto = !!o.slip_check?.auto_passed;
  const ok = slipOK(o);
  const issue = slipIssue(o);
  const bank = bankLine(o.slip_check, true);
  const hot =
    late || (review && (bank?.[1] === "bad" || o.slip_check?.amount_match === false || !!o.slip_check?.duplicate || slipCrossLines(o.slip_check).length > 0));
  const clock = mins < 1 ? t("เมื่อกี้") : o.status === "ready" ? t("รอ {0}", { 0: waitText(mins) }) : waitText(mins);
  const where =
    o.method === "delivery"
      ? [o.customer_name, o.distance_m != null ? t("{0} กม.", { 0: (o.distance_m / 1000).toFixed(1) }) : ""].filter(Boolean).join(" · ")
      : o.method === "dinein" && o.table_label
        ? o.table_label
        : `${o.customer_name} · ${METHOD_TH[o.method]}`;
  // เพิ่งกดเลื่อนสถานะ ยังไม่แจ้งลูกค้า: ปุ่มขั้นถัดไปเป็นสีอ่อน
  const held = useUndo().held.some((h) => h.order === o.id);
  const next = CARD_NEXT[o.method][o.status];
  // ยอด 0 บาท: ไม่มีสลิป ไม่มีเงินให้คืน
  const free = o.total === 0;
  const canUnpaid = !free && (review || (o.status === "preparing" && auto));
  const canRefund = (review && !payshop) || o.status === "preparing" || o.status === "ready";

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
    const due = o.total + (o.extras_paid ?? 0);
    const nothing = due === 0;
    const r = await shopAsk({
      title: nothing ? t("ยกเลิก #{0}?", { 0: o.code }) : t("ทำ #{0} ให้ไม่ได้ ต้องคืนเงินลูกค้า?", { 0: o.code }),
      body: nothing
        ? t("ออเดอร์ฟรี ไม่ต้องคืนเงิน ลูกค้าจะเห็นเหตุผลที่เลือก")
        : t('ลูกค้าจ่ายแล้ว ออเดอร์จะย้ายไป "ต้องโอนเงินคืน" ร้านต้องโอนคืน {0} ให้ลูกค้า ภายใน 24 ชม. หลังลูกค้าส่งบัญชีรับเงินคืน', { 0: baht(due) }),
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
      ok: nothing ? t("ยกเลิกออเดอร์") : t("ยกเลิกและคืนเงิน"),
      cancel: t("ทำต่อ"),
      danger: true,
    });
    if (r) act(o.id, "reject", r.picked.length ? { reason: r.reason, sold_out: r.picked } : { reason: r.reason });
  };

  const pick = (fn: () => void) => () => {
    setMore(false);
    fn();
  };
  const mustLook = review && !payshop && !ok && !slipOpen;

  return (
    <article className={`sa-oc${hot ? " hot" : ""}${anim ? ` ${anim}` : ""}`} aria-busy={busy} aria-label={t("ออเดอร์ #{0}", { 0: o.code })}>
      <div className="sa-oc-head">
        <span className="id">
          <span className="code">
            <strong>#{o.code}</strong>
            {o.queue_no != null && <span className="queue">{t("คิว {0}", { 0: queueLabel(o.queue_no) })}</span>}
          </span>
          <span className="where">
            <Glyph name={METHOD_ICON[o.method]} size={16} />
            <span>{where}</span>
          </span>
        </span>
        <span className="clock" title={late && !review ? t("เกินเวลาทำที่ร้านตั้ง ({0} นาที)", { 0: prepMinutes }) : undefined}>
          {clock}
        </span>
      </div>
      <ul className="sa-lines">
        {o.items.map((i, n) => (
          <li key={n}>
            <span className="q">{i.qty}</span>
            <span className="txt">
              <b>{[i.name, i.options_text].filter(Boolean).join(" ")}</b>
              {noteText(i) && <span className="tag">{noteText(i)}</span>}
            </span>
            {/* ตอนตรวจสลิป: ราคาแต่ละเมนู ไว้เทียบเมื่อยอดไม่ตรง */}
            {review && i.price != null && <span className="amt">{baht(i.price * i.qty)}</span>}
          </li>
        ))}
        {!!o.shop_notes?.length && <li className="tag">{noteText(o)}</li>}
        {o.diet_note && <li className="tag bad">{o.diet_note}</li>}
        {spot ? (
          <li className="tag map">
            <button type="button" onClick={() => setMap(true)} aria-haspopup="dialog">
              <Glyph name="pin" size={16} />
              <span>{o.delivery_note || t("ส่งตามหมุดบนแผนที่")}</span>
              <u>{t("ดูแผนที่")}</u>
            </button>
          </li>
        ) : (
          o.delivery_note && <li className="tag">{o.delivery_note}</li>
        )}
        {o.pickup_at && (review || o.status === "preparing") ? <li className="tag">{t("นัด {0}", { 0: slotText(o.pickup_at) })}</li> : null}
      </ul>
      <div className="sa-oc-foot">
        <div className="sa-sum">
          <span>
            {t("รวม")}
            {!!(o.discount || o.promo_discount) && <small>{t("ลดแล้ว {0}", { 0: baht((o.discount ?? 0) + (o.promo_discount ?? 0)) })}</small>}
          </span>
          <strong>{free ? t("ฟรี ไม่ต้องเก็บเงิน") : baht(o.total)}</strong>
        </div>
        {o.customer_flagged && review && (
          <span className="sa-alert">
            <Glyph name="warn" size={16} />
            {t("ลูกค้าเคยมีปัญหาเรื่องเงิน ตรวจในแอปธนาคารให้แน่ใจ")}
          </span>
        )}
        {issue && !slipOpen && (
          <span className={`sa-alert${issue.soft ? " soft" : ""}`}>
            <Glyph name="warn" size={16} />
            {issue.text}
          </span>
        )}
        {review && payshop && <span className="sa-alert soft">{t("ลูกค้าแจ้งว่าจ่ายผ่านเป๋าตัง {0} แล้ว เช็กยอดในแอปถุงเงินก่อนกดยืนยัน", { 0: baht(o.total) })}</span>}
        {review && !slipOpen && !mustLook && o.slip_check?.transfer?.state === "ok" && (
          <span className="small" style={{ color: toneColor("ok") }}>
            {slipTimeLine(o.slip_check)![0]}
          </span>
        )}
        {slipOpen && !payshop && o.has_slip && <SlipSummary o={o} slipOpen onSlip={() => onSlip(false)} />}
        {/* สลิปบอกแค่ว่ารูปถูก ไม่ได้บอกว่าเงินเข้า: เตือนทุกใบที่มีเงินก่อนกดรับ */}
        {review && !payshop && !free && !mustLook && (
          <span className={`sa-hint money${bank?.[1] === "ok" ? " ok" : ""}`}>
            {bank?.[1] === "ok" ? bank[0] : t("เงินเข้า {0} แล้วหรือยัง? เช็กแอปธนาคารก่อนกดรับ", { 0: baht(o.total) })}
          </span>
        )}
        {o.method === "delivery" && ["preparing", "delivering"].includes(o.status) && (couriers.length > 0 || o.courier_id) && (
          <label className="sa-courier">
            <span>{t("คนส่ง")}</span>
            <select value={o.courier_id ?? ""} onChange={(e) => act(o.id, "assign", { courier_id: e.target.value || null })}>
              <option value="">{t("ร้านส่งเอง")}</option>
              {o.courier_id && !couriers.some((c) => c.id === o.courier_id) && <option value={o.courier_id}>{o.courier_name ?? t("พนักงานส่ง")}</option>}
              {couriers.map((c) => (
                <option key={c.id} value={c.id} disabled={c.on_duty === 0 && c.id !== o.courier_id}>
                  {c.name}
                  {c.on_duty === 0 ? ` · ${t("ปิดรับงาน")}` : ""}
                  {c.active_jobs ? ` · ${t("งานค้าง {0}", { 0: c.active_jobs })}` : ""}
                </option>
              ))}
            </select>
          </label>
        )}
        {o.status === "ready" && o.pickup_code && (
          <div className="sa-code">
            <span>{t("รหัสรับอาหาร")}</span>
            <strong>{o.pickup_code}</strong>
          </div>
        )}
        <div className="sa-acts">
          {mustLook ? (
            <button className="sa-go dark" onClick={() => onSlip(true)}>
              {t("ตรวจสลิป")}
            </button>
          ) : review ? (
            <button className={`sa-go${payshop ? " dark" : ""}`} disabled={busy} onClick={() => act(o.id, "confirm-payment")}>
              {ok ? t("รับออเดอร์ · เริ่มทำ") : t("เงินเข้าแล้ว · เริ่มทำ")}
            </button>
          ) : next ? (
            <button className={`sa-go${held ? " soft" : ""}`} disabled={busy} onClick={() => act(o.id, "advance")}>
              {next}
            </button>
          ) : (
            <span className="grow" />
          )}
          <Link className="sa-sq" href={`/shop/chat?chat=${o.id}`} aria-label={t("แชทกับลูกค้า")}>
            <ChatIcon size={20} />
            {o.chat_unread > 0 && <span className="sa-badge">{o.chat_unread}</span>}
          </Link>
          <button className="sa-sq" onClick={() => setMore(true)} aria-haspopup="dialog" aria-label={t("ตัวเลือกอื่นของ #{0}", { 0: o.code })}>
            <Glyph name="dots" />
          </button>
        </div>
      </div>
      {map && spot && (
        <Sheet
          wide
          title={o.delivery_note || t("จุดส่ง")}
          sub={[`#${o.code} ${o.customer_name}`, o.distance_m != null ? t("{0} กม. จากร้าน", { 0: (o.distance_m / 1000).toFixed(1) }) : ""]
            .filter(Boolean)
            .join(" · ")}
          onClose={() => setMap(false)}
        >
          <TwoPinMap shop={shopAt} home={spot} className="sa-spot" />
          <a
            className="sa-go dark"
            href={`https://www.google.com/maps/dir/?api=1&destination=${spot.lat},${spot.lng}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t("นำทาง")}
          </a>
        </Sheet>
      )}
      {more && (
        <Sheet
          title={`#${o.code}`}
          sub={`${o.customer_name} · ${METHOD_TH[o.method]} · ${t("สั่ง {0}", { 0: timeTH(o.created_at) })}`}
          onClose={() => setMore(false)}
        >
          {!!(o.promo_discount || o.discount) && (
            <p className="sa-note-text">
              {o.promo_discount ? t("โปร {0} −{1}", { 0: o.promo_text ?? "", 1: baht(o.promo_discount) }) : ""}
              {o.promo_discount && o.discount ? " · " : ""}
              {o.discount ? t("โค้ด {0} −{1}", { 0: o.discount_code ?? "", 1: baht(o.discount) }) : ""}
              {o.platform_discount ? ` · ${t("แอปออกส่วนลด โอนคืนร้านรอบ 11:00")}` : ""}
            </p>
          )}
          {o.has_slip && !payshop && (review || o.status === "preparing") && (
            <SheetRow icon="slip" label={slipOpen ? t("ซ่อนสลิป") : t("ดูสลิป")} onClick={pick(() => onSlip(!slipOpen))} />
          )}
          {o.method === "delivery" && o.phone && (
            <a className="sa-row" href={`tel:${o.phone}`}>
              <Glyph name="phone" />
              <span className="txt">
                <span className="lbl">{t("โทรหาลูกค้า")}</span>
                <span className="sub">{o.phone}</span>
              </span>
            </a>
          )}
          {canUnpaid && (
            <SheetRow
              icon="warn"
              danger
              disabled={busy}
              label={payshop ? t("ไม่พบเงินเข้า · ยกเลิก") : t("เงินไม่เข้า · ยกเลิก")}
              sub={t("ไม่ต้องคืนเงิน ระบบแจ้งทีมงานให้")}
              onClick={pick(askNotPaid)}
            />
          )}
          {canRefund && (
            <SheetRow
              icon="back"
              danger
              disabled={busy}
              label={free ? t("ยกเลิกออเดอร์") : t("ทำให้ไม่ได้ · คืนเงิน")}
              sub={t("ของหมด ทำไม่ทัน หรือลูกค้าขอยกเลิก")}
              onClick={pick(askRefund)}
            />
          )}
          {!canUnpaid && !canRefund && !(o.method === "delivery" && o.phone) && <p className="sa-note-text">{t("ออเดอร์ขั้นนี้ยกเลิกไม่ได้แล้ว คุยกับลูกค้าในแชท")}</p>}
        </Sheet>
      )}
    </article>
  );
}

/** ผลตรวจสลิปในการ์ดออเดอร์: รูปย่อ (แตะดูเต็ม) + ผ่านอัตโนมัติ/รอร้านตรวจ + ธนาคาร วันที่โอน เลขอ้างอิง */
function SlipSummary({ o, slipOpen, onSlip }: { o: ShopOrder; slipOpen: boolean; onSlip: () => void }) {
  const auto = !!o.slip_check?.auto_passed;
  // ยอดและเวลาโอนแยกบรรทัดของตัวเอง ไม่จมในย่อหน้า
  const [line, tone] = slipCheckLine(o.slip_check, false);
  // ธนาคารตอบแล้วขึ้นผลของธนาคารแทนยอดที่อ่านจากรูป
  const facts = [bankLine(o.slip_check, true) ?? slipAmountLine(o.slip_check), slipTimeLine(o.slip_check)].filter((x) => x != null);
  const src = `/api/orders/${o.id}/slip`;
  const [asking, setAsking] = useState(false);
  async function recheck() {
    setAsking(true);
    try {
      const r = await api<{ found: boolean }>(`/shop/orders/${o.id}/recheck-slip`, { method: "POST" });
      toast(r.found ? t("ได้ผลจากธนาคารแล้ว") : t("ธนาคารยังไม่พบรายการ ลองใหม่อีกครู่ หรือเช็กในแอปธนาคาร"));
    } catch (e: any) {
      toast(e.message);
    } finally {
      setAsking(false);
    }
  }
  return (
    <>
      <div className="row slip-sum sv2-slip">
        {!slipOpen && (
          <button className="slip-thumb" onClick={onSlip} aria-label={t("ดูสลิปเต็ม ออเดอร์ {0}", { 0: o.code })}>
            <img src={src} alt="" loading="lazy" />
          </button>
        )}
        <div className="stack" style={{ gap: 4, minWidth: 0 }}>
          {facts.map(([text, mark]) => (
            <span key={text} className="small" style={{ color: toneColor(mark), fontWeight: mark === "bad" ? 700 : undefined }}>
              {text.replace(/^[✓!] /, "")}
            </span>
          ))}
          <span className="small" style={{ color: toneColor(tone) }}>
            {line.replace(/^[✓!] /, "")}
          </span>
          {auto && <span className="small muted">{t("เช็กยอด {0} ในแอปธนาคารได้ภายหลัง ถ้าไม่เข้ากดยกเลิกได้", { 0: baht(o.total) })}</span>}
        </div>
      </div>
      {o.status === "slip_review" && canRecheck(o.slip_check) && (
        <button type="button" className="btn" disabled={asking} aria-busy={asking} onClick={recheck}>
          {asking ? t("กำลังถามธนาคาร…") : t("ตรวจกับธนาคารอีกครั้ง")}
        </button>
      )}
      {slipOpen && <img className="slip-img" src={src} alt={t("สลิปออเดอร์ {0}", { 0: o.code })} />}
      {slipOpen && o.has_rest_slip && (
        <>
          <span className="small muted">{t("สลิปส่วนที่ขาด")}</span>
          <img className="slip-img" src={`/api/orders/${o.id}/rest-slip`} alt={t("สลิปส่วนที่ขาด ออเดอร์ {0}", { 0: o.code })} />
        </>
      )}
    </>
  );
}
