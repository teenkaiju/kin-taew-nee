import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { ErrorBox } from "@/components/ui.tsx";
import { Loading } from "../components/Skeleton.tsx";
import { usePolling } from "@/lib/polling.ts";
import { useNarrow } from "@/lib/use-narrow.ts";
import { SupportThread, dayTime } from "@/components/SupportThread.tsx";
import { t } from "@/lib/i18n.ts";
import type { CaseInfo } from "@/components/CaseHelp.tsx";
import { ChatTools } from "../components/ChatTools.tsx";
import { CaseBar, CaseTag, type CaseCols } from "../components/CaseBits.tsx";
import { span } from "../components/Overview.tsx";

export type CustomerThread = { user_id: string; user_name: string; last_at: number; last_body: string | null; unread: number } & CaseCols;
type CustomerMsg = {
  id: string;
  sender: "customer" | "team" | "system";
  author_name: string | null;
  body: string;
  kind?: string;
  created_at: number;
  mine: boolean;
};
type Detail = { user: { id: string; name: string; suspended: boolean }; messages: CustomerMsg[]; case?: CaseInfo; now: number };

/** แท็บ "ลูกค้า" ในกล่องซัพพอร์ต: ลูกค้าทักทีมงานจากแอป · ข้อความเก็บ 90 วัน */
export function CustomerInbox({ threads, serverNow, onChange }: { threads: CustomerThread[]; serverNow?: number; onChange: () => void }) {
  const [open, setOpen] = useState<string | null>(() => new URLSearchParams(location.search).get("user"));
  const narrow = useNarrow();
  const pane = open ? <CustomerPane key={open} userId={open} onChange={onChange} /> : <div className="empty">{t("เลือกลูกค้าทางซ้ายเพื่อเปิดอ่าน")}</div>;
  return (
    <div className="adm-split">
      <ul className="adm-picks" aria-label={t("รายการลูกค้า")}>
        {threads.length === 0 && <li className="empty">{t("ไม่มีเคสในกล่องนี้")}</li>}
        {threads.map((th) => (
          <li key={th.user_id}>
            <button
              className={`adm-pick${open === th.user_id ? " on" : ""}`}
              onClick={() => setOpen(open === th.user_id && narrow ? null : th.user_id)}
              aria-expanded={open === th.user_id}
            >
              <span className="name">
                <span>
                  {th.user_name}
                  <CaseTag c={th} />
                </span>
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
  const [busy, setBusy] = useState(false);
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
  async function close() {
    setBusy(true);
    try {
      await api(`/admin/team-chats/${userId}/close`, { method: "POST" });
      await load();
      onChange();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  if (!d) return error ? <ErrorBox message={error} /> : <Loading />;
  return (
    <section className="adm-card adm-thread" aria-labelledby="customer-thread-h">
      <div className="adm-card-head">
        <h2 id="customer-thread-h">{d.user.name}</h2>
        {d.user.suspended && <span className="adm-tag warn">{t("บัญชีถูกระงับ")}</span>}
      </div>
      <CaseBar k={d.case} busy={busy} onClose={close} />
      <ErrorBox message={error} />
      <SupportThread
        title={d.user.name}
        messages={d.messages.map((m) => (m.kind === "system" ? { ...m, sender: "system" as const } : m))}
        photoPath={`/api/admin/team-chats/${userId}/photos`}
        panelLabel={t("เปิดเมนู ส่งรูป ข้อความสำเร็จรูป และเครื่องมือ")}
        panel={(_, done, fail, write) => (
          <ChatTools side="customer" id={userId} done={done} fail={fail} write={write} caseOpen={!!d.case?.open} act={() => close()} />
        )}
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
