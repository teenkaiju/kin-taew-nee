import { useCallback, useEffect, useState } from "react";
import { api, baht, METHOD_TH, STATUS_TH, timeTH } from "@/lib/api.ts";
import { BOARD_MS, fetchRecent, last } from "@/lib/recent.ts";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { ChatPanel, kcIcon, statusTone, type ChatResp } from "@/components/ChatPanel.tsx";
import { usePolling } from "@/lib/polling.ts";
import { useRoomy, useWide } from "@/lib/use-wide.ts";
import { NEXT_LABEL, useNow, type ShopOrder } from "@/features/shop/components/OrderCard.tsx";
import { ChatSettings } from "@/features/shop/components/ChatSettings.tsx";
import { Link } from "@/app/router.tsx";
import { haptic } from "@/lib/haptics.ts";
import { t } from "@/lib/i18n.ts";
import { GrantBox, useSupport } from "./SupportPage.tsx";
import { SupportThread } from "@/components/SupportThread.tsx";
import { BackIcon, Glyph } from "@/features/shop/icons.tsx";

type Peek = { unread: number; last: { body: string; created_at: number } | null };
const SUPPORT = "support";
const SETTINGS = "settings";
/** ลูกค้าทักแล้วรอเกินกี่วินาที ขึ้นป้ายแดง "รอตอบ X นาที" */
const WAIT_ALERT_SEC = 3 * 60;
/** ลูกค้าเขียนมาก่อนจ่าย: คุยได้ แต่ยังไม่มีอะไรให้ร้านทำ */
const unpaid = (status: string) => status === "pending_payment" || status === "awaiting_slip";
const statusText = (status: string) => (unpaid(status) ? t("ยังไม่จ่าย") : (STATUS_TH[status] ?? status));
/** ข้อความล่าสุดเป็นของลูกค้า และยังตอบได้ (ออเดอร์จบหรือยกเลิกแล้ว = ไม่ต้องรอตอบ) */
const waiting = (o: ShopOrder) => !!o.chat_last && !o.chat_last.mine && !["completed", "cancelled", "rejected"].includes(o.status);
/** ลูกค้าส่งข้อความล่าสุด (หรือยังไม่อ่าน) = ต้องตอบ */
const needsReply = (o: ShopOrder) => o.chat_unread > 0 || waiting(o);

/** ช่องขวาสุดบนคอม: รายละเอียดออเดอร์ของห้องที่เปิด */
function OrderPane({ o, next, busy, onBoard, onAdvance }: { o: ShopOrder; next?: string; busy: boolean; onBoard: boolean; onAdvance: () => void }) {
  return (
    <aside className="shop-chat-order" aria-label={t("ออเดอร์ #{0}", { 0: o.code })}>
      <h2>
        {t("ออเดอร์ #{0}", { 0: o.code })}
        <span className={`kc-pill ${statusTone(o.status)}`}>{statusText(o.status)}</span>
      </h2>
      <dl>
        <dt>{t("ลูกค้า")}</dt>
        <dd>{o.customer_name}</dd>
        <dt>{t("วิธีรับ")}</dt>
        <dd>
          {METHOD_TH[o.method] ?? o.method}
          {o.pickup_at ? ` · ${t("นัด {0}", { 0: timeTH(o.pickup_at) })}` : ""}
          {o.table_label ? ` · ${t("โต๊ะ {0}", { 0: o.table_label })}` : ""}
        </dd>
        <dt>{t("จ่าย")}</dt>
        <dd>
          {o.pay_method === "payshop" ? t("จ่ายที่ร้าน") : o.paid_at ? t("พร้อมเพย์ · ร้านยืนยันแล้ว") : o.has_slip ? t("พร้อมเพย์ · รอตรวจสลิป") : t("พร้อมเพย์ · ยังไม่จ่าย")}
        </dd>
        {o.pickup_code && (
          <>
            <dt>{t("รหัสรับ")}</dt>
            <dd>
              <strong>{o.pickup_code}</strong>
            </dd>
          </>
        )}
        {o.delivery_note && (
          <>
            <dt>{t("จุดส่ง")}</dt>
            <dd>{o.delivery_note}</dd>
          </>
        )}
      </dl>
      <ul>
        {o.items.map((i, n) => (
          <li key={n}>
            {i.qty} × {i.name}
            {(i.options_text || i.note) && <small>{[i.options_text, i.note].filter(Boolean).join(" · ")}</small>}
          </li>
        ))}
      </ul>
      <span className="sum">
        <span>{t("รวม")}</span>
        <span>{baht(o.total)}</span>
      </span>
      {next && (
        <button type="button" className="kc-btn primary" disabled={busy} onClick={onAdvance}>
          {next}
        </button>
      )}
      {onBoard && (
        <Link href="/shop" className="kc-btn">
          {t("เปิดหน้าออเดอร์")}
        </Link>
      )}
    </aside>
  );
}

