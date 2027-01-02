/** ออเดอร์บนจอกว้าง (แบบ C2-Ready · C2-Delivering): รายการ | สถานะ | แผนที่หรือแชท · ยังไม่จ่าย = หน้าจ่ายเงินเต็มจอ (WidePay) */
import { DeliveredPhoto } from "@/features/customer/components/DeliveredPhoto.tsx";
import { PayRest } from "@/features/customer/components/PayRest.tsx";
import { waitText } from "@/lib/duration.ts";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, navigate } from "@/app/router.tsx";
import { api, baht, METHOD_TH, STATUS_TH, timeTH } from "@/lib/api.ts";
import { locale, t } from "@/lib/i18n.ts";
import { toast, usePrevious } from "@/lib/motion.tsx";
import { usePolling } from "@/lib/polling.ts";
import { useChatSocket } from "@/lib/chat-socket.ts";
import { aheadText, queueLabel, slotText } from "@/lib/queue-text.ts";
import { fetchRecent, last } from "@/lib/recent.ts";
import { orderOnce, setPaying } from "@/lib/resume.ts";
import { useReplySound } from "@/lib/reply-sound.ts";
import { customerSound } from "@/lib/sound.ts";
import { PressLabel, usePress } from "@/lib/transitions.tsx";
import { statusSound } from "@shared/order-sounds.ts";
import { PROBLEM_WINDOW_DAYS } from "@shared/problems.ts";
import { ChatPanel } from "@/components/ChatPanel.tsx";
import { DisputeConsent } from "@/components/DisputeConsent.tsx";
import { TwoPinMap } from "@/components/MapPicker.tsx";
import { PushCard } from "@/components/PushCard.tsx";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import OrderPage, { SLIP_SLOW_MIN, TableRounds, type OrderData } from "@/features/customer/pages/OrderPage.tsx";
import { OrderLines, pointsOf } from "./OrderLines.tsx";
import { WideFrame } from "./WideFrame.tsx";
import { WidePay } from "./WidePay.tsx";
import { Mark, Pinto, WideIcon } from "./kit.tsx";

type Row = { id: string; code: string; status: string; method: string; total: number; shop_name: string; created_at: number; refund_status?: string | null };

const DONE = ["completed", "cancelled", "rejected"];
const UNPAID = ["pending_payment", "awaiting_slip"];
const ARRIVED = ["ready", "delivered", "served"];
/** เปิดมาเจอใบที่ใกล้ได้ของที่สุดก่อน */
const RANK = ["ready", "delivered", "served", "delivering", "preparing", "slip_review"];

/** ออเดอร์ 1 ใบ โหลดซ้ำทุก 6 วินาทีจนจบ */
function useOrder(id: string | undefined) {
  const [data, setData] = useState<OrderData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const now = useRef(id);
  now.current = id;
  const load = useCallback(async () => {
    if (!id) return;
    try {
      const d = await orderOnce<OrderData>(`/orders/${id}`);
      if (now.current === id) (setData(d), setError(null));
    } catch (e: any) {
      if (now.current === id) setError(e.message);
    }
  }, [id]);
  useEffect(() => {
    setData(null);
    setError(null);
    void load();
  }, [load]);
  const mine = data?.order.id === id ? data : null;
  const active = !!id && !(mine && DONE.includes(mine.order.status) && (!mine.refund || mine.refund.status === "done"));
  const socket = useChatSocket(`/orders/${encodeURIComponent(id ?? "")}/ws`, active && !!mine, (ev) => ev.t === "changed" && void load());
  usePolling(load, socket.connected ? 30_000 : 6000, active);
  return { data: mine, error: mine ? null : error, load };
}

