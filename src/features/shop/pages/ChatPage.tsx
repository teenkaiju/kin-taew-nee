import { useCallback, useEffect, useState } from "react";
import { api, STATUS_TH, timeTH } from "@/lib/api.ts";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { ChatPanel, statusTone } from "@/components/ChatPanel.tsx";
import { usePolling } from "@/lib/polling.ts";
import { useNarrow } from "@/lib/use-narrow.ts";
import type { ShopOrder } from "@/features/shop/components/OrderCard.tsx";
import { t } from "@/lib/i18n.ts";
import { GrantBox, useSupport } from "./SupportPage.tsx";
import { SupportThread } from "@/components/SupportThread.tsx";
import { BackIcon } from "@/features/shop/icons.tsx";

type Peek = { unread: number; last: { body: string; created_at: number } | null };
const SUPPORT = "support";

/** แชทกับทีมงาน (เปิดเมื่อเลือกแถวซัพพอร์ต) — หัวห้องอยู่ใน SupportThread */
function SupportPane({ onSeen }: { onSeen: () => void }) {
  const { data, error, setError, load } = useSupport(onSeen);
  if (!data) return error ? <div className="error">{error}</div> : <Loading />;
  return (
    <>
      <ErrorBox message={error} />
      <GrantBox data={data} reload={load} onError={setError} />
      <SupportThread
        title={t("ทีมกินแถวนี้ · ซัพพอร์ต")}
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
  const [orders, setOrders] = useState<ShopOrder[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [tab, setTab] = useState<"all" | "customer" | "support">("all");
  const [peek, setPeek] = useState<Peek | null>(null);
  const narrow = useNarrow();

  const load = useCallback(async () => {
    try {
      const [r, p] = await Promise.all([api<{ orders: ShopOrder[] }>("/shop/orders"), owner ? api<Peek>("/shop/support?peek=1").catch(() => null) : null]);
      setOrders(r.orders);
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
  const list = [...(orders ?? [])].sort((a, b) => b.chat_unread - a.chat_unread || lastAt(b) - lastAt(a));
  const cur = list.find((o) => o.id === open);
  const markSeen = useCallback((id: string) => setOrders((l) => l?.map((o) => (o.id === id ? { ...o, chat_unread: 0 } : o)) ?? l), []);
  const supportSeen = useCallback(() => setPeek((p) => (p ? { ...p, unread: 0 } : p)), []);
  const customerUnread = list.reduce((n, o) => n + (o.chat_unread > 0 ? 1 : 0), 0);
  const shownOrders = tab === "support" ? [] : list;
  const TABS: [typeof tab, string, number][] = owner
    ? [
        ["all", t("ทั้งหมด"), 0],
        ["customer", t("ลูกค้า"), customerUnread],
        ["support", t("ทีมงาน"), peek?.unread ?? 0],
      ]
    : [];

  const row = (key: string, avatar: React.ReactNode, title: string, time: string, preview: string, unread: number, tint = false, status?: string) => (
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
              <span className={`kc-pill ${statusTone(status)}`}>{STATUS_TH[status] ?? status}</span>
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
    open === SUPPORT ? (
      <SupportPane onSeen={supportSeen} />
    ) : cur ? (
      <>
        <div className="shop-chat-head">
          <span className="av" aria-hidden="true">
            {(cur.customer_name || "#").slice(0, 1)}
          </span>
          <span className="stack" style={{ gap: 0, minWidth: 0 }}>
            <strong>
              #{cur.code} · {cur.customer_name}
            </strong>
            <span className="small muted">{t("ลูกค้า · สั่ง {0}", { 0: timeTH(cur.created_at) })}</span>
          </span>
        </div>
        <ChatPanel key={cur.id} orderId={cur.id} peerName={cur.customer_name} onSeen={() => markSeen(cur.id)} />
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
      <h1 style={{ fontSize: 26 }}>{t("แชท")}</h1>
      <ErrorBox message={error} />
      {!orders ? (
        <Loading />
      ) : (
        <div className="shop-chat-box">
          <div className="shop-chat-side">
            {TABS.length > 0 && (
              <div className="seg-tabs shop-seg" role="tablist" aria-label={t("ประเภทแชท")}>
                {TABS.map(([k, label, n]) => (
                  <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>
                    {label}
                    {n > 0 ? ` ${n}` : ""}
                  </button>
                ))}
              </div>
            )}
            <ul className="shop-chat-rows" aria-label={t("รายการแชท")}>
              {owner && tab !== "customer" && (
                <>
                  <li className="sec">{t("ทีมกินแถวนี้")}</li>
                  {row(
                    SUPPORT,
                    <HelpIcon />,
                    t("ทีมกินแถวนี้ · ซัพพอร์ต"),
                    peek?.last ? timeTH(peek.last.created_at) : "",
                    peek?.last ? t(peek.last.body) : t("ถามทีมงานได้ตลอด"),
                    peek?.unread ?? 0,
                    true
                  )}
                </>
              )}
              {tab !== "support" && (
                <>
                  <li className="sec">{t("ลูกค้า · ตามออเดอร์")}</li>
                  {shownOrders.length === 0 && <li className="empty-row">{t("ยังไม่มีออเดอร์ที่คุยได้ตอนนี้")}</li>}
                  {shownOrders.map((o) =>
                    row(
                      o.id,
                      (o.customer_name || "#").slice(0, 1),
                      `#${o.code} · ${o.customer_name}`,
                      timeTH(lastAt(o)),
                      o.chat_last ? `${o.chat_last.mine ? t("คุณ: ") : ""}${o.chat_last.body}` : t("ยังไม่มีข้อความ"),
                      o.chat_unread,
                      false,
                      o.status
                    )
                  )}
                </>
              )}
              <li className="foot">{owner ? t("แชทลูกค้าลบเอง 24 ชม. หลังออเดอร์จบ · แชททีมงานเก็บไว้") : t("แชทลูกค้าลบเองหลังออเดอร์จบ 24 ชม.")}</li>
            </ul>
          </div>
          {!narrow && <div className="shop-chat-room">{pane ?? <div className="empty">{t("เลือกแชททางซ้ายเพื่อเปิดอ่าน")}</div>}</div>}
        </div>
      )}
    </div>
  );
}