/** แชทกับทีมงาน (เปิดเมื่อเลือกแถวซัพพอร์ต) — หัวห้องอยู่ใน SupportThread */
function SupportPane({ onSeen }: { onSeen: () => void }) {
  const { data, error, setError, load } = useSupport(onSeen);
  if (!data) return error ? <div className="error">{error}</div> : <Loading />;
  return (
    <>
      <ErrorBox message={error} />
      <GrantBox data={data} reload={load} onError={setError} />
      <SupportThread
        title={t("แอดมินกินแถวนี้")}
        sub={t("ตอบในเวลาทำการ 9:00–21:00")}
        messages={data.messages}
        sendPath="/shop/support/messages"
        onSent={load}
        placeholder={t("พิมพ์ข้อความ…")}
      />
    </>
  );
}

const HelpIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <circle cx="12" cy="12" r="9" />
    <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5V14M12 17h.01" />
  </svg>
);

/** หน้า "แชท" (Shop-Chat / Shop-M-Chat): รวมแชทลูกค้าทุกออเดอร์ + ซัพพอร์ต · คอม = รายการซ้าย ห้องขวา · มือถือ = แตะแล้วเปิดห้องเต็มจอ */
/** owner = เจ้าของร้าน (เห็นแชทซัพพอร์ตด้วย) · พนักงานเห็นเฉพาะแชทลูกค้า — แชทลูกค้าลบเองหลังออเดอร์ปิด 24 ชม. */
export default function ChatPage({ owner = true }: { owner?: boolean }) {
  const [kept] = useState(() => last<{ orders: ShopOrder[]; chats?: ShopOrder[] }>("/shop/orders", BOARD_MS));
  const [orders, setOrders] = useState<ShopOrder[] | null>(kept?.orders ?? null);
  /** มีแชทแต่ไม่อยู่หน้าออเดอร์: ยังไม่จ่าย ยกเลิก หรือจบเกิน 6 ชม. */
  const [chats, setChats] = useState<ShopOrder[]>(kept?.chats ?? []);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(() => new URLSearchParams(location.search).get("chat")); // จากการ์ดออเดอร์และแจ้งเตือน
  const [tab, setTab] = useState<"reply" | "all">("all");
  const [peek, setPeek] = useState<Peek | null>(null);
  const [room, setRoom] = useState<ChatResp | null>(null);
  const [busy, setBusy] = useState(false);
  const narrow = !useWide();
  const roomy = useRoomy(); // กว้างพอสำหรับสามช่อง (รายละเอียดออเดอร์ทางขวา)
  const nowS = useNow(30_000);

  const load = useCallback(async () => {
    try {
      const [r, p] = await Promise.all([
        fetchRecent<{ orders: ShopOrder[]; chats?: ShopOrder[] }>("/shop/orders"),
        owner ? api<Peek>("/shop/support?peek=1").catch(() => null) : null,
      ]);
      setOrders(r.orders);
      setChats(r.chats ?? []);
      setPeek(p);
      setError(null);
    } catch (e: any) {
      setError(e.message);
    }
  }, [owner]);
  useEffect(() => {
    load();
  }, [load]);
  usePolling(load, 8000);

  // ยังไม่อ่านขึ้นก่อน แล้วเรียงตามข้อความล่าสุด (ไม่มีข้อความ = เวลาสั่ง)
  const lastAt = (o: ShopOrder) => o.chat_last?.at ?? o.created_at;
  const list = [...(orders ?? []), ...chats].sort((a, b) => b.chat_unread - a.chat_unread || lastAt(b) - lastAt(a));
  const cur = list.find((o) => o.id === open);
  const markSeen = useCallback((id: string) => {
    const read = (o: ShopOrder) => (o.id === id ? { ...o, chat_unread: 0 } : o);
    setOrders((l) => l?.map(read) ?? l);
    setChats((l) => l.map(read));
  }, []);
  const supportSeen = useCallback(() => setPeek((p) => (p ? { ...p, unread: 0 } : p)), []);
  const replyCount = list.filter(needsReply).length;
  const shownOrders = tab === "reply" ? list.filter(needsReply) : list;
  const TABS: [typeof tab, string, number][] = [
    ["reply", t("ต้องตอบ"), replyCount],
    ["all", t("ทั้งหมด"), 0],
  ];
  const onRoom = useCallback((r: ChatResp) => setRoom(r), []);
  useEffect(() => setRoom(null), [open]);
  const next = cur ? NEXT_LABEL[cur.method]?.[cur.status] : undefined;

  /** ปุ่มสถานะในห้องแชท: ไปขั้นต่อไป (เหมือนปุ่มบนการ์ดออเดอร์) */
  async function advance(o: ShopOrder) {
    setBusy(true);
    try {
      await api(`/shop/orders/${o.id}/advance`, { method: "POST" });
      haptic("success");
      await load();
    } catch (e: any) {
      setError(t(e.message));
    } finally {
      setBusy(false);
    }
  }
  async function mute(o: ShopOrder, muted: boolean) {
    try {
      await api(`/orders/${o.id}/chat/mute`, { method: "POST", json: { muted } });
      setRoom((r) => (r ? { ...r, muted } : r));
    } catch (e: any) {
      setError(t(e.message));
    }
  }

  const row = (
    key: string,
    avatar: React.ReactNode,
    title: React.ReactNode,
    time: string,
    preview: string,
    unread: number,
    tint = false,
    status?: string,
    waitMin = 0
  ) => (
    <li key={key}>
      <button
        className={`shop-chat-row${open === key ? " on" : ""}`}
        onClick={() => setOpen(open === key && !narrow ? null : key)}
        aria-current={open === key ? "true" : undefined}
      >
        <span className={`av${tint ? " tint" : ""}`}>{avatar}</span>
        <span className="txt">
          <span className="top">
            <strong>{title}</strong>
            <span className="time">{time}</span>
          </span>
          <span className={`pv${unread > 0 ? " new" : ""}`}>{preview}</span>
          {status && (
            <span className="st">
              <span className={`kc-pill ${statusTone(status)}`}>{statusText(status)}</span>
              {waitMin > 0 && <span className="wait">{t("รอตอบ {0} นาที", { 0: waitMin })}</span>}
            </span>
          )}
        </span>
        {unread > 0 && (
          <span className="unread">
            <span aria-hidden="true">{unread > 9 ? "9+" : unread}</span>
            <span className="sr-only">{t("ยังไม่อ่าน {0}", { 0: unread })}</span>
          </span>
        )}
      </button>
    </li>
  );
  const pane =
    open === SETTINGS && owner ? (
      <ChatSettings onClose={() => setOpen(null)} />
    ) : open === SUPPORT ? (
      <SupportPane onSeen={supportSeen} />
    ) : cur ? (
      <>
        <div className="shop-chat-head">
          <span className="av" aria-hidden="true">
            {(cur.customer_name || "#").slice(0, 1)}
          </span>
          <span className="stack grow" style={{ gap: 0 }}>
            <strong>
              #{cur.code} · {cur.customer_name}
            </strong>
            <span className="small muted">
              {t("ลูกค้า · สั่ง {0}", { 0: timeTH(cur.created_at) })} · {METHOD_TH[cur.method] ?? cur.method}
            </span>
          </span>
          {next && !roomy && (
            <button type="button" className="kc-btn primary" disabled={busy} onClick={() => advance(cur)}>
              {next}
            </button>
          )}
          {room && room.open && (
            <button
              type="button"
              className="kc-icon-btn"
              aria-pressed={!!room.muted}
              aria-label={room.muted ? t("เปิดเสียงแจ้งเตือนแชทนี้") : t("ปิดเสียงแจ้งเตือนแชทนี้")}
              title={room.muted ? t("เปิดเสียงแจ้งเตือนแชทนี้") : t("ปิดเสียงแจ้งเตือนแชทนี้")}
              onClick={() => mute(cur, !room.muted)}
            >
              {kcIcon(room.muted ? "bellOff" : "bell", 20)}
            </button>
          )}
        </div>
        <ChatPanel key={cur.id} orderId={cur.id} peerName={cur.customer_name} onSeen={() => markSeen(cur.id)} onData={onRoom} />
      </>
    ) : null;

  // มือถือ: เปิดห้องแล้วแสดงห้องเต็มหน้า มีปุ่มกลับ
  if (narrow && pane)
    return (
      <div className="shop-chat-room m">
        <button className="shop-chat-back" onClick={() => setOpen(null)}>
          <BackIcon />
          {t("กลับไปรายการแชท")}
        </button>
        {pane}
      </div>
    );

  return (
    <div className="stack shop-chat" style={{ gap: 12 }}>
      <header className="shop-chat-title">
        {owner && (
          <button type="button" className="sa-cap" onClick={() => setOpen(SUPPORT)} aria-current={open === SUPPORT ? "true" : undefined}>
            <Glyph name="help" />
            <span className="lbl">{t("แชทกับแอดมิน")}</span>
            {!!peek?.unread && (
              <span className="sa-badge">
                {peek.unread > 9 ? "9+" : peek.unread}
                <span className="sr-only">{t("ยังไม่อ่าน {0}", { 0: peek.unread })}</span>
              </span>
            )}
          </button>
        )}
        <h1>{t("แชท")}</h1>
        {owner && (
          <button
            type="button"
            className="sa-round"
            onClick={() => setOpen(SETTINGS)}
            aria-current={open === SETTINGS ? "true" : undefined}
            aria-label={t("ตั้งค่าข้อความด่วน")}
          >
            <Glyph name="sliders" />
          </button>
        )}
      </header>
      <ErrorBox message={error} />
      {!orders ? (
        <Loading />
      ) : (
        <div className={`shop-chat-box${cur && roomy ? " three" : ""}`}>
          <div className="shop-chat-side">
            {list.length > 0 && (
              <div className="seg-tabs shop-seg" role="tablist" aria-label={t("ประเภทแชท")}>
                {TABS.map(([k, label, n]) => (
                  <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>
                    {label}
                    {n > 0 ? (k === "reply" ? ` · ${n}` : ` ${n}`) : ""}
                  </button>
                ))}
              </div>
            )}
            <ul className="shop-chat-rows" aria-label={t("รายการแชท")}>
              {/* ห้องแอดมินปักบนสุดเสมอ แล้วตามด้วยลูกค้า */}
              {owner &&
                tab !== "reply" &&
                row(
                  SUPPORT,
                  <HelpIcon />,
                  <>
                    {t("แอดมินกินแถวนี้")} <Glyph name="pin" size={14} className="shop-chat-pin" />
                  </>,
                  peek?.last ? timeTH(peek.last.created_at) : "",
                  peek?.last ? t(peek.last.body) : t("ถามทีมงานได้ตลอด"),
                  peek?.unread ?? 0,
                  true
                )}
              {shownOrders.length === 0 && <li className="empty-row">{tab === "reply" ? t("ตอบลูกค้าครบแล้ว") : t("ยังไม่มีแชทจากลูกค้า")}</li>}
              {shownOrders.map((o) =>
                row(
                  o.id,
                  (o.customer_name || "#").slice(0, 1),
                  <>
                    {o.customer_name} <span className="sa-code-pill">#{o.code}</span>
                  </>,
                  timeTH(lastAt(o)),
                  o.chat_last ? `${o.chat_last.mine ? t("คุณ: ") : ""}${o.chat_last.body}` : t("ยังไม่มีข้อความ"),
                  o.chat_unread,
                  false,
                  o.status,
                  o.chat_last && waiting(o) && nowS - o.chat_last.at >= WAIT_ALERT_SEC ? Math.floor((nowS - o.chat_last.at) / 60) : 0
                )
              )}
              <li className="foot">{owner ? t("แชทลูกค้าลบเอง 24 ชม. หลังออเดอร์จบ · แชททีมงานเก็บไว้") : t("แชทลูกค้าลบเองหลังออเดอร์จบ 24 ชม.")}</li>
            </ul>
          </div>
          {!narrow && <div className="shop-chat-room">{pane ?? <div className="empty">{t("เลือกแชททางซ้ายเพื่อเปิดอ่าน")}</div>}</div>}
          {roomy && cur && <OrderPane o={cur} next={next} busy={busy} onBoard={!chats.includes(cur)} onAdvance={() => advance(cur)} />}
        </div>
      )}
    </div>
  );
}
