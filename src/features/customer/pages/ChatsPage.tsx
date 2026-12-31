/** แท็บแชท (เหมือนแอป iOS): รวมแชทของออเดอร์ที่ยังเปิด หรือจบไม่เกิน 24 ชม. แตะแล้วเปิดห้องแชท (/chat/:id) */
import { useEffect, useState } from "react";
import { STATUS_TH, timeTH } from "@/lib/api.ts";
import { fetchRecent, last } from "@/lib/recent.ts";
import { statusTone } from "@/components/chat/status.ts";
import { Link, navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { SkeletonList, stagger } from "@/lib/motion.tsx";
import { TabBar } from "@/features/customer/components/TabBar.tsx";
import { PageHead } from "@/features/customer/components/kit.tsx";
import { usePolling } from "@/lib/polling.ts";
import { locale, t } from "@/lib/i18n.ts";
import { useWide } from "@/lib/use-wide.ts";
import { chatEntries, type AskRow, type TeamRow } from "@/features/customer/team-row.ts";
import { PhoneChats } from "@/features/customer/phone/PhoneLists.tsx";
import { Pinto } from "@/features/customer/phone/kit.tsx";
import { useNeedLogin } from "@/lib/need-login.ts";
import { initialOf } from "@/lib/initial.ts";
import { LastLine } from "@/components/ChatBits.tsx";

export type Chat = {
  order_id: string;
  shop_id?: string;
  code: string;
  status: string;
  shop_name: string;
  created_at: number;
  last_body: string | null;
  last_mine: boolean;
  /** ข้อความล่าสุดเป็นของเราและร้านอ่านแล้ว */
  last_read?: boolean;
  last_at: number | null;
  unread: number;
  open: boolean;
  deletes_at: number | null;
  blocked: boolean;
};

type ChatList = { chats: Chat[]; team?: TeamRow; asks?: AskRow[] };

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
  const [asks, setAsks] = useState<AskRow[]>(() => last<ChatList>("/chats")?.asks ?? []);
  const [warm] = useState(() => chats !== null);
  const [error, setError] = useState<string | null>(null);

  const load = () =>
    fetchRecent<ChatList>("/chats")
      .then((r) => (setChats(r.chats), setTeam(r.team ?? null), setAsks(r.asks ?? []), setError(null)))
      .catch((e) => setError(e.message));

  useNeedLogin("/chats");
  useEffect(() => {
    if (me?.user) load();
  }, [me?.user?.id]);
  usePolling(load, 10000, !!me?.user);

  if (!wide) return <PhoneChats chats={chats} asks={asks} team={team} error={error} reload={load} />;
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
          {c.last_body ? (
            <LastLine last={{ body: c.last_body, mine: c.last_mine, read: c.last_read }} peer={t("ร้าน")} />
          ) : (
            t("ออเดอร์ #{code} · ยังไม่มีข้อความ", { code: c.code })
          )}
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

  const askRow = (a: AskRow) => (
    <Link key={`ask-${a.shop_id}`} href={`/s/${a.shop_id}/ask`} className="kc-row">
      <span className="kc-av" aria-hidden="true">
        {initialOf(a.shop_name)}
      </span>
      <span className="kc-row-txt">
        <span className="kc-row-line">
          <strong>{a.shop_name}</strong>
          <time>{when(a.last_at)}</time>
        </span>
        <span className={`kc-row-last${a.unread ? " new" : ""}`}>{a.last && <LastLine last={a.last} peer={t("ร้าน")} />}</span>
        <span className="kc-row-line">
          <span className="kc-pill gray">{t("ยังไม่สั่ง")}</span>
          {a.unread > 0 ? (
            <span className="kc-unread">
              <span aria-hidden="true">{a.unread > 9 ? "9+" : a.unread}</span>
              <span className="sr-only">{t("ยังไม่อ่าน {0}", { 0: a.unread })}</span>
            </span>
          ) : (
            <span className="small muted">{t("ลบใน {0} ชม.", { 0: hoursLeft(a.deletes_at) })}</span>
          )}
        </span>
      </span>
    </Link>
  );

  const teamRow = (
    <Link key="team" href="/chat/team" className="kc-row">
      <span className="kc-av team" aria-hidden="true">
        <Pinto height={22} />
      </span>
      <span className="kc-row-txt">
        <span className="kc-row-line">
          <strong>{t("ทีมงานกินแถวนี้")}</strong>
          {team?.last && <time>{when(team.last.at)}</time>}
        </span>
        <span className="kc-row-line">
          <span className={`kc-row-last${team?.unread ? " new" : ""}`}>
            {team?.last ? <LastLine last={team.last} peer={t("ทีมงาน")} /> : t("มีปัญหาหรือสงสัยอะไร ทักทีมงานได้")}
          </span>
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
        {chats?.length === 0 && !asks.length && (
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
        {chats && chatEntries(chats, asks, team).map((e, i) => (e.chat ? row(e.chat, i) : e.ask ? askRow(e.ask) : teamRow))}
        {!!(chats?.length || asks.length) && <p className="kc-foot">{t("ออเดอร์จบแล้วคุยต่อได้ 24 ชั่วโมง แล้วแชทลบเอง · ถามก่อนสั่งลบเมื่อเงียบ 3 วัน")}</p>}
      </div>
      <TabBar active="chats" />
    </div>
  );
}