export default function WideOrders({ path, orderId }: { path: string; orderId?: string }) {
  const [rows, setRows] = useState<Row[] | null>(() => last<{ orders: Row[] }>("/orders")?.orders ?? null);
  const [listError, setListError] = useState<string | null>(null);
  const loadRows = useCallback(
    () =>
      fetchRecent<{ orders: Row[] }>("/orders")
        .then((r) => (setRows(r.orders), setListError(null)))
        .catch((e) => setListError(e.message)),
    []
  );
  useEffect(() => {
    void loadRows();
  }, [loadRows]);
  usePolling(loadRows, 15_000);
  const best = RANK.map((s) => rows?.find((o) => o.status === s)).find(Boolean) ?? rows?.find((o) => !UNPAID.includes(o.status));
  // เลือกให้ครั้งแรกครั้งเดียว สถานะเปลี่ยนทีหลังไม่สลับใบเอง
  const auto = useRef<string | undefined>(undefined);
  if (!auto.current || !rows?.some((o) => o.id === auto.current)) auto.current = best?.id;
  const id = orderId ?? auto.current;
  const { data, error, load } = useOrder(id);
  const status = data?.order.status ?? rows?.find((o) => o.id === id)?.status;
  const paying = !!status && UNPAID.includes(status);

  useEffect(() => {
    if (data) void loadRows();
  }, [data?.order.status]);
  // เสียงเดียวกับหน้าออเดอร์บนมือถือ · สลับไปดูใบอื่นไม่นับว่าสถานะเปลี่ยน
  const heard = useRef<{ id: string; status: string } | null>(null);
  useEffect(() => {
    if (!data) return;
    const { id: at, status: next } = data.order;
    const s = heard.current?.id === at ? statusSound(heard.current.status, next) : null;
    heard.current = { id: at, status: next };
    if (s) customerSound(s);
  }, [data?.order.id, data?.order.status]);
  // ยังรอจ่าย = จำหน้านี้ไว้ สลับไปแอปธนาคารแล้วกลับมายังอยู่หน้าเดิม
  useEffect(() => {
    if (!orderId || !data) return;
    setPaying(orderId, paying);
    return () => setPaying(orderId, false);
  }, [orderId, paying, !!data]);
  // ลิงก์เดิม /o/:id?chat (แจ้งเตือน) → ห้องแชท
  useEffect(() => {
    if (!orderId || !new URLSearchParams(location.search).has("chat")) return;
    history.replaceState(history.state, "", `/o/${orderId}`);
    navigate(`/chat/${orderId}`);
  }, [orderId]);

  if (orderId && (paying || (!data && !error && !rows?.some((o) => o.id === orderId))))
    return (
      <WideFrame path={path} bar={false} fixed>
        {data ? <WidePay data={data} reload={load} /> : <Loading />}
      </WideFrame>
    );
  return (
    <WideFrame path={path} fixed>
      {!rows ? (
        listError ? (
          <ErrorBox message={listError} />
        ) : (
          <Loading />
        )
      ) : !rows.length ? (
        <div className="w-empty">
          <WideIcon name="bag" size={32} />
          {t("ยังไม่มีออเดอร์")}
          <Link href="/" className="w-btn ink">
            {t("เลือกร้าน")}
          </Link>
        </div>
      ) : (
        <div className="w-orders">
          <OrderList rows={rows} picked={id} />
          {data ? (
            <Stage key={data.order.id} data={data} reload={load} />
          ) : (
            <div className="w-panel w-stage">{error ? <ErrorBox message={error} /> : id ? <Loading /> : null}</div>
          )}
        </div>
      )}
    </WideFrame>
  );
}

function badge(o: Row) {
  if (o.refund_status === "done") return <Mark>{t("คืนเงินแล้ว")}</Mark>;
  if (o.refund_status) return <Mark tone="warn">{t("รอเงินคืน")}</Mark>;
  const tone = {
    pending_payment: "warn",
    awaiting_slip: "warn",
    slip_review: "warn",
    preparing: "brand",
    delivering: "brand",
    ready: "ok",
    delivered: "ok",
    served: "ok",
    cancelled: "bad",
    rejected: "bad",
  } as const;
  return <Mark tone={tone[o.status as keyof typeof tone]}>{STATUS_TH[o.status] ?? o.status}</Mark>;
}

