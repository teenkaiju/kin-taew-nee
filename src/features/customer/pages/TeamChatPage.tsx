/** ห้องแชทกับทีมงานกินแถวนี้ (/chat/team) · เมนูช่วยเหลือก่อนคุย ให้ดาวหลังปิดเคส ลบเอง 48 ชม. หลังปิดเคส · ข้อความใหม่ อ่านแล้ว กำลังพิมพ์ มาทางสายสด */
import { PhotoRow, useChatPhotos, type Pic } from "@/components/ChatPhotos.tsx";
import { photoRun } from "@/lib/photo-groups.ts";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { timeTH } from "@/lib/api.ts";
import { fetchRecent, last } from "@/lib/recent.ts";
import { useDraft, useOutbox } from "@/lib/outbox.ts";
import { navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { kcIcon } from "@/components/kc-icons.tsx";
import type { SupportMsg } from "@/components/SupportThread.tsx";
import { Pinto } from "@/features/customer/phone/kit.tsx";
import { useLiveRoom } from "@/lib/chat-socket.ts";
import { customerSound } from "@/lib/sound.ts";
import { haptic } from "@/lib/haptics.ts";
import { useWide } from "@/lib/use-wide.ts";
import { t } from "@/lib/i18n.ts";
import { dayLabel, Receipt, receiptMarks, sameGroup, TypingDots } from "@/components/ChatBits.tsx";
import { ChatInput, PendingMsg, Rich, SendButton, useStick } from "@/components/ChatRoomParts.tsx";
import { ClosedChat, HelpMenu, RateCase, type CaseInfo } from "@/components/CaseHelp.tsx";
import type { HelpTopic } from "../../../../shared/help-topics.ts";
import { useNeedLogin } from "@/lib/need-login.ts";

const MAX = 1000;
const PATH = "/team-chat/messages";
type Data = { messages: SupportMsg[]; case: CaseInfo; help: HelpTopic[] | null; peer_seen_at?: number };
/** มาจากห้องแชทของออเดอร์ (?about=A101): ใส่รหัสไว้ให้ ทีมงานหาเจอเลย */
function firstText() {
  const code = new URLSearchParams(location.search).get("about") ?? "";
  return /^[A-Z0-9-]{2,12}$/i.test(code) ? `${t("เรื่องออเดอร์ #{code}", { code })} ` : "";
}

export default function TeamChatPage() {
  const { me } = useSession();
  const wide = useWide();
  // เปิดห้องเดิมซ้ำ: เห็นข้อความเดิมทันที แล้วของใหม่มาแทน
  const [seed] = useState(() => last<Data>("/team-chat"));
  const [msgs, setMsgs] = useState<SupportMsg[] | null>(seed?.messages ?? null);
  const [peerSeen, setPeerSeen] = useState(seed?.peer_seen_at ?? 0);
  const [help, setHelp] = useState<HelpTopic[] | null>(seed?.help ?? null);
  const [kase, setKase] = useState<CaseInfo>(seed?.case ?? null);
  /** เรื่องที่เลือกในเมนูช่วยเหลือ (ส่งไปกับข้อความแรก) */
  const [topic, setTopic] = useState<string>();
  const [first] = useState(firstText);
  const [text, setText] = useDraft(PATH, first);
  const [error, setError] = useState<string | null>(null);
  const helpRef = useRef<HTMLDivElement>(null);
  const heard = useRef<string | null>(null);
  const signedIn = !!me?.user;
  const asking = !!help && !topic;

  const load = useCallback(
    () =>
      fetchRecent<Data>("/team-chat").then(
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
  /** ใส่ข้อความลงห้องทันที (มีอยู่แล้ว = ไม่ทำอะไร) */
  const put = (id: string, body: string, created_at: number, mine: boolean) =>
    setMsgs((l) =>
      !l || l.some((x) => x.id === id) ? l : [...l, { id, body, created_at, mine, sender: mine ? "customer" : "team", author_name: null, kind: "text" }]
    );
  const live = useLiveRoom("/team-chat/ws", load, signedIn, (m) => put(m.id, m.body, m.created_at, m.from === "customer"));
  const out = useOutbox(PATH, (m) => {
    haptic("success");
    put(m.id, m.body, m.created_at, true);
    live.sent();
    load();
  });
  const pending = out.items.filter((p) => !msgs?.some((m) => m.id === p.id));
  // มีเมนูช่วยเหลือ: ให้เห็นหัวเมนู ไม่ใช่ท้ายเมนู
  const stick = useStick(
    msgs ? (msgs.filter((m) => !m.mine && m.kind !== "system").at(-1)?.id ?? "") : undefined,
    [msgs?.length, asking, pending.length, live.peerTyping],
    asking
  );
  useEffect(() => {
    const el = stick.ref.current;
    if (asking && el && helpRef.current) el.scrollTo({ top: helpRef.current.offsetTop - el.offsetTop - 8 });
  }, [msgs?.length, asking]);

  function send() {
    const body = text.trim();
    if (!body) return;
    setError(null);
    setText("");
    out.send(body, { topic });
    stick.toEnd();
  }

  const said = (msgs ?? []).filter((m) => m.kind !== "system");
  const marks = receiptMarks(said, (m) => peerSeen >= m.created_at);
  const rows: ReactNode[] = [];
  let lastDay = "";
  const picOf = (m: SupportMsg): Pic => ({
    id: m.id,
    src: `/api/team-chat/photos/${m.id}`,
    who: m.mine ? t("คุณ") : t("ทีมงานกินแถวนี้"),
    at: m.created_at,
  });
  const photos = useChatPhotos((msgs ?? []).filter((m) => m.kind === "image").map(picOf));
  let skipTo = 0;
  for (const [n, first] of (msgs ?? []).entries()) {
    if (n < skipTo) continue;
    // รูปติดกันของคนเดียวกันอยู่แถวเดียว
    const run = photoRun(msgs!, n, (x) => x.author_name ?? "");
    if (run) skipTo = n + run;
    const m = msgs![n + Math.max(run, 1) - 1];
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
      <div key={first.id} className={`kc-msg${m.mine ? " mine" : ""}${joined ? " joined" : ""}`}>
        {run ? (
          <PhotoRow pics={msgs!.slice(n, n + run).map(picOf)} onOpen={photos.open} />
        ) : (
          <span className="kc-bub">
            <Rich text={m.body} />
          </span>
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
        <div className="kc-list" ref={stick.ref} role="log" aria-live="polite">
          {msgs === null && !error && <span className="sr-only">{t("กำลังโหลดแชท")}</span>}
          {msgs?.length === 0 && !asking && !pending.length && (
            <div className="kc-empty">
              {t("มีปัญหาหรือสงสัยอะไร พิมพ์บอกได้เลย")}
              <br />
              {t("ทีมงานตอบแล้วจะมีแจ้งเตือน · แชทลบเอง 48 ชม. หลังปิดเคส")}
            </div>
          )}
          {rows}
          {pending.map((p, i) => (
            <PendingMsg key={p.key} item={p} next={pending[i + 1]} onRetry={out.retry} onDrop={out.drop} onEdit={setText} />
          ))}
          {live.peerTyping && <TypingDots name={t("ทีมงานกินแถวนี้")} />}
          {(asking || (kase && !kase.open)) && (
            <div className="ch-wrap" ref={helpRef}>
              {kase && !kase.open && !!msgs?.length && <ClosedChat key={`c${kase.no}`} k={kase} path="/team-chat/chat" onDone={load} />}
              {kase && !kase.open && <RateCase key={kase.no} k={kase} path="/team-chat/cases" onDone={load} />}
              {asking && <HelpMenu topics={help!} onAdmin={(id) => (id === "app" ? navigate("/report/app") : setTopic(id))} />}
            </div>
          )}
        </div>
        {!asking && stick.jump}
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
            <ChatInput
              value={text}
              max={MAX}
              onSend={send}
              onChange={(v) => {
                setText(v);
                live.typing(v);
              }}
              placeholder={t("พิมพ์ข้อความถึงทีมงาน")}
            />
            <SendButton disabled={!text.trim()} />
          </form>
        )}
        {photos.layer}
      </section>
    </div>
  );
}
