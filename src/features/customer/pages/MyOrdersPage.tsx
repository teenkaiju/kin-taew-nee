/** แท็บออเดอร์ (ดีไซน์ iOS "ออเดอร์ของฉัน" แบบ A): ออเดอร์ที่ร้านกำลังทำแสดงเป็นการ์ดเต็มใบแรก ที่เหลือเป็นการ์ดย่อ + ก่อนหน้า 5 รายการล่าสุด */
import { waitText } from "@/lib/duration.ts";
import { useCallback, useEffect, useState } from "react";
import { api, baht, METHOD_TH, STATUS_TH, timeTH } from "@/lib/api.ts";
import { fetchRecent, last } from "@/lib/recent.ts";
import { Link, navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { EmptyState, SkeletonList, stagger } from "@/lib/motion.tsx";
import { usePolling } from "@/lib/polling.ts";
import { aheadText, queueLabel } from "@/lib/queue-text.ts";
import { TabBar } from "@/features/customer/components/TabBar.tsx";
import { PageHead } from "@/features/customer/components/kit.tsx";
import { reorder } from "@/features/customer/pages/OrderPage.tsx";
import { locale, t } from "@/lib/i18n.ts";
import { useWide } from "@/lib/use-wide.ts";
import { PhoneOrders } from "@/features/customer/phone/PhoneLists.tsx";
import { initialOf } from "@/lib/initial.ts";
import { noteText, type ShopNote } from "@/lib/order-notes.ts";

type Row = {
  id: string;
  code: string;
  status: string;
  method: string;
  total: number;
  shop_name: string;
  created_at: number;
  pickup_code: string | null;
  reject_reason: string | null;
  item_count?: number;
  item_summary?: string | null;
  refund_status?: string | null;
};

/** รายละเอียดออเดอร์ (GET /orders/:id) เฉพาะส่วนที่การ์ดเต็มใช้ */
type Detail = {
  order: {
    id: string;
    status: string;
    method: string;
    pay_method: "promptpay" | "payshop";
    total: number;
    delivery_fee: number;
    discount: number;
    promo_discount?: number;
    pickup_code: string | null;
    slip_check?: { auto_passed?: boolean } | null;
  };
  queue: { no: number; ahead: number; wait_min: number; calling: number | null; slip_wait_min?: number | null } | null;
  items: { id: string; name: string; price: number; qty: number; options_text?: string | null; note?: string | null; shop_notes?: ShopNote[] }[];
  /** ร้านใส่หมายเหตุให้ทั้งออเดอร์จากแชท */
  shop_notes?: ShopNote[];
  chat_unread: number;
  extras_total?: number;
};

const TERMINAL = ["completed", "cancelled", "rejected"];
const PAYING = ["pending_payment", "awaiting_slip"];
/** ขั้นที่ร้านดำเนินการอยู่ (การ์ดเต็มคือออเดอร์แรกที่อยู่ในขั้นเหล่านี้) */
const IN_PROGRESS = ["slip_review", "preparing", "ready", "delivering", "delivered", "served"];
const ARRIVED = ["ready", "delivered", "served"];
/** รีวิวได้ภายใน 7 วัน (ฝั่งเซิร์ฟเวอร์ตรวจซ้ำ) */
const REVIEW_SEC = 7 * 86400;
/** ก่อนหน้า: แสดงกี่รายการ (ที่เหลือดูที่ /account/history) */
const PAST_SHOWN = 5;

/** ขั้นในแถบความคืบหน้าตามวิธีรับ (ขั้นแรก = จ่ายเงิน/ตรวจสลิป) */
const FLOW: Record<string, string[]> = {
  pickup: ["slip_review", "preparing", "ready"],
  delivery: ["slip_review", "preparing", "delivering", "delivered"],
  dinein: ["slip_review", "preparing", "served"],
};

const isActive = (o: Row) => !TERMINAL.includes(o.status) || (!!o.refund_status && o.refund_status !== "done");

function pill(o: Row): { text: string; tone: string } {
  if (o.refund_status === "done") return { text: t("คืนเงินแล้ว"), tone: "blue" };
  if (o.refund_status) return { text: t("รอเงินคืน"), tone: "warn" };
  if (o.status === "completed") return { text: t("เสร็จแล้ว"), tone: "" };
  if (o.status === "cancelled" || o.status === "rejected") return { text: STATUS_TH[o.status], tone: "bad" };
  if (ARRIVED.includes(o.status)) return { text: o.method === "pickup" ? t("พร้อมรับ") : STATUS_TH[o.status], tone: "ok" };
  if (PAYING.includes(o.status) || o.status === "slip_review") return { text: STATUS_TH[o.status], tone: "warn" };
  return { text: STATUS_TH[o.status] ?? o.status, tone: "brand" };
}

function action(o: Row) {
  if (o.refund_status && o.refund_status !== "done") return t("ดูเงินคืน");
  if (PAYING.includes(o.status)) return t("จ่ายเงิน");
  if (o.method === "pickup" && o.status === "ready") return t("ดูรหัสรับ");
  return t("ดูสถานะ");
}

/** "ข้าว x2 · น้ำ x1" (จาก /orders) → "2× ข้าว · 1× น้ำ" */
function itemsText(summary: string | null | undefined) {
  if (!summary) return "";
  return summary
    .split(" · ")
    .map((s) => s.replace(/^(.*) x(\d+)$/, "$2× $1"))
    .join(" · ");
}

/** ชื่อขั้นในแถบความคืบหน้า · d = รายละเอียด (ยังโหลดไม่เสร็จ = ใช้ชื่อกลาง ๆ) */
function stepLabel(step: string, done: boolean, d: Detail | null) {
  if (step === "slip_review") {
    if (d?.order.total === 0) return done ? t("ร้านรับออเดอร์") : t("รอร้านรับ");
    if (done) return t("จ่ายแล้ว");
    if (d?.order.pay_method === "payshop") return t("รอร้านยืนยันเงิน");
    return d?.order.slip_check?.auto_passed ? t("สลิปผ่านแล้ว") : t("ตรวจสลิป");
  }
  if (step === "preparing") return t("กำลังทำ");
  if (step === "ready") return t("พร้อมรับ");
  if (step === "delivering") return t("กำลังส่ง");
  if (step === "delivered") return t("ส่งถึงแล้ว");
  return t("เสิร์ฟแล้ว");
}

/** บรรทัดคิว: "คิวที่ 05 · ก่อนหน้าคุณอีก 2 คิว" */
function QueueLine({ d }: { d: Detail }) {
  const q = d.queue;
  if (!q) return null;
  const arrived = ARRIVED.includes(d.order.status);
  let rest: string;
  if (arrived) rest = t("ถึงคิวคุณแล้ว");
  else if (d.order.status === "slip_review" && q.slip_wait_min != null)
    rest = d.order.slip_check?.auto_passed
      ? t("สลิปผ่านแล้ว · รอร้านรับออเดอร์ {0}", { 0: waitText(q.slip_wait_min ?? 0) })
      : t("รอร้านตรวจสลิป · ส่งมาแล้ว {0}", { 0: waitText(q.slip_wait_min ?? 0) });
  else rest = aheadText(q);
  return (
    <div className="ord-queue" role="status">
      <span className="dot" aria-hidden="true" />
      <span>
        <b>{t("คิวที่ {0}", { 0: queueLabel(q.no) })}</b> · {rest}
        {q.calling != null && !arrived && <span className="calling"> · {t("ร้านเรียกคิวล่าสุด {0}", { 0: queueLabel(q.calling) })}</span>}
      </span>
    </div>
  );
}

/** วันที่แบบสั้น: วันนี้ / เมื่อวาน / 9 ธ.ค. */
function dayText(sec: number) {
  const d = new Date(sec * 1000);
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (d.getTime() >= start) return t("วันนี้");
  if (d.getTime() >= start - 86400_000) return t("เมื่อวาน");
  return d.toLocaleDateString(locale(), { day: "numeric", month: "short" });
}

/** รูปร้าน: API รายการออเดอร์ยังไม่ส่งรูปร้าน จึงใช้ตัวอักษรแรกของชื่อร้าน */
const Avatar = ({ name, size }: { name: string; size: number }) => (
  <span className="ord-avatar" style={{ width: size, height: size }} aria-hidden="true">
    {initialOf(name)}
  </span>
);

/** มือถือ = สองช่อง กำลังทำ/ที่ผ่านมา (phone/PhoneLists.tsx) · จอกว้าง = รายการข้างซ้ายแบบเดิม */
export default function MyOrdersPage() {
  return useWide() ? <WideOrders /> : <PhoneOrders />;
}

function WideOrders() {
  const { me } = useSession();
  // กลับมาแท็บนี้ = เห็นรายการล่าสุดทันที แล้วโหลดสถานะใหม่มาแทน
  const [orders, setOrders] = useState<Row[] | null>(() => last<{ orders: Row[] }>("/orders")?.orders ?? null);
  const [warm] = useState(() => orders !== null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const active = orders?.filter(isActive) ?? [];
  const past = orders?.filter((o) => !isActive(o)) ?? [];
  // การ์ดเต็ม: ออเดอร์ล่าสุดที่ร้านกำลังดำเนินการ (ไม่ใช่รอจ่าย/รอเงินคืน)
  const featured = active.find((o) => IN_PROGRESS.includes(o.status)) ?? null;
  const featuredId = featured?.id ?? null;
  const others = active.filter((o) => o !== featured);

  const loadList = useCallback(
    () =>
      fetchRecent<{ orders: Row[] }>("/orders")
        .then((r) => setOrders(r.orders))
        .catch((e) => setError(e.message)),
    []
  );

  useEffect(() => {
    if (me && !me.user) navigate("/login?next=/orders", true);
    if (me?.user) loadList();
  }, [me]);

  // รายละเอียดของการ์ดเต็ม (รายการอาหาร ตัวเลือก คิว แชทที่ยังไม่อ่าน)
  const loadDetail = useCallback(() => {
    if (!featuredId) return;
    api<Detail>(`/orders/${featuredId}`)
      .then(setDetail)
      .catch(() => {});
  }, [featuredId]);
  useEffect(() => {
    if (featuredId) loadDetail();
    else setDetail(null);
  }, [featuredId]);

  // มีออเดอร์ค้างอยู่ = ดึงสถานะใหม่เรื่อย ๆ (ห่างขึ้นเมื่อไม่มีใครแตะจอ · ซ่อนแท็บ = หยุด · มี Push = โหลดทันที)
  usePolling(
    () => {
      loadList();
      loadDetail();
    },
    8000,
    !!me?.user && active.length > 0
  );

  async function again(id: string) {
    setBusy(id);
    setError(null);
    try {
      reorder(await api(`/orders/${id}`));
    } catch (e: any) {
      setError(e.message);
      setBusy(null);
    }
  }

  const nowSec = Date.now() / 1000;
  const d = detail && featured && detail.order.id === featured.id ? detail : null;

  let featuredCard = null;
  if (featured) {
    const flow = FLOW[featured.method] ?? FLOW.pickup;
    const idx = Math.max(0, flow.indexOf(featured.status));
    const code = featured.method === "pickup" ? (d?.order.pickup_code ?? featured.pickup_code) : null;
    const off = d ? d.order.discount + (d.order.promo_discount ?? 0) : 0;
    featuredCard = (
      <article className={`ord-card${warm ? "" : " an-up"}`} aria-labelledby={`ord-${featured.id}`}>
        <Link href={`/o/${featured.id}`} className="ord-card-head">
          <Avatar name={featured.shop_name} size={48} />
          <span className="ord-card-title">
            <strong id={`ord-${featured.id}`}>{featured.shop_name}</strong>
            <span>
              {METHOD_TH[featured.method]} · #{featured.code} · {t("สั่ง {0}", { 0: timeTH(featured.created_at) })}
            </span>
          </span>
          {code && (
            <span className="ord-code">
              <span>{t("รหัสรับ")}</span>
              <b aria-label={code.split("").join(" ")}>{code}</b>
            </span>
          )}
        </Link>

        <ol className="ord-steps" aria-label={t("ความคืบหน้า")}>
          {flow.map((s, i) => (
            <li key={s} className={i < idx ? "done" : i === idx ? "now" : ""} aria-current={i === idx ? "step" : undefined}>
              <span className="bar" aria-hidden="true" />
              <span className="lbl">{stepLabel(s, i < idx, d)}</span>
            </li>
          ))}
        </ol>

        {d && <QueueLine d={d} />}

        <div className="ord-items">
          {d ? (
            <>
              {d.items.map((i) => (
                <div key={i.id} className="ord-item">
                  <span className="qty">{i.qty}×</span>
                  <span className="name">
                    <span>{i.name}</span>
                    {(i.options_text || noteText(i)) && (
                      <span className="opt">{[i.options_text, noteText(i) && t("หมายเหตุ: {0}", { 0: noteText(i) })].filter(Boolean).join(" · ")}</span>
                    )}
                  </span>
                  <span>{baht(i.price * i.qty)}</span>
                </div>
              ))}
              {!!d.shop_notes?.length && (
                <div className="ord-item sub">
                  <span className="name">{t("หมายเหตุ: {0}", { 0: noteText(d) })}</span>
                </div>
              )}
              {d.order.method === "delivery" && d.order.delivery_fee > 0 && (
                <div className="ord-item sub">
                  <span className="name">{t("ค่าส่ง")}</span>
                  <span>{baht(d.order.delivery_fee)}</span>
                </div>
              )}
              {off > 0 && (
                <div className="ord-item sub ok">
                  <span className="name">{t("ส่วนลด")}</span>
                  <span>−{baht(off)}</span>
                </div>
              )}
              {!!d.extras_total && (
                <div className="ord-item sub">
                  <span className="name">{t("สั่งเพิ่มในแชท")}</span>
                  <span>{baht(d.extras_total)}</span>
                </div>
              )}
            </>
          ) : (
            featured.item_summary && <span className="ord-sum">{itemsText(featured.item_summary)}</span>
          )}
          <div className="ord-total">
            <span>{t("รวม")}</span>
            <span>{baht(d ? d.order.total + (d.extras_total ?? 0) : featured.total)}</span>
          </div>
        </div>

        <div className="ord-actions">
          <Link href={`/chat/${featured.id}`} className="ord-btn">
            {t("แชทกับร้าน")}
            {!!d?.chat_unread && (
              <span className="ord-unread" aria-label={t("{0} ข้อความใหม่", { 0: d.chat_unread })}>
                {d.chat_unread}
              </span>
            )}
          </Link>
          <Link href={`/o/${featured.id}`} className="ord-btn dark">
            {t("ดูรายละเอียด")}
          </Link>
        </div>
      </article>
    );
  }

  return (
    <div className="phone ord-page">
      <PageHead title={t("ออเดอร์ของฉัน")} />
      <div className="phone-body ord-body">
        <ErrorBox message={error} />
        {!orders && !error && <SkeletonList label={t("กำลังโหลด…")} />}
        {orders?.length === 0 && (
          <EmptyState icon={BAG_ICON} title={t("ยังไม่มีออเดอร์")} sub={t("หิวแล้วเลือกร้านแถวมอได้เลย")}>
            <Link href="/" className="btn primary sm">
              {t("เลือกร้าน")}
            </Link>
          </EmptyState>
        )}

        {!!orders?.length && (
          <section className="ord-section" aria-labelledby="ord-active-h">
            <h2 id="ord-active-h" className="ord-h">
              {active.length ? t("กำลังดำเนินการ · {0}", { 0: active.length }) : t("กำลังดำเนินการ")}
            </h2>
            {!active.length && <p className="ord-none">{t("ไม่มีออเดอร์ที่กำลังดำเนินการ")}</p>}
            {featuredCard}
            {others.map((o, i) => {
              const paying = PAYING.includes(o.status);
              const p = pill(o);
              const items = itemsText(o.item_summary);
              const extra = o.method === "pickup" && o.status === "ready" && o.pickup_code ? t("รหัส {0}", { 0: o.pickup_code }) : items || "";
              return (
                <div key={o.id} className={`ord-mini${warm ? "" : " an-up"}${paying ? " pay" : ""}`} style={warm ? undefined : stagger(i + 1)}>
                  <Avatar name={o.shop_name} size={40} />
                  <Link href={`/o/${o.id}`} className="ord-mini-text">
                    <strong>
                      {o.shop_name} · {baht(o.total)}
                    </strong>
                    <span className={`sub tone-${paying ? "pay" : p.tone || "plain"}`}>
                      {p.text}
                      {extra ? ` · ${extra}` : ""}
                    </span>
                  </Link>
                  <Link href={`/o/${o.id}`} className={paying ? "ord-pay" : "ord-go"} aria-label={`${action(o)} · ${o.shop_name}`}>
                    {action(o)}
                  </Link>
                </div>
              );
            })}
          </section>
        )}

        {past.length > 0 && (
          <section className="ord-section" aria-labelledby="ord-past-h">
            <div className="ord-past-head">
              <h2 id="ord-past-h" className="ord-h">
                {t("ก่อนหน้า")}
              </h2>
              <Link href="/account/history" className="ord-all">
                {t("ดูทั้งหมด")}
              </Link>
            </div>
            <ul className="ord-past">
              {past.slice(0, PAST_SHOWN).map((o, i) => {
                const done = o.status === "completed";
                const p = pill(o);
                const detailText = done ? itemsText(o.item_summary) : o.reject_reason || STATUS_TH[o.status];
                const canReview = done && nowSec - o.created_at < REVIEW_SEC;
                return (
                  <li key={o.id} className={`ord-row${warm ? "" : " an-up"}`} style={warm ? undefined : stagger(i)}>
                    <Link href={`/o/${o.id}`} className="ord-row-main">
                      <Avatar name={o.shop_name} size={44} />
                      <span className="ord-row-text">
                        <strong>{o.shop_name}</strong>
                        {detailText && <span className="items">{detailText}</span>}
                        <span className="meta">
                          {dayText(o.created_at)} · {baht(o.total)}
                          {(!done || o.refund_status) && <span className={`tag tone-${p.tone || "plain"}`}>{p.text}</span>}
                        </span>
                      </span>
                    </Link>
                    <span className="ord-row-side">
                      <button
                        type="button"
                        className="ord-again"
                        disabled={busy === o.id}
                        aria-label={t("สั่งอีกครั้งจาก {0}", { 0: o.shop_name })}
                        onClick={() => again(o.id)}
                      >
                        {t("สั่งอีกครั้ง")}
                      </button>
                      {canReview && (
                        <Link href={`/o/${o.id}`} className="ord-review">
                          {t("ให้คะแนน")}
                        </Link>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
      <TabBar active="orders" />
    </div>
  );
}

const BAG_ICON = (
  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
    <path d="M5 8h14l-1 12H6L5 8zM9 8V6a3 3 0 0 1 6 0v2" />
  </svg>
);