function OrderList({ rows, picked }: { rows: Row[]; picked?: string }) {
  const now = rows.filter((o) => !DONE.includes(o.status));
  const past = rows.filter((o) => DONE.includes(o.status));
  const day = (sec: number) => new Date(sec * 1000).toLocaleDateString(locale(), { day: "numeric", month: "short" });
  const row = (o: Row, sub: string) => (
    <Link key={o.id} href={`/o/${o.id}`} className={`w-order${o.id === picked ? " on" : ""}`} aria-current={o.id === picked ? "true" : undefined}>
      <span>
        <strong>{o.shop_name}</strong>
        {badge(o)}
      </span>
      <span>{sub}</span>
    </Link>
  );
  return (
    <nav className="w-order-list" aria-label={t("ออเดอร์ของฉัน")}>
      {now.length > 0 && <h2>{t("ตอนนี้")}</h2>}
      {now.map((o) => row(o, `#${o.code} ${baht(o.total)} ${METHOD_TH[o.method]}`))}
      {past.length > 0 && <h2>{t("ก่อนหน้านี้")}</h2>}
      {past.map((o) => row(o, `${day(o.created_at)} ${baht(o.total)}`))}
    </nav>
  );
}

function Stage({ data, reload }: { data: OrderData; reload: () => Promise<void> }) {
  const { order: o, shop } = data;
  const p = pointsOf(data);
  const unread = data.chat_unread ?? 0;
  const before = usePrevious(unread);
  // ร้านตอบแชทตอนไม่ได้เปิดแชทอยู่
  useEffect(() => {
    if (before == null || unread <= before || o.status === "delivering") return;
    toast(t("ร้านตอบแชทแล้ว"), { top: true, title: shop.name, action: { label: t("เปิดแชท"), run: () => navigate(`/chat/${o.id}`) } });
  }, [unread]);

  // จบแล้วหรือรอเงินคืน: หน้าออเดอร์เดิม (รีวิว สั่งซ้ำ ใบเสร็จ เงินคืน)
  if (DONE.includes(o.status) || data.refund)
    return (
      <section className="w-panel w-stage w-plain">
        <OrderPage orderId={o.id} />
      </section>
    );
  const map = o.status === "delivering" && (p.shop || p.home);
  return (
    <>
      <section className={`w-panel w-stage${ARRIVED.includes(o.status) ? " ready" : map ? " map" : ""}`}>
        {map ? <Delivering data={data} /> : ARRIVED.includes(o.status) ? <Ready data={data} reload={reload} /> : <Cooking data={data} reload={reload} />}
      </section>
      <section className="w-panel w-side">{o.status === "delivering" ? <SideChat data={data} /> : <SideShop data={data} />}</section>
    </>
  );
}

function Delivering({ data }: { data: OrderData }) {
  const p = pointsOf(data);
  const left = data.order.ready_at;
  return (
    <>
      <TwoPinMap shop={p.shop} home={p.home} bottom={130} />
      <div className="w-float" role="status">
        <Pinto level={3} />
        <span className="txt">
          <strong>{data.order.arrived_at ? t("คนส่งมาถึงแล้ว") : t("ร้านกำลังไปส่ง")}</strong>
          {data.order.arrived_at ? <span>{t("ออกมารับได้เลย")}</span> : data.order.delivery_note && <span>{data.order.delivery_note}</span>}
        </span>
        {left && (
          <span className="eta">
            <span>{t("ออกจากร้าน")}</span>
            <strong>{timeTH(left)}</strong>
          </span>
        )}
      </div>
    </>
  );
}

