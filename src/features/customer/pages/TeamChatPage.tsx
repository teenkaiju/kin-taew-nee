/** ห้องแชทกับทีมงานกินแถวนี้ (/chat/team) · เมนูช่วยเหลือก่อนคุย ให้ดาวหลังปิดเคส ลบเอง 48 ชม. หลังปิดเคส · ข้อความใหม่ อ่านแล้ว กำลังพิมพ์ มาทางสายสด */
import { ChatPhoto } from "@/components/PhotoViewer.tsx";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { api, timeTH } from "@/lib/api.ts";
import { navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { kcIcon } from "@/components/ChatPanel.tsx";
import type { SupportMsg } from "@/components/SupportThread.tsx";
import { Pinto } from "@/features/customer/phone/kit.tsx";
import { useLiveRoom } from "@/lib/chat-socket.ts";
import { customerSound } from "@/lib/sound.ts";
import { haptic } from "@/lib/haptics.ts";
import { useWide } from "@/lib/use-wide.ts";
import { t } from "@/lib/i18n.ts";
import { dayLabel, Receipt, receiptMarks, sameGroup, Sending, TypingDots } from "@/components/ChatBits.tsx";
import { ClosedChat, HelpMenu, RateCase, type CaseInfo } from "@/components/CaseHelp.tsx";
import type { HelpTopic } from "../../../../shared/help-topics.ts";
import { useNeedLogin } from "@/lib/need-login.ts";

const MAX = 1000;
/** มาจากห้องแชทของออเดอร์ (?about=A101): ใส่รหัสไว้ให้ ทีมงานหาเจอเลย */
function firstText() {
  const code = new URLSearchParams(location.search).get("about") ?? "";
  return /^[A-Z0-9-]{2,12}$/i.test(code) ? `${t("เรื่องออเดอร์ #{code}", { code })} ` : "";
}

export default function TeamChatPage() {
  const { me } = useSession();
  const wide = useWide();
  const [msgs, setMsgs] = useState<SupportMsg[] | null>(null);
  const [peerSeen, setPeerSeen] = useState(0);
  const [help, setHelp] = useState<HelpTopic[] | null>(null);
  const [kase, setKase] = useState<CaseInfo>(null);
  /** เรื่องที่เลือกในเมนูช่วยเหลือ (ส่งไปกับข้อความแรก) */
  const [topic, setTopic] = useState<string>();
  const [text, setText] = useState(firstText);
  const [busy, setBusy] = useState(false);
  /** ข้อความที่กำลังส่ง: ขึ้นในห้องทันที */
  const [ghost, setGhost] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const helpRef = useRef<HTMLDivElement>(null);
  const heard = useRef<string | null>(null);
  const signedIn = !!me?.user;
  const asking = !!help && !topic;

  const load = useCallback(
    () =>
      api<{ messages: SupportMsg[]; case: CaseInfo; help: HelpTopic[] | null; peer_seen_at?: number }>("/team-chat").then(
        (r) => {
          const newest = r.messages.filter((m) => !m.mine).at(-1)?.id ?? "";
          if (heard.current !== null && newest && newest !== heard.current) customerSound("chat");
          heard.current = newest;
          setMsgs(r.messages);
          setPeerSeen(r.peer_seen_at ?? 0);
          setKase(r.case);
          setHelp(r.help);
          if (r.case?.open) setTopic(undefined);
          setError(null);
        },
        (e) => setError(t(e.message))
      ),
    []
  );
  useNeedLogin("/chat/team");
  useEffect(() => {
    if (me?.user) load();
  }, [me?.user?.id, load]);
  const live = useLiveRoom("/team-chat/ws", load, signedIn);
  useEffect(() => {
    const el = listRef.current;
    el?.scrollTo({ top: asking && helpRef.current ? helpRef.current.offsetTop - el.offsetTop - 8 : el.scrollHeight });
  }, [msgs?.length, asking, ghost, live.peerTyping]);

  async function send() {
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true);
    setError(null);
    setText("");
    setGhost(body);
    try {
      await api("/team-chat/messages", { method: "POST", json: { body, topic } });
      await load();
    } catch (e: any) {
      setText((v) => v || body);
      haptic("warning");
      setError(t(e.message));
    } finally {
      setGhost(null);
      setBusy(false);
    }
  }

  const said = (msgs ?? []).filter((m) => m.kind !== "system");
  const marks = receiptMarks(said, (m) => peerSeen >= m.created_at);
  const rows: ReactNode[] = [];
  let lastDay = "";
  for (const m of msgs ?? []) {
    const day = new Date(m.created_at * 1000).toDateString();
    if (day !== lastDay) {
      lastDay = day;
      rows.push(
        <div key={`d-${day}`} className="kc-day">
          {dayLabel(m.created_at)}
        </div>
      );
    }
    if (m.kind === "system") {
      rows.push(
        <div key={m.id} className="kc-sys">
          {t(m.body)} · {timeTH(m.created_at)}
        </div>
      );
      continue;
    }
    const mark = m.mine ? marks.get(said.indexOf(m)) : undefined;
    const joined = mark === undefined && sameGroup(m, msgs![msgs!.indexOf(m) + 1]);
    rows.push(
      <div key={m.id} className={`kc-msg${m.mine ? " mine" : ""}${joined ? " joined" : ""}`}>
        {m.kind === "image" ? (
          <ChatPhoto
            src={`/api/team-chat/photos/${m.id}`}
            at={m.created_at}
            title={m.mine ? t("คุณ") : t("ทีมงานกินแถวนี้")}
            note={t("รูปในห้องนี้ลบเอง 48 ชม. หลังปิดเคส · บันทึกเก็บไว้ได้")}
          />
        ) : (
          <span className="kc-bub">{m.body}</span>
        )}
        {!joined && (
          <span className="kc-meta">
            {m.mine || !m.author_name ? timeTH(m.created_at) : `${m.author_name} · ${timeTH(m.created_at)}`}
            {mark !== undefined && <Receipt read={mark} />}
          </span>
        )}
      </div>
    );
  }

  if (!signedIn) return <div className="kc-page" />;
  return (
    <div className={`kc-page${wide ? "" : " ph-room"}`}>
      <header className="kc-head">
        <button type="button" className="kc-icon-btn" onClick={() => (history.length > 1 ? history.back() : navigate("/chats"))} aria-label={t("ย้อนกลับ")}>
          {kcIcon("back", 24)}
        </button>
        <span className="kc-av team" aria-hidden="true">
          <Pinto height={22} />
        </span>
        <div className="kc-head-txt" style={wide ? undefined : { paddingRight: 48 }}>
          <h1>{t("ทีมงานกินแถวนี้")}</h1>
          <span>{kase?.open ? t("เคส #{0} · {1}", { 0: kase.no, 1: t(kase.title) }) : t("ช่วยเรื่องแอป การจ่ายเงิน และบัญชี")}</span>
        </div>
      </header>
      <section className="kc fill" aria-label={t("แชทกับ {name}", { name: t("ทีมงานกินแถวนี้") })}>
        <div className="kc-list" ref={listRef} role="log" aria-live="polite">
          {msgs === null && !error && <span className="sr-only">{t("กำลังโหลดแชท")}</span>}
          {msgs?.length === 0 && !asking && (
            <div className="kc-empty">
              {t("มีปัญหาหรือสงสัยอะไร พิมพ์บอกได้เลย")}
              <br />
              {t("ทีมงานตอบแล้วจะมีแจ้งเตือน · แชทลบเอง 48 ชม. หลังปิดเคส")}
            </div>
          )}
          {rows}
          {ghost && <Sending body={ghost} />}
          {live.peerTyping && <TypingDots name={t("ทีมงานกินแถวนี้")} />}
          {(asking || (kase && !kase.open)) && (
            <div className="ch-wrap" ref={helpRef}>
              {kase && !kase.open && !!msgs?.length && <ClosedChat key={`c${kase.no}`} k={kase} path="/team-chat/chat" onDone={load} />}
              {kase && !kase.open && <RateCase key={kase.no} k={kase} path="/team-chat/cases" onDone={load} />}
              {asking && <HelpMenu topics={help!} onAdmin={setTopic} />}
            </div>
          )}
        </div>
        {error && (
          <p className="kc-err" role="alert">
            {error}
          </p>
        )}
        {msgs !== null && !asking && (
          <form
            className="kc-form"
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
          >
            <input
              className="kc-input"
              value={text}
              maxLength={MAX}
              enterKeyHint="send"
              onChange={(e) => {
                setText(e.target.value);
                live.typing(e.target.value);
              }}
              placeholder={t("พิมพ์ข้อความถึงทีมงาน")}
              aria-label={t("ข้อความ")}
            />
            <button className="kc-round kc-send" disabled={busy || !text.trim()} aria-label={t("ส่งข้อความ")}>
              {kcIcon("send", 20)}
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
