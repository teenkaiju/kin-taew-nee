import { PayTo, type PayToInfo } from "@/components/PayTo.tsx";
import { DeliveredPhoto } from "@/features/customer/components/DeliveredPhoto.tsx";
import { PayRest, type Rest } from "@/features/customer/components/PayRest.tsx";
import type { LiveState } from "@shared/live.ts";
import { NewQr } from "@/features/customer/components/NewQr.tsx";
import { waitText } from "@/lib/duration.ts";
import { useCallback, useEffect, useRef, useState } from "react";
import { PageGroups } from "@/features/customer/components/HomeGroups.tsx";
import { api, baht, METHOD_TH, STATUS_TH, timeTH, OFFLINE } from "@/lib/api.ts";
import { Link } from "@/app/router.tsx";
import { BackBar, ErrorBox, LoadError, Loading } from "@/components/ui.tsx";
import { uploadSlip } from "@/lib/image.ts";
import { closeSlipReader, warmSlipReader } from "@/lib/slip-ocr.ts";
import RefundBlock, { type CustomerRefund } from "@/features/customer/components/RefundBlock.tsx";
import { DisputeConsent } from "@/components/DisputeConsent.tsx";
import { PushCard } from "@/components/PushCard.tsx";
import { StarPicker, Stars } from "@/components/Stars.tsx";
import { ReviewTagPicker, ReviewTags } from "@/components/ReviewTags.tsx";
import type { ReviewTag } from "@shared/review-tags.ts";
import { usePolling } from "@/lib/polling.ts";
import { useChatSocket } from "@/lib/chat-socket.ts";
import { lineKey, readCart, writeCart } from "@/lib/cart.ts";
import { navigate } from "@/app/router.tsx";
import { PressLabel, usePress } from "@/lib/transitions.tsx";
import type { Receipt } from "@shared/receipt.ts";
import { t, translated } from "@/lib/i18n.ts";
import { aheadText, queueLabel, slotText } from "@/lib/queue-text.ts";
import { getTable, leaveTable } from "@/lib/table.ts";
import { toast, usePrevious } from "@/lib/motion.tsx";
import type { ReactNode } from "react";
import { Icon, Note, PageHead } from "@/features/customer/components/kit.tsx";
import { TabBar } from "@/features/customer/components/TabBar.tsx";
import { orderOnce, setPaying } from "@/lib/resume.ts";
import { isIos, saveImageFile, useSavableImage } from "@/lib/save-image.ts";
import { useSession } from "@/app/session.tsx";
import { useWide } from "@/lib/use-wide.ts";
import PhoneOrder from "@/features/customer/phone/PhoneOrder.tsx";
import { PROBLEM_WINDOW_DAYS } from "@shared/problems.ts";
import { statusSound } from "@shared/order-sounds.ts";
import { customerSound } from "@/lib/sound.ts";
import type { Problem } from "@/features/customer/pages/ProblemPage.tsx";
import { useNeedLogin } from "@/lib/need-login.ts";
import { noteText, type ShopNote } from "@/lib/order-notes.ts";

/** สลิปค้างตรวจนานเท่านี้ (นาที) แสดงทางเลือกให้ลูกค้า */
export const SLIP_SLOW_MIN = 15;

type Round = { id: string; code: string; status: string; total: number; created_at: number };

export type OrderData = {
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
    /** ส่วนลดจากโค้ดของแอป (รหัสชวนเพื่อน/โค้ดรางวัล) · ร้านได้เต็มราคา */
    platform_discount?: number;
    /** ข้อมูลการกินที่ลูกค้าเลือกส่งให้ร้านในออเดอร์นี้ */
    diet_note?: string | null;
    customer_id?: string;
    promo_discount?: number;
    promo_text?: string | null;
    pay_method: "promptpay" | "payshop";
    paid_claimed_at: number | null;
    delivery_note: string | null;
    delivery_lat?: number | null;
    delivery_lng?: number | null;
    distance_m?: number | null;
    phone?: string | null;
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
    slip_uploaded_at?: number | null;
    ready_at?: number | null;
    arrived_at?: number | null;
    /** รูปตอนส่งถึง (รหัสข้อความรูปในแชท) */
    delivered_photo?: string | null;
    pickup_at?: number | null;
    slip_check?: { auto_passed?: boolean; amount_read?: number | null; amount_match?: boolean | null; rest?: Rest } | null;
  };
  /** ขั้นของแจ้งเตือนสด (shared/live.ts) · renew = ขอ QR ใหม่ได้เมื่อหมดอายุ */
  live?: LiveState | null;
  queue: { no: number; ahead: number; wait_min: number; calling: number | null; slip_wait_min?: number | null } | null;
  items: {
    id: string;
    menu_item_id: string;
    name: string;
    price: number;
    qty: number;
    options_text?: string | null;
    note?: string | null;
    shop_notes?: ShopNote[];
    choices?: string[];
  }[];
  /** ร้านใส่หมายเหตุให้ทั้งออเดอร์จากแชท */
  shop_notes?: ShopNote[];
  chat_unread: number;
  extras_total?: number;
  /** null = ยังไม่มีใบเสร็จ (ร้านยังไม่ยืนยันเงิน) */
  receipt?: Receipt | null;
  shop: { id: string; name: string; phone: string; promptpay_name: string; lat?: number | null; lng?: number | null };
  promptpay_hint: string;
  /** ช่องทางโอนที่ร้านเปิดไว้ (มีเฉพาะตอนยังมียอดต้องจ่าย) */
  pay_to?: PayToInfo;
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

