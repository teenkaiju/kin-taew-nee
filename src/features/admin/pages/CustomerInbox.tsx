import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { usePolling } from "@/lib/polling.ts";
import { useNarrow } from "@/lib/use-narrow.ts";
import { SupportThread, dayTime } from "@/components/SupportThread.tsx";
import { t } from "@/lib/i18n.ts";
import { span } from "../components/Overview.tsx";

export type CustomerThread = { user_id: string; user_name: string; last_at: number; last_body: string | null; unread: number };
type CustomerMsg = { id: string; sender: "customer" | "team"; author_name: string | null; body: string; created_at: number; mine: boolean };
type Detail = { user: { id: string; name: string; suspended: boolean }; messages: CustomerMsg[]; now: number };

/** แท็บ "ลูกค้า" ในกล่องซัพพอร์ต: ลูกค้าทักทีมงานจากแอป · ข้อความเก็บ 90 วัน */
export function CustomerInbox({ threads, serverNow, onChange }: { threads: CustomerThread[]; serverNow?: number; onChange: () => void }) {
  const [open, setOpen] = useState<string | null>(() => new URLSearchParams(location.search).get("user"));
  const narrow = useNarrow();
  const pane = open ? <CustomerPane key={open} userId={open} onChange={onChange} /> : <div className="empty">{t("เลือกลูกค้าทางซ้ายเพื่อเปิดอ่าน")}</div>;
  return (
    <div className="adm-split">
      <ul className="adm-picks" aria-label={t("รายการลูกค้า")}>
        {threads.length === 0 && <li className="empty">{t("ยังไม่มีลูกค้าทักมา")}</li>}
        {threads.map((th) => (
          <li key={th.user_id}>
            <button
              className={`adm-pick${open === th.user_id ? " on" : ""}`}
              onClick={() => setOpen(open === th.user_id && narrow ? null : th.user_id)}
              aria-expanded={open === th.user_id}
            >
              <span className="name">
                <span>{th.user_name}</span>
                {th.unread > 0 && <span className="adm-count">{th.unread}</span>}
              </span>
              <span className="meta">{`${th.last_body ?? ""} · ${serverNow ? span(serverNow - th.last_at) : dayTime(th.last_at)}`}</span>
            </button>
            {narrow && open === th.user_id && <div className="adm-inline">{pane}</div>}
          </li>
        ))}
      </ul>
      {!narrow && pane}
    </div>
  );
}

function CustomerPane({ userId, onChange }: { userId: string; onChange: () => void }) {
  const [d, setD] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setD(await api<Detail>(`/admin/team-chats/${userId}`));
      setError(null);
    } catch (e: any) {
      setError(e.message);
    }
  }, [userId]);
  // เปิดอ่านแล้ว = ตัวเลขในรายการหายทันที
  useEffect(() => {
    load().then(onChange);
  }, [load, onChange]);
  usePolling(load, 6000);
  if (!d) return error ? <ErrorBox message={error} /> : <Loading />;
  return (
    <section className="adm-card adm-thread" aria-labelledby="customer-thread-h">
      <div className="adm-card-head">
        <h2 id="customer-thread-h">{d.user.name}</h2>
        {d.user.suspended && <span className="adm-tag warn">{t("บัญชีถูกระงับ")}</span>}
      </div>
      <ErrorBox message={error} />
      <SupportThread
        title={d.user.name}
        messages={d.messages}
        sendPath={`/admin/team-chats/${userId}/messages`}
        onSent={() => {
          load();
          onChange();
        }}
        placeholder={t("พิมพ์ตอบลูกค้า")}
      />
      <span className="adm-help">{t("ลูกค้าได้แจ้งเตือนเมื่อคุณตอบ · ข้อความลบเองใน 90 วัน")}</span>
    </section>
  );
}
