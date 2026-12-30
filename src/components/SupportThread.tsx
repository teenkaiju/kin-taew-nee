import { useEffect, useRef, useState, type ReactNode } from "react";
import { timeTH } from "@/lib/api.ts";
import { haptic } from "@/lib/haptics.ts";
import { useDraft, useOutbox } from "@/lib/outbox.ts";
import { locale, t } from "@/lib/i18n.ts";
import { dayLabel, Receipt, receiptMarks, sameGroup, TypingDots } from "@/components/ChatBits.tsx";
import { ChatInput, PendingNote, Rich, SendButton, useStick } from "@/components/ChatRoomParts.tsx";
import type { LiveRoom } from "@/lib/chat-socket.ts";
import type { HelpTopic } from "../../shared/help-topics.ts";
import { PhotoNote, PhotoRow, useChatPhotos, waiting, type Pic } from "./ChatPhotos.tsx";
import { photoRun } from "@/lib/photo-groups.ts";
import { CASE_KINDS, CaseCard, ClosedChat, HelpMenu, RateCase, type CaseInfo } from "./CaseHelp.tsx";

export type SupportMsg = {
  id: string;
  sender: "shop" | "customer" | "team" | "system";
  author_name: string | null;
  body: string;
  kind?: string;
  meta?: any;
  created_at: number;
  mine: boolean;
};
export type HelpGrant = { id: string; status: "requested" | "granted"; requested_at: number; expires_at: number | null } | null;
export type HelpEdit = { id: string; area: string; summary: string; created_at: number; admin_name: string };

/** การ์ดขอสิทธิ์ช่วยตั้งค่าในแชท (kind = "grant") */
export type GrantMeta = {
  grant: string;
  status: "requested" | "granted" | "declined" | "revoked" | "cancelled" | "ended";
  expires_at: number | null;
  at: number | null;
  /** ร้านกดอนุญาตเมื่อไร */
  started_at?: number | null;
  /** จุดที่แอดมินแก้ในรอบนี้ */
  edits?: { area: string; summary: string; at: number }[];
};

/** ผลของคำขอ · null = ยังรอร้านตอบ */
export function grantResult(g: GrantMeta): string | null {
  const at = g.at ? ` · ${timeTH(g.at)}` : "";
  if (g.status === "requested") return null;
  if (g.status === "granted") return g.expires_at! * 1000 > Date.now() ? t("อนุญาตแล้ว ใช้ได้ถึง {0}", { 0: timeTH(g.expires_at!) }) : t("หมดเวลาแล้ว");
  if (g.status === "declined") return t("ร้านไม่อนุญาต") + at;
  if (g.status === "cancelled") return t("ทีมงานยกเลิกคำขอแล้ว") + at;
  if (g.status === "revoked") return t("ร้านยกเลิกสิทธิ์แล้ว") + at;
  return t("ปิดสิทธิ์แล้ว") + at;
}