/** สถานะเรื่องที่แจ้ง (บรรทัดเดียวกับหน้าแจ้งปัญหา) */
export function problemLine(p: Problem): string {
  if (p.status === "escalated") return t("ร้านยังไม่ตอบเกิน 24 ชม. ทีมงานกินแถวนี้กำลังช่วยดู");
  if (p.status === "following") return t("ทีมงานกินแถวนี้กำลังช่วยตามเรื่องกับร้าน");
  return p.shop_replied_at ? t("ร้านตอบแล้ว คุยต่อในแชทของออเดอร์") : t("ส่งเรื่องให้ร้านแล้ว รอร้านตอบในแชท");
}

export default function OrderPage({ orderId }: { orderId: string }) {
  const { me } = useSession();
  const wide = useWide();
  const [data, setData] = useState<OrderData | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000));

  useNeedLogin(`/o/${orderId}`);
  const first = useRef(true);
  const load = useCallback(async () => {
    try {
      // ครั้งแรก: ใช้ผลที่โหลดไว้ตอนเปิดแอปกลับมาหน้านี้ (ถ้ามี)
      const path = `/orders/${orderId}`;
      const once = first.current;
      first.current = false;
      setData(await (once ? orderOnce<OrderData>(path) : api<OrderData>(path)));
      setError(null);
    } catch (e: any) {
      setError(e.message);
    }
  }, [orderId]);

  useEffect(() => {
    load();
  }, [load]);
  // เสียงเมื่อส่งสลิปแล้ว และเมื่ออาหารพร้อม/ส่งถึง (กฎใน shared/order-sounds.ts)
  const statusNow = data?.order.status;
  const heard = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!statusNow) return;
    const s = statusSound(heard.current, statusNow);
    heard.current = statusNow;
    if (s) customerSound(s);
  }, [statusNow]);
  // เรื่องที่แจ้งไว้ (ถ้ามี) · โหลดใหม่เมื่อสถานะออเดอร์เปลี่ยน
  useEffect(() => {
    if (!statusNow || statusNow === "pending_payment") return;
    let alive = true;
    api<{ problem: Problem | null }>(`/orders/${orderId}/problem`)
      .then((r) => alive && setProblem(r.problem))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [orderId, statusNow]);
  // ยังรอจ่าย = จำหน้านี้ไว้ สลับไปแอปธนาคารแล้วกลับมา (แม้เครื่องปิดเว็บทิ้ง) ยังอยู่หน้านี้แนบสลิปได้
  const payingNow = !!data && (data.order.status === "pending_payment" || data.order.status === "awaiting_slip");
  useEffect(() => {
    if (data) setPaying(orderId, payingNow);
  }, [orderId, payingNow, !!data]);
  // หน้าจ่ายเงิน: โหลดตัวอ่านสลิปไว้ก่อน จะได้ไม่ต้องรอตอนแนบ
  const paySlip = !!data && ["pending_payment", "awaiting_slip"].includes(data.order.status) && data.order.pay_method !== "payshop";
  useEffect(() => {
    if (!paySlip) return;
    warmSlipReader();
    return closeSlipReader;
  }, [paySlip]);
  useEffect(() => () => setPaying(orderId, false), [orderId]);
  const live = !(data && TERMINAL.includes(data.order.status) && (!data.refund || data.refund.status === "done"));
  // สายสดของออเดอร์: ร้านรับ ทำเสร็จ หรือออกไปส่ง = หน้านี้เปลี่ยนทันที
  const socket = useChatSocket(`/orders/${encodeURIComponent(orderId)}/ws`, live && !!data, (ev) => ev.t === "changed" && void load());
  usePolling(load, socket.connected ? 30_000 : 6000, live);
  // แชทเปิดเป็นหน้าของตัวเอง (/chat/:id) · ลิงก์เดิม /o/:id?chat (แจ้งเตือน) พาเข้าห้องแชท กดย้อนกลับมาหน้านี้ได้
  const openChat = () => navigate(`/chat/${orderId}`);
  useEffect(() => {
    if (!new URLSearchParams(location.search).has("chat")) return;
    history.replaceState(history.state, "", `/o/${orderId}`);
    openChat();
  }, [orderId]);
  useEffect(() => {
    const t = setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(t);
  }, []);
  // ร้านตอบแชทตอนแชทปิดอยู่: แจ้งเตือนเลื่อนลงจากด้านบน กดเปิดแชทได้
  const unread = data?.chat_unread ?? 0;
  const prevUnread = usePrevious(unread);
  useEffect(() => {
    if (!data || prevUnread == null || unread <= prevUnread) return;
    toast(t("ร้านตอบแชทแล้ว"), { top: true, title: data.shop.name, action: { label: t("เปิดแชท"), run: openChat } });
  }, [unread]);

  if (me && !me.user) return <Loading />;
  if (error && !data)
    return (
      <div className="phone">
        <BackBar href="/orders" title={t("ออเดอร์")} />
        <div className="phone-body">
          <LoadError message={error} onRetry={error === OFFLINE ? load : undefined} home={{ href: "/orders", label: t("ดูออเดอร์ทั้งหมด") }} />
        </div>
      </div>
    );
  if (!data) return <Loading />;
  const { order, items, shop } = data;
  // แจ้งปัญหา: เฉพาะออเดอร์ของตัวเองที่จ่ายแล้ว ภายใน 7 วันหลังสั่ง (เซิร์ฟเวอร์ตรวจซ้ำ)
  const canReport =
    (!order.customer_id || order.customer_id === me?.user?.id) &&
    !["pending_payment", "awaiting_slip"].includes(order.status) &&
    nowSec - order.created_at <= PROBLEM_WINDOW_DAYS * 86400;
  const paying = order.status === "pending_payment" || order.status === "awaiting_slip";
  const left = Math.max(0, order.qr_expires_at - nowSec);
  const qrLive = order.status === "pending_payment" && left > 0;

  if (!wide)
    return <PhoneOrder data={data} left={left} qrLive={qrLive} reload={load} error={error} problem={problem} canReport={canReport} onChat={openChat} />;
  const terminal = TERMINAL.includes(order.status);
  const pickupReady = order.method === "pickup" && order.status === "ready" && !data.refund;
  const title = paying
    ? order.pay_method === "payshop"
      ? t("จ่ายตรงกับร้าน · ออเดอร์ #{0}", { 0: order.code })
      : t("จ่ายเงิน · ออเดอร์ #{0}", { 0: order.code })
    : t("ออเดอร์ #{0}", { 0: order.code });

  // ส่วนกลางของหน้า (รายการอาหาร แชท ฯลฯ) อยู่เหนือแถบปุ่มล่างของแต่ละสถานะ
  const middle = (
    <>
      <div className="line-card stack" style={{ gap: 6 }}>
        <div className="row between">
          <strong>{shop.name}</strong>
          <span className="small muted">
            {METHOD_TH[order.method]}
            {order.table_label ? ` · ${order.table_label}` : ""}
          </span>
        </div>
        {items.map((i) => (
          <div key={i.id} className="row between" style={{ fontSize: 14 }}>
            <span>
              {i.name} x{i.qty}
              {(i.options_text || noteText(i)) && (
                <span className="opt-line" style={{ display: "block" }}>
                  {[i.options_text, noteText(i) && t("หมายเหตุ: {0}", { 0: noteText(i) })].filter(Boolean).join(" · ")}
                </span>
              )}
            </span>
            <span>{baht(i.price * i.qty)}</span>
          </div>
        ))}
        {!!data.shop_notes?.length && <span className="opt-line">{t("หมายเหตุ: {0}", { 0: noteText(data) })}</span>}
        {order.method === "delivery" && (
          <div className="row between muted" style={{ fontSize: 14 }}>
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
            <span>
              {order.platform_discount
                ? `${t("ส่วนลดจากแอป")}${order.discount_code ? ` · ${order.discount_code}` : ""}`
                : t("ส่วนลดโค้ด {0}", { 0: order.discount_code ?? "" })}
            </span>
            <span>−{baht(order.discount)}</span>
          </div>
        )}
        <div className="row between line-total">
          <span>{t("รวม")}</span>
          <span>{baht(order.total)}</span>
        </div>
        {order.diet_note && (
          <div className="small muted">
            {t("ข้อมูลการกิน:")} {order.diet_note}
          </div>
        )}
        {data.receipt && (
          <Link href={`/o/${order.id}/receipt`} className="small" style={{ alignSelf: "flex-end" }}>
            {t("ดูใบเสร็จ")}
          </Link>
        )}
      </div>
      {order.method === "dinein" && (data.rounds?.length ?? 0) > 0 && <TableRounds data={data} />}
      <DisputeConsent orderId={order.id} />
      {order.status === "completed" && <ReviewBlock orderId={order.id} />}
      {order.status === "completed" && <PageGroups page="received" />}
      {terminal && (
        <div className="stack" style={{ gap: 6 }}>
          <button className="btn block lg" style={{ fontWeight: 500 }} onClick={() => reorder(data)}>
            {t("สั่งซ้ำ")}
          </button>
          <span className="small muted">{t("สั่งซ้ำ = ใส่เมนูเดิมพร้อมตัวเลือกเดิมลงตะกร้า ราคาคิดใหม่ตามเมนูปัจจุบัน")}</span>
        </div>
      )}
      {!paying && !terminal && <PushCard purpose={t("รู้ทันทีเมื่ออาหารเสร็จหรือร้านตอบแชท")} compact />}
      {!pickupReady && (
        <div className="row order-contact">
          {shop.phone && (
            <a className="btn spacer" href={`tel:${shop.phone}`}>
              {t("โทรหาร้าน")}
            </a>
          )}
          <button className="btn spacer" onClick={openChat}>
            {t("แชทกับร้าน")}
            {data.chat_unread > 0 && <span className="unread">{data.chat_unread}</span>}
          </button>
        </div>
      )}
      {problem && problem.status !== "closed" ? (
        <Link href={`/o/${order.id}/problem`} className="line-card acd-problem-line" style={{ color: "var(--ink)" }}>
          <span className="stack spacer" style={{ gap: 0, minWidth: 0 }}>
            <strong className="small">{t("แจ้งปัญหา: {0}", { 0: t(problem.category_text) })}</strong>
            <span className="small muted">{problemLine(problem)}</span>
          </span>
          <Icon name="chevron" size={16} />
        </Link>
      ) : (
        canReport && (
          <Link href={`/o/${order.id}/problem`} className="acd-problem-link">
            <Icon name="flag" size={16} />
            {problem ? t("เรื่องที่แจ้งไว้ปิดแล้ว · แจ้งปัญหาออเดอร์นี้") : t("แจ้งปัญหาออเดอร์นี้")}
          </Link>
        )
      )}
    </>
  );

  return (
    <div className="phone order-page">
      {pickupReady ? (
        <PageHead href="/orders" title={t("ออเดอร์ #{0}", { 0: order.code })} sub={`${shop.name} · ${METHOD_TH.pickup}`} />
      ) : data.refund && !paying ? (
        <PageHead
          href="/orders"
          title={data.refund.status === "sent" ? t("เงินคืน #{0}", { 0: order.code }) : t("ออเดอร์ #{0}", { 0: order.code })}
          sub={shop.name}
        />
      ) : order.method === "dinein" && order.table_label && !paying ? (
        <PageHead href="/orders" title={t("โต๊ะ {0}", { 0: order.table_label })} sub={`${shop.name} · ${METHOD_TH.dinein} · #${order.code}`} />
      ) : (
        <BackBar href="/orders" title={title} />
      )}
      <div className="phone-body">
        <ErrorBox message={error} />
        {paying ? (
          order.pay_method === "payshop" ? (
            <PayShopBlock data={data} onDone={load} onAskShop={openChat}>
              {middle}
            </PayShopBlock>
          ) : (
            <PayBlock data={data} left={left} qrLive={qrLive} onDone={load}>
              {middle}
            </PayBlock>
          )
        ) : data.refund ? (
          <RefundBlock orderId={order.id} shopId={shop.id} refund={data.refund} onChange={load}>
            {middle}
          </RefundBlock>
        ) : (
          <StatusBlock data={data} onChange={load} onChat={openChat}>
            {middle}
          </StatusBlock>
        )}
      </div>
      {terminal && <TabBar active="orders" />}
    </div>
  );
}

