import { useCallback, useEffect, useState } from "react";
import { api, STATUS_TH, timeTH } from "@/lib/api.ts";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { ChatPanel } from "@/components/ChatPanel.tsx";
import { usePolling } from "@/lib/polling.ts";
import { useNarrow } from "@/lib/use-narrow.ts";
import type { ShopOrder } from "@/features/shop/components/OrderCard.tsx";
import { t } from "@/lib/i18n.ts";
import { GrantBox, useSupport } from "./SupportPage.tsx";
import { SupportThread } from "@/components/SupportThread.tsx";

type Peek = { unread: number; last: { body: string; created_at: number } | null };
const SUPPORT = "support";

/** แชทกับทีมงาน (เปิดเมื่อเลือกแถวซัพพอร์ต) */
function SupportPane({ onSeen }: { onSeen: () => void }) {
  const { data, error, setError, load } = useSupport(onSeen);
  if (!data) return error ? <div className="error">{error}</div> : <Loading />;
  return (
    <div className="stack" style={{ gap: 10 }}>
      <ErrorBox message={error} />
      <GrantBox data={data} reload={load} onError={setError} />
      <SupportThread
        title={t("ทีมกินแถวนี้ · ซัพพอร์ต")}
        sub={t("ตอบในเวลาทำการ 9:00–21:00")}
        messages={data.messages}
        sendPath="/shop/support/messages"
        onSent={load}
        placeholder={t("ข้อความถึงทีมงาน")}
      />
    </div>
  );
}

/** หน้า "แชท": รวมแชทลูกค้าทุกออเดอร์ไว้ที่เดียว (ยังไม่อ่านขึ้นก่อน) — แชทลบเองหลังออเดอร์ปิด 24 ชม. */
/** owner = เจ้าของร้าน (เห็นแชทซัพพอร์ตด้วย) · พนักงานเห็นเฉพาะแชทลูกค้า */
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

  const list = [...(orders ?? [])].sort((a, b) => b.chat_unread - a.chat_unread || b.created_at - a.created_at);
  const cur = list.find((o) => o.id === open);
  const markSeen = useCallback((id: string) => setOrders((l) => l?.map((o) => (o.id === id ? { ...o, chat_unread: 0 } : o)) ?? l), []);
  const supportSeen = useCallback(() => setPeek((p) => (p ? { ...p, unread: 0 } : p)), []);
  const customerUnread = list.reduce((n, o) => n + (o.chat_unread > 0 ? 1 : 0), 0);
  const shownOrders = tab === "support" ? [] : list;
  const TABS: [typeof tab, string, number][] = owner
    ? [
        ["all", t("ทั้งหมด"), 0],
        ["customer", t("ลูกค้า"), customerUnread],
        ["support", t("ซัพพอร์ต"), peek?.unread ?? 0],
      ]
    : [];
  const supportRow = (
    <li>
      <button
        className={`chat-row${open === SUPPORT ? " on" : ""}`}
        onClick={() => setOpen(open === SUPPORT ? null : SUPPORT)}
        aria-expanded={open === SUPPORT}
      >
        <span className="stack" style={{ gap: 2, minWidth: 0, flex: 1, textAlign: "left" }}>
          <strong>{t("ซัพพอร์ต (เจ้าของแอป)")}</strong>
          <span className="small muted" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {peek?.last ? `${t(peek.last.body)} · ${timeTH(peek.last.created_at)}` : t("ทีมกินแถวนี้")}
          </span>
        </span>
        {(peek?.unread ?? 0) > 0 && <span className="unread">{peek!.unread}</span>}
      </button>
      {narrow && open === SUPPORT && (
        <div className="chat-inline">
          <SupportPane onSeen={supportSeen} />
        </div>
      )}
    </li>
  );

  return (
    <div className="stack" style={{ gap: 12 }}>
      <h1 style={{ fontSize: 26 }}>{t("แชท")}</h1>
      <ErrorBox message={error} />
      <p className="small muted" style={{ margin: 0 }}>
        {t("แชทกับลูกค้าแยกตามออเดอร์ · ข้อความถูกลบเองหลังออเดอร์ปิด 24 ชม.")}
      </p>
      {TABS.length > 0 && (
        <div className="seg-tabs" role="tablist" aria-label={t("กรองแชท")}>
          {TABS.map(([k, label, n]) => (
            <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>
              {label}
              {n > 0 ? ` ${n}` : ""}
            </button>
          ))}
        </div>
      )}
      {!orders ? (
        <Loading />
      ) : (
        <div className="chat-split">
          <ul className="chat-list" aria-label={t("รายการแชท")}>
            {owner && tab !== "customer" && supportRow}
            {tab !== "support" && shownOrders.length === 0 && (
              <li className="small muted" style={{ padding: 12 }}>
                {t("ยังไม่มีออเดอร์ที่คุยได้ตอนนี้")}
              </li>
            )}
            {shownOrders.map((o) => (
              <li key={o.id}>
                <button className={`chat-row${open === o.id ? " on" : ""}`} onClick={() => setOpen(open === o.id ? null : o.id)} aria-expanded={open === o.id}>
                  <span className="stack" style={{ gap: 2, minWidth: 0, flex: 1, textAlign: "left" }}>
                    <strong>
                      {o.customer_name} · #{o.code}
                    </strong>
                    <span className="small muted">
                      {STATUS_TH[o.status]} · {timeTH(o.created_at)}
                    </span>
                  </span>
                  {o.chat_unread > 0 && <span className="unread">{o.chat_unread}</span>}
                </button>
                {narrow && open === o.id && (
                  <div className="chat-inline">{<ChatPanel orderId={o.id} peerName={o.customer_name} onSeen={() => markSeen(o.id)} />}</div>
                )}
              </li>
            ))}
          </ul>
          {!narrow && (
            <div className="chat-pane">
              {open === SUPPORT ? (
                <SupportPane onSeen={supportSeen} />
              ) : cur ? (
                <ChatPanel key={cur.id} orderId={cur.id} peerName={cur.customer_name} onSeen={() => markSeen(cur.id)} />
              ) : (
                <div className="empty">{t("เลือกแชททางซ้ายเพื่อเปิดอ่าน")}</div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
