/** การ์ดในห้องแชทออเดอร์ (ลูกค้า ร้าน คนส่ง) · หน้าตารวมอยู่ใน ChatCards.tsx */
import { useRef, useState } from "react";
import { Link } from "@/app/router.tsx";
import { CardAmount, CardCode, CardLines, CardSteps, ChatCard, DoneCard, type Tone } from "@/components/ChatCards.tsx";
import { PhotoButton } from "@/components/PhotoViewer.tsx";
import { SWAP_OK } from "@/components/ShopChatMenu.tsx";
import { baht, STATUS_TH, timeTH } from "@/lib/api.ts";
import { haptic } from "@/lib/haptics.ts";
import { t } from "@/lib/i18n.ts";
import { uploadSlip } from "@/lib/image.ts";
import type { ShopNote } from "@/lib/order-notes.ts";

export type Extra = {
  id: string;
  items: { name: string; qty: number; price: number }[];
  note: string;
  amount: number;
  status: "pending" | "accepted" | "rejected" | "paid_review" | "paid" | "cancelled";
  has_slip: boolean;
  /** ออเดอร์จบก่อนตกลงกัน: การ์ดปิดเอง */
  ended?: boolean;
  /** ร้านรับคำขอไปแล้วก่อนออเดอร์จบ: โอนไปแล้วยังแนบสลิปได้ */
  can_slip?: boolean;
  /** shop = ร้านขอเก็บเงินเพิ่ม (ChargeCard.tsx) */
  asked_by?: "customer" | "shop";
  slip_uploaded_at?: number | null;
  updated_at?: number;
};
export type OrderInfo = {
  code: string;
  status: string;
  method: string;
  total: number;
  new_total: number;
  pickup_code: string | null;
  /** เวลาที่ลูกค้าจ่าย = เวลาที่การ์ดออเดอร์ขึ้นเอง · ไม่มี = ไม่มีการ์ด */
  placed_at?: number | null;
  items?: { name: string; qty: number; note: string | null; shop_notes?: ShopNote[] }[];
  /** ร้านใส่หมายเหตุให้ทั้งออเดอร์ */
  shop_notes?: ShopNote[];
  ahead?: number | null;
  arrived?: boolean;
  reason?: string | null;
  refund?: { amount: number; status: string } | null;
  /** ลูกค้า: ออเดอร์จบแล้วและมีใบเสร็จให้ดู */
  receipt?: boolean;
};
type Side = "customer" | "shop";
/** ใครกำลังดูการ์ด และทำอะไรได้ */
export type RoomCtx = {
  me: Side | null;
  shopName: string;
  courier: boolean;
  orderId: string;
  order: OrderInfo | null;
  open: boolean;
  busy: boolean;
  reload: () => void;
  fail: (m: string) => void;
  /** ส่งคำตอบของคำขอเพิ่มเมนู */
  act: (path: string, json: unknown) => void;
};

const ENDED = ["completed", "cancelled", "rejected"];
const TONE: Record<string, Tone> = {
  slip_review: "wait",
  preparing: "wait",
  ready: "ok",
  delivering: "wait",
  delivered: "ok",
  served: "ok",
  completed: "ok",
  cancelled: "bad",
  rejected: "bad",
};
const statusOf = (s: string): [Tone, string] => [TONE[s] ?? "wait", STATUS_TH[s] ?? s];

const STEPS: Record<string, string[]> = {
  pickup: ["slip_review", "preparing", "ready", "completed"],
  delivery: ["slip_review", "preparing", "delivering", "delivered"],
  dinein: ["slip_review", "preparing", "served"],
};
const orderName = (code: string) => t("ออเดอร์ #{code}", { code });