function PayBlock({ data, left, qrLive, onDone, children }: { data: OrderData; left: number; qrLive: boolean; onDone: () => void; children?: ReactNode }) {
  const { order, shop, promptpay_hint } = data;
  const fileRef = useRef<HTMLInputElement>(null);
  const press = usePress();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    setError(null);
    setBusy(t("กำลังอ่านสลิป…"));
    try {
      await press.run(() => uploadSlip(`/orders/${order.id}/slip`, file));
      onDone();
    } catch (e: any) {
      setError(e.message);
      customerSound("error");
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
      {!qrLive && data.live?.renew && <NewQr orderId={order.id} onDone={onDone} />}
      <PayTo
        to={data.pay_to}
        qr={qrLive ? `/api/orders/${order.id}/qr.svg?v=${order.qr_expires_at}` : null}
        amount={order.total}
        name={shop.promptpay_name}
        hint={promptpay_hint}
        shopName={shop.name}
        code={order.code}
        file={`qr-${order.code}`}
      />
      <ErrorBox message={error} />
      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
      <button className="drop" disabled={!!busy} onClick={() => fileRef.current?.click()}>
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--brand-dark)" strokeWidth="1.8" aria-hidden="true">
          <path d="M12 16V4M6 10l6-6 6 6" />
          <path d="M4 16v4h16v-4" />
        </svg>
        <span style={{ fontSize: 15, fontWeight: 500 }}>{busy ?? t("แนบสลิปการโอน")}</span>
        {busy === t("กำลังส่งสลิป…") && <span className="upload-bar" style={{ alignSelf: "stretch" }} aria-hidden="true" />}
        <span className="small muted">{t("แนบทีหลังได้ ระบบดูจากเวลาโอนบนสลิป")}</span>
      </button>
      {children}
      <div className="bottom-bar">
        <button className="btn primary block xl" aria-busy={!!busy} onClick={() => !busy && fileRef.current?.click()}>
          <PressLabel state={press.state} busyText={t("กำลังส่งสลิป…")}>
            {t("เลือกรูปสลิป")}
          </PressLabel>
        </button>
        <Link href={`/o/${order.id}/cancel`} className="btn text-muted">
          {t("ยกเลิกออเดอร์")}
        </Link>
      </div>
    </>
  );
}

