/** กล่องแจ้งเตือนของลูกค้า: ทุกอย่างที่ส่ง push ไป เก็บไว้ดูย้อนหลังในแอป */
import { useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { Link, navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { PageHead } from "@/features/customer/components/kit.tsx";
import { PushCard } from "@/components/PushCard.tsx";
import { TabBar } from "@/features/customer/components/TabBar.tsx";
import { getLang, locale, t } from "@/lib/i18n.ts";

type Note = { id: string; kind: string; title: string; body: string; url: string; created_at: number; read: boolean };

/** "12:52" วันนี้ · "เมื่อวาน" · "8 ธ.ค." */
function when(ts: number): string {
  const d = new Date(ts * 1000);
  const today = new Date();
  const days = Math.round((new Date(today.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86400000);
  if (days <= 0) return d.toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });
  if (days === 1) return t("เมื่อวาน");
  return d.toLocaleDateString(locale(), { day: "numeric", month: "short" });
}

function NoteIcon({ kind }: { kind: string }) {
  const path =
    kind === "chat"
      ? "M4 5h16v11H8l-4 4z"
      : kind.startsWith("refund")
        ? "M3 7h18v10H3zM7 12h.01M12 12a2 2 0 1 0 0-.01"
        : kind === "review"
          ? "M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"
          : "M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 0 0 4 0";
  return (
    <span className="note-icon" aria-hidden="true">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
        <path d={path} />
      </svg>
    </span>
  );
}

export default function NotificationsPage() {
  const { me, reload } = useSession();
  const [notes, setNotes] = useState<Note[] | null>(null);
  const [days, setDays] = useState(7);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (me && !me.user) navigate("/login?next=/notifications");
  }, [me]);

  useEffect(() => {
    if (!me?.user) return;
    api<{ notifications: Note[]; days: number }>(`/notifications?lang=${getLang()}`)
      .then((r) => {
        setNotes(r.notifications);
        setDays(r.days);
        // เปิดดูแล้ว = อ่านแล้วทั้งหมด (จุดยังแสดงในรอบนี้ ให้รู้ว่าอันไหนใหม่)
        if (r.notifications.some((n) => !n.read)) api("/notifications/read", { method: "POST", json: {} }).then(reload, () => {});
      })
      .catch((e) => setError(e.message));
  }, [me?.user?.id]);

  return (
    <div className="phone notify-page">
      <PageHead title={t("การแจ้งเตือน")} />
      <div className="phone-body" style={{ paddingTop: 4 }}>
        <PushCard compact purpose="รับแจ้งเตือนเมื่ออาหารเสร็จ ร้านตอบแชท หรือร้านโอนเงินคืน" />
        <ErrorBox message={error} />
        {!notes && !error && <Loading />}
        {notes && notes.length === 0 && <div className="empty">{t("ยังไม่มีการแจ้งเตือน")}</div>}
        {notes && notes.length > 0 && (
          <div className="stack" style={{ gap: 0 }}>
            {notes.map((n) => (
              <Link key={n.id} href={n.url} className={`note-row${n.read ? "" : " unread"}`}>
                <NoteIcon kind={n.kind} />
                <span className="stack spacer" style={{ gap: 2, minWidth: 0 }}>
                  <strong className="note-title" style={{ fontSize: 15 }}>
                    {n.title}
                  </strong>
                  <span className="muted" style={{ fontSize: 13 }}>
                    {n.body}
                  </span>
                </span>
                <span className="note-when">{when(n.created_at)}</span>
                {n.read ? <span className="note-dot" /> : <span className="note-dot on" aria-label={t("ยังไม่อ่าน")} />}
              </Link>
            ))}
            <p className="small muted" style={{ textAlign: "center" }}>
              {t("เก็บการแจ้งเตือนไว้ {0} วัน", { 0: days })}
            </p>
          </div>
        )}
      </div>
      <TabBar active="notify" />
    </div>
  );
}