/** การ์ดออเดอร์ที่ขึ้นเองเมื่อลูกค้าจ่าย และเปลี่ยนตามสถานะ · จบแล้วย่อเหลือแถบเดียว */
export function PlacedCard({ c }: { c: RoomCtx }) {
  const o = c.order!;
  const cust = c.me === "customer";
  if (ENDED.includes(o.status))
    return (
      <DoneCard
        tone={o.status === "completed" ? "ok" : "off"}
        title={`${orderName(o.code)} ${STATUS_TH[o.status]}`}
        sub={o.status === "completed" ? null : o.reason}
        link={cust && o.receipt && <Link href={`/o/${c.orderId}/receipt`}>{t("ดูใบเสร็จ")}</Link>}
      />
    );
  const steps = STEPS[o.method] ?? STEPS.pickup;
  const review = !cust && !c.courier && o.status === "slip_review";
  const [tone, label] = statusOf(o.status);
  return (
    <ChatCard
      title={
        cust ? (
          // ลูกค้าแตะตรงไหนของการ์ดก็เปิดหน้าออเดอร์
          <Link href={`/o/${c.orderId}`} className="kc-card-link">
            {orderName(o.code)}
          </Link>
        ) : (
          orderName(o.code)
        )
      }
      status={review ? null : [tone, cust && o.status === "preparing" && o.ahead ? `${label} · ${t("อีก {0} คิว", { 0: o.ahead })}` : label]}
      acts={
        review && (
          // รับออเดอร์ต้องผ่านคำเตือนเรื่องสลิปในหน้าออเดอร์เสมอ จึงไม่มีปุ่มรับตรงนี้
          <Link href="/shop" className="kc-btn primary">
            {t("ตรวจสลิป")}
          </Link>
        )
      }
    >
      <CardSteps count={steps.length} at={steps.indexOf(o.status)} />
      <CardLines items={o.items ?? []} notes={o.shop_notes} />
      <CardAmount label={t("รวม")} value={baht(o.new_total)} />
      {cust && o.pickup_code && o.status === "ready" && <CardCode label={t("รหัสรับ")} code={o.pickup_code} />}
    </ChatCard>
  );
}

/** เรื่องล่าสุดที่ลูกค้าต้องเห็นท้ายแชท · เรื่องก่อนหน้าและฝั่งร้านเป็นบรรทัดบาง ๆ */
export const NEWS: Record<string, string> = {
  ready: "อาหารพร้อมรับแล้ว",
  out: "คนส่งออกจากร้านแล้ว",
  arrived: "คนส่งมาถึงแล้ว",
  served: "เสิร์ฟอาหารแล้ว",
};
export const NewsCard = ({ k, at }: { k: string; at: number }) => <DoneCard title={t(NEWS[k])} sub={timeTH(at)} />;

/** เรื่องคืนเงินของออเดอร์นี้: บอกสถานะ แล้วพาไปหน้าที่ทำต่อได้ */
export function RefundCard({ c }: { c: RoomCtx }) {
  const r = c.order!.refund!;
  const cust = c.me === "customer";
  if (r.status === "done") return <DoneCard title={t(cust ? "ได้รับเงินคืนแล้ว {0}" : "คืนเงินลูกค้าแล้ว {0}", { 0: baht(r.amount) })} />;
  // [สถานะ, ปุ่ม] มีปุ่มแล้วไม่ต้องมีสถานะ
  const S: Record<string, [string, string]> = cust
    ? {
        awaiting_info: ["", "ใส่บัญชีรับเงินคืน"],
        awaiting_transfer: ["รอร้านโอน", ""],
        sent: ["", "เช็กเงินแล้วยืนยัน"],
        disputed: ["แอดมินช่วยดูอยู่", ""],
      }
    : {
        awaiting_info: ["รอบัญชีลูกค้า", ""],
        awaiting_transfer: ["", "โอนคืนและแนบสลิป"],
        sent: ["รอลูกค้ายืนยัน", ""],
        disputed: ["ลูกค้ายังไม่ได้เงิน", "ดูเรื่องคืนเงิน"],
      };
  const [label, go] = S[r.status] ?? S.awaiting_info;
  return (
    <ChatCard
      title={t(!cust ? "คืนเงินลูกค้า {0}" : r.status === "sent" ? "ร้านโอนคืนแล้ว {0}" : "รอรับเงินคืน {0}", { 0: baht(r.amount) })}
      status={label ? [r.status === "disputed" && !cust ? "bad" : "wait", t(label)] : null}
      acts={
        go && (
          <Link href={cust ? `/o/${c.orderId}` : "/shop/refunds"} className="kc-btn primary">
            {t(go)}
          </Link>
        )
      }
    />
  );
}

/** ลูกค้าส่งออเดอร์เข้าแชทเอง */
export const SharedOrderCard = ({ meta }: { meta: any }) => (
  <ChatCard title={orderName(meta.code)} status={statusOf(meta.status)}>
    <CardLines items={meta.items ?? []} />
    <CardAmount label={t("รวม")} value={baht(meta.total ?? 0)} />
    {meta.pickup_code && <CardCode label={t("รหัสรับ")} code={meta.pickup_code} />}
  </ChatCard>
);

export const SpotCard = ({ meta }: { meta: any }) => (
  <ChatCard
    title={t("จุดรับของ")}
    acts={
      meta.lat != null && (
        <a className="kc-btn" href={`https://www.google.com/maps?q=${meta.lat},${meta.lng}`} target="_blank" rel="noreferrer">
          {t("เปิดแผนที่")}
        </a>
      )
    }
  >
    {meta.note && <span>{meta.note}</span>}
  </ChatCard>
);

