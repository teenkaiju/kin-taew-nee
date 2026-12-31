/** หน้ารายการบนมือถือ: ออเดอร์ (M-Orders, M-Past) · แชท (M-Chats) · แจ้งเตือน (M-Noti) · เหมือน iOS Views/PhoneLists.swift */
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { api, baht, STATUS_TH } from "@/lib/api.ts";
import { fetchRecent, last } from "@/lib/recent.ts";
import { usePolling } from "@/lib/polling.ts";
import { queueLabel } from "@/lib/queue-text.ts";
import { Link, navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { ErrorBox, LoadError } from "@/components/ui.tsx";
import { PushCard } from "@/components/PushCard.tsx";
import { SlideMark } from "@/lib/transitions.tsx";
import { SkeletonList } from "@/lib/motion.tsx";
import { TabBar } from "@/features/customer/components/TabBar.tsx";
import { reorder } from "@/features/customer/pages/OrderPage.tsx";
import type { Chat } from "@/features/customer/pages/ChatsPage.tsx";
import { chatEntries, type AskRow, type TeamRow } from "@/features/customer/team-row.ts";
import { LastLine } from "@/components/ChatBits.tsx";
import { getLang, t } from "@/lib/i18n.ts";
import { itemsLine, useActiveOrders, UNPAID, type OrderRow } from "./orders.ts";
import {
  isToday,
  orderTitle,
  PhBar,
  PhEmpty,
  PhIcon,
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
          {!rows && error ? <LoadError message={error} onRetry={reload} /> : <ErrorBox message={bad ?? error} />}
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
                <div className="ph-group">
                  {past.map((o) => (
                    <PastRow key={o.id} o={o} canRate={pending.has(o.id)} filling={filling} onRate={() => setRating(o)} onAgain={() => again(o.id)} />
                  ))}
                </div>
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
            pair(t("ก่อนหน้าคุณ"), t("{0} คิว", { 0: d.queue.ahead }))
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

/** สถานะเงินของออเดอร์ที่จบแล้ว */
function pastWords(o: OrderRow): string {
  const sum = baht(o.total);
  if (o.refund_status === "awaiting_info") return t("ยกเลิก รอเลขบัญชีรับเงินคืน");
  if (o.refund_status === "awaiting_transfer") return t("รอร้านคืนเงิน {0}", { 0: sum });
  if (o.refund_status === "sent") return t("ร้านแจ้งว่าคืนแล้ว {0}", { 0: sum });
  if (o.refund_status === "done") return t("คืนเงินแล้ว {0}", { 0: sum });
  if (o.refund_status === "disputed") return t("ทีมงานกำลังตรวจเรื่องคืนเงิน");
  return o.status === "completed" ? sum : `${STATUS_TH[o.status] ?? o.status} ${sum}`;
}

function PastRow({ o, canRate, filling, onRate, onAgain }: { o: OrderRow; canRate: boolean; filling: string | null; onRate: () => void; onAgain: () => void }) {
  const small = (label: string, run: () => void) => (
    <button type="button" className="ph-btn soft s40" disabled={filling !== null} onClick={run} aria-label={`${label} ${o.shop_name}`}>
      {label}
    </button>
  );
  return (
    <div className="ph-past">
      <Link href={`/o/${o.id}`} className="main">
        <PhThumb src={shopPhoto(o.shop_id)} size={52} />
        <span className="txt">
          <strong>{o.shop_name}</strong>
          <span>
            {shortDay(o.created_at)} {pastWords(o)}
          </span>
        </span>
      </Link>
      {o.refund_status === "awaiting_info"
        ? small(t("รับเงินคืน"), () => navigate(`/o/${o.id}`))
        : o.status === "completed" && canRate
          ? small(t("ให้คะแนน"), onRate)
          : small(filling === o.id ? t("กำลังใส่…") : t("สั่งอีก"), onAgain)}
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
  const row = (key: string, href: string, photo: string | null, name: string, at: number | null, say: ReactNode, unread: number, tag?: string) => (
    <Link key={key} href={href} className={`ph-chat${unread ? " new" : ""}`}>
      <PhThumb src={photo} size={50} round />
      <span className="txt">
        <span className="line">
          <strong>{name}</strong>
          {tag && <span className="ph-tag">{tag}</span>}
          {at != null && <time>{whenText(at)}</time>}
        </span>
        <span className="say">{say}</span>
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
          `#${c.code}`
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
            t("ยังไม่สั่ง")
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
          {!chats && error ? <LoadError message={error} onRetry={reload} /> : <ErrorBox message={error} />}
          {!chats && !error && <SkeletonList label={t("กำลังโหลดแชท")} />}
          {chats?.length === 0 && !asks.length && (
            <PhEmpty title={t("ยังไม่มีแชท")} sub={t("สั่งอาหารแล้วคุยกับร้านได้ที่นี่ เช่น ขอไม่ใส่ผัก หรือบอกว่าใกล้ถึงแล้ว")}>
              <Link href="/" className="ph-btn ink s50">
                {t("เลือกร้าน")}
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

type Noti = { id: string; kind: string; title: string; body: string; url: string; created_at: number; read: boolean };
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
  const list = data?.notifications ?? null;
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
          list?.some((n) => !n.read) ? (
            <button type="button" className="ph-link bar" onClick={() => markRead()}>
              {t("อ่านหมด")}
            </button>
          ) : null
        }
      />
      <PullPinto onRefresh={load}>
        <div className="phone-body">
          <PushCard compact purpose="รับแจ้งเตือนเมื่ออาหารเสร็จ ร้านตอบแชท หรือร้านโอนเงินคืน" />
          <ErrorBox message={error} />
          {!list && !error && <SkeletonList label={t("กำลังโหลด…")} />}
          {list?.length === 0 && <PhEmpty title={t("ยังไม่มีแจ้งเตือน")} sub={t("ออเดอร์ขยับเมื่อไร จะบอกที่นี่")} />}
          {groups.map(
            ([title, rows]) =>
              rows.length > 0 && (
                <section key={title}>
                  <h2 className="ph-sec">{title}</h2>
                  <div className="ph-group">
                    {rows.map((n) => {
                      const [icon, tone] = NOTI_ICON[n.kind] ?? [null, "brand"];
                      return (
                        <Link key={n.id} href={n.url} className="ph-noti" onClick={n.read ? undefined : () => markRead([n.id])}>
                          <span className={`ic ${tone}`}>{icon ? <PhIcon name={icon} size={21} /> : <Pinto height={23} />}</span>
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
          {!!list?.length && data && <p className="ph-small center">{t("เก็บการแจ้งเตือนไว้ {0} วัน", { 0: data.days })}</p>}
        </div>
      </PullPinto>
    </div>
  );
}
