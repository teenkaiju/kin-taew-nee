import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { ErrorBox } from "@/components/ui.tsx";
import { Loading } from "../components/Skeleton.tsx";
import { useLiveRoom } from "@/lib/chat-socket.ts";
import { SupportThread } from "@/components/SupportThread.tsx";
import { t } from "@/lib/i18n.ts";
import type { CaseInfo } from "@/components/CaseHelp.tsx";
import { TeamNotes } from "../components/TeamNotes.tsx";
import { DeleteChat, unsend } from "../components/RoomActions.tsx";
import { ChatTools } from "../components/ChatTools.tsx";
import { CaseBar, type CaseCols } from "../components/CaseBits.tsx";

export type CustomerThread = {
  user_id: string;
  user_name: string;
  last_at: number;
  last_body: string | null;
  last_mine?: number;
  last_read?: number;
  unread: number;
} & CaseCols;
type CustomerMsg = {
  id: string;
  sender: "customer" | "team" | "system";
  author_name: string | null;
  body: string;
  kind?: string;
  created_at: number;
  mine: boolean;
};
type Detail = { user: { id: string; name: string; suspended: boolean }; messages: CustomerMsg[]; peer_seen_at?: number; case?: CaseInfo; now: number };

/** ห้องของลูกค้าในหน้าแชท: ลูกค้าทักทีมงานจากแอป · ข้อความเก็บ 90 วัน */
export function CustomerPane({ userId, onChange, onGone }: { userId: string; onChange: () => void; onGone: () => void }) {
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
  const live = useLiveRoom(`/admin/team-chats/${encodeURIComponent(userId)}/ws`, load);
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
        <div className="adm-actions grant">
          {d.messages.length > 0 && <DeleteChat path={`/admin/team-chats/${userId}`} side="customer" caseOpen={!!d.case?.open} onDone={onGone} />}
        </div>
      </div>
      <CaseBar k={d.case} busy={busy} onClose={close} />
      <ErrorBox message={error} />
      <SupportThread
        side="team"
        title={d.user.name}
        messages={d.messages.map((m) => (m.kind === "system" ? { ...m, sender: "system" as const } : m))}
        peerSeen={d.peer_seen_at}
        live={live}
        photoPath={`/api/admin/team-chats/${userId}/photos`}
        onUnsend={(m) => unsend(`/admin/team-chats/${userId}`, m, load)}
        photoNote={t("รูปในห้องนี้ลบเอง 48 ชม. หลังปิดเคส · บันทึกเก็บไว้ได้")}
        tools={(photo, write) => <ChatTools side="customer" id={userId} onPhoto={photo} write={write} />}
        sendPath={`/admin/team-chats/${userId}/messages`}
        onSent={() => {
          onChange();
          return load();
        }}
        placeholder={t("พิมพ์ตอบลูกค้า")}
      />
      <span className="adm-help">{t("ลูกค้าได้แจ้งเตือนเมื่อคุณตอบ · แชทลบเอง 48 ชม. หลังปิดเคส")}</span>
    </section>
  );
}