/** อาหารพร้อม: รหัสรับตัวใหญ่ ยื่นจอให้ร้านดูได้ */
function Ready({ data, reload }: { data: OrderData; reload: () => Promise<void> }) {
  const { order: o, queue } = data;
  const press = usePress();
  const [error, setError] = useState<string | null>(null);
  async function received() {
    setError(null);
    try {
      if (await press.run(() => api(`/orders/${o.id}/received`, { method: "POST" }))) await reload();
    } catch (e: any) {
      setError(e.message);
    }
  }
  const code = o.status === "ready" ? o.pickup_code : null;
  return (
    <>
      <div className="w-ready" role="status">
        <Pinto level={3} color="#fff" mark="#fff" className="art" />
        <h1>{o.status === "ready" ? t("อาหารพร้อมแล้ว") : o.status === "served" ? t("เสิร์ฟแล้ว") : t("ส่งถึงแล้ว")}</h1>
        {code ? (
          <>
            <span className="sub">{t("บอกรหัสนี้ที่หน้าร้าน")}</span>
            <strong className="code" aria-label={t("รหัสรับ {0}", { 0: code.split("").join(" ") })}>
              {code}
            </strong>
          </>
        ) : (
          <span className="sub">
            {o.status === "delivered" ? o.delivery_note || t("ลองดูที่จุดส่งได้เลย") : o.table_label ? t("โต๊ะ {0}", { 0: o.table_label }) : t("ทานให้อร่อย")}
          </span>
        )}
        <DeliveredPhoto order={o} />
        {queue && (
          <span className="q">
            {t("คิว {0}", { 0: queueLabel(queue.no) })} {o.status === "ready" && t("ถึงคิวคุณแล้ว")}
          </span>
        )}
      </div>
      {error && <span className="err">{error}</span>}
      <div className="w-ready-acts">
        <button type="button" className="w-btn white" aria-busy={press.state !== "idle"} onClick={received}>
          <PressLabel state={press.state} busyText={t("กำลังบันทึก…")}>
            {t("ได้รับอาหารแล้ว")}
          </PressLabel>
        </button>
        <Link href={`/o/${o.id}/problem`} className="w-btn glass">
          {t("มีปัญหา")}
        </Link>
      </div>
    </>
  );
}

/** รอร้านตรวจสลิป หรือกำลังทำ */
function Cooking({ data, reload }: { data: OrderData; reload: () => unknown }) {
  const { order: o, queue: q } = data;
  const slip = o.status === "slip_review";
  const slow = slip && (q?.slip_wait_min ?? 0) >= SLIP_SLOW_MIN;
  const rest = slip ? o.slip_check?.rest : undefined;
  const short = slip && !rest && o.slip_check?.amount_match === false && o.slip_check.amount_read != null;
  const line = slip
    ? [
        o.total === 0 ? t("ออเดอร์ฟรี รอร้านรับออเดอร์") : o.slip_check?.auto_passed ? t("สลิปผ่านแล้ว รอร้านรับออเดอร์") : t("ร้านกำลังเช็กยอดเงิน"),
        !!q?.slip_wait_min && t("ส่งมาแล้ว {0}", { 0: waitText(q.slip_wait_min ?? 0) }),
      ]
    : o.pickup_at
      ? [t("นัดรับ {0}", { 0: slotText(o.pickup_at) })]
      : [o.status === "delivering" ? o.ready_at && t("ออกจากร้าน {0} น.", { 0: timeTH(o.ready_at) }) : q && aheadText(q)];
  return (
    <div className="w-cook">
      <Pinto level={slip ? 1 : 2} className="art" />
      <h1>{slip ? t("รอร้านรับ") : o.status === "delivering" ? (o.arrived_at ? t("คนส่งมาถึงแล้ว") : t("ร้านกำลังไปส่ง")) : t("ร้านกำลังทำ")}</h1>
      {q && (
        <span className="q">
          <span>{t("เลขคิวของคุณ")}</span>
          <strong>{queueLabel(q.no)}</strong>
        </span>
      )}
      <strong role="status">{line.filter(Boolean).join(" ")}</strong>
      {o.method === "pickup" && o.pickup_code && <span className="muted">{t("รหัสรับ {0}", { 0: o.pickup_code })}</span>}
      {rest && (
        <PayRest
          orderId={o.id}
          rest={rest}
          promptpayName={data.shop.promptpay_name}
          to={data.pay_to}
          shopName={data.shop.name}
          code={data.order.code}
          onDone={reload}
        />
      )}
      {short && (
        <div className="w-note">
          {t("ยอดในสลิปไม่ตรงกับยอดออเดอร์")} {t("สลิป {0} ต้องจ่าย {1}", { 0: baht(o.slip_check!.amount_read!), 1: baht(o.total) })}
        </div>
      )}
      {slow && <div className="w-note">{t("ร้านยังไม่ได้ตรวจสลิป เราแจ้งเตือนร้านซ้ำให้แล้ว")}</div>}
      <DisputeConsent orderId={o.id} />
      <PushCard purpose={t("รู้ทันทีเมื่ออาหารเสร็จหรือร้านตอบแชท")} compact />
      {o.method === "dinein" && (data.rounds?.length ?? 0) > 0 && <TableRounds data={data} />}
      {slip && o.pay_method !== "payshop" ? (
        <Link href={`/o/${o.id}/cancel`} className="w-link bad">
          {o.total === 0 ? t("ยกเลิกออเดอร์") : t("ยกเลิกและขอเงินคืน")}
        </Link>
      ) : (
        <span className="small muted">{t("ถ้าอยากเปลี่ยนหรือยกเลิก คุยกับร้านในแชทได้")}</span>
      )}
    </div>
  );
}