/**
 * ปุ่มบันทึก QR เป็นรูป PNG ที่ลงอัลบั้มได้ (แอปธนาคาร/เป๋าตังสแกนจากอัลบั้ม)
 * iPhone เปิดแผ่นแชร์ให้เลือก "บันทึกรูปภาพ" · Android/คอม ดาวน์โหลดไฟล์รูป — src/lib/save-image.ts
 */
export function SaveQrButton({ url, name }: { url: string; name: string }) {
  const { file, prepare } = useSavableImage(url, name);
  const [busy, setBusy] = useState(false);
  const ios = isIos();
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
  return (
    <>
      <button type="button" className="btn qr-save" disabled={busy} onClick={save}>
        {t("บันทึกรูป QR")}
      </button>
      {ios && <span className="small muted">{t("กดแล้วเลือก “บันทึกรูปภาพ” รูปจะอยู่ในอัลบั้ม")}</span>}
    </>
  );
}

/** จ่ายตรงกับร้าน: สแกน QR ถุงเงินของร้านในแอปเป๋าตัง (ใช้สิทธิ 60/40 ได้) แล้วกดบอกร้าน ร้านเช็กยอดในแอปถุงเงินแล้วยืนยัน */
export function PayShopBlock({ data, onDone, onAskShop, children }: { data: OrderData; onDone: () => void; onAskShop: () => void; children?: ReactNode }) {
  const { order, shop } = data;
  const press = usePress();
  const busy = press.state !== "idle";
  const [error, setError] = useState<string | null>(null);
  const qrUrl = `/api/orders/${order.id}/payshop-qr`;

  async function paid() {
    if (busy) return;
    setError(null);
    try {
      await press.run(() => api(`/orders/${order.id}/paid-at-shop`, { method: "POST" }));
      onDone();
    } catch (e: any) {
      setError(e.message);
    }
  }

  return (
    <>
      <div className="pay-card payshop">
        <span className="small muted">{t("ยอดที่ต้องจ่าย · {0} · {1}", { 0: shop.name, 1: METHOD_TH[order.method] })}</span>
        <span style={{ fontSize: 30, fontWeight: 600 }}>{baht(order.total)}</span>
        <div className="qr-box">
          <img src={qrUrl} alt={t("QR ถุงเงินของร้าน {0}", { 0: shop.name })} />
        </div>
        <span className="small muted">{t("QR ถุงเงินของ {0}", { 0: shop.name })}</span>
        <SaveQrButton url={qrUrl} name={`paotang-${order.code}`} />
      </div>
      <ol className="num-steps">
        <li>{t("เปิดแอปเป๋าตัง แล้วกดสแกน QR นี้")}</li>
        <li>{t("ใส่ยอด {0} ให้ตรงกับออเดอร์", { 0: baht(order.total) })}</li>
        <li>{t("เลือกจ่ายด้วยสิทธิของคุณ เช่น 60/40 แล้วยืนยัน")}</li>
      </ol>
      <Note icon="lock">{t("เงินเข้าถุงเงินของร้านตรง ไม่ผ่านกินแถวนี้ ร้านจะเริ่มทำอาหารหลังกดยืนยันว่ารับเงินแล้ว")}</Note>
      <ErrorBox message={error} />
      {children}
      <div className="bottom-bar">
        <button className="btn primary block xl" aria-busy={busy} onClick={paid}>
          <PressLabel state={press.state} busyText={t("กำลังแจ้งร้าน…")}>
            {t("จ่ายในเป๋าตังแล้ว")}
          </PressLabel>
        </button>
        <button className="btn text-brand" disabled={busy} onClick={onAskShop}>
          {t("จ่ายไม่ได้ ถามร้าน")}
        </button>
        <Link href={`/o/${order.id}/cancel`} className="btn text-muted">
          {t("ยกเลิกออเดอร์")}
        </Link>
      </div>
    </>
  );
}

