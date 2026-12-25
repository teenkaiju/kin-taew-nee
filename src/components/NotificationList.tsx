/** รายการแจ้งเตือน (ใช้ทั้งเว็บลูกค้าและเว็บร้าน · เซิร์ฟเวอร์ส่งเฉพาะเรื่องของเว็บนั้น) */
import { useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { Link } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { getLang, locale, t } from "@/lib/i18n.ts";

type Note = { id: string; kind: string; title: string; body: string; url: string; created_at: number; read: boolean };

/** "12:52" วันนี้ · "เมื่อวาน" · "8 ธ.ค." */
export function noteWhen(ts: number): string {
  const d = new Date(ts * 1000);
  const today = new Date();
  const days = Math.round((new Date(today.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86400000);
  if (days <= 0) return d.toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });
  if (days === 1) return t("เมื่อวาน");
  return d.toLocaleDateString(locale(), { day: "numeric", month: "short" });
}

export function NoteIcon({ kind }: { kind: string }) {
  const path =
    kind === "chat" || kind === "team_chat"
      ? "M4 5h16v11H8l-4 4z"
      : kind.startsWith("refund")
        ? "M3 7h18v10H3zM7 12h.01M12 12a2 2 0 1 0 0-.01"
        : kind === "review"
          ? "M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"
          : kind === "broadcast"
            ? "M3 10v4h4l6 4V6L7 10zM16 9a4 4 0 0 1 0 6"
            : kind === "slip_passed"
              ? "M5 12.5l4.5 4.5L19 7.5"
              : "M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 0 0 4 0";
  return (
    <span className="note-icon" aria-hidden="true">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
        <path d={path} />
      </svg>
    </span>
  );
}

/**
 * manual = แบบแอป iOS (เว็บลูกค้า): ไม่ทำเครื่องหมายอ่านเองตอนเปิด แตะแถวไหนอ่านแถวนั้น และมีปุ่ม "อ่านแล้วทั้งหมด"
 * ไม่ส่ง = เปิดดูแล้วอ่านทั้งหมด (เว็บร้าน)
 */
export function NotificationList({ manual = false }: { manual?: boolean }) {
  const { me, reload } = useSession();
  const [notes, setNotes] = useState<Note[] | null>(null);
  const [days, setDays] = useState(7);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!me?.user) return;
    api<{ notifications: Note[]; days: number }>(`/notifications?lang=${getLang()}`)
      .then((r) => {
        setNotes(r.notifications);
        setDays(r.days);
        // เปิดดูแล้ว = อ่านแล้วทั้งหมดของเว็บนี้ (จุดยังแสดงในรอบนี้ ให้รู้ว่าอันไหนใหม่)
        if (!manual && r.notifications.some((n) => !n.read)) api("/notifications/read", { method: "POST", json: {} }).then(reload, () => {});
      })
      .catch((e) => setError(e.message));
  }, [me?.user?.id]);

  /** ids ว่าง = อ่านแล้วทั้งหมด */
  function markRead(ids?: string[]) {
    setNotes((ns) => ns && ns.map((n) => (!ids || ids.includes(n.id) ? { ...n, read: true } : n)));
    api("/notifications/read", { method: "POST", json: ids ? { ids } : {} }).then(reload, () => {});
  }
  const unread = notes?.filter((n) => !n.read).length ?? 0;

  return (
    <>
      <ErrorBox message={error} />
      {manual && unread > 0 && (
        <div className="row" style={{ justifyContent: "flex-end" }}>
          <button type="button" className="btn sm" onClick={() => markRead()}>
            {t("อ่านแล้วทั้งหมด")}
          </button>
        </div>
      )}
      {!notes && !error && <Loading />}
      {notes && notes.length === 0 && <div className="empty">{t("ยังไม่มีการแจ้งเตือน")}</div>}
      {notes && notes.length > 0 && (
        <div className="stack" style={{ gap: 0 }}>
          {notes.map((n) => (
            <Link key={n.id} href={n.url} className={`note-row${n.read ? "" : " unread"}`} onClick={manual && !n.read ? () => markRead([n.id]) : undefined}>
              <NoteIcon kind={n.kind} />
              <span className="stack spacer" style={{ gap: 2, minWidth: 0 }}>
                <strong className="note-title" style={{ fontSize: 15 }}>
                  {n.title}
                </strong>
                <span className="muted" style={{ fontSize: 13 }}>
                  {n.body}
                </span>
              </span>
              <span className="note-when">{noteWhen(n.created_at)}</span>
              {n.read ? <span className="note-dot" /> : <span className="note-dot on" aria-label={t("ยังไม่อ่าน")} />}
            </Link>
          ))}
          <p className="small muted" style={{ textAlign: "center" }}>
            {t("เก็บการแจ้งเตือนไว้ {0} วัน", { 0: days })}
          </p>
        </div>
      )}
    </>
  );
}