function SideChat({ data }: { data: OrderData }) {
  const { order: o, shop } = data;
  const heard = useReplySound(o.id);
  return (
    <>
      <div className="w-side-head">
        <h2>{t("แชทกับร้าน")}</h2>
        <Link href={`/chat/${o.id}`} className="w-round s44" aria-label={t("เปิดห้องแชท")}>
          <WideIcon name="more" />
        </Link>
        {shop.phone && (
          <a className="w-round s44" href={`tel:${shop.phone}`} aria-label={t("โทรหาร้าน")}>
            <WideIcon name="phone" />
          </a>
        )}
      </div>
      <ChatPanel
        orderId={o.id}
        peerName={shop.name}
        shopId={shop.id}
        onData={heard}
        fill
        bare
        foot={
          <div className="w-side-lines">
            <OrderLines data={data} />
          </div>
        }
      />
    </>
  );
}

function SideShop({ data }: { data: OrderData }) {
  const { order: o, shop } = data;
  const p = pointsOf(data);
  const place =
    o.method === "delivery"
      ? [t("ส่งที่ {0}", { 0: o.delivery_note || t("จุดที่ปักหมุดไว้") }), o.distance_m != null && t("{0} กม.", { 0: (o.distance_m / 1000).toFixed(1) })]
          .filter(Boolean)
          .join(" ")
      : o.table_label
        ? t("กินที่ร้าน โต๊ะ {0}", { 0: o.table_label })
        : METHOD_TH[o.method];
  const canReport = Date.now() / 1000 - o.created_at <= PROBLEM_WINDOW_DAYS * 86400;
  return (
    <div className="w-side-body">
      <TwoPinMap shop={p.shop} home={p.home} className="w-side-map" />
      <div>
        <h2>{shop.name}</h2>
        <span className="muted">{place}</span>
      </div>
      {o.method !== "delivery" && p.shop && (
        <a
          className="w-btn ink"
          href={`https://www.google.com/maps/dir/?api=1&destination=${p.shop.lat},${p.shop.lng}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          <WideIcon name="nav" /> {t("นำทางไปร้าน")}
        </a>
      )}
      <div className="w-side-acts">
        <Link href={`/chat/${o.id}`} className="w-btn line">
          <WideIcon name="chat" /> {data.chat_unread > 0 ? t("แชท ({0})", { 0: data.chat_unread }) : t("แชท")}
        </Link>
        {shop.phone && (
          <a href={`tel:${shop.phone}`} className="w-btn line">
            <WideIcon name="phone" /> {t("โทร")}
          </a>
        )}
      </div>
      <hr />
      <OrderLines data={data} />
      {canReport && !ARRIVED.includes(o.status) && (
        <Link href={`/o/${o.id}/problem`} className="w-link soft">
          {t("แจ้งปัญหาออเดอร์นี้")}
        </Link>
      )}
    </div>
  );
}