export function ArrivedCard({ c, meta }: { c: RoomCtx; meta: any }) {
  if (c.me !== "shop") return <DoneCard title={t("บอกร้านแล้วว่าคุณมาถึง")} />;
  return <ChatCard title={t("ลูกค้าถึงร้านแล้ว")}>{meta.pickup_code && <CardCode label={t("รหัสรับ")} code={meta.pickup_code} />}</ChatCard>;
}

export function SwapCard({ c, meta, onAnswer }: { c: RoomCtx; meta: any; onAnswer: (yes: boolean) => void }) {
  if (meta.status === "accepted") return <DoneCard title={t("เปลี่ยนเป็น{0}แล้ว", { 0: meta.to })} />;
  if (meta.status === "rejected") return <DoneCard tone="off" title={t(c.me === "shop" ? "ลูกค้าขอไม่เปลี่ยนเมนู" : "ไม่เปลี่ยนเมนู")} />;
  if (!c.order || !SWAP_OK.includes(c.order.status)) return <DoneCard tone="off" title={t("หมดเวลาตอบเมนูแทน")} />;
  const mine = c.me === "customer";
  return (
    <ChatCard
      title={t("เสนอเมนูแทน")}
      status={mine ? null : ["wait", t("รอลูกค้าตอบ")]}
      acts={
        mine && (
          <div className="row2">
            <button type="button" className="kc-btn" disabled={c.busy} onClick={() => onAnswer(false)}>
              {t("ไม่เปลี่ยน")}
            </button>
            <button type="button" className="kc-btn primary" disabled={c.busy} onClick={() => onAnswer(true)}>
              {t("ตกลงเปลี่ยน")}
            </button>
          </div>
        )
      }
    >
      <span className="kc-swap">
        <s>
          <span className="sr-only">{t("เดิม")} </span>
          {meta.from}
        </s>
        <span>
          {meta.to} ×{meta.qty}
        </span>
        {mine && <span className="mut">{t("ราคาเท่าเดิม")}</span>}
      </span>
    </ChatCard>
  );
}

export function ProblemCard({ c, meta, body }: { c: RoomCtx; meta: any; body: string }) {
  const status = meta.status ?? "open";
  if (status === "closed") return <DoneCard title={t("จบเรื่องที่แจ้งแล้ว")} />;
  const title = meta.title ? t(meta.title) : body.split("\n")[0].replace(/^แจ้งปัญหา:\s*/, "");
  const note = meta.note ?? body.split("\n").slice(1).join("\n");
  const label =
    status === "escalated" || status === "following"
      ? "แอดมินช่วยดูอยู่"
      : meta.replied
        ? "ร้านตอบแล้ว"
        : c.me === "shop" // ไม่ตอบทันแอดมินจะเข้ามา จึงต้องบอกเวลา
          ? "ตอบใน 24 ชม."
          : "รอร้านตอบ";
  return (
    <ChatCard title={title} status={["wait", t(label)]}>
      {note && <span>{note}</span>}
    </ChatCard>
  );
}

