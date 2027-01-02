/** หน้ารายการบนมือถือ: ออเดอร์ (M-Orders, M-Past) · แชท (M-Chats) · แจ้งเตือน (M-Noti) · เหมือน iOS Views/PhoneLists.swift */
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { api, baht, METHOD_TH, STATUS_TH } from "@/lib/api.ts";
import { fetchRecent, last } from "@/lib/recent.ts";
import { usePolling } from "@/lib/polling.ts";
import { queueLabel } from "@/lib/queue-text.ts";
import { Link, navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { PushCard } from "@/components/PushCard.tsx";
import { SlideMark } from "@/lib/transitions.tsx";
import { SkeletonList } from "@/lib/motion.tsx";
import { TabBar } from "@/features/customer/components/TabBar.tsx";
import { reorder } from "@/features/customer/pages/OrderPage.tsx";
import type { Chat } from "@/features/customer/pages/ChatsPage.tsx";
import { chatEntries, type AskRow, type TeamRow } from "@/features/customer/team-row.ts";
import { LastLine } from "@/components/ChatBits.tsx";
import { getLang, locale, t } from "@/lib/i18n.ts";
import { itemsLine, useActiveOrders, UNPAID, type OrderRow } from "./orders.ts";
import {
  isToday,
  orderTitle,
  PhBar,
  PhEmpty,
  PhIcon,
  PhLoadError,
  PhThumb,
  PhTitle,
  Pinto,
  pintoTiers,
  PullPinto,
  shopPhoto,
  shortDay,
  whenText,
  type PhIconName,
} from "./kit.tsx";
import { ReviewSheet } from "./PhoneOrder.tsx";

/* ---------- ออเดอร์ ---------- */

export function PhoneOrders() {
  const { me } = useSession();
  const { rows, active, past, details, error, reload } = useActiveOrders(!!me?.user);
  // null = ยังไม่ได้เลือกเอง: มีของกำลังทำ = เปิดช่องนั้น ไม่มี = ที่ผ่านมา
  const [chosen, setChosen] = useState<"now" | "past" | null>(null);
  const [pending, setPending] = useState<Set<string>>(() => new Set());
  const [rating, setRating] = useState<OrderRow | null>(null);
  const [filling, setFilling] = useState<string | null>(null);
  const [bad, setBad] = useState<string | null>(null);
  const tab = chosen ?? (!active.length && past.length ? "past" : "now");
  const userId = me?.user?.id;
  const loadPending = useCallback(
    () =>
      api<{ pending: { order_id: string }[] }>("/account/reviews").then(
        (r) => setPending(new Set(r.pending.map((p) => p.order_id))),
        () => {}
      ),
    []
  );
  useEffect(() => {
    if (me && !me.user) navigate("/login?next=/orders", true);
  }, [me]);
  const firstId = rows?.[0]?.id;
  // รอรายการออเดอร์มาก่อนแล้วถามรอบเดียว (ไม่มีออเดอร์ = ไม่มีอะไรให้รีวิว)
  useEffect(() => {
    if (userId && firstId && !rating) loadPending();
  }, [userId, firstId, rating, loadPending]);
  async function again(id: string) {
    setFilling(id);
    setBad(null);
    try {
      reorder(await api(`/orders/${id}`));
    } catch (e: any) {
      setBad(e.message);
      setFilling(null);
    }
  }
  return (
    <div className="phone ph">
      <PullPinto onRefresh={() => Promise.all([reload(), loadPending()])}>
        <PhTitle title={t("ออเดอร์")} />
        <div className="phone-body">
          <div className="seg-tabs slide ph-seg" role="tablist" aria-label={t("ออเดอร์")}>
            <SlideMark on={tab} />
            <button role="tab" aria-selected={tab === "now"} className={tab === "now" ? "on" : ""} onClick={() => setChosen("now")}>
              {active.length ? t("กำลังทำ {0}", { 0: active.length }) : t("กำลังทำ")}
            </button>
            <button role="tab" aria-selected={tab === "past"} className={tab === "past" ? "on" : ""} onClick={() => setChosen("past")}>
              {t("ที่ผ่านมา")}
            </button>
          </div>
          {!rows && error ? <PhLoadError message={error} onRetry={reload} /> : <ErrorBox message={bad ?? error} />}
          {!rows && !error && <SkeletonList label={t("กำลังโหลดออเดอร์")} />}
          {rows &&
            tab === "now" &&
            (active.length ? (
              active.map((o) => <ActiveCard key={o.id} o={o} d={details[o.id]} />)
            ) : (
              <PhEmpty title={t("ยังไม่มีออเดอร์ที่กำลังทำ")} sub={t("สั่งแล้วดูได้ที่นี่ว่าร้านทำถึงไหน")}>
                <Link href="/" className="ph-btn ink s50">
                  {t("เลือกร้าน")}
                </Link>
              </PhEmpty>
            ))}
          {rows &&
            tab === "past" &&
            (past.length ? (
              <>
                {pastGroups(past).map(([title, rows]) => (
                  <section key={title || "todo"}>
                    {title && <h2 className="ph-sec">{title}</h2>}
                    <div className="ph-pasts">
                      {rows.map((o) => (
                        <PastCard key={o.id} o={o} canRate={pending.has(o.id)} filling={filling} onRate={() => setRating(o)} onAgain={() => again(o.id)} />
                      ))}
                    </div>
                  </section>
                ))}
                <Link href="/account/history" className="ph-link">
                  {t("ค้นหาในประวัติทั้งหมด")}
                </Link>
              </>
            ) : (
              <PhEmpty title={t("ยังไม่มีออเดอร์ที่ผ่านมา")} sub={t("ออเดอร์ที่รับแล้วจะมาอยู่ตรงนี้")} />
            ))}
        </div>
      </PullPinto>
      <TabBar active="orders" />
      {rating && <ReviewSheet orderId={rating.id} shopName={rating.shop_name} onClose={() => setRating(null)} />}
    </div>
  );
}

/** การ์ดออเดอร์ที่ยังไม่จบ */
function ActiveCard({ o, d }: { o: OrderRow; d: ReturnType<typeof useActiveOrders>["details"][string] | undefined }) {
  const no = d?.queue?.no ?? o.queue_no;
  const pair = (a: string, b: string) => (
    <span className="pair">
      <small>{a}</small>
      <strong>{b}</strong>
    </span>
  );
  return (
    <Link href={`/o/${o.id}`} className="ph-active">
      <span className="top">
        <Pinto height={73} tiers={pintoTiers(o.status)} />
        <span className="txt">
          <strong>{orderTitle(o.status, o.method)}</strong>
          <span>{[o.shop_name, no != null && t("คิว {0}", { 0: queueLabel(no) })].filter(Boolean).join(" ")}</span>
        </span>
        {UNPAID.includes(o.status) ? (
          <span className="ph-pill go">{t("จ่ายเงิน")}</span>
        ) : o.status === "slip_review" ? (
          <span className="ph-pill ok">{d?.order.pay_method === "payshop" ? t("แจ้งจ่ายแล้ว") : t("จ่ายแล้ว")}</span>
        ) : o.status === "ready" && o.method === "pickup" && o.pickup_code ? (
          pair(t("รหัสรับ"), o.pickup_code)
        ) : o.status === "preparing" && d?.queue ? (
          d.queue.ahead ? (
            <span className="ph-pill wait">{t("รออีก {0} คิว", { 0: d.queue.ahead })}</span>
          ) : (
            <span className="ph-pill ok">{t("คิวถัดไป")}</span>
          )
        ) : null}
      </span>
      <span className="end">
        <span>{itemsLine(o) || `#${o.code}`}</span>
        <strong>{baht(o.total)}</strong>
      </span>
    </Link>
  );
}

/** ที่ผ่านมา: เรื่องเงินที่รอเราทำอยู่บนสุด แล้วแบ่งตามเดือน */
function pastGroups(past: OrderRow[]): [string, OrderRow[]][] {
  const waits = (o: OrderRow) => o.refund_status === "awaiting_info" || o.refund_status === "sent";
  const now = new Date();
  const months = new Map<string, OrderRow[]>();
  for (const o of past) {
    if (waits(o)) continue;
    const d = new Date(o.created_at * 1000);
    const sameYear = d.getFullYear() === now.getFullYear();
    const title =
      sameYear && d.getMonth() === now.getMonth()
        ? t("เดือนนี้")
        : d.toLocaleDateString(locale(), sameYear || now.getTime() - d.getTime() < 300 * 86400_000 ? { month: "long" } : { month: "long", year: "numeric" });
    months.set(title, [...(months.get(title) ?? []), o]);
  }
  const first = past.filter(waits);
  return [...(first.length ? ([["", first]] as [string, OrderRow[]][]) : []), ...months];
}

/** สถานะของออเดอร์ที่จบแล้ว: เรื่องเงินคืนก่อน ไม่มีก็บอกวิธีรับ */
function pastWords(o: OrderRow): string {
  if (o.refund_status === "awaiting_info") return t("ร้านยกเลิก");
  if (o.refund_status === "awaiting_transfer") return t("รอร้านคืนเงิน");
  if (o.refund_status === "sent") return t("ร้านแจ้งว่าคืนแล้ว");
  if (o.refund_status === "done") return t("คืนเงินแล้ว");
  if (o.refund_status === "disputed") return t("ทีมงานกำลังตรวจเรื่องคืนเงิน");
  return o.status === "completed" ? (METHOD_TH[o.method] ?? o.method) : (STATUS_TH[o.status] ?? o.status);
}

function PastCard({
  o,
  canRate,
  filling,
  onRate,
  onAgain,
}: {
  o: OrderRow;
  canRate: boolean;
  filling: string | null;
  onRate: () => void;
  onAgain: () => void;
}) {
  const refund = o.refund_status === "awaiting_info" || o.refund_status === "sent";
  return (
    <div className="ph-past">
      <Link href={`/o/${o.id}`} className="main">
        <PhThumb src={shopPhoto(o.shop_id)} size={60} />
        <span className="txt">
          <span className="line">
            <strong>{o.shop_name}</strong>
            <b>{baht(o.total)}</b>
          </span>
          <span className="say">{itemsLine(o) || `#${o.code}`}</span>
          <small>
            {shortDay(o.created_at)} · {pastWords(o)}
          </small>
        </span>
      </Link>
      <div className="end">
        {refund ? (
          <span className="ph-link still">{o.refund_status === "sent" ? t("เช็กบัญชีก่อนยืนยัน") : t("รอเลขบัญชีของคุณ")}</span>
        ) : o.my_rating ? (
          <span className="stars" role="img" aria-label={t("คุณให้ {0} ดาว", { 0: o.my_rating })}>
            {"★".repeat(o.my_rating)}
          </span>
        ) : canRate ? (
          <button type="button" className="ph-link" disabled={filling !== null} onClick={onRate} aria-label={t("ให้คะแนน {0}", { 0: o.shop_name })}>
            {t("ให้คะแนน")}
          </button>
        ) : (
          <span />
        )}
        {refund ? (
          <Link href={`/o/${o.id}`} className="ph-btn primary s40">
            {o.refund_status === "sent" ? t("ยืนยัน") : t("รับเงินคืน")}
          </Link>
        ) : (
          <button
            type="button"
            className="ph-btn soft s40"
            disabled={filling !== null}
            onClick={onAgain}
            aria-label={t("สั่งเหมือนเดิมจาก {0}", { 0: o.shop_name })}
          >
            {filling === o.id ? t("กำลังใส่…") : t("สั่งเหมือนเดิม")}
          </button>
        )}
      </div>
    </div>
  );
}

/* ---------- แชท ---------- */

export function PhoneChats({
  chats,
  asks,
  team,
  error,
  reload,
}: {
  chats: Chat[] | null;
  asks: AskRow[];
  team: TeamRow | null;
  error: string | null;
  reload: () => Promise<unknown>;
}) {
  const row = (key: string, href: string, photo: string | null, name: string, at: number | null, say: ReactNode, unread: number, state?: string) => (
    <Link key={key} href={href} className={`ph-chat${unread ? " new" : ""}`}>
      <PhThumb src={photo} size={50} round />
      <span className="txt">
        <span className="line">
          <strong>{name}</strong>
          {at != null && <time>{whenText(at)}</time>}
        </span>
        <span className="say">{say}</span>
        {state && <small className="state">{state}</small>}
      </span>
      {unread > 0 && (
        <span className="ph-count">
          <span aria-hidden="true">{unread > 99 ? "99+" : unread}</span>
          <span className="sr-only">{t("ยังไม่อ่าน {0}", { 0: unread })}</span>
        </span>
      )}
    </Link>
  );
  const rows = chatEntries(chats ?? [], asks, team).map(({ chat: c, ask: a }) =>
    c
      ? row(
          c.order_id,
          `/chat/${c.order_id}`,
          shopPhoto(c.shop_id),
          c.shop_name,
          c.last_at ?? c.created_at,
          c.last_body ? <LastLine last={{ body: c.last_body, mine: c.last_mine, read: c.last_read }} peer={t("ร้าน")} /> : t("แตะเพื่อทักร้าน"),
          c.unread,
          t("ออเดอร์ #{0} {1}", { 0: c.code, 1: STATUS_TH[c.status] ?? c.status })
        )
      : a
        ? row(
            `ask-${a.shop_id}`,
            `/s/${a.shop_id}/ask`,
            shopPhoto(a.shop_id),
            a.shop_name,
            a.last_at,
            a.last && <LastLine last={a.last} peer={t("ร้าน")} />,
            a.unread,
            t("ยังไม่ได้สั่ง")
          )
        : row(
            "team",
            "/chat/team",
            null,
            t("ทีมงานกินแถวนี้"),
            team?.last?.at ?? null,
            team?.last ? <LastLine last={team.last} peer={t("ทีมงาน")} /> : t("มีปัญหาหรือสงสัยอะไร ทักทีมงานได้"),
            team?.unread ?? 0
          )
  );
  return (
    <div className="phone ph">
      <PullPinto onRefresh={reload}>
        <PhTitle title={t("แชท")} />
        <div className="phone-body">
          {!chats && error ? <PhLoadError message={error} onRetry={reload} /> : <ErrorBox message={error} />}
          {!chats && !error && <SkeletonList label={t("กำลังโหลดแชท")} />}
          {chats?.length === 0 && !asks.length && (
            <PhEmpty
              title={t("ยังไม่มีแชท")}
              sub={t("ทักถามร้านก่อนสั่ง หรือสั่งแล้วคุยกับร้านได้ที่นี่")}
              art={
                <span className="ph-empty-ic">
                  <PhIcon name="chat" size={38} />
                </span>
              }
            >
              <Link href="/" className="ph-btn primary s50">
                {t("ดูร้านแถวนี้")}
              </Link>
            </PhEmpty>
          )}
          {chats && <div className="ph-group">{rows}</div>}
          {!!(chats?.length || asks.length) && <p className="ph-small center">{t("ออเดอร์จบแล้วคุยต่อได้ 24 ชั่วโมง แล้วแชทลบเอง · ถามก่อนสั่งลบเมื่อเงียบ 3 วัน")}</p>}
        </div>
      </PullPinto>
      <TabBar active="chats" />
    </div>
  );
}

/* ---------- แจ้งเตือน ---------- */

type Noti = { id: string; kind: string; title: string; body: string; url: string; created_at: number; read: boolean; shop_id?: string | null };
type NotiList = { notifications: Noti[]; days: number };

/** ไอคอนตามเรื่อง · ไม่มีในนี้ = ปิ่นโต (เรื่องอาหารของออเดอร์) */
const NOTI_ICON: Record<string, [PhIconName, string]> = {
  chat: ["chat", ""],
  team_chat: ["chat", ""],
  slip_passed: ["check", "ok"],
  refund_sent: ["undo", ""],
  order_completed: ["check", "ok"],
  order_cancelled: ["undo", ""],
  order_rejected: ["undo", ""],
  review_ask: ["star", "warn"],
  fav_open: ["heart", "brand"],
  broadcast: ["tag", "brand"],
  promo: ["tag", "brand"],
};

export function PhoneNotifications() {
  const { me, reload: reloadMe } = useSession();
  const path = `/notifications?lang=${getLang()}`;
  const [data, setData] = useState<NotiList | null>(() => last<NotiList>(path));
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(
    () =>
      fetchRecent<NotiList>(path).then(
        (r) => (setData(r), setError(null)),
        (e) => setError(e.message)
      ),
    [path]
  );
  const userId = me?.user?.id;
  useEffect(() => {
    if (userId) load();
  }, [userId, load]);
  usePolling(load, 30_000, !!userId);
  /** ids ว่าง = อ่านแล้วทั้งหมด */
  function markRead(ids?: string[]) {
    setData((d) => d && { ...d, notifications: d.notifications.map((n) => (!ids || ids.includes(n.id) ? { ...n, read: true } : n)) });
    api("/notifications/read", { method: "POST", json: ids ? { ids } : {} }).then(reloadMe, () => {});
  }
  const { rows: orders, reload: reloadOrders } = useActiveOrders(!!userId);
  const ready = orders?.filter((o) => o.status === "ready") ?? [];
  const refunds = orders?.filter((o) => o.refund_status === "sent" || o.refund_status === "awaiting_info") ?? [];
  const list = data?.notifications ?? null;
  const unread = !!list?.some((n) => !n.read);
  const groups = [
    [t("วันนี้"), list?.filter((n) => isToday(n.created_at)) ?? []],
    [t("ก่อนหน้านี้"), list?.filter((n) => !isToday(n.created_at)) ?? []],
  ] as const;
  return (
    <div className="phone ph">
      <PhBar
        title={t("แจ้งเตือน")}
        back={() => (history.length > 1 ? history.back() : navigate("/"))}
        right={
          <Link href="/account/notify" className="ph-round" aria-label={t("ตั้งค่าการแจ้งเตือน")}>
            <PhIcon name="filter" />
          </Link>
        }
      />
      <PullPinto onRefresh={() => Promise.all([load(), reloadOrders()])}>
        <div className="phone-body">
          <PushCard compact purpose="รับแจ้งเตือนเมื่ออาหารเสร็จ ร้านตอบแชท หรือร้านโอนเงินคืน" />
          <ErrorBox message={error} />
          {!list && !error && <SkeletonList label={t("กำลังโหลด…")} />}
          {(ready.length > 0 || refunds.length > 0) && (
            <section className="ph-wait">
              <h2 className="ph-sec">{t("รอคุณอยู่")}</h2>
              {ready.map((o) => (
                <ReadyCard key={o.id} o={o} />
              ))}
              {refunds.map((o) => (
                <div key={o.id} className="ph-group">
                  <div className="ph-noti center">
                    <NotiFace shopId={o.shop_id} icon="undo" tone="ok" />
                    <span className="txt">
                      <strong>{o.refund_status === "sent" ? t("ร้านโอนคืนแล้ว {0}", { 0: baht(o.total) }) : t("รับเงินคืน {0}", { 0: baht(o.total) })}</strong>
                      <span className="say">{o.refund_status === "sent" ? t("เช็กบัญชีก่อนแล้วกดยืนยัน") : t("บอกเลขบัญชีให้ร้านโอนคืน")}</span>
                    </span>
                    <Link href={`/o/${o.id}`} className="ph-btn soft s40">
                      {o.refund_status === "sent" ? t("ยืนยัน") : t("ใส่เลขบัญชี")}
                    </Link>
                  </div>
                </div>
              ))}
            </section>
          )}
          {list?.length === 0 && !ready.length && !refunds.length && <PhEmpty title={t("ยังไม่มีแจ้งเตือน")} sub={t("ออเดอร์ขยับเมื่อไร จะบอกที่นี่")} />}
          {groups.map(
            ([title, rows], g) =>
              rows.length > 0 && (
                <section key={title}>
                  <div className="ph-sec-line">
                    <h2 className="ph-sec">{title}</h2>
                    {unread && g === (groups[0][1].length ? 0 : 1) && (
                      <button type="button" className="ph-link" onClick={() => markRead()}>
                        {t("อ่านทั้งหมด")}
                      </button>
                    )}
                  </div>
                  <div className="ph-group">
                    {rows.map((n) => {
                      const [icon, tone] = NOTI_ICON[n.kind] ?? [null, "brand"];
                      return (
                        <Link key={n.id} href={n.url} className="ph-noti" onClick={n.read ? undefined : () => markRead([n.id])}>
                          <NotiFace shopId={n.shop_id} icon={icon} tone={tone} />
                          <span className="txt">
                            <span className="line">
                              <strong>{n.title}</strong>
                              <time>{whenText(n.created_at)}</time>
                              <i className={n.read ? "" : "on"} aria-label={n.read ? undefined : t("ยังไม่อ่าน")} role={n.read ? undefined : "img"} />
                            </span>
                            {n.body && <span className="say">{n.body}</span>}
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                </section>
              )
          )}
          {!!list?.length && data && <p className="ph-small center">{t("เก็บย้อนหลัง {0} วัน", { 0: data.days })}</p>}
        </div>
      </PullPinto>
    </div>
  );
}

/** รูปร้านกับไอคอนเล็กบอกเรื่อง · ไม่รู้ร้านหรือร้านไม่มีรูป = ไอคอนใหญ่แบบเดิม */
function NotiFace({ shopId, icon, tone }: { shopId?: string | null; icon: PhIconName | null; tone: string }) {
  const photo = shopPhoto(shopId ?? undefined);
  const mark = (size: number) => (icon ? <PhIcon name={icon} size={size} /> : <Pinto height={size + 2} />);
  if (!photo) return <span className={`ic ${tone}`}>{mark(21)}</span>;
  return (
    <span className="face">
      <PhThumb src={photo} size={48} />
      <span className={`mini ${tone}`}>{icon ? <PhIcon name={icon} size={12} width={2.4} /> : <PhIcon name="bag" size={12} width={2.4} />}</span>
    </span>
  );
}

/** อาหารพร้อมแล้ว: รหัสรับเห็นทันที ไม่ต้องเปิดออเดอร์ */
function ReadyCard({ o }: { o: OrderRow }) {
  const shop = last<{ shops: { id: string; lat?: number | null; lng?: number | null }[] }>("/shops")?.shops.find((s) => s.id === o.shop_id);
  const way =
    o.method === "pickup" && shop?.lat != null && shop.lng != null ? `https://www.google.com/maps/dir/?api=1&destination=${shop.lat},${shop.lng}` : null;
  return (
    <div className="ph-ready">
      <div className="top">
        <Pinto height={54} />
        <span className="txt">
          <strong>{t("อาหารพร้อมแล้ว")}</strong>
          <span>{o.shop_name}</span>
        </span>
        {o.method === "pickup" && o.pickup_code && (
          <span className="code">
            <small>{t("รหัสรับ")}</small>
            <b>{o.pickup_code}</b>
          </span>
        )}
      </div>
      <div className="two">
        <Link href={`/o/${o.id}`} className="ph-btn">
          {t("ดูออเดอร์")}
        </Link>
        {way && (
          <a href={way} target="_blank" rel="noopener noreferrer" className="ph-btn ghost">
            {t("นำทางไปร้าน")}
          </a>
        )}
      </div>
    </div>
  );
}
