/** แท็บแชท (เหมือนแอป iOS): รวมแชทของออเดอร์ที่ยังเปิด หรือจบไม่เกิน 24 ชม. แตะแล้วเปิดห้องแชท (/chat/:id) */
import { useEffect, useState } from "react";
import { STATUS_TH, timeTH } from "@/lib/api.ts";
import { fetchRecent, last } from "@/lib/recent.ts";
import { statusTone } from "@/components/ChatPanel.tsx";
import { Link, navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { SkeletonList, stagger } from "@/lib/motion.tsx";
import { TabBar } from "@/features/customer/components/TabBar.tsx";
import { PageHead } from "@/features/customer/components/kit.tsx";
import { usePolling } from "@/lib/polling.ts";
import { locale, t } from "@/lib/i18n.ts";
import { useWide } from "@/lib/use-wide.ts";
import { teamWords, type TeamRow } from "@/features/customer/team-row.ts";
import { PhoneChats } from "@/features/customer/phone/PhoneLists.tsx";
import { Pinto } from "@/features/customer/phone/kit.tsx";
import { useNeedLogin } from "@/lib/need-login.ts";
import { initialOf } from "@/lib/initial.ts";

export type Chat = {
  order_id: string;
  shop_id?: string;
  code: string;
  status: string;
  shop_name: string;
  created_at: number;
  last_body: string | null;
  last_mine: boolean;
  last_at: number | null;
  unread: number;
  open: boolean;
  deletes_at: number | null;
  blocked: boolean;
};

type ChatList = { chats: Chat[]; team?: TeamRow };

const CHAT_ICON = (
  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 5h16v11H9l-5 4z" />
  </svg>
);

/** ชั่วโมงที่เหลือก่อนแชทลบเอง (อย่างน้อย 1) */
const hoursLeft = (at: number) => Math.max(1, Math.ceil((at - Date.now() / 1000) / 3600));

/** เวลาโพสต์ล่าสุด: วันนี้แสดงเวลา วันอื่นแสดงวันที่ */
function when(sec: number) {
  const d = new Date(sec * 1000);
  return d.toDateString() === new Date().toDateString() ? timeTH(sec) : d.toLocaleDateString(locale(), { day: "numeric", month: "short" });
}

export default function ChatsPage() {
  const { me } = useSession();
  const wide = useWide();
  const [chats, setChats] = useState<Chat[] | null>(() => last<ChatList>("/chats")?.chats ?? null);
  const [team, setTeam] = useState<TeamRow | null>(() => last<ChatList>("/chats")?.team ?? null);
  const [warm] = useState(() => chats !== null);
  const [error, setError] = useState<string | null>(null);

  const load = () =>
    fetchRecent<ChatList>("/chats")
      .then((r) => (setChats(r.chats), setTeam(r.team ?? null), setError(null)))
      .catch((e) => setError(e.message));

  useNeedLogin("/chats");
  useEffect(() => {
    if (me?.user) load();
  }, [me?.user?.id]);
  usePolling(load, 10000, !!me?.user);

  if (!wide) return <PhoneChats chats={chats} team={team} error={error} reload={load} />;
  const live = chats?.filter((c) => c.open) ?? [];
  const done = chats?.filter((c) => !c.open) ?? [];
  const row = (c: Chat, i: number) => (
    <Link
      key={c.order_id}
      href={`/chat/${c.order_id}`}
      className={`kc-row${warm ? "" : " an-up"}${c.open ? "" : " done"}`}
      style={warm ? undefined : stagger(i)}
    >
      <span className="kc-av" aria-hidden="true">
        {initialOf(c.shop_name)}
      </span>
      <span className="kc-row-txt">
        <span className="kc-row-line">
          <strong>{c.shop_name}</strong>
          <time>{when(c.last_at ?? c.created_at)}</time>
        </span>
        <span className={`kc-row-last${c.unread ? " new" : ""}`}>
          {c.last_body ? `${c.last_mine ? t("คุณ: ") : ""}${c.last_body}` : t("ออเดอร์ #{code} · ยังไม่มีข้อความ", { code: c.code })}
        </span>
        <span className="kc-row-line">
          <span className={`kc-pill ${statusTone(c.status)}`}>
            #{c.code} · {STATUS_TH[c.status] ?? c.status}
          </span>
          {c.unread > 0 ? (
            <span className="kc-unread">
              <span aria-hidden="true">{c.unread > 9 ? "9+" : c.unread}</span>
              <span className="sr-only">{t("ยังไม่อ่าน {0}", { 0: c.unread })}</span>
            </span>
          ) : (
            c.deletes_at && <span className="small muted">{t("ลบใน {0} ชม.", { 0: hoursLeft(c.deletes_at) })}</span>
          )}
        </span>
      </span>
    </Link>
  );

  const teamRow = (
    <Link href="/chat/team" className="kc-row">
      <span className="kc-av team" aria-hidden="true">
        <Pinto height={22} />
      </span>
      <span className="kc-row-txt">
        <span className="kc-row-line">
          <strong>{t("ทีมงานกินแถวนี้")}</strong>
          {team?.last && <time>{when(team.last.at)}</time>}
        </span>
        <span className="kc-row-line">
          <span className={`kc-row-last${team?.unread ? " new" : ""}`}>{teamWords(team)}</span>
          {!!team?.unread && (
            <span className="kc-unread">
              <span aria-hidden="true">{team.unread > 9 ? "9+" : team.unread}</span>
              <span className="sr-only">{t("ยังไม่อ่าน {0}", { 0: team.unread })}</span>
            </span>
          )}
        </span>
      </span>
    </Link>
  );

  return (
    <div className="phone chats-page">
      <PageHead title={t("แชท")} />
      <div className="phone-body" style={{ paddingTop: 4, gap: 10 }}>
        <ErrorBox message={error} />
        {!chats && !error && <SkeletonList label={t("กำลังโหลดแชท")} />}
        {chats?.length === 0 && (
          <div className="kc-blank">
            <span className="kc-blank-ic">{CHAT_ICON}</span>
            <h2>{t("ยังไม่มีแชท")}</h2>
            <p>{t("สั่งอาหารแล้วคุยกับร้านได้ที่นี่")}</p>
            <p>{t("เช่น ขอไม่ใส่ผัก หรือบอกว่าใกล้ถึงแล้ว")}</p>
            <Link href="/" className="kc-btn primary">
              {t("เลือกร้าน")}
            </Link>
          </div>
        )}
        {live.length > 0 && <h2 className="kc-sec">{t("กำลังคุย · {0} ออเดอร์", { 0: live.length })}</h2>}
        {live.map(row)}
        {done.length > 0 && <h2 className="kc-sec">{t("ออเดอร์จบแล้ว · ลบเองใน 24 ชม.")}</h2>}
        {done.map((c, i) => row(c, live.length + i))}
        {chats && (
          <>
            <h2 className="kc-sec">{t("ช่วยเหลือ")}</h2>
            {teamRow}
          </>
        )}
        {!!chats?.length && <p className="kc-foot">{t("แชทผูกกับออเดอร์ และจะถูกลบอัตโนมัติ 24 ชั่วโมงหลังออเดอร์จบ")}</p>}
      </div>
      <TabBar active="chats" />
    </div>
  );
}