export function ExtraCard({ c, ex }: { c: RoomCtx; ex: Extra }) {
  const shop = c.me === "shop";
  const money = baht(ex.amount);
  if (ex.status === "paid") return <DoneCard title={shop ? t("ได้รับเงินส่วนเพิ่มแล้ว {0}", { 0: money }) : t("เพิ่มเมนูแล้ว {0}", { 0: money })} />;
  if (ex.status === "rejected") return <DoneCard tone="off" title={shop ? t("ไม่รับคำขอเพิ่มเมนู") : t("ร้านรับเพิ่มไม่ได้")} />;
  const late = !shop && ex.can_slip && c.open;
  if (ex.status === "cancelled" && !late) return <DoneCard tone="off" title={t("ยกเลิกคำขอเพิ่มเมนูแล้ว")} />;
  const slip = { orderId: c.orderId, extra: ex, busy: c.busy, onDone: c.reload, onError: c.fail };
  const pay = !shop && !late && ex.status === "accepted";
  const check = shop && !c.courier && ex.status === "paid_review";
  // มีปุ่มให้คนดูกดอยู่แล้ว = ไม่ต้องบอกว่ารอคุณ
  const status: [Tone, string] | null = late
    ? ["off", t("ปิดแล้ว")]
    : ex.status === "pending"
      ? shop
        ? null
        : ["wait", t("รอร้านตอบ")]
      : ex.status === "accepted"
        ? shop
          ? ["wait", t("รอลูกค้าจ่าย")]
          : null
        : check
          ? null
          : ["wait", shop ? t("หน้าร้านกำลังเช็ก") : t("ร้านกำลังเช็กเงิน")];
  const pair = (no: string, yes: string, path: string, body: (ok: boolean) => unknown) => (
    <div className="row2">
      <button type="button" className="kc-btn" disabled={c.busy} onClick={() => c.act(`${ex.id}/${path}`, body(false))}>
        {no}
      </button>
      <button type="button" className="kc-btn primary" disabled={c.busy} onClick={() => c.act(`${ex.id}/${path}`, body(true))}>
        {yes}
      </button>
    </div>
  );
  const cancel = (
    <button type="button" className="kc-btn quiet" disabled={c.busy} onClick={() => c.act(`${ex.id}/cancel`, {})}>
      {t("ยกเลิกคำขอ")}
    </button>
  );
  return (
    <ChatCard
      title={shop ? t("ลูกค้าขอเพิ่มเมนู") : t("ขอเพิ่มเมนู")}
      status={status}
      acts={
        late ? (
          <SlipButton {...slip} className="kc-btn" label="โอนไปแล้ว แนบสลิป" />
        ) : shop && ex.status === "pending" ? (
          pair(t("ไม่รับ"), t("รับคำขอ"), "answer", (accept) => ({ accept }))
        ) : check ? (
          pair(t("ไม่พบเงินเข้า"), t("ได้รับเงินแล้ว"), "confirm", (ok) => ({ ok }))
        ) : pay ? (
          <>
            <SlipButton {...slip} className="kc-btn primary" label="แนบสลิป" />
            {cancel}
          </>
        ) : (
          !shop && ex.status === "pending" && cancel
        )
      }
    >
      <CardLines items={ex.items.map((i, n) => ({ ...i, note: n === ex.items.length - 1 ? ex.note : null }))} />
      {pay ? <PayBox src={`/api/orders/${c.orderId}/extras/${ex.id}/qr.svg`} amount={ex.amount} /> : <CardAmount label={t("ส่วนเพิ่ม")} value={money} />}
      {late && <span className="mut">{t("ถ้ายังไม่ได้โอน ไม่ต้องจ่าย")}</span>}
      {check && <SlipRow src={`/api/orders/${c.orderId}/extras/${ex.id}/slip`} />}
    </ChatCard>
  );
}

/** QR พร้อมเพย์ของร้านตามยอด · โหลดไม่ได้มีปุ่มลองใหม่ */
export function PayBox({ src, amount }: { src: string; amount: number }) {
  const [state, setState] = useState<"load" | "ok" | "fail">("load");
  const [n, setN] = useState(0);
  return (
    <div className="kc-pay">
      {state === "fail" ? (
        <div className="kc-pay-ph" role="alert">
          {t("โหลด QR ไม่ได้")}
          <button type="button" className="kc-btn" onClick={() => (setState("load"), setN(n + 1))}>
            {t("ลองใหม่")}
          </button>
        </div>
      ) : (
        <img
          key={n}
          src={n ? `${src}?r=${n}` : src}
          alt={t("QR พร้อมเพย์ ยอด {0}", { 0: baht(amount) })}
          width={188}
          height={188}
          onLoad={() => setState("ok")}
          onError={() => setState("fail")}
        />
      )}
      <strong>{baht(amount)}</strong>
    </div>
  );
}

/** สลิปของลูกค้าในการ์ดที่ร้านต้องเช็กเงิน */
export const SlipRow = ({ src }: { src: string }) => (
  <PhotoButton className="kc-slip" src={src} alt={t("สลิป")} title={t("สลิป")}>
    {t("ดูสลิป")}
  </PhotoButton>
);

/** ปุ่มเลือกรูปสลิปแล้วส่งทันที (ระบบอ่าน QR บนสลิปเหมือนตอนจ่ายออเดอร์) */
export function SlipButton({
  orderId,
  extra,
  busy,
  onDone,
  onError,
  className,
  label,
}: {
  orderId: string;
  extra: { id: string };
  busy: boolean;
  onDone: () => void;
  onError: (m: string) => void;
  className: string;
  label: string;
}) {
  const [sending, setSending] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  async function pick(file: File | undefined) {
    if (!file) return;
    setSending(true);
    try {
      await uploadSlip(`/orders/${orderId}/extras/${extra.id}/slip`, file);
      haptic("success");
      onDone();
    } catch (e: any) {
      haptic("warning");
      onError(e.message);
    } finally {
      setSending(false);
    }
  }
  return (
    <>
      <button type="button" className={className} disabled={busy || sending} onClick={() => fileRef.current?.click()}>
        {sending ? t("กำลังส่งสลิป…") : t(label)}
      </button>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.currentTarget.files?.[0];
          e.currentTarget.value = "";
          pick(f);
        }}
      />
    </>
  );
}