/** จุดที่แอดมินแก้ ขึ้นในการ์ดทันทีที่แก้ */
export function GrantEdits({ g }: { g: GrantMeta }) {
  const list = g.edits ?? [];
  if (g.status !== "granted" && !list.length) return null;
  return (
    <div className="ch-edits">
      <strong>{list.length ? t("แก้ไปแล้ว {0} จุด", { 0: list.length }) : t("ยังไม่ได้แก้อะไร")}</strong>
      {list.length > 0 && (
        <ul>
          {list.map((e, i) => (
            <li key={i}>
              <time>{timeTH(e.at)}</time>
              <span>{e.summary}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** นาทีที่เหลือของสิทธิ์ (ใช้เวลาเซิร์ฟเวอร์เป็นหลัก กันนาฬิกาเครื่องเพี้ยน) */
export function useMinutesLeft(expiresAt: number | null | undefined, serverNow: number | undefined) {
  const [, tick] = useState(0);
  const offset = useRef(0);
  useEffect(() => {
    if (serverNow) offset.current = serverNow - Date.now() / 1000;
  }, [serverNow]);
  useEffect(() => {
    if (!expiresAt) return;
    const id = setInterval(() => tick((n) => n + 1), 20000);
    return () => clearInterval(id);
  }, [expiresAt]);
  if (!expiresAt) return 0;
  return Math.max(0, Math.ceil((expiresAt - (Date.now() / 1000 + offset.current)) / 60));
}

/** บทสนทนาซัพพอร์ต (ร้าน ↔ ทีมงาน) ใช้ทั้งฝั่งร้านและแอดมิน */
export function SupportThread({
  title,
  sub,
  side,
  messages: loaded,
  sendPath,
  onSent,
  placeholder,
  help,
  caseInfo,
  ratePath,
  clearPath,
  photoPath,
  panel,
  tools,
  onUnsend,
  peerSeen,
  live,
  grantCard,
  onOpenCard,
  onCalled,
}: {
  title: string;
  sub?: string;
  /** เราเป็นฝั่งไหนของห้อง */
  side: "shop" | "team";
  messages: SupportMsg[] | null;
  sendPath: string;
  onSent: () => unknown;
  placeholder: string;
  /** เมนูช่วยเหลือ: มีเมื่อไม่มีเคสเปิดอยู่ ต้องเลือกเรื่องก่อนถึงพิมพ์ได้ */
  help?: HelpTopic[] | null;
  caseInfo?: CaseInfo;
  ratePath?: string;
  /** ลบแชทฝั่งตัวเองหลังปิดเคส */
  clearPath?: string;
  /** ที่อยู่ของรูป (ต่อด้วยรหัสข้อความ) */
  photoPath?: string;
  /** แผง ＋ (ห้องแอดมินของร้าน) · photo = ส่งรูปผ่านกล่องรอส่ง */
  panel?: (topic: string | undefined, done: () => void, fail: (m: string | null) => void, photo: (input: HTMLInputElement) => void) => ReactNode;
  /** ยกเลิกข้อความของเรา (แอดมิน · ภายใน 24 ชม.) */
  onUnsend?: (m: SupportMsg) => void;
  /** ปุ่มเครื่องมือในแถวเดียวกับช่องพิมพ์ (แอดมิน) */
  tools?: (photo: (input: HTMLInputElement) => void, write: (text: string) => void) => ReactNode;
  /** การ์ดขอสิทธิ์ช่วยตั้งค่า: ร้านกดตอบ แอดมินดูสถานะ */
  grantCard?: (g: GrantMeta) => ReactNode;
  /** กดการ์ดออเดอร์หรือคำขอช่วยตั้งค่าเพื่อดูรายละเอียด (แอดมิน) */
  onOpenCard?: (m: SupportMsg) => void;
  /** แอดมิน: โทรกลับร้านแล้ว */
  onCalled?: (m: SupportMsg) => void;
  /** เวลาที่อีกฝั่งเปิดอ่านล่าสุด · ไม่ส่งมา = ไม่บอกสถานะอ่าน */
  peerSeen?: number;
  /** สายสดของห้อง: อีกฝั่งกำลังพิมพ์ และบอกว่าเรากำลังพิมพ์ */
  live: LiveRoom;
}) {
  const [text, setText] = useDraft(sendPath);
  const [error, setError] = useState<string | null>(null);
  /** เรื่องที่เลือกในเมนูช่วยเหลือ (ส่งไปกับข้อความแรก = หัวข้อเคส) */
  const [topic, setTopic] = useState<string>();
  const [plus, setPlus] = useState(false);
  const helpRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const asking = !!help && !topic;
  const caseNo = caseInfo?.no;
  // ปิดเคสแล้วต้องเลือกเรื่องใหม่
  useEffect(() => {
    if (caseInfo?.open) setTopic(undefined);
  }, [caseInfo?.open, caseNo]);
  // ข้อความที่มากับสัญญาณหรือเพิ่งส่ง ขึ้นก่อนที่คำตอบรอบใหม่จะมาถึง
  useEffect(() => {
    if (loaded) live.settle((id) => loaded.some((m) => m.id === id));
  }, [loaded, live.fresh]);
  const messages: SupportMsg[] | null = loaded && [
    ...loaded,
    ...live.fresh
      .filter((f) => !loaded.some((m) => m.id === f.id))
      .map((f) => ({ id: f.id, body: f.body, created_at: f.created_at, sender: f.from, author_name: null, kind: "text", mine: f.from === side })),
  ];
  const out = useOutbox(sendPath, (m) => {
    haptic("success");
    if (!m.photo) live.add({ id: m.id, body: m.body, created_at: m.created_at, from: side });
    live.sent();
    onSent();
  });
  const pending = out.items.filter((p) => !messages?.some((m) => m.id === p.id));
  // มีเมนูช่วยเหลือ: ให้เห็นหัวเมนู ไม่ใช่ท้ายเมนู
  const stick = useStick(
    messages ? (messages.filter((m) => !m.mine && m.sender !== "system").at(-1)?.id ?? "") : undefined,
    [messages?.length, asking, pending.length, live.peerTyping],
    asking
  );
  useEffect(() => {
    const el = stick.ref.current;
    if (asking && el && helpRef.current) el.scrollTo({ top: helpRef.current.offsetTop - el.offsetTop - 8 });
  }, [messages?.length, asking]);

  function send() {
    const body = text.trim();
    if (!body) return;
    setError(null);
    setText("");
    out.send(body, topic ? { topic } : undefined);
    stick.toEnd();
  }
  const write = (v: string) => {
    setText(v);
    setPlus(false);
    setTimeout(() => inputRef.current?.focus(), 50);
  };
  const sendPhotos = (files: File[], body = "") => {
    const json = topic ? { topic } : undefined;
    setError(null);
    setPlus(false);
    for (const f of files) out.sendPhoto(f, json);
    if (body) out.send(body, json);
    stick.toEnd();
  };
  const picOf = (m: SupportMsg): Pic => ({
    id: m.id,
    src: `${photoPath}/${m.id}`,
    who: m.mine ? t("คุณ") : m.author_name || title,
    at: m.created_at,
    w: m.meta?.w,
    h: m.meta?.h,
  });
  const photos = useChatPhotos(photoPath ? (messages ?? []).filter((m) => m.kind === "image").map(picOf) : [], sendPhotos);
  /** ถ่ายรูป = ส่งเลย · เลือกจากเครื่อง = ดูก่อนส่ง */
  const photo = (input: HTMLInputElement) => {
    if (!input.hasAttribute("capture")) return photos.pick(input);
    const file = input.files?.[0];
    input.value = "";
    if (file) sendPhotos([file]);
  };

  const said = (messages ?? []).filter((m) => m.sender !== "system");
  const marks = receiptMarks(peerSeen === undefined ? [] : said, (m) => peerSeen! >= m.created_at);
  const mark = (m: SupportMsg) => (m.mine ? marks.get(said.indexOf(m)) : undefined);
  /** ข้อความถัดไปของคนเดียวกันในนาทีเดียวกัน: เวลาขึ้นที่ตัวท้ายตัวเดียว */
  const joined = (m: SupportMsg, next?: SupportMsg) =>
    next?.sender !== "system" && sameGroup(m, next) && m.author_name === next?.author_name && mark(m) === undefined;
  let day = "";
  let skipTo = 0;
  const firstText = pending.findIndex((p) => !p.file);
  const sending = pending.slice(0, firstText < 0 ? pending.length : firstText);

  return (
    <section className="chat" aria-label={title}>
      <div className="stack" style={{ gap: 0 }}>
        <strong>{title}</strong>
        {sub && <span className="small muted">{sub}</span>}
      </div>
      <div className="chat-list" ref={stick.ref} role="log" aria-live="polite">
        {messages === null && <div className="small muted">{t("กำลังโหลด…")}</div>}
        {messages?.length === 0 && !asking && !pending.length && <div className="small muted chat-empty">{t("ยังไม่มีข้อความ")}</div>}
        {messages?.flatMap((m, i) => {
          const d = new Date(m.created_at * 1000).toDateString();
          const first = d !== day;
          day = d;
          if (i < skipTo) return [];
          const before = messages[i - 1];
          // รูปติดกันอยู่แถวเดียว · ห้องที่ยกเลิกข้อความได้แยกทีละรูป จะได้ยกเลิกทีละรูปได้
          const run = photoPath ? photoRun(messages, i, (x) => x.author_name ?? "") : 0;
          const pics = run ? messages.slice(i, onUnsend && m.mine ? i + 1 : i + run) : [];
          if (run) skipTo = i + pics.length;
          const end = pics.at(-1) ?? m;
          const next = messages[i + Math.max(pics.length, 1)];
          const follows = !first && !!before && before.sender !== "system" && joined(before, m);
          const line =
            m.kind === "grant" && m.meta && grantCard ? (
              <div key={m.id} className="kc-msg wide">
                {grantCard(m.meta)}
                <span className="kc-meta">{timeTH(m.created_at)}</span>
              </div>
            ) : m.meta && CASE_KINDS.includes(m.kind ?? "") ? (
              <div key={m.id} className={`kc-msg wide${m.mine ? " mine" : ""}`}>
                <CaseCard
                  kind={m.kind}
                  meta={m.meta}
                  onOpen={onOpenCard && (m.kind === "order" || m.kind === "setup") ? () => onOpenCard(m) : undefined}
                  onCalled={onCalled ? () => onCalled(m) : undefined}
                />
                <span className="kc-meta">
                  {!m.mine && m.author_name ? `${m.author_name} · ` : ""}
                  {timeTH(m.created_at)}
                  {mark(m) !== undefined && <Receipt read={mark(m)!} />}
                </span>
              </div>
            ) : m.sender === "system" ? (
              <div key={m.id} className="small muted" style={{ alignSelf: "center", textAlign: "center" }}>
                {t(m.body)} · {timeTH(m.created_at)}
              </div>
            ) : pics.length ? (
              <div key={m.id} className={`kc-msg${m.mine ? " mine" : ""}${joined(end, next) ? " joined" : ""}`}>
                <PhotoRow pics={pics.map(picOf)} onOpen={photos.open} />
                {(!joined(end, next) || (onUnsend && m.mine)) && (
                  <span className="kc-meta">
                    {onUnsend && m.mine && Date.now() / 1000 - m.created_at < 86400 && (
                      <button type="button" className="kc-undo" onClick={() => onUnsend(m)}>
                        {t("ยกเลิกข้อความ")}
                      </button>
                    )}
                    {!m.mine && m.author_name ? `${m.author_name} · ` : ""}
                    {timeTH(end.created_at)}
                    {mark(end) !== undefined && <Receipt read={mark(end)!} />}
                  </span>
                )}
              </div>
            ) : (
              <div key={m.id} className={`bubble ${m.mine ? "mine" : ""}${m.kind === "unsent" ? " unsent" : ""}${joined(m, messages[i + 1]) ? " joined" : ""}`}>
                {onUnsend && m.mine && m.kind !== "unsent" && Date.now() / 1000 - m.created_at < 86400 && (
                  <button type="button" className="bubble-undo" onClick={() => onUnsend(m)}>
                    {t("ยกเลิกข้อความ")}
                  </button>
                )}
                {!m.mine && m.author_name && !follows && (
                  <span className="small" style={{ fontWeight: 600 }}>
                    {m.author_name}
                  </span>
                )}
                <span>{m.kind === "unsent" ? t(m.body) : <Rich text={m.body} />}</span>
                {!joined(m, messages[i + 1]) && (
                  <time className="small">
                    {timeTH(m.created_at)}
                    {mark(m) !== undefined && <Receipt read={mark(m)!} />}
                  </time>
                )}
              </div>
            );
          return first
            ? [
                <div key={`d-${d}`} className="kc-day">
                  {dayLabel(m.created_at)}
                </div>,
                line,
              ]
            : [line];
        })}
        {sending.length > 0 && (
          <div className="kc-msg mine">
            <PhotoRow pics={sending.map(waiting)} onOpen={photos.open} onRetry={out.retry} />
            <PhotoNote items={sending} onDrop={out.drop} />
          </div>
        )}
        {pending.slice(sending.length).map((p, i, rest) => (
          <div key={p.key} className={`bubble-wait${p.state === "failed" ? " failed" : ""}`}>
            <div className="bubble mine">{p.preview ? <PhotoRow pics={[waiting(p)]} onOpen={photos.open} onRetry={out.retry} /> : <span>{p.body}</span>}</div>
            <PendingNote item={p} next={rest[i + 1]} onRetry={out.retry} onDrop={out.drop} onEdit={write} />
          </div>
        ))}
        {live.peerTyping && <TypingDots name={title} />}
        {(asking || (caseInfo && !caseInfo.open && ratePath)) && (
          <div className="ch-wrap" ref={helpRef}>
            {caseInfo && !caseInfo.open && clearPath && !!messages?.length && (
              <ClosedChat key={`c${caseInfo.no}`} k={caseInfo} path={clearPath} onDone={onSent} />
            )}
            {caseInfo && !caseInfo.open && ratePath && <RateCase key={caseInfo.no} k={caseInfo} path={ratePath} onDone={onSent} />}
            {asking && (
              <HelpMenu
                topics={help!}
                onAdmin={(id) => {
                  setTopic(id);
                  setTimeout(() => inputRef.current?.focus(), 50);
                }}
              />
            )}
          </div>
        )}
      </div>
      {!asking && stick.jump}
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      {!asking && (
        <>
          {plus &&
            panel?.(
              topic,
              () => {
                setPlus(false);
                onSent();
              },
              setError,
              photo
            )}
          <form
            className="chat-form"
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
          >
            {tools?.(photo, write)}
            {panel && (
              <button
                type="button"
                className={`kc-round${plus ? " on" : ""}`}
                aria-expanded={plus}
                aria-label={plus ? t("ปิดเมนู") : t("เปิดเมนู ส่งรูป ออเดอร์ หรือขอให้โทรกลับ")}
                onClick={() => setPlus(!plus)}
              >
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <path d="M12 5v14M5 12h14" />
                </svg>
              </button>
            )}
            <ChatInput
              inputRef={inputRef}
              value={text}
              max={1000}
              onSend={send}
              onChange={(v) => {
                setText(v);
                live.typing(v);
              }}
              placeholder={placeholder}
              label={placeholder}
            />
            <SendButton disabled={!text.trim()} />
          </form>
        </>
      )}
      {photos.layer}
    </section>
  );
}

const AREA: Record<string, string> = {
  menu: "เมนู",
  options: "ตัวเลือก",
  photo: "รูป",
  hours: "เวลาเปิด",
  delivery: "ค่าส่ง",
  ingredients: "วัตถุดิบ",
  info: "ข้อมูลร้าน",
};

/** ตาราง "บันทึกการแก้ไขโดยแอดมิน" (ร้านเห็นทุกบรรทัดของร้านตัวเอง) */
export function HelpEditLog({ edits }: { edits: HelpEdit[] | null }) {
  if (!edits) return null;
  return (
    <section className="card stack" style={{ padding: 18 }}>
      <h2>{t("บันทึกการแก้ไขโดยแอดมิน")}</h2>
      {edits.length === 0 ? (
        <div className="small muted">{t("ยังไม่มีการแก้ไขโดยทีมงาน")}</div>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table className="tbl" style={{ minWidth: 520 }}>
            <thead>
              <tr>
                <th>{t("เวลา")}</th>
                <th>{t("แอดมิน")}</th>
                <th>{t("แก้อะไร")}</th>
                <th>{t("ก่อน → หลัง")}</th>
              </tr>
            </thead>
            <tbody>
              {edits.map((e) => (
                <tr key={e.id}>
                  <td style={{ whiteSpace: "nowrap" }}>{dayTime(e.created_at)}</td>
                  <td>{e.admin_name}</td>
                  <td>{t(AREA[e.area] ?? e.area)}</td>
                  <td>{e.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function dayTime(sec: number) {
  const d = new Date(sec * 1000);
  return `${d.toLocaleDateString(locale(), { day: "numeric", month: "short" })} ${timeTH(sec)}`;
}