function StatusBlock({ data, onChange, onChat, children }: { data: OrderData; onChange: () => void; onChat: () => void; children?: ReactNode }) {
  const { order, shop } = data;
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
      <>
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
        {children}
      </>
    );
  }

  if (order.status === "completed") {
    return (
      <>
        <div className="done-hero">
          <span className="small">
            {METHOD_TH[order.method]}
            {order.method === "pickup" && order.pickup_code ? ` · ${t("รหัสรับ {0}", { 0: order.pickup_code })}` : ""}
            {order.table_label ? ` · ${order.table_label}` : ""}
          </span>
          <span className="s">{STATUS_TH.completed}</span>
        </div>
        {children}
      </>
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

  // รับที่ร้าน อาหารพร้อม: รหัสรับตัวใหญ่ + นำทาง/แชท + รับอาหารแล้ว
  if (order.method === "pickup" && order.status === "ready") {
    const nav = shop.lat != null && shop.lng != null ? `https://www.google.com/maps/dir/?api=1&destination=${shop.lat},${shop.lng}` : null;
    const code = order.pickup_code ?? (q ? queueLabel(q.no) : "");
    return (
      <>
        <div className={`ready-box${prev ? " an-up" : ""}`} role="status">
          <strong>{t("อาหารพร้อมแล้ว")}</strong>
          <span className="small">{q ? t("เลขคิวของคุณ {0}", { 0: queueLabel(q.no) }) : t("มารับที่ร้านได้เลย")}</span>
        </div>
        {code && (
          <div className="pickup-code">
            <span>{t("บอกรหัสนี้ที่ร้าน")}</span>
            <span className="code" aria-label={t("รหัสรับ {0}", { 0: code.split("").join(" ") })}>
              {code}
            </span>
          </div>
        )}
        {order.pickup_at ? <span className="small muted">{t("นัดรับ {0}", { 0: slotText(order.pickup_at) })}</span> : null}
        {children}
        <ErrorBox message={error} />
        <div className="bottom-bar">
          <div className="row" style={{ gap: 8 }}>
            {nav && (
              <a className="btn spacer lg" href={nav} target="_blank" rel="noreferrer">
                <Icon name="nav" />
                {t("นำทาง")}
              </a>
            )}
            <button className="btn spacer lg" onClick={onChat}>
              <Icon name="chat" />
              {t("แชทกับร้าน")}
              {data.chat_unread > 0 && <span className="unread">{data.chat_unread}</span>}
            </button>
          </div>
          <button className={`btn primary block lg${prev ? " an-bump" : ""}`} onClick={received}>
            {t("รับอาหารแล้ว")}
          </button>
        </div>
      </>
    );
  }

  // รอร้านตรวจสลิป: บอกว่ารอมานานเท่าไหร่ แทนเวลารอที่อาจไม่จริง
  const slipWaiting = order.status === "slip_review" && q?.slip_wait_min != null;
  const canReceive = ["ready", "delivered", "served"].includes(order.status);
  const showReceive = canReceive || order.status === "preparing" || order.status === "delivering";
  return (
    <>
      {q && (
        <div className={`queue-hero${slipWaiting ? " slip" : ""}`} role="status">
          <span className="small">{t("เลขคิวของคุณ")}</span>
          <span className="no">{queueLabel(q.no)}</span>
          {order.status === "ready" || order.status === "served" ? (
            <span style={{ fontWeight: 500 }}>{t("ถึงคิวคุณแล้ว")}</span>
          ) : slipWaiting ? (
            <span style={{ fontWeight: 500 }}>
              {order.slip_check?.auto_passed
                ? t("สลิปผ่านแล้ว · รอร้านรับออเดอร์ {0}", { 0: waitText(q.slip_wait_min ?? 0) })
                : t("รอร้านตรวจสลิป · ส่งมาแล้ว {0}", { 0: waitText(q.slip_wait_min ?? 0) })}
            </span>
          ) : (
            <span style={{ fontWeight: 500 }}>{aheadText(q)}</span>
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
      {order.status === "slip_review" && order.slip_check?.rest && (
        <PayRest
          orderId={order.id}
          rest={order.slip_check.rest}
          promptpayName={data.shop.promptpay_name}
          to={data.pay_to}
          shopName={data.shop.name}
          code={data.order.code}
          onDone={onChange}
        />
      )}
      {order.status === "slip_review" && !order.slip_check?.rest && order.slip_check?.amount_match === false && order.slip_check.amount_read != null && (
        <div className="slip-slow" role="status">
          <strong>{t("ยอดในสลิปไม่ตรงกับยอดออเดอร์")}</strong>
          <span className="small">
            {t("สลิป {0} · ต้องจ่าย {1} ร้านจะเช็กแอปธนาคารแล้วตอบภายในไม่กี่นาที ถ้าโอนไม่ครบ โอนส่วนที่ขาดแล้วส่งรูปสลิปในแชทด้านล่าง", {
              0: baht(order.slip_check.amount_read),
              1: baht(order.total),
            })}
          </span>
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
          {order.status === "slip_review" && order.total === 0
            ? t("ออเดอร์ฟรี รอร้านรับออเดอร์")
            : order.status === "slip_review" && order.slip_check?.auto_passed
              ? t("สลิปผ่านแล้ว · รอร้านรับออเดอร์")
              : STATUS_TH[order.status]}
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
        {order.status === "delivering" && order.ready_at && (
          <span className="price" style={{ fontSize: 14 }}>
            {order.arrived_at ? t("คนส่งมาถึงแล้ว ออกมารับได้เลย") : t("ออกจากร้าน {0} น.", { 0: timeTH(order.ready_at) })}
          </span>
        )}
        {order.pickup_at ? <span className="small">{t("นัดรับ {0}", { 0: slotText(order.pickup_at) })}</span> : null}
        {order.method === "pickup" && order.pickup_code && (
          <span className="price">
            {t("รหัสรับอาหาร")} <strong style={{ fontSize: 22 }}>{order.pickup_code}</strong>
          </span>
        )}
      </div>
      {order.status === "slip_review" && order.pay_method === "payshop" && (
        <div className="wait-box" role="status">
          <Icon name="clock" size={20} />
          <span className="stack" style={{ gap: 0, flex: 1 }}>
            <strong>{t("รอร้านยืนยันรับเงิน")}</strong>
            <span className="small">{t("ร้านเช็กยอดในแอปถุงเงิน แล้วกดยืนยัน")}</span>
          </span>
        </div>
      )}
      <DeliveredPhoto order={order} />
      <div className="steps" aria-label={t("ความคืบหน้า")}>
        {flow.map((s, i) => (
          <div key={s} className={`step${i < idx || order.status === "completed" ? " done" : i === idx ? " now" : ""}`}>
            <div className="rail">
              <span className={`node${fresh(i) ? " an-pop" : ""}`} />
              {i < flow.length - 1 && <span className={`line${fresh(i) ? " an-grow" : ""}`} />}
            </div>
            <div className="label">
              {s === "slip_review" && order.total === 0
                ? t("ร้านรับออเดอร์")
                : s === "slip_review" && order.pay_method === "payshop"
                  ? t("จ่ายผ่านเป๋าตัง · ร้านยืนยันรับเงิน")
                  : STEP_LABEL[s]}
              {s === "slip_review" && order.total > 0 && order.paid_at ? (
                <div className="small muted">
                  {t("ร้านยืนยันเงินเข้า")} {timeTH(order.paid_at)}
                </div>
              ) : null}
            </div>
          </div>
        ))}
      </div>
      {children}
      <ErrorBox message={error} />
      {order.status === "slip_review" && order.pay_method !== "payshop" && (
        <Link href={`/o/${order.id}/cancel`} className="btn text-muted">
          {order.total === 0 ? t("ยกเลิกออเดอร์") : t("ยกเลิกและขอเงินคืน")}
        </Link>
      )}
      {order.status === "preparing" && <span className="small muted">{t("ร้านเริ่มทำแล้ว ยกเลิกเองไม่ได้ ติดต่อร้านถ้าต้องการเปลี่ยน")}</span>}
      {showReceive && (
        <div className="bottom-bar">
          <button className={`btn primary block xl${prev && canReceive ? " an-bump" : ""}`} disabled={!canReceive} onClick={received}>
            {canReceive ? t("ได้รับอาหารแล้ว") : order.method === "delivery" ? t("ได้รับอาหารแล้ว (กดได้เมื่อส่งถึง)") : t("ได้รับอาหารแล้ว (กดได้เมื่ออาหารพร้อม)")}
          </button>
        </div>
      )}
    </>
  );
}

/** สั่งซ้ำ: ใส่เมนูเดิมลงตะกร้า (เมนูที่หมด/ถูกลบ ร้านจะแจ้งตอนคิดราคา) แล้วไปหน้ายืนยัน */
export function reorder(data: Pick<OrderData, "shop" | "items">) {
  const cart = readCart(data.shop.id);
  for (const i of data.items) {
    const k = lineKey(i.menu_item_id, i.choices ?? [], i.note ?? "");
    cart[k] = (cart[k] ?? 0) + i.qty;
  }
  writeCart(data.shop.id, cart);
  navigate(`/s/${data.shop.id}/checkout`);
}

function ReviewBlock({ orderId }: { orderId: string }) {
  const [state, setState] = useState<{
    review: { rating: number; body: string; tags?: ReviewTag[]; reply: string | null; team_reply?: string | null } | null;
    can_review: boolean;
  } | null>(null);
  const [tags, setTags] = useState<ReviewTag[]>([]);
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
  // มาจากปุ่ม "รีวิวร้าน" ในแชทที่ปิดแล้ว: เลื่อนมาที่กล่องรีวิว
  useEffect(() => {
    if (state && location.hash === "#review") document.getElementById("review")?.scrollIntoView({ block: "center" });
  }, [state]);
  if (!state || (!state.review && !state.can_review)) return null;
  if (state.review)
    return (
      <div id="review" className="line-card stack" style={{ gap: 4 }}>
        <span className="small muted">{t("รีวิวของคุณ")}</span>
        <Stars value={state.review.rating} size={18} />
        <ReviewTags tags={state.review.tags} />
        {state.review.body && <span>{state.review.body}</span>}
        {state.review.reply && (
          <span className="small" style={{ background: "var(--bg-soft)", padding: "6px 10px", borderRadius: 8 }}>
            <b>{t("ร้านตอบ:")}</b> {state.review.reply}
          </span>
        )}
        {state.review.team_reply && (
          <span className="small" style={{ background: "var(--bg-soft)", padding: "6px 10px", borderRadius: 8 }}>
            <b>{t("ทีมงานกินแถวนี้ตอบ:")}</b> {state.review.team_reply}
          </span>
        )}
      </div>
    );
  async function send() {
    setBusy(true);
    setError(null);
    try {
      await api(`/orders/${orderId}/review`, { method: "POST", json: { rating, body, tags } });
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div id="review" className="line-card stack review-card">
      <strong style={{ fontSize: 15 }}>{t("อาหารเป็นยังไงบ้าง?")}</strong>
      <StarPicker value={rating} onChange={setRating} />
      <ReviewTagPicker value={tags} onChange={setTags} />
      <textarea className="input" rows={2} maxLength={300} placeholder={t("เล่าให้ร้านฟังสั้น ๆ (ไม่บังคับ)")} value={body} onChange={(e) => setBody(e.target.value)} />
      <span className="small muted">{t("รีวิวได้ภายใน 7 วัน · ทุกคนเห็นชื่อแบบย่อ · ร้านตอบกลับได้")}</span>
      <ErrorBox message={error} />
      <button className="btn primary" disabled={!rating || busy} onClick={send}>
        {t("ส่งรีวิว")}
      </button>
    </div>
  );
}

/** กินที่ร้านเป็นรอบ: ทุกรอบของโต๊ะนี้ แต่ละรอบจ่ายแยก + ยอดรวมทั้งโต๊ะ · สั่งเพิ่ม / ออกจากโต๊ะ */
export function TableRounds({ data }: { data: OrderData }) {
  const { order, shop } = data;
  const rounds = data.rounds ?? [];
  const seated = getTable(shop.id)?.sid === order.table_session;
  const live = rounds.filter((r) => r.status !== "cancelled" && r.status !== "rejected");
  const total = live.reduce((a, r) => a + r.total, 0);
  const idx = rounds.findIndex((r) => r.id === order.id);
  const tone = (st: string) =>
    st === "cancelled" || st === "rejected" ? "bad" : st === "pending_payment" || st === "awaiting_slip" || st === "slip_review" ? "warn" : "ok";
  return (
    <div className="stack table-rounds" style={{ gap: 10 }}>
      {seated && (
        <div className="table-seated">
          <span className="ic">
            <Icon name="qr" size={22} />
          </span>
          <span className="stack" style={{ gap: 0 }}>
            <strong>{order.table_label ? t("สแกนโต๊ะ {0} แล้ว", { 0: order.table_label }) : t("สแกนโต๊ะแล้ว")}</strong>
            <span className="small">{t("สั่งเพิ่มได้เรื่อยๆ จนกว่าจะลุกจากโต๊ะ")}</span>
          </span>
        </div>
      )}
      <div className="row between">
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("ที่สั่งไปแล้วในโต๊ะนี้")}</h2>
        <span className="small muted">{t("รอบที่ {0} จาก {1}", { 0: idx + 1, 1: rounds.length })}</span>
      </div>
      {rounds.map((r, i) => (
        <div key={r.id} className={`line-card stack${r.id === order.id ? " current" : ""}`} style={{ gap: 8 }}>
          <div className="row between">
            {r.id === order.id ? (
              <strong style={{ fontSize: 14 }}>{t("รอบที่ {0} · #{1}", { 0: i + 1, 1: r.code })}</strong>
            ) : (
              <Link href={`/o/${r.id}`} style={{ fontSize: 14, fontWeight: 600 }}>
                {t("รอบที่ {0} · #{1}", { 0: i + 1, 1: r.code })}
              </Link>
            )}
            <span className={`pill ${tone(r.status)}`}>{STATUS_TH[r.status as keyof typeof STATUS_TH] ?? r.status}</span>
          </div>
          <div className="row between" style={{ fontSize: 14 }}>
            <span className="muted">{t("ยอดรอบนี้")}</span>
            <span>{baht(r.total)}</span>
          </div>
        </div>
      ))}
      <div className="row between" style={{ fontSize: 15, padding: "4px 2px" }}>
        <span>{t("รวมทั้งโต๊ะ")}</span>
        <strong>{baht(total)}</strong>
      </div>
      <Note>{t("สั่งเพิ่มแต่ละรอบจ่ายแยกกันด้วยพร้อมเพย์ ร้านเห็นทุกรอบในออเดอร์เดียวของโต๊ะนี้")}</Note>
      {seated && (
        <div className="stack" style={{ gap: 8 }}>
          <Link href={`/s/${shop.id}`} className="btn primary block lg">
            <Icon name="plus" />
            {t("สั่งเพิ่ม")}
          </Link>
          <button
            className="btn block lg"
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
