import { useCallback, useEffect, useState } from "react";
import { api, STATUS_TH, timeTH } from "@/lib/api.ts";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { ChatPanel } from "@/components/ChatPanel.tsx";
import { usePolling } from "@/lib/polling.ts";
import { useNarrow } from "@/lib/use-narrow.ts";
import type { ShopOrder } from "@/features/shop/components/OrderCard.tsx";
import { t } from "@/lib/i18n.ts";

/** หน้า "แชท": รวมแชทลูกค้าทุกออเดอร์ไว้ที่เดียว (ยังไม่อ่านขึ้นก่อน) — แชทลบเองหลังออเดอร์ปิด 24 ชม. */
export default function ChatPage() {
  const [orders, setOrders] = useState<ShopOrder[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const narrow = useNarrow();

  const load = useCallback(async () => {
    try {
      const r = await api<{ orders: ShopOrder[] }>("/shop/orders");
      setOrders(r.orders);
      setError(null);
    } catch (e: any) {
      setError(e.message);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  usePolling(load, 8000);

  const list = [...(orders ?? [])].sort((a, b) => b.chat_unread - a.chat_unread || b.created_at - a.created_at);
  const cur = list.find((o) => o.id === open);
  const markSeen = useCallback((id: string) => setOrders((l) => l?.map((o) => (o.id === id ? { ...o, chat_unread: 0 } : o)) ?? l), []);

  return (
    <div className="stack" style={{ gap: 12 }}>
      <h1 style={{ fontSize: 26 }}>{t("แชท")}</h1>
      <ErrorBox message={error} />
      <p className="small muted" style={{ margin: 0 }}>
        {t("แชทกับลูกค้าแยกตามออเดอร์ · ข้อความถูกลบเองหลังออเดอร์ปิด 24 ชม.")}
      </p>
      {!orders ? (
        <Loading />
      ) : list.length === 0 ? (
        <div className="empty">{t("ยังไม่มีออเดอร์ที่คุยได้ตอนนี้")}</div>
      ) : (
        <div className="chat-split">
          <ul className="chat-list" aria-label={t("รายการแชท")}>
            {list.map((o) => (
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
              {cur ? (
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
