/** แท็บแชท (เหมือนแอป iOS): รวมแชทของออเดอร์ที่ยังเปิด หรือจบไม่เกิน 24 ชม. แตะแล้วเปิดแชทในหน้าออเดอร์ */
import { useEffect, useState } from "react";
import { api, timeTH } from "@/lib/api.ts";
import { Link, navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { EmptyState, SkeletonList, stagger } from "@/lib/motion.tsx";
import { TabBar } from "@/features/customer/components/TabBar.tsx";
import { PageHead } from "@/features/customer/components/kit.tsx";
import { usePolling } from "@/lib/polling.ts";
import { locale, t } from "@/lib/i18n.ts";

type Chat = {
  order_id: string;
  code: string;
  status: string;
  shop_name: string;
  created_at: number;
  last_body: string | null;
  last_mine: boolean;
  last_at: number | null;
  unread: number;
  open: boolean;
  blocked: boolean;
};

const CHAT_ICON = (
  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 5h16v11H9l-5 4z" />
  </svg>
);

/** เวลาโพสต์ล่าสุด: วันนี้แสดงเวลา วันอื่นแสดงวันที่ */
function when(sec: number) {
  const d = new Date(sec * 1000);
  return d.toDateString() === new Date().toDateString() ? timeTH(sec) : d.toLocaleDateString(locale(), { day: "numeric", month: "short" });
}

export default function ChatsPage() {
  const { me } = useSession();
  const [chats, setChats] = useState<Chat[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = () =>
    api<{ chats: Chat[] }>("/chats")
      .then((r) => (setChats(r.chats), setError(null)))
      .catch((e) => setError(e.message));

  useEffect(() => {
    if (me && !me.user) navigate("/login?next=/chats", true);
    if (me?.user) load();
  }, [me?.user?.id]);
  usePolling(load, 10000, !!me?.user);

  return (
    <div className="phone chats-page">
      <PageHead title={t("แชท")} />
      <div className="phone-body" style={{ paddingTop: 4, gap: 10 }}>
        <ErrorBox message={error} />
        {!chats && !error && <SkeletonList label={t("กำลังโหลด…")} />}
        {chats?.length === 0 && (
          <EmptyState icon={CHAT_ICON} title={t("ยังไม่มีแชท")} sub={t("แชทกับร้านได้จากหน้าออเดอร์ หลังสั่งอาหาร")}>
            <Link href="/orders" className="btn sm">
              {t("ดูออเดอร์")}
            </Link>
          </EmptyState>
        )}
        {chats?.map((c, i) => (
          <Link key={c.order_id} href={`/o/${c.order_id}?chat`} className="line-card chat-row an-up" style={stagger(i)}>
            <span className="chat-avatar" aria-hidden="true">
              {c.shop_name.slice(0, 1)}
            </span>
            <span className="stack spacer" style={{ gap: 2, minWidth: 0 }}>
              <span className="row between" style={{ gap: 8 }}>
                <strong className="chat-name">{c.shop_name}</strong>
                <span className="small muted">{when(c.last_at ?? c.created_at)}</span>
              </span>
              <span className="row between" style={{ gap: 8 }}>
                <span className={`chat-last small${c.unread ? "" : " muted"}`}>
                  {c.last_body ? `${c.last_mine ? t("คุณ: ") : ""}${c.last_body}` : t("ออเดอร์ #{code} · ยังไม่มีข้อความ", { code: c.code })}
                </span>
                {c.unread > 0 ? (
                  <span className="unread">
                    <span aria-hidden="true">{c.unread > 9 ? "9+" : c.unread}</span>
                    <span className="sr-only">{t("ยังไม่อ่าน {0}", { 0: c.unread })}</span>
                  </span>
                ) : (
                  !c.open && <span className="pill">{t("ปิดแล้ว")}</span>
                )}
              </span>
            </span>
          </Link>
        ))}
        {!!chats?.length && (
          <p className="small muted" style={{ textAlign: "center" }}>
            {t("แชทผูกกับออเดอร์ และจะถูกลบอัตโนมัติ 24 ชั่วโมงหลังออเดอร์จบ")}
          </p>
        )}
      </div>
      <TabBar active="chats" />
    </div>
  );
}
